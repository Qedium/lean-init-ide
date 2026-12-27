import { describe, expect, it } from 'vitest';
import { CHALLENGES, challengeBySlug } from '../challenges/challenges';
import { ALL_GAME_LEVELS, gameLevelBySlug } from '../games/game-registry';
import { challengesMessagesFor } from '../i18n/challenges';
import { coreMessagesFor } from '../i18n/core';
import { lessonsFor } from '../i18n/lessons';
import { nngMessagesFor } from '../i18n/nng';
import {
  BRAND,
  coreBaseDescription,
  coreBaseTitle,
  fitPageDescription,
  fitPageTitle,
  gameLevelBaseTitle,
  renderNotFound,
  resolvePageMeta,
} from './page-meta-core';
import type { Route } from './router';

const hanCount = (value: string): number =>
  Array.from(value).filter((char) => /\p{Script=Han}/u.test(char)).length;

const expectFittedTitle = (locale: 'zh' | 'en', title: string): void => {
  expect(title.length).toBeGreaterThan(0);
  if (locale === 'zh') {
    expect(hanCount(title)).toBeGreaterThanOrEqual(15);
    expect(hanCount(title)).toBeLessThanOrEqual(30);
  } else {
    expect(title.length).toBeGreaterThanOrEqual(30);
    expect(title.length).toBeLessThanOrEqual(60);
  }
};

const expectFittedDescription = (locale: 'zh' | 'en', description: string): void => {
  expect(description.length).toBeGreaterThan(0);
  if (locale === 'zh') {
    expect(hanCount(description)).toBeGreaterThanOrEqual(55);
    expect(hanCount(description)).toBeLessThanOrEqual(85);
  } else {
    expect(description.length).toBeGreaterThanOrEqual(110);
    expect(description.length).toBeLessThanOrEqual(155);
  }
};

describe('fitPageTitle', () => {
  it('pads short Chinese titles with semantic copy and appends the brand once', () => {
    const short = fitPageTitle('zh', '短标题');

    expect(short).toContain('短标题');
    expect(short).toContain('Lean 4 浏览器定理证明实践与自然数游戏入门');
    expect(short.endsWith(` · ${BRAND}`)).toBe(true);
    expect(hanCount(short)).toBeGreaterThanOrEqual(15);
    expect(short.split(BRAND)).toHaveLength(2);
  });

  it('does not duplicate the brand when the Chinese base already contains it', () => {
    const base = `这是一个已经包含 ${BRAND} 且足够长的中文标题内容`;
    const fitted = fitPageTitle('zh', base);

    expect(fitted).toBe(base);
    expect(fitted.split(BRAND)).toHaveLength(2);
  });

  it('truncates oversized Chinese titles by Han count and strips dangling punctuation', () => {
    const fitted = fitPageTitle('zh', `${'很长的中文标题内容，'.repeat(10)}结尾`);

    expect(hanCount(fitted)).toBeLessThanOrEqual(30);
    expect(hanCount(fitted)).toBeGreaterThanOrEqual(15);
    expect(fitted.endsWith('，')).toBe(false);
    expect(fitted.endsWith('·')).toBe(false);
  });

  it('pads short English titles with the brand and Lean 4 suffix to the minimum length', () => {
    const short = fitPageTitle('en', 'Lean 4');

    expect(short).toContain('Lean 4');
    expect(short).toContain(BRAND);
    expect(short.length).toBeGreaterThanOrEqual(30);
    expect(short.length).toBeLessThanOrEqual(60);

    const brandOnly = fitPageTitle('en', BRAND);
    expect(brandOnly).toContain(BRAND);
    expect(brandOnly).toContain('Lean 4');
    expect(brandOnly.length).toBeGreaterThanOrEqual(30);
    expect(brandOnly.length).toBeLessThanOrEqual(60);
  });

  it('truncates long English titles on word boundaries without trailing stopwords', () => {
    const fitted = fitPageTitle(
      'en',
      'A very long Lean theorem proving title that should be truncated cleanly and not end with the or in or of',
    );

    expect(fitted.length).toBeLessThanOrEqual(60);
    expect(fitted).not.toMatch(/\b(?:a|an|the|and|or|of|in|on|at|by|for|from|with)$/i);
    expect(fitted.endsWith(' ')).toBe(false);

    const trimmedYour = fitPageTitle('en', `${'A'.repeat(50)} your extra words here`);
    expect(trimmedYour.length).toBeLessThanOrEqual(60);
    expect(trimmedYour.endsWith('your')).toBe(false);

    const singleLongWord = fitPageTitle('en', 'X'.repeat(120));
    expect(singleLongWord.length).toBeLessThanOrEqual(60);
  });

  it('normalizes whitespace and keeps an already-compliant English title', () => {
    const base = 'What   Is Lean 4?\nA compiler that does math';
    const fitted = fitPageTitle('en', base);

    expect(fitted).toBe('What Is Lean 4? A compiler that does math');
    expect(fitted.length).toBeGreaterThanOrEqual(30);
    expect(fitted.length).toBeLessThanOrEqual(60);
  });
});

describe('fitPageDescription', () => {
  it('pads short Chinese descriptions with versioned clauses up to the Han range', () => {
    const fitted = fitPageDescription('zh', '  很短的描述  ');

    expect(fitted).toContain('很短的描述');
    expect(fitted).toContain('Lean 4.36.0');
    expect(hanCount(fitted)).toBeGreaterThanOrEqual(55);
    expect(hanCount(fitted)).toBeLessThanOrEqual(85);
  });

  it('truncates oversized Chinese descriptions by Han count', () => {
    const fitted = fitPageDescription('zh', '很长的中文描述，'.repeat(20));

    expect(hanCount(fitted)).toBeGreaterThanOrEqual(55);
    expect(hanCount(fitted)).toBeLessThanOrEqual(85);
    expect(fitted.endsWith('，')).toBe(false);
  });

  it('pads short English descriptions with clauses and fillers into the length range', () => {
    const empty = fitPageDescription('en', '   ');
    expect(empty).toContain('Lean 4.36.0 runs as WebAssembly');
    expect(empty.length).toBeGreaterThanOrEqual(110);
    expect(empty.length).toBeLessThanOrEqual(155);

    for (const length of [5, 40, 80, 100, 105, 120, 150, 200]) {
      const fitted = fitPageDescription('en', 'x'.repeat(length));
      expect(fitted.length, `length=${length}`).toBeGreaterThanOrEqual(110);
      expect(fitted.length, `length=${length}`).toBeLessThanOrEqual(155);
    }
  });

  it('prefers a sentence boundary when truncating long English descriptions', () => {
    const sentence = fitPageDescription('en', `${'a'.repeat(115)}. ${'b'.repeat(60)}`);

    expect(sentence.endsWith('.')).toBe(true);
    expect(sentence.length).toBeLessThanOrEqual(155);

    const noSentence = fitPageDescription('en', 'word '.repeat(40));
    expect(noSentence.length).toBeLessThanOrEqual(155);
    expect(noSentence.endsWith(' ')).toBe(false);
  });

  it('normalizes whitespace and preserves compliant Chinese copy', () => {
    const fitted = fitPageDescription('zh', '完整的中文描述。');

    expect(fitted).toContain('完整的中文描述。');
    expect(fitted).not.toContain('  ');
    expect(hanCount(fitted)).toBeGreaterThanOrEqual(55);
    expect(hanCount(fitted)).toBeLessThanOrEqual(85);

    const emptyZh = fitPageDescription('zh', '');
    expect(hanCount(emptyZh)).toBeGreaterThanOrEqual(55);
    expect(hanCount(emptyZh)).toBeLessThanOrEqual(85);
  });
});

describe('gameLevelBaseTitle', () => {
  it('appends the game tab and applies the default-locale brand suffix only for English', () => {
    expect(gameLevelBaseTitle('zh', '零加律', '自然数游戏')).toBe('零加律 · 自然数游戏');
    expect(gameLevelBaseTitle('en', 'zero_add', 'Natural Number Game')).toBe(
      `zero_add · Natural Number Game · ${BRAND}`,
    );
  });

  it('composes title and tab verbatim for both locales', () => {
    expect(gameLevelBaseTitle('zh', '', '逻辑')).toBe(' · 逻辑');
    expect(gameLevelBaseTitle('en', 'Title', 'Logic')).toBe(`Title · Logic · ${BRAND}`);
  });
});

describe('coreBaseTitle', () => {
  it('returns distinct page-specific titles for each static core page in both locales', () => {
    const pages = [
      'home',
      'playground',
      'reference',
      'privacy',
      'challenges',
      'challenge',
    ] as const;
    for (const locale of ['zh', 'en'] as const) {
      const titles = pages.map((page) => coreBaseTitle({ page, locale }));
      for (const title of titles) {
        expect(title).toBeTruthy();
        expect(title).not.toContain('undefined');
      }
      expect(new Set(titles).size).toBe(5);
      expect(coreBaseTitle({ page: 'challenge', locale })).toBe(
        coreBaseTitle({ page: 'challenges', locale }),
      );
    }

    expect(coreBaseTitle({ page: 'home', locale: 'zh' })).toContain('Lean 4 定理证明器');
    expect(coreBaseTitle({ page: 'home', locale: 'en' })).toBe(
      `Lean 4 Online Compiler · Lean Language | ${BRAND}`,
    );
    expect(coreBaseTitle({ page: 'playground', locale: 'en' })).toContain(
      'Lean 4 Online Compiler & Playground',
    );
    expect(coreBaseTitle({ page: 'reference', locale: 'en' })).toContain(BRAND);
    expect(coreBaseTitle({ page: 'privacy', locale: 'en' })).toContain(BRAND);
    expect(coreBaseTitle({ page: 'challenges', locale: 'zh' })).toContain('趣味挑战');
    expect(coreBaseTitle({ page: 'challenge', locale: 'zh' })).toBe(
      coreBaseTitle({ page: 'challenges', locale: 'zh' }),
    );
  });

  it('uses matching lesson titles, keeps Lean titles, and appends the longest fitting Lean suffix', () => {
    const enLessons = lessonsFor('en');
    const zhLessons = lessonsFor('zh');
    const zhLesson = zhLessons.find((lesson) => lesson.slug === 'what-is-lean')!;
    const enLeanLesson = enLessons.find((lesson) => lesson.slug === 'what-is-lean')!;
    const enLongWithoutLean = enLessons.find((lesson) => lesson.slug === 'induction')!;
    const enTightWithoutLean = enLessons.find((lesson) => lesson.slug === 'eng-hashmap')!;

    expect(coreBaseTitle({ page: 'lesson', locale: 'zh', slug: 'what-is-lean' })).toBe(
      zhLesson.title,
    );
    expect(coreBaseTitle({ page: 'lesson', locale: 'en', slug: 'what-is-lean' })).toBe(
      enLeanLesson.title,
    );
    expect(coreBaseTitle({ page: 'lesson', locale: 'en', slug: 'induction' })).toBe(
      `${enLongWithoutLean.title} · Lean 4`,
    );
    expect(enTightWithoutLean.title.length + ' · Lean 4'.length).toBeGreaterThan(60);
    expect(coreBaseTitle({ page: 'lesson', locale: 'en', slug: 'eng-hashmap' })).toBe(
      `${enTightWithoutLean.title} · Lean`,
    );
  });

  it('falls back to the first lesson title when the lesson slug is missing', () => {
    for (const locale of ['zh', 'en'] as const) {
      const first = lessonsFor(locale)[0]!;
      expect(coreBaseTitle({ page: 'lesson', locale, slug: 'missing-slug' })).toBe(first.title);
    }
  });

  it('uses nng SEO titles for game routes and the not-found copy for 404 pages', () => {
    for (const locale of ['zh', 'en'] as const) {
      const seoTitle = nngMessagesFor(locale).seoTitle;
      expect(coreBaseTitle({ page: 'game', locale })).toBe(seoTitle);
      expect(coreBaseTitle({ page: 'gameLevel', locale, slug: 'power-10' })).toBe(seoTitle);
      expect(coreBaseTitle({ page: 'notFound', locale })).toBe(
        coreMessagesFor(locale).notFound.title,
      );
    }
  });
});

describe('coreBaseDescription', () => {
  it('maps home, playground, and game routes to their SEO descriptions', () => {
    for (const locale of ['zh', 'en'] as const) {
      const core = coreMessagesFor(locale);
      expect(coreBaseDescription({ page: 'home', locale })).toBe(core.home.seoDescription);
      expect(coreBaseDescription({ page: 'playground', locale })).toBe(
        core.playground.seoDescription,
      );
      expect(coreBaseDescription({ page: 'game', locale })).toBe(
        nngMessagesFor(locale).seoDescription,
      );
    }
  });

  it('resolves lesson leads and falls back to the first lesson for unknown slugs', () => {
    for (const locale of ['zh', 'en'] as const) {
      const lessons = lessonsFor(locale);
      const target = lessons[lessons.length - 1]!;
      expect(coreBaseDescription({ page: 'lesson', locale, slug: target.slug })).toBe(target.lead);
      expect(coreBaseDescription({ page: 'lesson', locale, slug: 'missing-slug' })).toBe(
        lessons[0]!.lead,
      );
    }
  });

  it('maps privacy, reference, and challenges routes to their localized copy', () => {
    for (const locale of ['zh', 'en'] as const) {
      const core = coreMessagesFor(locale);
      expect(coreBaseDescription({ page: 'privacy', locale })).toBe(core.privacy.intro);
      expect(coreBaseDescription({ page: 'reference', locale })).toBe(core.reference.lead);
      expect(coreBaseDescription({ page: 'challenges', locale })).toBe(
        challengesMessagesFor(locale).lead,
      );
    }
  });

  it('uses the home lead as the default description for challenge, gameLevel, and notFound', () => {
    for (const locale of ['zh', 'en'] as const) {
      const homeLead = coreMessagesFor(locale).home.lead;
      expect(coreBaseDescription({ page: 'challenge', locale, slug: 'add-comm' })).toBe(homeLead);
      expect(coreBaseDescription({ page: 'gameLevel', locale, slug: 'power-10' })).toBe(homeLead);
      expect(coreBaseDescription({ page: 'notFound', locale })).toBe(homeLead);
    }
  });
});

describe('renderNotFound', () => {
  it('renders the localized not-found copy with a language-aware home link', () => {
    for (const locale of ['zh', 'en'] as const) {
      const copy = coreMessagesFor(locale).notFound;
      const html = renderNotFound(locale);

      expect(html).toContain('<section');
      expect(html).toContain('<h1');
      expect(html).toContain(copy.title);
      expect(html).toContain(copy.body);
      expect(html).toContain(copy.cta);
      expect(html).toContain(`href="${locale === 'zh' ? '/zh/' : '/'}"`);
      expect(html).not.toContain('undefined');
      expect(html).not.toContain('NaN');
    }
  });
});

describe('resolvePageMeta', () => {
  it('returns fitted title and description for synchronous routes in both locales', async () => {
    const routes: Route[] = [
      { page: 'home', locale: 'zh' },
      { page: 'home', locale: 'en' },
      { page: 'playground', locale: 'zh' },
      { page: 'playground', locale: 'en' },
      { page: 'lesson', locale: 'zh', slug: 'what-is-lean' },
      { page: 'lesson', locale: 'en', slug: 'induction' },
      { page: 'privacy', locale: 'en' },
      { page: 'reference', locale: 'zh' },
      { page: 'challenges', locale: 'en' },
      { page: 'game', locale: 'zh' },
      { page: 'notFound', locale: 'en' },
    ];

    for (const route of routes) {
      const meta = await resolvePageMeta(route);
      expect(Object.keys(meta).sort()).toEqual(['description', 'title']);
      expect(meta.title).toBe(fitPageTitle(route.locale, coreBaseTitle(route)));
      expect(meta.description).toBe(fitPageDescription(route.locale, coreBaseDescription(route)));
      expect(meta.title).toBe(meta.title.trim());
      expect(meta.description).toBe(meta.description.trim());
      expectFittedTitle(route.locale, meta.title);
      expectFittedDescription(route.locale, meta.description);
    }
  });

  it('resolves known challenge slugs from the challenge dataset', async () => {
    const challenge = challengeBySlug('add-comm')!;
    expect(challenge).toBeDefined();

    for (const locale of ['zh', 'en'] as const) {
      const meta = await resolvePageMeta({ page: 'challenge', locale, slug: 'add-comm' });
      expect(meta.title).toBe(fitPageTitle(locale, challenge.title[locale]));
      expect(meta.description).toBe(fitPageDescription(locale, challenge.summary[locale]));
      expectFittedTitle(locale, meta.title);
      expectFittedDescription(locale, meta.description);
    }
  });

  it('falls back to the first challenge for unknown challenge slugs', async () => {
    const fallback = CHALLENGES[0]!;

    for (const locale of ['zh', 'en'] as const) {
      const meta = await resolvePageMeta({ page: 'challenge', locale, slug: 'missing-challenge' });
      expect(meta.title).toBe(fitPageTitle(locale, fallback.title[locale]));
      expect(meta.description).toBe(fitPageDescription(locale, fallback.summary[locale]));
    }
  });

  it('resolves known game levels with the localized game tab in the raw title', async () => {
    const level = gameLevelBySlug('power-10')!;
    expect(level).toBeDefined();

    for (const locale of ['zh', 'en'] as const) {
      const tabs = nngMessagesFor(locale).multiGame.tabs;
      const meta = await resolvePageMeta({ page: 'gameLevel', locale, slug: 'power-10' });
      expect(meta.title).toBe(
        fitPageTitle(locale, gameLevelBaseTitle(locale, level.title[locale], tabs[level.game])),
      );
      expect(meta.description).toBe(fitPageDescription(locale, level.story[locale]));
      expectFittedTitle(locale, meta.title);
      expectFittedDescription(locale, meta.description);
    }
  });

  it('falls back to the first game level for unknown game level slugs', async () => {
    const fallback = ALL_GAME_LEVELS[0]!;

    for (const locale of ['zh', 'en'] as const) {
      const tabs = nngMessagesFor(locale).multiGame.tabs;
      const meta = await resolvePageMeta({ page: 'gameLevel', locale, slug: 'missing-level' });
      expect(meta.title).toBe(
        fitPageTitle(
          locale,
          gameLevelBaseTitle(locale, fallback.title[locale], tabs[fallback.game]),
        ),
      );
      expect(meta.description).toBe(fitPageDescription(locale, fallback.story[locale]));
    }
  });
});
