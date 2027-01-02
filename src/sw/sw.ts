/**
 * Lean 运行时资产下载器（Service Worker）。
 *
 * Cloudflare Pages 的静态资源不处理 Range，所以 Lean 运行时大文件优先由 Service Worker
 * 直连 R2 自定义域（不可变对象路径，CORS + CORP + Ignore query string），
 * 并保留同源 `/cdn/` 网关（Pages Function → R2 binding）与同源静态副本作为回退；
 * 切成 4MiB 分片并发下载并按预期字节数校验后合成同源响应交还给 Lean 加载器。
 *
 * 资产清单与分发源来自 config/lean4-runtime.json + src/runtime/asset-sources.ts，
 * 与 Pages Functions、构建脚本 scripts/fetch-assets.ts 共用同一份定义。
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
} from '../runtime/asset-sources';
import { parseRuntimeManifest } from '../runtime/manifest-schema';
import {
  clearCnMirrorUrlCache,
  CN_MIRROR_TIMEOUT_MS,
  getLocalTimeZone,
  invalidateCnMirrorUrl,
  isCnMirrorFallbackEscalated,
  markCnMirrorFallbackEscalated,
  readSourceModePreference,
  resetCnMirrorSessionState,
  resolveCnMirrorPolicy,
  resolveCnMirrorUrl,
} from './cn-mirror';
import { downloadRanges, downloadStream } from './sw-download';
import { loadRangedAsset } from './sw-assemble';
import { createSourceCircuitBreaker, isSourceCircuitTrippedError } from './sw-source-circuit';
import {
  matchesRuntimeAssetVersion,
  pruneRuntimeCachesWithLocks,
  type LockManagerLike,
} from './sw-cache-prune';
import { broadcastToClients, createAssetNotifyGate, createProgressTracker } from './sw-progress';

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

type SwClient = {
  postMessage: (message: unknown) => void;
};

type SwClientsApi = {
  matchAll: (options: {
    type: 'window';
    includeUncontrolled: boolean;
  }) => Promise<readonly SwClient[]>;
  claim: () => Promise<void>;
  get: (id: string) => Promise<SwClient | undefined>;
};

type SwEvent = {
  waitUntil: (promise: Promise<unknown>) => void;
  respondWith: (response: Promise<Response> | Response) => void;
  data?: unknown;
  ports?: readonly SwClient[];
  request: Request;
  clientId?: string;
};

type SwScope = {
  location: { origin: string };
  registration: { active?: unknown };
  clients: SwClientsApi;
  addEventListener: (type: string, listener: (event: SwEvent) => void) => void;
  skipWaiting: () => Promise<void>;
};

const sw = self as unknown as SwScope;

const pageOrigin = typeof sw.location?.origin === 'string' ? sw.location.origin : undefined;

export const buildRangeAssets = (
  source: RuntimeManifest,
  origin: string | undefined = pageOrigin,
): Map<string, RangeAsset> => {
  const manifestAssets = Array.isArray(source?.assets) ? source.assets : [];
  return new Map<string, RangeAsset>(
    rangedAssets({ ...source, assets: manifestAssets }).map((asset) => [
      asset.name,
      {
        bytes: asset.bytes,
        sha256: asset.sha256,
        sources: browserAssetSources(
          source,
          asset,
          undefined,
          origin !== undefined ? { pageOrigin: origin } : undefined,
        ),
      },
    ]),
  );
};

const RANGE_ASSETS = buildRangeAssets(manifest);

/**
 * wasm64（64 位）运行时：独立清单、独立路径前缀 /wasm-lean4-64/，
 * 与稳定的 wasm32 资产互不影响（清单为空时这张表也是空的，行为不变）。
 */
const WASM64_PREFIX = '/wasm-lean4-64/';
const RANGE_ASSETS_64 = buildRangeAssets(wasm64Manifest);

export const sumBytes = (assets: Map<string, RangeAsset>): number =>
  [...assets.values()].reduce((sum, asset) => sum + asset.bytes, 0);

const RANGE_TOTAL_BYTES = sumBytes(RANGE_ASSETS);

// 浏览器按资产发请求；这里累计已下载字节，给页面一个不会回跳的总进度。
const progressTracker = createProgressTracker(RANGE_TOTAL_BYTES);
const progressTracker64 = createProgressTracker(sumBytes(RANGE_ASSETS_64));

// 单资产并发 4 路且由 sw-download.ts 的共享信号量兜底（全局最多 6 条在途 Range 请求）；
// 2MiB 分片让 11–13MiB wasm64 核心包可切出 6 片吃满并发并降低单分片重传代价。
// 单分片 120s 根预算（含重试与二分），拆分 TTFB 与流卡死超时避免代理抖动误杀健康分片；
// 遇 429/503 按 Retry-After 退避并禁止二分放大。
const CHUNK_BYTES = 2 * 1024 * 1024;
const MAX_PARALLEL = 4;
const RETRIES = 3;
const CHUNK_TIMEOUT_MS = 120_000;
const R2_DIRECT_TTFB_TIMEOUT_MS = 12_000;
const R2_DIRECT_STALL_TIMEOUT_MS = 15_000;
const SAME_ORIGIN_TTFB_TIMEOUT_MS = 25_000;
const SAME_ORIGIN_STALL_TIMEOUT_MS = 25_000;
const MIN_SPLIT_BYTES = 1 * 1024 * 1024;

// R2 直连源级会话熔断器：连续 2 次卡死/失败才熔断并中止同源兄弟请求，避免单次代理抖动误伤。
const r2DirectCircuit = createSourceCircuitBreaker({ stallFailureThreshold: 2 });
const MAX_SPLIT_DEPTH = 2;

export const getOrderedSources = (
  sources: AssetSource[],
  mode: SourceMode | null,
): AssetSource[] => {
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

export const getLockManager = (): LockManagerLike | undefined => {
  if (typeof navigator === 'undefined') return undefined;
  return (navigator as unknown as { locks?: LockManagerLike }).locks;
};

const pruneRuntimeCachesSafely = async (allowWithSingleClient: boolean): Promise<string[]> => {
  const clients = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return pruneRuntimeCachesWithLocks({
    cacheStorage: caches,
    activeKeys: ACTIVE_RUNTIME_CACHE_KEYS,
    locks: getLockManager(),
    clientCount: clients.length,
    allowWithSingleClient,
  });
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
  const data = event.data as { type?: string; mode?: string | null; arch?: string };
  if (data?.type === 'lean-source-mode') {
    sourceMode = isSourceMode(data.mode) ? data.mode : null;
    r2DirectCircuit.reset();
    if (sourceMode === 'mirror') resetCnMirrorSessionState();
    return;
  }
  if (data?.type === 'lean-reset-progress') {
    if (data.arch === 'wasm64') progressTracker64.clear();
    else if (data.arch === 'wasm32') progressTracker.clear();
    else {
      progressTracker.clear();
      progressTracker64.clear();
    }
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
      const clientId = event.clientId;
      event.waitUntil(
        Promise.resolve()
          .then(() => sw.clients.get(clientId))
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
          onUnavailable: (reason) => {
            if (reason === 'aborted' || reason === 'forced-cdn') return;
            notifyFallback(is64, name, `CN mirror skipped (${reason}), using R2/CDN`);
          },
        });
        if (!mirrorUrl) return null;
        try {
          let escalated = false;
          const parts = await downloadStream({
            url: mirrorUrl,
            total: asset.bytes,
            timeoutMs: CHUNK_TIMEOUT_MS,
            ttfbTimeoutMs: R2_DIRECT_TTFB_TIMEOUT_MS,
            stallTimeoutMs: SAME_ORIGIN_STALL_TIMEOUT_MS,
            retries: 1,
            anonymousCors: true,
            signal,
            onProgress: ({ loaded }) => {
              if (!escalated && loaded > 0) {
                escalated = true;
                markCnMirrorFallbackEscalated();
              }
              onProgress(loaded, asset.bytes, mirrorLabel);
            },
          });
          if (!escalated) markCnMirrorFallbackEscalated();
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

      const circuitGeneration = r2DirectCircuit.getGeneration();
      let servedByMirror = false;
      return loadRangedAsset({
        request,
        name,
        bytes: asset.bytes,
        sources: orderedSources,
        origin: sw.location.origin,
        sourceCircuit: {
          getKey: (source) => (isR2DirectUrl(source.url) ? 'r2-direct' : null),
          isOpen: (key) => r2DirectCircuit.isOpen(key, circuitGeneration),
          recordSuccess: (key) => {
            if (!servedByMirror) r2DirectCircuit.recordSuccess(key, circuitGeneration);
          },
          recordFailure: (key, error) =>
            r2DirectCircuit.recordFailure(key, error, circuitGeneration),
          registerInflight: (key, controller) =>
            r2DirectCircuit.registerInflight(key, controller, circuitGeneration),
        },
        download: async (sourceUrl, total, signal, onProgress) => {
          servedByMirror = false;
          const policy = resolveCnMirrorPolicy(
            mode,
            getLocalTimeZone(),
            isCnMirrorFallbackEscalated(),
          );
          const isDirectR2 = isR2DirectUrl(sourceUrl);
          if (policy === 'eager') {
            const mirrorParts = await tryCnMirror(signal, onProgress);
            if (mirrorParts) {
              servedByMirror = true;
              return mirrorParts;
            }
          }
          try {
            return await downloadRanges({
              url: sourceUrl,
              total,
              chunkBytes: CHUNK_BYTES,
              parallel: MAX_PARALLEL,
              timeoutMs: CHUNK_TIMEOUT_MS,
              ttfbTimeoutMs: isDirectR2 ? R2_DIRECT_TTFB_TIMEOUT_MS : SAME_ORIGIN_TTFB_TIMEOUT_MS,
              stallTimeoutMs: isDirectR2
                ? R2_DIRECT_STALL_TIMEOUT_MS
                : SAME_ORIGIN_STALL_TIMEOUT_MS,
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
              if (mirrorParts) {
                if (isDirectR2 && !isSourceCircuitTrippedError(error)) {
                  r2DirectCircuit.recordFailure('r2-direct', error, circuitGeneration);
                }
                servedByMirror = true;
                return mirrorParts;
              }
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

export async function notify(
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

  try {
    await broadcastToClients(sw.clients, {
      type: 'lean-asset-progress',
      arch: is64 ? 'wasm64' : 'wasm32',
      name,
      loaded,
      total,
      overallLoaded: overall.loaded,
      overallTotal: overall.total,
      source,
    });
  } catch {
    // 客户端广播失败不得影响下载主流程。
  }
}

export function notifyFallback(is64: boolean, name: string, message: string): void {
  try {
    void broadcastToClients(sw.clients, {
      type: 'lean-asset-fallback',
      arch: is64 ? 'wasm64' : 'wasm32',
      name,
      message,
    }).catch(() => {});
  } catch {
    // 客户端广播失败不得影响下载主流程。
  }
}
