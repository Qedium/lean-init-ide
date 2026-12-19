/**
 * 实验性 wasm64 运行时的资产加载：经同源网关取清单里登记的资产，逐个校验字节数与
 * SHA-256，解 zstd，再编译 wasm。清单为空（尚未发布）时调用方应保持 wasm32。
 *
 * 内存与磁盘优化：
 * - OPFS 优先路径：`.pack` 分片解压校验后逐块落盘 `lean-packs-v1/wasm64-<cacheKey>`，
 *   立刻释放 JS 堆；二次启动跳过下载与解压，Worker 侧通过 `SyncAccessHandle` 懒读；
 * - 流式立即处理：不再先攒满 `payload` Map 再整份深拷贝成 SharedArrayBuffer（消除 2× 峰值）；
 * - 生命周期清理：无论成功或失败都在 `finally` 中释放 Zstd Wasm 解码器，并在 `dispose()` 时
 *   清空 `library` 与 `opfsPacks` 引用。
 */
import manifestJson from '../../config/lean4-wasm64-runtime.json';
import { sha256Hex } from './asset-loader-core';
import {
  parsePackIndexJson,
  parseWasm64Manifest,
  type Wasm64Asset,
  type Wasm64Extension,
  type Wasm64Manifest,
} from './manifest-schema';
import {
  browserAssetSources,
  type RuntimeAsset,
  type RuntimeManifest,
  type SourceMode,
} from './asset-sources.mjs';
import { createAssetLoaderPool, type AssetLoaderPool } from './asset-loader-pool';
import {
  DEFAULT_ASSET_TIMEOUT_MS,
  fetchVerifiedAsset as fetchVerifiedAssetWithRetry,
} from './fetch-verified-asset';
import { runtimeCacheName } from './runtime-cache-names';
import { readSourceModePreference } from '../sw/cn-mirror';
import { probeStorageFreeBytes, type MemoryTier } from '../site/device';
import {
  buildFilteredPackIndex,
  evaluateMathlibMemoryBudget,
  isMathlibDepIndex,
  isMathlibImport,
  MathlibBudgetExceededError,
  normalizePackLogicalName,
  planMathlibModules,
  selectPackChunksForModules,
  type MathlibDepIndex,
  type PackIndexLike,
} from './mathlib-on-demand';
import {
  acquireOpfsNamespaceLock,
  openOpfsPackStore,
  opfsPackFileName,
  pruneStaleWasm64Namespaces,
  type OpfsPackRef,
  type OpfsStorageLike,
} from './opfs-pack-store';

export type { Wasm64Asset, Wasm64Extension, Wasm64Manifest };

export const wasm64Manifest = parseWasm64Manifest(manifestJson, 'wasm64 清单');

/** 清单里没有资产 = 还没发布；此时切到 wasm64 只会回退 wasm32，绝不伪造数据。 */
export const isWasm64Published = (manifest: Wasm64Manifest = wasm64Manifest): boolean =>
  manifest.assets.length > 0;

const wasm64ExtensionList = (
  manifest: Wasm64Manifest = wasm64Manifest,
): readonly Wasm64Extension[] => manifest.extensions ?? [];

const wasm64ExtensionById = (
  id: string,
  manifest: Wasm64Manifest = wasm64Manifest,
): Wasm64Extension | undefined => wasm64ExtensionList(manifest).find((item) => item.id === id);

/** 展开依赖闭包，例如 Mathlib 需要先挂 Std/Lean 核心；未知 id 直接忽略。 */
const resolveWasm64ExtensionIds = (
  ids: Iterable<string>,
  manifest: Wasm64Manifest = wasm64Manifest,
): string[] => {
  const resolved = new Set<string>();
  const visit = (id: string): void => {
    if (resolved.has(id)) return;
    const extension = wasm64ExtensionById(id, manifest);
    if (!extension) return;
    resolved.add(id);
    for (const dependency of extension.requires ?? []) visit(dependency);
  };
  for (const id of ids) visit(id);
  return [...resolved];
};

export const WASM64_GLUE = 'lean-lsp-adapted.mjs';
export const WASM64_WASM = 'lean-lsp.wasm.zst';
export const WASM64_INDEX = 'lean-init-64.index.json';

export type ZstdDecoder = { decode(bytes: Uint8Array, uncompressedSize: number): Uint8Array };

export type LoadedWasm64Runtime = {
  /** 适配后的 glue（Blob URL），process worker 与 pthread 都从它加载。 */
  readonly glueUrl: string;
  readonly wasmModule: WebAssembly.Module;
  /** index.json 与回退到 SharedArrayBuffer 承载的分片（多个进程共享不复制）。 */
  readonly library: Record<string, Uint8Array>;
  /** 落盘在 OPFS 的解压后分片引用，供 Worker 挂载 0 字节懒读 MEMFS。 */
  readonly opfsPacks?: Record<string, OpfsPackRef>;
  dispose(): void;
};

export type LoadWasm64Options = {
  readonly manifest?: Wasm64Manifest;
  /** 需要额外挂载的库 id（依赖会自动展开）；空数组 = 只带 Init。 */
  readonly extensions?: readonly string[];
  readonly fetchImpl?: typeof fetch;
  readonly createZstd?: () => Promise<ZstdDecoder>;
  readonly createAssetLoaderPool?: () => AssetLoaderPool;
  readonly opfsStorage?: OpfsStorageLike;
  readonly onStage?: (stage: string) => void;
  /** 按需扩展（mode === 'on-demand'）的用户 import 模块列表。 */
  readonly onDemandImports?: readonly string[];
  /** 设备内存档位（供按需 Mathlib 预算检查）。 */
  readonly memoryTier?: MemoryTier;
  /** 测试注入：覆盖可用磁盘空间探测结果（字节）。 */
  readonly storageFreeBytes?: number | null;
  /** 按需解析出模块/分片计划时的日志回调。 */
  readonly onMathlibPlan?: (plan: {
    readonly modules: number;
    readonly chunks: number;
    readonly heaviestImport?: string;
  }) => void;
  readonly concurrency?: number;
  /** 单个资产单个源的下载预算；超时后中止并尝试下一个源。 */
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

export const wasm64AssetUrl = (manifest: Wasm64Manifest, asset: Wasm64Asset): string =>
  asset.ranged ? `/wasm-lean4-64/${asset.name}?v=${asset.sha256}` : wasm64CdnUrl(manifest, asset);

/**
 * 同源网关 URL。`h` 用资产自身哈希做版本键：扩展包的 key 是按名字固定的，
 * 只带 runtime 的 cacheKey 会在扩展包更新后继续命中旧缓存。
 */
export const wasm64CdnUrl = (manifest: Wasm64Manifest, asset: Wasm64Asset): string =>
  `/cdn/${asset.key}?r=${manifest.cacheKey}&h=${asset.sha256.slice(0, 12)}`;

export const wasm64CandidateUrls = (
  manifest: Wasm64Manifest,
  asset: Wasm64Asset,
  domestic = false,
): string[] => {
  void domestic;
  const urls: string[] = [];
  if (asset.ranged) urls.push(wasm64AssetUrl(manifest, asset));

  const normalized: RuntimeManifest = {
    revision: manifest.cacheKey,
    cacheKey: manifest.cacheKey,
    runtime: manifest.runtime,
    bucket: '',
    primary: manifest.primary ?? { label: 'Pages Functions (R2)', baseUrl: '/cdn/' },
    fallback: manifest.fallback ?? { label: 'GitHub release', baseUrl: '' },
    ...(manifest.mirror ? { mirror: manifest.mirror } : {}),
    assets: [],
  };
  for (const source of browserAssetSources(normalized, asset as unknown as RuntimeAsset)) {
    if (!urls.includes(source.url)) urls.push(source.url);
  }
  const cdn = wasm64CdnUrl(manifest, asset);
  // browserAssetSources 给的 /cdn/ 不带 h 参数；按 key 替换成带哈希的版本，既去重又能让扩展包更新后失效。
  const cdnIndex = urls.findIndex((url) => url.startsWith(`/cdn/${asset.key}`));
  if (cdnIndex >= 0) urls[cdnIndex] = cdn;
  else urls.push(cdn);
  return urls;
};

const openRuntimeCache = async (cacheKey: string): Promise<Cache | null> => {
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open(runtimeCacheName('wasm64', cacheKey));
  } catch {
    return null;
  }
};

const rawWasmCacheUrl = (sha256: string): string => `/wasm-lean4-64/lean-lsp.wasm?h=${sha256}`;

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
      // 流式编译在模拟 Response 或非标准响应下可能拒绝，退回读取字节后校验长度再编译。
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

const requireAsset = (manifest: Wasm64Manifest, name: string): Wasm64Asset => {
  const asset = manifest.assets.find((candidate) => candidate.name === name);
  if (!asset) throw new Error(`wasm64 清单缺少资产 ${name}`);
  return asset;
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

export const loadWasm64Runtime = async (
  options: LoadWasm64Options = {},
): Promise<LoadedWasm64Runtime> => {
  const manifest = options.manifest ?? wasm64Manifest;
  if (!isWasm64Published(manifest)) {
    throw new Error('wasm64 运行时尚未发布（清单为空）');
  }

  const selectedExtensions = resolveWasm64ExtensionIds(options.extensions ?? [], manifest).map(
    (id) => {
      const extension = wasm64ExtensionById(id, manifest);
      if (!extension) throw new Error(`wasm64 清单缺少扩展 ${id}`);
      const indexAsset = extension.assets.find((item) => item.name.endsWith('.index.json'));
      if (!indexAsset) throw new Error(`wasm64 扩展 ${extension.id} 缺少索引资产`);
      return extension;
    },
  );
  const eagerExtensions = selectedExtensions.filter((extension) => extension.mode !== 'on-demand');
  const onDemandExtensions = selectedExtensions.filter(
    (extension) => extension.mode === 'on-demand',
  );
  const allExtensionAssets = selectedExtensions.flatMap((extension) => [
    ...extension.assets,
    ...(extension.depIndexAsset ? [extension.depIndexAsset] : []),
  ]);
  // 扩展资产名必须与基础资产不重名，否则逻辑映射会互相覆盖。
  const assetNames = new Set(manifest.assets.map((asset) => asset.name));
  for (const asset of allExtensionAssets) {
    if (assetNames.has(asset.name)) throw new Error(`wasm64 扩展资产重名: ${asset.name}`);
    assetNames.add(asset.name);
  }
  const eagerAssets = [
    ...manifest.assets,
    ...eagerExtensions.flatMap((extension) => extension.assets),
  ];

  const fetchImpl = options.fetchImpl ?? fetch;
  const cache = await openRuntimeCache(manifest.cacheKey);
  const opfsStore = await openOpfsPackStore(`wasm64-${manifest.cacheKey}`, options.opfsStorage);
  const namespaceLease = opfsStore
    ? await acquireOpfsNamespaceLock(opfsStore.dir, options.opfsStorage)
    : null;
  if (opfsStore) {
    // 清理旧 cacheKey 的 wasm64 目录，避免历史版本在 OPFS 中长期占盘。
    void pruneStaleWasm64Namespaces(opfsStore.dir, options.opfsStorage).catch(() => undefined);
  }
  let zstdPromise: Promise<ZstdDecoder> | undefined;
  const zstd = (): Promise<ZstdDecoder> => (zstdPromise ??= (options.createZstd ?? defaultZstd)());
  // 浏览器默认把 Init 资产的 zstd 解压、SHA-256 与 OPFS 同步写入下沉到 2-Worker 池；
  // 注入 createZstd / opfsStorage 时保留当前上下文路径，确保测试可控。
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

  const fetchVerifiedAsset = (asset: Wasm64Asset, skipCachePut: boolean): Promise<Uint8Array> =>
    fetchVerifiedAssetWithRetry({
      asset,
      candidateUrls: wasm64CandidateUrls(manifest, asset),
      cacheUrl: wasm64CdnUrl(manifest, asset),
      cache,
      skipCachePut,
      fetchImpl,
      timeoutMs: options.assetTimeoutMs ?? DEFAULT_ASSET_TIMEOUT_MS,
      arch: 'wasm64',
      sourceMode,
      label: 'wasm64',
    });

  const cacheCompressedPack = async (asset: Wasm64Asset, compressed: Uint8Array): Promise<void> => {
    if (!cache) return;
    try {
      await cache.put(
        wasm64CdnUrl(manifest, asset),
        new Response(compressed as unknown as BodyInit, {
          headers: { 'Content-Type': 'application/octet-stream' },
        }),
      );
    } catch {
      // 配额满或隐私模式写缓存失败时保持 SharedArrayBuffer 降级运行。
    }
  };

  const decodeCompressed = async (
    asset: Wasm64Asset,
    compressed: Uint8Array,
  ): Promise<Uint8Array> => {
    const expected = asset.uncompressedBytes;
    const expectedHash = asset.uncompressedSha256;
    if (expected === undefined || expectedHash === undefined) {
      throw new Error(`wasm64 资产 ${asset.name} 缺少解压回执`);
    }
    const decoder = await zstd();
    // 独立作用域：decode 返回后 compressed 立刻离开词法作用域，计算 SHA-256 时不再同时常驻。
    const decoded = decoder.decode(compressed, expected);
    if (decoded.byteLength !== expected || (await sha256Of(decoded)) !== expectedHash) {
      throw new Error(`wasm64 资产 ${asset.name} 解压后校验失败`);
    }
    return decoded;
  };

  const decodeZstd = async (asset: Wasm64Asset, skipCachePut: boolean): Promise<Uint8Array> => {
    const delivered = await fetchVerifiedAsset(asset, skipCachePut);
    return decodeCompressed(asset, delivered);
  };

  const download = async (asset: Wasm64Asset, skipCachePut: boolean): Promise<Uint8Array> => {
    options.onStage?.(asset.name);
    if (asset.encoding !== 'zstd') return fetchVerifiedAsset(asset, skipCachePut);
    return decodeZstd(asset, skipCachePut);
  };

  let wasmModule: WebAssembly.Module | undefined;
  let glueUrl: string | undefined;
  const library: Record<string, Uint8Array> = {};
  const opfsPacks: Record<string, OpfsPackRef> = {};

  const processAsset = async (asset: Wasm64Asset): Promise<void> => {
    if (asset.name === WASM64_WASM) {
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
          throw new Error(`wasm64 资产 ${asset.name} 缺少解压回执`);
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
        if (!decoded.raw) throw new Error(`wasm64 资产 ${asset.name} 解压结果缺失`);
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
                // 首次冷启即经 CacheStorage 回读走 compileStreaming，为后续热启预热 V8 代码缓存。
                wasmModule = await WebAssembly.compileStreaming(stored);
                return;
              } catch {
                // 模拟 Cache/Response 不支持流式编译时退回 WebAssembly.compile。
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
    if (asset.name === WASM64_GLUE) {
      const glueText = new TextDecoder().decode(await download(asset, false));
      glueUrl = URL.createObjectURL(new Blob([glueText], { type: 'text/javascript' }));
      return;
    }
    if (asset.name.endsWith('.index.json')) {
      library[asset.name] = share(await download(asset, false));
      return;
    }
    if (asset.name.endsWith('.pack.zst.bin')) {
      const logicalName = asset.name.replace(/\.zst\.bin$/, '');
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
        if (!decoded.raw) throw new Error(`wasm64 资产 ${asset.name} 解压结果缺失`);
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
          // OPFS 写入失败（如磁盘配额满）自动降级回 SharedArrayBuffer，并回填压缩包到 CacheStorage。
          if (compressed) await cacheCompressedPack(asset, compressed);
        }
      }
      library[logicalName] = share(bytes);
      return;
    }
    await download(asset, false);
  };

  const runQueue = async (assets: readonly Wasm64Asset[]): Promise<void> => {
    if (assets.length === 0) return;
    const queue = [...assets];
    const workerCount = Math.max(1, Math.min(options.concurrency ?? 4, queue.length));
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        for (let asset = queue.shift(); asset; asset = queue.shift()) {
          await processAsset(asset);
        }
      }),
    );
  };

  const loadOnDemandExtension = async (extension: Wasm64Extension): Promise<void> => {
    const indexAsset = extension.assets.find((item) => item.name.endsWith('.index.json'));
    if (!indexAsset) throw new Error(`wasm64 扩展 ${extension.id} 缺少索引资产`);

    const requestedImports = (options.onDemandImports ?? []).filter(isMathlibImport);
    const indexRaw = await download(indexAsset, false);
    const packIndex: PackIndexLike = parsePackIndexJson(
      new TextDecoder().decode(indexRaw),
      `wasm64 扩展 ${extension.id} 索引`,
    );

    let depIndex: MathlibDepIndex | null = null;
    if (extension.depIndexAsset) {
      const depRaw = await download(extension.depIndexAsset, false);
      const parsed = JSON.parse(new TextDecoder().decode(depRaw)) as unknown;
      if (!isMathlibDepIndex(parsed)) {
        throw new Error(`wasm64 扩展 ${extension.id} 按需依赖索引格式非法`);
      }
      depIndex = parsed;
    }

    const plan = depIndex
      ? planMathlibModules(depIndex, requestedImports)
      : {
          modules: [...new Set(requestedImports)].sort(),
          chunkIds: [],
          missing: [],
          estimatedBytes: 0,
        };

    const selectedChunkPaths = selectPackChunksForModules(packIndex, plan.modules);
    const selectedChunkAssets: Wasm64Asset[] = [];
    for (const chunkPath of selectedChunkPaths) {
      const matched = extension.assets.find(
        (item) => item.name === chunkPath || item.name === `${chunkPath}.bin`,
      );
      if (!matched) throw new Error(`wasm64 扩展 ${extension.id} 缺少分片 ${chunkPath}`);
      selectedChunkAssets.push(matched);
    }

    let requiredDownloadRawBytes = 0;
    for (const asset of selectedChunkAssets) {
      const logicalName = normalizePackLogicalName(asset.name);
      const hasReceipt =
        asset.uncompressedBytes !== undefined && asset.uncompressedSha256 !== undefined;
      const alreadyInOpfs =
        opfsStore && hasReceipt
          ? Boolean(
              await opfsStore.has(logicalName, asset.uncompressedSha256!, asset.uncompressedBytes!),
            )
          : false;
      if (!alreadyInOpfs) {
        requiredDownloadRawBytes += asset.uncompressedBytes ?? asset.bytes;
      }
    }

    const storageFreeBytes =
      options.storageFreeBytes !== undefined
        ? options.storageFreeBytes
        : await probeStorageFreeBytes();
    const budget = evaluateMathlibMemoryBudget({
      imports: requestedImports,
      plan,
      tier: options.memoryTier ?? 'standard',
      requiredDownloadRawBytes,
      storageFreeBytes,
    });
    if (!budget.allowed) {
      throw new MathlibBudgetExceededError(budget);
    }

    if (selectedChunkAssets.length === 0) return;

    options.onMathlibPlan?.({
      modules: plan.modules.length,
      chunks: selectedChunkAssets.length,
      ...(plan.heaviestImport ? { heaviestImport: plan.heaviestImport.module } : {}),
    });

    await runQueue(selectedChunkAssets);

    // 仅挂载本次选中的分片对应的文件，避免旧 import 分片残留堆积到 MEMFS（OPFS 缓存保留）。
    const selectedLogicalNames = new Set(
      selectedChunkAssets
        .map((asset) => normalizePackLogicalName(asset.name))
        .filter((name) => name in opfsPacks || name in library),
    );
    const filtered = buildFilteredPackIndex(packIndex, selectedLogicalNames);
    if (filtered.chunks.length > 0) {
      library[indexAsset.name] = share(new TextEncoder().encode(JSON.stringify(filtered)));
    }
  };

  try {
    // 受限并发下载并流式落地；任何一个失败立即整体失败，并在 finally 释放 zstd Wasm 堆。
    await runQueue(eagerAssets);
    for (const extension of onDemandExtensions) {
      await loadOnDemandExtension(extension);
    }

    if (!wasmModule) throw new Error(`wasm64 资产 ${WASM64_WASM} 缺失`);
    if (!glueUrl) throw new Error(`wasm64 资产 ${WASM64_GLUE} 缺失`);
    const indexAsset = requireAsset(manifest, WASM64_INDEX);
    if (!library[indexAsset.name]) throw new Error(`wasm64 资产 ${indexAsset.name} 缺失`);

    if (opfsStore) {
      const keepFileNames = new Set<string>();
      const collectPackFiles = (assets: readonly Wasm64Asset[]): void => {
        for (const asset of assets) {
          if (asset.name.endsWith('.pack.zst.bin') && asset.uncompressedSha256) {
            keepFileNames.add(
              opfsPackFileName(normalizePackLogicalName(asset.name), asset.uncompressedSha256),
            );
          }
        }
      };
      collectPackFiles(manifest.assets);
      for (const extension of manifest.extensions ?? []) collectPackFiles(extension.assets);
      for (const ref of Object.values(opfsPacks)) keepFileNames.add(ref.fileName);
      await opfsStore.prune(keepFileNames).catch(() => undefined);
    }
  } catch (error) {
    if (glueUrl) URL.revokeObjectURL(glueUrl);
    for (const key of Object.keys(library)) delete library[key];
    void namespaceLease?.release();
    throw error;
  } finally {
    workerPool?.dispose();
    zstdPromise = undefined;
  }

  const finalGlueUrl = glueUrl;
  return {
    glueUrl: finalGlueUrl,
    wasmModule,
    library,
    ...(Object.keys(opfsPacks).length > 0 ? { opfsPacks } : {}),
    dispose: () => {
      URL.revokeObjectURL(finalGlueUrl);
      for (const key of Object.keys(library)) delete library[key];
      for (const key of Object.keys(opfsPacks)) delete opfsPacks[key];
      void namespaceLease?.release();
    },
  };
};
