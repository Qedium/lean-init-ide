import { beforeEach, describe, expect, it } from 'vitest';
import { CHALLENGES, challengeBySlug, challengePath } from '../challenges/challenges';
import { mountChallenges } from './challenge';
import { challengesMessagesFor } from '../i18n/challenges';
import { messagesFor } from '../i18n';
import { draftKeyFor } from '../site/draft';
import {
  ACTIVE_VERDICT_CLASS,
  challengeDraftKey,
  DEFAULT_CARD_CLASS,
  renderChallenge,
  renderChallenges,
  SOLVED_CARD_CLASS,
} from './challenge-markup';
import { escapeHtml, renderInlineCode } from './html';

const LOCALES = ['zh', 'en'] as const;

const parseHtml = (html: string): Document => new DOMParser().parseFromString(html, 'text/html');

const stripComments = (doc: Document): Document => {
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_COMMENT);
  const comments: Comment[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    comments.push(node as Comment);
  }
  for (const comment of comments) comment.remove();
  return doc;
};

describe('challengeDraftKey', () => {
  it('按题目 slug 生成稳定的独立草稿 key', () => {
    for (const challenge of CHALLENGES) {
      const key = challengeDraftKey(challenge.slug);
      expect(key).toBe(`lean:draft:challenge-${challenge.slug}`);
      expect(key).toBe(draftKeyFor(`challenge-${challenge.slug}`));
      expect(challengeDraftKey(challenge.slug)).toBe(key);
    }
    const keys = new Set(CHALLENGES.map((challenge) => challengeDraftKey(challenge.slug)));
    expect(keys.size).toBe(CHALLENGES.length);
  });

  it('特殊字符与空 slug 不会抛错且保持唯一', () => {
    const edgeSlugs = ['', 'a b/c?d&e', '中文-题目', 'UPPER_lower.1'];
    const keys = edgeSlugs.map((slug) => challengeDraftKey(slug));
    for (const [index, slug] of edgeSlugs.entries()) {
      expect(keys[index]).toBe(`lean:draft:challenge-${slug}`);
    }
    expect(new Set(keys).size).toBe(edgeSlugs.length);
  });
});

describe('挑战卡片与审判庭样式常量', () => {
  it('导出类名非空且含预期语义，不携带畸形 HTML', () => {
    for (const className of [ACTIVE_VERDICT_CLASS, SOLVED_CARD_CLASS, DEFAULT_CARD_CLASS]) {
      expect(className.trim().length).toBeGreaterThan(0);
      expect(className).not.toMatch(/[<>]/);
    }
    expect(ACTIVE_VERDICT_CLASS).toContain('border-warn');
    expect(ACTIVE_VERDICT_CLASS).toContain('bg-warn/15');
    expect(SOLVED_CARD_CLASS).toContain('border-ok/40');
    expect(DEFAULT_CARD_CLASS).toContain('border-line');
    expect(SOLVED_CARD_CLASS).not.toBe(DEFAULT_CARD_CLASS);
  });
});

describe('renderChallenges', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('中英文都按主题区顺序渲染全部卡片、标题、摘要与直达链接', () => {
    const modeOrder = ['verdict', 'bugfix', 'bounty', 'classic'] as const;
    for (const locale of LOCALES) {
      const html = renderChallenges(locale);
      const t = challengesMessagesFor(locale);
      const doc = parseHtml(html);

      expect(html).toContain('data-role="challenge-list"');
      expect(html).toContain('data-role="challenge-summary"');
      let lastIndex = -1;
      for (const mode of modeOrder) {
        const sectionIndex = html.indexOf(`data-challenge-section="${mode}"`);
        expect(sectionIndex, `${locale}:${mode}`).toBeGreaterThan(lastIndex);
        lastIndex = sectionIndex;
        const count = CHALLENGES.filter((item) => item.mode === mode).length;
        expect(sectionIndex, `${locale}:${mode}`).toBeGreaterThanOrEqual(0);
        const section = doc.querySelector(`[data-challenge-section="${mode}"]`)!;
        expect(section.querySelectorAll('[data-challenge-slug]')).toHaveLength(count);
        expect(section.querySelector('h2')?.textContent).toBe(t.modes[mode]);
        expect(section.textContent).toContain(t.modeCount(count));
      }

      for (const challenge of CHALLENGES) {
        const card = doc.querySelector(`[data-challenge-slug="${challenge.slug}"]`);
        expect(card, `${locale}:${challenge.slug}`).not.toBeNull();
        expect(card?.className).toBe(DEFAULT_CARD_CLASS);
        expect(card?.querySelector('h3')?.textContent?.trim()).toBe(challenge.title[locale]);
        expect(card?.querySelector('h3')?.textContent?.trim().length).toBeGreaterThan(0);
        expect(card?.textContent).toContain(challenge.summary[locale]);
        expect(card?.textContent).toContain(t.modes[challenge.mode]);
        const links = Array.from(card!.querySelectorAll<HTMLAnchorElement>('a'));
        expect(
          links.some((link) => link.getAttribute('href') === challengePath(locale, challenge.slug)),
        ).toBe(true);
        expect(
          links.some(
            (link) =>
              link.getAttribute('href') ===
              `/${locale}/playground?challenge=${encodeURIComponent(challenge.slug)}`,
          ),
        ).toBe(true);
        for (const link of links) expect(link.textContent?.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('英文列表不含中文字符，且卡片的已解/未解样式通过常量区分', () => {
    const enDoc = stripComments(parseHtml(renderChallenges('en')));
    expect(enDoc.body.innerHTML).not.toMatch(/[\u4e00-\u9fff]/);

    const solvedChallenge = CHALLENGES[0]!;
    localStorage.setItem(
      'lean-init-ide:challenge-progress:v1',
      JSON.stringify({
        version: 1,
        challenges: {
          [solvedChallenge.slug]: {
            solved: true,
            badges: ['automation'],
            tiers: [],
            bestChars: 12,
          },
        },
      }),
    );
    document.body.innerHTML = renderChallenges('zh');
    mountChallenges(document.body, 'zh');

    const solvedCard = document.body.querySelector<HTMLElement>(
      `[data-challenge-slug="${solvedChallenge.slug}"]`,
    )!;
    expect(solvedCard.className).toBe(SOLVED_CARD_CLASS);
    const untouchedCard = document.body.querySelector<HTMLElement>(
      `[data-challenge-slug="${CHALLENGES[1]!.slug}"]`,
    )!;
    expect(untouchedCard.className).toBe(DEFAULT_CARD_CLASS);
  });

  it('列表页关键文案在双语下均非空且不泄漏 undefined', () => {
    for (const locale of LOCALES) {
      const html = renderChallenges(locale);
      const doc = parseHtml(html);
      expect(html).not.toContain('undefined');
      expect(doc.querySelector('h1')?.textContent?.trim().length).toBeGreaterThan(0);
      for (const heading of Array.from(doc.querySelectorAll('[data-challenge-slug] h3'))) {
        expect(heading.textContent?.trim().length).toBeGreaterThan(0);
      }
      for (const section of Array.from(doc.querySelectorAll('[data-challenge-section]'))) {
        expect(section.querySelector('h2')?.textContent?.trim().length).toBeGreaterThan(0);
      }
    }
  });
});

describe('renderChallenge', () => {
  it('合法 slug 在双语下渲染题干、出招卡、编辑器占位与导航', () => {
    const challenge = challengeBySlug('double-induction')!;
    for (const locale of LOCALES) {
      const html = renderChallenge(locale, challenge.slug);
      const t = challengesMessagesFor(locale);
      const doc = parseHtml(html);

      expect(doc.querySelectorAll('h1')).toHaveLength(1);
      expect(doc.querySelector('h1')?.textContent).toBe(challenge.title[locale]);
      expect(doc.querySelector('h1')?.className).toContain('text-balance');
      expect(html).toContain(escapeHtml(challenge.body[locale]));
      expect(html).toContain(renderInlineCode(challenge.hint[locale]));
      expect(html).toContain(escapeHtml(challenge.solution[locale]));
      expect(html).toContain('data-role="challenge-panel"');
      expect(html).toContain('data-role="challenge-result"');
      expect(doc.querySelector<HTMLElement>('[data-role="challenge-result"]')?.hidden).toBe(true);
      expect(html).toContain('data-role="challenge-tactics"');
      expect(html).toContain('data-role="copy-link"');
      expect(html).toContain(`href="/${locale}/playground?challenge=${challenge.slug}"`);
      expect(html).toContain('data-role="challenge-nav"');
      expect(html).toContain('data-role="copy-card"');
      expect(doc.querySelector('[data-role="challenge-tactics"]')?.textContent).toContain(
        t.detail.tacticsTitle,
      );
      for (const tactic of challenge.tactics) {
        expect(html).toContain(escapeHtml(tactic.label[locale]));
        expect(html).toContain(escapeHtml(tactic.description[locale]));
      }
    }
  });

  it('真假审判庭折叠出招卡并渲染立场切换，普通题目不出现立场切换', () => {
    for (const locale of LOCALES) {
      const verdictHtml = renderChallenge(locale, 'nat-sub-trap');
      const doc = parseHtml(verdictHtml);
      const t = challengesMessagesFor(locale).detail;
      expect(verdictHtml).toContain('<details data-role="verdict-tactics-disclosure"');
      expect(verdictHtml).not.toContain('data-role="verdict-tactics-disclosure" open');
      expect(verdictHtml).toContain('data-role="verdict-prediction"');
      expect(doc.querySelector('[data-role="prediction-step"]')?.textContent).toBe(
        t.prediction.stepLabel,
      );
      expect(doc.querySelector('[data-role="verdict-step"]')?.textContent).toBe(t.verdictStepLabel);
      expect(verdictHtml.indexOf('data-role="verdict-prediction"')).toBeLessThan(
        verdictHtml.indexOf('data-role="verdict-switch"'),
      );
      expect(verdictHtml.match(/data-role="prediction-choice"/g)).toHaveLength(2);
      const skipBtn = doc.querySelector<HTMLButtonElement>('[data-role="prediction-skip"]');
      expect(skipBtn).not.toBeNull();
      expect(skipBtn?.disabled).toBe(false);
      expect(skipBtn?.hidden).toBe(false);
      expect(verdictHtml).toContain('data-role="prediction-reset"');
      expect(verdictHtml).toContain('data-role="result-prediction-badge"');
      expect(verdictHtml).toContain('data-role="verdict-switch"');
      expect(verdictHtml.match(/data-role="verdict-branch"/g)).toHaveLength(2);
      expect(verdictHtml).toContain('data-branch="true"');
      expect(verdictHtml).toContain('data-branch="false"');

      const nicknameInput = doc.querySelector('[data-role="poster-nickname"]');
      expect(nicknameInput?.className).toContain('focus-visible:outline-none');
      expect(nicknameInput?.className).toContain('focus-visible:ring-2');
      expect(nicknameInput?.className).toContain('focus-visible:ring-accent');
      expect(nicknameInput?.className).toContain('focus-visible:ring-offset-1');
    }

    const classicHtml = renderChallenge('zh', 'double-induction');
    expect(classicHtml).toContain('data-role="tactics-disclosure"');
    expect(classicHtml).not.toContain('data-role="verdict-prediction"');
    expect(classicHtml).not.toContain('data-role="verdict-switch"');
  });

  it('最后一题与中间题的下一题入口分别指向挑战大厅与下一题', () => {
    const first = CHALLENGES[0]!;
    const next = CHALLENGES[1]!;
    const nextHref = `data-role="next-challenge-cta" href="${challengePath('en', next.slug)}"`;
    expect(renderChallenge('en', first.slug)).toContain(nextHref);

    const last = CHALLENGES[CHALLENGES.length - 1]!;
    const lastHtml = renderChallenge('en', last.slug);
    expect(lastHtml).toContain('data-role="next-challenge-cta" href="/en/challenges"');
    expect(lastHtml).toContain(escapeHtml(challengesMessagesFor('en').detail.allClearedCta));
  });

  it('Lean 代码中的尖括号与特殊字符会被转义，避免注入原始标签', () => {
    const withAngle = CHALLENGES.find((item) => item.solution.zh.includes('<'))!;
    expect(withAngle).toBeDefined();
    const html = renderChallenge('zh', withAngle.slug);
    expect(html).toContain(escapeHtml(withAngle.solution.zh));
    expect(html).toContain('&lt;');
    expect(html).not.toContain(withAngle.solution.zh);
  });

  it('英文详情页不含中文字符，且标题与编辑区文案不为空', () => {
    for (const challenge of CHALLENGES) {
      const html = renderChallenge('en', challenge.slug);
      const doc = stripComments(parseHtml(html));
      expect(doc.body.innerHTML, challenge.slug).not.toMatch(/[\u4e00-\u9fff]/);
      expect(html, challenge.slug).not.toContain('undefined');
      expect(doc.querySelector('h1')?.textContent?.trim().length, challenge.slug).toBeGreaterThan(
        0,
      );
    }
  });

  it('未知或缺失 slug 回退到本地化未找到状态且不抛错', () => {
    for (const locale of LOCALES) {
      for (const slug of ['unknown-slug', undefined]) {
        const html = renderChallenge(locale, slug);
        expect(html).toContain(messagesFor(locale).notFound.title);
        expect(html).not.toContain('data-role="challenge-panel"');
        expect(html).not.toContain('data-role="challenge-tactics"');
      }
    }
  });
});
