import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TOWER_FLOORS, TowerProgressStore } from '../challenges/proof-tower';
import { messagesFor } from '../i18n';

const { createLeanPanel, renderVictoryPosterDataUrl } = vi.hoisted(() => ({
  createLeanPanel: vi.fn(),
  renderVictoryPosterDataUrl: vi.fn<() => string | null>(() => null),
}));
vi.mock('../components/lean-panel', () => ({ createLeanPanel }));
vi.mock('../challenges/challenge-poster', () => ({ renderVictoryPosterDataUrl }));

const { mountProofTower, renderProofTower } = await import('./proof-tower-ui');

const makePanel = () => ({
  setCode: vi.fn(),
  getCode: vi.fn(() => ''),
  focus: vi.fn(),
  insert: vi.fn(),
});

describe('证明爬塔天梯视图', () => {
  beforeEach(() => {
    localStorage.clear();
    createLeanPanel.mockReset();
    createLeanPanel.mockReturnValue(makePanel());
    renderVictoryPosterDataUrl.mockReset();
    renderVictoryPosterDataUrl.mockReturnValue(null);
  });

  it('SSG 静态渲染包含 12 层楼按钮、三层渐进提示与极简战场，英文版不含任何中文字符', () => {
    for (const locale of ['zh', 'en'] as const) {
      const html = renderProofTower(locale);
      expect(html).toContain('data-role="proof-tower"');
      for (const floor of TOWER_FLOORS) {
        expect(html).toContain(`data-tower-floor="${floor.id}"`);
      }
      expect(html).toContain('data-role="tower-hints"');
      expect(html).toContain('data-role="tower-goal"');
      expect(html).toContain('data-role="tower-verify-btn"');
      const doc = new DOMParser().parseFromString(html, 'text/html');
      expect(doc.querySelectorAll('[data-role="tower-hints"] details')).toHaveLength(3);
    }

    const enHtml = renderProofTower('en');
    const doc = new DOMParser().parseFromString(enHtml, 'text/html');
    expect(doc.body.innerHTML).not.toMatch(/[\u4e00-\u9fff]/);
  });

  it('0 MB 出牌通关 1F、3F 反向破盾、5F 分裂怪与 6F 终局 Boss，支持撤销、重开与技能书解锁', () => {
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');

    // 默认绝不主动加载 Lean 面板
    expect(createLeanPanel).not.toHaveBeenCalled();

    // 1F：先点错 intro_hp 被格挡，再点 rfl 一击秒杀
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="intro_hp"]')!.click();
    expect(document.body.querySelector('[data-role="tower-log"]')?.textContent).toContain('格挡');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    expect(document.body.querySelector<HTMLElement>('[data-role="tower-victory"]')?.hidden).toBe(
      false,
    );
    expect(document.body.querySelector('[data-role="tower-spellbook"]')?.textContent).toContain(
      'rfl',
    );

    // 切换到 3F：验证反向 rw [← h1] + 撤销 + 正向 rw [h2]
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f3"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rw_rev_h1"]')!.click();
    expect(document.body.querySelector('[data-role="tower-goal"]')?.textContent).toBe('⊢ b = c');
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-undo"]')!.click();
    expect(document.body.querySelector('[data-role="tower-goal"]')?.textContent).toBe('⊢ a = c');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rw_rev_h1"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rw_h2"]')!.click();
    expect(document.body.querySelector<HTMLElement>('[data-role="tower-victory"]')?.hidden).toBe(
      false,
    );

    // 切换到 5F：劈裂双盾显示 queued subgoal，先打 exact_hp 被拒，按顺序击败
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f5"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="constructor"]')!.click();
    expect(
      document.body.querySelector<HTMLElement>('[data-role="tower-queued-goals"]')?.hidden,
    ).toBe(false);
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="exact_hp"]')!.click();
    expect(document.body.querySelector('[data-role="tower-log"]')?.textContent).toContain('Q');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="exact_hq"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="exact_hp"]')!.click();
    expect(document.body.querySelector<HTMLElement>('[data-role="tower-victory"]')?.hidden).toBe(
      false,
    );

    // 切换到 6F：展开函数后用 omega 清场，查看真代码并重置
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f6"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="unfold_withdraw"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="omega"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-toggle-code"]')!.click();
    expect(document.body.querySelector<HTMLElement>('[data-role="tower-code"]')?.hidden).toBe(
      false,
    );
    expect(document.body.querySelector('[data-role="tower-code"]')?.textContent).toContain(
      'unfold safeWithdraw',
    );
  });

  it('绝不静默启动 102MB 内核；只有通关并显式点击认证按钮后才按需唤醒真 Lean 并写入 verified', async () => {
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');

    // 未通关时点认证只给出提示，不加载 Lean
    const verifyBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="tower-verify-btn"]',
    )!;
    verifyBtn.click();
    expect(createLeanPanel).not.toHaveBeenCalled();
    expect(document.body.querySelector('[data-role="tower-verify-status"]')?.textContent).toBe(
      messagesFor('zh').challenges.tower.verifyErrorStatus,
    );

    // 通关 1F 后点认证：触发按需加载（autoStart: false, startImmediately: true）
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    verifyBtn.click();

    await vi.waitFor(() => expect(createLeanPanel).toHaveBeenCalledTimes(1));
    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      {
        variant: string;
        code: string;
        starterCode?: string;
        autoStart: boolean;
        startImmediately: boolean;
        onDiagnostics: (d: Array<{ severity?: number }>, verdict?: { ok: boolean } | null) => void;
      },
    ];
    expect(options.variant).toBe('compact');
    expect(options.autoStart).toBe(false);
    expect(options.startImmediately).toBe(true);
    expect(options.code).toContain('theorem tower_f1');
    expect(options.starterCode).toBe(TOWER_FLOORS[0]!.starterCode);

    // Fail-closed: empty diagnostics without oracle verdict must not mark verified.
    options.onDiagnostics([]);
    expect(new TowerProgressStore().snapshot().verified).not.toContain('f1');
    options.onDiagnostics([], { ok: false });
    expect(new TowerProgressStore().snapshot().verified).not.toContain('f1');

    options.onDiagnostics([], { ok: true });
    expect(new TowerProgressStore().snapshot().verified).toContain('f1');
    expect(
      document.body.querySelector<HTMLElement>('[data-role="tower-verified-badge"]')?.hidden,
    ).toBe(false);

    // 通关后切换到 2F 再点认证复用同一面板（只调用一次 createLeanPanel）
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-next"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rw_hx"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rw_hy"]')!.click();
    verifyBtn.click();
    const panel = createLeanPanel.mock.results[0]!.value as ReturnType<typeof makePanel>;
    expect(panel.setCode).toHaveBeenCalledWith(expect.stringContaining('theorem tower_f2'), {
      focus: false,
    });
  });

  it('2F 步数进度与 5F 多子目标语义清晰拆分，支持复制纯文本战报与 pageshow 状态同步', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');

    // 2F 单目标：未破盾前还差 2 步，打完 rw [hx] 后明确减成还差 1 步。
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f2"]')!.click();
    const shields = document.body.querySelector('[data-role="tower-shields"]')!;
    expect(shields.textContent).toBe(messagesFor('zh').challenges.tower.stepProgress(2));
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rw_hx"]')!.click();
    expect(shields.textContent).toBe(messagesFor('zh').challenges.tower.stepProgress(1));
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rw_hy"]')!.click();

    // 胜利后可一键复制纯文本战报。
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-copy-text"]')!.click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0]![0]).toContain('/zh/challenges');
    expect(document.body.querySelector('[data-role="tower-copy-status"]')?.textContent).toBe(
      messagesFor('zh').challenges.tower.copyTextDone,
    );

    // 5F constructor 拆分出 2 个子目标时展示「剩余子目标 2」。
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f5"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="constructor"]')!.click();
    expect(shields.textContent).toBe(messagesFor('zh').challenges.tower.shieldsLeft(2));

    // pageshow 返回列表页时同步全通横幅及高亮按钮。
    const store = new TowerProgressStore();
    for (const floor of TOWER_FLOORS) store.markCleared(floor.id, floor.parSteps);
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');
    window.dispatchEvent(new Event('pageshow'));
    expect(
      document.body.querySelector<HTMLElement>('[data-role="tower-all-cleared-banner"]')?.hidden,
    ).toBe(false);
    expect(
      document.body.querySelector('[data-tower-floor="f12"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('12 层关卡均可在浏览器内零下载出牌通关，显示三层提示并在塔顶展示全通横幅', () => {
    const runs: Record<string, string[]> = {
      f1: ['rfl'],
      f2: ['rw_hx', 'rw_hy'],
      f3: ['rw_rev_h1', 'rw_h2'],
      f4: ['intro_hp', 'apply_hqr', 'apply_hpq', 'exact_hp'],
      f5: ['constructor', 'exact_hq', 'exact_hp'],
      f6: ['unfold_withdraw', 'omega'],
      f7: ['use_witness', 'constructor', 'rfl', 'decide'],
      f8: ['induction_nat', 'rfl', 'unfold_triple', 'rw_ih', 'rw_mul_succ'],
      f9: ['induction_list', 'simp_merge', 'simp_cons', 'rw_ih', 'omega'],
      f10: ['by_cases_prop', 'or_left', 'or_right'],
      f11: ['rw_add_mul', 'rw_mul_add', 'grind'],
      f12: ['use_boss_witness', 'constructor', 'rfl', 'omega'],
    };

    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');

    for (const floor of TOWER_FLOORS) {
      document.body.querySelector<HTMLButtonElement>(`[data-tower-floor="${floor.id}"]`)!.click();
      const hints = document.body.querySelector('[data-role="tower-hints"]');
      expect(hints?.querySelectorAll('details'), floor.id).toHaveLength(3);
      for (const cardId of runs[floor.id]!) {
        document.body.querySelector<HTMLButtonElement>(`[data-tower-card="${cardId}"]`)!.click();
      }
      expect(
        document.body.querySelector<HTMLElement>('[data-role="tower-victory"]')?.hidden,
        floor.id,
      ).toBe(false);
      expect(
        document.body.querySelector('[data-role="tower-code"] code')?.textContent,
      ).not.toContain('sorry');
    }

    expect(
      document.body.querySelector<HTMLElement>('[data-role="tower-all-cleared-banner"]')?.hidden,
    ).toBe(false);
    expect(document.body.querySelector('[data-role="tower-victory-title"]')?.textContent).toBe(
      messagesFor('zh').challenges.tower.allClearedTitle,
    );
    expect(document.body.querySelector<HTMLElement>('[data-role="tower-next"]')?.hidden).toBe(true);
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-next"]')!.click();
    expect(document.body.querySelector('[data-role="tower-rank"]')?.textContent).toContain(
      '形式化大师',
    );
  });

  it('根节点缺少 proof-tower 容器时挂载安全退出', () => {
    document.body.innerHTML = '<div></div>';
    mountProofTower(document.body, 'en');
    expect(document.body.innerHTML).toBe('<div></div>');
  });

  it('缺失可选战场节点与楼层标记时安全降级，仍能通关并忽略失效控件', () => {
    document.body.innerHTML = renderProofTower('zh');
    const host = document.body.querySelector<HTMLElement>('[data-role="proof-tower"]')!;
    for (const role of [
      'tower-rank',
      'tower-combo',
      'tower-arena',
      'tower-sfx',
      'tower-undo',
      'tower-spellbook',
      'tower-code',
      'tower-verify-status',
      'tower-lean-host',
    ]) {
      host.querySelector(`[data-role="${role}"]`)?.remove();
    }
    for (const mark of host.querySelectorAll('[data-role="floor-mark"]')) mark.remove();
    host
      .querySelector('[data-role="tower-floors"]')!
      .insertAdjacentHTML('beforeend', '<button data-tower-floor=""></button>');

    mountProofTower(document.body, 'zh');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    expect(new TowerProgressStore().snapshot().cleared).toContain('f1');

    const toggleCode = document.body.querySelector<HTMLButtonElement>(
      '[data-role="tower-toggle-code"]',
    )!;
    toggleCode.click();
    expect(toggleCode.getAttribute('aria-expanded')).toBe('false');

    document.body.querySelector<HTMLButtonElement>('[data-role="tower-reset"]')!.click();
    expect(
      document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f2"]'),
    ).not.toBeNull();
  });

  it('代码区缺少 code 子节点以及通关后缺少战绩子节点时跳过对应写入', () => {
    document.body.innerHTML = renderProofTower('zh');
    document.body.querySelector('[data-role="tower-code"] code')?.remove();
    for (const role of ['tower-victory-title', 'tower-victory-drop', 'tower-next']) {
      document.body.querySelector(`[data-role="${role}"]`)?.remove();
    }
    mountProofTower(document.body, 'zh');
    expect(document.body.querySelector('[data-role="tower-code"]')?.textContent).toBe('');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    expect(document.body.querySelector<HTMLElement>('[data-role="tower-victory"]')?.hidden).toBe(
      false,
    );
  });

  it('音效按钮切换持久化并同步文案与 aria-pressed', () => {
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');
    const sfxBtn = document.body.querySelector<HTMLButtonElement>('[data-role="tower-sfx"]')!;
    const detail = messagesFor('zh').challenges.detail;
    expect(sfxBtn.textContent).toBe(detail.sfxOn);
    sfxBtn.click();
    expect(sfxBtn.textContent).toBe(detail.sfxOff);
    expect(sfxBtn.getAttribute('aria-pressed')).toBe('false');
    sfxBtn.click();
    expect(sfxBtn.textContent).toBe(detail.sfxOn);
    expect(sfxBtn.getAttribute('aria-pressed')).toBe('true');
  });

  it('并发点击认证复用同一加载 Promise，诊断错误时不写入 verified', async () => {
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    const verifyBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="tower-verify-btn"]',
    )!;
    verifyBtn.click();
    verifyBtn.disabled = false;
    verifyBtn.click();
    await vi.waitFor(() => expect(createLeanPanel).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(verifyBtn.disabled).toBe(false));

    const panel = createLeanPanel.mock.results[0]!.value as ReturnType<typeof makePanel>;
    expect(panel.setCode).toHaveBeenCalledWith(expect.stringContaining('theorem tower_f1'), {
      focus: false,
    });
    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      {
        onDiagnostics: (
          diagnostics: Array<{ severity?: number }>,
          verdict?: { ok: boolean },
        ) => void;
      },
    ];
    options.onDiagnostics([{ severity: 1 }], { ok: false });
    expect(new TowerProgressStore().snapshot().verified).not.toContain('f1');
    options.onDiagnostics([], { ok: true });
    expect(new TowerProgressStore().snapshot().verified).toContain('f1');
  });

  it('缺失出牌记录与牌库节点时挂载及切层仍正常刷新', () => {
    document.body.innerHTML = renderProofTower('zh');
    for (const role of ['tower-played', 'tower-deck']) {
      document.body.querySelector(`[data-role="${role}"]`)?.remove();
    }

    mountProofTower(document.body, 'zh');
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f2"]')!.click();

    expect(document.body.querySelector('[data-role="tower-floor-title"]')?.textContent).toBe(
      TOWER_FLOORS[1]!.title.zh,
    );
  });

  it('认证加载失败时显示重试入口，重试后重新唤醒面板', async () => {
    createLeanPanel.mockImplementationOnce(() => {
      throw new Error('chunk failed');
    });
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    const verifyBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="tower-verify-btn"]',
    )!;
    verifyBtn.click();
    await vi.waitFor(() =>
      expect(document.body.querySelector('[data-role="retry-editor"]')).not.toBeNull(),
    );
    await vi.waitFor(() => expect(verifyBtn.disabled).toBe(false));
    document.body.querySelector<HTMLButtonElement>('[data-role="retry-editor"]')!.click();
    await vi.waitFor(() => expect(createLeanPanel).toHaveBeenCalledTimes(2));
  });

  it('认证按钮在缺失验证状态与宿主节点时安全返回，不触发面板创建', async () => {
    document.body.innerHTML = renderProofTower('zh');
    for (const role of ['tower-verify-status', 'tower-lean-host']) {
      document.body.querySelector(`[data-role="${role}"]`)?.remove();
    }
    mountProofTower(document.body, 'zh');
    const verifyBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="tower-verify-btn"]',
    )!;
    verifyBtn.click();
    expect(createLeanPanel).not.toHaveBeenCalled();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    verifyBtn.click();
    await vi.waitFor(() => expect(verifyBtn.disabled).toBe(false));
    expect(createLeanPanel).not.toHaveBeenCalled();
  });

  it('认证回调在缺失验证状态节点时仍写入 verified', async () => {
    document.body.innerHTML = renderProofTower('zh');
    document.body.querySelector('[data-role="tower-verify-status"]')?.remove();
    mountProofTower(document.body, 'zh');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    const verifyBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="tower-verify-btn"]',
    )!;
    verifyBtn.click();
    await vi.waitFor(() => expect(createLeanPanel).toHaveBeenCalledTimes(1));
    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      {
        onDiagnostics: (
          diagnostics: Array<{ severity?: number }>,
          verdict?: { ok: boolean },
        ) => void;
      },
    ];
    options.onDiagnostics([{ severity: 1 }], { ok: false });
    expect(new TowerProgressStore().snapshot().verified).not.toContain('f1');
    options.onDiagnostics([], { ok: true });
    expect(new TowerProgressStore().snapshot().verified).toContain('f1');
  });

  it('战报海报生成失败/成功与剪贴板缺失降级都有可见反馈与下载链接', async () => {
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    const posterBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="tower-poster-btn"]',
    )!;

    posterBtn.click();
    expect(
      document.body.querySelector<HTMLElement>('[data-role="tower-poster-wrap"]')?.hidden,
    ).toBe(true);

    // 已认证层的海报会带上认证印章文案（覆盖 ternaries 真分支）
    new TowerProgressStore().markVerified('f1');
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f1"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    renderVictoryPosterDataUrl.mockReturnValue('data:image/png;base64,AAA');
    posterBtn.click();
    expect(
      document.body.querySelector<HTMLImageElement>('[data-role="tower-poster-img"]')?.src,
    ).toContain('data:image/png');
    expect(
      document.body.querySelector<HTMLElement>('[data-role="tower-poster-wrap"]')?.hidden,
    ).toBe(false);
    const dl = document.body.querySelector<HTMLAnchorElement>('[data-role="tower-poster-dl"]')!;
    expect(dl.hidden).toBe(false);
    expect(dl.download).toBe('lean-tower-f1.png');

    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-copy-text"]')!.click();
    await vi.waitFor(() =>
      expect(document.body.querySelector('[data-role="tower-copy-status"]')?.textContent).toBe(
        messagesFor('zh').challenges.tower.copyTextFailed,
      ),
    );
  });

  it('缺失海报与复制状态节点时跳过对应 DOM 更新', async () => {
    document.body.innerHTML = renderProofTower('zh');
    for (const role of [
      'tower-poster-wrap',
      'tower-poster-img',
      'tower-poster-dl',
      'tower-copy-status',
    ]) {
      document.body.querySelector(`[data-role="${role}"]`)?.remove();
    }
    mountProofTower(document.body, 'zh');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    renderVictoryPosterDataUrl.mockReturnValue('data:image/png;base64,AAA');
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-poster-btn"]')!.click();

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-copy-text"]')!.click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce());

    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-copy-text"]')!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  it('修复实机 UX 缺陷：内联 SVG 撤销/重开图标、护盾徽章、44px 触控高度与水平溢出防护', () => {
    for (const locale of ['zh', 'en'] as const) {
      document.body.innerHTML = renderProofTower(locale);
      const root = document.body.querySelector<HTMLElement>('[data-role="proof-tower"]')!;
      expect(root.classList.contains('overflow-x-hidden')).toBe(true);
      expect(root.classList.contains('min-w-0')).toBe(true);

      const goal = root.querySelector<HTMLElement>('[data-role="tower-goal"]')!;
      expect(goal.classList.contains('min-w-0')).toBe(true);
      expect(goal.classList.contains('break-words')).toBe(true);

      const floorBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-tower-floor]'));
      expect(floorBtns).toHaveLength(TOWER_FLOORS.length);
      for (const btn of floorBtns) {
        expect(btn.classList.contains('min-h-11')).toBe(true);
        expect(btn.classList.contains('min-h-9')).toBe(false);
      }

      const undoBtn = root.querySelector<HTMLButtonElement>('[data-role="tower-undo"]')!;
      const resetBtn = root.querySelector<HTMLButtonElement>('[data-role="tower-reset"]')!;
      for (const btn of [undoBtn, resetBtn]) {
        expect(btn.classList.contains('min-h-11')).toBe(true);
        expect(btn.classList.contains('min-h-9')).toBe(false);
        expect(btn.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
        expect(btn.textContent).not.toMatch(/[↩↺]/);
      }

      const shieldBadge = root.querySelector<HTMLElement>('[data-role="tower-shield-badge"]')!;
      expect(shieldBadge.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
      expect(shieldBadge.textContent?.trim()).toBe(locale === 'zh' ? '护盾 1' : 'Shields 1');
    }

    // 挂载后验证护盾徽章随子目标拆分与通关实时更新
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');
    const shieldBadge = document.body.querySelector<HTMLElement>(
      '[data-role="tower-shield-badge"]',
    )!;
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f5"]')!.click();
    expect(shieldBadge.textContent?.trim()).toBe('护盾 1');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="constructor"]')!.click();
    expect(shieldBadge.textContent?.trim()).toBe('护盾 2');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="exact_hq"]')!.click();
    expect(shieldBadge.textContent?.trim()).toBe('护盾 1');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="exact_hp"]')!.click();
    expect(shieldBadge.textContent?.trim()).toBe('护盾 0');

    const goal = document.body.querySelector<HTMLElement>('[data-role="tower-goal"]')!;
    expect(goal.classList.contains('min-w-0')).toBe(true);
    expect(goal.classList.contains('break-words')).toBe(true);
  });

  it('切换楼层后旧楼层的陈旧 onDiagnostics([]) 不会误标记新旧楼层为 verified', async () => {
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');

    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    const verifyBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="tower-verify-btn"]',
    )!;
    verifyBtn.click();
    await vi.waitFor(() => expect(createLeanPanel).toHaveBeenCalledTimes(1));

    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      { onDiagnostics: (diagnostics: Array<{ severity?: number }>) => void },
    ];

    // 切换到 2F 后，1F 的陈旧空诊断回调触发时不得标记任何楼层为 verified
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f2"]')!.click();
    options.onDiagnostics([]);
    expect(new TowerProgressStore().snapshot().verified).toEqual([]);
  });

  it('点击验证后在 lean-panel 异步加载完成前切层，不会以空代码启动面板并清理宿主壳子', async () => {
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');

    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    const verifyBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="tower-verify-btn"]',
    )!;
    const host = document.body.querySelector<HTMLElement>('[data-role="tower-lean-host"]')!;

    verifyBtn.click();
    // 同步切层：此时 dynamic import('../components/lean-panel') 仍处于微任务在途
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f2"]')!.click();

    await vi.waitFor(() => expect(verifyBtn.disabled).toBe(false));
    expect(createLeanPanel).not.toHaveBeenCalled();
    expect(host.hidden).toBe(true);
    expect(host.innerHTML).toBe('');
  });

  it('R2-6: 真实 Lean 编译进行中绝不闪现 verifyErrorStatus，仅在失败落定后提示错误', async () => {
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');
    const tw = messagesFor('zh').challenges.tower;

    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-verify-btn"]')!.click();
    await vi.waitFor(() => expect(createLeanPanel).toHaveBeenCalledTimes(1));

    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      {
        onDiagnostics: (
          diagnostics: Array<{ severity?: number }>,
          verdict?: { ok: boolean } | null,
          meta?: { isProcessing: boolean },
        ) => void;
      },
    ];
    const statusEl = document.body.querySelector<HTMLElement>('[data-role="tower-verify-status"]')!;
    expect(statusEl.textContent).toBe(tw.verifyingStatus);

    // 编译中：即使带有错误诊断或 null 裁决，也不得闪现 verifyErrorStatus
    options.onDiagnostics([{ severity: 1 }], null, { isProcessing: true });
    expect(statusEl.textContent).toBe(tw.verifyingStatus);

    // 编译结束且带错误诊断：应显示 verifyErrorStatus
    options.onDiagnostics([{ severity: 1 }], null, { isProcessing: false });
    expect(statusEl.textContent).toBe(tw.verifyErrorStatus);

    // 重新发起验证，收到 oracleVerdict.ok === false 时同样显示错误
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-verify-btn"]')!.click();
    expect(statusEl.textContent).toBe(tw.verifyingStatus);
    options.onDiagnostics([], { ok: false }, { isProcessing: false });
    expect(statusEl.textContent).toBe(tw.verifyErrorStatus);
  });

  it('R2-7: 切层保留 HP、pageshow 保留 HP/遗物、HP 归零显示失败横幅与重试按钮、通关冻结计时', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-26T00:00:00Z'));
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');

    const hpEl = document.body.querySelector<HTMLElement>('[data-role="tower-hp"]')!;
    const defeatEl = document.body.querySelector<HTMLElement>('[data-role="tower-defeat"]')!;
    expect(hpEl.textContent).toContain('3/3');
    expect(defeatEl.hidden).toBe(true);

    // 2F 出错扣 1 HP -> 切到 1F 应保留 2/3 HP（不静默回血）
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f2"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    expect(hpEl.textContent).toContain('2/3');

    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f1"]')!.click();
    expect(hpEl.textContent).toContain('2/3');

    // pageshow 在未出牌状态也应保留 HP
    window.dispatchEvent(new Event('pageshow'));
    expect(hpEl.textContent).toContain('2/3');

    // 在 1F 推进 5 秒后通关，再推进 60 秒复制战报，耗时应锁定为 00:05
    await vi.advanceTimersByTimeAsync(5_000);
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    await vi.advanceTimersByTimeAsync(60_000);
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-copy-text"]')!.click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0]?.[0]).toContain('00:05');

    // 回到 2F 连续失误至 0 HP -> 显示失败横幅，点击重试恢复 3/3 HP
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f2"]')!.click();
    expect(hpEl.textContent).toContain('2/3');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    expect(hpEl.textContent).toContain('0/3');
    expect(defeatEl.hidden).toBe(false);

    document.body.querySelector<HTMLButtonElement>('[data-role="tower-retry"]')!.click();
    expect(defeatEl.hidden).toBe(true);
    expect(hpEl.textContent).toContain('3/3');

    vi.useRealTimers();
  });

  it('R2-11: 悬停/聚焦战术牌展示只读虚影预览并在移开/失焦/出牌后清空', () => {
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');
    const tw = messagesFor('zh').challenges.tower;

    const previewEl = document.body.querySelector<HTMLElement>('[data-role="tower-goal-preview"]')!;
    const goalEl = document.body.querySelector<HTMLElement>('[data-role="tower-goal"]')!;
    const hpEl = document.body.querySelector<HTMLElement>('[data-role="tower-hp"]')!;

    // 1F 悬停 rfl 应预览击破 Boss，但不改变真实状态
    const rflBtn = document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!;
    rflBtn.dispatchEvent(new Event('mouseenter'));
    expect(previewEl.hidden).toBe(false);
    expect(previewEl.textContent).toContain(tw.ghostPreviewCleared);
    expect(goalEl.textContent).toContain('2 + 2 = 4');
    expect(hpEl.textContent).toContain('3/3');

    rflBtn.dispatchEvent(new Event('mouseleave'));
    expect(previewEl.hidden).toBe(true);

    // 2F 键盘 focus 预览下一步目标，blur 后清空
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f2"]')!.click();
    const hxBtn = document.body.querySelector<HTMLButtonElement>('[data-tower-card="rw_hx"]')!;
    hxBtn.dispatchEvent(new Event('focus'));
    expect(previewEl.hidden).toBe(false);
    expect(previewEl.textContent).toContain('3 + y = 5');
    expect(goalEl.textContent).toContain('x + y = 5');

    hxBtn.dispatchEvent(new Event('blur'));
    expect(previewEl.hidden).toBe(true);

    // 点击出牌后预览应清空
    hxBtn.dispatchEvent(new Event('pointerenter'));
    expect(previewEl.hidden).toBe(false);
    hxBtn.click();
    expect(previewEl.hidden).toBe(true);
  });

  it('#515: 触控设备两段式点击预览（首次选中预览、切换无损、二次确认出牌）且预留最小高度', () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('coarse') || query.includes('hover: none'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      document.body.innerHTML = renderProofTower('zh');
      mountProofTower(document.body, 'zh');
      const tw = messagesFor('zh').challenges.tower;

      const previewEl = document.body.querySelector<HTMLElement>(
        '[data-role="tower-goal-preview"]',
      )!;
      expect(previewEl.classList.contains('min-h-[2.25rem]')).toBe(true);
      expect(previewEl.parentElement?.classList.contains('min-h-[2.25rem]')).toBe(true);

      const introBtn = document.body.querySelector<HTMLButtonElement>(
        '[data-tower-card="intro_hp"]',
      )!;
      const rflBtn = document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!;
      const goalEl = document.body.querySelector<HTMLElement>('[data-role="tower-goal"]')!;
      const hpEl = document.body.querySelector<HTMLElement>('[data-role="tower-hp"]')!;

      // 首次轻点错误牌：只选中预览，不扣血、不出牌
      introBtn.click();
      expect(introBtn.getAttribute('aria-pressed')).toBe('true');
      expect(previewEl.hidden).toBe(false);
      expect(previewEl.textContent).toContain('再点一次出牌');
      expect(hpEl.textContent).toContain('3/3');
      expect(goalEl.textContent).toContain('2 + 2 = 4');

      // 轻点另一张牌：无损切换预览到 rfl
      rflBtn.click();
      expect(introBtn.getAttribute('aria-pressed')).toBe('false');
      expect(rflBtn.getAttribute('aria-pressed')).toBe('true');
      expect(previewEl.hidden).toBe(false);
      expect(previewEl.textContent).toContain(tw.ghostPreviewCleared);
      expect(document.body.querySelector<HTMLElement>('[data-role="tower-victory"]')?.hidden).toBe(
        true,
      );

      // 再次轻点同一张牌：确认出牌并通关
      rflBtn.click();
      expect(previewEl.hidden).toBe(true);
      expect(document.body.querySelector<HTMLElement>('[data-role="tower-victory"]')?.hidden).toBe(
        false,
      );
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('#515: HUD 去重、HP 跨层保留提示、SSR 恢复提示与中英文文案本地化', () => {
    // 预置已通关 1F，挂载后应恢复至 2F 并展示恢复提示
    const store = new TowerProgressStore();
    store.markCleared('f1', 1);
    store.markVerified('f1');

    const ssrHtml = renderProofTower('zh');
    expect(ssrHtml).toContain('data-tower-hydrated="false"');
    expect(ssrHtml).not.toContain('Integrity HP');
    expect(ssrHtml).not.toContain('完整性生命值');

    document.body.innerHTML = ssrHtml;
    const host = document.body.querySelector<HTMLElement>('[data-role="proof-tower"]')!;
    const arena = document.body.querySelector<HTMLElement>('[data-role="tower-arena"]')!;
    const shieldBadge = document.body.querySelector<HTMLElement>(
      '[data-role="tower-shield-badge"]',
    )!;
    // 护盾徽章已移出顶部栏，统一收归竞技场 Boss 区域内
    expect(arena.contains(shieldBadge)).toBe(true);

    mountProofTower(document.body, 'zh');
    expect(host.dataset.towerHydrated).toBe('true');
    const resumeNote = document.body.querySelector<HTMLElement>('[data-role="tower-resume-note"]')!;
    expect(resumeNote.hidden).toBe(false);
    expect(resumeNote.textContent).toContain('2F');

    // 顶部 HP/AP aria-label 与 title 本地化
    const hpEl = document.body.querySelector<HTMLElement>('[data-role="tower-hp"]')!;
    const apEl = document.body.querySelector<HTMLElement>('[data-role="tower-ap"]')!;
    expect(hpEl.getAttribute('aria-label')).toBe('生命值（跨楼层保留，重开或重试后恢复）');
    expect(apEl.getAttribute('aria-label')).toBe('行动点');
    expect(apEl.title).toContain('AP');

    // 已认证楼层角标在中文下不再硬编码英文 "✓ Lean"
    expect(
      document.body.querySelector('[data-tower-floor="f1"] [data-role="floor-mark"]')?.textContent,
    ).toBe('✓ 已验算');

    // 2F 出错扣血后显示跨层保留 cue，且切层后 resumeNote 消失
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    expect(hpEl.textContent).toContain('2/3');
    expect(hpEl.textContent).toContain('跨层');
    expect(resumeNote.hidden).toBe(true);

    // 2F 通关后 goalEl 显示本地化 Q.E.D. 文案并保留 Q.E.D.
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rw_hx"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rw_hy"]')!.click();
    expect(document.body.querySelector('[data-role="tower-goal"]')?.textContent).toBe(
      '✓ Q.E.D.（无剩余目标）',
    );

    // 英文版同样完整本地化
    document.body.innerHTML = renderProofTower('en');
    mountProofTower(document.body, 'en');
    expect(
      document.body.querySelector('[data-role="tower-hp"]')?.getAttribute('aria-label'),
    ).toContain('HP (carries over');
    expect(
      document.body.querySelector('[data-tower-floor="f1"] [data-role="floor-mark"]')?.textContent,
    ).toBe('✓ Lean');
  });
});
