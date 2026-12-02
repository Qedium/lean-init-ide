import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TOWER_FLOORS, TowerProgressStore } from '../proof-tower';
import { messagesFor } from '../i18n';

const { createLeanPanel } = vi.hoisted(() => ({ createLeanPanel: vi.fn() }));
vi.mock('../components/lean-panel', () => ({ createLeanPanel }));

const { renderVictoryPosterDataUrl } = vi.hoisted(() => ({
  renderVictoryPosterDataUrl: vi.fn((): string | null => 'data:image/png;base64,dG93ZXI='),
}));
vi.mock('../challenge-poster', () => ({ renderVictoryPosterDataUrl }));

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
    renderVictoryPosterDataUrl.mockReturnValue('data:image/png;base64,dG93ZXI=');
  });

  it('SSG 静态渲染包含 12 层楼按钮与极简战场，英文版不含任何中文字符', () => {
    for (const locale of ['zh', 'en'] as const) {
      const html = renderProofTower(locale);
      expect(html).toContain('data-role="proof-tower"');
      for (const floor of TOWER_FLOORS) {
        expect(html).toContain(`data-tower-floor="${floor.id}"`);
      }
      expect(html).toContain('data-role="tower-goal"');
      expect(html).toContain('data-role="tower-verify-btn"');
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
        autoStart: boolean;
        startImmediately: boolean;
        onDiagnostics: (d: Array<{ severity?: number }>) => void;
      },
    ];
    expect(options.variant).toBe('compact');
    expect(options.autoStart).toBe(false);
    expect(options.startImmediately).toBe(true);
    expect(options.code).toContain('theorem tower_f1');

    options.onDiagnostics([]);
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

  it('12 层扩建覆盖存在量词、反证、结构归纳、列表归并、可判定性与塔顶 Boss', () => {
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');

    const clickCard = (id: string) =>
      document.body.querySelector<HTMLButtonElement>(`[data-tower-card="${id}"]`)!.click();
    const clearFloor = (floorId: string, cards: string[]) => {
      document.body.querySelector<HTMLButtonElement>(`[data-tower-floor="${floorId}"]`)!.click();
      for (const card of cards) clickCard(card);
      expect(
        document.body.querySelector<HTMLElement>('[data-role="tower-victory"]')?.hidden,
        floorId,
      ).toBe(false);
    };

    clearFloor('f7', ['refine_three', 'rfl']);
    clearFloor('f8', ['intro_hp', 'intro_hnp', 'exact_hnp_hp']);
    clearFloor('f9', ['induction_t', 'rfl_leaf', 'simp_node']);
    clearFloor('f10', ['induction_xs', 'simp_nil', 'simp_cons']);
    clearFloor('f11', ['by_cases_p', 'or_inl_h', 'or_inr_h']);
    clearFloor('f12', ['omega_boss']);

    // 结构归纳关卡生成真实 bullet 代码，且最后一层是塔顶总 Boss（无下一层按钮）。
    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f9"]')!.click();
    clickCard('induction_t');
    clickCard('rfl_leaf');
    clickCard('simp_node');
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-toggle-code"]')!.click();
    expect(document.body.querySelector('[data-role="tower-code"]')?.textContent).toContain(
      '| leaf => rfl',
    );
  });

  it('音效开关、重置、通关海报与全通塔顶都能交互且不抛错', () => {
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');

    const sfx = document.body.querySelector<HTMLButtonElement>('[data-role="tower-sfx"]')!;
    const sfxOff = messagesFor('zh').challenges.detail.sfxOff;
    const sfxOn = messagesFor('zh').challenges.detail.sfxOn;
    sfx.click();
    expect(sfx.textContent).toBe(sfxOff);
    sfx.click();
    expect(sfx.textContent).toBe(sfxOn);

    document.body.querySelector<HTMLButtonElement>('[data-tower-floor="f12"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="omega_boss"]')!.click();
    expect(document.body.querySelector('[data-role="tower-victory-title"]')?.textContent).toBe(
      messagesFor('zh').challenges.tower.allClearedTitle,
    );
    expect(document.body.querySelector<HTMLElement>('[data-role="tower-next"]')?.hidden).toBe(true);

    document.body.querySelector<HTMLButtonElement>('[data-role="tower-poster-btn"]')!.click();
    expect(renderVictoryPosterDataUrl).toHaveBeenCalledOnce();
    expect(
      document.body.querySelector<HTMLImageElement>('[data-role="tower-poster-img"]')?.src,
    ).toContain('data:image/png');
    expect(
      document.body.querySelector<HTMLAnchorElement>('[data-role="tower-poster-dl"]')?.hidden,
    ).toBe(false);

    document.body.querySelector<HTMLButtonElement>('[data-role="tower-reset"]')!.click();
    expect(document.body.querySelector('[data-role="tower-played"]')?.textContent).toBe('—');
    expect(
      document.body.querySelector<HTMLButtonElement>('[data-role="tower-undo"]')?.disabled,
    ).toBe(true);
  });

  it('极简 DOM（缺少可选节点）下仍可安全挂载、出牌、认证与复制', async () => {
    document.body.innerHTML = '<section data-role="proof-tower"></section>';
    mountProofTower(document.body, 'zh');

    document.body.innerHTML = `
      <section data-role="proof-tower">
        <button data-tower-floor=""></button>
        <div data-role="tower-deck"></div>
        <button data-role="tower-undo"></button>
        <button data-role="tower-reset"></button>
        <button data-role="tower-toggle-code"></button>
        <button data-role="tower-verify-btn"></button>
        <button data-role="tower-copy-text"></button>
        <button data-role="tower-next"></button>
        <button data-role="tower-poster-btn"></button>
        <div data-role="tower-lean-host"></div>
      </section>`;
    mountProofTower(document.body, 'zh');

    document.body.querySelector<HTMLButtonElement>('[data-role="tower-toggle-code"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-verify-btn"]')!.click();

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-copy-text"]')!.click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-copy-text"]')!.click();

    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-poster-btn"]')!.click();
    renderVictoryPosterDataUrl.mockReturnValueOnce(null);
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-poster-btn"]')!.click();

    document.body.querySelector<HTMLButtonElement>('[data-role="tower-verify-btn"]')!.click();
    await vi.waitFor(() => expect(createLeanPanel).toHaveBeenCalledOnce());
    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      { onDiagnostics: (diagnostics: Array<{ severity?: number }>) => void },
    ];
    options.onDiagnostics([]);
    expect(new TowerProgressStore().snapshot().verified).toContain('f1');
    options.onDiagnostics([{ severity: 1 }]);

    document.body.querySelector<HTMLButtonElement>('[data-role="tower-reset"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-undo"]')!.click();

    const store = new TowerProgressStore();
    for (const floor of TOWER_FLOORS) store.markCleared(floor.id, floor.parSteps);
    document.body.innerHTML = `
      <section data-role="proof-tower">
        <button data-tower-floor="f12"></button>
        <button data-role="tower-next"></button>
      </section>`;
    mountProofTower(document.body, 'zh');
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-next"]')!.click();
  });

  it('复制战报失败与 Lean 面板加载失败都可恢复', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    document.body.innerHTML = renderProofTower('zh');
    mountProofTower(document.body, 'zh');
    document.body.querySelector<HTMLButtonElement>('[data-tower-card="rfl"]')!.click();
    document.body.querySelector<HTMLButtonElement>('[data-role="tower-copy-text"]')!.click();
    await vi.waitFor(() =>
      expect(document.body.querySelector('[data-role="tower-copy-status"]')?.textContent).toBe(
        messagesFor('zh').challenges.tower.copyTextFailed,
      ),
    );

    createLeanPanel.mockImplementationOnce(() => {
      throw new Error('chunk error');
    });
    document.querySelector<HTMLButtonElement>('[data-role="tower-verify-btn"]')!.click();
    const retry = await vi.waitFor(() => {
      const button = document.querySelector<HTMLButtonElement>('[data-role="retry-editor"]');
      expect(button).not.toBeNull();
      return button!;
    });
    retry.click();
    await vi.waitFor(() => expect(createLeanPanel).toHaveBeenCalledTimes(2));
  });
});
