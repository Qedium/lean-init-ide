/**
 * 实验性 wasm64：一个 Worker 承载一个 Lean 进程（--server 或 --worker）。
 * 在 Chrome 里直接由该 Worker 运行 PROXY_TO_PTHREAD 版 glue，pthread 由 Emscripten 自行派生。
 * 与 scripts/wasm64-lsp-browser-worker.ts 对应（后者已在 Chrome LSP 链路验证）。
 *
 * 内存优化：
 * 1. `--server` 引导进程只做 LSP `initialize` 握手，跳过库挂载；
 * 2. 若宿主提供 OPFS 分片引用（`opfsPacks`），经 `FileSystemSyncAccessHandle` 挂 0 字节懒读
 *    MEMFS 节点，仅按需读取实际打开的 `.olean`；
 * 3. 无 OPFS 回退到 `library` SAB 时，单分片文件直接传递零拷贝 `subarray` 视图并流式写入
 *    `lean.FS.writeFile(..., { canOwn: true })`，消除 2.27 GB 全量深拷贝，并在启动后置空 `library`。
 */

// V8 默认只保留 10 帧；wasm 爆栈需要完整调用环才能定位。
(Error as ErrorConstructor & { stackTraceLimit?: number }).stackTraceLimit = 200;

import {
  LIBRARY_ROOT,
  UTC_TZIF,
  mountLibraries,
  unpackLibraries,
  unpackLibrary,
  type OpenOpfsReader,
} from './lean-library-mount';
import type { LazyFsApi, SyncPackReader } from './lazy-memfs';
import type { OpfsPackRef } from './opfs-pack-store';
import { formatWorkerError } from './wasm64-error';

export { mountLibraries, unpackLibraries, unpackLibrary, type OpenOpfsReader };

type FsApi = LazyFsApi & {
  chdir: (path: string) => void;
  getStream: (fd: number) => { stream_ops: Record<string, unknown> };
};

type LeanModule = {
  FS: FsApi;
  wasmMemory?: { readonly buffer: ArrayBufferLike };
  _free?: (ptr: number) => void;
  callMain: (args: string[]) => number;
};

type StartMessage = {
  readonly type: 'start';
  readonly glueUrl: string;
  readonly wasmModule: WebAssembly.Module;
  readonly library: Readonly<Record<string, Uint8Array>>;
  readonly opfsPacks?: Readonly<Record<string, OpfsPackRef>>;
  readonly stdin: { readonly buffer: SharedArrayBuffer; readonly capacity: number };
  readonly args: readonly string[];
};

type PollMessage = { readonly type: 'pollMemory'; readonly id?: number };

type PostScope = { postMessage: (message: unknown, transfer?: Transferable[]) => void };
const scope = self as unknown as PostScope;

const errorStack = (error: unknown, fallback?: string): string =>
  formatWorkerError(error, fallback);

/** Emscripten JS 错误通道中明确代表运行时/pthread 致命崩溃的模式（不匹配正常 Lean 诊断）。 */
const FATAL_RUNTIME_STDERR_RE =
  /\bpthread sent an error\b|Aborted\(|RuntimeError:\s*(?:memory access out of bounds|unreachable|table index is out of bounds)|RangeError:\s*(?:Maximum call stack size exceeded|call stack size exceeded)|cannot enlarge memory/i;

let activeLean: LeanModule | null = null;
let activeCloseReaders: (() => void) | null = null;
let failureReported = false;

const reportFailure = (error: unknown, fallback?: string): void => {
  if (failureReported) return;
  failureReported = true;
  activeCloseReaders?.();
  scope.postMessage({ failure: errorStack(error, fallback) });
};

// pthread 的未捕获异常会冒泡到本 Worker；Chrome 会再包一层 ErrorEvent，必须解包后再回传。
self.addEventListener('error', (event: ErrorEvent) => {
  event.preventDefault();
  reportFailure(event.error ?? event, event.message || 'Lean wasm64 worker failed.');
});

self.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
  event.preventDefault();
  reportFailure(event.reason, 'Lean wasm64 worker unhandled rejection.');
});

self.addEventListener('messageerror', () => {
  reportFailure('Lean wasm64 worker message deserialization failed.');
});

const start = async (data: StartMessage): Promise<void> => {
  failureReported = false;
  let openedReaders: SyncPackReader[] = [];
  const closeReaders = (): void => {
    for (const reader of openedReaders) {
      try {
        reader.close();
      } catch {
        // 关闭阶段吞掉已释放句柄错误。
      }
    }
    openedReaders = [];
  };
  activeCloseReaders = closeReaders;

  try {
    const { default: createLean } = (await import(/* @vite-ignore */ data.glueUrl)) as {
      default: (options: Record<string, unknown>) => Promise<LeanModule>;
    };
    const lean = await createLean({
      noInitialRun: true,
      mainScriptUrlOrBlob: data.glueUrl,
      lspStdin: data.stdin,
      lspProcessExit: (code: number) => {
        // PROXY_TO_PTHREAD 下 main 派发后主线程立即触发 exit(0)，真实进程仍在 pthread 上运行，不能提前关闭 OPFS 句柄。
        if (code !== 0) closeReaders();
        scope.postMessage({ exit: code });
      },
      onMemoryResize: (memoryBytes: number) => scope.postMessage({ memoryBytes }),
      onAbort: (what: unknown) => reportFailure(what, 'Lean wasm64 process aborted.'),
      instantiateWasm(
        imports: WebAssembly.Imports,
        receive: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void,
      ) {
        void WebAssembly.instantiate(data.wasmModule, imports).then(
          (instance) => receive(instance, data.wasmModule),
          (error: unknown) => scope.postMessage({ failure: errorStack(error) }),
        );
        return {};
      },
      locateFile: (name: string) => {
        throw new Error(`Unexpected unverified Lean file: ${name}`);
      },
      print: (text: string) => scope.postMessage({ stderr: `${text}\n` }),
      printErr: (text: string) => {
        scope.postMessage({ stderr: `${text}\n` });
        if (FATAL_RUNTIME_STDERR_RE.test(text)) {
          reportFailure(text, 'Lean wasm64 runtime failed.');
        }
      },
    });
    activeLean = lean;

    for (const dir of ['/lean/bin', LIBRARY_ROOT, '/workspace', '/etc']) lean.FS.mkdirTree(dir);
    lean.FS.writeFile('/etc/localtime', UTC_TZIF);

    // --server 引导进程只做 LSP initialize 握手，跳过数千个 .olean 的挂载。
    const isServerBootstrap = Array.isArray(data.args) && data.args.includes('--server');
    if (!isServerBootstrap) {
      // 每次 mmap 都重新取视图：Wasm 内存可能在挂载/编译期间扩容。
      const heapView = lean.wasmMemory ? () => new Uint8Array(lean.wasmMemory!.buffer) : undefined;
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
    // 挂载完成后立刻断开包映射引用，避免 callMain 同步阻塞期间闭锁 SAB/引用对象。
    (data as { library: unknown }).library = null;
    (data as { opfsPacks?: unknown }).opfsPacks = undefined;

    const stderrDecoder = new TextDecoder();
    let lastMemoryBytes = lean.wasmMemory?.buffer.byteLength ?? 0;
    for (const fd of [1, 2] as const) {
      const stream = lean.FS.getStream(fd);
      stream.stream_ops = {
        ...stream.stream_ops,
        write(_stream: unknown, buffer: Uint8Array, offset: number, length: number): number {
          const memoryBytes = lean.wasmMemory?.buffer.byteLength;
          if (typeof memoryBytes === 'number' && memoryBytes !== lastMemoryBytes) {
            lastMemoryBytes = memoryBytes;
            scope.postMessage({ memoryBytes });
          }
          const chunk = Uint8Array.from(buffer.subarray(offset, offset + length));
          if (fd === 1) scope.postMessage({ stdout: chunk }, [chunk.buffer]);
          else if (length > 0)
            scope.postMessage({ stderr: stderrDecoder.decode(chunk, { stream: true }) });
          return length;
        },
      };
    }

    lean.FS.chdir('/workspace');
    const initialMemoryBytes = lean.wasmMemory?.buffer.byteLength;
    if (typeof initialMemoryBytes === 'number') lastMemoryBytes = initialMemoryBytes;
    scope.postMessage({
      ready: true,
      ...(typeof initialMemoryBytes === 'number' ? { memoryBytes: initialMemoryBytes } : {}),
    });

    // PROXY_TO_PTHREAD 下 callMain 只负责派发，返回不代表进程结束；真实退出码走 lspProcessExit。
    let code: number;
    try {
      code = lean.callMain([...data.args]);
    } catch (error: unknown) {
      const exit = error as { name?: string; status?: number };
      if (exit?.name === 'ExitStatus' && typeof exit.status === 'number') code = exit.status;
      else throw error;
    }
    if (code !== 0) {
      closeReaders();
      scope.postMessage({ failure: `callMain 返回 ${code}` });
    }
  } catch (error) {
    closeReaders();
    throw error;
  }
};

self.onmessage = (event: MessageEvent<StartMessage | PollMessage>) => {
  const data = event.data;
  if (data.type === 'pollMemory') {
    const memoryBytes = activeLean?.wasmMemory?.buffer.byteLength ?? null;
    if (typeof data.id === 'number') {
      scope.postMessage({ type: 'memorySample', id: data.id, memoryBytes });
    } else if (typeof memoryBytes === 'number') {
      scope.postMessage({ memoryBytes });
    }
    return;
  }
  start(data).catch((error: unknown) => reportFailure(error));
};
