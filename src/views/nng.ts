/**
 * 多游戏大厅（自然数 / 集合论 / 逻辑）纯渲染与浏览器挂载：
 * - `renderGameHub` / `mountGameHub`：游戏 Tab、全部世界地图、跨游戏总进度、前置世界提示与进度备份；
 * - 单关互动舞台与防呆单步护航实现见 `nng-level-view.ts` 并由此统一重导出。
 */
import { buttonClass, ghostButtonClass } from '../components/ui';
import {
  computeGameAchievements,
  type GameAchievement,
  type GameAchievementId,
} from '../game-achievements';
import {
  ALL_GAME_LEVELS,
  GAME_REGISTRY,
  gameAnchorId,
  gameLevelBySlug,
  gameLevelsInWorld,
  worldsForGame,
} from '../game-registry';
import type { Locale } from '../i18n/core';
import { nngMessagesFor } from '../i18n/nng';
import type { GameWorldEntry } from '../nng-level-types';
import { NngProgressStore, type NngProgressData } from '../nng-progress';
import { escapeHtml } from './html';
import { renderGameMarkdown } from './nng-level-markup';

export { applyNngChipSnippet, mountGameLevel, renderGameLevel } from './nng-level-view';

const renderWorldCard = (
  locale: Locale,
  world: GameWorldEntry,
  prerequisite?: GameWorldEntry,
): string => {
  const g = nngMessagesFor(locale);
  const levels = gameLevelsInWorld(world.id);
  const pills = levels
    .map(
      (level, idx) => `
      <a
        href="/${locale}/game/${encodeURIComponent(level.slug)}"
        data-nng-level-link="${escapeHtml(level.slug)}"
        class="inline-flex min-h-10 items-center justify-between gap-2 rounded-xl border border-line bg-panel-soft px-3 py-2 text-xs font-medium text-fg no-underline transition hover:border-accent hover:bg-accent-soft max-[1024px]:min-h-11 touch:min-h-11"
      >
        <span class="truncate" title="${escapeHtml(level.theoremName)}">${idx + 1}. ${escapeHtml(level.title[locale])}</span>
        <span data-nng-level-badge="${escapeHtml(level.slug)}" class="shrink-0 font-mono text-[11px] text-muted">·</span>
      </a>`,
    )
    .join('');

  const prerequisiteHtml = prerequisite
    ? `<p data-nng-world-prereq="${escapeHtml(world.id)}" class="mt-0 mb-2 text-[11px] font-medium text-muted">${escapeHtml(
        g.multiGame.prerequisite(prerequisite.title[locale]),
      )}</p>`
    : '';

  return `
    <article data-nng-world="${world.id}" class="flex flex-col rounded-2xl border border-line bg-panel p-5">
      <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span class="rounded-full border border-accent/35 bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-bold text-accent">${escapeHtml(world.badge)}</span>
        <span data-nng-world-progress="${world.id}" class="font-mono text-xs text-muted">${escapeHtml(g.worldProgress(0, levels.length))}</span>
      </div>
      <h3 class="m-0 text-[18px] font-bold">${escapeHtml(world.title[locale])}</h3>
      <p class="mt-1 mb-2 text-xs font-semibold text-accent">${escapeHtml(world.subtitle[locale])}</p>
      ${prerequisiteHtml}
      <details class="mb-3 rounded-xl border border-line bg-panel-soft px-3 py-2 text-sm leading-relaxed text-muted">
        <summary class="cursor-pointer text-xs font-bold text-fg">${escapeHtml(world.title[locale])}</summary>
        <div class="mt-2">${renderGameMarkdown(world.summary[locale])}</div>
      </details>
      <div class="mt-auto grid grid-cols-1 gap-2 sm:grid-cols-2">${pills}</div>
    </article>`;
};

const renderGameSection = (locale: Locale): string => {
  const g = nngMessagesFor(locale);
  return GAME_REGISTRY.map((game) => {
    const levels = game.levels.length;
    const worlds = worldsForGame(game.id);
    const cards = worlds
      .map((world, index) =>
        renderWorldCard(locale, world, index > 0 ? worlds[index - 1] : undefined),
      )
      .join('');
    return `
      <section id="${gameAnchorId(game.id)}" data-nng-game-section="${game.id}" class="scroll-mt-24">
        <div class="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 class="m-0 text-[20px] font-bold">${escapeHtml(g.multiGame.tabs[game.id])}</h2>
            <p class="mt-1 mb-0 text-xs font-medium text-muted">${escapeHtml(
              g.multiGame.sectionMeta(worlds.length, levels),
            )}</p>
          </div>
          <span data-nng-game-progress="${game.id}" class="font-mono text-xs text-muted">${escapeHtml(
            g.worldProgress(0, levels),
          )}</span>
        </div>
        <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">${cards}</div>
      </section>`;
  }).join('');
};

const renderGameTabs = (locale: Locale): string => {
  const g = nngMessagesFor(locale);
  return GAME_REGISTRY.map(
    (game) => `
      <a
        href="#${gameAnchorId(game.id)}"
        data-nng-game-tab="${game.id}"
        class="inline-flex min-h-9 items-center gap-2 rounded-full border border-line bg-panel-soft px-3 py-1.5 text-xs font-semibold text-fg no-underline transition hover:border-accent hover:bg-accent-soft max-[1024px]:min-h-11 touch:min-h-11"
      >
        <span>${escapeHtml(g.multiGame.tabs[game.id])}</span>
        <span data-nng-game-tab-progress="${game.id}" class="font-mono text-[11px] text-muted">·</span>
      </a>`,
  ).join('');
};

const ACHIEVEMENT_BADGES: Record<GameAchievementId, string> = {
  'nng-all-clear': 'NNG',
  'stg-master': 'STG',
  'logic-master': 'LOGIC',
  'all-games': 'ALL',
};

const EMPTY_PROGRESS: NngProgressData = { version: 1, levels: {} };

const renderAchievementCards = (
  locale: Locale,
  achievements: readonly GameAchievement[],
): string => {
  const g = nngMessagesFor(locale);
  return achievements
    .map((achievement) => {
      const pct =
        achievement.total > 0 ? Math.round((achievement.cleared / achievement.total) * 100) : 0;
      return `
      <article
        data-nng-achievement="${achievement.id}"
        class="flex flex-col rounded-2xl border p-4 ${
          achievement.unlocked ? 'border-ok/50 bg-ok/10' : 'border-line bg-panel-soft'
        }"
      >
        <div class="mb-2 flex items-center justify-between gap-2">
          <span class="rounded-full border border-line bg-panel px-2 py-0.5 font-mono text-[10px] font-bold text-accent">${ACHIEVEMENT_BADGES[achievement.id]}</span>
          <span class="font-mono text-[10px] font-bold ${
            achievement.unlocked ? 'text-ok' : 'text-muted'
          }">${
            achievement.unlocked
              ? escapeHtml(g.clearedBadge)
              : escapeHtml(g.multiGame.achievementLocked)
          }</span>
        </div>
        <h3 class="m-0 text-sm font-bold text-fg">${escapeHtml(achievement.title[locale])}</h3>
        <p class="mt-1 mb-3 text-[11px] leading-relaxed text-muted">${escapeHtml(
          achievement.description[locale],
        )}</p>
        <div class="mt-auto">
          <div class="h-1.5 w-full overflow-hidden rounded-full bg-panel">
            <div class="h-full rounded-full ${
              achievement.unlocked ? 'bg-ok' : 'bg-accent'
            }" style="width: ${pct}%"></div>
          </div>
          <p class="mt-1 mb-0 font-mono text-[10px] text-muted">${escapeHtml(
            g.multiGame.achievementProgress(achievement.cleared, achievement.total),
          )}</p>
        </div>
      </article>`;
    })
    .join('');
};

export const renderGameHub = (locale: Locale): string => {
  const g = nngMessagesFor(locale);
  const firstLevel = ALL_GAME_LEVELS[0]!;

  return `
    <section class="max-w-[780px]">
      <p class="mt-0 mb-2 text-xs uppercase tracking-[0.12em] text-accent">${escapeHtml(g.eyebrow)}</p>
      <h1 class="mt-0 mb-3 text-[clamp(28px,4.5vw,44px)] tracking-[-0.02em]">${escapeHtml(g.title)}</h1>
      <p class="mt-0 mb-5 max-w-[660px] text-[clamp(15px,1.6vw,17px)] leading-relaxed text-muted">${escapeHtml(g.lead)}</p>
      <div class="mb-5 rounded-2xl border border-line bg-panel p-4">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span data-role="nng-total-progress" class="text-sm font-bold text-fg">${escapeHtml(
            g.multiGame.allGamesProgress(0, ALL_GAME_LEVELS.length),
          )}</span>
          <button type="button" data-role="nng-reset-progress" class="${ghostButtonClass} text-xs">${escapeHtml(g.resetProgress)}</button>
        </div>
        <div class="h-2 w-full overflow-hidden rounded-full bg-panel-soft">
          <div data-role="nng-total-bar" class="h-full rounded-full bg-ok transition-all duration-300" style="width: 0%"></div>
        </div>
        <div class="mt-4 flex flex-wrap gap-3">
          <a data-role="nng-continue-cta" href="/${locale}/game/${encodeURIComponent(firstLevel.slug)}" class="${buttonClass}">${escapeHtml(g.startFirstLevel)}</a>
          <button type="button" data-role="nng-export-progress" class="${ghostButtonClass} text-xs">${escapeHtml(g.multiGame.exportProgress)}</button>
          <label class="${ghostButtonClass} cursor-pointer text-xs">
            ${escapeHtml(g.multiGame.importProgress)}
            <input type="file" accept="application/json,.json" data-role="nng-import-progress" class="sr-only" />
          </label>
        </div>
        <p data-role="nng-import-status" hidden class="mt-3 mb-0 text-xs font-medium"></p>
      </div>
      <nav class="mb-5 flex flex-wrap gap-2" aria-label="${escapeHtml(g.multiGame.tabs.nng)}">${renderGameTabs(locale)}</nav>
    </section>

    <div class="mt-6 flex flex-col gap-8">
      ${renderGameSection(locale)}
    </div>

    <section class="mt-8 rounded-2xl border border-line bg-panel p-5">
      <h2 class="m-0 mb-1 text-[16px] font-bold">${escapeHtml(g.multiGame.achievementsTitle)}</h2>
      <p class="mt-0 mb-4 text-sm leading-relaxed text-muted">${escapeHtml(g.multiGame.achievementsLead)}</p>
      <div data-role="nng-achievements" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        ${renderAchievementCards(locale, computeGameAchievements(EMPTY_PROGRESS))}
      </div>
    </section>

    <section class="mt-8 rounded-2xl border border-line bg-panel p-5">
      <h2 class="m-0 mb-2 text-[16px] font-bold">${escapeHtml(g.devSectionTitle)}</h2>
      <p class="mt-0 mb-3 text-sm leading-relaxed text-muted">${escapeHtml(g.devSectionBody)}</p>
      <a href="/${locale}/challenges" data-role="nng-dev-link" class="${ghostButtonClass}">${escapeHtml(g.devSectionCta)}</a>
    </section>

    <p data-role="nng-attribution" class="mt-6 text-xs leading-relaxed text-muted">${escapeHtml(g.attribution)}</p>
  `;
};

const readImportedFile = (file: File): Promise<string> =>
  typeof file.text === 'function'
    ? file.text()
    : new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
      });

export const mountGameHub = (root: HTMLElement, locale: Locale): void => {
  const g = nngMessagesFor(locale);
  const store = new NngProgressStore();

  const paint = () => {
    const cleared = store.clearedCount(ALL_GAME_LEVELS);
    const total = ALL_GAME_LEVELS.length;
    const pct = total > 0 ? Math.round((cleared / total) * 100) : 0;

    const totalEl = root.querySelector<HTMLElement>('[data-role="nng-total-progress"]');
    if (totalEl) totalEl.textContent = g.multiGame.allGamesProgress(cleared, total);
    const barEl = root.querySelector<HTMLElement>('[data-role="nng-total-bar"]');
    if (barEl) barEl.style.width = `${pct}%`;

    for (const game of GAME_REGISTRY) {
      const gameCleared = store.clearedCount(game.levels);
      const gameTotal = game.levels.length;
      const gameEl = root.querySelector<HTMLElement>(`[data-nng-game-progress="${game.id}"]`);
      if (gameEl) gameEl.textContent = g.worldProgress(gameCleared, gameTotal);
      const tabEl = root.querySelector<HTMLElement>(`[data-nng-game-tab-progress="${game.id}"]`);
      if (tabEl) tabEl.textContent = `${gameCleared}/${gameTotal}`;
    }

    for (const game of GAME_REGISTRY) {
      for (const [index, world] of worldsForGame(game.id).entries()) {
        const stats = store.worldStats(game.levels, world.id);
        const wpEl = root.querySelector<HTMLElement>(`[data-nng-world-progress="${world.id}"]`);
        if (wpEl) wpEl.textContent = g.worldProgress(stats.cleared, stats.total);

        const prereqEl = root.querySelector<HTMLElement>(`[data-nng-world-prereq="${world.id}"]`);
        if (!prereqEl) continue;
        if (index === 0) {
          prereqEl.hidden = true;
          continue;
        }
        const previous = worldsForGame(game.id)[index - 1]!;
        const previousStats = store.worldStats(game.levels, previous.id);
        const done = previousStats.cleared >= previousStats.total;
        prereqEl.hidden = done;
        prereqEl.textContent = done
          ? g.multiGame.prerequisiteDone
          : g.multiGame.prerequisite(previous.title[locale]);
      }
    }

    const achievementsEl = root.querySelector<HTMLElement>('[data-role="nng-achievements"]');
    if (achievementsEl) {
      achievementsEl.innerHTML = renderAchievementCards(
        locale,
        computeGameAchievements(store.read()),
      );
    }

    const recommendedSlug = store.nextRecommendedSlug(ALL_GAME_LEVELS);
    const recommendedLevel = gameLevelBySlug(recommendedSlug) ?? ALL_GAME_LEVELS[0]!;
    const ctaEl = root.querySelector<HTMLAnchorElement>('[data-role="nng-continue-cta"]');
    if (ctaEl) {
      ctaEl.href = `/${locale}/game/${encodeURIComponent(recommendedLevel.slug)}`;
      ctaEl.textContent =
        cleared > 0 ? g.continueLevel(recommendedLevel.title[locale]) : g.startFirstLevel;
    }

    for (const level of ALL_GAME_LEVELS) {
      const rec = store.get(level.slug);
      const linkEl = root.querySelector<HTMLAnchorElement>(`[data-nng-level-link="${level.slug}"]`);
      const badgeEl = root.querySelector<HTMLElement>(`[data-nng-level-badge="${level.slug}"]`);
      if (!linkEl || !badgeEl) continue;
      if (rec.cleared) {
        linkEl.className =
          'inline-flex min-h-10 items-center justify-between gap-2 rounded-xl border border-ok/45 bg-ok/10 px-3 py-2 text-xs font-semibold text-fg no-underline transition hover:border-ok max-[1024px]:min-h-11 touch:min-h-11';
        badgeEl.textContent = g.clearedBadge;
        badgeEl.className = 'shrink-0 font-mono text-[11px] font-bold text-ok';
      } else if (level.slug === recommendedSlug) {
        linkEl.className =
          'inline-flex min-h-10 items-center justify-between gap-2 rounded-xl border border-accent bg-accent-soft px-3 py-2 text-xs font-semibold text-fg no-underline transition max-[1024px]:min-h-11 touch:min-h-11';
        badgeEl.textContent = g.recommendedBadge;
        badgeEl.className = 'shrink-0 font-mono text-[11px] font-bold text-accent';
      } else {
        linkEl.className =
          'inline-flex min-h-10 items-center justify-between gap-2 rounded-xl border border-line bg-panel-soft px-3 py-2 text-xs font-medium text-fg no-underline transition hover:border-accent hover:bg-accent-soft max-[1024px]:min-h-11 touch:min-h-11';
        badgeEl.textContent = `#${level.order}`;
        badgeEl.className = 'shrink-0 font-mono text-[11px] text-muted';
      }
    }
  };

  const statusEl = root.querySelector<HTMLElement>('[data-role="nng-import-status"]');
  const showStatus = (message: string, ok: boolean) => {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.className = `mt-3 mb-0 text-xs font-medium ${ok ? 'text-ok' : 'text-warn'}`;
    statusEl.hidden = false;
  };

  // 一次点击就清空全部 121 关存档过于危险，改为 4 秒内二次确认。
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-role="nng-reset-progress"]');
  let resetArmed = false;
  let resetTimer: number | undefined;
  const disarmReset = () => {
    resetArmed = false;
    if (resetTimer !== undefined) window.clearTimeout(resetTimer);
    resetTimer = undefined;
    if (resetBtn) {
      resetBtn.textContent = g.resetProgress;
      resetBtn.className = `${ghostButtonClass} text-xs`;
    }
  };
  resetBtn?.addEventListener('click', () => {
    if (!resetBtn) return;
    if (!resetArmed) {
      resetArmed = true;
      resetBtn.textContent = g.resetProgressConfirm;
      resetBtn.className = `${ghostButtonClass} text-xs border-warn/60 text-warn`;
      resetTimer = window.setTimeout(disarmReset, 4000);
      return;
    }
    disarmReset();
    store.reset();
    if (statusEl) statusEl.hidden = true;
    paint();
  });

  root
    .querySelector<HTMLButtonElement>('[data-role="nng-export-progress"]')
    ?.addEventListener('click', () => {
      const blob = new Blob([store.exportProgressJson()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'lean-proof-games-progress.json';
      anchor.click();
      URL.revokeObjectURL(url);
    });

  root
    .querySelector<HTMLInputElement>('[data-role="nng-import-progress"]')
    ?.addEventListener('change', async (event) => {
      const input = event.currentTarget as HTMLInputElement;
      const file = input.files?.[0];
      if (!file) return;
      try {
        const result = store.importProgressJson(await readImportedFile(file));
        if (result.ok) {
          showStatus(g.multiGame.importSucceeded, true);
          paint();
        } else {
          showStatus(g.multiGame.importFailed, false);
        }
      } catch {
        showStatus(g.multiGame.importFailed, false);
      } finally {
        input.value = '';
      }
    });

  paint();
};
