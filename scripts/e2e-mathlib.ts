/**
 * Mathlib 按需加载与内存安全浏览器 E2E 门禁：
 * 1. 验证默认 wasm32 首页/Playground 不预下载 Mathlib，库菜单中暴露按需 Mathlib 入口；
 * 2. 验证全量伞形 `import Mathlib` 在启动前即被内存预算拦截，并展示带「释放扩展库并重启」的恢复横幅；
 * 3. 验证真实 Mathlib 代码（`import Mathlib.Data.Set.Defs` + `import Mathlib.Tactic.SimpRw`）
 *    在 Chrome wasm64 + OPFS 下无错编译通过，记录真实 `wasmMemory` 与 JS 堆峰值，证明无 OOM / 崩溃。
 */
import { appendFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import type { Page } from 'playwright-core';
import {
  badLogPattern,
  channel,
  createBrowserContext,
  ensureServiceWorkerReady,
  executablePath,
  measureMemoryBytes,
  origin,
  readLinearMemory,
  readOpfsStats,
  startHeapSampler,
  stopHeapSampler,
  timeoutMs,
  waitForGateway,
} from './e2e/browser.ts';

interface EditorGlobal {
  __editor?: { setValue: (value: string) => void };
}

const MIB = 1024 * 1024;
const WASM64_MATHLIB_HARD_LIMIT_BYTES = Math.floor(8192 * MIB * 0.9);

const MATHLIB_PROOF_SOURCE = `import Mathlib.Data.Set.Defs
import Mathlib.Tactic.SimpRw

theorem mathlib_e2e_set_subset (s : Set Nat) : s ⊆ s := by
  intro x hx
  exact hx
`;

const formatMb = (bytes: number | null | undefined): string =>
  typeof bytes === 'number' ? `${(bytes / MIB).toFixed(1)} MiB` : 'N/A';

const waitForHydratedMathlibBanner = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => Boolean((globalThis as unknown as EditorGlobal).__editor), {
    timeout: 30_000,
  });
  await page.evaluate((source) => {
    const editor = (globalThis as unknown as EditorGlobal).__editor;
    if (!editor) throw new Error('debug editor handle missing');
    editor.setValue(source);
  }, MATHLIB_PROOF_SOURCE);
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const state = await page.evaluate(() => {
      const banner = globalThis.document.querySelector<HTMLElement>(
        '[data-role="mathlib-switch-banner"]',
      );
      const btn = globalThis.document.querySelector<HTMLButtonElement>(
        '[data-role="mathlib-switch-btn"]',
      );
      if (!banner || !btn) return 'missing';
      if (banner.hidden) return 'hidden';
      if (btn.disabled) return 'disabled';
      return 'ready';
    });
    if (state === 'ready') return;
    await page.waitForTimeout(300);
  }
  throw new Error('Mathlib 切换横幅在输入 import Mathlib.* 后未就绪（缺失、隐藏或被禁用）');
};

const waitForMathlibLoaded = async (page: Page, pageErrors: string[]): Promise<string[]> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await page.waitForTimeout(500);
    if (pageErrors.length > 0) {
      throw new Error(`Mathlib 预载期间出现 pageerror: ${JSON.stringify(pageErrors)}`);
    }
    const snapshot = await page.evaluate(() => {
      const w64Radio = globalThis.document.querySelector('[data-runtime-arch="wasm64"]');
      const mountedText =
        globalThis.document.querySelector('[data-role="mounted-libraries"]')?.textContent?.trim() ??
        '';
      const status = globalThis.document.querySelector<HTMLElement>('[data-role="status"]');
      const log = globalThis.document.querySelector('[data-role="log"]')?.textContent ?? '';
      return {
        isWasm64: w64Radio?.getAttribute('aria-checked') === 'true',
        mountedText,
        statusState: status?.dataset.state ?? '',
        statusText: status?.textContent ?? '',
        log,
      };
    });
    if (snapshot.statusState === 'error') {
      throw new Error(`Mathlib 扩展下载失败：${snapshot.statusText}\n${snapshot.log}`);
    }
    if (snapshot.isWasm64 && /mathlib/i.test(snapshot.mountedText)) {
      return snapshot.mountedText
        .split('·')
        .map((part) => part.trim())
        .filter(Boolean);
    }
  }
  throw new Error('等待 wasm64 Mathlib 扩展准备超时');
};

const main = async (): Promise<void> => {
  await waitForGateway();
  const browser = await chromium.launch({
    channel,
    ...(executablePath !== undefined ? { executablePath } : {}),
    headless: true,
    args: ['--enable-precise-memory-info'],
  });
  const startedAt = Date.now();
  const stamp = (): string => `${((Date.now() - startedAt) / 1000).toFixed(1)}s`;

  try {
    const context = await createBrowserContext(browser);
    const page = await context.newPage();
    const pageErrors: string[] = [];
    const mathlibNetworkRequests: string[] = [];
    const mathlibPackChunksFetched = new Set<string>();
    let depIndexFetched = false;
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('request', (request) => {
      const url = request.url();
      if (/mathlib/i.test(url)) mathlibNetworkRequests.push(url);
      if (url.includes('mathlib-ondemand-index.json.zst')) depIndexFetched = true;
      const chunkMatch = /(lean-mathlib-full-64-\d+\.pack\.zst\.bin)/.exec(url);
      if (chunkMatch?.[1]) mathlibPackChunksFetched.add(chunkMatch[1]);
    });

    await ensureServiceWorkerReady(page);
    await page.goto(`${origin}/zh/playground?debug`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-role="start"]');

    const capabilities = await page.evaluate(() => {
      const memory64 = (() => {
        try {
          new WebAssembly.Memory({
            initial: 1,
            maximum: 16,
            shared: true,
            index: 'i64',
          } as WebAssembly.MemoryDescriptor);
          return true;
        } catch {
          return false;
        }
      })();
      return { memory64, opfs: typeof navigator.storage?.getDirectory === 'function' };
    });
    if (!capabilities.memory64 || !capabilities.opfs) {
      throw new Error(`浏览器缺少 Memory64/OPFS 能力：${JSON.stringify(capabilities)}`);
    }

    // 阶段 1：默认 wasm32 零预下载 + 输入 import Mathlib.* 后显示一键切换横幅
    if (mathlibNetworkRequests.length > 0) {
      throw new Error(`未启用 Mathlib 前意外发起了请求：${JSON.stringify(mathlibNetworkRequests)}`);
    }
    await waitForHydratedMathlibBanner(page);
    if (mathlibNetworkRequests.length > 0) {
      throw new Error(
        `未点击切换前意外发起了 Mathlib 请求：${JSON.stringify(mathlibNetworkRequests)}`,
      );
    }
    console.log(`[${stamp()}] phase 1 PASS: 默认 wasm32 零 Mathlib 预下载，一键切换横幅可见`);

    // 点击横幅按钮，自动切换 wasm64 并挂载按需 Mathlib 扩展
    await page.click('[data-role="mathlib-switch-btn"]');
    const loadedExtensionIds = await waitForMathlibLoaded(page, pageErrors);
    console.log(
      `[${stamp()}] phase 1b PASS: 已自动切换 wasm64 并启用扩展 ${loadedExtensionIds.join(', ')}`,
    );

    // 阶段 2：全量伞形 `import Mathlib` 必须在启动前被内存预算拦截，并出现「释放扩展库并重启」恢复横幅
    await page.evaluate(() => {
      const editor = (globalThis as unknown as EditorGlobal).__editor;
      if (!editor) throw new Error('debug editor handle missing');
      editor.setValue('import Mathlib\nexample : True := trivial\n');
    });
    await page.click('[data-role="start"]');
    await page.waitForFunction(
      () => {
        const crash = globalThis.document.querySelector<HTMLElement>('[data-role="crash"]');
        const releaseBtn = globalThis.document.querySelector<HTMLElement>(
          '[data-role="crash-release-libs"]',
        );
        return Boolean(crash && !crash.hidden && releaseBtn && !releaseBtn.hidden);
      },
      { timeout: 15_000 },
    );
    const guardBanner = await page.evaluate(() => ({
      title: globalThis.document.querySelector('[data-role="crash-title"]')?.textContent ?? '',
      detail: globalThis.document.querySelector('[data-role="crash-detail"]')?.textContent ?? '',
    }));
    if (!guardBanner.detail.includes('Mathlib')) {
      throw new Error(`伞形导入拦截提示异常：${JSON.stringify(guardBanner)}`);
    }
    console.log(`[${stamp()}] phase 2 PASS: 伞形 import Mathlib 被内存预算拦截并展示恢复横幅`);

    // 阶段 3：真实 Mathlib 代码编译 + 内存峰值实测
    await startHeapSampler(page);
    await page.evaluate((source) => {
      const editor = (globalThis as unknown as EditorGlobal).__editor;
      if (!editor) throw new Error('debug editor handle missing');
      editor.setValue(source);
    }, MATHLIB_PROOF_SOURCE);
    const compileStartedAt = Date.now();
    await page.click('[data-role="start"]');

    const deadline = Date.now() + timeoutMs;
    let passed = false;
    while (Date.now() < deadline) {
      await page.waitForTimeout(500);
      const snapshot = await page.evaluate(() => {
        const runOk = globalThis.document.querySelector<HTMLElement>('[data-role="run-ok"]');
        return {
          state:
            globalThis.document.querySelector<HTMLElement>('[data-role="status"]')?.dataset.state ??
            '',
          status: globalThis.document.querySelector('[data-role="status"]')?.textContent ?? '',
          log: globalThis.document.querySelector('[data-role="log"]')?.textContent ?? '',
          runOkVisible: Boolean(runOk) && !runOk?.hidden,
          diagnostics: [
            ...globalThis.document.querySelectorAll('[data-role="diagnostics"] li'),
          ].map((el) => (el.textContent ?? '').trim()),
        };
      });
      if (badLogPattern.test(snapshot.log) || snapshot.state === 'error' || pageErrors.length > 0) {
        throw new Error(
          `Mathlib 编译失败：state=${snapshot.state} pageErrors=${JSON.stringify(pageErrors)}\n${snapshot.log}`,
        );
      }
      if (
        snapshot.state === 'ready' &&
        snapshot.log.includes('initialize 完成') &&
        snapshot.runOkVisible
      ) {
        passed = true;
        break;
      }
    }
    if (!passed) {
      const log = await page.evaluate(
        () => globalThis.document.querySelector('[data-role="log"]')?.textContent ?? '',
      );
      throw new Error(`Mathlib 真实编译等待通过超时\n${log}`);
    }

    const compileMs = Date.now() - compileStartedAt;
    const jsHeapPeakBytes = await stopHeapSampler(page);
    const linearMemory = await readLinearMemory(page);
    const uaMemoryBytes = await measureMemoryBytes(page);
    const opfs = await readOpfsStats(page);

    if (
      !linearMemory ||
      typeof linearMemory.peakBytes !== 'number' ||
      linearMemory.peakBytes <= 0
    ) {
      throw new Error(`未能采集到有效的 wasmMemory 峰值：${JSON.stringify(linearMemory)}`);
    }
    if (linearMemory.peakBytes >= WASM64_MATHLIB_HARD_LIMIT_BYTES) {
      throw new Error(
        `wasmMemory 峰值 ${formatMb(linearMemory.peakBytes)} 超过 Mathlib 护栏硬限 ${formatMb(WASM64_MATHLIB_HARD_LIMIT_BYTES)}`,
      );
    }

    if (loadedExtensionIds.some((id) => /mathlib/i.test(id))) {
      if (!depIndexFetched) {
        throw new Error('启用 mathlib-full 但未请求 mathlib-ondemand-index.json.zst');
      }
      if (mathlibPackChunksFetched.size === 0 || mathlibPackChunksFetched.size > 30) {
        throw new Error(
          `mathlib-full 按需分片数异常：期望 1..30 个分片，实际请求 ${mathlibPackChunksFetched.size} 个`,
        );
      }
    }

    const metrics = {
      extensions: loadedExtensionIds,
      compileMs,
      wasmPeakBytes: linearMemory.peakBytes,
      wasmLastBytes: linearMemory.lastBytes,
      wasmHardLimitBytes: WASM64_MATHLIB_HARD_LIMIT_BYTES,
      jsHeapPeakBytes,
      uaMemoryBytes,
      opfsFiles: opfs.dirs[0]?.files ?? 0,
      opfsBytes: opfs.dirs[0]?.bytes ?? 0,
      mathlibOnDemandChunksFetched: mathlibPackChunksFetched.size,
      umbrellaBlocked: true,
    };
    console.log(`MATHLIB_MEMORY_E2E ${JSON.stringify(metrics)}`);
    console.log(
      `[${stamp()}] E2E MATHLIB PASS: compile=${compileMs}ms, wasmPeak=${formatMb(linearMemory.peakBytes)} / ${formatMb(WASM64_MATHLIB_HARD_LIMIT_BYTES)}, jsHeapPeak=${formatMb(jsHeapPeakBytes)}`,
    );

    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        [
          '## Mathlib On-Demand Memory & Compile E2E',
          '',
          '| Metric | Result |',
          '| --- | --- |',
          `| Active wasm64 extensions | \`${loadedExtensionIds.join(', ')}\` |`,
          `| Umbrella \`import Mathlib\` guard | Blocked safely (zero OOM) |`,
          `| Mathlib proof compile time | ${compileMs} ms |`,
          `| Wasm linear memory peak | **${formatMb(linearMemory.peakBytes)}** (guard hard limit: ${formatMb(WASM64_MATHLIB_HARD_LIMIT_BYTES)}) |`,
          `| Wasm linear memory steady | ${formatMb(linearMemory.lastBytes)} |`,
          `| Main-thread JS heap peak | ${formatMb(jsHeapPeakBytes)} |`,
          `| UA specific memory | ${formatMb(uaMemoryBytes)} |`,
          `| OPFS cached pack files | ${metrics.opfsFiles} files (${formatMb(metrics.opfsBytes)}) |`,
          `| On-demand Mathlib chunks fetched | ${metrics.mathlibOnDemandChunksFetched} / 130 chunks |`,
          '',
        ].join('\n'),
      );
    }
  } finally {
    await browser.close();
  }
};

main().catch((error: unknown) => {
  console.error('MATHLIB E2E ERROR:', error instanceof Error ? error.message : String(error));
  process.exit(2);
});
