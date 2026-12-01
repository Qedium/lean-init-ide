/**
 * 自然数游戏（NNG 改编版）纯渲染与浏览器挂载：
 * - `renderGameHub` / `mountGameHub`：4 大世界 23 关世界地图、推荐下一关、二级「开发中」入口与 Apache-2.0 致谢；
 * - `renderGameLevel` / `mountGameLevel`：首次启动显性下载提示（含「忽略」按钮）、隐藏纯 Init 前导、
 *   一键策略卡片、渐进提示、Goal 清零动效、战术解锁展示与通关分享海报。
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
import {
  buildLevelPrelude,
  gameLevelPath,
  gamePath,
  nextNngLevel,
  NNG_LEVELS,
  NNG_WORLDS,
  nngLevelBySlug,
  nngLevelsInWorld,
  nngWorldById,
  prevNngLevel,
  type NngLevel,
} from '../nng-levels';
import { NngProgressStore, readNngRuntimeAck, setNngRuntimeAck } from '../nng-progress';
import { validateNngProof } from '../nng-validator';
import { renderNotFound } from '../page-meta';
import { escapeHtml } from './html';

/** 将策略芯片片段填入当前编辑器源码：优先替换首个 `sorry`，否则在末尾追加新策略行。 */
export const applyNngChipSnippet = (currentCode: string, snippet: string): string => {
  const indentedSnippet = snippet
    .split('\n')
    .map((line, index) => (index === 0 ? line : `  ${line}`))
    .join('\n');
  if (/\bsorry\b/.test(currentCode)) {
    return currentCode.replace(/\bsorry\b/, indentedSnippet);
  }
  const base = currentCode.replace(/\s+$/, '');
  return `${base}\n  ${indentedSnippet}\n`;
};

const renderWorldCard = (locale: Locale, worldId: (typeof NNG_WORLDS)[number]['id']): string => {
  const world = nngWorldById(worldId)!;
  const g = messagesFor(locale).game;
  const levels = nngLevelsInWorld(world.id);
  const pills = levels
    .map(
      (level, idx) => `
      <a
        href="${gameLevelPath(locale, level.slug)}"
        data-nng-level-link="${escapeHtml(level.slug)}"
        class="inline-flex min-h-10 items-center justify-between gap-2 rounded-xl border border-line bg-panel-soft px-3 py-2 text-xs font-medium text-fg no-underline transition hover:border-accent hover:bg-accent-soft"
      >
        <span class="truncate">${idx + 1}. ${escapeHtml(level.theoremName)}</span>
        <span data-nng-level-badge="${escapeHtml(level.slug)}" class="shrink-0 font-mono text-[11px] text-muted">·</span>
      </a>`,
    )
    .join('');

  return `
    <article data-nng-world="${world.id}" class="flex flex-col rounded-2xl border border-line bg-panel p-5">
      <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span class="rounded-full border border-accent/35 bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-bold text-accent">${escapeHtml(world.badge)}</span>
        <span data-nng-world-progress="${world.id}" class="font-mono text-xs text-muted">${escapeHtml(g.worldProgress(0, levels.length))}</span>
      </div>
      <h2 class="m-0 text-[18px] font-bold">${escapeHtml(world.title[locale])}</h2>
      <p class="mt-1 mb-2 text-xs font-semibold text-accent">${escapeHtml(world.subtitle[locale])}</p>
      <p class="mt-0 mb-4 text-sm leading-relaxed text-muted">${escapeHtml(world.summary[locale])}</p>
      <div class="mt-auto grid grid-cols-1 gap-2 sm:grid-cols-2">${pills}</div>
    </article>`;
};

export const renderGameHub = (locale: Locale): string => {
  const g = messagesFor(locale).game;
  const firstLevel = NNG_LEVELS[0]!;
  const worldsHtml = NNG_WORLDS.map((w) => renderWorldCard(locale, w.id)).join('');

  return `
    <section class="max-w-[780px]">
      <p class="mt-0 mb-2 text-xs uppercase tracking-[0.12em] text-accent">${escapeHtml(g.eyebrow)}</p>
      <h1 class="mt-0 mb-3 text-[clamp(28px,4.5vw,44px)] tracking-[-0.02em]">${escapeHtml(g.title)}</h1>
      <p class="mt-0 mb-5 max-w-[660px] text-[clamp(15px,1.6vw,17px)] leading-relaxed text-muted">${escapeHtml(g.lead)}</p>
      <div class="mb-5 rounded-2xl border border-line bg-panel p-4">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span data-role="nng-total-progress" class="text-sm font-bold text-fg">${escapeHtml(g.totalProgress(0, NNG_LEVELS.length))}</span>
          <button type="button" data-role="nng-reset-progress" class="${ghostButtonClass} text-xs">${escapeHtml(g.resetProgress)}</button>
        </div>
        <div class="h-2 w-full overflow-hidden rounded-full bg-panel-soft">
          <div data-role="nng-total-bar" class="h-full rounded-full bg-ok transition-all duration-300" style="width: 0%"></div>
        </div>
        <div class="mt-4 flex flex-wrap gap-3">
          <a data-role="nng-continue-cta" href="${gameLevelPath(locale, firstLevel.slug)}" class="${buttonClass}">${escapeHtml(g.startFirstLevel)}</a>
        </div>
      </div>
    </section>

    <section class="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
      ${worldsHtml}
    </section>

    <section class="mt-8 rounded-2xl border border-line bg-panel p-5">
      <h2 class="m-0 mb-2 text-[16px] font-bold">${escapeHtml(g.devSectionTitle)}</h2>
      <p class="mt-0 mb-3 text-sm leading-relaxed text-muted">${escapeHtml(g.devSectionBody)}</p>
      <a href="/${locale}/challenges" data-role="nng-dev-link" class="${ghostButtonClass}">${escapeHtml(g.devSectionCta)}</a>
    </section>

    <p data-role="nng-attribution" class="mt-6 text-xs leading-relaxed text-muted">${escapeHtml(g.attribution)}</p>
  `;
};

export const mountGameHub = (root: HTMLElement, locale: Locale): void => {
  const g = messagesFor(locale).game;
  const store = new NngProgressStore();

  const paint = () => {
    const cleared = store.clearedCount(NNG_LEVELS);
    const total = NNG_LEVELS.length;
    const pct = total > 0 ? Math.round((cleared / total) * 100) : 0;

    const totalEl = root.querySelector<HTMLElement>('[data-role="nng-total-progress"]');
    if (totalEl) totalEl.textContent = g.totalProgress(cleared, total);
    const barEl = root.querySelector<HTMLElement>('[data-role="nng-total-bar"]');
    if (barEl) barEl.style.width = `${pct}%`;

    const recommendedSlug = store.nextRecommendedSlug(NNG_LEVELS);
    const recommendedLevel = nngLevelBySlug(recommendedSlug) ?? NNG_LEVELS[0]!;
    const ctaEl = root.querySelector<HTMLAnchorElement>('[data-role="nng-continue-cta"]');
    if (ctaEl) {
      ctaEl.href = gameLevelPath(locale, recommendedLevel.slug);
      ctaEl.textContent =
        cleared > 0 ? g.continueLevel(recommendedLevel.title[locale]) : g.startFirstLevel;
    }

    for (const world of NNG_WORLDS) {
      const stats = store.worldStats(NNG_LEVELS, world.id);
      const wpEl = root.querySelector<HTMLElement>(`[data-nng-world-progress="${world.id}"]`);
      if (wpEl) wpEl.textContent = g.worldProgress(stats.cleared, stats.total);
    }

    for (const level of NNG_LEVELS) {
      const rec = store.get(level.slug);
      const linkEl = root.querySelector<HTMLAnchorElement>(`[data-nng-level-link="${level.slug}"]`);
      const badgeEl = root.querySelector<HTMLElement>(`[data-nng-level-badge="${level.slug}"]`);
      if (!linkEl || !badgeEl) continue;
      if (rec.cleared) {
        linkEl.className =
          'inline-flex min-h-10 items-center justify-between gap-2 rounded-xl border border-ok/45 bg-ok/10 px-3 py-2 text-xs font-semibold text-fg no-underline transition hover:border-ok';
        badgeEl.textContent = g.clearedBadge;
        badgeEl.className = 'shrink-0 font-mono text-[11px] font-bold text-ok';
      } else if (level.slug === recommendedSlug) {
        linkEl.className =
          'inline-flex min-h-10 items-center justify-between gap-2 rounded-xl border border-accent bg-accent-soft px-3 py-2 text-xs font-semibold text-fg no-underline transition';
        badgeEl.textContent = g.recommendedBadge;
        badgeEl.className = 'shrink-0 font-mono text-[11px] font-bold text-accent';
      } else {
        linkEl.className =
          'inline-flex min-h-10 items-center justify-between gap-2 rounded-xl border border-line bg-panel-soft px-3 py-2 text-xs font-medium text-fg no-underline transition hover:border-accent hover:bg-accent-soft';
        badgeEl.textContent = `#${level.order}`;
        badgeEl.className = 'shrink-0 font-mono text-[11px] text-muted';
      }
    }
  };

  root
    .querySelector<HTMLButtonElement>('[data-role="nng-reset-progress"]')
    ?.addEventListener('click', () => {
      store.reset();
      paint();
    });

  paint();
};

export const renderGameLevel = (locale: Locale, slug?: string): string => {
  const level = nngLevelBySlug(slug);
  if (!level) return renderNotFound(locale);
  const world = nngWorldById(level.world)!;
  const g = messagesFor(locale).game;
  const tPlay = messagesFor(locale).playground;
  const prev = prevNngLevel(level.slug);
  const next = nextNngLevel(level.slug);

  const tacticChipsHtml = level.allowedTactics
    .map(
      (tac) =>
        `<span class="rounded-md border border-accent/35 bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-accent">${escapeHtml(tac === 'rw_rev' ? 'rw [← ...]' : tac)}</span>`,
    )
    .join('');

  const lemmaChipsHtml =
    level.unlockedLemmas.length > 0
      ? level.unlockedLemmas
          .map(
            (lemma) =>
              `<span class="rounded-md border border-line bg-panel-soft px-2 py-0.5 font-mono text-xs text-fg">${escapeHtml(lemma)}</span>`,
          )
          .join('')
      : '<span class="text-xs text-muted">—</span>';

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
        `<li class="text-sm leading-relaxed text-fg">${idx + 1}. ${escapeHtml(hint[locale])}</li>`,
    )
    .join('');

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

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <aside class="flex flex-col gap-3">
        <article class="rounded-2xl border border-line bg-panel p-4">
          <h2 class="m-0 mb-2 text-xs font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.storyLabel)}</h2>
          <p class="m-0 mb-3 text-sm leading-relaxed text-fg">${escapeHtml(level.story[locale])}</p>
          <p class="m-0 mb-1.5 text-xs font-semibold text-muted">${escapeHtml(g.goalPreviewLabel)}</p>
          <pre class="m-0 overflow-auto rounded-lg border border-line bg-panel-soft px-3 py-2 font-mono text-xs leading-relaxed text-fg">${escapeHtml(level.goalPreview)}</pre>
        </article>

        <article class="rounded-2xl border border-line bg-panel p-4">
          <h2 class="m-0 mb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.chipsTitle)}</h2>
          <p class="m-0 mb-2.5 text-xs leading-relaxed text-muted">${escapeHtml(g.chipsHint)}</p>
          <div class="flex flex-wrap gap-2">${quickChipsHtml}</div>
          <div class="mt-3 border-t border-line pt-3">
            <p class="m-0 mb-1.5 text-xs font-semibold text-muted">${escapeHtml(g.tacticsTitle)}</p>
            <div class="flex flex-wrap gap-1.5">${tacticChipsHtml}</div>
          </div>
          <div class="mt-3 border-t border-line pt-3">
            <p class="m-0 mb-1.5 text-xs font-semibold text-muted">${escapeHtml(g.lemmasTitle)}</p>
            <div class="flex flex-wrap gap-1.5">${lemmaChipsHtml}</div>
          </div>
        </article>

        <details class="rounded-2xl border border-line bg-panel p-4">
          <summary class="cursor-pointer text-xs font-bold text-fg">${escapeHtml(g.hintsTitle(level.hints.length))}</summary>
          <ol class="mt-2.5 mb-3 flex list-none flex-col gap-2 p-0">${hintsHtml}</ol>
          <button type="button" data-role="nng-toggle-solution" class="${ghostButtonClass} text-xs">${escapeHtml(g.showSolution)}</button>
          <pre data-role="nng-solution-code" hidden class="mt-2 overflow-auto rounded-lg border border-line bg-panel-soft p-2.5 font-mono text-xs text-fg">${escapeHtml(level.solution[locale])}</pre>
        </details>
      </aside>

      <section class="min-w-0 rounded-2xl border border-line bg-panel p-4">
        <h2 class="m-0 mb-2 text-xs font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.editorHeading)}</h2>
        <div data-role="nng-editor-host">
          ${renderLeanMarkup(locale, 'compact', tPlay, undefined, { hideShare: true })}
        </div>
      </section>
    </div>

    <p class="mt-5 text-xs leading-relaxed text-muted">${escapeHtml(g.attribution)}</p>
  `;
};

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

export const mountGameLevel = async (
  root: HTMLElement,
  locale: Locale,
  slug?: string,
): Promise<void> => {
  const level = nngLevelBySlug(slug);
  if (!level) return;

  const g = messagesFor(locale).game;
  const store = new NngProgressStore();
  const startedAt = Date.now();
  let solvedFired = false;

  const promptEl = root.querySelector<HTMLElement>('[data-role="nng-runtime-prompt"]');
  const dismissedBarEl = root.querySelector<HTMLElement>('[data-role="nng-dismissed-bar"]');
  const statusEl = root.querySelector<HTMLElement>('[data-role="nng-goal-status"]');
  const warningEl = root.querySelector<HTMLElement>('[data-role="nng-rule-warning"]');
  const victoryEl = root.querySelector<HTMLElement>('[data-role="nng-victory-card"]');
  const unlocksEl = root.querySelector<HTMLElement>('[data-role="nng-unlocks"]');
  const editorHost = root.querySelector<HTMLElement>('[data-role="nng-editor-host"]');
  const sfxToggleEl = root.querySelector<HTMLButtonElement>('[data-role="nng-sfx-toggle"]');

  const syncSfxLabel = () => {
    if (sfxToggleEl) sfxToggleEl.textContent = getSfxEnabled() ? g.sfxOn : g.sfxOff;
  };
  syncSfxLabel();
  sfxToggleEl?.addEventListener('click', () => {
    setSfxEnabled(!getSfxEnabled());
    syncSfxLabel();
  });

  const solutionBtn = root.querySelector<HTMLButtonElement>('[data-role="nng-toggle-solution"]');
  const solutionPre = root.querySelector<HTMLPreElement>('[data-role="nng-solution-code"]');
  solutionBtn?.addEventListener('click', () => {
    if (!solutionPre) return;
    solutionPre.hidden = !solutionPre.hidden;
    solutionBtn.textContent = solutionPre.hidden ? g.showSolution : g.hideSolution;
  });

  if (!editorHost) return;

  let panel: LeanPanel;
  try {
    const { createLeanPanel } = await import('../components/lean-panel');
    let latestGoalText = '';

    const evaluateState = (diagnostics: LspDiagnostic[]) => {
      const code = panel.getCode();
      const validation = validateNngProof(level, code, diagnostics, locale);
      if (validation.ok) {
        if (warningEl) {
          warningEl.hidden = true;
          warningEl.textContent = '';
        }
        if (statusEl) {
          statusEl.textContent = g.statusCleared;
          statusEl.className =
            'rounded-full border border-ok bg-ok/15 px-3 py-1 font-mono text-xs font-bold text-ok animate-pulse';
        }
        if (!solvedFired) {
          solvedFired = true;
          store.recordClear(level.slug, {
            codeChars: validation.codeChars,
            elapsedMs: Date.now() - startedAt,
          });
          launchConfettiBurst(victoryEl ?? root);
          playArcadeSound('victory');
        }
        if (unlocksEl) unlocksEl.innerHTML = renderUnlockLines(locale, level);
        if (victoryEl) victoryEl.hidden = false;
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
        const remaining = countGoalTargets(text);
        if (statusEl && !solvedFired) {
          statusEl.textContent = remaining > 0 ? g.statusGoalRemaining(remaining) : g.statusWaiting;
        }
      },
      onDiagnostics: (diagnostics) => {
        evaluateState(diagnostics);
      },
    });

    for (const chipBtn of root.querySelectorAll<HTMLButtonElement>('[data-nng-chip]')) {
      chipBtn.addEventListener('click', () => {
        const index = Number(chipBtn.dataset.nngChip);
        const item = level.quickChips[index];
        if (!item) return;
        const nextCode = applyNngChipSnippet(panel.getCode(), item.snippet);
        panel.setCode(nextCode, { focus: true });
        playArcadeSound('click');
      });
    }

    const posterBtn = root.querySelector<HTMLButtonElement>('[data-role="nng-poster-btn"]');
    const posterImg = root.querySelector<HTMLImageElement>('[data-role="nng-poster-img"]');
    const posterDl = root.querySelector<HTMLAnchorElement>('[data-role="nng-poster-dl"]');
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
      void panel.start();
    };

    root
      .querySelector<HTMLButtonElement>('[data-role="nng-runtime-start"]')
      ?.addEventListener('click', startRuntimeWithAck);
    root
      .querySelector<HTMLButtonElement>('[data-role="nng-runtime-reopen"]')
      ?.addEventListener('click', startRuntimeWithAck);
    root
      .querySelector<HTMLButtonElement>('[data-role="nng-runtime-dismiss"]')
      ?.addEventListener('click', () => {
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
