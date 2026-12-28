/**
 * 自研 wasm32 进程宿主 Worker：一个 Worker 承载一个 Lean 进程（--server 或 --worker）。
 *
 * 与 wasm64（PROXY_TO_PTHREAD）的核心差异：
 * 1. wasm32 的 `callMain` 是同步阻塞事件循环，因此这里覆盖 `globalThis.Worker`，
 *    把真实 pthread Worker 的创建/消息/销毁代理给父线程（`wasm32-process.ts`）；
 * 2. 预先分配共享 `WebAssembly.Memory`（桌面端 4 GiB，触发 RangeError 自动降级 2 GiB / 1 GiB）
 *    并在 `ready` 时回传引用与实际获批上限，父线程无需向阻塞中的 Worker 发消息即可零延迟采样。
 */

(Error as ErrorConstructor & { stackTraceLimit?: number }).stackTraceLimit = 200;

import { allocateSharedWasm32Memory } from './wasm32-memory';
import {
  DEFAULT_MAX_LEAN_NUM_THREADS,
  applyLeanWorkerEnv,
  attachStdioStreams,
  createInstantiateWasm,
  createLocateFileGuard,
  createReaderLifecycle,
  createWorkerFailureReporter,
  installGlobalWorkerErrorHandlers,
  mountWorkerLibrariesIfNeeded,
  prepareLeanFilesystem,
  runCallMain,
  type BaseStartMessage,
  type PostScope,
  type WorkerLeanModule,
} from './wasm-worker-common';

type ThreadMessage =
  | { readonly type: 'create'; readonly id: number; readonly url: string }
  | { readonly type: 'post'; readonly id: number; readonly data: unknown }
  | { readonly type: 'terminate'; readonly id: number };

type ThreadEventMessage = {
  readonly threadEvent: {
    readonly id: number;
    readonly data?: unknown;
    readonly error?: string;
  };
};

type StartMessage = BaseStartMessage & { readonly maxMemoryBytes: number };

type ProxyThread = {
  readonly id: number;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: { message: string }) => void) | null;
  postMessage: (data: unknown) => void;
  terminate: () => void;
};

const scope = self as unknown as PostScope;
const threads = new Map<number, ProxyThread>();
let nextThreadId = 0;

// 代理 Emscripten 内部 new Worker(url)，由父线程持有物理 pthread Worker 以便立即回收。
(globalThis as unknown as { Worker: unknown }).Worker =
  class VirtualPthreadWorker implements ProxyThread {
    readonly id: number;
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onerror: ((event: { message: string }) => void) | null = null;

    constructor(url: string | URL) {
      this.id = ++nextThreadId;
      threads.set(this.id, this);
      const thread: ThreadMessage = { type: 'create', id: this.id, url: String(url) };
      scope.postMessage({ thread });
    }

    postMessage(data: unknown): void {
      const thread: ThreadMessage = { type: 'post', id: this.id, data };
      scope.postMessage({ thread });
    }

    terminate(): void {
      threads.delete(this.id);
      const thread: ThreadMessage = { type: 'terminate', id: this.id };
      scope.postMessage({ thread });
    }
  };

const reporter = createWorkerFailureReporter(scope);
installGlobalWorkerErrorHandlers(self, 'Lean wasm32 worker', reporter);

const start = async (data: StartMessage): Promise<void> => {
  reporter.reset();
  const readers = createReaderLifecycle();
  reporter.setCloseReaders(readers.closeReaders);

  try {
    let exited = false;
    const onExit = (code: number): void => {
      readers.closeReaders();
      if (!exited) {
        exited = true;
        scope.postMessage({ exit: code });
      }
    };

    const { memory: wasmMemory, maxMemoryBytes: grantedMaxMemoryBytes } =
      allocateSharedWasm32Memory(data.maxMemoryBytes);
    let lastMemoryBytes = wasmMemory.buffer.byteLength;
    const reportMemory = (): void => {
      const memoryBytes = wasmMemory.buffer.byteLength;
      if (memoryBytes !== lastMemoryBytes) {
        lastMemoryBytes = memoryBytes;
        scope.postMessage({ memoryBytes });
      }
    };

    const { default: createLean } = (await import(/* @vite-ignore */ data.glueUrl)) as {
      default: (options: Record<string, unknown>) => Promise<WorkerLeanModule>;
    };
    const lean = await createLean({
      noInitialRun: true,
      onExit,
      lspProcessExit: onExit,
      lspStdin: data.stdin,
      wasmMemory,
      mainScriptUrlOrBlob: data.glueUrl,
      instantiateWasm: createInstantiateWasm(data.wasmModule, (error) => reporter.report(error)),
      locateFile: createLocateFileGuard(),
      print: (text: string) => scope.postMessage({ stderr: `${text}\n` }),
      printErr: (text: string) => scope.postMessage({ stderr: `${text}\n` }),
    });

    attachStdioStreams(lean.FS, scope, reportMemory);
    prepareLeanFilesystem(lean.FS);

    const freePtr =
      typeof lean._free === 'function' ? (ptr: number) => lean._free!(ptr) : undefined;
    readers.setReaders(
      await mountWorkerLibrariesIfNeeded(
        data,
        lean.FS,
        () => new Uint8Array(wasmMemory.buffer),
        freePtr,
      ),
    );

    lean.FS.chdir('/workspace');
    lastMemoryBytes = wasmMemory.buffer.byteLength;
    scope.postMessage({
      ready: true,
      memoryBytes: lastMemoryBytes,
      maxMemoryBytes: grantedMaxMemoryBytes,
      wasmMemory,
    });

    applyLeanWorkerEnv(lean, {
      maxThreads: Math.min(
        data.pthreadPoolSize ?? DEFAULT_MAX_LEAN_NUM_THREADS,
        DEFAULT_MAX_LEAN_NUM_THREADS,
      ),
    });
    onExit(runCallMain(lean, data.args));
  } catch (error) {
    readers.closeReaders();
    throw error;
  }
};

self.onmessage = (event: MessageEvent<StartMessage | ThreadEventMessage>) => {
  const data = event.data;
  if ('threadEvent' in data && data.threadEvent) {
    const thread = threads.get(data.threadEvent.id);
    if (data.threadEvent.error) thread?.onerror?.({ message: data.threadEvent.error });
    else thread?.onmessage?.({ data: data.threadEvent.data });
    return;
  }
  start(data as StartMessage).catch((error: unknown) => reporter.report(error));
};
