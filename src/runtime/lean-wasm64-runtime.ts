/**
 * 实验性 wasm64 运行时的资产加载：复用 wasm-asset-pipeline 完成校验、zstd 解压、
 * CacheStorage 流式编译与 OPFS 持久化；Mathlib 按需加载与内存预算检查保持独立。
 */
import manifestJson from '../../config/lean4-wasm64-runtime.json';
import {
  parsePackIndexJson,
  parseWasm64Manifest,
  type Wasm64Asset,
  type Wasm64Extension,
  type Wasm64Manifest,
} from './manifest-schema';
import type { SourceMode } from './asset-sources.mjs';
import type { AssetLoaderPool } from './asset-loader-pool';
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
import {
  buildAssetCandidateUrls,
  createAssetPipeline,
  createOptionalAssetWorkerPool,
  openRuntimeCache,
  runAssetQueue,
  shareBytes,
  type ZstdDecoder,
} from './wasm-asset-pipeline';

export type { Wasm64Asset, Wasm64Extension, Wasm64Manifest, ZstdDecoder };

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
  return buildAssetCandidateUrls<Wasm64Asset>({
    manifest,
    asset,
    rangedUrl: (m, a) => wasm64AssetUrl(m as Wasm64Manifest, a),
    cdnUrl: (m, a) => wasm64CdnUrl(m as Wasm64Manifest, a),
  });
};

const rawWasmCacheUrl = (sha256: string): string => `/wasm-lean4-64/lean-lsp.wasm?h=${sha256}`;

const requireAsset = (manifest: Wasm64Manifest, name: string): Wasm64Asset => {
  const asset = manifest.assets.find((candidate) => candidate.name === name);
  if (!asset) throw new Error(`wasm64 清单缺少资产 ${name}`);
  return asset;
};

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
  const cache = await openRuntimeCache('wasm64', manifest.cacheKey);
  const opfsStore = await openOpfsPackStore(`wasm64-${manifest.cacheKey}`, options.opfsStorage);
  const namespaceLease = opfsStore
    ? await acquireOpfsNamespaceLock(opfsStore.dir, options.opfsStorage)
    : null;
  if (opfsStore) {
    void pruneStaleWasm64Namespaces(opfsStore.dir, options.opfsStorage).catch(() => undefined);
  }
  const workerPool = createOptionalAssetWorkerPool(options);
  const sourceMode =
    options.sourceMode !== undefined
      ? options.sourceMode
      : await readSourceModePreference(typeof caches !== 'undefined' ? caches : null);

  const pipeline = createAssetPipeline<Wasm64Asset>({
    arch: 'wasm64',
    label: 'wasm64',
    cache,
    opfsStore,
    fetchImpl,
    createZstd: options.createZstd,
    workerPool,
    timeoutMs: options.assetTimeoutMs,
    sourceMode,
    onStage: options.onStage,
    candidateUrls: (asset) => wasm64CandidateUrls(manifest, asset),
    cacheUrl: (asset) => wasm64CdnUrl(manifest, asset),
    rawWasmCacheUrl,
  });

  let wasmModule: WebAssembly.Module | undefined;
  let glueUrl: string | undefined;
  const library: Record<string, Uint8Array> = {};
  const opfsPacks: Record<string, OpfsPackRef> = {};

  const processAsset = async (asset: Wasm64Asset): Promise<void> => {
    if (asset.name === WASM64_WASM) {
      wasmModule = await pipeline.processWasmAsset(asset);
      return;
    }
    if (asset.name === WASM64_GLUE) {
      const glueText = new TextDecoder().decode(await pipeline.download(asset, false));
      glueUrl = URL.createObjectURL(new Blob([glueText], { type: 'text/javascript' }));
      return;
    }
    if (asset.name.endsWith('.index.json')) {
      library[asset.name] = shareBytes(await pipeline.download(asset, false));
      return;
    }
    if (asset.name.endsWith('.pack.zst.bin')) {
      await pipeline.processPackAsset(asset, asset.name.replace(/\.zst\.bin$/, ''), {
        library,
        opfsPacks,
      });
      return;
    }
    await pipeline.download(asset, false);
  };

  const loadOnDemandExtension = async (extension: Wasm64Extension): Promise<void> => {
    const indexAsset = extension.assets.find((item) => item.name.endsWith('.index.json'));
    if (!indexAsset) throw new Error(`wasm64 扩展 ${extension.id} 缺少索引资产`);

    const requestedImports = (options.onDemandImports ?? []).filter(isMathlibImport);
    const indexRaw = await pipeline.download(indexAsset, false);
    const packIndex: PackIndexLike = parsePackIndexJson(
      new TextDecoder().decode(indexRaw),
      `wasm64 扩展 ${extension.id} 索引`,
    );

    let depIndex: MathlibDepIndex | null = null;
    if (extension.depIndexAsset) {
      const depRaw = await pipeline.download(extension.depIndexAsset, false);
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
    if (!budget.allowed) throw new MathlibBudgetExceededError(budget);

    if (selectedChunkAssets.length === 0) return;

    options.onMathlibPlan?.({
      modules: plan.modules.length,
      chunks: selectedChunkAssets.length,
      ...(plan.heaviestImport ? { heaviestImport: plan.heaviestImport.module } : {}),
    });

    await runAssetQueue(selectedChunkAssets, processAsset, options.concurrency);

    // 仅挂载本次选中的分片对应的文件，避免旧 import 分片残留堆积到 MEMFS（OPFS 缓存保留）。
    const selectedLogicalNames = new Set(
      selectedChunkAssets
        .map((asset) => normalizePackLogicalName(asset.name))
        .filter((name) => name in opfsPacks || name in library),
    );
    const filtered = buildFilteredPackIndex(packIndex, selectedLogicalNames);
    if (filtered.chunks.length > 0) {
      library[indexAsset.name] = shareBytes(new TextEncoder().encode(JSON.stringify(filtered)));
    }
  };

  try {
    await runAssetQueue(eagerAssets, processAsset, options.concurrency);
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
    pipeline.dispose();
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
