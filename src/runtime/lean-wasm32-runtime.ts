/**
 * 自研 wasm32 运行时资产加载器：读取 config/lean4-runtime.json，逐个校验字节数与 SHA-256，
 * 解压 zstd 分片，经 CacheStorage 流式编译 wasm 并通过 OPFS 持久化 Init 分片。
 *
 * 与 Service Worker 协同：
 * - `ranged: true` 资产优先请求 `/wasm-lean4/<name>?v=<sha256>`，由 `sw.ts` 并发分片下载并向
 *   页面回传实时进度（Playground 与课程页进度条沿用同一套机制）；
 * - 扩展包（Std / Batteries）由 `runtime-extensions.ts` 预热到 OPFS 或 SAB 后通过
 *   `extensionPacks` 传入，这里直接并入 `library` / `opfsPacks` 交由 Worker 统一懒挂载。
 */
import manifestJson from '../../config/lean4-runtime.json';
import { createAssetLoaderPool, type AssetLoaderPool } from './asset-loader-pool';
import { readSourcePreference } from './asset-source';
import { runtimeCacheName } from './runtime-cache-names';
import {
  assetSources,
  pickClientLanguages,
  resolveSourceGroup,
  type RuntimeAsset,
  type RuntimeManifest,
} from './asset-sources.mjs';
import { normalizeChunkLogicalName } from './lean-library-mount';
import type { ZstdDecoder } from './lean-wasm64-runtime';
import {
  isOpfsPackRef,
  openOpfsPackStore,
  pruneStaleNamespaces,
  type OpfsPackRef,
  type OpfsStorageLike,
} from './opfs-pack-store';
import type { ExtensionPacks } from './runtime-extensions';

export type Wasm32Asset = {
  readonly name: string;
  readonly key: string;
  readonly source?: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly contentType?: string;
  readonly ranged?: boolean;
  readonly encoding?: 'zstd';
  readonly uncompressedBytes?: number;
  readonly uncompressedSha256?: string;
};

export type Wasm32Manifest = {
  readonly revision?: string;
  readonly cacheKey: string;
  readonly runtime: string;
  readonly bucket?: string;
  readonly primary?: { readonly label: string; readonly baseUrl: string };
  readonly fallback?: { readonly label: string; readonly baseUrl: string };
  readonly mirror?: { readonly label: string; readonly baseUrl: string; readonly prefix?: string };
  readonly assets: readonly Wasm32Asset[];
};

export const wasm32Manifest = manifestJson as unknown as Wasm32Manifest;

export const WASM32_GLUE = 'lean.mjs';
export const WASM32_WASM = 'lean.wasm.gz.bin';
export const WASM32_INDEX = 'lean-init.index.json';

export type LoadedWasm32Runtime = {
  /** 未适配的上游 lean.mjs 原文；每个进程按需以不同 poolSize 适配成 Blob URL。 */
  readonly glueText: string;
  readonly wasmModule: WebAssembly.Module;
  /** index.json 与回退到 SharedArrayBuffer 承载的分片（含扩展库索引）。 */
  readonly library: Record<string, Uint8Array>;
  /** 落盘在 OPFS 的解压后分片引用（Init + 扩展库）。 */
  readonly opfsPacks?: Record<string, OpfsPackRef>;
  dispose(): void;
};

export type LoadWasm32Options = {
  readonly manifest?: Wasm32Manifest;
  readonly extensionPacks?: ExtensionPacks;
  readonly fetchImpl?: typeof fetch;
  readonly createZstd?: () => Promise<ZstdDecoder>;
  readonly createAssetLoaderPool?: () => AssetLoaderPool;
  readonly opfsStorage?: OpfsStorageLike;
  readonly onStage?: (stage: string) => void;
  readonly concurrency?: number;
  readonly assetTimeoutMs?: number;
};

const DEFAULT_ASSET_TIMEOUT_MS = 60 * 60_000;

const toHex = (digest: ArrayBuffer): string =>
  [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('');

const sha256Of = async (bytes: Uint8Array): Promise<string> =>
  toHex(await crypto.subtle.digest('SHA-256', bytes as BufferSource));

const defaultZstd = async (): Promise<ZstdDecoder> => {
  const url = new URL('/vendor/zstddec.mjs', globalThis.location.origin).href;
  const { ZSTDDecoder } = (await import(/* @vite-ignore */ url)) as {
    ZSTDDecoder: new () => ZstdDecoder & { init(): Promise<void> };
  };
  const decoder = new ZSTDDecoder();
  await decoder.init();
  return decoder;
};

export const wasm32AssetUrl = (manifest: Wasm32Manifest, asset: Wasm32Asset): string =>
  asset.ranged ? `/wasm-lean4/${asset.name}?v=${asset.sha256}` : wasm32CdnUrl(manifest, asset);

export const wasm32CdnUrl = (manifest: Wasm32Manifest, asset: Wasm32Asset): string =>
  `/cdn/${asset.key}?r=${manifest.cacheKey}&h=${asset.sha256.slice(0, 12)}`;

const resolveWasm32Domestic = async (): Promise<boolean> => {
  let timeZone: string | null = null;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    // 隐私模式或裁剪 Intl 实现没有时区：按海外处理，默认 R2。
  }
  const nav = (globalThis as { navigator?: { languages?: readonly string[]; language?: string } })
    .navigator;
  const languages = pickClientLanguages(undefined, nav?.languages, nav?.language);
  return resolveSourceGroup(await readSourcePreference(), languages, timeZone) === 'domestic';
};

export const wasm32CandidateUrls = (
  manifest: Wasm32Manifest,
  asset: Wasm32Asset,
  domestic: boolean,
): string[] => {
  const urls: string[] = [];
  if (asset.ranged) urls.push(wasm32AssetUrl(manifest, asset));

  const fallbackBase = manifest.fallback?.baseUrl;
  const normalized: RuntimeManifest = {
    revision: manifest.revision ?? manifest.cacheKey,
    cacheKey: manifest.cacheKey,
    runtime: manifest.runtime,
    bucket: manifest.bucket ?? '',
    primary: manifest.primary ?? { label: 'Pages Functions (R2)', baseUrl: '/cdn/' },
    fallback: manifest.fallback ?? { label: 'GitHub release', baseUrl: '' },
    ...(manifest.mirror ? { mirror: manifest.mirror } : {}),
    assets: [],
  };
  const resolved = assetSources(
    normalized,
    asset as unknown as RuntimeAsset,
    undefined,
    domestic ? { mirrorFirst: true } : { includeMirror: true },
  );
  for (const source of resolved) {
    // GitHub Release 没有 CORS 响应头，浏览器侧绝不请求。
    if (fallbackBase && source.url.startsWith(fallbackBase)) continue;
    if (!urls.includes(source.url)) urls.push(source.url);
  }
  const cdn = wasm32CdnUrl(manifest, asset);
  const cdnIndex = urls.findIndex((url) => url.startsWith(`/cdn/${asset.key}`));
  if (cdnIndex >= 0) urls[cdnIndex] = cdn;
  else urls.push(cdn);
  return urls;
};

const openRuntimeCache = async (cacheKey: string): Promise<Cache | null> => {
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open(runtimeCacheName('wasm32', cacheKey));
  } catch {
    return null;
  }
};

const rawWasmCacheUrl = (sha256: string): string => `/wasm-lean4/lean.wasm?h=${sha256}`;

const compileFromRawCache = async (
  cached: Response,
  expectedBytes: number,
): Promise<WebAssembly.Module | undefined> => {
  const contentType = cached.headers.get('content-type') ?? '';
  const contentLength = Number(cached.headers.get('content-length') ?? 0);
  if (!contentType.includes('application/wasm') || contentLength !== expectedBytes) {
    return undefined;
  }
  const fallbackResp = cached.clone();
  if (typeof WebAssembly.compileStreaming === 'function') {
    try {
      return await WebAssembly.compileStreaming(cached);
    } catch {
      // 流式编译失败时退回读取字节校验后编译。
    }
  }
  try {
    const buffer = await fallbackResp.arrayBuffer();
    if (buffer.byteLength !== expectedBytes) return undefined;
    return await WebAssembly.compile(buffer);
  } catch {
    return undefined;
  }
};

const share = (bytes: Uint8Array): Uint8Array => {
  const shared = new Uint8Array(new SharedArrayBuffer(bytes.byteLength));
  shared.set(bytes);
  return shared;
};

const transferableBuffer = (bytes: Uint8Array): ArrayBuffer =>
  bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? (bytes.buffer as ArrayBuffer)
    : (bytes.slice().buffer as ArrayBuffer);

const isPackAsset = (name: string): boolean =>
  /\.(?:gz|zst)\.bin$/.test(name) && name.includes('.pack.');

export const loadWasm32Runtime = async (
  options: LoadWasm32Options = {},
): Promise<LoadedWasm32Runtime> => {
  const manifest = options.manifest ?? wasm32Manifest;
  const fetchImpl = options.fetchImpl ?? fetch;
  const cache = await openRuntimeCache(manifest.cacheKey);
  const opfsStore = await openOpfsPackStore(`wasm32-${manifest.cacheKey}`, options.opfsStorage);
  if (opfsStore) {
    void pruneStaleNamespaces('wasm32-', opfsStore.dir, options.opfsStorage).catch(() => undefined);
  }
  const domestic = await resolveWasm32Domestic();
  let zstdPromise: Promise<ZstdDecoder> | undefined;
  const zstd = (): Promise<ZstdDecoder> => (zstdPromise ??= (options.createZstd ?? defaultZstd)());
  let workerPool: AssetLoaderPool | null = null;
  if (
    options.createAssetLoaderPool ||
    (!options.createZstd && !options.opfsStorage && typeof Worker === 'function')
  ) {
    try {
      workerPool = (options.createAssetLoaderPool ?? createAssetLoaderPool)();
    } catch {
      workerPool = null;
    }
  }

  const verifyDelivered = async (asset: Wasm32Asset, bytes: Uint8Array): Promise<boolean> =>
    bytes.byteLength === asset.bytes && (await sha256Of(bytes)) === asset.sha256;

  const fetchVerifiedAsset = async (
    asset: Wasm32Asset,
    skipCachePut: boolean,
  ): Promise<Uint8Array> => {
    const cdnUrl = wasm32CdnUrl(manifest, asset);
    if (cache) {
      try {
        const hit = await cache.match(cdnUrl);
        if (hit) {
          const cached = new Uint8Array(await hit.arrayBuffer());
          if (await verifyDelivered(asset, cached)) return cached;
          await cache.delete(cdnUrl);
        }
      } catch {
        // CacheStorage 异常不阻断网络下载。
      }
    }

    const errors: string[] = [];
    const assetTimeoutMs = options.assetTimeoutMs ?? DEFAULT_ASSET_TIMEOUT_MS;
    for (const url of wasm32CandidateUrls(manifest, asset, domestic)) {
      const sameOrigin = url.startsWith('/');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), assetTimeoutMs);
      try {
        const response = await fetchImpl(url, {
          redirect: sameOrigin ? 'error' : 'follow',
          signal: controller.signal,
        });
        if (!response.ok) {
          errors.push(`${url}: HTTP ${response.status}`);
          continue;
        }
        if (sameOrigin && (response.headers.get('content-type') ?? '').includes('text/html')) {
          errors.push(`${url}: SPA HTML fallback`);
          continue;
        }
        const delivered = new Uint8Array(await response.arrayBuffer());
        if (delivered.byteLength !== asset.bytes) {
          errors.push(`${url}: length ${delivered.byteLength} != ${asset.bytes}`);
          continue;
        }
        if ((await sha256Of(delivered)) !== asset.sha256) {
          errors.push(`${url}: SHA-256 mismatch`);
          continue;
        }
        if (cache && !skipCachePut) {
          try {
            await cache.put(
              cdnUrl,
              new Response(delivered as unknown as BodyInit, {
                headers: { 'Content-Type': 'application/octet-stream' },
              }),
            );
          } catch {
            // 配额满或隐私模式写缓存失败时仍正常启动。
          }
        }
        return delivered;
      } catch (error) {
        errors.push(
          controller.signal.aborted
            ? `${url}: timeout after ${assetTimeoutMs}ms`
            : `${url}: ${error instanceof Error ? error.message : String(error)}`,
        );
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error(`wasm32 资产 ${asset.name} 所有源均失败: ${errors.join(' | ')}`);
  };

  const decodeZstd = async (asset: Wasm32Asset, skipCachePut: boolean): Promise<Uint8Array> => {
    const expected = asset.uncompressedBytes;
    const expectedHash = asset.uncompressedSha256;
    if (expected === undefined || expectedHash === undefined) {
      throw new Error(`wasm32 资产 ${asset.name} 缺少解压回执`);
    }
    const decoder = await zstd();
    const decoded = await (async () => {
      const delivered = await fetchVerifiedAsset(asset, skipCachePut);
      return decoder.decode(delivered, expected);
    })();
    if (decoded.byteLength !== expected || (await sha256Of(decoded)) !== expectedHash) {
      throw new Error(`wasm32 资产 ${asset.name} 解压后校验失败`);
    }
    return decoded;
  };

  const download = async (asset: Wasm32Asset, skipCachePut: boolean): Promise<Uint8Array> => {
    options.onStage?.(asset.name);
    if (asset.encoding !== 'zstd') return fetchVerifiedAsset(asset, skipCachePut);
    return decodeZstd(asset, skipCachePut);
  };

  let wasmModule: WebAssembly.Module | undefined;
  let glueText: string | undefined;
  const library: Record<string, Uint8Array> = {};
  const opfsPacks: Record<string, OpfsPackRef> = {};

  const processAsset = async (asset: Wasm32Asset): Promise<void> => {
    if (asset.name === 'producer-receipt.json') return;
    if (asset.name === WASM32_WASM) {
      const rawHash = asset.uncompressedSha256;
      const rawBytes = asset.uncompressedBytes;
      const rawKey =
        cache && rawHash !== undefined && rawBytes !== undefined
          ? rawWasmCacheUrl(rawHash)
          : undefined;
      if (cache && rawKey && rawBytes !== undefined) {
        try {
          const cachedRaw = await cache.match(rawKey);
          if (cachedRaw) {
            options.onStage?.('compile');
            const compiled = await compileFromRawCache(cachedRaw, rawBytes);
            if (compiled) {
              wasmModule = compiled;
              return;
            }
            await cache.delete(rawKey);
          }
        } catch {
          // CacheStorage 异常时回退到正常下载与编译。
        }
      }

      const canCacheRaw = Boolean(cache && rawKey && rawBytes !== undefined);
      let bytes: Uint8Array;
      if (asset.encoding === 'zstd' && workerPool) {
        if (rawBytes === undefined || rawHash === undefined) {
          throw new Error(`wasm32 资产 ${asset.name} 缺少解压回执`);
        }
        options.onStage?.(asset.name);
        const compressed = await fetchVerifiedAsset(asset, canCacheRaw);
        const decoded = await workerPool.decode({
          compressed: transferableBuffer(compressed),
          expectedBytes: rawBytes,
          expectedSha256: rawHash,
          logicalName: asset.name,
          opfsNamespace: null,
        });
        if (!decoded.raw) throw new Error(`wasm32 资产 ${asset.name} 解压结果缺失`);
        bytes = new Uint8Array(decoded.raw);
      } else {
        bytes = await download(asset, canCacheRaw);
      }
      options.onStage?.('compile');
      if (canCacheRaw) {
        try {
          await cache!.put(
            rawKey!,
            new Response(bytes as unknown as BodyInit, {
              headers: {
                'Content-Type': 'application/wasm',
                'Content-Length': String(bytes.byteLength),
              },
            }),
          );
          if (typeof WebAssembly.compileStreaming === 'function') {
            const stored = await cache!.match(rawKey!);
            if (stored) {
              try {
                wasmModule = await WebAssembly.compileStreaming(stored);
                return;
              } catch {
                // 回退到 WebAssembly.compile。
              }
            }
          }
        } catch {
          // 配额满或隐私模式写缓存失败时仍正常编译启动。
        }
      }
      wasmModule = await WebAssembly.compile(bytes as BufferSource);
      return;
    }
    if (asset.name === WASM32_GLUE) {
      glueText = new TextDecoder().decode(await download(asset, false));
      return;
    }
    if (asset.name.endsWith('.index.json')) {
      library[asset.name] = share(await download(asset, false));
      return;
    }
    if (isPackAsset(asset.name)) {
      const logicalName = normalizeChunkLogicalName(asset.name);
      const hasReceipt =
        asset.uncompressedBytes !== undefined && asset.uncompressedSha256 !== undefined;
      if (opfsStore && hasReceipt) {
        const hit = await opfsStore.has(
          logicalName,
          asset.uncompressedSha256!,
          asset.uncompressedBytes!,
        );
        if (hit) {
          options.onStage?.(asset.name);
          opfsPacks[logicalName] = hit;
          return;
        }
      }
      if (asset.encoding === 'zstd' && workerPool && hasReceipt) {
        options.onStage?.(asset.name);
        const compressed = await fetchVerifiedAsset(asset, Boolean(opfsStore));
        const decoded = await workerPool.decode({
          compressed: transferableBuffer(compressed),
          expectedBytes: asset.uncompressedBytes!,
          expectedSha256: asset.uncompressedSha256!,
          logicalName,
          opfsNamespace: opfsStore?.dir ?? null,
        });
        if (decoded.pack) {
          opfsPacks[logicalName] = decoded.pack;
          return;
        }
        if (!decoded.raw) throw new Error(`wasm32 资产 ${asset.name} 解压结果缺失`);
        library[logicalName] = share(new Uint8Array(decoded.raw));
        return;
      }
      const bytes = await download(asset, Boolean(opfsStore && hasReceipt));
      if (opfsStore && asset.uncompressedSha256 !== undefined) {
        try {
          opfsPacks[logicalName] = await opfsStore.write(
            logicalName,
            asset.uncompressedSha256,
            bytes,
          );
          return;
        } catch {
          // OPFS 写入失败自动降级回 SharedArrayBuffer。
        }
      }
      library[logicalName] = share(bytes);
      return;
    }
    await download(asset, false);
  };

  try {
    const queue = [...manifest.assets];
    const workerCount = Math.max(1, Math.min(options.concurrency ?? 4, queue.length));
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        for (let asset = queue.shift(); asset; asset = queue.shift()) {
          await processAsset(asset);
        }
      }),
    );

    if (!wasmModule) throw new Error(`wasm32 资产 ${WASM32_WASM} 缺失`);
    if (!glueText) throw new Error(`wasm32 资产 ${WASM32_GLUE} 缺失`);
    if (!library[WASM32_INDEX]) throw new Error(`wasm32 资产 ${WASM32_INDEX} 缺失`);

    // 合并已由 runtime-extensions.ts 下载/持久化的扩展包（Std / Batteries）。
    if (options.extensionPacks) {
      for (const [name, value] of Object.entries(options.extensionPacks)) {
        if (isOpfsPackRef(value)) {
          opfsPacks[name] = value;
        } else {
          library[name] = new Uint8Array(value);
        }
      }
    }
  } catch (error) {
    for (const key of Object.keys(library)) delete library[key];
    for (const key of Object.keys(opfsPacks)) delete opfsPacks[key];
    throw error;
  } finally {
    workerPool?.dispose();
    zstdPromise = undefined;
  }

  return {
    glueText,
    wasmModule,
    library,
    ...(Object.keys(opfsPacks).length > 0 ? { opfsPacks } : {}),
    dispose: () => {
      for (const key of Object.keys(library)) delete library[key];
      for (const key of Object.keys(opfsPacks)) delete opfsPacks[key];
    },
  };
};
