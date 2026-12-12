/**
 * Lean 运行时资产下载器（Service Worker）。
 *
 * Cloudflare Pages 的静态资源不处理 Range，所以 102MB 的 Lean 运行时按
 * Accept-Language 选择首选源：中文环境先走魔搭（ModelScope）镜像，其他环境
 * 先走站点同源的 /cdn/ 网关（Pages Function → R2 binding）；任一源失败都按
 * 顺序回退到另一个源，最后回退到同源全量请求。
 * 每个大文件切成 4MB 分片，按预期字节数校验后合成一个同源响应交还给 Lean 加载器。
 *
 * 资产清单与分发源来自 config/lean4-runtime.json + src/asset-sources.mjs，
 * 与 Pages Functions、构建脚本 scripts/fetch-assets.mjs 共用同一份定义。
 *
 * 构建期由 `pnpm run build:sw` 编译为 public/sw.js，仓库里不保留手写 JS。
 */
import manifestJson from '../../config/lean4-runtime.json';
import wasm64ManifestJson from '../../config/lean4-wasm64-runtime.json';
import {
  assetSources,
  isSourceMode,
  pickClientLanguages,
  rangedAssets,
  resolveSourceGroup,
  SOURCE_PREFERENCE_CACHE,
  SOURCE_PREFERENCE_KEY,
  type AssetSource,
  type RuntimeManifest,
  type SourceMode,
} from '../runtime/asset-sources.mjs';
import {
  DownloadHttpError,
  downloadRanges,
  downloadStream,
  isRateLimitError,
  isStallError,
  probeRangeSupport,
} from './sw-download';
import { loadRangedAsset } from './sw-assemble';
import { createAssetNotifyGate, createProgressTracker } from './sw-progress';

const manifest = manifestJson as unknown as RuntimeManifest;
const wasm64Manifest = wasm64ManifestJson as unknown as RuntimeManifest;

const RUNTIME_CACHE_PREFIX = 'wasm-idle-assets-v1:';
const ACTIVE_RUNTIME_CACHES = new Set(
  [manifest.cacheKey, wasm64Manifest.cacheKey]
    .filter((key): key is string => typeof key === 'string' && key.length > 0)
    .map((key) => `${RUNTIME_CACHE_PREFIX}${key}`),
);

type RangeAsset = {
  bytes: number;
  /** 中文环境：魔搭优先，R2 → 同源兜底。 */
  domestic: AssetSource[];
  /** 其他环境：R2 优先，魔搭 → 同源兜底。 */
  overseas: AssetSource[];
  /** 诊断（?source=github）：GitHub 回退排最前；zstd 资产会跳过，顺序不变。 */
  github: AssetSource[];
};

const buildRangeAssets = (source: RuntimeManifest): Map<string, RangeAsset> =>
  new Map<string, RangeAsset>(
    rangedAssets(source).map((asset) => [
      asset.name,
      {
        bytes: asset.bytes,
        domestic: assetSources(source, asset, undefined, { mirrorFirst: true }),
        overseas: assetSources(source, asset, undefined, { includeMirror: true }),
        github: assetSources(source, asset, undefined, { githubFirst: true }),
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

// 运行时预取同时下载 6 个资产，每个资产再并发分片，所以这里的并发是全局并发的乘数。
// 4MiB 对齐魔搭 CDN 的缓存块；实测 12–24 条流就到吞吐平台（约 400–500Mbps 链路），
// 36 条不再更快。取 4 且由 src/sw-download.ts 的共享信号量兜底（全局最多 6 条在途
// Range 请求），多个资产同时预取也不会把并发叠成尖峰。单分片 120s 预算
//（4MiB 只需 35KB/s），预算耗尽后自动二分重试；遇到 429/503 则按 Retry-After 退避、
// 禁止二分拆分，快速失败交给下一源，避免限流窗口内放大请求。
const CHUNK_BYTES = 4 * 1024 * 1024;
const MAX_PARALLEL = 4;
const RETRIES = 3;
const CHUNK_TIMEOUT_MS = 120_000;
const SAME_ORIGIN_STALL_TIMEOUT_MS = 25_000;
const CROSS_ORIGIN_PROBE_TIMEOUT_MS = 5_000;
const CROSS_ORIGIN_CHUNK_TIMEOUT_MS = 30_000;
const CROSS_ORIGIN_STREAM_TIMEOUT_MS = 90_000;
const CROSS_ORIGIN_STALL_TIMEOUT_MS = 10_000;
const CROSS_ORIGIN_COOLDOWN_MS = 5 * 60_000;
const MIN_SPLIT_BYTES = 1 * 1024 * 1024;
const MAX_SPLIT_DEPTH = 2;

/**
 * 跨源 Range 能力按 origin 缓存：魔搭入口统一 302 到同一组 LFS CDN，
 * 一次 1 字节探测即可判断是否能用并发分片。失败结果缓存 5 分钟（避免其余 6–9 个分片
 * 重复撞超时/403 预检），仅在 TTL 到期或用户切换下载源时重新探测。
 */
const RANGE_PROBE_FAILURE_TTL_MS = 5 * 60_000;
type RangeProbeEntry = {
  readonly promise: Promise<boolean>;
  failedUntil?: number;
};
const crossOriginRanges = new Map<string, RangeProbeEntry>();
/** 跨源下载失败后短时熔断（5 分钟），避免并发拉取的其余 5 个资产轮流再撞同一个卡死镜像。 */
const crossOriginCooldownUntil = new Map<string, number>();

const supportsCrossOriginRanges = (url: string): Promise<boolean> => {
  let origin: string;
  try {
    origin = new URL(url).origin;
  } catch {
    return Promise.resolve(false);
  }
  const existing = crossOriginRanges.get(origin);
  if (existing) {
    if (existing.failedUntil === undefined) return existing.promise;
    if (Date.now() < existing.failedUntil) return existing.promise;
    crossOriginRanges.delete(origin);
  }
  const entry: RangeProbeEntry = {
    promise: probeRangeSupport(url, { timeoutMs: CROSS_ORIGIN_PROBE_TIMEOUT_MS }).then(
      (supported) => {
        if (!supported) entry.failedUntil = Date.now() + RANGE_PROBE_FAILURE_TTL_MS;
        return supported;
      },
      () => {
        entry.failedUntil = Date.now() + RANGE_PROBE_FAILURE_TTL_MS;
        return false;
      },
    ),
  };
  crossOriginRanges.set(origin, entry);
  return entry.promise;
};

const sw = self as unknown as ServiceWorkerGlobalScope;

const pruneStaleRuntimeCaches = async (): Promise<void> => {
  try {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => name.startsWith(RUNTIME_CACHE_PREFIX) && !ACTIVE_RUNTIME_CACHES.has(name))
        .map((name) => caches.delete(name)),
    );
  } catch {
    // 缓存清理失败不阻塞 SW 激活。
  }
};

sw.addEventListener('install', (event) => {
  // 首次安装要立刻接管，否则首个页面的大文件下载不经过 SW。
  // 已有旧版本时等待所有受控页面关闭再激活：新清单的资产字节可能已变化，
  // 直接 claim 会让还停留在旧版页面的用户按旧清单校验新字节。
  if (!sw.registration.active) {
    event.waitUntil(sw.skipWaiting());
  }
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await pruneStaleRuntimeCaches();
      await sw.clients.claim();
    })(),
  );
});

/**
 * 页面通过 ?source= 写的强制源。SW 读不到页面 URL，所以页面把选择放进 CacheStorage，
 * 这里启动后读一次并缓存在内存；SW 被回收重启后仍能恢复。
 */
let forcedMode: SourceMode | null | undefined;
let forcedModeVersion = 0;

const readForcedMode = async (): Promise<SourceMode | null> => {
  if (forcedMode !== undefined) return forcedMode;
  const versionAtStart = forcedModeVersion;
  let resolved: SourceMode | null;
  try {
    const cache = await caches.open(SOURCE_PREFERENCE_CACHE);
    const hit = await cache.match(SOURCE_PREFERENCE_KEY);
    const value = hit ? (await hit.text()).trim() : '';
    resolved = isSourceMode(value) ? value : null;
  } catch {
    resolved = null;
  }
  if (forcedModeVersion === versionAtStart) {
    forcedMode = resolved;
  }
  return forcedMode ?? resolved;
};

sw.addEventListener('message', (event) => {
  const data = event.data as { type?: string; mode?: unknown };
  if (data?.type !== 'lean-source-mode') return;
  const next = typeof data.mode === 'string' ? data.mode : null;
  forcedModeVersion += 1;
  forcedMode = isSourceMode(next) ? next : null;
  crossOriginRanges.clear();
  crossOriginCooldownUntil.clear();
});

const isNonRetryableClientError = (error: unknown): boolean =>
  error instanceof DownloadHttpError &&
  error.status >= 400 &&
  error.status < 500 &&
  error.status !== 408 &&
  error.status !== 429;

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

  const acceptLanguage = pickClientLanguages(
    request.headers.get('accept-language'),
    sw.navigator?.languages,
    sw.navigator?.language,
  );
  let timeZone: string | null = null;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    timeZone = null;
  }

  // respondWith 必须在事件同步阶段调用；强制源要读 CacheStorage，放到 promise 里再解析。
  event.respondWith(
    (async () => {
      const mode = await readForcedMode();
      const sources = asset[resolveSourceGroup(mode, acceptLanguage, timeZone)];

      return loadRangedAsset({
        request,
        name,
        bytes: asset.bytes,
        sources,
        origin: sw.location.origin,
        download: async (url, total, signal, onProgress) => {
          const parsedUrl = new URL(url, sw.location.origin);
          const sameOrigin = parsedUrl.origin === sw.location.origin;
          if (!sameOrigin) {
            const cooldownUntil = crossOriginCooldownUntil.get(parsedUrl.origin);
            if (cooldownUntil !== undefined) {
              if (Date.now() < cooldownUntil) {
                throw new Error(`${parsedUrl.origin} cooling down after recent stall/failure`);
              }
              crossOriginCooldownUntil.delete(parsedUrl.origin);
            }
            const streamFallback = () =>
              downloadStream({
                url,
                total,
                timeoutMs: CROSS_ORIGIN_STREAM_TIMEOUT_MS,
                stallTimeoutMs: CROSS_ORIGIN_STALL_TIMEOUT_MS,
                retries: 0,
                signal,
                onProgress: ({ loaded }) => onProgress(loaded, total),
              });
            try {
              if (!(await supportsCrossOriginRanges(url))) return await streamFallback();
              try {
                // 跨源分片仍受全局 6 条在途请求池约束，单资产 2 路即可跑满常见镜像带宽；
                // 10s 无任何字节进账即视为卡死，快速切回同源 /cdn/，不让用户干等 2 分钟。
                return await downloadRanges({
                  url,
                  total,
                  chunkBytes: CHUNK_BYTES,
                  parallel: 2,
                  timeoutMs: CROSS_ORIGIN_CHUNK_TIMEOUT_MS,
                  stallTimeoutMs: CROSS_ORIGIN_STALL_TIMEOUT_MS,
                  retries: 1,
                  minSplitBytes: MIN_SPLIT_BYTES,
                  maxSplitDepth: 1,
                  signal,
                  onProgress: ({ loaded }) => onProgress(loaded, total),
                });
              } catch (rangeError) {
                if (signal.aborted) throw signal.reason ?? new Error('Download aborted.');
                if (
                  isStallError(rangeError) ||
                  isRateLimitError(rangeError) ||
                  isNonRetryableClientError(rangeError)
                ) {
                  throw rangeError;
                }
                return await streamFallback();
              }
            } catch (error) {
              if (!signal.aborted) {
                crossOriginCooldownUntil.set(
                  parsedUrl.origin,
                  Date.now() + CROSS_ORIGIN_COOLDOWN_MS,
                );
              }
              throw error;
            }
          }
          return downloadRanges({
            url,
            total,
            chunkBytes: CHUNK_BYTES,
            parallel: MAX_PARALLEL,
            timeoutMs: CHUNK_TIMEOUT_MS,
            stallTimeoutMs: SAME_ORIGIN_STALL_TIMEOUT_MS,
            retries: RETRIES,
            minSplitBytes: MIN_SPLIT_BYTES,
            maxSplitDepth: MAX_SPLIT_DEPTH,
            signal,
            onProgress: ({ loaded }) => onProgress(loaded, total),
          });
        },
        onProgress: (loaded, total, source) =>
          void notify(tracker, is64, name, loaded, total, source.label),
        onFallback: (name, message) => notifyFallback(is64, name, message),
        fallbackFetch: (request) => fetch(request),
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
