/**
 * 自研 wasm32：LeanProcessFactory 的浏览器实现——每个进程一个宿主 Worker + 共享 stdin 环形缓冲，
 * 并由父线程直接持有物理 pthread Worker 与共享 WebAssembly.Memory 引用。
 */
import Wasm32ProcessWorker from './wasm32-process-worker.ts?worker';
import { WASM32_MEMORY_BYTES } from '../site/device';
import { adaptWasm32Glue } from './lean-wasm32-glue';
import type { LoadedWasm32Runtime } from './lean-wasm32-runtime';
import {
  FrameDecoder,
  RING_CONTROL_BYTES,
  RingFrameQueue,
  RingWriter,
  encodeFrame,
} from './lean-wasm64-frames';
import type { LeanProcessFactory, LspMessage } from './lean-wasm64-supervisor';
import { WASM32_SERVER_MAX_MEMORY_BYTES } from './wasm32-memory';
import { formatWorkerError } from './wasm64-error';

/** stdin 容量：单帧上限同时约束 didOpen 的文本大小（上层已限制 8 MiB）。 */
const RING_BYTES = 8 * 1024 * 1024 + 8192;
const SERVER_PTHREAD_POOL = 8;
const WORKER_PTHREAD_POOL = 16;

const fullTextDidChangeKey = (message: LspMessage): string | undefined => {
  if (message.method !== 'textDocument/didChange') return undefined;
  const uri = message.params?.textDocument?.uri;
  const changes = message.params?.contentChanges;
  if (
    typeof uri !== 'string' ||
    !Array.isArray(changes) ||
    changes.length === 0 ||
    changes.some((change) => change.range !== undefined)
  ) {
    return undefined;
  }
  return `didChange:${uri.toLowerCase()}`;
};

type ThreadControl =
  | { readonly type: 'create'; readonly id: number; readonly url: string }
  | { readonly type: 'post'; readonly id: number; readonly data: unknown }
  | { readonly type: 'terminate'; readonly id: number };

type ProcessEvent = {
  thread?: ThreadControl;
  ready?: true;
  wasmMemory?: WebAssembly.Memory;
  stdout?: Uint8Array;
  stderr?: string;
  exit?: number;
  failure?: string;
  memoryBytes?: number;
  maxMemoryBytes?: number;
};

export type Wasm32ProcessHooks = {
  readonly maxMemoryBytes?: number;
  readonly onMemoryBytes?: (bytes: number) => void;
  /** Worker 实际获批的线性内存上限（触发 RangeError 自动降级时低于请求值）。 */
  readonly onMaxMemoryBytes?: (bytes: number) => void;
  readonly startupTimeoutMs: number;
};

export const createWasm32ProcessFactory =
  (runtime: LoadedWasm32Runtime, hooks: Wasm32ProcessHooks): LeanProcessFactory =>
  (args, callbacks) => {
    const isServerBootstrap = args.includes('--server');
    const poolSize = isServerBootstrap ? SERVER_PTHREAD_POOL : WORKER_PTHREAD_POOL;
    const requestedMaxBytes = hooks.maxMemoryBytes ?? WASM32_MEMORY_BYTES;
    // --server 引导进程不挂载任何 .olean 库，限制在 512 MiB 以免白白预留 4 GiB 虚拟地址空间。
    const maxMemoryBytes = isServerBootstrap
      ? Math.min(requestedMaxBytes, WASM32_SERVER_MAX_MEMORY_BYTES)
      : requestedMaxBytes;

    const glueUrl = URL.createObjectURL(
      new Blob([adaptWasm32Glue(runtime.glueText, poolSize)], { type: 'text/javascript' }),
    );
    const worker = new Wasm32ProcessWorker({ name: `lean-wasm32 ${args.join(' ')}` });
    const ringBuffer = new SharedArrayBuffer(RING_CONTROL_BYTES + RING_BYTES);
    const ring = new RingWriter(ringBuffer, RING_BYTES);
    const decoder = new FrameDecoder();
    const pthreads = new Map<number, Worker>();
    let processWasmMemory: WebAssembly.Memory | undefined;
    let disposed = false;
    let resolveReady: () => void = () => undefined;
    let rejectReady: (reason: Error) => void = () => undefined;
    const ready = new Promise<void>((resolve, reject) => {
      resolveReady = resolve;
      rejectReady = reject;
    });

    const startupTimer = setTimeout(
      () => fail('Lean wasm32 process startup timed out.'),
      hooks.startupTimeoutMs,
    );

    const dispose = (): void => {
      if (disposed) return;
      disposed = true;
      clearTimeout(startupTimer);
      rejectReady(new DOMException('Lean process was disposed.', 'AbortError'));
      outbound.dispose();
      ring.close();
      processWasmMemory = undefined;
      for (const pthread of pthreads.values()) pthread.terminate();
      pthreads.clear();
      worker.terminate();
      URL.revokeObjectURL(glueUrl);
    };

    const fail = (message: string): void => {
      if (disposed) return;
      rejectReady(new Error(message));
      dispose();
      callbacks.onFailure(message);
    };

    const outbound = new RingFrameQueue(ring, {
      onError: (error) => fail(error instanceof Error ? error.message : String(error)),
    });

    worker.onmessage = (event: MessageEvent<ProcessEvent>) => {
      if (disposed) return;
      const data = event.data;
      try {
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
            pthread.onmessage = (pthreadEvent: MessageEvent) => {
              if (!disposed) {
                worker.postMessage({ threadEvent: { id: thread.id, data: pthreadEvent.data } });
              }
            };
            pthread.onerror = (pthreadError: ErrorEvent) => {
              pthreadError.preventDefault();
              fail(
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
          return;
        }
        if (data.ready) {
          clearTimeout(startupTimer);
          if (data.wasmMemory) processWasmMemory = data.wasmMemory;
          if (!isServerBootstrap && typeof data.maxMemoryBytes === 'number') {
            hooks.onMaxMemoryBytes?.(data.maxMemoryBytes);
          }
          resolveReady();
        }
        if (typeof data.memoryBytes === 'number') hooks.onMemoryBytes?.(data.memoryBytes);
        if (data.stdout) {
          for (const message of decoder.push(data.stdout)) {
            callbacks.onMessage(message as LspMessage);
          }
        }
        if (typeof data.stderr === 'string' && data.stderr) {
          console.warn('Lean 4:', data.stderr.slice(0, 4096));
        }
        if (typeof data.exit === 'number') callbacks.onExit(data.exit);
        if (typeof data.failure === 'string') fail(data.failure);
      } catch (error) {
        fail(error instanceof Error ? error.message : String(error));
      }
    };

    worker.onerror = (event: ErrorEvent) => {
      event.preventDefault();
      fail(
        formatWorkerError(
          event.error ?? event,
          event.message || 'Lean wasm32 process worker failed.',
        ),
      );
    };

    worker.onmessageerror = () => {
      fail('Lean wasm32 process worker message deserialization failed.');
    };

    worker.postMessage({
      type: 'start',
      glueUrl,
      wasmModule: runtime.wasmModule,
      maxMemoryBytes,
      library: isServerBootstrap ? {} : runtime.library,
      ...(isServerBootstrap || !runtime.opfsPacks ? {} : { opfsPacks: runtime.opfsPacks }),
      stdin: { buffer: ringBuffer, capacity: RING_BYTES },
      args,
    });

    return {
      ready,
      sampleMemoryBytes: () => Promise.resolve(processWasmMemory?.buffer.byteLength ?? null),
      send(message) {
        if (disposed) return;
        try {
          outbound.enqueue(encodeFrame(message), fullTextDidChangeKey(message));
        } catch (error) {
          fail(error instanceof Error ? error.message : String(error));
        }
      },
      dispose,
    };
  };
