/**
 * 自研 wasm32 语言服务器入口：拉取资产 → 绑定进程工厂 → 启动与 wasm64 共用的
 * LSP 监督器，返回与 LeanSession 兼容的 `{ transport, sampleMemoryBytes, dispose }`。
 */
import type { LeanSessionServer } from './lean-session';
import {
  loadWasm32Runtime,
  wasm32Manifest,
  type LoadWasm32Options,
  type LoadedWasm32Runtime,
} from './lean-wasm32-runtime';
import {
  createWasm64Supervisor,
  type LeanProcessFactory,
  type Wasm64SessionServer,
} from './lean-wasm64-supervisor';
import { createWasm32ProcessFactory } from './wasm32-process';

export type Wasm32ServerOptions = LoadWasm32Options & {
  readonly maxMemoryBytes?: number;
  readonly onMemoryBytes?: (bytes: number) => void;
  readonly onMaxMemoryBytes?: (bytes: number) => void;
  readonly onError?: (message: string) => void;
  readonly startupTimeoutMs?: number;
  /** 测试注入：覆盖资产加载与进程工厂，避免单测真的下载或启动 Worker。 */
  readonly loadRuntime?: (options: LoadWasm32Options) => Promise<LoadedWasm32Runtime>;
  readonly createProcessFactory?: (
    runtime: LoadedWasm32Runtime,
    hooks: {
      maxMemoryBytes?: number;
      onMemoryBytes?: (bytes: number) => void;
      onMaxMemoryBytes?: (bytes: number) => void;
      startupTimeoutMs: number;
    },
  ) => LeanProcessFactory;
};

export type LeanWasm32Server = LeanSessionServer & {
  readonly sampleMemoryBytes: () => Promise<number | null>;
};

const DEFAULT_STARTUP_TIMEOUT_MS = 120_000;

/** 同 cacheKey 的 initialize 能力在同页内复用，二次启动/切课跳过 --server 引导进程。 */
const cachedInitByCacheKey = new Map<string, Record<string, unknown>>();

/** 仅用于单测清理进程内缓存。 */
export const resetWasm32InitCache = (): void => {
  cachedInitByCacheKey.clear();
};

export const createLeanWasm32Server = async (
  options: Wasm32ServerOptions = {},
): Promise<LeanWasm32Server> => {
  const load = options.loadRuntime ?? loadWasm32Runtime;
  const runtime = await load(options);
  const startupTimeoutMs = options.startupTimeoutMs ?? DEFAULT_STARTUP_TIMEOUT_MS;
  const factoryOptions = {
    ...(options.maxMemoryBytes !== undefined ? { maxMemoryBytes: options.maxMemoryBytes } : {}),
    ...(options.onMemoryBytes ? { onMemoryBytes: options.onMemoryBytes } : {}),
    ...(options.onMaxMemoryBytes ? { onMaxMemoryBytes: options.onMaxMemoryBytes } : {}),
    startupTimeoutMs,
  };
  const factory = options.createProcessFactory
    ? options.createProcessFactory(runtime, factoryOptions)
    : createWasm32ProcessFactory(runtime, factoryOptions);

  const cacheKey = (options.manifest ?? wasm32Manifest).cacheKey;
  const cachedInit = cachedInitByCacheKey.get(cacheKey);
  let supervisor: Wasm64SessionServer;
  try {
    supervisor = await createWasm64Supervisor(factory, {
      ...(options.onError ? { onError: options.onError } : {}),
      ...(cachedInit !== undefined ? { cachedInitializeResult: cachedInit } : {}),
      onInitializeResult: (result) => {
        if (cacheKey) cachedInitByCacheKey.set(cacheKey, result);
      },
    });
  } catch (error) {
    runtime.dispose();
    throw error;
  }

  let disposed = false;
  return {
    transport: supervisor.transport,
    sampleMemoryBytes: () => supervisor.sampleMemoryBytes?.() ?? Promise.resolve(null),
    dispose() {
      if (disposed) return;
      disposed = true;
      supervisor.dispose();
      runtime.dispose();
    },
  };
};
