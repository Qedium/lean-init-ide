/**
 * 实验性 wasm64 语言服务器入口：加载 64 位运行时 → 起监督器 → 返回与 wasm32
 * 相同形状的 LeanSessionServer。不稳定，仅在用户手动选择 wasm64 且浏览器支持
 * Memory64 时使用；默认生产路径为自研 wasm32 运行时。
 */
import type { MemoryTier } from '../site/device';
import type { AssetDownloadProgress } from './fetch-verified-asset';
import { wasm64Available } from './lean-wasm64-available';
import {
  WASM64_WASM,
  loadWasm64Runtime,
  wasm64Manifest,
  type Wasm64Manifest,
} from './lean-wasm64-runtime';
import {
  createWasm64Supervisor,
  type LeanProcessFactory,
  type Wasm64SessionServer,
} from './lean-wasm64-supervisor';
import { WASM64_MAX_LEAN_NUM_THREADS } from './wasm-worker-common';

export { wasm64Available };

const INIT_CAPS_STORAGE_KEY = 'lean-lsp-init-caps-v1:wasm64';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** 按 manifest + wasm 哈希读取缓存的 `initialize` 能力结果，版本不一致时自动失效。 */
export const readCachedInitResult = (
  cacheId: string,
  storage?: Pick<Storage, 'getItem'> | null,
): Record<string, unknown> | undefined => {
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(INIT_CAPS_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || parsed.cacheId !== cacheId) return undefined;
    const result = parsed.result;
    if (!isRecord(result) || !isRecord(result.capabilities)) return undefined;
    return result;
  } catch {
    return undefined;
  }
};

/** 持久化裁剪后的 `initialize` 能力结果，使热启动跳过 `--server` bootstrap 进程。 */
export const writeCachedInitResult = (
  cacheId: string,
  result: Record<string, unknown>,
  storage?: Pick<Storage, 'setItem'> | null,
): void => {
  if (!storage || !isRecord(result) || !isRecord(result.capabilities)) return;
  try {
    storage.setItem(INIT_CAPS_STORAGE_KEY, JSON.stringify({ cacheId, result }));
  } catch {
    // 隐私模式或配额满时忽略写入，下次按冷启动处理。
  }
};

export type Wasm64ServerOptions = {
  readonly manifest?: Wasm64Manifest;
  /** 额外挂载的库 id（std / mathlib / mathlib-full）；依赖会自动展开。 */
  readonly extensions?: readonly string[];
  /** 按需 Mathlib 扩展的用户 import 列表。 */
  readonly onDemandImports?: readonly string[];
  /** 设备内存档位（供按需 Mathlib 预算检查）。 */
  readonly memoryTier?: MemoryTier;
  /** 按需解析出模块/分片计划时的日志回调。 */
  readonly onMathlibPlan?: (plan: {
    readonly modules: number;
    readonly chunks: number;
    readonly totalBytes?: number;
    readonly heaviestImport?: string;
  }) => void;
  /** 线性内存上限（字节）；非 iOS 16 GiB / iOS 2 GiB。 */
  readonly maxMemoryBytes?: number;
  /** 线性内存实际增长时回调（字节）；接内存守卫。 */
  readonly onMemoryBytes?: (bytes: number) => void;
  /** Worker 触发 RangeError 自动降级后回传实际获批的线性内存上限。 */
  readonly onMaxMemoryBytes?: (bytes: number) => void;
  /** 进程崩溃等终态错误。 */
  readonly onError?: (message: string) => void;
  readonly onStage?: (stage: string) => void;
  readonly onAssetProgress?: (
    progress: AssetDownloadProgress & { readonly assetName: string },
  ) => void;
  readonly startupTimeoutMs?: number;
  /** 测试注入：覆盖能力缓存存储（传 null 禁用）。 */
  readonly initCapsStorage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  /** 测试注入：替换真实的 Worker 进程工厂。 */
  readonly createFactory?: (
    runtime: Awaited<ReturnType<typeof loadWasm64Runtime>>,
    options: {
      maxMemoryBytes?: number;
      onMemoryBytes?: (bytes: number) => void;
      onMaxMemoryBytes?: (bytes: number) => void;
      startupTimeoutMs: number;
    },
  ) => LeanProcessFactory;
};

export const createWasm64LanguageServer = async (
  options: Wasm64ServerOptions = {},
): Promise<Wasm64SessionServer> => {
  const activeManifest = options.manifest ?? wasm64Manifest;
  const wasmAsset = activeManifest.assets.find((item) => item.name === WASM64_WASM);
  const initCacheId = `${activeManifest.cacheKey}:${wasmAsset?.uncompressedSha256 ?? wasmAsset?.sha256 ?? 'none'}`;
  const defaultStorage = (() => {
    if (options.initCapsStorage !== undefined) return options.initCapsStorage;
    if (options.createFactory !== undefined) return null;
    try {
      return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
    } catch {
      return null;
    }
  })();
  const cachedInitializeResult = readCachedInitResult(initCacheId, defaultStorage);

  const runtime = await loadWasm64Runtime({
    ...(options.manifest ? { manifest: options.manifest } : {}),
    ...(options.extensions ? { extensions: options.extensions } : {}),
    ...(options.onDemandImports ? { onDemandImports: options.onDemandImports } : {}),
    ...(options.memoryTier ? { memoryTier: options.memoryTier } : {}),
    ...(options.onMathlibPlan ? { onMathlibPlan: options.onMathlibPlan } : {}),
    ...(options.onStage ? { onStage: options.onStage } : {}),
    ...(options.onAssetProgress ? { onAssetProgress: options.onAssetProgress } : {}),
  });
  try {
    const createFactory =
      options.createFactory ?? (await import('./wasm64-process')).createWasm64ProcessFactory;
    const factory = createFactory(runtime, {
      ...(options.maxMemoryBytes !== undefined ? { maxMemoryBytes: options.maxMemoryBytes } : {}),
      ...(options.onMemoryBytes ? { onMemoryBytes: options.onMemoryBytes } : {}),
      ...(options.onMaxMemoryBytes ? { onMaxMemoryBytes: options.onMaxMemoryBytes } : {}),
      startupTimeoutMs: options.startupTimeoutMs ?? 10 * 60_000,
    });
    const server = await createWasm64Supervisor(factory, {
      maxWorkerThreads: WASM64_MAX_LEAN_NUM_THREADS,
      ...(options.onError ? { onError: options.onError } : {}),
      ...(cachedInitializeResult ? { cachedInitializeResult } : {}),
      ...(defaultStorage
        ? {
            onInitializeResult: (result) =>
              writeCachedInitResult(initCacheId, result, defaultStorage),
          }
        : {}),
    });
    return {
      ...server,
      dispose: () => {
        server.dispose();
        runtime.dispose();
      },
    };
  } catch (error) {
    runtime.dispose();
    throw error;
  }
};
