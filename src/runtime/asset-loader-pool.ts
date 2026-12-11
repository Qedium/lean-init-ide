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
  addEventListener: (type: 'message' | 'error', listener: (event: Event) => void) => void;
};

export type AssetLoaderPool = {
  decode: (job: AssetLoaderJob) => Promise<AssetLoaderResult>;
  dispose: () => void;
};

export type AssetLoaderPoolOptions = {
  readonly size?: number;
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
  readonly worker: AssetLoaderWorker;
  task: PendingTask | null;
};

const DEFAULT_POOL_SIZE = 2;
const MAX_POOL_SIZE = 4;

export const createAssetLoaderPool = (options: AssetLoaderPoolOptions = {}): AssetLoaderPool => {
  const size = Math.max(1, Math.min(MAX_POOL_SIZE, Math.floor(options.size ?? DEFAULT_POOL_SIZE)));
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
  let nextWorkerId = 1;
  let nextTaskId = 1;

  const spawn = (): void => {
    const id = nextWorkerId++;
    const worker = createWorker();
    const slot: Slot = { worker, task: null };
    slots.set(id, slot);

    worker.addEventListener('message', (event) => {
      const data = (event as MessageEvent<WorkerReply>).data;
      if (!data || typeof data.id !== 'number') return;
      const task = slot.task;
      if (!task || task.id !== data.id) return;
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

    worker.addEventListener('error', (event) => {
      const task = slot.task;
      slot.task = null;
      task?.reject(new Error((event as ErrorEvent).message || 'Asset Loader Worker crashed'));
      slots.delete(id);
      worker.terminate();
      if (!disposed) {
        spawn();
        dispatch();
      }
    });
  };

  const dispatch = (): void => {
    if (disposed) return;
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
      target.worker.postMessage({ ...task.job, id: task.id, type: 'decode' }, transfer);
    }
  };

  for (let index = 0; index < size; index += 1) spawn();

  return {
    decode: (job) => {
      if (disposed) return Promise.reject(new Error('Asset Loader pool is disposed.'));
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
