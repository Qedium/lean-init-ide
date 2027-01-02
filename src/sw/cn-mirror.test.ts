import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildCnMirrorBatchUrl,
  buildCnMirrorResolveUrl,
  clampCacheTtlMs,
  clearCnMirrorUrlCache,
  CN_MIRROR_TIMEOUT_MS,
  extractCdnAssetKey,
  invalidateCnMirrorUrl,
  isAllowedCnMirrorUrl,
  isCnMirrorFallbackEscalated,
  markCnMirrorFallbackEscalated,
  parseOssExpiresAt,
  readSourceModePreference,
  resetCnMirrorSessionState,
  resolveCnMirrorPolicy,
  resolveCnMirrorUrl,
  shouldSkipCnMirror,
} from './cn-mirror';

const jsonResponse = (payload: unknown): Response =>
  new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

beforeEach(() => {
  resetCnMirrorSessionState();
});

describe('isAllowedCnMirrorUrl', () => {
  it('仅放行 https 的 cdn-lfs-*.modelscope.cn 二跳域名', () => {
    expect(
      isAllowedCnMirrorUrl(
        'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/ab/cd/ef?auth_key=123',
      ),
    ).toBe(true);
    expect(isAllowedCnMirrorUrl('https://cdn-lfs.modelscope.cn/prod/lfs-objects/a')).toBe(true);
    expect(isAllowedCnMirrorUrl('http://cdn-lfs-cn-1.modelscope.cn/prod/a')).toBe(false);
    expect(isAllowedCnMirrorUrl('https://modelscope.cn/datasets/a')).toBe(false);
    expect(isAllowedCnMirrorUrl('https://cdn-lfs-cn-1.modelscope.cn.evil.com/a')).toBe(false);
    expect(isAllowedCnMirrorUrl('https://user:pass@cdn-lfs-cn-1.modelscope.cn/a')).toBe(false);
    expect(isAllowedCnMirrorUrl('not-a-url')).toBe(false);
  });
});

describe('extractCdnAssetKey', () => {
  it('从同源 /cdn/ 路径中提取资产 key', () => {
    expect(extractCdnAssetKey('/cdn/wasm-lean4/4.36.0/lean-init-00.pack.gz.bin?r=z1')).toBe(
      'wasm-lean4/4.36.0/lean-init-00.pack.gz.bin',
    );
    expect(
      extractCdnAssetKey(
        'https://criticalthinking.de5.net/cdn/wasm-lean4/a.bin',
        'https://criticalthinking.de5.net',
      ),
    ).toBe('wasm-lean4/a.bin');
  });

  it('拒绝跨源、非 /cdn/ 路径、空 key 与非法 URL', () => {
    expect(
      extractCdnAssetKey(
        'https://evil.example/cdn/wasm-lean4/a.bin',
        'https://criticalthinking.de5.net',
      ),
    ).toBeNull();
    expect(extractCdnAssetKey('/wasm-lean4/a.bin')).toBeNull();
    expect(extractCdnAssetKey('/cdn/')).toBeNull();
    expect(extractCdnAssetKey('http://[')).toBeNull();
  });
});

describe('buildCnMirrorResolveUrl', () => {
  it('为同源 /cdn/ URL 拼接 mirror=1，拒绝非 /cdn/ 或跨源路径', () => {
    expect(buildCnMirrorResolveUrl('/cdn/wasm-lean4/a.bin?r=abc')).toBe(
      '/cdn/wasm-lean4/a.bin?r=abc&mirror=1',
    );
    expect(
      buildCnMirrorResolveUrl(
        'https://criticalthinking.de5.net/cdn/wasm-lean4/a.bin?r=abc',
        'https://criticalthinking.de5.net',
      ),
    ).toBe('https://criticalthinking.de5.net/cdn/wasm-lean4/a.bin?r=abc&mirror=1');
    expect(
      buildCnMirrorResolveUrl(
        'https://evil.example/cdn/wasm-lean4/a.bin',
        'https://criticalthinking.de5.net',
      ),
    ).toBeNull();
    expect(buildCnMirrorResolveUrl('/wasm-lean4/a.bin')).toBeNull();
  });

  it('非法 URL 解析失败时返回 null', () => {
    expect(buildCnMirrorResolveUrl('http://[')).toBeNull();
  });

  it('省略 origin 时也拒绝跨源与协议相对 /cdn/ URL', () => {
    expect(extractCdnAssetKey('https://evil.example/cdn/wasm-lean4/a.bin')).toBeNull();
    expect(extractCdnAssetKey('//evil.example/cdn/wasm-lean4/a.bin')).toBeNull();
    expect(buildCnMirrorResolveUrl('https://evil.example/cdn/wasm-lean4/a.bin')).toBeNull();
    expect(buildCnMirrorResolveUrl('//evil.example/cdn/wasm-lean4/a.bin')).toBeNull();
  });
});

describe('buildCnMirrorBatchUrl', () => {
  it('按架构生成相对或绝对批量解析地址', () => {
    expect(buildCnMirrorBatchUrl('wasm64')).toBe('/cdn/_cn-mirror-batch?arch=wasm64');
    expect(buildCnMirrorBatchUrl('wasm32', 'https://criticalthinking.de5.net')).toBe(
      'https://criticalthinking.de5.net/cdn/_cn-mirror-batch?arch=wasm32',
    );
  });
});

describe('resolveCnMirrorPolicy', () => {
  it('国内时区默认优先魔搭二跳，其他时区默认 on-failure 容灾并按诊断开关/会话升级控制', () => {
    expect(resolveCnMirrorPolicy('cdn', 'Asia/Shanghai', true)).toBe('off');
    expect(resolveCnMirrorPolicy('mirror', 'UTC', false)).toBe('eager');
    expect(resolveCnMirrorPolicy(null, 'UTC', true)).toBe('eager');
    expect(resolveCnMirrorPolicy(null, 'Asia/Shanghai', false)).toBe('eager');
    expect(resolveCnMirrorPolicy(null, 'UTC', false)).toBe('on-failure');
    expect(resolveCnMirrorPolicy(null, 'America/New_York', false)).toBe('on-failure');
  });

  it('会话级升级状态可由失败回退置位，并在清理缓存或会话重置时复位', () => {
    expect(isCnMirrorFallbackEscalated()).toBe(false);
    markCnMirrorFallbackEscalated();
    expect(isCnMirrorFallbackEscalated()).toBe(true);
    clearCnMirrorUrlCache();
    expect(isCnMirrorFallbackEscalated()).toBe(false);
    markCnMirrorFallbackEscalated();
    resetCnMirrorSessionState();
    expect(isCnMirrorFallbackEscalated()).toBe(false);
  });
});

describe('invalidateCnMirrorUrl', () => {
  it('失效后重新解析，非法 key 静默忽略', async () => {
    const hop2 = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/aa/bb/c?auth_key=1';
    const fetchImpl = vi.fn(async () => jsonResponse({ url: hop2 })) as unknown as typeof fetch;

    expect(await resolveCnMirrorUrl('/cdn/wasm-lean4/c.bin', { fetchImpl })).toBe(hop2);
    expect(await resolveCnMirrorUrl('/cdn/wasm-lean4/c.bin', { fetchImpl })).toBe(hop2);
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    invalidateCnMirrorUrl('/cdn/wasm-lean4/c.bin');
    expect(await resolveCnMirrorUrl('/cdn/wasm-lean4/c.bin', { fetchImpl })).toBe(hop2);
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    expect(() => invalidateCnMirrorUrl('/not-cdn/c.bin')).not.toThrow();
  });
});

describe('parseOssExpiresAt / clampCacheTtlMs', () => {
  it('解析 OSS Expires 秒级时间戳并按剩余有效期留安全余量钳位 TTL', () => {
    const url = 'https://cdn-lfs-cn-1.modelscope.cn/prod/a?Expires=1000&auth_key=1';
    expect(parseOssExpiresAt(url)).toBe(1_000_000);
    expect(parseOssExpiresAt('/cdn/a.bin')).toBeNull();
    expect(parseOssExpiresAt('https://cdn-lfs-cn-1.modelscope.cn/prod/a?Expires=bad')).toBeNull();
    expect(clampCacheTtlMs(600_000, url, 940_000)).toBe(30_000);
    expect(clampCacheTtlMs(600_000, url, 1_000_000)).toBe(0);
    expect(clampCacheTtlMs(600_000, '/cdn/a.bin', 0)).toBe(600_000);
  });

  it('默认镜像解析超时位于 8–10s 有界区间', () => {
    expect(CN_MIRROR_TIMEOUT_MS).toBeGreaterThanOrEqual(8_000);
    expect(CN_MIRROR_TIMEOUT_MS).toBeLessThanOrEqual(10_000);
  });

  it('二跳 URL 缓存按 OSS Expires 提前过期并重新解析', async () => {
    const hop2 =
      'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/aa/bb/e?Expires=60&auth_key=1';
    const fetchImpl = vi.fn(async () => jsonResponse({ url: hop2 })) as unknown as typeof fetch;
    let clock = 0;

    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl, now: () => clock })).toBe(hop2);
    clock = 29_999;
    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl, now: () => clock })).toBe(hop2);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    clock = 30_000;
    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl, now: () => clock })).toBe(hop2);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('clearCnMirrorUrlCache 清空已解析 URL 但不重置海外会话熔断', async () => {
    const hop = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/aa/bb/c?auth_key=1';
    const fetchImpl = vi.fn(async () => jsonResponse({ url: hop })) as unknown as typeof fetch;
    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl })).toBe(hop);
    clearCnMirrorUrlCache();
    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl })).toBe(hop);
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    resetCnMirrorSessionState();
    const nonCn = vi.fn(async () =>
      jsonResponse({ url: null, reason: 'non-cn' }),
    ) as unknown as typeof fetch;
    expect(await resolveCnMirrorUrl('/cdn/b.bin', { fetchImpl: nonCn })).toBeNull();
    clearCnMirrorUrlCache();
    expect(await resolveCnMirrorUrl('/cdn/c.bin', { fetchImpl: nonCn })).toBeNull();
    expect(nonCn).toHaveBeenCalledTimes(1);
  });
});

describe('shouldSkipCnMirror', () => {
  it('仅在 sourceMode 为 cdn 时跳过国内镜像解析', () => {
    expect(shouldSkipCnMirror('cdn')).toBe(true);
    expect(shouldSkipCnMirror('mirror')).toBe(false);
    expect(shouldSkipCnMirror('github')).toBe(false);
    expect(shouldSkipCnMirror(null)).toBe(false);
    expect(shouldSkipCnMirror(undefined)).toBe(false);
  });
});

describe('readSourceModePreference', () => {
  it('从 CacheStorage 读取合法强制源模式，缺失或异常时返回 null', async () => {
    const makeStorage = (value: string | null) => ({
      open: vi.fn(async () => ({
        match: vi.fn(async () => (value === null ? undefined : new Response(value))),
      })),
    });

    await expect(readSourceModePreference(makeStorage(' cdn '))).resolves.toBe('cdn');
    await expect(readSourceModePreference(makeStorage('mirror'))).resolves.toBe('mirror');
    await expect(readSourceModePreference(makeStorage('invalid'))).resolves.toBeNull();
    await expect(readSourceModePreference(makeStorage(null))).resolves.toBeNull();
    await expect(readSourceModePreference(null)).resolves.toBeNull();
    await expect(
      readSourceModePreference({
        open: vi.fn(async () => {
          throw new Error('storage blocked');
        }),
      }),
    ).resolves.toBeNull();
  });
});

describe('resolveCnMirrorUrl', () => {
  it('大陆解析成功返回合法二跳 URL，非法域名静默返回 null', async () => {
    const hop2 = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/98/4d/test?auth_key=1';
    const fetchOk = vi.fn(async () => jsonResponse({ url: hop2 })) as unknown as typeof fetch;

    expect(
      await resolveCnMirrorUrl('/cdn/wasm-lean4/4.36.0/lean-init-00.pack.gz.bin?r=z1', {
        fetchImpl: fetchOk,
      }),
    ).toBe(hop2);
    expect(fetchOk).toHaveBeenCalledTimes(1);

    const fetchEvil = vi.fn(async () =>
      jsonResponse({ url: 'https://evil.example/a.bin' }),
    ) as unknown as typeof fetch;
    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl: fetchEvil })).toBeNull();

    const fetchBinary = vi.fn(
      async () => new Response(new Uint8Array([1, 2, 3])),
    ) as unknown as typeof fetch;
    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl: fetchBinary })).toBeNull();
  });

  it('海外用户收到 non-cn 后在当前会话内熔断并停止后续解析请求', async () => {
    const fetchNonCn = vi.fn(async () =>
      jsonResponse({ url: null, reason: 'non-cn' }),
    ) as unknown as typeof fetch;

    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl: fetchNonCn })).toBeNull();
    expect(await resolveCnMirrorUrl('/cdn/b.bin', { fetchImpl: fetchNonCn })).toBeNull();
    expect(fetchNonCn).toHaveBeenCalledTimes(1);
  });

  it('已取消信号或非 /cdn/ 路径直接返回 null', async () => {
    const controller = new AbortController();
    controller.abort(new Error('cancelled'));
    const aborted = vi.fn();
    expect(
      await resolveCnMirrorUrl('/cdn/a.bin', {
        fetchImpl: aborted as unknown as typeof fetch,
        signal: controller.signal,
      }),
    ).toBeNull();
    expect(aborted).not.toHaveBeenCalled();

    const notCdn = vi.fn();
    expect(
      await resolveCnMirrorUrl('/wasm-lean4/a.bin', {
        fetchImpl: notCdn as unknown as typeof fetch,
      }),
    ).toBeNull();
    expect(notCdn).not.toHaveBeenCalled();
  });

  it('非 2xx 与非 JSON 响应返回 null 前主动 cancel 未消费的响应体流', async () => {
    const cancel500 = vi.fn(async () => undefined);
    const cancelHtml = vi.fn(async () => undefined);
    const fetch500 = vi.fn(async () => ({
      ok: false,
      status: 500,
      headers: new Headers({ 'content-type': 'application/json' }),
      body: { cancel: cancel500 },
    })) as unknown as typeof fetch;
    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl: fetch500 })).toBeNull();
    expect(cancel500).toHaveBeenCalledTimes(1);

    const fetchHtml = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/html' }),
      body: { cancel: cancelHtml },
    })) as unknown as typeof fetch;
    expect(await resolveCnMirrorUrl('/cdn/b.bin', { fetchImpl: fetchHtml })).toBeNull();
    expect(cancelHtml).toHaveBeenCalledTimes(1);
  });

  it('非 2xx 响应、网络异常或非 JSON 都静默返回 null', async () => {
    const notOk = vi.fn(
      async () => new Response('nope', { status: 500 }),
    ) as unknown as typeof fetch;
    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl: notOk })).toBeNull();

    const throwing = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl: throwing })).toBeNull();
  });

  it('请求超时或调用方取消时中止解析并返回 null', async () => {
    const hanging = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    ) as unknown as typeof fetch;

    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl: hanging, timeoutMs: 5 })).toBeNull();

    const controller = new AbortController();
    const pending = resolveCnMirrorUrl('/cdn/a.bin', {
      fetchImpl: hanging,
      signal: controller.signal,
      timeoutMs: 5_000,
    });
    controller.abort(new Error('cancelled'));
    await expect(pending).resolves.toBeNull();
  });

  it('缓存过期后重新解析二跳地址', async () => {
    const hop2 = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/aa/bb/d?auth_key=1';
    const fetchImpl = vi.fn(async () => jsonResponse({ url: hop2 })) as unknown as typeof fetch;
    let clock = 0;

    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl, now: () => clock })).toBe(hop2);
    clock += 10 * 60_000;
    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl, now: () => clock })).toBe(hop2);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('同架构并发解析合并为一次批量请求并缓存结果', async () => {
    const hop0 = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/00/00/p0?auth_key=1';
    const hop1 = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/11/11/p1?auth_key=2';
    const fetchBatch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/cdn/_cn-mirror-batch?arch=wasm32')) {
        return jsonResponse({
          urls: {
            'wasm-lean4/4.36.0/lean-init-00.pack.gz.bin': hop0,
            'wasm-lean4/4.36.0/lean-init-01.pack.gz.bin': hop1,
          },
        });
      }
      return jsonResponse({ url: hop0 });
    }) as unknown as typeof fetch;

    const [u0, u1] = await Promise.all([
      resolveCnMirrorUrl('/cdn/wasm-lean4/4.36.0/lean-init-00.pack.gz.bin?r=z1', {
        fetchImpl: fetchBatch,
        arch: 'wasm32',
      }),
      resolveCnMirrorUrl('/cdn/wasm-lean4/4.36.0/lean-init-01.pack.gz.bin?r=z1', {
        fetchImpl: fetchBatch,
        arch: 'wasm32',
      }),
    ]);
    expect(u0).toBe(hop0);
    expect(u1).toBe(hop1);
    expect(fetchBatch).toHaveBeenCalledTimes(1);
  });

  it('批量解析不可用时回退到单文件解析', async () => {
    const hop = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/cc/dd/e?auth_key=1';
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('_cn-mirror-batch')) return new Response('missing', { status: 404 });
      return jsonResponse({ url: hop });
    }) as unknown as typeof fetch;

    expect(await resolveCnMirrorUrl('/cdn/wasm-lean4/e.bin', { fetchImpl, arch: 'wasm64' })).toBe(
      hop,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('批量解析判定海外后整会话熔断，后续解析零请求', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ reason: 'non-cn' }),
    ) as unknown as typeof fetch;

    expect(
      await resolveCnMirrorUrl('/cdn/wasm-lean4/f.bin', { fetchImpl, arch: 'wasm32' }),
    ).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    expect(await resolveCnMirrorUrl('/cdn/wasm-lean4/g.bin', { fetchImpl })).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('批量解析被取消时跳过后续单文件解析', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      return jsonResponse({ urls: {} });
    }) as unknown as typeof fetch;

    const pending = resolveCnMirrorUrl('/cdn/wasm-lean4/h.bin', {
      fetchImpl,
      arch: 'wasm32',
      signal: controller.signal,
    });
    controller.abort(new Error('cancelled'));
    await expect(pending).resolves.toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('sourceMode 为 cdn 时跳过国内镜像解析且不触发会话级熔断', async () => {
    const hop = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/ee/ff/k?auth_key=1';
    const fetchImpl = vi.fn(async () => jsonResponse({ url: hop })) as unknown as typeof fetch;

    expect(
      await resolveCnMirrorUrl('/cdn/wasm-lean4/k.bin', {
        fetchImpl,
        arch: 'wasm32',
        sourceMode: 'cdn',
      }),
    ).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();

    expect(
      await resolveCnMirrorUrl('/cdn/wasm-lean4/k.bin', {
        fetchImpl,
        sourceMode: null,
      }),
    ).toBe(hop);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('并发批量请求中 Caller A 取消不影响 Caller B，共享请求不被中止', async () => {
    const hopA = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/aa/01/a?auth_key=1';
    const hopB = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/bb/02/b?auth_key=2';
    let sharedAborted = false;
    let resolveBatch!: (response: Response) => void;
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      init?.signal?.addEventListener('abort', () => {
        sharedAborted = true;
      });
      return new Promise<Response>((resolve) => {
        resolveBatch = resolve;
      });
    }) as unknown as typeof fetch;

    const controllerA = new AbortController();
    const controllerB = new AbortController();
    const pA = resolveCnMirrorUrl('/cdn/wasm-lean4/a.bin', {
      fetchImpl,
      arch: 'wasm32',
      signal: controllerA.signal,
    });
    const pB = resolveCnMirrorUrl('/cdn/wasm-lean4/b.bin', {
      fetchImpl,
      arch: 'wasm32',
      signal: controllerB.signal,
    });

    controllerA.abort(new Error('caller A cancelled'));
    await expect(pA).resolves.toBeNull();
    expect(sharedAborted).toBe(false);

    resolveBatch(
      jsonResponse({
        urls: {
          'wasm-lean4/a.bin': hopA,
          'wasm-lean4/b.bin': hopB,
        },
      }),
    );
    await expect(pB).resolves.toBe(hopB);
    expect(sharedAborted).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('最后一个等待者取消时中止共享请求并驱逐条目，后续 Caller C 启动新批量请求', async () => {
    const hopC = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/cc/03/c?auth_key=3';
    const signals: AbortSignal[] = [];
    let callCount = 0;
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      callCount += 1;
      if (init?.signal) signals.push(init.signal);
      if (callCount === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        });
      }
      return jsonResponse({ urls: { 'wasm-lean4/c.bin': hopC } });
    }) as unknown as typeof fetch;

    const controllerA = new AbortController();
    const controllerB = new AbortController();
    const pA = resolveCnMirrorUrl('/cdn/wasm-lean4/a.bin', {
      fetchImpl,
      arch: 'wasm64',
      signal: controllerA.signal,
    });
    const pB = resolveCnMirrorUrl('/cdn/wasm-lean4/b.bin', {
      fetchImpl,
      arch: 'wasm64',
      signal: controllerB.signal,
    });

    controllerA.abort(new Error('A cancelled'));
    await expect(pA).resolves.toBeNull();
    expect(signals[0]?.aborted).toBe(false);

    controllerB.abort(new Error('B cancelled'));
    await expect(pB).resolves.toBeNull();
    expect(signals[0]?.aborted).toBe(true);

    const resC = await resolveCnMirrorUrl('/cdn/wasm-lean4/c.bin', {
      fetchImpl,
      arch: 'wasm64',
    });
    expect(resC).toBe(hopC);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('Caller A（带 signal）取消不影响无 signal 的 Caller B', async () => {
    const hopB = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/bb/04/b?auth_key=4';
    let sharedAborted = false;
    let resolveBatch!: (response: Response) => void;
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      init?.signal?.addEventListener('abort', () => {
        sharedAborted = true;
      });
      return new Promise<Response>((resolve) => {
        resolveBatch = resolve;
      });
    }) as unknown as typeof fetch;

    const controllerA = new AbortController();
    const pA = resolveCnMirrorUrl('/cdn/wasm-lean4/a.bin', {
      fetchImpl,
      arch: 'wasm32',
      signal: controllerA.signal,
    });
    const pB = resolveCnMirrorUrl('/cdn/wasm-lean4/b.bin', {
      fetchImpl,
      arch: 'wasm32',
    });

    controllerA.abort(new Error('A cancelled'));
    await expect(pA).resolves.toBeNull();
    expect(sharedAborted).toBe(false);

    resolveBatch(jsonResponse({ urls: { 'wasm-lean4/b.bin': hopB } }));
    await expect(pB).resolves.toBe(hopB);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('resetCnMirrorSessionState 后旧批量请求 finally 不会误删新批量条目', async () => {
    const hop1 = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/11/01/x?auth_key=1';
    const hop2 = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/22/02/y?auth_key=2';
    const hop3 = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/33/03/z?auth_key=3';
    const resolvers: Array<(response: Response) => void> = [];
    const fetchImpl = vi.fn(
      async () =>
        new Promise<Response>((resolve) => {
          resolvers.push(resolve);
        }),
    ) as unknown as typeof fetch;

    const p1 = resolveCnMirrorUrl('/cdn/wasm-lean4/x.bin', { fetchImpl, arch: 'wasm32' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    resetCnMirrorSessionState();

    const p2 = resolveCnMirrorUrl('/cdn/wasm-lean4/y.bin', { fetchImpl, arch: 'wasm32' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    // 旧批次先结束：凭借 identity guard 不得删除新批次条目。
    resolvers[0]!(jsonResponse({ urls: { 'wasm-lean4/x.bin': hop1 } }));
    await expect(p1).resolves.toBe(hop1);

    // 新批次仍在途，Caller C 必须复用第 2 次批量请求。
    const p3 = resolveCnMirrorUrl('/cdn/wasm-lean4/z.bin', { fetchImpl, arch: 'wasm32' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    resolvers[1]!(
      jsonResponse({
        urls: {
          'wasm-lean4/y.bin': hop2,
          'wasm-lean4/z.bin': hop3,
        },
      }),
    );
    await expect(p2).resolves.toBe(hop2);
    await expect(p3).resolves.toBe(hop3);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('resetCnMirrorSessionState 清空 inflightBatch 前中止所有在途批量请求的 controller', async () => {
    const hopFresh = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/44/04/f?auth_key=4';
    const batchSignals: AbortSignal[] = [];
    let batchCalls = 0;
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (!url.includes('_cn-mirror-batch')) {
        return new Response('fallback-skipped', { status: 404 });
      }
      batchCalls += 1;
      if (init?.signal) batchSignals.push(init.signal);
      if (batchCalls <= 2) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        });
      }
      return jsonResponse({ urls: { 'wasm-lean4/fresh.bin': hopFresh } });
    }) as unknown as typeof fetch;

    const pWasm32 = resolveCnMirrorUrl('/cdn/wasm-lean4/a.bin', { fetchImpl, arch: 'wasm32' });
    const pWasm64 = resolveCnMirrorUrl('/cdn/wasm-lean4/b.bin', { fetchImpl, arch: 'wasm64' });
    expect(batchSignals).toHaveLength(2);
    expect(batchSignals.every((s) => !s.aborted)).toBe(true);

    resetCnMirrorSessionState();
    expect(batchSignals.every((s) => s.aborted)).toBe(true);

    await expect(pWasm32).resolves.toBeNull();
    await expect(pWasm64).resolves.toBeNull();

    // 新会话发起的同架构请求不再复用已清空的旧条目
    expect(
      await resolveCnMirrorUrl('/cdn/wasm-lean4/fresh.bin', { fetchImpl, arch: 'wasm32' }),
    ).toBe(hopFresh);
    expect(batchCalls).toBe(3);
  });
});

describe('resolveCnMirrorUrl onUnavailable', () => {
  it('返回 null 时通过 onUnavailable 报告具体原因（forced-cdn / non-cn / disabled-session / resolve-failed）', async () => {
    const reasons: string[] = [];
    const onUnavailable = (r: string) => reasons.push(r);

    expect(await resolveCnMirrorUrl('/cdn/a.bin', { sourceMode: 'cdn', onUnavailable })).toBeNull();
    expect(reasons).toEqual(['forced-cdn']);

    const fetchNonCn = vi.fn(async () =>
      jsonResponse({ url: null, reason: 'non-cn' }),
    ) as unknown as typeof fetch;
    expect(
      await resolveCnMirrorUrl('/cdn/b.bin', {
        fetchImpl: fetchNonCn,
        arch: 'wasm32',
        onUnavailable,
      }),
    ).toBeNull();
    expect(
      await resolveCnMirrorUrl('/cdn/c.bin', {
        fetchImpl: fetchNonCn,
        onUnavailable,
      }),
    ).toBeNull();
    expect(reasons).toEqual(['forced-cdn', 'non-cn', 'disabled-session']);

    resetCnMirrorSessionState();
    const fetchFail = vi.fn(
      async () => new Response('err', { status: 502 }),
    ) as unknown as typeof fetch;
    const failReasons: string[] = [];
    expect(
      await resolveCnMirrorUrl('/cdn/d.bin', {
        fetchImpl: fetchFail,
        onUnavailable: (r) => failReasons.push(r),
      }),
    ).toBeNull();
    expect(failReasons).toEqual(['resolve-failed']);
  });
});

describe('resolveCnMirrorUrl force mirror override', () => {
  it('sourceMode=mirror 时附加 force=1 并绕过先前的会话级 non-cn 熔断，且不污染普通模式状态', async () => {
    const hopUrl = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/aa/bb/test?auth_key=99';
    const seenUrls: string[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      seenUrls.push(url);
      if (url.includes('force=1')) {
        return jsonResponse({ urls: { 'wasm-lean4/a.bin': hopUrl } });
      }
      return jsonResponse({ urls: {}, reason: 'non-cn' });
    }) as unknown as typeof fetch;

    // 先触发普通模式的 non-cn 会话级熔断
    expect(
      await resolveCnMirrorUrl('/cdn/wasm-lean4/a.bin', { fetchImpl, arch: 'wasm64' }),
    ).toBeNull();
    // 显式 sourceMode='mirror' 仍应带着 force=1 解析成功
    expect(
      await resolveCnMirrorUrl('/cdn/wasm-lean4/a.bin', {
        fetchImpl,
        arch: 'wasm64',
        sourceMode: 'mirror',
      }),
    ).toBe(hopUrl);
    expect(seenUrls.some((u) => u.includes('/cdn/_cn-mirror-batch?arch=wasm64&force=1'))).toBe(
      true,
    );

    // 到期后 force=1 返回 non-cn 不应覆盖/报错，并按 non-cn 返回 null
    resetCnMirrorSessionState();
    const expiredUrls: string[] = [];
    const expiredFetch = vi.fn(async (input: RequestInfo | URL) => {
      expiredUrls.push(String(input));
      return jsonResponse({ url: null, urls: {}, reason: 'non-cn' });
    }) as unknown as typeof fetch;
    const reasons: string[] = [];
    expect(
      await resolveCnMirrorUrl('/cdn/wasm-lean4/b.bin', {
        fetchImpl: expiredFetch,
        arch: 'wasm64',
        sourceMode: 'mirror',
        onUnavailable: (r) => reasons.push(r),
      }),
    ).toBeNull();
    expect(expiredUrls[0]).toContain('force=1');
    expect(reasons).toEqual(['non-cn']);
  });

  it('并发 force=true 与 force=false 批量请求按模式隔离键，且 resetCnMirrorSessionState 隔离旧会话回写', async () => {
    const hopUrl = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/aa/bb/forced?auth_key=77';
    let releaseForce!: () => void;
    const forceGate = new Promise<void>((resolve) => {
      releaseForce = resolve;
    });
    let releaseAuto!: () => void;
    const autoGate = new Promise<void>((resolve) => {
      releaseAuto = resolve;
    });
    const seenUrls: string[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      seenUrls.push(url);
      if (url.includes('force=1')) {
        await forceGate;
        return jsonResponse({ urls: { 'wasm-lean4/f.bin': hopUrl } });
      }
      await autoGate;
      return jsonResponse({ urls: {}, reason: 'non-cn' });
    }) as unknown as typeof fetch;

    const pForce = resolveCnMirrorUrl('/cdn/wasm-lean4/f.bin', {
      fetchImpl,
      arch: 'wasm64',
      sourceMode: 'mirror',
    });
    const autoReasons: string[] = [];
    const pAuto = resolveCnMirrorUrl('/cdn/wasm-lean4/f.bin', {
      fetchImpl,
      arch: 'wasm64',
      onUnavailable: (r) => autoReasons.push(r),
    });

    releaseForce();
    expect(await pForce).toBe(hopUrl);

    // auto 模式走独立批量键，不会被 force=1 的结果泄漏覆盖，并按 non-cn 熔断
    releaseAuto();
    expect(await pAuto).toBeNull();
    expect(autoReasons).toEqual(['non-cn']);
    expect(seenUrls.some((u) => u.includes('/cdn/_cn-mirror-batch?arch=wasm64&force=1'))).toBe(
      true,
    );
    expect(seenUrls.some((u) => u.endsWith('/cdn/_cn-mirror-batch?arch=wasm64'))).toBe(true);

    // 在途请求跨越 resetCnMirrorSessionState 后，旧响应不得污染新会话的 non-cn 熔断状态
    resetCnMirrorSessionState();
    let releaseStale!: () => void;
    const staleGate = new Promise<void>((resolve) => {
      releaseStale = resolve;
    });
    const staleFetch = vi.fn(async () => {
      await staleGate;
      return jsonResponse({ urls: {}, reason: 'non-cn' });
    }) as unknown as typeof fetch;

    const pStale = resolveCnMirrorUrl('/cdn/wasm-lean4/stale.bin', {
      fetchImpl: staleFetch,
      arch: 'wasm64',
    });
    resetCnMirrorSessionState();
    releaseStale();
    await pStale;

    const freshFetch = vi.fn(async () =>
      jsonResponse({ urls: { 'wasm-lean4/fresh.bin': hopUrl } }),
    ) as unknown as typeof fetch;
    expect(
      await resolveCnMirrorUrl('/cdn/wasm-lean4/fresh.bin', {
        fetchImpl: freshFetch,
        arch: 'wasm64',
      }),
    ).toBe(hopUrl);
  });
});
