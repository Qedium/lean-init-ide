/**
 * wasm32 / wasm64 进程宿主 Worker 共享生命周期与消息辅助：
 * 统一 OPFS reader 句柄回收、单次失败上报、全局错误监听、基础目录/UTC 时区挂载、
 * 跳过 --server 的库挂载、stdio 零拷贝转发与 callMain ExitStatus 处理。
 */
import { isIOSDevice } from '../site/device';
import { LIBRARY_ROOT, UTC_TZIF, mountLibraries } from './lean-library-mount';
import type { LazyFsApi, SyncPackReader } from './lazy-memfs';
import type { OpfsPackRef } from './opfs-pack-store';
import { formatWorkerError } from './wasm64-error';

export type WorkerFsApi = LazyFsApi & {
  chdir: (path: string) => void;
  getStream: (fd: number) => { stream_ops: Record<string, unknown> };
};

export type WorkerLeanModule = {
  FS: WorkerFsApi;
  ENV?: Record<string, string>;
  _free?: (ptr: number) => void;
  callMain: (args: string[]) => number;
};

export type BaseStartMessage = {
  readonly type: 'start';
  readonly glueUrl: string;
  readonly wasmModule: WebAssembly.Module;
  readonly library: Readonly<Record<string, Uint8Array>>;
  readonly opfsPacks?: Readonly<Record<string, OpfsPackRef>>;
  readonly stdin: { readonly buffer: SharedArrayBuffer; readonly capacity: number };
  readonly args: readonly string[];
  readonly pthreadPoolSize?: number;
};

export type PostScope = {
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
};

export type ReaderLifecycle = {
  setReaders: (readers: SyncPackReader[]) => void;
  closeReaders: () => void;
};

export const createReaderLifecycle = (): ReaderLifecycle => {
  let openedReaders: SyncPackReader[] = [];
  return {
    setReaders: (readers) => {
      openedReaders = readers;
    },
    closeReaders: () => {
      for (const reader of openedReaders) {
        try {
          reader.close();
        } catch {
          // 关闭阶段忽略已释放句柄错误。
        }
      }
      openedReaders = [];
    },
  };
};

export type WorkerFailureReporter = {
  readonly reset: () => void;
  readonly setCloseReaders: (fn: (() => void) | null) => void;
  readonly report: (error: unknown, fallback?: string) => void;
};

export const createWorkerFailureReporter = (scope: PostScope): WorkerFailureReporter => {
  let failureReported = false;
  let activeCloseReaders: (() => void) | null = null;
  return {
    reset: () => {
      failureReported = false;
    },
    setCloseReaders: (fn) => {
      activeCloseReaders = fn;
    },
    report: (error, fallback) => {
      if (failureReported) return;
      failureReported = true;
      activeCloseReaders?.();
      scope.postMessage({ failure: formatWorkerError(error, fallback) });
    },
  };
};

export type WorkerErrorEventTarget = {
  addEventListener: {
    (type: 'error', listener: (event: ErrorEvent) => void): void;
    (type: 'unhandledrejection', listener: (event: PromiseRejectionEvent) => void): void;
    (type: 'messageerror', listener: () => void): void;
  };
};

export const installGlobalWorkerErrorHandlers = (
  target: WorkerErrorEventTarget,
  label: string,
  reporter: WorkerFailureReporter,
): void => {
  target.addEventListener('error', (event: ErrorEvent) => {
    event.preventDefault();
    reporter.report(event.error ?? event, event.message || `${label} failed.`);
  });
  target.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    event.preventDefault();
    reporter.report(event.reason, `${label} unhandled rejection.`);
  });
  target.addEventListener('messageerror', () => {
    reporter.report(`${label} message deserialization failed.`);
  });
};

export const prepareLeanFilesystem = (fs: WorkerFsApi): void => {
  for (const dir of ['/lean/bin', LIBRARY_ROOT, '/workspace', '/etc']) fs.mkdirTree(dir);
  fs.writeFile('/etc/localtime', UTC_TZIF);
};

export const mountWorkerLibrariesIfNeeded = async (
  data: BaseStartMessage,
  fs: WorkerFsApi,
  heapView: (() => Uint8Array) | undefined,
  freePtr: ((ptr: number) => void) | undefined,
): Promise<SyncPackReader[]> => {
  // --server 引导进程只做 LSP initialize 握手，跳过数千个 .olean 的挂载。
  const isServerBootstrap = Array.isArray(data.args) && data.args.includes('--server');
  const readers = isServerBootstrap
    ? []
    : await mountLibraries(fs, data.library, data.opfsPacks, undefined, heapView, freePtr);
  // 挂载完成后立刻断开包映射引用，避免 callMain 同步阻塞期间闭锁 SAB/引用对象。
  (data as { library: unknown }).library = null;
  (data as { opfsPacks?: unknown }).opfsPacks = undefined;
  return readers;
};

export const attachStdioStreams = (
  fs: WorkerFsApi,
  scope: PostScope,
  onWrite?: () => void,
): void => {
  const stderrDecoder = new TextDecoder();
  for (const fd of [1, 2] as const) {
    const stream = fs.getStream(fd);
    stream.stream_ops = {
      ...stream.stream_ops,
      write(_stream: unknown, buffer: Uint8Array, offset: number, length: number): number {
        onWrite?.();
        if (length > 0) {
          const chunk = Uint8Array.from(buffer.subarray(offset, offset + length));
          if (fd === 1) scope.postMessage({ stdout: chunk }, [chunk.buffer]);
          else scope.postMessage({ stderr: stderrDecoder.decode(chunk, { stream: true }) });
        }
        return length;
      },
    };
  }
};

export const createLocateFileGuard =
  () =>
  (name: string): string => {
    throw new Error(`Unexpected unverified Lean file: ${name}`);
  };

export const createInstantiateWasm =
  (wasmModule: WebAssembly.Module, onError: (error: unknown) => void) =>
  (
    imports: WebAssembly.Imports,
    receive: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void,
  ): Record<string, never> => {
    void WebAssembly.instantiate(wasmModule, imports).then(
      (instance) => receive(instance, wasmModule),
      (error: unknown) => onError(error),
    );
    return {};
  };

export const DEFAULT_MAX_LEAN_NUM_THREADS = 4;
export const WASM64_MAX_LEAN_NUM_THREADS = 8;
export const IOS_MAX_LEAN_NUM_THREADS = 2;
const FALLBACK_LEAN_NUM_THREADS = 2;

/**
 * Emscripten pthread 预热池不可下穿的安全底线（#610 死锁复盘 / #614 回归门禁）：
 * Lean 4 `--worker` 除 `-jN` 算力线程外，FileWorker 还会额外派生多个 dedicated 线程，
 * 将预热池压到 4/10 会导致 4 核 CI 100% 确定性静默卡死在 loading 阶段。
 */
export const SERVER_PTHREAD_POOL_FLOOR = 8;
export const WORKER_PTHREAD_POOL_FLOOR = 16;
/**
 * 非 iOS 桌面端 Wasm64 `--worker` 预热池大小：
 * 单文件并发检查多条重型 Mathlib 定理（如多条 linarith / nlinarith 叠加类型类搜索）时，
 * Lean 4 除了 `-jN` 常规算力线程外还会派生大量 `Task.Priority.dedicated` 专用线程，
 * 16 槽位会在重型 Mathlib 文件下触发 `Lean LSP exhausted its pthread pool (16 active)`；
 * 提升到 32 可提供充裕余量，iOS 与 wasm32 继续保持 16 槽位。
 */
export const WASM64_WORKER_PTHREAD_POOL_SIZE = 32;

export const SERVER_PTHREAD_POOL_SIZE = SERVER_PTHREAD_POOL_FLOOR;

export const WORKER_PTHREAD_POOL_MIN = 8;
export const WORKER_PTHREAD_POOL_MAX = WORKER_PTHREAD_POOL_FLOOR;

export type PthreadPoolOptions = {
  readonly isServerBootstrap?: boolean;
  readonly hardwareConcurrency?: number;
  readonly isIOS?: boolean;
  /** 可选覆盖 Lean 算力线程上限（wasm32 默认 4，wasm64 放宽至 8）。 */
  readonly maxWorkerThreads?: number;
};

/**
 * 计算安全的 Lean 运行时线程上限：
 * - 非 iOS 默认上限为 DEFAULT_MAX_LEAN_NUM_THREADS（4），wasm64 可显式传入 maxThreads=8（不超过 WASM64_MAX_LEAN_NUM_THREADS）；
 * - iOS/iPadOS 强制不超过 IOS_MAX_LEAN_NUM_THREADS（2），避免 Jetsam 强杀；
 * - 始终收敛在 [1, effectiveMax] 区间，避免 16–32 核桌面端派生过多 pthread 或耗尽线程池。
 */
export const resolveLeanNumThreads = (
  hardwareConcurrency?: number,
  maxThreads: number = DEFAULT_MAX_LEAN_NUM_THREADS,
  isIOS = false,
): number => {
  const ceiling = isIOS ? IOS_MAX_LEAN_NUM_THREADS : WASM64_MAX_LEAN_NUM_THREADS;
  const requestedMax =
    Number.isFinite(maxThreads) && maxThreads >= 1
      ? Math.floor(maxThreads)
      : DEFAULT_MAX_LEAN_NUM_THREADS;
  const effectiveMax = Math.min(ceiling, requestedMax);
  const detected =
    typeof hardwareConcurrency === 'number' &&
    Number.isFinite(hardwareConcurrency) &&
    hardwareConcurrency >= 1
      ? Math.floor(hardwareConcurrency)
      : FALLBACK_LEAN_NUM_THREADS;
  return Math.max(1, Math.min(effectiveMax, detected));
};

/**
 * 计算安全的 Emscripten pthread 预热池大小（全平台统一 8 / 16 底线，防止 Lean 4 FileWorker 派生 dedicated 线程时饿死线程池）：
 * - `--server` 固定预热 8 线程（非 iOS `-j2`，iOS `-j1`）；
 * - `--worker` 固定预热 16 线程（wasm32 最高 `-j4`、wasm64 最高 `-j8`、iOS `-j2`），
 *   所有 pthread 共享同一块 Wasm 线性内存，iOS 的 Jetsam 保护由内存上限、护栏阈值、缓存预算与 `-j2` 算力上限承担。
 */
export const resolveWasmPthreadPoolSize = (options: PthreadPoolOptions = {}): number => {
  if (options.isServerBootstrap === true) {
    return Math.max(SERVER_PTHREAD_POOL_FLOOR, SERVER_PTHREAD_POOL_SIZE);
  }
  if (
    options.isIOS !== true &&
    typeof options.maxWorkerThreads === 'number' &&
    options.maxWorkerThreads > DEFAULT_MAX_LEAN_NUM_THREADS
  ) {
    return Math.max(WORKER_PTHREAD_POOL_FLOOR, WASM64_WORKER_PTHREAD_POOL_SIZE);
  }
  return Math.max(WORKER_PTHREAD_POOL_FLOOR, WORKER_PTHREAD_POOL_MAX);
};

/**
 * 在 callMain 前为 Emscripten 模块设置 ENV.LEAN_NUM_THREADS（仅当尚未显式设置时）。
 * 对旧版忽略 LEAN_NUM_THREADS 的 lean.wasm 100% 向后兼容；若模块未导出 ENV 则安全跳过。
 */
export const applyLeanWorkerEnv = (
  lean: Pick<WorkerLeanModule, 'ENV'>,
  options?: {
    readonly hardwareConcurrency?: number;
    readonly maxThreads?: number;
    readonly isIOS?: boolean;
  },
): number => {
  const hardwareConcurrency =
    options && 'hardwareConcurrency' in options
      ? options.hardwareConcurrency
      : typeof navigator !== 'undefined'
        ? navigator.hardwareConcurrency
        : undefined;
  const ios = options && 'isIOS' in options ? Boolean(options.isIOS) : isIOSDevice();
  const threads = resolveLeanNumThreads(hardwareConcurrency, options?.maxThreads, ios);
  if (lean.ENV && lean.ENV.LEAN_NUM_THREADS === undefined) {
    lean.ENV.LEAN_NUM_THREADS = String(threads);
  }
  return threads;
};

export const runCallMain = (
  lean: Pick<WorkerLeanModule, 'callMain'>,
  args: readonly string[],
): number => {
  try {
    return lean.callMain([...args]);
  } catch (error: unknown) {
    const exit = error as { name?: string; status?: number };
    if (exit?.name === 'ExitStatus' && typeof exit.status === 'number') return exit.status;
    throw error;
  }
};
