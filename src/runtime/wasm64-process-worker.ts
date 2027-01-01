/**
 * 实验性 wasm64：一个 Worker 承载一个 Lean 进程（--server 或 --worker）。
 * 在 Chrome 里直接由该 Worker 运行 PROXY_TO_PTHREAD 版 glue，pthread 由 Emscripten 自行派生。
 */

// V8 默认只保留 10 帧；wasm 爆栈需要完整调用环才能定位。
(Error as ErrorConstructor & { stackTraceLimit?: number }).stackTraceLimit = 200;

import {
  mountLibraries,
  unpackLibraries,
  unpackLibrary,
  type OpenOpfsReader,
} from './lean-library-mount';
import {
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

export { mountLibraries, unpackLibraries, unpackLibrary, type OpenOpfsReader };

type LeanModule = WorkerLeanModule & {
  wasmMemory?: { readonly buffer: ArrayBufferLike };
};

type PollMessage = { readonly type: 'pollMemory'; readonly id?: number };

/** Emscripten JS 错误通道中明确代表运行时/pthread 致命崩溃的模式（不匹配正常 Lean 诊断）。 */
const FATAL_RUNTIME_STDERR_RE =
  /\bpthread sent an error\b|Aborted\(|RuntimeError:\s*(?:memory access out of bounds|unreachable|table index is out of bounds)|RangeError:\s*(?:Maximum call stack size exceeded|call stack size exceeded)|cannot enlarge memory/i;

const scope = self as unknown as PostScope;
let activeLean: LeanModule | null = null;

const reporter = createWorkerFailureReporter(scope);
// pthread 的未捕获异常会冒泡到本 Worker；Chrome 会再包一层 ErrorEvent，必须解包后再回传。
installGlobalWorkerErrorHandlers(self, 'Lean wasm64 worker', reporter);

const start = async (data: BaseStartMessage): Promise<void> => {
  reporter.reset();
  const readers = createReaderLifecycle();
  reporter.setCloseReaders(readers.closeReaders);

  try {
    const { default: createLean } = (await import(/* @vite-ignore */ data.glueUrl)) as {
      default: (options: Record<string, unknown>) => Promise<LeanModule>;
    };
    const lean = await createLean({
      noInitialRun: true,
      ...(typeof data.pthreadPoolSize === 'number'
        ? { pthreadPoolSize: data.pthreadPoolSize }
        : {}),
      mainScriptUrlOrBlob: data.glueUrl,
      lspStdin: data.stdin,
      lspProcessExit: (code: number) => {
        // PROXY_TO_PTHREAD 下 main 派发后主线程立即触发 exit(0)，真实进程仍在 pthread 上运行，不能提前关闭 OPFS 句柄。
        if (code !== 0) readers.closeReaders();
        scope.postMessage({ exit: code });
      },
      onMemoryResize: (memoryBytes: number) => scope.postMessage({ memoryBytes }),
      onAbort: (what: unknown) => reporter.report(what, 'Lean wasm64 process aborted.'),
      instantiateWasm: createInstantiateWasm(data.wasmModule, (error) => reporter.report(error)),
      locateFile: createLocateFileGuard(),
      print: (text: string) => scope.postMessage({ stderr: `${text}\n` }),
      printErr: (text: string) => {
        scope.postMessage({ stderr: `${text}\n` });
        if (FATAL_RUNTIME_STDERR_RE.test(text)) {
          reporter.report(text, 'Lean wasm64 runtime failed.');
        }
      },
    });
    activeLean = lean;

    prepareLeanFilesystem(lean.FS);

    // 每次 mmap 都重新取视图：Wasm 内存可能在挂载/编译期间扩容。
    const heapView = lean.wasmMemory ? () => new Uint8Array(lean.wasmMemory!.buffer) : undefined;
    const freePtr =
      typeof lean._free === 'function' ? (ptr: number) => lean._free!(ptr) : undefined;
    readers.setReaders(await mountWorkerLibrariesIfNeeded(data, lean.FS, heapView, freePtr));

    let lastMemoryBytes = lean.wasmMemory?.buffer.byteLength ?? 0;
    attachStdioStreams(lean.FS, scope, () => {
      const memoryBytes = lean.wasmMemory?.buffer.byteLength;
      if (typeof memoryBytes === 'number' && memoryBytes !== lastMemoryBytes) {
        lastMemoryBytes = memoryBytes;
        scope.postMessage({ memoryBytes });
      }
    });

    lean.FS.chdir('/workspace');
    const initialMemoryBytes = lean.wasmMemory?.buffer.byteLength;
    if (typeof initialMemoryBytes === 'number') lastMemoryBytes = initialMemoryBytes;
    scope.postMessage({
      ready: true,
      ...(typeof initialMemoryBytes === 'number' ? { memoryBytes: initialMemoryBytes } : {}),
    });

    applyLeanWorkerEnv(
      lean,
      data.pthreadPoolSize !== undefined ? { maxThreads: data.pthreadPoolSize } : {},
    );
    // PROXY_TO_PTHREAD 下 callMain 只负责派发，返回不代表进程结束；真实退出码走 lspProcessExit。
    const code = runCallMain(lean, data.args);
    if (code !== 0) {
      readers.closeReaders();
      scope.postMessage({ failure: `callMain 返回 ${code}` });
    }
  } catch (error) {
    readers.closeReaders();
    throw error;
  }
};

self.onmessage = (event: MessageEvent<BaseStartMessage | PollMessage>) => {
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
  start(data).catch((error: unknown) => reporter.report(error));
};
