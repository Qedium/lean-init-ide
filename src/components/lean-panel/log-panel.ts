/**
 * LOG 面板控制器：
 * 管理运行日志追加、复制全部日志（含短暂确认态与剪贴板不可用降级）及清空显示。
 */
import type { CoreMessages } from '../../i18n/core';

export type LogPanelController = {
  readonly append: (message: string) => void;
  readonly copy: () => Promise<boolean>;
  readonly clear: () => void;
  readonly dispose: () => void;
};

export type LogPanelOptions = {
  host: HTMLElement;
  t: Pick<CoreMessages['playground'], 'logCopy' | 'logCopied' | 'logClear'>;
  onAppend?: (message: string) => void;
  copyResetMs?: number;
};

export const createLogPanelController = (options: LogPanelOptions): LogPanelController => {
  const { host, t, onAppend, copyResetMs = 1600 } = options;
  const logEl = host.querySelector<HTMLPreElement>('[data-role="log"]');
  const copyBtn = host.querySelector<HTMLButtonElement>('[data-role="log-copy"]');
  const clearBtn = host.querySelector<HTMLButtonElement>('[data-role="log-clear"]');

  let disposed = false;
  let copyResetTimer: number | undefined;

  const resetCopyLabel = () => {
    window.clearTimeout(copyResetTimer);
    copyResetTimer = undefined;
    if (copyBtn) {
      copyBtn.textContent = t.logCopy;
      copyBtn.setAttribute('aria-label', t.logCopy);
    }
  };

  const syncButtons = () => {
    const empty = (logEl?.textContent ?? '').length === 0;
    if (copyBtn) copyBtn.disabled = empty;
    if (clearBtn) clearBtn.disabled = empty;
  };

  const append = (message: string) => {
    if (disposed) return;
    onAppend?.(message);
    if (!logEl) return;
    logEl.textContent += `[${new Date().toLocaleTimeString()}] ${message}\n`;
    logEl.scrollTop = logEl.scrollHeight;
    syncButtons();
  };

  const clear = () => {
    if (disposed) return;
    resetCopyLabel();
    if (logEl) {
      logEl.textContent = '';
      logEl.scrollTop = 0;
    }
    syncButtons();
  };

  const copy = async (): Promise<boolean> => {
    if (disposed) return false;
    const text = logEl?.textContent ?? '';
    if (!text) return false;
    const clipboard = navigator.clipboard;
    if (!clipboard || typeof clipboard.writeText !== 'function') return false;
    try {
      await clipboard.writeText(text);
    } catch {
      return false;
    }
    if (disposed) return false;
    if (copyBtn) {
      copyBtn.textContent = t.logCopied;
      copyBtn.setAttribute('aria-label', t.logCopied);
      window.clearTimeout(copyResetTimer);
      copyResetTimer = window.setTimeout(() => {
        copyResetTimer = undefined;
        if (disposed) return;
        copyBtn.textContent = t.logCopy;
        copyBtn.setAttribute('aria-label', t.logCopy);
      }, copyResetMs);
    }
    return true;
  };

  const onCopyClick = () => {
    void copy();
  };
  const onClearClick = () => {
    clear();
  };

  copyBtn?.addEventListener('click', onCopyClick);
  clearBtn?.addEventListener('click', onClearClick);
  syncButtons();

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    window.clearTimeout(copyResetTimer);
    copyResetTimer = undefined;
    copyBtn?.removeEventListener('click', onCopyClick);
    clearBtn?.removeEventListener('click', onClearClick);
  };

  return { append, copy, clear, dispose };
};
