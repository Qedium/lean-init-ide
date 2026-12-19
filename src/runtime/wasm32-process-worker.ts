/**
 * 自研 wasm32 进程宿主 Worker：一个 Worker 承载一个 Lean 进程（--server 或 --worker）。
 *
 * 与 wasm64（PROXY_TO_PTHREAD）的核心差异：
 * 1. wasm32 的 `callMain` 是同步阻塞事件循环，因此这里覆盖 `globalThis.Worker`，
 *    把真实 pthread Worker 的创建/消息/销毁代理给父线程（`wasm32-process.ts`），
 *    确保 `dispose()` 时可以立刻终止全部 pthread，无需等待 `callMain` 返回；
 * 2. 预先分配共享 `WebAssembly.Memory`（桌面端 4 GiB，触发 RangeError 自动降级 2 GiB / 1 GiB）
 *    并在 `ready` 时回传引用与实际获批上限，父线程无需向阻塞中的 Worker 发消息即可零延迟采样；
 * 3. 库挂载直接复用与 wasm64 相同的 `mountLibraries`（OPFS 0 字节懒读 + SAB 零拷贝）。
 */

(Error as ErrorConstructor & { stackTraceLimit?: number }).stackTraceLimit = 200;

import { LIBRARY_ROOT, UTC_TZIF, mountLibraries } from './lean-library-mount';
import type { LazyFsApi, SyncPackReader } from './lazy-memfs';
import type { OpfsPackRef } from './opfs-pack-store';
import { allocateSharedWasm32Memory } from './wasm32-memory';
import { formatWorkerError } from './wasm64-error';

type FsApi = LazyFsApi & {
  chdir: (path: string) => void;
  getStream: (fd: number) => { stream_ops: Record<string, unknown> };
};

type LeanModule = {
  FS: FsApi;
  _free?: (ptr: number) => void;
  callMain: (args: string[]) => number;
};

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

type StartMessage = {
  readonly type: 'start';
  readonly glueUrl: string;
  readonly wasmModule: WebAssembly.Module;
  readonly maxMemoryBytes: number;
  readonly library: Readonly<Record<string, Uint8Array>>;
  readonly opfsPacks?: Readonly<Record<string, OpfsPackRef>>;
  readonly stdin: { readonly buffer: SharedArrayBuffer; readonly capacity: number };
  readonly args: readonly string[];
};

type PostScope = { postMessage: (message: unknown, transfer?: Transferable[]) => void };
const scope = self as unknown as PostScope;

type ProxyThread = {
  readonly id: number;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: { message: string }) => void) | null;
  postMessage: (data: unknown) => void;
  terminate: () => void;
};

const threads = new Map<number, ProxyThread>();
let nextThreadId = 0;
let activeCloseReaders: (() => void) | null = null;
let failureReported = false;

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

const errorStack = (error: unknown, fallback?: string): string =>
  formatWorkerError(error, fallback);

const reportFailure = (error: unknown, fallback?: string): void => {
  if (failureReported) return;
  failureReported = true;
  activeCloseReaders?.();
  scope.postMessage({ failure: errorStack(error, fallback) });
};

self.addEventListener('error', (event: ErrorEvent) => {
  event.preventDefault();
  reportFailure(event.error ?? event, event.message || 'Lean wasm32 worker failed.');
});

self.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
  event.preventDefault();
  reportFailure(event.reason, 'Lean wasm32 worker unhandled rejection.');
});

self.addEventListener('messageerror', () => {
  reportFailure('Lean wasm32 worker message deserialization failed.');
});

const start = async (data: StartMessage): Promise<void> => {
  failureReported = false;
  let openedReaders: SyncPackReader[] = [];
  const closeReaders = (): void => {
    for (const reader of openedReaders) {
      try {
        reader.close();
      } catch {
        // 关闭阶段忽略已释放句柄错误。
      }
    }
    openedReaders = [];
  };
  activeCloseReaders = closeReaders;

  try {
    let exited = false;
    const onExit = (code: number): void => {
      closeReaders();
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
      default: (options: Record<string, unknown>) => Promise<LeanModule>;
    };
    const lean = await createLean({
      noInitialRun: true,
      onExit,
      lspProcessExit: onExit,
      lspStdin: data.stdin,
      wasmMemory,
      mainScriptUrlOrBlob: data.glueUrl,
      instantiateWasm(
        imports: WebAssembly.Imports,
        receive: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void,
      ) {
        void WebAssembly.instantiate(data.wasmModule, imports).then(
          (instance) => receive(instance, data.wasmModule),
          (error: unknown) => reportFailure(error),
        );
        return {};
      },
      locateFile: (name: string) => {
        throw new Error(`Unexpected unverified Lean file: ${name}`);
      },
      print: (text: string) => scope.postMessage({ stderr: `${text}\n` }),
      printErr: (text: string) => scope.postMessage({ stderr: `${text}\n` }),
    });

    const stderrDecoder = new TextDecoder();
    for (const fd of [1, 2] as const) {
      const stream = lean.FS.getStream(fd);
      stream.stream_ops = {
        ...stream.stream_ops,
        write(_stream: unknown, buffer: Uint8Array, offset: number, length: number): number {
          reportMemory();
          if (length > 0) {
            const chunk = Uint8Array.from(buffer.subarray(offset, offset + length));
            if (fd === 1) scope.postMessage({ stdout: chunk }, [chunk.buffer]);
            else scope.postMessage({ stderr: stderrDecoder.decode(chunk, { stream: true }) });
          }
          return length;
        },
      };
    }

    for (const dir of ['/lean/bin', LIBRARY_ROOT, '/workspace', '/etc']) lean.FS.mkdirTree(dir);
    lean.FS.writeFile('/etc/localtime', UTC_TZIF);

    const isServerBootstrap = Array.isArray(data.args) && data.args.includes('--server');
    if (!isServerBootstrap) {
      const heapView = () => new Uint8Array(wasmMemory.buffer);
      const freePtr =
        typeof lean._free === 'function' ? (ptr: number) => lean._free!(ptr) : undefined;
      openedReaders = await mountLibraries(
        lean.FS,
        data.library,
        data.opfsPacks,
        undefined,
        heapView,
        freePtr,
      );
    }
    (data as { library: unknown }).library = null;
    (data as { opfsPacks?: unknown }).opfsPacks = undefined;

    lean.FS.chdir('/workspace');
    lastMemoryBytes = wasmMemory.buffer.byteLength;
    scope.postMessage({
      ready: true,
      memoryBytes: lastMemoryBytes,
      maxMemoryBytes: grantedMaxMemoryBytes,
      wasmMemory,
    });

    let code: number;
    try {
      code = lean.callMain([...data.args]);
    } catch (error: unknown) {
      const exit = error as { name?: string; status?: number };
      if (exit?.name === 'ExitStatus' && typeof exit.status === 'number') code = exit.status;
      else throw error;
    }
    onExit(code);
  } catch (error) {
    closeReaders();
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
  start(data as StartMessage).catch((error: unknown) => reportFailure(error));
};
