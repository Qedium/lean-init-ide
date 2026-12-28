import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CHALLENGES } from '../challenges/challenges';
import { analyzeProofStyle } from '../lean/exercise';
import { messagesFor } from '../i18n';
import { escapeHtml, renderInlineCode } from './html';

const { createLeanPanel } = vi.hoisted(() => ({ createLeanPanel: vi.fn() }));

vi.mock('../components/lean-panel', () => ({ createLeanPanel }));

const { challengeDraftKey, mountChallenge, mountChallenges, renderChallenge, renderChallenges } =
  await import('./challenge');

const challenge = CHALLENGES.find((item) => item.slug === 'double-induction')!;

const makePanel = () => ({
  setCode: vi.fn(),
  getCode: vi.fn(() => ''),
  focus: vi.fn(),
  insert: vi.fn(),
});

describe('挑战列表渲染', () => {
  it('中英文都渲染全部题目、直达链接、playground 预填链接与零基础导览', () => {
    for (const locale of ['zh', 'en'] as const) {
      const html = renderChallenges(locale);
      const intro = messagesFor(locale).challenges.intro;
      expect(html).toContain(`data-role="challenge-list"`);
      expect(html).toContain(`data-role="challenge-intro"`);
      for (const mode of ['classic', 'verdict', 'bugfix', 'bounty'] as const) {
        expect(html, mode).toContain(`data-challenge-section="${mode}"`);
        expect(html, mode).toContain(escapeHtml(messagesFor(locale).challenges.modeLeads[mode]));
      }
      expect(html).toContain(escapeHtml(intro.title));
      expect(html).toContain(escapeHtml(intro.body));
      for (const step of intro.steps) expect(html).toContain(escapeHtml(step.title));
      for (const item of CHALLENGES) {
        expect(html, item.slug).toContain(`href="/${locale}/challenges/${item.slug}"`);
        expect(html, item.slug).toContain(`href="/${locale}/playground?challenge=${item.slug}"`);
        expect(html, item.slug).toContain(item.title[locale]);
      }
    }
  });
  it('列表页顶部显示通关与勋章统计，卡片显示模式标签与勋章占位', () => {
    for (const locale of ['zh', 'en'] as const) {
      const html = renderChallenges(locale);
      const t = messagesFor(locale).challenges;
      expect(html).toContain('data-role="challenge-summary"');
      expect(html).toContain(escapeHtml(t.summary.solved(0, CHALLENGES.length)));
      expect(html).toContain(escapeHtml(t.summary.badges(0, 0, 0)));
      for (const item of CHALLENGES) {
        expect(html, item.slug).toContain(`data-challenge-slug="${item.slug}"`);
        expect(html, item.slug).toContain(escapeHtml(t.modes[item.mode]));
        expect(html, item.slug).toContain('data-role="card-badges"');
      }
    }
  });

  it('挂载列表页时从 localStorage 读取通关数、卡片勋章、悬赏层数、最短字符，并支持导入导出实时刷新', async () => {
    localStorage.setItem(
      'lean-init-ide:challenge-progress:v1',
      JSON.stringify({
        version: 1,
        challenges: {
          'double-induction': {
            solved: true,
            badges: ['automation', 'term-mode'],
            tiers: [],
            bestChars: 42,
          },
          'collatz-bounty': {
            solved: true,
            badges: ['automation'],
            tiers: ['bronze', 'silver'],
            bestChars: 96,
          },
        },
      }),
    );
    document.body.innerHTML = renderChallenges('zh');
    mountChallenges(document.body, 'zh');

    const t = messagesFor('zh').challenges;
    expect(document.body.querySelector('[data-role="summary-solved"]')?.textContent).toBe(
      t.summary.solved(2, CHALLENGES.length),
    );
    expect(document.body.querySelector('[data-role="summary-badges"]')?.textContent).toBe(
      t.summary.badges(2, 0, 1),
    );
    const card = document.body.querySelector('[data-challenge-slug="double-induction"]');
    expect(card?.className).toContain('border-ok/40');
    expect(card?.querySelector('[data-role="card-badges"]')?.textContent).toBe(
      `${t.badgeLabels.automation} · ${t.badgeLabels.termMode}`,
    );
    expect(card?.querySelector<HTMLElement>('[data-role="card-best"]')?.hidden).toBe(false);
    expect(card?.querySelector('[data-role="card-best"]')?.textContent).toBe(t.cardBestChars(42));

    const bountyCard = document.body.querySelector('[data-challenge-slug="collatz-bounty"]');
    expect(bountyCard?.querySelector('[data-role="card-badges"]')?.textContent).toBe(
      `${t.badgeLabels.automation} · ${t.detail.tierLabels.bronze} · ${t.detail.tierLabels.silver}`,
    );

    const untouched = document.body.querySelector('[data-challenge-slug="add-comm"]');
    expect(untouched?.querySelector('[data-role="card-badges"]')?.textContent).toBe('');
    expect(untouched?.querySelector<HTMLElement>('[data-role="card-best"]')?.hidden).toBe(true);

    // 导入新的 JSON 备份后，列表统计与卡片实时刷新。
    const input = document.body.querySelector<HTMLInputElement>(
      '[data-role="progress-import-input"]',
    )!;
    Object.defineProperty(input, 'files', {
      value: [
        {
          text: async () =>
            JSON.stringify({
              version: 1,
              challenges: {
                'budget-withdraw': {
                  solved: true,
                  badges: ['handcrafted'],
                  tiers: [],
                  bestChars: 88,
                },
              },
            }),
        },
      ],
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() =>
      expect(document.body.querySelector('[data-role="summary-solved"]')?.textContent).toBe(
        t.summary.solved(1, CHALLENGES.length),
      ),
    );
    expect(
      document.body
        .querySelector('[data-challenge-slug="budget-withdraw"]')
        ?.querySelector('[data-role="card-badges"]')?.textContent,
    ).toBe(t.badgeLabels.handcrafted);
    expect(untouched?.querySelector('[data-role="card-badges"]')?.textContent).toBe('');

    // 从挑战详情页按浏览器后退回到列表页（pageshow / bfcache）时，λ 勋章等汇总实时同步。
    localStorage.setItem(
      'lean-init-ide:challenge-progress:v1',
      JSON.stringify({
        version: 1,
        challenges: {
          'add-comm': { solved: true, badges: ['term-mode'], tiers: [], bestChars: 35 },
        },
      }),
    );
    window.dispatchEvent(new Event('pageshow'));
    expect(document.body.querySelector('[data-role="summary-badges"]')?.textContent).toBe(
      t.summary.badges(0, 0, 1),
    );
  });
});

describe('挑战详情渲染', () => {
  it('只渲染一个 H1，并把题面、提示、参考解法、导览与策略说明都放进静态 HTML', () => {
    const html = renderChallenge('zh', challenge.slug);
    const t = messagesFor('zh').challenges;

    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain(challenge.title.zh);
    expect(html).toContain(challenge.body.zh);
    expect(html).toContain(renderInlineCode(challenge.hint.zh));
    expect(html).toContain(escapeHtml(challenge.solution.zh));
    expect(html).toContain('data-ssr-markup="full"');
    expect(html).not.toContain('data-role="share"');
    expect(html).toContain(escapeHtml(t.detail.modeEyebrow(t.modes[challenge.mode])));
    expect(html.indexOf('data-role="challenge-result"')).toBeLessThan(
      html.indexOf('data-role="challenge-panel"'),
    );
    expect(html).toContain('data-role="challenge-panel"');
    expect(html).toContain('data-role="goal-progress"');
    expect(html).toContain('data-role="challenge-onboarding"');
    expect(html).not.toContain('data-role="runtime-notice"');
    expect(html).not.toContain('data-role="challenge-intro"');
    expect(html).toContain('data-role="challenge-tactics"');
    expect(html).not.toContain('data-role="verdict-tactics-disclosure"');
    expect(html).toContain('data-role="load-solution"');
    expect(html).toContain('data-role="copy-link"');
    expect(html).toContain('data-role="challenge-nav"');
    expect(html).toContain('data-role="next-challenge-cta"');
    expect(html).toContain(`href="/zh/playground?challenge=${challenge.slug}"`);
    expect(html).toContain(t.detail.tacticsTitle);
    expect(html).toContain(t.detail.tacticsHint);
    for (const tactic of challenge.tactics) {
      expect(html).toContain(escapeHtml(tactic.label.zh));
      expect(html).toContain(escapeHtml(tactic.description.zh));
    }

    const enHtml = renderChallenge('en', challenge.slug);
    for (const tactic of challenge.tactics) {
      expect(enHtml).toContain(escapeHtml(tactic.label.en));
    }
    const doc = new DOMParser().parseFromString(enHtml, 'text/html');
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_COMMENT);
    const comments: Comment[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      comments.push(node as Comment);
    }
    for (const comment of comments) comment.remove();
    expect(doc.body.innerHTML).not.toMatch(/[\u4e00-\u9fff]/);
  });

  it('真假审判庭详情页默认折叠出招卡以防剧透，且最后一关跳转回挑战大厅', () => {
    const verdictHtml = renderChallenge('zh', 'nat-sub-trap');
    expect(verdictHtml).toContain('<details data-role="verdict-tactics-disclosure"');
    expect(verdictHtml).not.toContain('data-role="verdict-tactics-disclosure" open');

    const last = CHALLENGES[CHALLENGES.length - 1]!;
    const lastHtml = renderChallenge('en', last.slug);
    const t = messagesFor('en').challenges;
    expect(lastHtml).toContain(`data-role="next-challenge-cta" href="/en/challenges"`);
    expect(lastHtml).toContain(escapeHtml(t.detail.allClearedCta));
  });

  it('未知 slug 回退到 404 视图而不是抛错', () => {
    const html = renderChallenge('en', 'unknown');
    expect(html).toContain(messagesFor('en').notFound.title);
    expect(html).not.toContain('data-role="challenge-panel"');
  });
});

describe('挑战页挂载', () => {
  beforeEach(() => {
    createLeanPanel.mockReset();
    createLeanPanel.mockReturnValue(makePanel());
    localStorage.clear();
  });

  it('用题目骨架、独立草稿 key 与 onGoal 回调创建编辑器', async () => {
    document.body.innerHTML = renderChallenge('zh', challenge.slug);

    await mountChallenge(document.body, 'zh', challenge.slug);

    expect(createLeanPanel).toHaveBeenCalledTimes(1);
    const [host, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      {
        code: string;
        draftKey: string;
        onGoal: (text: string) => void;
        autoStart: boolean;
      },
    ];
    expect(host.dataset.role).toBe('challenge-panel');
    expect(options.code).toBe(challenge.starter.zh);
    expect(options.draftKey).toBe(challengeDraftKey(challenge.slug));
    expect(options.draftKey).toBe('lean:draft:challenge-double-induction');
    expect(typeof options.autoStart).toBe('boolean');

    options.onGoal('n : Nat\n⊢ double n = 2 * n');
    expect(document.body.querySelector('[data-role="goal-progress"]')?.textContent).toBe(
      messagesFor('zh').challenges.detail.goalsRemaining(1),
    );
    options.onGoal('');
    expect(document.body.querySelector('[data-role="goal-progress"]')?.textContent).toBe(
      messagesFor('zh').challenges.detail.goalsNone,
    );
  });

  it('点击出招卡会通过 getCode + setCode 智能替换，而不是盲目 insert', async () => {
    document.body.innerHTML = renderChallenge('zh', challenge.slug);
    await mountChallenge(document.body, 'zh', challenge.slug);
    const panel = createLeanPanel.mock.results[0]!.value as ReturnType<typeof makePanel>;

    const buttons = document.body.querySelectorAll<HTMLButtonElement>('[data-tactic-index]');
    expect(buttons).toHaveLength(challenge.tactics.length);

    buttons[0]!.click();
    expect(panel.getCode).toHaveBeenCalled();
    expect(panel.setCode).toHaveBeenCalledWith(challenge.tactics[0]!.insert.zh, { focus: true });
    expect(panel.insert).not.toHaveBeenCalled();
  });

  it('真假审判庭渲染两个立场按钮，点击及草稿恢复时自动同步 aria-pressed 状态', async () => {
    const verdict = CHALLENGES.find((item) => item.slug === 'nat-sub-trap')!;
    const falsePanel = makePanel();
    falsePanel.getCode.mockReturnValue(verdict.verdictBranches!.falseStarter.zh);
    createLeanPanel.mockReturnValueOnce(falsePanel);

    document.body.innerHTML = renderChallenge('zh', verdict.slug);
    await mountChallenge(document.body, 'zh', verdict.slug);

    const buttons = document.body.querySelectorAll<HTMLButtonElement>(
      '[data-role="verdict-branch"]',
    );
    expect(buttons).toHaveLength(2);
    expect(buttons[0]!.dataset.branch).toBe('true');
    expect(buttons[1]!.dataset.branch).toBe('false');
    expect(buttons[0]!.textContent).toBe(messagesFor('zh').challenges.detail.verdictTrue);
    expect(buttons[1]!.textContent).toBe(messagesFor('zh').challenges.detail.verdictFalse);
    expect(buttons[0]!.getAttribute('aria-pressed')).toBe('false');
    expect(buttons[1]!.getAttribute('aria-pressed')).toBe('true');
    expect(buttons[1]!.className).toContain('border-warn');

    buttons[0]!.click();
    expect(falsePanel.setCode).toHaveBeenCalledWith(verdict.verdictBranches!.trueStarter.zh, {
      focus: true,
    });
    expect(buttons[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(buttons[0]!.className).toContain('border-warn');
    expect(buttons[1]!.getAttribute('aria-pressed')).toBe('false');

    buttons[1]!.click();
    expect(falsePanel.setCode).toHaveBeenCalledWith(verdict.verdictBranches!.falseStarter.zh, {
      focus: true,
    });
    expect(buttons[1]!.getAttribute('aria-pressed')).toBe('true');
    expect(buttons[0]!.getAttribute('aria-pressed')).toBe('false');
  });

  it('载入参考解法并标记面板模式', async () => {
    document.body.innerHTML = renderChallenge('en', challenge.slug);
    await mountChallenge(document.body, 'en', challenge.slug);
    const panel = createLeanPanel.mock.results[0]!.value as ReturnType<typeof makePanel>;

    document.body.querySelector<HTMLButtonElement>('[data-role="load-solution"]')!.click();

    expect(panel.setCode).toHaveBeenCalledWith(challenge.solution.en, { focus: true });
    expect(
      document.body.querySelector<HTMLElement>('[data-role="challenge-panel"]')?.dataset.mode,
    ).toBe('solution');
  });

  it('底部反馈入口带上当前挑战并指向课程问题模板', () => {
    const html = renderChallenge('zh', challenge.slug);
    expect(html).toContain('issues/new?template=lesson-bug.yml');
    expect(html).toContain(encodeURIComponent(`Challenge: ${challenge.slug}`));
    expect(html).toContain(messagesFor('zh').challenges.detail.feedbackBug);
  });

  it('复制分享链接成功与失败都有可见反馈', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    document.body.innerHTML = renderChallenge('zh', challenge.slug);
    await mountChallenge(document.body, 'zh', challenge.slug);

    const status = document.body.querySelector<HTMLElement>('[data-role="copy-status"]')!;
    document.body.querySelector<HTMLButtonElement>('[data-role="copy-link"]')!.click();

    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText).toHaveBeenCalledWith(`${location.origin}/zh/challenges/${challenge.slug}`);
    await vi.waitFor(() =>
      expect(status.textContent).toBe(messagesFor('zh').challenges.detail.copyLinkDone),
    );
    expect(status.hidden).toBe(false);

    writeText.mockRejectedValueOnce(new Error('denied'));
    document.body.querySelector<HTMLButtonElement>('[data-role="copy-link"]')!.click();
    await vi.waitFor(() =>
      expect(status.textContent).toBe(messagesFor('zh').challenges.detail.copyLinkFailed),
    );
  });

  it('零 Error 且判题通过时显示通关横幅、流派勋章、最短字符数与可复制战绩卡片', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    document.body.innerHTML = renderChallenge('zh', challenge.slug);
    await mountChallenge(document.body, 'zh', challenge.slug);

    const panel = createLeanPanel.mock.results[0]!.value as ReturnType<typeof makePanel>;
    panel.getCode.mockReturnValue(challenge.solution.zh);
    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      {
        onDiagnostics: (
          diagnostics: Array<{ severity?: number }>,
          verdict?: { ok: boolean } | null,
        ) => void;
      },
    ];

    // Fail-closed: missing or failed oracle verdict must not unlock solved banner.
    options.onDiagnostics([]);
    const result = document.body.querySelector<HTMLElement>('[data-role="challenge-result"]')!;
    expect(result.hidden).toBe(true);
    options.onDiagnostics([], { ok: false });
    expect(result.hidden).toBe(true);

    options.onDiagnostics([], { ok: true });

    const t = messagesFor('zh').challenges;
    const chars = analyzeProofStyle(challenge.solution.zh).codeChars;
    expect(result.hidden).toBe(false);
    expect(result.querySelector('[data-role="result-title"]')?.textContent).toBe(
      t.detail.solvedTitle,
    );
    expect(result.querySelector('[data-role="result-badges"]')?.textContent).toBe(
      t.detail.solvedBadges(t.badgeLabels.automation),
    );
    expect(result.querySelector('[data-role="result-chars"]')?.textContent).toBe(
      t.detail.bestChars(chars),
    );

    const share = t.detail.shareText(challenge.title.zh, t.badgeLabels.automation, chars);
    document.body.querySelector<HTMLButtonElement>('[data-role="copy-card"]')!.click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining(`${share}\n${location.origin}/zh/challenges/${challenge.slug}`),
    );

    const next = CHALLENGES[CHALLENGES.findIndex((item) => item.slug === challenge.slug) + 1]!;
    expect(
      result
        .querySelector<HTMLAnchorElement>('[data-role="next-challenge-cta"]')
        ?.getAttribute('href'),
    ).toBe(`/zh/challenges/${next.slug}`);
    const existingRecord = document.body.querySelector<HTMLElement>(
      '[data-role="challenge-record"]',
    )!;
    expect(existingRecord.hidden).toBe(false);
    expect(existingRecord.textContent).toContain(t.badgeLabels.automation);
    expect(existingRecord.textContent).toContain(t.cardBestChars(chars));

    options.onDiagnostics([{ severity: 1 }]);
    expect(result.hidden).toBe(true);
  });

  it('悬赏关卡在横幅里显示已点亮的铜牌与银牌层数', async () => {
    const bounty = CHALLENGES.find((item) => item.slug === 'collatz-bounty')!;
    document.body.innerHTML = renderChallenge('en', bounty.slug);
    await mountChallenge(document.body, 'en', bounty.slug);

    const panel = createLeanPanel.mock.results[0]!.value as ReturnType<typeof makePanel>;
    panel.getCode.mockReturnValue(bounty.solution.en);
    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      {
        onDiagnostics: (
          diagnostics: Array<{ severity?: number }>,
          verdict?: { ok: boolean } | null,
        ) => void;
      },
    ];
    options.onDiagnostics([], { ok: true });

    const t = messagesFor('en').challenges;
    const tiers = document.body.querySelector<HTMLElement>('[data-role="result-tiers"]')!;
    expect(tiers.hidden).toBe(false);
    expect(tiers.textContent).toBe(
      t.detail.solvedTiers(`${t.detail.tierLabels.bronze} · ${t.detail.tierLabels.silver}`),
    );
  });

  it('未知 slug 或缺少面板容器时安全退出', async () => {
    document.body.innerHTML = renderChallenge('zh', 'unknown');
    await mountChallenge(document.body, 'zh', 'unknown');
    expect(createLeanPanel).not.toHaveBeenCalled();

    document.body.innerHTML = '<div></div>';
    await mountChallenge(document.body, 'zh', challenge.slug);
    expect(createLeanPanel).not.toHaveBeenCalled();
  });

  it('缺少 navigator.clipboard 时复制链接展示失败提示', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
    document.body.innerHTML = renderChallenge('en', challenge.slug);
    await mountChallenge(document.body, 'en', challenge.slug);

    const status = document.body.querySelector<HTMLElement>('[data-role="copy-status"]')!;
    document.body.querySelector<HTMLButtonElement>('[data-role="copy-link"]')!.click();
    await vi.waitFor(() =>
      expect(status.textContent).toBe(messagesFor('en').challenges.detail.copyLinkFailed),
    );
  });

  it('默认不静默后台启动 102MB 运行时，仅在全局开启自动启动或显式提交时才 autoStart', async () => {
    document.body.innerHTML = renderChallenge('zh', challenge.slug);
    await mountChallenge(document.body, 'zh', challenge.slug);
    const [, firstOptions] = createLeanPanel.mock.calls[0] as [HTMLElement, { autoStart: boolean }];
    expect(firstOptions.autoStart).toBe(false);
    expect(document.body.querySelector<HTMLElement>('[data-role="status"]')?.dataset.state).toBe(
      'idle',
    );
    expect(document.body.querySelector('[data-role="runtime-notice"]')).toBeNull();
    expect(document.body.querySelector('[data-role="challenge-intro"]')).toBeNull();
    expect(
      document.body.querySelector('[data-role="challenge-onboarding"]')?.textContent,
    ).toContain('102 MB');
  });

  it('全站挑战页与列表页英文渲染不含任何中文字符，且列表页挂载 12 层爬塔天梯', () => {
    expect(renderChallenges('zh')).toContain('data-role="proof-tower"');
    const enListDoc = new DOMParser().parseFromString(renderChallenges('en'), 'text/html');
    expect(enListDoc.body.innerHTML).not.toMatch(/[\u4e00-\u9fff]/);

    for (const item of CHALLENGES) {
      const enHtml = renderChallenge('en', item.slug);
      const doc = new DOMParser().parseFromString(enHtml, 'text/html');
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_COMMENT);
      const comments: Comment[] = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        comments.push(node as Comment);
      }
      for (const comment of comments) comment.remove();
      expect(doc.body.innerHTML, item.slug).not.toMatch(/[\u4e00-\u9fff]/);
    }
  });

  it('通关横幅展示评级并支持生成战报 PNG 海报或优雅降级提示', async () => {
    document.body.innerHTML = renderChallenge('zh', challenge.slug);
    await mountChallenge(document.body, 'zh', challenge.slug);
    const panel = createLeanPanel.mock.results[0]!.value as ReturnType<typeof makePanel>;
    panel.getCode.mockReturnValue(challenge.solution.zh);
    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      {
        onDiagnostics: (
          diagnostics: Array<{ severity?: number }>,
          verdict?: { ok: boolean } | null,
        ) => void;
      },
    ];
    options.onDiagnostics([], { ok: true });

    expect(document.body.querySelector('[data-role="result-rank"]')?.textContent).toContain('S');
    const nick = document.body.querySelector<HTMLInputElement>('[data-role="poster-nickname"]')!;
    nick.value = '证明侠';
    nick.dispatchEvent(new Event('input'));

    // jsdom 无真实 canvas 2D 实现时，点击生成应显示友好降级文案而不抛错
    document.body.querySelector<HTMLButtonElement>('[data-role="generate-poster"]')!.click();
    expect(document.body.querySelector<HTMLElement>('[data-role="poster-status"]')?.hidden).toBe(
      false,
    );
  });

  it('列表页缺失统计节点、卡片缺少槽位或记录为空时安全降级，并响应可见性刷新', () => {
    localStorage.setItem(
      'lean-init-ide:challenge-progress:v1',
      JSON.stringify({
        version: 1,
        challenges: {
          'add-comm': { solved: true, badges: [], tiers: [], bestChars: null },
        },
      }),
    );
    document.body.innerHTML = renderChallenges('zh');
    for (const role of [
      'summary-solved',
      'summary-badges',
      'summary-pct',
      'summary-progress-bar',
    ]) {
      document.body.querySelector(`[data-role="${role}"]`)?.remove();
    }
    const addComm = document.body.querySelector<HTMLElement>('[data-challenge-slug="add-comm"]')!;
    const bestEl = addComm.querySelector<HTMLElement>('[data-role="card-best"]')!;
    const firstCard = document.body.querySelector<HTMLElement>('[data-challenge-slug]')!;
    firstCard.querySelector('[data-role="card-best"]')?.remove();
    document
      .querySelector('[data-role="challenge-list"]')!
      .insertAdjacentHTML(
        'beforeend',
        '<article data-challenge-slug=""><div data-role="card-badges"></div></article><article data-challenge-slug="add-comm"><div></div></article>',
      );

    mountChallenges(document.body, 'zh');
    expect(bestEl.hidden).toBe(true);
    expect(bestEl.textContent).toBe('');

    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete (document as unknown as { visibilityState?: string }).visibilityState;
  });

  it('导览横幅在已看过时直接隐藏；未看过时点击关闭并容错存储异常', async () => {
    localStorage.setItem('lean:challenge-onboarded', '1');
    document.body.innerHTML = renderChallenge('zh', challenge.slug);
    await mountChallenge(document.body, 'zh', challenge.slug);
    expect(
      document.body.querySelector<HTMLElement>('[data-role="challenge-onboarding"]')?.hidden,
    ).toBe(true);

    localStorage.removeItem('lean:challenge-onboarded');
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    document.body.innerHTML = renderChallenge('zh', challenge.slug);
    await mountChallenge(document.body, 'zh', challenge.slug);
    const banner = document.body.querySelector<HTMLElement>('[data-role="challenge-onboarding"]')!;
    expect(banner.hidden).toBe(false);
    banner.querySelector<HTMLButtonElement>('[data-role="dismiss-onboarding"]')!.click();
    expect(banner.hidden).toBe(true);
    setSpy.mockRestore();

    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    document.body.innerHTML = renderChallenge('zh', challenge.slug);
    await mountChallenge(document.body, 'zh', challenge.slug);
    expect(
      document.body.querySelector<HTMLElement>('[data-role="challenge-onboarding"]')?.hidden,
    ).toBe(false);
    getSpy.mockRestore();
  });

  it('详情页缺失计时/进度节点、非法出招索引与缺失立场分支时安全降级', async () => {
    document.body.innerHTML = renderChallenge('zh', challenge.slug);
    for (const role of ['challenge-timer', 'goal-progress']) {
      document.body.querySelector(`[data-role="${role}"]`)?.remove();
    }
    const panelHost = document.body.querySelector<HTMLElement>('[data-role="challenge-panel"]')!;
    panelHost.insertAdjacentHTML(
      'afterend',
      '<button type="button" data-tactic-index="99"></button><button type="button" data-role="verdict-branch" data-branch="true"></button><button type="button" data-role="verdict-branch" data-branch="false"></button>',
    );
    await mountChallenge(document.body, 'zh', challenge.slug);
    const panel = createLeanPanel.mock.results[0]!.value as ReturnType<typeof makePanel>;

    document.body.querySelector<HTMLButtonElement>('[data-tactic-index="99"]')!.click();
    expect(panel.setCode).not.toHaveBeenCalled();

    const branches = document.body.querySelectorAll<HTMLButtonElement>(
      '[data-role="verdict-branch"]',
    );
    branches[0]!.click();
    branches[1]!.click();
    expect(panel.setCode).not.toHaveBeenCalled();

    document.body.querySelector<HTMLButtonElement>('[data-role="load-solution"]')!.click();
    expect(panelHost.dataset.mode).toBe('solution');
    document.body.querySelector<HTMLButtonElement>('[data-tactic-index="0"]')!.click();
    expect(panelHost.dataset.mode).toBeUndefined();
    expect(panel.setCode).toHaveBeenCalledTimes(2);
  });

  it('缺少新手导览节点时跳导航览初始化并正常挂载面板', async () => {
    document.body.innerHTML = renderChallenge('zh', challenge.slug);
    document.body.querySelector('[data-role="challenge-onboarding"]')?.remove();

    await mountChallenge(document.body, 'zh', challenge.slug);

    expect(createLeanPanel).toHaveBeenCalledTimes(1);
  });

  it('真假审判庭草稿恢复为判真模板时自动同步判真按钮', async () => {
    const verdict = CHALLENGES.find((item) => item.slug === 'nat-sub-trap')!;
    const panel = makePanel();
    panel.getCode.mockReturnValue(verdict.verdictBranches!.trueStarter.zh);
    createLeanPanel.mockReturnValueOnce(panel);
    document.body.innerHTML = renderChallenge('zh', verdict.slug);
    await mountChallenge(document.body, 'zh', verdict.slug);

    const buttons = document.body.querySelectorAll<HTMLButtonElement>(
      '[data-role="verdict-branch"]',
    );
    expect(buttons[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(buttons[1]!.getAttribute('aria-pressed')).toBe('false');
    expect(buttons[0]!.className).toContain('border-warn');
  });

  it('R2-8: nat-sub-trap trueStarter 移除截断剧透注释（中英文）', () => {
    const trap = CHALLENGES.find((item) => item.slug === 'nat-sub-trap')!;
    expect(trap.verdictBranches?.trueStarter.zh).not.toContain('截断');
    expect(trap.verdictBranches?.trueStarter.en.toLowerCase()).not.toContain('truncat');
  });

  it('R2-8: 真假审判庭切换立场在用户改过代码时弹出页内非阻塞确认条（不使用 window.confirm）', async () => {
    const trap = CHALLENGES.find((item) => item.slug === 'nat-sub-trap')!;
    const confirmSpy = vi.spyOn(window, 'confirm');
    document.body.innerHTML = renderChallenge('zh', trap.slug);
    await mountChallenge(document.body, 'zh', trap.slug);

    const panel = createLeanPanel.mock.results[0]!.value as ReturnType<typeof makePanel>;
    const trueBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="verdict-branch"][data-branch="true"]',
    )!;
    const falseBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="verdict-branch"][data-branch="false"]',
    )!;

    // 仅空白差异时视为未修改，直接切换不弹确认条
    panel.getCode.mockReturnValue(`${trap.starter.zh}\n   \n`);
    trueBtn.click();
    expect(panel.setCode).toHaveBeenCalledTimes(1);
    expect(panel.setCode).toHaveBeenLastCalledWith(trap.verdictBranches!.trueStarter.zh, {
      focus: true,
    });
    expect(document.body.querySelector('[data-role="verdict-switch-confirm"]')).toBeNull();

    // 用户编辑过代码后切换立场：弹出页内确认条，绝不调用 window.confirm
    const userCode = `${trap.verdictBranches!.trueStarter.zh}\n-- my draft`;
    panel.getCode.mockReturnValue(userCode);
    falseBtn.click();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(panel.setCode).toHaveBeenCalledTimes(1);
    const banner = document.body.querySelector<HTMLElement>(
      '[data-role="verdict-switch-confirm"]',
    )!;
    expect(banner.hidden).toBe(false);

    // 点击取消保留用户代码
    document.body.querySelector<HTMLButtonElement>('[data-role="verdict-switch-no"]')!.click();
    expect(banner.hidden).toBe(true);
    expect(panel.setCode).toHaveBeenCalledTimes(1);

    // 再次切换并点击确认才覆盖代码
    falseBtn.click();
    expect(banner.hidden).toBe(false);
    document.body.querySelector<HTMLButtonElement>('[data-role="verdict-switch-yes"]')!.click();
    expect(banner.hidden).toBe(true);
    expect(panel.setCode).toHaveBeenCalledTimes(2);
    expect(panel.setCode).toHaveBeenLastCalledWith(trap.verdictBranches!.falseStarter.zh, {
      focus: true,
    });
    confirmSpy.mockRestore();
  });

  it('主包加载前点击启动 Lean 会传递 startImmediately，并在加载失败时支持重试', async () => {
    document.body.innerHTML = renderChallenge('zh', challenge.slug);
    const pending = mountChallenge(document.body, 'zh', challenge.slug);
    document.body.querySelector<HTMLButtonElement>('[data-role="start"]')!.click();
    expect(document.body.querySelector<HTMLElement>('[data-role="status"]')?.dataset.state).toBe(
      'loading',
    );
    await pending;

    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      { startImmediately?: boolean },
    ];
    expect(options.startImmediately).toBe(true);

    vi.resetModules();
    let shouldFail = true;
    vi.doMock('../components/lean-panel', () => {
      if (shouldFail) throw new Error('chunk error');
      return { createLeanPanel };
    });
    const { loadLocale } = await import('../i18n');
    await loadLocale('zh');
    const { mountChallenge: mountFresh, renderChallenge: renderFresh } =
      await import('./challenge');
    document.body.innerHTML = renderFresh('zh', challenge.slug);
    await mountFresh(document.body, 'zh', challenge.slug);

    const retry = document.body.querySelector<HTMLButtonElement>('[data-role="retry-editor"]')!;
    expect(retry).not.toBeNull();
    shouldFail = false;
    retry.click();
    await vi.waitFor(() => expect(createLeanPanel).toHaveBeenCalledTimes(2));

    vi.doUnmock('../components/lean-panel');
    vi.resetModules();
  });

  it('真理法庭预测条支持先猜真假、跳过、刷新恢复与一键重置', async () => {
    sessionStorage.clear();
    const trap = CHALLENGES.find((item) => item.slug === 'nat-sub-trap')!;
    const t = messagesFor('zh').challenges.detail.prediction;
    document.body.innerHTML = renderChallenge('zh', trap.slug);
    await mountChallenge(document.body, 'zh', trap.slug);

    const guessTrue = document.body.querySelector<HTMLButtonElement>(
      '[data-role="prediction-choice"][data-prediction="true"]',
    )!;
    const guessFalse = document.body.querySelector<HTMLButtonElement>(
      '[data-role="prediction-choice"][data-prediction="false"]',
    )!;
    const skipBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="prediction-skip"]',
    )!;
    const resetBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="prediction-reset"]',
    )!;
    const statusEl = document.body.querySelector<HTMLElement>('[data-role="prediction-status"]')!;

    expect(guessTrue.getAttribute('aria-pressed')).toBe('false');
    expect(resetBtn.hidden).toBe(true);
    expect(statusEl.hidden).toBe(true);

    guessTrue.click();
    expect(guessTrue.getAttribute('aria-pressed')).toBe('true');
    expect(guessFalse.getAttribute('aria-pressed')).toBe('false');
    expect(resetBtn.hidden).toBe(false);
    expect(statusEl.textContent).toBe(t.selectedTrue);
    expect(JSON.parse(sessionStorage.getItem(`lean:challenge-prediction:${trap.slug}`)!)).toEqual({
      choice: 'true',
      outcome: null,
    });

    // 重新挂载应从 sessionStorage 恢复
    document.body.innerHTML = renderChallenge('zh', trap.slug);
    await mountChallenge(document.body, 'zh', trap.slug);
    expect(
      document.body
        .querySelector('[data-role="prediction-choice"][data-prediction="true"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('true');

    // 跳过
    document.body.querySelector<HTMLButtonElement>('[data-role="prediction-skip"]')!.click();
    expect(
      document.body.querySelector('[data-role="prediction-skip"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(document.body.querySelector('[data-role="prediction-status"]')?.textContent).toBe(
      t.skippedStatus,
    );
    expect(skipBtn).not.toBeNull();

    // 重置清空 sessionStorage 与 UI 状态
    document.body.querySelector<HTMLButtonElement>('[data-role="prediction-reset"]')!.click();
    expect(sessionStorage.getItem(`lean:challenge-prediction:${trap.slug}`)).toBeNull();
    expect(
      document.body.querySelector<HTMLButtonElement>('[data-role="prediction-reset"]')?.hidden,
    ).toBe(true);
    expect(
      document.body.querySelector<HTMLElement>('[data-role="prediction-status"]')?.hidden,
    ).toBe(true);
  });
});
