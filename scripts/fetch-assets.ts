import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  gunzipSync,
  zstdCompressSync,
  zstdDecompressSync,
  constants as zlibConstants,
} from 'node:zlib';
import {
  assetSources,
  type RuntimeAsset,
  type RuntimeManifest,
} from '../src/runtime/asset-sources.ts';

interface ExtensionDescriptor {
  id: string;
  mode?: string;
  assets?: RuntimeAsset[];
  depIndexAsset?: RuntimeAsset;
}

interface ExtendedRuntimeManifest extends RuntimeManifest {
  extensions?: ExtensionDescriptor[];
}

interface DepIndex {
  modules?: Record<string, { imports?: string[] }>;
}

interface PackChunk {
  path: string;
  offset: number;
  uncompressedBytes: number;
}

interface PackFile {
  path: string;
  offset: number;
  bytes: number;
}

interface PackIndex {
  chunks?: PackChunk[];
  files?: PackFile[];
}

interface FetchedAsset {
  data: Buffer;
  label: string;
}

interface PrepareGroup {
  manifest: ExtendedRuntimeManifest;
  primaryOverride: string | undefined;
  assets: RuntimeAsset[];
}

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Downloads the pinned Lean 4.36.0 Init runtime used by the wasm32 runtime.
 *
 * The manifest in config/lean4-runtime.json is shared with the Service Worker and
 * Pages Functions: the primary source is the same-origin /cdn/ gateway; the optional
 * `fallback` baseUrl points at GitHub Releases for archival / Node build-time reference
 * only (browsers have no Release fallback). Upstream artifacts use `.gz` names while the runtime expects
 * `.gz.bin`. Every file is verified against its pinned byte count and SHA-256.
 *
 * Node cannot fetch a relative /cdn/ URL without an origin. Set LEAN_ASSET_ORIGIN
 * (e.g. https://criticalthinking.de5.net) to use the deployed gateway during builds;
 * otherwise the build goes straight to the GitHub Release assets.
 * LEAN_ASSET_BASE_URL overrides the primary source entirely.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'wasm-lean4');
const loadManifest = (relativePath: string): ExtendedRuntimeManifest =>
  JSON.parse(readFileSync(path.join(root, relativePath), 'utf8')) as ExtendedRuntimeManifest;

const assetOrigin = process.env.LEAN_ASSET_ORIGIN?.trim();

const resolvePrimaryOverride = (manifestObj: ExtendedRuntimeManifest): string | undefined =>
  process.env.LEAN_ASSET_BASE_URL?.trim() ||
  (assetOrigin && manifestObj.primary.baseUrl.startsWith('/')
    ? new URL(manifestObj.primary.baseUrl, assetOrigin).href
    : undefined);

const manifest = loadManifest('config/lean4-runtime.json');
const primaryOverride = resolvePrimaryOverride(manifest);

const sha256 = (buffer: Buffer): string => createHash('sha256').update(buffer).digest('hex');

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * GitHub Release / 镜像在大规模并发下偶发连接重置或 5xx；
 * 单个源内重试，避免一次抖动就让整个构建失败。
 */
const fetchWithRetry = async (url: string, init?: RequestInit, attempts = 3): Promise<Response> => {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, init);
      if (response.status === 429 || response.status >= 500) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        console.warn(
          `warn   ${url} 第 ${attempt}/${attempts} 次请求失败：${errorMessage(error)}，重试`,
        );
        await sleep(attempt * 1000);
      }
    }
  }
  throw lastError;
};

const isValid = (file: string, asset: RuntimeAsset): boolean => {
  if (!existsSync(file)) return false;
  if (statSync(file).size !== asset.bytes) return false;
  return sha256(readFileSync(file)) === asset.sha256;
};

const verify = (asset: RuntimeAsset, data: Buffer): void => {
  const actualSha = sha256(data);
  if (data.length !== asset.bytes || actualSha !== asset.sha256) {
    throw new Error(
      `${asset.name} verification failed: ${data.length} bytes / ${actualSha}; ` +
        `expected ${asset.bytes} / ${asset.sha256}`,
    );
  }
};

/**
 * zstd 资产的原始字节仍在上游 GitHub Release（gzip）。下载后按清单校验上游 gzip，
 * 再解压、以 level 19 重新压缩，最后用交付哈希复核。这样 CI 不需要预上传 R2。
 */
const fetchUpstream = async (
  asset: RuntimeAsset,
  activeManifest: ExtendedRuntimeManifest,
): Promise<Buffer> => {
  if (!asset.upstream || !asset.upstreamBytes || !asset.upstreamSha256) {
    throw new Error(`${asset.name} 缺少 upstream 字段，无法生成 zstd 资产`);
  }
  const url = new URL(asset.upstream, activeManifest.fallback.baseUrl).href;
  const response = await fetchWithRetry(url, {
    headers: { 'Accept-Encoding': 'identity' },
    redirect: 'follow',
  });
  if (!response.ok) throw new Error(`upstream HTTP ${response.status}: ${url}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length !== asset.upstreamBytes || sha256(data) !== asset.upstreamSha256) {
    throw new Error(`${asset.name} 上游 gzip 校验失败`);
  }
  return data;
};

const toZstd = (asset: RuntimeAsset, upstream: Buffer): Buffer => {
  const raw = gunzipSync(upstream);
  const data = zstdCompressSync(raw, {
    params: { [zlibConstants.ZSTD_c_compressionLevel]: 19 },
  });
  if (raw.length !== asset.uncompressedBytes || sha256(raw) !== asset.uncompressedSha256) {
    throw new Error(`${asset.name} 解压后的字节数或 SHA-256 与清单不一致`);
  }
  verify(asset, data);
  return data;
};

const fetchFromSources = async (
  asset: RuntimeAsset,
  activeManifest: ExtendedRuntimeManifest,
  activePrimaryOverride: string | undefined,
): Promise<FetchedAsset> => {
  let lastError: unknown;
  // 未显式指定 LEAN_ASSET_ORIGIN / LEAN_ASSET_BASE_URL 时（CI/CD 与默认本地构建），
  // 优先走 GitHub Release（免 R2 读额度且海外 CI 内网直连），魔搭镜像仅作最后兜底。
  const candidates = assetSources(activeManifest, asset, activePrimaryOverride, {
    githubFirst: !activePrimaryOverride,
    includeMirror: true,
  }).filter((source) => /^https?:\/\//i.test(source.url));
  if (candidates.length === 0) {
    throw new Error(`no fetchable absolute source for ${asset.name}; set LEAN_ASSET_ORIGIN`);
  }
  for (const source of candidates) {
    try {
      const response = await fetchWithRetry(source.url, {
        headers: { 'Accept-Encoding': 'identity' },
        redirect: 'follow',
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = Buffer.from(await response.arrayBuffer());
      verify(asset, data);
      return { data, label: source.label };
    } catch (error) {
      lastError = error;
      console.warn(`warn   ${asset.name} <- ${source.label}: ${errorMessage(error)}`);
    }
  }
  throw new Error(`all sources failed for ${asset.name}: ${errorMessage(lastError)}`);
};

/**
 * 构建期在 Node 下额外尝试拉取 GitHub Release 中已预压好的同名 zstd 分片，
 * 避免直接回退 130MB gzip 现场重压缩；失败时记录告警并返回 null。
 */
const fetchPrecompressedFallback = async (
  asset: RuntimeAsset,
  activeManifest: ExtendedRuntimeManifest,
): Promise<FetchedAsset | null> => {
  if (!activeManifest.fallback?.baseUrl || !asset.name) return null;
  try {
    const url = new URL(asset.name, activeManifest.fallback.baseUrl).href;
    const response = await fetchWithRetry(url, {
      headers: { 'Accept-Encoding': 'identity' },
      redirect: 'follow',
    });
    if (!response.ok) {
      console.warn(
        `warn   ${asset.name} <- ${activeManifest.fallback.label} (precompressed): HTTP ${response.status}`,
      );
      return null;
    }
    const data = Buffer.from(await response.arrayBuffer());
    verify(asset, data);
    return { data, label: activeManifest.fallback.label };
  } catch (error) {
    console.warn(
      `warn   ${asset.name} <- ${activeManifest.fallback.label} (precompressed): ${errorMessage(error)}`,
    );
    return null;
  }
};

mkdirSync(outDir, { recursive: true });

let downloaded = 0;
let reused = 0;

const onDemandFilterImports = (process.env.LEAN_FETCH_WASM64_ONDEMAND_IMPORTS ?? '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

const downloadAssetToDisk = async (
  asset: RuntimeAsset,
  activeManifest: ExtendedRuntimeManifest,
  activePrimaryOverride: string | undefined,
): Promise<string> => {
  const target = path.join(outDir, asset.name);
  if (isValid(target, asset)) {
    reused += 1;
    console.log(`reuse  ${asset.name}`);
    return target;
  }

  let data: Buffer;
  let label = 'local';
  if (asset.local && existsSync(path.join(root, asset.local))) {
    data = readFileSync(path.join(root, asset.local));
    verify(asset, data);
  } else if (asset.encoding === 'zstd') {
    // 未显式指定主源覆盖时（默认 CI/CD 与本地构建），优先直接从 GitHub Release 拉取预压缩 zstd 分片，
    // 避免默认打魔搭或消耗 R2 额度；仅当显式覆盖主源或 GitHub Release 未命中时再走主源/魔搭与 gzip 转压。
    const precompressed = !activePrimaryOverride
      ? await fetchPrecompressedFallback(asset, activeManifest)
      : null;
    if (precompressed) {
      ({ data, label } = precompressed);
    } else {
      try {
        ({ data, label } = await fetchFromSources(asset, activeManifest, activePrimaryOverride));
      } catch (directError) {
        const fallbackPrecompressed = activePrimaryOverride
          ? await fetchPrecompressedFallback(asset, activeManifest)
          : null;
        if (fallbackPrecompressed) {
          ({ data, label } = fallbackPrecompressed);
        } else {
          if (!asset.upstream || !asset.upstreamBytes || !asset.upstreamSha256) {
            throw directError;
          }
          console.warn(
            `warn   ${asset.name} 预压缩直连未命中（${errorMessage(directError)}），回退上游 gzip 转压`,
          );
          data = toZstd(asset, await fetchUpstream(asset, activeManifest));
          label = 'upstream gzip -> zstd';
        }
      }
    }
  } else {
    ({ data, label } = await fetchFromSources(asset, activeManifest, activePrimaryOverride));
  }

  writeFileSync(target, data);
  downloaded += 1;
  console.log(`ok     ${asset.name} <- ${label}`);
  return target;
};

/** 按 `mathlib-ondemand-index.json.zst`（schema = 1）与 `.index.json` 筛选目标 import 闭包所需的最小分片集。 */
const selectOnDemandExtensionAssets = async (
  extension: ExtensionDescriptor,
  activeManifest: ExtendedRuntimeManifest,
  activePrimaryOverride: string | undefined,
): Promise<RuntimeAsset[]> => {
  const indexAsset = (extension.assets ?? []).find((asset) => asset.name.endsWith('.index.json'));
  const depIndexAsset = extension.depIndexAsset;
  if (!indexAsset || !depIndexAsset || onDemandFilterImports.length === 0) {
    return [...(extension.assets ?? []), ...(depIndexAsset ? [depIndexAsset] : [])];
  }

  const depTarget = await downloadAssetToDisk(depIndexAsset, activeManifest, activePrimaryOverride);
  const indexTarget = await downloadAssetToDisk(indexAsset, activeManifest, activePrimaryOverride);
  const depIndex = JSON.parse(
    zstdDecompressSync(readFileSync(depTarget)).toString('utf8'),
  ) as DepIndex;
  const packIndex = JSON.parse(readFileSync(indexTarget, 'utf8')) as PackIndex;
  const modulesMap = depIndex.modules ?? {};

  const selectedModules = new Set<string>();
  const stack = [...onDemandFilterImports];
  while (stack.length > 0) {
    const mod = stack.pop();
    if (!mod || selectedModules.has(mod)) continue;
    const entry = modulesMap[mod];
    if (!entry) continue;
    selectedModules.add(mod);
    for (const imp of entry.imports ?? []) {
      if (!selectedModules.has(imp)) stack.push(imp);
    }
  }

  const targetPaths = new Set<string>();
  const suffixes = ['.olean', '.olean.server', '.olean.private', '.ilean', '.ir', '.ir.sig'];
  for (const mod of selectedModules) {
    const stem = mod.replace(/\./g, '/');
    for (const suffix of suffixes) targetPaths.add(`${stem}${suffix}`);
  }

  const orderedChunks = [...(packIndex.chunks ?? [])].sort((a, b) => a.offset - b.offset);
  const neededChunkPaths = new Set<string>();
  for (const file of packIndex.files ?? []) {
    if (!targetPaths.has(file.path)) continue;
    const fileEnd = file.offset + file.bytes;
    for (const chunk of orderedChunks) {
      const chunkEnd = chunk.offset + chunk.uncompressedBytes;
      if (chunkEnd <= file.offset) continue;
      if (chunk.offset >= fileEnd) break;
      neededChunkPaths.add(chunk.path);
    }
  }

  const selectedChunks = (extension.assets ?? []).filter(
    (asset) =>
      asset.name !== indexAsset.name &&
      (neededChunkPaths.has(asset.name) || neededChunkPaths.has(asset.name.replace(/\.bin$/, ''))),
  );
  console.log(
    `filter ${extension.id} (on-demand): ${onDemandFilterImports.join(', ')} -> ${selectedModules.size} modules, ${selectedChunks.length}/${(extension.assets ?? []).length - 1} chunks`,
  );
  return selectedChunks;
};

/**
 * 扩展包默认不进构建目录：线上由编辑器按需从 R2 拉取。
 * 浏览器 E2E 需要真实编译 Std / Batteries 课程，CI 里用 LEAN_FETCH_EXTENSIONS=1 临时放进
 * public/wasm-lean4，让本地网关能像生产 /cdn 一样提供分片；这些文件只进 CI 工件，不参与部署。
 */
const extensionAssets: RuntimeAsset[] =
  process.env.LEAN_FETCH_EXTENSIONS === '1'
    ? (manifest.extensions ?? []).flatMap((extension) => extension.assets ?? [])
    : [];
const wasm64Manifest =
  process.env.LEAN_FETCH_WASM64 === '1' ? loadManifest('config/lean4-wasm64-runtime.json') : null;
const wasm64PrimaryOverride = wasm64Manifest ? resolvePrimaryOverride(wasm64Manifest) : undefined;
const wasm64ExtensionAssets: RuntimeAsset[] = [];
if (wasm64Manifest && process.env.LEAN_FETCH_WASM64_EXTENSIONS === '1') {
  for (const extension of wasm64Manifest.extensions ?? []) {
    if (extension.mode === 'on-demand' && onDemandFilterImports.length > 0) {
      wasm64ExtensionAssets.push(
        ...(await selectOnDemandExtensionAssets(extension, wasm64Manifest, wasm64PrimaryOverride)),
      );
    } else {
      wasm64ExtensionAssets.push(
        ...(extension.assets ?? []),
        ...(extension.depIndexAsset ? [extension.depIndexAsset] : []),
      );
    }
  }
}
const prepareGroups: PrepareGroup[] = [
  {
    manifest,
    primaryOverride,
    assets: [...manifest.assets, ...extensionAssets],
  },
  ...(wasm64Manifest
    ? [
        {
          manifest: wasm64Manifest,
          primaryOverride: wasm64PrimaryOverride,
          assets: [...wasm64Manifest.assets, ...wasm64ExtensionAssets],
        },
      ]
    : []),
];
const totalAssets = prepareGroups.reduce((sum, group) => sum + group.assets.length, 0);

for (const group of prepareGroups) {
  for (const asset of group.assets) {
    await downloadAssetToDisk(asset, group.manifest, group.primaryOverride);
  }
}

const primary = primaryOverride ?? manifest.primary.baseUrl;
console.log(
  `\nLean Init runtime ready: ${downloaded} downloaded, ${reused} reused, ${totalAssets} total.` +
    `\nprimary: ${manifest.primary.label} (${primary}); fallback: ${manifest.fallback.label}`,
);
