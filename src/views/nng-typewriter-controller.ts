/**
 * NNG / 多游戏单关单步护航与右侧图鉴控制器：
 * - 在 3.5MB Monaco 异步加载前即绑定提示抽屉、定理搜索、药丸说明书、步骤标签与表单提交排队；
 * - 点击战术/定理药丸优先展开极简用法说明书（不直接盲目执行），支持「填入输入框」「点示例填入」「立即执行」；
 * - 顶部步骤标签页 + 屏幕中心唯一焦点目标卡片，并兜底修正晚到 Lean 诊断，杜绝失败步误标绿勾与光秃秃 `⊢`。
 */
/* eslint-disable max-lines -- NNG 单步护航控制器与图鉴交互高度内聚，持久化读写已抽至 nng-typewriter-progress。 */
import { playArcadeSound } from '../challenges/challenge-fx';
import type { InteractiveProofShell } from '../components/interactive-proof-shell';
import { buttonClass, ghostButtonClass } from '../components/ui';
import { gameAnchorId, nextGameLevel, type gameLevelBySlug } from '../games/game-registry';
import type { Locale } from '../i18n/core';
import { nngMessagesFor } from '../i18n/nng';
import type { LspDiagnostic } from '../runtime/lean-session';
import {
  readGoalDisplayMode,
  writeGoalDisplayMode,
  type GoalDisplayMode,
} from '../games/nng-goal-translator';
import type { NngTacticId } from '../games/nng-level-types';
import { gameLevelPath, gamePath } from '../games/nng-levels';
import { readNngRuntimeAck } from '../games/nng-progress';
import {
  clearNngTimeline,
  readNngTimeline,
  saveNngTimeline,
} from '../games/nng-typewriter-progress';
import { matchAbbreviation } from '../lean/lean-abbreviations';
import { hashStarter } from '../site/draft';
import { suggestStepCompletions, type StepCompletionItem } from '../games/nng-step-autocomplete';
import {
  getLemmaInspectorDoc,
  getTacticInspectorDoc,
  type InventoryInspectorDoc,
} from '../games/nng-tactic-docs';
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
import {
  LEMMA_PILL_ACTIVE_CLASS,
  LEMMA_PILL_INACTIVE_CLASS,
  renderAutocompleteList,
  renderInlineCode,
  renderInventoryDocPanel,
  renderProofTimeline,
  TACTIC_PILL_ACTIVE_CLASS,
  TACTIC_PILL_INACTIVE_CLASS,
  type TimelineVictoryCta,
} from './nng-level-markup';
import { IDLE_STATUS_CLASS } from './nng-level-template';

const TAG_INACTIVE_CLASS =
  'min-h-7 cursor-pointer rounded-full border border-line bg-panel-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-muted transition hover:border-accent hover:text-fg max-[1024px]:min-h-10 touch:min-h-10';
const TAG_ACTIVE_CLASS =
  'min-h-7 cursor-pointer rounded-full border border-accent/45 bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-bold text-accent transition max-[1024px]:min-h-10 touch:min-h-10';

type SelectedInventoryItem =
  | { readonly kind: 'tactic'; readonly id: NngTacticId }
  | { readonly kind: 'lemma'; readonly id: string };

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
  const starterCode = level.starter[locale];
  const header = extractTheoremHeader(starterCode);
  const starterHash = hashStarter(starterCode);
  const supportsReverse = level.allowedTactics.includes('rw_rev');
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
  const rwDirBtn = byRole<HTMLButtonElement>('nng-rw-dir');
  const inventoryDocEl = byRole('nng-inventory-doc');
  const goalModeBtn = byRole<HTMLButtonElement>('nng-goal-mode');
  const autocompleteEl = byRole<HTMLUListElement>('nng-step-autocomplete');

  let activeMode: 'typewriter' | 'editor' = 'typewriter';
  let goalMode: GoalDisplayMode = readGoalDisplayMode();
  let reverseRewrite = false;
  let timelineEntries: TimelineEntry[] = readNngTimeline(level.slug, starterCode);
  let viewedStepIndex = timelineEntries.length;
  const persistTimeline = () => saveNngTimeline(level.slug, starterCode, timelineEntries);
  if (timelineEl) timelineEl.dataset.starterHash = starterHash;
  let selectedInventory: SelectedInventoryItem | null = null;
  let acItems: StepCompletionItem[] = [];
  let acIndex = 0;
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

  const clearStepFeedback = () => {
    if (!stepFeedbackEl) return;
    stepFeedbackEl.hidden = true;
    stepFeedbackEl.textContent = '';
  };

  const resolveSelectedDoc = (): InventoryInspectorDoc | null => {
    if (!selectedInventory) return null;
    if (selectedInventory.kind === 'tactic') {
      return getTacticInspectorDoc(selectedInventory.id, level);
    }
    return getLemmaInspectorDoc(selectedInventory.id, reverseRewrite, supportsReverse);
  };

  const syncInventorySelectionUi = () => {
    for (const btn of root.querySelectorAll<HTMLButtonElement>('[data-nng-tactic]')) {
      const active =
        selectedInventory?.kind === 'tactic' && btn.dataset.nngTactic === selectedInventory.id;
      btn.setAttribute('aria-pressed', String(active));
      btn.className = active ? TACTIC_PILL_ACTIVE_CLASS : TACTIC_PILL_INACTIVE_CLASS;
    }
    for (const btn of root.querySelectorAll<HTMLButtonElement>('[data-nng-lemma]')) {
      const active =
        selectedInventory?.kind === 'lemma' && btn.dataset.nngLemma === selectedInventory.id;
      btn.setAttribute('aria-pressed', String(active));
      btn.className = active ? LEMMA_PILL_ACTIVE_CLASS : LEMMA_PILL_INACTIVE_CLASS;
    }
    if (!inventoryDocEl) return;
    const doc = resolveSelectedDoc();
    if (!doc) {
      inventoryDocEl.hidden = true;
      inventoryDocEl.innerHTML = '';
      return;
    }
    inventoryDocEl.innerHTML = renderInventoryDocPanel(doc, locale, g, {
      actionsDisabled: isBusy || isSolved(),
    });
    inventoryDocEl.hidden = false;
  };

  const hideAutocomplete = () => {
    acItems = [];
    acIndex = 0;
    stepInputEl?.setAttribute('aria-expanded', 'false');
    stepInputEl?.removeAttribute('aria-activedescendant');
    if (!autocompleteEl) return;
    autocompleteEl.hidden = true;
    autocompleteEl.innerHTML = '';
  };

  const renderAutocomplete = () => {
    if (!autocompleteEl) return;
    if (acItems.length === 0 || isBusy || isSolved() || activeMode !== 'typewriter') {
      autocompleteEl.hidden = true;
      autocompleteEl.innerHTML = '';
      stepInputEl?.setAttribute('aria-expanded', 'false');
      stepInputEl?.removeAttribute('aria-activedescendant');
      return;
    }
    autocompleteEl.innerHTML = renderAutocompleteList(acItems, acIndex, g);
    autocompleteEl.hidden = false;
    stepInputEl?.setAttribute('aria-expanded', 'true');
    const activeOption = autocompleteEl.querySelector<HTMLElement>(
      '[role="option"][aria-selected="true"]',
    );
    if (activeOption?.id) {
      stepInputEl?.setAttribute('aria-activedescendant', activeOption.id);
    } else {
      stepInputEl?.removeAttribute('aria-activedescendant');
    }
  };

  const refreshAutocomplete = () => {
    if (!stepInputEl || isBusy || isSolved() || activeMode !== 'typewriter') {
      hideAutocomplete();
      return;
    }
    const caret = stepInputEl.selectionStart ?? stepInputEl.value.length;
    acItems = suggestStepCompletions(stepInputEl.value, caret, level, locale);
    acIndex = 0;
    renderAutocomplete();
  };

  const applyAutocomplete = (index: number) => {
    const item = acItems[index];
    if (!item || !stepInputEl) return;
    stepInputEl.value = item.nextValue;
    stepInputEl.focus();
    stepInputEl.setSelectionRange(item.nextCaret, item.nextCaret);
    refreshAutocomplete();
  };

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
    if (undoBtn) undoBtn.disabled = isBusy || timelineEntries.length === 0;
    if (resetBtn) resetBtn.disabled = isBusy || (timelineEntries.length === 0 && !solved);
    if (stepSubmitBtn) {
      stepSubmitBtn.disabled = isBusy || solved;
      stepSubmitBtn.textContent = isBusy ? g.stepChecking : g.stepSubmit;
    }
    if (stepInputEl) stepInputEl.disabled = isBusy || solved;
    if (stepFormEl) stepFormEl.hidden = solved;
    if (solved || isBusy) hideAutocomplete();
    syncGoalModeButton();
    syncInventorySelectionUi();
  };
  syncControls();

  goalModeBtn?.addEventListener('click', () => {
    goalMode = goalMode === 'plain' ? 'lean' : 'plain';
    writeGoalDisplayMode(goalMode);
    syncControls();
  });

  const expandAbbreviation = (endIndex: number): boolean => {
    if (!stepInputEl) return false;
    const value = stepInputEl.value;
    const match = matchAbbreviation(value, endIndex + 1);
    if (!match) return false;
    const start = match.startColumn - 1;
    const tail = value.slice(endIndex);
    stepInputEl.value = `${value.slice(0, start)}${match.symbol}${tail}`;
    const caret = start + match.symbol.length + tail.length;
    stepInputEl.setSelectionRange(caret, caret);
    return true;
  };

  stepInputEl?.addEventListener('input', (event) => {
    if ((event as InputEvent).isComposing) return;
    if (stepInputEl) {
      const caret = stepInputEl.selectionStart ?? stepInputEl.value.length;
      if (caret > 0 && stepInputEl.value[caret - 1] === ' ') {
        expandAbbreviation(caret - 1);
      }
    }
    refreshAutocomplete();
  });
  stepInputEl?.addEventListener('focus', refreshAutocomplete);
  stepInputEl?.addEventListener('blur', () => {
    hideAutocomplete();
  });
  stepInputEl?.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229 || event.key === 'Process') return;
    if (acItems.length === 0 || autocompleteEl?.hidden) {
      if (event.key === 'Tab' && !event.shiftKey && stepInputEl) {
        const caret = stepInputEl.selectionStart ?? stepInputEl.value.length;
        if (expandAbbreviation(caret)) {
          event.preventDefault();
          refreshAutocomplete();
        }
      }
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      acIndex = (acIndex + 1) % acItems.length;
      renderAutocomplete();
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      acIndex = (acIndex - 1 + acItems.length) % acItems.length;
      renderAutocomplete();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      hideAutocomplete();
      return;
    }
    if (event.key === 'Tab' || (event.key === 'Enter' && !event.ctrlKey && !event.metaKey)) {
      event.preventDefault();
      applyAutocomplete(acIndex);
    }
  });

  autocompleteEl?.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });
  autocompleteEl?.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>(
      '[data-nng-ac-index]',
    );
    if (!btn) return;
    const idx = Number(btn.dataset.nngAcIndex);
    if (Number.isFinite(idx)) applyAutocomplete(idx);
  });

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
    if (selectedInventory?.kind === 'lemma') syncInventorySelectionUi();
  });

  // 定理库搜索与标签筛选（含分组自动折叠）
  const lemmaCards = Array.from(root.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'));
  const lemmaGroups = Array.from(root.querySelectorAll<HTMLElement>('[data-nng-lemma-group]'));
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
    for (const group of lemmaGroups) {
      const hasVisible = Array.from(
        group.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'),
      ).some((card) => !card.hidden);
      group.hidden = !hasVisible;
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

  // 右侧战术与定理药丸：点击先展开/切换「极简用法说明书」，不盲目直接执行
  for (const tacBtn of root.querySelectorAll<HTMLButtonElement>('[data-nng-tactic]')) {
    tacBtn.addEventListener('click', () => {
      const tac = tacBtn.dataset.nngTactic as NngTacticId | undefined;
      if (!tac) return;
      selectedInventory =
        selectedInventory?.kind === 'tactic' && selectedInventory.id === tac
          ? null
          : { kind: 'tactic', id: tac };
      syncInventorySelectionUi();
    });
  }

  for (const lemmaBtn of root.querySelectorAll<HTMLButtonElement>('[data-nng-lemma]')) {
    lemmaBtn.addEventListener('click', () => {
      const name = lemmaBtn.dataset.nngLemma;
      if (!name) return;
      selectedInventory =
        selectedInventory?.kind === 'lemma' && selectedInventory.id === name
          ? null
          : { kind: 'lemma', id: name };
      syncInventorySelectionUi();
    });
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
    queuedStep = snippet;
  };

  inventoryDocEl?.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('[data-role="nng-doc-close"]')) {
      selectedInventory = null;
      syncInventorySelectionUi();
      return;
    }
    const exampleBtn = target.closest<HTMLButtonElement>('[data-nng-doc-example]');
    if (exampleBtn?.dataset.nngDocExample) {
      insertSnippetToTarget(exampleBtn.dataset.nngDocExample);
      return;
    }
    if (target.closest('[data-role="nng-doc-insert"]')) {
      const doc = resolveSelectedDoc();
      if (doc) insertSnippetToTarget(doc.insertSnippet, doc.cursorOffset);
      return;
    }
    if (target.closest('[data-role="nng-doc-run"]')) {
      const doc = resolveSelectedDoc();
      if (doc?.runSnippet) runSnippetOrQueue(doc.runSnippet);
    }
  });

  stepFormEl?.addEventListener('submit', (event) => {
    event.preventDefault();
    hideAutocomplete();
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
  const reconcileLateDiagnostics = (diagnostics: readonly LspDiagnostic[]) => {
    if (activeMode !== 'typewriter' || isBusy || timelineEntries.length === 0) return;
    const errors = diagnostics.filter((d) => (d.severity ?? 1) === 1);
    if (errors.length === 0) return;

    // 冷启动期间初始模板（含 sorry）的晚到诊断不应把刚提交通过的步骤回滚回 Start。
    const currentCode = getShell()?.getCode() ?? '';
    const expectedCode = assembleProofFromSteps(
      header,
      timelineEntries.map((entry) => entry.tactic),
    );
    if (currentCode && currentCode.trim() !== expectedCode.trim()) return;
    if (!expectedCode.includes('sorry') && errors.every((d) => /\bsorry\b/i.test(d.message))) {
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

    if (last.goalAfter.trim() === '' || isSolved()) {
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
      const pending = queuedStep;
      queuedStep = null;
      void submitStep(pending);
    }

    undoBtn?.addEventListener('click', () => {
      if (timelineEntries.length > 0) void rewindToLength(timelineEntries.length - 1);
    });
    resetBtn?.addEventListener('click', resetLevel);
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
