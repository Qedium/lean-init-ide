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
import {
  assetSources,
  pickClientLanguages,
  resolveSourceGroup,
  type RuntimeAsset,
  type RuntimeManifest,
} from './asset-sources.mjs';
import { createAssetLoaderPool, type AssetLoaderPool } from './asset-loader-pool';
import { readSourcePreference } from './asset-source';
import { runtimeCacheName } from './runtime-cache-names';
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
  openOpfsPackStore,
  pruneStaleWasm64Namespaces,
  type OpfsPackRef,
  type OpfsStorageLike,
} from './opfs-pack-store';

export type Wasm64Asset = {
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

/**
 * 可选库（Std/Lean 核心、Mathlib 教学子集或全量按需 Mathlib）。assets 与基础资产同格式：
 * `<prefix>.index.json` + 若干 `<prefix>-XX.pack.zst.bin`，挂载逻辑由 worker 统一处理。
 * 当 `mode === 'on-demand'` 时，仅先下载索引与 `depIndexAsset`，按用户 `import` 闭包拉取所需分片。
 */
export type Wasm64Extension = {
  readonly id: string;
  readonly label: string;
  readonly mode?: 'eager' | 'on-demand';
  readonly requires?: readonly string[];
  readonly depIndexAsset?: Wasm64Asset;
  readonly assets: readonly Wasm64Asset[];
};

export type Wasm64Manifest = {
  readonly cacheKey: string;
  readonly leanVersion: string;
  readonly runtime: string;
  readonly primary?: { readonly label: string; readonly baseUrl: string };
  readonly fallback?: { readonly label: string; readonly baseUrl: string };
  readonly mirror?: { readonly label: string; readonly baseUrl: string; readonly prefix?: string };
  readonly assets: readonly Wasm64Asset[];
  readonly extensions?: readonly Wasm64Extension[];
};

export const wasm64Manifest = manifestJson as unknown as Wasm64Manifest;

/** 清单里没有资产 = 还没发布；此时切到 wasm64 只会回退 wasm32，绝不伪造数据。 */
export const isWasm64Published = (manifest: Wasm64Manifest = wasm64Manifest): boolean =>
  manifest.assets.length > 0;

export const wasm64ExtensionList = (
  manifest: Wasm64Manifest = wasm64Manifest,
): readonly Wasm64Extension[] => manifest.extensions ?? [];

export const wasm64ExtensionById = (
  id: string,
  manifest: Wasm64Manifest = wasm64Manifest,
): Wasm64Extension | undefined => wasm64ExtensionList(manifest).find((item) => item.id === id);

/** 展开依赖闭包，例如 Mathlib 需要先挂 Std/Lean 核心；未知 id 直接忽略。 */
export const resolveWasm64ExtensionIds = (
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

export const wasm64AssetUrl = (manifest: Wasm64Manifest, asset: Wasm64Asset): string =>
  asset.ranged ? `/wasm-lean4-64/${asset.name}?v=${asset.sha256}` : wasm64CdnUrl(manifest, asset);

/**
 * 同源网关 URL。`h` 用资产自身哈希做版本键：扩展包的 key 是按名字固定的，
 * 只带 runtime 的 cacheKey 会在扩展包更新后继续命中旧缓存。
 */
export const wasm64CdnUrl = (manifest: Wasm64Manifest, asset: Wasm64Asset): string =>
  `/cdn/${asset.key}?r=${manifest.cacheKey}&h=${asset.sha256.slice(0, 12)}`;

/**
 * 与 wasm32 / Service Worker 共用同一套选源档位：读取 `?source=` 强制偏好 +
 * 客户端语言与时区，交给 `resolveSourceGroup` 统一判定，避免 wasm64 单独维护一套源顺序。
 */
const resolveWasm64Domestic = async (): Promise<boolean> => {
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

export const wasm64CandidateUrls = (
  manifest: Wasm64Manifest,
  asset: Wasm64Asset,
  domestic: boolean,
): string[] => {
  const urls: string[] = [];
  if (asset.ranged) urls.push(wasm64AssetUrl(manifest, asset));

  const fallbackBase = manifest.fallback?.baseUrl;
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
  const cdn = wasm64CdnUrl(manifest, asset);
  // assetSources 给的 /cdn/ 不带 h 参数；按 key 替换成带哈希的版本，既去重又能让扩展包更新后失效。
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
  if (opfsStore) {
    // 清理旧 cacheKey 的 wasm64 目录，避免历史版本在 OPFS 中长期占盘。
    void pruneStaleWasm64Namespaces(opfsStore.dir, options.opfsStorage).catch(() => undefined);
  }
  const domestic = await resolveWasm64Domestic();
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

  const verifyDelivered = async (asset: Wasm64Asset, bytes: Uint8Array): Promise<boolean> =>
    bytes.byteLength === asset.bytes && (await sha256Of(bytes)) === asset.sha256;

  const fetchVerifiedAsset = async (
    asset: Wasm64Asset,
    skipCachePut: boolean,
  ): Promise<Uint8Array> => {
    const cdnUrl = wasm64CdnUrl(manifest, asset);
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
    for (const url of wasm64CandidateUrls(manifest, asset, domestic)) {
      const sameOrigin = url.startsWith('/');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), assetTimeoutMs);
      try {
        // 魔搭镜像会 302 到 cdn-lfs 域；同源路径仍禁止重定向。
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
        // 已确定会解压写入 OPFS 的 pack 不再重复写入 CacheStorage，避免双倍磁盘配额消耗。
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
    throw new Error(`wasm64 资产 ${asset.name} 所有源均失败: ${errors.join(' | ')}`);
  };

  const decodeZstd = async (asset: Wasm64Asset, skipCachePut: boolean): Promise<Uint8Array> => {
    const expected = asset.uncompressedBytes;
    const expectedHash = asset.uncompressedSha256;
    if (expected === undefined || expectedHash === undefined) {
      throw new Error(`wasm64 资产 ${asset.name} 缺少解压回执`);
    }
    const decoder = await zstd();
    // 独立作用域：decode 返回后 compressed 立刻离开词法作用域，计算 SHA-256 时不再同时常驻。
    const decoded = await (async () => {
      const delivered = await fetchVerifiedAsset(asset, skipCachePut);
      return decoder.decode(delivered, expected);
    })();
    if (decoded.byteLength !== expected || (await sha256Of(decoded)) !== expectedHash) {
      throw new Error(`wasm64 资产 ${asset.name} 解压后校验失败`);
    }
    return decoded;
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
          // OPFS 写入失败（如磁盘配额满）自动降级回 SharedArrayBuffer。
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
    const packIndex = JSON.parse(new TextDecoder().decode(indexRaw)) as PackIndexLike;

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
  } catch (error) {
    if (glueUrl) URL.revokeObjectURL(glueUrl);
    for (const key of Object.keys(library)) delete library[key];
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
    },
  };
};
