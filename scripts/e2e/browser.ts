/**
 * Playwright 浏览器端到端共享原语：网关探活、上下文初始化、Service Worker 就绪、OPFS/内存采样与架构切换。
 */
import { readFileSync } from 'node:fs';
import type { Browser, BrowserContext, Page } from 'playwright-core';

interface Wasm64ConfigAsset {
  name: string;
}

interface Wasm64Config {
  assets: Wasm64ConfigAsset[];
}

export interface LinearMemorySnapshot {
  peakBytes: number;
  lastBytes: number;
}

export interface OpfsDirStat {
  name: string;
  files: number;
  bytes: number;
  partials: number;
}

export interface OpfsStats {
  dirs: OpfsDirStat[];
  usage?: number | null;
  quota?: number | null;
  error?: string;
}

export interface CachePackEntry {
  cache: string;
  url: string;
  bytes: number;
}

export interface CacheStats {
  names: string[];
  packEntries: CachePackEntry[];
}

interface PerformanceWithMemory extends Performance {
  memory?: { usedJSHeapSize?: number };
  measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }>;
}

interface EditorHandle {
  setValue: (value: string) => void;
  getValue: () => string;
  setPosition: (pos: { lineNumber: number; column: number }) => void;
  focus: () => void;
}

interface BrowserGlobals {
  __leanHeapSamples?: number[];
  __leanHeapTimer?: ReturnType<typeof setInterval>;
  __leanMemorySnapshot?: () => LinearMemorySnapshot | null | undefined;
  __editor?: EditorHandle;
  performance: PerformanceWithMemory;
}

const wasm64Config = JSON.parse(
  readFileSync(new URL('../../config/lean4-wasm64-runtime.json', import.meta.url), 'utf8'),
) as Wasm64Config;

export const WASM64_EXPECTED_PACK_COUNT = wasm64Config.assets.filter((asset) =>
  asset.name.endsWith('.pack.zst.bin'),
).length;

export const port = Number(process.env.LEAN_GATEWAY_PORT ?? 4174);
export const origin = `http://127.0.0.1:${port}`;
export const timeoutMs = Number(process.env.LEAN_E2E_TIMEOUT_MS ?? 300_000);
export const channel =
  process.env.LEAN_E2E_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome');
export const executablePath = process.env.LEAN_E2E_EXECUTABLE || undefined;
export const perfOnly = process.env.LEAN_E2E_PERF_ONLY === '1';
export const STALE_OPFS_NAMESPACE = 'wasm64-e2e-stale';

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const waitForGateway = async (): Promise<void> => {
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

export const badLogPattern =
  /分片回退|Failed to fetch|运行时错误|Runtime error|RuntimeError|pthread failed|InvalidStateError|access handle was already closed/i;

export const measureMemoryBytes = async (page: Page): Promise<number | null> => {
  try {
    return await page.evaluate(async () => {
      const perf = (globalThis as unknown as BrowserGlobals).performance;
      if (typeof perf.measureUserAgentSpecificMemory !== 'function') return null;
      const result = await perf.measureUserAgentSpecificMemory();
      return result.bytes;
    });
  } catch {
    return null;
  }
};

/** 主线程 JS 堆峰值：只读 performance.memory，不含 Memory64 虚拟地址预留。 */
export const startHeapSampler = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const win = globalThis as unknown as BrowserGlobals;
    const samples: number[] = [];
    win.__leanHeapSamples = samples;
    win.__leanHeapTimer = setInterval(() => {
      const used = win.performance?.memory?.usedJSHeapSize;
      if (typeof used === 'number') samples.push(used);
    }, 100);
  });

export const stopHeapSampler = async (page: Page): Promise<number | null> => {
  try {
    return await page.evaluate(() => {
      const win = globalThis as unknown as BrowserGlobals;
      if (win.__leanHeapTimer) clearInterval(win.__leanHeapTimer);
      const samples = win.__leanHeapSamples ?? [];
      delete win.__leanHeapTimer;
      delete win.__leanHeapSamples;
      return samples.length > 0 ? Math.max(...samples) : null;
    });
  } catch {
    return null;
  }
};

/** 汇总 OPFS 中 wasm64 包的落盘体积，用于确认「只落一份盘」。 */
export const readOpfsStats = async (page: Page): Promise<OpfsStats> =>
  page.evaluate(async () => {
    try {
      const root = await navigator.storage.getDirectory();
      const packs = await root.getDirectoryHandle('lean-packs-v1');
      const dirs: OpfsDirStat[] = [];
      for await (const [name, handle] of packs as unknown as AsyncIterable<
        [string, FileSystemHandle]
      >) {
        if (handle.kind !== 'directory' || !name.startsWith('wasm64')) continue;
        let files = 0;
        let bytes = 0;
        let partials = 0;
        for await (const [fileName, fileHandle] of handle as unknown as AsyncIterable<
          [string, FileSystemHandle]
        >) {
          if (fileHandle.kind !== 'file') continue;
          files += 1;
          if (fileName.endsWith('.partial')) partials += 1;
          bytes += (await (fileHandle as FileSystemFileHandle).getFile()).size;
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
export const readCacheStats = async (page: Page): Promise<CacheStats> =>
  page.evaluate(async () => {
    const names = await globalThis.caches.keys();
    const packEntries: CachePackEntry[] = [];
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

export const switchToWasm64 = async (page: Page): Promise<void> => {
  // 面板水合前点击会丢失（监听器尚未挂上），因此反复尝试直到架构真的切换成功。
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const outcome = await page.evaluate(() => {
      const button = globalThis.document.querySelector<HTMLButtonElement>(
        '[data-runtime-arch="wasm64"]',
      );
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

export const waitForInitialize = async (
  page: Page,
  label: string,
  archLabel = 'wasm64',
): Promise<string> => {
  const pageErrors: string[] = [];
  const onPageError = (error: Error): void => {
    pageErrors.push(error.message);
  };
  page.on('pageerror', onPageError);
  try {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await page.waitForTimeout(500);
      const snapshot = await page.evaluate(() => ({
        state:
          globalThis.document.querySelector<HTMLElement>('[data-role="status"]')?.dataset.state,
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
  } finally {
    page.off('pageerror', onPageError);
  }
};

/** 通过 debug 钩子读取 Wasm 线性内存水位（事件驱动记录的峰值与当前值）。 */
export const readLinearMemory = (page: Page): Promise<LinearMemorySnapshot | null> =>
  page.evaluate(() => {
    const snapshot = (globalThis as unknown as BrowserGlobals).__leanMemorySnapshot?.();
    return snapshot ? { peakBytes: snapshot.peakBytes, lastBytes: snapshot.lastBytes } : null;
  });

/** 写入一段必然产生真实诊断的代码，并等到诊断渲染完成。 */
export const measureFirstDiagnostic = async (
  page: Page,
  source: string,
  archLabel: string,
): Promise<number> => {
  const startedAt = Date.now();
  const pageErrors: string[] = [];
  const onPageError = (error: Error): void => {
    pageErrors.push(error.message);
  };
  page.on('pageerror', onPageError);
  try {
    await page.evaluate((code) => {
      const editor = (globalThis as unknown as BrowserGlobals).__editor;
      if (!editor) throw new Error('debug editor handle missing');
      editor.setValue(code);
    }, source);
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await page.waitForTimeout(250);
      const snapshot = await page.evaluate(() => {
        const runOk = globalThis.document.querySelector<HTMLElement>('[data-role="run-ok"]');
        return {
          state:
            globalThis.document.querySelector<HTMLElement>('[data-role="status"]')?.dataset.state,
          log: globalThis.document.querySelector('[data-role="log"]')?.textContent ?? '',
          runOkVisible: Boolean(runOk) && !runOk?.hidden,
          diagnostics: [
            ...globalThis.document.querySelectorAll('[data-role="diagnostics"] li'),
          ].map((node) => (node.textContent ?? '').trim()),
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
  } finally {
    page.off('pageerror', onPageError);
  }
};

export const createBrowserContext = (browser: Browser): Promise<BrowserContext> =>
  // 固定海外英文环境：让 Service Worker 走同源 /cdn/ 网关，避免本机中文/中国时区优先命中外部镜像。
  browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: 'en-US',
    timezoneId: 'UTC',
    extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' },
  });

export const ensureServiceWorkerReady = async (page: Page): Promise<void> => {
  await page.goto(`${origin}/zh/playground?debug`, { waitUntil: 'domcontentloaded' });

  // 慢 runner 上 Service Worker 的注册与激活可能超过 1s；等 ready 再断言，避免固定等待造成偶发失败。
  const env = await page.evaluate(async () => {
    const registration =
      'serviceWorker' in navigator
        ? await Promise.race([
            navigator.serviceWorker.ready,
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 30_000)),
          ])
        : null;
    const worker = registration?.active ?? null;
    if (worker && worker.state !== 'activated') {
      await Promise.race([
        new Promise<null>((resolve) => {
          worker.addEventListener('statechange', () => {
            if (worker.state === 'activated') resolve(null);
          });
        }),
        new Promise<void>((resolve) => setTimeout(resolve, 10_000)),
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

  if (!env.controlled) {
    const controlled = await page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          if (navigator.serviceWorker.controller) {
            resolve(true);
            return;
          }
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
