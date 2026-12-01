/**
 * 浏览器端到端门禁：启动真实 Lean 引擎，确认诊断返回且没有资产回退/trap。
 *
 * 依赖 scripts/local-gateway.mjs 已在 LEAN_GATEWAY_PORT（默认 4174）上服务 dist。
 * 浏览器通道默认 Windows 用系统 Edge、其他平台用 Chrome；可用 LEAN_E2E_CHANNEL 覆盖。
 */
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const WASM64_EXPECTED_PACK_COUNT = JSON.parse(
  readFileSync(new URL('../config/lean4-wasm64-runtime.json', import.meta.url), 'utf8'),
).assets.filter((asset) => asset.name.endsWith('.pack.zst.bin')).length;

const port = Number(process.env.LEAN_GATEWAY_PORT ?? 4174);
const origin = `http://127.0.0.1:${port}`;
const timeoutMs = Number(process.env.LEAN_E2E_TIMEOUT_MS ?? 300_000);
const channel =
  process.env.LEAN_E2E_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome');
const executablePath = process.env.LEAN_E2E_EXECUTABLE || undefined;
const perfOnly = process.env.LEAN_E2E_PERF_ONLY === '1';
const STALE_OPFS_NAMESPACE = 'wasm64-e2e-stale';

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

const badLogPattern =
  /分片回退|Failed to fetch|运行时错误|Runtime error|RuntimeError|pthread failed|InvalidStateError|access handle was already closed/i;

const measureMemoryBytes = async (page) => {
  try {
    return await page.evaluate(async () => {
      if (typeof performance.measureUserAgentSpecificMemory !== 'function') return null;
      const result = await performance.measureUserAgentSpecificMemory();
      return result.bytes;
    });
  } catch {
    return null;
  }
};

/** 主线程 JS 堆峰值：只读 performance.memory，不含 Memory64 虚拟地址预留。 */
const startHeapSampler = (page) =>
  page.evaluate(() => {
    const samples = [];
    globalThis.__leanHeapSamples = samples;
    globalThis.__leanHeapTimer = setInterval(() => {
      const used = globalThis.performance?.memory?.usedJSHeapSize;
      if (typeof used === 'number') samples.push(used);
    }, 100);
  });

const stopHeapSampler = async (page) => {
  try {
    return await page.evaluate(() => {
      if (globalThis.__leanHeapTimer) clearInterval(globalThis.__leanHeapTimer);
      const samples = globalThis.__leanHeapSamples ?? [];
      delete globalThis.__leanHeapTimer;
      delete globalThis.__leanHeapSamples;
      return samples.length > 0 ? Math.max(...samples) : null;
    });
  } catch {
    return null;
  }
};

/** 汇总 OPFS 中 wasm64 包的落盘体积，用于确认「只落一份盘」。 */
const readOpfsStats = async (page) =>
  page.evaluate(async () => {
    try {
      const root = await navigator.storage.getDirectory();
      const packs = await root.getDirectoryHandle('lean-packs-v1');
      const dirs = [];
      for await (const [name, handle] of packs.entries()) {
        if (handle.kind !== 'directory' || !name.startsWith('wasm64')) continue;
        let files = 0;
        let bytes = 0;
        let partials = 0;
        for await (const [fileName, fileHandle] of handle.entries()) {
          if (fileHandle.kind !== 'file') continue;
          files += 1;
          if (fileName.endsWith('.partial')) partials += 1;
          bytes += (await fileHandle.getFile()).size;
        }
        dirs.push({ name, files, bytes, partials });
      }
      const estimate = await navigator.storage.estimate?.();
      return { dirs, usage: estimate?.usage ?? null, quota: estimate?.quota ?? null };
    } catch (error) {
      return { dirs: [], error: error instanceof Error ? error.message : String(error) };
    }
  });

/** 统计 CacheStorage 中残留的压缩大包数量，防止与 OPFS 双份占盘。 */
const readCacheStats = async (page) =>
  page.evaluate(async () => {
    const names = await globalThis.caches.keys();
    const packEntries = [];
    for (const name of names) {
      const cache = await globalThis.caches.open(name);
      for (const request of await cache.keys()) {
        if (!/\.pack\.zst\.bin$/.test(new URL(request.url).pathname)) continue;
        const response = await cache.match(request);
        packEntries.push({
          cache: name,
          url: new URL(request.url).pathname,
          bytes: Number(response?.headers.get('content-length') ?? 0),
        });
      }
    }
    return { names, packEntries };
  });

const switchToWasm64 = async (page) => {
  // 面板水合前点击会丢失（监听器尚未挂上），因此反复尝试直到架构真的切换成功。
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const outcome = await page.evaluate(() => {
      const button = globalThis.document.querySelector('[data-runtime-arch="wasm64"]');
      if (!button) return 'missing';
      if (button.getAttribute('aria-checked') === 'true') return 'active';
      if (button.disabled) return 'disabled';
      button.click();
      return 'clicked';
    });
    if (outcome === 'active') return;
    await page.waitForTimeout(500);
  }
  throw new Error('wasm64 架构切换失败：按钮缺失/不可用（未发布或浏览器不支持）或点击无响应');
};

const waitForInitialize = async (page, label, archLabel = 'wasm64') => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await page.waitForTimeout(500);
    const snapshot = await page.evaluate(() => ({
      state: globalThis.document.querySelector('[data-role="status"]')?.dataset.state,
      status: globalThis.document.querySelector('[data-role="status"]')?.textContent ?? '',
      log: globalThis.document.querySelector('[data-role="log"]')?.textContent ?? '',
    }));
    if (badLogPattern.test(snapshot.log) || snapshot.state === 'error' || pageErrors.length > 0) {
      throw new Error(
        `${archLabel} ${label}失败：state=${snapshot.state} pageErrors=${JSON.stringify(pageErrors)}\n${snapshot.log}`,
      );
    }
    if (snapshot.state === 'ready' && snapshot.log.includes('initialize 完成')) {
      return snapshot.status;
    }
  }
  throw new Error(`${archLabel} ${label}超时`);
};

/** 通过 debug 钩子读取 Wasm 线性内存水位（事件驱动记录的峰值与当前值）。 */
const readLinearMemory = (page) =>
  page.evaluate(() => {
    const snapshot = globalThis.__leanMemorySnapshot?.();
    return snapshot ? { peakBytes: snapshot.peakBytes, lastBytes: snapshot.lastBytes } : null;
  });

/** 写入一段必然产生真实诊断的代码，并等到诊断渲染完成。 */
const measureFirstDiagnostic = async (page, source, archLabel) => {
  const startedAt = Date.now();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.evaluate((code) => {
    const editor = globalThis.__editor;
    if (!editor) throw new Error('debug editor handle missing');
    editor.setValue(code);
  }, source);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await page.waitForTimeout(250);
    const snapshot = await page.evaluate(() => {
      const runOk = globalThis.document.querySelector('[data-role="run-ok"]');
      return {
        state: globalThis.document.querySelector('[data-role="status"]')?.dataset.state,
        log: globalThis.document.querySelector('[data-role="log"]')?.textContent ?? '',
        runOkVisible: Boolean(runOk) && !runOk.hidden,
        diagnostics: [...globalThis.document.querySelectorAll('[data-role="diagnostics"] li')].map(
          (node) => (node.textContent ?? '').trim(),
        ),
      };
    });
    if (badLogPattern.test(snapshot.log) || snapshot.state === 'error' || pageErrors.length > 0) {
      throw new Error(
        `${archLabel} 首诊断失败：state=${snapshot.state} pageErrors=${JSON.stringify(pageErrors)}\n${snapshot.log}`,
      );
    }
    if (
      snapshot.state === 'ready' &&
      snapshot.diagnostics.some((item) => item.includes('sorry')) &&
      snapshot.runOkVisible
    ) {
      return Date.now() - startedAt;
    }
  }
  throw new Error(`${archLabel} 等待首诊断超时`);
};

const FIRST_DIAGNOSTIC_SOURCE = 'theorem perf_first_diag : 1 + 1 = 2 := by\n  sorry\n';

/** 热启动：OPFS 已命中后重新打开页面，测量从点击启动到 initialize 完成及首诊断的耗时。 */
async function measureHotStart(context, arch) {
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
async function measureWasm32(context) {
  const page = await context.newPage();
  let cold;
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
const runWasm64Gate = async (context, stamp) => {
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${origin}/zh/playground?debug`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-role="start"]');

  const support = await page.evaluate(() => {
    const memory64 = (() => {
      try {
        new WebAssembly.Memory({ initial: 1, maximum: 16, shared: true, index: 'i64' });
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

  const read = () =>
    page.evaluate(() => {
      const runOk = globalThis.document.querySelector('[data-role="run-ok"]');
      return {
        state: globalThis.document.querySelector('[data-role="status"]')?.dataset.state,
        status: globalThis.document.querySelector('[data-role="status"]')?.textContent ?? '',
        log: globalThis.document.querySelector('[data-role="log"]')?.textContent ?? '',
        runOk: {
          visible: Boolean(runOk) && !runOk.hidden,
          text: (runOk?.textContent ?? '').replace(/\s+/g, ' ').trim(),
        },
        diagnostics: [...globalThis.document.querySelectorAll('[data-role="diagnostics"] li')].map(
          (node) => (node.textContent ?? '').trim(),
        ),
      };
    });
  const failIfBad = (snapshot, stage) => {
    if (badLogPattern.test(snapshot.log) || snapshot.state === 'error' || pageErrors.length > 0) {
      throw new Error(
        `wasm64 ${stage}失败：state=${snapshot.state} pageErrors=${JSON.stringify(pageErrors)}\n${snapshot.log}`,
      );
    }
  };

  const setSource = (source) =>
    page.evaluate((value) => {
      const editor = globalThis.__editor;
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
  let coldJsHeapPeakBytes = null;
  if (!perfOnly && process.env.LEAN_E2E_MEASURE === '1') {
    coldJsHeapPeakBytes = await stopHeapSampler(page);
  }

  if (perfOnly) {
    const coldDiagMs = await measureFirstDiagnostic(page, FIRST_DIAGNOSTIC_SOURCE, 'wasm64 冷启动');
    coldJsHeapPeakBytes = process.env.LEAN_E2E_MEASURE === '1' ? await stopHeapSampler(page) : null;
    const coldOpfs = await readOpfsStats(page);
    const caches = await readCacheStats(page);
    if (caches.packEntries.length > 0) {
      throw new Error(`CacheStorage 残留 ${caches.packEntries.length} 个压缩大包，OPFS 双份占盘`);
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
    if (hot.hotOpfs.dirs.length === 0) throw new Error('热启动没有命中 OPFS wasm64 目录');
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
    let cleanup;
    do {
      cleanup = await page.evaluate(async (stale) => {
        const root = await navigator.storage.getDirectory();
        const packs = await root.getDirectoryHandle('lean-packs-v1');
        const names = [];
        for await (const name of packs.keys()) names.push(name);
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

  await setSource('example : 2 + 2 = 4 := rfl');
  const passDeadline = Date.now() + Math.min(timeoutMs, 60_000);
  let passed = false;
  while (Date.now() < passDeadline) {
    await page.waitForTimeout(500);
    const snapshot = await read();
    failIfBad(snapshot, '二次编译');
    if (
      snapshot.runOk.visible &&
      snapshot.runOk.text.includes('运行通过') &&
      snapshot.runOk.text.includes('没有错误')
    ) {
      passed = true;
      break;
    }
  }
  if (!passed) throw new Error('wasm64 无错误代码没有显示运行通过提示框');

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
    throw new Error(`CacheStorage 残留 ${gateCaches.packEntries.length} 个压缩大包，OPFS 双份占盘`);
  }
  console.log(`[${stamp()}] wasm64: OPFS 同步句柄读取、二次编译与存活检查通过`);

  if (process.env.LEAN_E2E_MEASURE === '1') {
    const coldMemoryBytes = await measureMemoryBytes(page);
    const coldLinearMemory = await readLinearMemory(page);
    const coldOpfs = await readOpfsStats(page);
    const caches = await readCacheStats(page);
    await page.close();
    const hot = await measureHotStart(context, 'wasm64');
    // 单行 JSON 便于 CI 日志直接 grep：冷/热启动耗时、JS 堆峰值、线性内存与 OPFS 体积。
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
    return;
  }
  await page.close();
};

const createBrowserContext = (browser) =>
  // 固定海外英文环境：让 Service Worker 走同源 /cdn/ 网关，避免本机中文/中国时区优先命中外部镜像。
  browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: 'en-US',
    timezoneId: 'UTC',
    extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' },
  });

const ensureServiceWorkerReady = async (page) => {
  await page.goto(`${origin}/zh/playground?debug`, { waitUntil: 'domcontentloaded' });

  // 慢 runner 上 Service Worker 的注册与激活可能超过 1s；等 ready 再断言，避免固定等待造成偶发失败。
  const env = await page.evaluate(async () => {
    const registration =
      'serviceWorker' in navigator
        ? await Promise.race([
            navigator.serviceWorker.ready,
            new Promise((resolve) => setTimeout(() => resolve(null), 30_000)),
          ])
        : null;
    const worker = registration?.active ?? null;
    // ready 之后 active worker 可能还停在 activating，再等一次状态切换。
    if (worker && worker.state !== 'activated') {
      await Promise.race([
        new Promise((resolve) => {
          worker.addEventListener('statechange', () => {
            if (worker.state === 'activated') resolve(null);
          });
        }),
        new Promise((resolve) => setTimeout(resolve, 10_000)),
      ]);
    }
    return {
      crossOriginIsolated: globalThis.crossOriginIsolated,
      worker: worker?.state ?? null,
      controlled: Boolean(navigator.serviceWorker.controller),
    };
  });
  if (!env.crossOriginIsolated) throw new Error('page is not cross-origin isolated');
  if (env.worker !== 'activated') throw new Error(`service worker state: ${env.worker}`);

  // 首次加载时 active 可能已 activated，但页面还没被 controller 接管；
  // 这时 /wasm-lean4/* 会绕过 SW 直接落到静态资源/SPA 回退，导致假失败。
  if (!env.controlled) {
    const controlled = await page.evaluate(
      () =>
        new Promise((resolve) => {
          if (navigator.serviceWorker.controller) return resolve(true);
          const timer = setTimeout(() => resolve(false), 10_000);
          navigator.serviceWorker.addEventListener(
            'controllerchange',
            () => {
              clearTimeout(timer);
              resolve(true);
            },
            { once: true },
          );
        }),
    );
    if (!controlled) throw new Error('page is not controlled by the service worker');
  }
};

const main = async () => {
  await waitForGateway();
  const browser = await chromium.launch({
    channel,
    executablePath,
    headless: true,
    args: process.env.LEAN_E2E_MEASURE === '1' ? ['--enable-precise-memory-info'] : [],
  });
  try {
    const startedAt = Date.now();
    const stamp = () => `${((Date.now() - startedAt) / 1000).toFixed(1)}s`;

    // A/B 性能模式给 wasm32 / wasm64 各自隔离 BrowserContext，避免共享同一源存储配额导致 OPFS 互相驱逐。
    if (perfOnly) {
      let wasm32;
      const context32 = await createBrowserContext(browser);
      try {
        const swPage32 = await context32.newPage();
        await ensureServiceWorkerReady(swPage32);
        await swPage32.close();
        wasm32 = await measureWasm32(context32);
      } finally {
        await context32.close();
      }

      let wasm64;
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
      return;
    }

    const context = await createBrowserContext(browser);
    const page = await context.newPage();
    await ensureServiceWorkerReady(page);

    // 设置面板里可以直接选有效下载源（自动 / 站点 CDN / 国内镜像），不包含浏览器侧不可用的 GitHub。
    await page.click('#settings-toggle');
    const sourceSetting = await page.evaluate(() => {
      const select = globalThis.document.querySelector('#asset-source');
      return {
        value: select?.value ?? null,
        options: select ? [...select.options].map((option) => option.value) : [],
      };
    });
    if (
      sourceSetting.value !== 'auto' ||
      ['auto', 'cdn', 'mirror'].some((mode) => !sourceSetting.options.includes(mode)) ||
      sourceSetting.options.includes('github')
    ) {
      throw new Error(`设置里的下载源不符合预期: ${JSON.stringify(sourceSetting)}`);
    }
    await page.click('#settings-toggle');
    console.log(`[${stamp()}] 设置里的下载源正常`);

    await page.click('[data-role="start"]');
    console.log(`[${stamp()}] 启动 Lean（默认示例）`);

    const read = () =>
      page.evaluate(() => {
        const runOk = globalThis.document.querySelector('[data-role="run-ok"]');
        return {
          state: globalThis.document.querySelector('[data-role="status"]')?.dataset.state,
          status: globalThis.document.querySelector('[data-role="status"]')?.textContent ?? '',
          log: globalThis.document.querySelector('[data-role="log"]')?.textContent ?? '',
          runOk: {
            visible: Boolean(runOk) && !runOk.hidden,
            text: (runOk?.textContent ?? '').replace(/\s+/g, ' ').trim(),
          },
          diagnostics: [
            ...globalThis.document.querySelectorAll('[data-role="diagnostics"] li'),
          ].map((node) => (node.textContent ?? '').trim()),
        };
      });

    const deadline = Date.now() + timeoutMs;
    let result;
    while (Date.now() < deadline) {
      await page.waitForTimeout(2000);
      const snapshot = await read();
      if (badLogPattern.test(snapshot.log)) {
        result = { ok: false, reason: '日志出现资产回退或运行时错误', snapshot };
        break;
      }
      const initializeLine = snapshot.log
        .split('\n')
        .find((line) => line.includes('initialize 完成'));
      const hasSorry = snapshot.diagnostics.some((item) => item.includes('sorry'));
      const hasCheck = snapshot.diagnostics.some((item) => item.includes('Classical.choice'));
      // 成功提示晚于诊断 150ms 静默期才出现，必须等文案齐全再判定。
      const passedWithWarning = snapshot.runOk.visible && snapshot.runOk.text.includes('1 个警告');
      if (
        snapshot.state === 'ready' &&
        initializeLine &&
        hasSorry &&
        hasCheck &&
        passedWithWarning
      ) {
        result = { ok: true, snapshot, initializeLine };
        break;
      }
    }

    const final = await read();
    console.log(`[${stamp()}] 状态: ${final.status} (${final.state})`);
    console.log('诊断:', JSON.stringify(final.diagnostics));
    console.log('日志:\n' + final.log);

    if (!result?.ok) {
      throw new Error(result?.reason ?? '等待诊断超时');
    }
    if (!final.runOk.visible || !final.runOk.text.includes('1 个警告')) {
      throw new Error(`只有警告的默认示例应显示运行通过：${final.runOk.text}`);
    }
    console.log(`[${stamp()}] 默认示例运行通过: ${final.runOk.text}`);

    // 第二阶段：换成无错误代码，确认界面上出现「运行通过」提示框，而不是只在日志里。
    let successText = '';
    await page.evaluate(() => {
      const editor = globalThis.__editor;
      if (!editor) throw new Error('debug editor handle missing');
      editor.setValue('example : 2 + 2 = 4 := rfl');
    });
    const successDeadline = Date.now() + Math.min(timeoutMs, 60_000);
    while (Date.now() < successDeadline) {
      await page.waitForTimeout(500);
      const snapshot = await read();
      if (snapshot.runOk.visible && snapshot.runOk.text.includes('运行通过')) {
        successText = snapshot.runOk.text;
        break;
      }
      if (badLogPattern.test(snapshot.log)) break;
    }
    if (!successText) throw new Error('无错误代码没有显示运行通过提示框');
    console.log(`[${stamp()}] 成功提示框: ${successText}`);

    // 第三阶段：左右分栏可拖拽，日志面板可从「面板显示」里隐藏。
    const aside = page.locator('[data-role="aside"]');
    const before = await aside.evaluate((node) => node.getBoundingClientRect().width);
    const box = await page.locator('[data-role="split"]').boundingBox();
    if (!box) throw new Error('找不到左右分栏拖拽条');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 100, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    const after = await aside.evaluate((node) => node.getBoundingClientRect().width);
    if (after < before + 60) throw new Error(`分栏拖拽无效: ${before} -> ${after}`);
    const splitWidth = Math.round(after);
    console.log(`[${stamp()}] 分栏宽度: ${Math.round(before)} -> ${splitWidth}`);

    await page.click('[data-role="panels"] summary');
    await page.locator('[data-panel-toggle="log"]').click();
    const logHidden = await page.evaluate(
      () => globalThis.document.querySelector('[data-panel="log"]')?.hidden ?? false,
    );
    if (!logHidden) throw new Error('取消勾选后日志面板没有隐藏');
    console.log(`[${stamp()}] 日志面板已隐藏`);

    // 第四阶段：Goal 面板不能把 plainGoal 返回的 ```lean 围栏当成正文显示。
    let goalText = '';
    await page.evaluate(() => {
      const editor = globalThis.__editor;
      editor.setValue('theorem goal_demo (a : Nat) : a + 0 = a := by\n  sorry');
      editor.setPosition({ lineNumber: 2, column: 3 });
      editor.focus();
    });
    const goalDeadline = Date.now() + Math.min(timeoutMs, 30_000);
    while (Date.now() < goalDeadline) {
      await page.waitForTimeout(500);
      goalText = await page.evaluate(
        () => globalThis.document.querySelector('[data-role="goal"]')?.textContent ?? '',
      );
      if (goalText.includes('⊢') && goalText.includes('a + 0 = a')) break;
    }
    if (goalText.includes('```')) {
      throw new Error(`Goal 面板显示了 Markdown 围栏: ${goalText}`);
    }
    if (!goalText.includes('⊢')) {
      throw new Error(`Goal 面板没有显示目标: ${goalText}`);
    }
    console.log(`[${stamp()}] Goal: ${goalText.replace(/\s+/g, ' ').trim()}`);

    // 第五阶段：反斜杠缩写候选的每一行都要标出对应的 Unicode 符号，而不是只有选中行。
    await page.evaluate(() => {
      const editor = globalThis.__editor;
      editor.setValue('');
      editor.setPosition({ lineNumber: 1, column: 1 });
      editor.focus();
    });
    await page.keyboard.type('\\');
    await page.waitForSelector('.suggest-widget .monaco-list-row', { timeout: 15_000 });
    const rows = await page.evaluate(() =>
      [...globalThis.document.querySelectorAll('.suggest-widget .monaco-list-row')]
        .slice(0, 6)
        .map((row) => (row.textContent ?? '').replace(/\s+/g, ' ').trim()),
    );
    const unannotated = rows.filter((row) => !row.includes('Unicode 缩写'));
    if (rows.length === 0 || unannotated.length > 0) {
      throw new Error(`缩写候选缺少 Unicode 标注: ${JSON.stringify(rows)}`);
    }
    console.log(`[${stamp()}] 缩写候选: ${JSON.stringify(rows.slice(0, 3))}`);

    // 第六阶段：成功提示必须等整个文件处理完；早到的空诊断不能先亮，晚到的错误要立即收起。
    await page.evaluate(() => {
      globalThis.__editor.setValue('example : 2 + 2 = 4 := rfl');
    });
    await page.waitForSelector('[data-role="run-ok"]:not([hidden])', { timeout: 60_000 });
    await page.evaluate(() =>
      globalThis.__renderDiagnostics({ uri: 'file:///workspace/Main.lean', diagnostics: [] }),
    );
    const hiddenAfterEarly = await page.evaluate(
      () => globalThis.document.querySelector('[data-role="run-ok"]')?.hidden ?? false,
    );
    if (!hiddenAfterEarly) throw new Error('早到的空诊断直接显示了运行通过');
    await page.waitForSelector('[data-role="run-ok"]:not([hidden])', { timeout: 30_000 });
    await page.evaluate(() =>
      globalThis.__renderDiagnostics({
        uri: 'file:///workspace/Main.lean',
        diagnostics: [
          {
            range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
            severity: 1,
            message: 'late error',
          },
        ],
      }),
    );
    await page.waitForTimeout(600);
    const hiddenAfterLateError = await page.evaluate(
      () => globalThis.document.querySelector('[data-role="run-ok"]')?.hidden ?? false,
    );
    if (!hiddenAfterLateError) throw new Error('晚到的错误没有收起运行通过');
    console.log(`[${stamp()}] 成功提示只在诊断结算后显示`);

    // 屏障不可用（documentSymbol 失败/超时）时绝不误报通过，应明确提示检查尚未确认完成。
    await page.evaluate(() => globalThis.__skipRunBarrier());
    await page.evaluate(() => globalThis.__editor.setValue('example : 3 + 3 = 6 := rfl'));
    const fallbackDeadline = Date.now() + 30_000;
    let fallbackLogged = false;
    while (Date.now() < fallbackDeadline) {
      await page.waitForTimeout(500);
      const snapshot = await read();
      if (snapshot.runOk.visible) {
        throw new Error(`屏障不可用时误亮了运行通过提示: ${snapshot.runOk.text}`);
      }
      if (snapshot.log.includes('无法确认文件处理完成')) {
        fallbackLogged = true;
        break;
      }
    }
    if (!fallbackLogged) throw new Error('屏障不可用时没有记录未确认日志');
    console.log(`[${stamp()}] 屏障不可用时未误亮通过提示，已记录未确认日志`);

    // 第七阶段：资产下载失败时给出可换源的恢复入口。
    await page.evaluate(() =>
      globalThis.__showLoadFailure('Failed to load runtime asset lean-init-00.pack.gz.bin'),
    );
    const failureUi = await page.evaluate(() => {
      const card = globalThis.document.querySelector('[data-role="load-failure"]');
      return {
        visible: !!card && !card.hidden,
        text: card?.textContent ?? '',
        sources: [...(card?.querySelectorAll('[data-source]') ?? [])].map(
          (button) => button.dataset.source,
        ),
      };
    });
    if (
      !failureUi.visible ||
      !failureUi.text.includes('运行时资产下载失败') ||
      !failureUi.text.includes('lean-init-00.pack.gz.bin') ||
      ['cdn', 'mirror', 'auto'].some((mode) => !failureUi.sources.includes(mode)) ||
      failureUi.sources.includes('github')
    ) {
      throw new Error(`资产失败恢复入口不符合预期: ${JSON.stringify(failureUi)}`);
    }
    console.log(`[${stamp()}] 资产失败换源入口正常`);
    await page.evaluate(() => globalThis.__hideLoadFailure());

    // 第八阶段：练习通过后写入完成进度，而不只是显示一次徽章。
    await page.goto(`${origin}/zh/playground?lesson=math-parity&debug`, {
      waitUntil: 'domcontentloaded',
    });
    await page.click('[data-role="start"]');
    await page.waitForSelector('[data-role="status"][data-state="ready"]', { timeout: 240_000 });
    await page.evaluate(() => {
      globalThis.__editor.setValue(
        'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\ndef Odd (n : Nat) : Prop := ∃ k, n = 2 * k + 1\n\ntheorem even_plus_odd (a b : Nat) (ha : Even a) (hb : Odd b) : Odd (a + b) := by\n  rcases ha with ⟨x, rfl⟩\n  rcases hb with ⟨y, rfl⟩\n  exact ⟨x + y, by omega⟩\n',
      );
    });
    let completionOk = false;
    const completionDeadline = Date.now() + 30_000;
    while (Date.now() < completionDeadline) {
      await page.waitForTimeout(500);
      completionOk = await page.evaluate(() => {
        const badge = globalThis.document.querySelector('[data-role="passed"]');
        const raw = globalThis.localStorage.getItem('lean:progress:completed') ?? '[]';
        try {
          return !badge?.hidden && JSON.parse(raw).includes('math-parity');
        } catch {
          return false;
        }
      });
      if (completionOk) break;
    }
    if (!completionOk) throw new Error('练习通过后没有写入完成进度');
    console.log(`[${stamp()}] 完成进度已写入 math-parity`);

    // 第九阶段：普通 worker 崩溃自动重启并保留内容；栈溢出崩溃直接转手动避免循环崩溃。
    await page.evaluate(() => {
      globalThis.__leanCrash('Lean worker exited unexpectedly (code 1)');
    });
    const crashVisible = await page.evaluate(() => {
      const el = globalThis.document.querySelector('[data-role="crash"]');
      return !!el && !el.hidden;
    });
    if (!crashVisible) throw new Error('崩溃恢复提示没有出现');
    await page.waitForSelector('[data-role="crash"]', { state: 'hidden', timeout: 240_000 });
    const preserved = await page.evaluate(() =>
      globalThis.__editor.getValue().includes('theorem even_plus_odd'),
    );
    if (!preserved) throw new Error('崩溃重启后编辑内容丢失');
    console.log(`[${stamp()}] 崩溃自动重启完成，编辑内容保留`);

    await page.evaluate(() => {
      globalThis.__leanCrash(
        'Lean pthread failed: Uncaught RangeError: Maximum call stack size exceeded',
      );
    });
    await page.waitForTimeout(1_000);
    const manualCrashState = await page.evaluate(() => {
      const card = globalThis.document.querySelector('[data-role="crash"]');
      const btn = globalThis.document.querySelector('[data-role="crash-restart"]');
      return {
        visible: !!card && !card.hidden,
        disabled: btn?.disabled ?? true,
        text: card?.textContent ?? '',
      };
    });
    if (!manualCrashState.visible || manualCrashState.disabled) {
      throw new Error(`栈溢出崩溃未直接转入可手动重启状态: ${JSON.stringify(manualCrashState)}`);
    }
    console.log(`[${stamp()}] 栈溢出崩溃已拦截自动循环并允许手动重启`);

    // 第十阶段：速查表与英文路由可正常按需加载语言包并渲染，遥测端点返回 204。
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

    // 第十一阶段：验证 SSG 水合标记、根路径原地规范化，以及布局偏移 CLS < 0.05。
    await page.addInitScript(() => {
      globalThis.__e2eCls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) globalThis.__e2eCls += entry.value;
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
          globalThis.document.head
            .querySelector('meta[name="lean-ssg"]')
            ?.getAttribute('content') ?? '',
        h1: globalThis.document.querySelector('h1')?.textContent?.trim() ?? '',
        cls: globalThis.__e2eCls ?? 0,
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
    // 根路径本身就是英文首页的规范入口，不再原地改写成 /en/ 或 /zh/。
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

    // 第十二阶段：真实 Chrome + OPFS 的 wasm64 门禁（LEAN_E2E_WASM64=1）。
    // PR #88 曾因只测 wasm32，让 wasm64 在 initialize 后 OPFS 句柄被提前关闭而崩溃循环上线。
    if (process.env.LEAN_E2E_WASM64 === '1') {
      await runWasm64Gate(context, stamp);
    }
    console.log(`E2E PASS: ${result.initializeLine?.trim()}`);
  } finally {
    await browser.close();
  }
};

main().catch((error) => {
  console.error('E2E ERROR:', error instanceof Error ? error.message : String(error));
  process.exit(2);
});
