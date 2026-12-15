/**
 * 中国大陆魔搭（ModelScope）二跳直连解析器（SW 与主线程共用）。
 *
 * 原理：
 * 1. 核心包下载时并发共享一次批量解析 `GET /cdn/_cn-mirror-batch?arch=wasm32|wasm64`，
 *    由边缘端并行拿到全部大文件的带签名阿里云 CDN 二跳直链（`cdn-lfs-*.modelscope.cn`），
 *    省去逐文件跨太平洋往返；扩展包或未命中的单文件按需走 `/cdn/<key>?mirror=1`。
 * 2. 不再使用短超时硬掐解析，让正常握手慢的地区也能顺利拿到二跳地址；
 *    真正连不上二跳、返回非 2xx、读流彻底卡死或 SHA-256 不符时才回退同源 `/cdn/`。
 * 3. 海外用户首次收到 `{ reason: 'non-cn' }` 后在当前会话内熔断，后续零额外请求。
 */
import {
  isSourceMode,
  SOURCE_PREFERENCE_CACHE,
  SOURCE_PREFERENCE_KEY,
  type SourceMode,
} from '../runtime/asset-sources.mjs';

export const CN_MIRROR_QUERY_PARAM = 'mirror';
export const CN_MIRROR_QUERY_VALUE = '1';
export const CN_MIRROR_BATCH_KEY = '_cn-mirror-batch';

export type CnMirrorArch = 'wasm32' | 'wasm64';

const ALLOWED_CN_MIRROR_HOST_RE = /^cdn-lfs(?:-[a-z0-9-]+)?\.modelscope\.cn$/i;
const CLIENT_CACHE_TTL_MS = 10 * 60_000;

let cnMirrorDisabledForSession = false;
const resolvedUrlCache = new Map<string, { url: string; expiresAt: number }>();
const inflightBatch = new Map<CnMirrorArch, Promise<void>>();

export const resetCnMirrorSessionState = (): void => {
  cnMirrorDisabledForSession = false;
  resolvedUrlCache.clear();
  inflightBatch.clear();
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
    if (origin && parsed.origin !== new URL(origin).origin) return null;
    const key = parsed.pathname.slice('/cdn/'.length);
    return key || null;
  } catch {
    return null;
  }
};

export const buildCnMirrorResolveUrl = (cdnUrl: string, origin?: string): string | null => {
  try {
    const base = origin ?? 'https://origin.invalid';
    const parsed = new URL(cdnUrl, base);
    if (!parsed.pathname.startsWith('/cdn/')) return null;
    if (origin && parsed.origin !== new URL(origin).origin) return null;
    parsed.searchParams.set(CN_MIRROR_QUERY_PARAM, CN_MIRROR_QUERY_VALUE);
    if (cdnUrl.startsWith('/')) {
      return `${parsed.pathname}${parsed.search}`;
    }
    return parsed.toString();
  } catch {
    return null;
  }
};

export const buildCnMirrorBatchUrl = (arch: CnMirrorArch, origin?: string): string => {
  const path = `/cdn/${CN_MIRROR_BATCH_KEY}?arch=${arch}`;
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

export type ResolveCnMirrorOptions = {
  readonly fetchImpl?: typeof fetch;
  readonly signal?: AbortSignal;
  /** 可选超时上限；缺省不设短超时，依赖真实连接结果或调用方 signal 控制。 */
  readonly timeoutMs?: number;
  readonly origin?: string;
  /** 传入运行时架构时，同架构并发请求自动合并为一次 `/cdn/_cn-mirror-batch` 批量解析。 */
  readonly arch?: CnMirrorArch;
  /** 诊断强制源模式；`'cdn'` 时直接跳过国内镜像解析。 */
  readonly sourceMode?: SourceMode | null;
  readonly now?: () => number;
};

const fetchJsonWithOptionalTimeout = async (
  url: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
  timeoutMs?: number,
): Promise<Record<string, unknown> | null> => {
  const useController = Boolean(signal || (typeof timeoutMs === 'number' && timeoutMs > 0));
  const controller = useController ? new AbortController() : null;
  const onAbort = () => controller?.abort(signal?.reason);
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer =
    controller && typeof timeoutMs === 'number' && timeoutMs > 0
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;

  try {
    const response = await fetchImpl(url, {
      cache: 'no-store',
      credentials: 'same-origin',
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
    if (!contentType.includes('application/json')) return null;
    const payload = (await response.json()) as unknown;
    return payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  } catch {
    return null;
  } finally {
    if (timer !== null) clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
};

const prefetchBatchForArch = async (
  arch: CnMirrorArch,
  fetchImpl: typeof fetch,
  origin: string | undefined,
  now: () => number,
  timeoutMs?: number,
): Promise<void> => {
  const existing = inflightBatch.get(arch);
  if (existing) {
    await existing;
    return;
  }
  const run = (async () => {
    const batchUrl = buildCnMirrorBatchUrl(arch, origin);
    const payload = await fetchJsonWithOptionalTimeout(batchUrl, fetchImpl, undefined, timeoutMs);
    if (!payload) return;
    if (payload.reason === 'non-cn') {
      cnMirrorDisabledForSession = true;
      return;
    }
    const urls = payload.urls;
    if (urls && typeof urls === 'object') {
      const expiresAt = now() + CLIENT_CACHE_TTL_MS;
      for (const [assetKey, rawUrl] of Object.entries(urls as Record<string, unknown>)) {
        if (typeof rawUrl === 'string' && isAllowedCnMirrorUrl(rawUrl)) {
          resolvedUrlCache.set(assetKey, { url: rawUrl, expiresAt });
        }
      }
    }
  })().finally(() => {
    inflightBatch.delete(arch);
  });
  inflightBatch.set(arch, run);
  await run;
};

export const resolveCnMirrorUrl = async (
  cdnUrl: string,
  options: ResolveCnMirrorOptions = {},
): Promise<string | null> => {
  if (cnMirrorDisabledForSession || shouldSkipCnMirror(options.sourceMode)) return null;

  const { fetchImpl = fetch, signal, timeoutMs, origin, arch, now = Date.now } = options;
  if (signal?.aborted) return null;

  const assetKey = extractCdnAssetKey(cdnUrl, origin);
  if (!assetKey) return null;

  const cached = getCachedUrl(assetKey, now());
  if (cached) return cached;

  if (arch) {
    await prefetchBatchForArch(arch, fetchImpl, origin, now, timeoutMs);
    if (cnMirrorDisabledForSession || signal?.aborted) return null;
    const fromBatch = getCachedUrl(assetKey, now());
    if (fromBatch) return fromBatch;
  }

  const resolveUrl = buildCnMirrorResolveUrl(cdnUrl, origin);
  if (!resolveUrl) return null;

  const payload = await fetchJsonWithOptionalTimeout(resolveUrl, fetchImpl, signal, timeoutMs);
  if (!payload) return null;

  if (payload.reason === 'non-cn') {
    cnMirrorDisabledForSession = true;
    return null;
  }
  if (typeof payload.url === 'string' && isAllowedCnMirrorUrl(payload.url)) {
    resolvedUrlCache.set(assetKey, { url: payload.url, expiresAt: now() + CLIENT_CACHE_TTL_MS });
    return payload.url;
  }
  return null;
};
