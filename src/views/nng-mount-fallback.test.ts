import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NNG_LEVELS } from '../games/nng-levels';
import { NngProgressStore, readNngRuntimeAck } from '../games/nng-progress';
import { messagesFor } from '../i18n';
import { renderGameLevel } from './nng-level-template';
import { mountGameLevel } from './nng-level-view';
import {
  flush,
  mountNngLevel,
  openInventoryAndAct,
  submitStep,
  type DiagEntry,
} from './nng-test-helpers';

const { createLeanPanel } = vi.hoisted(() => ({ createLeanPanel: vi.fn() }));
vi.mock('../components/lean-panel', () => ({ createLeanPanel }));

const mountLevel = (slug: string, opts?: Parameters<typeof mountNngLevel>[2]) =>
  mountNngLevel(createLeanPanel, slug, opts);

beforeEach(() => {
  localStorage.clear();
  createLeanPanel.mockReset();
  history.replaceState({}, '', '/');
});

describe('mountGameLevel', () => {
  describe('运行时进度与慢启动提示', () => {
    it('慢启动超过 12 秒后显示重试入口', async () => {
      await mountLevel('tutorial-1', { ack: null, ready: false });
      const actions = document.body.querySelector<HTMLElement>(
        '[data-role="nng-runtime-actions"]',
      )!;
      vi.useFakeTimers();

      document.body.querySelector<HTMLButtonElement>('[data-role="nng-runtime-start"]')?.click();
      expect(actions.hidden).toBe(true);
      await vi.advanceTimersByTimeAsync(12_000);
      expect(actions.hidden).toBe(false);
      vi.useRealTimers();
    });

    it('未请求启动时的空闲进度直接隐藏状态条', async () => {
      const { emitProgress } = await mountLevel('tutorial-1', { ack: null, ready: false });
      const status = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-status"]')!;

      emitProgress({ label: 'idle', kind: 'idle', ratio: null });
      expect(status.hidden).toBe(true);
      expect(status.dataset.state).toBe('idle');
    });

    it('加载进度缺少百分比时使用省略号与脉冲条', async () => {
      const { emitProgress } = await mountLevel('tutorial-1', { ack: null, ready: false });
      const runtimeLabel = document.body.querySelector<HTMLElement>(
        '[data-role="nng-runtime-status-label"]',
      )!;
      const runtimeMeta = document.body.querySelector<HTMLElement>(
        '[data-role="nng-runtime-status-meta"]',
      )!;
      const runtimeBar = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-bar"]')!;
      const goalStatus = document.body.querySelector<HTMLElement>('[data-role="nng-goal-status"]')!;
      const g = messagesFor('zh').game;

      emitProgress({ label: '', kind: 'loading', ratio: null });
      expect(runtimeLabel.textContent).toBe(g.runtimeStatus.loadingBadge);
      expect(runtimeMeta.textContent).toBe('…');
      expect(runtimeBar.style.width).toBe('28%');
      expect(goalStatus.textContent).toBe(g.runtimeStatus.loadingBadge);
    });

    it('通关后保持通关状态不被运行时进度覆盖', async () => {
      const { emitProgress } = await mountLevel('tutorial-1');
      const goalStatus = document.body.querySelector<HTMLElement>('[data-role="nng-goal-status"]')!;

      await submitStep('rfl');
      expect(goalStatus.textContent).toBe(messagesFor('zh').game.statusCleared);

      emitProgress({ label: 'Lean 4.36.0 已就绪', kind: 'ready', ratio: 1 });
      expect(goalStatus.textContent).toBe(messagesFor('zh').game.statusCleared);
    });
  });

  describe('Goal 回调与降级挂载', () => {
    it('Goal 文本更新时按剩余目标刷新状态提示', async () => {
      const { emitGoal } = await mountLevel('tutorial-1', { ack: null, ready: false });
      const goalStatus = document.body.querySelector<HTMLElement>('[data-role="nng-goal-status"]')!;
      const g = messagesFor('zh').game;

      emitGoal('x : ℕ\n⊢ x = x\n\ncase succ\n⊢ x + 1 = x + 1');
      expect(goalStatus.textContent).toBe(g.statusGoalRemaining(2));
      emitGoal('x : ℕ\n⊢ x = x');
      expect(goalStatus.textContent).toBe(g.statusGoalRemaining(1));
      emitGoal('没有目标符号');
      expect(goalStatus.textContent).toBe(g.statusWaiting);
    });

    it('单步校验进行中忽略晚到诊断', async () => {
      let resolvePending!: (v: DiagEntry[]) => void;
      const { panel, emitDiagnostics } = await mountLevel('addition-2', {
        onRun: () =>
          new Promise((resolve) => {
            resolvePending = resolve;
          }),
      });

      openInventoryAndAct('[data-nng-tactic="induction"]', 'run');
      await flush();
      expect(panel.run).toHaveBeenCalledTimes(1);

      emitDiagnostics([{ severity: 1, message: 'late diagnostic' }]);
      // 校验进行中晚到的诊断不会回滚当前步骤。
      expect(
        document.body.querySelector<HTMLElement>('[data-role="nng-step-feedback"]')?.hidden,
      ).not.toBe(false);

      resolvePending([]);
      await flush();
    });

    it('未知关卡直接返回且不渲染 DOM', async () => {
      document.body.innerHTML = '';
      await mountGameLevel(document.body, 'zh', 'not-a-level');
      expect(document.body.innerHTML).toBe('');
    });

    it('缺少编辑器宿主时只同步运行时提示', async () => {
      await mountLevel('tutorial-1', {
        ack: 'accepted',
        ready: false,
        prepare: () => {
          document.body.innerHTML = '<div data-role="nng-runtime-status"></div>';
        },
      });

      const status = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-status"]')!;
      expect(status.hidden).toBe(false);
      expect(status.dataset.state).toBe('loading');
    });

    it('缺少运行时状态容器时进度回调提前返回', async () => {
      const { emitProgress } = await mountLevel('tutorial-1', {
        ack: null,
        ready: false,
        prepare: () => document.body.querySelector('[data-role="nng-runtime-status"]')?.remove(),
      });

      emitProgress({ label: '加载中', kind: 'loading', ratio: 0.5 });
      expect(document.body.querySelector('[data-role="nng-runtime-status"]')).toBeNull();
    });

    it('缺少首启横幅节点时启动、重试与忽略仍然可用', async () => {
      await mountLevel('tutorial-1', {
        ack: 'accepted',
        ready: false,
        prepare: () => {
          for (const role of ['nng-runtime-start', 'nng-runtime-dismiss', 'nng-runtime-retry']) {
            const button = document.body.querySelector(`[data-role="${role}"]`);
            if (button) document.body.appendChild(button);
          }
          for (const role of ['nng-runtime-prompt', 'nng-dismissed-bar', 'nng-runtime-actions']) {
            document.body.querySelector(`[data-role="${role}"]`)?.remove();
          }
        },
      });

      document.body.querySelector<HTMLButtonElement>('[data-role="nng-runtime-start"]')?.click();
      document.body.querySelector<HTMLButtonElement>('[data-role="nng-runtime-retry"]')?.click();
      document.body.querySelector<HTMLButtonElement>('[data-role="nng-runtime-dismiss"]')?.click();
      await flush();

      expect(readNngRuntimeAck()).toBe('dismissed');
    });

    it.each(['dismissed', null] as const)(
      'ack=%s 且缺少横幅节点时安全降级挂载不抛错',
      async (ack) => {
        await expect(
          mountLevel('tutorial-1', {
            ack,
            ready: false,
            prepare: () => {
              for (const role of ['nng-runtime-prompt', 'nng-dismissed-bar']) {
                document.body.querySelector(`[data-role="${role}"]`)?.remove();
              }
            },
          }),
        ).resolves.toBeDefined();
      },
    );

    it('面板挂载返回空值时跳过交互绑定', async () => {
      createLeanPanel.mockReturnValue(undefined as never);
      document.body.innerHTML = renderGameLevel('zh', 'tutorial-1');
      await mountGameLevel(document.body, 'zh', 'tutorial-1');

      expect(document.body.querySelector('[data-role="nng-step-form"]')).not.toBeNull();
    });
  });
});

describe('mountGameLevel 可选节点与战绩海报降级', () => {
  it('缺少运行时状态与进度子节点时 ready/loading/error/idle 回调均安全返回', async () => {
    const mounted = await mountLevel('tutorial-1', {
      prepare: () => {
        for (const selector of [
          '[data-role="nng-runtime-prompt"]',
          '[data-role="nng-dismissed-bar"]',
          '[data-role="nng-runtime-actions"]',
          '[data-role="nng-runtime-bar"]',
          '[data-role="nng-runtime-status-meta"]',
          '[data-role="nng-runtime-status-label"]',
          '[data-role="nng-goal-status"]',
        ]) {
          document.body.querySelector(selector)?.remove();
        }
      },
    });
    expect(() => {
      mounted.emitProgress({ label: 'ready', kind: 'ready', ratio: 1 });
      mounted.emitProgress({ label: '', kind: 'loading', ratio: null });
      mounted.emitProgress({ label: 'err', kind: 'error', ratio: null });
      mounted.emitProgress({ label: 'idle', kind: 'idle', ratio: null });
    }).not.toThrow();

    const noStatus = await mountLevel('tutorial-1', {
      prepare: () => {
        document.body.querySelector('[data-role="nng-runtime-status"]')?.remove();
      },
    });
    expect(() => {
      noStatus.emitProgress({ label: 'loading', kind: 'loading', ratio: null });
      noStatus.emitProgress({ label: 'err', kind: 'error', ratio: null });
      noStatus.emitProgress({ label: 'ready', kind: 'ready', ratio: 1 });
    }).not.toThrow();
  });

  it('自由编辑模式缺少警告/状态/通关节点时仍完成通关、违规提示与退回校验', async () => {
    const { level, panel, emitDiagnostics } = await mountLevel('tutorial-1', {
      prepare: () => {
        for (const selector of [
          '[data-role="nng-rule-warning"]',
          '[data-role="nng-goal-status"]',
          '[data-role="nng-victory-card"]',
        ]) {
          document.body.querySelector(selector)?.remove();
        }
      },
    });
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-mode-editor"]')?.click();
    panel.setCode(level.solution.zh);
    emitDiagnostics([]);
    panel.setCode(`${level.solution.zh}  omega\n`);
    emitDiagnostics([]);
    panel.setCode(`${level.solution.zh}  simp\n`);
    emitDiagnostics([]);
    panel.setCode(level.starter.zh);
    emitDiagnostics([{ severity: 1, message: 'unsolved goals' }]);
    expect(document.body.querySelectorAll('[data-nng-step-tab]').length).toBeGreaterThan(0);

    const withStatus = await mountLevel('tutorial-1', {
      prepare: () => {
        document.body.querySelector('[data-role="nng-rule-warning"]')?.remove();
      },
    });
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-mode-editor"]')?.click();
    withStatus.emitGoal('x : ℕ\n⊢ x = x');
    withStatus.panel.setCode(withStatus.level.starter.zh);
    withStatus.emitDiagnostics([{ severity: 1, message: 'type mismatch' }]);
    expect(document.body.querySelector('[data-role="nng-goal-status"]')?.textContent).toContain(
      '1',
    );
  });

  it('点击战绩海报按钮在无成就与已解锁成就两种路径下均可完成输入构建', async () => {
    const first = await mountLevel('tutorial-1');
    expect(() =>
      document.body.querySelector<HTMLButtonElement>('[data-role="nng-poster-btn"]')?.click(),
    ).not.toThrow();
    await submitStep('rfl');
    expect(() =>
      document.body.querySelector<HTMLButtonElement>('[data-role="nng-poster-btn"]')?.click(),
    ).not.toThrow();
    void first;

    const store = new NngProgressStore();
    for (const level of NNG_LEVELS) {
      if (level.slug !== 'tutorial-1') store.recordClear(level.slug, { codeChars: 1 });
    }
    await mountLevel('tutorial-1');
    await submitStep('rfl');
    const posterBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="nng-poster-btn"]',
    );
    expect(posterBtn).not.toBeNull();
    expect(() => posterBtn?.click()).not.toThrow();
  });

  it('单步模式隐藏 nng-editor-panel 时顶部状态栏仍提供清理缓存与导出诊断动作', async () => {
    const { emitProgress } = await mountLevel('tutorial-1', { ack: null, ready: false });
    const editorPanel = document.body.querySelector<HTMLElement>('[data-role="nng-editor-panel"]')!;
    const actions = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-actions"]')!;
    const clearBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="nng-runtime-clear-cache"]',
    )!;
    const exportBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="nng-runtime-export-diagnostics"]',
    )!;
    expect(editorPanel.hidden).toBe(true);

    emitProgress({ label: 'boom', kind: 'error', ratio: 0 });
    expect(actions.hidden).toBe(false);
    expect(clearBtn).not.toBeNull();
    expect(exportBtn).not.toBeNull();

    const tPlay = messagesFor('zh').playground;
    clearBtn.click();
    await flush();
    expect(clearBtn.textContent).toBe(tPlay.clearCacheActionDone);

    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:nng-diag');
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      exportBtn.click();
      expect(exportBtn.textContent).toBe(tPlay.exportDiagnosticsDone);
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      clickSpy.mockRestore();
    }
  });
});
