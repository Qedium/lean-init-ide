import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_PREFETCH_TIMEOUT_MS,
  canPrefetchInWorker,
  createWasm64PrefetchRunner,
  runPrefetchWithWorker,
  type PrefetchWorkerLike,
} from './wasm64-prefetch';
import type { PrefetchPack } from './wasm64-prefetch-core';

const pack: PrefetchPack = {
  name: 'lean-init-64-00.pack.zst.bin',
  logicalName: 'lean-init-64-00.pack',
  urls: ['/cdn/x'],
  bytes: 4,
  sha256: 'a'.repeat(64),
  uncompressedBytes: 8,
  uncompressedSha256: 'b'.repeat(64),
};

const createFakeWorker = () => {
  const sent: unknown[] = [];
  const state = { terminated: false };
  const worker: PrefetchWorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage(message) {
      sent.push(message);
    },
    terminate() {
      state.terminated = true;
    },
  };
  return { worker, sent, state };
};

describe('wasm64-prefetch', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('done 返回校验后的 refs/failed，并立即 terminate Worker', async () => {
    const { worker, sent, state } = createFakeWorker();
    const promise = runPrefetchWithWorker(() => worker, 'wasm64-ns', [pack]);
    expect(sent[0]).toEqual({ type: 'prefetch', namespace: 'wasm64-ns', packs: [pack] });

    worker.onmessage?.({
      data: {
        type: 'done',
        refs: {
          'lean-init-64-00.pack': {
            __opfsPack: true,
            dir: 'wasm64-ns',
            fileName: 'a.bin',
            bytes: 8,
          },
          broken: { __opfsPack: true, dir: '', fileName: 'x', bytes: 1 },
        },
        failed: { 'lean-std-64-00.pack': 'quota' },
      },
    });

    await expect(promise).resolves.toEqual({
      refs: {
        'lean-init-64-00.pack': {
          __opfsPack: true,
          dir: 'wasm64-ns',
          fileName: 'a.bin',
          bytes: 8,
        },
      },
      failed: { 'lean-std-64-00.pack': 'quota' },
    });
    expect(state.terminated).toBe(true);
  });

  it('error 消息与 Worker onerror 都拒绝并 terminate', async () => {
    const first = createFakeWorker();
    const failing = runPrefetchWithWorker(() => first.worker, 'ns', [pack]);
    first.worker.onmessage?.({ data: { type: 'error', message: 'disk full' } });
    await expect(failing).rejects.toThrow('disk full');
    expect(first.state.terminated).toBe(true);

    const second = createFakeWorker();
    const crashed = runPrefetchWithWorker(() => second.worker, 'ns', [pack]);
    second.worker.onerror?.(new Error('worker crashed'));
    await expect(crashed).rejects.toThrow('worker crashed');
    expect(second.state.terminated).toBe(true);
  });

  it('超时后拒绝并 terminate，不无限等待', async () => {
    vi.useFakeTimers();
    const { worker, state } = createFakeWorker();
    const promise = runPrefetchWithWorker(() => worker, 'ns', [pack], 1000);
    const rejection = promise.catch((error: Error) => error);
    await vi.advanceTimersByTimeAsync(1000);
    expect(((await rejection) as Error).message).toMatch(/timed out/);
    expect(state.terminated).toBe(true);
  });

  it('postMessage 抛错时同样终止 Worker', async () => {
    let terminated = false;
    const worker: PrefetchWorkerLike = {
      onmessage: null,
      onerror: null,
      postMessage() {
        throw new Error('cannot post');
      },
      terminate() {
        terminated = true;
      },
    };
    await expect(runPrefetchWithWorker(() => worker, 'ns', [pack])).rejects.toThrow('cannot post');
    expect(terminated).toBe(true);
  });

  it('宿主不支持 Worker/OPFS 时返回 null；注入工厂时可用；空清单不创建 Worker', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.stubGlobal('navigator', {});
    expect(canPrefetchInWorker()).toBe(false);
    expect(createWasm64PrefetchRunner('ns')).toBeNull();

    const { worker, sent } = createFakeWorker();
    const runner = createWasm64PrefetchRunner('ns', { createWorker: () => worker });
    expect(runner).not.toBeNull();
    const pending = runner!([pack]);
    worker.onmessage?.({ data: { type: 'done', refs: {}, failed: {} } });
    await expect(pending).resolves.toEqual({ refs: {}, failed: {} });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'prefetch' });

    const empty = createFakeWorker();
    const emptyRunner = createWasm64PrefetchRunner('ns', { createWorker: () => empty.worker });
    await expect(emptyRunner!([])).resolves.toEqual({ refs: {}, failed: {} });
    expect(empty.sent).toHaveLength(0);
  });

  it('默认超时预算为 30 分钟', () => {
    expect(DEFAULT_PREFETCH_TIMEOUT_MS).toBe(30 * 60_000);
  });
});
