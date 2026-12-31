// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../config/lean4-runtime.json';
import wasm64Manifest from '../../config/lean4-wasm64-runtime.json';
import { CN_MIRROR_TIMEOUT_MS } from '../../src/sw/cn-mirror';
import {
  CN_MIRROR_BATCH_RATE_LIMIT,
  CN_MIRROR_FORCE_ENABLED_UNTIL,
  MIRROR_RESOLVE_TIMEOUT_MS,
  CN_MIRROR_RESOLVE_RATE_LIMIT,
  collectManifestAssets,
  isCnMirrorForceActive,
  onRequest,
  resetCdnMirrorRateLimitForTests,
} from './[[path]]';

type Asset = { key: string; bytes: number; contentType: string; sha256: string };
type Ctx = Parameters<typeof onRequest>[0];

const assets = manifest.assets as Asset[];
const wasm64Assets = wasm64Manifest.assets as Asset[];
const sample = assets[0]!;

const bodyStream = (length: number) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(length));
      controller.close();
    },
  });

const hit = (size: number, extra: { httpEtag?: string; etag?: string } = {}) => ({
  size,
  body: bodyStream(size),
  ...extra,
});

const createEnv = (
  get: (key: string, options?: { range?: { offset: number; length: number } }) => unknown,
) => ({ LEAN_ASSETS: { get: vi.fn(get) } }) as unknown as Ctx['env'];

const call = (
  env: Ctx['env'],
  init: { method?: string; range?: string; path?: string | string[] } = {},
): Promise<Response> =>
  onRequest({
    request: new Request('https://example.test/cdn/asset', {
      method: init.method ?? 'GET',
      headers: init.range === undefined ? {} : { Range: init.range },
    }),
    env,
    params: { path: init.path ?? sample.key },
  });

describe('同源 /cdn 网关', () => {
  it('拒绝 GET/HEAD 以外的方法并给出 Allow', async () => {
    const response = await call(
      createEnv(() => hit(sample.bytes)),
      { method: 'POST' },
    );

    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET, HEAD');
  });

  it('白名单外的 key 返回 404 且不触碰 R2', async () => {
    const get = vi.fn(() => hit(1));
    const response = await call(createEnv(get), { path: '../package.json' });

    expect(response.status).toBe(404);
    expect(await response.text()).toBe('Unknown runtime asset');
    expect(get).not.toHaveBeenCalled();
  });

  it('完整请求返回 200 并带上长缓存与并发头', async () => {
    const response = await call(createEnv(() => hit(sample.bytes)));

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Length')).toBe(String(sample.bytes));
    expect(response.headers.get('Content-Type')).toBe(sample.contentType);
    expect(response.headers.get('Accept-Ranges')).toBe('bytes');
    expect(response.headers.get('Cache-Control')).toBe('public,max-age=31536000,immutable');
    expect(response.headers.get('Content-Security-Policy')).toBe(
      "default-src 'none'; frame-ancestors 'none'",
    );
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(response.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
    expect(response.headers.get('Content-Range')).toBeNull();
  });

  it('HEAD 返回同样的头但不带 body，且优先走 R2 head 避免开流', async () => {
    const get = vi.fn(() => hit(sample.bytes));
    const head = vi.fn(async () => ({ size: sample.bytes, etag: 'head-etag' }));
    const env = { LEAN_ASSETS: { get, head } } as unknown as Ctx['env'];

    const response = await call(env, { method: 'HEAD' });

    expect(response.status).toBe(200);
    expect(response.body).toBeNull();
    expect(response.headers.get('Content-Length')).toBe(String(sample.bytes));
    expect(response.headers.get('ETag')).toBe('"head-etag"');
    expect(response.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(head).toHaveBeenCalledWith(sample.key);
    expect(get).not.toHaveBeenCalled();
  });

  it('R2 head 返回 null 时同样 404', async () => {
    const env = {
      LEAN_ASSETS: { get: vi.fn(), head: vi.fn(async () => null) },
    } as unknown as Ctx['env'];

    const response = await call(env, { method: 'HEAD' });

    expect(response.status).toBe(404);
  });

  it('带 Range 的 HEAD 会取消未使用的流', async () => {
    const stream = bodyStream(16);
    const cancel = vi.spyOn(stream, 'cancel');
    const get = vi.fn(() => ({ size: sample.bytes, body: stream }));

    const response = await call(createEnv(get), { method: 'HEAD', range: 'bytes=0-15' });

    expect(response.status).toBe(206);
    expect(response.body).toBeNull();
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('合法 Range 返回 206 与正确的 Content-Range', async () => {
    const get = vi.fn(() => ({ size: sample.bytes, body: bodyStream(100) }));
    const response = await call(createEnv(get), { range: 'bytes=0-99' });

    expect(response.status).toBe(206);
    expect(response.headers.get('Content-Range')).toBe(`bytes 0-99/${sample.bytes}`);
    expect(response.headers.get('Content-Length')).toBe('100');
    expect(get).toHaveBeenCalledWith(sample.key, { range: { offset: 0, length: 100 } });
  });

  it('末尾分片的 end 被夹到 size-1', async () => {
    const start = sample.bytes - 10;
    const get = vi.fn(() => ({ size: sample.bytes, body: bodyStream(10) }));
    const response = await call(createEnv(get), { range: `bytes=${start}-` });

    expect(response.status).toBe(206);
    expect(response.headers.get('Content-Range')).toBe(
      `bytes ${start}-${sample.bytes - 1}/${sample.bytes}`,
    );
    expect(get).toHaveBeenCalledWith(sample.key, { range: { offset: start, length: 10 } });
  });

  it('越界或格式非法的 Range 返回 416 且不触碰 R2', async () => {
    for (const range of [`bytes=${sample.bytes}-`, 'bytes=abc', 'bytes=-5', 'items=0-1']) {
      const get = vi.fn(() => hit(1));
      const response = await call(createEnv(get), { range });

      expect(response.status, range).toBe(416);
      expect(response.headers.get('Content-Range'), range).toBe(`bytes */${sample.bytes}`);
      expect(response.headers.get('Accept-Ranges'), range).toBe('bytes');
      expect(get, range).not.toHaveBeenCalled();
    }
  });

  it('清单内但 R2 缺对象时返回 404', async () => {
    const response = await call(createEnv(() => null));

    expect(response.status).toBe(404);
    expect(await response.text()).toBe('Runtime asset missing');
  });

  it('params.path 为数组时按路径拼接', async () => {
    const nested = assets.find((asset) => asset.key.includes('/'));
    const target = nested ?? sample;
    const get = vi.fn(() => hit(target.bytes));

    const response = await call(createEnv(get), {
      path: nested ? target.key.split('/') : [target.key],
    });

    expect(response.status).toBe(200);
    expect(get).toHaveBeenCalledWith(target.key);
  });

  it('优先透传 R2 的 httpEtag', async () => {
    const response = await call(createEnv(() => hit(sample.bytes, { httpEtag: '"abc123"' })));

    expect(response.headers.get('ETag')).toBe('"abc123"');
  });

  it('缺少 httpEtag 时用 etag 补引号', async () => {
    const response = await call(createEnv(() => hit(sample.bytes, { etag: 'def456' })));

    expect(response.headers.get('ETag')).toBe('"def456"');
  });

  it('两个 ETag 都没有时不写 ETag 头', async () => {
    const response = await call(createEnv(() => hit(sample.bytes)));

    expect(response.headers.get('ETag')).toBeNull();
  });
});

describe('边缘缓存', () => {
  afterEach(() => {
    resetCdnMirrorRateLimitForTests();
    vi.unstubAllGlobals();
  });

  it('未命中时回源、标 MISS 并写入缓存', async () => {
    const cache = { match: vi.fn(async () => undefined), put: vi.fn(async () => undefined) };
    vi.stubGlobal('caches', { default: cache });
    const get = vi.fn(() => hit(sample.bytes));

    const response = await call(createEnv(get));

    expect(response.headers.get('X-Cdn-Cache')).toBe('MISS');
    expect(cache.match).toHaveBeenCalledTimes(1);
    expect(cache.put).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('缓存命中时直接返回且跳过 R2 读取', async () => {
    const cached = new Response(null, { status: 206 });
    const cache = { match: vi.fn(async () => cached), put: vi.fn(async () => undefined) };
    vi.stubGlobal('caches', { default: cache });
    const get = vi.fn(() => hit(sample.bytes));

    const response = await call(createEnv(get), { range: 'bytes=0-99' });

    expect(response.status).toBe(206);
    expect(response.headers.get('X-Cdn-Cache')).toBe('HIT');
    expect(get).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('缓存命中 200 且无 X-Stored-Content-Range 时不伪造缺少 Content-Range 的 206', async () => {
    const cached = new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
    const cache = { match: vi.fn(async () => cached), put: vi.fn(async () => undefined) };
    vi.stubGlobal('caches', { default: cache });
    const get = vi.fn(() => hit(sample.bytes));

    const response = await call(createEnv(get), { range: 'bytes=0-3' });

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Range')).toBeNull();
    expect(response.headers.get('X-Cdn-Cache')).toBe('HIT');
    expect(get).not.toHaveBeenCalled();
  });

  it('缓存命中 200 且带 X-Stored-Content-Range 时还原 206 与 Content-Range', async () => {
    const cached = new Response(new Uint8Array([1, 2, 3, 4]), {
      status: 200,
      headers: { 'X-Stored-Content-Range': 'bytes 0-3/100' },
    });
    const cache = { match: vi.fn(async () => cached), put: vi.fn(async () => undefined) };
    vi.stubGlobal('caches', { default: cache });
    const get = vi.fn(() => hit(sample.bytes));

    const response = await call(createEnv(get), { range: 'bytes=0-3' });

    expect(response.status).toBe(206);
    expect(response.headers.get('Content-Range')).toBe('bytes 0-3/100');
    expect(response.headers.get('X-Stored-Content-Range')).toBeNull();
    expect(response.headers.get('X-Cdn-Cache')).toBe('HIT');
    expect(get).not.toHaveBeenCalled();
  });

  it('Range 编进 cache key，不同分片不会互相覆盖', async () => {
    const cache = {
      match: vi.fn<(request: Request) => Promise<Response | undefined>>(async () => undefined),
      put: vi.fn<(request: Request, response: Response) => Promise<undefined>>(
        async () => undefined,
      ),
    };
    vi.stubGlobal('caches', { default: cache });

    await call(
      createEnv(() => ({ size: sample.bytes, body: bodyStream(100) })),
      { range: 'bytes=0-99' },
    );
    await call(
      createEnv(() => ({ size: sample.bytes, body: bodyStream(100) })),
      { range: 'bytes=100-199' },
    );

    const keys = cache.match.mock.calls.map(([request]) => request.url);
    expect(keys[0]).toContain('range=0-99');
    expect(keys[1]).toContain('range=100-199');
    expect(new Set(keys).size).toBe(2);
  });

  it('HEAD 请求命中缓存时直接返回空 body，未命中时不写缓存', async () => {
    const cache = {
      match: vi
        .fn<() => Promise<Response | undefined>>()
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(new Response('payload', { status: 200 })),
      put: vi.fn(async () => undefined),
    };
    vi.stubGlobal('caches', { default: cache });

    const miss = await call(
      createEnv(() => hit(sample.bytes)),
      { method: 'HEAD' },
    );
    expect(miss.status).toBe(200);
    expect(miss.headers.get('X-Cdn-Cache')).toBe('MISS');
    expect(cache.put).not.toHaveBeenCalled();

    const hitResponse = await call(
      createEnv(() => hit(sample.bytes)),
      { method: 'HEAD' },
    );
    expect(hitResponse.status).toBe(200);
    expect(hitResponse.body).toBeNull();
    expect(hitResponse.headers.get('X-Cdn-Cache')).toBe('HIT');
  });

  it('没有 Cache API 时退化为直读，不影响响应', async () => {
    vi.stubGlobal('caches', undefined);
    const get = vi.fn(() => hit(sample.bytes));

    const response = await call(createEnv(get));

    expect(response.status).toBe(200);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('写缓存失败不改变响应结果', async () => {
    const cache = {
      match: vi.fn(async () => undefined),
      put: vi.fn(async () => {
        throw new Error('cache quota exceeded');
      }),
    };
    vi.stubGlobal('caches', { default: cache });

    const response = await call(createEnv(() => hit(sample.bytes)));

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Length')).toBe(String(sample.bytes));
  });

  it('提供 waitUntil 时把写缓存放到后台等待', async () => {
    const cache = { match: vi.fn(async () => undefined), put: vi.fn(async () => undefined) };
    vi.stubGlobal('caches', { default: cache });
    const waitUntil = vi.fn();

    const response = await onRequest({
      request: new Request('https://example.test/cdn/asset'),
      env: createEnv(() => hit(sample.bytes)),
      params: { path: sample.key },
      waitUntil,
    });

    expect(response.status).toBe(200);
    expect(waitUntil).toHaveBeenCalledTimes(1);
    await waitUntil.mock.calls[0]?.[0];
    expect(cache.put).toHaveBeenCalledTimes(1);
  });

  it('同一个 /cdn 网关同样放行并切片 wasm64 清单资产', async () => {
    const wasm64Sample = wasm64Assets[0]!;
    expect(wasm64Sample.key).toMatch(/^wasm-lean4\/4\.36\.0-(?:wasm64|w64-[0-9a-f]+)\//);
    const get = vi.fn(() => ({ size: wasm64Sample.bytes, body: bodyStream(16) }));

    const response = await call(createEnv(get), { path: wasm64Sample.key, range: 'bytes=0-15' });

    expect(response.status).toBe(206);
    expect(response.headers.get('Content-Range')).toBe(`bytes 0-15/${wasm64Sample.bytes}`);
  });

  it('把资产短 sha256 编入 cache key，单资产更新可绕开同 ?r= 旧边缘缓存', async () => {
    const cache = {
      match: vi.fn<(request: Request) => Promise<Response | undefined>>(async () => undefined),
      put: vi.fn<(request: Request, response: Response) => Promise<undefined>>(
        async () => undefined,
      ),
    };
    vi.stubGlobal('caches', { default: cache });
    const entry = assets.find((asset) => asset.key.endsWith('/lean.mjs'))!;

    await onRequest({
      request: new Request(`https://example.test/cdn/${entry.key}?r=${manifest.cacheKey}`),
      env: createEnv(() => hit(entry.bytes)),
      params: { path: entry.key },
    });

    const expectedSha = `sha=${entry.sha256.slice(0, 12)}`;
    expect(cache.match.mock.calls[0]?.[0].url).toContain(expectedSha);
    expect(cache.put.mock.calls[0]?.[0].url).toContain(expectedSha);
  });

  it('collectManifestAssets 同时收集扩展的 depIndexAsset', () => {
    const depAsset: Asset = {
      key: 'wasm-lean4/4.36.0-wasm64/mathlib-ondemand-index.json.zst',
      bytes: 1024,
      contentType: 'application/octet-stream',
      sha256: 'a'.repeat(64),
    };
    const collected = collectManifestAssets({
      assets: [sample],
      extensions: [{ assets: [], depIndexAsset: depAsset }],
    });
    expect(collected).toContainEqual(depAsset);
  });

  it('清洗用户传入的 query 参数防止 ?range= 缓存投毒，且 206 以合成 200 落盘并在命中时还原 206', async () => {
    const store = new Map<string, Response>();
    const cache = {
      match: vi.fn(async (req: Request) => store.get(req.url)?.clone()),
      put: vi.fn(async (req: Request, res: Response) => {
        expect(res.status).toBe(200);
        store.set(req.url, res);
      }),
    };
    vi.stubGlobal('caches', { default: cache });

    // 攻击者发无 Range 请求但拼 ?range=0-15
    const poison = await onRequest({
      request: new Request(`https://example.test/cdn/${sample.key}?range=0-15&evil=1`),
      env: createEnv(() => hit(sample.bytes)),
      params: { path: sample.key },
    });
    expect(poison.status).toBe(200);

    // 正常分片请求不应命中被投毒的 200，而应回源并写入独立分片键
    const rangeMiss = await onRequest({
      request: new Request(`https://example.test/cdn/${sample.key}`, {
        headers: { Range: 'bytes=0-15' },
      }),
      env: createEnv(() => ({ size: sample.bytes, body: bodyStream(16) })),
      params: { path: sample.key },
    });
    expect(rangeMiss.status).toBe(206);
    expect(rangeMiss.headers.get('X-Cdn-Cache')).toBe('MISS');

    // 第二次相同分片应直接命中缓存并还原 206 + Content-Range
    const getNever = vi.fn(() => hit(sample.bytes));
    const rangeHit = await onRequest({
      request: new Request(`https://example.test/cdn/${sample.key}`, {
        headers: { Range: 'bytes=0-15' },
      }),
      env: createEnv(getNever),
      params: { path: sample.key },
    });
    expect(rangeHit.status).toBe(206);
    expect(rangeHit.headers.get('X-Cdn-Cache')).toBe('HIT');
    expect(rangeHit.headers.get('Content-Range')).toBe(`bytes 0-15/${sample.bytes}`);
    expect(rangeHit.headers.get('X-Stored-Content-Range')).toBeNull();
    expect(getNever).not.toHaveBeenCalled();
  });

  it('R2 对象大小与清单漂移时返回 502 且取消未读流', async () => {
    const stream = bodyStream(16);
    const cancel = vi.spyOn(stream, 'cancel');
    const response = await call(
      createEnv(() => ({ size: sample.bytes - 1, body: stream })),
      { range: 'bytes=0-15' },
    );
    expect(response.status).toBe(502);
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('?mirror=1 仅对中国大陆解析魔搭二跳直链，海外地区零上游请求直接返回 non-cn', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const usReq = new Request(`https://example.test/cdn/${sample.key}?mirror=1`) as Request & {
      cf?: { country?: string };
    };
    usReq.cf = { country: 'US' };
    const usRes = await onRequest({
      request: usReq,
      env: createEnv(() => hit(sample.bytes)),
      params: { path: sample.key },
    });
    expect(usRes.status).toBe(200);
    expect(usRes.headers.get('Vary')).toBe('CF-IPCountry');
    expect(usRes.headers.get('Cache-Control')).toBe('private, no-store');
    expect(usRes.headers.get('X-Cdn-Cache')).toBe('BYPASS');
    expect(await usRes.json()).toEqual({ url: null, reason: 'non-cn' });
    expect(fetchSpy).not.toHaveBeenCalled();

    const hop2 =
      'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/ab/cd/test?auth_key=1797088861-a-0-b';
    fetchSpy.mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { Location: hop2 } }),
    );
    const cnReq = new Request(`https://example.test/cdn/${sample.key}?mirror=1`) as Request & {
      cf?: { country?: string };
    };
    cnReq.cf = { country: 'CN' };
    const cnRes = await onRequest({
      request: cnReq,
      env: createEnv(() => hit(sample.bytes)),
      params: { path: sample.key },
    });
    expect(cnRes.status).toBe(200);
    expect(cnRes.headers.get('Vary')).toBe('CF-IPCountry');
    expect(cnRes.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await cnRes.json()).toEqual({ url: hop2 });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [upstreamUrl, upstreamInit] = fetchSpy.mock.calls[0]!;
    expect(String(upstreamUrl)).toContain(
      `${manifest.mirror.prefix}/${sample.key.split('/').pop()}`,
    );
    expect(upstreamInit).toMatchObject({ method: 'HEAD', redirect: 'manual' });

    // 扩展包按 ADR-01 扁平布局解析 `<prefix>/<name>`（不含 `extensions/<id>/` 子目录）
    const extAsset = manifest.extensions[0]!.assets[0]!;
    fetchSpy.mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { Location: hop2 } }),
    );
    const extReq = new Request(`https://example.test/cdn/${extAsset.key}?mirror=1`) as Request & {
      cf?: { country?: string };
    };
    extReq.cf = { country: 'CN' };
    const extRes = await onRequest({
      request: extReq,
      env: createEnv(() => hit(extAsset.bytes)),
      params: { path: extAsset.key },
    });
    expect(await extRes.json()).toEqual({ url: hop2 });
    const [extUpstreamUrl] = fetchSpy.mock.calls[1]!;
    expect(String(extUpstreamUrl)).toBe(
      `${manifest.mirror.baseUrl}${manifest.mirror.prefix}/${extAsset.name}`,
    );

    fetchSpy.mockRestore();
  });

  it('边缘单文件魔搭 HEAD 超时严格小于客户端批量超时，防止单个卡死连坐整批回退 R2', () => {
    expect(MIRROR_RESOLVE_TIMEOUT_MS).toBeGreaterThan(0);
    expect(MIRROR_RESOLVE_TIMEOUT_MS).toBeLessThan(CN_MIRROR_TIMEOUT_MS);
  });

  it('?mirror=1 拒绝非白名单重定向域名并按边缘缓存命中复用', async () => {
    const store = new Map<string, Response>();
    const fakeCache = {
      match: vi.fn(async (req: Request) => store.get(req.url)?.clone()),
      put: vi.fn(async (req: Request, res: Response) => {
        store.set(req.url, res.clone());
      }),
    };
    vi.stubGlobal('caches', { default: fakeCache });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    try {
      fetchSpy.mockResolvedValueOnce(
        new Response(null, { status: 302, headers: { Location: 'https://evil.example/a.bin' } }),
      );
      const cnReq1 = new Request(`https://example.test/cdn/${sample.key}?mirror=1`) as Request & {
        cf?: { country?: string };
      };
      cnReq1.cf = { country: 'CN' };
      const res1 = await onRequest({
        request: cnReq1,
        env: createEnv(() => hit(sample.bytes)),
        params: { path: sample.key },
      });
      expect(res1.headers.get('X-Cdn-Cache')).toBe('MISS');
      expect(await res1.json()).toEqual({ url: null, reason: 'unavailable' });

      // 第二次相同 CN 请求命中边缘缓存，不重复回源魔搭
      const cnReq2 = new Request(`https://example.test/cdn/${sample.key}?mirror=1`) as Request & {
        cf?: { country?: string };
      };
      cnReq2.cf = { country: 'CN' };
      const res2 = await onRequest({
        request: cnReq2,
        env: createEnv(() => hit(sample.bytes)),
        params: { path: sample.key },
      });
      expect(res2.headers.get('X-Cdn-Cache')).toBe('HIT');
      expect(await res2.json()).toEqual({ url: null, reason: 'unavailable' });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      fetchSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('按 OSS Expires 钳位镜像边缘缓存 TTL 并在签名过期后重新解析', async () => {
    const store = new Map<string, Response>();
    const fakeCache = {
      match: vi.fn(async (req: Request) => store.get(req.url)?.clone()),
      put: vi.fn(async (req: Request, res: Response) => {
        store.set(req.url, res.clone());
      }),
    };
    vi.stubGlobal('caches', { default: fakeCache });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const now = 1_800_000_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const expiresSec = Math.floor(now / 1000) + 120;
      const hop = `https://cdn-lfs-cn-1.modelscope.cn/prod/a?Expires=${expiresSec}`;
      fetchSpy.mockResolvedValueOnce(
        new Response(null, { status: 302, headers: { Location: hop } }),
      );
      const makeReq = () => {
        const req = new Request(`https://example.test/cdn/${sample.key}?mirror=1`) as Request & {
          cf?: { country?: string };
        };
        req.cf = { country: 'CN' };
        return req;
      };
      const res1 = await onRequest({
        request: makeReq(),
        env: createEnv(() => hit(sample.bytes)),
        params: { path: sample.key },
      });
      expect(res1.headers.get('X-Cdn-Cache')).toBe('MISS');
      expect(await res1.json()).toEqual({ url: hop });
      const putResponse = fakeCache.put.mock.calls[0]?.[1];
      expect(putResponse?.headers.get('Cache-Control')).toBe('public, max-age=90');

      const res2 = await onRequest({
        request: makeReq(),
        env: createEnv(() => hit(sample.bytes)),
        params: { path: sample.key },
      });
      expect(res2.headers.get('X-Cdn-Cache')).toBe('HIT');
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      nowSpy.mockReturnValue((expiresSec + 1) * 1000);
      const refreshed = 'https://cdn-lfs-cn-1.modelscope.cn/prod/a?Expires=' + (expiresSec + 3600);
      fetchSpy.mockResolvedValueOnce(
        new Response(null, { status: 302, headers: { Location: refreshed } }),
      );
      const res3 = await onRequest({
        request: makeReq(),
        env: createEnv(() => hit(sample.bytes)),
        params: { path: sample.key },
      });
      expect(res3.headers.get('X-Cdn-Cache')).toBe('MISS');
      expect(await res3.json()).toEqual({ url: refreshed });
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    } finally {
      nowSpy.mockRestore();
      fetchSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('/cdn/_cn-mirror-batch 仅对中国大陆并发解析核心大文件二跳直链，海外零上游请求', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      const usReq = new Request(
        'https://example.test/cdn/_cn-mirror-batch?arch=wasm32',
      ) as Request & { cf?: { country?: string } };
      usReq.cf = { country: 'US' };
      const usRes = await onRequest({
        request: usReq,
        env: createEnv(() => hit(sample.bytes)),
        params: { path: '_cn-mirror-batch' },
      });
      expect(usRes.status).toBe(200);
      expect(usRes.headers.get('X-Cdn-Cache')).toBe('BYPASS');
      expect(await usRes.json()).toEqual({ urls: {}, reason: 'non-cn' });
      expect(fetchSpy).not.toHaveBeenCalled();

      const hop2 =
        'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/ab/cd/batch?auth_key=1797088861-a-0-b';
      fetchSpy.mockResolvedValue(new Response(null, { status: 302, headers: { Location: hop2 } }));
      const cnReq = new Request(
        'https://example.test/cdn/_cn-mirror-batch?arch=wasm32',
      ) as Request & { cf?: { country?: string } };
      cnReq.cf = { country: 'CN' };
      const cnRes = await onRequest({
        request: cnReq,
        env: createEnv(() => hit(sample.bytes)),
        params: { path: '_cn-mirror-batch' },
      });
      expect(cnRes.status).toBe(200);
      const data = (await cnRes.json()) as { urls: Record<string, string> };
      const largeCoreCount = manifest.assets.filter((a) => a.bytes >= 1024 * 1024).length;
      expect(Object.keys(data.urls)).toHaveLength(largeCoreCount);
      expect(fetchSpy).toHaveBeenCalledTimes(largeCoreCount);

      // 测试 arch=wasm64 + 边缘缓存命中 + 损坏缓存回退 + 网络异常兜底
      const store = new Map<string, Response>();
      const fakeCache = {
        match: vi.fn(async (req: Request) => store.get(req.url)?.clone()),
        put: vi.fn(async (req: Request, res: Response) => {
          store.set(req.url, res.clone());
        }),
      };
      vi.stubGlobal('caches', { default: fakeCache });
      fetchSpy.mockClear();
      fetchSpy.mockResolvedValue(new Response(null, { status: 302, headers: { Location: hop2 } }));
      try {
        const w64Req1 = new Request(
          'https://example.test/cdn/_cn-mirror-batch?arch=wasm64',
        ) as Request & { cf?: { country?: string } };
        w64Req1.cf = { country: 'CN' };
        const w64Res1 = await onRequest({
          request: w64Req1,
          env: createEnv(() => hit(sample.bytes)),
          params: { path: '_cn-mirror-batch' },
        });
        expect(w64Res1.headers.get('X-Cdn-Cache')).toBe('MISS');
        const firstCalls = fetchSpy.mock.calls.length;
        expect(firstCalls).toBeGreaterThan(0);

        const w64Req2 = new Request(
          'https://example.test/cdn/_cn-mirror-batch?arch=wasm64',
        ) as Request & { cf?: { country?: string } };
        w64Req2.cf = { country: 'CN' };
        const w64Res2 = await onRequest({
          request: w64Req2,
          env: createEnv(() => hit(sample.bytes)),
          params: { path: '_cn-mirror-batch' },
        });
        expect(w64Res2.headers.get('X-Cdn-Cache')).toBe('HIT');
        expect(fetchSpy).toHaveBeenCalledTimes(firstCalls);

        // 损坏缓存条目 + 上游抛错时安全返回 unavailable
        const firstKey = [...store.keys()][0]!;
        store.set(firstKey, new Response('not-json', { status: 200 }));
        fetchSpy.mockRejectedValueOnce(new Error('network down'));
        const w64Res3 = await onRequest({
          request: w64Req2,
          env: createEnv(() => hit(sample.bytes)),
          params: { path: '_cn-mirror-batch' },
        });
        expect(w64Res3.status).toBe(200);
      } finally {
        vi.unstubAllGlobals();
      }
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('/cdn/_cn-mirror-batch 严格校验 arch 参数：缺省默认 wasm32，非法值返回 400', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      const hop2 =
        'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/ab/cd/default?auth_key=1797088861-a-0-b';
      fetchSpy.mockResolvedValue(new Response(null, { status: 302, headers: { Location: hop2 } }));

      const omittedReq = new Request('https://example.test/cdn/_cn-mirror-batch') as Request & {
        cf?: { country?: string };
      };
      omittedReq.cf = { country: 'CN' };
      const omittedRes = await onRequest({
        request: omittedReq,
        env: createEnv(() => hit(sample.bytes)),
        params: { path: '_cn-mirror-batch' },
      });
      expect(omittedRes.status).toBe(200);
      const largeCoreCount = manifest.assets.filter((a) => a.bytes >= 1024 * 1024).length;
      const omittedData = (await omittedRes.json()) as { urls: Record<string, string> };
      expect(Object.keys(omittedData.urls)).toHaveLength(largeCoreCount);
      expect(fetchSpy).toHaveBeenCalledTimes(largeCoreCount);

      fetchSpy.mockClear();
      for (const badQuery of ['?arch=wasm65', '?arch=', '?arch=WASM64', '?arch=unknown']) {
        const badReq = new Request(
          `https://example.test/cdn/_cn-mirror-batch${badQuery}`,
        ) as Request & { cf?: { country?: string } };
        badReq.cf = { country: 'CN' };
        const badRes = await onRequest({
          request: badReq,
          env: createEnv(() => hit(sample.bytes)),
          params: { path: '_cn-mirror-batch' },
        });
        expect(badRes.status, badQuery).toBe(400);
        expect(badRes.headers.get('Cache-Control'), badQuery).toBe('private, no-store');
        expect(badRes.headers.get('Vary'), badQuery).toBe('CF-IPCountry');
        expect(badRes.headers.get('X-Content-Type-Options'), badQuery).toBe('nosniff');
      }
      expect(fetchSpy).not.toHaveBeenCalled();

      // 非大陆请求带非法 arch 同样直接返回 400
      const usBadReq = new Request(
        'https://example.test/cdn/_cn-mirror-batch?arch=wasm65',
      ) as Request & { cf?: { country?: string } };
      usBadReq.cf = { country: 'US' };
      const usBadRes = await onRequest({
        request: usBadReq,
        env: createEnv(() => hit(sample.bytes)),
        params: { path: '_cn-mirror-batch' },
      });
      expect(usBadRes.status).toBe(400);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('resolveSingleAssetMirror 在 HEAD 探测时显式取消上游响应体流', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      const hop2 =
        'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/ab/cd/cancel?auth_key=1797088861-a-0-b';
      const redirectStream = bodyStream(8);
      const redirectCancel = vi.spyOn(redirectStream, 'cancel');
      fetchSpy.mockResolvedValueOnce({
        status: 302,
        headers: new Headers({ Location: hop2 }),
        body: redirectStream,
      } as unknown as Response);

      const req1 = new Request(`https://example.test/cdn/${sample.key}?mirror=1`) as Request & {
        cf?: { country?: string };
      };
      req1.cf = { country: 'CN' };
      const res1 = await onRequest({
        request: req1,
        env: createEnv(() => hit(sample.bytes)),
        params: { path: sample.key },
      });
      expect(res1.status).toBe(200);
      expect(await res1.json()).toEqual({ url: hop2 });
      expect(redirectCancel).toHaveBeenCalledTimes(1);

      const nonRedirectStream = bodyStream(8);
      const nonRedirectCancel = vi.spyOn(nonRedirectStream, 'cancel');
      fetchSpy.mockResolvedValueOnce(new Response(nonRedirectStream, { status: 200 }));
      const req2 = new Request(`https://example.test/cdn/${sample.key}?mirror=1`) as Request & {
        cf?: { country?: string };
      };
      req2.cf = { country: 'CN' };
      const res2 = await onRequest({
        request: req2,
        env: createEnv(() => hit(sample.bytes)),
        params: { path: sample.key },
      });
      expect(res2.status).toBe(200);
      expect(await res2.json()).toEqual({ url: null, reason: 'unavailable' });
      expect(nonRedirectCancel).toHaveBeenCalledTimes(1);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('仅对 /cdn/_cn-mirror-batch 与 ?mirror=1 限流，不限制普通 /cdn/* 分片与 Range 探测', async () => {
    const ip = '203.0.113.42';
    const makeBatchReq = () => {
      const req = new Request('https://example.test/cdn/_cn-mirror-batch?arch=wasm32', {
        headers: { 'CF-Connecting-IP': ip },
      }) as Request & { cf?: { country?: string } };
      req.cf = { country: 'US' };
      return req;
    };
    const makeResolveReq = () => {
      const req = new Request(`https://example.test/cdn/${sample.key}?mirror=1`, {
        headers: { 'CF-Connecting-IP': ip },
      }) as Request & { cf?: { country?: string } };
      req.cf = { country: 'US' };
      return req;
    };

    for (let i = 0; i < CN_MIRROR_BATCH_RATE_LIMIT.perKeyLimit; i += 1) {
      const res = await onRequest({
        request: makeBatchReq(),
        env: createEnv(() => hit(sample.bytes)),
        params: { path: '_cn-mirror-batch' },
      });
      expect(res.status).toBe(200);
    }
    const batchBlocked = await onRequest({
      request: makeBatchReq(),
      env: createEnv(() => hit(sample.bytes)),
      params: { path: '_cn-mirror-batch' },
    });
    expect(batchBlocked.status).toBe(429);
    expect(batchBlocked.headers.get('Retry-After')).toBe('60');
    expect(batchBlocked.headers.get('Cache-Control')).toBe('private, no-store');

    for (let i = 0; i < CN_MIRROR_RESOLVE_RATE_LIMIT.perKeyLimit; i += 1) {
      const res = await onRequest({
        request: makeResolveReq(),
        env: createEnv(() => hit(sample.bytes)),
        params: { path: sample.key },
      });
      expect(res.status).toBe(200);
    }
    const resolveBlocked = await onRequest({
      request: makeResolveReq(),
      env: createEnv(() => hit(sample.bytes)),
      params: { path: sample.key },
    });
    expect(resolveBlocked.status).toBe(429);
    expect(resolveBlocked.headers.get('Retry-After')).toBe('60');

    // 即使该 IP 在镜像解析端点已被 429 拦截，普通 /cdn/* 请求（含 bytes=0-0 与非对齐二分 Range）仍正常放行。
    const probeRes = await onRequest({
      request: new Request(`https://example.test/cdn/${sample.key}`, {
        headers: { 'CF-Connecting-IP': ip, Range: 'bytes=0-0' },
      }),
      env: createEnv(() => ({ size: sample.bytes, body: bodyStream(1) })),
      params: { path: sample.key },
    });
    expect(probeRes.status).toBe(206);
    expect(probeRes.headers.get('Content-Range')).toBe(`bytes 0-0/${sample.bytes}`);

    const unalignedRes = await onRequest({
      request: new Request(`https://example.test/cdn/${sample.key}`, {
        headers: { 'CF-Connecting-IP': ip, Range: 'bytes=13-140' },
      }),
      env: createEnv(() => ({ size: sample.bytes, body: bodyStream(128) })),
      params: { path: sample.key },
    });
    expect(unalignedRes.status).toBe(206);
    expect(unalignedRes.headers.get('Content-Range')).toBe(`bytes 13-140/${sample.bytes}`);
    expect(unalignedRes.headers.get('Content-Length')).toBe('128');

    const fullRes = await onRequest({
      request: new Request(`https://example.test/cdn/${sample.key}`, {
        headers: { 'CF-Connecting-IP': ip },
      }),
      env: createEnv(() => hit(sample.bytes)),
      params: { path: sample.key },
    });
    expect(fullRes.status).toBe(200);
  });

  it('cache.match 抛错时普通回源与镜像解析端点均 fail-open 回落', async () => {
    const cache = {
      match: vi.fn(async () => {
        throw new Error('edge cache read failed');
      }),
      put: vi.fn(async () => undefined),
    };
    vi.stubGlobal('caches', { default: cache });
    const get = vi.fn(() => hit(sample.bytes));

    const assetRes = await call(createEnv(get));
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get('X-Cdn-Cache')).toBe('MISS');
    expect(get).toHaveBeenCalledTimes(1);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 404 })),
    );
    const mirrorReq = new Request(`https://example.test/cdn/${sample.key}?mirror=1`, {
      headers: { 'CF-Connecting-IP': '198.51.100.77' },
    });
    Object.defineProperty(mirrorReq, 'cf', { value: { country: 'CN' } });
    const resolveRes = await onRequest({
      request: mirrorReq,
      env: createEnv(get),
      params: { path: sample.key },
    });
    expect(resolveRes.status).toBe(200);
    expect(cache.match.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('R2 get/head 抛出瞬时异常时返回 502 no-store 且不写入边缘缓存', async () => {
    const cache = {
      match: vi.fn(async () => undefined),
      put: vi.fn(async () => undefined),
    };
    vi.stubGlobal('caches', { default: cache });

    const failingGet = vi.fn(async () => {
      throw new Error('R2 transient failure');
    });
    const getRes = await call(createEnv(failingGet));
    expect(getRes.status).toBe(502);
    expect(getRes.headers.get('Cache-Control')).toBe('no-store');
    expect(getRes.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
    expect(cache.put).not.toHaveBeenCalled();

    const failingHead = vi.fn(async () => {
      throw new Error('R2 head transient failure');
    });
    const headRes = await onRequest({
      request: new Request(`https://example.test/cdn/${sample.key}`, { method: 'HEAD' }),
      env: { LEAN_ASSETS: { get: failingGet, head: failingHead } },
      params: { path: sample.key },
    });
    expect(headRes.status).toBe(502);
    expect(headRes.headers.get('Cache-Control')).toBe('no-store');
    expect(headRes.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('限时 force=1 仅在截止时间前放行非 CN 地区显式镜像解析，到期自动恢复为 non-cn', async () => {
    const expiryMs = Date.parse(CN_MIRROR_FORCE_ENABLED_UNTIL);
    const forcedReq = new Request('https://example.test/cdn/_cn-mirror-batch?arch=wasm64&force=1');
    const plainReq = new Request('https://example.test/cdn/_cn-mirror-batch?arch=wasm64');
    expect(isCnMirrorForceActive(forcedReq, expiryMs - 1_000)).toBe(true);
    expect(isCnMirrorForceActive(plainReq, expiryMs - 1_000)).toBe(false);
    expect(isCnMirrorForceActive(forcedReq, expiryMs + 1_000)).toBe(false);

    const hopUrl = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/11/22/file?auth_key=7';
    vi.stubGlobal('caches', undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 302, headers: { Location: hopUrl } })),
    );

    vi.useFakeTimers();
    try {
      vi.setSystemTime(expiryMs - 10_000);
      const reqBefore = new Request(`https://example.test/cdn/${sample.key}?mirror=1&force=1`, {
        headers: { 'CF-Connecting-IP': '203.0.113.10' },
      });
      Object.defineProperty(reqBefore, 'cf', { value: { country: 'US' } });
      const resBefore = await onRequest({
        request: reqBefore,
        env: createEnv(() => hit(sample.bytes)),
        params: { path: sample.key },
      });
      expect(resBefore.status).toBe(200);
      expect(await resBefore.json()).toEqual({ url: hopUrl });

      const batchBefore = new Request(
        'https://example.test/cdn/_cn-mirror-batch?arch=wasm64&force=1',
        { headers: { 'CF-Connecting-IP': '203.0.113.11' } },
      );
      Object.defineProperty(batchBefore, 'cf', { value: { country: 'US' } });
      const batchResBefore = await onRequest({
        request: batchBefore,
        env: createEnv(() => hit(sample.bytes)),
        params: { path: '_cn-mirror-batch' },
      });
      expect(batchResBefore.status).toBe(200);
      const batchBody = (await batchResBefore.json()) as { urls: Record<string, string> };
      expect(Object.keys(batchBody.urls).length).toBeGreaterThan(0);

      // 到期后自动失效，恢复为 non-cn
      vi.setSystemTime(expiryMs + 10_000);
      const reqAfter = new Request(`https://example.test/cdn/${sample.key}?mirror=1&force=1`, {
        headers: { 'CF-Connecting-IP': '203.0.113.12' },
      });
      Object.defineProperty(reqAfter, 'cf', { value: { country: 'US' } });
      const resAfter = await onRequest({
        request: reqAfter,
        env: createEnv(() => hit(sample.bytes)),
        params: { path: sample.key },
      });
      expect(resAfter.status).toBe(200);
      expect(await resAfter.json()).toEqual({ url: null, reason: 'non-cn' });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('镜像解析与网关边界兜底', () => {
  beforeEach(() => {
    resetCdnMirrorRateLimitForTests();
  });

  afterEach(() => {
    resetCdnMirrorRateLimitForTests();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('collectManifestAssets 汇总扩展资产、依赖索引并按槽位推导镜像 URL', () => {
    const baseAsset = {
      name: 'Init.bin',
      key: 'wasm-lean4/v1/Init.bin',
      bytes: 10,
      contentType: 'application/octet-stream',
      sha256: 'a'.repeat(64),
    };
    const collected = collectManifestAssets({
      cacheKey: 'wasm-lean4/v1',
      mirror: { baseUrl: 'https://modelscope.cn/models/q/r', prefix: 'wasm-lean4/v1' },
      assets: [baseAsset],
      extensions: [
        {
          assets: [
            {
              key: 'wasm-lean4/v2/extensions/mathlib-full/a.olean',
              bytes: 5,
              contentType: 'application/octet-stream',
              sha256: 'b'.repeat(64),
            },
          ],
          depIndexAsset: {
            name: 'dep.bin',
            key: 'wasm-lean4/v1/dep.bin',
            bytes: 2,
            contentType: 'application/octet-stream',
            sha256: 'c'.repeat(64),
          },
        },
      ],
    });

    expect(collected).toHaveLength(3);
    expect(collected[0]!.mirrorUrl).toBe('https://modelscope.cn/models/q/r/wasm-lean4/v1/Init.bin');
    expect(collected[1]!.mirrorUrl).toBe('https://modelscope.cn/models/q/r/wasm-lean4/v2/a.olean');
    expect(collected[2]!.mirrorUrl).toBe('https://modelscope.cn/models/q/r/wasm-lean4/v1/dep.bin');

    const nonModelScope = collectManifestAssets({
      mirror: { baseUrl: 'https://example.com/mirror/' },
      assets: [baseAsset],
    });
    expect(nonModelScope[0]!.mirrorUrl).toBeUndefined();

    const missingPrefix = collectManifestAssets({
      mirror: { baseUrl: 'https://modelscope.cn/models/q/r' },
      assets: [baseAsset],
    });
    expect(missingPrefix[0]!.mirrorUrl).toBe(
      'https://modelscope.cn/models/q/r/wasm-lean4/v1/Init.bin',
    );

    const trailingSlash = collectManifestAssets({
      mirror: { baseUrl: 'https://modelscope.cn/models/q/r/', prefix: 'wasm-lean4/v1' },
      assets: [baseAsset],
    });
    expect(trailingSlash[0]!.mirrorUrl).toBe(
      'https://modelscope.cn/models/q/r/wasm-lean4/v1/Init.bin',
    );
  });

  it('isCnMirrorForceActive 在截止时刻、非有限时间与非法 force 值下返回 false', () => {
    const expiryMs = Date.parse(CN_MIRROR_FORCE_ENABLED_UNTIL);
    const forced = new Request('https://example.test/cdn/a?force=1');
    const zero = new Request('https://example.test/cdn/a?force=0');
    const spaced = new Request('https://example.test/cdn/a?force=1%20');

    expect(isCnMirrorForceActive(forced, expiryMs - 1)).toBe(true);
    expect(isCnMirrorForceActive(forced, expiryMs)).toBe(false);
    expect(isCnMirrorForceActive(forced, expiryMs + 1)).toBe(false);
    expect(isCnMirrorForceActive(forced, Number.NaN)).toBe(false);
    expect(isCnMirrorForceActive(forced, Number.POSITIVE_INFINITY)).toBe(false);
    expect(isCnMirrorForceActive(zero, expiryMs - 1)).toBe(false);
    expect(isCnMirrorForceActive(spaced, expiryMs - 1)).toBe(false);
  });

  it('HEAD 请求绕过镜像解析与批量端点，缺少路径参数时返回 404', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const cache = { match: vi.fn(async () => undefined), put: vi.fn(async () => undefined) };
    vi.stubGlobal('caches', { default: cache });

    const headMirror = await onRequest({
      request: new Request(`https://example.test/cdn/${sample.key}?mirror=1`, { method: 'HEAD' }),
      env: createEnv(() => hit(sample.bytes)),
      params: { path: sample.key },
    });
    expect(headMirror.status).toBe(200);
    expect(headMirror.headers.get('X-Cdn-Cache')).toBe('MISS');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();

    const headBatch = await onRequest({
      request: new Request('https://example.test/cdn/_cn-mirror-batch', { method: 'HEAD' }),
      env: createEnv(() => hit(sample.bytes)),
      params: { path: '_cn-mirror-batch' },
    });
    expect(headBatch.status).toBe(404);
    expect(await headBatch.text()).toBe('Unknown runtime asset');

    const missingPath = await onRequest({
      request: new Request('https://example.test/cdn/'),
      env: createEnv(() => hit(sample.bytes)),
      params: {},
    });
    expect(missingPath.status).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('镜像边缘缓存损坏时回源重解析，缓存含非法直链时直接返回不可用', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: {
          Location:
            'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/aa/bb/hit?auth_key=1797088861-a-0-b',
        },
      }),
    );
    const cache = {
      match: vi
        .fn()
        .mockResolvedValueOnce(new Response('{not-json', { status: 200 }))
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ url: 'https://evil.example/payload' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        ),
      put: vi.fn(async () => undefined),
    };
    vi.stubGlobal('caches', { default: cache });
    const makeReq = () => {
      const req = new Request(`https://example.test/cdn/${sample.key}?mirror=1`) as Request & {
        cf?: { country?: string };
      };
      req.cf = { country: 'CN' };
      return req;
    };

    const corrupted = await onRequest({
      request: makeReq(),
      env: createEnv(() => hit(sample.bytes)),
      params: { path: sample.key },
    });
    expect(corrupted.headers.get('X-Cdn-Cache')).toBe('MISS');
    const corruptedBody = (await corrupted.json()) as { url: string };
    expect(corruptedBody.url).toContain('cdn-lfs-cn-1.modelscope.cn');
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const disallowed = await onRequest({
      request: makeReq(),
      env: createEnv(() => hit(sample.bytes)),
      params: { path: sample.key },
    });
    expect(disallowed.headers.get('X-Cdn-Cache')).toBe('HIT');
    expect(await disallowed.json()).toEqual({ url: null, reason: 'unavailable' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('错误状态统一附带安全响应头，HEAD 非法 Range 同样 416 且不触碰 R2', async () => {
    const expectSecurityHeaders = (response: Response, label: string) => {
      expect(response.headers.get('Strict-Transport-Security'), label).toBe(
        'max-age=31536000; includeSubDomains; preload',
      );
      expect(response.headers.get('X-Content-Type-Options'), label).toBe('nosniff');
      expect(response.headers.get('Referrer-Policy'), label).toBe(
        'strict-origin-when-cross-origin',
      );
      expect(response.headers.get('Content-Security-Policy'), label).toBe(
        "default-src 'none'; frame-ancestors 'none'",
      );
    };

    expectSecurityHeaders(
      await call(
        createEnv(() => hit(sample.bytes)),
        { method: 'PUT' },
      ),
      '405',
    );
    expectSecurityHeaders(
      await call(
        createEnv(() => hit(sample.bytes)),
        { path: 'nope' },
      ),
      '404',
    );

    const getSpy = vi.fn(() => hit(sample.bytes));
    const headRange = await call(createEnv(getSpy), { method: 'HEAD', range: 'bytes=abc' });
    expect(headRange.status).toBe(416);
    expect(headRange.headers.get('Content-Range')).toBe(`bytes */${sample.bytes}`);
    expect(getSpy).not.toHaveBeenCalled();
    expectSecurityHeaders(headRange, '416');

    const unavailable = await call(
      createEnv(() => {
        throw new Error('storage down');
      }),
    );
    expect(unavailable.status).toBe(502);
    expect(unavailable.headers.get('Cache-Control')).toBe('no-store');
    expectSecurityHeaders(unavailable, '502');
  });

  it('批量端点全局额度独立限流，超出后即使更换 IP 也返回 429', async () => {
    const makeBatchReq = (ip: string) => {
      const req = new Request('https://example.test/cdn/_cn-mirror-batch', {
        headers: { 'CF-Connecting-IP': ip },
      }) as Request & { cf?: { country?: string } };
      req.cf = { country: 'US' };
      return req;
    };
    const env = createEnv(() => hit(sample.bytes));

    for (let i = 0; i < CN_MIRROR_BATCH_RATE_LIMIT.globalLimit; i += 1) {
      const res = await onRequest({
        request: makeBatchReq(`198.51.100.${i % 250}`),
        env,
        params: { path: '_cn-mirror-batch' },
      });
      expect(res.status).toBe(200);
    }

    const blocked = await onRequest({
      request: makeBatchReq('203.0.113.250'),
      env,
      params: { path: '_cn-mirror-batch' },
    });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('Retry-After')).toBe('60');

    const resolveRes = await onRequest({
      request: new Request(`https://example.test/cdn/${sample.key}?mirror=1`, {
        headers: { 'CF-Connecting-IP': '203.0.113.250' },
      }) as Request & { cf?: { country?: string } },
      env,
      params: { path: sample.key },
    });
    expect(resolveRes.status).toBe(200);
  });
});
