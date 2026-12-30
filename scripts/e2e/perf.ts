/**
 * wasm32 / wasm64 冷热启动性能采样与 wasm64 OPFS 门禁。
 */
import type { Browser, BrowserContext } from 'playwright-core';
import {
  badLogPattern,
  createBrowserContext,
  ensureServiceWorkerReady,
  measureFirstDiagnostic,
  measureMemoryBytes,
  origin,
  perfOnly,
  readCacheStats,
  readLinearMemory,
  readOpfsStats,
  STALE_OPFS_NAMESPACE,
  startHeapSampler,
  stopHeapSampler,
  switchToWasm64,
  timeoutMs,
  waitForInitialize,
  WASM64_EXPECTED_PACK_COUNT,
} from './browser.ts';
import type { CacheStats, LinearMemorySnapshot, OpfsStats } from './browser.ts';

interface PerfSnapshot {
  state: string | undefined;
  status: string;
  log: string;
  runOk: {
    visible: boolean;
    text: string;
  };
  diagnostics: string[];
}

interface EditorGlobal {
  __editor?: { setValue: (value: string) => void };
}

interface HotStartMetrics {
  hotStartMs: number;
  hotDiagMs: number;
  hotJsHeapPeakBytes: number | null;
  hotMemoryBytes: number | null;
  hotLinearMemory: LinearMemorySnapshot | null;
  hotOpfs?: OpfsStats;
}

interface Wasm32PerfMetrics extends HotStartMetrics {
  coldStartMs: number;
  coldDiagMs: number;
  coldJsHeapPeakBytes: number | null;
  coldMemoryBytes: number | null;
  coldLinearMemory: LinearMemorySnapshot | null;
}

interface Wasm64PerfMetrics extends HotStartMetrics {
  coldStartMs: number;
  coldDiagMs: number;
  coldJsHeapPeakBytes: number | null;
  coldLinearMemory: LinearMemorySnapshot | null;
  coldOpfs: OpfsStats;
  caches: CacheStats;
}

export const FIRST_DIAGNOSTIC_SOURCE = 'theorem perf_first_diag : 1 + 1 = 2 := by\n  sorry\n';

/** 热启动：OPFS 已命中后重新打开页面，测量从点击启动到 initialize 完成及首诊断的耗时。 */
export async function measureHotStart(
  context: BrowserContext,
  arch: 'wasm32' | 'wasm64',
): Promise<HotStartMetrics> {
  const archLabel = arch === 'wasm64' ? 'wasm64' : 'wasm32';
  const page = await context.newPage();
  try {
    await page.goto(`${origin}/zh/playground?debug`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-role="start"]');
    if (arch === 'wasm64') await switchToWasm64(page);
    if (process.env.LEAN_E2E_MEASURE === '1') await startHeapSampler(page);
    const startedAt = Date.now();
    await page.click('[data-role="start"]');
    await waitForInitialize(page, '热启动', archLabel);
    const hotStartMs = Date.now() - startedAt;

    // B4 验证：跳过 --server bootstrap 后，FileWorker 仍必须正常启动并产出真实 Lean 诊断。
    const hotDiagMs = await measureFirstDiagnostic(
      page,
      FIRST_DIAGNOSTIC_SOURCE,
      `${archLabel} 热启动`,
    );
    const hotJsHeapPeakBytes =
      process.env.LEAN_E2E_MEASURE === '1' ? await stopHeapSampler(page) : null;
    return {
      hotStartMs,
      hotDiagMs,
      hotJsHeapPeakBytes,
      hotMemoryBytes: await measureMemoryBytes(page),
      hotLinearMemory: await readLinearMemory(page),
      ...(arch === 'wasm64' ? { hotOpfs: await readOpfsStats(page) } : {}),
    };
  } finally {
    await page.close();
  }
}

/**
 * wasm32 冷/热启动采样：默认架构直接启动，冷启动记录 initialize 与首诊断耗时，
 * 再用同一个浏览器上下文重开页面（OPFS 已命中）测热启动。
 */
export async function measureWasm32(context: BrowserContext): Promise<Wasm32PerfMetrics> {
  const page = await context.newPage();
  let cold: {
    coldStartMs: number;
    coldDiagMs: number;
    coldJsHeapPeakBytes: number | null;
    coldMemoryBytes: number | null;
    coldLinearMemory: LinearMemorySnapshot | null;
  };
  try {
    await page.goto(`${origin}/zh/playground?debug`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-role="start"]');
    if (process.env.LEAN_E2E_MEASURE === '1') await startHeapSampler(page);
    const startedAt = Date.now();
    await page.click('[data-role="start"]');
    await waitForInitialize(page, '冷启动', 'wasm32');
    const coldStartMs = Date.now() - startedAt;

    const coldDiagMs = await measureFirstDiagnostic(page, FIRST_DIAGNOSTIC_SOURCE, 'wasm32 冷启动');
    const coldJsHeapPeakBytes =
      process.env.LEAN_E2E_MEASURE === '1' ? await stopHeapSampler(page) : null;
    cold = {
      coldStartMs,
      coldDiagMs,
      coldJsHeapPeakBytes,
      coldMemoryBytes: await measureMemoryBytes(page),
      coldLinearMemory: await readLinearMemory(page),
    };
  } finally {
    await page.close();
  }
  const hot = await measureHotStart(context, 'wasm32');
  return {
    coldStartMs: cold.coldStartMs,
    coldDiagMs: cold.coldDiagMs,
    coldJsHeapPeakBytes: cold.coldJsHeapPeakBytes,
    coldMemoryBytes: cold.coldMemoryBytes,
    coldLinearMemory: cold.coldLinearMemory,
    ...hot,
  };
}

/**
 * wasm64 + OPFS 门禁：切换架构 -> initialize -> 真实 .olean 经 OPFS 同步句柄读取并出诊断，
 * 且 initialize 之后进程必须持续存活（不得崩溃重启循环）。
 */
export const runWasm64Gate = async (
  context: BrowserContext,
  stamp: () => string,
): Promise<Wasm64PerfMetrics | undefined> => {
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${origin}/zh/playground?debug`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-role="start"]');

  const support = await page.evaluate(() => {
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
  if (!support.memory64 || !support.opfs) {
    throw new Error(`wasm64 门禁要求 Memory64 与 OPFS，浏览器能力：${JSON.stringify(support)}`);
  }

  // 预热一个旧 cacheKey 目录，验证启动后会清掉历史 wasm64 OPFS 目录且保留当前目录。
  let seededStale = false;
  if (!perfOnly) {
    seededStale = await page.evaluate(async (stale) => {
      try {
        const root = await navigator.storage.getDirectory();
        const packs = await root.getDirectoryHandle('lean-packs-v1', { create: true });
        const dir = await packs.getDirectoryHandle(stale, { create: true });
        const file = await dir.getFileHandle('stale.bin', { create: true });
        const writable = await file.createWritable();
        await writable.write(new Uint8Array([1, 2, 3]));
        await writable.close();
        return true;
      } catch {
        return false;
      }
    }, STALE_OPFS_NAMESPACE);
  }

  await switchToWasm64(page);
  console.log(`[${stamp()}] wasm64: 已切换架构`);
  if (process.env.LEAN_E2E_MEASURE === '1') await startHeapSampler(page);
  const coldStartedAt = Date.now();
  await page.click('[data-role="start"]');

  const read = (): Promise<PerfSnapshot> =>
    page.evaluate(() => {
      const runOk = globalThis.document.querySelector<HTMLElement>('[data-role="run-ok"]');
      return {
        state:
          globalThis.document.querySelector<HTMLElement>('[data-role="status"]')?.dataset.state,
        status: globalThis.document.querySelector('[data-role="status"]')?.textContent ?? '',
        log: globalThis.document.querySelector('[data-role="log"]')?.textContent ?? '',
        runOk: {
          visible: Boolean(runOk) && !runOk?.hidden,
          text: (runOk?.textContent ?? '').replace(/\s+/g, ' ').trim(),
        },
        diagnostics: [...globalThis.document.querySelectorAll('[data-role="diagnostics"] li')].map(
          (node) => (node.textContent ?? '').trim(),
        ),
      };
    });
  const failIfBad = (snapshot: PerfSnapshot, stage: string): void => {
    if (badLogPattern.test(snapshot.log) || snapshot.state === 'error' || pageErrors.length > 0) {
      throw new Error(
        `wasm64 ${stage}失败：state=${snapshot.state} pageErrors=${JSON.stringify(pageErrors)}\n${snapshot.log}`,
      );
    }
  };

  const setSource = (source: string): Promise<void> =>
    page.evaluate((value) => {
      const editor = (globalThis as unknown as EditorGlobal).__editor;
      if (!editor) throw new Error('debug editor handle missing');
      editor.setValue(value);
    }, source);
  const deadline = Date.now() + timeoutMs;
  let initialized = false;
  while (Date.now() < deadline) {
    await page.waitForTimeout(1000);
    const snapshot = await read();
    failIfBad(snapshot, '启动');
    if (snapshot.state === 'ready' && snapshot.log.includes('initialize 完成')) {
      initialized = true;
      break;
    }
  }
  if (!initialized) throw new Error(`wasm64 等待 initialize 超时：${(await read()).status}`);
  const coldStartMs = Date.now() - coldStartedAt;
  let coldJsHeapPeakBytes: number | null = null;
  if (!perfOnly && process.env.LEAN_E2E_MEASURE === '1') {
    coldJsHeapPeakBytes = await stopHeapSampler(page);
  }

  if (perfOnly) {
    const coldDiagMs = await measureFirstDiagnostic(page, FIRST_DIAGNOSTIC_SOURCE, 'wasm64 冷启动');
    coldJsHeapPeakBytes = process.env.LEAN_E2E_MEASURE === '1' ? await stopHeapSampler(page) : null;
    const coldOpfs = await readOpfsStats(page);
    const caches = await readCacheStats(page);
    if (caches.packEntries.length > 0) {
      throw new Error(
        `CacheStorage 残留 ${caches.packEntries.length} 个压缩大包，OPFS 双份占盘：entries=${JSON.stringify(caches.packEntries)} opfs=${JSON.stringify(coldOpfs)}`,
      );
    }
    const coldFiles = coldOpfs.dirs[0]?.files ?? 0;
    if (coldFiles < WASM64_EXPECTED_PACK_COUNT) {
      throw new Error(
        `wasm64 冷启动 OPFS 只落盘 ${coldFiles}/${WASM64_EXPECTED_PACK_COUNT} 个分片（可能受配额驱逐）`,
      );
    }
    const coldLinearMemory = await readLinearMemory(page);
    await page.close();
    const hot = await measureHotStart(context, 'wasm64');
    if (!hot.hotOpfs || hot.hotOpfs.dirs.length === 0) {
      throw new Error('热启动没有命中 OPFS wasm64 目录');
    }
    const hotFiles = hot.hotOpfs.dirs[0]?.files ?? 0;
    if (hotFiles < WASM64_EXPECTED_PACK_COUNT) {
      throw new Error(
        `wasm64 热启动 OPFS 只保留 ${hotFiles}/${WASM64_EXPECTED_PACK_COUNT} 个分片（可能受配额驱逐）`,
      );
    }
    return {
      coldStartMs,
      coldDiagMs,
      coldJsHeapPeakBytes,
      coldLinearMemory,
      coldOpfs,
      caches,
      ...hot,
    };
  }

  if (seededStale) {
    const pruneDeadline = Date.now() + 10_000;
    let cleanup: { staleGone: boolean; hasCurrent: boolean; names: string[] } | undefined;
    do {
      cleanup = await page.evaluate(async (stale) => {
        const root = await navigator.storage.getDirectory();
        const packs = await root.getDirectoryHandle('lean-packs-v1');
        const names: string[] = [];
        for await (const name of (
          packs as unknown as { keys: () => AsyncIterable<string> }
        ).keys()) {
          names.push(name);
        }
        return {
          staleGone: !names.includes(stale),
          hasCurrent: names.some((name) => name.startsWith('wasm64-') && name !== stale),
          names,
        };
      }, STALE_OPFS_NAMESPACE);
      if (cleanup.staleGone) break;
      await page.waitForTimeout(250);
    } while (Date.now() < pruneDeadline);
    if (!cleanup?.staleGone) {
      throw new Error(`旧 wasm64 OPFS 目录未被清理：${JSON.stringify(cleanup)}`);
    }
    if (!cleanup.hasCurrent) throw new Error('当前 wasm64 OPFS 目录不存在');
  }

  // 编辑器会恢复上一阶段留下的本地草稿，这里固定源码，保证必须经 OPFS 读取 Init .olean 才能出诊断。
  await setSource('theorem w64_demo : 1 + 1 = 2 := by\n  sorry\n\n#check Classical.choice\n');
  let ready = false;
  while (Date.now() < deadline) {
    await page.waitForTimeout(1000);
    const snapshot = await read();
    failIfBad(snapshot, 'Init 诊断');
    if (
      snapshot.state === 'ready' &&
      snapshot.diagnostics.some((item) => item.includes('sorry')) &&
      snapshot.diagnostics.some((item) => item.includes('Classical.choice')) &&
      snapshot.runOk.visible &&
      snapshot.runOk.text.includes('1 个警告')
    ) {
      ready = true;
      break;
    }
  }
  if (!ready) {
    const last = await read();
    throw new Error(
      `wasm64 等待 Init 诊断超时：${last.status} (${last.state})\n` +
        `诊断：${JSON.stringify(last.diagnostics)}\n运行通过提示：${JSON.stringify(last.runOk)}\n` +
        `pageErrors：${JSON.stringify(pageErrors)}\n日志：\n${last.log}`,
    );
  }
  console.log(`[${stamp()}] wasm64: initialize 完成且 Init 诊断正常`);

  // 句柄被提前关闭的崩溃会在 initialize 之后 1 秒内出现并反复重启，这里持续观察。
  for (let i = 0; i < 5; i += 1) {
    await page.waitForTimeout(1000);
    const snapshot = await read();
    failIfBad(snapshot, 'initialize 之后存活检查');
    if (snapshot.state !== 'ready') {
      throw new Error(`wasm64 initialize 之后状态变为 ${snapshot.state}：${snapshot.status}`);
    }
  }

  const waitForPassBanner = async (attemptTimeoutMs: number): Promise<boolean> => {
    const passDeadline = Date.now() + attemptTimeoutMs;
    while (Date.now() < passDeadline) {
      await page.waitForTimeout(500);
      const snapshot = await read();
      failIfBad(snapshot, '二次编译');
      if (
        snapshot.runOk.visible &&
        snapshot.runOk.text.includes('运行通过') &&
        snapshot.runOk.text.includes('没有错误')
      ) {
        return true;
      }
    }
    return false;
  };
  await setSource('example : 2 + 2 = 4 := rfl');
  let passed = await waitForPassBanner(Math.min(timeoutMs, 45_000));
  if (!passed) {
    // 偶发 LSP 变更通知丢失时重放一次相同源码（仅 1 次），仍失败则带完整快照报错。
    const firstLast = await read();
    console.warn(
      `[${stamp()}] wasm64: 二次编译运行通过提示首次未出现，重放一次；snapshot=${JSON.stringify({ state: firstLast.state, runOk: firstLast.runOk, diagnostics: firstLast.diagnostics })}`,
    );
    await setSource('example : 2 + 2 = 4 := rfl');
    passed = await waitForPassBanner(Math.min(timeoutMs, 45_000));
  }
  if (!passed) {
    const last = await read();
    throw new Error(
      `wasm64 无错误代码没有显示运行通过提示框：${last.status} (${last.state})\n` +
        `诊断：${JSON.stringify(last.diagnostics)}\n运行通过提示：${JSON.stringify(last.runOk)}\n` +
        `pageErrors：${JSON.stringify(pageErrors)}\n日志：\n${last.log}`,
    );
  }

  const opfsPacks = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    try {
      await root.getDirectoryHandle('lean-packs-v1');
      return true;
    } catch {
      return false;
    }
  });
  if (!opfsPacks) throw new Error('OPFS 中没有 lean-packs-v1，懒挂载路径未被实际走到');
  const gateCaches = await readCacheStats(page);
  if (gateCaches.packEntries.length > 0) {
    const gateOpfs = await readOpfsStats(page);
    throw new Error(
      `CacheStorage 残留 ${gateCaches.packEntries.length} 个压缩大包，OPFS 双份占盘：entries=${JSON.stringify(gateCaches.packEntries)} opfs=${JSON.stringify(gateOpfs)}`,
    );
  }
  console.log(`[${stamp()}] wasm64: OPFS 同步句柄读取、二次编译与存活检查通过`);

  if (process.env.LEAN_E2E_MEASURE === '1') {
    const coldMemoryBytes = await measureMemoryBytes(page);
    const coldLinearMemory = await readLinearMemory(page);
    const coldOpfs = await readOpfsStats(page);
    const caches = await readCacheStats(page);
    await page.close();
    const hot = await measureHotStart(context, 'wasm64');
    console.log(
      `PERF_MEASURE ${JSON.stringify({
        wasm64: {
          coldStartMs,
          coldJsHeapPeakBytes,
          coldMemoryBytes,
          coldLinearMemory,
          coldOpfs,
          caches,
          ...hot,
        },
      })}`,
    );
    return undefined;
  }
  await page.close();
  return undefined;
};

/** A/B 性能模式：为 wasm32 与 wasm64 各自建立隔离 BrowserContext 采样并输出 PERF_MEASURE JSON。 */
export const runPerfOnly = async (browser: Browser, stamp: () => string): Promise<void> => {
  let wasm32: Wasm32PerfMetrics;
  const context32 = await createBrowserContext(browser);
  try {
    const swPage32 = await context32.newPage();
    await ensureServiceWorkerReady(swPage32);
    await swPage32.close();
    wasm32 = await measureWasm32(context32);
  } finally {
    await context32.close();
  }

  let wasm64: Wasm64PerfMetrics | undefined;
  const context64 = await createBrowserContext(browser);
  try {
    const swPage64 = await context64.newPage();
    await ensureServiceWorkerReady(swPage64);
    await swPage64.close();
    wasm64 = await runWasm64Gate(context64, stamp);
  } finally {
    await context64.close();
  }

  console.log(`PERF_MEASURE ${JSON.stringify({ wasm32, wasm64 })}`);
};
