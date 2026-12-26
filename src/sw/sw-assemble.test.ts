// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import {
  assemblePartsResponse,
  assembleResponse,
  loadRangedAsset,
  type AssembleOptions,
} from './sw-assemble';

const body = (length: number) =>
  Uint8Array.from({ length }, (_, index) => index % 251).buffer as ArrayBuffer;

const request = (signal?: AbortSignal) =>
  new Request('https://example.test/wasm-lean4/asset.bin', signal ? { signal } : undefined);

const createOptions = (overrides: Partial<AssembleOptions> = {}): AssembleOptions => ({
  request: request(),
  name: 'asset.bin',
  bytes: 3,
  origin: 'https://example.test',
  sources: [{ label: 'primary', url: '/cdn/asset' }],
  download: vi.fn(async () => [body(3)]),
  onFallback: vi.fn(),
  fallbackFetch: vi.fn(async () => new Response('fallback')),
  ...overrides,
});

describe('loadRangedAsset', () => {
  it('主源成功时直接返回组装好的响应', async () => {
    const options = createOptions();
    const response = await loadRangedAsset(options);

    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([0, 1, 2]));
    expect(response.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
    expect(response.headers.get('Content-Length')).toBe('3');
    expect(options.onFallback).not.toHaveBeenCalled();
    expect(options.download).toHaveBeenCalledWith(
      'https://example.test/cdn/asset',
      3,
      options.request.signal,
      expect.any(Function),
    );
  });

  it('主源失败后按顺序切到下一个源，并报告回退原因', async () => {
    const download = vi
      .fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce([body(3)]);
    const options = createOptions({
      sources: [
        { label: 'primary', url: '/cdn/asset' },
        { label: 'mirror', url: 'https://mirror.test/asset' },
      ],
      download,
    });

    const response = await loadRangedAsset(options);

    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([0, 1, 2]));
    expect(options.onFallback).toHaveBeenCalledWith(
      'asset.bin',
      'primary unavailable: network down',
    );
    expect(download).toHaveBeenLastCalledWith(
      'https://mirror.test/asset',
      3,
      options.request.signal,
      expect.any(Function),
    );
  });

  it('所有远端源失败时回退到同源 fetch', async () => {
    const options = createOptions({
      download: vi.fn(async () => {
        throw new Error('boom');
      }),
    });

    const response = await loadRangedAsset(options);

    expect(await response.text()).toBe('fallback');
    expect(options.fallbackFetch).toHaveBeenCalledWith(options.request);
    expect(options.onFallback).toHaveBeenCalledTimes(2);
    expect(options.onFallback).toHaveBeenLastCalledWith(
      'asset.bin',
      'all remote sources failed, falling back to origin: boom',
    );
  });

  it('组装字节数与清单不符时按失败处理', async () => {
    const download = vi
      .fn()
      .mockResolvedValueOnce([body(2)])
      .mockResolvedValueOnce([body(3)]);
    const options = createOptions({
      download,
      sources: [
        { label: 'primary', url: '/cdn/asset' },
        { label: 'fallback', url: '/other/asset' },
      ],
    });

    const response = await loadRangedAsset(options);

    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([0, 1, 2]));
    expect(options.onFallback).toHaveBeenCalledWith(
      'asset.bin',
      'primary unavailable: assembled 2 bytes, expected 3',
    );
  });

  it('请求被取消时立即抛出异常而不回退其他源', async () => {
    const controller = new AbortController();
    controller.abort();
    const options = createOptions({
      request: request(controller.signal),
      download: vi.fn(async () => {
        throw new DOMException('aborted', 'AbortError');
      }),
    });

    await expect(loadRangedAsset(options)).rejects.toThrow();
    expect(options.onFallback).not.toHaveBeenCalled();
    expect(options.download).toHaveBeenCalledTimes(1);
  });

  it('把进度按源粒度上报，并支持下载器覆盖实际来源标签', async () => {
    const onProgress = vi.fn();
    const options = createOptions({
      onProgress,
      download: vi.fn(async (_url, _total, _signal, progress) => {
        progress(1, 3, 'ModelScope');
        progress(3, 3);
        return [body(3)];
      }),
    });

    await loadRangedAsset(options);

    expect(onProgress).toHaveBeenNthCalledWith(1, 1, 3, { label: 'ModelScope', url: '/cdn/asset' });
    expect(onProgress).toHaveBeenNthCalledWith(2, 3, 3, { label: 'primary', url: '/cdn/asset' });
  });

  it('绝对外链源保留原 URL，全部远程源失败时回退到 fallbackFetch', async () => {
    const options = createOptions({
      sources: [
        { label: 'mirror', url: 'https://mirror.example.test/asset.bin' },
        { label: 'github', url: 'https://raw.example.test/asset.bin' },
      ],
      download: vi.fn().mockRejectedValue(new Error('offline')),
    });

    const response = await loadRangedAsset(options);

    expect(await response.text()).toBe('fallback');
    expect(options.download).toHaveBeenNthCalledWith(
      1,
      'https://mirror.example.test/asset.bin',
      3,
      options.request.signal,
      expect.any(Function),
    );
    expect(options.fallbackFetch).toHaveBeenCalledWith(options.request);
    expect(options.onFallback).toHaveBeenLastCalledWith(
      'asset.bin',
      'all remote sources failed, falling back to origin: offline',
    );
  });

  it('不依赖 Object.defineProperty 改写 Response 只读属性即可返回 Blob 响应', async () => {
    const req = request();
    const fallbackFetch = vi.fn(async () => new Response('fallback-prop'));
    const defineSpy = vi.spyOn(Object, 'defineProperty').mockImplementation(() => {
      throw new TypeError('cannot redefine');
    });
    try {
      const response = await assembleResponse(
        req,
        new Blob([new Uint8Array([1, 2, 3])]),
        fallbackFetch,
      );
      expect(response.status).toBe(200);
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
      expect(fallbackFetch).not.toHaveBeenCalled();
    } finally {
      defineSpy.mockRestore();
    }
  });

  it('fallbackFetch 返回 SPA text/html 或长度不匹配时拒绝并返回 502', async () => {
    const htmlFallback = createOptions({
      download: vi.fn().mockRejectedValue(new Error('offline')),
      fallbackFetch: vi.fn(
        async () =>
          new Response('<!doctype html><html></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          }),
      ),
    });
    const htmlRes = await loadRangedAsset(htmlFallback);
    expect(htmlRes.status).toBe(502);

    const wrongLenFallback = createOptions({
      download: vi.fn().mockRejectedValue(new Error('offline')),
      fallbackFetch: vi.fn(
        async () =>
          new Response('123456', {
            status: 200,
            headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': '6' },
          }),
      ),
    });
    const wrongLenRes = await loadRangedAsset(wrongLenFallback);
    expect(wrongLenRes.status).toBe(502);
  });

  it('fallbackFetch 携带非 identity 的 Content-Encoding 时跳过 Content-Length 不匹配拒绝', async () => {
    const gzipFallback = createOptions({
      download: vi.fn().mockRejectedValue(new Error('offline')),
      fallbackFetch: vi.fn(
        async () =>
          new Response('123456', {
            status: 200,
            headers: {
              'Content-Type': 'application/octet-stream',
              'Content-Encoding': 'gzip',
              'Content-Length': '6',
            },
          }),
      ),
    });
    const res = await loadRangedAsset(gzipFallback);
    expect(res.status).toBe(200);
  });

  it('fallbackFetch 携带 Content-Encoding: identity 且长度不匹配时仍返回 502', async () => {
    const identityFallback = createOptions({
      download: vi.fn().mockRejectedValue(new Error('offline')),
      fallbackFetch: vi.fn(
        async () =>
          new Response('123456', {
            status: 200,
            headers: {
              'Content-Type': 'application/octet-stream',
              'Content-Encoding': 'identity',
              'Content-Length': '6',
            },
          }),
      ),
    });
    const res = await loadRangedAsset(identityFallback);
    expect(res.status).toBe(502);
  });

  it('fallbackFetch 的 Content-Length 仅含空白字符时按缺失处理并放行', async () => {
    const wsLenFallback = createOptions({
      download: vi.fn().mockRejectedValue(new Error('offline')),
      fallbackFetch: vi.fn(
        async () =>
          new Response('abc', {
            status: 200,
            headers: {
              'Content-Type': 'application/octet-stream',
              'Content-Length': '   ',
            },
          }),
      ),
    });
    const res = await loadRangedAsset(wsLenFallback);
    expect(res.status).toBe(200);
  });
});

describe('assemblePartsResponse', () => {
  it('提前取消组装流时会取消活跃上游 reader 并释放锁', async () => {
    const cancel = vi.fn(async () => undefined);
    const releaseLock = vi.fn();
    const upstreamReader = {
      cancel,
      releaseLock,
    } as unknown as ReadableStreamDefaultReader<Uint8Array>;

    const response = await assemblePartsResponse(
      request(),
      [body(2), body(2)],
      4,
      undefined,
      upstreamReader,
    );
    const reader = response.body!.getReader();
    const first = await reader.read();
    expect(first.done).toBe(false);
    expect(first.value).toEqual(new Uint8Array([0, 1]));

    await reader.cancel('consumer stopped');

    expect(cancel).toHaveBeenCalledWith('consumer stopped');
    expect(releaseLock).toHaveBeenCalledTimes(1);
  });

  it('上游 reader 已关闭或 cancel 抛错时取消组装流仍正常完成并尝试释放锁', async () => {
    const cancel = vi.fn(async () => {
      throw new TypeError('stream already closed');
    });
    const releaseLock = vi.fn(() => {
      throw new TypeError('lock already released');
    });
    const upstreamReader = {
      cancel,
      releaseLock,
    } as unknown as ReadableStreamDefaultReader<Uint8Array>;

    const response = await assemblePartsResponse(
      request(),
      [body(3)],
      3,
      undefined,
      upstreamReader,
    );
    await expect(response.body!.cancel('done')).resolves.toBeUndefined();
    expect(cancel).toHaveBeenCalledWith('done');
    expect(releaseLock).toHaveBeenCalledTimes(1);
  });
});
