import { afterEach, describe, expect, it, vi } from 'vitest';
import { zh } from '../../i18n/zh';
import { createCrashRecoveryController, isStaleChunkError } from './crash-recovery';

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

describe('createCrashRecoveryController', () => {
  const t = zh.playground;

  afterEach(() => {
    vi.useRealTimers();
  });

  it('首次运行时崩溃显示恢复横幅并在延时后自动重启成功', async () => {
    vi.useFakeTimers();
    const host = buildHost();
    const onCrashTeardown = vi.fn();
    const logs: string[] = [];
    const controller = createCrashRecoveryController({
      host,
      t,
      variant: 'full',
      getCode: () => 'example : True := trivial',
      log: (m) => logs.push(m),
      setStatus: () => {},
      setProgress: () => {},
      onCrashTeardown,
      onStartSession: async () => true,
      cancelAutoStart: () => {},
      showLoadFailure: () => {},
      hideLoadFailure: () => {},
    });

    controller.handleCrash('worker died');
    expect(controller.isRecoveryPending()).toBe(true);
    expect(controller.getLastCrashMessage()).toBe('worker died');
    expect(host.querySelector<HTMLElement>('[data-role="crash"]')!.hidden).toBe(false);
    expect(onCrashTeardown).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1500);
    controller.onStartSucceeded();
    expect(controller.isRecoveryPending()).toBe(false);
    expect(host.querySelector<HTMLElement>('[data-role="crash"]')!.hidden).toBe(true);
    controller.dispose();
  });

  it('同代码重复崩溃关闭自动重启，交由用户手动重启或点击重试', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const host = buildHost();
    const startMock = vi.fn(async () => false);
    const showLoadFailure = vi.fn();
    const controller = createCrashRecoveryController({
      host,
      t,
      variant: 'full',
      getCode: () => 'def loop := loop',
      log: () => {},
      setStatus: () => {},
      setProgress: () => {},
      onCrashTeardown: () => {},
      onStartSession: startMock,
      cancelAutoStart: () => {},
      showLoadFailure,
      hideLoadFailure: () => {},
    });

    // 启动失败走 loadFailure；若已在恢复态再失败则显示自动重启失败提示。
    controller.onStartFailed('network timeout', new Error('network timeout'));
    expect(showLoadFailure).toHaveBeenCalledWith('network timeout');

    controller.handleCrash('stack overflow');
    await vi.advanceTimersByTimeAsync(2500);
    // 同一份代码 60 秒内再次崩溃不再自动重启。
    controller.handleCrash('RuntimeError: memory access out of bounds');
    expect(controller.getLastCrashMessage()).toContain('RuntimeError');

    host.querySelector<HTMLButtonElement>('[data-role="retry-load"]')!.click();
    await Promise.resolve();
    expect(startMock).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('识别发版旧分片加载失败并提示刷新页面，点击刷新按钮触发 onReloadPage', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(
      isStaleChunkError(
        'TypeError: Failed to fetch dynamically imported module: https://site/assets/chunk-abc.js',
      ),
    ).toBe(true);
    expect(isStaleChunkError('TypeError: Importing a module script failed.')).toBe(true);
    expect(isStaleChunkError('ChunkLoadError: Loading chunk 42 failed.')).toBe(true);
    expect(isStaleChunkError('fetch HTTP 503')).toBe(false);

    const host = buildHost();
    const statuses: Array<{ text: string; kind: string }> = [];
    const showLoadFailure = vi.fn();
    const onReloadPage = vi.fn();
    const controller = createCrashRecoveryController({
      host,
      t,
      variant: 'full',
      getCode: () => 'example : True := trivial',
      log: () => {},
      setStatus: (text, kind) => statuses.push({ text, kind }),
      setProgress: () => {},
      onCrashTeardown: () => {},
      onStartSession: async () => false,
      showLoadFailure,
      hideLoadFailure: () => {},
      onReloadPage,
    });

    const msg = 'TypeError: Failed to fetch dynamically imported module: https://site/assets/a.js';
    controller.onStartFailed(msg, new TypeError(msg));
    expect(statuses.at(-1)).toEqual({ text: t.staleChunkTitle, kind: 'error' });
    expect(showLoadFailure).toHaveBeenCalledWith(msg);

    host.querySelector<HTMLButtonElement>('[data-role="reload-page"]')!.click();
    expect(onReloadPage).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('热启动快速自动恢复（<2s）后再次遇到栈溢出崩溃时立即展示可手动重启提示', async () => {
    vi.useFakeTimers();
    const host = buildHost();
    let code = 'example : True := trivial';
    const controller = createCrashRecoveryController({
      host,
      t,
      variant: 'full',
      getCode: () => code,
      log: () => {},
      setStatus: () => {},
      setProgress: () => {},
      onCrashTeardown: () => {},
      onStartSession: async () => true,
      cancelAutoStart: () => {},
      showLoadFailure: () => {},
      hideLoadFailure: () => {},
    });

    controller.handleCrash('Lean worker exited unexpectedly (code 1)');
    // 800ms 退避定时器 + 400ms 热启动完成（总计 < 2000ms 去重窗口）。
    await vi.advanceTimersByTimeAsync(1200);
    controller.onStartSucceeded();
    expect(host.querySelector<HTMLElement>('[data-role="crash"]')!.hidden).toBe(true);

    // 紧接着新会话立即触发栈溢出崩溃，不能被 2s 去重吞掉。
    code = 'def loop := loop';
    controller.handleCrash(
      'Lean pthread failed: Uncaught RangeError: Maximum call stack size exceeded',
    );
    const crashEl = host.querySelector<HTMLElement>('[data-role="crash"]')!;
    const restartBtn = host.querySelector<HTMLButtonElement>('[data-role="crash-restart"]')!;
    expect(crashEl.hidden).toBe(false);
    expect(restartBtn.disabled).toBe(false);
    expect(controller.getLastCrashMessage()).toContain('Maximum call stack size exceeded');
    controller.dispose();
  });

  it('内存硬限横幅展示「释放扩展库并重启」按钮并在点击后触发释放重启', async () => {
    const host = buildHost();
    const onReleaseLibrariesAndRestart = vi.fn(async () => {});
    const controller = createCrashRecoveryController({
      host,
      t,
      variant: 'full',
      getCode: () => 'import Mathlib.Data.Set.Defs',
      log: () => {},
      setStatus: () => {},
      setProgress: () => {},
      onCrashTeardown: () => {},
      onStartSession: async () => true,
      cancelAutoStart: () => {},
      showLoadFailure: () => {},
      hideLoadFailure: () => {},
      onReleaseLibrariesAndRestart,
    });

    controller.showMemoryLimitBanner(t.memoryLimitTitle, '7500 / 8192 MB', true);
    const crashEl = host.querySelector<HTMLElement>('[data-role="crash"]')!;
    const releaseBtn = host.querySelector<HTMLButtonElement>('[data-role="crash-release-libs"]')!;
    expect(crashEl.hidden).toBe(false);
    expect(releaseBtn.hidden).toBe(false);

    releaseBtn.click();
    await Promise.resolve();
    expect(onReleaseLibrariesAndRestart).toHaveBeenCalledTimes(1);
    expect(crashEl.hidden).toBe(true);
    controller.dispose();
  });
});
