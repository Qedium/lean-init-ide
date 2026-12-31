import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RuntimeManifest } from '../runtime/asset-sources';
import { getLockManager, getOrderedSources, sumBytes, notify, notifyFallback } from './sw';
import { buildRangeAssets } from './sw';
import { createProgressTracker } from './sw-progress';

const asset = (name: string, overrides: Record<string, unknown> = {}) => ({
  name,
  key: `wasm-lean4/4.36.0-wasm32/${name}`,
  bytes: 100,
  sha256: 'a'.repeat(64),
  contentType: 'application/octet-stream',
  ranged: true,
  ...overrides,
});

const makeManifest = (assets: unknown[] = []): RuntimeManifest =>
  ({
    revision: 'test',
    cacheKey: 'w32-test1234',
    runtime: 'Lean 4.36.0 Init (wasm32)',
    bucket: 'lean-assets',
    primary: { label: 'R2', baseUrl: '/cdn/' },
    fallback: { label: 'GH', baseUrl: 'https://example.com/' },
    assets,
  }) as RuntimeManifest;

const setClients = (value: unknown): void => {
  Object.defineProperty(self, 'clients', { value, configurable: true, writable: true });
};

afterEach(() => {
  delete (self as unknown as { clients?: unknown }).clients;
  vi.unstubAllGlobals();
});

describe('buildRangeAssets', () => {
  it('仅收录 ranged 资产并附带按页面 origin 解析的源列表', () => {
    const rangeAssets = buildRangeAssets(
      makeManifest([
        asset('lean.wasm'),
        asset('not-ranged.txt', { ranged: false }),
        asset('init.olean'),
      ]),
    );

    expect([...rangeAssets.keys()]).toEqual(['lean.wasm', 'init.olean']);
    const lean = rangeAssets.get('lean.wasm')!;
    expect(lean.bytes).toBe(100);
    expect(lean.sha256).toBe('a'.repeat(64));
    expect(lean.sources.length).toBeGreaterThan(0);
    expect(lean.sources.every((source) => source.url.startsWith('/cdn/'))).toBe(true);
  });

  it('在受信页面 origin 下优先直连 R2 并保留同源 /cdn/ 回退', () => {
    const rangeAssets = buildRangeAssets(
      makeManifest([asset('lean.wasm', { key: 'wasm-lean4/w32/lean.wasm' })]),
      'https://criticalthinking.de5.net',
    );
    const urls = rangeAssets.get('lean.wasm')!.sources.map((source) => source.url);
    expect(urls[0]).toMatch(/^https:\/\/assets\.criticalthinking\.de5\.net\//);
    expect(urls.some((url) => url.startsWith('/cdn/'))).toBe(true);
  });

  it('空清单或缺失 assets 字段时返回空表且不抛错', () => {
    expect(buildRangeAssets(makeManifest([])).size).toBe(0);
    expect(
      buildRangeAssets({ ...makeManifest(), assets: undefined } as unknown as RuntimeManifest).size,
    ).toBe(0);
  });
});

describe('sumBytes', () => {
  it('汇总全部 Range 资产字节数，空表为 0', () => {
    expect(sumBytes(new Map())).toBe(0);
    const map = new Map([
      ['a', { bytes: 10, sha256: 'a', sources: [] }],
      ['b', { bytes: 32, sha256: 'b', sources: [] }],
    ]);
    expect(sumBytes(map)).toBe(42);
  });
});

describe('getOrderedSources', () => {
  const remote = { label: 'R2 Direct', url: 'https://assets.example.com/a.wasm' };
  const same = { label: 'R2', url: '/cdn/a.wasm' };
  const remote2 = { label: 'R2 Direct', url: 'https://assets.example.com/b.wasm' };
  const same2 = { label: 'R2', url: '/cdn/b.wasm' };

  it('cdn 模式下将同源 / 源稳定前置', () => {
    const ordered = getOrderedSources([remote, same, remote2, same2], 'cdn');
    expect(ordered.map((source) => source.url)).toEqual([
      '/cdn/a.wasm',
      '/cdn/b.wasm',
      'https://assets.example.com/a.wasm',
      'https://assets.example.com/b.wasm',
    ]);
  });

  it('非 cdn 模式保持原始顺序与数组引用', () => {
    const sources = [remote, same];
    expect(getOrderedSources(sources, null)).toBe(sources);
    expect(getOrderedSources(sources, 'mirror')).toBe(sources);
    expect(getOrderedSources(sources, 'github')).toBe(sources);
    expect(getOrderedSources([], 'cdn')).toEqual([]);
  });
});

describe('getLockManager', () => {
  it('返回 navigator.locks（存在时）', () => {
    const locks = { request: vi.fn() };
    vi.stubGlobal('navigator', { locks });
    expect(getLockManager()).toBe(locks);
  });

  it('navigator 缺失 locks 或 navigator 不存在时降级为 undefined', () => {
    vi.stubGlobal('navigator', {});
    expect(getLockManager()).toBeUndefined();
    vi.stubGlobal('navigator', undefined);
    expect(getLockManager()).toBeUndefined();
  });
});

describe('notify', () => {
  it('广播进度消息并携带总体进度与架构标记', async () => {
    const postMessage = vi.fn();
    setClients({ matchAll: vi.fn(async () => [{ postMessage }]) });
    const tracker = createProgressTracker(100);

    await notify(tracker, true, 'asset-a', 40, 100, 'R2');

    expect(postMessage).toHaveBeenCalledWith({
      type: 'lean-asset-progress',
      arch: 'wasm64',
      name: 'asset-a',
      loaded: 40,
      total: 100,
      overallLoaded: 40,
      overallTotal: 100,
      source: 'R2',
    });
  });

  it('按资产节流但放行完成消息', async () => {
    const postMessage = vi.fn();
    setClients({ matchAll: vi.fn(async () => [{ postMessage }]) });
    const tracker = createProgressTracker(100);

    await notify(tracker, false, 'asset-throttle', 10, 100, 'R2');
    await notify(tracker, false, 'asset-throttle', 20, 100, 'R2');
    expect(postMessage).toHaveBeenCalledTimes(1);

    await notify(tracker, false, 'asset-throttle', 100, 100, 'R2');
    expect(postMessage).toHaveBeenCalledTimes(2);
  });

  it('客户端 matchAll 拒绝或 postMessage 抛错时静默降级', async () => {
    const tracker = createProgressTracker(100);
    setClients({
      matchAll: vi.fn(async () => {
        throw new Error('matchAll failed');
      }),
    });
    await expect(notify(tracker, false, 'asset-reject', 100, 100, 'R2')).resolves.toBeUndefined();

    setClients({
      matchAll: vi.fn(async () => [
        {
          postMessage: () => {
            throw new Error('client closed');
          },
        },
        { postMessage: () => {} },
      ]),
    });
    await expect(notify(tracker, false, 'asset-throw', 100, 100, 'R2')).resolves.toBeUndefined();
  });

  it('clients 缺失或同步访问抛错时不影响调用方', async () => {
    const tracker = createProgressTracker(100);
    delete (self as unknown as { clients?: unknown }).clients;
    await expect(
      notify(tracker, false, 'asset-missing-clients', 100, 100, 'R2'),
    ).resolves.toBeUndefined();

    Object.defineProperty(self, 'clients', {
      configurable: true,
      get() {
        throw new Error('clients unavailable');
      },
    });
    await expect(
      notify(tracker, false, 'asset-broken-clients', 100, 100, 'R2'),
    ).resolves.toBeUndefined();
  });
});

describe('notifyFallback', () => {
  it('广播回退消息并按架构区分', async () => {
    const postMessage = vi.fn();
    setClients({ matchAll: vi.fn(async () => [{ postMessage }]) });

    notifyFallback(true, 'lean.wasm', 'mirror unavailable');
    await vi.waitFor(() => expect(postMessage).toHaveBeenCalled());

    expect(postMessage).toHaveBeenCalledWith({
      type: 'lean-asset-fallback',
      arch: 'wasm64',
      name: 'lean.wasm',
      message: 'mirror unavailable',
    });
  });

  it('clients 异常时同步调用不抛错且不产生未处理拒绝', async () => {
    Object.defineProperty(self, 'clients', {
      configurable: true,
      get() {
        throw new Error('clients unavailable');
      },
    });
    expect(() => notifyFallback(false, 'lean.wasm', 'fallback')).not.toThrow();

    setClients({ matchAll: vi.fn(async () => [{ postMessage: vi.fn() }]) });
    expect(() => notifyFallback(false, 'lean.wasm', 'fallback')).not.toThrow();
    await Promise.resolve();
  });
});
