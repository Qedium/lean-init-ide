/**
 * 自然数与多游戏单关 NNG4 三栏交互舞台纯 HTML 渲染模板。
 */
import { renderAlertSlot, renderLeanMarkup } from '../components/lean-markup';
import { buttonClass, ghostButtonClass } from '../components/ui';
import {
  gameAnchorId,
  gameLevelBySlug,
  gameWorldById,
  nextGameLevel,
  prevGameLevel,
} from '../games/game-registry';
import { coreMessagesFor, type Locale } from '../i18n/core';
import { nngMessagesFor } from '../i18n/nng';
import { gameLevelPath, gamePath } from '../games/nng-levels';
import { extractTheoremHeader } from '../games/nng-typewriter';
import { renderNotFound } from '../site/page-meta';
import { escapeHtml } from './html';
import {
  renderGameMarkdown,
  renderInlineCode,
  renderInventoryFilter,
  renderInventoryLemmas,
  renderInventoryTactics,
  renderNewUnlockCards,
  renderProofTimeline,
} from './nng-level-markup';

export const IDLE_STATUS_CLASS =
  'rounded-full border border-line bg-panel-soft px-3 py-1 font-mono text-xs font-semibold text-muted';
export const LOADING_STATUS_CLASS =
  'rounded-full border border-warn/45 bg-warn/10 px-3 py-1 font-mono text-xs font-semibold text-warn';
export const ERROR_STATUS_CLASS =
  'rounded-full border border-err/45 bg-err/10 px-3 py-1 font-mono text-xs font-semibold text-err';
export const CLEARED_STATUS_CLASS =
  'rounded-full border border-ok bg-ok/15 px-3 py-1 font-mono text-xs font-bold text-ok';

/** 常用 Lean 符号辅助条：一键插入单步指令框或自由编辑器光标处。 */
const LEAN_SYMBOLS = ['←', '⊢', '∀', '∃', '∈', '∪', '∩', '⊆'] as const;

export const renderGameLevel = (locale: Locale, slug?: string): string => {
  const level = gameLevelBySlug(slug);
  if (!level) return renderNotFound(locale);
  const world = gameWorldById(level.world)!;
  const g = nngMessagesFor(locale);
  const tPlay = coreMessagesFor(locale).playground;
  const prev = prevGameLevel(level.slug);
  const next = nextGameLevel(level.slug);
  const supportsReverse = level.allowedTactics.includes('rw_rev');
  const theoremSignature = extractTheoremHeader(level.starter[locale]).replace(/\s*:=\s*by$/, '');

  const mapHref = `${gamePath(locale)}#${gameAnchorId(level.game)}`;
  const victoryPrimaryCta = next
    ? { href: gameLevelPath(locale, next.slug), label: g.victory.nextButton, isFinal: false }
    : { href: mapHref, label: g.victory.allClearCta, isFinal: true };

  const visibleHintCount = level.hints.filter((hint) => !hint.hidden).length;
  const initialHintsShown = Math.max(1, Math.min(visibleHintCount, level.hints.length));

  const hintsHtml = level.hints
    .map(
      (hint, idx) =>
        `<li data-nng-hint-item="${idx}"${idx >= initialHintsShown ? ' hidden' : ''} class="rounded-lg border border-line bg-panel-soft px-3 py-2 text-xs leading-relaxed text-fg">${idx + 1}. ${renderInlineCode(hint.text[locale])}</li>`,
    )
    .join('');

  const hintsOrSolutionBoxHtml =
    level.hints.length > 0
      ? `<details data-role="nng-hints-box" class="rounded-2xl border border-line bg-panel p-4">
          <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-xs font-bold text-fg">${escapeHtml(g.hintsTitle(level.hints.length))}</summary>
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
        </details>`
      : `<details data-role="nng-solution-box" class="rounded-2xl border border-line bg-panel p-4">
          <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-xs font-bold text-muted hover:text-fg">${escapeHtml(g.solutionFallbackTitle)}</summary>
          <pre data-role="nng-solution-code" class="mt-2 mb-0 overflow-auto rounded-lg border border-line bg-panel-soft p-2.5 font-mono text-xs text-fg">${escapeHtml(level.solution[locale])}</pre>
        </details>`;

  const newUnlockCards = renderNewUnlockCards(locale, level);

  return `
    <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <a href="${gamePath(locale)}#${gameAnchorId(level.game)}" class="${ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 px-2.5 py-1 text-xs">${escapeHtml(g.backToMap)}</a>
        <span class="rounded-full border border-accent/35 bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-bold text-accent">${escapeHtml(world.title[locale])}</span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-role="nng-sfx-toggle" class="${ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 px-2.5 py-1 text-xs">${escapeHtml(g.sfxOn)}</button>
        ${prev ? `<a href="${gameLevelPath(locale, prev.slug)}" class="${ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 px-2.5 py-1 text-xs">${escapeHtml(g.prevLevel)}</a>` : ''}
        ${next ? `<a href="${gameLevelPath(locale, next.slug)}" class="${ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 px-2.5 py-1 text-xs">${escapeHtml(g.nextLevel)}</a>` : ''}
      </div>
    </div>

    <div data-role="nng-alert-slot" class="mb-3">${renderAlertSlot(tPlay)}</div>

    <section class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h1 class="m-0 text-[clamp(20px,2.6vw,28px)] leading-tight tracking-[-0.02em]">${escapeHtml(level.title[locale])}</h1>
      <div class="flex flex-wrap items-center gap-2">
        <span data-role="nng-goal-status" role="status" aria-live="polite" class="${IDLE_STATUS_CLASS}">${escapeHtml(g.statusWaiting)}</span>
      </div>
    </section>

    <section
      data-role="nng-runtime-prompt"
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
      class="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel px-4 py-2 text-xs text-muted"
    >
      <span>${escapeHtml(g.runtimePrompt.dismissedHint)}</span>
      <button type="button" data-role="nng-runtime-reopen" class="${buttonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 px-3 py-1 text-xs">${escapeHtml(g.runtimePrompt.reopenButton)}</button>
    </section>

    <section
      data-role="nng-runtime-status"
      data-state="idle"
      role="status"
      aria-live="polite"
      hidden
      class="mb-4 rounded-xl border border-line bg-panel px-4 py-3 text-xs"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span data-role="nng-runtime-status-label" class="font-medium text-fg">${escapeHtml(g.runtimeStatus.loadingBadge)}</span>
        <span data-role="nng-runtime-status-meta" class="font-mono text-[11px] tabular-nums text-muted">0%</span>
      </div>
      <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-panel-soft">
        <div
          data-role="nng-runtime-bar"
          class="h-full w-0 rounded-full bg-accent transition-[width] duration-200"
        ></div>
      </div>
      <div
        data-role="nng-runtime-actions"
        hidden
        class="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5"
      >
        <span data-role="nng-runtime-slow-hint" class="text-[11px] text-muted">${escapeHtml(g.runtimeStatus.slowHint)}</span>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" data-role="nng-runtime-retry" class="${buttonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 px-3 py-1 text-xs">${escapeHtml(g.runtimeStatus.retryButton)}</button>
          <button type="button" data-role="nng-runtime-clear-cache" class="${ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 px-3 py-1 text-xs">${escapeHtml(g.runtimeStatus.clearCacheButton)}</button>
          <button type="button" data-role="nng-runtime-export-diagnostics" class="${ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 px-3 py-1 text-xs">${escapeHtml(g.runtimeStatus.exportDiagnosticsButton)}</button>
          <button type="button" data-role="nng-runtime-release-libs" hidden class="${ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 px-3 py-1 text-xs">${escapeHtml(g.runtimeStatus.releaseLibsButton)}</button>
        </div>
      </div>
    </section>

    <section
      data-role="nng-rule-warning"
      role="alert"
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
              <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-xs font-bold text-fg">${escapeHtml(g.conclusionTitle)}</summary>
              <div class="mt-2">${renderGameMarkdown(level.conclusion[locale])}</div>
            </details>`
          : ''
      }
      <div class="flex flex-wrap items-center gap-2">
        <a data-role="${victoryPrimaryCta.isFinal ? 'nng-map-cta' : 'nng-next-cta'}" href="${escapeHtml(victoryPrimaryCta.href)}" class="${buttonClass}">${escapeHtml(victoryPrimaryCta.label)}</a>
        <button type="button" data-role="nng-poster-btn" class="${ghostButtonClass}">${escapeHtml(g.victory.posterButton)}</button>
        <a data-role="nng-poster-dl" class="${ghostButtonClass}" download="lean-${escapeHtml(level.game)}-${escapeHtml(level.slug)}.png" hidden>${escapeHtml(g.victory.downloadPoster)}</a>
      </div>
      <img data-role="nng-poster-img" class="mt-3 max-w-full rounded-xl border border-line" alt="${escapeHtml(locale === 'zh' ? `${level.title.zh} 通关战绩海报` : `${level.title.en} victory poster`)}" hidden />
    </section>

    <div data-role="nng-stage-grid" class="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(240px,300px)_minmax(360px,1fr)_minmax(260px,320px)] xl:grid-cols-[minmax(270px,330px)_minmax(420px,1fr)_minmax(290px,360px)] lg:items-start">
      <aside data-role="nng-left-pane" class="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
        <details data-role="nng-story-drawer" open class="rounded-2xl border border-line bg-panel p-4">
          <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-[13.5px] font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.storyLabel)}</summary>
          <div data-role="nng-story" class="m-0 mt-2 mb-3 text-[15px] leading-relaxed text-fg">${renderGameMarkdown(level.story[locale])}</div>
          <div class="rounded-xl border border-line bg-panel-soft p-3">
            <pre class="m-0 whitespace-pre-wrap font-mono text-[13.5px] leading-relaxed text-accent">${escapeHtml(theoremSignature)}</pre>
          </div>
        </details>

        ${hintsOrSolutionBoxHtml}
      </aside>

      <section data-role="nng-center-pane" class="flex min-w-0 flex-col rounded-2xl border border-accent/40 bg-panel p-3.5 lg:sticky lg:top-20">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-1.5 border-b border-line pb-2.5 lg:flex-nowrap">
          <div class="flex flex-wrap items-center gap-1.5 lg:shrink-0 lg:flex-nowrap">
            <button
              type="button"
              data-role="nng-mode-typewriter"
              aria-pressed="true"
              class="${buttonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 shrink-0 whitespace-nowrap px-2.5 py-1 text-xs"
            >${escapeHtml(g.modeTypewriter)}</button>
            <button
              type="button"
              data-role="nng-mode-editor"
              aria-pressed="false"
              class="${ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 shrink-0 whitespace-nowrap px-2.5 py-1 text-xs"
            >${escapeHtml(g.modeEditor)}</button>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 lg:shrink-0 lg:flex-nowrap">
            <button
              type="button"
              data-role="nng-goal-mode"
              aria-pressed="true"
              title="${escapeHtml(`${g.goalModePlain} / ${g.goalModeLean}`)}"
              aria-label="${escapeHtml(`${g.goalModePlain} / ${g.goalModeLean}`)}"
              class="${ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 shrink-0 whitespace-nowrap px-2 py-1 text-xs font-semibold"
            >${escapeHtml(g.goalModePlain)}</button>
            <button type="button" data-role="nng-undo" disabled class="${ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 shrink-0 whitespace-nowrap px-2 py-1 text-xs disabled:opacity-45">${escapeHtml(g.undoButton)}</button>
            <button type="button" data-role="nng-reset" disabled class="${ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 shrink-0 whitespace-nowrap px-2 py-1 text-xs disabled:opacity-45">${escapeHtml(g.resetButton)}</button>
          </div>
        </div>
        <p data-role="nng-mode-hint" class="mt-0 mb-2 text-[13.5px] leading-relaxed text-muted">${escapeHtml(g.modeHint)}</p>

        <div data-role="nng-typewriter-panel" class="flex flex-col gap-2.5">
          <div
            data-role="nng-timeline"
            class="flex flex-col gap-2.5"
          >${renderProofTimeline(level.goalPreview, [], false, g, { victoryCta: victoryPrimaryCta, locale, goalMode: 'plain' })}</div>

          <div data-role="nng-step-feedback" role="status" aria-live="polite" aria-atomic="true" hidden class="rounded-xl border px-3 py-2 text-[13.5px] leading-relaxed"></div>

          <form data-role="nng-step-form" class="mt-1 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <span class="font-mono text-[15px] font-bold text-accent" aria-hidden="true">&gt;</span>
            <div class="relative min-w-[min(100%,18rem)] flex-1">
              <ul
                id="nng-step-autocomplete"
                data-role="nng-step-autocomplete"
                role="listbox"
                hidden
                class="absolute right-0 bottom-full left-0 z-20 m-0 mb-1.5 flex max-h-[min(15rem,40dvh)] list-none flex-col gap-0.5 overflow-y-auto rounded-xl border border-accent/55 bg-panel p-1.5 shadow-lg"
              ></ul>
              <input
                type="text"
                id="nng-step-input"
                data-role="nng-step-input"
                role="combobox"
                aria-label="${escapeHtml(g.stepPlaceholder)}"
                aria-autocomplete="list"
                aria-haspopup="listbox"
                aria-controls="nng-step-autocomplete"
                aria-expanded="false"
                autocomplete="off"
                spellcheck="false"
                placeholder="${escapeHtml(g.stepPlaceholder)}"
                class="min-h-10 max-[1024px]:min-h-11 touch:min-h-11 w-full rounded-xl border border-line bg-bg px-3 font-mono text-base text-fg placeholder:text-[13px] focus:border-accent disabled:opacity-50"
              />
            </div>
            <button type="submit" data-role="nng-step-submit" class="${buttonClass} shrink-0 disabled:opacity-50">${escapeHtml(g.stepSubmit)}</button>
          </form>
        </div>

        <div data-role="nng-editor-panel" hidden class="flex flex-col gap-2">
          <p class="m-0 text-xs font-bold text-muted">${escapeHtml(g.editorHeading)}</p>
          <div data-role="nng-editor-host">
            ${renderLeanMarkup(locale, 'compact', tPlay, undefined, { hideShare: true, omitAlertSlot: true })}
          </div>
        </div>

        <div data-role="nng-symbol-bar" class="mt-3 border-t border-line pt-3">
          <p class="m-0 mb-2 text-[11px] font-bold text-muted">${escapeHtml(g.multiGame.symbolBarTitle)}</p>
          <div class="flex flex-wrap gap-1.5">
            ${LEAN_SYMBOLS.map(
              (symbol) => `<button
                type="button"
                data-nng-symbol="${escapeHtml(symbol)}"
                aria-label="${escapeHtml(`${symbol} (${g.multiGame.symbolBarTitle})`)}"
                class="min-h-8 min-w-8 cursor-pointer rounded-lg border border-line bg-panel-soft px-2 py-1 font-mono text-xs font-semibold text-fg transition hover:border-accent hover:bg-accent-soft max-[1024px]:min-h-11 max-[1024px]:min-w-11 touch:min-h-11 touch:min-w-11"
              >${escapeHtml(symbol)}</button>`,
            ).join('')}
          </div>
          <p class="mt-2 mb-0 text-[11px] leading-relaxed text-muted">${escapeHtml(g.multiGame.shortcutsHint)}</p>
        </div>
      </section>

      <aside data-role="nng-right-pane" class="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
        <details data-role="nng-tactics-drawer" open class="rounded-2xl border border-line bg-panel p-4">
          <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-[13.5px] font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.tacticsTitle)}</summary>
          <p class="mt-2 mb-2.5 text-[13px] leading-relaxed text-muted">${escapeHtml(g.tacticsClickHint)}</p>
          <div class="flex flex-wrap gap-1.5">${renderInventoryTactics(level)}</div>
        </details>

        <section
          data-role="nng-inventory-doc"
          hidden
          aria-live="polite"
          class="rounded-2xl border border-accent/55 bg-panel p-4 shadow-sm"
        ></section>

        <details data-role="nng-lemmas-drawer" open class="rounded-2xl border border-line bg-panel p-4">
          <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-[13.5px] font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.lemmasTitle)} <span data-role="nng-lemma-count" data-theorem-tab="${escapeHtml(level.theoremTab)}" class="ml-1.5 rounded border border-line px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-accent">${level.unlockedLemmas.length}</span></summary>
          <div class="mt-2 mb-2 flex flex-wrap items-center justify-between gap-2">
            <p class="m-0 text-[13px] leading-relaxed text-muted">${escapeHtml(g.inventoryHint)}</p>
            ${
              supportsReverse
                ? `<button type="button" data-role="nng-rw-dir" aria-pressed="false" class="${ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 px-2.5 py-1 text-[12.5px] font-semibold">${escapeHtml(g.rwDirForward)}</button>`
                : ''
            }
          </div>
          ${renderInventoryFilter(locale, level)}
          <div data-role="nng-lemma-list" class="flex flex-col gap-3">${renderInventoryLemmas(locale, level)}</div>
          <p data-role="nng-lemma-empty" hidden class="mt-2 mb-0 text-xs text-muted">${escapeHtml(g.multiGame.inventoryNoMatch)}</p>
        </details>

        ${
          newUnlockCards
            ? `<article class="rounded-2xl border border-line bg-panel p-4">
          <h2 class="m-0 mb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.newUnlocksTitle)}</h2>
          <div class="flex flex-col gap-2">${newUnlockCards}</div>
        </article>`
            : ''
        }
      </aside>
    </div>

    <p data-role="nng-attribution" class="mt-5 text-xs leading-relaxed text-muted">${escapeHtml(g.multiGame.attributionByGame[level.game])}</p>
  `;
};
