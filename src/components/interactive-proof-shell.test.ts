import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LeanPanel } from './lean-panel';

const createLeanPanelMock = vi.fn();

vi.mock('./lean-panel', () => ({
  createLeanPanel: (...args: unknown[]) => createLeanPanelMock(...args),
}));

import {
  bindClipboardButton,
  bindProofShortcuts,
  bindSfxToggle,
  createInteractiveProofShell,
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
