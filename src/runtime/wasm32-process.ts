/**
 * 自研 wasm32：LeanProcessFactory 的浏览器实现——每个进程一个宿主 Worker + 共享 stdin 环形缓冲，
 * 并由父线程直接持有物理 pthread Worker 与共享 WebAssembly.Memory 引用。
 */
import Wasm32ProcessWorker from './wasm32-process-worker.ts?worker';
import { WASM32_MEMORY_BYTES } from '../site/device';
import { adaptWasm32Glue } from './lean-wasm32-glue';
import type { LoadedWasm32Runtime } from './lean-wasm32-runtime';
import type { LeanProcessFactory } from './lean-wasm64-supervisor';
import { WASM32_SERVER_MAX_MEMORY_BYTES } from './wasm32-memory';
import { createRingBackedLeanProcess, type CommonProcessEvent } from './wasm-process-shared';
import { resolveWasmPthreadPoolSize } from './wasm-worker-common';
import { formatWorkerError } from './wasm64-error';

type ThreadControl =
  | { readonly type: 'create'; readonly id: number; readonly url: string }
  | { readonly type: 'post'; readonly id: number; readonly data: unknown }
  | { readonly type: 'terminate'; readonly id: number };

type ProcessEvent = CommonProcessEvent & {
  thread?: ThreadControl;
  wasmMemory?: WebAssembly.Memory;
  maxMemoryBytes?: number;
};

export type Wasm32ProcessHooks = {
  readonly maxMemoryBytes?: number;
  readonly onMemoryBytes?: (bytes: number) => void;
  /** Worker 实际获批的线性内存上限（触发 RangeError 自动降级时低于请求值）。 */
  readonly onMaxMemoryBytes?: (bytes: number) => void;
  readonly startupTimeoutMs: number;
  readonly hardwareConcurrency?: number;
  readonly isIOS?: boolean;
};

export const createWasm32ProcessFactory =
  (runtime: LoadedWasm32Runtime, hooks: Wasm32ProcessHooks): LeanProcessFactory =>
  (args, callbacks) => {
    const isServerBootstrap = args.includes('--server');
    const poolSize = resolveWasmPthreadPoolSize({
      isServerBootstrap,
      ...('hardwareConcurrency' in hooks ? { hardwareConcurrency: hooks.hardwareConcurrency } : {}),
      ...('isIOS' in hooks ? { isIOS: hooks.isIOS } : {}),
    });
    const requestedMaxBytes = hooks.maxMemoryBytes ?? WASM32_MEMORY_BYTES;
    // --server 引导进程不挂载任何 .olean 库，限制在 512 MiB 以免白白预留 4 GiB 虚拟地址空间。
    const maxMemoryBytes = isServerBootstrap
      ? Math.min(requestedMaxBytes, WASM32_SERVER_MAX_MEMORY_BYTES)
      : requestedMaxBytes;

    const glueUrl = URL.createObjectURL(
      new Blob([adaptWasm32Glue(runtime.glueText, poolSize)], { type: 'text/javascript' }),
    );
    const worker = new Wasm32ProcessWorker({ name: `lean-wasm32 ${args.join(' ')}` });
    const pthreads = new Map<number, Worker>();
    let processWasmMemory: WebAssembly.Memory | undefined;

    return createRingBackedLeanProcess<ProcessEvent>({
      label: 'wasm32',
      stderrLabel: 'Lean 4:',
      worker,
      glueUrl,
      wasmModule: runtime.wasmModule,
      library: runtime.library,
      ...(runtime.opfsPacks ? { opfsPacks: runtime.opfsPacks } : {}),
      extraStartFields: { maxMemoryBytes, pthreadPoolSize: poolSize },
      args,
      isServerBootstrap,
      callbacks,
      startupTimeoutMs: hooks.startupTimeoutMs,
      ...(hooks.onMemoryBytes !== undefined ? { onMemoryBytes: hooks.onMemoryBytes } : {}),
      sampleMemoryBytes: () => Promise.resolve(processWasmMemory?.buffer.byteLength ?? null),
      onWorkerMessage: (data, context) => {
        if (data.thread) {
          const thread = data.thread;
          if (thread.type === 'create') {
            if (thread.url !== glueUrl || pthreads.size >= poolSize || pthreads.has(thread.id)) {
              throw new Error('Unexpected Lean pthread allocation.');
            }
            const pthread = new Worker(glueUrl, {
              type: 'module',
              // Emscripten ES module pthread 入口通过 globalThis.name === 'em-pthread' 识别自身角色。
              name: 'em-pthread',
            });
            pthreads.set(thread.id, pthread);
            pthread.onmessage = (pthreadEvent: MessageEvent<unknown>) => {
              if (!context.isDisposed()) {
                context.worker.postMessage({
                  threadEvent: { id: thread.id, data: pthreadEvent.data },
                });
              }
            };
            pthread.onerror = (pthreadError: ErrorEvent) => {
              pthreadError.preventDefault();
              context.fail(
                formatWorkerError(
                  pthreadError.error ?? pthreadError,
                  pthreadError.message || 'Lean pthread failed.',
                ),
              );
            };
          } else if (thread.type === 'post') {
            pthreads.get(thread.id)?.postMessage(thread.data);
          } else if (thread.type === 'terminate') {
            pthreads.get(thread.id)?.terminate();
            pthreads.delete(thread.id);
          }
          return true;
        }
        if (data.ready) {
          context.clearStartupTimer();
          if (data.wasmMemory) processWasmMemory = data.wasmMemory;
          if (!isServerBootstrap && typeof data.maxMemoryBytes === 'number') {
            hooks.onMaxMemoryBytes?.(data.maxMemoryBytes);
          }
          context.resolveReady();
        }
        return false;
      },
      onDispose: () => {
        processWasmMemory = undefined;
        for (const pthread of pthreads.values()) pthread.terminate();
        pthreads.clear();
      },
      onAfterTerminate: () => {
        URL.revokeObjectURL(glueUrl);
      },
    });
  };
