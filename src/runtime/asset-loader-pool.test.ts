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

const job = (logicalName: string, compressedBytes = 2) => ({
  compressed: new ArrayBuffer(compressedBytes),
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

const recordingPool = (options: { size?: number; maxConsecutiveFailures?: number } = {}) => {
  const workers: FakeWorker[] = [];
  const pool = createAssetLoaderPool({
    ...options,
    createWorker: () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    },
  });
  return { pool, workers };
};

describe('createAssetLoaderPool', () => {
  it('两个 Worker 并发取任务，并把 Worker 返回的 pack / raw 原样交给调用方', async () => {
    const { pool, workers } = recordingPool({ size: 2 });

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

  it('空载荷不转移 ArrayBuffer，并忽略畸形或错序的 Worker 回复', async () => {
    const { pool, workers } = recordingPool({ size: 1 });
    const target = pool.decode(job('empty.pack', 0));

    const worker = workers[0]!;
    expect(worker.posted[0]!.compressed).toBeInstanceOf(ArrayBuffer);
    worker.reply(null);
    worker.reply({ id: 'not-a-number' });
    worker.reply({ id: 99, ok: true });
    // 以上回复都不应结算任务，真正的首帧回复才生效。
    worker.reply({ id: 1, ok: true, pack });
    await expect(target).resolves.toEqual({ pack });
    pool.dispose();
  });

  it('Worker 返回失败时透传错误文本，缺失错误文本时使用默认提示', async () => {
    const { pool, workers } = recordingPool({ size: 1 });
    const withText = pool.decode(job('bad.pack'));
    workers[0]!.reply({ id: 1, ok: false, error: 'sha mismatch' });
    await expect(withText).rejects.toThrow('sha mismatch');

    const withoutText = pool.decode(job('bad2.pack'));
    workers[0]!.reply({ id: 2, ok: false });
    await expect(withoutText).rejects.toThrow('decode failed');
    pool.dispose();
  });

  it('Worker 崩溃时拒绝对应任务并补位新 Worker，空错误消息使用默认提示', async () => {
    const { pool, workers } = recordingPool({ size: 1 });
    const crashed = pool.decode(job('crash.pack'));
    workers[0]!.fail('worker exploded');
    await expect(crashed).rejects.toThrow('worker exploded');
    await vi.waitFor(() => expect(workers).toHaveLength(2));
    expect(workers[0]!.terminated).toBe(true);

    const silent = pool.decode(job('silent.pack'));
    workers[1]!.fail('');
    await expect(silent).rejects.toThrow('Asset Loader Worker crashed');
    await vi.waitFor(() => expect(workers).toHaveLength(3));
    pool.dispose();
  });

  it('连续崩溃达到上限时熔断，拒绝在途与排队任务，后续提交立即失败', async () => {
    const { pool, workers } = recordingPool({ size: 1, maxConsecutiveFailures: 2 });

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

    await expect(pool.decode(job('t4.pack'))).rejects.toThrow(/failed 2 times consecutively/);
  });

  it('熔断时同时终止其它槽位上的在途任务', async () => {
    const { pool, workers } = recordingPool({ size: 2, maxConsecutiveFailures: 1 });

    const first = pool.decode(job('a.pack'));
    const second = pool.decode(job('b.pack'));
    workers[0]!.fail('fatal');

    await expect(first).rejects.toThrow('fatal');
    await expect(second).rejects.toThrow(/failed 1 times consecutively/);
    expect(workers.every((worker) => worker.terminated)).toBe(true);
    await expect(pool.decode(job('c.pack'))).rejects.toThrow(/failed 1 times consecutively/);
  });

  it('无 Worker 环境且未注入工厂时构造即报错', () => {
    expect(() => createAssetLoaderPool()).toThrow('Asset Loader Worker is unavailable.');
  });

  it('首次创建 Worker 抛出非 Error 时转成 Error 并在达到上限时熔断', () => {
    expect(() =>
      createAssetLoaderPool({
        size: 1,
        maxConsecutiveFailures: 1,
        createWorker: () => {
          throw 'boot exploded';
        },
      }),
    ).toThrow('boot exploded');
  });

  it('崩溃后重建 Worker 失败时熔断，Error 与非 Error 原因都能上报', async () => {
    for (const reason of [new Error('respawn failed'), 'respawn failed as string']) {
      const workers: FakeWorker[] = [];
      let calls = 0;
      const pool = createAssetLoaderPool({
        size: 1,
        maxConsecutiveFailures: 3,
        createWorker: () => {
          calls += 1;
          if (calls > 1) throw reason;
          const worker = new FakeWorker();
          workers.push(worker);
          return worker;
        },
      });

      const task = pool.decode(job('crash.pack'));
      workers[0]!.fail('first crash');
      await expect(task).rejects.toThrow('first crash');
      // 补位时 createWorker 失败：不重启成功，直接熔断并拒绝后续任务。
      await expect(pool.decode(job('next.pack'))).rejects.toThrow(/failed 2 times consecutively/);
      pool.dispose();
    }
  });

  it('dispose 拒绝在途与排队任务，重复 dispose 与后续 decode 都安全失败', async () => {
    const { pool, workers } = recordingPool({ size: 1 });
    const inflight = pool.decode(job('inflight.pack'));
    const queued = pool.decode(job('queued.pack'));
    pool.dispose();
    await expect(inflight).rejects.toThrow('disposed');
    await expect(queued).rejects.toThrow('disposed');
    expect(workers[0]!.terminated).toBe(true);

    pool.dispose();
    await expect(pool.decode(job('after.pack'))).rejects.toThrow('disposed');
  });
});
