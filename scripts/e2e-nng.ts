/**
 * NNG 多视口 + 无障碍（a11y）E2E 门禁（不下载、不启动 102MB Lean WASM）。
 *
 * 覆盖手机（390×844）、平板竖屏（820×1180）与桌面（1440×900），
 * 校验多游戏大厅与单关舞台在零运行时错误、无横向溢出、主标题唯一、tab/combobox/aria-pressed 语义、
 * 交互控件可访问名称、图片 alt、重复 id 以及浮层/下拉不越界等契约。
 */
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import type { Page } from 'playwright-core';
import {
  channel,
  collectLayoutReport,
  collectTouchReport,
  createViewportSession,
  executablePath,
  findLayoutIssues,
  findPopoverIssue,
  findTouchIssues,
  origin,
  waitForGateway,
} from './lib/e2e-common.ts';

export { findLayoutIssues, findPopoverIssue, findTouchIssues };

export interface NngViewport {
  name: string;
  width: number;
  height: number;
  hasTouch: boolean;
}

export interface NngRoute {
  path: string;
  kind: 'hub' | 'level';
}

export interface ComboboxSnapshot {
  role: string;
  expanded: string;
  controls: string;
  controlsExists: boolean;
  label: string;
}

export interface A11ySnapshot {
  lang: string;
  h1Count: number;
  duplicateIds?: string[];
  unnamedInteractive?: string[];
  imagesWithoutAlt?: string[];
  tabsMissingAriaSelected?: string[];
  toggleButtonsMissingAriaPressed?: string[];
  combobox?: ComboboxSnapshot | null;
}

interface PopoverBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
  vw: number;
  vh: number;
}

export const NNG_VIEWPORTS: NngViewport[] = [
  { name: 'mobile', width: 390, height: 844, hasTouch: true },
  { name: 'tablet-portrait', width: 820, height: 1180, hasTouch: true },
  { name: 'desktop', width: 1440, height: 900, hasTouch: false },
];

export const NNG_ROUTES: NngRoute[] = [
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

const assertTouchTargets = async (page: Page, label: string): Promise<void> => {
  const issues = findTouchIssues(await collectTouchReport(page), label);
  if (issues.length > 0) throw new Error(issues.join('\n'));
};

export const findA11yIssues = (snapshot: A11ySnapshot, label = 'page'): string[] => {
  const issues: string[] = [];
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

const collectSnapshot = (page: Page): Promise<A11ySnapshot> =>
  page.evaluate(() => {
    const doc = globalThis.document;
    const isVisible = (el: Element): boolean => {
      const style = globalThis.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return (
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        !(el as HTMLElement).hidden &&
        rect.width > 0 &&
        rect.height > 0
      );
    };
    const labelOf = (el: Element): string => {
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
      const labelable = el as HTMLInputElement;
      const labels = labelable.labels
        ? [...labelable.labels].map((label) => label.textContent?.trim() ?? '')
        : [];
      if (labels.some(Boolean)) return labels.filter(Boolean).join(' ');
      const text = (el.textContent ?? '').trim();
      if (text) return text;
      const placeholder = (el.getAttribute('placeholder') ?? '').trim();
      if (placeholder) return placeholder;
      return (el.getAttribute('title') ?? '').trim();
    };
    const describe = (el: Element): string => {
      const role = (el as HTMLElement).dataset?.role;
      return `${el.tagName.toLowerCase()}${role ? `[data-role="${role}"]` : ''}${
        el.id ? `#${el.id}` : ''
      }`;
    };

    const h1s = [...doc.querySelectorAll('h1')].filter(isVisible);
    const allInteractive = [
      ...doc.querySelectorAll(
        'a[href], button, summary, input:not([type="hidden"]), select, textarea, [role="tab"], [role="button"]',
      ),
    ].filter(isVisible);
    const unnamedInteractive = allInteractive.filter((el) => !labelOf(el)).map(describe);

    const ids = [...doc.querySelectorAll('[id]')].map((el) => el.id);
    const counts = new Map<string, number>();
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

const collectLayout = (page: Page) => collectLayoutReport(page, { onlyVisibleH1: true });

const findPopoverBox = (page: Page, selector: string, label: string): Promise<PopoverBox | null> =>
  page
    .evaluate((sel) => {
      const el = globalThis.document.querySelector<HTMLElement>(sel);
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

const assertCleanSnapshot = async (page: Page, label: string): Promise<void> => {
  const layoutIssues = findLayoutIssues(await collectLayout(page), label);
  if (layoutIssues.length > 0) throw new Error(layoutIssues.join('\n'));
  const a11yIssues = findA11yIssues(await collectSnapshot(page), label);
  if (a11yIssues.length > 0) throw new Error(a11yIssues.join('\n'));
};

const verifyHub = async (page: Page, label: string): Promise<void> => {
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
  const activeWorld = page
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

const verifyLevel = async (page: Page, label: string, route: NngRoute): Promise<void> => {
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
        const el = globalThis.document.querySelector<HTMLElement>(
          '[data-role="nng-solution-code"]',
        );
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
      const el = globalThis.document.querySelector<HTMLElement>('[data-role="nng-editor-panel"]');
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

const main = async (): Promise<void> => {
  await waitForGateway();
  const browser = await chromium.launch({
    channel,
    ...(executablePath !== undefined ? { executablePath } : {}),
    headless: true,
  });
  const startedAt = Date.now();
  const stamp = (): string => `${((Date.now() - startedAt) / 1000).toFixed(1)}s`;

  try {
    for (const vp of NNG_VIEWPORTS) {
      const { context, page, errors } = await createViewportSession(browser, vp, {
        dismissNngRuntimeAck: true,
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
  main().catch((error: unknown) => {
    console.error('E2E NNG ERROR:', error instanceof Error ? error.message : String(error));
    process.exit(2);
  });
}
