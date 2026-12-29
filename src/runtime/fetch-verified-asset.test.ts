// @vitest-environment node
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetCnMirrorSessionState } from '../sw/cn-mirror';
import { fetchVerifiedAsset, RuntimeVersionMismatchError } from './fetch-verified-asset';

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

beforeEach(() => {
  resetCnMirrorSessionState();
});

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
    ).rejects.toThrow(/wasm32 asset chunk-00\.pack\.zst\.bin failed from all sources.*HTTP 404/);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();

    const error = await fetchVerifiedAsset({
      asset,
      candidateUrls: ['/cdn/missing.bin?r=v1'],
      cacheUrl: '/cdn/missing.bin?r=v1',
      fetchImpl,
      sleep,
      label: 'wasm32',
    }).catch((err: Error) => err);
    expect((error as Error).message).not.toMatch(/[\u4e00-\u9fff]/);
  });

  it('同源 HTTP 409 版本失配立即抛出 RuntimeVersionMismatchError，不重试也不回退到其他源', async () => {
    const payload = new TextEncoder().encode('versioned-asset');
    const asset = makeAsset(payload);
    const sleep = vi.fn(async () => {});
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('Runtime asset version mismatch; reload to upgrade.', { status: 409 }),
      )
      .mockResolvedValueOnce(new Response(payload, { status: 200 }));

    const error = await fetchVerifiedAsset({
      asset,
      candidateUrls: ['/wasm-lean4/chunk.bin?v=old', '/cdn/wasm-lean4/chunk.bin?r=v1'],
      cacheUrl: '/wasm-lean4/chunk.bin?v=old',
      fetchImpl,
      sleep,
      label: 'wasm32',
    }).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(RuntimeVersionMismatchError);
    expect((error as RuntimeVersionMismatchError).status).toBe(409);
    expect((error as Error).message).toContain('HTTP 409');
    expect((error as Error).message).toContain(
      'Runtime asset version mismatch; reload to upgrade.',
    );
    expect((error as Error).message).not.toMatch(/[\u4e00-\u9fff]/);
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

  it('读流中途无进展触发 stall 看门狗中止并重试，持续有分片到达时顺延完成', async () => {
    const part1 = new TextEncoder().encode('hello-');
    const part2 = new TextEncoder().encode('world');
    const payload = new Uint8Array([...part1, ...part2]);
    const asset = makeAsset(payload);
    const delays: number[] = [];

    const stalledStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(part1);
        // 后续永不关闭且不再推送数据，触发读流卡死看门狗。
      },
    });
    const healthyStream = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(part1);
        await new Promise((resolve) => setTimeout(resolve, 15));
        controller.enqueue(part2);
        controller.close();
      },
    });

    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(stalledStream, { status: 200 }))
      .mockResolvedValueOnce(new Response(healthyStream, { status: 200 }));

    const result = await fetchVerifiedAsset({
      asset,
      candidateUrls: ['/cdn/stalled.bin?r=v1'],
      cacheUrl: '/cdn/stalled.bin?r=v1',
      fetchImpl,
      stallTimeoutMs: 30,
      timeoutMs: 5_000,
      retries: 2,
      baseDelayMs: 50,
      sleep: async (ms) => {
        delays.push(ms);
      },
    });

    expect(result).toEqual(payload);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(delays).toEqual([50]);
  });

  it('跨源 URL 最多重试 1 次且末次失败后不额外等待退避', async () => {
    const payload = new TextEncoder().encode('cross-origin-asset');
    const asset = makeAsset(payload);
    const httpDelays: number[] = [];
    const fetch503 = vi.fn<typeof fetch>(async () => new Response('busy', { status: 503 }));

    await expect(
      fetchVerifiedAsset({
        asset,
        candidateUrls: ['https://cdn-lfs-cn-1.modelscope.cn/prod/a.bin'],
        cacheUrl: '/cdn/a.bin',
        fetchImpl: fetch503,
        retries: 3,
        baseDelayMs: 100,
        sleep: async (ms) => {
          httpDelays.push(ms);
        },
      }),
    ).rejects.toThrow(/HTTP 503/);
    expect(fetch503).toHaveBeenCalledTimes(2);
    expect(httpDelays).toEqual([100]);

    const netDelays: number[] = [];
    const fetchErr = vi.fn<typeof fetch>(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(
      fetchVerifiedAsset({
        asset,
        candidateUrls: ['https://cdn-lfs-cn-1.modelscope.cn/prod/b.bin'],
        cacheUrl: '/cdn/b.bin',
        fetchImpl: fetchErr,
        retries: 3,
        baseDelayMs: 100,
        sleep: async (ms) => {
          netDelays.push(ms);
        },
      }),
    ).rejects.toThrow(/Failed to fetch/);
    expect(fetchErr).toHaveBeenCalledTimes(2);
    expect(netDelays).toEqual([100]);
  });

  it('sourceMode 为 mirror 时大文件透传 arch 到 /cdn/_cn-mirror-batch 批量解析并优先走返回的二跳地址', async () => {
    const payload = new Uint8Array(1024 * 1024).fill(42);
    const asset = makeAsset(payload, 'lean-init-00.pack.zst.bin');
    const mirrorUrl =
      'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/aa/bb/lean-init-00?auth_key=1';
    const seenUrls: string[] = [];

    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      seenUrls.push(url);
      if (url === '/cdn/_cn-mirror-batch?arch=wasm64&force=1') {
        return new Response(
          JSON.stringify({
            urls: {
              'wasm-lean4/4.36.0-wasm64/lean-init-00.pack.zst.bin': mirrorUrl,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === mirrorUrl) {
        return new Response(payload, { status: 200 });
      }
      return new Response('unexpected', { status: 500 });
    });

    const result = await fetchVerifiedAsset({
      asset,
      candidateUrls: [
        'https://assets.criticalthinking.de5.net/wasm-lean4/4.36.0-wasm64/lean-init-00.pack.zst.bin',
        '/cdn/wasm-lean4/4.36.0-wasm64/lean-init-00.pack.zst.bin?r=w64',
      ],
      cacheUrl: '/cdn/wasm-lean4/4.36.0-wasm64/lean-init-00.pack.zst.bin?r=w64',
      arch: 'wasm64',
      sourceMode: 'mirror',
      timeZone: 'UTC',
      fetchImpl,
      sleep: async () => {},
    });

    expect(result).toEqual(payload);
    expect(seenUrls).toEqual(['/cdn/_cn-mirror-batch?arch=wasm64&force=1', mirrorUrl]);
  });

  it('海外时区健康直连 R2 时零调用 _cn-mirror-batch 与 /cdn/', async () => {
    const payload = new Uint8Array(1024 * 1024).fill(11);
    const asset = makeAsset(payload, 'lean-init-00.pack.zst.bin');
    const directUrl =
      'https://assets.criticalthinking.de5.net/wasm-lean4/4.36.0-wasm64/lean-init-00.pack.zst.bin';
    const cdnUrl = '/cdn/wasm-lean4/4.36.0-wasm64/lean-init-00.pack.zst.bin?r=w64';

    resetCnMirrorSessionState();
    const seenUrls: string[] = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      seenUrls.push(url);
      return new Response(payload, { status: 200 });
    });

    const result = await fetchVerifiedAsset({
      asset,
      candidateUrls: [directUrl, cdnUrl],
      cacheUrl: cdnUrl,
      arch: 'wasm64',
      timeZone: 'UTC',
      fetchImpl,
      sleep: async () => {},
    });

    expect(result).toEqual(payload);
    expect(seenUrls).toEqual([directUrl]);
  });

  it('国内时区默认优先 _cn-mirror-batch 魔搭二跳并在失败时回退 R2；海外时区直退 /cdn/', async () => {
    const payload = new Uint8Array(1024 * 1024).fill(21);
    const asset = makeAsset(payload, 'lean-init-00.pack.zst.bin');
    const directUrl =
      'https://assets.criticalthinking.de5.net/wasm-lean4/4.36.0-wasm64/lean-init-00.pack.zst.bin';
    const cdnUrl = '/cdn/wasm-lean4/4.36.0-wasm64/lean-init-00.pack.zst.bin?r=w64';
    const mirrorUrl =
      'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/aa/bb/lean-init-00?auth_key=2';

    const cnSeen: string[] = [];
    const cnFetch = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      cnSeen.push(url);
      if (url === '/cdn/_cn-mirror-batch?arch=wasm64') {
        return new Response(
          JSON.stringify({
            urls: { 'wasm-lean4/4.36.0-wasm64/lean-init-00.pack.zst.bin': mirrorUrl },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === mirrorUrl) return new Response(payload, { status: 200 });
      return new Response('unexpected', { status: 500 });
    });

    const first = await fetchVerifiedAsset({
      asset,
      candidateUrls: [directUrl, cdnUrl],
      cacheUrl: cdnUrl,
      arch: 'wasm64',
      timeZone: 'Asia/Shanghai',
      retries: 0,
      fetchImpl: cnFetch,
      sleep: async () => {},
    });
    expect(first).toEqual(payload);
    expect(cnSeen).toEqual(['/cdn/_cn-mirror-batch?arch=wasm64', mirrorUrl]);

    // 同一会话后续大文件直接复用批量缓存的镜像直链，不再重复请求批量接口或 R2 直连。
    cnSeen.length = 0;
    const second = await fetchVerifiedAsset({
      asset,
      candidateUrls: [directUrl, cdnUrl],
      cacheUrl: cdnUrl,
      arch: 'wasm64',
      timeZone: 'Asia/Shanghai',
      retries: 0,
      fetchImpl: cnFetch,
      sleep: async () => {},
    });
    expect(second).toEqual(payload);
    expect(cnSeen).toEqual([mirrorUrl]);

    // 国内时区若魔搭二跳不可用，平滑回退到 R2 直连。
    resetCnMirrorSessionState();
    const cnFallbackSeen: string[] = [];
    const cnFallbackFetch = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      cnFallbackSeen.push(url);
      if (url === '/cdn/_cn-mirror-batch?arch=wasm64') {
        return new Response(JSON.stringify({ urls: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('mirror=1')) {
        return new Response(JSON.stringify({ url: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === directUrl) return new Response(payload, { status: 200 });
      return new Response('unexpected', { status: 500 });
    });
    const cnFallback = await fetchVerifiedAsset({
      asset,
      candidateUrls: [directUrl, cdnUrl],
      cacheUrl: cdnUrl,
      arch: 'wasm64',
      timeZone: 'Asia/Shanghai',
      retries: 0,
      fetchImpl: cnFallbackFetch,
      sleep: async () => {},
    });
    expect(cnFallback).toEqual(payload);
    expect(cnFallbackSeen).toContain(directUrl);

    resetCnMirrorSessionState();
    const overseasSeen: string[] = [];
    const overseasFetch = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      overseasSeen.push(url);
      if (url === directUrl) throw new TypeError('Failed to fetch');
      if (url === '/cdn/_cn-mirror-batch?arch=wasm64') {
        return new Response(JSON.stringify({ url: null, reason: 'non-cn' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === cdnUrl) return new Response(payload, { status: 200 });
      return new Response('unexpected', { status: 500 });
    });

    const overseas = await fetchVerifiedAsset({
      asset,
      candidateUrls: [directUrl, cdnUrl],
      cacheUrl: cdnUrl,
      arch: 'wasm64',
      timeZone: 'UTC',
      retries: 0,
      fetchImpl: overseasFetch,
      sleep: async () => {},
    });
    expect(overseas).toEqual(payload);
    expect(overseasSeen).toEqual([directUrl, '/cdn/_cn-mirror-batch?arch=wasm64', cdnUrl]);
  });

  it('sourceMode 为 cdn 时大文件跳过国内镜像解析并优先请求同源候选', async () => {
    const payload = new Uint8Array(1024 * 1024).fill(9);
    const asset = makeAsset(payload, 'lean-init-00.pack.zst.bin');
    const seenUrls: string[] = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      seenUrls.push(url);
      return new Response(payload, { status: 200 });
    });

    const result = await fetchVerifiedAsset({
      asset,
      candidateUrls: [
        'https://assets.criticalthinking.de5.net/wasm-lean4/4.36.0/lean-init-00.pack.zst.bin',
        '/cdn/wasm-lean4/4.36.0/lean-init-00.pack.zst.bin?r=w64',
      ],
      cacheUrl: '/cdn/wasm-lean4/4.36.0/lean-init-00.pack.zst.bin?r=w64',
      arch: 'wasm64',
      sourceMode: 'cdn',
      timeZone: 'Asia/Shanghai',
      fetchImpl,
      sleep: async () => {},
    });

    expect(result).toEqual(payload);
    expect(seenUrls).toEqual(['/cdn/wasm-lean4/4.36.0/lean-init-00.pack.zst.bin?r=w64']);
  });

  it('镜像 SHA-256 校验失败时失效镜像缓存并通知 Service Worker', async () => {
    const payload = new Uint8Array(1024 * 1024).fill(7);
    const tampered = new Uint8Array(1024 * 1024).fill(8);
    const asset = makeAsset(payload, 'lean-init-00.pack.zst.bin');
    const hop2 =
      'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/aa/bb/lean-init-00?auth_key=1';
    let resolveCalls = 0;
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('mirror=1')) {
        resolveCalls += 1;
        return new Response(JSON.stringify({ url: hop2 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === hop2) return new Response(tampered, { status: 200 });
      return new Response(payload, { status: 200 });
    });
    const postMessage = vi.fn();
    vi.stubGlobal('navigator', { serviceWorker: { controller: { postMessage } } });

    try {
      const first = await fetchVerifiedAsset({
        asset,
        candidateUrls: ['/cdn/wasm-lean4/4.36.0/lean-init-00.pack.zst.bin?r=z1'],
        cacheUrl: '/cdn/wasm-lean4/4.36.0/lean-init-00.pack.zst.bin?r=z1',
        sourceMode: 'mirror',
        timeZone: 'UTC',
        fetchImpl,
        sleep: async () => {},
      });
      expect(first).toEqual(payload);
      expect(postMessage).toHaveBeenCalledWith({ type: 'lean-invalidate-cn-mirror' });
      expect(resolveCalls).toBe(1);

      await fetchVerifiedAsset({
        asset,
        candidateUrls: ['/cdn/wasm-lean4/4.36.0/lean-init-00.pack.zst.bin?r=z1'],
        cacheUrl: '/cdn/wasm-lean4/4.36.0/lean-init-00.pack.zst.bin?r=z1',
        sourceMode: 'mirror',
        timeZone: 'UTC',
        fetchImpl,
        sleep: async () => {},
      });
      expect(resolveCalls).toBe(2);
    } finally {
      vi.unstubAllGlobals();
    }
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

  it('流式响应超过期望字节数时立即 cancel 且不重试', async () => {
    const payload = new TextEncoder().encode('12345');
    const asset = makeAsset(payload);
    const sleep = vi.fn(async () => {});
    const cancel = vi.fn(async () => {});
    let reads = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        reads += 1;
        if (reads <= 2) controller.enqueue(new Uint8Array([1, 2, 3, 4]));
      },
      cancel,
    });
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(stream, { status: 200 }));

    await expect(
      fetchVerifiedAsset({
        asset,
        candidateUrls: ['/cdn/oversized.bin'],
        cacheUrl: '/cdn/oversized.bin',
        fetchImpl,
        sleep,
        retries: 2,
      }),
    ).rejects.toThrow(/length 8 exceeds expected 5/);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('无 body.getReader() 响应支持超长拒绝与 AbortSignal 取消', async () => {
    const payload = new TextEncoder().encode('exact');
    const asset = makeAsset(payload);
    const sleep = vi.fn(async () => {});
    const overflowResp = {
      ok: true,
      status: 200,
      headers: new Headers(),
      body: null,
      arrayBuffer: vi.fn(async () => new Uint8Array([1, 2, 3, 4, 5, 6]).buffer),
    } as unknown as Response;

    const fetchOverflow = vi.fn<typeof fetch>().mockResolvedValue(overflowResp);
    await expect(
      fetchVerifiedAsset({
        asset,
        candidateUrls: ['/cdn/no-reader-overflow.bin'],
        cacheUrl: '/cdn/no-reader-overflow.bin',
        fetchImpl: fetchOverflow,
        sleep,
        retries: 2,
      }),
    ).rejects.toThrow(/length 6 exceeds expected 5/);
    expect(fetchOverflow).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();

    const fetchAbort = vi.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      body: null,
      arrayBuffer: vi.fn(
        () =>
          new Promise<ArrayBuffer>(() => {
            // 永不 resolve，验证 abort 竞赛分支可及时返回。
          }),
      ),
    } as unknown as Response);
    await expect(
      fetchVerifiedAsset({
        asset,
        candidateUrls: ['/cdn/no-reader-abort.bin'],
        cacheUrl: '/cdn/no-reader-abort.bin',
        fetchImpl: fetchAbort,
        sleep,
        retries: 0,
        timeoutMs: 25,
        stallTimeoutMs: 0,
      }),
    ).rejects.toThrow(/timeout after 25ms/);
    expect(fetchAbort).toHaveBeenCalledTimes(1);
  });

  it('非 OK 响应与大写 TEXT/HTML 回退均会取消响应体', async () => {
    const payload = new TextEncoder().encode('ok');
    const asset = makeAsset(payload);
    const cancel404 = vi.fn(async () => {});
    const cancelHtml = vi.fn(async () => {});
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        headers: new Headers(),
        body: { cancel: cancel404 },
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'Content-Type': 'TEXT/HTML; charset=UTF-8' }),
        body: { cancel: cancelHtml },
      } as unknown as Response);

    const err = await fetchVerifiedAsset({
      asset,
      candidateUrls: ['/cdn/not-found.bin', '/cdn/spa-upper.bin'],
      cacheUrl: '/cdn/spa-upper.bin',
      fetchImpl,
      sleep: async () => {},
    }).catch((e: Error) => e);

    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toContain('HTTP 404');
    expect((err as Error).message).toContain('SPA HTML fallback');
    expect(cancel404).toHaveBeenCalledTimes(1);
    expect(cancelHtml).toHaveBeenCalledTimes(1);
  });

  it('协议相对 URL (//...) 按跨源处理且不触发同源 409 或 SPA HTML 拦截', async () => {
    const payload = new TextEncoder().encode('proto-rel');
    const asset = makeAsset(payload);
    const seenInits: Array<RequestInit | undefined> = [];
    const fetchImpl = vi.fn<typeof fetch>(async (_input, init) => {
      seenInits.push(init);
      return new Response(payload, { status: 200 });
    });

    const result = await fetchVerifiedAsset({
      asset,
      candidateUrls: ['//cdn.example.com/asset.bin'],
      cacheUrl: '/cdn/asset.bin',
      fetchImpl,
      sleep: async () => {},
    });

    expect(result).toEqual(payload);
    expect(seenInits[0]).toMatchObject({
      redirect: 'follow',
      mode: 'cors',
      credentials: 'omit',
    });
  });

  it('非镜像源 SHA-256 校验失败时不向 Service Worker 发送 lean-invalidate-cn-mirror', async () => {
    const payload = new TextEncoder().encode('good-bytes');
    const tampered = new TextEncoder().encode('bad!-bytes');
    const asset = makeAsset(payload);
    const postMessage = vi.fn();
    vi.stubGlobal('navigator', { serviceWorker: { controller: { postMessage } } });
    try {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(tampered, { status: 200 }));
      await expect(
        fetchVerifiedAsset({
          asset,
          candidateUrls: ['/cdn/direct.bin'],
          cacheUrl: '/cdn/direct.bin',
          fetchImpl,
          sleep: async () => {},
        }),
      ).rejects.toThrow(/SHA-256 mismatch/);
      expect(postMessage).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('SW 分片路径响应头阶段不受 25s 短看门狗误杀，避免生出重叠僵尸请求', async () => {
    const payload = new TextEncoder().encode('sw-ranged-wasm-bytes');
    const asset = makeAsset(payload);
    const fetchImpl = vi.fn<typeof fetch>(
      async () =>
        await new Promise<Response>((resolve) => {
          setTimeout(() => resolve(new Response(payload, { status: 200 })), 60);
        }),
    );

    const result = await fetchVerifiedAsset({
      asset,
      candidateUrls: ['/wasm-lean4/lean.wasm.gz.bin?v=abc'],
      cacheUrl: '/cdn/wasm-lean4/r1/lean.wasm.gz.bin',
      fetchImpl,
      stallTimeoutMs: 25,
      timeoutMs: 5_000,
      retries: 2,
      sleep: async () => {},
    });

    expect(result).toEqual(payload);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('直连与镜像下载时通过 onProgress 上报字节进度与来源标签', async () => {
    const partA = new Uint8Array([1, 2, 3, 4]);
    const partB = new Uint8Array([5, 6, 7, 8]);
    const payload = new Uint8Array([...partA, ...partB]);
    const asset = makeAsset(payload);
    const events: Array<{ loaded: number; total: number; source: string }> = [];

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(partA);
        controller.enqueue(partB);
        controller.close();
      },
    });
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(stream, { status: 200 }));

    const result = await fetchVerifiedAsset({
      asset,
      candidateUrls: ['https://cdn.example.com/asset.bin'],
      cacheUrl: '/cdn/wasm-lean4-64/r1/asset.bin',
      fetchImpl,
      retries: 0,
      onProgress: (progress) => events.push(progress),
    });

    expect(result).toEqual(payload);
    expect(events.length).toBeGreaterThanOrEqual(1);
    expect(events[events.length - 1]).toEqual({
      loaded: payload.byteLength,
      total: payload.byteLength,
      source: 'remote',
    });
  });

  it('国内镜像（ModelScope）命中时 onProgress 标记 source 为 mirror', async () => {
    const payload = new Uint8Array(1024 * 1024);
    payload.fill(7);
    const asset = makeAsset(payload);
    const events: Array<{ loaded: number; total: number; source: string }> = [];
    const mirrorUrl =
      'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/aa/bb/lean-mathlib-64-00?auth_key=1';

    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.startsWith('/cdn/_cn-mirror-batch')) {
        return new Response(
          JSON.stringify({
            urls: {
              'wasm-lean4/4.36.0-wasm64/lean-mathlib-64-00.pack.zst.bin': mirrorUrl,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(payload, { status: 200 });
    });

    const result = await fetchVerifiedAsset({
      asset,
      candidateUrls: ['/cdn/wasm-lean4/4.36.0-wasm64/lean-mathlib-64-00.pack.zst.bin?r=w64'],
      cacheUrl: '/cdn/wasm-lean4/4.36.0-wasm64/lean-mathlib-64-00.pack.zst.bin?r=w64',
      arch: 'wasm64',
      fetchImpl,
      timeZone: 'Asia/Shanghai',
      sourceMode: 'mirror',
      retries: 0,
      onProgress: (progress) => events.push(progress),
    });

    expect(result).toEqual(payload);
    expect(events[events.length - 1]).toEqual({
      loaded: payload.byteLength,
      total: payload.byteLength,
      source: 'mirror',
    });
  });
});
