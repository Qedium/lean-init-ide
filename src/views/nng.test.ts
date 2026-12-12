import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_GAME_LEVELS, ALL_GAME_WORLDS, gameLevelBySlug } from '../games/game-registry';
import { messagesFor } from '../i18n';
import { NNG_LEVELS, NNG_WORLDS, nngLevelBySlug } from '../games/nng-levels';
import { NngProgressStore, readNngRuntimeAck, setNngRuntimeAck } from '../games/nng-progress';

const { createLeanPanel } = vi.hoisted(() => ({ createLeanPanel: vi.fn() }));
vi.mock('../components/lean-panel', () => ({ createLeanPanel }));

const { applyNngChipSnippet, mountGameHub, mountGameLevel, renderGameHub, renderGameLevel } =
  await import('./nng');
const { renderInlineCode } = await import('./nng-level-markup');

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

/** 辅助：点击战术/定理药丸打开极简说明书，并按需点「立即执行」或「填入输入框」。 */
const openInventoryAndAct = (
  selector: string,
  action: 'run' | 'insert' | 'inspect' = 'inspect',
) => {
  document.body.querySelector<HTMLButtonElement>(selector)?.click();
  if (action === 'run') {
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-doc-run"]')?.click();
  } else if (action === 'insert') {
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-doc-insert"]')?.click();
  }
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

  it('0 条提示关卡隐藏「查看提示（共 0 条）」空栏，不出现 0 条字样', () => {
    for (const locale of ['zh', 'en'] as const) {
      const html = renderGameLevel(locale, 'multiplication-1');
      document.body.innerHTML = html;
      expect(document.body.querySelector('[data-role="nng-hints-box"]')).toBeNull();
      expect(document.body.querySelector('[data-role="nng-solution-box"]')).not.toBeNull();
      expect(html).not.toContain('共 0 条');
      expect(html).not.toContain('0 available');
    }
  });

  it('首次进入关卡：未确认运行时点药丸可自由看说明书，点「立即执行」才提示先下载 Lean', async () => {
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

    // 单击药丸仅展开说明书，不盲目执行也不打断浏览
    openInventoryAndAct('[data-nng-tactic="rfl"]', 'inspect');
    const docPanel = document.body.querySelector<HTMLElement>('[data-role="nng-inventory-doc"]');
    expect(docPanel?.hidden).toBe(false);
    expect(panel.run).not.toHaveBeenCalled();
    expect(prompt?.hidden).toBe(true);

    // 点击说明书里的「立即执行」才会提示先下载 Lean
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-doc-run"]')?.click();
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

  it('步骤标签页聚焦布局：错误步回滚、正确步生成步骤标签、支持点击历史标签回看与一键回退', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('addition-2')!;
    const panel = makeFakePanel(level.starter.zh, {
      onRun: async (code) => {
        if (code.includes('rw [add_comm]')) {
          return [{ severity: 1, message: 'Tactic `rewrite` failed: Did not find an occurrence' }];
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
    expect(document.body.querySelectorAll('[data-nng-step-tab]')).toHaveLength(1);

    openInventoryAndAct('[data-nng-tactic="induction"]', 'run');
    await flush();
    expect(document.body.querySelectorAll('[data-nng-step-tab]')).toHaveLength(2);
    const activeGoal = document.body.querySelector<HTMLElement>('[data-role="nng-live-goal"]')!;
    expect(activeGoal.textContent).toContain('succ a + b');
    expect(undoBtn.disabled).toBe(false);
    expect(resetBtn.disabled).toBe(false);

    // 点击「初始」标签回看历史状态，显示回看横幅，且可一键跳回最新或回退
    document.body.querySelector<HTMLButtonElement>('[data-nng-step-tab="0"]')?.click();
    expect(document.body.querySelector('[data-role="nng-history-banner"]')).not.toBeNull();
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-jump-latest"]')?.click();
    expect(document.body.querySelector('[data-role="nng-history-banner"]')).toBeNull();

    const rewindBtn = document.body.querySelector<HTMLButtonElement>('[data-nng-rewind="0"]')!;
    rewindBtn.click();
    await flush();
    expect(undoBtn.disabled).toBe(true);
    expect(document.body.querySelectorAll('[data-nng-step-tab]')).toHaveLength(1);

    resetBtn.click();
    await flush();
    expect(panel.setCode).toHaveBeenLastCalledWith(level.starter.zh);
  });

  it('通关反馈与硬锁定：通关绿卡紧跟「进入下一关 →」主按钮，执行按钮锁定防连点，再玩一次可解锁', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('tutorial-1')!;
    const panel = makeFakePanel(level.starter.zh);
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    expect(document.body.querySelector('[data-nng-chip]')).toBeNull();
    openInventoryAndAct('[data-nng-tactic="rfl"]', 'run');
    await flush();

    expect(panel.run).toHaveBeenCalledTimes(1);
    const timelineNextCta = document.body.querySelector<HTMLAnchorElement>(
      '[data-role="nng-timeline-next-cta"]',
    );
    expect(timelineNextCta).not.toBeNull();
    expect(timelineNextCta?.textContent).toContain('进入下一关');
    expect(timelineNextCta?.getAttribute('href')).toBe('/zh/game/tutorial-2');

    // 通关区合并为唯一绿卡，严禁同时渲染重复的 nng-cleared-bar 卡片
    expect(document.body.querySelectorAll('[data-role="nng-timeline-cleared"]')).toHaveLength(1);
    expect(document.body.querySelector('[data-role="nng-cleared-bar"]')).toBeNull();
    expect(document.body.querySelector<HTMLElement>('[data-role="nng-step-form"]')?.hidden).toBe(
      true,
    );

    const runBtn = document.body.querySelector<HTMLButtonElement>('[data-role="nng-doc-run"]')!;
    expect(runBtn.disabled).toBe(true);
    for (let i = 0; i < 5; i += 1) {
      runBtn.click();
    }
    await flush();
    expect(panel.run).toHaveBeenCalledTimes(1);
    expect(panel.setCode).not.toHaveBeenCalled();

    document.body.querySelector<HTMLButtonElement>('[data-role="nng-timeline-replay"]')?.click();
    await flush();
    expect(document.body.querySelector('[data-role="nng-timeline-cleared"]')).toBeNull();
    expect(document.body.querySelector<HTMLElement>('[data-role="nng-step-form"]')?.hidden).toBe(
      false,
    );
    expect(
      document.body.querySelector<HTMLButtonElement>('[data-role="nng-doc-run"]')?.disabled,
    ).toBe(false);
  });

  it('最终关通关后，通关绿卡展示「返回世界地图 / 查看战绩 →」主按钮', async () => {
    setNngRuntimeAck('accepted');
    const lastNng = NNG_LEVELS[NNG_LEVELS.length - 1]!;
    const panel = makeFakePanel(lastNng.starter.zh);
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', lastNng.slug);
    await mountGameLevel(document.body, 'zh', lastNng.slug);

    const input = document.body.querySelector<HTMLInputElement>('[data-role="nng-step-input"]')!;
    const form = document.body.querySelector<HTMLFormElement>('[data-role="nng-step-form"]')!;
    input.value = 'rfl';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();

    const mapCta = document.body.querySelector<HTMLAnchorElement>(
      '[data-role="nng-timeline-map-cta"]',
    );
    expect(mapCta).not.toBeNull();
    expect(mapCta?.textContent).toContain('返回世界地图');
    expect(mapCta?.getAttribute('href')).toBe('/zh/game#game-nng');
  });

  it('运行时正在握手启动期间点击「立即执行」，会优雅等待 whenReady 完成而不会丢弃操作', async () => {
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

    openInventoryAndAct('[data-nng-tactic="rfl"]', 'run');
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

  it('右侧定理药丸支持正/反向 ← 切换同步刷新说明书；耗时校验期间自动节流防重', async () => {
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
    openInventoryAndAct('[data-nng-lemma="zero_add"]', 'inspect');
    const docPanel = document.body.querySelector<HTMLElement>('[data-role="nng-inventory-doc"]')!;
    expect(docPanel.hidden).toBe(false);
    expect(docPanel.textContent).toContain('0 + n = n');

    dirBtn.click();
    expect(dirBtn.getAttribute('aria-pressed')).toBe('true');

    const runBtn = document.body.querySelector<HTMLButtonElement>('[data-role="nng-doc-run"]')!;
    runBtn.click();
    runBtn.click();
    expect(panel.run).toHaveBeenCalledTimes(1);
    expect(panel.run.mock.calls[0]?.[0]).toContain('rw [← zero_add]');

    resolvePending([]);
    await flush();
    expect(document.body.querySelector<HTMLElement>('[data-role="nng-victory-card"]')?.hidden).toBe(
      false,
    );
  });

  it('点击 rw 药丸先展示正/反向与显式变量示例，点「填入输入框」预填 rw [] 且自由编辑模式防重', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('tutorial-2')!;
    const panel = makeFakePanel(level.starter.zh);
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    openInventoryAndAct('[data-nng-tactic="rw"]', 'inspect');
    const docPanel = document.body.querySelector<HTMLElement>('[data-role="nng-inventory-doc"]')!;
    expect(docPanel.hidden).toBe(false);
    expect(docPanel.textContent).toContain('rw [h]');
    expect(docPanel.textContent).toContain('rw [← h]');
    expect(docPanel.textContent).toContain('rw [add_comm b c]');
    const stepInput = document.body.querySelector<HTMLInputElement>(
      '[data-role="nng-step-input"]',
    )!;
    expect(stepInput.value).toBe('');

    document.body.querySelector<HTMLButtonElement>('[data-role="nng-doc-insert"]')?.click();
    expect(stepInput.value).toBe('rw []');

    // 点击说明书里的示例也能直接填入输入框
    document.body.querySelector<HTMLButtonElement>('[data-nng-doc-example="rw [← h]"]')?.click();
    expect(stepInput.value).toBe('rw [← h]');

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
    openInventoryAndAct('[data-nng-tactic="rfl"]', 'insert');
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-doc-insert"]')?.click();
    expect(panel1.setCode).toHaveBeenCalledTimes(1);
    expect(panel1.setCode).toHaveBeenCalledWith(lvl1.solution.zh, { focus: true });
  });

  it('定理库分组药丸即时搜索与标签过滤（自动隐藏空组），并支持符号辅助条写入指令框 / 编辑器', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('addition-4')!;
    const panel = makeFakePanel(level.starter.zh);
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    const cards = Array.from(document.body.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'));
    expect(cards).toHaveLength(level.unlockedLemmas.length);
    // 紧凑药丸网格中每个药丸仅展示定理名，不铺成多行卡片墙
    expect(cards[0]?.textContent?.trim()).toBe(cards[0]?.dataset.nngLemma);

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

  it('晚到 Tactic rewrite failed 诊断自动撤销误标绿勾的步骤，绝不残留光秃秃 ⊢', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('multiplication-1')!;
    let capturedOnDiagnostics:
      ((diags: Array<{ severity?: number; message?: string }>) => void) | undefined;
    const panel = makeFakePanel(level.starter.zh, {
      // 模拟竞态：首次 run() 抢跑返回空数组
      onRun: async () => [],
    });
    createLeanPanel.mockImplementation(
      (_host: unknown, opts: { onDiagnostics?: typeof capturedOnDiagnostics }) => {
        capturedOnDiagnostics = opts.onDiagnostics;
        return panel;
      },
    );

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    const input = document.body.querySelector<HTMLInputElement>('[data-role="nng-step-input"]')!;
    const form = document.body.querySelector<HTMLFormElement>('[data-role="nng-step-form"]')!;
    input.value = 'rw [two_eq_succ_one]';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();

    // 紧接着 Lean 补推真实错误诊断
    capturedOnDiagnostics?.([
      {
        severity: 1,
        message: 'Tactic `rewrite` failed: Did not find an occurrence of the pattern 2',
      },
    ]);

    // 失败步已被彻底撤销（只剩「初始」标签），且中心目标依然完整显示 m * 1 = m，绝无光秃秃 ⊢
    expect(document.body.querySelectorAll('[data-nng-step-tab]')).toHaveLength(1);
    const liveGoal = document.body.querySelector<HTMLElement>('[data-role="nng-live-goal"]')!;
    expect(liveGoal.textContent).toContain('m * 1 = m');
    const feedback = document.body.querySelector<HTMLElement>('[data-role="nng-step-feedback"]')!;
    expect(feedback.hidden).toBe(false);
    expect(feedback.textContent).toContain('未在当前目标里找到');
    expect(document.body.querySelector<HTMLElement>('[data-role="nng-victory-card"]')?.hidden).toBe(
      true,
    );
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
    openInventoryAndAct('[data-nng-tactic="rfl"]', 'run');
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

  it('zero_add 渲染完整可用药丸、LaTeX 公式、说明书反引号代码标签并按分支拆分多目标卡片', async () => {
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

    // 点开定理药丸，说明书内代码标签渲染干净、不残留原始反引号
    openInventoryAndAct('[data-nng-lemma="add_succ"]', 'inspect');
    const docPanel = document.body.querySelector('[data-role="nng-inventory-doc"]');
    expect(docPanel?.textContent).not.toContain('`');
    expect(docPanel?.querySelector('code')?.textContent).toBeTruthy();

    openInventoryAndAct('[data-nng-tactic="induction"]', 'run');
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

  it('游戏大厅 1-2-3 级导航：默认仅展示 1 个游戏与 1 个世界，支持切换游戏与世界目录', () => {
    document.body.innerHTML = renderGameHub('zh');
    mountGameHub(document.body, 'zh');

    // 默认只显示自然数游戏分区
    const nngSec = document.body.querySelector<HTMLElement>('[data-nng-game-section="nng"]')!;
    const stgSec = document.body.querySelector<HTMLElement>(
      '[data-nng-game-section="set-theory"]',
    )!;
    expect(nngSec.hidden).toBe(false);
    expect(stgSec.hidden).toBe(true);

    // 自然数游戏默认只展开第 1 个世界（tutorial），避免 9 大世界瀑布流
    const visibleNngWorlds = Array.from(
      nngSec.querySelectorAll<HTMLElement>('[data-nng-world]'),
    ).filter((el) => !el.hidden);
    expect(visibleNngWorlds.map((el) => el.dataset.nngWorld)).toEqual(['tutorial']);

    // 点击 2 级世界目录切换至加法世界
    document.body.querySelector<HTMLButtonElement>('[data-nng-world-tab="addition"]')?.click();
    const afterWorldClick = Array.from(
      nngSec.querySelectorAll<HTMLElement>('[data-nng-world]'),
    ).filter((el) => !el.hidden);
    expect(afterWorldClick.map((el) => el.dataset.nngWorld)).toEqual(['addition']);

    // 点击 1 级顶部游戏 Tab 切换到集合论游戏
    document.body.querySelector<HTMLButtonElement>('[data-nng-game-tab="set-theory"]')?.click();
    expect(nngSec.hidden).toBe(true);
    expect(stgSec.hidden).toBe(false);
  });

  it('Goal 面板默认开启「小白直觉模式」，一键切换「专业符号模式」并持久化', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('multiplication-1')!;
    const panel = makeFakePanel(level.starter.zh);
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    const modeBtn = document.body.querySelector<HTMLButtonElement>('[data-role="nng-goal-mode"]')!;
    expect(modeBtn.getAttribute('aria-pressed')).toBe('true');
    expect(document.body.querySelector('[data-role="nng-live-goal"]')?.textContent).toContain(
      '已知变量 m 是自然数',
    );
    expect(document.body.querySelector('[data-role="nng-live-goal"]')?.textContent).toContain(
      'm * 1 = m',
    );

    modeBtn.click();
    expect(modeBtn.getAttribute('aria-pressed')).toBe('false');
    expect(localStorage.getItem('lean-nng-goal-mode')).toBe('lean');
    expect(document.body.querySelector('[data-role="nng-live-goal"]')?.textContent).not.toContain(
      '已知变量 m 是自然数',
    );
    expect(document.body.querySelector('[data-role="nng-live-goal"]')?.textContent).toContain(
      'm * 1 = m',
    );
  });

  it('单步输入框支持轻量自动补全：输入 rw [add 弹出候选，方向键 + Enter 采纳补全而不误提交', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('addition-4')!;
    const panel = makeFakePanel(level.starter.zh);
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    const input = document.body.querySelector<HTMLInputElement>('[data-role="nng-step-input"]')!;
    const acList = document.body.querySelector<HTMLUListElement>(
      '[data-role="nng-step-autocomplete"]',
    )!;
    expect(acList.hidden).toBe(true);

    input.value = 'rw [add';
    input.setSelectionRange(7, 7);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(acList.hidden).toBe(false);
    expect(acList.textContent).toContain('add_comm');
    expect(acList.textContent).toContain('add_succ');

    // 按一次 ArrowDown 选第 2 项（add_succ），按 Enter 采纳补全且不触发提交
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(input.value).toBe('rw [add_succ]');
    expect(panel.run).not.toHaveBeenCalled();
  });

  it('单步模式展示实时 Lean 下载进度条与重试按钮（不再渲染失效切换 CDN 按钮），且就绪前不假装 Ready', async () => {
    const level = nngLevelBySlug('tutorial-1')!;
    const panel = makeFakePanel(level.starter.en, { ready: false });
    let capturedOnProgress:
      | ((p: {
          label: string;
          kind: 'idle' | 'loading' | 'ready' | 'error';
          ratio: number | null;
        }) => void)
      | undefined;
    createLeanPanel.mockImplementation(
      (_host: HTMLElement, opts: { onProgress?: typeof capturedOnProgress }) => {
        capturedOnProgress = opts.onProgress;
        return panel;
      },
    );

    document.body.innerHTML = renderGameLevel('en', level.slug);
    await mountGameLevel(document.body, 'en', level.slug);

    const runtimeStatus = document.body.querySelector<HTMLElement>(
      '[data-role="nng-runtime-status"]',
    )!;
    const runtimeLabel = document.body.querySelector<HTMLElement>(
      '[data-role="nng-runtime-status-label"]',
    )!;
    const runtimeMeta = document.body.querySelector<HTMLElement>(
      '[data-role="nng-runtime-status-meta"]',
    )!;
    const runtimeBar = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-bar"]')!;
    const runtimeActions = document.body.querySelector<HTMLElement>(
      '[data-role="nng-runtime-actions"]',
    )!;
    const goalStatus = document.body.querySelector<HTMLElement>('[data-role="nng-goal-status"]')!;

    // 点击「下载并启动 Lean」后立即显示进度条，顶部状态胶囊同步变为加载态
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-runtime-start"]')?.click();
    expect(runtimeStatus.hidden).toBe(false);
    expect(runtimeStatus.dataset.state).toBe('loading');
    expect(goalStatus.textContent).not.toContain('Ready:');

    // 推送 40% 分片下载进度
    capturedOnProgress?.({ label: 'Downloading 41.0 / 102.4 MB', kind: 'loading', ratio: 0.4 });
    expect(runtimeLabel.textContent).toBe('Downloading 41.0 / 102.4 MB');
    expect(runtimeMeta.textContent).toBe('40%');
    expect(runtimeBar.style.width).toBe('40%');

    // 推送错误态：不渲染已失效的切换站点 CDN 按钮，点击重试按钮后重启运行时
    capturedOnProgress?.({ label: 'Runtime stalled', kind: 'error', ratio: null });
    expect(runtimeStatus.dataset.state).toBe('error');
    expect(runtimeActions.hidden).toBe(false);
    expect(document.body.querySelector('[data-role="nng-switch-cdn"]')).toBeNull();
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-runtime-retry"]')?.click();
    await flush();
    expect(panel.restart).toHaveBeenCalledTimes(1);

    // 推送就绪态：隐藏进度条，顶部状态胶囊恢复 Ready
    capturedOnProgress?.({ label: 'Lean 4.36 ready', kind: 'ready', ratio: 1 });
    expect(runtimeStatus.hidden).toBe(true);
    expect(goalStatus.textContent).toBe(messagesFor('en').game.statusWaiting);
  });

  it('冷启动晚到的 sorry 诊断不会把刚通过的 rfl 静默回滚回 Start', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('tutorial-1')!;
    const panel = makeFakePanel(level.starter.en);
    let capturedOnDiagnostics:
      ((diags: Array<{ severity?: number; message: string }>) => void) | undefined;
    createLeanPanel.mockImplementation(
      (_host: HTMLElement, opts: { onDiagnostics?: typeof capturedOnDiagnostics }) => {
        capturedOnDiagnostics = opts.onDiagnostics;
        return panel;
      },
    );

    document.body.innerHTML = renderGameLevel('en', level.slug);
    await mountGameLevel(document.body, 'en', level.slug);

    const input = document.body.querySelector<HTMLInputElement>('[data-role="nng-step-input"]')!;
    const form = document.body.querySelector<HTMLFormElement>('[data-role="nng-step-form"]')!;
    input.value = 'rfl';
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    await flush();

    expect(document.body.querySelectorAll('[data-role="nng-timeline-cleared"]')).toHaveLength(1);

    // 模拟冷启动初始模板晚到的 sorry 诊断到达：不应撤销通关或复位回 Start
    capturedOnDiagnostics?.([{ severity: 1, message: "declaration uses 'sorry'" }]);
    expect(document.body.querySelectorAll('[data-role="nng-timeline-cleared"]')).toHaveLength(1);
    expect(
      document.body.querySelector('[data-role="nng-victory-card"]')?.hasAttribute('hidden'),
    ).toBe(false);
  });

  it('已解锁引理数显示真实数量、非 NNG4 游戏不显示帝国理工署名、首关指南不剧透未解锁战术且补全无反引号', async () => {
    // 1. NNG tutorial-1：引理数为 0（不再显示 012），含 NNG4 署名，rfl 指南不剧透 rw [add_zero]
    const nngHtml = renderGameLevel('en', 'tutorial-1');
    document.body.innerHTML = nngHtml;
    expect(document.body.querySelector('[data-role="nng-lemma-count"]')?.textContent).toBe('0');
    expect(document.body.querySelector('[data-role="nng-attribution"]')?.textContent).toContain(
      'Imperial College London',
    );
    expect(renderGameLevel('en', 'tutorial-2')).toContain('The rw tactic');

    setNngRuntimeAck('accepted');
    const panel = makeFakePanel(nngLevelBySlug('tutorial-1')!.starter.en);
    createLeanPanel.mockReturnValue(panel);
    await mountGameLevel(document.body, 'en', 'tutorial-1');
    openInventoryAndAct('[data-nng-tactic="rfl"]', 'inspect');
    const docText =
      document.body.querySelector('[data-role="nng-inventory-doc"]')?.textContent ?? '';
    expect(docText).not.toContain('rw [add_zero]');

    // 自动补全说明不暴露原始 markdown 反引号（如 `=`）
    const input = document.body.querySelector<HTMLInputElement>('[data-role="nng-step-input"]')!;
    const acList = document.body.querySelector<HTMLUListElement>(
      '[data-role="nng-step-autocomplete"]',
    )!;
    input.value = 'rf';
    input.setSelectionRange(2, 2);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(acList.hidden).toBe(false);
    expect(acList.textContent).not.toContain('`');

    // 2. Logic / Set Theory 关卡：引理数为 0（不再显示 LOGIC），且不显示帝国理工 NNG4 署名
    const logicHtml = renderGameLevel('en', 'logic-and-comm');
    document.body.innerHTML = logicHtml;
    expect(document.body.querySelector('[data-role="nng-lemma-count"]')?.textContent).toBe('0');
    expect(document.body.querySelector('[data-role="nng-attribution"]')?.textContent).not.toContain(
      'Imperial College',
    );

    const setHtml = renderGameLevel('en', 'stg-empty-subset');
    document.body.innerHTML = setHtml;
    expect(document.body.querySelector('[data-role="nng-attribution"]')?.textContent).not.toContain(
      'Imperial College',
    );
  });

  it('NNG 三栏舞台在桌面端顶部对齐、侧栏独立视口滚动，且输入框紧贴当前目标（无 mt-auto 被撑底）', () => {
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

  it('大厅游戏切换使用带 aria-label 的 div[role="tablist"]，关卡战术输入框符合 combobox 无障碍属性', async () => {
    document.body.innerHTML = renderGameHub('en');
    expect(document.body.querySelector('nav[role="tablist"]')).toBeNull();
    const tablist = document.body.querySelector<HTMLElement>('div[role="tablist"]')!;
    expect(tablist).not.toBeNull();
    expect(tablist.getAttribute('aria-label')).toBe(messagesFor('en').game.title);

    const panel = makeFakePanel('');
    createLeanPanel.mockReturnValue(panel);
    document.body.innerHTML = renderGameLevel('en', 'tutorial-1');
    mountGameLevel(document.body, 'en', 'tutorial-1');
    await flush();

    const input = document.body.querySelector<HTMLInputElement>('[data-role="nng-step-input"]')!;
    const acList = document.body.querySelector<HTMLUListElement>(
      '[data-role="nng-step-autocomplete"]',
    )!;
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-label')).toBe(messagesFor('en').game.stepPlaceholder);
    expect(input.getAttribute('aria-autocomplete')).toBe('list');
    expect(input.getAttribute('aria-controls')).toBe('nng-step-autocomplete');
    expect(acList.id).toBe('nng-step-autocomplete');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.className).not.toContain('focus:outline-none');

    input.value = 'rf';
    input.setSelectionRange(2, 2);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(acList.hidden).toBe(false);
    expect(input.getAttribute('aria-expanded')).toBe('true');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(acList.hidden).toBe(true);
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('运行时热启或进入 ready 时自动隐藏首启提示横幅与忽略提示条', async () => {
    const level = nngLevelBySlug('tutorial-1')!;
    let capturedOnProgress:
      | ((p: {
          label: string;
          kind: 'idle' | 'loading' | 'ready' | 'error';
          ratio: number | null;
        }) => void)
      | undefined;

    // 场景 1：首次访问（ack=null），缓存运行时异步进入 ready 后横幅自动隐藏
    const panel1 = makeFakePanel(level.starter.zh, { ready: false });
    createLeanPanel.mockImplementation(
      (_host: HTMLElement, opts: { onProgress?: typeof capturedOnProgress }) => {
        capturedOnProgress = opts.onProgress;
        return panel1;
      },
    );
    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);
    const prompt1 = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-prompt"]')!;
    const dismissed1 = document.body.querySelector<HTMLElement>('[data-role="nng-dismissed-bar"]')!;
    expect(prompt1.hidden).toBe(false);
    expect(dismissed1.hidden).toBe(true);

    capturedOnProgress?.({ label: 'Lean 4.36 已就绪', kind: 'ready', ratio: 1 });
    expect(prompt1.hidden).toBe(true);
    expect(dismissed1.hidden).toBe(true);

    // 场景 2：用户点过忽略（ack=dismissed），运行时就绪后同样隐藏忽略提示条
    setNngRuntimeAck('dismissed');
    const panel2 = makeFakePanel(level.starter.zh, { ready: false });
    createLeanPanel.mockImplementation(
      (_host: HTMLElement, opts: { onProgress?: typeof capturedOnProgress }) => {
        capturedOnProgress = opts.onProgress;
        return panel2;
      },
    );
    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);
    const prompt2 = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-prompt"]')!;
    const dismissed2 = document.body.querySelector<HTMLElement>('[data-role="nng-dismissed-bar"]')!;
    expect(prompt2.hidden).toBe(true);
    expect(dismissed2.hidden).toBe(false);

    capturedOnProgress?.({ label: 'Lean 4.36 已就绪', kind: 'ready', ratio: 1 });
    expect(prompt2.hidden).toBe(true);
    expect(dismissed2.hidden).toBe(true);

    // 场景 3：挂载时已有活跃就绪会话（ack=null 且 isReady()=true），首启横幅直接隐藏
    localStorage.clear();
    const panel3 = makeFakePanel(level.starter.zh, { ready: true });
    createLeanPanel.mockReturnValue(panel3);
    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);
    const prompt3 = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-prompt"]')!;
    const dismissed3 = document.body.querySelector<HTMLElement>('[data-role="nng-dismissed-bar"]')!;
    expect(prompt3.hidden).toBe(true);
    expect(dismissed3.hidden).toBe(true);
  });

  it('游戏主页世界卡片描述安全渲染行内反引号为 code 标签且防止 XSS', () => {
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

  it('单步模式策略输入框具备防截断最小宽度、中栏最小列宽与精简中英文 placeholder', () => {
    for (const locale of ['zh', 'en'] as const) {
      document.body.innerHTML = renderGameLevel(locale, 'tutorial-1');
      const grid = document.body.querySelector<HTMLElement>('[data-role="nng-stage-grid"]')!;
      const input = document.body.querySelector<HTMLInputElement>('[data-role="nng-step-input"]')!;
      const wrapper = input.parentElement!;
      const expected = messagesFor(locale).game.stepPlaceholder;

      expect(grid.className).toContain('minmax(360px,1fr)');
      expect(grid.className).toContain('minmax(420px,1fr)');
      expect(wrapper.className).toContain('min-w-[min(100%,18rem)]');
      expect(wrapper.className).not.toContain('min-w-0');
      expect(input.placeholder).toBe(expected);
      expect(expected).toContain('rw [add_zero]');
      expect(expected.length).toBeLessThanOrEqual(36);
    }
  });
});
