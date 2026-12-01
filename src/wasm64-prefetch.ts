/**
 * 主线程侧预取调度：创建短生命周期 Worker、等待结果并立即 `terminate()`。
 *
 * 只有主线程确认宿主支持 OPFS（`navigator.storage.getDirectory`）且环境里存在
 * `Worker` 时才启用；否则返回 `null`，`loadWasm64Runtime` 会继续走原有的
 * 「主线程下载 + OPFS createWritable」路径，Safari/无痕模式零回归。
 */
import type { OpfsPackRef } from './opfs-pack-store';
import type { PrefetchOutcome, PrefetchPack } from './wasm64-prefetch-core';

export type { PrefetchOutcome, PrefetchPack };

export type PrefetchRunner = (packs: readonly PrefetchPack[]) => Promise<PrefetchOutcome>;

export type PrefetchWorkerLike = {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  postMessage: (message: unknown) => void;
  terminate: () => void;
};

export type PrefetchRunnerOptions = {
  /** 测试注入：替换真实 Worker 构造函数。 */
  readonly createWorker?: () => PrefetchWorkerLike;
  readonly timeoutMs?: number;
};

export const DEFAULT_PREFETCH_TIMEOUT_MS = 30 * 60_000;

const emptyOutcome = (): PrefetchOutcome => ({ refs: {}, failed: {} });

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

/** 只接受结构完整的 OpfsPackRef；Worker 返回脏数据时按失败处理而不是信任。 */
const parseRefs = (value: unknown): Record<string, OpfsPackRef> => {
  const refs: Record<string, OpfsPackRef> = {};
  for (const [logicalName, raw] of Object.entries(asRecord(value))) {
    const candidate = asRecord(raw);
    if (
      candidate.__opfsPack === true &&
      typeof candidate.dir === 'string' &&
      candidate.dir.length > 0 &&
      typeof candidate.fileName === 'string' &&
      candidate.fileName.length > 0 &&
      typeof candidate.bytes === 'number' &&
      Number.isInteger(candidate.bytes) &&
      candidate.bytes >= 0
    ) {
      refs[logicalName] = {
        __opfsPack: true,
        dir: candidate.dir,
        fileName: candidate.fileName,
        bytes: candidate.bytes,
      };
    }
  }
  return refs;
};

const parseFailed = (value: unknown): Record<string, string> => {
  const failed: Record<string, string> = {};
  for (const [logicalName, message] of Object.entries(asRecord(value))) {
    failed[logicalName] = typeof message === 'string' ? message : String(message);
  }
  return failed;
};

/**
 * 启动 Worker 并等待 `done`/`error`；任何结束路径都 `terminate()`，
 * 保证解压临时堆立刻释放，不随页面生命周期常驻。
 */
export const runPrefetchWithWorker = (
  createWorker: () => PrefetchWorkerLike,
  namespace: string,
  packs: readonly PrefetchPack[],
  timeoutMs: number = DEFAULT_PREFETCH_TIMEOUT_MS,
): Promise<PrefetchOutcome> =>
  new Promise<PrefetchOutcome>((resolve, reject) => {
    const worker = createWorker();
    let settled = false;
    const finish = (settle: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.onmessage = null;
      worker.onerror = null;
      try {
        worker.terminate();
      } catch {
        // Worker 已被浏览器回收时忽略。
      }
      settle();
    };

    const timer = setTimeout(
      () => finish(() => reject(new Error('wasm64 prefetch worker timed out.'))),
      timeoutMs,
    );

    worker.onmessage = (event) => {
      const data = asRecord(event.data);
      if (data.type === 'done') {
        finish(() => resolve({ refs: parseRefs(data.refs), failed: parseFailed(data.failed) }));
      } else if (data.type === 'error') {
        const message = typeof data.message === 'string' ? data.message : 'prefetch failed';
        finish(() => reject(new Error(message)));
      }
    };
    worker.onerror = (event) => {
      const message =
        event instanceof Error
          ? event.message
          : typeof (event as { message?: unknown })?.message === 'string'
            ? String((event as { message: string }).message)
            : 'wasm64 prefetch worker failed.';
      finish(() => reject(new Error(message)));
    };

    try {
      worker.postMessage({ type: 'prefetch', namespace, packs });
    } catch (error) {
      finish(() => reject(error instanceof Error ? error : new Error(String(error))));
    }
  });

const loadDefaultWorkerFactory = async (): Promise<(() => PrefetchWorkerLike) | null> => {
  try {
    const module = (await import('./wasm64-prefetch-worker.ts?worker')) as {
      default: new (options?: { name?: string }) => PrefetchWorkerLike;
    };
    const WorkerCtor = module.default;
    return () => new WorkerCtor({ name: 'lean-wasm64-prefetch' });
  } catch {
    return null;
  }
};

/** 宿主是否具备启用预取 Worker 的最低能力；Node 单测与旧浏览器直接返回 false。 */
export const canPrefetchInWorker = (): boolean => {
  if (typeof Worker === 'undefined') return false;
  const storage =
    typeof navigator === 'undefined'
      ? undefined
      : (navigator.storage as { getDirectory?: unknown } | undefined);
  return typeof storage?.getDirectory === 'function';
};

/**
 * 创建主线程可调用的预取器：`null` 表示当前宿主不支持，调用方必须回退原有路径。
 * 关闭 Worker 后不保留任何字节引用，内存完全交还浏览器。
 */
export const createWasm64PrefetchRunner = (
  namespace: string,
  options: PrefetchRunnerOptions = {},
): PrefetchRunner | null => {
  if (!options.createWorker && !canPrefetchInWorker()) return null;
  return async (packs) => {
    if (packs.length === 0) return emptyOutcome();
    const createWorker = options.createWorker ?? (await loadDefaultWorkerFactory());
    if (!createWorker) return emptyOutcome();
    return runPrefetchWithWorker(
      createWorker,
      namespace,
      packs,
      options.timeoutMs ?? DEFAULT_PREFETCH_TIMEOUT_MS,
    );
  };
};
