// @vitest-environment node
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { fetchVerifiedAsset } from './fetch-verified-asset';

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

const makeAsset = (bytes: Uint8Array, name = 'chunk-00.pack.zst.bin') => ({
  name,
  bytes: bytes.byteLength,
  sha256: sha256(bytes),
});

const createFakeCache = () => {
  const entries = new Map<string, Uint8Array>();
  const cache = {
    entries,
    match: vi.fn(async (key: string) => {
      const value = entries.get(key);
      return value ? new Response(new Uint8Array(value)) : undefined;
    }),
    put: vi.fn(async (key: string, response: Response) => {
      entries.set(key, new Uint8Array(await response.arrayBuffer()));
    }),
    delete: vi.fn(async (key: string) => entries.delete(key)),
  };
  return cache as unknown as Cache & {
    entries: Map<string, Uint8Array>;
    match: ReturnType<typeof vi.fn>;
    put: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
};

describe('fetchVerifiedAsset', () => {
  it('网络瞬时 Failed to fetch 时按指数退避重试并在第 3 次成功', async () => {
    const payload = new TextEncoder().encode('mathlib-chunk-ok');
    const asset = makeAsset(payload);
    const delays: number[] = [];
    const sleep = vi.fn(async (ms: number) => {
      delays.push(ms);
    });
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new TypeError('network error'))
      .mockResolvedValueOnce(new Response(payload, { status: 200 }));

    const result = await fetchVerifiedAsset({
      asset,
      candidateUrls: ['/cdn/wasm-lean4/chunk-00.pack.zst.bin?r=v1'],
      cacheUrl: '/cdn/wasm-lean4/chunk-00.pack.zst.bin?r=v1',
      fetchImpl,
      sleep,
      baseDelayMs: 250,
      label: 'wasm64',
    });

    expect(result).toEqual(payload);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(delays).toEqual([250, 500]);
  });

  it('HTTP 503 / 429 / 408 会指数退避重试，重试成功后返回字节', async () => {
    const payload = new TextEncoder().encode('recovered-after-503');
    const asset = makeAsset(payload);
    const delays: number[] = [];
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }))
      .mockResolvedValueOnce(new Response(payload, { status: 200 }));

    const result = await fetchVerifiedAsset({
      asset,
      candidateUrls: ['/cdn/chunk.bin?r=v1'],
      cacheUrl: '/cdn/chunk.bin?r=v1',
      fetchImpl,
      sleep: async (ms) => {
        delays.push(ms);
      },
      baseDelayMs: 100,
    });

    expect(result).toEqual(payload);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(delays).toEqual([100, 200]);
  });

  it('HTTP 404 不重试，直接失败并记录状态码', async () => {
    const payload = new TextEncoder().encode('missing-asset');
    const asset = makeAsset(payload);
    const sleep = vi.fn(async () => {});
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('not found', { status: 404 }));

    await expect(
      fetchVerifiedAsset({
        asset,
        candidateUrls: ['/cdn/missing.bin?r=v1'],
        cacheUrl: '/cdn/missing.bin?r=v1',
        fetchImpl,
        sleep,
        label: 'wasm32',
      }),
    ).rejects.toThrow(/wasm32 资产 chunk-00\.pack\.zst\.bin 所有源均失败.*HTTP 404/);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('SHA-256 校验失败、长度不符或 SPA text/html 回退均拒绝且不重试', async () => {
    const payload = new TextEncoder().encode('expected-bytes');
    const asset = makeAsset(payload);
    const sleep = vi.fn(async () => {});
    const tampered = new TextEncoder().encode('tampered-bytes');
    expect(tampered.byteLength).toBe(payload.byteLength);

    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('<html>spa</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }),
      )
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2]), { status: 200 }))
      .mockResolvedValueOnce(new Response(tampered, { status: 200 }));

    const error = await fetchVerifiedAsset({
      asset,
      candidateUrls: ['/cdn/a.bin', '/cdn/b.bin', '/cdn/c.bin'],
      cacheUrl: '/cdn/a.bin',
      fetchImpl,
      sleep,
    }).catch((err: Error) => err);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain('SPA HTML fallback');
    expect((error as Error).message).toContain(`length 2 != ${payload.byteLength}`);
    expect((error as Error).message).toContain('SHA-256 mismatch');
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('CacheStorage 命中时直接返回，损坏缓存自动删除并重下写入', async () => {
    const payload = new TextEncoder().encode('cached-asset-body');
    const asset = makeAsset(payload);
    const cacheUrl = '/cdn/cached.bin?r=v1';
    const cache = createFakeCache();

    // 1. 合法缓存命中：不触发网络请求。
    cache.entries.set(cacheUrl, payload);
    const fetchOnHit = vi.fn<typeof fetch>();
    const hitBytes = await fetchVerifiedAsset({
      asset,
      candidateUrls: [cacheUrl],
      cacheUrl,
      cache,
      fetchImpl: fetchOnHit,
      sleep: async () => {},
    });
    expect(hitBytes).toEqual(payload);
    expect(fetchOnHit).not.toHaveBeenCalled();

    // 2. 损坏缓存：删除旧条目、重新下载并回写新缓存。
    cache.entries.set(cacheUrl, new TextEncoder().encode('corrupted'));
    const fetchOnCorrupt = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(payload, { status: 200 }));
    const freshBytes = await fetchVerifiedAsset({
      asset,
      candidateUrls: [cacheUrl],
      cacheUrl,
      cache,
      fetchImpl: fetchOnCorrupt,
      sleep: async () => {},
    });
    expect(freshBytes).toEqual(payload);
    expect(cache.delete).toHaveBeenCalledWith(cacheUrl);
    expect(cache.put).toHaveBeenCalledTimes(1);
    expect(cache.entries.get(cacheUrl)).toEqual(payload);

    // 3. skipCachePut=true 时不写入缓存。
    cache.entries.clear();
    cache.put.mockClear();
    const fetchSkipPut = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(payload, { status: 200 }));
    await fetchVerifiedAsset({
      asset,
      candidateUrls: [cacheUrl],
      cacheUrl,
      cache,
      skipCachePut: true,
      fetchImpl: fetchSkipPut,
      sleep: async () => {},
    });
    expect(cache.put).not.toHaveBeenCalled();
  });
});
