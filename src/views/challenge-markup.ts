/**
 * 挑战区的纯 HTML 渲染模板（列表页 + 详情页），供 SSG 与浏览器回退共用。
 */
import {
  challengeBySlug,
  challengePath,
  challengesPath,
  CHALLENGES,
  type Challenge,
} from '../challenges/challenges';
import { renderLeanMarkup } from '../components/lean-markup';
import { buttonClass, ghostButtonClass, toolbarButtonClass } from '../components/ui';
import type { DraftKey } from '../site/brands';
import { draftKeyFor } from '../site/draft';
import type { ChallengeMode } from '../lean/exercise';
import { issueUrl } from '../site/feedback';
import { challengesMessagesFor } from '../i18n/challenges';
import { coreMessagesFor, type Locale } from '../i18n/core';
import { renderNotFound } from '../site/page-meta';
import { renderProgressBackup } from './challenge-progress-ui';
import { escapeHtml, renderInlineCode } from './html';
import { renderProofTower } from './proof-tower-ui';

/** 每道题一份独立草稿，避免不同题目的骨架互相覆盖。 */
export const challengeDraftKey = (slug: string): DraftKey => draftKeyFor(`challenge-${slug}`);

const playgroundLink = (locale: Locale, slug: string): string =>
  `/${locale}/playground?challenge=${encodeURIComponent(slug)}`;

/** 四大主题游乐区固定顺序，先把最具传播感与 0 MB 互动实验台的展区放前面。 */
const MODE_ORDER: readonly ChallengeMode[] = ['verdict', 'bugfix', 'bounty', 'classic'];

/** 每个展区一套静态 Tailwind 类，保证 JIT 能扫描到。 */
const SECTION_STYLE: Record<ChallengeMode, { frame: string; accent: string; chip: string }> = {
  classic: {
    frame: 'border-accent/40',
    accent: 'text-accent',
    chip: 'border-accent/30 bg-accent-soft text-accent',
  },
  verdict: {
    frame: 'border-warn/40',
    accent: 'text-warn',
    chip: 'border-warn/40 bg-warn/10 text-warn',
  },
  bugfix: {
    frame: 'border-err/35',
    accent: 'text-err',
    chip: 'border-err/35 bg-err/10 text-err',
  },
  bounty: {
    frame: 'border-ok/40',
    accent: 'text-ok',
    chip: 'border-ok/40 bg-ok/10 text-ok',
  },
};

export const ACTIVE_VERDICT_CLASS = `${ghostButtonClass} border-warn bg-warn/15 text-fg`;
export const ACTIVE_PREDICTION_CLASS = `${ghostButtonClass} border-accent bg-accent-soft text-fg`;
export const PREDICTION_MATCHED_BADGE_CLASS =
  'm-0 mt-2 inline-flex flex-wrap items-center rounded-full border border-ok/45 bg-ok/15 px-2.5 py-1 text-xs font-bold text-ok';
export const PREDICTION_TWIST_BADGE_CLASS =
  'm-0 mt-2 inline-flex flex-wrap items-center rounded-full border border-warn/45 bg-warn/15 px-2.5 py-1 text-xs font-bold text-warn';
export const SOLVED_CARD_CLASS = 'flex flex-col rounded-xl border border-ok/40 bg-panel-soft p-4';
export const DEFAULT_CARD_CLASS = 'flex flex-col rounded-xl border border-line bg-panel-soft p-4';

const renderIntro = (locale: Locale, open = true): string => {
  const t = challengesMessagesFor(locale).intro;
  const steps = t.steps
    .map(
      (step) => `
        <li class="rounded-lg border border-line bg-panel-soft p-3">
          <p class="m-0 text-[13px] font-[650]">${escapeHtml(step.title)}</p>
          <p class="mt-1 mb-0 text-xs leading-relaxed text-muted">${escapeHtml(step.text)}</p>
        </li>`,
    )
    .join('');
  return `
    <details data-role="challenge-intro"${open ? ' open' : ''} class="rounded-2xl border border-line bg-panel p-5">
      <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-sm font-[650]">${escapeHtml(t.title)}</summary>
      <p class="mt-2 mb-0 max-w-[720px] text-sm leading-relaxed text-muted">${escapeHtml(t.body)}</p>
      <ol class="m-0 mt-3 grid list-none grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-2 p-0">${steps}</ol>
      <p class="mt-3 mb-0 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2 text-xs leading-relaxed text-fg">${escapeHtml(t.codeNote)}</p>
    </details>`;
};

const challengeCard = (locale: Locale, challenge: Challenge, index: number): string => {
  const t = challengesMessagesFor(locale);
  const style = SECTION_STYLE[challenge.mode];
  return `
    <article data-challenge-slug="${escapeHtml(challenge.slug)}" class="${DEFAULT_CARD_CLASS}">
      <div class="mb-2 flex flex-wrap items-center justify-between gap-1.5">
        <p class="m-0 text-xs uppercase tracking-[0.08em] text-muted">${String(index + 1).padStart(2, '0')}</p>
        <span class="rounded-full border px-2 py-0.5 text-[11px] font-[650] ${style.chip}">${escapeHtml(t.modes[challenge.mode])}</span>
      </div>
      <h3 class="m-0 mb-2 text-[16px] font-bold">${escapeHtml(challenge.title[locale])}</h3>
      <p class="m-0 mb-3 flex-1 text-sm leading-relaxed text-muted">${escapeHtml(challenge.summary[locale])}</p>
      <p data-role="card-badges" class="m-0 mb-1.5 text-xs leading-relaxed text-ok"></p>
      <p data-role="card-best" class="m-0 mb-3 text-xs text-muted" hidden></p>
      <div class="mt-auto flex flex-wrap gap-2">
        <a class="${buttonClass}" href="${challengePath(locale, challenge.slug)}">${t.cardCta}</a>
        <a class="${ghostButtonClass}" href="${playgroundLink(locale, challenge.slug)}">${t.detail.openInPlayground}</a>
      </div>
    </article>`;
};

export const renderChallenges = (locale: Locale): string => {
  const t = challengesMessagesFor(locale);
  const sections = MODE_ORDER.map((mode) => {
    const items = CHALLENGES.filter((challenge) => challenge.mode === mode);
    if (items.length === 0) return '';
    const style = SECTION_STYLE[mode];
    return `
      <section
        data-challenge-section="${mode}"
        class="rounded-2xl border ${style.frame} bg-panel p-[clamp(14px,2vw,22px)]"
      >
        <header class="mb-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div class="min-w-0">
            <h2 class="m-0 text-[clamp(20px,2.4vw,26px)] tracking-[-0.01em] ${style.accent}">${escapeHtml(t.modes[mode])}</h2>
            <p class="mt-1.5 mb-0 max-w-[680px] text-sm leading-relaxed text-muted">${escapeHtml(t.modeLeads[mode])}</p>
          </div>
          <span class="rounded-full border px-2.5 py-1 text-xs font-[650] ${style.chip}">${escapeHtml(t.modeCount(items.length))}</span>
        </header>
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">${items
          .map((challenge, index) => challengeCard(locale, challenge, index))
          .join('')}</div>
      </section>`;
  }).join('');

  return `
    <aside
      data-role="dev-prototype-banner"
      class="mb-6 rounded-2xl border border-warn/45 bg-warn/10 p-4"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0 max-w-[680px]">
          <p class="m-0 mb-1 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-warn">${escapeHtml(t.devBanner.badge)}</p>
          <h2 class="m-0 mb-1 text-base font-bold text-fg">${escapeHtml(t.devBanner.title)}</h2>
          <p class="m-0 text-sm leading-relaxed text-muted">${escapeHtml(t.devBanner.body)}</p>
        </div>
        <a href="/${locale}/game" class="${buttonClass} shrink-0">${escapeHtml(t.devBanner.gameCta)}</a>
      </div>
    </aside>

    <section class="max-w-[760px]">
      <p class="mt-0 mb-2 text-xs uppercase tracking-[0.12em] text-accent">${t.eyebrow}</p>
      <h1 class="mt-0 mb-4 text-[clamp(28px,4.4vw,42px)] tracking-[-0.02em]">${t.title}</h1>
      <p class="mt-0 mb-0 max-w-[640px] text-[clamp(15px,1.6vw,18px)] leading-relaxed text-muted">${t.lead}</p>
    </section>

    <section data-role="dev-prototype-section">${renderProofTower(locale)}</section>

    <section class="mt-[clamp(32px,5vw,52px)]">
      <div class="max-w-[760px]">
        <h2 class="m-0 text-[clamp(20px,2.6vw,28px)] tracking-[-0.01em]">${escapeHtml(t.archiveTitle)}</h2>
        <p class="mt-1.5 mb-0 text-sm leading-relaxed text-muted">${escapeHtml(t.archiveLead)}</p>
      </div>
      <section
        data-role="challenge-summary"
        class="mt-4 rounded-xl border border-line bg-panel px-4 py-3 text-[13px] font-[650]"
      >
        <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span data-role="summary-solved">${escapeHtml(t.summary.solved(0, CHALLENGES.length))}</span>
          <span data-role="summary-badges" class="text-muted">${escapeHtml(t.summary.badges(0, 0, 0))}</span>
          <span data-role="summary-pct" class="font-mono text-xs text-accent">${escapeHtml(t.summary.progressPct(0))}</span>
          ${renderProgressBackup(t)}
        </div>
        <div class="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-panel-soft">
          <div data-role="summary-progress-bar" class="h-full rounded-full bg-ok transition-all duration-300" style="width: 0%"></div>
        </div>
      </section>
      <div class="mt-4">${renderIntro(locale, false)}</div>
      <section
        data-role="challenge-list"
        class="mt-5 flex flex-col gap-4"
      >${sections}</section>
    </section>
  `;
};

export const renderChallenge = (locale: Locale, slug: string | undefined): string => {
  const challenge = challengeBySlug(slug);
  if (!challenge) return renderNotFound(locale);

  const index = CHALLENGES.findIndex((item) => item.slug === challenge.slug);
  const prevChallenge = index > 0 ? CHALLENGES[index - 1] : undefined;
  const nextChallenge =
    index >= 0 && index + 1 < CHALLENGES.length ? CHALLENGES[index + 1] : undefined;

  const t = challengesMessagesFor(locale);
  const detail = t.detail;
  const panelMessages = {
    ...coreMessagesFor(locale).playground,
    title: t.editorTitle,
    hint: detail.starterNote,
  };
  const tactics = challenge.tactics
    .map(
      (tactic, tacticIndex) => `
        <div class="rounded-lg border border-line bg-panel-soft p-2.5">
          <button type="button" class="${toolbarButtonClass}" data-tactic-index="${tacticIndex}">${escapeHtml(tactic.label[locale])}</button>
          <p class="mt-1.5 mb-0 text-xs leading-relaxed text-muted">${escapeHtml(tactic.description[locale])}</p>
        </div>`,
    )
    .join('');

  const tacticsBody = `
    <p class="mt-1.5 mb-0 text-xs leading-relaxed text-muted">${detail.tacticsHint}</p>
    <div class="mt-2.5 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2">${tactics}</div>
  `;
  const tacticsSectionContent =
    challenge.mode === 'verdict'
      ? `<details data-role="verdict-tactics-disclosure" class="mt-2">
          <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-xs font-[650] text-muted hover:text-fg">${escapeHtml(detail.verdictTacticsDisclosure)}</summary>
          ${tacticsBody}
        </details>`
      : `<details data-role="tactics-disclosure" class="mt-2">
          <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-xs font-[650] text-muted hover:text-fg">${escapeHtml(detail.tacticsDisclosure)}</summary>
          ${tacticsBody}
        </details>`;

  const verdictPrediction =
    challenge.mode === 'verdict' && challenge.verdictBranches
      ? `
      <section data-role="verdict-prediction" class="mt-4 max-w-[760px] rounded-2xl border border-accent/35 bg-panel-soft p-3.5">
        <p data-role="prediction-step" class="m-0 mb-1.5 inline-flex items-center rounded-full border border-accent/35 bg-accent-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em] text-accent">${escapeHtml(detail.prediction.stepLabel)}</p>
        <p class="m-0 text-sm font-bold text-fg">${escapeHtml(detail.prediction.title)}</p>
        <p class="mt-1 mb-0 text-xs leading-relaxed text-muted">${escapeHtml(detail.prediction.hint)}</p>
        <div class="mt-2.5 flex flex-wrap items-center gap-2">
          <button type="button" class="${ghostButtonClass}" data-role="prediction-choice" data-prediction="true" aria-pressed="false">${escapeHtml(detail.prediction.guessTrue)}</button>
          <button type="button" class="${ghostButtonClass}" data-role="prediction-choice" data-prediction="false" aria-pressed="false">${escapeHtml(detail.prediction.guessFalse)}</button>
          <button type="button" class="${toolbarButtonClass}" data-role="prediction-skip" aria-pressed="false">${escapeHtml(detail.prediction.skip)}</button>
          <button type="button" class="${toolbarButtonClass}" data-role="prediction-reset" hidden>${escapeHtml(detail.prediction.reset)}</button>
        </div>
        <p data-role="prediction-status" role="status" aria-live="polite" class="m-0 mt-2 text-xs text-muted" hidden></p>
      </section>`
      : '';

  const verdictSwitch =
    challenge.mode === 'verdict' && challenge.verdictBranches
      ? `
      <div aria-hidden="true" class="flex max-w-[760px] items-center gap-2 py-2.5 text-xs text-muted">
        <span class="h-px flex-1 border-t border-dashed border-line"></span>
        <span>↓</span>
        <span class="h-px flex-1 border-t border-dashed border-line"></span>
      </div>
      <section data-role="verdict-switch" class="mt-0 max-w-[760px] rounded-2xl border border-warn/40 bg-panel-soft p-4">
        <p data-role="verdict-step" class="m-0 mb-1.5 inline-flex items-center rounded-full border border-warn/40 bg-warn/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em] text-warn">${escapeHtml(detail.verdictStepLabel)}</p>
        <p class="m-0 text-[15px] font-bold text-warn">${escapeHtml(detail.verdictTitle)}</p>
        <p class="mt-1.5 mb-0 text-sm leading-relaxed text-muted">${escapeHtml(detail.verdictHint)}</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <button type="button" class="${ghostButtonClass}" data-role="verdict-branch" data-branch="true" aria-pressed="false">${escapeHtml(detail.verdictTrue)}</button>
          <button type="button" class="${ghostButtonClass}" data-role="verdict-branch" data-branch="false" aria-pressed="false">${escapeHtml(detail.verdictFalse)}</button>
        </div>
        <p class="mt-2 mb-0 text-xs leading-relaxed text-muted">${escapeHtml(detail.verdictNoSpoiler)}</p>
      </section>`
      : '';

  const modeStyle = SECTION_STYLE[challenge.mode];
  const stampLabel = detail.stampLabels[challenge.mode];
  const nextHref = nextChallenge
    ? challengePath(locale, nextChallenge.slug)
    : challengesPath(locale);
  const nextLabel = nextChallenge
    ? detail.nextChallengeCta(nextChallenge.title[locale])
    : detail.allClearedCta;

  return `
    <section data-role="challenge" class="pb-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <a class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 items-center text-[13px] text-muted no-underline hover:text-accent" href="${challengesPath(locale)}">${detail.back}</a>
        <div data-role="arcade-hud" class="flex flex-wrap items-center gap-2">
          <span class="rounded-full border px-2.5 py-1 text-xs font-[650] ${modeStyle.chip}">${escapeHtml(t.modes[challenge.mode])}</span>
          <span data-role="challenge-timer" class="rounded-full border border-line bg-panel px-2.5 py-1 font-mono text-xs text-muted">${escapeHtml(detail.timerLabel('00:00'))}</span>
          <button type="button" class="${toolbarButtonClass}" data-role="toggle-sfx" aria-pressed="true">${escapeHtml(detail.sfxOn)}</button>
        </div>
      </div>
      <div class="mt-3 max-w-[760px]">
        <p class="m-0 mb-2 text-xs uppercase tracking-[0.12em] text-accent">${escapeHtml(detail.modeEyebrow(t.modes[challenge.mode]))}</p>
        <h1 class="mt-0 mb-3 text-balance text-[clamp(26px,4vw,38px)] tracking-[-0.02em]">${escapeHtml(challenge.title[locale])}</h1>
        <p class="m-0 text-[15px] leading-relaxed text-muted">${escapeHtml(challenge.body[locale])}</p>
        <p data-role="challenge-record" class="mt-2 mb-0 text-xs font-[650] text-ok" hidden></p>
      </div>

      <aside data-role="challenge-onboarding" class="mt-3 max-w-[960px] rounded-xl border border-accent/35 bg-accent-soft px-3.5 py-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="m-0 min-w-0 flex-1 text-xs leading-relaxed text-fg">
            <strong class="font-[650] text-accent">${escapeHtml(detail.onboardingTitle)}</strong>
            <span class="mx-1.5 text-muted">·</span>
            <span class="text-muted">${escapeHtml(detail.runtimeNotice)}</span>
          </p>
          <button type="button" data-role="dismiss-onboarding" class="${toolbarButtonClass} shrink-0">${escapeHtml(detail.onboardingDismiss)}</button>
        </div>
      </aside>

      ${verdictPrediction}

      ${verdictSwitch}

      <div class="mt-4 flex flex-wrap items-center gap-2">
        <a class="${ghostButtonClass}" href="${playgroundLink(locale, challenge.slug)}">${detail.openInPlayground}</a>
        <button class="${ghostButtonClass}" type="button" data-role="copy-link">${detail.copyLink}</button>
        <span data-role="copy-status" role="status" aria-live="polite" class="min-w-0 text-xs text-muted" hidden></span>
      </div>

      <section data-role="challenge-tactics" class="mt-6 rounded-xl border border-line bg-panel p-3.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span data-role="goal-progress" class="text-[13px] font-[650] text-fg">${detail.goalsNone}</span>
          <span class="text-xs uppercase tracking-[0.08em] text-muted">${detail.tacticsTitle}</span>
        </div>
        ${tacticsSectionContent}
      </section>

      <section data-role="challenge-result" class="relative mt-4 overflow-hidden rounded-2xl border border-ok/45 bg-ok/10 p-5 text-ok" aria-live="polite" hidden>
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p data-role="result-title" class="m-0 text-[18px] font-bold"></p>
            <p data-role="result-prediction-badge" class="${PREDICTION_MATCHED_BADGE_CLASS}" hidden></p>
            <p data-role="result-badges" class="m-0 mt-1.5 text-sm"></p>
            <p data-role="result-tiers" class="m-0 mt-1 text-sm" hidden></p>
            <div class="mt-1 flex flex-wrap items-center gap-2">
              <p data-role="result-chars" class="m-0 text-sm"></p>
              <span data-role="result-new-record" class="rounded-full border border-warn/45 bg-warn/15 px-2 py-0.5 text-xs font-bold text-warn" hidden>${escapeHtml(detail.newRecordLabel)}</span>
            </div>
          </div>
          <div class="flex flex-col items-end gap-1.5">
            <span data-role="result-stamp" class="arcade-stamp rounded-lg border-2 border-ok px-3 py-1 font-mono text-xs font-extrabold tracking-wider">${escapeHtml(stampLabel)}</span>
            <span data-role="result-rank" class="rounded-full border border-warn/45 bg-warn/15 px-2.5 py-0.5 font-mono text-xs font-bold text-warn"></span>
          </div>
        </div>
        <div class="mt-4 flex flex-wrap items-center gap-2">
          <a class="${buttonClass}" data-role="next-challenge-cta" href="${nextHref}">${escapeHtml(nextLabel)}</a>
          <button class="${ghostButtonClass}" type="button" data-role="copy-card">${detail.copyCard}</button>
          <span data-role="result-copy-status" role="status" aria-live="polite" class="min-w-0 text-xs" hidden></span>
        </div>
        <div class="mt-4 rounded-xl border border-ok/30 bg-panel p-3.5 text-fg">
          <div class="flex flex-wrap items-end gap-2">
            <label class="flex min-w-[180px] flex-1 flex-col gap-1 text-xs font-[650] text-muted">
              <span>${escapeHtml(detail.poster.nicknameLabel)}</span>
              <input data-role="poster-nickname" type="text" maxlength="24" placeholder="${escapeHtml(detail.poster.nicknamePlaceholder)}" class="min-h-10 max-[1024px]:min-h-11 touch:min-h-11 w-full rounded-lg border border-line bg-panel-soft px-3 py-1.5 text-base text-fg focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1" />
            </label>
            <button type="button" class="${buttonClass}" data-role="generate-poster">${escapeHtml(detail.poster.generateButton)}</button>
            <a class="${ghostButtonClass}" data-role="download-poster" download="lean-proof-card.png" hidden>${escapeHtml(detail.poster.downloadButton)}</a>
          </div>
          <p data-role="poster-status" role="status" aria-live="polite" class="m-0 mt-2 text-xs text-muted" hidden></p>
          <div data-role="poster-preview" class="mt-3" hidden>
            <img data-role="poster-image" alt="${escapeHtml(detail.poster.previewAlt)}" class="max-h-[360px] w-auto rounded-xl border border-line shadow-[var(--shadow)]" />
          </div>
        </div>
      </section>

      <div data-role="challenge-panel" class="mt-3">${renderLeanMarkup(locale, 'full', panelMessages, undefined, { heading: false, hideShare: true })}</div>

      <div class="mt-6 grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-3.5">
        <details data-role="hint" class="rounded-xl border border-line bg-panel p-4">
          <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-[13px] font-[650]">${detail.hintLabel}</summary>
          <p class="mt-2 mb-0 text-sm leading-relaxed text-muted">${renderInlineCode(challenge.hint[locale])}</p>
        </details>
        <details data-role="solution" class="rounded-xl border border-line bg-panel p-4">
          <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-[13px] font-[650]">${detail.solutionTitle}</summary>
          <p class="mt-2 mb-2 text-sm leading-relaxed text-muted">${detail.solutionHint}</p>
          <button class="${ghostButtonClass}" type="button" data-role="load-solution">${detail.loadSolution}</button>
          <pre class="mt-3 mb-0 overflow-auto rounded-lg border border-line bg-panel-soft p-3 font-mono text-xs leading-[1.65] text-fg"><code>${escapeHtml(challenge.solution[locale])}</code></pre>
        </details>
      </div>

      <nav data-role="challenge-nav" class="mt-6 flex flex-wrap items-center justify-between gap-2">
        ${prevChallenge ? `<a class="${ghostButtonClass}" data-role="prev-challenge" href="${challengePath(locale, prevChallenge.slug)}">${escapeHtml(detail.prevChallenge)} · ${escapeHtml(prevChallenge.title[locale])}</a>` : '<span></span>'}
        ${nextChallenge ? `<a class="${ghostButtonClass}" data-role="next-challenge" href="${challengePath(locale, nextChallenge.slug)}">${escapeHtml(nextChallenge.title[locale])} ${escapeHtml(detail.nextChallenge)}</a>` : ''}
      </nav>

      <div class="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <span class="mr-1 text-xs text-muted">${escapeHtml(detail.feedbackHint)}</span>
        <a class="${ghostButtonClass}" target="_blank" rel="noopener noreferrer" href="${escapeHtml(
          issueUrl('lesson-bug.yml', {
            title: detail.feedbackIssueTitle(challenge.title[locale]),
            body: `Challenge: ${challenge.slug}\nPath: /${locale}/challenges/${challenge.slug}\n\n`,
          }),
        )}">${escapeHtml(detail.feedbackBug)}</a>
      </div>
    </section>
  `;
};
