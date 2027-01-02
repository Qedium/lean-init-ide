/**
 * wasm32 / wasm64 运行时资产加载器的共享原语：
 * - 扩展筛选、索引存在性与重名校验；
 * - CacheStorage + OPFS 命名空间锁 + stale 清理 + AssetPipeline 会话初始化；
 * - 按需扩展分片匹配、OPFS 已缓存体积扣除与过滤后索引回写；
 * - OPFS 分片保留集合裁剪与对象清理。
 */
import type { AssetLoaderPool } from './asset-loader-pool';
import type { SourceMode } from './asset-sources';
import type { AssetDownloadProgress } from './fetch-verified-asset';
import { readSourceModePreference } from '../sw/cn-mirror';
import {
  normalizePackLogicalName,
  buildFilteredPackIndex,
  selectPackChunksForModules,
  type PackIndexLike,
} from './mathlib-on-demand';
import {
  acquireOpfsNamespaceLock,
  openOpfsPackStore,
  opfsPackFileName,
  pruneStaleNamespaces,
  type OpfsLockLease,
  type OpfsPackRef,
  type OpfsPackStore,
  type OpfsStorageLike,
} from './opfs-pack-store';
import {
  createAssetPipeline,
  createOptionalAssetWorkerPool,
  openRuntimeCache,
  shareBytes,
  type AssetPipeline,
  type CandidateManifestLike,
  type PipelineAsset,
  type ZstdDecoder,
} from './wasm-asset-pipeline';

export type RuntimeAssetLike = PipelineAsset & {
  readonly key: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly uncompressedBytes?: number;
  readonly uncompressedSha256?: string;
};

export type RuntimeExtensionLike<TAsset extends RuntimeAssetLike = RuntimeAssetLike> = {
  readonly id: string;
  readonly mode?: string;
  readonly requires?: readonly string[];
  readonly assets: readonly TAsset[];
  readonly depIndexAsset?: TAsset;
};

export type RuntimeManifestLike<
  TAsset extends RuntimeAssetLike = RuntimeAssetLike,
  TExtension extends RuntimeExtensionLike<TAsset> = RuntimeExtensionLike<TAsset>,
> = CandidateManifestLike & {
  readonly cacheKey: string;
  readonly assets: readonly TAsset[];
  readonly extensions?: readonly TExtension[];
};

export type SelectedExtensionsPartition<
  TAsset extends RuntimeAssetLike,
  TExtension extends RuntimeExtensionLike<TAsset>,
> = {
  readonly eagerAssets: TAsset[];
  readonly onDemandExtensions: TExtension[];
};

export const formatRuntimeCdnUrl = (
  manifest: Pick<RuntimeManifestLike, 'cacheKey'>,
  asset: Pick<RuntimeAssetLike, 'key' | 'sha256'>,
): string => `/cdn/${asset.key}?r=${manifest.cacheKey}&h=${asset.sha256.slice(0, 12)}`;

export const partitionAndValidateExtensions = <
  TAsset extends RuntimeAssetLike,
  TExtension extends RuntimeExtensionLike<TAsset>,
>(
  label: string,
  manifest: RuntimeManifestLike<TAsset, TExtension>,
  selectedExtensions: readonly TExtension[],
): SelectedExtensionsPartition<TAsset, TExtension> => {
  const seenExtensionIds = new Set<string>();
  for (const extension of selectedExtensions) {
    if (seenExtensionIds.has(extension.id)) {
      throw new Error(`${label} 扩展重复: ${extension.id}`);
    }
    seenExtensionIds.add(extension.id);
    if (
      manifest.extensions &&
      !manifest.extensions.some((candidate) => candidate.id === extension.id)
    ) {
      throw new Error(`${label} 未知扩展: ${extension.id}`);
    }
    const indexAsset = extension.assets.find((item) => item.name.endsWith('.index.json'));
    if (!indexAsset) throw new Error(`${label} 扩展 ${extension.id} 缺少索引资产`);
  }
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
    if (assetNames.has(asset.name)) throw new Error(`${label} 扩展资产重名: ${asset.name}`);
    assetNames.add(asset.name);
  }
  return {
    eagerAssets: [...manifest.assets, ...eagerExtensions.flatMap((extension) => extension.assets)],
    onDemandExtensions,
  };
};

export type RuntimePipelineSessionOptions<TAsset extends RuntimeAssetLike> = {
  readonly arch: 'wasm32' | 'wasm64';
  readonly manifest: RuntimeManifestLike<TAsset>;
  readonly fetchImpl?: typeof fetch;
  readonly createZstd?: () => Promise<ZstdDecoder>;
  readonly createAssetLoaderPool?: () => AssetLoaderPool;
  readonly opfsStorage?: OpfsStorageLike;
  readonly onStage?: (stage: string) => void;
  readonly onAssetProgress?: (
    progress: AssetDownloadProgress & { readonly assetName: string },
  ) => void;
  readonly assetTimeoutMs?: number;
  readonly sourceMode?: SourceMode | null;
  readonly candidateUrls: (asset: TAsset) => readonly string[];
  readonly cacheUrl: (asset: TAsset) => string;
  readonly rawWasmCacheUrl: (sha256: string) => string;
};

export type RuntimePipelineSession<TAsset extends RuntimeAssetLike> = {
  readonly opfsStore: OpfsPackStore | null;
  readonly namespaceLease: OpfsLockLease | null;
  readonly pipeline: AssetPipeline<TAsset>;
};

export const createRuntimePipelineSession = async <TAsset extends RuntimeAssetLike>(
  options: RuntimePipelineSessionOptions<TAsset>,
): Promise<RuntimePipelineSession<TAsset>> => {
  const { arch, manifest } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const cache = await openRuntimeCache(arch, manifest.cacheKey);
  const opfsPrefix = `${arch}-`;
  const namespace = `${opfsPrefix}${manifest.cacheKey}`;
  let namespaceLease = await acquireOpfsNamespaceLock(namespace, options.opfsStorage);
  try {
    const opfsStore = await openOpfsPackStore(namespace, options.opfsStorage);
    if (!opfsStore) {
      await namespaceLease?.release();
      namespaceLease = null;
    } else {
      void pruneStaleNamespaces(opfsPrefix, opfsStore.dir, options.opfsStorage).catch(
        () => undefined,
      );
    }
    const workerPool = createOptionalAssetWorkerPool(options);
    const sourceMode =
      options.sourceMode !== undefined
        ? options.sourceMode
        : await readSourceModePreference(typeof caches !== 'undefined' ? caches : null);

    const pipeline = createAssetPipeline<TAsset>({
      arch,
      label: arch,
      cache,
      opfsStore,
      fetchImpl,
      ...(options.createZstd !== undefined ? { createZstd: options.createZstd } : {}),
      workerPool,
      ...(options.assetTimeoutMs !== undefined ? { timeoutMs: options.assetTimeoutMs } : {}),
      sourceMode,
      ...(options.onStage !== undefined ? { onStage: options.onStage } : {}),
      ...(options.onAssetProgress !== undefined
        ? { onAssetProgress: options.onAssetProgress }
        : {}),
      candidateUrls: (asset) => [...options.candidateUrls(asset)],
      cacheUrl: options.cacheUrl,
      rawWasmCacheUrl: options.rawWasmCacheUrl,
    });

    return { opfsStore, namespaceLease, pipeline };
  } catch (error) {
    await namespaceLease?.release();
    throw error;
  }
};

export const selectOnDemandChunkAssets = <TAsset extends RuntimeAssetLike>(
  label: string,
  extension: RuntimeExtensionLike<TAsset>,
  packIndex: PackIndexLike,
  modules: readonly string[],
): TAsset[] => {
  const selectedChunkPaths = selectPackChunksForModules(packIndex, modules);
  const selectedChunkAssets: TAsset[] = [];
  for (const chunkPath of selectedChunkPaths) {
    const matched = extension.assets.find(
      (item) => item.name === chunkPath || item.name === `${chunkPath}.bin`,
    );
    if (!matched) throw new Error(`${label} 扩展 ${extension.id} 缺少分片 ${chunkPath}`);
    if (typeof matched.sha256 !== 'string' || matched.sha256.trim().length === 0) {
      throw new Error(`${label} 扩展 ${extension.id} 分片 ${chunkPath} 缺少 sha256 元数据`);
    }
    if (!Number.isFinite(matched.bytes) || matched.bytes < 0) {
      throw new Error(`${label} 扩展 ${extension.id} 分片 ${chunkPath} 字节数非法`);
    }
    if (
      matched.uncompressedBytes !== undefined &&
      (!Number.isFinite(matched.uncompressedBytes) || matched.uncompressedBytes < 0)
    ) {
      throw new Error(`${label} 扩展 ${extension.id} 分片 ${chunkPath} 未压缩字节数非法`);
    }
    selectedChunkAssets.push(matched);
  }
  return selectedChunkAssets;
};

export const computeRequiredDownloadRawBytes = async <TAsset extends RuntimeAssetLike>(
  selectedChunkAssets: readonly TAsset[],
  opfsStore: OpfsPackStore | null,
): Promise<number> => {
  let requiredDownloadRawBytes = 0;
  for (const asset of selectedChunkAssets) {
    if (!Number.isFinite(asset.bytes) || asset.bytes < 0) {
      throw new Error(`分片 ${asset.name} 字节数非法`);
    }
    if (
      asset.uncompressedBytes !== undefined &&
      (!Number.isFinite(asset.uncompressedBytes) || asset.uncompressedBytes < 0)
    ) {
      throw new Error(`分片 ${asset.name} 未压缩字节数非法`);
    }
    const logicalName = normalizePackLogicalName(asset.name);
    const hasReceipt =
      asset.uncompressedBytes !== undefined &&
      typeof asset.uncompressedSha256 === 'string' &&
      asset.uncompressedSha256.length > 0;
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
  return requiredDownloadRawBytes;
};

export const writeFilteredPackIndex = <TAsset extends RuntimeAssetLike>(
  packIndex: PackIndexLike,
  indexAssetName: string,
  selectedChunkAssets: readonly TAsset[],
  library: Record<string, Uint8Array>,
  opfsPacks: Record<string, OpfsPackRef>,
): boolean => {
  if (indexAssetName.trim().length === 0) {
    throw new Error('过滤索引资产名不能为空');
  }
  // 仅挂载本次选中的分片对应的文件，避免旧/无关 import 分片堆积到 MEMFS（OPFS 缓存保留）。
  const selectedLogicalNames = new Set(
    selectedChunkAssets
      .map((asset) => normalizePackLogicalName(asset.name))
      .filter((name) => Object.hasOwn(opfsPacks, name) || Object.hasOwn(library, name)),
  );
  const filtered = buildFilteredPackIndex(packIndex, selectedLogicalNames);
  if (filtered.chunks.length > 0) {
    library[indexAssetName] = shareBytes(new TextEncoder().encode(JSON.stringify(filtered)));
    return true;
  }
  return false;
};

export const pruneRuntimeOpfsPacks = async <
  TAsset extends RuntimeAssetLike,
  TExtension extends RuntimeExtensionLike<TAsset>,
>(
  opfsStore: OpfsPackStore,
  manifest: RuntimeManifestLike<TAsset, TExtension>,
  opfsPacks: Record<string, OpfsPackRef>,
  isPack: (name: string) => boolean,
  normalizeName: (name: string) => string,
): Promise<void> => {
  const keepFileNames = new Set<string>();
  const collectPackFiles = (assets: readonly TAsset[]): void => {
    for (const asset of assets) {
      if (isPack(asset.name) && asset.uncompressedSha256) {
        keepFileNames.add(opfsPackFileName(normalizeName(asset.name), asset.uncompressedSha256));
      }
    }
  };
  collectPackFiles(manifest.assets);
  for (const extension of manifest.extensions ?? []) collectPackFiles(extension.assets);
  for (const ref of Object.values(opfsPacks)) keepFileNames.add(ref.fileName);
  try {
    await opfsStore.prune(keepFileNames);
  } catch {
    // OPFS 清理失败不得中断运行时加载主流程。
  }
};

export const clearRecord = (record: Record<string, unknown>): void => {
  for (const key of Object.keys(record)) delete record[key];
};
