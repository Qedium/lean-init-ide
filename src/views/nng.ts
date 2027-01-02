/**
 * 多游戏大厅（自然数 / 集合论 / 逻辑）1-2-3 级聚焦导航纯渲染与浏览器挂载：
 * - 1 级（顶部）：选游戏（自然数游戏 / 集合论 / 逻辑游戏）；
 * - 2 级（左侧目录 / 移动端横向）：只列当前游戏的世界列表与进度条，默认聚焦当前正在玩的 1 个世界；
 * - 3 级（右侧主区）：只展示当前选中这 1 个世界的 5–10 关与醒目「继续当前关」按钮，一屏看完不眼花；
 * - 全部 16 世界 / 121 关链接仍输出在静态 HTML 中（非活跃项 `hidden`），兼顾 SEO/SSG 与零瀑布流清爽体验。
 */
import { buttonClass, ghostButtonClass } from '../components/ui';
import {
  computeGameAchievements,
  type GameAchievement,
  type GameAchievementId,
} from '../games/game-achievements';
import {
  ALL_GAME_LEVELS,
  GAME_REGISTRY,
  gameAnchorId,
  gameLevelBySlug,
  gameLevelsInWorld,
  worldsForGame,
} from '../games/game-registry';
import type { Locale } from '../i18n/core';
import { DEFAULT_LOCALE, pickLocalized } from '../i18n/locale-meta';
import { nngMessagesFor } from '../i18n/nng';
import { nngWorldBadgesEn, nngWorldOverviewLabelEn } from '../i18n/nng/en';
import { nngWorldBadgesZh, nngWorldOverviewLabelZh } from '../i18n/nng/zh';
import type { GameId, GameWorldEntry, GameWorldId } from '../games/nng-level-types';
import { NngProgressStore, type NngProgressData } from '../games/nng-progress';
import { escapeHtml } from './html';
import { renderGameMarkdown, renderInlineCode } from './nng-level-markup';

export { applyNngChipSnippet, mountGameLevel, renderGameLevel } from './nng-level-view';

const WORLD_BADGES: Partial<Record<Locale, Readonly<Record<string, string>>>> &
  Record<typeof DEFAULT_LOCALE, Readonly<Record<string, string>>> = {
  zh: nngWorldBadgesZh,
  en: nngWorldBadgesEn,
};

const WORLD_OVERVIEW_LABELS: Partial<Record<Locale, string>> &
  Record<typeof DEFAULT_LOCALE, string> = {
  zh: nngWorldOverviewLabelZh,
  en: nngWorldOverviewLabelEn,
};

const formatWorldBadge = (locale: Locale, world: GameWorldEntry): string => {
  const badges = pickLocalized(locale, WORLD_BADGES);
  return badges[world.badge] ?? badges[world.id] ?? world.badge;
};

const GAME_TAB_INACTIVE_CLASS =
  'inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-line bg-panel-soft px-3.5 py-1.5 text-xs font-semibold text-fg transition hover:border-accent hover:bg-accent-soft max-[1024px]:min-h-11 touch:min-h-11';
const GAME_TAB_ACTIVE_CLASS =
  'inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-accent bg-accent px-3.5 py-1.5 text-xs font-bold text-bg shadow-sm transition max-[1024px]:min-h-11 touch:min-h-11';

const WORLD_TAB_INACTIVE_CLASS =
  'flex w-full shrink-0 cursor-pointer flex-col gap-1 rounded-xl border border-line bg-panel-soft px-2.5 py-1.5 text-left transition hover:border-accent hover:bg-accent-soft max-lg:w-auto max-lg:min-w-[155px]';
const WORLD_TAB_ACTIVE_CLASS =
  'flex w-full shrink-0 cursor-pointer flex-col gap-1 rounded-xl border border-accent bg-accent-soft px-2.5 py-1.5 text-left shadow-sm transition max-lg:w-auto max-lg:min-w-[155px]';

const renderWorldSidebarButton = (
  locale: Locale,
  world: GameWorldEntry,
  active: boolean,
): string => {
  const g = nngMessagesFor(locale);
  const levels = gameLevelsInWorld(world.id);
  return `
    <button
      type="button"
      role="tab"
      data-nng-world-tab="${escapeHtml(world.id)}"
      data-nng-world-tab-game="${escapeHtml(world.game)}"
      aria-selected="${active ? 'true' : 'false'}"
      class="${active ? WORLD_TAB_ACTIVE_CLASS : WORLD_TAB_INACTIVE_CLASS}"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="rounded border border-accent/35 bg-panel px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent">${escapeHtml(formatWorldBadge(locale, world))}</span>
        <span data-nng-world-tab-progress="${escapeHtml(world.id)}" class="font-mono text-[10px] text-muted">${escapeHtml(g.worldProgress(0, levels.length))}</span>
      </div>
      <span class="truncate text-xs font-bold text-fg">${escapeHtml(world.title[locale])}</span>
      <div class="h-1 w-full overflow-hidden rounded-full bg-panel">
        <div data-nng-world-tab-bar="${escapeHtml(world.id)}" class="h-full rounded-full bg-ok transition-all duration-300" style="width: 0%"></div>
      </div>
    </button>`;
};

const renderWorldPanel = (
  locale: Locale,
  world: GameWorldEntry,
  active: boolean,
  prerequisite?: GameWorldEntry,
): string => {
  const g = nngMessagesFor(locale);
  const levels = gameLevelsInWorld(world.id);
  const firstWorldLevel = levels[0]!;
  const pills = levels
    .map(
      (level, idx) => `
      <a
        href="/${locale}/game/${encodeURIComponent(level.slug)}"
        data-nng-level-link="${escapeHtml(level.slug)}"
        class="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-line bg-panel-soft px-3 py-2 text-xs font-medium text-fg no-underline transition hover:border-accent hover:bg-accent-soft max-[1024px]:min-h-11 touch:min-h-11"
      >
        <span class="truncate" title="${escapeHtml(level.theoremName)}">${idx + 1}. ${escapeHtml(level.title[locale])}</span>
        <span data-nng-level-badge="${escapeHtml(level.slug)}" class="shrink-0 font-mono text-[11px] text-muted">#${level.order}</span>
      </a>`,
    )
    .join('');

  const prerequisiteHtml = prerequisite
    ? `<p data-nng-world-prereq="${escapeHtml(world.id)}" class="mt-0 mb-2.5 text-[11px] font-medium text-muted">${escapeHtml(
        g.multiGame.prerequisite(prerequisite.title[locale]),
      )}</p>`
    : '';

  const summaryBody = world.summary[locale].trim();
  const worldOverviewHtml = summaryBody
    ? `<details class="mb-4 rounded-xl border border-line bg-panel-soft px-3.5 text-sm leading-relaxed text-muted open:pb-3">
        <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-fg">
          <span>${escapeHtml(pickLocalized(locale, WORLD_OVERVIEW_LABELS))}</span>
        </summary>
        <div class="border-t border-line/60 pt-2.5">${renderGameMarkdown(summaryBody)}</div>
      </details>`
    : '';

  return `
    <article data-nng-world="${world.id}"${active ? '' : ' hidden'} class="flex flex-col rounded-2xl border border-line bg-panel p-5 shadow-sm">
      <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="rounded-full border border-accent/35 bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-bold text-accent">${escapeHtml(formatWorldBadge(locale, world))}</span>
          <span data-nng-world-progress="${world.id}" class="font-mono text-xs text-muted">${escapeHtml(g.worldProgress(0, levels.length))}</span>
        </div>
        <a
          data-nng-world-cta="${escapeHtml(world.id)}"
          href="/${locale}/game/${encodeURIComponent(firstWorldLevel.slug)}"
          class="${buttonClass} min-h-9 px-3.5 py-1.5 text-xs"
        >${escapeHtml(g.multiGame.continueWorldLevel(firstWorldLevel.title[locale]))}</a>
      </div>
      <h3 class="m-0 text-[20px] font-bold text-fg">${escapeHtml(world.title[locale])}</h3>
      <p data-nng-world-subtitle="${escapeHtml(world.id)}" class="mt-1 mb-2.5 text-xs font-semibold text-accent">${renderInlineCode(world.subtitle[locale])}</p>
      ${prerequisiteHtml}
      ${worldOverviewHtml}
      <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">${pills}</div>
    </article>`;
};

const renderGameSections = (locale: Locale): string => {
  const g = nngMessagesFor(locale);
  return GAME_REGISTRY.map((game, gameIndex) => {
    const isDefaultGame = gameIndex === 0;
    const levels = game.levels.length;
    const worlds = worldsForGame(game.id);
    const sidebarItems = worlds
      .map((world, index) => renderWorldSidebarButton(locale, world, index === 0))
      .join('');
    const worldPanels = worlds
      .map((world, index) =>
        renderWorldPanel(locale, world, index === 0, index > 0 ? worlds[index - 1] : undefined),
      )
      .join('');
    return `
      <section id="${gameAnchorId(game.id)}" data-nng-game-section="${game.id}"${isDefaultGame ? '' : ' hidden'} class="scroll-mt-24">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
          <div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <h2 class="m-0 text-[15px] font-bold text-fg">${escapeHtml(g.multiGame.tabs[game.id])}</h2>
            <p class="m-0 text-xs font-medium text-muted">${escapeHtml(
              g.multiGame.sectionMeta(worlds.length, levels),
            )}</p>
          </div>
          <span data-nng-game-progress="${game.id}" class="font-mono text-xs text-muted">${escapeHtml(
            g.worldProgress(0, levels),
          )}</span>
        </div>
        <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(250px,300px)_minmax(0,1fr)]">
          <aside class="min-w-0 lg:sticky lg:top-[84px] lg:max-h-[calc(100vh-108px)] lg:overflow-y-auto lg:pr-1.5">
            <p class="mt-0 mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-muted">${escapeHtml(g.multiGame.worldDirectoryTitle)}</p>
            <div role="tablist" class="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">${sidebarItems}</div>
          </aside>
          <div class="min-w-0">${worldPanels}</div>
        </div>
      </section>`;
  }).join('');
};

const renderGameTabs = (locale: Locale): string => {
  const g = nngMessagesFor(locale);
  return GAME_REGISTRY.map(
    (game, idx) => `
      <button
        type="button"
        role="tab"
        data-nng-game-tab="${game.id}"
        aria-selected="${idx === 0 ? 'true' : 'false'}"
        class="${idx === 0 ? GAME_TAB_ACTIVE_CLASS : GAME_TAB_INACTIVE_CLASS}"
      >
        <span>${escapeHtml(g.multiGame.tabs[game.id])}</span>
        <span data-nng-game-tab-progress="${game.id}" class="font-mono text-[11px] opacity-80">0/${game.levels.length}</span>
      </button>`,
  ).join('');
};

const ACHIEVEMENT_BADGES: Record<GameAchievementId, string> = {
  'nng-all-clear': 'NNG',
  'stg-master': 'STG',
  'logic-master': 'LOGIC',
  'all-games': 'ALL',
};

const ACHIEVEMENT_BADGES_ZH: Record<GameAchievementId, string> = {
  'nng-all-clear': '自然数',
  'stg-master': '集合论',
  'logic-master': '逻辑',
  'all-games': '全部游戏',
};

const ACHIEVEMENT_BADGES_BY_LOCALE: Record<Locale, Record<GameAchievementId, string>> = {
  en: ACHIEVEMENT_BADGES,
  zh: ACHIEVEMENT_BADGES_ZH,
};

const EMPTY_PROGRESS: NngProgressData = { version: 1, levels: {} };

const renderAchievementCards = (
  locale: Locale,
  achievements: readonly GameAchievement[],
): string => {
  const g = nngMessagesFor(locale);
  const badgeMap = ACHIEVEMENT_BADGES_BY_LOCALE[locale];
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
          <span class="rounded-full border border-line bg-panel px-2 py-0.5 font-mono text-[10px] font-bold text-accent">${badgeMap[achievement.id]}</span>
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
    <section class="max-w-[920px]">
      <p class="mt-0 mb-2 text-xs uppercase tracking-[0.12em] text-accent">${escapeHtml(g.eyebrow)}</p>
      <h1 class="mt-0 mb-2 text-[clamp(26px,4vw,40px)] tracking-[-0.02em]">${escapeHtml(g.title)}</h1>
      <p class="mt-0 mb-4 max-w-[680px] text-sm leading-relaxed text-muted">${escapeHtml(g.lead)}</p>
    </section>

    <div class="mb-4 rounded-2xl border border-line bg-panel p-4">
      <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span data-role="nng-total-progress" class="text-sm font-bold text-fg">${escapeHtml(
          g.multiGame.allGamesProgress(0, ALL_GAME_LEVELS.length),
        )}</span>
        <button type="button" data-role="nng-reset-progress" class="${ghostButtonClass} border-transparent px-2 text-xs text-muted/80 hover:border-line hover:text-fg">${escapeHtml(g.resetProgress)}</button>
      </div>
      <div class="h-2 w-full overflow-hidden rounded-full bg-panel-soft">
        <div data-role="nng-total-bar" class="h-full rounded-full bg-ok transition-all duration-300" style="width: 0%"></div>
      </div>
      <div class="mt-3.5 flex flex-wrap items-center justify-between gap-3">
        <a data-role="nng-continue-cta" href="/${locale}/game/${encodeURIComponent(firstLevel.slug)}" class="${buttonClass}">${escapeHtml(g.startFirstLevel)}</a>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" data-role="nng-export-progress" class="${ghostButtonClass} border-transparent px-2.5 text-xs hover:border-line">${escapeHtml(g.multiGame.exportProgress)}</button>
          <label class="${ghostButtonClass} cursor-pointer border-transparent px-2.5 text-xs hover:border-line">
            ${escapeHtml(g.multiGame.importProgress)}
            <input type="file" accept="application/json,.json" data-role="nng-import-progress" class="sr-only" />
          </label>
        </div>
      </div>
      <p data-role="nng-import-status" hidden class="mt-3 mb-0 text-xs font-medium"></p>
    </div>

    <div role="tablist" class="mb-4 flex flex-wrap gap-2" aria-label="${escapeHtml(g.title)}">${renderGameTabs(locale)}</div>

    <div class="mt-3">
      ${renderGameSections(locale)}
    </div>

    <section class="mt-8 rounded-2xl border border-line bg-panel p-5">
      <h2 class="m-0 mb-1 text-[16px] font-bold">${escapeHtml(g.multiGame.achievementsTitle)}</h2>
      <p class="mt-0 mb-4 text-sm leading-relaxed text-muted">${escapeHtml(g.multiGame.achievementsLead)}</p>
      <div data-role="nng-achievements" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        ${renderAchievementCards(locale, computeGameAchievements(EMPTY_PROGRESS))}
      </div>
    </section>

    <section class="mt-6 rounded-2xl border border-line bg-panel p-5">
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
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(reader.error ?? new Error('Failed to read file.'));
        reader.readAsText(file);
      });

const gameIdFromHash = (): GameId | null => {
  if (typeof location === 'undefined') return null;
  const hash = location.hash.replace(/^#/, '');
  for (const game of GAME_REGISTRY) {
    if (hash === gameAnchorId(game.id)) return game.id;
  }
  return null;
};

export const mountGameHub = (root: HTMLElement, locale: Locale): void => {
  const g = nngMessagesFor(locale);
  const store = new NngProgressStore();

  const defaultWorldForGame = (gameId: GameId): GameWorldId => {
    const game = GAME_REGISTRY.find((entry) => entry.id === gameId) ?? GAME_REGISTRY[0]!;
    const recommendedSlug = store.nextRecommendedSlug(game.levels);
    const recommended = gameLevelBySlug(recommendedSlug);
    return recommended?.world ?? worldsForGame(game.id)[0]!.id;
  };

  let activeGame: GameId = gameIdFromHash() ?? GAME_REGISTRY[0]!.id;
  const activeWorldByGame = new Map<GameId, GameWorldId>(
    GAME_REGISTRY.map((game) => [game.id, defaultWorldForGame(game.id)]),
  );

  const syncNavigationVisibility = () => {
    for (const tab of root.querySelectorAll<HTMLButtonElement>('[data-nng-game-tab]')) {
      const selected = tab.dataset.nngGameTab === activeGame;
      tab.setAttribute('aria-selected', String(selected));
      tab.className = selected ? GAME_TAB_ACTIVE_CLASS : GAME_TAB_INACTIVE_CLASS;
    }
    for (const section of root.querySelectorAll<HTMLElement>('[data-nng-game-section]')) {
      section.hidden = section.dataset.nngGameSection !== activeGame;
    }

    const activeWorld = activeWorldByGame.get(activeGame) ?? defaultWorldForGame(activeGame);
    for (const tab of root.querySelectorAll<HTMLButtonElement>('[data-nng-world-tab]')) {
      if (tab.dataset.nngWorldTabGame !== activeGame) continue;
      const selected = tab.dataset.nngWorldTab === activeWorld;
      tab.setAttribute('aria-selected', String(selected));
      tab.className = selected ? WORLD_TAB_ACTIVE_CLASS : WORLD_TAB_INACTIVE_CLASS;
    }
    const activeSection = root.querySelector<HTMLElement>(
      `[data-nng-game-section="${activeGame}"]`,
    );
    if (activeSection) {
      for (const panel of activeSection.querySelectorAll<HTMLElement>('[data-nng-world]')) {
        panel.hidden = panel.dataset.nngWorld !== activeWorld;
      }
    }
  };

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
      const worlds = worldsForGame(game.id);
      for (const [index, world] of worlds.entries()) {
        const stats = store.worldStats(game.levels, world.id);
        const worldPct = stats.total > 0 ? Math.round((stats.cleared / stats.total) * 100) : 0;
        const wpEl = root.querySelector<HTMLElement>(`[data-nng-world-progress="${world.id}"]`);
        if (wpEl) wpEl.textContent = g.worldProgress(stats.cleared, stats.total);
        const tabProgressEl = root.querySelector<HTMLElement>(
          `[data-nng-world-tab-progress="${world.id}"]`,
        );
        if (tabProgressEl) tabProgressEl.textContent = g.worldProgress(stats.cleared, stats.total);
        const tabBarEl = root.querySelector<HTMLElement>(`[data-nng-world-tab-bar="${world.id}"]`);
        if (tabBarEl) tabBarEl.style.width = `${worldPct}%`;

        const worldLevels = gameLevelsInWorld(world.id);
        const nextInWorld =
          worldLevels.find((lvl) => !store.get(lvl.slug).cleared) ?? worldLevels[0]!;
        const worldCtaEl = root.querySelector<HTMLAnchorElement>(
          `[data-nng-world-cta="${world.id}"]`,
        );
        if (worldCtaEl) {
          worldCtaEl.href = `/${locale}/game/${encodeURIComponent(nextInWorld.slug)}`;
          worldCtaEl.textContent = g.multiGame.continueWorldLevel(nextInWorld.title[locale]);
        }

        const prereqEl = root.querySelector<HTMLElement>(`[data-nng-world-prereq="${world.id}"]`);
        if (!prereqEl) continue;
        if (index === 0) {
          prereqEl.hidden = true;
          continue;
        }
        const previous = worlds[index - 1]!;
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
          'inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-ok/45 bg-ok/10 px-3 py-2 text-xs font-semibold text-fg no-underline transition hover:border-ok max-[1024px]:min-h-11 touch:min-h-11';
        badgeEl.textContent = g.clearedBadge;
        badgeEl.className = 'shrink-0 font-mono text-[11px] font-bold text-ok';
      } else if (level.slug === recommendedSlug) {
        linkEl.className =
          'inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-accent bg-accent-soft px-3 py-2 text-xs font-semibold text-fg no-underline transition max-[1024px]:min-h-11 touch:min-h-11';
        badgeEl.textContent = g.recommendedBadge;
        badgeEl.className = 'shrink-0 font-mono text-[11px] font-bold text-accent';
      } else {
        linkEl.className =
          'inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-line bg-panel-soft px-3 py-2 text-xs font-medium text-fg no-underline transition hover:border-accent hover:bg-accent-soft max-[1024px]:min-h-11 touch:min-h-11';
        badgeEl.textContent = `#${level.order}`;
        badgeEl.className = 'shrink-0 font-mono text-[11px] text-muted';
      }
    }

    syncNavigationVisibility();
  };

  for (const gameTab of root.querySelectorAll<HTMLButtonElement>('[data-nng-game-tab]')) {
    gameTab.addEventListener('click', () => {
      const nextGame = gameTab.dataset.nngGameTab as GameId | undefined;
      if (!nextGame) return;
      activeGame = nextGame;
      syncNavigationVisibility();
    });
  }

  for (const worldTab of root.querySelectorAll<HTMLButtonElement>('[data-nng-world-tab]')) {
    worldTab.addEventListener('click', () => {
      const worldId = worldTab.dataset.nngWorldTab as GameWorldId | undefined;
      const gameId = worldTab.dataset.nngWorldTabGame as GameId | undefined;
      if (!worldId || !gameId) return;
      activeGame = gameId;
      activeWorldByGame.set(gameId, worldId);
      syncNavigationVisibility();
    });
  }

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
    for (const game of GAME_REGISTRY) {
      activeWorldByGame.set(game.id, defaultWorldForGame(game.id));
    }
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
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    });

  root
    .querySelector<HTMLInputElement>('[data-role="nng-import-progress"]')
    ?.addEventListener('change', (event) => {
      const input = event.currentTarget as HTMLInputElement;
      const file = input.files?.[0];
      if (!file) return;
      void (async () => {
        try {
          const result = store.importProgressJson(await readImportedFile(file));
          if (result.ok) {
            for (const game of GAME_REGISTRY) {
              activeWorldByGame.set(game.id, defaultWorldForGame(game.id));
            }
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
      })();
    });

  paint();
};
