/**
 * Lean 运行时资产下载器（Service Worker）。
 *
 * Cloudflare Pages 的静态资源不处理 Range，所以 Lean 运行时大文件优先由 Service Worker
 * 直连 R2 自定义域（不可变对象路径，CORS + CORP + Ignore query string），
 * 并保留同源 `/cdn/` 网关（Pages Function → R2 binding）与同源静态副本作为回退；
 * 切成 4MiB 分片并发下载并按预期字节数校验后合成同源响应交还给 Lean 加载器。
 *
 * 资产清单与分发源来自 config/lean4-runtime.json + src/runtime/asset-sources.mjs，
 * 与 Pages Functions、构建脚本 scripts/fetch-assets.mjs 共用同一份定义。
 *
 * 构建期由 `pnpm run build:sw` 编译为 public/sw.js，仓库里不保留手写 JS。
 */
import manifestJson from '../../config/lean4-runtime.json';
import wasm64ManifestJson from '../../config/lean4-wasm64-runtime.json';
import {
  browserAssetSources,
  isR2DirectUrl,
  isSourceMode,
  rangedAssets,
  type AssetSource,
  type RuntimeManifest,
  type SourceMode,
} from '../runtime/asset-sources.mjs';
import { parseRuntimeManifest } from '../runtime/manifest-schema';
import {
  clearCnMirrorUrlCache,
  CN_MIRROR_TIMEOUT_MS,
  getLocalTimeZone,
  invalidateCnMirrorUrl,
  isCnMirrorFallbackEscalated,
  markCnMirrorFallbackEscalated,
  readSourceModePreference,
  resolveCnMirrorPolicy,
  resolveCnMirrorUrl,
} from './cn-mirror';
import { downloadRanges, downloadStream } from './sw-download';
import { loadRangedAsset } from './sw-assemble';
import { matchesRuntimeAssetVersion, pruneStaleRuntimeCaches } from './sw-cache-prune';
import { createAssetNotifyGate, createProgressTracker } from './sw-progress';
import { runtimeCacheNameFromLockName } from '../runtime/runtime-cache-names';

const manifest = parseRuntimeManifest(manifestJson, 'wasm32 清单');
const wasm64Manifest = parseRuntimeManifest(wasm64ManifestJson, 'wasm64 清单');

const ACTIVE_RUNTIME_CACHE_KEYS = {
  wasm32: manifest.cacheKey,
  wasm64: wasm64Manifest.cacheKey,
} as const;

type RangeAsset = {
  bytes: number;
  sha256: string;
  sources: AssetSource[];
};

const sw = self as unknown as ServiceWorkerGlobalScope;

const pageOrigin = typeof sw.location?.origin === 'string' ? sw.location.origin : undefined;

const buildRangeAssets = (source: RuntimeManifest): Map<string, RangeAsset> =>
  new Map<string, RangeAsset>(
    rangedAssets(source).map((asset) => [
      asset.name,
      {
        bytes: asset.bytes,
        sha256: asset.sha256,
        sources: browserAssetSources(source, asset, undefined, { pageOrigin }),
      },
    ]),
  );

const RANGE_ASSETS = buildRangeAssets(manifest);

/**
 * 实验性 wasm64 运行时：独立清单、独立路径前缀 /wasm-lean4-64/，
 * 与稳定的 wasm32 资产互不影响（清单为空时这张表也是空的，行为不变）。
 */
const WASM64_PREFIX = '/wasm-lean4-64/';
const RANGE_ASSETS_64 = buildRangeAssets(wasm64Manifest);

const sumBytes = (assets: Map<string, RangeAsset>): number =>
  [...assets.values()].reduce((sum, asset) => sum + asset.bytes, 0);

const RANGE_TOTAL_BYTES = sumBytes(RANGE_ASSETS);

// 浏览器按资产发请求；这里累计已下载字节，给页面一个不会回跳的总进度。
const progressTracker = createProgressTracker(RANGE_TOTAL_BYTES);
const progressTracker64 = createProgressTracker(sumBytes(RANGE_ASSETS_64));

// 单资产并发 4 路且由 sw-download.ts 的共享信号量兜底（全局最多 6 条在途 Range 请求），
// 单分片 120s 预算（4MiB 只需 35KB/s），遇 429/503 按 Retry-After 退避并禁止二分放大。
const CHUNK_BYTES = 4 * 1024 * 1024;
const MAX_PARALLEL = 4;
const RETRIES = 3;
const CHUNK_TIMEOUT_MS = 120_000;
const SAME_ORIGIN_STALL_TIMEOUT_MS = 25_000;
const MIN_SPLIT_BYTES = 1 * 1024 * 1024;
const MAX_SPLIT_DEPTH = 2;

const getOrderedSources = (sources: AssetSource[], mode: SourceMode | null): AssetSource[] => {
  if (mode !== 'cdn') return sources;
  return [...sources].sort((left, right) => {
    const leftSameOrigin = left.url.startsWith('/') ? 0 : 1;
    const rightSameOrigin = right.url.startsWith('/') ? 0 : 1;
    return leftSameOrigin - rightSameOrigin;
  });
};

// 诊断强制源开关：首次请求时从 CacheStorage 懒加载，页面通过 `lean-source-mode` 消息实时刷新。
let sourceMode: SourceMode | null | undefined;

const getSourceMode = async (): Promise<SourceMode | null> => {
  if (sourceMode !== undefined) return sourceMode;
  sourceMode = await readSourceModePreference(typeof caches !== 'undefined' ? caches : null);
  return sourceMode;
};

sw.addEventListener('install', (event) => {
  // 首次安装要立刻接管，否则首个页面的大文件下载不经过 SW。
  // 已有旧版本时等待所有受控页面关闭再激活：新清单的资产字节可能已变化，
  // 直接 claim 会让还停留在旧版页面的用户按旧清单校验新字节。
  if (!sw.registration.active) {
    event.waitUntil(sw.skipWaiting());
  }
});

type LockManagerLike = {
  query?: () => Promise<{
    readonly held?: ReadonlyArray<{ readonly name?: string | null }>;
    readonly pending?: ReadonlyArray<{ readonly name?: string | null }>;
  }>;
};

const getLockManager = (): LockManagerLike | undefined => {
  if (typeof navigator === 'undefined') return undefined;
  return (navigator as unknown as { locks?: LockManagerLike }).locks;
};

/**
 * 活跃标签页在运行时生命周期内持有 OPFS 命名空间共享锁；这里把它映射回对应
 * CacheStorage 缓存名，避免新 SW 在旧标签页仍存活时删掉它们正在读取的旧版本缓存。
 */
const collectProtectedRuntimeCacheNames = async (): Promise<Set<string>> => {
  const protectedNames = new Set<string>();
  const locks = getLockManager();
  if (typeof locks?.query !== 'function') return protectedNames;
  try {
    const snapshot = await locks.query();
    for (const lock of snapshot.held ?? []) {
      const cacheName = runtimeCacheNameFromLockName(lock?.name);
      if (cacheName) protectedNames.add(cacheName);
    }
  } catch {
    // 锁查询失败时按无保护降级，由下方客户端检查决定是否保守跳过清理。
  }
  return protectedNames;
};

const pruneRuntimeCachesSafely = async (allowWithSingleClient: boolean): Promise<string[]> => {
  const clients = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const locks = getLockManager();
  const locksSupported = typeof locks?.query === 'function';
  // 无 navigator.locks 时无法区分新旧标签页：只要还有多个（或激活阶段仍有）窗口就延迟清理。
  if (!locksSupported && clients.length > (allowWithSingleClient ? 1 : 0)) return [];
  const protectedNames = await collectProtectedRuntimeCacheNames();
  return pruneStaleRuntimeCaches(caches, ACTIVE_RUNTIME_CACHE_KEYS, { protectedNames });
};

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await pruneRuntimeCachesSafely(false);
      // 仅在尚无受控窗口时主动 claim，避免覆盖其他仍停留在旧清单的标签页。
      const controlledClients = await sw.clients.matchAll({
        type: 'window',
        includeUncontrolled: false,
      });
      if (controlledClients.length === 0) {
        await sw.clients.claim();
      }
    })(),
  );
});

sw.addEventListener('message', (event) => {
  const data = event.data as { type?: string; mode?: string | null };
  if (data?.type === 'lean-source-mode') {
    sourceMode = isSourceMode(data.mode) ? data.mode : null;
    return;
  }
  if (data?.type === 'lean-invalidate-cn-mirror') {
    clearCnMirrorUrlCache();
    return;
  }
  if (data?.type === 'SKIP_WAITING') {
    event.waitUntil(sw.skipWaiting());
    return;
  }
  if (data?.type !== 'lean-prune-caches') return;
  const port = event.ports?.[0];
  event.waitUntil(
    pruneRuntimeCachesSafely(true).then((deleted) => {
      port?.postMessage({ type: 'lean-prune-caches-done', deleted });
    }),
  );
});

sw.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== sw.location.origin) return;

  const is64 = url.pathname.startsWith(WASM64_PREFIX);
  if (!is64 && !url.pathname.startsWith('/wasm-lean4/')) return;

  const rangeAssets = is64 ? RANGE_ASSETS_64 : RANGE_ASSETS;
  const tracker = is64 ? progressTracker64 : progressTracker;
  const name = url.pathname.slice((is64 ? WASM64_PREFIX : '/wasm-lean4/').length);
  const asset = rangeAssets.get(name);
  if (!asset) return;

  // 旧标签页可能带着旧 `?v=<sha256>` 请求新 SW：拒绝返回新字节，并通知该标签页引导刷新升级。
  if (!matchesRuntimeAssetVersion(url, asset.sha256)) {
    const mismatchMessage = 'Runtime asset version mismatch; reload to upgrade.';
    if (event.clientId) {
      event.waitUntil(
        sw.clients
          .get(event.clientId)
          .then((client) => {
            client?.postMessage({
              type: 'lean-runtime-version-mismatch',
              arch: is64 ? 'wasm64' : 'wasm32',
              name,
              message: mismatchMessage,
            });
          })
          .catch(() => {}),
      );
    }
    event.respondWith(
      new Response(mismatchMessage, {
        status: 409,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
          'Cross-Origin-Resource-Policy': 'same-origin',
        },
      }),
    );
    return;
  }

  const mirrorLabel =
    (is64 ? wasm64Manifest.mirror?.label : manifest.mirror?.label) ?? 'ModelScope';
  const cdnSourceUrl = asset.sources.find((source) => source.url.startsWith('/cdn/'))?.url;
  const arch = is64 ? 'wasm64' : 'wasm32';

  event.respondWith(
    (async () => {
      const mode = await getSourceMode();
      const orderedSources = getOrderedSources(asset.sources, mode);
      let mirrorAttempted = false;

      const tryCnMirror = async (
        signal: AbortSignal,
        onProgress: (loaded: number, total: number, sourceLabel?: string) => void,
      ): Promise<ArrayBuffer[] | null> => {
        if (!cdnSourceUrl || mirrorAttempted) return null;
        mirrorAttempted = true;
        const mirrorUrl = await resolveCnMirrorUrl(cdnSourceUrl, {
          signal,
          timeoutMs: CN_MIRROR_TIMEOUT_MS,
          origin: sw.location.origin,
          arch,
          sourceMode: mode,
        });
        if (!mirrorUrl) return null;
        try {
          const parts = await downloadStream({
            url: mirrorUrl,
            total: asset.bytes,
            timeoutMs: CHUNK_TIMEOUT_MS,
            stallTimeoutMs: SAME_ORIGIN_STALL_TIMEOUT_MS,
            retries: 1,
            anonymousCors: true,
            signal,
            onProgress: ({ loaded }) => onProgress(loaded, asset.bytes, mirrorLabel),
          });
          markCnMirrorFallbackEscalated();
          return parts;
        } catch (error) {
          if (signal.aborted) throw error;
          invalidateCnMirrorUrl(cdnSourceUrl, sw.location.origin);
          notifyFallback(
            is64,
            name,
            `CN mirror unavailable, falling back to R2/CDN: ${error instanceof Error ? error.message : String(error)}`,
          );
          return null;
        }
      };

      return loadRangedAsset({
        request,
        name,
        bytes: asset.bytes,
        sources: orderedSources,
        origin: sw.location.origin,
        download: async (sourceUrl, total, signal, onProgress) => {
          const policy = resolveCnMirrorPolicy(
            mode,
            getLocalTimeZone(),
            isCnMirrorFallbackEscalated(),
          );
          const isDirectR2 = isR2DirectUrl(sourceUrl);
          if (policy === 'eager') {
            const mirrorParts = await tryCnMirror(signal, onProgress);
            if (mirrorParts) return mirrorParts;
          }
          try {
            return await downloadRanges({
              url: sourceUrl,
              total,
              chunkBytes: CHUNK_BYTES,
              parallel: MAX_PARALLEL,
              timeoutMs: CHUNK_TIMEOUT_MS,
              stallTimeoutMs: SAME_ORIGIN_STALL_TIMEOUT_MS,
              retries: policy === 'on-failure' && isDirectR2 ? 1 : RETRIES,
              minSplitBytes: MIN_SPLIT_BYTES,
              maxSplitDepth: MAX_SPLIT_DEPTH,
              anonymousCors: isDirectR2,
              signal,
              onProgress: ({ loaded }) => onProgress(loaded, total),
            });
          } catch (error) {
            if (signal.aborted) throw error;
            if (policy === 'on-failure' && !mirrorAttempted) {
              const mirrorParts = await tryCnMirror(signal, onProgress);
              if (mirrorParts) return mirrorParts;
            }
            throw error;
          }
        },
        onProgress: (loaded, total, source) =>
          void notify(tracker, is64, name, loaded, total, source.label),
        onFallback: (assetName, message) => notifyFallback(is64, assetName, message),
        fallbackFetch: (req) => fetch(req),
      });
    })(),
  );
});

const shouldNotifyAsset = createAssetNotifyGate(100);

async function notify(
  tracker: ReturnType<typeof createProgressTracker>,
  is64: boolean,
  name: string,
  loaded: number,
  total: number,
  source: string,
): Promise<void> {
  const overall = tracker.record(name, loaded);

  // 分片内进度按资产各自节流；单资产或全局完成消息必须放行，否则进度条可能停在 99%。
  const done = loaded >= total || overall.loaded >= overall.total;
  if (!shouldNotifyAsset(`${is64 ? '64:' : ''}${name}`, Date.now(), done)) return;

  const clients = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clients) {
    (client as WindowClient).postMessage({
      type: 'lean-asset-progress',
      arch: is64 ? 'wasm64' : 'wasm32',
      name,
      loaded,
      total,
      overallLoaded: overall.loaded,
      overallTotal: overall.total,
      source,
    });
  }
}

function notifyFallback(is64: boolean, name: string, message: string): void {
  void (async () => {
    const clients = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      (client as WindowClient).postMessage({
        type: 'lean-asset-fallback',
        arch: is64 ? 'wasm64' : 'wasm32',
        name,
        message,
      });
    }
  })();
}
