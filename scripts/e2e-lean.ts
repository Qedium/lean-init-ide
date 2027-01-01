/**
 * 浏览器端到端门禁入口：启动真实 Lean 引擎，确认诊断返回且没有资产回退/trap。
 *
 * 各阶段具体实现拆分在 scripts/e2e/{browser,perf,startup,routes}.ts；
 * 依赖 scripts/local-gateway.ts 已在 LEAN_GATEWAY_PORT（默认 4174）上服务 dist。
 * 浏览器通道默认 Windows 用系统 Edge、其他平台用 Chrome；可用 LEAN_E2E_CHANNEL 覆盖。
 */
import { chromium } from 'playwright-core';
import {
  channel,
  createBrowserContext,
  ensureServiceWorkerReady,
  executablePath,
  perfOnly,
  waitForGateway,
} from './e2e/browser.ts';
import { runPerfOnly, runWasm64Gate } from './e2e/perf.ts';
import { runRouteAndSsgChecks } from './e2e/routes.ts';
import { runStartupAndLspChecks } from './e2e/startup.ts';
import type { StartupCheckResult } from './e2e/startup.ts';

const main = async (): Promise<void> => {
  await waitForGateway();
  const browser = await chromium.launch({
    channel,
    ...(executablePath !== undefined ? { executablePath } : {}),
    headless: true,
    args: process.env.LEAN_E2E_MEASURE === '1' ? ['--enable-precise-memory-info'] : [],
  });
  try {
    const startedAt = Date.now();
    const stamp = (): string => `${((Date.now() - startedAt) / 1000).toFixed(1)}s`;

    if (perfOnly) {
      await runPerfOnly(browser, stamp);
      return;
    }

    let result: StartupCheckResult;
    const context = await createBrowserContext(browser);
    try {
      const page = await context.newPage();
      await ensureServiceWorkerReady(page);

      result = await runStartupAndLspChecks(page, stamp);
      await runRouteAndSsgChecks(page, stamp);
    } finally {
      await context.close();
    }

    // 第十二阶段：真实 Chrome + OPFS 的 wasm64 门禁（LEAN_E2E_WASM64=1）。
    // 与 runPerfOnly 一致使用独立 BrowserContext，避免与 wasm32 共享无痕存储配额池导致 OPFS 落盘触发配额回退。
    if (process.env.LEAN_E2E_WASM64 === '1') {
      const context64 = await createBrowserContext(browser);
      try {
        const swPage64 = await context64.newPage();
        await ensureServiceWorkerReady(swPage64);
        await swPage64.close();
        await runWasm64Gate(context64, stamp);
      } finally {
        await context64.close();
      }
    }
    console.log(`E2E PASS: ${result.initializeLine.trim()}`);
  } finally {
    await browser.close();
  }
};

main().catch((error: unknown) => {
  console.error('E2E ERROR:', error instanceof Error ? error.message : String(error));
  process.exit(2);
});
