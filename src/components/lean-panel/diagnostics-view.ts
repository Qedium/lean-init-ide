/**
 * 诊断渲染、文件处理状态、运行通过屏障与加载失败横幅视图控制器：
 * 从 lean-panel 拆出所有纯 DOM 与定时器结算逻辑，不直接依赖 Monaco 实体，便于 jsdom 单测覆盖。
 */
import type { LeanRuntimeArch } from '../../site/device';
import { isExerciseSolved, isExerciseStarter } from '../../lean/exercise';
import {
  extractVerificationTargets,
  type VerificationVerdict,
} from '../../lean/verification-oracle';
import type { CoreMessages, Locale } from '../../i18n/core';
import { explainDiagnostic } from '../../lean/lean-diagnostic-hints';
import {
  computeDiagnosticsLatencyMs,
  isAssetRelatedError,
  shouldPreserveDiagnosticsOnCrash,
  shouldShowRunPassed,
} from '../../runtime/lean-recovery';
import {
  anchorImportDiagnostics,
  type FileProgressLineRange,
  type LspDiagnostic,
} from '../../runtime/lean-session';
import { markLessonCompleted } from '../../site/progress';
import type { RuntimeExtensionId } from '../../runtime/runtime-extensions';
import { track } from '../../site/telemetry';
import {
  diagnosticBadgeClass,
  diagnosticClass,
  diagnosticLocationClass,
  diagnosticMessageClass,
  mutedItemClass,
  type LeanPanelVariant,
} from '../lean-markup';
import { isStaleChunkError } from './crash-recovery';

type StatusKind = 'idle' | 'loading' | 'ready' | 'error';

/**
 * fileProgress 兜底超时：Lean 在 WebAssembly 下运行复杂 `#eval` / `omega` / `simp`
 * 或首次加载扩展库时，单次校验常需 5–20 秒。设为 30 秒可避免正常长计算被过早误判为已完成。
 */
export const PROCESSING_FALLBACK_MS = 30_000;

/**
 * documentSymbol 屏障超时：仅在确认无错误且 fileProgress 已结束（或兜底触发）后探测 LSP 是否就绪。
 */
export const RUN_BARRIER_TIMEOUT_MS = 15_000;

/** 长计算心跳日志间隔：每 5 秒在日志面板输出当前行号、已耗时与内存占用变化。 */
export const PROGRESS_HEARTBEAT_MS = 5_000;

const MIB = 1024 * 1024;
const GIB = 1024 * MIB;

const formatMemValue = (bytes: number): string =>
  bytes >= GIB ? `${(bytes / GIB).toFixed(2)} GiB` : `${Math.round(bytes / MIB)} MiB`;

const formatMemDelta = (deltaBytes: number): string | null => {
  const absMib = Math.round(Math.abs(deltaBytes) / MIB);
  if (absMib < 1) return null;
  const sign = deltaBytes > 0 ? '+' : '-';
  return `${sign}${absMib} MiB`;
};

const formatProgressHeartbeatLog = (
  locale: Locale,
  lineRange: FileProgressLineRange | null,
  elapsedSec: number,
  memoryBytes: number | null,
  memoryDeltaBytes: number | null,
): string => {
  const parts: string[] = [];
  if (lineRange) {
    if (locale === 'en') {
      parts.push(
        lineRange.startLine === lineRange.endLine
          ? `line ${lineRange.startLine}`
          : `lines ${lineRange.startLine}–${lineRange.endLine}`,
      );
    } else {
      parts.push(
        lineRange.startLine === lineRange.endLine
          ? `第 ${lineRange.startLine} 行`
          : `第 ${lineRange.startLine}–${lineRange.endLine} 行`,
      );
    }
  }
  parts.push(locale === 'en' ? `${elapsedSec}s elapsed` : `已耗时 ${elapsedSec}s`);
  if (typeof memoryBytes === 'number' && Number.isFinite(memoryBytes) && memoryBytes > 0) {
    const delta = memoryDeltaBytes !== null ? formatMemDelta(memoryDeltaBytes) : null;
    const memText = delta
      ? `${formatMemValue(memoryBytes)} (${delta})`
      : formatMemValue(memoryBytes);
    parts.push(locale === 'en' ? `memory ${memText}` : `内存 ${memText}`);
  }
  return locale === 'en' ? `Computing (${parts.join(' · ')})` : `正在计算（${parts.join(' · ')}）`;
};

export type DiagnosticsViewOptions = {
  readonly host: HTMLElement;
  readonly uri: string;
  readonly variant: LeanPanelVariant;
  readonly locale?: Locale;
  readonly starterCode: string;
  readonly lessonSlug?: string;
  readonly t: CoreMessages['playground'];
  readonly getCode: () => string;
  readonly setModelMarkers: (diagnostics: readonly LspDiagnostic[]) => void;
  readonly revealLocation: (lineNumber: number, column: number) => void;
  readonly isSessionReady: () => boolean;
  readonly requestDocumentSymbol: () => Promise<unknown>;
  readonly getSelectedArch: () => LeanRuntimeArch;
  readonly getRunStartedAt: () => number;
  readonly getLastEditAt: () => number;
  readonly getMemoryBytes?: () => number | null;
  readonly log: (message: string) => void;
  readonly setStatus: (text: string, kind: StatusKind) => void;
  readonly onProcessingChange: (active: boolean) => void;
  readonly onRunPassed: () => void;
  readonly onQuickFixLibrary: (id: RuntimeExtensionId) => void;
  readonly getLastAssetFallback: () => { name: string; message: string } | null;
  readonly onDiagnostics?: (
    diagnostics: LspDiagnostic[],
    oracleVerdict?: VerificationVerdict | null,
    meta?: { isProcessing: boolean },
  ) => void;
  readonly trackEvent?: typeof track;
  readonly perfNow?: () => number;
  /** 可选：将加载失败告警节点挂载到编辑器面板之外的顶层容器（例如单步模式）。 */
  readonly alertHost?: HTMLElement | null;
};

const makeEl = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
) => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export const createDiagnosticsView = (options: DiagnosticsViewOptions) => {
  const { uri, variant, locale = 'zh', lessonSlug, t, getCode } = options;
  let starterCode = options.starterCode;
  const trackEvent = options.trackEvent ?? track;
  const perfNow = options.perfNow ?? (() => performance.now());
  const byRole = <T extends HTMLElement>(role: string) =>
    options.host.querySelector<T>(`[data-role="${role}"]`);
  const byAlertRole = <T extends HTMLElement>(role: string) =>
    (options.alertHost ?? options.host).querySelector<T>(`[data-role="${role}"]`);
  const diagnosticsEl = byRole<HTMLUListElement>('diagnostics')!;
  const diagCountEl = byRole<HTMLElement>('count')!;
  const runOkEl = byRole<HTMLElement>('run-ok');
  const loadFailureEl = byAlertRole<HTMLElement>('load-failure');
  const passedEl = byRole<HTMLElement>('passed');
  let exerciseStarter = isExerciseStarter(starterCode);
  let hasOracleTargets = exerciseStarter && extractVerificationTargets(starterCode).length > 0;

  let lastDiagnostics: LspDiagnostic[] = [];
  let lastOracleVerdict: VerificationVerdict | null = null;
  let diagnosticSeq = 0;
  let fileProcessing = false;
  let awaitingDiagnostics = false;
  let firstDiagnosticsReported = false;
  let barrierFallbackLogged = false;
  let runBarrierDisabled = false;
  let successSeq = 0;
  let successTimer: number | undefined;
  let settleTimer: number | undefined;
  let processingFallbackTimer: number | undefined;
  let progressHeartbeatTimer: number | undefined;
  let processingStartedAt = 0;
  let activeLineRange: FileProgressLineRange | null = null;
  let lastLoggedLineRangeKey: string | null = null;
  let lastLoggedMemBytes: number | null = null;
  let heartbeatCount = 0;

  const updatePassedBadge = (list: LspDiagnostic[]) => {
    if (!exerciseStarter || fileProcessing) return;
    const clientSolved = isExerciseSolved(starterCode, getCode(), list);
    const solved = hasOracleTargets
      ? lastOracleVerdict?.ok === true && clientSolved
      : lastOracleVerdict !== null
        ? lastOracleVerdict.ok && clientSolved
        : clientSolved;
    if (passedEl) passedEl.hidden = !solved;
    if (solved && lessonSlug) markLessonCompleted(lessonSlug);
  };

  const resetRunOk = () => {
    successSeq += 1;
    window.clearTimeout(successTimer);
    window.clearTimeout(settleTimer);
    successTimer = settleTimer = undefined;
    if (runOkEl) runOkEl.hidden = true;
  };

  const confirmRunSettled = async (seq: number, warningCount: number, latencyMs: number) => {
    if (variant !== 'full' || seq !== successSeq || !options.isSessionReady() || fileProcessing)
      return;
    let barrierOk = !runBarrierDisabled;
    if (barrierOk) {
      let barrierTimer: number | undefined;
      try {
        const result = await Promise.race([
          options.requestDocumentSymbol(),
          new Promise<null>((resolve) => {
            barrierTimer = window.setTimeout(() => resolve(null), RUN_BARRIER_TIMEOUT_MS);
          }),
        ]);
        if (result === null) barrierOk = false;
      } catch {
        barrierOk = false;
      } finally {
        if (barrierTimer !== undefined) window.clearTimeout(barrierTimer);
      }
    }
    if (seq !== successSeq || !options.isSessionReady() || fileProcessing) return;
    if (!barrierOk) {
      if (!barrierFallbackLogged) {
        barrierFallbackLogged = true;
        options.log(t.logRunBarrierFallback);
      }
      if (lastDiagnostics.length === 0) {
        options.setStatus(t.statusRunUnconfirmed, 'loading');
        diagnosticsEl.replaceChildren(makeEl('li', mutedItemClass, t.diagnosticsUnconfirmed));
      }
      return;
    }
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      settleTimer = undefined;
      if (seq !== successSeq || !options.isSessionReady()) return;
      if (!runOkEl) return;
      if (
        !shouldShowRunPassed({ variant, barrierOk, fileProcessing, diagnostics: lastDiagnostics })
      )
        return;
      if (diagnosticSeq > 0) options.setStatus(t.statusReady(diagnosticSeq, latencyMs), 'ready');
      if (lastDiagnostics.length === 0) {
        diagnosticsEl.replaceChildren(
          makeEl('li', mutedItemClass, t.statusNoDiagnostics(latencyMs)),
        );
      }
      options.onRunPassed();
      const titleEl = byRole<HTMLElement>('run-ok-title');
      const detailEl = byRole<HTMLElement>('run-ok-detail');
      if (!titleEl || !detailEl) return;
      titleEl.textContent = t.runPassed;
      detailEl.textContent = t.runPassedDetail(warningCount, latencyMs);
      runOkEl.hidden = false;
    }, 150);
  };

  const scheduleRunPassedCheck = (warningCount: number, latencyMs: number, delayMs = 200) => {
    if (variant !== 'full' || fileProcessing) return;
    const seq = successSeq;
    window.clearTimeout(successTimer);
    successTimer = window.setTimeout(() => {
      successTimer = undefined;
      void confirmRunSettled(seq, warningCount, latencyMs);
    }, delayMs);
  };

  const hideLoadFailure = () => {
    if (loadFailureEl) loadFailureEl.hidden = true;
  };

  const showLoadFailure = (message: string, compatibility = false) => {
    const titleEl = byAlertRole<HTMLElement>('load-failure-title');
    const detailEl = byAlertRole<HTMLElement>('load-failure-detail');
    const errorEl = byAlertRole<HTMLElement>('load-failure-error');
    const actionsEl = byAlertRole<HTMLElement>('load-failure-actions');
    const retryEl = byAlertRole<HTMLButtonElement>('retry-load');
    const reloadEl = byAlertRole<HTMLButtonElement>('reload-page');
    const clearCacheEl = byAlertRole<HTMLButtonElement>('load-failure-clear-cache');
    const exportEl = byAlertRole<HTMLButtonElement>('load-failure-export-diagnostics');
    if (!loadFailureEl || !titleEl || !detailEl || !errorEl) return;
    const staleChunk = !compatibility && isStaleChunkError(message);
    const assetRelated = !compatibility && !staleChunk && isAssetRelatedError(message);
    const fallback = options.getLastAssetFallback();
    titleEl.textContent = compatibility
      ? t.compatibilityTitle
      : staleChunk
        ? t.staleChunkTitle
        : assetRelated
          ? t.loadFailureTitle
          : t.startFailureTitle;
    detailEl.textContent = compatibility
      ? t.compatibilityDetail
      : staleChunk
        ? t.staleChunkDetail
        : assetRelated
          ? t.loadFailureDetail
          : '';
    detailEl.hidden = !compatibility && !staleChunk && !assetRelated;
    errorEl.textContent =
      compatibility || staleChunk
        ? message
        : fallback
          ? `${message}\n${t.assetFallbackLabel(fallback.name, fallback.message)}`
          : message;
    if (actionsEl) actionsEl.hidden = false;
    if (retryEl) retryEl.hidden = compatibility || staleChunk;
    if (reloadEl) reloadEl.hidden = compatibility || !staleChunk;
    if (clearCacheEl) clearCacheEl.hidden = compatibility;
    if (exportEl) exportEl.hidden = false;
    loadFailureEl.hidden = false;
  };

  const lineRangeKey = (range: FileProgressLineRange | null): string | null =>
    range ? `${range.startLine}-${range.endLine}` : null;

  const stopProgressHeartbeat = () => {
    window.clearInterval(progressHeartbeatTimer);
    progressHeartbeatTimer = undefined;
    processingStartedAt = 0;
    activeLineRange = null;
    lastLoggedLineRangeKey = null;
    lastLoggedMemBytes = null;
    heartbeatCount = 0;
  };

  const emitProgressHeartbeat = () => {
    if ((!fileProcessing && !awaitingDiagnostics) || !options.isSessionReady()) return;
    const elapsedSec = Math.max(1, Math.round((perfNow() - processingStartedAt) / 1000));
    const currentMem = options.getMemoryBytes?.() ?? null;
    const deltaMem =
      currentMem !== null && lastLoggedMemBytes !== null ? currentMem - lastLoggedMemBytes : null;
    options.log(
      formatProgressHeartbeatLog(locale, activeLineRange, elapsedSec, currentMem, deltaMem),
    );
    lastLoggedMemBytes = currentMem;
    lastLoggedLineRangeKey = lineRangeKey(activeLineRange);
    heartbeatCount += 1;
  };

  const ensureProgressHeartbeat = () => {
    if (progressHeartbeatTimer !== undefined) return;
    processingStartedAt = perfNow();
    lastLoggedMemBytes = options.getMemoryBytes?.() ?? null;
    heartbeatCount = 0;
    progressHeartbeatTimer = window.setInterval(() => {
      emitProgressHeartbeat();
    }, PROGRESS_HEARTBEAT_MS);
  };

  const clearProcessingFallback = () => {
    window.clearTimeout(processingFallbackTimer);
    processingFallbackTimer = undefined;
  };

  const finishFileProcessing = (fromFallback = false) => {
    if (!options.isSessionReady()) return;
    const { errors, warnings } = countBy(lastDiagnostics);
    const latency = computeDiagnosticsLatencyMs(options.getLastEditAt(), perfNow());
    if (!fromFallback) {
      if (diagnosticSeq > 0) {
        options.setStatus(t.statusReady(diagnosticSeq, latency), 'ready');
        updatePassedBadge(lastDiagnostics);
      }
      if (lastDiagnostics.length === 0) {
        diagnosticsEl.replaceChildren(makeEl('li', mutedItemClass, t.statusNoDiagnostics(latency)));
      }
    }
    if (errors === 0 && runOkEl?.hidden) scheduleRunPassedCheck(warnings, latency, 150);
  };

  const scheduleProcessingFallback = () => {
    clearProcessingFallback();
    processingFallbackTimer = window.setTimeout(() => {
      processingFallbackTimer = undefined;
      if ((!fileProcessing && !awaitingDiagnostics) || !options.isSessionReady()) return;
      stopProgressHeartbeat();
      fileProcessing = false;
      awaitingDiagnostics = false;
      options.onProcessingChange(false);
      finishFileProcessing(true);
    }, PROCESSING_FALLBACK_MS);
  };

  /** 编辑已发出 didChange 后立即进入检查态并挂上兜底超时，消除后端慢算/卡住时的假绿就绪。 */
  const markChecking = () => {
    if (!options.isSessionReady()) return;
    awaitingDiagnostics = true;
    ensureProgressHeartbeat();
    scheduleProcessingFallback();
    options.onProcessingChange(true);
    resetRunOk();
    options.setStatus(t.statusChecking, 'loading');
    if (lastDiagnostics.length === 0) {
      diagnosticsEl.replaceChildren(makeEl('li', mutedItemClass, t.statusChecking));
    }
  };

  const countBy = (list: readonly LspDiagnostic[]) => ({
    errors: list.filter((d) => d.severity === 1 || d.severity === undefined).length,
    warnings: list.filter((d) => d.severity === 2).length,
  });

  const handleFileProgress = (params: {
    uri: string;
    processingCount: number;
    readonly lineRange?: FileProgressLineRange;
  }) => {
    if (params.uri.toLowerCase() !== uri.toLowerCase()) return;
    const wasProcessing = fileProcessing || awaitingDiagnostics;
    fileProcessing = params.processingCount > 0;
    awaitingDiagnostics = false;
    if (fileProcessing) {
      ensureProgressHeartbeat();
      if (params.lineRange) {
        activeLineRange = params.lineRange;
        if (heartbeatCount > 0 && lineRangeKey(activeLineRange) !== lastLoggedLineRangeKey) {
          emitProgressHeartbeat();
        }
      }
      scheduleProcessingFallback();
      options.onProcessingChange(true);
      resetRunOk();
      if (options.isSessionReady() && diagnosticSeq > 0) {
        options.setStatus(t.statusChecking, 'loading');
      }
      if (lastDiagnostics.length === 0) {
        diagnosticsEl.replaceChildren(makeEl('li', mutedItemClass, t.statusChecking));
      }
      return;
    }
    clearProcessingFallback();
    stopProgressHeartbeat();
    if (wasProcessing) finishFileProcessing();
    options.onProcessingChange(false);
  };

  const renderDiagnostics = (params: { uri: string; diagnostics: LspDiagnostic[] }) => {
    if (params.uri.toLowerCase() !== uri.toLowerCase()) return;

    const diagnostics = anchorImportDiagnostics(params.diagnostics, getCode());
    const latency = computeDiagnosticsLatencyMs(options.getLastEditAt(), perfNow());
    if (!firstDiagnosticsReported) {
      firstDiagnosticsReported = true;
      const startedAt = options.getRunStartedAt();
      trackEvent('first_diagnostics', {
        ms: startedAt ? perfNow() - startedAt : 0,
        count: diagnostics.length,
        arch: options.getSelectedArch(),
      });
    }
    const wasAwaiting = awaitingDiagnostics;
    awaitingDiagnostics = false;
    diagnosticSeq += 1;
    if (fileProcessing) {
      scheduleProcessingFallback();
      options.setStatus(t.statusChecking, 'loading');
    } else {
      clearProcessingFallback();
      stopProgressHeartbeat();
      if (wasAwaiting) options.onProcessingChange(false);
      options.setStatus(t.statusReady(diagnosticSeq, latency), 'ready');
    }

    options.setModelMarkers(diagnostics);
    if (!fileProcessing) updatePassedBadge(diagnostics);
    lastDiagnostics = diagnostics;
    options.onDiagnostics?.(diagnostics, lastOracleVerdict, { isProcessing: fileProcessing });

    resetRunOk();
    const { errors, warnings } = countBy(diagnostics);
    if (variant === 'full' && errors === 0) scheduleRunPassedCheck(warnings, latency, 200);

    diagnosticsEl.replaceChildren();
    diagCountEl.textContent = String(diagnostics.length);
    if (diagnostics.length === 0) {
      diagnosticsEl.append(
        makeEl(
          'li',
          mutedItemClass,
          fileProcessing ? t.statusChecking : t.statusNoDiagnostics(latency),
        ),
      );
      return;
    }

    const currentCode = getCode();
    for (const diagnostic of diagnostics) {
      const item = makeEl('li', 'mb-1.5');
      const beginnerHint = explainDiagnostic(diagnostic, currentCode, locale);
      if (beginnerHint) {
        const hintEl = makeEl(
          'p',
          'm-0 mb-1 rounded-md border border-accent/30 bg-accent-soft px-2.5 py-1.5 text-xs leading-relaxed text-fg',
          `💡 ${beginnerHint}`,
        );
        hintEl.dataset.role = 'diagnostic-hint';
        item.append(hintEl);
      }
      const button = makeEl('button', diagnosticClass);
      button.type = 'button';
      const sev = diagnostic.severity;
      const sevText =
        sev === 2
          ? t.severityWarning
          : sev === 1 || sev === undefined
            ? t.severityError
            : t.severityInfo;
      button.append(
        makeEl('span', diagnosticBadgeClass(sev), sevText),
        makeEl(
          'span',
          diagnosticLocationClass(sev),
          `${diagnostic.range.start.line + 1}:${diagnostic.range.start.character + 1}`,
        ),
        makeEl('span', diagnosticMessageClass, diagnostic.message),
      );
      button.addEventListener('click', () => {
        options.revealLocation(
          diagnostic.range.start.line + 1,
          diagnostic.range.start.character + 1,
        );
      });
      item.append(button);

      const missing = /unknown (?:module prefix|package) '(Std|Batteries|Mathlib)'/.exec(
        diagnostic.message,
      );
      if (missing) {
        const library = missing[1]!;
        const isMathlib = library === 'Mathlib';
        const fix = makeEl(
          'button',
          'mt-1 cursor-pointer rounded-lg bg-accent px-3 py-1.5 text-xs font-[650] text-accent-contrast disabled:cursor-progress disabled:opacity-55',
          isMathlib ? t.mathlibQuickFix : t.libraryQuickFix(library),
        );
        fix.type = 'button';
        fix.dataset.role = 'library-quick-fix';
        fix.addEventListener('click', () => {
          fix.disabled = true;
          fix.textContent = t.libraryQuickFixDone(library);
          options.onQuickFixLibrary(library.toLowerCase() as RuntimeExtensionId);
        });
        item.append(fix);
      }

      diagnosticsEl.append(item);
    }
  };

  const resetCycle = () => {
    hideLoadFailure();
    clearProcessingFallback();
    lastOracleVerdict = null;
    fileProcessing = false;
    awaitingDiagnostics = false;
    firstDiagnosticsReported = false;
    barrierFallbackLogged = false;
    resetRunOk();
  };

  return {
    renderDiagnostics,
    handleFileProgress,
    markChecking,
    setOracleVerdict: (verdict: VerificationVerdict | null) => {
      lastOracleVerdict = verdict;
    },
    getOracleVerdict: (): VerificationVerdict | null => lastOracleVerdict,
    setStarterCode: (nextStarterCode: string) => {
      starterCode = nextStarterCode;
      exerciseStarter = isExerciseStarter(starterCode);
      hasOracleTargets = exerciseStarter && extractVerificationTargets(starterCode).length > 0;
      lastOracleVerdict = null;
    },
    onContentChanged: (currentCode: string) => {
      lastOracleVerdict = null;
      resetRunOk();
      if (
        passedEl &&
        exerciseStarter &&
        !isExerciseSolved(starterCode, currentCode, lastDiagnostics)
      ) {
        passedEl.hidden = true;
      }
    },
    showLoadFailure,
    hideLoadFailure,
    handleCrashDiagnostics: () => {
      clearProcessingFallback();
      stopProgressHeartbeat();
      lastOracleVerdict = null;
      fileProcessing = false;
      awaitingDiagnostics = false;
      firstDiagnosticsReported = false;
      resetRunOk();
      if (shouldPreserveDiagnosticsOnCrash(lastDiagnostics)) return;
      const item = document.createElement('li');
      item.className = mutedItemClass;
      item.textContent = t.crashDiagnostics;
      diagnosticsEl.replaceChildren(item);
      diagCountEl.textContent = '0';
      lastDiagnostics = [];
    },
    resetRunOk,
    resetForStart: resetCycle,
    resetForStop: resetCycle,
    skipRunBarrier: () => {
      runBarrierDisabled = true;
    },
    isFileProcessing: () => fileProcessing || awaitingDiagnostics,
    dispose: () => {
      resetRunOk();
      clearProcessingFallback();
      stopProgressHeartbeat();
    },
  };
};

export type DiagnosticsView = ReturnType<typeof createDiagnosticsView>;
