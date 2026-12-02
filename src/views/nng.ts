/**
 * 自然数游戏（NNG 改编版）纯渲染与浏览器挂载：
 * - `renderGameHub` / `mountGameHub`：4 大世界 23 关世界地图、推荐下一关、二级「开发中」入口与 Apache-2.0 致谢；
 * - 单关互动舞台与防呆单步护航实现见 `nng-level-view.ts` 并由此统一重导出。
 */
import { buttonClass, ghostButtonClass } from '../components/ui';
import { messagesFor, type Locale } from '../i18n';
import {
  gameLevelPath,
  NNG_LEVELS,
  NNG_WORLDS,
  nngLevelBySlug,
  nngLevelsInWorld,
  nngWorldById,
} from '../nng-levels';
import { NngProgressStore } from '../nng-progress';
import { escapeHtml } from './html';
import { renderGameMarkdown } from './nng-level-markup';

export { applyNngChipSnippet, mountGameLevel, renderGameLevel } from './nng-level-view';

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
      <details class="mb-3 rounded-xl border border-line bg-panel-soft px-3 py-2 text-sm leading-relaxed text-muted">
        <summary class="cursor-pointer text-xs font-bold text-fg">${escapeHtml(world.title[locale])}</summary>
        <div class="mt-2">${renderGameMarkdown(world.summary[locale])}</div>
      </details>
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
