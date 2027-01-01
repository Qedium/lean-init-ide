import { describe, expect, it, vi } from 'vitest';
import { messagesFor } from '../i18n';
import {
  diagnosticBadgeClass,
  diagnosticLocationClass,
  panelClass,
  renderLeanMarkup,
  showEditorLoadFailure,
} from './lean-markup';

describe('renderLeanMarkup', () => {
  it('全屏变体输出稳定视口单位与静态水合标记', () => {
    const html = renderLeanMarkup('zh', 'full', messagesFor('zh').playground);
    expect(html).toContain('data-ssr-markup="full"');
    expect(html).toContain(`>${messagesFor('zh').playground.title}</h1>`);
    expect(html).toContain('data-role="editor"');
    expect(html).toContain('min-[1025px]:h-[calc(100svh-61px)]');
    expect(html).toContain('data-role="run-ok"');
    expect(html).toContain('class="sr-only"');
    // 编辑器容器不能有 paint/layout containment，否则 hover 浮层会被裁剪。
    expect(html).not.toContain('[contain:');
    expect(html).toContain('data-role="editor-loading"');
    expect(html).toContain('role="status"');
    expect(html).toContain(messagesFor('zh').playground.editorLoading);
    expect(html).toContain('100svh');
    expect(html).not.toContain('100dvh');
    expect(html).not.toContain('52dvh');
  });

  it('全屏左右栏以 flex 自适应高度对齐且不再硬编码视口扣减值', () => {
    const html = renderLeanMarkup('zh', 'full', messagesFor('zh').playground);
    document.body.innerHTML = html;
    const editorWrap = document.body.querySelector('[data-role="workspace"] > section')!;
    const aside = document.body.querySelector('[data-role="aside"]')!;
    expect(html).not.toContain('100svh-292px');
    expect(editorWrap.className).toContain('h-full');
    expect(editorWrap.className).toContain('min-h-[420px]');
    expect(editorWrap.className).toContain('max-[1024px]:h-[52svh]');
    expect(aside.className).toContain('h-full');
    expect(aside.className).toContain('max-[1024px]:h-auto');
    expect(aside.className).toContain('min-[1025px]:min-h-[420px]');
  });

  it('全屏变体带触控全选/复制/粘贴工具栏，紧凑变体不渲染', () => {
    const full = renderLeanMarkup('zh', 'full', messagesFor('zh').playground);
    expect(full).toContain('data-role="mobile-actions"');
    expect(full).toContain('touch:flex');
    expect(full).toContain('max-[1024px]:flex');
    expect(full).toContain('data-role="select-all"');
    expect(full).toContain('data-role="copy-selection"');
    expect(full).toContain('data-role="paste"');
    expect(full).toContain(messagesFor('zh').playground.selectAll);

    const compact = renderLeanMarkup('zh', 'compact', messagesFor('zh').playground);
    expect(compact).not.toContain('data-role="mobile-actions"');
  });

  it('全屏工具栏提供与导出成对的导入按钮和隐藏文件输入', () => {
    const t = messagesFor('zh').playground;
    const html = renderLeanMarkup('zh', 'full', t);
    expect(html).toContain('data-role="export"');
    expect(html).toContain('data-role="import"');
    expect(html).toContain('data-role="import-input"');
    expect(html).toContain('accept=".lean,.txt,text/plain"');
    expect(html).toContain(t.importCode);

    const compact = renderLeanMarkup('zh', 'compact', t);
    expect(compact).not.toContain('data-role="import"');
  });

  it('带 lessonSlug 时在全屏工具栏渲染回到本课链接并编码 slug', () => {
    const html = renderLeanMarkup('en', 'full', messagesFor('en').playground, 'first proof');
    expect(html).toContain('href="/en/learn/first%20proof"');
    expect(html).toContain(messagesFor('en').playground.backToLesson);
  });

  it('紧凑变体包含垂直拖动条、折叠日志区和打开完整编辑器链接', () => {
    const html = renderLeanMarkup('zh', 'compact', messagesFor('zh').playground);
    expect(html).toContain('data-ssr-markup="compact"');
    expect(html).toContain('data-role="resize"');
    expect(html).toContain('<details data-panel="log"');
    expect(html).toContain('data-role="log-copy"');
    expect(html).toContain('data-role="log-clear"');
    expect(html).toContain('href="/zh/playground"');
    expect(html).toContain('Lean 4 · WASM');
    expect(html).not.toContain('Batteries + Mathlib 4');
  });

  it('日志面板在全屏与紧凑变体下提供带 data-nosnippet 与触控最小高度的复制/清空按钮', () => {
    const t = messagesFor('zh').playground;
    for (const variant of ['full', 'compact'] as const) {
      document.body.innerHTML = renderLeanMarkup('zh', variant, t);
      const actions = document.body.querySelector<HTMLElement>('[data-role="log-actions"]')!;
      expect(actions).not.toBeNull();
      expect(actions.hasAttribute('data-nosnippet')).toBe(true);
      const copyBtn = actions.querySelector<HTMLButtonElement>('[data-role="log-copy"]')!;
      const clearBtn = actions.querySelector<HTMLButtonElement>('[data-role="log-clear"]')!;
      expect(copyBtn.getAttribute('aria-label')).toBe(t.logCopy);
      expect(clearBtn.getAttribute('aria-label')).toBe(t.logClear);
      expect(copyBtn.disabled).toBe(true);
      expect(clearBtn.disabled).toBe(true);
      expect(copyBtn.className).toContain('max-[1024px]:min-h-11');
      expect(clearBtn.className).toContain('touch:min-h-11');
    }
  });

  it('状态胶囊声明 live region，紧凑面板按钮提供 aria-label 且装饰 SVG 隐藏', () => {
    const t = messagesFor('en').playground;
    document.body.innerHTML = renderLeanMarkup('en', 'compact', t);

    const status = document.body.querySelector<HTMLElement>('[data-role="status"]')!;
    expect(status.getAttribute('role')).toBe('status');
    expect(status.getAttribute('aria-live')).toBe('polite');

    const panelsSummary = document.body.querySelector<HTMLElement>(
      'details[data-role="panels"] > summary',
    )!;
    expect(panelsSummary.getAttribute('aria-label')).toBe(t.panelsTitle);
    const svg = panelsSummary.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
  });

  it('移除顶部手动库菜单，在高级设置弹窗内提供已加载库与释放全部按钮，并渲染按需进度条与 Mathlib 切换提示', () => {
    const t = messagesFor('zh').playground;
    const html = renderLeanMarkup('zh', 'full', t);
    expect(html).not.toContain('data-role="libraries"');
    expect(html).not.toContain('data-library-default="std"');
    expect(html).not.toContain(t.hint);
    expect(html).toContain('data-role="mounted-libraries"');
    expect(html).toContain('data-role="release-all-libraries"');
    expect(html).toContain(t.libraryReleaseAll);
    expect(html).toContain(t.libraryAutoHint);
    expect(html).toContain('docs/MATHLIB-SUBSET.md');

    document.body.innerHTML = html;
    const strip = document.body.querySelector<HTMLElement>('[data-role="progress-strip"]')!;
    expect(strip).not.toBeNull();
    expect(strip.hidden).toBe(true);
    expect(strip.querySelector('[data-role="progress-arch"]')).not.toBeNull();
    expect(strip.querySelector('[data-role="progress-label"]')).not.toBeNull();
    expect(strip.querySelector('[data-role="progress-bytes"]')).not.toBeNull();
    expect(strip.querySelector('[data-role="bar"]')).not.toBeNull();

    const banner = document.body.querySelector<HTMLElement>('[data-role="mathlib-switch-banner"]')!;
    expect(banner).not.toBeNull();
    expect(banner.hidden).toBe(true);
    expect(banner.querySelector('[data-role="mathlib-switch-btn"]')).not.toBeNull();
  });

  it('分隔条支持键盘聚焦与 ARIA 数值，并暴露防抖播报区与符号无障碍名称', () => {
    const t = messagesFor('zh').playground;
    document.body.innerHTML = renderLeanMarkup('zh', 'compact', t);

    const resize = document.body.querySelector<HTMLElement>('[data-role="resize"]')!;
    expect(resize.getAttribute('role')).toBe('separator');
    expect(resize.getAttribute('tabindex')).toBe('0');
    expect(resize.getAttribute('aria-label')).toBe(t.resizeHint);
    expect(resize.getAttribute('aria-valuemin')).toBe('20');
    expect(resize.getAttribute('aria-valuemax')).toBe('70');

    const announcer = document.body.querySelector<HTMLElement>('[data-role="live-announcer"]')!;
    expect(announcer.className).toContain('sr-only');
    expect(announcer.getAttribute('aria-live')).toBe('polite');
    expect(announcer.getAttribute('role')).toBe('status');

    const full = renderLeanMarkup('zh', 'full', t);
    expect(full).toContain('data-role="split"');
    expect(full).toContain(`aria-label="${t.splitHint}"`);
    expect(full).toContain('aria-valuemin="300"');
    expect(full).toContain('aria-valuemax="800"');
    expect(full).toContain(`aria-label="${t.symbolsTitle}: → (\\to)"`);
    document.body.innerHTML = full;
    const summary = document.body.querySelector('details[data-role="runtime-arch"] > summary')!;
    expect(summary.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('完整变体提供默认 wasm32、wasm64（64 位）手动切换、安全菜单浮层，且清理失效换源按钮并保留重试/刷新', () => {
    const t = messagesFor('zh').playground;
    const html = renderLeanMarkup('zh', 'full', t);
    expect(html).toContain('data-role="runtime-arch"');
    expect(html).toContain('data-runtime-arch="wasm32"');
    expect(html).toContain('data-runtime-arch="wasm64"');
    expect(html).toContain(t.runtimeExperimentalWarning);
    expect(html).toContain('data-active="true"');
    expect((html.match(/data-role="menu-popover"/g) ?? []).length).toBe(2);
    expect(html).toContain('calc(100vw-24px)');
    expect(html).toContain('data-role="retry-load"');
    expect(html).toContain('data-role="reload-page"');
    expect(html).not.toContain('data-source=');

    document.body.innerHTML = html;
    const runtimePopover = document.body.querySelector<HTMLElement>(
      '[data-role="runtime-arch"] [data-role="menu-popover"]',
    )!;
    expect(runtimePopover.className).toContain('left-0');
    expect(runtimePopover.className).not.toContain('right-0');
    const statusPill = document.body.querySelector<HTMLElement>('[data-role="status"]')!;
    expect(statusPill.className).toContain('min-w-[84px]');
    expect(statusPill.className).toContain('max-[640px]:order-last');
    expect(statusPill.className).toContain('max-[640px]:basis-full');
    expect(statusPill.className).toContain('max-[640px]:max-w-none');
    expect(statusPill.className).toContain('min-[1025px]:w-auto');
    expect(statusPill.className).toContain('min-[1025px]:min-w-[116px]');
    expect(statusPill.className).toContain('min-[1025px]:max-w-[240px]');

    document.body.innerHTML = renderLeanMarkup('zh', 'compact', t);
    const compactStatusPill = document.body.querySelector<HTMLElement>('[data-role="status"]')!;
    expect(compactStatusPill.className).toContain('min-w-[84px]');
    expect(compactStatusPill.className).not.toContain('max-[640px]:basis-full');
    document.body.innerHTML = html;

    const headingGroup = document.body
      .querySelector<HTMLElement>('[data-role="runtime-version-badge"]')!
      .closest('[data-embed-hide]')!;
    expect(headingGroup.classList.contains('flex-col')).toBe(true);
    expect(headingGroup.classList.contains('gap-2.5')).toBe(true);

    const htmlWithExamples = renderLeanMarkup('zh', 'full', t, undefined, { showExamples: true });
    expect(htmlWithExamples).toContain('data-role="examples"');
    expect((htmlWithExamples.match(/data-role="menu-popover"/g) ?? []).length).toBe(3);
    document.body.innerHTML = htmlWithExamples;
    expect(document.body.querySelectorAll('[data-role="toolbar-divider"]')).toHaveLength(2);
    const examplesSummary = document.body.querySelector<HTMLElement>(
      '[data-role="examples"] > summary',
    )!;
    expect(examplesSummary.classList.contains('text-fg')).toBe(true);
    const examplesPopover = document.body.querySelector<HTMLElement>(
      '[data-role="examples"] [data-role="menu-popover"]',
    )!;
    expect(examplesPopover.className).toContain('w-[min(368px,calc(100vw-24px))]');
    for (const btn of examplesPopover.querySelectorAll<HTMLButtonElement>('[data-template-id]')) {
      const titleSpan = btn.querySelector<HTMLElement>('span > span:first-child')!;
      expect(titleSpan.classList.contains('truncate')).toBe(false);
    }
  });

  it('加载失败与崩溃告警位于 Diagnostics 面板之外的顶层插槽，compact 也不会被限高截断', () => {
    const t = messagesFor('zh').playground;
    for (const variant of ['full', 'compact'] as const) {
      document.body.innerHTML = renderLeanMarkup('zh', variant, t);
      const diagnosticsPanel = document.body.querySelector<HTMLElement>(
        '[data-panel="diagnostics"]',
      )!;
      expect(diagnosticsPanel.querySelector('[data-role="load-failure"]')).toBeNull();
      expect(diagnosticsPanel.querySelector('[data-role="crash"]')).toBeNull();

      const slot = document.body.querySelector<HTMLElement>('[data-role="alert-slot"]')!;
      expect(slot).not.toBeNull();
      expect(slot.querySelector('[data-role="load-failure"]')).not.toBeNull();
      expect(slot.querySelector('[data-role="crash"]')).not.toBeNull();
      expect(slot.closest('[data-panel="diagnostics"]')).toBeNull();
      expect(slot.closest('[data-role="workspace"]')).toBeNull();
    }
  });

  it('按诊断级别区分位置与徽章样式', () => {
    expect(diagnosticLocationClass(1)).toContain('text-err');
    expect(diagnosticLocationClass(2)).toContain('text-warn');
    expect(diagnosticLocationClass(3)).toContain('text-accent');
    expect(diagnosticBadgeClass(undefined)).toContain('text-err');
    expect(diagnosticBadgeClass(2)).toContain('text-warn');
    expect(diagnosticBadgeClass(4)).toContain('text-accent');
    expect(panelClass(true)).toContain('max-h-[150px]');
    expect(panelClass(false)).toContain('max-[1024px]:max-h-[320px]');
  });

  it('showEditorLoadFailure 展示错误提示与可重试按钮并更新状态胶囊', () => {
    const t = messagesFor('zh').playground;
    document.body.innerHTML = renderLeanMarkup('zh', 'full', t);
    const retry = vi.fn();

    showEditorLoadFailure(document.body, t, retry);

    const status = document.body.querySelector<HTMLElement>('[data-role="status"]')!;
    const loading = document.body.querySelector<HTMLElement>('[data-role="editor-loading"]')!;
    const btn = document.body.querySelector<HTMLButtonElement>('[data-role="retry-editor"]')!;

    expect(status.dataset.state).toBe('error');
    expect(status.textContent).toContain(t.editorLoadFailed);
    expect(loading.getAttribute('aria-busy')).toBe('false');
    expect(loading.textContent).toContain(t.editorLoadFailed);

    btn.click();
    btn.click();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('showEditorLoadFailure 在缺少 loading 节点时仍安全退出', () => {
    const host = document.createElement('div');
    expect(() => showEditorLoadFailure(host, messagesFor('en').playground, vi.fn())).not.toThrow();
  });
});
