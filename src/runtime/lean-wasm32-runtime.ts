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
import { sha256Hex } from './asset-loader-core';
import { parseWasm32Manifest, type Wasm32Asset, type Wasm32Manifest } from './manifest-schema';
import { createAssetLoaderPool, type AssetLoaderPool } from './asset-loader-pool';
import { runtimeCacheName } from './runtime-cache-names';
import { readSourceModePreference } from '../sw/cn-mirror';
import {
  browserAssetSources,
  type RuntimeAsset,
  type RuntimeManifest,
  type SourceMode,
} from './asset-sources.mjs';
import {
  DEFAULT_ASSET_TIMEOUT_MS,
  fetchVerifiedAsset as fetchVerifiedAssetWithRetry,
} from './fetch-verified-asset';
import { normalizeChunkLogicalName } from './lean-library-mount';
import type { ZstdDecoder } from './lean-wasm64-runtime';
import {
  acquireOpfsNamespaceLock,
  isOpfsPackRef,
  openOpfsPackStore,
  opfsPackFileName,
  pruneStaleNamespaces,
  takeAttachedOpfsNamespaceLease,
  type OpfsLockLease,
  type OpfsPackRef,
  type OpfsStorageLike,
} from './opfs-pack-store';
import type { ExtensionPacks } from './runtime-extensions';

export type { Wasm32Asset, Wasm32Manifest };

export const wasm32Manifest = parseWasm32Manifest(manifestJson, 'wasm32 清单');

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
  /** 诊断强制源模式；缺省读取 `?source=` 写入 CacheStorage 的偏好。 */
  readonly sourceMode?: SourceMode | null;
};

const sha256Of = (bytes: Uint8Array): Promise<string> => sha256Hex(bytes as BufferSource);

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

export const wasm32CandidateUrls = (
  manifest: Wasm32Manifest,
  asset: Wasm32Asset,
  domestic = false,
): string[] => {
  void domestic;
  const urls: string[] = [];
  if (asset.ranged) urls.push(wasm32AssetUrl(manifest, asset));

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
  for (const source of browserAssetSources(normalized, asset as unknown as RuntimeAsset)) {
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
  const namespaceLease = opfsStore
    ? await acquireOpfsNamespaceLock(opfsStore.dir, options.opfsStorage)
    : null;
  if (opfsStore) {
    void pruneStaleNamespaces('wasm32-', opfsStore.dir, options.opfsStorage).catch(() => undefined);
  }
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

  const sourceMode =
    options.sourceMode !== undefined
      ? options.sourceMode
      : await readSourceModePreference(typeof caches !== 'undefined' ? caches : null);

  const fetchVerifiedAsset = (asset: Wasm32Asset, skipCachePut: boolean): Promise<Uint8Array> =>
    fetchVerifiedAssetWithRetry({
      asset,
      candidateUrls: wasm32CandidateUrls(manifest, asset),
      cacheUrl: wasm32CdnUrl(manifest, asset),
      cache,
      skipCachePut,
      fetchImpl,
      timeoutMs: options.assetTimeoutMs ?? DEFAULT_ASSET_TIMEOUT_MS,
      arch: 'wasm32',
      sourceMode,
      label: 'wasm32',
    });

  const cacheCompressedPack = async (asset: Wasm32Asset, compressed: Uint8Array): Promise<void> => {
    if (!cache) return;
    try {
      await cache.put(
        wasm32CdnUrl(manifest, asset),
        new Response(compressed as unknown as BodyInit, {
          headers: { 'Content-Type': 'application/octet-stream' },
        }),
      );
    } catch {
      // 配额满或隐私模式写缓存失败时保持 SharedArrayBuffer 降级运行。
    }
  };

  const decodeCompressed = async (
    asset: Wasm32Asset,
    compressed: Uint8Array,
  ): Promise<Uint8Array> => {
    const expected = asset.uncompressedBytes;
    const expectedHash = asset.uncompressedSha256;
    if (expected === undefined || expectedHash === undefined) {
      throw new Error(`wasm32 资产 ${asset.name} 缺少解压回执`);
    }
    const decoder = await zstd();
    const decoded = decoder.decode(compressed, expected);
    if (decoded.byteLength !== expected || (await sha256Of(decoded)) !== expectedHash) {
      throw new Error(`wasm32 资产 ${asset.name} 解压后校验失败`);
    }
    return decoded;
  };

  const decodeZstd = async (asset: Wasm32Asset, skipCachePut: boolean): Promise<Uint8Array> => {
    const delivered = await fetchVerifiedAsset(asset, skipCachePut);
    return decodeCompressed(asset, delivered);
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
  let extensionLease: OpfsLockLease | null = null;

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
        const retainedCompressed = opfsStore && cache ? compressed.slice() : undefined;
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
        if (retainedCompressed) await cacheCompressedPack(asset, retainedCompressed);
        library[logicalName] = share(new Uint8Array(decoded.raw));
        return;
      }
      const canPersist = Boolean(opfsStore && hasReceipt);
      let compressed: Uint8Array | undefined;
      let bytes: Uint8Array;
      if (asset.encoding === 'zstd' && hasReceipt) {
        options.onStage?.(asset.name);
        compressed = await fetchVerifiedAsset(asset, canPersist);
        bytes = await decodeCompressed(asset, compressed);
      } else {
        bytes = await download(asset, false);
      }
      if (opfsStore && asset.uncompressedSha256 !== undefined) {
        try {
          opfsPacks[logicalName] = await opfsStore.write(
            logicalName,
            asset.uncompressedSha256,
            bytes,
          );
          return;
        } catch {
          // OPFS 写入失败自动降级回 SharedArrayBuffer，并回填压缩包到 CacheStorage。
          if (compressed) await cacheCompressedPack(asset, compressed);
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
      extensionLease = takeAttachedOpfsNamespaceLease(options.extensionPacks);
    }

    if (opfsStore) {
      const keepFileNames = new Set<string>();
      for (const asset of manifest.assets) {
        if (isPackAsset(asset.name) && asset.uncompressedSha256) {
          keepFileNames.add(
            opfsPackFileName(normalizeChunkLogicalName(asset.name), asset.uncompressedSha256),
          );
        }
      }
      for (const ref of Object.values(opfsPacks)) keepFileNames.add(ref.fileName);
      await opfsStore.prune(keepFileNames).catch(() => undefined);
    }
  } catch (error) {
    for (const key of Object.keys(library)) delete library[key];
    for (const key of Object.keys(opfsPacks)) delete opfsPacks[key];
    void namespaceLease?.release();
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
      void namespaceLease?.release();
      void extensionLease?.release();
    },
  };
};
