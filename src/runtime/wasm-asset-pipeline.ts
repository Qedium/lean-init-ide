/**
 * wasm32 / wasm64 共享资产加载管道：
 * 统一 SHA-256 校验、zstd 解压、CacheStorage 流式编译缓存、OPFS 分片持久化
 * （失败自动降级 SharedArrayBuffer 并回填压缩包）、候选源构建与受限并发队列。
 */
import { sha256Hex } from './asset-loader-core';
import { createAssetLoaderPool, type AssetLoaderPool } from './asset-loader-pool';
import {
  browserAssetSources,
  type RuntimeAsset,
  type RuntimeManifest,
  type SourceMode,
} from './asset-sources';
import {
  DEFAULT_ASSET_TIMEOUT_MS,
  fetchVerifiedAsset as fetchVerifiedAssetWithRetry,
  type AssetDownloadProgress,
} from './fetch-verified-asset';
import type { OpfsPackRef, OpfsPackStore, OpfsStorageLike } from './opfs-pack-store';
import { runtimeCacheName, type RuntimeCacheArch } from './runtime-cache-names';

export type ZstdDecoder = { decode(bytes: Uint8Array, uncompressedSize: number): Uint8Array };

export type PipelineAsset = {
  readonly name: string;
  readonly key: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly contentType?: string;
  readonly encoding?: string;
  readonly ranged?: boolean;
  readonly uncompressedBytes?: number;
  readonly uncompressedSha256?: string;
};

export type CandidateManifestLike = {
  readonly revision?: string;
  readonly cacheKey: string;
  readonly runtime: string;
  readonly bucket?: string;
  readonly primary?: RuntimeManifest['primary'];
  readonly fallback?: RuntimeManifest['fallback'];
  readonly mirror?: RuntimeManifest['mirror'];
};

export const sha256Of = (bytes: Uint8Array): Promise<string> => sha256Hex(bytes as BufferSource);

export const defaultZstd = async (): Promise<ZstdDecoder> => {
  const url = new URL('/vendor/zstddec.mjs', globalThis.location.origin).href;
  const { ZSTDDecoder } = (await import(/* @vite-ignore */ url)) as {
    ZSTDDecoder: new () => ZstdDecoder & { init(): Promise<void> };
  };
  const decoder = new ZSTDDecoder();
  await decoder.init();
  return decoder;
};

export const shareBytes = (bytes: Uint8Array): Uint8Array => {
  const shared = new Uint8Array(new SharedArrayBuffer(bytes.byteLength));
  shared.set(bytes);
  return shared;
};

export const transferableBuffer = (bytes: Uint8Array): ArrayBuffer =>
  bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? (bytes.buffer as ArrayBuffer)
    : (bytes.slice().buffer as ArrayBuffer);

export const openRuntimeCache = async (
  arch: RuntimeCacheArch,
  cacheKey: string,
): Promise<Cache | null> => {
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open(runtimeCacheName(arch, cacheKey));
  } catch {
    return null;
  }
};

export const buildAssetCandidateUrls = <T extends PipelineAsset>(params: {
  readonly manifest: CandidateManifestLike;
  readonly asset: T;
  readonly rangedUrl: (manifest: CandidateManifestLike, asset: T) => string;
  readonly cdnUrl: (manifest: CandidateManifestLike, asset: T) => string;
  readonly pageOrigin?: string;
}): string[] => {
  const { manifest, asset, rangedUrl, cdnUrl, pageOrigin } = params;
  const urls: string[] = [];
  if (asset.ranged) urls.push(rangedUrl(manifest, asset));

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
  for (const source of browserAssetSources(
    normalized,
    asset as unknown as RuntimeAsset,
    undefined,
    pageOrigin !== undefined ? { pageOrigin } : undefined,
  )) {
    if (!urls.includes(source.url)) urls.push(source.url);
  }
  const cdn = cdnUrl(manifest, asset);
  // browserAssetSources 给的 /cdn/ 不带 h 参数；按 key 替换成带哈希的版本，既去重又能让扩展包更新后失效。
  const cdnIndex = urls.findIndex((url) => url.startsWith(`/cdn/${asset.key}`));
  if (cdnIndex >= 0) urls[cdnIndex] = cdn;
  else urls.push(cdn);
  return urls;
};

export const compileFromRawCache = async (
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

export const createOptionalAssetWorkerPool = (options: {
  readonly createAssetLoaderPool?: () => AssetLoaderPool;
  readonly createZstd?: () => Promise<ZstdDecoder>;
  readonly opfsStorage?: OpfsStorageLike;
}): AssetLoaderPool | null => {
  if (
    !options.createAssetLoaderPool &&
    (options.createZstd || options.opfsStorage || typeof Worker !== 'function')
  ) {
    return null;
  }
  try {
    return options.createAssetLoaderPool
      ? options.createAssetLoaderPool()
      : createAssetLoaderPool();
  } catch {
    return null;
  }
};

export const runAssetQueue = async <T>(
  assets: readonly T[],
  processAsset: (asset: T) => Promise<void>,
  concurrency = 4,
): Promise<void> => {
  if (assets.length === 0) return;
  const queue = [...assets];
  const workerCount = Math.max(1, Math.min(concurrency, queue.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      for (let asset = queue.shift(); asset; asset = queue.shift()) {
        await processAsset(asset);
      }
    }),
  );
};

export type AssetPipelineConfig<T extends PipelineAsset> = {
  readonly arch: RuntimeCacheArch;
  readonly label: string;
  readonly cache: Cache | null;
  readonly opfsStore: OpfsPackStore | null;
  readonly fetchImpl: typeof fetch;
  readonly createZstd?: () => Promise<ZstdDecoder>;
  readonly workerPool: AssetLoaderPool | null;
  readonly timeoutMs?: number;
  readonly sourceMode: SourceMode | null;
  readonly onStage?: (stage: string) => void;
  readonly onAssetProgress?: (
    progress: AssetDownloadProgress & { readonly assetName: string },
  ) => void;
  readonly candidateUrls: (asset: T) => string[];
  readonly cacheUrl: (asset: T) => string;
  readonly rawWasmCacheUrl: (sha256: string) => string;
};

export type AssetPipeline<T extends PipelineAsset> = {
  readonly fetchVerifiedAsset: (asset: T, skipCachePut: boolean) => Promise<Uint8Array>;
  readonly cacheCompressedPack: (asset: T, compressed: Uint8Array) => Promise<void>;
  readonly decodeCompressed: (asset: T, compressed: Uint8Array) => Promise<Uint8Array>;
  readonly download: (asset: T, skipCachePut: boolean) => Promise<Uint8Array>;
  readonly processWasmAsset: (asset: T) => Promise<WebAssembly.Module>;
  readonly processPackAsset: (
    asset: T,
    logicalName: string,
    targets: {
      readonly library: Record<string, Uint8Array>;
      readonly opfsPacks: Record<string, OpfsPackRef>;
    },
  ) => Promise<void>;
  readonly dispose: () => void;
};

export const createAssetPipeline = <T extends PipelineAsset>(
  config: AssetPipelineConfig<T>,
): AssetPipeline<T> => {
  const {
    arch,
    label,
    cache,
    opfsStore,
    fetchImpl,
    workerPool,
    timeoutMs = DEFAULT_ASSET_TIMEOUT_MS,
    sourceMode,
    onStage,
    onAssetProgress,
    candidateUrls,
    cacheUrl,
    rawWasmCacheUrl,
  } = config;

  let zstdPromise: Promise<ZstdDecoder> | undefined;
  const zstd = (): Promise<ZstdDecoder> => {
    if (!zstdPromise) {
      const zstdCall = config.createZstd ? config.createZstd() : defaultZstd();
      const pending = zstdCall.catch((error: unknown) => {
        if (zstdPromise === pending) zstdPromise = undefined;
        throw error;
      });
      zstdPromise = pending;
    }
    return zstdPromise;
  };

  const fetchVerifiedAsset = (asset: T, skipCachePut: boolean): Promise<Uint8Array> =>
    fetchVerifiedAssetWithRetry({
      asset,
      candidateUrls: candidateUrls(asset),
      cacheUrl: cacheUrl(asset),
      cache,
      skipCachePut,
      fetchImpl,
      timeoutMs,
      arch,
      sourceMode,
      label,
      ...(onAssetProgress
        ? {
            onProgress: (progress: AssetDownloadProgress) =>
              onAssetProgress({ ...progress, assetName: asset.name }),
          }
        : {}),
    });

  const cacheCompressedPack = async (asset: T, compressed: Uint8Array): Promise<void> => {
    if (!cache) return;
    try {
      await cache.put(
        cacheUrl(asset),
        new Response(compressed as unknown as BodyInit, {
          headers: { 'Content-Type': 'application/octet-stream' },
        }),
      );
    } catch {
      // 配额满或隐私模式写缓存失败时保持 SharedArrayBuffer 降级运行。
    }
  };

  const decodeCompressed = async (asset: T, compressed: Uint8Array): Promise<Uint8Array> => {
    const expected = asset.uncompressedBytes;
    const expectedHash = asset.uncompressedSha256;
    if (expected === undefined || expectedHash === undefined) {
      throw new Error(`${label} 资产 ${asset.name} 缺少解压回执`);
    }
    const decoder = await zstd();
    // 独立作用域：decode 返回后 compressed 立刻离开词法作用域，计算 SHA-256 时不再同时常驻。
    const decoded = decoder.decode(compressed, expected);
    if (decoded.byteLength !== expected || (await sha256Of(decoded)) !== expectedHash) {
      throw new Error(`${label} 资产 ${asset.name} 解压后校验失败`);
    }
    return decoded;
  };

  const download = async (asset: T, skipCachePut: boolean): Promise<Uint8Array> => {
    onStage?.(asset.name);
    if (asset.encoding !== 'zstd') return fetchVerifiedAsset(asset, skipCachePut);
    const delivered = await fetchVerifiedAsset(asset, skipCachePut);
    return decodeCompressed(asset, delivered);
  };

  const processWasmAsset = async (asset: T): Promise<WebAssembly.Module> => {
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
          onStage?.('cache-hit');
          onStage?.('compile');
          const compiled = await compileFromRawCache(cachedRaw, rawBytes);
          if (compiled) return compiled;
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
        throw new Error(`${label} 资产 ${asset.name} 缺少解压回执`);
      }
      onStage?.(asset.name);
      const compressed = await fetchVerifiedAsset(asset, canCacheRaw);
      const decoded = await workerPool.decode({
        compressed: transferableBuffer(compressed),
        expectedBytes: rawBytes,
        expectedSha256: rawHash,
        logicalName: asset.name,
        opfsNamespace: null,
      });
      if (!decoded.raw) throw new Error(`${label} 资产 ${asset.name} 解压结果缺失`);
      bytes = new Uint8Array(decoded.raw);
    } else {
      bytes = await download(asset, canCacheRaw);
    }
    onStage?.('compile');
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
              // 首次冷启即经 CacheStorage 回读走 compileStreaming，为后续热启预热 V8 代码缓存。
              return await WebAssembly.compileStreaming(stored);
            } catch {
              // 模拟 Cache/Response 不支持流式编译时退回 WebAssembly.compile。
            }
          }
        }
      } catch {
        // 配额满或隐私模式写缓存失败时仍正常编译启动。
      }
    }
    return WebAssembly.compile(bytes as BufferSource);
  };

  const processPackAsset = async (
    asset: T,
    logicalName: string,
    targets: {
      readonly library: Record<string, Uint8Array>;
      readonly opfsPacks: Record<string, OpfsPackRef>;
    },
  ): Promise<void> => {
    const hasReceipt =
      asset.uncompressedBytes !== undefined && asset.uncompressedSha256 !== undefined;
    if (opfsStore && hasReceipt) {
      const hit = await opfsStore.has(
        logicalName,
        asset.uncompressedSha256!,
        asset.uncompressedBytes!,
      );
      if (hit) {
        targets.opfsPacks[logicalName] = hit;
        return;
      }
    }
    if (asset.encoding === 'zstd' && workerPool && hasReceipt) {
      onStage?.(asset.name);
      const compressed = await fetchVerifiedAsset(asset, Boolean(opfsStore));
      const retainedCompressed = opfsStore && cache ? compressed.slice() : undefined;
      const decoded = await workerPool.decode({
        compressed: transferableBuffer(compressed),
        expectedBytes: asset.uncompressedBytes!,
        expectedSha256: asset.uncompressedSha256!,
        logicalName,
        opfsNamespace: opfsStore?.dir ?? null,
      });
      if (decoded.pack) {
        targets.opfsPacks[logicalName] = decoded.pack;
        return;
      }
      if (!decoded.raw) throw new Error(`${label} 资产 ${asset.name} 解压结果缺失`);
      if (retainedCompressed) await cacheCompressedPack(asset, retainedCompressed);
      targets.library[logicalName] = shareBytes(new Uint8Array(decoded.raw));
      return;
    }
    const canPersist = Boolean(opfsStore && hasReceipt);
    let compressed: Uint8Array | undefined;
    let bytes: Uint8Array;
    if (asset.encoding === 'zstd' && hasReceipt) {
      onStage?.(asset.name);
      compressed = await fetchVerifiedAsset(asset, canPersist);
      bytes = await decodeCompressed(asset, compressed);
    } else {
      bytes = await download(asset, false);
    }
    if (opfsStore && asset.uncompressedSha256 !== undefined) {
      try {
        targets.opfsPacks[logicalName] = await opfsStore.write(
          logicalName,
          asset.uncompressedSha256,
          bytes,
        );
        return;
      } catch {
        // OPFS 写入失败（如磁盘配额满）自动降级回 SharedArrayBuffer，并回填压缩包到 CacheStorage。
        if (compressed) await cacheCompressedPack(asset, compressed);
      }
    }
    targets.library[logicalName] = shareBytes(bytes);
  };

  return {
    fetchVerifiedAsset,
    cacheCompressedPack,
    decodeCompressed,
    download,
    processWasmAsset,
    processPackAsset,
    dispose: () => {
      workerPool?.dispose();
      zstdPromise = undefined;
    },
  };
};
