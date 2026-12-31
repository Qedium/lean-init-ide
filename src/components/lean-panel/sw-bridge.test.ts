import { describe, expect, it, vi } from 'vitest';
import { en } from '../../i18n/en';
import { zh } from '../../i18n/zh';
import { createSwBridge } from './sw-bridge';

const flush = async () => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
};

const createFakeSw = (failRegister = false) => {
  const listeners = new Set<(event: MessageEvent) => void>();
  return {
    register: failRegister
      ? vi.fn().mockRejectedValue(new Error('sw blocked'))
      : vi.fn().mockResolvedValue({}),
    ready: Promise.resolve({} as ServiceWorkerRegistration),
    addEventListener: (_: string, listener: (event: MessageEvent) => void) =>
      listeners.add(listener),
    removeEventListener: (_: string, listener: (event: MessageEvent) => void) =>
      listeners.delete(listener),
    emit: (data: unknown) => {
      for (const listener of listeners) listener({ data } as MessageEvent);
    },
    listenerCount: () => listeners.size,
  };
};

describe('createSwBridge', () => {
  const t = zh.playground;

  it('按架构过滤进度消息、统计遥测并在 dispose 时注销监听', async () => {
    const sw = createFakeSw();
    const logs: string[] = [];
    const statuses: Array<{ text: string; kind: string }> = [];
    const progresses: Array<number | null> = [];
    const trackEvent = vi.fn();
    const onProgressReset = vi.fn();

    const bridge = createSwBridge({
      t,
      getSelectedArch: () => 'wasm32',
      log: (m) => logs.push(m),
      setStatus: (text, kind) => statuses.push({ text, kind }),
      setProgress: (ratio) => progresses.push(ratio),
      onProgressReset,
      trackEvent,
      serviceWorker: sw as never,
      perfNow: () => 100,
    });
    await flush();
    expect(logs[0]).toBe(t.logSwReady);
    expect(trackEvent).toHaveBeenCalledWith('sw', expect.objectContaining({ ok: true }));

    // 非当前架构消息被忽略。
    sw.emit({
      type: 'lean-asset-progress',
      arch: 'wasm64',
      name: 'a',
      loaded: 10,
      total: 100,
    });
    expect(bridge.hasAssetProgress()).toBe(false);

    // 命中回退事件并记录。
    sw.emit({
      type: 'lean-asset-fallback',
      arch: 'wasm32',
      name: 'init-00.pack',
      message: 'r2 timeout',
    });
    expect(bridge.getLastAssetFallback()).toEqual({ name: 'init-00.pack', message: 'r2 timeout' });

    // 分片进度与完成状态。
    sw.emit({
      type: 'lean-asset-progress',
      arch: 'wasm32',
      name: 'init-00.pack',
      loaded: 1024 * 1024,
      total: 10 * 1024 * 1024,
      source: 'cdn',
    });
    expect(bridge.hasAssetProgress()).toBe(true);
    expect(statuses.at(-1)?.text).toBe(`${t.statusChunks('1.0', '10.0')} · ${t.assetSourceCdn}`);
    expect(progresses.at(-1)).toBeCloseTo(0.1);

    sw.emit({
      type: 'lean-asset-progress',
      arch: 'wasm32',
      name: 'init-00.pack',
      loaded: 10 * 1024 * 1024,
      total: 10 * 1024 * 1024,
    });
    expect(statuses.at(-1)?.text).toBe(t.statusStarting);
    expect(progresses.at(-1)).toBe(1);
    expect(trackEvent).toHaveBeenCalledWith(
      'assets',
      expect.objectContaining({ phase: 'complete', arch: 'wasm32' }),
    );

    bridge.resetProgressState();
    expect(onProgressReset).toHaveBeenCalledTimes(1);
    bridge.clearLastAssetFallback();
    expect(bridge.hasAssetProgress()).toBe(false);
    expect(bridge.getLastAssetFallback()).toBeNull();

    bridge.dispose();
    expect(sw.listenerCount()).toBe(0);
  });

  it('Service Worker 注册失败时记录日志并上报 failed telemetry', async () => {
    const sw = createFakeSw(true);
    const logs: string[] = [];
    const trackEvent = vi.fn();
    const bridge = createSwBridge({
      t,
      getSelectedArch: () => 'wasm32',
      log: (m) => logs.push(m),
      setStatus: () => {},
      setProgress: () => {},
      trackEvent,
      serviceWorker: sw as never,
    });
    await flush();
    expect(logs[0]).toContain('sw blocked');
    expect(trackEvent).toHaveBeenCalledWith(
      'sw',
      expect.objectContaining({ ok: false, message: 'sw blocked' }),
    );
    bridge.dispose();
  });

  it('缺少 serviceWorker 时跳过注册，忽略非法/跨架构/零总量消息并覆盖小文件与字符串错误分支', async () => {
    const logs: string[] = [];
    const statuses: string[] = [];
    const progresses: Array<number | null> = [];
    const trackEvent = vi.fn();
    const onProgressReset = vi.fn();
    const nullSwBridge = createSwBridge({
      t,
      getSelectedArch: () => 'wasm32',
      log: (m) => logs.push(m),
      setStatus: (text) => statuses.push(text),
      setProgress: (ratio) => progresses.push(ratio),
      onProgressReset,
      trackEvent,
      serviceWorker: null,
    });
    expect(logs).toEqual([]);
    expect(() => nullSwBridge.dispose()).not.toThrow();

    const sw = createFakeSw();
    const failingStringSw = createFakeSw();
    failingStringSw.register = vi.fn().mockRejectedValue('offline string');
    const bridge = createSwBridge({
      t,
      getSelectedArch: () => 'wasm32',
      log: () => {},
      setStatus: (text) => statuses.push(text),
      setProgress: (ratio) => progresses.push(ratio),
      onProgressReset,
      trackEvent,
      serviceWorker: sw as never,
    });
    await flush();

    // 非法消息与跨架构/缺失字段消息全部忽略
    sw.emit(undefined);
    sw.emit({ type: 'other' });
    sw.emit({ type: 'lean-asset-fallback' });
    sw.emit({ type: 'lean-asset-fallback', name: 'x.pack' });
    expect(bridge.getLastAssetFallback()).toEqual({
      name: 'x.pack',
      message: t.assetFallbackUnknown,
    });
    sw.emit({ type: 'lean-asset-progress', name: 'a', loaded: 0, total: 100 });
    sw.emit({ type: 'lean-asset-progress', name: 'a', loaded: 10, total: 0 });
    sw.emit({ type: 'lean-asset-progress', name: 'a', loaded: 10, total: 100, overallTotal: 0 });
    sw.emit({ type: 'lean-asset-progress', arch: 'wasm64', name: 'a', loaded: 10, total: 100 });
    expect(bridge.hasAssetProgress()).toBe(false);

    // 极小文件走 statusLoading；overall* 字段覆盖优先；默认 unknown source
    sw.emit({
      type: 'lean-asset-progress',
      name: 'a',
      loaded: 10,
      total: 1024,
      overallLoaded: 512,
      overallTotal: 2048,
    });
    expect(statuses.at(-1)).toBe(t.statusLoading);
    expect(progresses.at(-1)).toBeCloseTo(0.25);
    expect(trackEvent).toHaveBeenCalledWith(
      'assets',
      expect.objectContaining({ phase: 'first_bytes', source: 'unknown', arch: 'wasm32' }),
    );

    // 完成后重置状态，再次进入 first_bytes 重新计时
    sw.emit({ type: 'lean-asset-progress', name: 'a', loaded: 10, total: 10 });
    expect(statuses.at(-1)).toBe(t.statusStarting);
    bridge.resetProgressState();
    sw.emit({ type: 'lean-asset-progress', name: 'a', loaded: 5, total: 10 });
    expect(progresses.at(-1)).toBeCloseTo(0.5);
    bridge.dispose();

    const stringFail = createSwBridge({
      t,
      getSelectedArch: () => 'wasm32',
      log: (m) => {
        if (m.includes('offline string')) logs.push(m);
      },
      setStatus: () => {},
      setProgress: () => {},
      trackEvent,
      serviceWorker: failingStringSw as never,
    });
    await flush();
    expect(logs.some((line) => line.includes('offline string'))).toBe(true);
    expect(trackEvent).toHaveBeenCalledWith(
      'sw',
      expect.objectContaining({ ok: false, message: 'offline string' }),
    );
    stringFail.dispose();
  });

  it('发现 waiting 新版本时展示横幅，点击刷新发送 SKIP_WAITING 并在 controllerchange 后刷新', async () => {
    const t = zh.playground;
    const swListeners = new Map<string, Set<(event: Event) => void>>();
    const regListeners = new Map<string, Set<() => void>>();
    const workerListeners = new Map<string, Set<() => void>>();
    const waitingWorker = {
      state: 'installed',
      postMessage: vi.fn(),
      addEventListener: (type: string, listener: () => void) => {
        if (!workerListeners.has(type)) workerListeners.set(type, new Set());
        workerListeners.get(type)!.add(listener);
      },
      emit: (type: string) => {
        for (const listener of workerListeners.get(type) ?? []) listener();
      },
    };
    const registration = {
      waiting: waitingWorker,
      installing: null,
      active: { state: 'activated' },
      addEventListener: (type: string, listener: () => void) => {
        if (!regListeners.has(type)) regListeners.set(type, new Set());
        regListeners.get(type)!.add(listener);
      },
      removeEventListener: (type: string, listener: () => void) => {
        regListeners.get(type)?.delete(listener);
      },
      emit: (type: string) => {
        for (const listener of regListeners.get(type) ?? []) listener();
      },
    };
    const sw = {
      controller: { state: 'activated' },
      register: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
      addEventListener: (type: string, listener: (event: Event) => void) => {
        if (!swListeners.has(type)) swListeners.set(type, new Set());
        swListeners.get(type)!.add(listener);
      },
      removeEventListener: (type: string, listener: (event: Event) => void) => {
        swListeners.get(type)?.delete(listener);
      },
      emit: (type: string) => {
        for (const listener of swListeners.get(type) ?? []) listener(new Event(type));
      },
    };
    const reloadPage = vi.fn();

    const bridge = createSwBridge({
      t,
      locale: 'zh',
      getSelectedArch: () => 'wasm32',
      log: () => {},
      setStatus: () => {},
      setProgress: () => {},
      reloadPage,
      serviceWorker: sw as never,
    });
    await flush();

    const banner = document.body.querySelector<HTMLElement>('[data-role="sw-update-banner"]');
    expect(banner).not.toBeNull();
    expect(banner?.textContent).toContain('发现新版本');
    const reloadBtn = banner?.querySelector<HTMLButtonElement>('[data-role="sw-update-reload"]');
    expect(reloadBtn?.textContent).toBe('点击刷新升级');

    reloadBtn?.click();
    expect(waitingWorker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(reloadPage).not.toHaveBeenCalled();
    sw.emit('controllerchange');
    expect(reloadPage).toHaveBeenCalledTimes(1);

    bridge.dispose();
    expect(document.body.querySelector('[data-role="sw-update-banner"]')).toBeNull();
  });

  it('updatefound 后 installing 进入 installed 时展示英文更新横幅，可关闭', async () => {
    const t = en.playground;
    const swListeners = new Map<string, Set<(event: Event) => void>>();
    const regListeners = new Map<string, Set<() => void>>();
    const workerListeners = new Map<string, Set<() => void>>();
    const installingWorker = {
      state: 'installing',
      postMessage: vi.fn(),
      addEventListener: (type: string, listener: () => void) => {
        if (!workerListeners.has(type)) workerListeners.set(type, new Set());
        workerListeners.get(type)!.add(listener);
      },
      emit: (type: string) => {
        for (const listener of workerListeners.get(type) ?? []) listener();
      },
    };
    const registration = {
      waiting: null as typeof installingWorker | null,
      installing: installingWorker as typeof installingWorker | null,
      active: { state: 'activated' },
      addEventListener: (type: string, listener: () => void) => {
        if (!regListeners.has(type)) regListeners.set(type, new Set());
        regListeners.get(type)!.add(listener);
      },
      removeEventListener: () => {},
      emit: (type: string) => {
        for (const listener of regListeners.get(type) ?? []) listener();
      },
    };
    const sw = {
      controller: { state: 'activated' },
      register: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
      addEventListener: (type: string, listener: (event: Event) => void) => {
        if (!swListeners.has(type)) swListeners.set(type, new Set());
        swListeners.get(type)!.add(listener);
      },
      removeEventListener: () => {},
    };
    const bridge = createSwBridge({
      t,
      locale: 'en',
      getSelectedArch: () => 'wasm32',
      log: () => {},
      setStatus: () => {},
      setProgress: () => {},
      serviceWorker: sw as never,
    });
    await flush();
    expect(document.body.querySelector('[data-role="sw-update-banner"]')).toBeNull();

    registration.emit('updatefound');
    installingWorker.state = 'installed';
    registration.waiting = installingWorker;
    installingWorker.emit('statechange');
    await flush();

    const banner = document.body.querySelector<HTMLElement>('[data-role="sw-update-banner"]');
    expect(banner?.textContent).toContain('A new version is available');
    expect(banner?.querySelector('[data-role="sw-update-reload"]')?.textContent).toBe(
      'Reload to upgrade',
    );
    banner?.querySelector<HTMLButtonElement>('[data-role="sw-update-dismiss"]')?.click();
    expect(document.body.querySelector('[data-role="sw-update-banner"]')).toBeNull();
    bridge.dispose();
  });

  it('controllerchange 未到达时 4 秒定时器不再无条件重刷页面，而是恢复按钮并提示', async () => {
    vi.useFakeTimers();
    try {
      const waitingWorker = { state: 'installed', postMessage: vi.fn(), addEventListener: vi.fn() };
      const registration = {
        waiting: waitingWorker,
        installing: null,
        active: { state: 'activated' },
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
      const sw = {
        controller: { state: 'activated' },
        register: vi.fn(async () => registration),
        ready: Promise.resolve(registration),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
      const reloadPage = vi.fn();
      const logs: string[] = [];
      const bridge = createSwBridge({
        t: zh.playground,
        locale: 'zh',
        getSelectedArch: () => 'wasm32',
        log: (m) => logs.push(m),
        setStatus: () => {},
        setProgress: () => {},
        reloadPage,
        serviceWorker: sw as never,
      });
      await flush();

      const reloadBtn = document.body.querySelector<HTMLButtonElement>(
        '[data-role="sw-update-reload"]',
      )!;
      reloadBtn.click();
      expect(waitingWorker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
      expect(reloadBtn.disabled).toBe(true);

      vi.advanceTimersByTime(4500);
      expect(reloadPage).not.toHaveBeenCalled();
      const textEl = document.body.querySelector<HTMLElement>('[data-role="sw-update-text"]');
      expect(reloadBtn.disabled).toBe(false);
      expect(reloadBtn.textContent).toBe('强制刷新');
      expect(textEl?.textContent).toContain('手动刷新');
      expect(logs.some((m) => m.includes('手动刷新'))).toBe(true);
      expect(sw.removeEventListener).toHaveBeenCalledWith('controllerchange', expect.any(Function));

      reloadBtn.click();
      expect(reloadPage).toHaveBeenCalledTimes(1);

      bridge.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('controllerchange 触发后立即注销监听，避免重复残留', async () => {
    const swListeners = new Map<string, Set<(event: Event) => void>>();
    const waitingWorker = { state: 'installed', postMessage: vi.fn(), addEventListener: vi.fn() };
    const registration = {
      waiting: waitingWorker,
      installing: null,
      active: { state: 'activated' },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const removeEventListener = vi.fn((type: string, listener: (event: Event) => void) => {
      swListeners.get(type)?.delete(listener);
    });
    const sw = {
      controller: { state: 'activated' },
      register: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
      addEventListener: (type: string, listener: (event: Event) => void) => {
        if (!swListeners.has(type)) swListeners.set(type, new Set());
        swListeners.get(type)!.add(listener);
      },
      removeEventListener,
      emit: (type: string) => {
        for (const listener of swListeners.get(type) ?? []) listener(new Event(type));
      },
    };
    const reloadPage = vi.fn();
    const bridge = createSwBridge({
      t: zh.playground,
      locale: 'zh',
      getSelectedArch: () => 'wasm32',
      log: () => {},
      setStatus: () => {},
      setProgress: () => {},
      reloadPage,
      serviceWorker: sw as never,
    });
    await flush();

    const reloadBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="sw-update-reload"]',
    )!;
    reloadBtn.click();
    expect(swListeners.get('controllerchange')?.size).toBe(1);

    sw.emit('controllerchange');
    expect(reloadPage).toHaveBeenCalledTimes(1);
    expect(removeEventListener).toHaveBeenCalledWith('controllerchange', expect.any(Function));
    expect(swListeners.get('controllerchange')?.size ?? 0).toBe(0);

    bridge.dispose();
  });

  it('收到 SW lean-runtime-version-mismatch 消息时展示刷新升级告警并允许直接刷新', async () => {
    const sw = createFakeSw();
    const reloadPage = vi.fn();
    const bridge = createSwBridge({
      t: en.playground,
      locale: 'en',
      getSelectedArch: () => 'wasm32',
      log: () => {},
      setStatus: () => {},
      setProgress: () => {},
      reloadPage,
      serviceWorker: sw as never,
    });
    await flush();

    sw.emit({
      type: 'lean-runtime-version-mismatch',
      arch: 'wasm32',
      name: 'chunk.bin',
      message: 'Runtime asset version mismatch; reload to upgrade.',
    });

    const banner = document.body.querySelector<HTMLElement>('[data-role="sw-update-banner"]');
    expect(banner).not.toBeNull();
    expect(banner?.getAttribute('role')).toBe('alert');
    expect(banner?.textContent).toContain('Runtime version updated');

    banner?.querySelector<HTMLButtonElement>('[data-role="sw-update-reload"]')?.click();
    expect(reloadPage).toHaveBeenCalledTimes(1);

    bridge.dispose();
  });

  it('回退与版本不匹配消息缺失时按语种使用 i18n 兜底文案', async () => {
    const run = async (locale: 'zh' | 'en') => {
      const messages = locale === 'en' ? en.playground : zh.playground;
      const sw = createFakeSw();
      const logs: string[] = [];
      const bridge = createSwBridge({
        t: messages,
        locale,
        getSelectedArch: () => 'wasm32',
        log: (m) => logs.push(m),
        setStatus: () => {},
        setProgress: () => {},
        serviceWorker: sw as never,
      });
      await flush();

      sw.emit({ type: 'lean-asset-fallback', name: 'x.pack' });
      expect(bridge.getLastAssetFallback()).toEqual({
        name: 'x.pack',
        message: messages.assetFallbackUnknown,
      });

      logs.length = 0;
      sw.emit({ type: 'lean-runtime-version-mismatch' });
      expect(logs).toEqual([messages.swVersionMismatchFallback]);
      expect(
        document.body.querySelector('[data-role="sw-update-banner"]')?.getAttribute('role'),
      ).toBe('alert');
      bridge.dispose();
    };

    await run('zh');
    expect(zh.playground.assetFallbackUnknown).not.toBe(en.playground.assetFallbackUnknown);
    await run('en');
  });

  it('dispose 后异步完成的 register / ready / 失败回调不再挂监听、打日志或弹出更新横幅', async () => {
    let resolveRegister!: (reg: unknown) => void;
    let resolveReady!: (reg: unknown) => void;
    const registration = {
      waiting: { state: 'installed', postMessage: vi.fn(), addEventListener: vi.fn() },
      installing: null,
      active: { state: 'activated' },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const sw = {
      controller: { state: 'activated' },
      register: vi.fn(
        () =>
          new Promise((resolve) => {
            resolveRegister = resolve;
          }),
      ),
      ready: new Promise((resolve) => {
        resolveReady = resolve;
      }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const log = vi.fn();
    const trackEvent = vi.fn();
    const bridge = createSwBridge({
      t: zh.playground,
      locale: 'zh',
      getSelectedArch: () => 'wasm32',
      log,
      setStatus: () => {},
      setProgress: () => {},
      trackEvent,
      serviceWorker: sw as never,
    });

    bridge.dispose();
    resolveRegister(registration);
    resolveReady(registration);
    await flush();

    expect(registration.addEventListener).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    expect(trackEvent).not.toHaveBeenCalled();
    expect(document.body.querySelector('[data-role="sw-update-banner"]')).toBeNull();

    // register 异步 reject 且已 dispose 时也不应记日志或上报埋点。
    let rejectRegister!: (err: Error) => void;
    const swFail = {
      controller: null,
      register: vi.fn(
        () =>
          new Promise((_resolve, reject) => {
            rejectRegister = reject;
          }),
      ),
      ready: Promise.resolve(registration),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const bridge2 = createSwBridge({
      t: zh.playground,
      locale: 'zh',
      getSelectedArch: () => 'wasm32',
      log,
      setStatus: () => {},
      setProgress: () => {},
      trackEvent,
      serviceWorker: swFail as never,
    });
    bridge2.dispose();
    rejectRegister(new Error('late register failure'));
    await flush();
    expect(log).not.toHaveBeenCalled();
    expect(trackEvent).not.toHaveBeenCalled();
  });

  it('updatefound 的 installing statechange 监听在进入 installed/redundant 或 dispose 时均被解绑', async () => {
    const regListeners = new Map<string, Set<() => void>>();
    const workerListeners = new Map<string, Set<() => void>>();
    const removeWorkerListener = vi.fn((type: string, listener: () => void) => {
      workerListeners.get(type)?.delete(listener);
    });
    const installingWorker = {
      state: 'installing',
      postMessage: vi.fn(),
      addEventListener: (type: string, listener: () => void) => {
        if (!workerListeners.has(type)) workerListeners.set(type, new Set());
        workerListeners.get(type)!.add(listener);
      },
      removeEventListener: removeWorkerListener,
      emit: (type: string) => {
        for (const listener of [...(workerListeners.get(type) ?? [])]) listener();
      },
    };
    const registration = {
      waiting: null as typeof installingWorker | null,
      installing: installingWorker as typeof installingWorker | null,
      active: { state: 'activated' },
      addEventListener: (type: string, listener: () => void) => {
        if (!regListeners.has(type)) regListeners.set(type, new Set());
        regListeners.get(type)!.add(listener);
      },
      removeEventListener: (type: string, listener: () => void) => {
        regListeners.get(type)?.delete(listener);
      },
      emit: (type: string) => {
        for (const listener of [...(regListeners.get(type) ?? [])]) listener();
      },
    };
    const sw = {
      controller: { state: 'activated' },
      register: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const bridge = createSwBridge({
      t: zh.playground,
      locale: 'zh',
      getSelectedArch: () => 'wasm32',
      log: () => {},
      setStatus: () => {},
      setProgress: () => {},
      serviceWorker: sw as never,
    });
    await flush();

    // 场景 1：redundant 自动解绑
    registration.emit('updatefound');
    expect(workerListeners.get('statechange')?.size).toBe(1);
    installingWorker.state = 'redundant';
    installingWorker.emit('statechange');
    expect(workerListeners.get('statechange')?.size).toBe(0);

    // 场景 2：安装中调用 dispose 主动解绑
    installingWorker.state = 'installing';
    registration.emit('updatefound');
    expect(workerListeners.get('statechange')?.size).toBe(1);
    bridge.dispose();
    expect(workerListeners.get('statechange')?.size).toBe(0);
    expect(removeWorkerListener).toHaveBeenCalledTimes(2);
  });

  it('旧 waiting worker 已 activated/redundant 时，点击升级直接刷新且按钮满足 44px 触控高度', async () => {
    const staleWorker = { state: 'activated', postMessage: vi.fn(), addEventListener: vi.fn() };
    const registration = {
      waiting: staleWorker,
      installing: null,
      active: { state: 'activated' },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const sw = {
      controller: { state: 'activated' },
      register: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const reloadPage = vi.fn();
    const bridge = createSwBridge({
      t: zh.playground,
      locale: 'zh',
      getSelectedArch: () => 'wasm32',
      log: () => {},
      setStatus: () => {},
      setProgress: () => {},
      reloadPage,
      serviceWorker: sw as never,
    });
    await flush();

    const reloadBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="sw-update-reload"]',
    )!;
    expect(reloadBtn.className).toContain('max-[1024px]:min-h-11');
    reloadBtn.click();
    expect(staleWorker.postMessage).not.toHaveBeenCalled();
    expect(reloadPage).toHaveBeenCalledTimes(1);

    bridge.dispose();
  });

  it('isAcceptingProgress 返回 false 时忽略迟到的下载进度广播，避免覆写就绪状态', async () => {
    const sw = createFakeSw();
    const statuses: Array<{ text: string; kind: string }> = [];
    const ratios: Array<number | null> = [];
    let accepting = true;

    const bridge = createSwBridge({
      t: zh.playground,
      getSelectedArch: () => 'wasm32',
      log: () => {},
      setStatus: (text, kind) => statuses.push({ text, kind }),
      setProgress: (ratio) => ratios.push(ratio),
      isAcceptingProgress: () => accepting,
      serviceWorker: sw as never,
    });
    await flush();

    sw.emit({
      type: 'lean-asset-progress',
      arch: 'wasm32',
      name: 'lean.wasm.gz.bin',
      loaded: 1024 * 1024,
      total: 10 * 1024 * 1024,
      overallLoaded: 1024 * 1024,
      overallTotal: 100 * 1024 * 1024,
    });
    expect(statuses).toHaveLength(1);
    expect(ratios).toHaveLength(1);

    // 会话就绪后，后台僵尸请求发来的迟到进度必须被忽略
    accepting = false;
    sw.emit({
      type: 'lean-asset-progress',
      arch: 'wasm32',
      name: 'lean.wasm.gz.bin',
      loaded: 512 * 1024,
      total: 10 * 1024 * 1024,
      overallLoaded: 512 * 1024,
      overallTotal: 100 * 1024 * 1024,
    });
    expect(statuses).toHaveLength(1);
    expect(ratios).toHaveLength(1);

    bridge.dispose();
  });

  it('提供 onAssetProgress 时转交单资产进度而非直接用全量 overallTotal 覆盖状态栏', () => {
    const sw = createFakeSw();
    const statuses: Array<{ text: string; kind: string }> = [];
    const ratios: Array<number | null> = [];
    const forwarded: Array<{ assetName: string; loaded: number; total: number; source?: string }> =
      [];

    const bridge = createSwBridge({
      t: zh.playground,
      getSelectedArch: () => 'wasm64',
      log: () => {},
      setStatus: (text, kind) => statuses.push({ text, kind }),
      setProgress: (ratio) => ratios.push(ratio),
      onAssetProgress: (p) => forwarded.push(p),
      serviceWorker: sw as never,
    });

    sw.emit({
      type: 'lean-asset-progress',
      arch: 'wasm64',
      name: 'lean-init-64-small.pack.zst.bin',
      loaded: 2 * 1024 * 1024,
      total: 9 * 1024 * 1024,
      overallLoaded: 2 * 1024 * 1024,
      overallTotal: 105 * 1024 * 1024,
      source: 'r2',
    });

    expect(statuses).toEqual([]);
    expect(ratios).toEqual([]);
    expect(forwarded).toEqual([
      {
        assetName: 'lean-init-64-small.pack.zst.bin',
        loaded: 2 * 1024 * 1024,
        total: 9 * 1024 * 1024,
        source: 'r2',
      },
    ]);
    expect(bridge.hasAssetProgress()).toBe(true);
    bridge.dispose();
  });
});
