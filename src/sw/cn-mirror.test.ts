import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildCnMirrorResolveUrl,
  invalidateCnMirrorUrl,
  isAllowedCnMirrorUrl,
  resetCnMirrorSessionState,
  resolveCnMirrorUrl,
} from './cn-mirror';

describe('cn-mirror', () => {
  beforeEach(() => {
    resetCnMirrorSessionState();
  });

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

  it('大陆解析成功返回合法二跳 URL，非法域名或错误静默返回 null', async () => {
    const hop2 = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/98/4d/test?auth_key=1';
    const fetchOk = vi.fn(
      async () =>
        new Response(JSON.stringify({ url: hop2 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    ) as unknown as typeof fetch;

    expect(
      await resolveCnMirrorUrl('/cdn/wasm-lean4/4.36.0/lean-init-00.pack.gz.bin?r=z1', {
        fetchImpl: fetchOk,
      }),
    ).toBe(hop2);
    expect(fetchOk).toHaveBeenCalledTimes(1);

    const fetchEvil = vi.fn(
      async () =>
        new Response(JSON.stringify({ url: 'https://evil.example/a.bin' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    ) as unknown as typeof fetch;
    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl: fetchEvil })).toBeNull();

    const fetchBinary = vi.fn(
      async () =>
        new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { 'Content-Type': 'application/octet-stream' },
        }),
    ) as unknown as typeof fetch;
    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl: fetchBinary })).toBeNull();
  });

  it('海外用户收到 non-cn 后在当前会话内熔断，不再发后续解析请求', async () => {
    const fetchNonCn = vi.fn(
      async () =>
        new Response(JSON.stringify({ url: null, reason: 'non-cn' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    ) as unknown as typeof fetch;

    expect(await resolveCnMirrorUrl('/cdn/a.bin', { fetchImpl: fetchNonCn })).toBeNull();
    expect(await resolveCnMirrorUrl('/cdn/b.bin', { fetchImpl: fetchNonCn })).toBeNull();
    expect(fetchNonCn).toHaveBeenCalledTimes(1);
  });

  it('同架构并发解析合并为一次批量请求并缓存结果，失效后可重新解析', async () => {
    const hop0 = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/00/00/p0?auth_key=1';
    const hop1 = 'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/11/11/p1?auth_key=2';
    const fetchBatch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/cdn/_cn-mirror-batch?arch=wasm32')) {
        return new Response(
          JSON.stringify({
            urls: {
              'wasm-lean4/4.36.0/lean-init-00.pack.gz.bin': hop0,
              'wasm-lean4/4.36.0/lean-init-01.pack.gz.bin': hop1,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ url: hop0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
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

    // 失效单个 key 后，再解析会重新请求
    invalidateCnMirrorUrl('/cdn/wasm-lean4/4.36.0/lean-init-00.pack.gz.bin?r=z1');
    const u0Again = await resolveCnMirrorUrl(
      '/cdn/wasm-lean4/4.36.0/lean-init-00.pack.gz.bin?r=z1',
      {
        fetchImpl: fetchBatch,
      },
    );
    expect(u0Again).toBe(hop0);
    expect(fetchBatch).toHaveBeenCalledTimes(2);
  });
});
