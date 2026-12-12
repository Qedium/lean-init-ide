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
    // 编辑器容器不能有 paint/layout containment，否则 hover 浮层会被裁剪。
    expect(html).not.toContain('[contain:');
    expect(html).toContain('data-role="editor-loading"');
    expect(html).toContain('role="status"');
    expect(html).toContain(messagesFor('zh').playground.editorLoading);
    expect(html).toContain('100svh');
    expect(html).not.toContain('100dvh');
    expect(html).not.toContain('52dvh');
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
    expect(html).toContain('href="/zh/playground"');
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

  it('库菜单提供启动默认勾选与独立的全部释放按钮', () => {
    const t = messagesFor('zh').playground;
    const html = renderLeanMarkup('zh', 'full', t);
    expect(html).toContain('data-library-default="std"');
    expect(html).toContain('data-library-default="batteries"');
    expect(html).toContain(`aria-label="${t.libraryDefault}"`);
    expect(html).toContain('data-role="release-all-libraries"');
    expect(html).toContain(t.libraryReleaseAll);
    // 单个库的释放按钮仍然存在，释放全部是独立控件。
    expect(html).toContain('data-library="std"');
    expect(html).toContain(t.librariesScope);
    expect(html).toContain('docs/MATHLIB-SUBSET.md');
  });

  it('完整变体提供默认 wasm32、实验性 wasm64 手动切换、安全菜单浮层及有效失败恢复源', () => {
    const t = messagesFor('zh').playground;
    const html = renderLeanMarkup('zh', 'full', t);
    expect(html).toContain('data-role="runtime-arch"');
    expect(html).toContain('data-runtime-arch="wasm32"');
    expect(html).toContain('data-runtime-arch="wasm64"');
    expect(html).toContain(t.runtimeExperimentalWarning);
    expect(html).toContain('data-active="true"');
    expect((html.match(/data-role="menu-popover"/g) ?? []).length).toBe(3);
    expect(html).toContain('calc(100vw-24px)');
    expect(html).toContain('data-source="cdn"');
    expect(html).toContain('data-source="mirror"');
    expect(html).toContain('data-source="auto"');
    expect(html).not.toContain('data-source="github"');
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
