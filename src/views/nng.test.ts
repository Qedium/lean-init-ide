import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_GAME_LEVELS, ALL_GAME_WORLDS, gameLevelBySlug } from '../games/game-registry';
import { NNG_LEVELS, NNG_WORLDS } from '../games/nng-levels';
import { NngProgressStore } from '../games/nng-progress';
import { messagesFor } from '../i18n';
import { flush } from './nng-test-helpers';

const { createLeanPanel } = vi.hoisted(() => ({ createLeanPanel: vi.fn() }));
vi.mock('../components/lean-panel', () => ({ createLeanPanel }));

const { applyNngChipSnippet, mountGameHub, renderGameHub, renderGameLevel } = await import('./nng');
const { renderInlineCode } = await import('./nng-level-markup');

beforeEach(() => {
  localStorage.clear();
  createLeanPanel.mockReset();
  history.replaceState({}, '', '/');
});

describe('applyNngChipSnippet', () => {
  it('优先替换 sorry，否则安全防重追加', () => {
    expect(applyNngChipSnippet('theorem t : True := by\n  sorry\n', 'rfl')).toBe(
      'theorem t : True := by\n  rfl\n',
    );
    expect(applyNngChipSnippet('theorem t : True := by\n  rw [a]', 'rw [b]')).toBe(
      'theorem t : True := by\n  rw [a]\n  rw [b]\n',
    );
  });
});

describe('renderGameHub', () => {
  it('中英双语渲染自然数游戏 9 大世界、79 关、Apache-2.0 致谢与挑战入口', () => {
    for (const locale of ['zh', 'en'] as const) {
      const html = renderGameHub(locale);
      const g = messagesFor(locale).game;
      expect(html).toContain(g.title);
      expect(html).toContain(g.attribution);
      expect(html).toContain(`href="/${locale}/challenges"`);
      for (const world of NNG_WORLDS) {
        expect(html, world.id).toContain(`data-nng-world="${world.id}"`);
      }
      for (const level of NNG_LEVELS) {
        expect(html, level.slug).toContain(`href="/${locale}/game/${level.slug}"`);
      }
    }
  });

  it('中英双语渲染三个游戏 Tab、全部 16 世界、121 关入口与跨游戏成就卡片', () => {
    for (const locale of ['zh', 'en'] as const) {
      const html = renderGameHub(locale);
      const g = messagesFor(locale).game;
      expect(html).toContain(g.multiGame.tabs.nng);
      expect(html).toContain(g.multiGame.tabs['set-theory']);
      expect(html).toContain(g.multiGame.tabs.logic);
      for (const game of ['nng', 'set-theory', 'logic']) {
        expect(html).toContain(`data-nng-game-section="${game}"`);
      }
      for (const world of ALL_GAME_WORLDS) {
        expect(html, world.id).toContain(`data-nng-world="${world.id}"`);
      }
      for (const level of ALL_GAME_LEVELS) {
        expect(html, level.slug).toContain(`href="/${locale}/game/${level.slug}"`);
      }
      expect(html).toContain(g.multiGame.achievementsTitle);
      for (const id of ['nng-all-clear', 'stg-master', 'logic-master', 'all-games']) {
        expect(html).toContain(`data-nng-achievement="${id}"`);
      }
    }
  });

  it('关卡卡片展示本地化标题并将内部定理名作为 title 提示', () => {
    const html = renderGameHub('zh');
    const level = NNG_LEVELS[0]!;
    expect(html).toContain(`1. ${level.title.zh}`);
    expect(html).toContain(`title="${level.theoremName}"`);
    expect(html).toContain(`data-nng-level-badge="${level.slug}"`);
    expect(html).toContain(`>#${level.order}</span>`);
  });

  it('游戏切换容器使用带 aria-label 的 div[role="tablist"]', () => {
    document.body.innerHTML = renderGameHub('en');
    expect(document.body.querySelector('nav[role="tablist"]')).toBeNull();
    const tablist = document.body.querySelector<HTMLElement>('div[role="tablist"]')!;
    expect(tablist).not.toBeNull();
    expect(tablist.getAttribute('aria-label')).toBe(messagesFor('en').game.title);
  });

  it('世界副标题将反引号安全渲染为行内 code 标签并转义 HTML 防 XSS', () => {
    for (const locale of ['zh', 'en'] as const) {
      document.body.innerHTML = renderGameHub(locale);
      const subtitles = document.body.querySelectorAll<HTMLElement>('[data-nng-world-subtitle]');
      expect(subtitles.length).toBe(ALL_GAME_WORLDS.length);
      for (const el of subtitles) {
        expect(el.textContent).not.toContain('`');
      }
      const additionSub = document.body.querySelector<HTMLElement>(
        '[data-nng-world-subtitle="addition"]',
      )!;
      expect(additionSub.querySelector('code')?.textContent).toBe('induction');
    }

    document.body.innerHTML = renderGameHub('zh');
    const tutorialSub = document.body.querySelector<HTMLElement>(
      '[data-nng-world-subtitle="tutorial"]',
    )!;
    expect(tutorialSub.querySelector('code')?.textContent).toBe('2 + 2 = 4');

    const safeHtml = renderInlineCode('证明 `2 + 2 = 4` <img src=x onerror=alert(1)>');
    expect(safeHtml).toContain('<code');
    expect(safeHtml).toContain('2 + 2 = 4</code>');
    expect(safeHtml).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(safeHtml).not.toContain('<img');
  });

  it('中英双语本地化全部 16 个世界徽章与世界简介折叠标签，无硬编码英文大写徽章残留', () => {
    const zhHtml = renderGameHub('zh');
    for (const badge of [
      '01 · 教程',
      '02 · 加法',
      '09 · 算法',
      '集合 01 · 基础',
      '集合 04 · 幂集',
      '逻辑 01 · 自然演绎',
      '逻辑 03 · 量词',
    ]) {
      expect(zhHtml).toContain(badge);
    }
    expect(zhHtml).not.toContain('01 · TUTORIAL');
    expect(zhHtml).not.toContain('STG 01 · BASICS');
    expect(zhHtml).not.toContain('LOGIC 01 · NATURAL');
    expect(zhHtml).toContain('世界简介');

    const enHtml = renderGameHub('en');
    expect(enHtml).toContain('01 · Tutorial');
    expect(enHtml).toContain('STG 01 · Basics');
    expect(enHtml).toContain('LOGIC 01 · Natural');
    expect(enHtml).toContain('World overview');
  });
});

describe('mountGameHub', () => {
  it('挂载后将主 CTA 指向当前推荐关卡', () => {
    document.body.innerHTML = renderGameHub('zh');
    mountGameHub(document.body, 'zh');
    const cta = document.body.querySelector<HTMLAnchorElement>('[data-role="nng-continue-cta"]');
    expect(cta?.getAttribute('href')).toBe('/zh/game/tutorial-1');
  });

  it('重置全部进度需二次确认，首次点击仅切换确认态而不清空存档', () => {
    const store = new NngProgressStore();
    store.recordClear('tutorial-1', { codeChars: 100 });
    document.body.innerHTML = renderGameHub('zh');
    mountGameHub(document.body, 'zh');

    const button = document.body.querySelector<HTMLButtonElement>(
      '[data-role="nng-reset-progress"]',
    )!;
    button.click();
    expect(store.get('tutorial-1').cleared).toBe(true);
    expect(button.textContent).toBe(messagesFor('zh').game.resetProgressConfirm);

    button.click();
    expect(store.get('tutorial-1').cleared).toBe(false);
    expect(button.textContent).toBe(messagesFor('zh').game.resetProgress);
  });

  it('1-2-3 级导航默认聚焦首个游戏与首个世界，支持切换世界目录与游戏分区', () => {
    document.body.innerHTML = renderGameHub('zh');
    mountGameHub(document.body, 'zh');

    const nngSec = document.body.querySelector<HTMLElement>('[data-nng-game-section="nng"]')!;
    const stgSec = document.body.querySelector<HTMLElement>(
      '[data-nng-game-section="set-theory"]',
    )!;
    expect(nngSec.hidden).toBe(false);
    expect(stgSec.hidden).toBe(true);

    const visibleNngWorlds = Array.from(
      nngSec.querySelectorAll<HTMLElement>('[data-nng-world]'),
    ).filter((el) => !el.hidden);
    expect(visibleNngWorlds.map((el) => el.dataset.nngWorld)).toEqual(['tutorial']);

    document.body.querySelector<HTMLButtonElement>('[data-nng-world-tab="addition"]')?.click();
    const afterWorldClick = Array.from(
      nngSec.querySelectorAll<HTMLElement>('[data-nng-world]'),
    ).filter((el) => !el.hidden);
    expect(afterWorldClick.map((el) => el.dataset.nngWorld)).toEqual(['addition']);

    document.body.querySelector<HTMLButtonElement>('[data-nng-game-tab="set-theory"]')?.click();
    expect(nngSec.hidden).toBe(true);
    expect(stgSec.hidden).toBe(false);
  });
});

describe('renderGameLevel', () => {
  it('集合论与逻辑关卡复用单关舞台渲染双语标题与定理名', () => {
    for (const slug of ['stg-union-comm', 'logic-forall-imp']) {
      const level = gameLevelBySlug(slug)!;
      for (const locale of ['zh', 'en'] as const) {
        const html = renderGameLevel(locale, slug);
        expect(html).toContain(level.title[locale]);
        expect(html).toContain(level.theoremName);
      }
    }
  });

  it('关卡故事经 Markdown 渲染且不残留原始反引号', () => {
    document.body.innerHTML = renderGameLevel('zh', 'tutorial-2');
    const storyEl = document.body.querySelector<HTMLElement>('[data-role="nng-story"]');
    expect(storyEl?.innerHTML).toContain('<code');
    expect(storyEl?.textContent).not.toContain('`');
  });

  it('折叠运行时横幅文案指向横幅内的重新启动按钮而非不存在的右侧按钮', () => {
    const zhPrompt = messagesFor('zh').game.runtimePrompt;
    expect(zhPrompt.dismissedHint).not.toContain('右侧面板');
    expect(zhPrompt.dismissedHint).toContain(zhPrompt.reopenButton);
    for (const locale of ['zh', 'en'] as const) {
      const html = renderGameLevel(locale, 'tutorial-1');
      const prompt = messagesFor(locale).game.runtimePrompt;
      expect(html).toContain(prompt.dismissedHint.replaceAll('&', '&amp;'));
      expect(html).toContain(prompt.reopenButton.replaceAll('&', '&amp;'));
    }
  });

  it('无提示关卡隐藏提示栏且不出现 0 条文案，同时保留参考解法栏', () => {
    for (const locale of ['zh', 'en'] as const) {
      const html = renderGameLevel(locale, 'multiplication-1');
      document.body.innerHTML = html;
      expect(document.body.querySelector('[data-role="nng-hints-box"]')).toBeNull();
      expect(document.body.querySelector('[data-role="nng-solution-box"]')).not.toBeNull();
      expect(html).not.toContain('共 0 条');
      expect(html).not.toContain('0 available');
    }
  });

  it('展示真实已解锁引理数，且仅自然数游戏展示帝国理工 NNG4 署名', () => {
    document.body.innerHTML = renderGameLevel('en', 'tutorial-1');
    expect(document.body.querySelector('[data-role="nng-lemma-count"]')?.textContent).toBe('0');
    expect(document.body.querySelector('[data-role="nng-attribution"]')?.textContent).toContain(
      'Imperial College London',
    );
    expect(renderGameLevel('en', 'tutorial-2')).toContain('The rw tactic');

    document.body.innerHTML = renderGameLevel('en', 'logic-and-comm');
    expect(document.body.querySelector('[data-role="nng-lemma-count"]')?.textContent).toBe('0');
    expect(document.body.querySelector('[data-role="nng-attribution"]')?.textContent).not.toContain(
      'Imperial College',
    );

    document.body.innerHTML = renderGameLevel('en', 'stg-empty-subset');
    expect(document.body.querySelector('[data-role="nng-attribution"]')?.textContent).not.toContain(
      'Imperial College',
    );
  });

  it('三栏舞台在桌面端顶部对齐、侧栏独立滚动且输入框紧贴目标区', () => {
    document.body.innerHTML = renderGameLevel('zh', 'multiplication-2');
    const grid = document.body.querySelector<HTMLElement>('[data-role="nng-stage-grid"]')!;
    const center = document.body.querySelector<HTMLElement>('[data-role="nng-center-pane"]')!;
    const rightPane = document.body.querySelector<HTMLElement>('[data-role="nng-right-pane"]')!;
    const panel = document.body.querySelector<HTMLElement>('[data-role="nng-typewriter-panel"]')!;
    const form = document.body.querySelector<HTMLFormElement>('[data-role="nng-step-form"]')!;

    expect(grid.className).toContain('lg:items-start');
    expect(center.className).toContain('lg:sticky');
    expect(rightPane.className).toContain('lg:overflow-y-auto');
    expect(panel.className).not.toContain('flex-1');
    expect(form.className).not.toContain('mt-auto');
  });

  it('单步舞台为状态/警告/反馈提供 live role，并为符号按钮提供无障碍名称', () => {
    document.body.innerHTML = renderGameLevel('en', 'tutorial-1');
    const status = document.body.querySelector<HTMLElement>('[data-role="nng-goal-status"]')!;
    const warning = document.body.querySelector<HTMLElement>('[data-role="nng-rule-warning"]')!;
    const feedback = document.body.querySelector<HTMLElement>('[data-role="nng-step-feedback"]')!;
    const input = document.body.querySelector<HTMLInputElement>('[data-role="nng-step-input"]')!;
    const symbolBtn = document.body.querySelector<HTMLButtonElement>('[data-nng-symbol="⊢"]')!;

    expect(status.getAttribute('role')).toBe('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(warning.getAttribute('role')).toBe('alert');
    expect(feedback.getAttribute('role')).toBe('status');
    expect(input.id).toBe('nng-step-input');
    expect(input.getAttribute('aria-haspopup')).toBe('listbox');
    expect(symbolBtn.getAttribute('aria-label')).toContain('⊢');
  });

  it('单步策略输入框具备防截断最小宽度、下拉向下展开、中栏最小列宽与精简双语 placeholder', () => {
    for (const locale of ['zh', 'en'] as const) {
      document.body.innerHTML = renderGameLevel(locale, 'tutorial-1');
      const grid = document.body.querySelector<HTMLElement>('[data-role="nng-stage-grid"]')!;
      const input = document.body.querySelector<HTMLInputElement>('[data-role="nng-step-input"]')!;
      const wrapper = input.parentElement!;
      const autocomplete = document.body.querySelector<HTMLElement>(
        '[data-role="nng-step-autocomplete"]',
      )!;
      const expected = messagesFor(locale).game.stepPlaceholder;

      expect(grid.className).toContain('minmax(360px,1fr)');
      expect(grid.className).toContain('minmax(420px,1fr)');
      expect(wrapper.className).toContain('min-w-[min(100%,18rem)]');
      expect(wrapper.className).not.toContain('min-w-0');
      expect(autocomplete.className).toContain('bottom-full');
      expect(autocomplete.className).not.toContain('top-full');
      expect(input.placeholder).toBe(expected);
      expect(expected).toContain('rw [add_zero]');
      expect(expected.length).toBeLessThanOrEqual(36);
    }
  });
});

describe('mountGameHub 降级与进度导入', () => {
  it('大厅缺少可选节点时只同步导航不抛错', () => {
    document.body.innerHTML = '<div></div>';
    mountGameHub(document.body, 'zh');

    expect(document.body.textContent).toBe('');
  });

  it('全部通关后展示已解锁成就与已完成前置世界', () => {
    const store = new NngProgressStore();
    for (const level of NNG_LEVELS) store.recordClear(level.slug, { codeChars: 1 });

    document.body.innerHTML = renderGameHub('zh');
    mountGameHub(document.body, 'zh');
    const g = messagesFor('zh').game;

    const achievement = document.body.querySelector<HTMLElement>(
      '[data-nng-achievement="nng-all-clear"]',
    )!;
    expect(achievement.className).toContain('border-ok/50');
    expect(achievement.textContent).toContain(g.clearedBadge);

    const prereq = document.body.querySelector<HTMLElement>('[data-nng-world-prereq="addition"]')!;
    expect(prereq.textContent).toBe(g.multiGame.prerequisiteDone);
    expect(prereq.hidden).toBe(true);
  });

  it('URL hash 锚点决定默认聚焦的游戏分区', () => {
    history.replaceState({}, '', '#game-set-theory');
    document.body.innerHTML = renderGameHub('zh');
    mountGameHub(document.body, 'zh');

    expect(
      document.body.querySelector<HTMLElement>('[data-nng-game-section="set-theory"]')?.hidden,
    ).toBe(false);
  });

  it('导入合法进度后刷新统计，无文件与非法文件给出提示', async () => {
    document.body.innerHTML = renderGameHub('zh');
    mountGameHub(document.body, 'zh');
    const g = messagesFor('zh').game;
    const input = document.body.querySelector<HTMLInputElement>(
      '[data-role="nng-import-progress"]',
    )!;
    const status = document.body.querySelector<HTMLElement>('[data-role="nng-import-status"]')!;

    input.dispatchEvent(new Event('change'));
    expect(status.hidden).toBe(true);

    const valid = new File([JSON.stringify({ version: 1, levels: {} })], 'progress.json', {
      type: 'application/json',
    });
    Object.defineProperty(input, 'files', { configurable: true, value: [valid] });
    input.dispatchEvent(new Event('change'));
    await flush();
    expect(status.hidden).toBe(false);
    expect(status.textContent).toBe(g.multiGame.importSucceeded);

    const invalid = new File(['{not json'], 'broken.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { configurable: true, value: [invalid] });
    input.dispatchEvent(new Event('change'));
    await flush();
    expect(status.textContent).toBe(g.multiGame.importFailed);
  });

  it('导出进度时生成临时下载链接', () => {
    const createObjectURL = vi.fn(() => 'blob:progress');
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    try {
      document.body.innerHTML = renderGameHub('zh');
      mountGameHub(document.body, 'zh');
      document.body.querySelector<HTMLButtonElement>('[data-role="nng-export-progress"]')!.click();
      expect(createObjectURL).toHaveBeenCalledTimes(1);
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('重置确认超时后自动解除确认态', async () => {
    document.body.innerHTML = renderGameHub('zh');
    mountGameHub(document.body, 'zh');
    const button = document.body.querySelector<HTMLButtonElement>(
      '[data-role="nng-reset-progress"]',
    )!;
    vi.useFakeTimers();

    button.click();
    expect(button.textContent).toBe(messagesFor('zh').game.resetProgressConfirm);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(button.textContent).toBe(messagesFor('zh').game.resetProgress);
    vi.useRealTimers();
  });

  it('缺少统计与状态节点时重置和导入仍然可用', async () => {
    document.body.innerHTML = `
      <div>
        <button type="button" data-role="nng-reset-progress"></button>
        <input type="file" data-role="nng-import-progress" />
      </div>`;
    mountGameHub(document.body, 'zh');
    const resetBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="nng-reset-progress"]',
    )!;
    resetBtn.click();
    resetBtn.click();
    expect(resetBtn.textContent).toBe(messagesFor('zh').game.resetProgress);

    const input = document.body.querySelector<HTMLInputElement>(
      '[data-role="nng-import-progress"]',
    )!;
    const invalid = new File(['{bad'], 'broken.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { configurable: true, value: [invalid] });
    input.dispatchEvent(new Event('change'));
    await flush();

    expect(document.body.querySelector('[data-role="nng-import-status"]')).toBeNull();
  });

  it('空数据属性的游戏与世界标签点击被忽略', () => {
    document.body.innerHTML = `${renderGameHub('zh')}
      <button type="button" data-nng-game-tab=""></button>
      <button type="button" data-nng-world-tab=""></button>
      <button type="button" data-nng-world-tab="tutorial"></button>`;
    mountGameHub(document.body, 'zh');

    document.body.querySelector<HTMLButtonElement>('[data-nng-game-tab=""]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-nng-world-tab=""]')!.click();
    const tutorialTabs = Array.from(
      document.body.querySelectorAll<HTMLButtonElement>('[data-nng-world-tab="tutorial"]'),
    );
    tutorialTabs.at(-1)!.click();

    expect(document.body.querySelector<HTMLElement>('[data-nng-game-section="nng"]')?.hidden).toBe(
      false,
    );
  });
});
