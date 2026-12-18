/**
 * 轻量多视口 UI 契约 E2E（不下载、不启动 102MB Lean WASM）。
 *
 * 覆盖手机（390×844）、平板竖屏（820×1180）、平板横屏（1024×768 / 1180×820 触屏）与桌面（1440×900），
 * 校验：页面零运行时错误、无根文档横向溢出、主标题唯一性、设置及编辑器下拉浮层不越界、触控工具栏显隐、下载源与 SSG/CLS。
 */
import { chromium } from 'playwright-core';

const port = Number(process.env.LEAN_GATEWAY_PORT ?? 4174);
const origin = `http://127.0.0.1:${port}`;
const channel =
  process.env.LEAN_E2E_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome');
const executablePath = process.env.LEAN_E2E_EXECUTABLE || undefined;

const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844, hasTouch: true },
  { name: 'tablet-narrow', width: 780, height: 1024, hasTouch: true },
  { name: 'tablet-portrait', width: 820, height: 1180, hasTouch: true },
  { name: 'tablet-landscape', width: 1024, height: 768, hasTouch: true },
  { name: 'tablet-landscape-wide', width: 1180, height: 820, hasTouch: true },
  { name: 'desktop', width: 1440, height: 900, hasTouch: false },
];

const ROUTES = [
  '/',
  '/zh/',
  '/zh/game',
  '/en/game',
  '/zh/game/tutorial-1',
  '/zh/game/stg-empty-subset',
  '/zh/game/logic-and-comm',
  '/zh/learn/what-is-lean',
  '/zh/challenges',
  '/en/challenges',
  '/zh/challenges/add-comm',
  '/zh/playground',
  '/en/playground',
  '/zh/reference',
  '/en/reference',
  '/zh/privacy',
  '/en/privacy',
];

const SSG_CHECK_PATHS = [
  '/zh/game',
  '/zh/game/stg-empty-subset',
  '/zh/game/logic-and-comm',
  '/zh/challenges/add-comm',
  '/zh/learn/what-is-lean',
  '/zh/playground',
  '/zh/privacy',
  '/en/learn/what-is-lean',
  '/en/playground',
  '/en/privacy',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForGateway = async () => {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`${origin}/__health`);
      if (response.ok) return;
    } catch {
      // 网关还没起来，继续等。
    }
    await sleep(200);
  }
  throw new Error(`gateway did not become ready on ${origin}`);
};

/**
 * 校验弹窗/浮层元素完整落在当前视口内部且宽度可见。
 * PR 2 修复 Playground 下拉菜单定位后，直接复用本函数断言 runtime-arch / libraries / panels。
 */
export const assertWithinViewport = async (page, selector, label) => {
  const box = await page.evaluate((sel) => {
    const el = globalThis.document.querySelector(sel);
    if (!el || el.hidden) return null;
    const rect = el.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
      vw: globalThis.window.innerWidth,
      vh: globalThis.window.innerHeight,
    };
  }, selector);

  if (!box) throw new Error(`${label} (${selector}) 未展开或不可见`);
  if (box.width <= 100 || box.height <= 0) {
    throw new Error(`${label} 尺寸异常: ${JSON.stringify(box)}`);
  }
  if (box.left < -1 || box.right > box.vw + 1) {
    throw new Error(`${label} 水平越出视口: ${JSON.stringify(box)}`);
  }
};

export const findTouchIssues = (report, label = 'page') => {
  const issues = [];
  for (const target of report.targets ?? []) {
    if (target.height < 43.5) {
      issues.push(
        `${label} 触控目标高度不足 44px: ${target.target} height=${target.height.toFixed(1)}px`,
      );
    }
    if (
      ['input', 'select', 'textarea'].includes(target.tag) &&
      target.fontSize > 0 &&
      target.fontSize < 16
    ) {
      issues.push(
        `${label} 输入框字号小于 16px 会触发 iOS 自动缩放: ${target.target} fontSize=${target.fontSize}px`,
      );
    }
  }
  return issues;
};

const collectTouchReport = (page) =>
  page.evaluate(() => {
    const doc = globalThis.document;
    const isVisible = (el) => {
      if (el.closest('.monaco-editor')) return false;
      const style = globalThis.getComputedStyle(el);
      if (Number(style.opacity) === 0) return false;
      const rect = el.getBoundingClientRect();
      return (
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        !el.hidden &&
        rect.width > 0 &&
        rect.height > 0
      );
    };
    const describe = (el) => {
      const role = el.dataset?.role ? `[data-role="${el.dataset.role}"]` : '';
      const id = el.id ? `#${el.id}` : '';
      const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
      return `${el.tagName.toLowerCase()}${role}${id}${text ? ` "${text}"` : ''}`;
    };
    const selector =
      'button, summary, input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]), select, textarea, a.inline-flex';
    const targets = [...doc.querySelectorAll(selector)].filter(isVisible).map((el) => {
      const rect = el.getBoundingClientRect();
      const style = globalThis.getComputedStyle(el);
      return {
        target: describe(el),
        tag: el.tagName.toLowerCase(),
        height: rect.height,
        fontSize: Number.parseFloat(style.fontSize) || 0,
      };
    });
    return { targets };
  });

const assertRootLayout = async (page, label) => {
  const layout = await page.evaluate(() => {
    const doc = globalThis.document;
    const h1s = [...doc.querySelectorAll('h1')];
    const nav = doc.querySelector('header nav');
    const vw = globalThis.window.innerWidth;
    const toBox = (el) => {
      const r = el.getBoundingClientRect();
      return {
        text: el.textContent?.trim() ?? '',
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
      };
    };
    const navLinks = [...doc.querySelectorAll('header nav a')].map(toBox);
    const controls = [...doc.querySelectorAll('#lang-switch, #theme-toggle, #settings-toggle')].map(
      toBox,
    );
    return {
      scrollWidth: doc.documentElement.scrollWidth,
      innerWidth: vw,
      h1Count: h1s.length,
      h1Text: h1s[0]?.textContent?.trim() ?? '',
      navScrollWidth: nav ? nav.scrollWidth : 0,
      navClientWidth: nav ? nav.clientWidth : 0,
      navLinks,
      controls,
    };
  });
  if (layout.scrollWidth > layout.innerWidth + 1) {
    throw new Error(
      `${label} 出现横向溢出: scrollWidth=${layout.scrollWidth} > innerWidth=${layout.innerWidth}`,
    );
  }
  if (layout.h1Count !== 1 || !layout.h1Text) {
    throw new Error(`${label} 主标题异常: ${JSON.stringify(layout)}`);
  }
  if (layout.navScrollWidth > layout.navClientWidth + 1) {
    throw new Error(
      `${label} 顶部导航栏出现水平裁切: navScrollWidth=${layout.navScrollWidth} > navClientWidth=${layout.navClientWidth}`,
    );
  }
  for (const link of layout.navLinks) {
    if (link.left < -1 || link.right > layout.innerWidth + 1) {
      throw new Error(
        `${label} 导航项 "${link.text}" 越出视口: ${JSON.stringify(link)} (vw=${layout.innerWidth})`,
      );
    }
    for (const ctrl of layout.controls) {
      const overlaps =
        link.left < ctrl.right - 1 &&
        link.right > ctrl.left + 1 &&
        link.top < ctrl.bottom - 1 &&
        link.bottom > ctrl.top + 1;
      if (overlaps) {
        throw new Error(
          `${label} 导航项 "${link.text}" 与顶部控件 "${ctrl.text}" 重叠: ${JSON.stringify({ link, ctrl })}`,
        );
      }
    }
  }
};

const main = async () => {
  await waitForGateway();
  const browser = await chromium.launch({ channel, executablePath, headless: true });
  const startedAt = Date.now();
  const stamp = () => `${((Date.now() - startedAt) / 1000).toFixed(1)}s`;

  try {
    for (const vp of VIEWPORTS) {
      const errors = [];
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: vp.hasTouch,
        locale: 'en-US',
        timezoneId: 'UTC',
        extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' },
      });

      // 强制省流模式 + 禁止自动下载，确保不会在轻量 UI E2E 里触发 102MB WASM 拉取。
      await context.addInitScript(() => {
        try {
          Object.defineProperty(globalThis.navigator, 'connection', {
            configurable: true,
            get: () => ({ saveData: true }),
          });
        } catch {
          // 忽略不可重定义的浏览器实现
        }
      });

      const page = await context.newPage();
      if (vp.hasTouch) {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
      }
      page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
      });

      for (const route of ROUTES) {
        await page.goto(`${origin}${route}`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('h1');
        // 给 async 挂载的视图（如 playground / lesson）一小段稳定窗口，避免只测到静态骨架。
        await page.waitForTimeout(150);
        await assertRootLayout(page, `${vp.name} ${route}`);

        // 校验设置弹出面板在当前视口下完整可见、不越界。
        await page.click('#settings-toggle');
        await assertWithinViewport(page, '#settings-panel', `${vp.name} ${route} 设置面板`);
        await page.click('#settings-toggle');

        if (vp.name === 'mobile') {
          const touchIssues = findTouchIssues(
            await collectTouchReport(page),
            `${vp.name} ${route}`,
          );
          if (touchIssues.length > 0) throw new Error(touchIssues.join('\n'));
        }

        if (route === '/zh/playground') {
          await page.waitForSelector('[data-role="editor"]');
          await page.waitForTimeout(100);

          for (const menuRole of ['runtime-arch', 'libraries', 'panels']) {
            await page.click(`[data-role="${menuRole}"] summary`);
            await assertWithinViewport(
              page,
              `[data-role="${menuRole}"] [data-role="menu-popover"]`,
              `${vp.name} ${menuRole} 菜单`,
            );
          }
          // 再次点击当前打开的 panels 收起，保持页面初始清洁状态。
          await page.click('[data-role="panels"] summary');

          const pgState = await page.evaluate(() => {
            const doc = globalThis.document;
            const mobileActions = doc.querySelector('[data-role="mobile-actions"]');
            const mobileActionsDisplay = mobileActions
              ? globalThis.getComputedStyle(mobileActions).display
              : null;
            const hasAssetSource = Boolean(doc.querySelector('#asset-source'));
            const failureSources = [
              ...doc.querySelectorAll('[data-role="load-failure-actions"] [data-source]'),
            ].map((btn) => btn.dataset.source);
            const hasRetryLoad = Boolean(
              doc.querySelector('[data-role="load-failure-actions"] [data-role="retry-load"]'),
            );
            const hasReloadPage = Boolean(
              doc.querySelector('[data-role="load-failure-actions"] [data-role="reload-page"]'),
            );
            return {
              mobileActionsDisplay,
              hasAssetSource,
              failureSources,
              hasRetryLoad,
              hasReloadPage,
            };
          });

          const expectMobileActions = vp.hasTouch || vp.width <= 1024;
          if (expectMobileActions && pgState.mobileActionsDisplay === 'none') {
            throw new Error(
              `${vp.name} 期望显示触控剪贴板栏 mobile-actions，实际 display=${pgState.mobileActionsDisplay}`,
            );
          }
          if (!expectMobileActions && pgState.mobileActionsDisplay !== 'none') {
            throw new Error(
              `${vp.name} 期望隐藏 mobile-actions，实际 display=${pgState.mobileActionsDisplay}`,
            );
          }
          if (pgState.hasAssetSource) {
            throw new Error(`${vp.name} 设置面板不应再渲染已失效的 #asset-source 下载源开关`);
          }
          if (
            pgState.failureSources.length > 0 ||
            !pgState.hasRetryLoad ||
            !pgState.hasReloadPage
          ) {
            throw new Error(`${vp.name} 失败恢复操作按钮异常: ${JSON.stringify(pgState)}`);
          }
        }
      }

      if (errors.length > 0) {
        throw new Error(`${vp.name} 发现浏览器错误:\n${errors.join('\n')}`);
      }
      console.log(`[${stamp()}] ${vp.name} (${vp.width}x${vp.height}) ${ROUTES.length} 条路由通过`);
      await context.close();
    }

    // 国内语言/时区单独跑一遍：此前所有档位都固定 en-US + UTC，导致「国内优先魔搭」的
    // 选源分支从未进入 CI。这里用轻量参数（saveData）只验证偏好写入与页面回显，不拉 102MB。
    const domesticContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
      extraHTTPHeaders: { 'Accept-Language': 'zh-CN,zh;q=0.9' },
    });
    await domesticContext.addInitScript(() => {
      try {
        Object.defineProperty(globalThis.navigator, 'connection', {
          configurable: true,
          get: () => ({ saveData: true }),
        });
      } catch {
        // 忽略不可重定义的浏览器实现
      }
    });
    const domesticPage = await domesticContext.newPage();
    const domesticErrors = [];
    domesticPage.on('pageerror', (err) => domesticErrors.push(`pageerror: ${err.message}`));
    domesticPage.on('console', (msg) => {
      if (msg.type() === 'error') domesticErrors.push(`console.error: ${msg.text()}`);
    });
    await domesticPage.goto(`${origin}/zh/playground?source=mirror`, {
      waitUntil: 'domcontentloaded',
    });
    // applySourcePreference 是异步写 CacheStorage；先等它真正落盘，再重载让设置面板读取。
    await domesticPage.waitForFunction(
      async () => {
        const cache = await globalThis.caches.open('lean-source');
        const hit = await cache.match('/__lean/source-preference');
        return hit ? (await hit.text()).trim() === 'mirror' : false;
      },
      undefined,
      { timeout: 10_000 },
    );
    await domesticPage.reload({ waitUntil: 'domcontentloaded' });
    await domesticPage.waitForSelector('[data-role="status"]');
    const domestic = await domesticPage.evaluate(() => ({
      hasAssetSource: Boolean(globalThis.document.querySelector('#asset-source')),
      state: globalThis.document.querySelector('[data-role="status"]')?.dataset.state ?? null,
      scrollWidth: globalThis.document.documentElement.scrollWidth,
      innerWidth: globalThis.window.innerWidth,
    }));
    await domesticContext.close();
    if (domestic.hasAssetSource) {
      throw new Error(`国内环境不应再渲染失效下载源开关: ${JSON.stringify(domestic)}`);
    }
    if (domestic.state === 'loading') {
      throw new Error(`国内环境在 saveData 下不应自动开始下载: ${JSON.stringify(domestic)}`);
    }
    if (domestic.scrollWidth > domestic.innerWidth + 1) {
      throw new Error(`国内环境出现横向溢出: ${JSON.stringify(domestic)}`);
    }
    if (domesticErrors.length > 0) {
      throw new Error(`国内环境发现浏览器错误:\n${domesticErrors.join('\n')}`);
    }
    console.log(`[${stamp()}] 国内语言/时区与 ?source=mirror 回显通过`);

    // 桌面端额外校验 SSG 水合标记、语言属性、根路径规范入口及 CLS < 0.05。
    const ssgContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'en-US',
      timezoneId: 'UTC',
      extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' },
    });
    await ssgContext.addInitScript(() => {
      globalThis.__uiCls = 0;
      new globalThis.PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) globalThis.__uiCls += entry.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    const ssgPage = await ssgContext.newPage();

    for (const checkPath of SSG_CHECK_PATHS) {
      await ssgPage.goto(`${origin}${checkPath}`, { waitUntil: 'load' });
      await ssgPage.waitForTimeout(300);
      const perf = await ssgPage.evaluate(() => ({
        lang: globalThis.document.documentElement.lang,
        ssg:
          globalThis.document.head
            .querySelector('meta[name="lean-ssg"]')
            ?.getAttribute('content') ?? '',
        cls: globalThis.__uiCls ?? 0,
      }));
      const expectedLang = checkPath.startsWith('/en/') ? 'en' : 'zh-CN';
      if (perf.lang !== expectedLang) {
        throw new Error(`${checkPath} <html lang> 期望 ${expectedLang}，实际为 "${perf.lang}"`);
      }
      if (perf.ssg !== checkPath) {
        throw new Error(`${checkPath} 缺少匹配的 SSG 标记，实际为 "${perf.ssg}"`);
      }
      if (perf.cls >= 0.05) {
        throw new Error(`${checkPath} 累积布局偏移过大: CLS=${perf.cls.toFixed(4)}`);
      }
    }

    await ssgPage.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
    await ssgPage.waitForSelector('h1');
    const root = await ssgPage.evaluate(() => {
      const h1Rect = globalThis.document.querySelector('h1')?.getBoundingClientRect();
      const demoRect = globalThis.document
        .querySelector('[data-role="home-demo"]')
        ?.getBoundingClientRect();
      const mainRect = globalThis.document.querySelector('main')?.getBoundingClientRect();
      const bodyFontSize = Number.parseFloat(
        globalThis.getComputedStyle(globalThis.document.body).fontSize,
      );
      return {
        path: globalThis.location.pathname,
        lang: globalThis.document.documentElement.lang,
        canonical: globalThis.document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
        vh: globalThis.window.innerHeight,
        mainWidth: mainRect ? mainRect.width : 0,
        bodyFontSize,
        h1Left: h1Rect ? h1Rect.left : 0,
        demoLeft: demoRect ? demoRect.left : 0,
        demoBottom: demoRect ? demoRect.bottom : 0,
      };
    });
    if (root.path !== '/') {
      throw new Error(`根路径不应被改写，实际路径为 ${root.path}`);
    }
    if (root.lang !== 'en') {
      throw new Error(`根路径 <html lang> 期望 en，实际为 "${root.lang}"`);
    }
    if (root.canonical !== 'https://criticalthinking.de5.net/') {
      throw new Error(
        `根路径 canonical 期望 https://criticalthinking.de5.net/，实际为 "${root.canonical}"`,
      );
    }
    if (root.mainWidth <= 1200) {
      throw new Error(`桌面宽屏主容器过窄: mainWidth=${root.mainWidth}px (期望 > 1200px)`);
    }
    if (root.bodyFontSize < 15) {
      throw new Error(`全局基准字号偏小: bodyFontSize=${root.bodyFontSize}px (期望 >= 15px)`);
    }
    if (root.demoLeft <= root.h1Left + 200 || root.demoBottom > root.vh) {
      throw new Error(
        `首页宽屏 Split Hero 异常（演示卡应并排在右侧且落在首屏内）: ${JSON.stringify(root)}`,
      );
    }
    await ssgContext.close();
    console.log(
      `[${stamp()}] SSG 标记 / 根路径规范入口 / CLS / 宽屏 Split Hero 校验通过 (main=${Math.round(root.mainWidth)}px, body=${root.bodyFontSize}px, demoBottom=${Math.round(root.demoBottom)}px/${root.vh}px)`,
    );

    // NNG 三栏桌面布局回归门禁：在 zero_mul（multiplication-2）展开 induction 说明书后，
    // 中间输入框必须紧贴当前目标正下方且留在首屏视口内，绝不被右侧栏撑到底部。
    const nngLayoutContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'zh-CN',
      timezoneId: 'UTC',
      extraHTTPHeaders: { 'Accept-Language': 'zh-CN,zh;q=0.9' },
    });
    await nngLayoutContext.addInitScript(() => {
      try {
        globalThis.localStorage.setItem('lean-nng-runtime-ack', 'dismissed');
      } catch {
        // 忽略不可写存储
      }
    });
    const nngLayoutPage = await nngLayoutContext.newPage();
    await nngLayoutPage.goto(`${origin}/zh/game/multiplication-2`, {
      waitUntil: 'domcontentloaded',
    });
    await nngLayoutPage.waitForSelector('[data-nng-tactic="induction"]');
    await nngLayoutPage.click('[data-nng-tactic="induction"]');
    await nngLayoutPage.waitForSelector('[data-role="nng-inventory-doc"]:not([hidden])');
    const nngMetrics = await nngLayoutPage.evaluate(() => {
      const timeline = globalThis.document
        .querySelector('[data-role="nng-timeline"]')
        ?.getBoundingClientRect();
      const form = globalThis.document
        .querySelector('[data-role="nng-step-form"]')
        ?.getBoundingClientRect();
      const rightPane = globalThis.document
        .querySelector('[data-role="nng-right-pane"]')
        ?.getBoundingClientRect();
      return {
        vh: globalThis.window.innerHeight,
        gap: timeline && form ? form.top - timeline.bottom : null,
        formBottom: form ? form.bottom : null,
        rightHeight: rightPane ? rightPane.height : null,
      };
    });
    await nngLayoutContext.close();
    if (nngMetrics.gap === null || nngMetrics.gap > 48) {
      throw new Error(
        `NNG 中间输入框被右侧栏撑离当前目标卡片: gap=${nngMetrics.gap}px (${JSON.stringify(nngMetrics)})`,
      );
    }
    if (nngMetrics.formBottom === null || nngMetrics.formBottom > nngMetrics.vh) {
      throw new Error(
        `NNG 中间输入框掉出桌面首屏视口: formBottom=${nngMetrics.formBottom}px > vh=${nngMetrics.vh}px`,
      );
    }
    console.log(
      `[${stamp()}] NNG 三栏首屏布局门禁通过 (gap=${Math.round(nngMetrics.gap)}px, formBottom=${Math.round(nngMetrics.formBottom)}px/${nngMetrics.vh}px)`,
    );
  } finally {
    await browser.close();
  }
};

main().catch((error) => {
  console.error('E2E UI ERROR:', error instanceof Error ? error.message : String(error));
  process.exit(2);
});
