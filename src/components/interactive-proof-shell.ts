/**
 * 交互式证明视图公共底座（InteractiveProofShell）：
 * 收敛 lesson / challenge / game 三个证明视图共享的底层能力：
 * 1. 按需懒加载 Monaco + Lean LSP（含首屏早期「启动」点击防吞与加载失败降级重试）；
 * 2. 设备内存/省流档位与全局偏好下的 autoStart 守门；
 * 3. 音效开关、通关彩带与音效庆祝、剪贴板状态回显、胜利海报渲染与快捷键分发。
 */
import {
  getSfxEnabled,
  launchConfettiBurst,
  playArcadeSound,
  setSfxEnabled,
} from '../challenges/challenge-fx';
import {
  renderVictoryPosterDataUrl,
  type VictoryPosterInput,
} from '../challenges/challenge-poster';
import { currentMemoryTier, shouldAutoStart } from '../site/device';
import { coreMessagesFor, type CoreMessages, type Locale } from '../i18n/core';
import { getAutoStart } from '../site/settings';
import { showEditorLoadFailure } from './lean-markup';
import type { VerificationVerdict } from '../lean/verification-oracle';
import type { LeanPanel, LeanPanelOptions, LeanPanelProgress, LspDiagnostic } from './lean-panel';

export type ProofShellAutoStartPolicy = {
  /** 是否同时遵循全局设置里的「自动启动」开关（挑战页为 true，课程页为 false）。 */
  respectUserPreference?: boolean;
};

/** 统一判定当前设备与网络条件是否允许自动下载并启动 Lean 运行时。 */
export const shouldAutoStartPanel = (policy: ProofShellAutoStartPolicy = {}): boolean => {
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  const deviceAllowed = shouldAutoStart(currentMemoryTier(), saveData === true);
  return policy.respectUserPreference ? getAutoStart() && deviceAllowed : deviceAllowed;
};

type PageLoadScope = {
  readonly document?: Pick<Document, 'readyState'>;
  readonly window?: Pick<
    Window,
    'addEventListener' | 'removeEventListener' | 'setTimeout' | 'clearTimeout'
  >;
};

/**
 * 将非关键后台预挂载推迟到 `window.onload` 之后再执行，避免动态加载 3.5MB Monaco
 * 与注册 Service Worker 阻塞首屏 `loadEventEnd`（尤其是 MobileSafari/WebKit）。
 */
export const scheduleAfterPageLoad = (
  task: () => void,
  scope: PageLoadScope = {},
): (() => void) => {
  const doc = scope.document ?? (typeof document === 'undefined' ? undefined : document);
  const win = scope.window ?? (typeof window === 'undefined' ? undefined : window);
  if (!win) {
    task();
    return () => {};
  }

  let disposed = false;
  let timerId: number | undefined;
  const enqueue = () => {
    if (disposed) return;
    timerId = win.setTimeout(() => {
      timerId = undefined;
      if (!disposed) task();
    }, 0);
  };

  if (!doc || doc.readyState === 'complete') {
    enqueue();
    return () => {
      disposed = true;
      if (timerId !== undefined) win.clearTimeout(timerId);
    };
  }

  const onLoad = () => enqueue();
  win.addEventListener('load', onLoad, { once: true });
  return () => {
    disposed = true;
    win.removeEventListener('load', onLoad);
    if (timerId !== undefined) win.clearTimeout(timerId);
  };
};

export type InteractiveProofShellOptions = {
  host: HTMLElement;
  locale: Locale;
  /** 传给 createLeanPanel 的静态配置；startImmediately 会与早期点击态合并。 */
  panelOptions: Omit<LeanPanelOptions, 'locale'>;
  /** 加载 Monaco 主包失败时展示给用户的文案覆盖（默认取当前语言 playground 文案）。 */
  failureMessages?: CoreMessages['playground'];
  /** 加载失败卡片点击「重试」时调用，由调用方负责恢复占位 markup 并重新挂载。 */
  onLoadRetry?: () => void;
  /** 面板装配完成后触发的回调。 */
  onReady?: (panel: LeanPanel) => void;
};

export type InteractiveProofShell = {
  /** 获取已装配好的 LeanPanel；尚未加载完成时返回 null。 */
  getPanel: () => LeanPanel | null;
  /** 按需加载并挂载 LeanPanel（并发调用复用同一个 Promise；失败时展示降级重试卡片）。 */
  ensureMounted: () => Promise<LeanPanel | null>;
  /** 立即挂载 LeanPanel；加载失败返回 null（已渲染降级卡片）。 */
  mount: () => Promise<LeanPanel | null>;
  /** 获取当前源码；未挂载前返回初始 code。 */
  getCode: () => string;
  /** 写入源码（若面板已挂载）。 */
  setCode: (code: string, options?: { focus?: boolean }) => void;
  /** 在光标处插入文本（若面板已挂载）。 */
  insert: (text: string) => void;
  /** 判断运行时是否已就绪。 */
  isReady: () => boolean;
  /** 主动启动运行时（若面板未挂载则先挂载再启动）。 */
  start: () => Promise<boolean>;
  /** 重启运行时（例如切换下载源或从错误中恢复）。 */
  restart: () => Promise<boolean>;
  /** 等待运行时就绪（若面板未挂载则先等待挂载完成）。 */
  whenReady: () => Promise<boolean>;
  /** 执行一段 Lean 代码；autoStartIfNeeded=true 时会在未就绪时先启动运行时。 */
  run: (code: string, options?: { autoStartIfNeeded?: boolean }) => Promise<LspDiagnostic[]>;
  /** 读取最近一次 Lean 内核验证裁决（若当前关卡启用了 VerificationOracle）。 */
  getOracleVerdict?: () => VerificationVerdict | null | undefined;
  /** 读取当前加载/编译进度；未挂载时返回 loading 占位进度。 */
  getProgress: () => LeanPanelProgress;
};

/**
 * 创建交互式证明外壳：
 * - 在异步加载 3.5MB Monaco 主包期间自动监听 `data-role="start"` 早期点击，避免用户点击被吞；
 * - 加载失败时统一调用 `showEditorLoadFailure`，并将重试控制权交回视图；
 * - 暴露统一的 `ensureMounted` / `run` / `getCode` / `setCode` / `insert` 接口。
 */
export const createInteractiveProofShell = (
  options: InteractiveProofShellOptions,
): InteractiveProofShell => {
  const { host, locale } = options;
  const earlyStartEl = host.querySelector<HTMLButtonElement>('[data-role="start"]');
  const earlyStatusEl = host.querySelector<HTMLElement>('[data-role="status"]');
  let startRequested = Boolean(options.panelOptions.startImmediately);
  let loadedPanel: LeanPanel | null = null;
  let panelPromise: Promise<LeanPanel | null> | null = null;

  const onEarlyStart = () => {
    startRequested = true;
    if (earlyStartEl) earlyStartEl.disabled = true;
    if (earlyStatusEl) {
      earlyStatusEl.textContent = coreMessagesFor(locale).playground.statusLoading;
      earlyStatusEl.dataset.state = 'loading';
    }
  };
  if (earlyStartEl) {
    earlyStartEl.addEventListener('click', onEarlyStart, { once: true });
  }
  if (earlyStatusEl && !earlyStatusEl.dataset.state) {
    earlyStatusEl.dataset.state = 'idle';
  }

  const cleanupEarlyStart = () => {
    earlyStartEl?.removeEventListener('click', onEarlyStart);
    if (earlyStartEl) earlyStartEl.disabled = false;
  };

  const ensureMounted = (): Promise<LeanPanel | null> => {
    if (loadedPanel) return Promise.resolve(loadedPanel);
    if (!panelPromise) {
      panelPromise = import('./lean-panel')
        .then(({ createLeanPanel }) => {
          cleanupEarlyStart();
          const startImmediately = startRequested || options.panelOptions.startImmediately;
          const created = createLeanPanel(host, {
            ...options.panelOptions,
            locale,
            ...(startImmediately !== undefined ? { startImmediately } : {}),
          });
          loadedPanel = created;
          options.onReady?.(created);
          return created;
        })
        .catch((error: unknown) => {
          cleanupEarlyStart();
          panelPromise = null;
          if (options.onLoadRetry) {
            showEditorLoadFailure(
              options.panelOptions.alertHost ?? host,
              options.failureMessages ?? coreMessagesFor(locale).playground,
              options.onLoadRetry,
            );
            return null;
          }
          throw error;
        });
    }
    return panelPromise;
  };

  return {
    getPanel: () => loadedPanel,
    ensureMounted,
    mount: ensureMounted,
    getCode: () => loadedPanel?.getCode() ?? options.panelOptions.code,
    setCode: (code, setOpts) => {
      if (setOpts !== undefined) loadedPanel?.setCode(code, setOpts);
      else loadedPanel?.setCode(code);
    },
    insert: (text) => {
      loadedPanel?.insert(text);
    },
    isReady: () => loadedPanel?.isReady() ?? false,
    start: async () => {
      startRequested = true;
      const panel = loadedPanel ?? (await ensureMounted());
      return panel ? panel.start() : false;
    },
    restart: async () => {
      startRequested = true;
      const panel = loadedPanel ?? (await ensureMounted());
      return panel ? panel.restart() : false;
    },
    whenReady: async () => {
      const panel = loadedPanel ?? (await ensureMounted());
      return panel ? panel.whenReady() : false;
    },
    run: (code, runOptions) => {
      if (loadedPanel && (!runOptions?.autoStartIfNeeded || loadedPanel.isReady())) {
        return loadedPanel.run(code);
      }
      return ensureMounted().then(async (panel) => {
        if (!panel) throw new Error('Lean editor panel failed to mount.');
        if (runOptions?.autoStartIfNeeded && !panel.isReady()) {
          await panel.start();
        }
        return panel.run(code);
      });
    },
    getOracleVerdict: () =>
      loadedPanel?.getOracleVerdict ? loadedPanel.getOracleVerdict() : undefined,
    getProgress: () =>
      loadedPanel?.getProgress() ?? {
        label: coreMessagesFor(locale).playground.statusLoading,
        kind: 'loading',
        ratio: null,
      },
  };
};

export type SfxToggleHandle = {
  isEnabled: () => boolean;
};

/** 绑定音效开关按钮：自动同步 localStorage、按钮文案与 aria-pressed。 */
export const bindSfxToggle = (
  button: HTMLButtonElement | null,
  labels: { on: string; off: string },
  options: { playClickOnEnable?: boolean; setAriaPressed?: boolean } = {},
): SfxToggleHandle => {
  let enabled = getSfxEnabled();
  const sync = () => {
    if (!button) return;
    button.textContent = enabled ? labels.on : labels.off;
    if (options.setAriaPressed) {
      button.setAttribute('aria-pressed', String(enabled));
    }
  };
  sync();
  button?.addEventListener('click', () => {
    enabled = !enabled;
    setSfxEnabled(enabled);
    sync();
    if (enabled && options.playClickOnEnable) playArcadeSound('click', true);
  });
  return { isEnabled: () => enabled };
};

/** 触发通关庆祝动画与音效。 */
export const celebrateVictory = (container: HTMLElement, sfxEnabled?: boolean): void => {
  playArcadeSound('victory', sfxEnabled);
  launchConfettiBurst(container);
};

/** 统一设置复制/生成等瞬态状态条文案与配色。 */
export const setStatusFeedback = (el: HTMLElement | null, text: string, ok: boolean): void => {
  if (!el) return;
  el.textContent = text;
  el.className = `min-w-0 text-xs ${ok ? 'text-ok' : 'text-err'}`;
  el.hidden = false;
};

/** 绑定一键复制按钮，并把成功/失败状态写到对应 status 区域。 */
export const bindClipboardButton = (
  button: HTMLButtonElement | null,
  statusEl: HTMLElement | null,
  getText: () => string,
  labels: { done: string; failed: string },
): void => {
  button?.addEventListener('click', () => {
    void (async () => {
      try {
        if (!navigator.clipboard) throw new Error('clipboard unavailable');
        await navigator.clipboard.writeText(getText());
        setStatusFeedback(statusEl, labels.done, true);
      } catch {
        setStatusFeedback(statusEl, labels.failed, false);
      }
    })();
  });
};

export type VictoryPosterBinding = {
  button: HTMLButtonElement | null;
  image: HTMLImageElement | null;
  downloadLink: HTMLAnchorElement | null;
  statusEl?: HTMLElement | null;
  previewEl?: HTMLElement | null;
  downloadName?: string;
  playClick?: () => void;
  labels?: { generated: string; unavailable: string };
  buildInput: () => VictoryPosterInput;
};

/** 绑定通关战绩海报生成按钮与预览/下载节点。 */
export const bindVictoryPoster = (binding: VictoryPosterBinding): void => {
  binding.button?.addEventListener('click', () => {
    binding.playClick?.();
    const dataUrl = renderVictoryPosterDataUrl(binding.buildInput());
    if (!dataUrl) {
      if (binding.labels) {
        setStatusFeedback(binding.statusEl ?? null, binding.labels.unavailable, false);
      }
      return;
    }
    if (binding.image) {
      binding.image.src = dataUrl;
      binding.image.hidden = false;
    }
    if (binding.previewEl) binding.previewEl.hidden = false;
    if (binding.downloadLink) {
      binding.downloadLink.href = dataUrl;
      if (binding.downloadName) binding.downloadLink.download = binding.downloadName;
      binding.downloadLink.hidden = false;
    }
    if (binding.labels) {
      setStatusFeedback(binding.statusEl ?? null, binding.labels.generated, true);
    }
  });
};

export type ProofShortcutHandlers = {
  /** Ctrl/Cmd + Enter：执行当前步骤或运行代码。 */
  onRun?: () => void;
  /** Ctrl/Cmd + Z（非输入框聚焦时）：撤销一步。 */
  onUndo?: () => boolean;
  /** Alt + ArrowLeft：返回上一级地图/列表。 */
  onBack?: () => void;
};

/** 绑定证明视图通用快捷键，避免各玩法重复写 keydown 分发。 */
export const bindProofShortcuts = (root: HTMLElement, handlers: ProofShortcutHandlers): void => {
  root.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229 || event.key === 'Process') return;
    if (event.altKey && event.key === 'ArrowLeft' && handlers.onBack) {
      event.preventDefault();
      handlers.onBack();
      return;
    }
    const accel = event.ctrlKey || event.metaKey;
    if (!accel) return;
    const key = event.key.toLowerCase();
    if (key === 'enter' && handlers.onRun) {
      event.preventDefault();
      handlers.onRun();
      return;
    }
    if (key === 'z' && handlers.onUndo) {
      const target = event.target as HTMLElement | null;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      if (handlers.onUndo()) {
        event.preventDefault();
      }
    }
  });
};
