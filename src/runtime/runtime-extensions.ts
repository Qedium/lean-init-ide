import runtimeManifest from '../../config/lean4-runtime.json';
import wasm64RuntimeManifest from '../../config/lean4-wasm64-runtime.json';
import {
  createZstdDecoder,
  decodeCompressedAsset,
  sha256Hex,
  type ZstdDecoder,
} from './asset-loader-core';
import { createAssetLoaderPool, type AssetLoaderPool } from './asset-loader-pool';
import type { AssetSourcePreference } from './asset-source';
import { browserAssetSources, isR2DirectUrl, type SourceMode } from './asset-sources';
import {
  parsePackIndexJson,
  parseRuntimeExtensionsManifest,
  type ExtensionManifestAsset,
  type PackIndex,
  type RuntimeArch,
  type RuntimeExtensionId,
  type RuntimeExtensionManifest,
  type RuntimeExtensionsManifest,
} from './manifest-schema';
import { isMathlibImport, parseLeanImports } from './mathlib-on-demand';
import {
  acquireOpfsNamespaceLock,
  attachOpfsNamespaceLease,
  openOpfsPackStore,
  pruneStaleNamespaces,
  type OpfsPackRef,
  type OpfsStorageLike,
} from './opfs-pack-store';
import {
  CN_MIRROR_TIMEOUT_MS,
  getLocalTimeZone,
  invalidateCnMirrorUrl,
  isCnMirrorFallbackEscalated,
  markCnMirrorFallbackEscalated,
  readSourceModePreference,
  resolveCnMirrorPolicy,
  resolveCnMirrorUrl,
} from '../sw/cn-mirror';
import { downloadRanges, downloadStream } from '../sw/sw-download';

export type { RuntimeArch, RuntimeExtensionId } from './manifest-schema';

/**
 * 扩展库（Std / Batteries / Mathlib）的按需下载与 OPFS 持久化：
 *
 * 扩展包与 Init 使用同一种索引格式：<name>.index.json + 若干 zstd chunk。
 * - `.index.json`（< 1 MiB）保留在 SharedArrayBuffer 中传递给 Worker；
 * - `.pack` 分片优先解压并校验后落盘 OPFS（`lean-packs-v1/ext-<arch>`），返回 `OpfsPackRef`，
 *   立刻释放压缩包与解压后的数百 MB 缓冲；仅当 OPFS 不可用或写入失败时才退回 SharedArrayBuffer。
 */

export type RuntimeExtension = RuntimeExtensionManifest & {
  /** 扩展包只对指定架构有效；wasm32 的 Std 是 32 位 olean，wasm64 不能复用。 */
  arch: RuntimeArch;
};

export type ExtensionPackValue = ArrayBufferLike | OpfsPackRef;

export type ExtensionPacks = Record<string, ExtensionPackValue>;

const wasm32Manifest = parseRuntimeExtensionsManifest(runtimeManifest, 'wasm32 清单');
const wasm64Manifest = parseRuntimeExtensionsManifest(wasm64RuntimeManifest, 'wasm64 清单');

/**
 * 两个运行时的可选库合并成一份目录：按钮按架构过滤，同一个 id 在不同架构下
 * 指向不同的 olean 包（wasm32 flags=0，wasm64 官方 GMP flags=1）。
 */
export const runtimeExtensions: RuntimeExtension[] = [
  ...(wasm32Manifest.extensions ?? []).map((extension) => ({
    ...extension,
    arch: 'wasm32' as const,
  })),
  ...(wasm64Manifest.extensions ?? []).map((extension) => ({
    ...extension,
    arch: 'wasm64' as const,
  })),
];

export const runtimeExtensionsFor = (arch: RuntimeArch): RuntimeExtension[] =>
  runtimeExtensions.filter((extension) => extension.arch === arch);

export const onDemandExtensionsFor = (arch: RuntimeArch): RuntimeExtension[] =>
  runtimeExtensions.filter(
    (extension) => extension.arch === arch && extension.mode === 'on-demand',
  );

export const extensionById = (id: RuntimeExtensionId, arch: RuntimeArch = 'wasm32') =>
  runtimeExtensions.find((extension) => extension.id === id && extension.arch === arch) ??
  runtimeExtensions.find((extension) => extension.id === id);

const MATHLIB_PRIORITY: readonly RuntimeExtensionId[] = [
  'mathlib-full',
  'mathlib-core-tactics',
  'mathlib',
];

/** 在指定架构下挑选当前已发布的最佳 Mathlib 扩展（优先全量按需 > 核心策略 > 教学子集）。 */
export const preferredMathlibExtensionId = (
  arch: RuntimeArch = 'wasm64',
): RuntimeExtensionId | undefined =>
  MATHLIB_PRIORITY.find((id) => extensionById(id, arch)?.arch === arch);

/** 把依赖闭包展开，例如 Batteries 需要先挂 Std、Mathlib 需要先挂 Lean 核心。 */
export const resolveExtensionIds = (
  ids: Iterable<RuntimeExtensionId>,
  arch: RuntimeArch = 'wasm32',
): RuntimeExtensionId[] => {
  const resolved = new Set<RuntimeExtensionId>();
  const visit = (id: RuntimeExtensionId) => {
    if (resolved.has(id)) return;
    const extension = extensionById(id, arch);
    if (!extension || extension.arch !== arch) return;
    resolved.add(id);
    for (const dependency of extension.requires) visit(dependency);
  };
  for (const id of ids) visit(id);
  return [...resolved];
};

const matchesImportPrefix = (moduleName: string, prefix: string): boolean =>
  moduleName === prefix || moduleName.startsWith(`${prefix}.`);

const W32_IMPORT_PREFIX_MAP: ReadonlyArray<readonly [string, RuntimeExtensionId]> = [
  ['Batteries', 'batteries'],
  ['Std', 'std'],
  ['InitReal', 'init-real'],
  ['TeachTactics', 'teaching-tactics'],
  ['Aesop', 'aesop'],
  ['Plausible', 'plausible'],
];

/** 判断 Lean 源码顶部是否导入了 Mathlib 家族模块（Mathlib / Aesop / Qq / ProofWidgets / Plausible）。 */
export const codeImportsMathlib = (code: string): boolean =>
  parseLeanImports(code).some(
    (mod) =>
      matchesImportPrefix(mod, 'Mathlib') ||
      matchesImportPrefix(mod, 'Qq') ||
      matchesImportPrefix(mod, 'ProofWidgets'),
  );

/**
 * 解析源码顶部 `import` 语句并按目标架构展开全部传递依赖扩展 ID。
 * 覆盖 wasm32（std / batteries / init-real / teaching-tactics / aesop / plausible）
 * 与 wasm64（std / mathlib-full）。
 */
export const inferExtensionsFromImports = (
  code: string,
  arch: RuntimeArch = 'wasm32',
): RuntimeExtensionId[] => {
  const imports = parseLeanImports(code);
  if (imports.length === 0) return [];
  const requested = new Set<RuntimeExtensionId>();
  const mathlibId = preferredMathlibExtensionId(arch);
  for (const mod of imports) {
    if (arch === 'wasm64') {
      if (isMathlibImport(mod) && mathlibId) {
        requested.add(mathlibId);
      } else if (matchesImportPrefix(mod, 'Std')) {
        requested.add('std');
      }
    } else {
      for (const [prefix, extId] of W32_IMPORT_PREFIX_MAP) {
        if (matchesImportPrefix(mod, prefix)) {
          requested.add(extId);
        }
      }
    }
  }
  return resolveExtensionIds(requested, arch);
};

const toSharedBuffer = (bytes: Uint8Array): SharedArrayBuffer => {
  const shared = new Uint8Array(new SharedArrayBuffer(bytes.byteLength));
  shared.set(bytes);
  return shared.buffer;
};

/** 小并发执行器：先启动 limit 个 worker，任一失败后等待其余任务收尾再抛出首个错误。 */
export const runWithConcurrency = async <T>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<void>,
): Promise<void> => {
  if (items.length === 0) return;
  let next = 0;
  let hasFailure = false;
  let failure: unknown;
  const workers = Array.from({ length: Math.min(Math.max(1, limit), items.length) }, async () => {
    for (;;) {
      if (hasFailure) return;
      const index = next;
      next += 1;
      if (index >= items.length) return;
      try {
        await task(items[index]!);
      } catch (error) {
        if (!hasFailure) {
          hasFailure = true;
          failure = error;
        }
        return;
      }
    }
  });
  await Promise.all(workers);
  if (hasFailure) throw failure;
};

/** 转移给 Worker 前确保拿到独立 ArrayBuffer；zstd 下载结果通常是整块缓冲。 */
const transferableBuffer = (bytes: Uint8Array): ArrayBuffer =>
  bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? (bytes.buffer as ArrayBuffer)
    : bytes.slice().buffer;

const RANGE_THRESHOLD_BYTES = 2 * 1024 * 1024;
const EXTENSION_CHUNK_BYTES = 2 * 1024 * 1024;

const mergeParts = (parts: readonly ArrayBuffer[], expectedBytes: number): Uint8Array => {
  if (parts.length === 1 && parts[0]!.byteLength === expectedBytes) {
    return new Uint8Array(parts[0]!);
  }
  const combined = new Uint8Array(expectedBytes);
  let offset = 0;
  for (const part of parts) {
    if (offset + part.byteLength > expectedBytes) {
      throw new Error(`chunk overflow: ${offset + part.byteLength} > ${expectedBytes}`);
    }
    combined.set(new Uint8Array(part), offset);
    offset += part.byteLength;
  }
  if (offset !== expectedBytes) {
    throw new Error(`${offset} bytes`);
  }
  return combined;
};

const withContentHash = (url: string, sha256: string): string => {
  const hash = sha256.slice(0, 12);
  if (!hash) return url;
  return `${url}${url.includes('?') ? '&' : '?'}h=${hash}`;
};

/** 保留兼容导出：浏览器端已剥离无 CORS 的魔搭直连，统一走同源 `/cdn/`。 */
export const extensionMirrorFirst = (
  mode: AssetSourcePreference,
  acceptLanguage: string | null,
  timeZone: string | null,
): boolean => {
  void mode;
  void acceptLanguage;
  void timeZone;
  return false;
};

const fetchAsset = async (
  asset: ExtensionManifestAsset,
  manifest: RuntimeExtensionsManifest,
  onChunkProgress?: (loaded: number) => void,
  fetchImpl?: typeof fetch,
  sourceMode?: SourceMode | null,
): Promise<Uint8Array> => {
  const resolved = browserAssetSources(manifest, { ...asset, encoding: 'zstd' }, undefined, {
    preferCdn: sourceMode === 'cdn',
  });
  const sources = resolved.map((source) =>
    source.url.startsWith(`/cdn/${asset.key}`)
      ? { ...source, url: withContentHash(source.url, asset.sha256) }
      : source,
  );
  const cdnFallbackUrl = sources.find((source) => source.url.startsWith('/cdn/'))?.url;
  const mirrorPolicy = resolveCnMirrorPolicy(
    sourceMode,
    getLocalTimeZone(),
    isCnMirrorFallbackEscalated(),
  );
  let mirrorAttempted = false;

  const tryCnMirror = async (controller: AbortController): Promise<Uint8Array | null> => {
    if (!cdnFallbackUrl || asset.bytes <= RANGE_THRESHOLD_BYTES || mirrorAttempted) return null;
    mirrorAttempted = true;
    const mirrorUrl = await resolveCnMirrorUrl(cdnFallbackUrl, {
      ...(fetchImpl ? { fetchImpl } : {}),
      signal: controller.signal,
      timeoutMs: CN_MIRROR_TIMEOUT_MS,
      ...(sourceMode !== undefined ? { sourceMode } : {}),
    });
    if (!mirrorUrl) return null;
    try {
      const mirrorParts = await downloadStream({
        url: mirrorUrl,
        total: asset.bytes,
        timeoutMs: 120_000,
        stallTimeoutMs: 25_000,
        retries: 1,
        anonymousCors: true,
        signal: controller.signal,
        onProgress: (progress) => onChunkProgress?.(progress.loaded),
        ...(fetchImpl ? { fetchImpl } : {}),
      });
      const mirrorBytes = mergeParts(mirrorParts, asset.bytes);
      if ((await sha256Hex(mirrorBytes as BufferSource)) === asset.sha256) {
        markCnMirrorFallbackEscalated();
        return mirrorBytes;
      }
      invalidateCnMirrorUrl(cdnFallbackUrl);
    } catch (mirrorError) {
      if (controller.signal.aborted) throw mirrorError;
      invalidateCnMirrorUrl(cdnFallbackUrl);
      // 魔搭二跳直连不可用或校验失败时静默回退到 R2 直连 / 同源 /cdn/ 分片下载。
    }
    return null;
  };

  if (mirrorPolicy === 'eager') {
    const mirrorBytes = await tryCnMirror(new AbortController());
    if (mirrorBytes) return mirrorBytes;
  }

  let primaryError: unknown;
  let lastError: unknown;
  for (const source of sources) {
    const controller = new AbortController();
    const isSameOrigin = source.url.startsWith('/');
    const isDirectR2 = isR2DirectUrl(source.url);
    const useRanges = (isSameOrigin || isDirectR2) && asset.bytes > RANGE_THRESHOLD_BYTES;
    try {
      const parts = useRanges
        ? await downloadRanges({
            url: source.url,
            total: asset.bytes,
            chunkBytes: EXTENSION_CHUNK_BYTES,
            parallel: 3,
            timeoutMs: 45_000,
            retries: mirrorPolicy === 'on-failure' && isDirectR2 ? 1 : 3,
            minSplitBytes: 512 * 1024,
            maxSplitDepth: 2,
            anonymousCors: isDirectR2,
            signal: controller.signal,
            onProgress: (progress) => onChunkProgress?.(progress.loaded),
            ...(fetchImpl ? { fetchImpl } : {}),
          })
        : await downloadStream({
            url: source.url,
            total: asset.bytes,
            timeoutMs: isSameOrigin ? 30_000 : 20_000,
            retries: isSameOrigin ? 3 : 1,
            anonymousCors: !isSameOrigin,
            signal: controller.signal,
            onProgress: (progress) => onChunkProgress?.(progress.loaded),
            ...(fetchImpl ? { fetchImpl } : {}),
          });
      const bytes = mergeParts(parts, asset.bytes);
      if ((await sha256Hex(bytes as BufferSource)) !== asset.sha256) {
        throw new Error('sha256 mismatch');
      }
      return bytes;
    } catch (error) {
      if (isSameOrigin && primaryError === undefined) primaryError = error;
      lastError = error;
      if (mirrorPolicy === 'on-failure' && !mirrorAttempted && !controller.signal.aborted) {
        const mirrorBytes = await tryCnMirror(controller);
        if (mirrorBytes) return mirrorBytes;
      }
    }
  }
  const detail = primaryError ?? lastError;
  const detailText =
    detail instanceof Error
      ? detail.message
      : typeof detail === 'string'
        ? detail
        : 'unknown error';
  throw new Error(`${asset.name} 下载失败：${detailText}`);
};

export type LoadExtensionOptions = {
  readonly opfsStorage?: OpfsStorageLike;
  readonly fetchImpl?: typeof fetch;
  readonly createDecoder?: () => Promise<ZstdDecoder>;
  /** 测试注入；缺省在浏览器里创建 2 个 Asset Loader Worker。 */
  readonly createAssetLoaderPool?: () => AssetLoaderPool;
  /**
   * 是否在主线程保留 SAB 回退。wasm32 的 Worker 直接消费这些 pack，必须保留；
   * wasm64 由运行时在 Worker 内自行从 OPFS 或内存加载，传 `false`：
   * 预加载只负责预热 OPFS，配额不足/无痕模式下直接停止预加载，不抛错也不白占内存。
   */
  readonly retainInMemory?: boolean;
  /** 诊断强制源模式；缺省读取 `?source=` 写入 CacheStorage 的偏好。 */
  readonly sourceMode?: SourceMode | null;
  /** 可选清单覆写（测试或动态下发的 wasm32/wasm64 on-demand 扩展清单）。 */
  readonly manifest?: RuntimeExtensionsManifest;
};

/**
 * 下载指定的扩展（调用方先用 resolveExtensionIds 展开依赖）。
 * 优先复用/落盘 OPFS（仅传递轻量级引用，不常驻 SharedArrayBuffer）；
 * OPFS 不可用时回退到 SharedArrayBuffer，调用方释放时丢弃返回值即可回收。
 * onProgress 收到 0..1 的累计进度（按压缩字节计）。
 */
export const loadExtensionPacks = async (
  ids: Iterable<RuntimeExtensionId>,
  onProgress?: (ratio: number, label: string) => void,
  arch: RuntimeArch = 'wasm32',
  options?: LoadExtensionOptions,
): Promise<ExtensionPacks> => {
  const manifest = options?.manifest ?? (arch === 'wasm64' ? wasm64Manifest : wasm32Manifest);
  const selected = [...ids]
    .map((id): RuntimeExtension | undefined => {
      if (options?.manifest) {
        const matched = options.manifest.extensions?.find((extension) => extension.id === id);
        return matched ? { ...matched, arch } : undefined;
      }
      return extensionById(id, arch);
    })
    .filter(
      (extension): extension is RuntimeExtension =>
        extension !== undefined && extension.arch === arch,
    );
  const total = selected.reduce((sum, extension) => {
    if (extension.mode === 'on-demand') {
      const indexAsset = extension.assets.find((asset) => asset.name.endsWith('.index.json'));
      return sum + (indexAsset?.bytes ?? 0) + (extension.depIndexAsset?.bytes ?? 0);
    }
    return sum + extension.assets.reduce((bytes, asset) => bytes + asset.bytes, 0);
  }, 0);

  const opfsNamespace =
    arch === 'wasm64' ? `wasm64-${manifest.cacheKey}` : `ext-wasm32-${manifest.cacheKey}`;
  let namespaceLease = await acquireOpfsNamespaceLock(opfsNamespace, options?.opfsStorage);
  const state: { decoder?: ZstdDecoder } = {};
  let workerPool: AssetLoaderPool | null = null;
  let leaseTransferred = false;
  let reportedRatio = 0;
  let emitProgress: (ratio: number, label: string) => void = () => undefined;
  const packs: ExtensionPacks = {};
  try {
    const opfsStore = await openOpfsPackStore(opfsNamespace, options?.opfsStorage);
    if (!opfsStore && namespaceLease) {
      await namespaceLease.release();
      namespaceLease = null;
    }
    if (arch === 'wasm32' && opfsStore) {
      void pruneStaleNamespaces('ext-wasm32', opfsNamespace, options?.opfsStorage).catch(
        () => undefined,
      );
    }
    const sourceMode =
      options?.sourceMode !== undefined
        ? options.sourceMode
        : await readSourceModePreference(typeof caches !== 'undefined' ? caches : null);
    const retainInMemory = options?.retainInMemory !== false;
    // wasm64 无 OPFS 时无需预加载：运行时会在 Worker 内走纯内存挂载。
    if (!opfsStore && !retainInMemory) return {};
    let loaded = 0;
    // 浏览器默认把解压/SHA-256/OPFS 写入下沉到 Worker；注入 createDecoder 或 Node 环境走主线程。
    if (
      !options?.createDecoder &&
      (options?.createAssetLoaderPool || typeof Worker === 'function')
    ) {
      try {
        workerPool = (options?.createAssetLoaderPool ?? createAssetLoaderPool)();
      } catch {
        workerPool = null;
      }
    }
    const chunkParallel = workerPool ? 2 : 1;
    const inFlightBytes = new Map<string, number>();
    // 并发下载时多条进度流会交替上报，这里保证进度只前进不后退；
    // 下载权重占分片的 85%，剩余 15% 在 Worker 解压与 OPFS 落盘完成后结算，避免 100% 后干等。
    emitProgress = (ratio: number, label: string) => {
      const next = Math.min(1, Math.max(0, ratio));
      if (next < reportedRatio) return;
      reportedRatio = next;
      onProgress?.(next, label);
    };
    const currentInFlight = (): number => {
      let sum = 0;
      for (const value of inFlightBytes.values()) sum += value;
      return sum;
    };
    const reportChunkProgress = (
      key: string,
      label: string,
      chunkLoaded: number,
      assetBytes: number,
    ) => {
      if (total === 0) return;
      inFlightBytes.set(key, Math.min(assetBytes, chunkLoaded) * 0.85);
      emitProgress((loaded + currentInFlight()) / total, label);
    };
    let degraded = false;
    for (const extension of selected) {
      if (degraded) break;
      emitProgress(total === 0 ? 0 : loaded / total, extension.label);
      const indexAsset = extension.assets.find((asset) => asset.name.endsWith('.index.json'));
      if (!indexAsset) throw new Error(`${extension.label} 缺少索引资产`);
      const index = await (async () => {
        const indexBytes = await fetchAsset(
          indexAsset,
          manifest,
          (chunkLoaded) =>
            reportChunkProgress(indexAsset.name, extension.label, chunkLoaded, indexAsset.bytes),
          options?.fetchImpl,
          sourceMode,
        );
        inFlightBytes.delete(indexAsset.name);
        loaded += indexAsset.bytes;
        emitProgress(total === 0 ? 0 : (loaded + currentInFlight()) / total, extension.label);
        packs[indexAsset.name] = toSharedBuffer(indexBytes);
        return parsePackIndexJson(new TextDecoder().decode(indexBytes), `${extension.id} 索引`);
      })();

      // on-demand 扩展（如 wasm32 的 Aesop/Plausible/教学 tactic 包与 wasm64 的全量 Mathlib）：
      // 勾选时只预热轻量索引与依赖图，不预下载分片；
      // 真实分片将在运行时启动时按用户 import 依赖闭包裁剪下载并缓存到 OPFS 懒挂载。
      if (extension.mode === 'on-demand') {
        if (extension.depIndexAsset) {
          const depAsset = extension.depIndexAsset;
          const depBytes = await fetchAsset(
            depAsset,
            manifest,
            (chunkLoaded) =>
              reportChunkProgress(depAsset.name, extension.label, chunkLoaded, depAsset.bytes),
            options?.fetchImpl,
            sourceMode,
          );
          inFlightBytes.delete(depAsset.name);
          loaded += depAsset.bytes;
          packs[depAsset.name] = toSharedBuffer(depBytes);
          emitProgress(total === 0 ? 0 : (loaded + currentInFlight()) / total, extension.label);
        }
        continue;
      }

      const processChunk = async (chunk: PackIndex['chunks'][number]): Promise<void> => {
        if (degraded) return;
        // wasm64 索引里的 path 为 `*.pack.zst`，而 CDN/OPFS 清单资产名为 `*.pack.zst.bin`，两种都匹配。
        const asset = extension.assets.find(
          (item) => item.name === chunk.path || item.name === `${chunk.path}.bin`,
        );
        if (!asset) throw new Error(`${extension.label} 缺少分片 ${chunk.path}`);
        const expectedBytes = chunk.uncompressedBytes ?? asset.uncompressedBytes;
        const expectedSha256 = chunk.uncompressedSha256 ?? asset.uncompressedSha256;
        if (expectedBytes === undefined || !expectedSha256) {
          throw new Error(`${extension.label} 分片 ${chunk.path} 缺少解压校验信息`);
        }
        const logicalName = chunk.path.replace(/\.(gz|zst)(\.bin)?$/, '');

        if (opfsStore) {
          const hit = await opfsStore.has(logicalName, expectedSha256, expectedBytes);
          if (hit) {
            loaded += asset.bytes;
            emitProgress(total === 0 ? 0 : (loaded + currentInFlight()) / total, extension.label);
            packs[logicalName] = hit;
            return;
          }
        }

        const result = await (async () => {
          try {
            const compressed = await fetchAsset(
              asset,
              manifest,
              (chunkLoaded) =>
                reportChunkProgress(chunk.path, extension.label, chunkLoaded, asset.bytes),
              options?.fetchImpl,
              sourceMode,
            );
            inFlightBytes.set(chunk.path, asset.bytes * 0.85);
            emitProgress(total === 0 ? 0 : (loaded + currentInFlight()) / total, extension.label);

            return workerPool
              ? await workerPool.decode({
                  compressed: transferableBuffer(compressed),
                  expectedBytes,
                  expectedSha256,
                  logicalName,
                  opfsNamespace: opfsStore?.dir ?? null,
                })
              : await decodeCompressedAsset(
                  {
                    compressed,
                    expectedBytes,
                    expectedSha256,
                    logicalName,
                    store: opfsStore,
                  },
                  state.decoder ??
                    (state.decoder = await (options?.createDecoder ?? createZstdDecoder)()),
                );
          } finally {
            inFlightBytes.delete(chunk.path);
          }
        })();

        loaded += asset.bytes;
        emitProgress(total === 0 ? 0 : (loaded + currentInFlight()) / total, extension.label);

        if (result.pack) {
          packs[logicalName] = result.pack;
          return;
        }
        // wasm64（retainInMemory=false）：无痕模式/配额不足时停止预热，
        // 已成功落盘的分片仍可在运行时命中 OPFS，剩余分片由 Worker 纯内存加载。
        if (result.writeError !== undefined && !retainInMemory) {
          degraded = true;
          return;
        }
        if (!result.raw) throw new Error(`${chunk.path} 解压结果缺失`);
        packs[logicalName] = toSharedBuffer(new Uint8Array(result.raw));
      };
      await runWithConcurrency(index.chunks, chunkParallel, processChunk);
    }
    attachOpfsNamespaceLease(packs, namespaceLease);
    leaseTransferred = true;
  } finally {
    // 解压结束（无论成功或抛错）立刻回收 Worker 与主线程解码器，释放 zstddec 的 Wasm 堆。
    workerPool?.dispose();
    delete state.decoder;
    if (!leaseTransferred) await namespaceLease?.release();
  }
  emitProgress(1, '');
  return packs;
};
