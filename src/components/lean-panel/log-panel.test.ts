import { afterEach, describe, expect, it, vi } from 'vitest';
import { messagesFor } from '../../i18n';
import { renderLeanMarkup } from '../lean-markup';
import { createLogPanelController } from './log-panel';

const createHost = (variant: 'full' | 'compact' = 'full', locale: 'en' | 'zh' = 'en') => {
  const host = document.createElement('div');
  host.innerHTML = renderLeanMarkup(locale, variant, messagesFor(locale).playground);
  return host;
};

describe('createLogPanelController', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('disables copy and clear buttons when empty and enables them after appending logs', () => {
    const t = messagesFor('en').playground;
    const host = createHost('full', 'en');
    const onAppend = vi.fn();
    const controller = createLogPanelController({ host, t, onAppend });

    const copyBtn = host.querySelector<HTMLButtonElement>('[data-role="log-copy"]')!;
    const clearBtn = host.querySelector<HTMLButtonElement>('[data-role="log-clear"]')!;
    const logEl = host.querySelector<HTMLPreElement>('[data-role="log"]')!;

    expect(copyBtn.disabled).toBe(true);
    expect(clearBtn.disabled).toBe(true);

    controller.append('Runtime assets ready');
    expect(onAppend).toHaveBeenCalledWith('Runtime assets ready');
    expect(logEl.textContent).toContain('Runtime assets ready');
    expect(copyBtn.disabled).toBe(false);
    expect(clearBtn.disabled).toBe(false);

    controller.dispose();
  });

  it('copies current log text to clipboard and shows temporary confirmation state', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const t = messagesFor('zh').playground;
    const host = createHost('full', 'zh');
    const controller = createLogPanelController({ host, t });

    const copyBtn = host.querySelector<HTMLButtonElement>('[data-role="log-copy"]')!;
    const logEl = host.querySelector<HTMLPreElement>('[data-role="log"]')!;

    controller.append('first line');
    controller.append('second line');

    const ok = await controller.copy();
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(logEl.textContent);
    expect(copyBtn.textContent).toBe(t.logCopied);
    expect(copyBtn.getAttribute('aria-label')).toBe(t.logCopied);

    vi.advanceTimersByTime(1600);
    expect(copyBtn.textContent).toBe(t.logCopy);
    expect(copyBtn.getAttribute('aria-label')).toBe(t.logCopy);

    controller.dispose();
  });

  it('handles missing or rejected navigator.clipboard without throwing', async () => {
    const t = messagesFor('en').playground;
    const host = createHost('full', 'en');
    const controller = createLogPanelController({ host, t });
    const copyBtn = host.querySelector<HTMLButtonElement>('[data-role="log-copy"]')!;

    controller.append('line');

    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
    await expect(controller.copy()).resolves.toBe(false);
    expect(copyBtn.textContent).toBe(t.logCopy);

    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });
    await expect(controller.copy()).resolves.toBe(false);
    expect(copyBtn.textContent).toBe(t.logCopy);

    controller.dispose();
  });

  it('clears displayed log lines cleanly and resets confirmation state and button disabled state', async () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });

    const t = messagesFor('en').playground;
    const host = createHost('compact', 'en');
    const controller = createLogPanelController({ host, t });

    const copyBtn = host.querySelector<HTMLButtonElement>('[data-role="log-copy"]')!;
    const clearBtn = host.querySelector<HTMLButtonElement>('[data-role="log-clear"]')!;
    const logEl = host.querySelector<HTMLPreElement>('[data-role="log"]')!;

    controller.append('hello');
    await controller.copy();
    expect(copyBtn.textContent).toBe(t.logCopied);

    clearBtn.click();
    expect(logEl.textContent).toBe('');
    expect(copyBtn.textContent).toBe(t.logCopy);
    expect(copyBtn.disabled).toBe(true);
    expect(clearBtn.disabled).toBe(true);

    controller.dispose();
  });

  it('removes listeners and stops appending after dispose', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const t = messagesFor('en').playground;
    const host = createHost('full', 'en');
    const controller = createLogPanelController({ host, t });

    const copyBtn = host.querySelector<HTMLButtonElement>('[data-role="log-copy"]')!;
    const clearBtn = host.querySelector<HTMLButtonElement>('[data-role="log-clear"]')!;
    const logEl = host.querySelector<HTMLPreElement>('[data-role="log"]')!;

    controller.append('keep');
    controller.dispose();

    controller.append('ignored');
    expect(logEl.textContent).not.toContain('ignored');

    copyBtn.click();
    clearBtn.click();
    await Promise.resolve();
    expect(writeText).not.toHaveBeenCalled();
    expect(logEl.textContent).toContain('keep');
  });
});
