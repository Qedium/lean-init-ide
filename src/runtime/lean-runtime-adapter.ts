/**
 * 统一 Lean 运行时适配层：将 wasm32 与实验性 wasm64 收敛到同一套自研运行时栈
 * （资产加载、进程监督器、OPFS 懒挂载、LSP 传输与内存采样），让 LeanPanel / SessionController
 * 只需面对统一句柄，彻底告别上游第三方包补丁。
 */
import { resolveRuntimeMemoryCeiling, type LeanRuntimeArch, type MemoryTier } from '../site/device';
import type { AssetDownloadProgress } from './fetch-verified-asset';
import type { LeanSessionServer } from './lean-session';
import {
  createLeanWasm32Server,
  type LeanWasm32Server,
  type Wasm32ServerOptions,
} from './lean-wasm32-server';
import { wasm64Available } from './lean-wasm64-available';
import { createWasm64LanguageServer, type Wasm64ServerOptions } from './lean-wasm64-server';
import type { Wasm64SessionServer } from './lean-wasm64-supervisor';
import type { ExtensionPacks, RuntimeExtensionId } from './runtime-extensions';

export type LeanRuntimeStatus = {
  readonly state: string;
  readonly message?: string;
};

export type LeanRuntimeHandle = {
  readonly arch: LeanRuntimeArch;
  readonly server: LeanSessionServer;
  /** 读取当前 Wasm 线性内存字节数；不支持或未就绪时返回 null。 */
  sampleMemoryBytes(): Promise<number | null>;
};

export type CreateLeanRuntimeOptions = {
  readonly arch: LeanRuntimeArch;
  readonly memoryTier: MemoryTier;
  readonly extensionPacks: ExtensionPacks;
  readonly activeExtensions: readonly RuntimeExtensionId[];
  /** 按需扩展（如全量 Mathlib）解析所需的当前代码 import 模块列表。 */
  readonly onDemandImports?: readonly string[];
  readonly onStatus: (status: LeanRuntimeStatus) => void;
  readonly onMemoryBytes: (bytes: number) => void;
  /** wasm32 Worker 触发 RangeError 自动降级后回传实际获批的线性内存上限。 */
  readonly onMaxMemoryBytes?: (bytes: number) => void;
  readonly onWasm64FallbackLog?: () => void;
  readonly onWasm64LoadingLog?: () => void;
  readonly onWasm64Stage?: (stage: string) => void;
  readonly onAssetProgress?: (
    progress: AssetDownloadProgress & { readonly assetName: string },
  ) => void;
  readonly onMathlibPlan?: (plan: {
    readonly modules: number;
    readonly chunks: number;
    readonly totalBytes?: number;
    readonly heaviestImport?: string;
  }) => void;
  /** 测试注入：覆盖 wasm64 可用性判定与各架构服务端工厂。 */
  readonly isWasm64Available?: () => boolean;
  readonly createWasm32Server?: (options: Wasm32ServerOptions) => Promise<LeanWasm32Server>;
  readonly createWasm64Server?: (options: Wasm64ServerOptions) => Promise<Wasm64SessionServer>;
};

/**
 * 创建并启动对应架构的 Lean 运行时，返回统一句柄。
 * wasm64 清单未发布时自动回退到 wasm32 并通过 `onWasm64FallbackLog` 提示调用方。
 */
export const createLeanRuntime = async (
  options: CreateLeanRuntimeOptions,
): Promise<LeanRuntimeHandle> => {
  let effectiveArch: LeanRuntimeArch = options.arch;
  const hasWasm64 = options.isWasm64Available ? options.isWasm64Available() : wasm64Available();
  if (effectiveArch === 'wasm64' && !hasWasm64) {
    options.onWasm64FallbackLog?.();
    effectiveArch = 'wasm32';
  }

  if (effectiveArch === 'wasm64') {
    options.onStatus({ state: 'loading' });
    options.onWasm64LoadingLog?.();
    const createServer = options.createWasm64Server ?? createWasm64LanguageServer;
    const server = await createServer({
      extensions: options.activeExtensions,
      memoryTier: options.memoryTier,
      maxMemoryBytes: resolveRuntimeMemoryCeiling('wasm64', options.memoryTier),
      ...(options.onDemandImports ? { onDemandImports: options.onDemandImports } : {}),
      ...(options.onWasm64Stage ? { onStage: options.onWasm64Stage } : {}),
      ...(options.onAssetProgress ? { onAssetProgress: options.onAssetProgress } : {}),
      ...(options.onMathlibPlan ? { onMathlibPlan: options.onMathlibPlan } : {}),
      ...(options.onMaxMemoryBytes ? { onMaxMemoryBytes: options.onMaxMemoryBytes } : {}),
      onMemoryBytes: options.onMemoryBytes,
      onError: (message) => options.onStatus({ state: 'error', message }),
    });
    options.onStatus({ state: 'ready' });
    return {
      arch: 'wasm64',
      server,
      sampleMemoryBytes: () => server.sampleMemoryBytes?.() ?? Promise.resolve(null),
    };
  }

  options.onStatus({ state: 'loading' });
  const createServer = options.createWasm32Server ?? createLeanWasm32Server;
  const server = await createServer({
    maxMemoryBytes: resolveRuntimeMemoryCeiling('wasm32', options.memoryTier),
    extensionPacks: options.extensionPacks,
    onMemoryBytes: options.onMemoryBytes,
    ...(options.onMaxMemoryBytes ? { onMaxMemoryBytes: options.onMaxMemoryBytes } : {}),
    onError: (message) => options.onStatus({ state: 'error', message }),
  });
  options.onStatus({ state: 'ready' });
  return {
    arch: 'wasm32',
    server,
    sampleMemoryBytes: () => server.sampleMemoryBytes(),
  };
};
