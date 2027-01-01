import { buttonClass, ghostButtonLgClass } from '../components/ui';
import { REPO_URL } from '../site/feedback';
import { coreMessagesFor, type Locale } from '../i18n/core';
import { LESSON_CATALOG, lessonMessagesFor } from '../i18n/lessons';
import { firstUncompletedLesson } from '../site/progress';
import { FIRST_LESSON_SLUG } from '../site/router';
import { escapeHtml, renderInlineCode } from './html';

const computeHomeState = (
  locale: Locale,
  _visited: ReadonlySet<string> = new Set(),
  completed: ReadonlySet<string> = new Set(),
) => {
  void _visited;
  const t = coreMessagesFor(locale).home;
  const lessonMsgs = lessonMessagesFor(locale);
  const lessonSlugs = LESSON_CATALOG.map((lesson) => lesson.slug);
  const target = firstUncompletedLesson(lessonSlugs, completed) ?? FIRST_LESSON_SLUG;
  const targetIndex = Math.max(0, lessonSlugs.indexOf(target)) + 1;
  const cta = completed.size > 0 ? t.continueCta(targetIndex) : t.ctaPrimary;

  const introLessons = LESSON_CATALOG.filter((lesson) => lesson.track === 'intro');
  const mathLessons = LESSON_CATALOG.filter((lesson) => lesson.track === 'math');
  const engLessons = LESSON_CATALOG.filter((lesson) => lesson.track === 'eng');
  const introTarget =
    firstUncompletedLesson(
      introLessons.map((lesson) => lesson.slug),
      completed,
    ) ?? FIRST_LESSON_SLUG;
  const mathTarget =
    mathLessons.length > 0
      ? firstUncompletedLesson(
          mathLessons.map((lesson) => lesson.slug),
          completed,
        )
      : undefined;
  const engTarget =
    engLessons.length > 0
      ? firstUncompletedLesson(
          engLessons.map((lesson) => lesson.slug),
          completed,
        )
      : undefined;

  return {
    t,
    lessonMsgs,
    target,
    cta,
    introLessons,
    mathLessons,
    engLessons,
    introTarget,
    mathTarget,
    engTarget,
  };
};

export const renderHome = (
  locale: Locale,
  visited: ReadonlySet<string> = new Set(),
  completed: ReadonlySet<string> = new Set(),
): string => {
  const {
    t,
    lessonMsgs,
    target,
    cta,
    introLessons,
    mathLessons,
    engLessons,
    introTarget,
    mathTarget,
    engTarget,
  } = computeHomeState(locale, visited, completed);

  const pathCard = (
    track: 'intro' | 'math' | 'eng',
    lessons: typeof introLessons,
    href: string,
  ) => {
    const ctaLabel = escapeHtml(`${t.courseCta}: ${lessonMsgs.tracks[track].title}`);
    return `
    <article class="flex flex-col rounded-2xl border border-line bg-panel p-6">
      <h3 class="mt-0 mb-2 text-[18px] font-bold">${lessonMsgs.tracks[track].title}</h3>
      <p class="mt-0 mb-3 flex-1 text-[15px] leading-relaxed text-muted">${lessonMsgs.tracks[track].lead}</p>
      <p class="mt-0 mb-3 text-[13.5px] uppercase tracking-[0.08em] text-muted">${t.pathMeta(lessons.length)}</p>
      <details class="mb-4 text-[13.5px] text-muted">
        <summary class="min-h-11 cursor-pointer select-none py-2.5 text-muted hover:text-fg">${escapeHtml(t.pathLessonsToggle(lessons.length))}</summary>
        <ol class="mt-2 mb-0 list-decimal space-y-1 pl-5">
          ${lessons
            .map(
              (lesson) =>
                `<li><a class="text-muted no-underline hover:text-accent hover:underline" href="/${locale}/learn/${lesson.slug}">${escapeHtml(lesson.title[locale])}</a></li>`,
            )
            .join('')}
        </ol>
      </details>
      <a class="${buttonClass} self-start" data-home-cta="${track}" href="/${locale}/learn/${href}" aria-label="${ctaLabel}">${t.courseCta}</a>
    </article>`;
  };

  const features = t.features
    .map(
      (feature) => `
      <article class="flex h-full flex-col rounded-[14px] border border-line bg-panel p-5">
        <h3 class="mt-0 mb-2 text-[16px] font-bold">${feature.title}</h3>
        <p class="m-0 flex-1 text-[14.5px] leading-relaxed text-muted">${feature.body}</p>
      </article>`,
    )
    .join('');

  const demo = t.demo;
  const demoStep = demo.steps[0]!;
  const demoLabels = demo.steps.map((_, index) => demo.stepLabel(index + 1, demo.steps.length));
  const demoCard = `
      <div
        class="rounded-2xl border border-accent bg-accent-soft p-6 shadow-sm"
        data-role="home-demo"
        data-demo-step="0"
        data-demo-steps="${escapeHtml(JSON.stringify(demo.steps))}"
        data-demo-labels="${escapeHtml(JSON.stringify(demoLabels))}"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="m-0 text-[18px] font-bold">${demo.title}</h2>
          <span data-role="demo-count" class="font-mono text-[13.5px] tabular-nums text-muted">${demo.stepLabel(1, demo.steps.length)}</span>
        </div>
        <p class="mt-2.5 mb-4 text-[15px] leading-relaxed text-muted">${demo.body}</p>
        <pre data-role="demo-goal" class="m-0 overflow-auto rounded-lg border border-line bg-panel px-4 py-3.5 font-mono text-[15px] leading-[1.7] text-fg">${escapeHtml(demoStep.goal)}</pre>
        <p data-role="demo-note" class="mt-3 mb-4 text-[15px] leading-relaxed text-muted">${renderInlineCode(demoStep.note)}</p>
        <div class="flex flex-wrap gap-2">
          <button class="${buttonClass}" type="button" data-role="demo-next">${demo.next}</button>
          <button class="inline-flex min-h-10 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg border border-line bg-panel px-3.5 text-[14.5px] text-muted hover:text-fg" type="button" data-role="demo-reset">${demo.reset}</button>
          <button class="inline-flex min-h-10 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg border border-line bg-panel px-3.5 text-[14.5px] text-muted hover:text-fg" type="button" data-role="demo-wrong" aria-expanded="false">${escapeHtml(demo.wrong.toggle)}</button>
        </div>
        <div data-role="demo-wrong-panel" class="mt-4 rounded-lg border border-line bg-panel p-4" hidden>
          <p class="mt-0 mb-2 text-[14.5px] font-bold text-fg">${escapeHtml(demo.wrong.title)}</p>
          <pre class="m-0 max-w-full overflow-x-auto rounded-lg border border-line bg-panel-soft px-3.5 py-3 font-mono text-[14px] leading-[1.7] text-fg">${escapeHtml(demo.wrong.code)}</pre>
          <pre data-role="demo-wrong-error" role="status" aria-live="polite" class="m-0 mt-3 max-w-full overflow-x-auto rounded-lg border border-line bg-panel-soft px-3.5 py-3 font-mono text-[13.5px] leading-[1.7] text-fg">${escapeHtml(demo.wrong.error)}</pre>
          <p class="mt-3 mb-3 text-[14.5px] leading-relaxed text-muted">${renderInlineCode(demo.wrong.note)}</p>
          <a class="${buttonClass}" data-role="demo-wrong-cta" href="/${locale}/playground">${escapeHtml(demo.wrong.cta)}</a>
        </div>
      </div>`;

  return `
    <section
      data-role="home-hero"
      class="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.12fr)_minmax(380px,0.88fr)] lg:items-start lg:gap-10"
    >
      <div class="min-w-0">
        <p class="mt-0 mb-2.5 text-[13.5px] uppercase tracking-[0.12em] text-accent">${t.eyebrow}</p>
        <h1 class="mt-0 mb-4 text-balance text-[clamp(30px,3.6vw,46px)] leading-[1.22] tracking-[-0.02em]">${t.title}</h1>
        <p class="mt-0 mb-3.5 max-w-[700px] text-[clamp(16px,1.5vw,19px)] leading-relaxed text-muted">${t.lead}</p>
        <p class="mt-0 mb-6 max-w-[700px] text-[15px] leading-relaxed text-muted">${t.heroNote}</p>
        <div class="flex flex-wrap items-center gap-3">
          <a class="${buttonClass} h-auto flex-col items-start gap-0.5 py-2.5 leading-tight" data-home-cta="primary" href="/${locale}/learn/${target}">
            <span data-home-cta-label>${escapeHtml(cta)}</span>
            <span class="text-xs font-normal opacity-85">${escapeHtml(t.ctaPrimarySub)}</span>
          </a>
          <a class="${ghostButtonLgClass} h-auto flex-col items-start gap-0.5 py-2.5 leading-tight" data-home-cta="hero-game" href="/${locale}/game">
            <span>${escapeHtml(t.ctaArcade)}</span>
            <span class="text-xs font-normal text-muted">${escapeHtml(t.ctaArcadeSub)}</span>
          </a>
          <a class="inline-flex min-h-10 max-[1024px]:min-h-11 touch:min-h-11 flex-col items-start justify-center gap-0.5 rounded-[9px] border border-line/75 bg-panel-soft/60 px-4 py-2.5 text-sm font-medium leading-tight text-muted no-underline transition hover:border-line-strong hover:bg-panel-soft hover:text-fg" data-home-cta="playground" href="/${locale}/playground">
            <span>${escapeHtml(t.ctaSecondary)}</span>
            <span class="text-xs font-normal text-muted">${escapeHtml(t.ctaSecondarySub)}</span>
          </a>
        </div>
        <p data-role="seo-facts" class="mt-5 mb-0 max-w-[700px] text-[13.5px] leading-relaxed text-muted">
          ${escapeHtml(t.facts(LESSON_CATALOG.length))}
          <a class="inline-flex min-h-7 max-[1024px]:min-h-11 touch:min-h-11 items-center text-accent no-underline hover:underline" href="${REPO_URL}" target="_blank" rel="noreferrer">${escapeHtml(t.factsRepo)}</a>
        </p>
      </div>
      <div class="min-w-0">${demoCard}</div>
    </section>

    <section class="mt-[clamp(40px,5vw,64px)]">
      <h2 class="mt-0 mb-4.5 text-[14px] uppercase tracking-[0.08em] text-muted">${t.pathsTitle}</h2>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-4">
        ${pathCard('intro', introLessons, introTarget)}
        ${mathTarget ? pathCard('math', mathLessons, mathTarget) : ''}
        ${engTarget ? pathCard('eng', engLessons, engTarget) : ''}
      </div>
    </section>

    <section class="mt-[clamp(40px,5vw,64px)]">
      <div class="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] gap-4">
        <article class="flex flex-col rounded-2xl border border-accent/45 bg-panel p-6">
          <h2 class="mt-0 mb-2.5 text-[18px] font-bold">${escapeHtml(t.gameTitle)}</h2>
          <p class="mt-0 mb-4 flex-1 text-[15px] leading-relaxed text-muted">${escapeHtml(t.gameBody)}</p>
          <a class="${buttonClass} mt-auto self-start" data-home-cta="game" href="/${locale}/game">${escapeHtml(t.gameCta)}</a>
        </article>
        <article class="flex flex-col rounded-2xl border border-line bg-panel p-6">
          <h2 class="mt-0 mb-2.5 text-[18px] font-bold">${escapeHtml(t.challengesTitle)}</h2>
          <p class="mt-0 mb-4 flex-1 text-[15px] leading-relaxed text-muted">${escapeHtml(t.challengesBody)}</p>
          <a class="${ghostButtonLgClass} mt-auto self-start" data-home-cta="challenges" href="/${locale}/challenges">${escapeHtml(t.challengesCta)}</a>
        </article>
      </div>
    </section>

    <section class="mt-[clamp(40px,5vw,64px)]">
      <div class="mb-4.5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="m-0 text-[14px] uppercase tracking-[0.08em] text-muted">${t.featuresTitle}</h2>
        <p class="m-0 font-mono text-[13.5px] text-muted">${escapeHtml(t.featuresLead)}</p>
      </div>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">${features}</div>
    </section>

    <section class="mt-[clamp(40px,5vw,64px)]">
      <article class="rounded-2xl border border-line bg-panel p-6">
        <h2 class="mt-0 mb-2.5 text-[18px] font-bold">${t.limitsTitle}</h2>
        <p class="mt-0 mb-4 text-[15px] leading-relaxed text-muted last:mb-0">${t.limitsBody}</p>
      </article>
    </section>

    <section data-role="home-faq" class="mt-[clamp(40px,5vw,64px)]">
      <h2 class="mt-0 mb-4.5 text-[14px] uppercase tracking-[0.08em] text-muted">${escapeHtml(t.faqTitle)}</h2>
      <div class="space-y-2.5">
        ${t.faq
          .map(
            (entry) => `
        <details class="rounded-2xl border border-line bg-panel px-5 py-2">
          <summary class="min-h-11 cursor-pointer py-2 text-[15.5px] font-semibold text-fg">${escapeHtml(entry.q)}</summary>
          <p class="mt-2.5 mb-0 text-[15px] leading-relaxed text-muted">${escapeHtml(entry.a)}</p>
        </details>`,
          )
          .join('')}
      </div>
    </section>
  `;
};

/** SSG 静态页水合：就地更新进度相关的 CTA 链接与文案，避免整树重建重置 LCP。 */
export const hydrateHome = (
  root: HTMLElement,
  locale: Locale,
  visited: ReadonlySet<string> = new Set(),
  completed: ReadonlySet<string> = new Set(),
): void => {
  const { t, cta, target, introTarget, mathTarget, engTarget } = computeHomeState(
    locale,
    visited,
    completed,
  );
  const primary = root.querySelector<HTMLAnchorElement>('[data-home-cta="primary"]');
  if (primary) {
    primary.href = `/${locale}/learn/${target}`;
    const label = primary.querySelector<HTMLElement>('[data-home-cta-label]');
    if (label) label.textContent = cta;
    else primary.textContent = cta;
  }
  const intro = root.querySelector<HTMLAnchorElement>('[data-home-cta="intro"]');
  if (intro) intro.href = `/${locale}/learn/${introTarget}`;
  const math = root.querySelector<HTMLAnchorElement>('[data-home-cta="math"]');
  if (math && mathTarget) math.href = `/${locale}/learn/${mathTarget}`;
  const eng = root.querySelector<HTMLAnchorElement>('[data-home-cta="eng"]');
  if (eng && engTarget) eng.href = `/${locale}/learn/${engTarget}`;

  // 零下载演示：纯前端状态切换，不触碰 Lean 运行时，也不会触发资产下载。
  const demo = root.querySelector<HTMLElement>('[data-role="home-demo"]');
  if (!demo || demo.dataset.bound === 'true') return;
  demo.dataset.bound = 'true';

  const steps = t.demo.steps;
  const countEl = demo.querySelector<HTMLElement>('[data-role="demo-count"]');
  const goalEl = demo.querySelector<HTMLElement>('[data-role="demo-goal"]');
  const noteEl = demo.querySelector<HTMLElement>('[data-role="demo-note"]');
  const nextEl = demo.querySelector<HTMLButtonElement>('[data-role="demo-next"]');
  const resetEl = demo.querySelector<HTMLButtonElement>('[data-role="demo-reset"]');
  const wrongEl = demo.querySelector<HTMLButtonElement>('[data-role="demo-wrong"]');
  const wrongPanel = demo.querySelector<HTMLElement>('[data-role="demo-wrong-panel"]');
  const parsedStep = Number(demo.dataset.demoStep ?? 0);
  let step = Number.isFinite(parsedStep)
    ? Math.max(0, Math.min(steps.length - 1, Math.trunc(parsedStep)))
    : 0;

  const paint = () => {
    const current = steps[step] ?? steps[0]!;
    demo.dataset.demoStep = String(step);
    if (goalEl) goalEl.textContent = current.goal;
    if (noteEl) noteEl.innerHTML = renderInlineCode(current.note);
    if (countEl) countEl.textContent = t.demo.stepLabel(step + 1, steps.length);
    if (nextEl) nextEl.disabled = step >= steps.length - 1;
  };

  const setWrongOpen = (open: boolean) => {
    if (wrongPanel) wrongPanel.hidden = !open;
    wrongEl?.setAttribute('aria-expanded', String(open));
  };

  nextEl?.addEventListener('click', () => {
    step = Math.min(step + 1, steps.length - 1);
    paint();
    setWrongOpen(false);
  });
  resetEl?.addEventListener('click', () => {
    step = 0;
    paint();
    setWrongOpen(false);
  });
  wrongEl?.addEventListener('click', () => {
    setWrongOpen(Boolean(wrongPanel?.hidden));
  });
  paint();
};
