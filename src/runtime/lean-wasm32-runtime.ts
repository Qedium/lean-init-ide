/**
 * 自研 wasm32 运行时资产加载器：读取 config/lean4-runtime.json，
 * 复用 wasm-asset-pipeline 与 lean-wasm-runtime-shared 完成校验、zstd 解压、
 * CacheStorage 流式编译与 OPFS 持久化，并合并 runtime-extensions.ts 预热的扩展包。
 */
import manifestJson from '../../config/lean4-runtime.json';
import { probeStorageFreeBytes, type MemoryTier } from '../site/device';
import {
  parsePackIndexJson,
  parseWasm32Manifest,
  type Wasm32Asset,
  type Wasm32Extension,
  type Wasm32Manifest,
} from './manifest-schema';
import type { AssetLoaderPool } from './asset-loader-pool';
import type { SourceMode } from './asset-sources';
import { normalizeChunkLogicalName } from './lean-library-mount';
import {
  clearRecord,
  computeRequiredDownloadRawBytes,
  createRuntimePipelineSession,
  formatRuntimeCdnUrl,
  partitionAndValidateExtensions,
  pruneRuntimeOpfsPacks,
  selectOnDemandChunkAssets,
  writeFilteredPackIndex,
} from './lean-wasm-runtime-shared';
import {
  evaluateOnDemandMemoryBudget,
  isDepIndexSchemaV1,
  isOnDemandPackImport,
  OnDemandBudgetExceededError,
  planOnDemandModules,
  type MathlibDepIndex,
  type PackIndexLike,
} from './mathlib-on-demand';
import {
  isOpfsPackRef,
  takeAttachedOpfsNamespaceLease,
  type OpfsLockLease,
  type OpfsPackRef,
  type OpfsStorageLike,
} from './opfs-pack-store';
import type { ExtensionPacks } from './runtime-extensions';
import {
  buildAssetCandidateUrls,
  runAssetQueue,
  shareBytes,
  type ZstdDecoder,
} from './wasm-asset-pipeline';
import { WASM32_INITIAL_MEMORY_BYTES, wasm32MemoryBudgetForTier } from './wasm32-memory';

export type { Wasm32Asset, Wasm32Extension, Wasm32Manifest };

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

export type Wasm32OnDemandPlanEvent = {
  readonly extensionId: string;
  readonly modules: number;
  readonly chunks: number;
  readonly estimatedBytes: number;
  readonly estimatedPeakMemoryBytes?: number;
  readonly heaviestImport?: string;
};

export type LoadWasm32Options = {
  readonly manifest?: Wasm32Manifest;
  readonly extensionPacks?: ExtensionPacks;
  /** 从 wasm32 清单按 id 启用的扩展（支持 mode: 'eager' 与 mode: 'on-demand'）。 */
  readonly extensions?: readonly string[];
  /** 按需扩展（mode === 'on-demand'）的用户 import 模块列表。 */
  readonly onDemandImports?: readonly string[];
  /** 设备内存档位；'low' 强制 1 GiB 设备 <= 800 MiB 峰值预算，'standard' 上限 4 GiB。 */
  readonly memoryTier?: MemoryTier;
  /** 运行时基线常驻内存字节数；缺省为 wasm32 初始线性内存（256 MiB）。 */
  readonly baselineMemoryBytes?: number;
  /** 宿主实际获批的 wasm32 线性内存上限（会与档位峰值上限取最小值）。 */
  readonly maxMemoryBytes?: number;
  /** 可选 OPFS 可用空间覆写（字节），缺省通过 navigator.storage.estimate() 探测。 */
  readonly storageFreeBytes?: number | null;
  readonly onDemandPlan?: (plan: Wasm32OnDemandPlanEvent) => void;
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

export const wasm32ExtensionById = (
  id: string,
  manifest: Wasm32Manifest = wasm32Manifest,
): Wasm32Extension | undefined => manifest.extensions?.find((extension) => extension.id === id);

export const resolveWasm32ExtensionIds = (
  ids: Iterable<string>,
  manifest: Wasm32Manifest = wasm32Manifest,
): string[] => {
  const resolved = new Set<string>();
  const visiting = new Set<string>();
  const visit = (id: string) => {
    if (resolved.has(id) || visiting.has(id)) return;
    const extension = wasm32ExtensionById(id, manifest);
    if (!extension) throw new Error(`wasm32 清单缺少扩展 ${id}`);
    visiting.add(id);
    for (const dependency of extension.requires ?? []) visit(dependency);
    visiting.delete(id);
    resolved.add(id);
  };
  for (const id of ids) visit(id);
  return [...resolved];
};

export const wasm32AssetUrl = (manifest: Wasm32Manifest, asset: Wasm32Asset): string =>
  asset.ranged ? `/wasm-lean4/${asset.name}?v=${asset.sha256}` : wasm32CdnUrl(manifest, asset);

export const wasm32CdnUrl = (manifest: Wasm32Manifest, asset: Wasm32Asset): string =>
  formatRuntimeCdnUrl(manifest, asset);

export const wasm32CandidateUrls = (
  manifest: Wasm32Manifest,
  asset: Wasm32Asset,
  domestic = false,
): string[] => {
  void domestic;
  return buildAssetCandidateUrls<Wasm32Asset>({
    manifest,
    asset,
    rangedUrl: (m, a) => wasm32AssetUrl(m as Wasm32Manifest, a),
    cdnUrl: (m, a) => wasm32CdnUrl(m as Wasm32Manifest, a),
  });
};

const rawWasmCacheUrl = (sha256: string): string => `/wasm-lean4/lean.wasm?h=${sha256}`;

const isPackAsset = (name: string): boolean =>
  /\.(?:gz|zst)\.bin$/.test(name) && name.includes('.pack.');

export const loadWasm32Runtime = async (
  options: LoadWasm32Options = {},
): Promise<LoadedWasm32Runtime> => {
  const manifest = options.manifest ?? wasm32Manifest;

  const selectedExtensions = resolveWasm32ExtensionIds(options.extensions ?? [], manifest).map(
    (id) => {
      const extension = wasm32ExtensionById(id, manifest);
      if (!extension) throw new Error(`wasm32 清单缺少扩展 ${id}`);
      return extension;
    },
  );
  const { eagerAssets, onDemandExtensions } = partitionAndValidateExtensions(
    'wasm32',
    manifest,
    selectedExtensions,
  );

  const { opfsStore, namespaceLease, pipeline } = await createRuntimePipelineSession<Wasm32Asset>({
    arch: 'wasm32',
    manifest,
    ...(options.fetchImpl !== undefined ? { fetchImpl: options.fetchImpl } : {}),
    ...(options.createZstd !== undefined ? { createZstd: options.createZstd } : {}),
    ...(options.createAssetLoaderPool !== undefined
      ? { createAssetLoaderPool: options.createAssetLoaderPool }
      : {}),
    ...(options.opfsStorage !== undefined ? { opfsStorage: options.opfsStorage } : {}),
    ...(options.onStage !== undefined ? { onStage: options.onStage } : {}),
    ...(options.assetTimeoutMs !== undefined ? { assetTimeoutMs: options.assetTimeoutMs } : {}),
    ...(options.sourceMode !== undefined ? { sourceMode: options.sourceMode } : {}),
    candidateUrls: (asset) => wasm32CandidateUrls(manifest, asset),
    cacheUrl: (asset) => wasm32CdnUrl(manifest, asset),
    rawWasmCacheUrl,
  });

  let wasmModule: WebAssembly.Module | undefined;
  let glueText: string | undefined;
  const library: Record<string, Uint8Array> = {};
  const opfsPacks: Record<string, OpfsPackRef> = {};
  const trimmedIndexNames = new Set<string>();
  let extensionLease: OpfsLockLease | null = null;

  const processAsset = async (asset: Wasm32Asset): Promise<void> => {
    if (asset.name === 'producer-receipt.json') return;
    if (asset.name === WASM32_WASM) {
      wasmModule = await pipeline.processWasmAsset(asset);
      return;
    }
    if (asset.name === WASM32_GLUE) {
      glueText = new TextDecoder().decode(await pipeline.download(asset, false));
      return;
    }
    if (asset.name.endsWith('.index.json')) {
      library[asset.name] = shareBytes(await pipeline.download(asset, false));
      return;
    }
    if (isPackAsset(asset.name)) {
      await pipeline.processPackAsset(asset, normalizeChunkLogicalName(asset.name), {
        library,
        opfsPacks,
      });
      return;
    }
    await pipeline.download(asset, false);
  };

  const readPrewarmedOrDownload = async (asset: Wasm32Asset): Promise<Uint8Array> => {
    const prewarmed = options.extensionPacks?.[asset.name];
    if (prewarmed && !isOpfsPackRef(prewarmed)) {
      return new Uint8Array(prewarmed);
    }
    return pipeline.download(asset, false);
  };

  const loadOnDemandExtension = async (extension: Wasm32Extension): Promise<void> => {
    const indexAsset = extension.assets.find((item) => item.name.endsWith('.index.json'));
    if (!indexAsset) throw new Error(`wasm32 扩展 ${extension.id} 缺少索引资产`);
    // 按需扩展的原始预热索引不得未经裁剪直接透传到 library，否则无匹配分片时会导致 mountLibraries 崩溃。
    trimmedIndexNames.add(indexAsset.name);

    const indexRaw = await readPrewarmedOrDownload(indexAsset);
    const packIndex: PackIndexLike = parsePackIndexJson(
      new TextDecoder().decode(indexRaw),
      `wasm32 扩展 ${extension.id} 索引`,
    );

    let depIndex: MathlibDepIndex | null = null;
    if (extension.depIndexAsset) {
      const depRaw = await readPrewarmedOrDownload(extension.depIndexAsset);
      const parsed = JSON.parse(new TextDecoder().decode(depRaw)) as unknown;
      if (!isDepIndexSchemaV1(parsed)) {
        throw new Error(`wasm32 扩展 ${extension.id} 按需依赖索引格式非法`);
      }
      depIndex = parsed;
    }

    const rawImports = options.onDemandImports ?? [];
    const requestedImports = depIndex
      ? rawImports.filter(
          (name) => Object.hasOwn(depIndex.modules, name) || isOnDemandPackImport(name),
        )
      : rawImports.filter(isOnDemandPackImport);

    const plan = depIndex
      ? planOnDemandModules(depIndex, requestedImports)
      : {
          modules: [...new Set(requestedImports)].sort(),
          chunkIds: [],
          missing: [],
          estimatedBytes: 0,
        };

    const selectedChunkAssets = selectOnDemandChunkAssets(
      'wasm32',
      extension,
      packIndex,
      plan.modules,
    );
    const requiredDownloadRawBytes = await computeRequiredDownloadRawBytes(
      selectedChunkAssets,
      opfsStore,
    );

    const tier: MemoryTier = options.memoryTier ?? 'standard';
    const tierBudget = wasm32MemoryBudgetForTier(tier);
    const maxPeakMemoryBytes =
      options.maxMemoryBytes !== undefined
        ? Math.min(options.maxMemoryBytes, tierBudget.peakBudgetBytes)
        : tierBudget.peakBudgetBytes;
    const baselineMemoryBytes = options.baselineMemoryBytes ?? WASM32_INITIAL_MEMORY_BYTES;

    const storageFreeBytes =
      options.storageFreeBytes !== undefined
        ? options.storageFreeBytes
        : await probeStorageFreeBytes();

    const budget = evaluateOnDemandMemoryBudget({
      arch: 'wasm32',
      imports: requestedImports,
      plan,
      tier,
      baselineMemoryBytes,
      maxPeakMemoryBytes,
      requiredDownloadRawBytes,
      storageFreeBytes,
    });
    if (!budget.allowed) throw new OnDemandBudgetExceededError(budget);

    if (selectedChunkAssets.length === 0) return;

    options.onDemandPlan?.({
      extensionId: extension.id,
      modules: plan.modules.length,
      chunks: selectedChunkAssets.length,
      estimatedBytes: plan.estimatedBytes,
      ...(budget.estimatedPeakMemoryBytes !== undefined
        ? { estimatedPeakMemoryBytes: budget.estimatedPeakMemoryBytes }
        : {}),
      ...(plan.heaviestImport ? { heaviestImport: plan.heaviestImport.module } : {}),
    });

    await runAssetQueue(selectedChunkAssets, processAsset, options.concurrency);

    if (
      writeFilteredPackIndex(packIndex, indexAsset.name, selectedChunkAssets, library, opfsPacks)
    ) {
      trimmedIndexNames.add(indexAsset.name);
    }
  };

  try {
    await runAssetQueue(eagerAssets, processAsset, options.concurrency);
    for (const extension of onDemandExtensions) {
      await loadOnDemandExtension(extension);
    }

    if (!wasmModule) throw new Error(`wasm32 资产 ${WASM32_WASM} 缺失`);
    if (!glueText) throw new Error(`wasm32 资产 ${WASM32_GLUE} 缺失`);
    if (!library[WASM32_INDEX]) throw new Error(`wasm32 资产 ${WASM32_INDEX} 缺失`);

    // 合并已由 runtime-extensions.ts 下载/持久化的扩展包（Std / Batteries / on-demand 索引）。
    if (options.extensionPacks) {
      for (const [name, value] of Object.entries(options.extensionPacks)) {
        if (isOpfsPackRef(value)) opfsPacks[name] = value;
        else if (!trimmedIndexNames.has(name)) library[name] = new Uint8Array(value);
      }
      extensionLease = takeAttachedOpfsNamespaceLease(options.extensionPacks);
    }

    if (opfsStore) {
      await pruneRuntimeOpfsPacks(
        opfsStore,
        manifest,
        opfsPacks,
        isPackAsset,
        normalizeChunkLogicalName,
      );
    }
  } catch (error) {
    clearRecord(library);
    clearRecord(opfsPacks);
    void namespaceLease?.release();
    void extensionLease?.release();
    throw error;
  } finally {
    pipeline.dispose();
  }

  return {
    glueText,
    wasmModule,
    library,
    ...(Object.keys(opfsPacks).length > 0 ? { opfsPacks } : {}),
    dispose: () => {
      clearRecord(library);
      clearRecord(opfsPacks);
      void namespaceLease?.release();
      void extensionLease?.release();
    },
  };
};
