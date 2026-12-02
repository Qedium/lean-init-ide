/* eslint-disable max-lines -- 单关三栏舞台模板与交互绑定高度内聚，强拆会割裂 NNG4 交互语义。 */
/**
 * 自然数游戏（NNG 改编版）单关 NNG4 三栏交互舞台与防呆单步护航视图：
 * - 左栏：关卡使命故事（支持内联代码高亮）、定理签名卡片与渐进式提示；
 * - 中栏：NNG4 标志性 Proof Timeline（初始目标 → 已通过步骤 + 一键回到该步前 → 收缩后的当前目标 → 通关绿卡）
 *        与底部指令栏；通关后硬锁定出招区防止连点刷出重复代码，同时保留 `</> 自由编辑` 切换；
 * - 右栏：NNG4 可点击 Inventory（允许战术 / 正反向可切换已解锁定理 / 推荐连招）。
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
import { unlockedAchievementTitles, unlockedGameAchievements } from '../game-achievements';
import { renderLeanMarkup, showEditorLoadFailure } from '../components/lean-markup';
import type { LeanPanel } from '../components/lean-panel';
import { buttonClass, ghostButtonClass, toolbarButtonClass } from '../components/ui';
import { draftKeyFor } from '../draft';
import { messagesFor, type Locale } from '../i18n';
import type { LspDiagnostic } from '../lean-session';
import {
  buildGamePreludeForLevel,
  gameAnchorId,
  gameLevelBySlug,
  gameWorldById,
  nextGameLevel,
  prevGameLevel,
} from '../game-registry';
import { gameLevelPath, gamePath } from '../nng-levels';
import type { NngTacticId } from '../nng-level-types';
import { NngProgressStore, readNngRuntimeAck, setNngRuntimeAck } from '../nng-progress';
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
import { validateNngProof } from '../nng-validator';
import { renderNotFound } from '../page-meta';
import { escapeHtml } from './html';
import {
  renderGameMarkdown,
  renderInlineCode,
  renderInventoryFilter,
  renderInventoryLemmas,
  renderInventoryTactics,
  renderNewUnlockCards,
  renderProofTimeline,
  renderUnlockLines,
} from './nng-level-markup';

/** 自由编辑模式下的防呆片段写入（单步模式会走真实校验护航流程）。 */
export const applyNngChipSnippet = (currentCode: string, snippet: string): string =>
  safeApplyEditorSnippet(currentCode, snippet).code;

const IDLE_STATUS_CLASS =
  'rounded-full border border-line bg-panel-soft px-3 py-1 font-mono text-xs font-semibold text-muted';
const CLEARED_STATUS_CLASS =
  'rounded-full border border-ok bg-ok/15 px-3 py-1 font-mono text-xs font-bold text-ok';

/** 常用 Lean 符号辅助条：一键插入单步指令框或自由编辑器光标处。 */
const LEAN_SYMBOLS = ['←', '⊢', '∀', '∃', '∈', '∪', '∩', '⊆'] as const;

export const renderGameLevel = (locale: Locale, slug?: string): string => {
  const level = gameLevelBySlug(slug);
  if (!level) return renderNotFound(locale);
  const world = gameWorldById(level.world)!;
  const g = messagesFor(locale).game;
  const tPlay = messagesFor(locale).playground;
  const prev = prevGameLevel(level.slug);
  const next = nextGameLevel(level.slug);
  const supportsReverse = level.allowedTactics.includes('rw_rev');
  const theoremSignature = extractTheoremHeader(level.starter[locale]).replace(/\s*:=\s*by$/, '');

  const quickChipsHtml = level.quickChips
    .map(
      (item, index) => `
      <button
        type="button"
        data-nng-chip="${index}"
        class="${toolbarButtonClass} border-accent/40 bg-panel-soft text-xs hover:border-accent hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-45"
      >${escapeHtml(item.label[locale])}</button>`,
    )
    .join('');

  const visibleHintCount = level.hints.filter((hint) => !hint.hidden).length;
  const initialHintsShown = Math.max(1, Math.min(visibleHintCount, level.hints.length));

  const hintsHtml = level.hints
    .map(
      (hint, idx) =>
        `<li data-nng-hint-item="${idx}"${idx >= initialHintsShown ? ' hidden' : ''} class="rounded-lg border border-line bg-panel-soft px-3 py-2 text-xs leading-relaxed text-fg">${idx + 1}. ${renderInlineCode(hint.text[locale])}</li>`,
    )
    .join('');

  const newUnlockCards = renderNewUnlockCards(locale, level);

  return `
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <a href="${gamePath(locale)}#${gameAnchorId(level.game)}" class="${ghostButtonClass} text-xs">${escapeHtml(g.backToMap)}</a>
        <span class="rounded-full border border-accent/35 bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-bold text-accent">${escapeHtml(world.title[locale])}</span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-role="nng-sfx-toggle" class="${ghostButtonClass} text-xs">${escapeHtml(g.sfxOn)}</button>
        ${prev ? `<a href="${gameLevelPath(locale, prev.slug)}" class="${ghostButtonClass} text-xs">${escapeHtml(g.prevLevel)}</a>` : ''}
        ${next ? `<a href="${gameLevelPath(locale, next.slug)}" class="${ghostButtonClass} text-xs">${escapeHtml(g.nextLevel)}</a>` : ''}
      </div>
    </div>

    <section class="mb-4">
      <h1 class="m-0 mb-2 text-[clamp(22px,3vw,30px)] tracking-[-0.02em]">${escapeHtml(level.title[locale])}</h1>
      <div class="flex flex-wrap items-center gap-2">
        <span data-role="nng-goal-status" class="${IDLE_STATUS_CLASS}">${escapeHtml(g.statusWaiting)}</span>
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
      <div data-role="nng-achievement-badges" hidden class="mb-3 flex flex-wrap gap-1.5"></div>
      ${
        level.conclusion[locale]
          ? `<details class="mb-3 rounded-xl border border-line bg-panel px-3 py-2">
              <summary class="cursor-pointer text-xs font-bold text-fg">${escapeHtml(g.conclusionTitle)}</summary>
              <div class="mt-2">${renderGameMarkdown(level.conclusion[locale])}</div>
            </details>`
          : ''
      }
      <div class="flex flex-wrap items-center gap-2">
        ${next ? `<a data-role="nng-next-cta" href="${gameLevelPath(locale, next.slug)}" class="${buttonClass}">${escapeHtml(g.victory.nextButton)}</a>` : ''}
        <button type="button" data-role="nng-poster-btn" class="${ghostButtonClass}">${escapeHtml(g.victory.posterButton)}</button>
        <a data-role="nng-poster-dl" class="${ghostButtonClass}" download="lean-nng-${escapeHtml(level.slug)}.png" hidden>${escapeHtml(g.victory.downloadPoster)}</a>
      </div>
      <img data-role="nng-poster-img" class="mt-3 max-w-full rounded-xl border border-line" alt="NNG Victory Poster" hidden />
    </section>

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(230px,280px)_minmax(0,1fr)_minmax(240px,300px)]">
      <aside class="flex min-w-0 flex-col gap-3">
        <article class="rounded-2xl border border-line bg-panel p-4">
          <h2 class="m-0 mb-2 text-xs font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.storyLabel)}</h2>
          <div data-role="nng-story" class="m-0 mb-3 text-sm leading-relaxed text-fg">${renderGameMarkdown(level.story[locale])}</div>
          <div class="rounded-xl border border-line bg-panel-soft p-2.5">
            <pre class="m-0 whitespace-pre-wrap font-mono text-xs leading-relaxed text-accent">${escapeHtml(theoremSignature)}</pre>
          </div>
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

      <section class="flex min-w-0 flex-col rounded-2xl border border-accent/40 bg-panel p-4">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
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

        <div data-role="nng-typewriter-panel" class="flex flex-1 flex-col gap-3">
          <div
            data-role="nng-timeline"
            class="flex max-h-[540px] flex-col gap-2.5 overflow-y-auto pr-0.5"
          >${renderProofTimeline(level.goalPreview, [], false, g)}</div>

          <div data-role="nng-step-feedback" hidden class="rounded-xl border px-3 py-2 text-xs leading-relaxed"></div>

          <form data-role="nng-step-form" class="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <span class="font-mono text-sm font-bold text-accent" aria-hidden="true">&gt;</span>
            <input
              type="text"
              data-role="nng-step-input"
              autocomplete="off"
              spellcheck="false"
              placeholder="${escapeHtml(g.stepPlaceholder)}"
              class="min-h-10 min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none disabled:opacity-50"
            />
            <button type="submit" data-role="nng-step-submit" class="${buttonClass} shrink-0 disabled:opacity-50">${escapeHtml(g.stepSubmit)}</button>
          </form>

          <div
            data-role="nng-cleared-bar"
            hidden
            class="mt-auto flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ok/45 bg-ok/10 px-3.5 py-2.5"
          >
            <span class="text-xs font-medium text-ok">${escapeHtml(g.clearedLockedBanner)}</span>
            <div class="flex flex-wrap items-center gap-2">
              ${next ? `<a href="${gameLevelPath(locale, next.slug)}" class="${buttonClass} min-h-8 px-3 py-1 text-xs">${escapeHtml(g.victory.nextButton)}</a>` : ''}
              <button type="button" data-role="nng-replay-btn" class="${ghostButtonClass} min-h-8 px-2.5 py-1 text-xs">${escapeHtml(g.replayButton)}</button>
            </div>
          </div>
        </div>

        <div data-role="nng-editor-panel" hidden class="flex flex-col gap-2">
          <p class="m-0 text-xs font-bold text-muted">${escapeHtml(g.editorHeading)}</p>
          <div data-role="nng-editor-host">
            ${renderLeanMarkup(locale, 'compact', tPlay, undefined, { hideShare: true })}
          </div>
        </div>

        <div data-role="nng-symbol-bar" class="mt-3 border-t border-line pt-3">
          <p class="m-0 mb-2 text-[11px] font-bold text-muted">${escapeHtml(g.multiGame.symbolBarTitle)}</p>
          <div class="flex flex-wrap gap-1.5">
            ${LEAN_SYMBOLS.map(
              (symbol) => `<button
                type="button"
                data-nng-symbol="${escapeHtml(symbol)}"
                class="min-h-8 min-w-8 cursor-pointer rounded-lg border border-line bg-panel-soft px-2 py-1 font-mono text-xs font-semibold text-fg transition hover:border-accent hover:bg-accent-soft"
              >${escapeHtml(symbol)}</button>`,
            ).join('')}
          </div>
          <p class="mt-2 mb-0 text-[11px] leading-relaxed text-muted">${escapeHtml(g.multiGame.shortcutsHint)}</p>
        </div>
      </section>

      <aside class="flex min-w-0 flex-col gap-3">
        <article class="rounded-2xl border border-line bg-panel p-4">
          <h2 class="m-0 mb-1 text-xs font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.tacticsTitle)}</h2>
          <p class="mt-0 mb-2.5 text-[11px] leading-relaxed text-muted">${escapeHtml(g.tacticsClickHint)}</p>
          <div class="flex flex-wrap gap-1.5">${renderInventoryTactics(level)}</div>
        </article>

        <article class="rounded-2xl border border-line bg-panel p-4">
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 class="m-0 text-xs font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.lemmasTitle)} <span data-role="nng-theorem-tab" class="ml-1 rounded border border-line px-1 font-mono text-[10px] text-accent">${escapeHtml(level.theoremTab)}</span></h2>
            ${
              supportsReverse
                ? `<button type="button" data-role="nng-rw-dir" aria-pressed="false" class="${ghostButtonClass} min-h-8 px-2.5 py-1 text-[11px] font-semibold">${escapeHtml(g.rwDirForward)}</button>`
                : ''
            }
          </div>
          <p class="mt-0 mb-2.5 text-xs leading-relaxed text-muted">${escapeHtml(g.inventoryHint)}</p>
          ${renderInventoryFilter(locale, level)}
          <div data-role="nng-lemma-list" class="flex flex-col gap-2">${renderInventoryLemmas(locale, level)}</div>
          <p data-role="nng-lemma-empty" hidden class="mt-2 mb-0 text-xs text-muted">${escapeHtml(g.multiGame.inventoryNoMatch)}</p>
        </article>

        ${
          newUnlockCards
            ? `<article class="rounded-2xl border border-line bg-panel p-4">
          <h2 class="m-0 mb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.newUnlocksTitle)}</h2>
          <div class="flex flex-col gap-2">${newUnlockCards}</div>
        </article>`
            : ''
        }

        ${
          level.quickChips.length > 0
            ? `<article class="rounded-2xl border border-line bg-panel p-4">
          <h2 class="m-0 mb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.chipsTitle)}</h2>
          <p class="m-0 mb-2.5 text-xs leading-relaxed text-muted">${renderInlineCode(g.chipsHint)}</p>
          <div class="flex flex-wrap gap-2">${quickChipsHtml}</div>
        </article>`
            : ''
        }
      </aside>
    </div>

    <p class="mt-5 text-xs leading-relaxed text-muted">${escapeHtml(g.attribution)}</p>
  `;
};

const syncActionLockState = (
  root: HTMLElement,
  disabled: boolean,
  cleared: boolean,
  stepFormEl: HTMLFormElement | null,
  clearedBarEl: HTMLElement | null,
) => {
  if (stepFormEl) stepFormEl.hidden = cleared;
  if (clearedBarEl) clearedBarEl.hidden = !cleared;
  const actionButtons = root.querySelectorAll<HTMLButtonElement>(
    '[data-nng-chip], [data-nng-lemma], [data-nng-tactic]',
  );
  for (const btn of actionButtons) {
    btn.disabled = disabled;
  }
};

export const mountGameLevel = async (
  root: HTMLElement,
  locale: Locale,
  slug?: string,
): Promise<void> => {
  const level = gameLevelBySlug(slug);
  if (!level) return;

  const g = messagesFor(locale).game;
  const store = new NngProgressStore();
  const header = extractTheoremHeader(level.starter[locale]);
  const startedAt = Date.now();
  let solvedFired = false;
  let activeMode: 'typewriter' | 'editor' = 'typewriter';
  let reverseRewrite = false;
  let timelineEntries: TimelineEntry[] = [];
  let isBusy = false;

  const byRole = <T extends HTMLElement>(role: string) =>
    root.querySelector<T>(`[data-role="${role}"]`);

  const promptEl = byRole('nng-runtime-prompt');
  const dismissedBarEl = byRole('nng-dismissed-bar');
  const statusEl = byRole('nng-goal-status');
  const warningEl = byRole('nng-rule-warning');
  const victoryEl = byRole('nng-victory-card');
  const unlocksEl = byRole('nng-unlocks');
  const achievementBadgesEl = byRole('nng-achievement-badges');
  const editorHost = byRole('nng-editor-host');
  const sfxToggleEl = byRole<HTMLButtonElement>('nng-sfx-toggle');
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

  const syncSfxLabel = () => {
    if (sfxToggleEl) sfxToggleEl.textContent = getSfxEnabled() ? g.sfxOn : g.sfxOff;
  };
  syncSfxLabel();
  sfxToggleEl?.addEventListener('click', () => {
    setSfxEnabled(!getSfxEnabled());
    syncSfxLabel();
  });

  // 渐进提示抽屉 + 参考写法开关
  const visibleHintCount = level.hints.filter((hint) => !hint.hidden).length;
  let shownHints = Math.max(1, Math.min(visibleHintCount, level.hints.length));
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
    stepFeedbackEl.innerHTML = renderInlineCode(message);
    stepFeedbackEl.hidden = false;
  };

  const clearStepFeedback = () => {
    if (!stepFeedbackEl) return;
    stepFeedbackEl.hidden = true;
    stepFeedbackEl.textContent = '';
  };

  const renderTimeline = () => {
    if (!timelineEl) return;
    timelineEl.innerHTML = renderProofTimeline(level.goalPreview, timelineEntries, solvedFired, g);
    timelineEl.scrollTop = timelineEl.scrollHeight;
  };

  const syncControls = () => {
    renderTimeline();
    if (undoBtn) undoBtn.disabled = isBusy || timelineEntries.length === 0;
    if (resetBtn) resetBtn.disabled = isBusy || (timelineEntries.length === 0 && !solvedFired);
    if (stepSubmitBtn) {
      stepSubmitBtn.disabled = isBusy || solvedFired;
      stepSubmitBtn.textContent = isBusy ? g.stepChecking : g.stepSubmit;
    }
    if (stepInputEl) stepInputEl.disabled = isBusy || solvedFired;
    syncActionLockState(root, isBusy || solvedFired, solvedFired, stepFormEl, clearedBarEl);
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
        statusEl.className = CLEARED_STATUS_CLASS;
      }
      const newlySolved = !solvedFired;
      solvedFired = true;
      if (newlySolved) {
        store.recordClear(level.slug, {
          codeChars,
          elapsedMs: Date.now() - startedAt,
        });
        const achievements = unlockedGameAchievements(store.read());
        if (achievementBadgesEl) {
          achievementBadgesEl.innerHTML = achievements
            .map(
              (achievement) =>
                `<span class="rounded-full border border-ok/45 bg-ok/10 px-2 py-0.5 font-mono text-[10px] font-bold text-ok">${escapeHtml(
                  achievement.title[locale],
                )}</span>`,
            )
            .join('');
          achievementBadgesEl.hidden = achievements.length === 0;
        }
        launchConfettiBurst(victoryEl ?? root);
        playArcadeSound('victory');
      }
      if (unlocksEl) unlocksEl.innerHTML = renderUnlockLines(locale, level);
      if (victoryEl) victoryEl.hidden = false;
      syncControls();
    };

    const evaluateFreeEditorState = (diagnostics: LspDiagnostic[]) => {
      const code = panel.getCode();
      const validation = validateNngProof(level, code, diagnostics, locale);
      if (validation.ok) {
        markCleared(validation.codeChars);
        return;
      }

      if (solvedFired) {
        solvedFired = false;
        syncControls();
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
        statusEl.className = IDLE_STATUS_CLASS;
      }
    };

    panel = createLeanPanel(editorHost, {
      variant: 'compact',
      code: level.starter[locale],
      locale,
      autoStart: false,
      startImmediately: false,
      draftKey: draftKeyFor(`nng-${level.slug}`),
      hiddenPrefix: buildGamePreludeForLevel(level.slug),
      hideShare: true,
      onGoal: (text) => {
        latestGoalText = text;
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
      if (isBusy || solvedFired) return;
      const trimmed = rawCandidate.trim();
      if (!trimmed) return;

      if (!panel.isReady()) {
        if (readNngRuntimeAck() !== 'accepted') {
          if (promptEl) promptEl.hidden = false;
          showStepFeedback('info', g.runtimeNeededToast);
          return;
        }
        isBusy = true;
        syncControls();
        showStepFeedback('info', g.stepChecking);
        try {
          const ready = (await panel.whenReady()) || (await panel.start());
          if (!ready || !panel.isReady()) {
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
          timelineEntries = [...timelineEntries, { tactic: trimmed, goalAfter: '' }];
          if (stepInputEl) stepInputEl.value = '';
          clearStepFeedback();
          markCleared(outcome.codeChars);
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

    const rewindToLength = async (targetLength: number) => {
      if (isBusy) return;
      timelineEntries = timelineEntries.slice(0, Math.max(0, targetLength));
      solvedFired = false;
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
      if (!panel.isReady()) {
        panel.setCode(reverted);
        return;
      }
      isBusy = true;
      syncControls();
      try {
        await panel.run(reverted);
      } catch {
        panel.setCode(reverted);
      } finally {
        isBusy = false;
        syncControls();
      }
    };

    const resetLevel = () => {
      if (isBusy) return;
      timelineEntries = [];
      solvedFired = false;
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
      panel.setCode(freshCode);
      if (panel.isReady()) void panel.run(freshCode).catch(() => {});
      syncControls();
    };

    const handleQuickOrLemmaAction = (snippet: string) => {
      if (isBusy || solvedFired) return;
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
      if (timelineEntries.length === 0) return;
      void rewindToLength(timelineEntries.length - 1);
    });

    timelineEl?.addEventListener('click', (event) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>(
        '[data-nng-rewind]',
      );
      if (!target) return;
      const idx = Number(target.dataset.nngRewind);
      if (!Number.isFinite(idx)) return;
      void rewindToLength(idx);
    });

    resetBtn?.addEventListener('click', resetLevel);
    replayBtn?.addEventListener('click', resetLevel);

    for (const tacBtn of root.querySelectorAll<HTMLButtonElement>('[data-nng-tactic]')) {
      tacBtn.addEventListener('click', () => {
        if (isBusy || solvedFired) return;
        const tac = tacBtn.dataset.nngTactic as NngTacticId | undefined;
        if (!tac) return;
        const action = resolveTacticInventoryAction(tac, level);
        if (action.mode === 'toggle-reverse') {
          rwDirBtn?.click();
          return;
        }
        if (action.mode === 'prefill') {
          if (activeMode === 'typewriter' && stepInputEl) {
            stepInputEl.value = action.value;
            stepInputEl.focus();
            if (action.value === 'rw []') stepInputEl.setSelectionRange(4, 4);
            return;
          }
          handleQuickOrLemmaAction(action.value);
          return;
        }
        handleQuickOrLemmaAction(action.value);
      });
    }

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

    // 定理库即时搜索 + 标签过滤：已解锁定理较多时快速锁定候选引理。
    const TAG_INACTIVE_CLASS =
      'min-h-7 cursor-pointer rounded-full border border-line bg-panel-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-muted transition hover:border-accent hover:text-fg';
    const TAG_ACTIVE_CLASS =
      'min-h-7 cursor-pointer rounded-full border border-accent/45 bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-bold text-accent transition';
    const lemmaCards = Array.from(root.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'));
    const lemmaSearchEl = byRole<HTMLInputElement>('nng-lemma-search');
    const lemmaEmptyEl = byRole('nng-lemma-empty');
    const lemmaTagBtns = Array.from(
      root.querySelectorAll<HTMLButtonElement>('[data-nng-lemma-tag]'),
    );
    let activeLemmaTag = 'all';
    const applyLemmaFilter = () => {
      const query = lemmaSearchEl?.value.trim().toLowerCase() ?? '';
      let visible = 0;
      for (const card of lemmaCards) {
        const tags = (card.dataset.nngLemmaTags ?? '').split(' ').filter(Boolean);
        const haystack = card.dataset.nngLemmaSearch ?? '';
        const matchesTag = activeLemmaTag === 'all' || tags.includes(activeLemmaTag);
        const matchesQuery = query === '' || haystack.includes(query);
        const show = matchesTag && matchesQuery;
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

    // Lean 符号辅助条：单步模式写入指令框，自由编辑模式插入编辑器光标处。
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
      panel.insert(symbol);
    };
    for (const symbolBtn of root.querySelectorAll<HTMLButtonElement>('[data-nng-symbol]')) {
      symbolBtn.addEventListener('click', () =>
        insertLeanSymbol(symbolBtn.dataset.nngSymbol ?? ''),
      );
    }

    // Lean4Game 风格快捷键：执行一步 / 撤销 / 返回地图。
    root.addEventListener('keydown', (event) => {
      if (event.altKey && event.key === 'ArrowLeft') {
        event.preventDefault();
        window.location.href = gamePath(locale);
        return;
      }
      const accel = event.ctrlKey || event.metaKey;
      if (!accel) return;
      const key = event.key.toLowerCase();
      if (key === 'enter') {
        event.preventDefault();
        if (activeMode === 'typewriter') {
          if (stepInputEl) void submitTypewriterStep(stepInputEl.value);
        } else if (!isBusy && !solvedFired) {
          void panel.run(panel.getCode()).catch(() => {});
        }
        return;
      }
      if (key === 'z' && activeMode === 'typewriter') {
        const target = event.target as HTMLElement | null;
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
        if (timelineEntries.length === 0) return;
        event.preventDefault();
        void rewindToLength(timelineEntries.length - 1);
      }
    });

    const posterBtn = byRole<HTMLButtonElement>('nng-poster-btn');
    const posterImg = byRole<HTMLImageElement>('nng-poster-img');
    const posterDl = byRole<HTMLAnchorElement>('nng-poster-dl');
    posterBtn?.addEventListener('click', () => {
      const rec = store.get(level.slug);
      const achievementBadges = unlockedAchievementTitles(store.read(), locale);
      const url = renderVictoryPosterDataUrl({
        locale,
        mode: 'classic',
        title: level.title[locale],
        rank: 'S',
        badgesText:
          achievementBadges.length > 0
            ? achievementBadges.join(' · ')
            : (level.unlocksTheorems[0]?.name ??
              level.unlocksDefinitions[0]?.name ??
              level.theoremName),
        tiersText: gameWorldById(level.world)?.title[locale] ?? level.world,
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
