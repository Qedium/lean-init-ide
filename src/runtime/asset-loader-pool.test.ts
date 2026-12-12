// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createAssetLoaderPool, type AssetLoaderWorker } from './asset-loader-pool';

type Listener = (event: Event) => void;

class FakeWorker implements AssetLoaderWorker {
  readonly posted: Array<Record<string, unknown>> = [];
  readonly listeners = new Map<string, Listener[]>();
  terminated = false;

  constructor(private readonly handle?: (job: Record<string, unknown>) => void) {}

  postMessage(message: unknown): void {
    const job = message as Record<string, unknown>;
    this.posted.push(job);
    this.handle?.(job);
  }

  terminate(): void {
    this.terminated = true;
  }

  addEventListener(type: 'message' | 'error', listener: Listener): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  reply(message: unknown): void {
    for (const listener of this.listeners.get('message') ?? []) {
      listener({ data: message } as MessageEvent);
    }
  }

  fail(message: string): void {
    for (const listener of this.listeners.get('error') ?? []) {
      listener({ message } as ErrorEvent);
    }
  }
}

const job = (logicalName: string) => ({
  compressed: new ArrayBuffer(2),
  expectedBytes: 4,
  expectedSha256: 'a'.repeat(64),
  logicalName,
  opfsNamespace: null,
});

const pack = {
  __opfsPack: true as const,
  dir: 'ext-wasm32',
  fileName: 'a.bin',
  bytes: 4,
};

describe('createAssetLoaderPool', () => {
  it('两个 Worker 并发取任务，并把 Worker 返回的 pack / raw 原样交给调用方', async () => {
    const workers: FakeWorker[] = [];
    const pool = createAssetLoaderPool({
      size: 2,
      createWorker: () => {
        const worker = new FakeWorker();
        workers.push(worker);
        return worker;
      },
    });

    const first = pool.decode(job('a.pack'));
    const second = pool.decode(job('b.pack'));
    expect(workers).toHaveLength(2);
    expect(workers[0]!.posted).toHaveLength(1);
    expect(workers[1]!.posted).toHaveLength(1);

    workers[0]!.reply({ id: 1, ok: true, pack });
    await expect(first).resolves.toEqual({ pack });

    const raw = new Uint8Array([1, 2, 3, 4]).buffer;
    workers[1]!.reply({ id: 2, ok: true, raw, writeError: 'quota' });
    await expect(second).resolves.toEqual({ raw, writeError: 'quota' });
    pool.dispose();
    expect(workers.every((worker) => worker.terminated)).toBe(true);
  });

  it('Worker 返回错误、崩溃或 dispose 时都会拒绝对应任务，并补位新 Worker', async () => {
    const workers: FakeWorker[] = [];
    const pool = createAssetLoaderPool({
      size: 1,
      createWorker: () => {
        const worker = new FakeWorker();
        workers.push(worker);
        return worker;
      },
    });

    const rejected = pool.decode(job('bad.pack'));
    workers[0]!.reply({ id: 1, ok: false, error: 'sha mismatch' });
    await expect(rejected).rejects.toThrow('sha mismatch');

    const crashed = pool.decode(job('crash.pack'));
    workers[0]!.fail('worker exploded');
    await expect(crashed).rejects.toThrow('worker exploded');
    // 崩溃后自动补位一个 Worker，后续任务仍可调度。
    await vi.waitFor(() => expect(workers).toHaveLength(2));
    expect(workers[0]!.terminated).toBe(true);

    const inflight = pool.decode(job('inflight.pack'));
    const queued = pool.decode(job('queued.pack'));
    pool.dispose();
    await expect(inflight).rejects.toThrow('disposed');
    await expect(queued).rejects.toThrow('disposed');
  });

  it('连续崩溃达到上限时触发熔断，不再无限重启并拒绝全部排队与后续任务', async () => {
    const workers: FakeWorker[] = [];
    const pool = createAssetLoaderPool({
      size: 1,
      maxConsecutiveFailures: 2,
      createWorker: () => {
        const worker = new FakeWorker();
        workers.push(worker);
        return worker;
      },
    });

    const first = pool.decode(job('t1.pack'));
    const queued = pool.decode(job('t2.pack'));
    const queued2 = pool.decode(job('t3.pack'));

    // 第 1 次崩溃：拒绝 t1，补位 1 个新 Worker 并派发 t2。
    workers[0]!.fail('boot failed 1');
    await expect(first).rejects.toThrow('boot failed 1');
    expect(workers).toHaveLength(2);

    // 第 2 次连续崩溃：达到熔断上限，拒绝 t2 和排队中的 t3，不再补位新 Worker。
    workers[1]!.fail('boot failed 2');
    await expect(queued).rejects.toThrow('boot failed 2');
    await expect(queued2).rejects.toThrow(/failed 2 times consecutively/);
    expect(workers).toHaveLength(2);
    expect(workers.every((w) => w.terminated)).toBe(true);

    // 熔断后新提交的任务立即拒绝。
    await expect(pool.decode(job('t4.pack'))).rejects.toThrow(/failed 2 times consecutively/);
  });
});
