/**
 * NNG / 多游戏单关单步护航与右侧定理库控制器。
 * 在 3.5MB Monaco 异步加载前即绑定提示抽屉、定理搜索、符号条与表单提交排队。
 */
import { playArcadeSound } from '../challenge-fx';
import type { InteractiveProofShell } from '../components/interactive-proof-shell';
import { buttonClass, ghostButtonClass } from '../components/ui';
import type { gameLevelBySlug } from '../game-registry';
import type { Locale } from '../i18n/core';
import { nngMessagesFor } from '../i18n/nng';
import type { NngTacticId } from '../nng-level-types';
import { readNngRuntimeAck } from '../nng-progress';
import {
  applyCandidateStep,
  assembleProofFromSteps,
  buildLemmaRewrite,
  evaluateTypewriterStep,
  extractTheoremHeader,
  resolveTacticInventoryAction,
  safeApplyEditorSnippet,
  type TimelineEntry,
} from '../nng-typewriter';
import { renderInlineCode, renderProofTimeline } from './nng-level-markup';
import { IDLE_STATUS_CLASS } from './nng-level-template';

const TAG_INACTIVE_CLASS =
  'min-h-7 cursor-pointer rounded-full border border-line bg-panel-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-muted transition hover:border-accent hover:text-fg max-[1024px]:min-h-10 touch:min-h-10';
const TAG_ACTIVE_CLASS =
  'min-h-7 cursor-pointer rounded-full border border-accent/45 bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-bold text-accent transition max-[1024px]:min-h-10 touch:min-h-10';

const syncActionLockState = (
  root: HTMLElement,
  disabled: boolean,
  cleared: boolean,
  stepFormEl: HTMLFormElement | null,
  clearedBarEl: HTMLElement | null,
) => {
  if (stepFormEl) stepFormEl.hidden = cleared;
  if (clearedBarEl) clearedBarEl.hidden = !cleared;
  for (const btn of root.querySelectorAll<HTMLButtonElement>(
    '[data-nng-lemma], [data-nng-tactic]',
  )) {
    btn.disabled = disabled;
  }
};

export type NngTypewriterControllerOptions = {
  root: HTMLElement;
  locale: Locale;
  level: NonNullable<ReturnType<typeof gameLevelBySlug>>;
  getShell: () => InteractiveProofShell | null;
  onCleared: (codeChars: number) => void;
  onResetState: () => void;
  isSolved: () => boolean;
};

export const createNngTypewriterController = (options: NngTypewriterControllerOptions) => {
  const { root, locale, level, getShell, onCleared, onResetState, isSolved } = options;
  const g = nngMessagesFor(locale);
  const header = extractTheoremHeader(level.starter[locale]);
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
  const replayBtn = byRole<HTMLButtonElement>('nng-replay-btn');
  const timelineEl = byRole('nng-timeline');
  const stepFormEl = byRole<HTMLFormElement>('nng-step-form');
  const clearedBarEl = byRole('nng-cleared-bar');
  const stepInputEl = byRole<HTMLInputElement>('nng-step-input');
  const stepSubmitBtn = byRole<HTMLButtonElement>('nng-step-submit');
  const stepFeedbackEl = byRole('nng-step-feedback');
  const rwDirBtn = byRole<HTMLButtonElement>('nng-rw-dir');

  let activeMode: 'typewriter' | 'editor' = 'typewriter';
  let reverseRewrite = false;
  let timelineEntries: TimelineEntry[] = [];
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
    stepFeedbackEl.innerHTML = renderInlineCode(message);
    stepFeedbackEl.hidden = false;
  };

  const clearStepFeedback = () => {
    if (!stepFeedbackEl) return;
    stepFeedbackEl.hidden = true;
    stepFeedbackEl.textContent = '';
  };

  const syncControls = () => {
    const solved = isSolved();
    if (timelineEl) {
      timelineEl.innerHTML = renderProofTimeline(level.goalPreview, timelineEntries, solved, g);
      timelineEl.scrollTop = timelineEl.scrollHeight;
    }
    if (undoBtn) undoBtn.disabled = isBusy || timelineEntries.length === 0;
    if (resetBtn) resetBtn.disabled = isBusy || (timelineEntries.length === 0 && !solved);
    if (stepSubmitBtn) {
      stepSubmitBtn.disabled = isBusy || solved;
      stepSubmitBtn.textContent = isBusy ? g.stepChecking : g.stepSubmit;
    }
    if (stepInputEl) stepInputEl.disabled = isBusy || solved;
    syncActionLockState(root, isBusy || solved, solved, stepFormEl, clearedBarEl);
  };
  syncControls();

  const syncModeUi = (mode: 'typewriter' | 'editor') => {
    activeMode = mode;
    const isTw = mode === 'typewriter';
    if (typewriterPanelEl) typewriterPanelEl.hidden = !isTw;
    if (editorPanelEl) editorPanelEl.hidden = isTw;
    if (modeTypewriterBtn) {
      modeTypewriterBtn.setAttribute('aria-pressed', String(isTw));
      modeTypewriterBtn.className = `${isTw ? buttonClass : ghostButtonClass} min-h-9 px-3 py-1.5 text-xs`;
    }
    if (modeEditorBtn) {
      modeEditorBtn.setAttribute('aria-pressed', String(!isTw));
      modeEditorBtn.className = `${!isTw ? buttonClass : ghostButtonClass} min-h-9 px-3 py-1.5 text-xs`;
    }
  };
  modeTypewriterBtn?.addEventListener('click', () => syncModeUi('typewriter'));
  modeEditorBtn?.addEventListener('click', () => syncModeUi('editor'));

  rwDirBtn?.addEventListener('click', () => {
    reverseRewrite = !reverseRewrite;
    rwDirBtn.setAttribute('aria-pressed', String(reverseRewrite));
    rwDirBtn.textContent = reverseRewrite ? g.rwDirReverse : g.rwDirForward;
    rwDirBtn.className = `${reverseRewrite ? buttonClass : ghostButtonClass} min-h-8 px-2.5 py-1 text-[11px] font-semibold`;
  });

  // 定理库搜索与标签筛选
  const lemmaCards = Array.from(root.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'));
  const lemmaSearchEl = byRole<HTMLInputElement>('nng-lemma-search');
  const lemmaEmptyEl = byRole('nng-lemma-empty');
  const lemmaTagBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-nng-lemma-tag]'));
  let activeLemmaTag = 'all';
  const applyLemmaFilter = () => {
    const query = lemmaSearchEl?.value.trim().toLowerCase() ?? '';
    let visible = 0;
    for (const card of lemmaCards) {
      const tags = (card.dataset.nngLemmaTags ?? '').split(' ').filter(Boolean);
      const haystack = card.dataset.nngLemmaSearch ?? '';
      const show =
        (activeLemmaTag === 'all' || tags.includes(activeLemmaTag)) &&
        (query === '' || haystack.includes(query));
      card.hidden = !show;
      if (show) visible += 1;
    }
    if (lemmaEmptyEl) lemmaEmptyEl.hidden = visible > 0 || lemmaCards.length === 0;
  };
  lemmaSearchEl?.addEventListener('input', applyLemmaFilter);
  for (const tagBtn of lemmaTagBtns) {
    tagBtn.addEventListener('click', () => {
      activeLemmaTag = tagBtn.dataset.nngLemmaTag ?? 'all';
      for (const btn of lemmaTagBtns) {
        const active = btn === tagBtn;
        btn.setAttribute('aria-pressed', String(active));
        btn.className = active ? TAG_ACTIVE_CLASS : TAG_INACTIVE_CLASS;
      }
      applyLemmaFilter();
    });
  }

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

  const submitStep = async (rawCandidate: string) => {
    const shell = getShell();
    if (!shell || isBusy || isSolved()) return;
    const trimmed = rawCandidate.trim();
    if (!trimmed) return;

    if (!shell.isReady()) {
      if (readNngRuntimeAck() !== 'accepted') {
        if (promptEl) promptEl.hidden = false;
        showStepFeedback('info', g.runtimeNeededToast);
        return;
      }
      isBusy = true;
      syncControls();
      showStepFeedback('info', g.stepChecking);
      try {
        const ready = (await shell.whenReady()) || (await shell.start());
        if (!ready || !shell.isReady()) {
          showStepFeedback('info', g.runtimeNeededToast);
          return;
        }
        clearStepFeedback();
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
    const fallbackGoal = timelineEntries.at(-1)?.goalAfter ?? level.goalPreview;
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
        timelineEntries = [...timelineEntries, { tactic: trimmed, goalAfter: '' }];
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

  stepFormEl?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!stepInputEl) return;
    if (shellAttached) {
      void submitStep(stepInputEl.value);
      return;
    }
    queuedStep = stepInputEl.value;
  });

  const rewindToLength = async (targetLength: number) => {
    const shell = getShell();
    if (!shell || isBusy) return;
    timelineEntries = timelineEntries.slice(0, Math.max(0, targetLength));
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

  const handleQuickOrLemmaAction = (snippet: string) => {
    const shell = getShell();
    if (!shell || isBusy || isSolved()) return;
    if (activeMode === 'typewriter') {
      void submitStep(snippet);
      return;
    }
    const next = safeApplyEditorSnippet(shell.getCode(), snippet);
    if (!next.changed) {
      showStepFeedback('info', g.stepDuplicate);
      return;
    }
    shell.setCode(next.code, { focus: true });
    playArcadeSound('click');
  };

  const attachPanelInteractions = () => {
    shellAttached = true;
    if (queuedStep !== null) {
      const pending = queuedStep;
      queuedStep = null;
      void submitStep(pending);
    }

    undoBtn?.addEventListener('click', () => {
      if (timelineEntries.length > 0) void rewindToLength(timelineEntries.length - 1);
    });
    timelineEl?.addEventListener('click', (event) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>(
        '[data-nng-rewind]',
      );
      if (!target) return;
      const idx = Number(target.dataset.nngRewind);
      if (Number.isFinite(idx)) void rewindToLength(idx);
    });
    resetBtn?.addEventListener('click', resetLevel);
    replayBtn?.addEventListener('click', resetLevel);

    for (const tacBtn of root.querySelectorAll<HTMLButtonElement>('[data-nng-tactic]')) {
      tacBtn.addEventListener('click', () => {
        if (isBusy || isSolved()) return;
        const tac = tacBtn.dataset.nngTactic as NngTacticId | undefined;
        if (!tac) return;
        const action = resolveTacticInventoryAction(tac, level);
        if (action.mode === 'toggle-reverse') {
          rwDirBtn?.click();
          return;
        }
        if (action.mode === 'prefill' && activeMode === 'typewriter' && stepInputEl) {
          stepInputEl.value = action.value;
          stepInputEl.focus();
          if (action.value === 'rw []') stepInputEl.setSelectionRange(4, 4);
          return;
        }
        handleQuickOrLemmaAction(action.value);
      });
    }

    for (const lemmaBtn of root.querySelectorAll<HTMLButtonElement>('[data-nng-lemma]')) {
      lemmaBtn.addEventListener('click', () => {
        const name = lemmaBtn.dataset.nngLemma;
        if (name) handleQuickOrLemmaAction(buildLemmaRewrite(name, reverseRewrite));
      });
    }
  };

  return {
    isBusy: () => isBusy,
    getActiveMode: () => activeMode,
    clearStepFeedback,
    syncControls,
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
