import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_GAME_LEVELS, ALL_GAME_WORLDS, gameLevelBySlug } from '../game-registry';
import { messagesFor } from '../i18n';
import { NNG_LEVELS, NNG_WORLDS, nngLevelBySlug } from '../nng-levels';
import { NngProgressStore, readNngRuntimeAck, setNngRuntimeAck } from '../nng-progress';

const { createLeanPanel } = vi.hoisted(() => ({ createLeanPanel: vi.fn() }));
vi.mock('../components/lean-panel', () => ({ createLeanPanel }));

const { applyNngChipSnippet, mountGameHub, mountGameLevel, renderGameHub, renderGameLevel } =
  await import('./nng');

const makeFakePanel = (
  initial: string,
  opts?: {
    ready?: boolean;
    onWhenReady?: () => Promise<boolean>;
    onRun?: (code: string) => Promise<Array<{ severity?: number; message?: string }>>;
  },
) => {
  let code = initial;
  let ready = opts?.ready ?? true;
  return {
    setReady: (nextReady: boolean) => {
      ready = nextReady;
    },
    setCode: vi.fn((next: string) => {
      code = next;
    }),
    getCode: vi.fn(() => code),
    focus: vi.fn(),
    insert: vi.fn(),
    run: vi.fn(async (next: string) => {
      code = next;
      return opts?.onRun ? opts.onRun(next) : [];
    }),
    start: vi.fn(async () => true),
    isReady: vi.fn(() => ready),
    whenReady: vi.fn(async () => (opts?.onWhenReady ? opts.onWhenReady() : ready)),
    getProgress: vi.fn(() => ({ label: 'ready', kind: 'ready' as const, ratio: 1 })),
    restart: vi.fn(async () => true),
  };
};

const flush = async () => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
};

describe('自然数游戏视图渲染与防呆交互挂载', () => {
  beforeEach(() => {
    localStorage.clear();
    createLeanPanel.mockReset();
  });

  it('世界地图中英双语渲染 9 大世界、79 个关卡与 Apache-2.0 致谢及开发中二级入口', () => {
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

  it('多游戏大厅渲染三个游戏 Tab、全部 16 世界与 121 关入口', () => {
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

  it('集合论与逻辑关卡复用同一单关舞台渲染', () => {
    for (const slug of ['stg-union-comm', 'logic-forall-imp']) {
      const level = gameLevelBySlug(slug)!;
      for (const locale of ['zh', 'en'] as const) {
        const html = renderGameLevel(locale, slug);
        expect(html).toContain(level.title[locale]);
        expect(html).toContain(level.theoremName);
      }
    }
  });

  it('mountGameHub 刷新推荐关卡与重置按钮状态', () => {
    document.body.innerHTML = renderGameHub('zh');
    mountGameHub(document.body, 'zh');
    const cta = document.body.querySelector<HTMLAnchorElement>('[data-role="nng-continue-cta"]');
    expect(cta?.getAttribute('href')).toBe('/zh/game/tutorial-1');
  });

  it('大厅关卡卡片展示关卡标题，内部定理名只作为提示', () => {
    const html = renderGameHub('zh');
    const level = NNG_LEVELS[0]!;
    expect(html).toContain(`1. ${level.title.zh}`);
    expect(html).toContain(`title="${level.theoremName}"`);
  });

  it('重置全部进度需要二次确认，首次点击不会清空存档', () => {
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

  it('关卡故事经过 Markdown 渲染，内联反引号不残留原始字符', () => {
    const html = renderGameLevel('zh', 'tutorial-2');
    document.body.innerHTML = html;
    const storyEl = document.body.querySelector<HTMLElement>('[data-role="nng-story"]');
    expect(storyEl?.innerHTML).toContain('<code');
    expect(storyEl?.textContent).not.toContain('`');
  });

  it('首次进入关卡显性弹窗且未确认前点招式提示先下载 Lean、不破坏代码', async () => {
    const level = NNG_LEVELS[0]!;
    const panel = makeFakePanel(level.starter.zh, { ready: false });
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    const prompt = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-prompt"]');
    const dismissedBar = document.body.querySelector<HTMLElement>(
      '[data-role="nng-dismissed-bar"]',
    );
    expect(prompt?.hidden).toBe(false);
    expect(dismissedBar?.hidden).toBe(true);
    expect(panel.start).not.toHaveBeenCalled();

    document.body.querySelector<HTMLButtonElement>('[data-role="nng-runtime-dismiss"]')?.click();
    expect(readNngRuntimeAck()).toBe('dismissed');
    expect(prompt?.hidden).toBe(true);
    expect(dismissedBar?.hidden).toBe(false);

    document.body.querySelector<HTMLButtonElement>('[data-nng-tactic="rfl"]')?.click();
    await flush();
    expect(panel.run).not.toHaveBeenCalled();
    expect(prompt?.hidden).toBe(false);
    const feedback = document.body.querySelector<HTMLElement>('[data-role="nng-step-feedback"]');
    expect(feedback?.hidden).toBe(false);
    expect(feedback?.textContent).toContain('下载并启动 Lean');

    document.body.querySelector<HTMLButtonElement>('[data-role="nng-runtime-reopen"]')?.click();
    expect(readNngRuntimeAck()).toBe('accepted');
    expect(panel.start).toHaveBeenCalledTimes(1);
  });

  it('单步护航 Timeline：错误步回滚、正确步生成 Objects/Assumptions 卡片并支持回到某步前', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('addition-2')!;
    const panel = makeFakePanel(level.starter.zh, {
      onRun: async (code) => {
        if (code.includes('rw [add_comm]')) {
          return [{ severity: 1, message: "tactic 'rewrite' failed, did not find pattern" }];
        }
        return [
          {
            severity: 1,
            message: 'unsolved goals\na b : ℕ\n⊢ succ a + b = succ (a + b)',
          },
        ];
      },
    });
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    const input = document.body.querySelector<HTMLInputElement>('[data-role="nng-step-input"]')!;
    const form = document.body.querySelector<HTMLFormElement>('[data-role="nng-step-form"]')!;
    const feedback = document.body.querySelector<HTMLElement>('[data-role="nng-step-feedback"]')!;
    const undoBtn = document.body.querySelector<HTMLButtonElement>('[data-role="nng-undo"]')!;
    const resetBtn = document.body.querySelector<HTMLButtonElement>('[data-role="nng-reset"]')!;

    input.value = 'rw [add_comm]';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(feedback.hidden).toBe(false);
    expect(feedback.textContent).toContain('未在当前目标里找到');
    expect(undoBtn.disabled).toBe(true);

    document.body.querySelector<HTMLButtonElement>('[data-nng-tactic="induction"]')?.click();
    await flush();
    const activeGoal = document.body.querySelector<HTMLElement>('[data-role="nng-live-goal"]')!;
    expect(activeGoal.textContent).toContain('succ a + b');
    expect(undoBtn.disabled).toBe(false);
    expect(resetBtn.disabled).toBe(false);

    const rewindBtn = document.body.querySelector<HTMLButtonElement>('[data-nng-rewind="0"]')!;
    rewindBtn.click();
    await flush();
    expect(undoBtn.disabled).toBe(true);
    expect(
      document.body.querySelector<HTMLElement>('[data-role="nng-live-goal"]')?.textContent,
    ).toContain('succ a + b');

    resetBtn.click();
    await flush();
    expect(panel.setCode).toHaveBeenLastCalledWith(level.starter.zh);
  });

  it('通关硬锁定：点 Tactics rfl 通关后出招区锁定，连点 5 次绝不重复追加 rfl，再玩一次可解锁', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('tutorial-1')!;
    const panel = makeFakePanel(level.starter.zh);
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    const rflTacticBtn = document.body.querySelector<HTMLButtonElement>('[data-nng-tactic="rfl"]')!;
    expect(document.body.querySelector('[data-nng-chip]')).toBeNull();
    rflTacticBtn.click();
    await flush();

    expect(panel.run).toHaveBeenCalledTimes(1);
    const clearedBar = document.body.querySelector<HTMLElement>('[data-role="nng-cleared-bar"]');
    expect(clearedBar?.hidden).toBe(false);
    expect(rflTacticBtn.disabled).toBe(true);

    for (let i = 0; i < 5; i += 1) {
      rflTacticBtn.click();
    }
    await flush();
    expect(panel.run).toHaveBeenCalledTimes(1);
    expect(panel.setCode).not.toHaveBeenCalled();

    document.body.querySelector<HTMLButtonElement>('[data-role="nng-replay-btn"]')?.click();
    await flush();
    expect(clearedBar?.hidden).toBe(true);
    expect(rflTacticBtn.disabled).toBe(false);
  });

  it('运行时正在握手启动期间点击战术，会优雅等待 whenReady 完成而不会丢弃点击', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('tutorial-1')!;
    let resolveReady!: (ok: boolean) => void;
    const panel = makeFakePanel(level.starter.zh, {
      ready: false,
      onWhenReady: () =>
        new Promise<boolean>((resolve) => {
          resolveReady = resolve;
        }),
    });
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    document.body.querySelector<HTMLButtonElement>('[data-nng-tactic="rfl"]')?.click();
    await flush();
    expect(panel.whenReady).toHaveBeenCalledTimes(1);
    expect(panel.run).not.toHaveBeenCalled();

    panel.setReady(true);
    resolveReady(true);
    await flush();
    expect(panel.run).toHaveBeenCalledTimes(1);
    expect(panel.run.mock.calls[0]?.[0]).toContain('rfl');
    expect(document.body.querySelector<HTMLElement>('[data-role="nng-victory-card"]')?.hidden).toBe(
      false,
    );
  });

  it('右侧引理图鉴支持正/反向 ← 切换点击；连点耗时校验期间自动防呆节流', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('addition-2')!;
    let resolvePending!: (v: Array<{ severity?: number; message?: string }>) => void;
    const panel = makeFakePanel(level.starter.zh, {
      onRun: () =>
        new Promise((resolve) => {
          resolvePending = resolve;
        }),
    });
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    const dirBtn = document.body.querySelector<HTMLButtonElement>('[data-role="nng-rw-dir"]')!;
    const lemmaBtn = document.body.querySelector<HTMLButtonElement>('[data-nng-lemma="zero_add"]')!;
    dirBtn.click();
    expect(dirBtn.getAttribute('aria-pressed')).toBe('true');

    lemmaBtn.click();
    lemmaBtn.click();
    expect(panel.run).toHaveBeenCalledTimes(1);
    expect(panel.run.mock.calls[0]?.[0]).toContain('rw [← zero_add]');

    resolvePending([]);
    await flush();
    expect(document.body.querySelector<HTMLElement>('[data-role="nng-victory-card"]')?.hidden).toBe(
      false,
    );
  });

  it('点击 rw Tactics 卡片会在输入框预填 rw []，渐进提示分步解锁且自由编辑模式防呆不重复写入 rfl', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('tutorial-2')!;
    const panel = makeFakePanel(level.starter.zh);
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    document.body.querySelector<HTMLButtonElement>('[data-nng-tactic="rw"]')?.click();
    const stepInput = document.body.querySelector<HTMLInputElement>(
      '[data-role="nng-step-input"]',
    )!;
    expect(stepInput.value).toBe('rw []');

    const hiddenHint = document.body.querySelector<HTMLElement>('[data-nng-hint-item="2"]');
    expect(hiddenHint?.hidden).toBe(true);
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-next-hint"]')?.click();
    expect(hiddenHint?.hidden).toBe(false);

    const lvl1 = nngLevelBySlug('tutorial-1')!;
    const panel1 = makeFakePanel(lvl1.starter.zh);
    createLeanPanel.mockReturnValue(panel1);
    document.body.innerHTML = renderGameLevel('zh', lvl1.slug);
    await mountGameLevel(document.body, 'zh', lvl1.slug);

    document.body.querySelector<HTMLButtonElement>('[data-role="nng-mode-editor"]')?.click();
    const rflBtn = document.body.querySelector<HTMLButtonElement>('[data-nng-tactic="rfl"]')!;
    rflBtn.click();
    rflBtn.click();
    expect(panel1.setCode).toHaveBeenCalledTimes(1);
    expect(panel1.setCode).toHaveBeenCalledWith(lvl1.solution.zh, { focus: true });
  });

  it('定理库即时搜索与标签过滤，并支持符号辅助条写入指令框 / 编辑器', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('addition-4')!;
    const panel = makeFakePanel(level.starter.zh);
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    const cards = Array.from(document.body.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'));
    expect(cards).toHaveLength(level.unlockedLemmas.length);

    const search = document.body.querySelector<HTMLInputElement>('[data-role="nng-lemma-search"]')!;
    search.value = 'zero_add';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    expect(cards.filter((card) => !card.hidden).map((card) => card.dataset.nngLemma)).toEqual([
      'zero_add',
    ]);

    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    document.body.querySelector<HTMLButtonElement>('[data-nng-lemma-tag="add"]')?.click();
    expect(cards.filter((card) => !card.hidden).map((card) => card.dataset.nngLemma)).toEqual([
      'add_zero',
      'add_succ',
      'add_comm',
    ]);

    document.body.querySelector<HTMLButtonElement>('[data-nng-symbol="⊢"]')?.click();
    const stepInput = document.body.querySelector<HTMLInputElement>(
      '[data-role="nng-step-input"]',
    )!;
    expect(stepInput.value).toBe('⊢');

    document.body.querySelector<HTMLButtonElement>('[data-role="nng-mode-editor"]')?.click();
    document.body.querySelector<HTMLButtonElement>('[data-nng-symbol="∀"]')?.click();
    expect(panel.insert).toHaveBeenCalledWith('∀');
  });

  it('Ctrl+Enter 执行一步、Ctrl+Z 撤销上一步', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('addition-2')!;
    const panel = makeFakePanel(level.starter.zh, {
      onRun: async () => [
        { severity: 1, message: 'unsolved goals\na b : ℕ\n⊢ succ a + b = succ (a + b)' },
      ],
    });
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    const input = document.body.querySelector<HTMLInputElement>('[data-role="nng-step-input"]')!;
    input.value = 'induction b with d hd';
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }),
    );
    await flush();
    expect(panel.run).toHaveBeenCalledTimes(1);

    const undoBtn = document.body.querySelector<HTMLButtonElement>('[data-role="nng-undo"]')!;
    expect(undoBtn.disabled).toBe(false);
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }),
    );
    await flush();
    expect(undoBtn.disabled).toBe(true);
  });

  it('通关最后一批 NNG 关卡后胜利卡片点亮跨游戏成就徽章', async () => {
    setNngRuntimeAck('accepted');
    const store = new NngProgressStore();
    for (const level of NNG_LEVELS) {
      if (level.slug !== 'tutorial-1') store.recordClear(level.slug, { codeChars: 1 });
    }

    const level = nngLevelBySlug('tutorial-1')!;
    const panel = makeFakePanel(level.starter.zh);
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);
    document.body.querySelector<HTMLButtonElement>('[data-nng-tactic="rfl"]')?.click();
    await flush();

    const badges = document.body.querySelector<HTMLElement>(
      '[data-role="nng-achievement-badges"]',
    )!;
    expect(badges.hidden).toBe(false);
    expect(badges.textContent).toContain('九大世界全清');
  });

  it('applyNngChipSnippet 优先替换 sorry，否则安全防重追加', () => {
    expect(applyNngChipSnippet('theorem t : True := by\n  sorry\n', 'rfl')).toBe(
      'theorem t : True := by\n  rfl\n',
    );
    expect(applyNngChipSnippet('theorem t : True := by\n  rw [a]', 'rw [b]')).toBe(
      'theorem t : True := by\n  rw [a]\n  rw [b]\n',
    );
  });

  it('zero_add 渲染完整可用引理、LaTeX 公式、反引号代码标签并按分支拆分多目标卡片', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('addition-1')!;
    const panel = makeFakePanel(level.starter.zh, {
      onRun: async () => [
        {
          severity: 1,
          message:
            'unsolved goals\ncase zero\n⊢ 0 + 0 = 0\n\ncase succ\nd : ℕ\nhd : 0 + d = d\n⊢ 0 + d.succ = d.succ',
        },
      ],
    });
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    expect(document.body.querySelector('[data-nng-chip]')).toBeNull();
    expect(document.body.textContent).not.toContain('一键出招');
    expect(document.body.querySelector('[data-nng-lemma="add_zero"]')).not.toBeNull();
    expect(document.body.querySelector('[data-nng-lemma="add_succ"]')).not.toBeNull();

    const storyHtml = document.body.querySelector('[data-role="nng-story"]')?.innerHTML ?? '';
    expect(storyHtml).not.toContain('$0+n=n$');
    expect(storyHtml).toContain('0+n=n');

    const lemmaList = document.body.querySelector('[data-role="nng-lemma-list"]');
    expect(lemmaList?.textContent).not.toContain('`');
    expect(lemmaList?.querySelector('code')?.textContent).toBeTruthy();

    document.body.querySelector<HTMLButtonElement>('[data-nng-tactic="induction"]')?.click();
    await flush();

    const timelineText =
      document.body.querySelector('[data-role="nng-timeline"]')?.textContent ?? '';
    const liveGoalText =
      document.body.querySelector('[data-role="nng-live-goal"]')?.textContent ?? '';
    const pendingBox = document.body.querySelector('[data-role="nng-pending-subgoals"]');

    expect(timelineText).toContain('当前子目标 1 / 2');
    expect(liveGoalText).toContain('case zero');
    expect(liveGoalText).toContain('0 + 0 = 0');
    expect(liveGoalText).not.toContain('case succ');
    expect(pendingBox).not.toBeNull();
    expect(pendingBox?.textContent).toContain('case succ');
    expect(pendingBox?.textContent).toContain('hd : 0 + d = d');
  });
});
