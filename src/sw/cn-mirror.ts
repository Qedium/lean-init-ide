/**
 * 中国大陆魔搭（ModelScope）二跳直连解析器（SW 与主线程共用）。
 *
 * 原理：
 * 1. 海外默认优先直连 R2 自定义域，零镜像探针；
 *    中国大陆目标时区（UTC+8）、诊断开关 `?source=mirror` 或本会话已升级时，
 *    直接优先批量解析 `GET /cdn/_cn-mirror-batch?arch=wasm32|wasm64`
 *    （扩展包或未命中单文件走 `/cdn/<key>?mirror=1`），拿到带签名阿里云 CDN 二跳直链（`cdn-lfs-*.modelscope.cn`），
 *    避免大陆节点在 R2 直连分片上白等超时后再切换。
 * 2. 解析请求带 8–10s 有界超时并透传 AbortSignal，既避免跨洋握手无限挂起，
 *    也让正常握手慢的地区仍有机会拿到二跳地址；连不上二跳、返回非 2xx、
 *    读流彻底卡死或 SHA-256 不符时回退同源 `/cdn/`。
 * 3. 海外用户默认零镜像探针；若收到 `{ reason: 'non-cn' }` 则在当前会话内熔断，后续零额外请求。
 */
import {
  isSourceMode,
  prefersDomesticMirror,
  SOURCE_PREFERENCE_CACHE,
  SOURCE_PREFERENCE_KEY,
  type SourceMode,
} from '../runtime/asset-sources';

export const CN_MIRROR_QUERY_PARAM = 'mirror';
export const CN_MIRROR_QUERY_VALUE = '1';
export const CN_MIRROR_FORCE_QUERY_PARAM = 'force';
export const CN_MIRROR_FORCE_QUERY_VALUE = '1';
export const CN_MIRROR_BATCH_KEY = '_cn-mirror-batch';

export type CnMirrorArch = 'wasm32' | 'wasm64';

const ALLOWED_CN_MIRROR_HOST_RE = /^cdn-lfs(?:-[a-z0-9-]+)?\.modelscope\.cn$/i;
const CLIENT_CACHE_TTL_MS = 10 * 60_000;
const OSS_EXPIRES_SAFETY_MS = 30_000;
/** 镜像解析请求的默认有界超时（8–10s 区间内），避免跨洋握手无限挂起。 */
export const CN_MIRROR_TIMEOUT_MS = 9_000;
export const CN_MIRROR_MAX_TIMEOUT_MS = 10_000;

type InflightBatchEntry = {
  promise: Promise<void>;
  controller: AbortController;
  activeWaiters: number;
  returnedNonCn: boolean;
  resolvedUrls: Map<string, string>;
};

let cnMirrorDisabledForSession = false;
let cnMirrorEscalatedForSession = false;
let sessionEpoch = 0;
const resolvedUrlCache = new Map<string, { url: string; expiresAt: number }>();
const inflightBatch = new Map<string, InflightBatchEntry>();

export const resetCnMirrorSessionState = (): void => {
  sessionEpoch += 1;
  cnMirrorDisabledForSession = false;
  cnMirrorEscalatedForSession = false;
  resolvedUrlCache.clear();
  for (const entry of inflightBatch.values()) {
    entry.controller.abort();
  }
  inflightBatch.clear();
};

/** 仅清理已解析二跳 URL 缓存并解除慢路径升级状态，不改变海外会话级熔断状态。 */
export const clearCnMirrorUrlCache = (): void => {
  cnMirrorEscalatedForSession = false;
  resolvedUrlCache.clear();
};

/** 读取当前会话是否已因主源失败/卡死而升级为优先走魔搭二跳镜像。 */
export const isCnMirrorFallbackEscalated = (): boolean =>
  cnMirrorEscalatedForSession && !cnMirrorDisabledForSession;

/** 记录当前会话已触发按需魔搭镜像回退，后续大文件可直接复用已解析的批量直链。 */
export const markCnMirrorFallbackEscalated = (): void => {
  if (!cnMirrorDisabledForSession) {
    cnMirrorEscalatedForSession = true;
  }
};

/** 安全读取运行环境 IANA 时区，不可用时返回 null。 */
export const getLocalTimeZone = (): string | null => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
};

export type CnMirrorPolicy = 'off' | 'eager' | 'on-failure' | 'none';

/**
 * 决定当前下载的魔搭二跳镜像触发策略：
 * - `cdn` 诊断开关：`'off'`（完全跳过）；
 * - `mirror` 诊断开关：`'eager'`（立刻走二跳解析）；
 * - 本会话已因主源失败/超时/卡死升级：`'eager'`（复用已获得的批量直链，避免逐文件重复等超时）；
 * - 自动模式且命中 UTC+8 目标圈时区：`'eager'`（优先走魔搭二跳，不可用时再回退 R2 直连 / 同源 `/cdn/`）；
 * - 其他地区自动模式：`'on-failure'`（先直连 R2，避免冷启动额外探针；若 R2 失败或卡死则按需尝试一次魔搭，服务端若回 `non-cn` 则会话级熔断并直退同源 `/cdn/`）。
 */
export const resolveCnMirrorPolicy = (
  mode?: SourceMode | string | null,
  timeZone?: string | null,
  escalated = false,
): CnMirrorPolicy => {
  if (mode === 'cdn') return 'off';
  if (mode === 'mirror') return 'eager';
  if (escalated) return 'eager';
  return prefersDomesticMirror(timeZone) ? 'eager' : 'on-failure';
};

/** 解析阿里云 OSS 签名 URL 的 `Expires`（秒级时间戳），缺失或非法时返回 null。 */
export const parseOssExpiresAt = (rawUrl: string): number | null => {
  try {
    const parsed = new URL(rawUrl);
    const raw =
      parsed.searchParams.get('Expires') ??
      parsed.searchParams.get('expires') ??
      parsed.searchParams.get('x-oss-expires');
    if (!raw) return null;
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0) return null;
    return value > 1e12 ? value : value * 1000;
  } catch {
    return null;
  }
};

/** 把缓存 TTL 钳位到 OSS 签名剩余有效期（留 30s 安全余量），无 `Expires` 时保持原 TTL。 */
export const clampCacheTtlMs = (ttlMs: number, rawUrl: string, now: number): number => {
  const expiresAt = parseOssExpiresAt(rawUrl);
  if (expiresAt === null) return ttlMs;
  return Math.max(0, Math.min(ttlMs, expiresAt - OSS_EXPIRES_SAFETY_MS - now));
};

/** 通知已激活的 Service Worker 清空镜像二跳 URL 缓存（主线程校验失败时调用）。 */
export const notifyCnMirrorInvalidation = (): void => {
  try {
    const navigatorLike = (
      globalThis as {
        navigator?: {
          serviceWorker?: { controller?: { postMessage?: (message: unknown) => void } };
        };
      }
    ).navigator;
    navigatorLike?.serviceWorker?.controller?.postMessage?.({ type: 'lean-invalidate-cn-mirror' });
  } catch {
    // 无 SW 或跨源受限环境静默忽略。
  }
};

/** 诊断开关 `?source=cdn` 强制走同源 `/cdn/` 时跳过国内镜像解析。 */
export const shouldSkipCnMirror = (mode: SourceMode | string | null | undefined): boolean =>
  mode === 'cdn';

/** 从共享 CacheStorage 读取 `?source=` 诊断开关；未设置或存储不可用时返回 null。 */
export const readSourceModePreference = async (
  cacheStorage?: { open(cacheName: string): Promise<Pick<Cache, 'match'>> } | null,
): Promise<SourceMode | null> => {
  if (!cacheStorage) return null;
  try {
    const cache = await cacheStorage.open(SOURCE_PREFERENCE_CACHE);
    const hit = await cache.match(SOURCE_PREFERENCE_KEY);
    const value = hit ? (await hit.text()).trim() : '';
    return isSourceMode(value) ? value : null;
  } catch {
    return null;
  }
};

export const isAllowedCnMirrorUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return ALLOWED_CN_MIRROR_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
};

export const extractCdnAssetKey = (cdnUrl: string, origin?: string): string | null => {
  try {
    const base = origin ?? 'https://origin.invalid';
    const parsed = new URL(cdnUrl, base);
    if (!parsed.pathname.startsWith('/cdn/')) return null;
    if (parsed.origin !== new URL(base).origin) return null;
    const key = parsed.pathname.slice('/cdn/'.length);
    return key || null;
  } catch {
    return null;
  }
};

export const buildCnMirrorResolveUrl = (
  cdnUrl: string,
  origin?: string,
  force = false,
): string | null => {
  try {
    const base = origin ?? 'https://origin.invalid';
    const parsed = new URL(cdnUrl, base);
    if (!parsed.pathname.startsWith('/cdn/')) return null;
    if (parsed.origin !== new URL(base).origin) return null;
    parsed.searchParams.set(CN_MIRROR_QUERY_PARAM, CN_MIRROR_QUERY_VALUE);
    if (force) {
      parsed.searchParams.set(CN_MIRROR_FORCE_QUERY_PARAM, CN_MIRROR_FORCE_QUERY_VALUE);
    }
    if (cdnUrl.startsWith('/') && !cdnUrl.startsWith('//')) {
      return `${parsed.pathname}${parsed.search}`;
    }
    return parsed.toString();
  } catch {
    return null;
  }
};

export const buildCnMirrorBatchUrl = (
  arch: CnMirrorArch,
  origin?: string,
  force = false,
): string => {
  const params = new URLSearchParams({ arch });
  if (force) params.set(CN_MIRROR_FORCE_QUERY_PARAM, CN_MIRROR_FORCE_QUERY_VALUE);
  const path = `/cdn/${CN_MIRROR_BATCH_KEY}?${params.toString()}`;
  return origin ? new URL(path, origin).toString() : path;
};

const getCachedUrl = (key: string, now: number): string | null => {
  const hit = resolvedUrlCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= now) {
    resolvedUrlCache.delete(key);
    return null;
  }
  return hit.url;
};

export const invalidateCnMirrorUrl = (cdnUrl: string, origin?: string): void => {
  const key = extractCdnAssetKey(cdnUrl, origin);
  if (key) resolvedUrlCache.delete(key);
};

export type CnMirrorUnavailableReason =
  'disabled-session' | 'forced-cdn' | 'aborted' | 'invalid-key' | 'non-cn' | 'resolve-failed';

export type ResolveCnMirrorOptions = {
  readonly fetchImpl?: typeof fetch;
  readonly signal?: AbortSignal;
  /** 可选超时上限；缺省使用 `CN_MIRROR_TIMEOUT_MS`，最大钳位到 `CN_MIRROR_MAX_TIMEOUT_MS`。 */
  readonly timeoutMs?: number;
  readonly origin?: string;
  /** 传入运行时架构时，同架构并发请求自动合并为一次 `/cdn/_cn-mirror-batch` 批量解析。 */
  readonly arch?: CnMirrorArch;
  /** 诊断强制源模式；`'cdn'` 时直接跳过国内镜像解析。 */
  readonly sourceMode?: SourceMode | null;
  readonly now?: () => number;
  /** 可选回调：解析返回 null 时报告具体原因，便于 SW 输出诊断日志。 */
  readonly onUnavailable?: (reason: CnMirrorUnavailableReason) => void;
};

const boundedTimeoutMs = (timeoutMs?: number): number => {
  if (timeoutMs === undefined) return CN_MIRROR_TIMEOUT_MS;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return 0;
  return Math.min(timeoutMs, CN_MIRROR_MAX_TIMEOUT_MS);
};

const fetchJsonWithOptionalTimeout = async (
  url: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
  timeoutMs?: number,
): Promise<Record<string, unknown> | null> => {
  const effectiveTimeoutMs = boundedTimeoutMs(timeoutMs);
  const useController = Boolean(signal || effectiveTimeoutMs > 0);
  const controller = useController ? new AbortController() : null;
  const onAbort = () => controller?.abort(signal?.reason);
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer =
    controller && effectiveTimeoutMs > 0
      ? setTimeout(() => controller.abort(), effectiveTimeoutMs)
      : null;

  try {
    const response = await fetchImpl(url, {
      cache: 'no-store',
      credentials: 'same-origin',
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!response.ok) {
      await response.body?.cancel?.().catch(() => {});
      return null;
    }
    const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
    if (!contentType.includes('application/json')) {
      await response.body?.cancel?.().catch(() => {});
      return null;
    }
    const payload = (await response.json()) as unknown;
    return payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  } catch {
    return null;
  } finally {
    if (timer !== null) clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
};

const joinBatch = async (
  batchKey: string,
  entry: InflightBatchEntry,
  signal?: AbortSignal,
): Promise<void> => {
  if (signal?.aborted) return;
  entry.activeWaiters += 1;
  let settled = false;
  const leave = (shouldAbort: boolean) => {
    if (settled) return;
    settled = true;
    entry.activeWaiters -= 1;
    if (shouldAbort && entry.activeWaiters === 0 && !entry.controller.signal.aborted) {
      if (inflightBatch.get(batchKey) === entry) inflightBatch.delete(batchKey);
      entry.controller.abort(signal?.reason);
    }
  };
  if (!signal) {
    try {
      await entry.promise;
    } finally {
      leave(false);
    }
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      leave(true);
      resolve();
    };
    signal.addEventListener('abort', onAbort, { once: true });
    void entry.promise.finally(() => {
      signal.removeEventListener('abort', onAbort);
    });
    entry.promise.then(
      () => {
        leave(false);
        resolve();
      },
      (error: unknown) => {
        leave(false);
        reject(
          error instanceof Error
            ? error
            : new Error(typeof error === 'string' ? error : 'CN mirror request failed.'),
        );
      },
    );
  });
};

const cacheResolvedUrl = (assetKey: string, rawUrl: string, now: () => number): string => {
  const current = now();
  const ttl = clampCacheTtlMs(CLIENT_CACHE_TTL_MS, rawUrl, current);
  if (ttl > 0) {
    resolvedUrlCache.set(assetKey, { url: rawUrl, expiresAt: current + ttl });
  }
  return rawUrl;
};

const prefetchBatchForArch = async (
  arch: CnMirrorArch,
  fetchImpl: typeof fetch,
  origin: string | undefined,
  now: () => number,
  timeoutMs?: number,
  signal?: AbortSignal,
  force = false,
): Promise<{ nonCn: boolean; resolvedUrls: ReadonlyMap<string, string> }> => {
  const batchKey = `${arch}:${force ? 'force' : 'auto'}`;
  const existing = inflightBatch.get(batchKey);
  if (existing && !existing.controller.signal.aborted) {
    await joinBatch(batchKey, existing, signal);
    return {
      nonCn: existing.returnedNonCn || (!force && cnMirrorDisabledForSession),
      resolvedUrls: existing.resolvedUrls,
    };
  }
  const requestEpoch = sessionEpoch;
  const controller = new AbortController();
  const entry: InflightBatchEntry = {
    promise: Promise.resolve(),
    controller,
    activeWaiters: 0,
    returnedNonCn: false,
    resolvedUrls: new Map<string, string>(),
  };
  entry.promise = (async () => {
    const batchUrl = buildCnMirrorBatchUrl(arch, origin, force);
    const payload = await fetchJsonWithOptionalTimeout(
      batchUrl,
      fetchImpl,
      entry.controller.signal,
      timeoutMs,
    );
    if (!payload) return;
    const isCurrentEpoch = requestEpoch === sessionEpoch;
    if (payload.reason === 'non-cn') {
      entry.returnedNonCn = true;
      if (!force && isCurrentEpoch) cnMirrorDisabledForSession = true;
      return;
    }
    const urls = payload.urls;
    if (urls && typeof urls === 'object') {
      for (const [assetKey, rawUrl] of Object.entries(urls as Record<string, unknown>)) {
        if (typeof rawUrl === 'string' && isAllowedCnMirrorUrl(rawUrl)) {
          entry.resolvedUrls.set(assetKey, rawUrl);
          if (isCurrentEpoch) {
            cacheResolvedUrl(assetKey, rawUrl, now);
          }
        }
      }
    }
  })().finally(() => {
    if (inflightBatch.get(batchKey) === entry) inflightBatch.delete(batchKey);
  });
  inflightBatch.set(batchKey, entry);
  await joinBatch(batchKey, entry, signal);
  return {
    nonCn: entry.returnedNonCn || (!force && cnMirrorDisabledForSession),
    resolvedUrls: entry.resolvedUrls,
  };
};

export const resolveCnMirrorUrl = async (
  cdnUrl: string,
  options: ResolveCnMirrorOptions = {},
): Promise<string | null> => {
  const { onUnavailable } = options;
  if (shouldSkipCnMirror(options.sourceMode)) {
    onUnavailable?.('forced-cdn');
    return null;
  }
  const forceMirror = options.sourceMode === 'mirror';
  if (!forceMirror && cnMirrorDisabledForSession) {
    onUnavailable?.('disabled-session');
    return null;
  }

  const { fetchImpl = fetch, signal, timeoutMs, origin, arch, now = Date.now } = options;
  if (signal?.aborted) {
    onUnavailable?.('aborted');
    return null;
  }

  const assetKey = extractCdnAssetKey(cdnUrl, origin);
  if (!assetKey) {
    onUnavailable?.('invalid-key');
    return null;
  }

  const cached = getCachedUrl(assetKey, now());
  if (cached) return cached;

  if (arch) {
    const batchResult = await prefetchBatchForArch(
      arch,
      fetchImpl,
      origin,
      now,
      timeoutMs,
      signal,
      forceMirror,
    );
    if (batchResult.nonCn) {
      onUnavailable?.('non-cn');
      return null;
    }
    if (signal?.aborted) {
      onUnavailable?.('aborted');
      return null;
    }
    const fromBatch = getCachedUrl(assetKey, now()) ?? batchResult.resolvedUrls.get(assetKey);
    if (fromBatch) return fromBatch;
  }

  const resolveUrl = buildCnMirrorResolveUrl(cdnUrl, origin, forceMirror);
  if (!resolveUrl) {
    onUnavailable?.('invalid-key');
    return null;
  }

  const requestEpoch = sessionEpoch;
  const payload = await fetchJsonWithOptionalTimeout(resolveUrl, fetchImpl, signal, timeoutMs);
  if (!payload) {
    onUnavailable?.(signal?.aborted ? 'aborted' : 'resolve-failed');
    return null;
  }

  if (payload.reason === 'non-cn') {
    if (!forceMirror && requestEpoch === sessionEpoch) cnMirrorDisabledForSession = true;
    onUnavailable?.('non-cn');
    return null;
  }
  if (typeof payload.url === 'string' && isAllowedCnMirrorUrl(payload.url)) {
    return requestEpoch === sessionEpoch
      ? cacheResolvedUrl(assetKey, payload.url, now)
      : payload.url;
  }
  onUnavailable?.('resolve-failed');
  return null;
};
