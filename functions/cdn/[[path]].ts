import manifest from '../../config/lean4-runtime.json';
import wasm64Manifest from '../../config/lean4-wasm64-runtime.json';
import {
  CN_MIRROR_BATCH_KEY,
  CN_MIRROR_FORCE_QUERY_PARAM,
  CN_MIRROR_FORCE_QUERY_VALUE,
  CN_MIRROR_QUERY_PARAM,
  CN_MIRROR_QUERY_VALUE,
  clampCacheTtlMs,
  isAllowedCnMirrorUrl,
  parseOssExpiresAt,
} from '../../src/sw/cn-mirror';
import { parseRangeHeader, type ByteRange } from '../../src/sw/cdn-range';
import { createRateLimiter } from '../api/rate-limit';

type RuntimeAsset = {
  name?: string;
  key: string;
  bytes: number;
  contentType: string;
  sha256: string;
  mirrorUrl?: string;
};
type R2ObjectMeta = {
  size: number;
  etag?: string;
  httpEtag?: string;
};
type R2ObjectBody = R2ObjectMeta & {
  body: ReadableStream;
};
type R2Bucket = {
  get(
    key: string,
    options?: { range?: { offset: number; length: number } },
  ): Promise<R2ObjectBody | null>;
  head?(key: string): Promise<R2ObjectMeta | null>;
};
type Env = { LEAN_ASSETS: R2Bucket };
type CfRequest = Request & { cf?: { country?: string } };
type Context = {
  request: CfRequest;
  env: Env;
  params: Record<string, string | string[] | undefined>;
  waitUntil?: (promise: Promise<unknown>) => void;
};

type RuntimeManifestShape = {
  cacheKey?: string;
  mirror?: { baseUrl?: string; prefix?: string };
  assets?: RuntimeAsset[];
  extensions?: Array<{ assets?: RuntimeAsset[]; depIndexAsset?: RuntimeAsset }>;
};

const buildModelScopeHop1Url = (
  input: RuntimeManifestShape,
  asset: RuntimeAsset,
): string | undefined => {
  const rawBase = input.mirror?.baseUrl;
  if (typeof rawBase !== 'string' || !rawBase.startsWith('https://modelscope.cn/')) {
    return undefined;
  }
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  // 魔搭镜像遵循 ADR-01 扁平布局：`<prefix>/<asset.name>`（扩展包不带 `extensions/<id>/` 子目录）。
  // 若独立发布的扩展资产（如 mathlib-full）驻留在旧版本槽位，从 asset.key 提取其自身槽位前缀。
  const fallbackPrefix = input.mirror?.prefix ?? input.cacheKey;
  const extIndex = asset.key.indexOf('/extensions/');
  const prefix =
    extIndex > 0 && (!fallbackPrefix || fallbackPrefix.startsWith('wasm-lean4/'))
      ? asset.key.slice(0, extIndex)
      : fallbackPrefix;
  const leafName = asset.name ?? asset.key.split('/').pop();
  if (!prefix || !leafName) return `${base}${asset.key}`;
  return `${base}${prefix}/${leafName}`;
};

export const collectManifestAssets = (input: RuntimeManifestShape): RuntimeAsset[] => {
  const raw = [...(input.assets ?? [])];
  for (const extension of input.extensions ?? []) {
    raw.push(...(extension.assets ?? []));
    if (extension.depIndexAsset) raw.push(extension.depIndexAsset);
  }
  return raw.map((asset) => {
    const mirrorUrl = buildModelScopeHop1Url(input, asset);
    return mirrorUrl !== undefined ? { ...asset, mirrorUrl } : { ...asset };
  });
};

const BATCH_MIN_BYTES = 1024 * 1024;
const collectBatchCoreAssets = (input: RuntimeManifestShape): RuntimeAsset[] =>
  (input.assets ?? [])
    .filter((asset) => asset.bytes >= BATCH_MIN_BYTES)
    .map((asset) => {
      const mirrorUrl = buildModelScopeHop1Url(input, asset);
      return mirrorUrl !== undefined ? { ...asset, mirrorUrl } : { ...asset };
    });

const wasm32ManifestShape = manifest as unknown as RuntimeManifestShape;
const wasm64ManifestShape = wasm64Manifest as unknown as RuntimeManifestShape;

// 实验性 wasm64 资产与 wasm32 共用同一个 /cdn/ 网关与 R2 binding，不需要单独的 Worker；
// 白名单照样只认清单里登记的 key 与精确字节数（同时囊括 wasm32 与 wasm64 的基础与扩展资产）。
const runtimeAssets = [
  ...collectManifestAssets(wasm32ManifestShape),
  ...collectManifestAssets(wasm64ManifestShape),
];
const assets = new Map<string, RuntimeAsset>(runtimeAssets.map((asset) => [asset.key, asset]));

const BATCH_CORE_ASSETS: Record<'wasm32' | 'wasm64', RuntimeAsset[]> = {
  wasm32: collectBatchCoreAssets(wasm32ManifestShape),
  wasm64: collectBatchCoreAssets(wasm64ManifestShape),
};

const CACHE_CONTROL = 'public,max-age=31536000,immutable';
const MIRROR_POSITIVE_TTL_MS = 900_000;
const MIRROR_NEGATIVE_TTL_SECONDS = 120;
// 边缘单文件 HEAD 超时必须严格小于客户端 CN_MIRROR_TIMEOUT_MS（9s），
// 避免冷缓存 batch 并发解析时单个文件卡死导致客户端整批中止、其余已解析文件连坐回退 R2。
export const MIRROR_RESOLVE_TIMEOUT_MS = 6_000;
/**
 * 限时放行显式 `?source=mirror`（客户端附带 `force=1`）绕过 `cf.country === 'CN'` 门控的截止时间（UTC）。
 * 到期后自动恢复为仅限大陆 IP 解析，仍始终受既有 IP 限流保护。
 */
export const CN_MIRROR_FORCE_ENABLED_UNTIL = '2027-01-31T23:59:59Z';
const CN_MIRROR_FORCE_ENABLED_UNTIL_MS = Date.parse(CN_MIRROR_FORCE_ENABLED_UNTIL);

export const isCnMirrorForceActive = (request: Request, now = Date.now()): boolean => {
  if (
    !Number.isFinite(CN_MIRROR_FORCE_ENABLED_UNTIL_MS) ||
    !Number.isFinite(now) ||
    now >= CN_MIRROR_FORCE_ENABLED_UNTIL_MS
  ) {
    return false;
  }
  const url = new URL(request.url);
  return url.searchParams.get(CN_MIRROR_FORCE_QUERY_PARAM) === CN_MIRROR_FORCE_QUERY_VALUE;
};
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

// 仅对高扇出 / 上游解析的镜像端点做尽力而为限流，普通 /cdn/* 分片与 Range 探测绝不限流。
// batch 每次并发 7–9 个上游 HEAD；resolve 单次最多 1 个上游 HEAD（需放行扩展包按需加载）。
export const CN_MIRROR_BATCH_RATE_LIMIT = {
  perKeyLimit: 20,
  globalLimit: 300,
  windowMs: 60_000,
  maxKeys: 2048,
} as const;

export const CN_MIRROR_RESOLVE_RATE_LIMIT = {
  perKeyLimit: 240,
  globalLimit: 2400,
  windowMs: 60_000,
  maxKeys: 2048,
} as const;

let mirrorBatchLimiter = createRateLimiter(CN_MIRROR_BATCH_RATE_LIMIT);
let mirrorResolveLimiter = createRateLimiter(CN_MIRROR_RESOLVE_RATE_LIMIT);

/** 测试专用：重置镜像解析端点限流状态，避免用例间共享计数。 */
export const resetCdnMirrorRateLimitForTests = (): void => {
  mirrorBatchLimiter = createRateLimiter(CN_MIRROR_BATCH_RATE_LIMIT);
  mirrorResolveLimiter = createRateLimiter(CN_MIRROR_RESOLVE_RATE_LIMIT);
};

/** 命中情况写进响应头，冒烟脚本和排查时不用靠猜。 */
const CACHE_STATUS_HEADER = 'X-Cdn-Cache';
/** Cloudflare Cache API 拒绝缓存 206 响应，写入前暂存 Content-Range 到自定义头并以 200 落盘。 */
const STORED_CONTENT_RANGE_HEADER = 'X-Stored-Content-Range';

const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};

const withSecurityHeaders = (init?: HeadersInit): Headers => {
  const headers = new Headers(init);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) headers.set(key, value);
  }
  return headers;
};

/**
 * Pages Function 的响应默认是 `cf-cache-status: DYNAMIC`，不进边缘缓存，
 * 每个分片请求都要走一次 Functions 与 R2。用 Cache API 显式缓存，
 * 让同一数据中心的后续请求直接命中，避免被重复拉取放大成本。
 * 本地测试与不支持的运行时返回 null，自动退化为直读。
 */
const getEdgeCache = (): Cache | null => {
  const store = (globalThis as { caches?: CacheStorage & { default?: Cache } }).caches;
  return store?.default ?? null;
};

/**
 * 从干净的 origin + pathname 构造 cache key，丢弃所有调用方传入的 query 参数
 * （防止无 Range 请求拼 `?range=` 写入 200 毒化分片缓存键），再显式写入内部参数。
 */
const buildCacheKey = (request: Request, range: ByteRange | null, sha256: string): Request => {
  const incoming = new URL(request.url);
  const clean = new URL(incoming.pathname, incoming.origin);
  clean.searchParams.set('sha', sha256.slice(0, 12));
  if (range) {
    clean.searchParams.set('range', `${range.start}-${range.end}`);
  } else {
    clean.searchParams.set('full', '1');
  }
  return new Request(clean.toString(), { method: 'GET' });
};

const buildMirrorCacheKey = (origin: string, assetKey: string, sha256: string): Request => {
  const clean = new URL(`/cdn/${assetKey}`, origin);
  clean.searchParams.set('sha', sha256.slice(0, 12));
  clean.searchParams.set('mirror', 'cn-hop2');
  return new Request(clean.toString(), { method: 'GET' });
};

const ignore = () => undefined;

const jsonMirrorResponse = (
  payload: Record<string, unknown>,
  cacheStatus: 'HIT' | 'MISS' | 'BYPASS',
): Response =>
  new Response(JSON.stringify(payload), {
    status: 200,
    headers: withSecurityHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
      Vary: 'CF-IPCountry',
      'Cross-Origin-Resource-Policy': 'same-origin',
      [CACHE_STATUS_HEADER]: cacheStatus,
    }),
  });

const tooManyRequestsResponse = (): Response =>
  new Response('Too many requests', {
    status: 429,
    headers: withSecurityHeaders({
      'Retry-After': '60',
      'Cache-Control': 'private, no-store',
      'Cross-Origin-Resource-Policy': 'same-origin',
    }),
  });

const badArchResponse = (): Response =>
  new Response('Invalid arch parameter', {
    status: 400,
    headers: withSecurityHeaders({
      'Cache-Control': 'private, no-store',
      Vary: 'CF-IPCountry',
      'Cross-Origin-Resource-Policy': 'same-origin',
    }),
  });

const resolveSingleAssetMirror = async (
  origin: string,
  asset: RuntimeAsset,
  cache: Cache | null,
  waitUntil?: (promise: Promise<unknown>) => void,
): Promise<{ url: string | null; hit: boolean }> => {
  const cacheKey = cache ? buildMirrorCacheKey(origin, asset.key, asset.sha256) : null;
  if (cache && cacheKey) {
    const cached = await cache.match(cacheKey).catch(ignore);
    if (cached) {
      try {
        const parsed = (await cached.json()) as { url?: unknown };
        const url =
          typeof parsed.url === 'string' && isAllowedCnMirrorUrl(parsed.url) ? parsed.url : null;
        if (url === null) return { url: null, hit: true };
        const expiresAt = parseOssExpiresAt(url);
        if (expiresAt === null || expiresAt > Date.now() + 1_000) {
          return { url, hit: true };
        }
      } catch {
        // 缓存损坏时重新回源解析。
      }
    }
  }

  let resolvedUrl: string | null = null;
  if (asset.mirrorUrl) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), MIRROR_RESOLVE_TIMEOUT_MS);
    try {
      const upstream = await fetch(asset.mirrorUrl, {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
      });
      try {
        if (REDIRECT_STATUSES.has(upstream.status)) {
          const location = upstream.headers.get('Location');
          if (location && isAllowedCnMirrorUrl(location)) {
            resolvedUrl = location;
          }
        }
      } finally {
        // 即使上游 HEAD 异常附带响应体也显式释放流，避免 Workers 运行时挂起句柄。
        void upstream.body?.cancel().catch(ignore);
      }
    } catch {
      resolvedUrl = null;
    } finally {
      clearTimeout(timer);
    }
  }

  const payload = resolvedUrl ? { url: resolvedUrl } : { url: null, reason: 'unavailable' };
  const ttl = resolvedUrl
    ? Math.floor(clampCacheTtlMs(MIRROR_POSITIVE_TTL_MS, resolvedUrl, Date.now()) / 1000)
    : MIRROR_NEGATIVE_TTL_SECONDS;
  if (cache && cacheKey && ttl > 0) {
    const cacheable = new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': `public, max-age=${ttl}`,
      },
    });
    const pending = cache.put(cacheKey, cacheable).catch(ignore);
    if (waitUntil) waitUntil(pending);
    else await pending;
  }

  return { url: resolvedUrl, hit: false };
};

/**
 * 仅对中国大陆（`request.cf.country === 'CN'`）解析魔搭二跳阿里云 CDN 直链：
 * 浏览器拿到二跳直链后直接发无 Range 的简单 CORS GET（绕开一跳无 CORS 与二跳 OPTIONS 403）。
 * 非大陆地区直接返回 `{ url: null, reason: 'non-cn' }`，零上游请求。
 */
const handleCnMirrorResolve = async (
  request: CfRequest,
  asset: RuntimeAsset,
  waitUntil?: (promise: Promise<unknown>) => void,
): Promise<Response> => {
  if (!mirrorResolveLimiter.allow(request.headers.get('CF-Connecting-IP'))) {
    return tooManyRequestsResponse();
  }

  const country = request.cf?.country?.toUpperCase();
  if (country !== 'CN' && !isCnMirrorForceActive(request)) {
    return jsonMirrorResponse({ url: null, reason: 'non-cn' }, 'BYPASS');
  }

  const origin = new URL(request.url).origin;
  const { url, hit } = await resolveSingleAssetMirror(origin, asset, getEdgeCache(), waitUntil);
  return jsonMirrorResponse(
    url ? { url } : { url: null, reason: 'unavailable' },
    hit ? 'HIT' : 'MISS',
  );
};

/**
 * 批量解析同一架构下的全部核心大文件二跳直链（`/cdn/_cn-mirror-batch?arch=wasm32|wasm64`），
 * 让客户端用 1 次跨洋往返换取整套核心包的阿里云 CDN 直链。
 */
const handleCnMirrorBatch = async (
  request: CfRequest,
  waitUntil?: (promise: Promise<unknown>) => void,
): Promise<Response> => {
  if (!mirrorBatchLimiter.allow(request.headers.get('CF-Connecting-IP'))) {
    return tooManyRequestsResponse();
  }

  const incoming = new URL(request.url);
  const rawArch = incoming.searchParams.get('arch');
  if (rawArch !== null && rawArch !== 'wasm32' && rawArch !== 'wasm64') {
    return badArchResponse();
  }
  const arch: 'wasm32' | 'wasm64' = rawArch === 'wasm64' ? 'wasm64' : 'wasm32';

  const country = request.cf?.country?.toUpperCase();
  if (country !== 'CN' && !isCnMirrorForceActive(request)) {
    return jsonMirrorResponse({ urls: {}, reason: 'non-cn' }, 'BYPASS');
  }

  const targets = BATCH_CORE_ASSETS[arch];
  const cache = getEdgeCache();

  const results = await Promise.all(
    targets.map(async (asset) => {
      const resolved = await resolveSingleAssetMirror(incoming.origin, asset, cache, waitUntil);
      return { key: asset.key, ...resolved };
    }),
  );

  const urls: Record<string, string> = {};
  let allHit = results.length > 0;
  for (const entry of results) {
    if (!entry.hit) allHit = false;
    if (entry.url) urls[entry.key] = entry.url;
  }

  return jsonMirrorResponse({ urls }, allHit ? 'HIT' : 'MISS');
};

const toCacheableResponse = (response: Response, range: ByteRange | null): Response => {
  const cloned = response.clone();
  if (!range) return cloned;
  const headers = new Headers(cloned.headers);
  const contentRange = headers.get('Content-Range');
  if (contentRange) {
    headers.set(STORED_CONTENT_RANGE_HEADER, contentRange);
    headers.delete('Content-Range');
  }
  return new Response(cloned.body, { status: 200, headers });
};

const withCacheStatus = (response: Response, head: boolean): Response => {
  if (head) {
    void response.body?.cancel().catch(ignore);
  }
  const headers = withSecurityHeaders(response.headers);
  const storedRange = headers.get(STORED_CONTENT_RANGE_HEADER);
  let status = response.status;
  if (storedRange) {
    status = 206;
    headers.set('Content-Range', storedRange);
    headers.delete(STORED_CONTENT_RANGE_HEADER);
  }
  headers.set(CACHE_STATUS_HEADER, 'HIT');
  return new Response(head ? null : response.body, { status, headers });
};

/**
 * 同源 Lean 运行时网关：/cdn/<key> 直接从 R2 binding 读取。
 * 浏览器只请求站点自己的域名，因此不需要跨源 CORS / COEP 例外，
 * 也不依赖任何公网 R2 自定义域。Range 请求返回 206 供 Service Worker 分片；
 * 中国大陆请求带 `?mirror=1` 或 `/cdn/_cn-mirror-batch` 时额外提供魔搭二跳直链解析。
 */
export const onRequest = async ({
  request,
  env,
  params,
  waitUntil,
}: Context): Promise<Response> => {
  const isHead = request.method === 'HEAD';
  if (request.method !== 'GET' && !isHead) {
    return new Response('Method not allowed', {
      status: 405,
      headers: withSecurityHeaders({ Allow: 'GET, HEAD' }),
    });
  }

  const parts = params.path;
  const key = Array.isArray(parts) ? parts.join('/') : (parts ?? '');
  if (!isHead && key === CN_MIRROR_BATCH_KEY) {
    return handleCnMirrorBatch(request, waitUntil);
  }

  const asset = assets.get(key);
  if (!asset) {
    return new Response('Unknown runtime asset', {
      status: 404,
      headers: withSecurityHeaders(),
    });
  }

  if (!isHead) {
    const incomingUrl = new URL(request.url);
    if (incomingUrl.searchParams.get(CN_MIRROR_QUERY_PARAM) === CN_MIRROR_QUERY_VALUE) {
      return handleCnMirrorResolve(request, asset, waitUntil);
    }
  }

  const header = request.headers.get('Range');
  const range = parseRangeHeader(header, asset.bytes);
  if (header !== null && range === null) {
    return new Response(null, {
      status: 416,
      headers: withSecurityHeaders({
        'Content-Range': `bytes */${asset.bytes}`,
        'Accept-Ranges': 'bytes',
      }),
    });
  }

  // HEAD 可以命中已有的 GET 缓存，但绝不写入缓存（空 body 会污染后续 GET）。
  const cache = getEdgeCache();
  const cacheKey = cache ? buildCacheKey(request, range, asset.sha256) : null;

  if (cache && cacheKey) {
    const cached = await cache.match(cacheKey).catch(ignore);
    if (cached) return withCacheStatus(cached, isHead);
  }

  let object: R2ObjectMeta | null;
  let body: ReadableStream | null = null;
  try {
    if (isHead && !range && typeof env.LEAN_ASSETS.head === 'function') {
      object = await env.LEAN_ASSETS.head(asset.key);
    } else {
      const fetched = range
        ? await env.LEAN_ASSETS.get(asset.key, {
            range: { offset: range.start, length: range.end - range.start + 1 },
          })
        : await env.LEAN_ASSETS.get(asset.key);
      object = fetched;
      if (fetched) {
        if (isHead) {
          // HEAD 不下发响应体：显式释放底层流，避免 Workers 运行时挂起流句柄。
          void fetched.body.cancel().catch(ignore);
        } else {
          body = fetched.body;
        }
      }
    }
  } catch {
    return new Response('Runtime asset storage unavailable', {
      status: 502,
      headers: withSecurityHeaders({
        'Cache-Control': 'no-store',
        'Cross-Origin-Resource-Policy': 'same-origin',
      }),
    });
  }
  if (!object) {
    return new Response('Runtime asset missing', {
      status: 404,
      headers: withSecurityHeaders(),
    });
  }

  if (object.size !== asset.bytes) {
    if (body) void body.cancel().catch(ignore);
    return new Response('Runtime asset size mismatch', {
      status: 502,
      headers: withSecurityHeaders({ 'Cache-Control': 'no-store' }),
    });
  }

  const length = range ? range.end - range.start + 1 : asset.bytes;
  const headers = withSecurityHeaders({
    'Content-Type': asset.contentType,
    'Content-Length': String(length),
    'Accept-Ranges': 'bytes',
    'Cache-Control': CACHE_CONTROL,
    'Cross-Origin-Resource-Policy': 'same-origin',
  });
  if (range) {
    headers.set('Content-Range', `bytes ${range.start}-${range.end}/${asset.bytes}`);
  }
  // 暴露对象 ETag：上传脚本据此与本地 MD5 比对，确认远端对象未损坏。
  const etag = object.httpEtag ?? (object.etag ? `"${object.etag}"` : undefined);
  if (etag) headers.set('ETag', etag);
  headers.set(CACHE_STATUS_HEADER, 'MISS');

  const response = new Response(body, {
    status: range ? 206 : 200,
    headers,
  });

  if (!isHead && cache && cacheKey) {
    // Cloudflare Cache API 拒绝 206 响应，因此分片以合成 200 + X-Stored-Content-Range 写入，
    // 命中时在 withCacheStatus 中还原 206。写缓存失败不影响响应本身。
    const pending = cache.put(cacheKey, toCacheableResponse(response, range)).catch(ignore);
    if (waitUntil) waitUntil(pending);
    else await pending;
  }

  return response;
};
