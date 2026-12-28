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
export const IOS_MAX_LEAN_NUM_THREADS = 2;
const FALLBACK_LEAN_NUM_THREADS = 2;

export const SERVER_PTHREAD_POOL_MIN = 2;
export const SERVER_PTHREAD_POOL_MAX = 8;
export const SERVER_PTHREAD_POOL_FALLBACK = 4;

export const WORKER_PTHREAD_POOL_MIN = 4;
export const WORKER_PTHREAD_POOL_MAX = 16;
export const WORKER_PTHREAD_POOL_FALLBACK = 8;

export const IOS_PTHREAD_POOL_MAX = 2;

export type PthreadPoolOptions = {
  readonly isServerBootstrap?: boolean;
  readonly hardwareConcurrency?: number;
  readonly isIOS?: boolean;
};

/**
 * 动态探测 Emscripten pthread 池大小：
 * - iOS / iPadOS 收敛至最多 2 线程，压低每个 Worker 的 RSS 防止 Jetsam 强杀；
 * - 非 iOS（桌面端与 Android/非 iOS 旗舰）按 `navigator.hardwareConcurrency` 平滑伸缩：
 *   `--server` 为 `[2, 8]`（缺省 4），`--worker` 为 `[4, 16]`（缺省 8）。
 */
export const resolveWasmPthreadPoolSize = (options: PthreadPoolOptions = {}): number => {
  const ios = options.isIOS ?? isIOSDevice();
  if (ios) {
    return IOS_PTHREAD_POOL_MAX;
  }
  const isServer = options.isServerBootstrap === true;
  const rawCores =
    'hardwareConcurrency' in options
      ? options.hardwareConcurrency
      : typeof navigator !== 'undefined'
        ? navigator.hardwareConcurrency
        : undefined;
  const minPool = isServer ? SERVER_PTHREAD_POOL_MIN : WORKER_PTHREAD_POOL_MIN;
  const maxPool = isServer ? SERVER_PTHREAD_POOL_MAX : WORKER_PTHREAD_POOL_MAX;
  const fallbackPool = isServer ? SERVER_PTHREAD_POOL_FALLBACK : WORKER_PTHREAD_POOL_FALLBACK;
  const detected =
    typeof rawCores === 'number' && Number.isFinite(rawCores) && rawCores >= 1
      ? Math.floor(rawCores)
      : fallbackPool;
  return Math.max(minPool, Math.min(maxPool, detected));
};

/**
 * 计算安全的 Lean 运行时线程上限：
 * 始终收敛在 [1, min(tierMax, maxThreads)] 区间，
 * 其中 iOS/iPadOS 强制不超过 IOS_MAX_LEAN_NUM_THREADS（2），
 * 避免 16–32 核桌面端派生过多 pthread（wasm64 下每个线程预留 32 MiB 栈）或耗尽线程池。
 */
export const resolveLeanNumThreads = (
  hardwareConcurrency?: number,
  maxThreads: number = DEFAULT_MAX_LEAN_NUM_THREADS,
  isIOS = false,
): number => {
  const tierMax = isIOS
    ? Math.min(DEFAULT_MAX_LEAN_NUM_THREADS, IOS_MAX_LEAN_NUM_THREADS)
    : DEFAULT_MAX_LEAN_NUM_THREADS;
  const effectiveMax =
    Number.isFinite(maxThreads) && maxThreads >= 1
      ? Math.min(tierMax, Math.floor(maxThreads))
      : tierMax;
  const detected =
    typeof hardwareConcurrency === 'number' &&
    Number.isFinite(hardwareConcurrency) &&
    hardwareConcurrency >= 1
      ? Math.floor(hardwareConcurrency)
      : FALLBACK_LEAN_NUM_THREADS;
  return Math.max(1, Math.min(effectiveMax, detected));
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
