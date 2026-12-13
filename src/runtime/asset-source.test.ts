import { afterEach, describe, expect, it, vi } from 'vitest';
import { applySourcePreference, readSourcePreference, setSourcePreference } from './asset-source';

const put = vi.fn<(key: string, response: Response) => Promise<void>>(() => Promise.resolve());
const remove = vi.fn<(key: string) => Promise<void>>(() => Promise.resolve());
const match = vi.fn<(key: string) => Promise<{ text: () => Promise<string> } | undefined>>(() =>
  Promise.resolve(undefined),
);
const postMessage = vi.fn();

const stubCaches = () => {
  vi.stubGlobal('caches', {
    open: vi.fn(() => Promise.resolve({ put, delete: remove, match })),
  });
};

const stubController = () => {
  Object.defineProperty(navigator, 'serviceWorker', {
    value: { controller: { postMessage } },
    configurable: true,
  });
};

const stubCachedValue = (value: string) => {
  match.mockImplementation(async () => ({ text: async () => value }));
};

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
  put.mockClear();
  remove.mockClear();
  match.mockReset();
  match.mockImplementation(async () => undefined);
  postMessage.mockClear();
});

describe('applySourcePreference', () => {
  it('不带 source 参数时什么都不做', async () => {
    stubCaches();
    await applySourcePreference('?debug=1');
    expect(put).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('合法的 source 写入 CacheStorage 并通知 SW', async () => {
    stubCaches();
    stubController();
    await applySourcePreference('?source=mirror');

    expect(put).toHaveBeenCalledTimes(1);
    expect(put.mock.calls[0]?.[0]).toBe('/__lean/source-preference');
    expect(postMessage).toHaveBeenCalledWith({ type: 'lean-source-mode', mode: 'mirror' });
  });

  it('非法 source 清掉旧配置，避免上一次诊断残留', async () => {
    stubCaches();
    stubController();
    await applySourcePreference('?source=whatever');

    expect(remove).toHaveBeenCalledWith('/__lean/source-preference');
    expect(postMessage).toHaveBeenCalledWith({ type: 'lean-source-mode', mode: null });
  });

  it('没有 CacheStorage 时静默失败', async () => {
    vi.stubGlobal('caches', undefined);
    await expect(applySourcePreference('?source=cdn')).resolves.toBeUndefined();
  });
});

describe('setSourcePreference', () => {
  it('直接切换同源网关并通知 SW', async () => {
    stubCaches();
    stubController();
    await setSourcePreference('cdn');

    expect(put).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith({ type: 'lean-source-mode', mode: 'cdn' });
  });

  it('传 null 恢复自动选择', async () => {
    stubCaches();
    stubController();
    await setSourcePreference(null);

    expect(remove).toHaveBeenCalledWith('/__lean/source-preference');
    expect(postMessage).toHaveBeenCalledWith({ type: 'lean-source-mode', mode: null });
  });

  it('SW 尚未接管页面时只落盘配置，不抛错', async () => {
    stubCaches();
    Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true });

    await setSourcePreference('github');

    expect(put).toHaveBeenCalledWith('/__lean/source-preference', expect.any(Response));
    expect(postMessage).not.toHaveBeenCalled();
  });
});

describe('readSourcePreference', () => {
  it('回显缓存中的合法来源并去掉首尾空白', async () => {
    stubCaches();
    stubCachedValue('  mirror \n');

    await expect(readSourcePreference()).resolves.toBe('mirror');
    expect(match).toHaveBeenCalledWith('/__lean/source-preference');
  });

  it('未设置、空值或非法值都回退为自动选择', async () => {
    stubCaches();
    await expect(readSourcePreference()).resolves.toBeNull();

    stubCachedValue('');
    await expect(readSourcePreference()).resolves.toBeNull();

    stubCachedValue('github-release');
    await expect(readSourcePreference()).resolves.toBeNull();
  });

  it('CacheStorage 不可用时返回 null', async () => {
    vi.stubGlobal('caches', {
      open: vi.fn(() => Promise.reject(new Error('SecurityError'))),
    });
    await expect(readSourcePreference()).resolves.toBeNull();
  });
});
