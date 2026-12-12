import manifest from '../../config/lean4-runtime.json';
import wasm64Manifest from '../../config/lean4-wasm64-runtime.json';
import { parseRangeHeader, type ByteRange } from '../../src/sw/cdn-range';

type RuntimeAsset = { key: string; bytes: number; contentType: string; sha256: string };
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
type Context = {
  request: Request;
  env: Env;
  params: Record<string, string | string[] | undefined>;
  waitUntil?: (promise: Promise<unknown>) => void;
};

type RuntimeManifestShape = {
  assets?: RuntimeAsset[];
  extensions?: Array<{ assets?: RuntimeAsset[]; depIndexAsset?: RuntimeAsset }>;
};

export const collectManifestAssets = (input: RuntimeManifestShape): RuntimeAsset[] => {
  const collected = [...(input.assets ?? [])];
  for (const extension of input.extensions ?? []) {
    collected.push(...(extension.assets ?? []));
    if (extension.depIndexAsset) collected.push(extension.depIndexAsset);
  }
  return collected;
};

// 实验性 wasm64 资产与 wasm32 共用同一个 /cdn/ 网关与 R2 binding，不需要单独的 Worker；
// 白名单照样只认清单里登记的 key 与精确字节数（同时囊括 wasm32 与 wasm64 的基础与扩展资产）。
const runtimeAssets = [
  ...collectManifestAssets(manifest as unknown as RuntimeManifestShape),
  ...collectManifestAssets(wasm64Manifest as unknown as RuntimeManifestShape),
];
const assets = new Map<string, RuntimeAsset>(runtimeAssets.map((asset) => [asset.key, asset]));

const CACHE_CONTROL = 'public,max-age=31536000,immutable';

/** 命中情况写进响应头，冒烟脚本和排查时不用靠猜。 */
const CACHE_STATUS_HEADER = 'X-Cdn-Cache';
/** Cloudflare Cache API 拒绝缓存 206 响应，写入前暂存 Content-Range 到自定义头并以 200 落盘。 */
const STORED_CONTENT_RANGE_HEADER = 'X-Stored-Content-Range';

const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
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

const ignore = () => undefined;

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

const withCacheStatus = (response: Response, head: boolean, range: ByteRange | null): Response => {
  if (head) {
    void response.body?.cancel().catch(ignore);
  }
  const headers = withSecurityHeaders(response.headers);
  const storedRange = headers.get(STORED_CONTENT_RANGE_HEADER);
  let status = response.status;
  if (range || storedRange) {
    status = 206;
    if (storedRange) {
      headers.set('Content-Range', storedRange);
      headers.delete(STORED_CONTENT_RANGE_HEADER);
    }
  }
  headers.set(CACHE_STATUS_HEADER, 'HIT');
  return new Response(head ? null : response.body, { status, headers });
};

/**
 * 同源 Lean 运行时网关：/cdn/<key> 直接从 R2 binding 读取。
 * 浏览器只请求站点自己的域名，因此不需要跨源 CORS / COEP 例外，
 * 也不依赖任何公网 R2 自定义域。Range 请求返回 206 供 Service Worker 分片。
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
  const asset = assets.get(key);
  if (!asset) {
    return new Response('Unknown runtime asset', {
      status: 404,
      headers: withSecurityHeaders(),
    });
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
    const cached = await cache.match(cacheKey);
    if (cached) return withCacheStatus(cached, isHead, range);
  }

  let object: R2ObjectMeta | null;
  let body: ReadableStream | null = null;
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
