/**
 * 速查表、英文路由、遥测端点与 SSG / 根路径规范 / CLS 检查。
 */
import type { Page } from 'playwright-core';
import { origin } from './browser.ts';

interface LayoutShiftEntry extends PerformanceEntry {
  hadRecentInput: boolean;
  value: number;
}

interface ClsGlobal {
  __e2eCls?: number;
}

export const runRouteAndSsgChecks = async (page: Page, stamp: () => string): Promise<void> => {
  await page.goto(`${origin}/zh/reference`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1');
  const referenceOk = await page.evaluate(() => {
    const title = globalThis.document.querySelector('h1')?.textContent ?? '';
    const text = globalThis.document.body.textContent ?? '';
    return title.includes('速查') && text.includes('grind') && text.includes('type mismatch');
  });
  if (!referenceOk) throw new Error('速查表页面没有正确渲染');

  await page.goto(`${origin}/en/reference`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1');
  const enOk = await page.evaluate(() => {
    const title = globalThis.document.querySelector('h1')?.textContent ?? '';
    const text = globalThis.document.body.textContent ?? '';
    return title.includes('Tactics') && text.includes('grind') && text.includes('type mismatch');
  });
  if (!enOk) throw new Error('英文速查表页面没有正确渲染');

  const telemetryStatus = await page.evaluate(async () => {
    const res = await fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ v: 1, events: [{ name: 'boot', ts: Date.now() }] }),
    });
    return res.status;
  });
  if (telemetryStatus !== 204) {
    throw new Error(`/api/telemetry 期望 204，实际 ${telemetryStatus}`);
  }

  await page.addInitScript(() => {
    const win = globalThis as unknown as ClsGlobal;
    win.__e2eCls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as LayoutShiftEntry;
        if (!shift.hadRecentInput) win.__e2eCls = (win.__e2eCls ?? 0) + shift.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  for (const checkPath of [
    '/zh/learn/what-is-lean',
    '/zh/playground',
    '/en/learn/what-is-lean',
    '/en/playground',
  ]) {
    await page.goto(`${origin}${checkPath}`, { waitUntil: 'load' });
    await page.waitForTimeout(400);
    const perf = await page.evaluate(() => ({
      lang: globalThis.document.documentElement.lang,
      ssg:
        globalThis.document.head.querySelector('meta[name="lean-ssg"]')?.getAttribute('content') ??
        '',
      h1: globalThis.document.querySelector('h1')?.textContent?.trim() ?? '',
      cls: (globalThis as unknown as ClsGlobal).__e2eCls ?? 0,
    }));
    const expectedLang = checkPath.startsWith('/en/') ? 'en' : 'zh-CN';
    if (perf.lang !== expectedLang) {
      throw new Error(`${checkPath} <html lang> 期望 ${expectedLang}，实际为 "${perf.lang}"`);
    }
    if (perf.ssg !== checkPath) {
      throw new Error(`${checkPath} 缺少匹配的 SSG 标记，实际为 "${perf.ssg}"`);
    }
    if (!perf.h1) throw new Error(`${checkPath} 主标题为空`);
    if (perf.cls >= 0.05) {
      throw new Error(`${checkPath} 累积布局偏移过大: CLS=${perf.cls.toFixed(4)}`);
    }
  }

  await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1');
  const root = await page.evaluate(() => ({
    path: globalThis.location.pathname,
    lang: globalThis.document.documentElement.lang,
    canonical: globalThis.document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
  }));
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
  console.log(`[${stamp()}] 速查表 / 英文路由 / 遥测端点 / 根路径规范入口 / SSG 与 CLS 校验正常`);
};
