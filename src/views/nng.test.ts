import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messagesFor } from '../i18n';
import { NNG_LEVELS, NNG_WORLDS } from '../nng-levels';
import { readNngRuntimeAck, setNngRuntimeAck } from '../nng-progress';

const { createLeanPanel } = vi.hoisted(() => ({ createLeanPanel: vi.fn() }));
vi.mock('../components/lean-panel', () => ({ createLeanPanel }));

const { applyNngChipSnippet, mountGameHub, mountGameLevel, renderGameHub, renderGameLevel } =
  await import('./nng');

const makeFakePanel = (initial: string) => {
  let code = initial;
  return {
    setCode: vi.fn((next: string) => {
      code = next;
    }),
    getCode: vi.fn(() => code),
    focus: vi.fn(),
    insert: vi.fn(),
    run: vi.fn(async () => []),
    start: vi.fn(async () => true),
    isReady: vi.fn(() => true),
    getProgress: vi.fn(() => ({ label: 'ready', kind: 'ready' as const, ratio: 1 })),
    restart: vi.fn(async () => true),
  };
};

describe('自然数游戏视图渲染与交互挂载', () => {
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

  it('首次进入关卡时显性弹出运行时下载提示且不自动下载，点击忽略后持久化忽略态', async () => {
    const level = NNG_LEVELS[0]!;
    const panel = makeFakePanel(level.starter.zh);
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
    expect(panel.start).not.toHaveBeenCalled();

    document.body.querySelector<HTMLButtonElement>('[data-role="nng-runtime-reopen"]')?.click();
    expect(readNngRuntimeAck()).toBe('accepted');
    expect(panel.start).toHaveBeenCalledTimes(1);
  });

  it('已确认下载的用户进入关卡时自动启动 Lean 并在零报错且无 sorry 时触发 Goal 清零胜利卡片', async () => {
    setNngRuntimeAck('accepted');
    const level = NNG_LEVELS[0]!;
    const panel = makeFakePanel(level.starter.zh);
    let capturedOpts: {
      hiddenPrefix?: string;
      onDiagnostics?: (d: unknown[]) => void;
    } = {};
    createLeanPanel.mockImplementation((_host, opts) => {
      capturedOpts = opts;
      return panel;
    });

    document.body.innerHTML = renderGameLevel('zh', level.slug);
    await mountGameLevel(document.body, 'zh', level.slug);

    expect(panel.start).toHaveBeenCalledTimes(1);
    expect(capturedOpts.hiddenPrefix).toContain('inductive MyNat');

    document.body.querySelector<HTMLButtonElement>('[data-nng-chip="0"]')?.click();
    expect(panel.setCode).toHaveBeenCalledWith(level.solution.zh, { focus: true });

    capturedOpts.onDiagnostics?.([]);
    const victory = document.body.querySelector<HTMLElement>('[data-role="nng-victory-card"]');
    expect(victory?.hidden).toBe(false);
  });

  it('applyNngChipSnippet 优先替换 sorry，否则追加在证明末尾', () => {
    expect(applyNngChipSnippet('theorem t : True := by\n  sorry\n', 'rfl')).toBe(
      'theorem t : True := by\n  rfl\n',
    );
    expect(applyNngChipSnippet('theorem t : True := by\n  rw [a]', 'rw [b]')).toBe(
      'theorem t : True := by\n  rw [a]\n  rw [b]\n',
    );
  });
});
