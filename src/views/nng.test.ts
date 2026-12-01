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
    onRun?: (code: string) => Promise<Array<{ severity?: number; message?: string }>>;
  },
) => {
  let code = initial;
  const ready = opts?.ready ?? true;
  return {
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
    getProgress: vi.fn(() => ({ label: 'ready', kind: 'ready' as const, ratio: 1 })),
    restart: vi.fn(async () => true),
  };
};

const flush = async () => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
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
    expect(panel.run).not.toHaveBeenCalled();
    expect(prompt?.hidden).toBe(false);
    const feedback = document.body.querySelector<HTMLElement>('[data-role="nng-step-feedback"]');
    expect(feedback?.hidden).toBe(false);
    expect(feedback?.textContent).toContain('下载并启动 Lean');

    document.body.querySelector<HTMLButtonElement>('[data-role="nng-runtime-reopen"]')?.click();
    expect(readNngRuntimeAck()).toBe('accepted');
    expect(panel.start).toHaveBeenCalledTimes(1);
  });

  it('单步护航模式：错误步自动回滚并出中文引导，正确步推进 Goal、支持撤销/重置与通关', async () => {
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
    const liveGoal = document.body.querySelector<HTMLElement>('[data-role="nng-live-goal"]')!;
    const undoBtn = document.body.querySelector<HTMLButtonElement>('[data-role="nng-undo"]')!;
    const resetBtn = document.body.querySelector<HTMLButtonElement>('[data-role="nng-reset"]')!;

    // 1. 错误策略：被安全拦截、步骤保持 0、弹出温柔提示
    input.value = 'rw [add_comm]';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(feedback.hidden).toBe(false);
    expect(feedback.textContent).toContain('未在当前目标里找到');
    expect(undoBtn.disabled).toBe(true);

    // 2. 合法推进步：落盘、Goal 面板更新、Undo 激活
    document.body.querySelector<HTMLButtonElement>('[data-nng-chip="0"]')?.click();
    await flush();
    expect(liveGoal.textContent).toContain('(a + b) * (a + b)');
    expect(undoBtn.disabled).toBe(false);
    expect(resetBtn.disabled).toBe(false);

    // 3. 撤销恢复初始 Goal，重置恢复默认代码
    undoBtn.click();
    await flush();
    expect(undoBtn.disabled).toBe(true);
    expect(liveGoal.textContent).toContain('(a + b) ^ 2');

    resetBtn.click();
    await flush();
    expect(panel.setCode).toHaveBeenLastCalledWith(level.starter.zh);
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

  it('渐进提示分步解锁，切换到自由编辑模式后 chip 防呆不重复写入 rfl', async () => {
    setNngRuntimeAck('accepted');
    const level = nngLevelBySlug('tutorial-1')!;
    const panel = makeFakePanel(level.starter.zh);
    createLeanPanel.mockReturnValue(panel);

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    // 渐进提示：默认展示 1 条，点击后展开第 2 条
    const hint1 = document.body.querySelector<HTMLElement>('[data-nng-hint-item="1"]');
    expect(hint1?.hidden).toBe(true);
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-next-hint"]')?.click();
    expect(hint1?.hidden).toBe(false);

    // 切换自由编辑模式，连续点两下 rfl 芯片只改一次代码
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-mode-editor"]')?.click();
    const chip0 = document.body.querySelector<HTMLButtonElement>('[data-nng-chip="0"]')!;
    chip0.click();
    chip0.click();
    expect(panel.setCode).toHaveBeenCalledTimes(1);
    expect(panel.setCode).toHaveBeenCalledWith(level.solution.zh, { focus: true });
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
