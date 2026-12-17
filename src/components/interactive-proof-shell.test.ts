import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LeanPanel } from './lean-panel';

const createLeanPanelMock = vi.fn();
const posterMock = vi.hoisted(() => ({
  renderVictoryPosterDataUrl: vi.fn((...args: unknown[]) => {
    void args;
    return 'data:image/png;base64,MOCK' as string | null;
  }),
}));

vi.mock('./lean-panel', () => ({
  createLeanPanel: (...args: unknown[]) => createLeanPanelMock(...args),
}));
vi.mock('../challenges/challenge-poster', () => ({
  renderVictoryPosterDataUrl: (...args: unknown[]) =>
    posterMock.renderVictoryPosterDataUrl(...args),
}));

import {
  bindClipboardButton,
  bindProofShortcuts,
  bindSfxToggle,
  bindVictoryPoster,
  celebrateVictory,
  createInteractiveProofShell,
  scheduleAfterPageLoad,
  setStatusFeedback,
  shouldAutoStartPanel,
} from './interactive-proof-shell';

const makeStubPanel = (): LeanPanel => ({
  getCode: vi.fn(() => 'example : True := trivial'),
  setCode: vi.fn(),
  insert: vi.fn(),
  focus: vi.fn(),
  isReady: vi.fn(() => false),
  start: vi.fn(async () => true),
  whenReady: vi.fn(async () => true),
  restart: vi.fn(async () => true),
  run: vi.fn(async () => []),
  getProgress: vi.fn(() => ({ label: 'ready', kind: 'ready' as const, ratio: 1 })),
  dispose: vi.fn(),
});

describe('InteractiveProofShell', () => {
  beforeEach(() => {
    createLeanPanelMock.mockReset();
    localStorage.clear();
  });

  it('在异步加载前捕获早点 start 按钮并在挂载时透传 startImmediately=true', async () => {
    const stub = makeStubPanel();
    createLeanPanelMock.mockReturnValue(stub);

    const host = document.createElement('div');
    host.innerHTML = `<button data-role="start">Start</button><span data-role="status"></span>`;

    const shell = createInteractiveProofShell({
      host,
      locale: 'zh',
      panelOptions: { variant: 'full', code: 'init', autoStart: false },
    });

    const startBtn = host.querySelector<HTMLButtonElement>('[data-role="start"]')!;
    const statusEl = host.querySelector<HTMLElement>('[data-role="status"]')!;
    expect(statusEl.dataset.state).toBe('idle');

    startBtn.click();
    expect(startBtn.disabled).toBe(true);
    expect(statusEl.dataset.state).toBe('loading');

    const panel = await shell.mount();
    expect(panel).toBe(stub);
    expect(startBtn.disabled).toBe(false);
    expect(createLeanPanelMock).toHaveBeenCalledWith(
      host,
      expect.objectContaining({ locale: 'zh', startImmediately: true }),
    );
  });

  it('run(code, { autoStartIfNeeded: true }) 在未就绪时自动先 start 再 run', async () => {
    const stub = makeStubPanel();
    createLeanPanelMock.mockReturnValue(stub);

    const shell = createInteractiveProofShell({
      host: document.createElement('div'),
      locale: 'en',
      panelOptions: { variant: 'compact', code: '', autoStart: false },
    });

    await shell.run('#eval 1', { autoStartIfNeeded: true });
    expect(stub.start).toHaveBeenCalledTimes(1);
    expect(stub.run).toHaveBeenCalledWith('#eval 1');
  });

  it('start / restart / whenReady 在面板尚未挂载时先自动挂载再转发，不会静默返回 false', async () => {
    const stub = makeStubPanel();
    createLeanPanelMock.mockReturnValue(stub);

    const shell = createInteractiveProofShell({
      host: document.createElement('div'),
      locale: 'en',
      panelOptions: { variant: 'compact', code: '', autoStart: false },
    });

    await expect(shell.start()).resolves.toBe(true);
    await expect(shell.whenReady()).resolves.toBe(true);
    await expect(shell.restart()).resolves.toBe(true);
    expect(stub.start).toHaveBeenCalledTimes(1);
    expect(stub.whenReady).toHaveBeenCalledTimes(1);
    expect(stub.restart).toHaveBeenCalledTimes(1);
  });

  it('bindSfxToggle 同步 localStorage、文案与 aria-pressed', () => {
    const btn = document.createElement('button');
    const sfx = bindSfxToggle(
      btn,
      { on: 'SFX ON', off: 'SFX OFF' },
      { setAriaPressed: true, playClickOnEnable: false },
    );
    expect(sfx.isEnabled()).toBe(true);
    expect(btn.textContent).toBe('SFX ON');
    expect(btn.getAttribute('aria-pressed')).toBe('true');

    btn.click();
    expect(sfx.isEnabled()).toBe(false);
    expect(btn.textContent).toBe('SFX OFF');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
  });

  it('bindClipboardButton 写入剪贴板并在失败时反馈错误态', async () => {
    const btn = document.createElement('button');
    const status = document.createElement('span');
    status.hidden = true;

    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    bindClipboardButton(btn, status, () => 'hello', { done: 'Copied', failed: 'Failed' });
    btn.click();
    await vi.waitFor(() => expect(status.textContent).toBe('Copied'));
    expect(writeText).toHaveBeenCalledWith('hello');
    expect(status.hidden).toBe(false);

    writeText.mockRejectedValueOnce(new Error('denied'));
    btn.click();
    await vi.waitFor(() => expect(status.textContent).toBe('Failed'));
  });

  it('bindProofShortcuts 正确分发 Ctrl+Enter / Ctrl+Z / Alt+ArrowLeft 且不干扰输入框撤销', () => {
    const root = document.createElement('div');
    const input = document.createElement('input');
    root.append(input);

    const onRun = vi.fn();
    const onUndo = vi.fn(() => true);
    const onBack = vi.fn();
    bindProofShortcuts(root, { onRun, onUndo, onBack });

    root.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }),
    );
    expect(onRun).toHaveBeenCalledTimes(1);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    expect(onUndo).not.toHaveBeenCalled();

    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    expect(onUndo).toHaveBeenCalledTimes(1);

    root.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true }),
    );
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('scheduleAfterPageLoad', () => {
  it('文档未完成加载时等待 load 事件后再以宏任务执行，避免阻塞 loadEventEnd', () => {
    vi.useFakeTimers();
    try {
      const listeners = new Map<string, EventListener>();
      const fakeWindow = {
        addEventListener: vi.fn((type: string, fn: EventListener) => {
          listeners.set(type, fn);
        }),
        removeEventListener: vi.fn((type: string) => {
          listeners.delete(type);
        }),
        setTimeout: window.setTimeout.bind(window),
        clearTimeout: window.clearTimeout.bind(window),
      } as unknown as Window;

      const task = vi.fn();
      const cancel = scheduleAfterPageLoad(task, {
        document: { readyState: 'interactive' },
        window: fakeWindow,
      });

      vi.runAllTimers();
      expect(task).not.toHaveBeenCalled();

      listeners.get('load')?.(new Event('load'));
      expect(task).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(task).toHaveBeenCalledTimes(1);
      cancel();
    } finally {
      vi.useRealTimers();
    }
  });

  it('文档已 complete 时在宏任务中执行，并支持取消', () => {
    vi.useFakeTimers();
    try {
      const task1 = vi.fn();
      scheduleAfterPageLoad(task1, {
        document: { readyState: 'complete' },
        window,
      });
      expect(task1).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(task1).toHaveBeenCalledTimes(1);

      const task2 = vi.fn();
      const cancel = scheduleAfterPageLoad(task2, {
        document: { readyState: 'complete' },
        window,
      });
      cancel();
      vi.runAllTimers();
      expect(task2).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('默认作用域使用全局 document/window，取消后触发的 load 与已排队定时器均被忽略', () => {
    vi.useFakeTimers();
    try {
      const task = vi.fn();
      scheduleAfterPageLoad(task);
      vi.runAllTimers();
      expect(task).toHaveBeenCalledTimes(1);

      const listeners = new Map<string, EventListener>();
      const fakeWindow = {
        addEventListener: vi.fn((type: string, fn: EventListener) => {
          listeners.set(type, fn);
        }),
        removeEventListener: vi.fn((type: string) => {
          listeners.delete(type);
        }),
        setTimeout: window.setTimeout.bind(window),
        clearTimeout: window.clearTimeout.bind(window),
      } as unknown as Window;
      const cancelled = vi.fn();
      const cancel = scheduleAfterPageLoad(cancelled, {
        document: { readyState: 'loading' },
        window: fakeWindow,
      });
      cancel();
      listeners.get('load')?.(new Event('load'));
      vi.runAllTimers();
      expect(cancelled).not.toHaveBeenCalled();

      const queued = vi.fn();
      const listeners2 = new Map<string, EventListener>();
      const fakeWindow2 = {
        ...fakeWindow,
        addEventListener: vi.fn((type: string, fn: EventListener) => {
          listeners2.set(type, fn);
        }),
      } as unknown as Window;
      const cancel2 = scheduleAfterPageLoad(queued, {
        document: { readyState: 'loading' },
        window: fakeWindow2,
      });
      listeners2.get('load')?.(new Event('load'));
      cancel2();
      vi.runAllTimers();
      expect(queued).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('InteractiveProofShell 降级与辅助绑定', () => {
  beforeEach(() => {
    createLeanPanelMock.mockReset();
    posterMock.renderVictoryPosterDataUrl.mockReturnValue('data:image/png;base64,MOCK');
    localStorage.clear();
  });

  it('shouldAutoStart 尊重省流模式与全局自动启动偏好', () => {
    const originalConnection = Object.getOwnPropertyDescriptor(navigator, 'connection');
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true },
    });
    expect(shouldAutoStartPanel()).toBe(false);
    expect(shouldAutoStartPanel({ respectUserPreference: true })).toBe(false);
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: false },
    });
    localStorage.setItem('lean:auto-start', 'false');
    expect(shouldAutoStartPanel({ respectUserPreference: true })).toBe(false);
    localStorage.setItem('lean:auto-start', 'true');
    expect(shouldAutoStartPanel({ respectUserPreference: true })).toBe(
      shouldAutoStartPanel({ respectUserPreference: false }),
    );
    if (originalConnection) {
      Object.defineProperty(navigator, 'connection', originalConnection);
    } else {
      delete (navigator as { connection?: unknown }).connection;
    }
  });

  it('面板未挂载前提供默认代码与进度，挂载后转发 all 方法且 run 自动启动未就绪面板', async () => {
    const stub = makeStubPanel();
    createLeanPanelMock.mockReturnValue(stub);
    const onReady = vi.fn();
    const host = document.createElement('div');
    const shell = createInteractiveProofShell({
      host,
      locale: 'zh',
      panelOptions: { variant: 'compact', code: 'init-code', autoStart: false },
      onReady,
    });

    expect(shell.getPanel()).toBeNull();
    expect(shell.getCode()).toBe('init-code');
    expect(shell.isReady()).toBe(false);
    expect(shell.getProgress()).toMatchObject({ kind: 'loading', ratio: null });
    expect(() => shell.setCode('pre')).not.toThrow();
    expect(() => shell.setCode('pre', { focus: true })).not.toThrow();
    expect(() => shell.insert('x')).not.toThrow();

    const panel = await shell.mount();
    expect(panel).toBe(stub);
    expect(onReady).toHaveBeenCalledWith(stub);
    expect(shell.getPanel()).toBe(stub);
    expect(shell.getCode()).toBe('example : True := trivial');
    expect(shell.isReady()).toBe(false);
    expect(shell.getProgress()).toEqual({ label: 'ready', kind: 'ready', ratio: 1 });

    shell.setCode('next');
    shell.setCode('next', { focus: true });
    shell.insert('abc');
    expect(stub.setCode).toHaveBeenCalledWith('next');
    expect(stub.setCode).toHaveBeenCalledWith('next', { focus: true });
    expect(stub.insert).toHaveBeenCalledWith('abc');

    vi.mocked(stub.isReady).mockReturnValue(false);
    await shell.run('code', { autoStartIfNeeded: true });
    expect(stub.start).toHaveBeenCalledTimes(1);
    vi.mocked(stub.isReady).mockReturnValue(true);
    await shell.run('code2', { autoStartIfNeeded: true });
    expect(stub.run).toHaveBeenLastCalledWith('code2');
    await shell.start();
    await shell.restart();
    await shell.whenReady();
    expect(stub.start).toHaveBeenCalled();
    expect(stub.restart).toHaveBeenCalled();
    expect(stub.whenReady).toHaveBeenCalled();
  });

  it('挂载失败时展示可重试错误卡片并允许重试；无 onLoadRetry 时原样抛错', async () => {
    const onLoadRetry = vi.fn();
    const host = document.createElement('div');
    host.innerHTML = `<span data-role="status" data-state="ready"></span><div data-role="editor-loading"></div>`;
    createLeanPanelMock.mockImplementationOnce(() => {
      throw new Error('chunk fail');
    });
    const shell = createInteractiveProofShell({
      host,
      locale: 'en',
      panelOptions: { variant: 'compact', code: '', autoStart: false },
      onLoadRetry,
    });
    expect(await shell.ensureMounted()).toBeNull();
    expect(host.querySelector('[data-role="status"]')?.getAttribute('data-state')).toBe('error');
    const retry = host.querySelector<HTMLButtonElement>('[data-role="retry-editor"]')!;
    retry.click();
    expect(onLoadRetry).toHaveBeenCalledTimes(1);
    await expect(shell.start()).resolves.toBe(false);
    await expect(shell.restart()).resolves.toBe(false);
    await expect(shell.whenReady()).resolves.toBe(false);
    await expect(shell.run('x')).rejects.toThrow('Lean editor panel failed to mount.');

    createLeanPanelMock.mockImplementationOnce(() => {
      throw new Error('no retry');
    });
    const noRetry = createInteractiveProofShell({
      host: document.createElement('div'),
      locale: 'zh',
      panelOptions: { variant: 'compact', code: '', autoStart: false },
    });
    await expect(noRetry.ensureMounted()).rejects.toThrow('no retry');
    const stub = makeStubPanel();
    createLeanPanelMock.mockReturnValue(stub);
    await expect(noRetry.ensureMounted()).resolves.toBe(stub);
  });

  it('仅在存在状态节点或启动按钮时初始化加载态，并处理早启动缺失分支', async () => {
    const stub = makeStubPanel();
    createLeanPanelMock.mockReturnValue(stub);
    const host = document.createElement('div');
    host.innerHTML = `<span data-role="status" data-state="loading"></span>`;
    const shell = createInteractiveProofShell({
      host,
      locale: 'zh',
      panelOptions: { variant: 'compact', code: '', autoStart: false, startImmediately: true },
    });
    await shell.mount();
    expect(createLeanPanelMock).toHaveBeenCalledWith(
      host,
      expect.objectContaining({ startImmediately: true }),
    );
    expect(host.querySelector('[data-role="status"]')?.textContent).toBe('');

    const startOnly = document.createElement('div');
    startOnly.innerHTML = `<button data-role="start"></button>`;
    const shell2 = createInteractiveProofShell({
      host: startOnly,
      locale: 'zh',
      panelOptions: { variant: 'compact', code: '', autoStart: false },
    });
    startOnly.querySelector<HTMLButtonElement>('[data-role="start"]')!.click();
    await shell2.mount();
    expect(startOnly.querySelector<HTMLButtonElement>('[data-role="start"]')!.disabled).toBe(false);
  });

  it('音效开关、状态条、剪贴板与胜利海报在缺节点与异常时安全降级', async () => {
    const nullSfx = bindSfxToggle(null, { on: 'ON', off: 'OFF' });
    expect(nullSfx.isEnabled()).toBeTypeOf('boolean');

    const btn = document.createElement('button');
    bindSfxToggle(btn, { on: 'ON', off: 'OFF' }, { playClickOnEnable: true });
    btn.click();
    expect(btn.getAttribute('aria-pressed')).toBeNull();

    setStatusFeedback(null, 'x', true);
    const status = document.createElement('span');
    setStatusFeedback(status, 'ok', true);
    expect(status.className).toContain('text-ok');
    setStatusFeedback(status, 'err', false);
    expect(status.className).toContain('text-err');

    expect(() =>
      bindClipboardButton(null, status, () => 'x', { done: 'done', failed: 'failed' }),
    ).not.toThrow();
    const copyBtn = document.createElement('button');
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    bindClipboardButton(copyBtn, status, () => 'x', { done: 'done', failed: 'failed' });
    copyBtn.click();
    await vi.waitFor(() => expect(status.textContent).toBe('failed'));
    expect(() =>
      bindClipboardButton(copyBtn, null, () => 'x', { done: 'done', failed: 'failed' }),
    ).not.toThrow();

    expect(() =>
      bindVictoryPoster({
        button: null,
        image: null,
        downloadLink: null,
        buildInput: () => ({
          locale: 'zh',
          mode: 'classic',
          title: 't',
          rank: 'S',
          badgesText: '',
          tiersText: '',
          bestChars: 1,
          elapsedLabel: '1s',
          nickname: 'n',
          siteUrl: 'https://example.test',
        }),
      }),
    ).not.toThrow();

    posterMock.renderVictoryPosterDataUrl.mockReturnValueOnce(null);
    const posterBtn = document.createElement('button');
    const posterStatus = document.createElement('span');
    const playClick = vi.fn();
    bindVictoryPoster({
      button: posterBtn,
      image: null,
      downloadLink: null,
      statusEl: posterStatus,
      playClick,
      labels: { generated: 'gen', unavailable: 'unavailable' },
      buildInput: () => ({
        locale: 'zh',
        mode: 'classic',
        title: 't',
        rank: 'S',
        badgesText: '',
        tiersText: '',
        bestChars: 1,
        elapsedLabel: '1s',
        nickname: 'n',
        siteUrl: 'https://example.test',
      }),
    });
    posterBtn.click();
    expect(playClick).toHaveBeenCalled();
    expect(posterStatus.textContent).toBe('unavailable');

    const image = document.createElement('img');
    const preview = document.createElement('div');
    const link = document.createElement('a');
    bindVictoryPoster({
      button: posterBtn,
      image,
      previewEl: preview,
      downloadLink: link,
      statusEl: posterStatus,
      downloadName: 'poster.png',
      labels: { generated: 'gen', unavailable: 'unavailable' },
      buildInput: () => ({
        locale: 'en',
        mode: 'classic',
        title: 't',
        rank: 'S',
        badgesText: '',
        tiersText: '',
        bestChars: 1,
        elapsedLabel: '1s',
        nickname: 'n',
        siteUrl: 'https://example.test',
      }),
    });
    posterBtn.click();
    expect(image.hidden).toBe(false);
    expect(preview.hidden).toBe(false);
    expect(link.download).toBe('poster.png');
    expect(link.hidden).toBe(false);
    expect(posterStatus.textContent).toBe('gen');

    // 不带 labels 与可选节点时仍不抛错
    bindVictoryPoster({
      button: posterBtn,
      image: null,
      downloadLink: null,
      buildInput: () => ({
        locale: 'en',
        mode: 'classic',
        title: 't',
        rank: 'S',
        badgesText: '',
        tiersText: '',
        bestChars: 1,
        elapsedLabel: '1s',
        nickname: 'n',
        siteUrl: 'https://example.test',
      }),
    });
    posterMock.renderVictoryPosterDataUrl.mockReturnValueOnce(null);
    expect(() => posterBtn.click()).not.toThrow();
    expect(() => celebrateVictory(document.createElement('div'))).not.toThrow();
  });

  it('CJK IME 组合输入期间忽略证明快捷键', () => {
    const root = document.createElement('div');
    const onRun = vi.fn();
    const onBack = vi.fn();
    bindProofShortcuts(root, { onRun, onBack });

    const composingEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(composingEnter, 'keyCode', { value: 229 });
    root.dispatchEvent(composingEnter);
    expect(onRun).not.toHaveBeenCalled();

    const composingBack = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(composingBack, 'isComposing', { value: true });
    root.dispatchEvent(composingBack);
    expect(onBack).not.toHaveBeenCalled();

    root.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Process',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(onRun).not.toHaveBeenCalled();
  });

  it('快捷键缺少处理器或撤销返回 false 时不拦截默认行为，并跳过表单控件内撤销', () => {
    const root = document.createElement('div');
    const textarea = document.createElement('textarea');
    root.append(textarea);
    bindProofShortcuts(root, {});
    const altEvent = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      altKey: true,
      cancelable: true,
      bubbles: true,
    });
    root.dispatchEvent(altEvent);
    expect(altEvent.defaultPrevented).toBe(false);
    const plain = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
    root.dispatchEvent(plain);
    const ctrlEnter = new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true });
    root.dispatchEvent(ctrlEnter);
    const ctrlZ = new KeyboardEvent('keydown', {
      key: 'z',
      ctrlKey: true,
      cancelable: true,
      bubbles: true,
    });
    textarea.dispatchEvent(ctrlZ);
    expect(ctrlZ.defaultPrevented).toBe(false);
    const undoFalse = vi.fn(() => false);
    bindProofShortcuts(root, { onUndo: undoFalse });
    const zEvent = new KeyboardEvent('keydown', {
      key: 'z',
      metaKey: true,
      cancelable: true,
      bubbles: true,
    });
    root.dispatchEvent(zEvent);
    expect(undoFalse).toHaveBeenCalled();
    expect(zEvent.defaultPrevented).toBe(false);
  });
});
