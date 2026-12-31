import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../i18n/en';
import { zh } from '../../i18n/zh';
import {
  createCrashRecoveryController,
  type CrashRecoveryOptions,
  isStaleChunkError,
} from './crash-recovery';

const buildHost = () => {
  const host = document.createElement('div');
  host.innerHTML = `
    <div data-role="crash" hidden>
      <div data-role="crash-title"></div>
      <div data-role="crash-detail"></div>
      <button data-role="crash-restart"></button>
      <button data-role="crash-release-libs" hidden></button>
      <button data-role="crash-copy"></button>
    </div>
    <button data-role="retry-load"></button>
    <button data-role="reload-page" hidden></button>
  `;
  return host;
};

const role = <T extends HTMLElement>(host: HTMLElement, name: string): T =>
  host.querySelector<T>(`[data-role="${name}"]`)!;

const t = zh.playground;

const setup = (overrides: Partial<CrashRecoveryOptions> = {}) => {
  const host = overrides.host ?? buildHost();
  const statuses: Array<{ text: string; kind: string }> = [];
  const logs: string[] = [];
  const onCrashTeardown = vi.fn();
  const onStartSession = vi.fn(async () => true);
  const controller = createCrashRecoveryController({
    host,
    t,
    variant: 'full',
    getCode: () => 'example : True := trivial',
    log: (message) => logs.push(message),
    setStatus: (text, kind) => statuses.push({ text, kind }),
    setProgress: () => {},
    onCrashTeardown,
    onStartSession,
    cancelAutoStart: () => {},
    showLoadFailure: () => {},
    hideLoadFailure: () => {},
    ...overrides,
  });
  return { host, controller, statuses, logs, onCrashTeardown, onStartSession };
};

const stubClipboard = (writeText: (text: string) => Promise<void>) => {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
};

describe('isStaleChunkError', () => {
  it('识别动态分片、模块脚本与 chunk 加载失败', () => {
    expect(
      isStaleChunkError(
        'TypeError: Failed to fetch dynamically imported module: https://site/assets/chunk-abc.js',
      ),
    ).toBe(true);
    expect(isStaleChunkError('TypeError: Importing a module script failed.')).toBe(true);
    expect(isStaleChunkError('ChunkLoadError: Loading chunk 42 failed.')).toBe(true);
    expect(isStaleChunkError('Loading CSS chunk 42 failed.')).toBe(true);
    expect(isStaleChunkError('fetch HTTP 503')).toBe(false);
  });
});

describe('createCrashRecoveryController · 崩溃横幅与自动重启', () => {
  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('首次崩溃显示恢复横幅并在延时后自动重启成功', async () => {
    vi.useFakeTimers();
    const { host, controller, onCrashTeardown } = setup({
      getCode: () => 'example : True := trivial',
    });

    controller.handleCrash('worker died');
    expect(controller.isRecoveryPending()).toBe(true);
    expect(controller.getLastCrashMessage()).toBe('worker died');
    expect(controller.getLastCrashAt()).toBeGreaterThan(0);
    expect(role<HTMLElement>(host, 'crash').hidden).toBe(false);
    expect(role<HTMLElement>(host, 'crash-title').textContent).toBe(t.crashAutoTitle);
    expect(role<HTMLButtonElement>(host, 'crash-restart').disabled).toBe(true);
    expect(onCrashTeardown).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(800);
    controller.onStartSucceeded();
    expect(controller.isRecoveryPending()).toBe(false);
    expect(role<HTMLElement>(host, 'crash').hidden).toBe(true);
    controller.dispose();
  });

  it('短时间内的连续崩溃被去重忽略，不覆盖上一次崩溃信息', () => {
    vi.useFakeTimers();
    const { controller, onCrashTeardown } = setup({ getCode: () => 'def loop := loop' });

    controller.handleCrash('worker died');
    controller.handleCrash('RuntimeError: memory access out of bounds');

    expect(onCrashTeardown).toHaveBeenCalledTimes(1);
    expect(controller.getLastCrashMessage()).toBe('worker died');
  });

  it('精简变体不自动重启，直接给出手动重启入口', async () => {
    vi.useFakeTimers();
    const { host, controller, onStartSession } = setup({ variant: 'compact' });

    controller.handleCrash('worker died');
    expect(role<HTMLElement>(host, 'crash-title').textContent).toBe(t.crashLoopTitle);
    expect(role<HTMLButtonElement>(host, 'crash-restart').disabled).toBe(false);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(onStartSession).not.toHaveBeenCalled();
    controller.dispose();
  });

  it('自动重启连续失败后把手动重启按钮交还用户', async () => {
    vi.useFakeTimers();
    const onStartSession = vi.fn(async () => false);
    const { host, controller, logs } = setup({ onStartSession });

    controller.handleCrash('worker died');
    await vi.advanceTimersByTimeAsync(800);
    expect(onStartSession).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_600);

    expect(onStartSession).toHaveBeenCalledTimes(2);
    expect(role<HTMLButtonElement>(host, 'crash-restart').disabled).toBe(false);
    expect(logs.filter((line) => line === t.logAutoRestart)).toHaveLength(2);
    controller.dispose();
  });

  it('clearCrashedCode 后同一份代码仍可重新走自动重启', () => {
    vi.useFakeTimers();
    const { host, controller } = setup({ getCode: () => 'def loop := loop' });

    controller.handleCrash('worker died');
    vi.advanceTimersByTime(60_001);
    controller.handleCrash('worker died');
    expect(role<HTMLElement>(host, 'crash-title').textContent).toBe(t.crashLoopTitle);

    controller.clearCrashedCode();
    vi.advanceTimersByTime(60_001);
    controller.handleCrash('worker died');
    expect(role<HTMLElement>(host, 'crash-title').textContent).toBe(t.crashAutoTitle);
    controller.dispose();
  });

  it('手动点击重启按钮期间禁用按钮，启动完成后恢复可点', async () => {
    const { host, controller, statuses, onStartSession } = setup();
    let finishStart: ((ok: boolean) => void) | undefined;
    onStartSession.mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          finishStart = resolve;
        }),
    );

    const restartBtn = role<HTMLButtonElement>(host, 'crash-restart');
    restartBtn.click();
    expect(restartBtn.disabled).toBe(true);
    expect(controller.isRecoveryPending()).toBe(true);
    expect(statuses.at(-1)).toEqual({ text: t.statusRecovering, kind: 'loading' });

    finishStart?.(true);
    await Promise.resolve();
    expect(restartBtn.disabled).toBe(false);
    controller.onStartSucceeded();
    expect(role<HTMLElement>(host, 'crash').hidden).toBe(true);
    controller.dispose();
  });

  it('prepareManualRestart 取消待执行的自动重启并隐藏横幅', async () => {
    vi.useFakeTimers();
    const { host, controller, onStartSession } = setup();

    controller.handleCrash('worker died');
    controller.prepareManualRestart();
    expect(controller.isRecoveryPending()).toBe(false);
    expect(role<HTMLElement>(host, 'crash').hidden).toBe(true);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(onStartSession).not.toHaveBeenCalled();
    controller.dispose();
  });

  it('reset 清理横幅与释放按钮状态并取消自动重启', async () => {
    vi.useFakeTimers();
    const { host, controller, onStartSession } = setup();

    controller.handleCrash('worker died');
    expect(role<HTMLElement>(host, 'crash').hidden).toBe(false);

    controller.reset();
    expect(controller.isRecoveryPending()).toBe(false);
    expect(role<HTMLElement>(host, 'crash').hidden).toBe(true);
    expect(role<HTMLButtonElement>(host, 'crash-release-libs').hidden).toBe(true);
    expect(role<HTMLButtonElement>(host, 'crash-release-libs').disabled).toBe(false);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(onStartSession).not.toHaveBeenCalled();
    controller.dispose();
  });

  it('dispose 取消自动重启与复制文案复位定时器', async () => {
    vi.useFakeTimers();
    const { controller, onStartSession } = setup();

    controller.handleCrash('worker died');
    controller.dispose();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(onStartSession).not.toHaveBeenCalled();
  });
});

describe('createCrashRecoveryController · 启动失败处理', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('未处于恢复态时启动失败展示加载失败提示', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const showLoadFailure = vi.fn();
    const { controller, statuses } = setup({
      onStartSession: async () => false,
      showLoadFailure,
    });

    controller.onStartFailed('network timeout', new Error('network timeout'));
    expect(showLoadFailure).toHaveBeenCalledWith('network timeout');
    expect(statuses.at(-1)).toEqual({ text: t.statusFailure('network timeout'), kind: 'error' });
    controller.dispose();
  });

  it('自动重启进行中的失败不弹加载失败，交由退避定时器重试', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const showLoadFailure = vi.fn();
    const { host, controller } = setup({ showLoadFailure });

    controller.handleCrash('worker died');
    controller.onStartFailed('worker died', new Error('worker died'));

    expect(showLoadFailure).not.toHaveBeenCalled();
    expect(role<HTMLElement>(host, 'crash').hidden).toBe(false);

    await vi.advanceTimersByTimeAsync(800);
    controller.dispose();
  });

  it('自动重启再次失败时把横幅切换为重启失败提示', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { host, controller } = setup();

    role<HTMLButtonElement>(host, 'crash-restart').click();
    expect(controller.isRecoveryPending()).toBe(true);
    controller.onStartFailed('worker died', new Error('worker died'));

    expect(role<HTMLElement>(host, 'crash-title').textContent).toBe(t.crashRestartFailed);
    expect(role<HTMLElement>(host, 'crash-detail').textContent).toBe(
      t.crashAutoDetail('worker died'),
    );
    expect(role<HTMLElement>(host, 'crash').hidden).toBe(false);
    expect(role<HTMLButtonElement>(host, 'crash-restart').disabled).toBe(false);
    controller.dispose();
  });

  it('恢复态遇到发版旧分片失败时取消重启并提示刷新页面', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const showLoadFailure = vi.fn();
    const onReloadPage = vi.fn();
    const { host, controller, statuses } = setup({ showLoadFailure, onReloadPage });

    controller.handleCrash('worker died');
    const stale =
      'TypeError: Failed to fetch dynamically imported module: https://site/assets/b.js';
    controller.onStartFailed(stale, new TypeError(stale));

    expect(statuses.at(-1)).toEqual({ text: t.staleChunkTitle, kind: 'error' });
    expect(showLoadFailure).toHaveBeenCalledWith(stale);
    expect(controller.isRecoveryPending()).toBe(false);
    expect(role<HTMLElement>(host, 'crash').hidden).toBe(true);

    role<HTMLButtonElement>(host, 'reload-page').click();
    expect(onReloadPage).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('启动失败后重试按钮重新发起会话', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const hideLoadFailure = vi.fn();
    const { host, controller, onStartSession } = setup({ hideLoadFailure });

    role<HTMLButtonElement>(host, 'retry-load').click();
    await Promise.resolve();

    expect(hideLoadFailure).toHaveBeenCalled();
    expect(onStartSession).toHaveBeenCalledTimes(1);
    controller.dispose();
  });
});

describe('createCrashRecoveryController · 内存硬限与释放扩展库', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('内存硬限横幅展示「释放扩展库并重启」按钮并在点击后触发释放重启', async () => {
    const onReleaseLibrariesAndRestart = vi.fn(async () => {});
    const { host, controller } = setup({ onReleaseLibrariesAndRestart });

    controller.showMemoryLimitBanner(t.memoryLimitTitle, '7500 / 8192 MB', true);
    const crashEl = role<HTMLElement>(host, 'crash');
    const releaseBtn = role<HTMLButtonElement>(host, 'crash-release-libs');
    expect(crashEl.hidden).toBe(false);
    expect(role<HTMLElement>(host, 'crash-title').textContent).toBe(t.memoryLimitTitle);
    expect(role<HTMLElement>(host, 'crash-detail').textContent).toBe('7500 / 8192 MB');
    expect(releaseBtn.hidden).toBe(false);

    releaseBtn.click();
    await Promise.resolve();
    expect(onReleaseLibrariesAndRestart).toHaveBeenCalledTimes(1);
    expect(crashEl.hidden).toBe(true);
    expect(releaseBtn.disabled).toBe(false);
    controller.dispose();
  });

  it('没有扩展库或未注入释放回调时隐藏释放按钮', () => {
    const { host, controller } = setup({ onReleaseLibrariesAndRestart: async () => {} });

    controller.showMemoryLimitBanner(t.memoryLimitTitle, '7500 / 8192 MB', false);
    expect(role<HTMLElement>(host, 'crash-release-libs').hidden).toBe(true);
    controller.dispose();

    const second = setup();
    second.controller.showMemoryLimitBanner(t.memoryLimitTitle, '7500 / 8192 MB', true);
    expect(role<HTMLElement>(second.host, 'crash-release-libs').hidden).toBe(true);
    second.controller.dispose();
  });

  it('未注入释放回调时点击释放按钮不做任何事', () => {
    const { host, controller, statuses } = setup();
    controller.showMemoryLimitBanner(t.memoryLimitTitle, '7500 / 8192 MB', true);

    role<HTMLButtonElement>(host, 'crash-release-libs').click();
    expect(role<HTMLElement>(host, 'crash').hidden).toBe(false);
    expect(statuses).toHaveLength(0);
    controller.dispose();
  });

  it('内存崩溃时崩溃横幅也提供释放扩展库入口', () => {
    vi.useFakeTimers();
    const onReleaseLibrariesAndRestart = vi.fn(async () => {});
    const { host, controller } = setup({ onReleaseLibrariesAndRestart });

    controller.handleCrash('RuntimeError: memory access out of bounds');
    expect(role<HTMLElement>(host, 'crash-release-libs').hidden).toBe(false);

    vi.advanceTimersByTime(2_500);
    controller.handleCrash('Lean worker exited unexpectedly');
    expect(role<HTMLElement>(host, 'crash-release-libs').hidden).toBe(true);
    controller.dispose();
  });
});

describe('createCrashRecoveryController · 复制错误信息', () => {
  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('复制成功后在 1.6 秒后复位按钮文案', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(async () => {});
    stubClipboard(writeText);
    const { host, controller } = setup();

    controller.handleCrash('worker died');
    const copyBtn = role<HTMLButtonElement>(host, 'crash-copy');
    copyBtn.click();
    await vi.advanceTimersByTimeAsync(0);

    expect(writeText).toHaveBeenCalledWith('worker died');
    expect(copyBtn.textContent).toBe(t.copyErrorDone);

    await vi.advanceTimersByTimeAsync(1_600);
    expect(copyBtn.textContent).toBe(t.copyError);
    controller.dispose();
  });

  it('剪贴板不可写时保持原文案', async () => {
    const writeText = vi.fn(async () => {
      throw new Error('denied');
    });
    stubClipboard(writeText);
    const { host, controller } = setup();

    controller.handleCrash('worker died');
    const copyBtn = role<HTMLButtonElement>(host, 'crash-copy');
    copyBtn.click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());

    expect(copyBtn.textContent).toBe(t.copyError);
    controller.dispose();
  });
});

describe('createCrashRecoveryController · 接口精简时的降级', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const buildHostWith = (html: string) => {
    const host = document.createElement('div');
    host.innerHTML = html;
    return host;
  };

  it('宿主没有任何崩溃节点时仍完成恢复流程', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const showLoadFailure = vi.fn();
    const { controller, onStartSession } = setup({
      host: buildHostWith(''),
      showLoadFailure,
      onReleaseLibrariesAndRestart: async () => {},
    });

    controller.showMemoryLimitBanner(t.memoryLimitTitle, '7500 / 8192 MB', true);
    controller.handleCrash('worker died');
    controller.onStartSucceeded();
    // 恢复成功后残留的退避定时器到点直接退出，不再发起会话。
    await vi.advanceTimersByTimeAsync(800);
    expect(onStartSession).not.toHaveBeenCalled();

    controller.onStartFailed('network timeout', new Error('network timeout'));
    expect(showLoadFailure).toHaveBeenCalledWith('network timeout');

    controller.prepareManualRestart();
    controller.reset();
    controller.dispose();
  });

  it('宿主缺少崩溃节点时旧分片失败仍提示刷新', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const showLoadFailure = vi.fn();
    const { controller } = setup({ host: buildHostWith(''), showLoadFailure });

    controller.handleCrash('worker died');
    const stale =
      'TypeError: Failed to fetch dynamically imported module: https://site/assets/c.js';
    controller.onStartFailed(stale, new TypeError(stale));

    expect(showLoadFailure).toHaveBeenCalledWith(stale);
    expect(controller.isRecoveryPending()).toBe(false);
    controller.dispose();
  });

  it('只有标题与详情节点时自动重启失败不会抛错', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const host = buildHostWith(`
      <div data-role="crash" hidden>
        <div data-role="crash-title"></div>
        <div data-role="crash-detail"></div>
      </div>
    `);
    const onStartSession = vi.fn(async () => false);
    const { controller } = setup({ host, onStartSession });

    controller.handleCrash('worker died');
    await vi.advanceTimersByTimeAsync(800);
    await vi.advanceTimersByTimeAsync(1_600);
    expect(onStartSession).toHaveBeenCalledTimes(2);

    controller.onStartFailed('worker died', new Error('worker died'));
    expect(role<HTMLElement>(host, 'crash-title').textContent).toBe(t.crashRestartFailed);
    expect(role<HTMLElement>(host, 'crash').hidden).toBe(false);
    controller.dispose();
  });

  it('缺少重启按钮时释放扩展库按钮独立完成重启', async () => {
    const host = buildHostWith(`
      <div data-role="crash" hidden>
        <button data-role="crash-release-libs" hidden></button>
      </div>
    `);
    const onReleaseLibrariesAndRestart = vi.fn(async () => {});
    const { controller } = setup({ host, onReleaseLibrariesAndRestart });

    controller.showMemoryLimitBanner(t.memoryLimitTitle, '7500 / 8192 MB', true);
    const releaseBtn = role<HTMLButtonElement>(host, 'crash-release-libs');
    expect(releaseBtn.hidden).toBe(false);

    releaseBtn.click();
    await Promise.resolve();
    expect(onReleaseLibrariesAndRestart).toHaveBeenCalledTimes(1);
    expect(releaseBtn.disabled).toBe(false);
    controller.dispose();
  });

  it('缺少崩溃容器时释放扩展库按钮仍隐藏崩溃区', async () => {
    const host = buildHostWith('<button data-role="crash-release-libs"></button>');
    const onReleaseLibrariesAndRestart = vi.fn(async () => {});
    const { controller } = setup({ host, onReleaseLibrariesAndRestart });

    controller.showMemoryLimitBanner(t.memoryLimitTitle, '7500 / 8192 MB', true);
    const releaseBtn = role<HTMLButtonElement>(host, 'crash-release-libs');
    expect(releaseBtn.hidden).toBe(false);

    releaseBtn.click();
    await Promise.resolve();
    expect(onReleaseLibrariesAndRestart).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('手动重启在途时 reset 使 finally 不再解锁按钮，重载/重试按钮按配置转发', async () => {
    const host = buildHost();
    const onStartSession = vi.fn(() => new Promise<boolean>(() => {}));
    const onReloadPage = vi.fn();
    const hideLoadFailure = vi.fn();
    const { controller } = setup({ host, onStartSession, onReloadPage, hideLoadFailure });

    // 未处于恢复态时 onStartSucceeded 直接返回
    controller.onStartSucceeded();

    role<HTMLButtonElement>(host, 'retry-load').click();
    expect(hideLoadFailure).toHaveBeenCalledTimes(1);
    expect(onStartSession).toHaveBeenCalledTimes(1);

    role<HTMLButtonElement>(host, 'reload-page').click();
    expect(onReloadPage).toHaveBeenCalledTimes(1);

    const restartBtn = role<HTMLButtonElement>(host, 'crash-restart');
    restartBtn.disabled = false;
    restartBtn.click();
    expect(restartBtn.disabled).toBe(true);
    controller.reset();
    restartBtn.disabled = true;
    await Promise.resolve();
    expect(restartBtn.disabled).toBe(true);
    controller.dispose();
  });

  it('在途自动重启在 dispose 后返回时不调度第二次定时器', async () => {
    vi.useFakeTimers();
    let finishStart: ((ok: boolean) => void) | undefined;
    const onStartSession = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finishStart = resolve;
        }),
    );
    const { host, controller, logs } = setup({ onStartSession });

    controller.handleCrash('worker died');
    await vi.advanceTimersByTimeAsync(800);
    expect(onStartSession).toHaveBeenCalledTimes(1);

    controller.dispose();
    finishStart?.(false);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(onStartSession).toHaveBeenCalledTimes(1);
    expect(logs.filter((line) => line === t.logAutoRestart)).toHaveLength(1);
    expect(role<HTMLButtonElement>(host, 'crash-restart').disabled).toBe(true);
  });

  it('在途自动重启在 reset 与 prepareManualRestart 后返回时不调度第二次定时器', async () => {
    vi.useFakeTimers();
    for (const cancel of ['reset', 'prepareManualRestart'] as const) {
      let finishStart: ((ok: boolean) => void) | undefined;
      const onStartSession = vi.fn(
        () =>
          new Promise<boolean>((resolve) => {
            finishStart = resolve;
          }),
      );
      const { controller, logs } = setup({ onStartSession });

      controller.handleCrash('worker died');
      await vi.advanceTimersByTimeAsync(800);
      expect(onStartSession).toHaveBeenCalledTimes(1);

      controller[cancel]();
      finishStart?.(false);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(onStartSession).toHaveBeenCalledTimes(1);
      expect(logs.filter((line) => line === t.logAutoRestart)).toHaveLength(1);
      controller.dispose();
    }
  });

  it('旧的手动重启与释放扩展库 finally 在新崩溃后不会误解锁按钮', async () => {
    vi.useFakeTimers();
    let finishRestart: ((ok: boolean) => void) | undefined;
    let finishRelease: (() => void) | undefined;
    const onStartSession = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finishRestart = resolve;
        }),
    );
    const onReleaseLibrariesAndRestart = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishRelease = resolve;
        }),
    );
    const { host, controller } = setup({ onStartSession, onReleaseLibrariesAndRestart });
    const restartBtn = role<HTMLButtonElement>(host, 'crash-restart');
    const releaseBtn = role<HTMLButtonElement>(host, 'crash-release-libs');

    restartBtn.click();
    expect(restartBtn.disabled).toBe(true);

    // 新崩溃推进代际；即使新崩溃自身把按钮保持为禁用，旧 finally 也不能解锁它
    controller.handleCrash('worker died');
    expect(restartBtn.disabled).toBe(true);
    finishRestart?.(false);
    await Promise.resolve();
    expect(restartBtn.disabled).toBe(true);

    // 释放扩展库在途时再次崩溃，旧 finally 不得解锁新崩溃的按钮
    releaseBtn.click();
    expect(releaseBtn.disabled).toBe(true);
    expect(restartBtn.disabled).toBe(true);
    vi.advanceTimersByTime(2_500);
    controller.handleCrash('RuntimeError: memory access out of bounds again');
    releaseBtn.disabled = true;
    restartBtn.disabled = true;

    finishRelease?.();
    await Promise.resolve();
    expect(releaseBtn.disabled).toBe(true);
    expect(restartBtn.disabled).toBe(true);
    controller.dispose();
  });

  it('dispose 后忽略 handleCrash、手动按钮点击以及延迟返回的剪贴板回调', async () => {
    vi.useFakeTimers();
    let resolveClipboard: (() => void) | undefined;
    const writeText = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveClipboard = resolve;
        }),
    );
    stubClipboard(writeText);
    const onReleaseLibrariesAndRestart = vi.fn(async () => {});
    const { host, controller, onCrashTeardown, onStartSession } = setup({
      onReleaseLibrariesAndRestart,
    });

    role<HTMLButtonElement>(host, 'crash-copy').click();
    controller.dispose();

    controller.handleCrash('worker died after dispose');
    role<HTMLButtonElement>(host, 'crash-restart').click();
    role<HTMLButtonElement>(host, 'crash-release-libs').click();
    resolveClipboard?.();
    await vi.advanceTimersByTimeAsync(2_000);

    expect(onCrashTeardown).not.toHaveBeenCalled();
    expect(onStartSession).not.toHaveBeenCalled();
    expect(onReleaseLibrariesAndRestart).not.toHaveBeenCalled();
    expect(role<HTMLButtonElement>(host, 'crash-copy').textContent).toBe('');
  });
});

describe('createCrashRecoveryController · 友好崩溃提示（栈溢出与线程池耗尽）', () => {
  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('调用栈溢出在中英文下展示可操作提示并保留原始错误供复制', async () => {
    const raw = 'Lean pthread failed: Uncaught RangeError: Maximum call stack size exceeded';
    for (const dict of [zh.playground, en.playground]) {
      vi.useFakeTimers();
      const writeText = vi.fn(async () => {});
      stubClipboard(writeText);
      const { host, controller, statuses, onStartSession } = setup({ t: dict });

      controller.handleCrash(raw);
      expect(statuses.at(-1)).toEqual({ text: dict.statusCrashStackOverflow, kind: 'error' });
      expect(role<HTMLElement>(host, 'crash').hidden).toBe(false);
      expect(role<HTMLElement>(host, 'crash-title').textContent).toBe(dict.crashStackOverflowTitle);
      expect(role<HTMLElement>(host, 'crash-detail').textContent).toBe(
        dict.crashStackOverflowDetail(raw),
      );
      expect(role<HTMLElement>(host, 'crash-detail').textContent).toContain('maxRecDepth');
      expect(role<HTMLElement>(host, 'crash-detail').textContent).toContain('simp');
      expect(role<HTMLElement>(host, 'crash-detail').textContent).toContain(raw);
      expect(role<HTMLButtonElement>(host, 'crash-restart').disabled).toBe(false);
      expect(controller.getLastCrashMessage()).toBe(raw);

      role<HTMLButtonElement>(host, 'crash-copy').click();
      await vi.advanceTimersByTimeAsync(0);
      expect(writeText).toHaveBeenCalledWith(raw);

      await vi.advanceTimersByTimeAsync(5_000);
      expect(onStartSession).not.toHaveBeenCalled();
      controller.dispose();
      vi.useRealTimers();
    }
  });

  it('pthread 线程池耗尽在中英文下走手动重启、展示引导文案并保留原始错误', async () => {
    const raw = 'Lean worker exhausted its pthread pool (8 workers)';
    for (const dict of [zh.playground, en.playground]) {
      vi.useFakeTimers();
      const writeText = vi.fn(async () => {});
      stubClipboard(writeText);
      const { host, controller, statuses, onStartSession } = setup({ t: dict });

      controller.handleCrash(raw);
      expect(statuses.at(-1)).toEqual({ text: dict.statusCrashPthreadPool, kind: 'error' });
      expect(role<HTMLElement>(host, 'crash').hidden).toBe(false);
      expect(role<HTMLElement>(host, 'crash-title').textContent).toBe(dict.crashPthreadPoolTitle);
      expect(role<HTMLElement>(host, 'crash-detail').textContent).toBe(
        dict.crashPthreadPoolDetail(raw),
      );
      expect(role<HTMLElement>(host, 'crash-detail').textContent).toContain(dict.restartLean);
      expect(role<HTMLElement>(host, 'crash-detail').textContent).toContain(raw);
      expect(role<HTMLButtonElement>(host, 'crash-restart').disabled).toBe(false);
      expect(controller.getLastCrashMessage()).toBe(raw);

      role<HTMLButtonElement>(host, 'crash-copy').click();
      await vi.advanceTimersByTimeAsync(0);
      expect(writeText).toHaveBeenCalledWith(raw);

      await vi.advanceTimersByTimeAsync(5_000);
      expect(onStartSession).not.toHaveBeenCalled();
      controller.dispose();
      vi.useRealTimers();
    }
  });
});
