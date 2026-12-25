import { describe, expect, it } from 'vitest';
import { lessonsFor, messagesFor } from '../i18n';
import { pageDescription, pageTitle, renderNotFound } from './page-meta';
import { BRAND, fitPageDescription, fitPageTitle, resolvePageMeta } from './page-meta-core';
import type { Route } from './router';

describe('page-meta', () => {
  it('按路由生成中英文标题与描述并在缺失课时回退第一课', () => {
    const zh = messagesFor('zh');
    const en = messagesFor('en');
    const hanCount = (value: string) =>
      Array.from(value).filter((char) => /\p{Script=Han}/u.test(char)).length;

    expect(hanCount(pageTitle({ page: 'home', locale: 'zh' }))).toBeGreaterThanOrEqual(15);
    expect(pageTitle({ page: 'home', locale: 'en' })).toContain('Lean 4 Online Compiler');
    expect(pageTitle({ page: 'home', locale: 'en' })).toContain('Lean Language');
    expect(pageTitle({ page: 'home', locale: 'en' }).length).toBeGreaterThanOrEqual(30);
    expect(pageTitle({ page: 'home', locale: 'en' }).length).toBeLessThanOrEqual(60);
    expect(pageDescription({ page: 'home', locale: 'en' })).toContain('Lean 4 Online Compiler');
    expect(pageDescription({ page: 'home', locale: 'en' })).toContain('Lean Language');
    expect(pageDescription({ page: 'home', locale: 'en' }).length).toBeGreaterThanOrEqual(110);
    expect(pageDescription({ page: 'home', locale: 'en' }).length).toBeLessThanOrEqual(155);

    expect(pageTitle({ page: 'playground', locale: 'zh' })).toContain('Playground');
    expect(pageTitle({ page: 'playground', locale: 'en' })).toContain('Lean 4 Online Compiler');
    expect(pageTitle({ page: 'playground', locale: 'en' })).toContain('Lean Language');
    expect(pageDescription({ page: 'playground', locale: 'en' })).toContain('Lean 4 Playground');
    expect(pageDescription({ page: 'playground', locale: 'en' })).toContain(
      'Lean 4 Online Compiler',
    );
    expect(pageDescription({ page: 'playground', locale: 'en' })).toContain('Lean Language');
    expect(pageTitle({ page: 'lesson', locale: 'en', slug: 'what-is-lean' })).toContain(
      'What Is Lean 4',
    );

    expect(pageTitle({ page: 'privacy', locale: 'en' })).toContain(en.privacy.title);
    expect(pageDescription({ page: 'privacy', locale: 'zh' })).toBe(zh.privacy.intro);

    expect(pageTitle({ page: 'reference', locale: 'zh' })).toContain(zh.reference.title);
    expect(pageDescription({ page: 'reference', locale: 'en' })).toBe(en.reference.lead);

    expect(pageTitle({ page: 'notFound', locale: 'en' })).toContain(en.notFound.title);
    expect(pageDescription({ page: 'notFound', locale: 'zh' })).toContain(zh.home.lead);

    const fallbackTitle = pageTitle({ page: 'lesson', locale: 'zh', slug: 'nonexistent-slug' });
    expect(fallbackTitle).toContain(lessonsFor('zh')[0]!.title);
    expect(pageDescription({ page: 'lesson', locale: 'en', slug: 'nonexistent-slug' })).toContain(
      lessonsFor('en')[0]!.lead,
    );

    expect(pageTitle({ page: 'challenges', locale: 'zh' })).toContain('挑战');
    const challengesDesc = pageDescription({ page: 'challenges', locale: 'en' });
    expect(challengesDesc).toContain('Proof Tower');
    expect(challengesDesc.length).toBeLessThanOrEqual(155);
    expect(pageTitle({ page: 'challenge', locale: 'zh', slug: 'add-comm' })).toBeTruthy();
    expect(pageDescription({ page: 'challenge', locale: 'en', slug: 'unknown' })).toBeTruthy();

    expect(pageTitle({ page: 'game', locale: 'zh' })).toContain('自然数游戏');
    const gameEnTitle = pageTitle({ page: 'game', locale: 'en' });
    expect(gameEnTitle).toContain('Natural Number Game');
    expect(gameEnTitle).toBe('Natural Number Game in Lean 4: Prove Arithmetic in Browser');
    expect(gameEnTitle.length).toBeLessThanOrEqual(60);
    expect(pageTitle({ page: 'gameLevel', locale: 'zh', slug: 'power-10' })).toContain(
      '费马大定理',
    );
    expect(
      pageDescription({ page: 'gameLevel', locale: 'en', slug: 'power-10' }).length,
    ).toBeGreaterThanOrEqual(110);

    // 覆盖中文描述超过 85 汉字时的截断逻辑（truncateHan）。
    for (const lesson of lessonsFor('zh')) {
      expect(
        hanCount(pageDescription({ page: 'lesson', locale: 'zh', slug: lesson.slug })),
      ).toBeLessThanOrEqual(85);
      expect(pageTitle({ page: 'lesson', locale: 'zh', slug: lesson.slug })).toContain('Lean');
    }
    for (const lesson of lessonsFor('en')) {
      const title = pageTitle({ page: 'lesson', locale: 'en', slug: lesson.slug });
      expect(title, lesson.slug).toContain('Lean');
      expect(title.length, lesson.slug).toBeGreaterThanOrEqual(30);
      expect(title.length, lesson.slug).toBeLessThanOrEqual(60);
    }
  });

  it('resolvePageMeta 异步解析结果与同步 pageTitle/pageDescription 一致', async () => {
    const routes: Route[] = [
      { page: 'home', locale: 'en' },
      { page: 'lesson', locale: 'zh', slug: 'induction' },
      { page: 'challenge', locale: 'en', slug: 'add-comm' },
      { page: 'gameLevel', locale: 'zh', slug: 'power-10' },
      { page: 'playground', locale: 'zh' },
    ];
    for (const route of routes) {
      const resolved = await resolvePageMeta(route);
      expect(resolved.title).toBe(pageTitle(route));
      expect(resolved.description).toBe(pageDescription(route));
    }
  });

  it('404 视图渲染对应语言的标题与回首页链接', () => {
    const zhHtml = renderNotFound('zh');
    const enHtml = renderNotFound('en');

    expect(zhHtml).toContain('href="/zh/"');
    expect(zhHtml).toContain(messagesFor('zh').notFound.title);
    expect(enHtml).toContain('href="/"');
    expect(enHtml).toContain(messagesFor('en').notFound.title);
  });

  it('fitPageTitle / fitPageDescription 覆盖补齐、截断悬挂停用词与句末截断', () => {
    const zhShort = fitPageTitle('zh', '短标题');
    expect(zhShort).toContain(BRAND);
    expect(zhShort.length).toBeGreaterThan(15);
    expect(fitPageTitle('zh', `已经是 ${BRAND} 的完整标题文字内容`)).toContain(BRAND);
    expect(
      fitPageTitle('zh', '这是一个非常非常非常非常非常非常非常非常长到需要截断的中文标题内容'),
    ).not.toContain('截断的中文标题内容');

    const enShort = fitPageTitle('en', 'Lean 4');
    expect(enShort.length).toBeGreaterThanOrEqual(30);
    expect(enShort).toContain(BRAND);
    const enShortBrand = fitPageTitle('en', BRAND);
    expect(enShortBrand).toContain('Lean 4');
    const enLong = fitPageTitle(
      'en',
      'A very long Lean theorem proving title that should be truncated cleanly and not end with the or in or of',
    );
    expect(enLong.length).toBeLessThanOrEqual(60);
    expect(enLong).not.toMatch(/\b(?:the|and|or|of|in)$/i);
    const trimmedYour = fitPageTitle('en', `${'A'.repeat(50)} your extra words here`);
    expect(trimmedYour.endsWith('your')).toBe(false);
    expect(trimmedYour.length).toBeLessThanOrEqual(60);
    expect(
      fitPageTitle('en', 'Supercalifragilisticexpialidociousxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx')
        .length,
    ).toBeLessThanOrEqual(60);

    // 中文描述补齐与截断
    expect(fitPageDescription('zh', '短')).toContain('Lean 4.36.0');
    expect(fitPageDescription('zh', '很长的中文描述'.repeat(20)).length).toBeLessThanOrEqual(85);
    expect(fitPageDescription('zh', '完整描述。')).toContain('完整描述。');

    // 英文描述：句末截断、按词截断与长短补齐分支
    const sentence = fitPageDescription('en', `${'a'.repeat(115)}. ${'b'.repeat(60)}`);
    expect(sentence.endsWith('.')).toBe(true);
    const noSentence = fitPageDescription('en', 'word '.repeat(40));
    expect(noSentence.length).toBeLessThanOrEqual(155);
    for (const len of [5, 40, 80, 100, 105, 120, 150, 200]) {
      const desc = fitPageDescription('en', 'x'.repeat(len));
      expect(desc.length).toBeGreaterThanOrEqual(110);
      expect(desc.length).toBeLessThanOrEqual(155);
    }
    expect(fitPageDescription('zh', '短')).toContain('Lean 4.36.0');
  });

  it('resolvePageMeta 对未知 challenge/gameLevel slug 回退首项并覆盖中英分支', async () => {
    for (const locale of ['zh', 'en'] as const) {
      for (const route of [
        { page: 'challenge', locale, slug: 'missing' },
        { page: 'gameLevel', locale, slug: 'missing' },
      ] as Route[]) {
        const meta = await resolvePageMeta(route);
        expect(meta.title.length).toBeGreaterThan(0);
        expect(meta.description.length).toBeGreaterThan(0);
      }
    }
  });
});
