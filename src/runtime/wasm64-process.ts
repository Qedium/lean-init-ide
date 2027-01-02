/**
 * 实验性 wasm64：LeanProcessFactory 的浏览器实现——每个进程一个 Worker + 共享 stdin 环形缓冲。
 */
import Wasm64ProcessWorker from './wasm64-process-worker.ts?worker';
import { createWorkerMemorySampler } from './lean-memory-guard';
import type { LoadedWasm64Runtime } from './lean-wasm64-runtime';
import type { LeanProcessFactory } from './lean-wasm64-supervisor';
import { createRingBackedLeanProcess, type CommonProcessEvent } from './wasm-process-shared';
import { WASM64_MAX_LEAN_NUM_THREADS, resolveWasmPthreadPoolSize } from './wasm-worker-common';

type ProcessEvent = CommonProcessEvent & {
  type?: string;
  id?: number;
  maxMemoryBytes?: number;
};

export type Wasm64ProcessHooks = {
  maxMemoryBytes?: number;
  onMemoryBytes?: (bytes: number) => void;
  onMaxMemoryBytes?: (bytes: number) => void;
  startupTimeoutMs: number;
  drainTimeoutMs?: number;
  hardwareConcurrency?: number;
  isIOS?: boolean;
  maxWorkerThreads?: number;
};

export const createWasm64ProcessFactory =
  (runtime: LoadedWasm64Runtime, hooks: Wasm64ProcessHooks): LeanProcessFactory =>
  (args, callbacks) => {
    const isServerBootstrap = args.includes('--server');
    const poolSize = resolveWasmPthreadPoolSize({
      isServerBootstrap,
      maxWorkerThreads: hooks.maxWorkerThreads ?? WASM64_MAX_LEAN_NUM_THREADS,
      ...('hardwareConcurrency' in hooks ? { hardwareConcurrency: hooks.hardwareConcurrency } : {}),
      ...('isIOS' in hooks ? { isIOS: hooks.isIOS } : {}),
    });
    const worker = new Wasm64ProcessWorker({ name: `lean-wasm64 ${args.join(' ')}` });
    const memorySampler = createWorkerMemorySampler((message) => worker.postMessage(message));

    return createRingBackedLeanProcess<ProcessEvent>({
      label: 'wasm64',
      stderrLabel: 'Lean 4 (wasm64):',
      worker,
      glueUrl: runtime.glueUrl,
      wasmModule: runtime.wasmModule,
      library: runtime.library,
      ...(runtime.opfsPacks ? { opfsPacks: runtime.opfsPacks } : {}),
      extraStartFields: {
        pthreadPoolSize: poolSize,
        ...(hooks.maxMemoryBytes !== undefined ? { maxMemoryBytes: hooks.maxMemoryBytes } : {}),
      },
      args,
      isServerBootstrap,
      callbacks,
      startupTimeoutMs: hooks.startupTimeoutMs,
      ...(hooks.drainTimeoutMs !== undefined ? { drainTimeoutMs: hooks.drainTimeoutMs } : {}),
      // exit:0 是 PROXY_TO_PTHREAD 派发完成的伪退出，真实进程仍在 pthread 上跑。
      ignoreZeroExit: true,
      ...(hooks.onMemoryBytes !== undefined ? { onMemoryBytes: hooks.onMemoryBytes } : {}),
      sampleMemoryBytes: memorySampler.sample,
      onWorkerMessage: (data, context) => {
        if (memorySampler.handleMessage(data)) return true;
        if (data.ready) {
          context.clearStartupTimer();
          context.resolveReady();
        }
        return false;
      },
      onDispose: () => {
        memorySampler.dispose();
      },
    });
  };
