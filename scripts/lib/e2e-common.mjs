/**
 * 轻量多视口 E2E 共享辅助：复用 `scripts/e2e/browser.mjs` 网关/浏览器原语，
 * 汇总布局检查、触控目标检查、浮层越界校验与多视口上下文初始化逻辑。
 */
export { channel, executablePath, origin, port, sleep, waitForGateway } from '../e2e/browser.mjs';

export const findPopoverIssue = (box, label) => {
  if (!box) return `${label} 未展开或不可见`;
  if (box.width <= 100 || box.height <= 0) {
    return `${label} 尺寸异常: ${JSON.stringify(box)}`;
  }
  if (box.left < -1 || box.right > box.vw + 1) {
    return `${label} 水平越出视口: ${JSON.stringify(box)}`;
  }
  return null;
};

export const readPopoverBox = (page, selector) =>
  page.evaluate((sel) => {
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

export const collectTouchReport = (page) =>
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

export const collectLayoutReport = (page, { onlyVisibleH1 = false } = {}) =>
  page.evaluate((filterHidden) => {
    const doc = globalThis.document;
    const h1s = [...doc.querySelectorAll('h1')].filter((el) => !filterHidden || !el.hidden);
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
  }, onlyVisibleH1);

export const findLayoutIssues = (report, label = 'page') => {
  const issues = [];
  if (report.scrollWidth > report.innerWidth + 1) {
    issues.push(
      `${label} 出现横向溢出: scrollWidth=${report.scrollWidth} > innerWidth=${report.innerWidth}`,
    );
  }
  if (report.h1Count !== 1 || !report.h1Text) {
    issues.push(
      `${label} 主标题异常: ${JSON.stringify({ h1Count: report.h1Count, h1Text: report.h1Text })}`,
    );
  }
  if (report.navScrollWidth > report.navClientWidth + 1) {
    issues.push(
      `${label} 顶部导航栏出现水平裁切: navScrollWidth=${report.navScrollWidth} > navClientWidth=${report.navClientWidth}`,
    );
  }
  for (const link of report.navLinks ?? []) {
    if (link.left < -1 || link.right > report.innerWidth + 1) {
      issues.push(
        `${label} 导航项 "${link.text}" 越出视口: ${JSON.stringify(link)} (vw=${report.innerWidth})`,
      );
    }
    for (const ctrl of report.controls ?? []) {
      const overlaps =
        link.left < ctrl.right - 1 &&
        link.right > ctrl.left + 1 &&
        link.top < ctrl.bottom - 1 &&
        link.bottom > ctrl.top + 1;
      if (overlaps) {
        issues.push(
          `${label} 导航项 "${link.text}" 与顶部控件 "${ctrl.text}" 重叠: ${JSON.stringify({ link, ctrl })}`,
        );
      }
    }
  }
  return issues;
};

export const createViewportSession = async (browser, vp, { dismissNngRuntimeAck = false } = {}) => {
  const errors = [];
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    hasTouch: vp.hasTouch,
    locale: 'en-US',
    timezoneId: 'UTC',
    extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' },
  });

  // 强制省流模式，避免轻量 UI E2E 触发 102MB WASM 下载。
  await context.addInitScript((dismissAck) => {
    try {
      Object.defineProperty(globalThis.navigator, 'connection', {
        configurable: true,
        get: () => ({ saveData: true }),
      });
    } catch {
      // 忽略不可重定义的浏览器实现
    }
    if (dismissAck) {
      try {
        globalThis.localStorage.setItem('lean-nng-runtime-ack', 'dismissed');
      } catch {
        // 忽略不可写存储
      }
    }
  }, dismissNngRuntimeAck);

  const page = await context.newPage();
  if (vp.hasTouch) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  }
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  return { context, page, errors };
};
