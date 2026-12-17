/**
 * NNG 多视口 + 无障碍（a11y）E2E 门禁（不下载、不启动 102MB Lean WASM）。
 *
 * 覆盖手机（390×844）、平板竖屏（820×1180）与桌面（1440×900），
 * 校验多游戏大厅与单关舞台在零运行时错误、无横向溢出、主标题唯一、tab/combobox/aria-pressed 语义、
 * 交互控件可访问名称、图片 alt、重复 id 以及浮层/下拉不越界等契约。
 */
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const port = Number(process.env.LEAN_GATEWAY_PORT ?? 4174);
const origin = `http://127.0.0.1:${port}`;
const channel =
  process.env.LEAN_E2E_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome');
const executablePath = process.env.LEAN_E2E_EXECUTABLE || undefined;

export const NNG_VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844, hasTouch: true },
  { name: 'tablet-portrait', width: 820, height: 1180, hasTouch: true },
  { name: 'desktop', width: 1440, height: 900, hasTouch: false },
];

export const NNG_ROUTES = [
  { path: '/zh/game', kind: 'hub' },
  { path: '/en/game', kind: 'hub' },
  { path: '/zh/game/tutorial-1', kind: 'level' },
  { path: '/zh/game/tutorial-2', kind: 'level' },
  { path: '/zh/game/multiplication-2', kind: 'level' },
  { path: '/en/game/multiplication-2', kind: 'level' },
  { path: '/zh/game/addition-4', kind: 'level' },
  { path: '/zh/game/stg-empty-subset', kind: 'level' },
  { path: '/zh/game/logic-and-comm', kind: 'level' },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

const assertTouchTargets = async (page, label) => {
  const issues = findTouchIssues(await collectTouchReport(page), label);
  if (issues.length > 0) throw new Error(issues.join('\n'));
};

export const findA11yIssues = (snapshot, label = 'page') => {
  const issues = [];
  if (!snapshot.lang) {
    issues.push(`${label} 缺少 <html lang>`);
  }
  if (snapshot.h1Count !== 1) {
    issues.push(`${label} 可见主标题数量异常: ${snapshot.h1Count}`);
  }
  for (const id of snapshot.duplicateIds ?? []) {
    issues.push(`${label} 存在重复 id="${id}"`);
  }
  for (const item of snapshot.unnamedInteractive ?? []) {
    issues.push(`${label} 可交互元素缺少可访问名称: ${item}`);
  }
  for (const item of snapshot.imagesWithoutAlt ?? []) {
    issues.push(`${label} 图片缺少 alt 属性: ${item}`);
  }
  for (const item of snapshot.tabsMissingAriaSelected ?? []) {
    issues.push(`${label} tab 缺少 aria-selected: ${item}`);
  }
  for (const item of snapshot.toggleButtonsMissingAriaPressed ?? []) {
    issues.push(`${label} 切换按钮缺少 aria-pressed: ${item}`);
  }
  if (snapshot.combobox) {
    const combo = snapshot.combobox;
    if (combo.role !== 'combobox') {
      issues.push(`${label} 单步输入框 role 期望 combobox，实际为 "${combo.role}"`);
    }
    if (combo.expanded !== 'true' && combo.expanded !== 'false') {
      issues.push(`${label} 单步输入框缺少 aria-expanded`);
    }
    if (!combo.controls || !combo.controlsExists) {
      issues.push(`${label} 单步输入框 aria-controls 未指向存在的列表`);
    }
    if (!combo.label) {
      issues.push(`${label} 单步输入框缺少 aria-label`);
    }
  }
  return issues;
};

const collectSnapshot = (page) =>
  page.evaluate(() => {
    const doc = globalThis.document;
    const isVisible = (el) => {
      const style = globalThis.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return (
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        !el.hidden &&
        rect.width > 0 &&
        rect.height > 0
      );
    };
    const labelOf = (el) => {
      const aria = (el.getAttribute('aria-label') ?? '').trim();
      if (aria) return aria;
      const labelledBy = (el.getAttribute('aria-labelledby') ?? '').trim();
      if (labelledBy) {
        const text = labelledBy
          .split(/\s+/)
          .map((id) => doc.getElementById(id)?.textContent?.trim() ?? '')
          .filter(Boolean)
          .join(' ');
        if (text) return text;
      }
      const labels = el.labels
        ? [...el.labels].map((label) => label.textContent?.trim() ?? '')
        : [];
      if (labels.some(Boolean)) return labels.filter(Boolean).join(' ');
      const text = (el.textContent ?? '').trim();
      if (text) return text;
      const placeholder = (el.getAttribute('placeholder') ?? '').trim();
      if (placeholder) return placeholder;
      return (el.getAttribute('title') ?? '').trim();
    };
    const describe = (el) =>
      `${el.tagName.toLowerCase()}${el.dataset.role ? `[data-role="${el.dataset.role}"]` : ''}${
        el.id ? `#${el.id}` : ''
      }`;

    const h1s = [...doc.querySelectorAll('h1')].filter(isVisible);
    const allInteractive = [
      ...doc.querySelectorAll(
        'a[href], button, summary, input:not([type="hidden"]), select, textarea, [role="tab"], [role="button"]',
      ),
    ].filter(isVisible);
    const unnamedInteractive = allInteractive.filter((el) => !labelOf(el)).map(describe);

    const ids = [...doc.querySelectorAll('[id]')].map((el) => el.id);
    const counts = new Map();
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    const duplicateIds = [...counts.entries()].filter(([, count]) => count > 1).map(([id]) => id);

    const imagesWithoutAlt = [...doc.querySelectorAll('img')]
      .filter((img) => !img.hasAttribute('alt'))
      .map(describe);

    const tabsMissingAriaSelected = [...doc.querySelectorAll('[role="tab"]')]
      .filter(isVisible)
      .filter((el) => !['true', 'false'].includes(el.getAttribute('aria-selected') ?? ''))
      .map(describe);

    const toggleButtonsMissingAriaPressed = [
      ...doc.querySelectorAll(
        '[data-role="nng-mode-typewriter"], [data-role="nng-mode-editor"], [data-role="nng-goal-mode"]',
      ),
    ]
      .filter((el) => !['true', 'false'].includes(el.getAttribute('aria-pressed') ?? ''))
      .map(describe);

    const input = doc.querySelector('[data-role="nng-step-input"]');
    const combobox = input
      ? {
          role: input.getAttribute('role') ?? '',
          expanded: input.getAttribute('aria-expanded') ?? '',
          controls: input.getAttribute('aria-controls') ?? '',
          controlsExists: Boolean(
            (input.getAttribute('aria-controls') ?? '') &&
            doc.getElementById(input.getAttribute('aria-controls') ?? ''),
          ),
          label: (input.getAttribute('aria-label') ?? '').trim(),
        }
      : null;

    return {
      lang: doc.documentElement.lang,
      h1Count: h1s.length,
      duplicateIds,
      unnamedInteractive,
      imagesWithoutAlt,
      tabsMissingAriaSelected,
      toggleButtonsMissingAriaPressed,
      combobox,
    };
  });

const collectLayout = (page) =>
  page.evaluate(() => {
    const doc = globalThis.document;
    const h1s = [...doc.querySelectorAll('h1')].filter((el) => !el.hidden);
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

const findPopoverBox = (page, selector, label) =>
  page
    .evaluate((sel) => {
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
    }, selector)
    .then((box) => {
      const issue = findPopoverIssue(box, label);
      if (issue) throw new Error(issue);
      return box;
    });

const assertCleanSnapshot = async (page, label) => {
  const layoutIssues = findLayoutIssues(await collectLayout(page), label);
  if (layoutIssues.length > 0) throw new Error(layoutIssues.join('\n'));
  const a11yIssues = findA11yIssues(await collectSnapshot(page), label);
  if (a11yIssues.length > 0) throw new Error(a11yIssues.join('\n'));
};

const verifyHub = async (page, label) => {
  const gameTabs = page.locator('[data-nng-game-tab]');
  if ((await gameTabs.count()) !== 3) {
    throw new Error(`${label} 游戏 Tab 数量异常: ${await gameTabs.count()}`);
  }
  const secondTab = gameTabs.nth(1);
  await secondTab.click();
  if ((await secondTab.getAttribute('aria-selected')) !== 'true') {
    throw new Error(`${label} 切换游戏后 aria-selected 未更新`);
  }
  const visibleSections = await page.locator('[data-nng-game-section]:not([hidden])').count();
  if (visibleSections !== 1) {
    throw new Error(`${label} 游戏分区应聚焦 1 个，实际可见 ${visibleSections} 个`);
  }
  const activeWorld = await page
    .locator('[data-nng-game-section]:not([hidden]) [data-nng-world-tab]')
    .nth(1);
  if ((await activeWorld.count()) > 0) {
    await activeWorld.click();
    const visibleWorlds = await page
      .locator('[data-nng-game-section]:not([hidden]) [data-nng-world]:not([hidden])')
      .count();
    if (visibleWorlds !== 1) {
      throw new Error(`${label} 世界目录应聚焦 1 个世界面板，实际可见 ${visibleWorlds} 个`);
    }
  }
};

const verifyLevel = async (page, label, route) => {
  if (route.path.includes('tutorial-2')) {
    const nextHint = page.locator('[data-role="nng-next-hint"]');
    if ((await nextHint.count()) > 0) {
      await nextHint.click();
      const hiddenItems = await page.locator('[data-nng-hint-item][hidden]').count();
      if (hiddenItems !== 0) {
        throw new Error(`${label} 展开全部提示后仍有隐藏提示项: ${hiddenItems}`);
      }
    }
    const solutionBtn = page.locator('[data-role="nng-toggle-solution"]');
    if ((await solutionBtn.count()) > 0) {
      await solutionBtn.click();
      const visible = await page.evaluate(() => {
        const el = globalThis.document.querySelector('[data-role="nng-solution-code"]');
        return Boolean(el && !el.hidden);
      });
      if (!visible) throw new Error(`${label} 参考解法未展开`);
    }
  }

  if (route.path.includes('multiplication-2')) {
    const tactic = page.locator('[data-nng-tactic="induction"]');
    if ((await tactic.count()) > 0) {
      await tactic.click();
      await page.waitForSelector('[data-role="nng-inventory-doc"]:not([hidden])');
      await findPopoverBox(page, '[data-role="nng-inventory-doc"]', `${label} 战术说明书`);
      const close = page.locator('[data-role="nng-doc-close"]');
      if ((await close.count()) > 0) await close.click();
    }
    const goalMode = page.locator('[data-role="nng-goal-mode"]');
    const before = await goalMode.getAttribute('aria-pressed');
    await goalMode.click();
    const after = await goalMode.getAttribute('aria-pressed');
    if (before === after) throw new Error(`${label} Goal 模式切换后 aria-pressed 未变化`);
    await goalMode.click();
    await page.locator('[data-role="nng-mode-editor"]').click();
    const editorVisible = await page.evaluate(() => {
      const el = globalThis.document.querySelector('[data-role="nng-editor-panel"]');
      return Boolean(el && !el.hidden);
    });
    if (!editorVisible) throw new Error(`${label} 切换到编辑模式后编辑面板未显示`);
    await page.locator('[data-role="nng-mode-typewriter"]').click();
  }

  if (route.path.includes('addition-4')) {
    const input = page.locator('[data-role="nng-step-input"]');
    await input.fill('rw [add');
    await page.waitForSelector('[data-role="nng-step-autocomplete"]:not([hidden])');
    if ((await input.getAttribute('aria-expanded')) !== 'true') {
      throw new Error(`${label} 自动补全展开后 aria-expanded 未同步为 true`);
    }
    await findPopoverBox(page, '[data-role="nng-step-autocomplete"]', `${label} 自动补全列表`);
    await input.press('Escape');
    if ((await input.getAttribute('aria-expanded')) !== 'false') {
      throw new Error(`${label} Escape 后 aria-expanded 未收起`);
    }
  }
};

const main = async () => {
  await waitForGateway();
  const browser = await chromium.launch({ channel, executablePath, headless: true });
  const startedAt = Date.now();
  const stamp = () => `${((Date.now() - startedAt) / 1000).toFixed(1)}s`;

  try {
    for (const vp of NNG_VIEWPORTS) {
      const errors = [];
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: vp.hasTouch,
        locale: 'en-US',
        timezoneId: 'UTC',
        extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' },
      });

      // 强制省流 + 标记已忽略首次 runtime 提示，避免轻量 E2E 触发 102MB WASM 下载。
      await context.addInitScript(() => {
        try {
          Object.defineProperty(globalThis.navigator, 'connection', {
            configurable: true,
            get: () => ({ saveData: true }),
          });
        } catch {
          // 忽略不可重定义的浏览器实现
        }
        try {
          globalThis.localStorage.setItem('lean-nng-runtime-ack', 'dismissed');
        } catch {
          // 忽略不可写存储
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

      for (const route of NNG_ROUTES) {
        const label = `${vp.name} ${route.path}`;
        await page.goto(`${origin}${route.path}`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('h1');
        await page.waitForTimeout(150);
        await assertCleanSnapshot(page, label);

        if (route.kind === 'hub') {
          await verifyHub(page, label);
        } else {
          await verifyLevel(page, label, route);
        }
        await assertCleanSnapshot(page, `${label} 交互后`);
        if (vp.name === 'mobile') {
          await assertTouchTargets(page, `${label} 交互后`);
        }
      }

      if (errors.length > 0) {
        throw new Error(`${vp.name} 发现浏览器错误:\n${errors.join('\n')}`);
      }
      console.log(
        `[${stamp()}] ${vp.name} (${vp.width}x${vp.height}) ${NNG_ROUTES.length} 条 NNG 路由与无障碍检查通过`,
      );
      await context.close();
    }
  } finally {
    await browser.close();
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error('E2E NNG ERROR:', error instanceof Error ? error.message : String(error));
    process.exit(2);
  });
}
