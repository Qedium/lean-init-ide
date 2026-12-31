/**
 * 运行时崩溃恢复与启动失败退避控制器：
 * 管理 60s 单次自动重启阈值、崩溃提示横幅，以及发版旧分片失效检测与重试/刷新逻辑。
 */
import type { CoreMessages } from '../../i18n/core';
import {
  classifyCrashError,
  decideCrashRecovery,
  isStaleChunkError,
  nextAutoRestartDelayMs,
} from '../../runtime/lean-recovery';
import { clearRuntimeCache } from '../../runtime/runtime-cache';
import { reportError } from '../../site/telemetry';
import type { LeanPanelVariant } from '../lean-markup';

export { isStaleChunkError } from '../../runtime/lean-recovery';

type StatusKind = 'idle' | 'loading' | 'ready' | 'error';

export type CrashRecoveryOptions = {
  readonly host: HTMLElement;
  readonly t: CoreMessages['playground'];
  readonly variant: LeanPanelVariant;
  readonly getCode: () => string;
  readonly log: (message: string) => void;
  readonly setStatus: (text: string, kind: StatusKind) => void;
  readonly setProgress: (ratio: number | null) => void;
  readonly onCrashTeardown: (currentCode: string, canAutoRestart: boolean, message: string) => void;
  readonly onStartSession: () => Promise<boolean>;
  readonly cancelAutoStart?: () => void;
  readonly showLoadFailure: (message: string, compatibility?: boolean) => void;
  readonly hideLoadFailure: () => void;
  /** 站点发版旧分片失效时点击「刷新页面」的回调（默认整页刷新，便于单测注入）。 */
  readonly onReloadPage?: () => void;
  /** 内存硬限/预算拦截后「释放扩展库并重启」动作。 */
  readonly onReleaseLibrariesAndRestart?: () => Promise<void>;
  /** 告警条内一键清理运行时缓存的回调（缺省调用 clearRuntimeCache）。 */
  readonly onClearCache?: () => Promise<void>;
  /** 告警条内一键导出脱敏 JSON 诊断报告的回调。 */
  readonly onExportDiagnostics?: () => void;
  /** 可选：将故障告警节点挂载到编辑器面板之外的顶层容器（例如单步模式）。 */
  readonly alertHost?: HTMLElement | null;
};

export type CrashRecoveryController = {
  readonly isRecoveryPending: () => boolean;
  readonly getLastCrashAt: () => number;
  readonly getLastCrashMessage: () => string;
  readonly clearCrashedCode: () => void;
  readonly handleCrash: (message: string) => void;
  readonly showMemoryLimitBanner: (title: string, detail: string, hasExtensions: boolean) => void;
  readonly onStartSucceeded: () => void;
  readonly onStartFailed: (message: string, error: unknown) => void;
  readonly cancelAutoRecover: () => void;
  readonly reset: () => void;
  readonly prepareManualRestart: () => void;
  readonly dispose: () => void;
};

export const createCrashRecoveryController = (
  options: CrashRecoveryOptions,
): CrashRecoveryController => {
  const {
    host,
    alertHost,
    t,
    variant,
    getCode,
    log,
    setStatus,
    setProgress,
    onCrashTeardown,
    onStartSession,
    showLoadFailure,
    hideLoadFailure,
  } = options;

  const alertRoot = alertHost ?? host;
  const crashEl = alertRoot.querySelector<HTMLElement>('[data-role="crash"]');
  const crashTitleEl = alertRoot.querySelector<HTMLElement>('[data-role="crash-title"]');
  const crashDetailEl = alertRoot.querySelector<HTMLElement>('[data-role="crash-detail"]');
  const crashRestartEl = alertRoot.querySelector<HTMLButtonElement>('[data-role="crash-restart"]');
  const crashReleaseLibsEl = alertRoot.querySelector<HTMLButtonElement>(
    '[data-role="crash-release-libs"]',
  );
  const crashCopyEl = alertRoot.querySelector<HTMLButtonElement>('[data-role="crash-copy"]');
  const crashClearCacheEl = alertRoot.querySelector<HTMLButtonElement>(
    '[data-role="crash-clear-cache"]',
  );
  const crashExportDiagEl = alertRoot.querySelector<HTMLButtonElement>(
    '[data-role="crash-export-diagnostics"]',
  );
  const retryLoadEl = alertRoot.querySelector<HTMLButtonElement>('[data-role="retry-load"]');
  const reloadPageEl = alertRoot.querySelector<HTMLButtonElement>('[data-role="reload-page"]');
  const loadClearCacheEl = alertRoot.querySelector<HTMLButtonElement>(
    '[data-role="load-failure-clear-cache"]',
  );
  const loadExportDiagEl = alertRoot.querySelector<HTMLButtonElement>(
    '[data-role="load-failure-export-diagnostics"]',
  );

  let recoveryPending = false;
  let recoveryAttempt = 0;
  let recoveryEpoch = 0;
  let disposed = false;
  let autoRecoverTimer: number | undefined;
  let copyResetTimer: number | undefined;
  let lastCrashAt = 0;
  let lastCrashMessage = '';
  let lastCrashedCode: string | null = null;
  let recoveredSinceLastCrash = false;

  const cancelAutoRecover = () => {
    recoveryEpoch += 1;
    window.clearTimeout(autoRecoverTimer);
    autoRecoverTimer = undefined;
  };

  const reset = () => {
    cancelAutoRecover();
    recoveryPending = false;
    recoveryAttempt = 0;
    lastCrashedCode = null;
    recoveredSinceLastCrash = false;
    if (crashEl) crashEl.hidden = true;
    if (crashReleaseLibsEl) {
      crashReleaseLibsEl.hidden = true;
      crashReleaseLibsEl.disabled = false;
    }
  };

  const showMemoryLimitBanner = (title: string, detail: string, hasExtensions: boolean) => {
    cancelAutoRecover();
    recoveryPending = false;
    lastCrashMessage = detail;
    hideLoadFailure();
    if (crashEl && crashTitleEl && crashDetailEl) {
      crashEl.hidden = false;
      crashTitleEl.textContent = title;
      crashDetailEl.textContent = detail;
    }
    if (crashRestartEl) crashRestartEl.disabled = false;
    if (crashReleaseLibsEl) {
      crashReleaseLibsEl.hidden = !hasExtensions || !options.onReleaseLibrariesAndRestart;
      crashReleaseLibsEl.disabled = false;
    }
    if (crashCopyEl) crashCopyEl.textContent = t.copyError;
  };

  const handleCrash = (message: string) => {
    if (disposed) return;
    const now = Date.now();
    const currentCode = getCode();
    const sameCodeAsLastCrash = lastCrashedCode !== null && currentCode === lastCrashedCode;
    const decision = decideCrashRecovery({
      variant,
      now,
      lastCrashAt,
      message,
      sameCodeAsLastCrash,
      recoveredSinceLastCrash,
    });
    if (decision === 'ignore') return;

    const canAutoRestart = decision === 'auto';
    lastCrashAt = now;
    lastCrashMessage = message;
    lastCrashedCode = currentCode;
    recoveredSinceLastCrash = false;
    cancelAutoRecover();
    recoveryPending = true;
    recoveryAttempt = 0;

    onCrashTeardown(currentCode, canAutoRestart, message);

    const crashKind = classifyCrashError(message);
    let statusText = canAutoRestart ? t.statusRecovering : t.statusCrash;
    let bannerTitle = canAutoRestart ? t.crashAutoTitle : t.crashLoopTitle;
    let bannerDetail = canAutoRestart ? t.crashAutoDetail(message) : t.crashLoopDetail(message);

    if (!canAutoRestart) {
      if (crashKind === 'stack-overflow') {
        statusText = t.statusCrashStackOverflow;
        bannerTitle = t.crashStackOverflowTitle;
        bannerDetail = t.crashStackOverflowDetail(message);
      } else if (crashKind === 'pthread-pool-exhausted') {
        statusText = t.statusCrashPthreadPool;
        bannerTitle = t.crashPthreadPoolTitle;
        bannerDetail = t.crashPthreadPoolDetail(message);
      }
    }

    setStatus(statusText, canAutoRestart ? 'loading' : 'error');
    setProgress(0);
    hideLoadFailure();

    if (crashEl && crashTitleEl && crashDetailEl) {
      crashEl.hidden = false;
      crashTitleEl.textContent = bannerTitle;
      crashDetailEl.textContent = bannerDetail;
    }
    if (crashRestartEl) crashRestartEl.disabled = canAutoRestart;
    if (crashReleaseLibsEl) {
      const looksLikeMemoryCrash = /memory|oom|allocation|out of bounds/i.test(message);
      crashReleaseLibsEl.hidden = !looksLikeMemoryCrash || !options.onReleaseLibrariesAndRestart;
      crashReleaseLibsEl.disabled = false;
    }
    if (crashCopyEl) crashCopyEl.textContent = t.copyError;

    log(t.logRuntimeCrash(message));
    reportError('runtime-crash', message);

    if (canAutoRestart) {
      const scheduleAutoRecover = (attempt: number) => {
        const delay = nextAutoRestartDelayMs(attempt);
        if (delay === null) {
          if (crashRestartEl) crashRestartEl.disabled = false;
          return;
        }
        recoveryAttempt = attempt;
        log(t.logAutoRestart);
        cancelAutoRecover();
        const epoch = recoveryEpoch;
        autoRecoverTimer = window.setTimeout(() => {
          autoRecoverTimer = undefined;
          if (disposed || !recoveryPending || epoch !== recoveryEpoch) return;
          void onStartSession().then((ok) => {
            if (disposed || ok || !recoveryPending || epoch !== recoveryEpoch) return;
            if (attempt === 0) scheduleAutoRecover(1);
            else if (crashRestartEl) crashRestartEl.disabled = false;
          });
        }, delay);
      };
      scheduleAutoRecover(0);
    }
  };

  crashRestartEl?.addEventListener('click', () => {
    if (disposed) return;
    cancelAutoRecover();
    const epoch = recoveryEpoch;
    crashRestartEl.disabled = true;
    recoveryPending = true;
    recoveryAttempt = 1;
    setStatus(t.statusRecovering, 'loading');
    void onStartSession().finally(() => {
      if (!disposed && recoveryPending && epoch === recoveryEpoch && crashRestartEl) {
        crashRestartEl.disabled = false;
      }
    });
  });

  crashReleaseLibsEl?.addEventListener('click', () => {
    if (disposed) return;
    if (!options.onReleaseLibrariesAndRestart) return;
    cancelAutoRecover();
    const epoch = recoveryEpoch;
    crashReleaseLibsEl.disabled = true;
    if (crashRestartEl) crashRestartEl.disabled = true;
    recoveryPending = false;
    if (crashEl) crashEl.hidden = true;
    setStatus(t.libraryRestarting, 'loading');
    void options.onReleaseLibrariesAndRestart().finally(() => {
      if (disposed || epoch !== recoveryEpoch) return;
      crashReleaseLibsEl.disabled = false;
      if (crashRestartEl) crashRestartEl.disabled = false;
    });
  });

  crashCopyEl?.addEventListener('click', () => {
    void navigator.clipboard
      ?.writeText(lastCrashMessage)
      .then(() => {
        if (disposed) return;
        crashCopyEl.textContent = t.copyErrorDone;
        window.clearTimeout(copyResetTimer);
        copyResetTimer = window.setTimeout(() => {
          crashCopyEl.textContent = t.copyError;
        }, 1600);
      })
      .catch(() => {
        // 剪贴板不可用时保持原文案，用户可从日志复制。
      });
  });

  retryLoadEl?.addEventListener('click', () => {
    hideLoadFailure();
    void onStartSession();
  });

  reloadPageEl?.addEventListener('click', () => {
    if (options.onReloadPage) options.onReloadPage();
    else window.location.reload();
  });

  const bindClearCache = (button: HTMLButtonElement | null) => {
    button?.addEventListener('click', () => {
      button.disabled = true;
      const runClear = options.onClearCache ?? clearRuntimeCache;
      void runClear()
        .then(() => {
          button.textContent = t.clearCacheActionDone;
          log(t.logCacheCleared);
        })
        .catch(() => {
          button.textContent = t.clearCacheActionFailed;
        })
        .finally(() => {
          button.disabled = false;
        });
    });
  };
  bindClearCache(crashClearCacheEl);
  bindClearCache(loadClearCacheEl);

  const bindExportDiagnostics = (button: HTMLButtonElement | null) => {
    if (!button || !options.onExportDiagnostics) return;
    button.addEventListener('click', () => {
      options.onExportDiagnostics?.();
      button.textContent = t.exportDiagnosticsDone;
    });
  };
  bindExportDiagnostics(crashExportDiagEl);
  bindExportDiagnostics(loadExportDiagEl);

  return {
    isRecoveryPending: () => recoveryPending,
    getLastCrashAt: () => lastCrashAt,
    getLastCrashMessage: () => lastCrashMessage,
    clearCrashedCode: () => {
      lastCrashedCode = null;
    },
    handleCrash,
    showMemoryLimitBanner,
    onStartSucceeded: () => {
      if (!recoveryPending) return;
      recoveryPending = false;
      recoveryAttempt = 0;
      recoveredSinceLastCrash = true;
      if (crashEl) crashEl.hidden = true;
      if (crashRestartEl) crashRestartEl.disabled = false;
      log(t.logRecovered);
    },
    onStartFailed: (message, error) => {
      const staleChunk = isStaleChunkError(message);
      if (!recoveryPending || recoveryAttempt >= 1 || staleChunk) {
        setStatus(staleChunk ? t.staleChunkTitle : t.statusFailure(message), 'error');
      }
      log(t.logStartFailed(message));
      console.error(error);
      reportError('start', error);
      if (staleChunk) {
        cancelAutoRecover();
        recoveryPending = false;
        if (crashEl) crashEl.hidden = true;
        showLoadFailure(message);
      } else if (
        recoveryPending &&
        recoveryAttempt >= 1 &&
        crashEl &&
        crashTitleEl &&
        crashDetailEl
      ) {
        crashTitleEl.textContent = t.crashRestartFailed;
        crashDetailEl.textContent = t.crashAutoDetail(message);
        crashEl.hidden = false;
        if (crashRestartEl) crashRestartEl.disabled = false;
      } else if (!recoveryPending) {
        showLoadFailure(message);
      }
    },
    cancelAutoRecover,
    reset,
    prepareManualRestart: () => {
      cancelAutoRecover();
      recoveryPending = false;
      recoveredSinceLastCrash = false;
      if (crashEl) crashEl.hidden = true;
    },
    dispose: () => {
      disposed = true;
      recoveryPending = false;
      cancelAutoRecover();
      window.clearTimeout(copyResetTimer);
    },
  };
};
