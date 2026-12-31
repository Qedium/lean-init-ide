/**
 * 编辑器面板布局与菜单交互控制器：
 * 负责分栏高度/宽度持久化、面板显隐开关、以及顶栏 <details> 互斥菜单与视口防溢出。
 */
import type { LeanPanelVariant } from '../lean-markup';
import { computePopoverShift } from '../popover-position';

const LAYOUT_KEY = 'lean-panel:layout';
const PANELS_KEY = 'lean-panel:panels';
const DEFAULT_RATIO = 0.45;
const MIN_ASIDE_PANEL_HEIGHT = 88;
const MAX_ASIDE_PANEL_HEIGHT = 480;
const MIN_DIAG_PANEL_HEIGHT = 100;

type StoredLayout = {
  editorRatio: number;
  panelWidth: number | null;
  goalHeight: number | null;
  logHeight: number | null;
  panels: Record<string, boolean>;
};

export type LayoutController = {
  readonly closeMenus: (except?: HTMLDetailsElement) => void;
  readonly dispose: () => void;
};

const readStoredLayout = (compact: boolean): StoredLayout => {
  const fallback: StoredLayout = {
    editorRatio: DEFAULT_RATIO,
    panelWidth: null,
    goalHeight: null,
    logHeight: null,
    // 完整编辑器默认显示日志；紧凑面板默认收起，给诊断留空间。
    panels: { goal: true, diagnostics: true, log: !compact },
  };
  const validAsideHeight = (value: unknown): number | null =>
    typeof value === 'number' && value >= MIN_ASIDE_PANEL_HEIGHT && value <= MAX_ASIDE_PANEL_HEIGHT
      ? value
      : null;
  try {
    const stored = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}') as {
      editorRatio?: unknown;
      panelWidth?: unknown;
      goalHeight?: unknown;
      logHeight?: unknown;
    };
    const panels = JSON.parse(localStorage.getItem(PANELS_KEY) ?? '{}') as Record<string, boolean>;
    return {
      editorRatio:
        typeof stored.editorRatio === 'number' &&
        stored.editorRatio >= 0.2 &&
        stored.editorRatio <= 0.7
          ? stored.editorRatio
          : DEFAULT_RATIO,
      panelWidth:
        typeof stored.panelWidth === 'number' &&
        stored.panelWidth >= 300 &&
        stored.panelWidth <= 800
          ? stored.panelWidth
          : null,
      goalHeight: validAsideHeight(stored.goalHeight),
      logHeight: validAsideHeight(stored.logHeight),
      panels: { ...fallback.panels, ...(panels && typeof panels === 'object' ? panels : {}) },
    };
  } catch {
    return fallback;
  }
};

const persistJson = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 隐私模式下写入失败不影响当前内存态交互。
  }
};

const computeMaxPanelWidth = (workspaceEl: HTMLElement): number => {
  const style = window.getComputedStyle(workspaceEl);
  const contentWidth =
    workspaceEl.clientWidth -
    Number.parseFloat(style.paddingLeft || '0') -
    Number.parseFloat(style.paddingRight || '0');
  // 6px 分隔条 + 两段 16px gap + 编辑器至少 320px。
  return Math.max(300, contentWidth - 320 - 38);
};

export const createLayoutController = (
  host: HTMLElement,
  variant: LeanPanelVariant,
): LayoutController => {
  const layout = readStoredLayout(variant === 'compact');
  const cleanups: Array<() => void> = [];
  const persistLayout = () =>
    persistJson(LAYOUT_KEY, {
      editorRatio: layout.editorRatio,
      panelWidth: layout.panelWidth,
      goalHeight: layout.goalHeight,
      logHeight: layout.logHeight,
    });

  const editorWrap = host.querySelector<HTMLElement>('[data-role="editor-wrap"]');
  const resizeHandle = host.querySelector<HTMLElement>('[data-role="resize"]');
  const applyEditorRatio = (ratio: number) => {
    if (editorWrap) editorWrap.style.flex = `0 0 ${(ratio * 100).toFixed(2)}%`;
    resizeHandle?.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
  };

  let activeDragCleanup: (() => void) | null = null;
  cleanups.push(() => activeDragCleanup?.());

  const capturePointer = (target: HTMLElement, pointerId: number) => {
    try {
      target.setPointerCapture?.(pointerId);
    } catch {
      // 忽略合成事件或非活动 pointerId 的捕获异常。
    }
  };
  const releasePointer = (target: HTMLElement, pointerId: number) => {
    try {
      if (target.hasPointerCapture?.(pointerId)) {
        target.releasePointerCapture?.(pointerId);
      }
    } catch {
      // 忽略已释放 pointerId 的异常。
    }
  };

  if (editorWrap && resizeHandle) {
    applyEditorRatio(layout.editorRatio);
    const onResizeDown = (event: PointerEvent) => {
      event.preventDefault();
      const container = editorWrap.parentElement;
      if (!container) return;
      activeDragCleanup?.();
      capturePointer(resizeHandle, event.pointerId);
      const total = container.clientHeight || 1;
      const startY = event.clientY;
      const startRatio = layout.editorRatio;
      const pointerId = event.pointerId;
      let finished = false;
      const onMove = (moveEvent: PointerEvent) => {
        const next = startRatio + (moveEvent.clientY - startY) / total;
        layout.editorRatio = Math.min(0.7, Math.max(0.2, next));
        applyEditorRatio(layout.editorRatio);
      };
      const finishDrag = () => {
        if (finished) return;
        finished = true;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finishDrag);
        window.removeEventListener('pointercancel', finishDrag);
        window.removeEventListener('blur', finishDrag);
        releasePointer(resizeHandle, pointerId);
        if (activeDragCleanup === finishDrag) activeDragCleanup = null;
        persistLayout();
      };
      activeDragCleanup = finishDrag;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finishDrag);
      window.addEventListener('pointercancel', finishDrag);
      window.addEventListener('blur', finishDrag);
    };
    resizeHandle.addEventListener('pointerdown', onResizeDown);
    cleanups.push(() => resizeHandle.removeEventListener('pointerdown', onResizeDown));
    const onResizeKeyDown = (event: KeyboardEvent) => {
      const step = event.shiftKey ? 0.1 : 0.05;
      let next = layout.editorRatio;
      if (event.key === 'ArrowUp') next -= step;
      else if (event.key === 'ArrowDown') next += step;
      else if (event.key === 'Home') next = 0.2;
      else if (event.key === 'End') next = 0.7;
      else return;
      event.preventDefault();
      layout.editorRatio = Math.min(0.7, Math.max(0.2, next));
      applyEditorRatio(layout.editorRatio);
      persistLayout();
    };
    resizeHandle.addEventListener('keydown', onResizeKeyDown);
    cleanups.push(() => resizeHandle.removeEventListener('keydown', onResizeKeyDown));
  }

  // 完整编辑器允许拖动左右分栏；平板与窄屏（<=1024px）恢复单列，避免内联样式压过响应式布局。
  const workspaceEl = host.querySelector<HTMLElement>('[data-role="workspace"]');
  const splitHandle = host.querySelector<HTMLElement>('[data-role="split"]');
  const wideQuery = window.matchMedia?.('(min-width: 1025px)');
  const splitColumns = (width: number) => `minmax(0, 1fr) 6px ${width}px`;

  const applySplit = () => {
    if (!workspaceEl || !splitHandle) return;
    const maxWidth = computeMaxPanelWidth(workspaceEl);
    splitHandle.setAttribute('aria-valuemin', '300');
    splitHandle.setAttribute('aria-valuemax', String(maxWidth));
    splitHandle.setAttribute(
      'aria-valuenow',
      String(layout.panelWidth === null ? Math.min(380, maxWidth) : layout.panelWidth),
    );
    if (layout.panelWidth === null) return;
    if (!wideQuery?.matches) {
      workspaceEl.style.gridTemplateColumns = '';
      return;
    }
    const width = Math.min(layout.panelWidth, maxWidth);
    workspaceEl.style.gridTemplateColumns = splitColumns(width);
  };
  applySplit();
  if (wideQuery) {
    wideQuery.addEventListener('change', applySplit);
    cleanups.push(() => wideQuery.removeEventListener('change', applySplit));
  }

  if (splitHandle && workspaceEl) {
    const onSplitDown = (event: PointerEvent) => {
      event.preventDefault();
      activeDragCleanup?.();
      capturePointer(splitHandle, event.pointerId);
      const startX = event.clientX;
      const asideEl = host.querySelector<HTMLElement>('[data-role="aside"]');
      const startWidth = asideEl?.getBoundingClientRect().width ?? 340;
      const maxWidth = computeMaxPanelWidth(workspaceEl);
      const pointerId = event.pointerId;
      let finished = false;
      const onMove = (moveEvent: PointerEvent) => {
        const next = startWidth + (startX - moveEvent.clientX);
        layout.panelWidth = Math.min(maxWidth, Math.max(300, next));
        if (wideQuery?.matches) {
          workspaceEl.style.gridTemplateColumns = splitColumns(layout.panelWidth);
        }
      };
      const finishDrag = () => {
        if (finished) return;
        finished = true;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finishDrag);
        window.removeEventListener('pointercancel', finishDrag);
        window.removeEventListener('blur', finishDrag);
        releasePointer(splitHandle, pointerId);
        if (activeDragCleanup === finishDrag) activeDragCleanup = null;
        persistLayout();
      };
      activeDragCleanup = finishDrag;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finishDrag);
      window.addEventListener('pointercancel', finishDrag);
      window.addEventListener('blur', finishDrag);
    };
    splitHandle.addEventListener('pointerdown', onSplitDown);
    cleanups.push(() => splitHandle.removeEventListener('pointerdown', onSplitDown));
    const onSplitKeyDown = (event: KeyboardEvent) => {
      const maxWidth = computeMaxPanelWidth(workspaceEl);
      const step = event.shiftKey ? 32 : 16;
      let next = layout.panelWidth ?? Math.min(380, maxWidth);
      if (event.key === 'ArrowLeft') next += step;
      else if (event.key === 'ArrowRight') next -= step;
      else if (event.key === 'Home') next = 300;
      else if (event.key === 'End') next = maxWidth;
      else return;
      event.preventDefault();
      const nextWidth = Math.min(maxWidth, Math.max(300, next));
      layout.panelWidth = nextWidth;
      if (wideQuery?.matches) {
        workspaceEl.style.gridTemplateColumns = splitColumns(nextWidth);
      }
      splitHandle.setAttribute('aria-valuenow', String(Math.round(nextWidth)));
      persistLayout();
    };
    splitHandle.addEventListener('keydown', onSplitKeyDown);
    cleanups.push(() => splitHandle.removeEventListener('keydown', onSplitKeyDown));
  }

  // 右侧栏 GOAL / 诊断 / 日志 上下拖拽分栏（仅宽屏完整编辑器生效，窄屏自动清除内联高度）。
  const asideEl = host.querySelector<HTMLElement>('[data-role="aside"]');
  const goalPanelEl = host.querySelector<HTMLElement>('[data-panel="goal"]');
  const goalPreEl = goalPanelEl?.querySelector<HTMLElement>('[data-role="goal"]') ?? null;
  const diagPanelEl = host.querySelector<HTMLElement>('[data-panel="diagnostics"]');
  const logPanelEl = host.querySelector<HTMLElement>('[data-panel="log"]');
  const logPreEl = logPanelEl?.querySelector<HTMLElement>('[data-role="log"]') ?? null;
  const asideGoalHandle = host.querySelector<HTMLElement>('[data-role="aside-split-goal"]');
  const asideLogHandle = host.querySelector<HTMLElement>('[data-role="aside-split-log"]');

  const computeAsideMaxHeight = (otherPanel: HTMLElement | null): number => {
    const total = asideEl?.clientHeight ?? 0;
    if (total <= 0) return MAX_ASIDE_PANEL_HEIGHT;
    const otherHeight =
      otherPanel && !otherPanel.hidden ? otherPanel.getBoundingClientRect().height : 0;
    const diagMin = diagPanelEl && !diagPanelEl.hidden ? MIN_DIAG_PANEL_HEIGHT : 0;
    // 预留分隔条与间距约 36px。
    return Math.min(
      MAX_ASIDE_PANEL_HEIGHT,
      Math.max(MIN_ASIDE_PANEL_HEIGHT, Math.floor(total - otherHeight - diagMin - 36)),
    );
  };

  const applyAsideHeights = () => {
    const isWide = wideQuery ? wideQuery.matches : true;
    const applyPanelHeight = (
      panel: HTMLElement | null,
      pre: HTMLElement | null,
      handle: HTMLElement | null,
      height: number | null,
      otherPanel: HTMLElement | null,
    ) => {
      if (!panel) return;
      const maxH = computeAsideMaxHeight(otherPanel);
      handle?.setAttribute('aria-valuemin', String(MIN_ASIDE_PANEL_HEIGHT));
      handle?.setAttribute('aria-valuemax', String(maxH));
      if (!isWide || height === null) {
        panel.style.height = '';
        panel.style.maxHeight = '';
        if (pre) {
          pre.style.maxHeight = '';
          pre.style.flex = '';
          pre.style.minHeight = '';
        }
        const currentH = Math.round(panel.getBoundingClientRect().height) || MIN_ASIDE_PANEL_HEIGHT;
        handle?.setAttribute('aria-valuenow', String(currentH));
        return;
      }
      const clamped = Math.min(maxH, Math.max(MIN_ASIDE_PANEL_HEIGHT, Math.round(height)));
      panel.style.height = `${clamped}px`;
      panel.style.maxHeight = 'none';
      if (pre) {
        pre.style.maxHeight = 'none';
        pre.style.flex = '1 1 0%';
        pre.style.minHeight = '0';
      }
      handle?.setAttribute('aria-valuenow', String(clamped));
    };

    applyPanelHeight(goalPanelEl, goalPreEl, asideGoalHandle, layout.goalHeight, logPanelEl);
    applyPanelHeight(logPanelEl, logPreEl, asideLogHandle, layout.logHeight, goalPanelEl);
  };

  const syncAsideHandles = () => {
    const goalVisible = Boolean(goalPanelEl && !goalPanelEl.hidden);
    const diagVisible = Boolean(diagPanelEl && !diagPanelEl.hidden);
    const logVisible = Boolean(logPanelEl && !logPanelEl.hidden);
    if (asideGoalHandle) {
      asideGoalHandle.hidden = !(goalVisible && (diagVisible || logVisible));
    }
    if (asideLogHandle) {
      asideLogHandle.hidden = !(logVisible && diagVisible);
    }
  };

  const bindAsideSplitter = (
    handle: HTMLElement | null,
    panel: HTMLElement | null,
    otherPanel: HTMLElement | null,
    direction: 1 | -1,
    getHeight: () => number | null,
    setHeight: (value: number | null) => void,
  ) => {
    if (!handle || !panel) return;
    const onDown = (event: PointerEvent) => {
      event.preventDefault();
      activeDragCleanup?.();
      capturePointer(handle, event.pointerId);
      const startY = event.clientY;
      const startHeight =
        getHeight() ??
        Math.max(MIN_ASIDE_PANEL_HEIGHT, Math.round(panel.getBoundingClientRect().height));
      const maxH = computeAsideMaxHeight(otherPanel);
      const pointerId = event.pointerId;
      let finished = false;
      const onMove = (moveEvent: PointerEvent) => {
        const delta = (moveEvent.clientY - startY) * direction;
        setHeight(
          Math.min(maxH, Math.max(MIN_ASIDE_PANEL_HEIGHT, Math.round(startHeight + delta))),
        );
        applyAsideHeights();
      };
      const finishDrag = () => {
        if (finished) return;
        finished = true;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finishDrag);
        window.removeEventListener('pointercancel', finishDrag);
        window.removeEventListener('blur', finishDrag);
        releasePointer(handle, pointerId);
        if (activeDragCleanup === finishDrag) activeDragCleanup = null;
        persistLayout();
      };
      activeDragCleanup = finishDrag;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finishDrag);
      window.addEventListener('pointercancel', finishDrag);
      window.addEventListener('blur', finishDrag);
    };
    handle.addEventListener('pointerdown', onDown);
    cleanups.push(() => handle.removeEventListener('pointerdown', onDown));

    const onDblClick = () => {
      setHeight(null);
      applyAsideHeights();
      persistLayout();
    };
    handle.addEventListener('dblclick', onDblClick);
    cleanups.push(() => handle.removeEventListener('dblclick', onDblClick));

    const onKeyDown = (event: KeyboardEvent) => {
      const maxH = computeAsideMaxHeight(otherPanel);
      const step = event.shiftKey ? 32 : 16;
      const base =
        getHeight() ??
        Math.max(MIN_ASIDE_PANEL_HEIGHT, Math.round(panel.getBoundingClientRect().height));
      let next = base;
      if (event.key === 'ArrowDown') next += step * direction;
      else if (event.key === 'ArrowUp') next -= step * direction;
      else if (event.key === 'Home') next = MIN_ASIDE_PANEL_HEIGHT;
      else if (event.key === 'End') next = maxH;
      else return;
      event.preventDefault();
      setHeight(Math.min(maxH, Math.max(MIN_ASIDE_PANEL_HEIGHT, Math.round(next))));
      applyAsideHeights();
      persistLayout();
    };
    handle.addEventListener('keydown', onKeyDown);
    cleanups.push(() => handle.removeEventListener('keydown', onKeyDown));
  };

  bindAsideSplitter(
    asideGoalHandle,
    goalPanelEl,
    logPanelEl,
    1,
    () => layout.goalHeight,
    (v) => {
      layout.goalHeight = v;
    },
  );
  bindAsideSplitter(
    asideLogHandle,
    logPanelEl,
    goalPanelEl,
    -1,
    () => layout.logHeight,
    (v) => {
      layout.logHeight = v;
    },
  );

  for (const toggle of host.querySelectorAll<HTMLInputElement>('[data-panel-toggle]')) {
    const key = toggle.dataset.panelToggle ?? '';
    const target = host.querySelector<HTMLElement>(`[data-panel="${key}"]`);
    const visible = layout.panels[key] ?? true;
    toggle.checked = visible;
    if (target) target.hidden = !visible;
    const onChange = () => {
      if (target) target.hidden = !toggle.checked;
      layout.panels[key] = toggle.checked;
      syncAsideHandles();
      applyAsideHeights();
      persistJson(PANELS_KEY, layout.panels);
    };
    toggle.addEventListener('change', onChange);
    cleanups.push(() => toggle.removeEventListener('change', onChange));
  }
  syncAsideHandles();
  applyAsideHeights();
  if (wideQuery) {
    wideQuery.addEventListener('change', applyAsideHeights);
    cleanups.push(() => wideQuery.removeEventListener('change', applyAsideHeights));
  }

  const menuEls = [
    ...host.querySelectorAll<HTMLDetailsElement>(
      'details[data-role="examples"], details[data-role="runtime-arch"], details[data-role="libraries"], details[data-role="panels"]',
    ),
  ];
  const closeMenus = (except?: HTMLDetailsElement) => {
    for (const menu of menuEls) {
      if (menu !== except && menu.open) menu.open = false;
    }
  };
  const clampMenuPopover = (menu: HTMLDetailsElement) => {
    const popover = menu.querySelector<HTMLElement>('[data-role="menu-popover"]');
    if (!popover) return;
    popover.style.transform = '';
    if (!menu.open) return;
    const dx = computePopoverShift(popover.getBoundingClientRect(), window.innerWidth);
    if (Math.abs(dx) >= 0.5) {
      popover.style.transform = `translateX(${Math.round(dx)}px)`;
    }
  };
  const syncMenuPopover = (menu: HTMLDetailsElement) => {
    if (menu.open) closeMenus(menu);
    clampMenuPopover(menu);
  };
  const onWindowResize = () => {
    for (const menu of menuEls) {
      if (menu.open) clampMenuPopover(menu);
    }
  };
  window.addEventListener('resize', onWindowResize);
  cleanups.push(() => window.removeEventListener('resize', onWindowResize));

  for (const menu of menuEls) {
    const onToggle = () => syncMenuPopover(menu);
    menu.addEventListener('toggle', onToggle);
    cleanups.push(() => menu.removeEventListener('toggle', onToggle));
    const summary = menu.querySelector('summary');
    if (summary) {
      const onSummaryClick = (event: MouseEvent) => {
        event.preventDefault();
        menu.open = !menu.open;
        syncMenuPopover(menu);
      };
      summary.addEventListener('click', onSummaryClick);
      cleanups.push(() => summary.removeEventListener('click', onSummaryClick));
    }
  }

  const onDocumentPointerDown = (event: PointerEvent) => {
    const target = event.target;
    if (target instanceof Node && menuEls.some((menu) => menu.open && menu.contains(target))) {
      return;
    }
    closeMenus();
  };
  const onDocumentKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    const openMenu = menuEls.find((menu) => menu.open);
    if (!openMenu) return;
    closeMenus();
    openMenu.querySelector<HTMLElement>('summary')?.focus();
  };
  document.addEventListener('pointerdown', onDocumentPointerDown, true);
  document.addEventListener('keydown', onDocumentKeyDown);
  cleanups.push(() => {
    document.removeEventListener('pointerdown', onDocumentPointerDown, true);
    document.removeEventListener('keydown', onDocumentKeyDown);
  });

  const announcerEl = host.querySelector<HTMLElement>('[data-role="live-announcer"]');
  const diagnosticsEl = host.querySelector<HTMLElement>('[data-role="diagnostics"]');
  const goalEl = host.querySelector<HTMLElement>('[data-role="goal"]');
  if (announcerEl && typeof MutationObserver === 'function' && (diagnosticsEl || goalEl)) {
    let announceTimer: number | undefined;
    const announce = () => {
      const diagnosticsText = diagnosticsEl?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
      const goalText = goalEl?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
      const nextText = diagnosticsText || goalText;
      if (!nextText || nextText === announcerEl.textContent) return;
      announcerEl.textContent = nextText;
    };
    const observer = new MutationObserver(() => {
      window.clearTimeout(announceTimer);
      announceTimer = window.setTimeout(announce, 300);
    });
    for (const el of [diagnosticsEl, goalEl]) {
      if (el) {
        observer.observe(el, { childList: true, subtree: true, characterData: true });
      }
    }
    cleanups.push(() => {
      observer.disconnect();
      window.clearTimeout(announceTimer);
    });
  }

  return {
    closeMenus,
    dispose: () => {
      for (const cleanup of cleanups) cleanup();
    },
  };
};
