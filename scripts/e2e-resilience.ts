/**
 * 轻量级容灾 E2E（不下载 102MB Lean 运行时）：
 * - 真实离线（context.setOffline(true)）与过期 JS chunk 404 的启动兜底卡；
 * - 通过真实 page.route 注入 CDN 503 / 429 / HTML 回退 / 超时 / 断网，校验 fetchVerifiedAsset 重试与错误文案；
 * - 非隔离态（去除 COOP/COEP）兼容提示；
 * - NNG Typewriter timelineEntries 刷新恢复、starterHash 校验与 resetLevel 清理。
 */
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';
import { channel, executablePath, origin, sleep, waitForGateway } from './lib/e2e-common.ts';

export interface ShellAsset {
  body: string;
  contentType: string;
}

export interface ShellAssets {
  pageUrl: string;
  html: string;
  assets: Map<string, ShellAsset>;
}

export interface BootCard {
  kind: string;
  title: string;
  detail?: string;
  error?: string;
  hasReload: boolean;
  reloadText?: string;
}

interface AssetMeta {
  name: string;
  bytes: number;
  sha256: string;
}

interface FetchVerifiedArgs {
  asset: AssetMeta;
  candidateUrl: string;
  retries: number;
  baseDelayMs?: number;
  timeoutMs: number;
}

type FetchVerifiedResult = { ok: true; text: string } | { ok: false; message: string };

interface ResilienceGlobals {
  __fetchVerifiedAsset?: (options: {
    asset: AssetMeta;
    candidateUrls: string[];
    cacheUrl: string;
    fetchImpl: typeof fetch;
    retries: number;
    baseDelayMs: number;
    timeoutMs: number;
    stallTimeoutMs: number;
  }) => Promise<Uint8Array>;
}

const TIMELINE_KEY = 'lean-init-ide:nng-timeline:v1:tutorial-1';

export const sha256Hex = (bytes: Uint8Array): string =>
  createHash('sha256').update(bytes).digest('hex');

/** 抓取目标页面 HTML 与入口脚本及其静态依赖，用于离线场景下仍能启动应用主入口。 */
export const loadShellAssets = async (path: string): Promise<ShellAssets> => {
  const pageUrl = `${origin}${path}`;
  const response = await fetch(pageUrl);
  if (!response.ok) throw new Error(`无法获取页面 ${path}: HTTP ${response.status}`);
  const html = await response.text();
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g)]
    .map((match) => match[1])
    .filter((src): src is string => src !== undefined);
  const assets = new Map<string, ShellAsset>();
  const collect = async (url: string): Promise<void> => {
    if (assets.has(url)) return;
    const assetResponse = await fetch(url);
    if (!assetResponse.ok) return;
    const body = await assetResponse.text();
    assets.set(url, {
      body,
      contentType: assetResponse.headers.get('content-type') ?? 'text/javascript; charset=utf-8',
    });
    for (const match of body.matchAll(/\bfrom\s*["']\.\/([^"']+\.js)["']/g)) {
      if (match[1]) await collect(new URL(match[1], url).href);
    }
  };
  for (const src of scripts) {
    await collect(new URL(src, origin).href);
  }
  return { pageUrl, html, assets };
};

export const findBootCardIssue = (
  card: BootCard | null,
  kind: string,
  locale: string,
): string | null => {
  if (!card) return '未渲染启动兜底卡';
  if (card.kind !== kind) return `兜底卡类型期望 ${kind}，实际 ${card.kind}`;
  const expectedTitle = locale === 'en' ? 'offline' : '离线';
  if (kind === 'offline' && !card.title.includes(expectedTitle)) {
    return `离线兜底卡文案未本地化: ${card.title}`;
  }
  if (kind === 'stale-chunk' && !card.title) return '过期 chunk 兜底卡缺少标题';
  if (!card.hasReload) return '启动兜底卡缺少一键刷新按钮';
  return null;
};

const assertBootFallback = async (page: Page, kind: string, locale: string): Promise<BootCard> => {
  await page.waitForSelector('[data-role="boot-fallback"]', { timeout: 15_000 });
  const card = await page.evaluate(() => {
    const el = globalThis.document.querySelector('[data-role="boot-fallback"]');
    const reload = el?.querySelector<HTMLElement>('[data-role="boot-reload"]');
    return {
      kind: el?.getAttribute('data-kind') ?? '',
      title: el?.querySelector('h1')?.textContent ?? '',
      detail: el?.querySelector('[data-role="boot-fallback-detail"]')?.textContent ?? '',
      error: el?.querySelector('[data-role="boot-fallback-error"]')?.textContent ?? '',
      hasReload: Boolean(reload) && !reload?.hidden,
      reloadText: reload?.textContent ?? '',
    };
  });
  const issue = findBootCardIssue(card, kind, locale);
  if (issue) throw new Error(`${issue}: ${JSON.stringify(card)}`);
  return card;
};

const runBootFallbackChecks = async (browser: Browser): Promise<void> => {
  // 1. 真实离线 + 入口脚本被浏览器缓存/路由满足，动态 chunk 因断网失败 -> 离线兜底卡。
  const shell = await loadShellAssets('/zh/privacy');
  const offlineContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    extraHTTPHeaders: { 'Accept-Language': 'zh-CN,zh;q=0.9' },
  });
  await offlineContext.setOffline(true);
  const offlinePage = await offlineContext.newPage();
  await offlinePage.route('**/*', async (route) => {
    const url = route.request().url();
    if (url === shell.pageUrl) {
      return route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: shell.html,
      });
    }
    const asset = shell.assets.get(url);
    if (asset) {
      return route.fulfill({ status: 200, contentType: asset.contentType, body: asset.body });
    }
    if (url.startsWith(`${origin}/assets/`)) return route.abort('failed');
    return route.continue().catch(() => undefined);
  });
  await offlinePage.goto(shell.pageUrl, { waitUntil: 'domcontentloaded' });
  await assertBootFallback(offlinePage, 'offline', 'zh');
  console.log('[resilience] 离线启动兜底卡通过');
  await offlineContext.close();

  // 2. 过期 JS chunk 404 -> 本地化刷新提示与一键刷新。
  const staleContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'en-US',
    timezoneId: 'UTC',
    extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' },
  });
  const stalePage = await staleContext.newPage();
  const staleShell = await loadShellAssets('/en/privacy');
  let documentRequests = 0;
  stalePage.on('request', (request) => {
    if (request.isNavigationRequest() && request.url() === staleShell.pageUrl)
      documentRequests += 1;
  });
  await stalePage.route('**/*', async (route) => {
    const url = route.request().url();
    if (url === staleShell.pageUrl) {
      return route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: staleShell.html,
      });
    }
    const asset = staleShell.assets.get(url);
    if (asset) {
      return route.fulfill({ status: 200, contentType: asset.contentType, body: asset.body });
    }
    if (url.startsWith(`${origin}/assets/`)) {
      return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing chunk' });
    }
    return route.continue();
  });
  await stalePage.goto(staleShell.pageUrl, { waitUntil: 'domcontentloaded' });
  const staleCard = await assertBootFallback(stalePage, 'stale-chunk', 'en');
  if (!/refresh/i.test(staleCard.reloadText ?? '')) {
    throw new Error(`英文过期 chunk 刷新按钮文案异常: ${staleCard.reloadText}`);
  }
  const beforeReload = documentRequests;
  await stalePage.click('[data-role="boot-reload"]');
  const reloadDeadline = Date.now() + 5_000;
  while (Date.now() < reloadDeadline && documentRequests <= beforeReload) {
    await sleep(50);
  }
  if (documentRequests <= beforeReload) throw new Error('点击刷新按钮未触发页面重新加载');
  console.log('[resilience] 过期 JS chunk 404 兜底与一键刷新通过');
  await staleContext.close();
};

const callFetchVerified = (page: Page, args: FetchVerifiedArgs): Promise<FetchVerifiedResult> =>
  page.evaluate(async (input) => {
    try {
      const fn = (globalThis as unknown as ResilienceGlobals).__fetchVerifiedAsset;
      if (typeof fn !== 'function') throw new Error('__fetchVerifiedAsset handle missing');
      const bytes = await fn({
        asset: input.asset,
        candidateUrls: [input.candidateUrl],
        cacheUrl: input.candidateUrl,
        fetchImpl: fetch,
        retries: input.retries,
        baseDelayMs: input.baseDelayMs ?? 1,
        timeoutMs: input.timeoutMs,
        stallTimeoutMs: 0,
      });
      return { ok: true as const, text: new TextDecoder().decode(bytes) };
    } catch (error) {
      return {
        ok: false as const,
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }, args);

const runCdnFaultChecks = async (browser: Browser): Promise<void> => {
  const payload = new TextEncoder().encode('resilience-payload-ok');
  const asset: AssetMeta = {
    name: 'resilience.bin',
    bytes: payload.byteLength,
    sha256: sha256Hex(payload),
  };
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: 'en-US',
    timezoneId: 'UTC',
    extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' },
  });
  const page = await context.newPage();
  await page.goto(`${origin}/zh/privacy?debug`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => typeof (globalThis as unknown as ResilienceGlobals).__fetchVerifiedAsset === 'function',
  );

  for (const status of [503, 429]) {
    const path = `/cdn/resilience-${status}.bin`;
    let calls = 0;
    await page.route(`**${path}*`, async (route) => {
      calls += 1;
      if (calls === 1) {
        return route.fulfill({ status, contentType: 'text/plain', body: 'fault' });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/octet-stream',
        body: Buffer.from(payload),
      });
    });
    const result = await callFetchVerified(page, {
      asset,
      candidateUrl: path,
      retries: 1,
      timeoutMs: 5_000,
    });
    await page.unroute(`**${path}*`);
    if (!result.ok || result.text !== 'resilience-payload-ok' || calls !== 2) {
      throw new Error(`CDN ${status} 重试恢复失败: ${JSON.stringify({ result, calls })}`);
    }
  }
  console.log('[resilience] CDN 503 / 429 指数退避重试通过');

  const htmlPath = '/cdn/resilience-html.bin';
  await page.route(`**${htmlPath}*`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><html><body>SPA fallback</body></html>',
    }),
  );
  const htmlResult = await callFetchVerified(page, {
    asset,
    candidateUrl: htmlPath,
    retries: 1,
    timeoutMs: 5_000,
  });
  await page.unroute(`**${htmlPath}*`);
  if (htmlResult.ok || !/SPA HTML fallback/.test(htmlResult.message)) {
    throw new Error(`CDN HTML 回退未拦截: ${JSON.stringify(htmlResult)}`);
  }
  if (/[\u4e00-\u9fff]/.test(htmlResult.message)) {
    throw new Error(`资产失败错误信息不应泄漏中文: ${htmlResult.message}`);
  }

  const timeoutPath = '/cdn/resilience-timeout.bin';
  await page.route(`**${timeoutPath}*`, async (route) => {
    await sleep(600);
    return route.fulfill({ status: 200, body: Buffer.from(payload) }).catch(() => undefined);
  });
  const timeoutResult = await callFetchVerified(page, {
    asset,
    candidateUrl: timeoutPath,
    retries: 0,
    timeoutMs: 120,
  });
  await page.unroute(`**${timeoutPath}*`);
  if (timeoutResult.ok || !/timeout after/i.test(timeoutResult.message)) {
    throw new Error(`CDN 超时未中止: ${JSON.stringify(timeoutResult)}`);
  }
  console.log('[resilience] CDN HTML 回退与超时中止通过');

  await context.setOffline(true);
  const offlineResult = await callFetchVerified(page, {
    asset,
    candidateUrl: '/cdn/resilience-offline.bin',
    retries: 0,
    timeoutMs: 2_000,
  });
  await context.setOffline(false);
  if (offlineResult.ok || !/failed from all sources/i.test(offlineResult.message)) {
    throw new Error(`真实断网 fetchVerifiedAsset 失败异常: ${JSON.stringify(offlineResult)}`);
  }
  await context.close();
  console.log('[resilience] 真实断网资产下载失败通过');
};

const runNonIsolatedCheck = async (browser: Browser): Promise<void> => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    extraHTTPHeaders: { 'Accept-Language': 'zh-CN,zh;q=0.9' },
  });
  await context.addInitScript(() => {
    try {
      Object.defineProperty(globalThis.navigator, 'connection', {
        configurable: true,
        get: () => ({ saveData: true }),
      });
    } catch {
      // 忽略不可重定义实现。
    }
  });
  const page = await context.newPage();
  await page.route('**/zh/playground', async (route) => {
    const response = await route.fetch();
    const headers = { ...response.headers() };
    delete headers['cross-origin-opener-policy'];
    delete headers['cross-origin-embedder-policy'];
    await route.fulfill({ response, headers });
  });
  await page.goto(`${origin}/zh/playground`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-role="start"]');
  const isolated = await page.evaluate(() => globalThis.crossOriginIsolated === true);
  if (isolated) throw new Error('去除 COOP/COEP 后页面仍处于跨源隔离态');
  await page.click('[data-role="start"]');
  await page.waitForSelector('[data-role="load-failure"]:not([hidden])', { timeout: 15_000 });
  const state = await page.evaluate(() => ({
    title: globalThis.document.querySelector('[data-role="load-failure-title"]')?.textContent ?? '',
    detail:
      globalThis.document.querySelector('[data-role="load-failure-detail"]')?.textContent ?? '',
  }));
  if (!state.title.includes('无法启动 Lean') || !state.detail.includes('跨源隔离')) {
    throw new Error(`非隔离态兼容提示不符合预期: ${JSON.stringify(state)}`);
  }
  await context.close();
  console.log('[resilience] 非隔离态兼容提示通过');
};

const runTimelinePersistenceCheck = async (browser: Browser): Promise<void> => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    extraHTTPHeaders: { 'Accept-Language': 'zh-CN,zh;q=0.9' },
  });
  await context.addInitScript(() => {
    try {
      Object.defineProperty(globalThis.navigator, 'connection', {
        configurable: true,
        get: () => ({ saveData: true }),
      });
    } catch {
      // 忽略不可重定义实现。
    }
    try {
      globalThis.localStorage.setItem('lean-init-ide:nng-runtime-ack:v1', 'dismissed');
      globalThis.localStorage.setItem('lean-nng-runtime-ack', 'dismissed');
    } catch {
      // 忽略存储受限。
    }
  });
  const page = await context.newPage();
  await page.goto(`${origin}/zh/game/tutorial-1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const timeline = globalThis.document.querySelector<HTMLElement>('[data-role="nng-timeline"]');
    return Boolean(timeline?.dataset.starterHash);
  });
  const starterHash = await page.getAttribute('[data-role="nng-timeline"]', 'data-starter-hash');
  if (!starterHash) throw new Error('NNG 时间线缺少 starterHash 标记');

  await page.evaluate(
    ({ key }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          starterHash: 'stale-hash',
          entries: [{ tactic: 'rfl', goalAfter: '' }],
        }),
      );
    },
    { key: TIMELINE_KEY },
  );
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const timeline = globalThis.document.querySelector<HTMLElement>('[data-role="nng-timeline"]');
    return Boolean(timeline?.dataset.starterHash);
  });
  if ((await page.locator('[data-nng-step-tab="1"]').count()) !== 0) {
    throw new Error('starterHash 不匹配的旧时间线不应被恢复');
  }
  if ((await page.evaluate((key) => localStorage.getItem(key), TIMELINE_KEY)) !== null) {
    throw new Error('starterHash 不匹配的旧时间线应被清理');
  }

  await page.evaluate(
    ({ key, hash }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          starterHash: hash,
          entries: [{ tactic: 'rfl', goalAfter: '' }],
        }),
      );
    },
    { key: TIMELINE_KEY, hash: starterHash },
  );
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-nng-step-tab="1"]');
  await page.waitForSelector('[data-nng-panel-ready="true"]', { timeout: 30_000 });
  await page.click('[data-role="nng-reset"]');
  await page.waitForFunction((key) => localStorage.getItem(key) === null, TIMELINE_KEY);
  await page.waitForFunction(
    () => globalThis.document.querySelectorAll('[data-nng-step-tab]').length === 1,
  );
  await context.close();
  console.log('[resilience] NNG timelineEntries 刷新持久化与 resetLevel 清理通过');
};

const main = async (): Promise<void> => {
  await waitForGateway();
  const browser = await chromium.launch({
    channel,
    ...(executablePath !== undefined ? { executablePath } : {}),
    headless: true,
  });
  try {
    await runBootFallbackChecks(browser);
    await runCdnFaultChecks(browser);
    await runNonIsolatedCheck(browser);
    await runTimelinePersistenceCheck(browser);
    console.log('E2E RESILIENCE PASS');
  } finally {
    await browser.close();
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error('E2E RESILIENCE ERROR:', error instanceof Error ? error.message : String(error));
    process.exit(2);
  });
}
