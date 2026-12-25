/**
 * Asset Loader Worker 池：把扩展包分片的 zstd 解压、SHA-256 与 OPFS 写入
 * 从主线程移到 1–2 个 Worker 并发执行，主线程只负责下载与进度。
 *
 * 默认池大小 2：单个分片解压本身就是重任务，继续加并发只会抢同一块内存带宽；
 * 两个 Worker 足以让「下载下一片」与「解压当前片」重叠。
 */
import { isOpfsPackRef, type OpfsPackRef } from './opfs-pack-store';

export type AssetLoaderJob = {
  readonly compressed: ArrayBuffer;
  readonly expectedBytes: number;
  readonly expectedSha256: string;
  readonly logicalName: string;
  readonly opfsNamespace: string | null;
};

export type AssetLoaderResult = {
  readonly pack?: OpfsPackRef;
  readonly raw?: ArrayBuffer;
  readonly writeError?: string;
};

export type AssetLoaderWorker = {
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
  terminate: () => void;
  addEventListener: (
    type: 'message' | 'error' | 'messageerror',
    listener: (event: Event) => void,
  ) => void;
};

export type AssetLoaderPool = {
  decode: (job: AssetLoaderJob) => Promise<AssetLoaderResult>;
  dispose: () => void;
};

export type AssetLoaderPoolOptions = {
  readonly size?: number;
  readonly maxConsecutiveFailures?: number;
  readonly createWorker?: () => AssetLoaderWorker;
};

type PendingTask = {
  readonly id: number;
  readonly job: AssetLoaderJob;
  readonly resolve: (result: AssetLoaderResult) => void;
  readonly reject: (error: Error) => void;
};

type WorkerReply = {
  readonly id?: unknown;
  readonly ok?: unknown;
  readonly pack?: unknown;
  readonly raw?: unknown;
  readonly writeError?: unknown;
  readonly error?: unknown;
};

type Slot = {
  readonly id: number;
  readonly worker: AssetLoaderWorker;
  task: PendingTask | null;
  postFailures: number;
};

const DEFAULT_POOL_SIZE = 2;
const MAX_POOL_SIZE = 4;
const DEFAULT_MAX_CONSECUTIVE_FAILURES = 4;

export const createAssetLoaderPool = (options: AssetLoaderPoolOptions = {}): AssetLoaderPool => {
  const size = Math.max(1, Math.min(MAX_POOL_SIZE, Math.floor(options.size ?? DEFAULT_POOL_SIZE)));
  const maxConsecutiveFailures = Math.max(
    1,
    Math.floor(options.maxConsecutiveFailures ?? DEFAULT_MAX_CONSECUTIVE_FAILURES),
  );
  const createWorker: () => AssetLoaderWorker =
    options.createWorker ??
    (() => {
      if (typeof Worker !== 'function') {
        throw new Error('Asset Loader Worker is unavailable.');
      }
      return new Worker(new URL('./asset-loader-worker.ts', import.meta.url), {
        type: 'module',
      }) as unknown as AssetLoaderWorker;
    });

  const slots = new Map<number, Slot>();
  const queue: PendingTask[] = [];
  let disposed = false;
  let brokenError: Error | null = null;
  let consecutiveFailures = 0;
  let nextWorkerId = 1;
  let nextTaskId = 1;

  const tripCircuitBreaker = (reason: Error): void => {
    if (brokenError) return;
    brokenError = new Error(
      `Asset Loader Worker failed ${consecutiveFailures} times consecutively: ${reason.message}`,
    );
    for (const activeSlot of slots.values()) {
      activeSlot.task?.reject(brokenError);
      activeSlot.task = null;
      activeSlot.worker.terminate();
    }
    slots.clear();
    for (const task of queue.splice(0)) task.reject(brokenError);
  };

  const spawn = (): void => {
    const id = nextWorkerId++;
    let worker: AssetLoaderWorker;
    try {
      worker = createWorker();
    } catch (error) {
      consecutiveFailures += 1;
      const err = error instanceof Error ? error : new Error(String(error));
      if (consecutiveFailures >= maxConsecutiveFailures) {
        tripCircuitBreaker(err);
      }
      throw err;
    }
    const slot: Slot = { id, worker, task: null, postFailures: 0 };

    try {
      worker.addEventListener('message', (event) => {
        const data = (event as MessageEvent<WorkerReply>).data;
        if (!data || typeof data.id !== 'number') return;
        const task = slot.task;
        if (!task || task.id !== data.id) return;
        consecutiveFailures = 0;
        slot.postFailures = 0;
        slot.task = null;
        if (data.ok === true) {
          const pack = isOpfsPackRef(data.pack) ? data.pack : undefined;
          const raw = data.raw instanceof ArrayBuffer ? data.raw : undefined;
          task.resolve({
            ...(pack ? { pack } : {}),
            ...(raw ? { raw } : {}),
            ...(typeof data.writeError === 'string' ? { writeError: data.writeError } : {}),
          });
        } else {
          task.reject(new Error(typeof data.error === 'string' ? data.error : 'decode failed'));
        }
        dispatch();
      });

      const failSlot = (reason: Error) => {
        if (slots.get(id) !== slot) return;
        const task = slot.task;
        slot.task = null;
        task?.reject(reason);
        slots.delete(id);
        worker.terminate();
        if (disposed || brokenError) return;
        consecutiveFailures += 1;
        if (consecutiveFailures >= maxConsecutiveFailures) {
          tripCircuitBreaker(reason);
          return;
        }
        try {
          spawn();
          dispatch();
        } catch (spawnError) {
          if (!brokenError) {
            tripCircuitBreaker(
              spawnError instanceof Error ? spawnError : new Error(String(spawnError)),
            );
          }
        }
      };

      worker.addEventListener('error', (event) => {
        failSlot(new Error((event as ErrorEvent).message || 'Asset Loader Worker crashed'));
      });

      worker.addEventListener('messageerror', () => {
        failSlot(new Error('Asset Loader Worker message deserialization failed'));
      });
    } catch (error) {
      worker.terminate();
      throw error;
    }

    slots.set(id, slot);
  };

  const dispatch = (): void => {
    if (disposed || brokenError) return;
    while (queue.length > 0) {
      let target: Slot | undefined;
      for (const slot of slots.values()) {
        if (!slot.task) {
          target = slot;
          break;
        }
      }
      if (!target) return;
      const task = queue.shift()!;
      target.task = task;
      const transfer = task.job.compressed.byteLength > 0 ? [task.job.compressed] : [];
      try {
        target.worker.postMessage({ ...task.job, id: task.id, type: 'decode' }, transfer);
        target.postFailures = 0;
      } catch (error) {
        target.task = null;
        const err = error instanceof Error ? error : new Error(String(error));
        target.postFailures += 1;
        task.reject(err);
        if (target.postFailures >= 2) {
          slots.delete(target.id);
          target.worker.terminate();
          consecutiveFailures += 1;
          if (consecutiveFailures >= maxConsecutiveFailures) {
            tripCircuitBreaker(err);
            return;
          }
          try {
            spawn();
          } catch (spawnError) {
            if (!brokenError) {
              tripCircuitBreaker(
                spawnError instanceof Error ? spawnError : new Error(String(spawnError)),
              );
            }
            return;
          }
        } else {
          slots.delete(target.id);
          slots.set(target.id, target);
        }
      }
    }
  };

  try {
    for (let index = 0; index < size; index += 1) spawn();
  } catch (error) {
    for (const slot of slots.values()) slot.worker.terminate();
    slots.clear();
    throw error;
  }

  return {
    decode: (job) => {
      if (disposed) return Promise.reject(new Error('Asset Loader pool is disposed.'));
      if (brokenError) return Promise.reject(brokenError);
      return new Promise<AssetLoaderResult>((resolve, reject) => {
        queue.push({ id: nextTaskId++, job, resolve, reject });
        dispatch();
      });
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      for (const slot of slots.values()) {
        slot.task?.reject(new Error('Asset Loader pool is disposed.'));
        slot.task = null;
        slot.worker.terminate();
      }
      slots.clear();
      for (const task of queue.splice(0)) task.reject(new Error('Asset Loader pool is disposed.'));
    },
  };
};
