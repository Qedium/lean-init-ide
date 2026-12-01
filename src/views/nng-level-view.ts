/**
 * 自然数游戏（NNG 改编版）单关交互舞台与防呆单步护航视图：
 * - 默认开启 NNG4 风格「单步护航（Typewriter）」模式：每步经真 Lean 4.36 内核校验通过才落盘并收缩 Goal，
 *   报错时自动回滚至上一有效步骤，绝不把整段代码点红；
 * - 支持一键「撤销一步 / 重置本关」、右侧可点击引理图鉴（支持正向 / 反向 ← 切换）、渐进提示与自由编辑模式切换。
 */
import {
  getArcadeNickname,
  getSfxEnabled,
  launchConfettiBurst,
  playArcadeSound,
  setSfxEnabled,
} from '../challenge-fx';
import { countGoalTargets } from '../challenge-goal';
import { renderVictoryPosterDataUrl } from '../challenge-poster';
import { renderLeanMarkup, showEditorLoadFailure } from '../components/lean-markup';
import type { LeanPanel } from '../components/lean-panel';
import { buttonClass, ghostButtonClass, toolbarButtonClass } from '../components/ui';
import { draftKeyFor } from '../draft';
import { messagesFor, type Locale } from '../i18n';
import type { LspDiagnostic } from '../lean-session';
import { getLemmaDoc } from '../nng-lemma-docs';
import {
  buildLevelPrelude,
  gameLevelPath,
  gamePath,
  nextNngLevel,
  nngLevelBySlug,
  nngWorldById,
  prevNngLevel,
  type NngLevel,
} from '../nng-levels';
import { NngProgressStore, readNngRuntimeAck, setNngRuntimeAck } from '../nng-progress';
import {
  applyCandidateStep,
  assembleProofFromSteps,
  buildLemmaRewrite,
  evaluateTypewriterStep,
  extractTheoremHeader,
  safeApplyEditorSnippet,
} from '../nng-typewriter';
import { validateNngProof } from '../nng-validator';
import { renderNotFound } from '../page-meta';
import { escapeHtml } from './html';

/** 自由编辑模式下的防呆片段写入（单步模式会走真实校验护航流程）。 */
export const applyNngChipSnippet = (currentCode: string, snippet: string): string =>
  safeApplyEditorSnippet(currentCode, snippet).code;

const renderUnlockLines = (locale: Locale, level: NngLevel): string => {
  const g = messagesFor(locale).game;
  const parts: string[] = [];
  if (level.unlocksTactic) {
    parts.push(
      `<p class="m-0">${escapeHtml(g.victory.unlockedTactic(level.unlocksTactic.name[locale], level.unlocksTactic.code))}</p>`,
    );
  }
  if (level.unlocksLemma) {
    parts.push(`<p class="m-0">${escapeHtml(g.victory.unlockedLemma(level.unlocksLemma))}</p>`);
  }
  return parts.join('');
};

const renderInventoryLemmas = (locale: Locale, level: NngLevel): string => {
  if (level.unlockedLemmas.length === 0) {
    return '<p class="m-0 text-xs text-muted">—</p>';
  }
  return level.unlockedLemmas
    .map((lemma) => {
      const doc = getLemmaDoc(lemma);
      return `
      <button
        type="button"
        data-nng-lemma="${escapeHtml(lemma)}"
        title="${escapeHtml(doc.note[locale])}"
        class="flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-xl border border-line bg-panel-soft px-3 py-2 text-left transition hover:border-accent hover:bg-accent-soft"
      >
        <span class="font-mono text-xs font-bold text-fg">${escapeHtml(lemma)}</span>
        <span class="font-mono text-[11px] text-accent">${escapeHtml(doc.sig)}</span>
        <span class="text-[11px] leading-snug text-muted">${escapeHtml(doc.note[locale])}</span>
      </button>`;
    })
    .join('');
};

export const renderGameLevel = (locale: Locale, slug?: string): string => {
  const level = nngLevelBySlug(slug);
  if (!level) return renderNotFound(locale);
  const world = nngWorldById(level.world)!;
  const g = messagesFor(locale).game;
  const tPlay = messagesFor(locale).playground;
  const prev = prevNngLevel(level.slug);
  const next = nextNngLevel(level.slug);
  const supportsReverse = level.allowedTactics.includes('rw_rev');

  const tacticChipsHtml = level.allowedTactics
    .map(
      (tac) =>
        `<span class="rounded-md border border-accent/35 bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-accent">${escapeHtml(tac === 'rw_rev' ? 'rw [← ...]' : tac)}</span>`,
    )
    .join('');

  const quickChipsHtml = level.quickChips
    .map(
      (item, index) => `
      <button
        type="button"
        data-nng-chip="${index}"
        class="${toolbarButtonClass} border-accent/40 bg-panel-soft text-xs hover:border-accent hover:bg-accent-soft"
      >${escapeHtml(item.label[locale])}</button>`,
    )
    .join('');

  const hintsHtml = level.hints
    .map(
      (hint, idx) =>
        `<li data-nng-hint-item="${idx}"${idx > 0 ? ' hidden' : ''} class="rounded-lg border border-line bg-panel-soft px-3 py-2 text-sm leading-relaxed text-fg">${idx + 1}. ${escapeHtml(hint[locale])}</li>`,
    )
    .join('');

  const initialHintsShown = Math.min(1, level.hints.length);

  return `
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <a href="${gamePath(locale)}" class="${ghostButtonClass} text-xs">${escapeHtml(g.backToMap)}</a>
        <span class="rounded-full border border-accent/35 bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-bold text-accent">${escapeHtml(world.title[locale])}</span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-role="nng-sfx-toggle" class="${ghostButtonClass} text-xs">${escapeHtml(g.sfxOn)}</button>
        ${prev ? `<a href="${gameLevelPath(locale, prev.slug)}" class="${ghostButtonClass} text-xs">${escapeHtml(g.prevLevel)}</a>` : ''}
        ${next ? `<a href="${gameLevelPath(locale, next.slug)}" class="${ghostButtonClass} text-xs">${escapeHtml(g.nextLevel)}</a>` : ''}
      </div>
    </div>

    <section class="mb-4">
      <h1 class="m-0 mb-2 text-[clamp(22px,3.2vw,32px)] tracking-[-0.02em]">${escapeHtml(level.title[locale])}</h1>
      <div class="flex flex-wrap items-center gap-2">
        <span data-role="nng-goal-status" class="rounded-full border border-line bg-panel-soft px-3 py-1 font-mono text-xs font-semibold text-muted">${escapeHtml(g.statusWaiting)}</span>
      </div>
    </section>

    <section
      data-role="nng-runtime-prompt"
      hidden
      class="mb-4 rounded-2xl border border-accent bg-accent-soft p-4"
    >
      <p class="m-0 mb-1 text-xs font-bold uppercase tracking-[0.08em] text-accent">${escapeHtml(g.runtimePrompt.badge)}</p>
      <h2 class="m-0 mb-1.5 text-base font-bold text-fg">${escapeHtml(g.runtimePrompt.title)}</h2>
      <p class="mt-0 mb-3 text-sm leading-relaxed text-muted">${escapeHtml(g.runtimePrompt.body)}</p>
      <div class="flex flex-wrap gap-2">
        <button type="button" data-role="nng-runtime-start" class="${buttonClass}">${escapeHtml(g.runtimePrompt.acceptButton)}</button>
        <button type="button" data-role="nng-runtime-dismiss" class="${ghostButtonClass}">${escapeHtml(g.runtimePrompt.dismissButton)}</button>
      </div>
    </section>

    <section
      data-role="nng-dismissed-bar"
      hidden
      class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel px-4 py-2.5 text-xs text-muted"
    >
      <span>${escapeHtml(g.runtimePrompt.dismissedHint)}</span>
      <button type="button" data-role="nng-runtime-reopen" class="${buttonClass} min-h-8 px-3 py-1 text-xs">${escapeHtml(g.runtimePrompt.reopenButton)}</button>
    </section>

    <section
      data-role="nng-rule-warning"
      hidden
      class="mb-4 rounded-xl border border-warn/50 bg-warn/10 px-4 py-2.5 text-sm font-medium text-fg"
    ></section>

    <section
      data-role="nng-victory-card"
      hidden
      class="mb-4 rounded-2xl border-2 border-ok bg-ok/10 p-5"
    >
      <p class="m-0 mb-1 font-mono text-xs font-bold uppercase tracking-[0.1em] text-ok">${escapeHtml(g.victory.badge)}</p>
      <h2 class="m-0 mb-2 text-lg font-bold text-fg">${escapeHtml(next ? g.victory.title : g.victory.allClearTitle)}</h2>
      ${!next ? `<p class="mt-0 mb-2 text-sm text-fg">${escapeHtml(g.victory.allClearBody)}</p>` : ''}
      <div data-role="nng-unlocks" class="mb-3 flex flex-col gap-1 text-sm font-medium text-fg"></div>
      <div class="flex flex-wrap items-center gap-2">
        ${next ? `<a data-role="nng-next-cta" href="${gameLevelPath(locale, next.slug)}" class="${buttonClass}">${escapeHtml(g.victory.nextButton)}</a>` : ''}
        <button type="button" data-role="nng-poster-btn" class="${ghostButtonClass}">${escapeHtml(g.victory.posterButton)}</button>
        <a data-role="nng-poster-dl" class="${ghostButtonClass}" download="lean-nng-${escapeHtml(level.slug)}.png" hidden>${escapeHtml(g.victory.downloadPoster)}</a>
      </div>
      <img data-role="nng-poster-img" class="mt-3 max-w-full rounded-xl border border-line" alt="NNG Victory Poster" hidden />
    </section>

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
      <div class="flex min-w-0 flex-col gap-4">
        <article class="rounded-2xl border border-line bg-panel p-4">
          <h2 class="m-0 mb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.storyLabel)}</h2>
          <p class="m-0 text-sm leading-relaxed text-fg">${escapeHtml(level.story[locale])}</p>
        </article>

        <section class="rounded-2xl border border-accent/40 bg-panel p-4">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                data-role="nng-mode-typewriter"
                aria-pressed="true"
                class="${buttonClass} min-h-9 px-3 py-1.5 text-xs"
              >${escapeHtml(g.modeTypewriter)}</button>
              <button
                type="button"
                data-role="nng-mode-editor"
                aria-pressed="false"
                class="${ghostButtonClass} min-h-9 px-3 py-1.5 text-xs"
              >${escapeHtml(g.modeEditor)}</button>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" data-role="nng-undo" disabled class="${ghostButtonClass} min-h-8 px-2.5 py-1 text-xs disabled:opacity-45">${escapeHtml(g.undoButton)}</button>
              <button type="button" data-role="nng-reset" disabled class="${ghostButtonClass} min-h-8 px-2.5 py-1 text-xs disabled:opacity-45">${escapeHtml(g.resetButton)}</button>
            </div>
          </div>
          <p class="mt-0 mb-3 text-xs leading-relaxed text-muted">${escapeHtml(g.modeHint)}</p>

          <div data-role="nng-typewriter-panel" class="flex flex-col gap-3">
            <div class="rounded-xl border border-line bg-panel-soft p-3">
              <p class="m-0 mb-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-muted">${escapeHtml(g.liveGoalTitle)}</p>
              <pre data-role="nng-live-goal" class="m-0 overflow-auto font-mono text-[13px] leading-relaxed text-fg">${escapeHtml(level.goalPreview)}</pre>
            </div>

            <div class="rounded-xl border border-line bg-panel-soft p-3">
              <p class="m-0 mb-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-muted">${escapeHtml(g.stepsTitle)}</p>
              <ol data-role="nng-step-history" class="m-0 flex list-none flex-col gap-1 p-0 font-mono text-xs text-fg">
                <li class="text-muted">${escapeHtml(g.stepsEmpty)}</li>
              </ol>
            </div>

            <form data-role="nng-step-form" class="flex flex-wrap gap-2">
              <input
                type="text"
                data-role="nng-step-input"
                autocomplete="off"
                spellcheck="false"
                placeholder="${escapeHtml(g.stepPlaceholder)}"
                class="min-h-10 min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
              />
              <button type="submit" data-role="nng-step-submit" class="${buttonClass} shrink-0">${escapeHtml(g.stepSubmit)}</button>
            </form>

            <div data-role="nng-step-feedback" hidden class="rounded-xl border px-3 py-2 text-xs leading-relaxed"></div>
          </div>

          <details data-role="nng-editor-details" class="mt-3 border-t border-line pt-3">
            <summary class="cursor-pointer text-xs font-bold text-muted hover:text-fg">${escapeHtml(g.editorHeading)}</summary>
            <div data-role="nng-editor-host" class="mt-3">
              ${renderLeanMarkup(locale, 'compact', tPlay, undefined, { hideShare: true })}
            </div>
          </details>
        </section>
      </div>

      <aside class="flex flex-col gap-3">
        <article class="rounded-2xl border border-line bg-panel p-4">
          <h2 class="m-0 mb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.chipsTitle)}</h2>
          <p class="m-0 mb-2.5 text-xs leading-relaxed text-muted">${escapeHtml(g.chipsHint)}</p>
          <div class="flex flex-wrap gap-2">${quickChipsHtml}</div>
          <div class="mt-3 border-t border-line pt-3">
            <p class="m-0 mb-1.5 text-xs font-semibold text-muted">${escapeHtml(g.tacticsTitle)}</p>
            <div class="flex flex-wrap gap-1.5">${tacticChipsHtml}</div>
          </div>
        </article>

        <article class="rounded-2xl border border-line bg-panel p-4">
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 class="m-0 text-xs font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.lemmasTitle)}</h2>
            ${
              supportsReverse
                ? `<button type="button" data-role="nng-rw-dir" aria-pressed="false" class="${ghostButtonClass} min-h-8 px-2.5 py-1 text-[11px] font-semibold">${escapeHtml(g.rwDirForward)}</button>`
                : ''
            }
          </div>
          <p class="mt-0 mb-2.5 text-xs leading-relaxed text-muted">${escapeHtml(g.inventoryHint)}</p>
          <div class="flex flex-col gap-2">${renderInventoryLemmas(locale, level)}</div>
        </article>

        <details class="rounded-2xl border border-line bg-panel p-4">
          <summary class="cursor-pointer text-xs font-bold text-fg">${escapeHtml(g.hintsTitle(level.hints.length))}</summary>
          <p data-role="nng-hint-counter" class="mt-2 mb-2 text-[11px] text-muted">${escapeHtml(g.hintCountLabel(initialHintsShown, level.hints.length))}</p>
          <ol class="m-0 mb-3 flex list-none flex-col gap-2 p-0">${hintsHtml}</ol>
          <div class="flex flex-wrap gap-2">
            ${
              level.hints.length > 1
                ? `<button type="button" data-role="nng-next-hint" class="${ghostButtonClass} text-xs">${escapeHtml(g.nextHint)}</button>`
                : ''
            }
            <button type="button" data-role="nng-toggle-solution" class="${ghostButtonClass} text-xs">${escapeHtml(g.showSolution)}</button>
          </div>
          <pre data-role="nng-solution-code" hidden class="mt-2 overflow-auto rounded-lg border border-line bg-panel-soft p-2.5 font-mono text-xs text-fg">${escapeHtml(level.solution[locale])}</pre>
        </details>
      </aside>
    </div>

    <p class="mt-5 text-xs leading-relaxed text-muted">${escapeHtml(g.attribution)}</p>
  `;
};

const renderStepList = (
  listEl: HTMLElement | null,
  steps: readonly string[],
  emptyText: string,
) => {
  if (!listEl) return;
  if (steps.length === 0) {
    listEl.innerHTML = `<li class="text-muted">${escapeHtml(emptyText)}</li>`;
    return;
  }
  listEl.innerHTML = steps
    .map(
      (step, idx) =>
        `<li class="rounded-lg border border-ok/35 bg-ok/10 px-2.5 py-1 text-fg"><span class="mr-1.5 text-ok">${idx + 1}.</span>${escapeHtml(step)}</li>`,
    )
    .join('');
};

export const mountGameLevel = async (
  root: HTMLElement,
  locale: Locale,
  slug?: string,
): Promise<void> => {
  const level = nngLevelBySlug(slug);
  if (!level) return;

  const g = messagesFor(locale).game;
  const store = new NngProgressStore();
  const header = extractTheoremHeader(level.starter[locale]);
  const startedAt = Date.now();
  let solvedFired = false;
  let activeMode: 'typewriter' | 'editor' = 'typewriter';
  let reverseRewrite = false;
  let acceptedSteps: string[] = [];
  let isBusy = false;

  const byRole = <T extends HTMLElement>(role: string) =>
    root.querySelector<T>(`[data-role="${role}"]`);

  const promptEl = byRole('nng-runtime-prompt');
  const dismissedBarEl = byRole('nng-dismissed-bar');
  const statusEl = byRole('nng-goal-status');
  const warningEl = byRole('nng-rule-warning');
  const victoryEl = byRole('nng-victory-card');
  const unlocksEl = byRole('nng-unlocks');
  const editorHost = byRole('nng-editor-host');
  const sfxToggleEl = byRole<HTMLButtonElement>('nng-sfx-toggle');
  const typewriterPanelEl = byRole('nng-typewriter-panel');
  const editorDetailsEl = byRole<HTMLDetailsElement>('nng-editor-details');
  const modeTypewriterBtn = byRole<HTMLButtonElement>('nng-mode-typewriter');
  const modeEditorBtn = byRole<HTMLButtonElement>('nng-mode-editor');
  const undoBtn = byRole<HTMLButtonElement>('nng-undo');
  const resetBtn = byRole<HTMLButtonElement>('nng-reset');
  const liveGoalEl = byRole<HTMLPreElement>('nng-live-goal');
  const stepHistoryEl = byRole<HTMLOListElement>('nng-step-history');
  const stepFormEl = byRole<HTMLFormElement>('nng-step-form');
  const stepInputEl = byRole<HTMLInputElement>('nng-step-input');
  const stepSubmitBtn = byRole<HTMLButtonElement>('nng-step-submit');
  const stepFeedbackEl = byRole('nng-step-feedback');
  const rwDirBtn = byRole<HTMLButtonElement>('nng-rw-dir');

  const syncSfxLabel = () => {
    if (sfxToggleEl) sfxToggleEl.textContent = getSfxEnabled() ? g.sfxOn : g.sfxOff;
  };
  syncSfxLabel();
  sfxToggleEl?.addEventListener('click', () => {
    setSfxEnabled(!getSfxEnabled());
    syncSfxLabel();
  });

  // 渐进提示抽屉 + 参考写法开关
  let shownHints = Math.min(1, level.hints.length);
  const nextHintBtn = byRole<HTMLButtonElement>('nng-next-hint');
  const hintCounterEl = byRole('nng-hint-counter');
  nextHintBtn?.addEventListener('click', () => {
    shownHints = Math.min(level.hints.length, shownHints + 1);
    for (const item of root.querySelectorAll<HTMLElement>('[data-nng-hint-item]')) {
      const idx = Number(item.dataset.nngHintItem);
      item.hidden = idx >= shownHints;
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
    stepFeedbackEl.textContent = message;
    stepFeedbackEl.hidden = false;
  };

  const clearStepFeedback = () => {
    if (!stepFeedbackEl) return;
    stepFeedbackEl.hidden = true;
    stepFeedbackEl.textContent = '';
  };

  const syncControls = () => {
    renderStepList(stepHistoryEl, acceptedSteps, g.stepsEmpty);
    if (undoBtn) undoBtn.disabled = isBusy || acceptedSteps.length === 0;
    if (resetBtn) resetBtn.disabled = isBusy || (acceptedSteps.length === 0 && !solvedFired);
    if (stepSubmitBtn) {
      stepSubmitBtn.disabled = isBusy;
      stepSubmitBtn.textContent = isBusy ? g.stepChecking : g.stepSubmit;
    }
    if (stepInputEl) stepInputEl.disabled = isBusy;
  };
  syncControls();

  const syncModeUi = (mode: 'typewriter' | 'editor') => {
    activeMode = mode;
    const isTw = mode === 'typewriter';
    if (typewriterPanelEl) typewriterPanelEl.hidden = !isTw;
    if (editorDetailsEl) editorDetailsEl.open = !isTw;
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

  if (!editorHost) return;

  let panel: LeanPanel;
  try {
    const { createLeanPanel } = await import('../components/lean-panel');
    let latestGoalText = '';

    const markCleared = (codeChars: number) => {
      if (warningEl) {
        warningEl.hidden = true;
        warningEl.textContent = '';
      }
      if (statusEl) {
        statusEl.textContent = g.statusCleared;
        statusEl.className =
          'rounded-full border border-ok bg-ok/15 px-3 py-1 font-mono text-xs font-bold text-ok animate-pulse';
      }
      if (liveGoalEl) liveGoalEl.textContent = g.statusCleared;
      if (!solvedFired) {
        solvedFired = true;
        store.recordClear(level.slug, {
          codeChars,
          elapsedMs: Date.now() - startedAt,
        });
        launchConfettiBurst(victoryEl ?? root);
        playArcadeSound('victory');
      }
      if (unlocksEl) unlocksEl.innerHTML = renderUnlockLines(locale, level);
      if (victoryEl) victoryEl.hidden = false;
    };

    const evaluateFreeEditorState = (diagnostics: LspDiagnostic[]) => {
      const code = panel.getCode();
      const validation = validateNngProof(level, code, diagnostics, locale);
      if (validation.ok) {
        markCleared(validation.codeChars);
        return;
      }

      if (victoryEl) victoryEl.hidden = true;
      if (validation.reason === 'forbidden-tactic' && validation.token) {
        if (warningEl) {
          warningEl.textContent = g.statusForbidden(validation.token);
          warningEl.hidden = false;
        }
      } else if (validation.reason === 'locked-tactic' && validation.token) {
        if (warningEl) {
          warningEl.textContent = g.statusLocked(validation.token);
          warningEl.hidden = false;
        }
      } else if (warningEl) {
        warningEl.hidden = true;
        warningEl.textContent = '';
      }

      const remaining = countGoalTargets(latestGoalText);
      if (statusEl) {
        statusEl.textContent = remaining > 0 ? g.statusGoalRemaining(remaining) : g.statusWaiting;
        statusEl.className =
          'rounded-full border border-line bg-panel-soft px-3 py-1 font-mono text-xs font-semibold text-muted';
      }
    };

    panel = createLeanPanel(editorHost, {
      variant: 'compact',
      code: level.starter[locale],
      locale,
      autoStart: false,
      startImmediately: false,
      draftKey: draftKeyFor(`nng-${level.slug}`),
      hiddenPrefix: buildLevelPrelude(level.slug),
      hideShare: true,
      onGoal: (text) => {
        latestGoalText = text;
        if (liveGoalEl && !solvedFired && activeMode === 'editor' && text.trim()) {
          liveGoalEl.textContent = text;
        }
        const remaining = countGoalTargets(text);
        if (statusEl && !solvedFired) {
          statusEl.textContent = remaining > 0 ? g.statusGoalRemaining(remaining) : g.statusWaiting;
        }
      },
      onDiagnostics: (diagnostics) => {
        if (!isBusy) evaluateFreeEditorState(diagnostics);
      },
    });

    const submitTypewriterStep = async (rawCandidate: string) => {
      if (isBusy) return;
      const trimmed = rawCandidate.trim();
      if (!trimmed) return;

      if (!panel.isReady()) {
        if (readNngRuntimeAck() !== 'accepted' && promptEl) promptEl.hidden = false;
        showStepFeedback('info', g.runtimeNeededToast);
        return;
      }

      const attempt = applyCandidateStep(header, acceptedSteps, trimmed);
      if (attempt.duplicate) {
        showStepFeedback('info', g.stepDuplicate);
        return;
      }

      const previousCode = assembleProofFromSteps(header, acceptedSteps);
      isBusy = true;
      syncControls();
      try {
        const diagnostics = await panel.run(attempt.code);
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
          acceptedSteps = attempt.nextSteps;
          if (stepInputEl) stepInputEl.value = '';
          clearStepFeedback();
          markCleared(outcome.codeChars);
          return;
        }

        if (outcome.kind === 'progressed') {
          acceptedSteps = attempt.nextSteps;
          if (stepInputEl) stepInputEl.value = '';
          if (liveGoalEl && outcome.goalText) liveGoalEl.textContent = outcome.goalText;
          showStepFeedback('ok', g.stepAccepted);
          playArcadeSound('click');
          return;
        }

        // 未通过校验：安全回滚编辑器源码，绝不破坏此前已经通过的证明步骤
        panel.setCode(previousCode);
        showStepFeedback('warn', outcome.message);
        playArcadeSound('alert');
      } catch (error) {
        panel.setCode(previousCode);
        const msg = error instanceof Error ? error.message : String(error);
        showStepFeedback('warn', msg);
      } finally {
        isBusy = false;
        syncControls();
      }
    };

    const handleQuickOrLemmaAction = (snippet: string) => {
      if (activeMode === 'typewriter') {
        void submitTypewriterStep(snippet);
        return;
      }
      const next = safeApplyEditorSnippet(panel.getCode(), snippet);
      if (!next.changed) {
        showStepFeedback('info', g.stepDuplicate);
        return;
      }
      panel.setCode(next.code, { focus: true });
      playArcadeSound('click');
    };

    stepFormEl?.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!stepInputEl) return;
      void submitTypewriterStep(stepInputEl.value);
    });

    undoBtn?.addEventListener('click', () => {
      if (isBusy || acceptedSteps.length === 0) return;
      acceptedSteps = acceptedSteps.slice(0, -1);
      solvedFired = false;
      if (victoryEl) victoryEl.hidden = true;
      clearStepFeedback();
      const reverted = assembleProofFromSteps(header, acceptedSteps);
      syncControls();
      if (!panel.isReady()) {
        panel.setCode(reverted);
        if (liveGoalEl) liveGoalEl.textContent = level.goalPreview;
        return;
      }
      isBusy = true;
      syncControls();
      void panel
        .run(reverted)
        .then((diags) => {
          const outcome = evaluateTypewriterStep(
            level,
            acceptedSteps.at(-1) ?? '',
            reverted,
            diags,
            locale,
            g.statusForbidden,
            g.statusLocked,
          );
          if (liveGoalEl) {
            liveGoalEl.textContent =
              outcome.kind === 'progressed' && outcome.goalText
                ? outcome.goalText
                : level.goalPreview;
          }
          if (statusEl) {
            statusEl.textContent = g.statusWaiting;
            statusEl.className =
              'rounded-full border border-line bg-panel-soft px-3 py-1 font-mono text-xs font-semibold text-muted';
          }
        })
        .catch(() => {
          panel.setCode(reverted);
        })
        .finally(() => {
          isBusy = false;
          syncControls();
        });
    });

    resetBtn?.addEventListener('click', () => {
      if (isBusy) return;
      acceptedSteps = [];
      solvedFired = false;
      if (stepInputEl) stepInputEl.value = '';
      if (victoryEl) victoryEl.hidden = true;
      if (warningEl) warningEl.hidden = true;
      if (liveGoalEl) liveGoalEl.textContent = level.goalPreview;
      if (statusEl) {
        statusEl.textContent = g.statusWaiting;
        statusEl.className =
          'rounded-full border border-line bg-panel-soft px-3 py-1 font-mono text-xs font-semibold text-muted';
      }
      clearStepFeedback();
      const freshCode = level.starter[locale];
      panel.setCode(freshCode);
      if (panel.isReady()) void panel.run(freshCode).catch(() => {});
      syncControls();
    });

    for (const chipBtn of root.querySelectorAll<HTMLButtonElement>('[data-nng-chip]')) {
      chipBtn.addEventListener('click', () => {
        const index = Number(chipBtn.dataset.nngChip);
        const item = level.quickChips[index];
        if (!item) return;
        handleQuickOrLemmaAction(item.snippet);
      });
    }

    for (const lemmaBtn of root.querySelectorAll<HTMLButtonElement>('[data-nng-lemma]')) {
      lemmaBtn.addEventListener('click', () => {
        const name = lemmaBtn.dataset.nngLemma;
        if (!name) return;
        handleQuickOrLemmaAction(buildLemmaRewrite(name, reverseRewrite));
      });
    }

    const posterBtn = byRole<HTMLButtonElement>('nng-poster-btn');
    const posterImg = byRole<HTMLImageElement>('nng-poster-img');
    const posterDl = byRole<HTMLAnchorElement>('nng-poster-dl');
    posterBtn?.addEventListener('click', () => {
      const rec = store.get(level.slug);
      const url = renderVictoryPosterDataUrl({
        locale,
        mode: 'classic',
        title: level.title[locale],
        rank: 'S',
        badgesText: level.unlocksLemma ?? level.theoremName,
        tiersText: nngWorldById(level.world)?.title[locale] ?? level.world,
        bestChars: rec.bestChars ?? 0,
        elapsedLabel: `${Math.max(1, Math.round((Date.now() - startedAt) / 1000))}s`,
        nickname: getArcadeNickname() || 'Learner',
        siteUrl:
          typeof location !== 'undefined' ? location.origin : 'https://criticalthinking.de5.net',
      });
      if (!url || !posterImg) return;
      posterImg.src = url;
      posterImg.hidden = false;
      if (posterDl) {
        posterDl.href = url;
        posterDl.hidden = false;
      }
    });

    const startRuntimeWithAck = () => {
      setNngRuntimeAck('accepted');
      if (promptEl) promptEl.hidden = true;
      if (dismissedBarEl) dismissedBarEl.hidden = true;
      clearStepFeedback();
      void panel.start();
    };

    byRole<HTMLButtonElement>('nng-runtime-start')?.addEventListener('click', startRuntimeWithAck);
    byRole<HTMLButtonElement>('nng-runtime-reopen')?.addEventListener('click', startRuntimeWithAck);
    byRole<HTMLButtonElement>('nng-runtime-dismiss')?.addEventListener('click', () => {
      setNngRuntimeAck('dismissed');
      if (promptEl) promptEl.hidden = true;
      if (dismissedBarEl) dismissedBarEl.hidden = false;
    });

    const ack = readNngRuntimeAck();
    if (ack === 'accepted') {
      if (promptEl) promptEl.hidden = true;
      if (dismissedBarEl) dismissedBarEl.hidden = true;
      void panel.start();
    } else if (ack === 'dismissed') {
      if (promptEl) promptEl.hidden = true;
      if (dismissedBarEl) dismissedBarEl.hidden = false;
    } else {
      if (promptEl) promptEl.hidden = false;
      if (dismissedBarEl) dismissedBarEl.hidden = true;
    }
  } catch {
    showEditorLoadFailure(editorHost, messagesFor(locale).playground, () => {
      void mountGameLevel(root, locale, slug);
    });
  }
};
