/**
 * NNG / 多游戏单关单步护航控制器：
 * - 在 3.5MB Monaco 异步加载前即绑定提示抽屉、步骤标签与表单提交排队；
 * - 组合右侧图鉴控制器（药丸说明书/定理检索）与自动补全控制器；
 * - 顶部步骤标签页 + 屏幕中心唯一焦点目标卡片，并兜底修正晚到 Lean 诊断，杜绝失败步误标绿勾与光秃秃 `⊢`。
 */
import { playArcadeSound } from '../challenges/challenge-fx';
import type { InteractiveProofShell } from '../components/interactive-proof-shell';
import { buttonClass, ghostButtonClass } from '../components/ui';
import { gameAnchorId, nextGameLevel, type gameLevelBySlug } from '../games/game-registry';
import type { Locale } from '../i18n/core';
import { nngMessagesFor } from '../i18n/nng';
import { extractVerificationTargets, type VerificationVerdict } from '../lean/verification-oracle';
import type { LspDiagnostic } from '../runtime/lean-session';
import {
  readGoalDisplayMode,
  writeGoalDisplayMode,
  type GoalDisplayMode,
} from '../games/nng-goal-translator';
import { gameLevelPath, gamePath } from '../games/nng-levels';
import { readNngRuntimeAck, setNngRuntimeAck } from '../games/nng-progress';
import {
  clearNngTimeline,
  readNngTimeline,
  saveNngTimeline,
} from '../games/nng-typewriter-progress';
import { hashStarter } from '../site/draft';
import {
  applyCandidateStep,
  assembleProofFromSteps,
  evaluateTypewriterStep,
  explainNngStepError,
  extractTheoremHeader,
  extractUnsolvedGoal,
  isUnsolvedGoalsDiagnostic,
  safeApplyEditorSnippet,
  type TimelineEntry,
} from '../games/nng-typewriter';
import { renderInlineCode, renderProofTimeline, type TimelineVictoryCta } from './nng-level-markup';
import { IDLE_STATUS_CLASS } from './nng-level-template';
import { createNngAutocompleteController } from './nng-autocomplete-controller';
import { createNngInventoryController } from './nng-inventory-controller';

export type NngTypewriterControllerOptions = {
  root: HTMLElement;
  locale: Locale;
  level: NonNullable<ReturnType<typeof gameLevelBySlug>>;
  getShell: () => InteractiveProofShell | null;
  onCleared: (codeChars: number) => void;
  onResetState: () => void;
  isSolved: () => boolean;
  onRequestRuntimeStart?: () => void;
};

export const createNngTypewriterController = (options: NngTypewriterControllerOptions) => {
  const {
    root,
    locale,
    level,
    getShell,
    onCleared,
    onResetState,
    isSolved,
    onRequestRuntimeStart,
  } = options;
  const g = nngMessagesFor(locale);
  const starterCode = level.starter[locale];
  const hasOracleTargets = extractVerificationTargets(starterCode).length > 0;
  const header = extractTheoremHeader(starterCode);
  const starterHash = hashStarter(starterCode);
  const next = nextGameLevel(level.slug);
  const victoryCta: TimelineVictoryCta = next
    ? { href: gameLevelPath(locale, next.slug), label: g.victory.nextButton, isFinal: false }
    : {
        href: `${gamePath(locale)}#${gameAnchorId(level.game)}`,
        label: g.victory.allClearCta,
        isFinal: true,
      };

  const byRole = <T extends HTMLElement>(role: string) =>
    root.querySelector<T>(`[data-role="${role}"]`);

  const promptEl = byRole('nng-runtime-prompt');
  const statusEl = byRole('nng-goal-status');
  const warningEl = byRole('nng-rule-warning');
  const victoryEl = byRole('nng-victory-card');
  const typewriterPanelEl = byRole('nng-typewriter-panel');
  const editorPanelEl = byRole('nng-editor-panel');
  const modeTypewriterBtn = byRole<HTMLButtonElement>('nng-mode-typewriter');
  const modeEditorBtn = byRole<HTMLButtonElement>('nng-mode-editor');
  const undoBtn = byRole<HTMLButtonElement>('nng-undo');
  const resetBtn = byRole<HTMLButtonElement>('nng-reset');
  const timelineEl = byRole('nng-timeline');
  const stepFormEl = byRole<HTMLFormElement>('nng-step-form');
  const stepInputEl = byRole<HTMLInputElement>('nng-step-input');
  const stepSubmitBtn = byRole<HTMLButtonElement>('nng-step-submit');
  const stepFeedbackEl = byRole('nng-step-feedback');
  const autocompleteEl = byRole<HTMLUListElement>('nng-step-autocomplete');
  const goalModeBtn = byRole<HTMLButtonElement>('nng-goal-mode');
  const modeHintEl = byRole('nng-mode-hint');

  let activeMode: 'typewriter' | 'editor' = 'typewriter';
  let goalMode: GoalDisplayMode = readGoalDisplayMode();
  let timelineEntries: TimelineEntry[] = readNngTimeline(level.slug, starterCode);
  let viewedStepIndex = timelineEntries.length;
  const persistTimeline = () => saveNngTimeline(level.slug, starterCode, timelineEntries);
  if (timelineEl) timelineEl.dataset.starterHash = starterHash;
  let isBusy = false;
  let shellAttached = false;
  let queuedStep: string | null = null;

  // 渐进提示抽屉与参考解法开关
  const visibleHintCount = level.hints.filter((hint) => !hint.hidden).length;
  let shownHints = Math.max(1, Math.min(visibleHintCount, level.hints.length));
  const nextHintBtn = byRole<HTMLButtonElement>('nng-next-hint');
  const hintCounterEl = byRole('nng-hint-counter');
  nextHintBtn?.addEventListener('click', () => {
    shownHints = Math.min(level.hints.length, shownHints + 1);
    for (const item of root.querySelectorAll<HTMLElement>('[data-nng-hint-item]')) {
      item.hidden = Number(item.dataset.nngHintItem) >= shownHints;
    }
    if (hintCounterEl) hintCounterEl.textContent = g.hintCountLabel(shownHints, level.hints.length);
    if (shownHints >= level.hints.length) nextHintBtn.hidden = true;
  });

  const solutionBtn = byRole<HTMLButtonElement>('nng-toggle-solution');
  const solutionPre = byRole<HTMLPreElement>('nng-solution-code');
  solutionBtn?.addEventListener('click', () => {
    if (!solutionPre) return;
    solutionPre.hidden = !solutionPre.hidden;
    solutionBtn.textContent = solutionPre.hidden ? g.showSolution : g.hideSolution;
  });

  const showStepFeedback = (tone: 'ok' | 'warn' | 'info', message: string) => {
    if (!stepFeedbackEl) return;
    const toneClass =
      tone === 'ok'
        ? 'border-ok/45 bg-ok/10 text-ok'
        : tone === 'warn'
          ? 'border-warn/50 bg-warn/10 text-fg'
          : 'border-accent/45 bg-accent-soft text-fg';
    stepFeedbackEl.className = `rounded-xl border px-3 py-2 text-xs leading-relaxed ${toneClass}`;
    stepFeedbackEl.setAttribute('role', tone === 'warn' ? 'alert' : 'status');
    stepFeedbackEl.setAttribute('aria-live', tone === 'warn' ? 'assertive' : 'polite');
    stepFeedbackEl.innerHTML = renderInlineCode(message);
    stepFeedbackEl.hidden = false;
  };

  const rejectForOracle = (verdict: VerificationVerdict | null) => {
    const detail =
      verdict?.disallowedAxioms && verdict.disallowedAxioms.length > 0
        ? verdict.disallowedAxioms.join(', ')
        : (verdict?.reason ?? '');
    showStepFeedback('warn', g.stepError.oracleRejected(detail));
    playArcadeSound('alert');
  };

  const showRuntimeDownloadPrompt = (pendingStep?: string) => {
    if (pendingStep && pendingStep.trim()) {
      queuedStep = pendingStep.trim();
    }
    if (promptEl) promptEl.hidden = false;
    if (!stepFeedbackEl) return;
    stepFeedbackEl.className =
      'flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/45 bg-accent-soft px-3 py-2 text-xs leading-relaxed text-fg';
    stepFeedbackEl.setAttribute('role', 'status');
    stepFeedbackEl.setAttribute('aria-live', 'polite');
    stepFeedbackEl.innerHTML = '';

    const message = document.createElement('span');
    message.innerHTML = renderInlineCode(g.runtimeNeededToast);

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.dataset.role = 'nng-inline-runtime-start';
    startBtn.className = `${buttonClass} min-h-8 shrink-0 px-3 py-1 text-xs`;
    startBtn.textContent = g.runtimePrompt.acceptButton;
    startBtn.addEventListener('click', () => {
      if (onRequestRuntimeStart) {
        onRequestRuntimeStart();
      } else {
        setNngRuntimeAck('accepted');
        if (promptEl) promptEl.hidden = true;
        clearStepFeedback();
        void getShell()?.start();
      }
      if (shellAttached && queuedStep !== null) {
        const pending = queuedStep;
        queuedStep = null;
        void submitStep(pending);
      }
    });

    stepFeedbackEl.append(message, startBtn);
    stepFeedbackEl.hidden = false;
  };

  const clearStepFeedback = () => {
    if (!stepFeedbackEl) return;
    stepFeedbackEl.hidden = true;
    stepFeedbackEl.textContent = '';
  };

  const updateAutocompletePlacement = () => {
    if (!stepInputEl || !autocompleteEl) return;
    const openDownward = stepInputEl.getBoundingClientRect().top < 180;
    autocompleteEl.classList.toggle('top-full', openDownward);
    autocompleteEl.classList.toggle('mt-1.5', openDownward);
    autocompleteEl.classList.toggle('bottom-full', !openDownward);
    autocompleteEl.classList.toggle('mb-1.5', !openDownward);
  };
  stepInputEl?.addEventListener('focus', updateAutocompletePlacement);
  stepInputEl?.addEventListener('input', updateAutocompletePlacement);
  stepInputEl?.addEventListener('compositionend', updateAutocompletePlacement);
  if (typeof window !== 'undefined') {
    const onViewportChange = () => {
      if (autocompleteEl && !autocompleteEl.hidden) updateAutocompletePlacement();
    };
    window.addEventListener('resize', onViewportChange, { passive: true });
    window.addEventListener('scroll', onViewportChange, { passive: true });
    window.addEventListener(
      'pagehide',
      () => {
        window.removeEventListener('resize', onViewportChange);
        window.removeEventListener('scroll', onViewportChange);
      },
      { once: true },
    );
  }

  const autocomplete = createNngAutocompleteController({
    root,
    locale,
    level,
    g,
    getActiveMode: () => activeMode,
    isBusy: () => isBusy,
    isSolved,
  });

  const inventory = createNngInventoryController({
    root,
    locale,
    level,
    g,
    isBusy: () => isBusy,
    isSolved,
    insertSnippetToTarget: (snippet, cursorOffset) => insertSnippetToTarget(snippet, cursorOffset),
    runSnippetOrQueue: (snippet) => runSnippetOrQueue(snippet),
  });

  const syncGoalModeButton = () => {
    if (!goalModeBtn) return;
    const isPlain = goalMode === 'plain';
    goalModeBtn.setAttribute('aria-pressed', String(isPlain));
    goalModeBtn.textContent = isPlain ? g.goalModePlain : g.goalModeLean;
  };

  const syncControls = () => {
    const solved = isSolved();
    viewedStepIndex = Math.max(0, Math.min(viewedStepIndex, timelineEntries.length));
    if (timelineEl) {
      timelineEl.innerHTML = renderProofTimeline(level.goalPreview, timelineEntries, solved, g, {
        victoryCta,
        viewedStep: viewedStepIndex,
        locale,
        goalMode,
      });
    }
    if (undoBtn) undoBtn.disabled = !shellAttached || isBusy || timelineEntries.length === 0;
    if (resetBtn) {
      resetBtn.disabled = !shellAttached || isBusy || (timelineEntries.length === 0 && !solved);
    }
    if (stepSubmitBtn) {
      stepSubmitBtn.disabled = isBusy || solved;
      stepSubmitBtn.textContent = isBusy ? g.stepChecking : g.stepSubmit;
    }
    if (stepInputEl) stepInputEl.disabled = isBusy || solved;
    if (stepFormEl) stepFormEl.hidden = solved;
    if (solved || isBusy) autocomplete.hideAutocomplete();
    syncGoalModeButton();
    inventory.syncInventorySelectionUi();
  };
  syncControls();

  goalModeBtn?.addEventListener('click', () => {
    goalMode = goalMode === 'plain' ? 'lean' : 'plain';
    writeGoalDisplayMode(goalMode);
    syncControls();
  });

  const normalizeProofForCompare = (code: string): string =>
    code
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.trimEnd())
      .join('\n')
      .trim();

  const expectedTypewriterCode = () =>
    assembleProofFromSteps(
      header,
      timelineEntries.map((entry) => entry.tactic),
    );

  let modeConfirmBannerEl: HTMLElement | null = byRole('nng-mode-confirm');
  const hideModeConfirmBanner = () => {
    if (modeConfirmBannerEl) modeConfirmBannerEl.hidden = true;
  };
  const showModeConfirmBanner = () => {
    if (!modeConfirmBannerEl) {
      const banner = document.createElement('div');
      banner.dataset.role = 'nng-mode-confirm';
      banner.setAttribute('role', 'alert');
      banner.className =
        'mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warn/50 bg-warn/10 px-3 py-2 text-xs leading-relaxed text-fg';

      const msg = document.createElement('span');
      msg.textContent = g.modeSwitchConfirm.message;

      const actions = document.createElement('div');
      actions.className = 'flex flex-wrap items-center gap-2';

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.dataset.role = 'nng-mode-confirm-discard';
      confirmBtn.className = `${buttonClass} min-h-8 px-2.5 py-1 text-xs`;
      confirmBtn.textContent = g.modeSwitchConfirm.confirmButton;
      confirmBtn.addEventListener('click', () => {
        hideModeConfirmBanner();
        const shell = getShell();
        if (shell) shell.setCode(expectedTypewriterCode());
        syncModeUi('typewriter');
        syncControls();
      });

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.dataset.role = 'nng-mode-confirm-cancel';
      cancelBtn.className = `${ghostButtonClass} min-h-8 px-2.5 py-1 text-xs`;
      cancelBtn.textContent = g.modeSwitchConfirm.cancelButton;
      cancelBtn.addEventListener('click', () => {
        hideModeConfirmBanner();
      });

      actions.append(confirmBtn, cancelBtn);
      banner.append(msg, actions);
      const anchor = modeHintEl ?? typewriterPanelEl ?? editorPanelEl;
      if (anchor?.parentElement) {
        anchor.parentElement.insertBefore(banner, anchor.nextSibling);
      } else {
        root.append(banner);
      }
      modeConfirmBannerEl = banner;
    }
    modeConfirmBannerEl.hidden = false;
  };

  const syncModeUi = (mode: 'typewriter' | 'editor') => {
    activeMode = mode;
    const isTw = mode === 'typewriter';
    if (typewriterPanelEl) typewriterPanelEl.hidden = !isTw;
    if (editorPanelEl) editorPanelEl.hidden = isTw;
    if (modeHintEl) modeHintEl.textContent = isTw ? g.modeHint : g.modeHintEditor;
    if (modeTypewriterBtn) {
      modeTypewriterBtn.setAttribute('aria-pressed', String(isTw));
      modeTypewriterBtn.className = `${isTw ? buttonClass : ghostButtonClass} min-h-9 px-3 py-1.5 text-xs`;
    }
    if (modeEditorBtn) {
      modeEditorBtn.setAttribute('aria-pressed', String(!isTw));
      modeEditorBtn.className = `${!isTw ? buttonClass : ghostButtonClass} min-h-9 px-3 py-1.5 text-xs`;
    }
  };
  modeTypewriterBtn?.addEventListener('click', () => {
    if (activeMode === 'editor') {
      const shell = getShell();
      if (
        shell &&
        normalizeProofForCompare(shell.getCode()) !==
          normalizeProofForCompare(expectedTypewriterCode())
      ) {
        showModeConfirmBanner();
        return;
      }
    }
    hideModeConfirmBanner();
    syncModeUi('typewriter');
  });
  modeEditorBtn?.addEventListener('click', () => {
    hideModeConfirmBanner();
    syncModeUi('editor');
  });

  // Lean 符号辅助条
  const insertLeanSymbol = (symbol: string) => {
    if (!symbol) return;
    if (activeMode === 'typewriter' && stepInputEl) {
      const start = stepInputEl.selectionStart ?? stepInputEl.value.length;
      const end = stepInputEl.selectionEnd ?? start;
      stepInputEl.value = `${stepInputEl.value.slice(0, start)}${symbol}${stepInputEl.value.slice(end)}`;
      const caret = start + symbol.length;
      stepInputEl.setSelectionRange(caret, caret);
      stepInputEl.focus();
      return;
    }
    getShell()?.insert(symbol);
  };
  for (const symbolBtn of root.querySelectorAll<HTMLButtonElement>('[data-nng-symbol]')) {
    symbolBtn.addEventListener('click', () => insertLeanSymbol(symbolBtn.dataset.nngSymbol ?? ''));
  }

  const insertSnippetToTarget = (snippet: string, cursorOffset?: number) => {
    if (isBusy || isSolved()) return;
    if (activeMode === 'typewriter' && stepInputEl) {
      viewedStepIndex = timelineEntries.length;
      stepInputEl.value = snippet;
      stepInputEl.focus();
      const caret = cursorOffset ?? snippet.length;
      stepInputEl.setSelectionRange(caret, caret);
      return;
    }
    const shell = getShell();
    if (!shell) return;
    const nextCode = safeApplyEditorSnippet(shell.getCode(), snippet);
    if (!nextCode.changed) {
      showStepFeedback('info', g.stepDuplicate);
      return;
    }
    shell.setCode(nextCode.code, { focus: true });
    playArcadeSound('click');
  };

  const submitStep = async (rawCandidate: string) => {
    const shell = getShell();
    if (!shell || isBusy || isSolved()) return;
    const trimmed = rawCandidate.trim();
    if (!trimmed) return;

    if (!shell.isReady()) {
      if (readNngRuntimeAck() !== 'accepted') {
        showRuntimeDownloadPrompt(trimmed);
        return;
      }
      isBusy = true;
      syncControls();
      showStepFeedback('info', g.stepChecking);
      try {
        const ready = (await shell.whenReady()) || (await shell.start());
        if (!ready || !shell.isReady()) {
          const progress = shell.getProgress();
          showStepFeedback('warn', g.runtimeStatus.startFailedToast(progress.label));
          return;
        }
        clearStepFeedback();
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        showStepFeedback('warn', g.runtimeStatus.startFailedToast(reason));
        return;
      } finally {
        isBusy = false;
        syncControls();
      }
    }

    const currentSteps = timelineEntries.map((entry) => entry.tactic);
    const attempt = applyCandidateStep(header, currentSteps, trimmed);
    if (attempt.duplicate) {
      showStepFeedback('info', g.stepDuplicate);
      return;
    }

    const previousCode = assembleProofFromSteps(header, currentSteps);
    const fallbackGoal = timelineEntries.at(-1)?.goalAfter || level.goalPreview;
    isBusy = true;
    syncControls();
    try {
      const diagnostics = await shell.run(attempt.code);
      const outcome = evaluateTypewriterStep(
        level,
        trimmed,
        attempt.code,
        diagnostics,
        locale,
        g.statusForbidden,
        g.statusLocked,
      );

      if (outcome.kind === 'cleared') {
        if (hasOracleTargets && typeof shell.getOracleVerdict === 'function') {
          const oracleVerdict = shell.getOracleVerdict();
          if (oracleVerdict !== undefined && oracleVerdict?.ok !== true) {
            shell.setCode(previousCode);
            rejectForOracle(oracleVerdict);
            return;
          }
        }
        timelineEntries = [...timelineEntries, { tactic: trimmed, goalAfter: '' }];
        viewedStepIndex = timelineEntries.length;
        persistTimeline();
        if (stepInputEl) stepInputEl.value = '';
        clearStepFeedback();
        onCleared(outcome.codeChars);
        return;
      }

      if (outcome.kind === 'progressed') {
        timelineEntries = [
          ...timelineEntries,
          { tactic: trimmed, goalAfter: outcome.goalText ?? fallbackGoal },
        ];
        viewedStepIndex = timelineEntries.length;
        persistTimeline();
        if (stepInputEl) stepInputEl.value = '';
        showStepFeedback('ok', g.stepAccepted);
        playArcadeSound('click');
        return;
      }

      shell.setCode(previousCode);
      showStepFeedback('warn', outcome.message);
      playArcadeSound('alert');
    } catch (error) {
      shell.setCode(previousCode);
      showStepFeedback('warn', error instanceof Error ? error.message : String(error));
    } finally {
      isBusy = false;
      syncControls();
    }
  };

  const runSnippetOrQueue = (snippet: string) => {
    if (isBusy || isSolved()) return;
    if (activeMode === 'editor') {
      insertSnippetToTarget(snippet);
      return;
    }
    if (shellAttached) {
      void submitStep(snippet);
      return;
    }
    const trimmed = snippet.trim();
    if (!trimmed) return;
    queuedStep = trimmed;
    if (readNngRuntimeAck() !== 'accepted') {
      showRuntimeDownloadPrompt(trimmed);
    }
  };

  stepFormEl?.addEventListener('submit', (event) => {
    event.preventDefault();
    autocomplete.hideAutocomplete();
    if (!stepInputEl) return;
    if (shellAttached) {
      void submitStep(stepInputEl.value);
      return;
    }
    const trimmed = stepInputEl.value.trim();
    if (!trimmed) return;
    queuedStep = trimmed;
    if (readNngRuntimeAck() !== 'accepted') {
      showRuntimeDownloadPrompt(trimmed);
    }
  });

  const rewindToLength = async (targetLength: number) => {
    const shell = getShell();
    if (!shell || isBusy) return;
    timelineEntries = timelineEntries.slice(0, Math.max(0, targetLength));
    viewedStepIndex = timelineEntries.length;
    persistTimeline();
    onResetState();
    if (victoryEl) victoryEl.hidden = true;
    if (warningEl) {
      warningEl.hidden = true;
      warningEl.textContent = '';
    }
    clearStepFeedback();
    const reverted = assembleProofFromSteps(
      header,
      timelineEntries.map((entry) => entry.tactic),
    );
    if (statusEl) {
      statusEl.textContent = g.statusWaiting;
      statusEl.className = IDLE_STATUS_CLASS;
    }
    syncControls();
    if (!shell.isReady()) {
      shell.setCode(reverted);
      return;
    }
    isBusy = true;
    syncControls();
    try {
      await shell.run(reverted);
    } catch {
      shell.setCode(reverted);
    } finally {
      isBusy = false;
      syncControls();
    }
  };

  const resetLevel = () => {
    const shell = getShell();
    if (!shell || isBusy) return;
    timelineEntries = [];
    viewedStepIndex = 0;
    clearNngTimeline(level.slug);
    onResetState();
    if (stepInputEl) stepInputEl.value = '';
    if (victoryEl) victoryEl.hidden = true;
    if (warningEl) {
      warningEl.hidden = true;
      warningEl.textContent = '';
    }
    if (statusEl) {
      statusEl.textContent = g.statusWaiting;
      statusEl.className = IDLE_STATUS_CLASS;
    }
    clearStepFeedback();
    const freshCode = level.starter[locale];
    shell.setCode(freshCode);
    if (shell.isReady()) void shell.run(freshCode).catch(() => {});
    syncControls();
  };

  /**
   * 兜底修正晚到诊断：若 Lean 在 run() 返回空诊断后又补推了真实错误（如 Tactic `rewrite` failed）
   * 或补推了 `unsolved goals`，绝不让失败步骤带着绿勾 `✓` 或空 `⊢` 目标留在时间线里。
   */
  const reconcileLateDiagnostics = (
    diagnostics: readonly LspDiagnostic[],
    oracleVerdict?: VerificationVerdict | null,
  ) => {
    if (activeMode !== 'typewriter' || isBusy || timelineEntries.length === 0) return;
    const errors = diagnostics.filter((d) => (d.severity ?? 1) === 1);
    const oracleFailed =
      hasOracleTargets && oracleVerdict !== undefined && oracleVerdict?.ok === false;
    if (errors.length === 0 && !oracleFailed) return;

    // 冷启动期间初始模板（含 sorry）的晚到诊断不应把刚提交通过的步骤回滚回 Start。
    const currentCode = getShell()?.getCode() ?? '';
    const expectedCode = assembleProofFromSteps(
      header,
      timelineEntries.map((entry) => entry.tactic),
    );
    if (currentCode && currentCode.trim() !== expectedCode.trim()) return;
    if (
      errors.length > 0 &&
      !expectedCode.includes('sorry') &&
      errors.every((d) => /\bsorry\b/i.test(d.message)) &&
      !oracleFailed
    ) {
      return;
    }

    const last = timelineEntries.at(-1)!;
    const hasRealError = errors.some((d) => !isUnsolvedGoalsDiagnostic(d.message));
    if (hasRealError) {
      timelineEntries = timelineEntries.slice(0, -1);
      viewedStepIndex = timelineEntries.length;
      persistTimeline();
      onResetState();
      if (victoryEl) victoryEl.hidden = true;
      if (statusEl) {
        statusEl.textContent = g.statusWaiting;
        statusEl.className = IDLE_STATUS_CLASS;
      }
      const reverted = assembleProofFromSteps(
        header,
        timelineEntries.map((entry) => entry.tactic),
      );
      getShell()?.setCode(reverted);
      showStepFeedback(
        'warn',
        explainNngStepError(errors, last.tactic, locale, level.allowedTactics),
      );
      syncControls();
      return;
    }

    if (oracleFailed && (last.goalAfter.trim() === '' || isSolved())) {
      timelineEntries = timelineEntries.slice(0, -1);
      viewedStepIndex = timelineEntries.length;
      persistTimeline();
      onResetState();
      if (victoryEl) victoryEl.hidden = true;
      if (statusEl) {
        statusEl.textContent = g.statusWaiting;
        statusEl.className = IDLE_STATUS_CLASS;
      }
      const reverted = assembleProofFromSteps(
        header,
        timelineEntries.map((entry) => entry.tactic),
      );
      getShell()?.setCode(reverted);
      rejectForOracle(oracleVerdict ?? null);
      syncControls();
      return;
    }

    if (errors.length > 0 && (last.goalAfter.trim() === '' || isSolved())) {
      const fallbackGoal = timelineEntries.at(-2)?.goalAfter || level.goalPreview;
      const recoveredGoal = extractUnsolvedGoal(errors) ?? fallbackGoal;
      timelineEntries = [
        ...timelineEntries.slice(0, -1),
        { tactic: last.tactic, goalAfter: recoveredGoal },
      ];
      viewedStepIndex = timelineEntries.length;
      persistTimeline();
      onResetState();
      if (victoryEl) victoryEl.hidden = true;
      if (statusEl) {
        statusEl.textContent = g.statusWaiting;
        statusEl.className = IDLE_STATUS_CLASS;
      }
      syncControls();
    }
  };

  // 顶部步骤标签页与时间线内操作（回看历史、跳回最新、一键回退、重玩）
  timelineEl?.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229 || event.key === 'Process') return;
    const currentTab = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-nng-step-tab]',
    );
    if (!currentTab) return;
    const tabs = Array.from(timelineEl.querySelectorAll<HTMLElement>('[data-nng-step-tab]'));
    const currentIndex = tabs.indexOf(currentTab);
    if (currentIndex < 0) return;
    let nextIndex: number;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const nextTab = tabs[nextIndex]!;
    const nextValue = nextTab.dataset.nngStepTab;
    const idx = Number(nextValue);
    if (Number.isFinite(idx)) {
      viewedStepIndex = Math.max(0, Math.min(idx, timelineEntries.length));
    }
    syncControls();
    if (nextValue !== undefined) {
      timelineEl.querySelector<HTMLElement>(`[data-nng-step-tab="${nextValue}"]`)?.focus();
    }
  });
  timelineEl?.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    const tabBtn = target.closest<HTMLButtonElement>('[data-nng-step-tab]');
    if (tabBtn) {
      const idx = Number(tabBtn.dataset.nngStepTab);
      if (Number.isFinite(idx)) {
        viewedStepIndex = Math.max(0, Math.min(idx, timelineEntries.length));
        syncControls();
      }
      return;
    }
    if (target.closest('[data-role="nng-jump-latest"]')) {
      viewedStepIndex = timelineEntries.length;
      syncControls();
      return;
    }
    if (target.closest('[data-role="nng-timeline-replay"]')) {
      resetLevel();
      return;
    }
    const rewindBtn = target.closest<HTMLButtonElement>('[data-nng-rewind]');
    if (rewindBtn) {
      const idx = Number(rewindBtn.dataset.nngRewind);
      if (Number.isFinite(idx)) void rewindToLength(idx);
    }
  });

  const attachPanelInteractions = () => {
    shellAttached = true;
    root.dataset.nngPanelReady = 'true';
    if (timelineEntries.length > 0) {
      const shell = getShell();
      if (shell) {
        shell.setCode(
          assembleProofFromSteps(
            header,
            timelineEntries.map((entry) => entry.tactic),
          ),
        );
      }
    }
    if (queuedStep !== null) {
      if (readNngRuntimeAck() !== 'accepted' && !getShell()?.isReady()) {
        showRuntimeDownloadPrompt(queuedStep);
      } else {
        const pending = queuedStep;
        queuedStep = null;
        void submitStep(pending);
      }
    }

    undoBtn?.addEventListener('click', () => {
      if (timelineEntries.length > 0) void rewindToLength(timelineEntries.length - 1);
    });
    resetBtn?.addEventListener('click', resetLevel);
    syncControls();
  };

  return {
    isBusy: () => isBusy,
    getActiveMode: () => activeMode,
    clearStepFeedback,
    syncControls,
    reconcileLateDiagnostics,
    attachPanelInteractions,
    runShortcutAction: () => {
      const shell = getShell();
      if (!shell) return;
      if (activeMode === 'typewriter') {
        if (stepInputEl) void submitStep(stepInputEl.value);
      } else if (!isBusy && !isSolved()) {
        void shell.run(shell.getCode()).catch(() => {});
      }
    },
    undoShortcutAction: () => {
      if (activeMode !== 'typewriter' || timelineEntries.length === 0) return false;
      void rewindToLength(timelineEntries.length - 1);
      return true;
    },
  };
};
