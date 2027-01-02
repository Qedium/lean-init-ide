import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messagesFor } from '../i18n';
import { setAutoStart } from '../site/settings';
import { getThemePreference, setThemePreference } from '../site/theme';
import { bindLayout, LOCALE_DRAFT_STORAGE_KEY, renderLayout, resolveSwitchHref } from './layout';
import * as routePreload from '../i18n/route-preload';

const { clearRuntimeCache } = vi.hoisted(() => ({
  clearRuntimeCache: vi.fn(async () => undefined),
}));
vi.mock('../runtime/runtime-cache', () => ({ clearRuntimeCache }));

const setPath = (path: string) => window.history.replaceState({}, '', path);

const mount = (locale: 'zh' | 'en' = 'zh') => {
  document.body.innerHTML = renderLayout(locale, 'home', '<p id="probe">内容</p>');
  bindLayout(document.body, locale);
};

describe('页面骨架渲染', () => {
  beforeEach(() => {
    setThemePreference('system');
    setPath('/zh/learn/first-proof');
  });

  it('导航渲染五项并高亮当前页，且在中小屏使用 flex-wrap 而非隐藏滚动条裁切', () => {
    const t = messagesFor('zh');
    const html = renderLayout('zh', 'lesson', '');

    expect(html).toContain(t.nav.home);
    expect(html).toContain(t.nav.lesson);
    expect(html).toContain(t.nav.challenges);
    expect(html).toContain(t.nav.playground);
    expect(html).toContain(t.nav.reference);
    expect(html).toContain(`href="/zh/learn/what-is-lean"`);
    expect(html).toContain('href="/zh/challenges"');
    expect(html).toContain('href="/zh/reference"');
    expect(html).toContain('bg-accent-soft');
    document.body.innerHTML = html;
    const nav = document.body.querySelector('header nav');
    expect(nav?.className).toContain('flex-wrap');
    expect(nav?.className).not.toContain('overflow-x-auto');
  });

  it('挑战详情页让导航里的挑战入口保持高亮', () => {
    const html = renderLayout('zh', 'challenge', '');
    expect(html).toMatch(/bg-accent-soft[^>]*href="\/zh\/challenges"/);
  });

  it('语言切换保留当前路径的其余部分', () => {
    expect(renderLayout('zh', 'lesson', '')).toContain('href="/en/learn/first-proof"');

    setPath('/en/playground');
    expect(renderLayout('en', 'playground', '')).toContain('href="/zh/playground"');
  });

  it('语言切换保留练习页的 lesson 查询串', () => {
    setPath('/zh/playground?lesson=induction');
    expect(renderLayout('zh', 'playground', '')).toContain(
      'href="/en/playground?lesson=induction"',
    );
  });

  it('根路径下语言切换回到对应首页', () => {
    setPath('/zh');
    expect(renderLayout('zh', 'home', '')).toContain('href="/"');

    setPath('/');
    const enHome = renderLayout('en', 'home', '');
    expect(enHome).toContain('href="/zh/"');
    expect(enHome).toContain('href="/"');
  });

  it('语言切换 href 转义查询串与锚点中的 HTML 破坏字符，防止 DOM-XSS', () => {
    const html = renderLayout('zh', 'playground', '', {
      pathname: '/zh/playground',
      search: '?x="><img src=x onerror=alert(1)>',
      hash: '#"><svg data-xss=1>',
    });
    document.body.innerHTML = html;

    expect(document.body.querySelectorAll('img')).toHaveLength(0);
    expect(
      Array.from(document.body.querySelectorAll('svg')).every(
        (el) => el.closest('#theme-toggle, #settings-toggle') !== null,
      ),
    ).toBe(true);
    const link = document.body.querySelector<HTMLAnchorElement>('#lang-switch');
    expect(link?.getAttribute('href')).toBe(
      '/en/playground?x=%22%3E%3Cimg%20src=x%20onerror=alert(1)%3E#%22%3E%3Csvg%20data-xss=1%3E',
    );

    const multiParam = renderLayout('zh', 'playground', '', {
      pathname: '/zh/playground',
      search: '?lesson=induction&mode=1',
    });
    expect(multiParam).toContain('href="/en/playground?lesson=induction&amp;mode=1"');
    expect(
      resolveSwitchHref({ pathname: '/zh/playground', search: '?a=1&b=2', hash: '#top' }, 'zh'),
    ).toBe('/en/playground?a=1&b=2#top');

    setPath('/zh/playground?q=%22%3E%3Cimg%20src=x%3E');
    document.body.innerHTML = renderLayout('zh', 'playground', '');
    expect(document.body.querySelectorAll('img')).toHaveLength(0);
  });

  it('playground 页面让主区域撑满宽度，其余内容页使用 1600px 宽屏自适应容器', () => {
    const playground = renderLayout('zh', 'playground', '');
    const home = renderLayout('zh', 'home', '');

    expect(playground).toContain('max-w-none');
    expect(home).not.toContain('max-w-none');
    expect(home).toContain('max-w-[1600px]');
    expect(home).not.toContain('max-w-[1160px]');
  });

  it('内容被原样注入主区域', () => {
    expect(renderLayout('zh', 'home', '<p id="probe">内容</p>')).toContain(
      '<p id="probe">内容</p>',
    );
  });

  it('主题按钮同时带标签与当前偏好', () => {
    setThemePreference('dark');
    const t = messagesFor('zh');

    const html = renderLayout('zh', 'home', '');
    expect(html).toContain(`${t.theme.label} · ${t.theme.dark}`);
  });

  it('窄屏与平板头部保留图标、短语言标记和无障碍名称，且设置面板渲染新版下载源选择而不渲染旧版已失效开关', () => {
    const html = renderLayout('zh', 'home', '');

    expect(html).toContain('data-theme-icon');
    expect(html).toContain('data-theme-text');
    expect(html).toContain('max-[1024px]:size-11');
    expect(html).toContain('touch:min-h-11');
    expect(html).toContain('aria-label="设置"');
    expect(html).toContain('>EN<');
    expect(html).toContain('id="auto-start"');
    expect(html).toContain('id="clear-cache"');
    expect(html).not.toContain('id="asset-source"');
    expect(html).toContain('id="download-source"');
    expect(html).toContain('value="mirror"');
    expect(html).toContain('value="cdn"');
    expect(html).not.toContain('value="github"');
  });

  it('窄屏与平板头部保持层叠上下文，设置面板可在视口内滚动', () => {
    const html = renderLayout('zh', 'home', '');

    // static 会让 backdrop-filter 的层叠上下文压不住下面的编辑器。
    expect(html).toContain('max-[1024px]:relative');
    expect(html).toContain('max-[1024px]:max-h-[calc(100dvh-160px)]');
    expect(html).toContain('max-[1024px]:overflow-y-auto');
  });
});

describe('骨架交互绑定', () => {
  beforeEach(() => {
    localStorage.clear();
    setPath('/zh/');
    setThemePreference('system');
    clearRuntimeCache.mockClear();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('点击主题按钮切到下一个偏好并更新文案', () => {
    mount('zh');
    const button = document.body.querySelector<HTMLButtonElement>('#theme-toggle');
    expect(button).not.toBeNull();

    const before = button!.textContent;
    const previous = getThemePreference();
    button!.click();

    expect(getThemePreference()).not.toBe(previous);
    expect(button!.textContent).not.toBe(before);
  });

  it('设置面板可开合并同步 aria-expanded', () => {
    mount('zh');
    const toggle = document.body.querySelector<HTMLButtonElement>('#settings-toggle')!;
    const panel = document.body.querySelector<HTMLElement>('#settings-panel')!;

    expect(panel.hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    expect(panel.hidden).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    toggle.click();
    expect(panel.hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    expect(panel.hidden).toBe(false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(panel.hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    expect(panel.hidden).toBe(false);
    panel.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(panel.hidden).toBe(false);
    document.body
      .querySelector<HTMLElement>('#probe')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(panel.hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('自动启动开关回显已保存的偏好', () => {
    setAutoStart(true);
    mount('zh');

    expect(document.body.querySelector<HTMLInputElement>('#auto-start')!.checked).toBe(true);
  });

  it('切换开关会写回存储', () => {
    setAutoStart(false);
    mount('zh');
    const input = document.body.querySelector<HTMLInputElement>('#auto-start')!;
    const spy = vi.spyOn(Storage.prototype, 'setItem');

    input.checked = true;
    input.dispatchEvent(new Event('change'));

    expect(spy).toHaveBeenCalledWith('lean:auto-start', 'true');
  });

  it('设置面板可以清理运行时缓存并给出反馈', async () => {
    mount('zh');
    const button = document.body.querySelector<HTMLButtonElement>('#clear-cache')!;
    const status = document.body.querySelector<HTMLElement>('#clear-cache-status')!;

    expect(button.textContent).toContain(messagesFor('zh').settings.clearCache);
    expect(status.hidden).toBe(true);

    button.click();
    await vi.waitFor(() => expect(clearRuntimeCache).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(status.hidden).toBe(false));

    expect(status.textContent).toBe(messagesFor('zh').settings.clearCacheDone);
    expect(button.disabled).toBe(false);
    expect(button.textContent).toContain(messagesFor('zh').settings.clearCache);
  });

  it('清理缓存失败时提示失败并恢复按钮可点状态', async () => {
    clearRuntimeCache.mockRejectedValueOnce(new Error('storage blocked'));
    mount('en');
    const button = document.body.querySelector<HTMLButtonElement>('#clear-cache')!;
    const status = document.body.querySelector<HTMLElement>('#clear-cache-status')!;

    button.click();
    await vi.waitFor(() => expect(status.hidden).toBe(false));

    expect(status.textContent).toBe(messagesFor('en').settings.clearCacheFailed);
    expect(button.disabled).toBe(false);
    expect(button.textContent).toContain(messagesFor('en').settings.clearCache);
  });

  it('点击语言切换记住目标语言但不触发导航', () => {
    mount('zh');
    const link = document.body.querySelector<HTMLAnchorElement>('#lang-switch')!;
    const spy = vi.spyOn(Storage.prototype, 'setItem');

    // jsdom 会把 <a> 的默认行为当成真实导航并打印未实现警告。
    link.addEventListener('click', (event) => event.preventDefault(), {
      capture: true,
      once: true,
    });
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    expect(spy).toHaveBeenCalledWith('lean:locale', 'en');
  });

  it('把文档语言同步到当前 locale', () => {
    mount('en');
    expect(document.documentElement.lang).toBe('en');

    mount('zh');
    expect(document.documentElement.lang).toBe('zh-CN');
  });

  it('为当前激活导航项标记 aria-current="page" 并提供跳到主内容链接', () => {
    document.body.innerHTML = renderLayout('zh', 'reference', '<div id="probe">body</div>');
    bindLayout(document.body, 'zh');
    const skip = document.body.querySelector<HTMLAnchorElement>('[data-role="skip-link"]');
    const main = document.body.querySelector<HTMLElement>('#main');
    const activeLinks = [...document.body.querySelectorAll('header nav a[aria-current="page"]')];

    expect(skip?.getAttribute('href')).toBe('#main');
    expect(skip?.textContent).toBe(messagesFor('zh').nav.skipToContent);
    expect(main?.getAttribute('tabindex')).toBe('-1');
    expect(activeLinks).toHaveLength(1);
    expect(activeLinks[0]?.getAttribute('href')).toBe('/zh/reference');
  });

  it('悬停或聚焦导航链接时去重触发路由预取，且省流模式下跳过投机预取', () => {
    const preloadSpy = vi.spyOn(routePreload, 'preloadRouteContent').mockResolvedValue(undefined);
    const skipSpy = vi.spyOn(routePreload, 'shouldSkipSpeculativePreload').mockReturnValue(false);
    try {
      mount('zh');
      const lessonLink = document.body.querySelector<HTMLAnchorElement>(
        'header nav a[href="/zh/learn/what-is-lean"]',
      )!;
      lessonLink.dispatchEvent(new Event('pointerenter'));
      lessonLink.dispatchEvent(new Event('focusin'));
      expect(preloadSpy).toHaveBeenCalledTimes(1);
      expect(preloadSpy).toHaveBeenCalledWith('zh', 'lesson', { hasChallengeQuery: false });

      skipSpy.mockReturnValue(true);
      const gameLink = document.body.querySelector<HTMLAnchorElement>(
        'header nav a[href="/zh/game"]',
      )!;
      gameLink.dispatchEvent(new Event('pointerenter'));
      expect(preloadSpy).toHaveBeenCalledTimes(1);
    } finally {
      preloadSpy.mockRestore();
      skipSpy.mockRestore();
    }
  });

  it('语言切换保留可抓取 href 链接，并跨语言暂存与恢复编辑器草稿和已关闭的运行时提示', () => {
    sessionStorage.clear();
    setPath('/zh/playground?lesson=induction');
    document.body.innerHTML = renderLayout(
      'zh',
      'playground',
      `
        <div data-role="runtime-banner" hidden>运行时提示</div>
        <textarea id="editor-draft"></textarea>
        <input id="filter-query" type="text" />
      `,
    );
    bindLayout(document.body, 'zh');

    const link = document.body.querySelector<HTMLAnchorElement>('#lang-switch')!;
    expect(link.getAttribute('href')).toBe('/en/playground?lesson=induction');

    const textarea = document.body.querySelector<HTMLTextAreaElement>('#editor-draft')!;
    const input = document.body.querySelector<HTMLInputElement>('#filter-query')!;
    textarea.value = 'theorem demo : True := by trivial';
    input.value = 'Nat.add';

    link.addEventListener('click', (event) => event.preventDefault(), {
      capture: true,
      once: true,
    });
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    const savedRaw = sessionStorage.getItem(LOCALE_DRAFT_STORAGE_KEY);
    expect(savedRaw).not.toBeNull();

    setPath('/en/playground?lesson=induction');
    document.body.innerHTML = renderLayout(
      'en',
      'playground',
      `
        <div data-role="runtime-banner">Runtime notice</div>
        <textarea id="editor-draft"></textarea>
        <input id="filter-query" type="text" />
      `,
    );
    const inputEvents: string[] = [];
    document.body
      .querySelector<HTMLTextAreaElement>('#editor-draft')!
      .addEventListener('input', () => inputEvents.push('textarea'));
    bindLayout(document.body, 'en');

    expect(document.body.querySelector<HTMLTextAreaElement>('#editor-draft')!.value).toBe(
      'theorem demo : True := by trivial',
    );
    expect(document.body.querySelector<HTMLInputElement>('#filter-query')!.value).toBe('Nat.add');
    expect(document.body.querySelector<HTMLElement>('[data-role="runtime-banner"]')!.hidden).toBe(
      true,
    );
    expect(inputEvents).toEqual(['textarea']);
    expect(sessionStorage.getItem(LOCALE_DRAFT_STORAGE_KEY)).toBeNull();
  });

  it('恢复语言切换草稿时忽略非法选择器且绝不隐藏非提示栏元素', () => {
    setPath('/en/playground?lesson=induction');
    sessionStorage.setItem(
      LOCALE_DRAFT_STORAGE_KEY,
      JSON.stringify({
        routeKey: '/playground?lesson=induction',
        savedAt: Date.now(),
        fields: [],
        dismissedPrompts: [
          '[data-role="unclosed',
          'main',
          '#probe',
          '[data-role="runtime-banner"]',
        ],
      }),
    );
    document.body.innerHTML = renderLayout(
      'en',
      'playground',
      `
        <div data-role="runtime-banner">Runtime notice</div>
        <div id="probe">Visible content</div>
      `,
    );

    expect(() => bindLayout(document.body, 'en')).not.toThrow();
    expect(document.body.querySelector<HTMLElement>('[data-role="runtime-banner"]')!.hidden).toBe(
      true,
    );
    expect(document.body.querySelector<HTMLElement>('#probe')!.hidden).toBe(false);
    expect(document.body.querySelector<HTMLElement>('main')!.hidden).toBe(false);
  });

  it('跨路由时不误恢复语言切换草稿并清理过期键', () => {
    sessionStorage.setItem(
      LOCALE_DRAFT_STORAGE_KEY,
      JSON.stringify({
        routeKey: '/playground?lesson=other',
        savedAt: Date.now(),
        fields: [{ key: 'id:editor-draft', value: 'stale draft' }],
        dismissedPrompts: [],
      }),
    );
    setPath('/en/playground?lesson=induction');
    document.body.innerHTML = renderLayout(
      'en',
      'playground',
      '<textarea id="editor-draft"></textarea>',
    );
    bindLayout(document.body, 'en');

    expect(document.body.querySelector<HTMLTextAreaElement>('#editor-draft')!.value).toBe('');
    expect(sessionStorage.getItem(LOCALE_DRAFT_STORAGE_KEY)).toBeNull();
  });

  it('重复调用 bindLayout 时中止旧监听器，click 与 keydown 处理仅触发一次', () => {
    const addSpy = vi.spyOn(document, 'addEventListener');
    try {
      // 场景 1：重建 DOM 后再次 bindLayout，旧的 document 监听器不应再响应。
      mount('zh');
      const oldSignals = addSpy.mock.calls
        .filter(([type]) => type === 'click' || type === 'keydown')
        .map(([, , options]) => (options as AddEventListenerOptions | undefined)?.signal);
      expect(oldSignals).toHaveLength(2);
      expect(oldSignals.every((signal) => signal instanceof AbortSignal && !signal.aborted)).toBe(
        true,
      );

      const oldToggle = document.body.querySelector<HTMLButtonElement>('#settings-toggle')!;
      const oldPanel = document.body.querySelector<HTMLElement>('#settings-panel')!;
      oldToggle.click();
      expect(oldPanel.hidden).toBe(false);
      const oldSetAttr = vi.spyOn(oldToggle, 'setAttribute');
      const oldFocus = vi.spyOn(oldToggle, 'focus');

      mount('zh');
      expect(oldSignals.every((signal) => signal?.aborted === true)).toBe(true);

      const currentToggle = document.body.querySelector<HTMLButtonElement>('#settings-toggle')!;
      const currentPanel = document.body.querySelector<HTMLElement>('#settings-panel')!;
      const currentSetAttr = vi.spyOn(currentToggle, 'setAttribute');
      const currentFocus = vi.spyOn(currentToggle, 'focus');

      currentToggle.click();
      expect(currentPanel.hidden).toBe(false);
      expect(currentSetAttr).toHaveBeenCalledTimes(1);
      expect(currentSetAttr).toHaveBeenLastCalledWith('aria-expanded', 'true');

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(currentPanel.hidden).toBe(true);
      expect(currentFocus).toHaveBeenCalledTimes(1);
      expect(currentSetAttr).toHaveBeenCalledTimes(2);
      expect(currentSetAttr).toHaveBeenLastCalledWith('aria-expanded', 'false');
      expect(oldPanel.hidden).toBe(false);
      expect(oldSetAttr).not.toHaveBeenCalled();
      expect(oldFocus).not.toHaveBeenCalled();

      currentToggle.click();
      currentSetAttr.mockClear();
      document.body
        .querySelector<HTMLElement>('#probe')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(currentPanel.hidden).toBe(true);
      expect(currentSetAttr).toHaveBeenCalledTimes(1);
      expect(currentSetAttr).toHaveBeenCalledWith('aria-expanded', 'false');
      expect(oldPanel.hidden).toBe(false);
      expect(oldSetAttr).not.toHaveBeenCalled();

      // 场景 2：同一 DOM 节点重复调用 bindLayout，元素与 document 监听器均不叠加。
      bindLayout(document.body, 'en');
      bindLayout(document.body, 'en');
      currentSetAttr.mockClear();
      currentFocus.mockClear();

      currentToggle.click();
      expect(currentPanel.hidden).toBe(false);
      expect(currentSetAttr).toHaveBeenCalledTimes(1);
      expect(currentSetAttr).toHaveBeenLastCalledWith('aria-expanded', 'true');

      currentSetAttr.mockClear();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(currentPanel.hidden).toBe(true);
      expect(currentSetAttr).toHaveBeenCalledTimes(1);
      expect(currentSetAttr).toHaveBeenCalledWith('aria-expanded', 'false');
      expect(currentFocus).toHaveBeenCalledTimes(1);

      currentToggle.click();
      currentSetAttr.mockClear();
      document.body
        .querySelector<HTMLElement>('#probe')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(currentPanel.hidden).toBe(true);
      expect(currentSetAttr).toHaveBeenCalledTimes(1);
      expect(currentSetAttr).toHaveBeenCalledWith('aria-expanded', 'false');
    } finally {
      addSpy.mockRestore();
    }
  });
});

describe('download source selector', () => {
  it('设置面板渲染下载源下拉框并包含自动、魔搭镜像与同源 CDN 选项', () => {
    const zh = renderLayout('zh', 'playground', '<div>body</div>', { pathname: '/zh/playground' });
    expect(zh).toContain('id="download-source"');
    expect(zh).toContain('value=""');
    expect(zh).toContain('value="mirror"');
    expect(zh).toContain('value="cdn"');

    const en = renderLayout('en', 'playground', '<div>body</div>', { pathname: '/en/playground' });
    expect(en).toContain('id="download-source"');
    expect(en).toContain('ModelScope mirror (CN)');
    expect(en).toContain('Same-origin CDN (R2)');
  });

  it('顶栏毛玻璃保持高不透明度以减少浅色模式滚动透色', () => {
    document.body.innerHTML = renderLayout('en', 'home', '<p>hi</p>');
    const header = document.body.querySelector<HTMLElement>('header')!;
    expect(header.className).toContain('bg-bg/94');
    expect(header.className).toContain('backdrop-blur-md');
  });
});
