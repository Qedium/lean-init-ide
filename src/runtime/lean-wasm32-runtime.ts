/**
 * 自研 wasm32 运行时资产加载器：读取 config/lean4-runtime.json，
 * 复用 wasm-asset-pipeline 完成校验、zstd 解压、CacheStorage 流式编译与 OPFS 持久化，
 * 并合并 runtime-extensions.ts 预热的扩展包（Std / Batteries）。
 */
import manifestJson from '../../config/lean4-runtime.json';
import { parseWasm32Manifest, type Wasm32Asset, type Wasm32Manifest } from './manifest-schema';
import type { AssetLoaderPool } from './asset-loader-pool';
import { readSourceModePreference } from '../sw/cn-mirror';
import type { SourceMode } from './asset-sources.mjs';
import { normalizeChunkLogicalName } from './lean-library-mount';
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
import {
  buildAssetCandidateUrls,
  createAssetPipeline,
  createOptionalAssetWorkerPool,
  openRuntimeCache,
  runAssetQueue,
  shareBytes,
  type ZstdDecoder,
} from './wasm-asset-pipeline';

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
  const fetchImpl = options.fetchImpl ?? fetch;
  const cache = await openRuntimeCache('wasm32', manifest.cacheKey);
  const opfsStore = await openOpfsPackStore(`wasm32-${manifest.cacheKey}`, options.opfsStorage);
  const namespaceLease = opfsStore
    ? await acquireOpfsNamespaceLock(opfsStore.dir, options.opfsStorage)
    : null;
  if (opfsStore) {
    void pruneStaleNamespaces('wasm32-', opfsStore.dir, options.opfsStorage).catch(() => undefined);
  }
  const workerPool = createOptionalAssetWorkerPool(options);
  const sourceMode =
    options.sourceMode !== undefined
      ? options.sourceMode
      : await readSourceModePreference(typeof caches !== 'undefined' ? caches : null);

  const pipeline = createAssetPipeline<Wasm32Asset>({
    arch: 'wasm32',
    label: 'wasm32',
    cache,
    opfsStore,
    fetchImpl,
    createZstd: options.createZstd,
    workerPool,
    timeoutMs: options.assetTimeoutMs,
    sourceMode,
    onStage: options.onStage,
    candidateUrls: (asset) => wasm32CandidateUrls(manifest, asset),
    cacheUrl: (asset) => wasm32CdnUrl(manifest, asset),
    rawWasmCacheUrl,
  });

  let wasmModule: WebAssembly.Module | undefined;
  let glueText: string | undefined;
  const library: Record<string, Uint8Array> = {};
  const opfsPacks: Record<string, OpfsPackRef> = {};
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

  try {
    await runAssetQueue(manifest.assets, processAsset, options.concurrency);

    if (!wasmModule) throw new Error(`wasm32 资产 ${WASM32_WASM} 缺失`);
    if (!glueText) throw new Error(`wasm32 资产 ${WASM32_GLUE} 缺失`);
    if (!library[WASM32_INDEX]) throw new Error(`wasm32 资产 ${WASM32_INDEX} 缺失`);

    // 合并已由 runtime-extensions.ts 下载/持久化的扩展包（Std / Batteries）。
    if (options.extensionPacks) {
      for (const [name, value] of Object.entries(options.extensionPacks)) {
        if (isOpfsPackRef(value)) opfsPacks[name] = value;
        else library[name] = new Uint8Array(value);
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
    pipeline.dispose();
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
