import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_GAME_LEVELS, ALL_GAME_WORLDS, gameLevelBySlug } from '../games/game-registry';
import { NNG_LEVELS, NNG_WORLDS, nngLevelBySlug } from '../games/nng-levels';
import { NngProgressStore, readNngRuntimeAck, setNngRuntimeAck } from '../games/nng-progress';
import { messagesFor } from '../i18n';

const { createLeanPanel } = vi.hoisted(() => ({ createLeanPanel: vi.fn() }));
vi.mock('../components/lean-panel', () => ({ createLeanPanel }));

const { applyNngChipSnippet, mountGameHub, mountGameLevel, renderGameHub, renderGameLevel } =
  await import('./nng');
const { renderInlineCode } = await import('./nng-level-markup');

type DiagEntry = { severity?: number; message?: string };

type ProgressEvent = {
  label: string;
  kind: 'idle' | 'loading' | 'ready' | 'error';
  ratio: number | null;
};

const makeFakePanel = (
  initial: string,
  opts?: {
    ready?: boolean;
    onWhenReady?: () => Promise<boolean>;
    onRun?: (code: string) => Promise<DiagEntry[]>;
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

/** 点击战术/定理药丸打开说明书，并按需触发「立即执行」或「填入输入框」。 */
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

const mountLevel = async (
  slug: string,
  opts?: {
    locale?: 'zh' | 'en';
    ack?: 'accepted' | 'dismissed' | null;
    ready?: boolean;
    onWhenReady?: () => Promise<boolean>;
    onRun?: (code: string) => Promise<DiagEntry[]>;
  },
) => {
  const locale = opts?.locale ?? 'zh';
  const ack = opts?.ack === undefined ? 'accepted' : opts.ack;
  if (ack !== null) setNngRuntimeAck(ack);

  const level = gameLevelBySlug(slug)!;
  const panel = makeFakePanel(level.starter[locale], {
    ready: opts?.ready,
    onWhenReady: opts?.onWhenReady,
    onRun: opts?.onRun,
  });

  let onDiagnostics: ((diags: DiagEntry[]) => void) | undefined;
  let onProgress: ((progress: ProgressEvent) => void) | undefined;
  createLeanPanel.mockImplementation(
    (
      _host: HTMLElement,
      panelOpts?: {
        onDiagnostics?: (diags: DiagEntry[]) => void;
        onProgress?: (progress: ProgressEvent) => void;
      },
    ) => {
      onDiagnostics = panelOpts?.onDiagnostics;
      onProgress = panelOpts?.onProgress;
      return panel;
    },
  );

  document.body.innerHTML = renderGameLevel(locale, slug);
  await mountGameLevel(document.body, locale, slug);

  return {
    level,
    panel,
    emitDiagnostics: (diags: DiagEntry[]) => onDiagnostics?.(diags),
    emitProgress: (progress: ProgressEvent) => onProgress?.(progress),
  };
};

const submitStep = async (tactic: string) => {
  const input = document.body.querySelector<HTMLInputElement>('[data-role="nng-step-input"]')!;
  const form = document.body.querySelector<HTMLFormElement>('[data-role="nng-step-form"]')!;
  input.value = tactic;
  form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  await flush();
};

const typeStepInput = (value: string) => {
  const input = document.body.querySelector<HTMLInputElement>('[data-role="nng-step-input"]')!;
  input.value = value;
  input.setSelectionRange(value.length, value.length);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return input;
};

beforeEach(() => {
  localStorage.clear();
  createLeanPanel.mockReset();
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

  it('单步策略输入框具备防截断最小宽度、中栏最小列宽与精简双语 placeholder', () => {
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

describe('mountGameLevel', () => {
  describe('运行时首启门禁与加载状态', () => {
    it('未确认运行时可浏览药丸说明书，仅在点击「立即执行」时提示下载 Lean', async () => {
      const { panel } = await mountLevel(NNG_LEVELS[0]!.slug, { ack: null, ready: false });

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

      openInventoryAndAct('[data-nng-tactic="rfl"]', 'inspect');
      const docPanel = document.body.querySelector<HTMLElement>('[data-role="nng-inventory-doc"]');
      expect(docPanel?.hidden).toBe(false);
      expect(panel.run).not.toHaveBeenCalled();
      expect(prompt?.hidden).toBe(true);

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

    it('运行时握手启动期间点击「立即执行」会等待 whenReady 完成后继续执行', async () => {
      let resolveReady!: (ok: boolean) => void;
      const { panel } = await mountLevel('tutorial-1', {
        ready: false,
        onWhenReady: () =>
          new Promise<boolean>((resolve) => {
            resolveReady = resolve;
          }),
      });

      openInventoryAndAct('[data-nng-tactic="rfl"]', 'run');
      await flush();
      expect(panel.whenReady).toHaveBeenCalledTimes(1);
      expect(panel.run).not.toHaveBeenCalled();

      panel.setReady(true);
      resolveReady(true);
      await flush();
      expect(panel.run).toHaveBeenCalledTimes(1);
      expect(panel.run.mock.calls[0]?.[0]).toContain('rfl');
      expect(
        document.body.querySelector<HTMLElement>('[data-role="nng-victory-card"]')?.hidden,
      ).toBe(false);
    });

    it('展示实时下载进度条与重试按钮，就绪前不显示 Ready 状态', async () => {
      const { panel, emitProgress } = await mountLevel('tutorial-1', {
        locale: 'en',
        ack: null,
        ready: false,
      });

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

      document.body.querySelector<HTMLButtonElement>('[data-role="nng-runtime-start"]')?.click();
      expect(runtimeStatus.hidden).toBe(false);
      expect(runtimeStatus.dataset.state).toBe('loading');
      expect(goalStatus.textContent).not.toContain('Ready:');

      emitProgress({ label: 'Downloading 41.0 / 102.4 MB', kind: 'loading', ratio: 0.4 });
      expect(runtimeLabel.textContent).toBe('Downloading 41.0 / 102.4 MB');
      expect(runtimeMeta.textContent).toBe('40%');
      expect(runtimeBar.style.width).toBe('40%');

      emitProgress({ label: 'Runtime stalled', kind: 'error', ratio: null });
      expect(runtimeStatus.dataset.state).toBe('error');
      expect(runtimeActions.hidden).toBe(false);
      expect(document.body.querySelector('[data-role="nng-switch-cdn"]')).toBeNull();
      document.body.querySelector<HTMLButtonElement>('[data-role="nng-runtime-retry"]')?.click();
      await flush();
      expect(panel.restart).toHaveBeenCalledTimes(1);

      emitProgress({ label: 'Lean 4.36 ready', kind: 'ready', ratio: 1 });
      expect(runtimeStatus.hidden).toBe(true);
      expect(goalStatus.textContent).toBe(messagesFor('en').game.statusWaiting);
    });

    it('运行时热启或进入 ready 时自动隐藏首启横幅与忽略提示条', async () => {
      // 场景 1：首次访问（ack=null），缓存运行时异步进入 ready 后横幅自动隐藏
      const first = await mountLevel('tutorial-1', { ack: null, ready: false });
      const prompt1 = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-prompt"]')!;
      const dismissed1 = document.body.querySelector<HTMLElement>(
        '[data-role="nng-dismissed-bar"]',
      )!;
      expect(prompt1.hidden).toBe(false);
      expect(dismissed1.hidden).toBe(true);

      first.emitProgress({ label: 'Lean 4.36 已就绪', kind: 'ready', ratio: 1 });
      expect(prompt1.hidden).toBe(true);
      expect(dismissed1.hidden).toBe(true);

      // 场景 2：用户点过忽略（ack=dismissed），运行时就绪后同样隐藏忽略提示条
      const second = await mountLevel('tutorial-1', { ack: 'dismissed', ready: false });
      const prompt2 = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-prompt"]')!;
      const dismissed2 = document.body.querySelector<HTMLElement>(
        '[data-role="nng-dismissed-bar"]',
      )!;
      expect(prompt2.hidden).toBe(true);
      expect(dismissed2.hidden).toBe(false);

      second.emitProgress({ label: 'Lean 4.36 已就绪', kind: 'ready', ratio: 1 });
      expect(prompt2.hidden).toBe(true);
      expect(dismissed2.hidden).toBe(true);

      // 场景 3：挂载时已有活跃就绪会话（ack=null 且 isReady()=true），首启横幅直接隐藏
      localStorage.clear();
      await mountLevel('tutorial-1', { ack: null, ready: true });
      const prompt3 = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-prompt"]')!;
      const dismissed3 = document.body.querySelector<HTMLElement>(
        '[data-role="nng-dismissed-bar"]',
      )!;
      expect(prompt3.hidden).toBe(true);
      expect(dismissed3.hidden).toBe(true);
    });
  });

  describe('单步执行、历史回看与竞态诊断', () => {
    it('错误步回滚、正确步生成步骤标签并支持历史回看、回退与重置', async () => {
      const { level, panel } = await mountLevel('addition-2', {
        onRun: async (code) => {
          if (code.includes('rw [add_comm]')) {
            return [
              { severity: 1, message: 'Tactic `rewrite` failed: Did not find an occurrence' },
            ];
          }
          return [
            {
              severity: 1,
              message: 'unsolved goals\na b : ℕ\n⊢ succ a + b = succ (a + b)',
            },
          ];
        },
      });

      const feedback = document.body.querySelector<HTMLElement>('[data-role="nng-step-feedback"]')!;
      const undoBtn = document.body.querySelector<HTMLButtonElement>('[data-role="nng-undo"]')!;
      const resetBtn = document.body.querySelector<HTMLButtonElement>('[data-role="nng-reset"]')!;

      await submitStep('rw [add_comm]');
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

      document.body.querySelector<HTMLButtonElement>('[data-nng-step-tab="0"]')?.click();
      expect(document.body.querySelector('[data-role="nng-history-banner"]')).not.toBeNull();
      document.body.querySelector<HTMLButtonElement>('[data-role="nng-jump-latest"]')?.click();
      expect(document.body.querySelector('[data-role="nng-history-banner"]')).toBeNull();

      document.body.querySelector<HTMLButtonElement>('[data-nng-rewind="0"]')!.click();
      await flush();
      expect(undoBtn.disabled).toBe(true);
      expect(document.body.querySelectorAll('[data-nng-step-tab]')).toHaveLength(1);

      resetBtn.click();
      await flush();
      expect(panel.setCode).toHaveBeenLastCalledWith(level.starter.zh);
    });

    it('支持 Ctrl+Enter 执行当前步与 Ctrl+Z 撤销上一步', async () => {
      const { panel } = await mountLevel('addition-2', {
        onRun: async () => [
          { severity: 1, message: 'unsolved goals\na b : ℕ\n⊢ succ a + b = succ (a + b)' },
        ],
      });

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

    it('晚到 Tactic rewrite failed 诊断自动撤销误标步骤并保留完整目标', async () => {
      const { emitDiagnostics } = await mountLevel('multiplication-1', {
        // 模拟竞态：首次 run() 抢跑返回空数组
        onRun: async () => [],
      });

      await submitStep('rw [two_eq_succ_one]');

      emitDiagnostics([
        {
          severity: 1,
          message: 'Tactic `rewrite` failed: Did not find an occurrence of the pattern 2',
        },
      ]);

      expect(document.body.querySelectorAll('[data-nng-step-tab]')).toHaveLength(1);
      const liveGoal = document.body.querySelector<HTMLElement>('[data-role="nng-live-goal"]')!;
      expect(liveGoal.textContent).toContain('m * 1 = m');
      const feedback = document.body.querySelector<HTMLElement>('[data-role="nng-step-feedback"]')!;
      expect(feedback.hidden).toBe(false);
      expect(feedback.textContent).toContain('未在当前目标里找到');
      expect(
        document.body.querySelector<HTMLElement>('[data-role="nng-victory-card"]')?.hidden,
      ).toBe(true);
    });

    it('冷启动晚到的 sorry 诊断不会回滚已通过的通关状态', async () => {
      const { emitDiagnostics } = await mountLevel('tutorial-1', { locale: 'en' });

      await submitStep('rfl');
      expect(document.body.querySelectorAll('[data-role="nng-timeline-cleared"]')).toHaveLength(1);

      emitDiagnostics([{ severity: 1, message: "declaration uses 'sorry'" }]);
      expect(document.body.querySelectorAll('[data-role="nng-timeline-cleared"]')).toHaveLength(1);
      expect(
        document.body.querySelector('[data-role="nng-victory-card"]')?.hasAttribute('hidden'),
      ).toBe(false);
    });
  });

  describe('目标展示与多分支渲染', () => {
    it('渲染可用药丸、LaTeX 公式、说明书代码标签并按分支拆分多目标卡片', async () => {
      await mountLevel('addition-1', {
        onRun: async () => [
          {
            severity: 1,
            message:
              'unsolved goals\ncase zero\n⊢ 0 + 0 = 0\n\ncase succ\nd : ℕ\nhd : 0 + d = d\n⊢ 0 + d.succ = d.succ',
          },
        ],
      });

      expect(document.body.querySelector('[data-nng-chip]')).toBeNull();
      expect(document.body.textContent).not.toContain('一键出招');
      expect(document.body.querySelector('[data-nng-lemma="add_zero"]')).not.toBeNull();
      expect(document.body.querySelector('[data-nng-lemma="add_succ"]')).not.toBeNull();

      const storyHtml = document.body.querySelector('[data-role="nng-story"]')?.innerHTML ?? '';
      expect(storyHtml).not.toContain('$0+n=n$');
      expect(storyHtml).toContain('0+n=n');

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

    it('Goal 面板默认启用小白直觉模式，可切换专业符号模式并持久化', async () => {
      await mountLevel('multiplication-1');

      const modeBtn = document.body.querySelector<HTMLButtonElement>(
        '[data-role="nng-goal-mode"]',
      )!;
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
  });

  describe('通关反馈与跨游戏成就', () => {
    it('通关后展示唯一绿卡与下一关按钮、锁定重复执行，再玩一次可解锁', async () => {
      const { panel } = await mountLevel('tutorial-1');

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

    it('最终关通关后绿卡主按钮指向返回世界地图', async () => {
      const lastNng = NNG_LEVELS[NNG_LEVELS.length - 1]!;
      await mountLevel(lastNng.slug);

      await submitStep('rfl');

      const mapCta = document.body.querySelector<HTMLAnchorElement>(
        '[data-role="nng-timeline-map-cta"]',
      );
      expect(mapCta).not.toBeNull();
      expect(mapCta?.textContent).toContain('返回世界地图');
      expect(mapCta?.getAttribute('href')).toBe('/zh/game#game-nng');
    });

    it('通关最后一批 NNG 关卡后胜利卡片点亮跨游戏成就徽章', async () => {
      const store = new NngProgressStore();
      for (const level of NNG_LEVELS) {
        if (level.slug !== 'tutorial-1') store.recordClear(level.slug, { codeChars: 1 });
      }

      await mountLevel('tutorial-1');
      openInventoryAndAct('[data-nng-tactic="rfl"]', 'run');
      await flush();

      const badges = document.body.querySelector<HTMLElement>(
        '[data-role="nng-achievement-badges"]',
      )!;
      expect(badges.hidden).toBe(false);
      expect(badges.textContent).toContain('九大世界全清');
    });
  });

  describe('药丸说明书、引理检索与符号辅助条', () => {
    it('定理药丸支持正/反向 ← 切换同步刷新说明书，耗时校验期间节流防重', async () => {
      let resolvePending!: (v: DiagEntry[]) => void;
      const { panel } = await mountLevel('addition-2', {
        onRun: () =>
          new Promise((resolve) => {
            resolvePending = resolve;
          }),
      });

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
      expect(
        document.body.querySelector<HTMLElement>('[data-role="nng-victory-card"]')?.hidden,
      ).toBe(false);
    });

    it('rw 说明书展示正/反向与显式变量示例，支持填入输入框、展开提示及自由编辑防重', async () => {
      await mountLevel('tutorial-2');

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

      document.body.querySelector<HTMLButtonElement>('[data-nng-doc-example="rw [← h]"]')?.click();
      expect(stepInput.value).toBe('rw [← h]');

      const hiddenHint = document.body.querySelector<HTMLElement>('[data-nng-hint-item="2"]');
      expect(hiddenHint?.hidden).toBe(true);
      document.body.querySelector<HTMLButtonElement>('[data-role="nng-next-hint"]')?.click();
      expect(hiddenHint?.hidden).toBe(false);

      const { level: lvl1, panel: panel1 } = await mountLevel('tutorial-1');
      document.body.querySelector<HTMLButtonElement>('[data-role="nng-mode-editor"]')?.click();
      openInventoryAndAct('[data-nng-tactic="rfl"]', 'insert');
      document.body.querySelector<HTMLButtonElement>('[data-role="nng-doc-insert"]')?.click();
      expect(panel1.setCode).toHaveBeenCalledTimes(1);
      expect(panel1.setCode).toHaveBeenCalledWith(lvl1.solution.zh, { focus: true });
    });

    it('引理药丸支持即时搜索与标签过滤，符号辅助条可写入单步框与编辑器', async () => {
      const { level, panel } = await mountLevel('addition-4');

      const cards = Array.from(
        document.body.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'),
      );
      expect(cards).toHaveLength(level.unlockedLemmas.length);
      expect(cards[0]?.textContent?.trim()).toBe(cards[0]?.dataset.nngLemma);

      const search = document.body.querySelector<HTMLInputElement>(
        '[data-role="nng-lemma-search"]',
      )!;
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

    it('首关 rfl 说明书不剧透未解锁战术，自动补全说明不残留原始反引号', async () => {
      await mountLevel('tutorial-1', { locale: 'en' });

      openInventoryAndAct('[data-nng-tactic="rfl"]', 'inspect');
      const docText =
        document.body.querySelector('[data-role="nng-inventory-doc"]')?.textContent ?? '';
      expect(docText).not.toContain('rw [add_zero]');

      const acList = document.body.querySelector<HTMLUListElement>(
        '[data-role="nng-step-autocomplete"]',
      )!;
      typeStepInput('rf');
      expect(acList.hidden).toBe(false);
      expect(acList.textContent).not.toContain('`');
    });
  });

  describe('单步自动补全与无障碍属性', () => {
    it('输入 rw [add 弹出候选列表，方向键与 Enter 采纳补全且不误提交', async () => {
      const { panel } = await mountLevel('addition-4');

      const acList = document.body.querySelector<HTMLUListElement>(
        '[data-role="nng-step-autocomplete"]',
      )!;
      expect(acList.hidden).toBe(true);

      const input = typeStepInput('rw [add');
      expect(acList.hidden).toBe(false);
      expect(acList.textContent).toContain('add_comm');
      expect(acList.textContent).toContain('add_succ');

      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(input.value).toBe('rw [add_succ]');
      expect(panel.run).not.toHaveBeenCalled();
    });

    it('战术输入框具备 combobox 无障碍属性并在输入与 Escape 时同步 aria-expanded', async () => {
      const level = nngLevelBySlug('tutorial-1')!;
      const panel = makeFakePanel('');
      createLeanPanel.mockReturnValue(panel);
      document.body.innerHTML = renderGameLevel('en', level.slug);
      await mountGameLevel(document.body, 'en', level.slug);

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

      typeStepInput('rf');
      expect(acList.hidden).toBe(false);
      expect(input.getAttribute('aria-expanded')).toBe('true');

      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(acList.hidden).toBe(true);
      expect(input.getAttribute('aria-expanded')).toBe('false');
    });
  });
});
