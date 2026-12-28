import { describe, expect, it, vi } from 'vitest';
import { broadcastToClients, createAssetNotifyGate, createProgressTracker } from './sw-progress';

describe('跨资产下载进度', () => {
  it('累计多个资产的已下载字节，总字节固定为清单大小', () => {
    const tracker = createProgressTracker(1000);

    expect(tracker.record('a', 100)).toEqual({ loaded: 100, total: 1000 });
    expect(tracker.record('b', 250)).toEqual({ loaded: 350, total: 1000 });
    expect(tracker.record('a', 400)).toEqual({ loaded: 650, total: 1000 });
  });

  it('同一资产切源回退或重试时保持历史最大值不倒退', () => {
    const tracker = createProgressTracker(1000);

    tracker.record('a', 300);
    const next = tracker.record('a', 120);

    expect(next.loaded).toBe(300);
    expect(tracker.record('a', 450).loaded).toBe(450);
  });

  it('负数按 0 处理', () => {
    const tracker = createProgressTracker(500);

    expect(tracker.record('a', -10)).toEqual({ loaded: 0, total: 500 });
  });

  it('下载失败或中止时清理对应资产的已计字节', () => {
    const tracker = createProgressTracker(1000);

    tracker.record('a', 300);
    tracker.record('b', 250);
    expect(tracker.fail('a')).toEqual({ loaded: 250, total: 1000 });
    expect(tracker.record('b', 100)).toEqual({ loaded: 250, total: 1000 });
    expect(tracker.abort('b')).toEqual({ loaded: 0, total: 1000 });
    expect(tracker.record('c', 50)).toEqual({ loaded: 50, total: 1000 });
    expect(tracker.clear()).toEqual({ loaded: 0, total: 1000 });
  });
});

describe('createAssetNotifyGate', () => {
  it('不同并发资产独立节流且不互相丢包', () => {
    const shouldNotify = createAssetNotifyGate(100);
    expect(shouldNotify('a.bin', 1000, false)).toBe(true);
    // 10ms 后另一个大文件上报不应被 a.bin 的时间戳拦截
    expect(shouldNotify('b.bin', 1010, false)).toBe(true);
    // 同一个文件在 100ms 窗口内被节流，完成消息强制放行
    expect(shouldNotify('a.bin', 1050, false)).toBe(false);
    expect(shouldNotify('a.bin', 1050, true)).toBe(true);
    expect(shouldNotify('a.bin', 1101, false)).toBe(false);
    expect(shouldNotify('a.bin', 1151, false)).toBe(true);
  });
});

describe('broadcastToClients', () => {
  it('单个客户端 postMessage 抛错时仍向其余客户端投递消息且不reject', async () => {
    const badClient = {
      postMessage: vi.fn(() => {
        throw new Error('client detached');
      }),
    };
    const goodClientA = { postMessage: vi.fn() };
    const goodClientB = { postMessage: vi.fn() };
    const clientsApi = {
      matchAll: vi.fn(async () => [goodClientA, badClient, goodClientB]),
    };
    const payload = { type: 'lean-asset-progress', loaded: 5, total: 10 };

    await expect(broadcastToClients(clientsApi, payload)).resolves.toBeUndefined();
    expect(clientsApi.matchAll).toHaveBeenCalledWith({
      type: 'window',
      includeUncontrolled: true,
    });
    expect(goodClientA.postMessage).toHaveBeenCalledWith(payload);
    expect(badClient.postMessage).toHaveBeenCalledWith(payload);
    expect(goodClientB.postMessage).toHaveBeenCalledWith(payload);
  });

  it('matchAll 抛错时静默吞掉且不产生未处理拒绝', async () => {
    const clientsApi = {
      matchAll: vi.fn(async () => {
        throw new Error('clients unavailable');
      }),
    };

    await expect(
      broadcastToClients(clientsApi, { type: 'lean-asset-fallback' }),
    ).resolves.toBeUndefined();
  });
});
