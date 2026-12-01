import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messagesFor } from '../i18n';
import { NNG_LEVELS, NNG_WORLDS, nngLevelBySlug } from '../nng-levels';
import { readNngRuntimeAck, setNngRuntimeAck } from '../nng-progress';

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

  it('世界地图中英双语渲染 4 大世界、23 个关卡与 Apache-2.0 致谢及开发中二级入口', () => {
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

  it('mountGameHub 刷新推荐关卡与重置按钮状态', () => {
    document.body.innerHTML = renderGameHub('zh');
    mountGameHub(document.body, 'zh');
    const cta = document.body.querySelector<HTMLAnchorElement>('[data-role="nng-continue-cta"]');
    expect(cta?.getAttribute('href')).toBe('/zh/game/tutorial-1');
  });

  it('内联反引号转为 <code> 标签，故事与提示不残留原始反引号', () => {
    const html = renderGameLevel('zh', 'tutorial-1');
    document.body.innerHTML = html;
    const storyEl = document.body.querySelector('aside p');
    expect(storyEl?.innerHTML).toContain('<code');
    expect(storyEl?.textContent).not.toContain('`X = X`');
    expect(storyEl?.textContent).not.toContain('`rfl`');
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

    // 运行时未就绪时点击策略芯片：弹出下载引导并温柔提示，不往编辑器里乱写代码
    document.body.querySelector<HTMLButtonElement>('[data-nng-chip="0"]')?.click();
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
    const level = nngLevelBySlug('pow-5')!;
    const panel = makeFakePanel(level.starter.zh, {
      onRun: async (code) => {
        if (code.includes('rw [add_comm]')) {
          return [{ severity: 1, message: "tactic 'rewrite' failed, did not find pattern" }];
        }
        if (code.includes('rw [pow_two, pow_two, pow_two]') && !code.includes('add_assoc')) {
          return [
            {
              severity: 1,
              message:
                'unsolved goals\na b : MyNat\n⊢ (a + b) * (a + b) = a * a + 2 * a * b + b * b',
            },
          ];
        }
        return [];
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

    // 1. 错误策略：被安全拦截、步骤保持 0、弹出温柔提示
    input.value = 'rw [add_comm]';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(feedback.hidden).toBe(false);
    expect(feedback.textContent).toContain('未在当前目标里找到');
    expect(undoBtn.disabled).toBe(true);

    // 2. 合法推进步：Timeline 渲染 Objects & Active Goal、Rewind 按钮出现、Undo 激活
    document.body.querySelector<HTMLButtonElement>('[data-nng-chip="0"]')?.click();
    await flush();
    const activeGoal = document.body.querySelector<HTMLElement>('[data-role="nng-live-goal"]')!;
    expect(activeGoal.textContent).toContain('a b : MyNat');
    expect(activeGoal.textContent).toContain('(a + b) * (a + b)');
    expect(undoBtn.disabled).toBe(false);
    expect(resetBtn.disabled).toBe(false);

    // 3. 点击 Timeline 的回到第 0 步按钮：Goal 回到初始目标
    const rewindBtn = document.body.querySelector<HTMLButtonElement>('[data-nng-rewind="0"]')!;
    rewindBtn.click();
    await flush();
    expect(undoBtn.disabled).toBe(true);
    expect(
      document.body.querySelector<HTMLElement>('[data-role="nng-live-goal"]')?.textContent,
    ).toContain('(a + b) ^ 2');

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
    const chip0 = document.body.querySelector<HTMLButtonElement>('[data-nng-chip="0"]')!;
    rflTacticBtn.click();
    await flush();

    expect(panel.run).toHaveBeenCalledTimes(1);
    const clearedBar = document.body.querySelector<HTMLElement>('[data-role="nng-cleared-bar"]');
    expect(clearedBar?.hidden).toBe(false);
    expect(rflTacticBtn.disabled).toBe(true);
    expect(chip0.disabled).toBe(true);

    // 狂点 5 次均无效，不会产生多余 rfl
    for (let i = 0; i < 5; i += 1) {
      rflTacticBtn.click();
      chip0.click();
    }
    await flush();
    expect(panel.run).toHaveBeenCalledTimes(1);
    expect(panel.setCode).not.toHaveBeenCalled();

    // 点击「再玩一次」恢复初始状态与按钮
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-replay-btn"]')?.click();
    await flush();
    expect(clearedBar?.hidden).toBe(true);
    expect(rflTacticBtn.disabled).toBe(false);
    expect(chip0.disabled).toBe(false);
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
    const level = nngLevelBySlug('tutorial-3')!;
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
    const lemmaBtn = document.body.querySelector<HTMLButtonElement>('[data-nng-lemma="h"]')!;
    dirBtn.click();
    expect(dirBtn.getAttribute('aria-pressed')).toBe('true');

    // 快速连续点两次引理按钮，在校验完成前第二次点击被忽略
    lemmaBtn.click();
    lemmaBtn.click();
    expect(panel.run).toHaveBeenCalledTimes(1);
    expect(panel.run.mock.calls[0]?.[0]).toContain('rw [← h]');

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

    // 切换自由编辑模式，连续点两下 rfl 芯片只改一次代码
    const lvl1 = nngLevelBySlug('tutorial-1')!;
    const panel1 = makeFakePanel(lvl1.starter.zh);
    createLeanPanel.mockReturnValue(panel1);
    document.body.innerHTML = renderGameLevel('zh', lvl1.slug);
    await mountGameLevel(document.body, 'zh', lvl1.slug);

    const hint1 = document.body.querySelector<HTMLElement>('[data-nng-hint-item="1"]');
    expect(hint1?.hidden).toBe(true);
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-next-hint"]')?.click();
    expect(hint1?.hidden).toBe(false);

    document.body.querySelector<HTMLButtonElement>('[data-role="nng-mode-editor"]')?.click();
    const chip0 = document.body.querySelector<HTMLButtonElement>('[data-nng-chip="0"]')!;
    chip0.click();
    chip0.click();
    expect(panel1.setCode).toHaveBeenCalledTimes(1);
    expect(panel1.setCode).toHaveBeenCalledWith(lvl1.solution.zh, { focus: true });
  });

  it('applyNngChipSnippet 优先替换 sorry，否则安全防重追加', () => {
    expect(applyNngChipSnippet('theorem t : True := by\n  sorry\n', 'rfl')).toBe(
      'theorem t : True := by\n  rfl\n',
    );
    expect(applyNngChipSnippet('theorem t : True := by\n  rw [a]', 'rw [b]')).toBe(
      'theorem t : True := by\n  rw [a]\n  rw [b]\n',
    );
  });
});
