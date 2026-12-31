import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createLayoutController } from './layout-controller';

const buildHost = () => {
  const host = document.createElement('div');
  host.innerHTML = `
    <div data-role="workspace" style="padding-left:0;padding-right:0">
      <div data-role="editor-wrap"></div>
      <div data-role="resize"></div>
      <div data-role="split"></div>
      <aside data-role="aside"></aside>
    </div>
    <input type="checkbox" data-panel-toggle="goal" />
    <section data-panel="goal"></section>
    <input type="checkbox" data-panel-toggle="log" />
    <section data-panel="log"></section>
    <details data-role="libraries">
      <summary>Libs</summary>
      <div data-role="menu-popover"></div>
    </details>
    <details data-role="panels">
      <summary>Panels</summary>
      <div data-role="menu-popover"></div>
    </details>
  `;
  return host;
};

describe('createLayoutController', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('恢复布局与面板开关状态，并持久化面板显隐切换', () => {
    localStorage.setItem(
      'lean-panel:layout',
      JSON.stringify({ editorRatio: 0.6, panelWidth: 380 }),
    );
    localStorage.setItem('lean-panel:panels', JSON.stringify({ log: true }));

    const host = buildHost();
    const matchListeners: Array<() => void> = [];
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: (_: string, cb: () => void) => matchListeners.push(cb),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList);

    const workspace = host.querySelector<HTMLElement>('[data-role="workspace"]')!;
    Object.defineProperty(workspace, 'clientWidth', { value: 1200, configurable: true });

    const controller = createLayoutController(host, 'compact');
    expect(host.querySelector<HTMLElement>('[data-role="editor-wrap"]')!.style.flex).toContain(
      '60%',
    );
    expect(workspace.style.gridTemplateColumns).toContain('380px');

    const logToggle = host.querySelector<HTMLInputElement>('[data-panel-toggle="log"]')!;
    const logPanel = host.querySelector<HTMLElement>('[data-panel="log"]')!;
    expect(logToggle.checked).toBe(true);
    expect(logPanel.hidden).toBe(false);

    logToggle.checked = false;
    logToggle.dispatchEvent(new Event('change'));
    expect(logPanel.hidden).toBe(true);
    expect(JSON.parse(localStorage.getItem('lean-panel:panels')!)).toMatchObject({ log: false });

    controller.dispose();
  });

  it('互斥控制 <details> 菜单、支持同步点击与 Escape/外部点击收起', () => {
    const host = buildHost();
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    const libs = host.querySelector<HTMLDetailsElement>('details[data-role="libraries"]')!;
    const panels = host.querySelector<HTMLDetailsElement>('details[data-role="panels"]')!;
    const popover = libs.querySelector<HTMLElement>('[data-role="menu-popover"]')!;
    vi.spyOn(popover, 'getBoundingClientRect').mockReturnValue({
      left: -20,
      right: 300,
      top: 0,
      bottom: 100,
      width: 320,
      height: 100,
      x: -20,
      y: 0,
      toJSON: () => ({}),
    });

    const controller = createLayoutController(host, 'full');
    libs.querySelector('summary')!.click();
    expect(libs.open).toBe(true);
    expect(popover.style.transform).toContain('translateX(');

    panels.querySelector('summary')!.click();
    expect(panels.open).toBe(true);
    expect(libs.open).toBe(false);

    const focusSpy = vi.spyOn(panels.querySelector('summary')!, 'focus');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(panels.open).toBe(false);
    expect(focusSpy).toHaveBeenCalledOnce();

    libs.querySelector('summary')!.click();
    expect(libs.open).toBe(true);
    document.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(libs.open).toBe(false);

    controller.dispose();
  });

  it('支持拖拽高度与宽度并在存储损坏时安全回退', () => {
    localStorage.setItem('lean-panel:layout', '{broken');
    const host = buildHost();
    const wrap = host.querySelector<HTMLElement>('[data-role="editor-wrap"]')!;
    Object.defineProperty(wrap.parentElement!, 'clientHeight', { value: 500, configurable: true });
    const workspace = host.querySelector<HTMLElement>('[data-role="workspace"]')!;
    Object.defineProperty(workspace, 'clientWidth', { value: 1200, configurable: true });
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList);

    const controller = createLayoutController(host, 'compact');
    expect(wrap.style.flex).toContain('45%');

    const resize = host.querySelector<HTMLElement>('[data-role="resize"]')!;
    const down = new Event('pointerdown', { cancelable: true }) as PointerEvent;
    Object.defineProperty(down, 'clientY', { value: 100 });
    resize.dispatchEvent(down);
    const move = new Event('pointermove') as PointerEvent;
    Object.defineProperty(move, 'clientY', { value: 200 });
    window.dispatchEvent(move);
    window.dispatchEvent(new Event('pointerup'));
    expect(wrap.style.flex).toContain('65%');

    const split = host.querySelector<HTMLElement>('[data-role="split"]')!;
    const aside = host.querySelector<HTMLElement>('[data-role="aside"]')!;
    vi.spyOn(aside, 'getBoundingClientRect').mockReturnValue({
      width: 340,
      height: 500,
      top: 0,
      left: 0,
      right: 340,
      bottom: 500,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const sDown = new Event('pointerdown', { cancelable: true }) as PointerEvent;
    Object.defineProperty(sDown, 'clientX', { value: 500 });
    split.dispatchEvent(sDown);
    const sMove = new Event('pointermove') as PointerEvent;
    Object.defineProperty(sMove, 'clientX', { value: 440 });
    window.dispatchEvent(sMove);
    window.dispatchEvent(new Event('pointerup'));
    expect(workspace.style.gridTemplateColumns).toContain('400px');

    controller.dispose();
  });

  it('在 pointercancel、blur 或 dispose 时终止拖拽并释放指针捕获', () => {
    const host = buildHost();
    const wrap = host.querySelector<HTMLElement>('[data-role="editor-wrap"]')!;
    Object.defineProperty(wrap.parentElement!, 'clientHeight', { value: 500, configurable: true });
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList);

    const controller = createLayoutController(host, 'compact');
    const resize = host.querySelector<HTMLElement>('[data-role="resize"]')!;
    const setPointerCapture = vi.fn();
    const releasePointerCapture = vi.fn();
    const hasPointerCapture = vi.fn(() => true);
    Object.assign(resize, { setPointerCapture, releasePointerCapture, hasPointerCapture });

    // pointercancel 结束拖拽并释放捕获，后续 pointermove 不再改变尺寸。
    const makeDown = () => {
      const ev = new Event('pointerdown', { cancelable: true }) as PointerEvent;
      Object.defineProperty(ev, 'clientY', { value: 100 });
      Object.defineProperty(ev, 'pointerId', { value: 7 });
      return ev;
    };
    const makeMove = (clientY: number) => {
      const ev = new Event('pointermove') as PointerEvent;
      Object.defineProperty(ev, 'clientY', { value: clientY });
      return ev;
    };

    resize.dispatchEvent(makeDown());
    expect(setPointerCapture).toHaveBeenCalledWith(7);
    window.dispatchEvent(new Event('pointercancel'));
    expect(releasePointerCapture).toHaveBeenCalledWith(7);

    const afterCancelFlex = wrap.style.flex;
    window.dispatchEvent(makeMove(300));
    expect(wrap.style.flex).toBe(afterCancelFlex);

    // blur 同样能安全终止拖拽。
    resize.dispatchEvent(makeDown());
    window.dispatchEvent(new Event('blur'));
    expect(releasePointerCapture).toHaveBeenCalledTimes(2);
    window.dispatchEvent(makeMove(350));
    expect(wrap.style.flex).toBe(afterCancelFlex);

    // 拖拽进行中调用 dispose 也要清理全局监听与指针捕获。
    resize.dispatchEvent(makeDown());
    controller.dispose();
    expect(releasePointerCapture).toHaveBeenCalledTimes(3);
    window.dispatchEvent(makeMove(400));
    expect(wrap.style.flex).toBe(afterCancelFlex);
  });

  it('损坏/越界存储值回退默认布局，缺节点与缺少 matchMedia 时安全降级', () => {
    localStorage.setItem(
      'lean-panel:layout',
      JSON.stringify({ editorRatio: 0.1, panelWidth: 250 }),
    );
    localStorage.setItem('lean-panel:panels', 'null');
    const host = buildHost();
    const missingToggle = document.createElement('input');
    missingToggle.type = 'checkbox';
    missingToggle.dataset.panelToggle = 'missing';
    host.append(missingToggle);
    const noSummaryDetails = document.createElement('details');
    noSummaryDetails.dataset.role = 'panels';
    host.append(noSummaryDetails);

    const media = vi.spyOn(window, 'matchMedia').mockReturnValue(undefined as never);
    try {
      const controller = createLayoutController(host, 'compact');
      expect(host.querySelector<HTMLElement>('[data-role="editor-wrap"]')!.style.flex).toContain(
        '45%',
      );
      expect(
        host.querySelector<HTMLElement>('[data-role="workspace"]')!.style.gridTemplateColumns,
      ).toBe('');
      missingToggle.checked = true;
      expect(() => missingToggle.dispatchEvent(new Event('change'))).not.toThrow();
      controller.dispose();
    } finally {
      media.mockRestore();
    }

    // panels 为非数组对象但字段非法 / matchMedia 返回 matches=false 时清空内联列宽
    localStorage.setItem(
      'lean-panel:layout',
      JSON.stringify({ editorRatio: 0.6, panelWidth: 380 }),
    );
    localStorage.setItem('lean-panel:panels', '[]');
    const host2 = buildHost();
    const workspace2 = host2.querySelector<HTMLElement>('[data-role="workspace"]')!;
    Object.defineProperty(workspace2, 'clientWidth', { value: 1200, configurable: true });
    const mediaFalse = vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList);
    try {
      const controller = createLayoutController(host2, 'compact');
      expect(workspace2.style.gridTemplateColumns).toBe('');
      controller.dispose();
    } finally {
      mediaFalse.mockRestore();
    }

    // Storage 读写抛错时回退默认值且不阻断交互
    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    try {
      const host3 = buildHost();
      const controller = createLayoutController(host3, 'full');
      const toggle = host3.querySelector<HTMLInputElement>('[data-panel-toggle="goal"]')!;
      toggle.checked = false;
      expect(() => toggle.dispatchEvent(new Event('change'))).not.toThrow();
      controller.dispose();
    } finally {
      getSpy.mockRestore();
      setSpy.mockRestore();
    }
  });

  it('菜单互斥保留 except、窗口缩放仅裁剪打开菜单，缺 popover/关闭态与 Escape 无菜单安全返回', () => {
    const host = buildHost();
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    const libs = host.querySelector<HTMLDetailsElement>('details[data-role="libraries"]')!;
    const panels = host.querySelector<HTMLDetailsElement>('details[data-role="panels"]')!;
    const popover = libs.querySelector<HTMLElement>('[data-role="menu-popover"]')!;
    vi.spyOn(popover, 'getBoundingClientRect').mockReturnValue({
      left: 10,
      right: 320,
      top: 0,
      bottom: 100,
      width: 310,
      height: 100,
      x: 10,
      y: 0,
      toJSON: () => ({}),
    });
    const extra = document.createElement('details');
    extra.dataset.role = 'runtime-arch';
    host.append(extra);

    const controller = createLayoutController(host, 'full');
    // Escape 时没有展开菜单直接返回
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

    libs.open = true;
    panels.open = true;
    controller.closeMenus(libs);
    expect(libs.open).toBe(true);
    expect(panels.open).toBe(false);

    // 点击打开菜单内部不收起；点击外部收起
    libs.open = true;
    libs.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(libs.open).toBe(true);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(libs.open).toBe(false);

    // popover 在视口内不设 transform；关闭态 toggle 清空 transform 后返回
    popover.style.transform = 'translateX(5px)';
    libs.dispatchEvent(new Event('toggle'));
    expect(popover.style.transform).toBe('');

    // 缺少 popover 的菜单 resize 不抛错
    panels.open = true;
    window.dispatchEvent(new Event('resize'));

    // 缺失 summary 的 details 在 toggle/close 时不抛错
    noSummaryDetailsIfAny(host);
    controller.dispose();
  });

  it('分割条支持方向键 / Home / End 调节并同步 aria-valuenow 与持久化', () => {
    localStorage.setItem(
      'lean-panel:layout',
      JSON.stringify({ editorRatio: 0.45, panelWidth: 380 }),
    );
    const host = buildHost();
    const wrap = host.querySelector<HTMLElement>('[data-role="editor-wrap"]')!;
    const workspace = host.querySelector<HTMLElement>('[data-role="workspace"]')!;
    Object.defineProperty(workspace, 'clientWidth', { value: 1200, configurable: true });
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList);

    const controller = createLayoutController(host, 'compact');
    const resize = host.querySelector<HTMLElement>('[data-role="resize"]')!;
    expect(resize.getAttribute('aria-valuenow')).toBe('45');

    resize.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
    expect(wrap.style.flex).toContain('50%');
    expect(resize.getAttribute('aria-valuenow')).toBe('50');
    expect(JSON.parse(localStorage.getItem('lean-panel:layout')!)).toMatchObject({
      editorRatio: 0.5,
    });

    resize.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true, cancelable: true }),
    );
    expect(wrap.style.flex).toContain('40%');
    resize.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', cancelable: true }));
    expect(wrap.style.flex).toContain('20%');
    resize.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', cancelable: true }));
    expect(wrap.style.flex).toContain('70%');
    const unchanged = wrap.style.flex;
    resize.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(wrap.style.flex).toBe(unchanged);

    const split = host.querySelector<HTMLElement>('[data-role="split"]')!;
    expect(split.getAttribute('aria-valuenow')).toBe('380');
    expect(split.getAttribute('aria-valuemax')).toBe('842');
    split.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }));
    expect(workspace.style.gridTemplateColumns).toContain('396px');
    expect(split.getAttribute('aria-valuenow')).toBe('396');
    split.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, cancelable: true }),
    );
    expect(workspace.style.gridTemplateColumns).toContain('364px');
    split.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', cancelable: true }));
    expect(workspace.style.gridTemplateColumns).toContain('300px');
    split.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', cancelable: true }));
    expect(workspace.style.gridTemplateColumns).toContain('842px');
    expect(JSON.parse(localStorage.getItem('lean-panel:layout')!)).toMatchObject({
      panelWidth: 842,
    });
    const beforeIgnored = workspace.style.gridTemplateColumns;
    split.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(workspace.style.gridTemplateColumns).toBe(beforeIgnored);

    controller.dispose();
  });

  it('诊断或 Goal 更新时防抖播报到 sr-only aria-live 区域', async () => {
    vi.useFakeTimers();
    try {
      const host = buildHost();
      const announcer = document.createElement('div');
      announcer.dataset.role = 'live-announcer';
      const diagnostics = document.createElement('ul');
      diagnostics.dataset.role = 'diagnostics';
      const goal = document.createElement('pre');
      goal.dataset.role = 'goal';
      host.append(announcer, diagnostics, goal);

      const controller = createLayoutController(host, 'full');
      diagnostics.textContent = 'first';
      await Promise.resolve();
      vi.advanceTimersByTime(100);
      diagnostics.textContent = 'second';
      await Promise.resolve();
      vi.advanceTimersByTime(299);
      expect(announcer.textContent).toBe('');
      vi.advanceTimersByTime(1);
      expect(announcer.textContent).toBe('second');

      diagnostics.textContent = '';
      goal.textContent = '⊢ True';
      await Promise.resolve();
      vi.advanceTimersByTime(300);
      expect(announcer.textContent).toBe('⊢ True');

      controller.dispose();
      diagnostics.textContent = 'after dispose';
      await Promise.resolve();
      vi.advanceTimersByTime(400);
      expect(announcer.textContent).toBe('⊢ True');
    } finally {
      vi.useRealTimers();
    }
  });

  it('拖拽边界：指针捕获异常、无捕获释放、无 aside 默认宽度、重复结束与宽屏关闭', () => {
    const host = buildHost();
    const wrap = host.querySelector<HTMLElement>('[data-role="editor-wrap"]')!;
    Object.defineProperty(wrap.parentElement!, 'clientHeight', { value: 0, configurable: true });
    const workspace = host.querySelector<HTMLElement>('[data-role="workspace"]')!;
    Object.defineProperty(workspace, 'clientWidth', { value: 1200, configurable: true });
    host.querySelector('[data-role="aside"]')!.remove();
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList);

    const controller = createLayoutController(host, 'compact');
    const resize = host.querySelector<HTMLElement>('[data-role="resize"]')!;
    Object.assign(resize, {
      setPointerCapture: () => {
        throw new Error('no capture');
      },
      releasePointerCapture: vi.fn(),
      hasPointerCapture: () => false,
    });
    const down1 = new Event('pointerdown', { cancelable: true }) as PointerEvent;
    Object.defineProperty(down1, 'clientY', { value: 10 });
    Object.defineProperty(down1, 'pointerId', { value: 1 });
    resize.dispatchEvent(down1);
    // 拖拽中再次开始会先清理上一个监听
    resize.dispatchEvent(down1);
    const move = new Event('pointermove') as PointerEvent;
    Object.defineProperty(move, 'clientY', { value: 9999 });
    window.dispatchEvent(move);
    window.dispatchEvent(new Event('pointerup'));
    window.dispatchEvent(new Event('blur'));
    // 未完成拖拽时 dispose 也安全
    resize.dispatchEvent(down1);
    controller.dispose();

    // split 在缺少 aside 时用默认宽度 340，且不越界
    const host2 = buildHost();
    host2.querySelector('[data-role="aside"]')!.remove();
    const workspace2 = host2.querySelector<HTMLElement>('[data-role="workspace"]')!;
    Object.defineProperty(workspace2, 'clientWidth', { value: 1000, configurable: true });
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList);
    const controller2 = createLayoutController(host2, 'full');
    const split = host2.querySelector<HTMLElement>('[data-role="split"]')!;
    const sDown = new Event('pointerdown', { cancelable: true }) as PointerEvent;
    Object.defineProperty(sDown, 'clientX', { value: 500 });
    Object.defineProperty(sDown, 'pointerId', { value: 2 });
    split.dispatchEvent(sDown);
    const sMove = new Event('pointermove') as PointerEvent;
    Object.defineProperty(sMove, 'clientX', { value: 100 });
    window.dispatchEvent(sMove);
    window.dispatchEvent(new Event('pointerup'));
    expect(workspace2.style.gridTemplateColumns).toContain('px');
    controller2.dispose();
  });

  it('支持右侧栏 GOAL 与日志面板上下拖拽、键盘调节、双击复位、持久化与显隐联动', () => {
    const host = buildHost();
    const aside = host.querySelector<HTMLElement>('[data-role="aside"]')!;
    aside.innerHTML = `
      <section data-panel="goal"><pre data-role="goal">goal</pre></section>
      <div data-role="aside-split-goal" role="separator" tabindex="0"></div>
      <section data-panel="diagnostics"><ul data-role="diagnostics"></ul></section>
      <div data-role="aside-split-log" role="separator" tabindex="0"></div>
      <section data-panel="log"><pre data-role="log">log</pre></section>
    `;
    Object.defineProperty(aside, 'clientHeight', { value: 700, configurable: true });
    const goalPanel = aside.querySelector<HTMLElement>('[data-panel="goal"]')!;
    const logPanel = aside.querySelector<HTMLElement>('[data-panel="log"]')!;
    const goalHandle = aside.querySelector<HTMLElement>('[data-role="aside-split-goal"]')!;
    const logHandle = aside.querySelector<HTMLElement>('[data-role="aside-split-log"]')!;
    vi.spyOn(goalPanel, 'getBoundingClientRect').mockReturnValue({ height: 140 } as DOMRect);
    vi.spyOn(logPanel, 'getBoundingClientRect').mockReturnValue({ height: 180 } as DOMRect);
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList);

    const controller = createLayoutController(host, 'full');
    expect(goalHandle.hidden).toBe(false);
    expect(logHandle.hidden).toBe(false);

    // 向下拖动 GOAL 分隔条，增大 GOAL 高度并持久化
    const gDown = new Event('pointerdown', { cancelable: true }) as PointerEvent;
    Object.defineProperty(gDown, 'clientY', { value: 200 });
    Object.defineProperty(gDown, 'pointerId', { value: 11 });
    goalHandle.dispatchEvent(gDown);
    const gMove = new Event('pointermove') as PointerEvent;
    Object.defineProperty(gMove, 'clientY', { value: 260 });
    window.dispatchEvent(gMove);
    window.dispatchEvent(new Event('pointerup'));
    expect(goalPanel.style.height).toBe('200px');

    // 向上拖动 LOG 分隔条（direction=-1），增大日志高度
    const lDown = new Event('pointerdown', { cancelable: true }) as PointerEvent;
    Object.defineProperty(lDown, 'clientY', { value: 500 });
    Object.defineProperty(lDown, 'pointerId', { value: 12 });
    logHandle.dispatchEvent(lDown);
    const lMove = new Event('pointermove') as PointerEvent;
    Object.defineProperty(lMove, 'clientY', { value: 440 });
    window.dispatchEvent(lMove);
    window.dispatchEvent(new Event('pointerup'));
    expect(logPanel.style.height).toBe('240px');

    // 键盘微调 + 双击复位
    logHandle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true }));
    expect(logPanel.style.height).toBe('256px');
    goalHandle.dispatchEvent(new MouseEvent('dblclick'));
    expect(goalPanel.style.height).toBe('');

    const stored = JSON.parse(localStorage.getItem('lean-panel:layout') ?? '{}') as {
      goalHeight?: number | null;
      logHeight?: number | null;
    };
    expect(stored.goalHeight).toBeNull();
    expect(stored.logHeight).toBe(256);

    // 隐藏日志面板时，日志分隔条自动隐藏
    const logToggle = host.querySelector<HTMLInputElement>('[data-panel-toggle="log"]')!;
    logToggle.checked = false;
    logToggle.dispatchEvent(new Event('change'));
    expect(logHandle.hidden).toBe(true);

    controller.dispose();
  });
});

const noSummaryDetailsIfAny = (host: HTMLElement) => {
  const details = document.createElement('details');
  details.dataset.role = 'extra';
  host.append(details);
  details.dispatchEvent(new Event('toggle'));
};
