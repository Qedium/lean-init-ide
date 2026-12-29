// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import {
  createDownloadLimiter,
  DownloadIntegrityError,
  downloadRanges,
  downloadStream,
  DownloadStallError,
  isIntegrityError,
  isStallError,
  parseRetryAfter,
  probeRangeSupport,
  type DownloadOptions,
} from './sw-download';

const bytes = (length: number) => Uint8Array.from({ length }, (_, index) => index % 251);

const rangeOf = (init?: RequestInit): [number, number] => {
  const header = new Headers(init?.headers).get('Range') ?? '';
  const match = /^bytes=(\d+)-(\d+)$/.exec(header);
  if (!match) throw new Error(`unexpected Range header: ${header}`);
  return [Number(match[1]), Number(match[2])];
};

const partial = (body: Uint8Array, [start, end]: [number, number]) =>
  new Response(body.slice(start, end + 1), { status: 206 });

const hanging = (init?: RequestInit) =>
  new Promise<Response>((_, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
  });

const base = (overrides: Partial<DownloadOptions>): DownloadOptions => ({
  url: 'https://example.test/cdn/asset',
  total: 10,
  chunkBytes: 4,
  parallel: 2,
  timeoutMs: 30,
  retries: 1,
  minSplitBytes: 1,
  maxSplitDepth: 2,
  signal: new AbortController().signal,
  ...overrides,
});

describe('downloadRanges', () => {
  it('按顺序拼出全部分片并汇报进度', async () => {
    const body = bytes(10);
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) =>
      partial(body, rangeOf(init)),
    );
    const progress: number[] = [];

    const parts = await downloadRanges(
      base({ fetchImpl, onProgress: ({ loaded }) => progress.push(loaded) }),
    );

    expect(parts.map((part) => part.byteLength)).toEqual([4, 4, 2]);
    expect(new Uint8Array(parts.flatMap((part) => [...new Uint8Array(part)]))).toEqual(body);
    expect(progress.at(-1)).toBe(10);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('大分片下载途中就汇报进度，而不是等整片完成', async () => {
    const body = bytes(8);
    let tick = 0;
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const [start, end] = rangeOf(init);
      const slice = body.slice(start, end + 1);
      const stream = {
        getReader() {
          let step = 0;
          return {
            read: async () => {
              if (step === 0) {
                step += 1;
                return { done: false, value: slice.slice(0, 4) };
              }
              if (step === 1) {
                step += 1;
                return { done: false, value: slice.slice(4) };
              }
              return { done: true, value: undefined };
            },
          };
        },
      };
      return { status: 206, body: stream } as unknown as Response;
    });
    const progress: number[] = [];

    const parts = await downloadRanges(
      base({
        fetchImpl,
        total: 8,
        chunkBytes: 8,
        parallel: 1,
        timeoutMs: 10_000,
        now: () => (tick += 200),
        onProgress: ({ loaded }) => progress.push(loaded),
      }),
    );

    expect(new Uint8Array(parts[0]!)).toEqual(body);
    expect(progress).toContain(4);
    expect(progress.at(-1)).toBe(8);
  });

  it('单个分片瞬时失败后重试成功，不重下已完成的分片', async () => {
    const body = bytes(10);
    let failed = false;
    const calls: [number, number][] = [];
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const range = rangeOf(init);
      calls.push(range);
      if (range[0] === 4 && range[1] === 7 && !failed) {
        failed = true;
        return new Response('boom', { status: 503 });
      }
      return partial(body, range);
    });

    const parts = await downloadRanges(
      base({ fetchImpl, timeoutMs: 10_000, sleep: async () => undefined }),
    );

    expect(new Uint8Array(parts.flatMap((part) => [...new Uint8Array(part)]))).toEqual(body);
    expect(calls.filter(([start, end]) => start === 0 && end === 3)).toHaveLength(1);
    expect(calls.filter(([start, end]) => start === 8 && end === 9)).toHaveLength(1);
    expect(calls.filter(([start, end]) => start === 4 && end === 7).length).toBeGreaterThanOrEqual(
      1,
    );
  });

  it('分片超时后二分重试，已完成的字节不丢失', async () => {
    const body = bytes(8);
    const calls: [number, number][] = [];
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const range = rangeOf(init);
      calls.push(range);
      if (range[0] === 0 && range[1] === 7) return hanging(init);
      return partial(body, range);
    });

    const parts = await downloadRanges(
      base({ fetchImpl, total: 8, chunkBytes: 8, retries: 0, timeoutMs: 25 }),
    );

    expect(new Uint8Array(parts[0]!)).toEqual(body);
    expect(calls).toEqual([
      [0, 7],
      [0, 3],
      [4, 7],
    ]);
  });

  it('达到拆分深度仍失败时抛错', async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => hanging(init));

    await expect(
      downloadRanges(
        base({ fetchImpl, total: 8, chunkBytes: 8, retries: 0, timeoutMs: 20, maxSplitDepth: 0 }),
      ),
    ).rejects.toThrow();
  });

  it('外部取消会立刻终止下载', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = vi.fn();

    await expect(downloadRanges(base({ fetchImpl, signal: controller.signal }))).rejects.toThrow();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('并发不超过 parallel', async () => {
    const body = bytes(10);
    let inFlight = 0;
    let peak = 0;
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return partial(body, rangeOf(init));
    });

    await downloadRanges(base({ fetchImpl, parallel: 2, retries: 0 }));

    expect(peak).toBe(2);
  });

  it('分片二分重试与并发交错时进度单调不减', async () => {
    const body = bytes(16);
    const seen: number[] = [];
    let tick = 1000;
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const [start, end] = rangeOf(init);
      if (start === 0 && end === 7) {
        let step = 0;
        const cancel = vi.fn().mockResolvedValue(undefined);
        return {
          status: 206,
          body: {
            getReader: () => ({
              cancel,
              read: () => {
                if (step === 0) {
                  step += 1;
                  tick += 200;
                  return Promise.resolve({ done: false, value: body.slice(0, 3) });
                }
                return new Promise((_resolve, reject) => {
                  init?.signal?.addEventListener(
                    'abort',
                    () => reject(init.signal?.reason ?? new Error('aborted')),
                    { once: true },
                  );
                });
              },
            }),
          },
        } as unknown as Response;
      }
      const slice = body.slice(start, end + 1);
      const mid = Math.ceil(slice.length / 2);
      let step = 0;
      return {
        status: 206,
        body: {
          getReader: () => ({
            cancel: vi.fn().mockResolvedValue(undefined),
            read: async () => {
              tick += 200;
              if (step === 0) {
                step += 1;
                return { done: false, value: slice.slice(0, mid) };
              }
              if (step === 1) {
                step += 1;
                return { done: false, value: slice.slice(mid) };
              }
              return { done: true, value: undefined };
            },
          }),
        },
      } as unknown as Response;
    });

    const parts = await downloadRanges(
      base({
        fetchImpl,
        total: 16,
        chunkBytes: 8,
        parallel: 2,
        retries: 0,
        timeoutMs: 30,
        now: () => tick,
        onProgress: ({ loaded }) => seen.push(loaded),
      }),
    );

    expect(new Uint8Array(parts.flatMap((part) => [...new Uint8Array(part)]))).toEqual(body);
    expect(seen.length).toBeGreaterThan(2);
    for (let i = 1; i < seen.length; i += 1) {
      expect(seen[i]!).toBeGreaterThanOrEqual(seen[i - 1]!);
    }
    expect(seen.at(-1)).toBe(16);
  });

  it('流式读取超出预期字节时取消 reader 并抛错', async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    let step = 0;
    const fakeResponse = {
      status: 206,
      body: {
        getReader: () => ({
          read: vi.fn(async () => {
            if (step === 0) {
              step += 1;
              return { done: false, value: new Uint8Array([1, 2, 3, 4, 5]) };
            }
            return { done: true, value: undefined };
          }),
          cancel,
        }),
      },
    } as unknown as Response;

    await expect(
      downloadRanges(
        base({
          total: 4,
          chunkBytes: 4,
          retries: 0,
          maxSplitDepth: 0,
          fetchImpl: vi.fn(async () => fakeResponse),
        }),
      ),
    ).rejects.toThrow('returned more than 4 bytes');
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('响应体缺少流式 reader 时仍正常触发完成进度', async () => {
    const body = bytes(4);
    const seen: number[] = [];
    const fakeResponse = {
      status: 206,
      body: null,
      arrayBuffer: async () => body.slice().buffer,
    } as unknown as Response;

    const parts = await downloadRanges(
      base({
        total: 4,
        chunkBytes: 4,
        fetchImpl: vi.fn(async () => fakeResponse),
        onProgress: ({ loaded }) => seen.push(loaded),
      }),
    );

    expect(new Uint8Array(parts[0]!)).toEqual(body);
    expect(seen).toEqual([4]);
  });

  it('响应体缺少流式 reader 且字节数不符时抛错', async () => {
    const fakeResponse = {
      status: 206,
      body: null,
      arrayBuffer: async () => new Uint8Array([1, 2]).buffer,
    } as unknown as Response;

    await expect(
      downloadRanges(
        base({
          total: 4,
          chunkBytes: 4,
          retries: 0,
          maxSplitDepth: 0,
          fetchImpl: vi.fn(async () => fakeResponse),
        }),
      ),
    ).rejects.toThrow('returned 2 bytes');
  });

  it('429 按 Retry-After 退避重试，成功后不拆分放大请求', async () => {
    const body = bytes(8);
    const sleeps: number[] = [];
    let calls = 0;
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;
      if (calls === 1) {
        return new Response(null, { status: 429, headers: { 'Retry-After': '2' } });
      }
      return partial(body, rangeOf(init));
    });

    const parts = await downloadRanges(
      base({
        fetchImpl,
        total: 8,
        chunkBytes: 8,
        retries: 1,
        timeoutMs: 10_000,
        sleep: async (ms) => {
          sleeps.push(ms);
        },
      }),
    );

    expect(new Uint8Array(parts[0]!)).toEqual(body);
    expect(sleeps).toEqual([2000]);
    expect(calls).toBe(2);
  });

  it('429 重试耗尽后保留状态码并直接失败，不做二分拆分', async () => {
    const fetchImpl = vi.fn(
      async () => new Response(null, { status: 429, headers: { 'Retry-After': '0' } }),
    );

    await expect(
      downloadRanges(
        base({
          fetchImpl,
          total: 8,
          chunkBytes: 8,
          retries: 1,
          timeoutMs: 10_000,
          sleep: async () => undefined,
        }),
      ),
    ).rejects.toMatchObject({ status: 429, retryAfterMs: 0 });
    // 若触发二分拆分，请求数会从 2 放大到 2 + 2 + 4。
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('跨资产请求共享全局并发上限', async () => {
    const limiter = createDownloadLimiter(3);
    const body = bytes(12);
    let inFlight = 0;
    let peak = 0;
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return partial(body, rangeOf(init));
    });
    const options = base({
      fetchImpl,
      limiter,
      total: 12,
      chunkBytes: 4,
      parallel: 4,
      retries: 0,
    });

    await Promise.all([downloadRanges(options), downloadRanges(options)]);

    expect(peak).toBe(3);
  });

  it('无首字节进展触发 stallTimeoutMs 后立即抛 DownloadStallError 且不做二分拆分', async () => {
    const fetchImpl = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(init.signal?.reason ?? new Error('aborted'));
          });
        }),
    );

    const err = await downloadRanges(
      base({
        fetchImpl,
        total: 8,
        chunkBytes: 8,
        retries: 0,
        timeoutMs: 5_000,
        stallTimeoutMs: 25,
        minSplitBytes: 2,
        maxSplitDepth: 2,
      }),
    ).catch((e: unknown) => e);

    expect(isStallError(err)).toBe(true);
    expect(err).toBeInstanceOf(DownloadStallError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('配置 retries > 0 时触发 stallTimeoutMs 仍立即抛 DownloadStallError 且不重试', async () => {
    const fetchImpl = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(init.signal?.reason ?? new Error('aborted'));
          });
        }),
    );

    const err = await downloadRanges(
      base({
        fetchImpl,
        total: 8,
        chunkBytes: 8,
        retries: 2,
        timeoutMs: 5_000,
        stallTimeoutMs: 25,
        minSplitBytes: 2,
        maxSplitDepth: 2,
      }),
    ).catch((e: unknown) => e);

    expect(isStallError(err)).toBe(true);
    expect(err).toBeInstanceOf(DownloadStallError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('Content-Range 与请求区间不一致时取消响应体并抛错', async () => {
    const body = bytes(4);
    const cancel = vi.fn();
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const [start, end] = rangeOf(init);
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(body.slice(start, end + 1));
            controller.close();
          },
          cancel,
        }),
        { status: 206, headers: { 'Content-Range': 'bytes 0-3/999' } },
      );
    });

    await expect(
      downloadRanges(base({ fetchImpl, total: 4, chunkBytes: 4, retries: 0, maxSplitDepth: 0 })),
    ).rejects.toThrow(/mismatched Content-Range/);
    expect(cancel).toHaveBeenCalled();
  });

  it('强 ETag 中途变化时中止，弱 ETag 不参与固定', async () => {
    const body = bytes(8);
    const etags = ['"v1"', '"v2"'];
    let call = 0;
    const strongFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const [start, end] = rangeOf(init);
      const etag = etags[call] ?? '"v2"';
      call += 1;
      return new Response(body.slice(start, end + 1), {
        status: 206,
        headers: { ETag: etag, 'Content-Range': `bytes ${start}-${end}/8` },
      });
    });

    await expect(
      downloadRanges(
        base({
          fetchImpl: strongFetch,
          total: 8,
          chunkBytes: 4,
          parallel: 1,
          retries: 0,
          maxSplitDepth: 0,
        }),
      ),
    ).rejects.toThrow(/ETag changed mid-download/);

    const weakFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const [start, end] = rangeOf(init);
      return new Response(body.slice(start, end + 1), {
        status: 206,
        headers: { ETag: 'W/"weak"', 'Content-Range': `bytes ${start}-${end}/8` },
      });
    });
    const parts = await downloadRanges(
      base({ fetchImpl: weakFetch, total: 8, chunkBytes: 4, parallel: 1, retries: 0 }),
    );
    expect(new Uint8Array(parts.flatMap((part) => [...new Uint8Array(part)]))).toEqual(body);
  });

  it('时间预算耗尽时终止请求并直接上报失败', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 500 }));

    await expect(
      downloadRanges(
        base({
          fetchImpl,
          total: 4,
          chunkBytes: 4,
          retries: 0,
          timeoutMs: 0,
          minSplitBytes: 4,
          maxSplitDepth: 0,
        }),
      ),
    ).rejects.toThrow(/range 0-3 failed/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('退避等待超出剩余预算时立即失败，不把线程拖到超时', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 500 }));
    const sleep = vi.fn(async () => undefined);

    await expect(
      downloadRanges(
        base({
          fetchImpl,
          total: 4,
          chunkBytes: 4,
          retries: 2,
          timeoutMs: 100,
          sleep,
          maxSplitDepth: 0,
        }),
      ),
    ).rejects.toMatchObject({ status: 500 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('外部取消会终止在途请求并拒绝', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );

    const pending = downloadRanges(
      base({ fetchImpl, total: 8, chunkBytes: 8, retries: 2, signal: controller.signal }),
    );
    const assertion = expect(pending).rejects.toThrow('user cancelled');
    setTimeout(() => controller.abort(new Error('user cancelled')), 10);
    await assertion;
  });

  it('取消后剩余重试在下一轮循环顶部直接终止', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn(async () => new Response(null, { status: 500 }));

    await expect(
      downloadRanges(
        base({
          fetchImpl,
          total: 4,
          chunkBytes: 4,
          retries: 2,
          timeoutMs: 10_000,
          signal: controller.signal,
          sleep: async () => {
            controller.abort(new Error('user cancelled'));
          },
        }),
      ),
    ).rejects.toThrow('user cancelled');
  });

  it('同组兄弟分片取消后其余 worker 立即退出循环并停止新请求', async () => {
    const body = bytes(12);
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const [start, end] = rangeOf(init);
      if (start === 0) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return new Response(null, { status: 500 });
      }
      if (start === 4) {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return new Response(body.slice(start, end + 1), { status: 206 });
      }
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      });
    });

    await expect(
      downloadRanges(
        base({
          fetchImpl,
          total: 12,
          chunkBytes: 4,
          parallel: 2,
          retries: 0,
          timeoutMs: 5_000,
          maxSplitDepth: 0,
        }),
      ),
    ).rejects.toThrow();
    // 第三个分片从未发出，说明存活 worker 在组内取消后退出循环。
    expect(fetchImpl.mock.calls.some(([, init]) => rangeOf(init)[0] === 8)).toBe(false);
  });

  it.each([403, 404, 416])('永久性 HTTP %i 立即失败，不重试也不二分拆分', async (status) => {
    const fetchImpl = vi.fn(async () => new Response('nope', { status }));
    const sleep = vi.fn(async () => undefined);

    await expect(
      downloadRanges(
        base({
          fetchImpl,
          total: 8,
          chunkBytes: 8,
          retries: 3,
          minSplitBytes: 1,
          maxSplitDepth: 2,
          timeoutMs: 10_000,
          sleep,
        }),
      ),
    ).rejects.toMatchObject({ status });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('Content-Range 不匹配与强 ETag 变更抛出 DownloadIntegrityError 且不重试不二分', async () => {
    const body = bytes(8);
    const sleepRange = vi.fn(async () => undefined);
    const mismatchFetch = vi.fn(
      async () =>
        new Response(body, {
          status: 206,
          headers: { 'Content-Range': 'bytes 0-7/999' },
        }),
    );

    const mismatchErr = await downloadRanges(
      base({
        fetchImpl: mismatchFetch,
        total: 8,
        chunkBytes: 8,
        retries: 3,
        minSplitBytes: 1,
        maxSplitDepth: 2,
        timeoutMs: 10_000,
        sleep: sleepRange,
      }),
    ).catch((e: unknown) => e);

    expect(isIntegrityError(mismatchErr)).toBe(true);
    expect(mismatchErr).toBeInstanceOf(DownloadIntegrityError);
    expect(mismatchFetch).toHaveBeenCalledTimes(1);
    expect(sleepRange).not.toHaveBeenCalled();

    const sleepEtag = vi.fn(async () => undefined);
    let call = 0;
    const etagFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const [start, end] = rangeOf(init);
      const etag = call === 0 ? '"v1"' : '"v2"';
      call += 1;
      return new Response(body.slice(start, end + 1), {
        status: 206,
        headers: { ETag: etag, 'Content-Range': `bytes ${start}-${end}/8` },
      });
    });

    const etagErr = await downloadRanges(
      base({
        fetchImpl: etagFetch,
        total: 8,
        chunkBytes: 4,
        parallel: 1,
        retries: 3,
        minSplitBytes: 1,
        maxSplitDepth: 2,
        timeoutMs: 10_000,
        sleep: sleepEtag,
      }),
    ).catch((e: unknown) => e);

    expect(isIntegrityError(etagErr)).toBe(true);
    expect(etagErr).toBeInstanceOf(DownloadIntegrityError);
    expect(etagFetch).toHaveBeenCalledTimes(2);
    expect(sleepEtag).not.toHaveBeenCalled();
  });

  it('HTTP 408 仍按瞬时错误重试并成功', async () => {
    const body = bytes(8);
    const sleep = vi.fn(async () => undefined);
    let calls = 0;
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;
      if (calls === 1) return new Response(null, { status: 408 });
      return partial(body, rangeOf(init));
    });

    const parts = await downloadRanges(
      base({
        fetchImpl,
        total: 8,
        chunkBytes: 8,
        retries: 2,
        timeoutMs: 10_000,
        sleep,
      }),
    );

    expect(new Uint8Array(parts[0]!)).toEqual(body);
    expect(calls).toBe(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });
});

describe('parseRetryAfter', () => {
  it('解析秒数与 HTTP 日期，并限制最大值', () => {
    expect(parseRetryAfter('2', 0)).toBe(2000);
    expect(parseRetryAfter(new Date(5000).toUTCString(), 1000)).toBe(4000);
    expect(parseRetryAfter('999999', 0)).toBe(60_000);
    expect(parseRetryAfter(null, 0)).toBeNull();
    expect(parseRetryAfter('', 0)).toBeNull();
  });

  it('空白、非法日期与过去时间按不可用或 0 处理', () => {
    expect(parseRetryAfter('   ', 0)).toBeNull();
    expect(parseRetryAfter('not-a-date', 0)).toBeNull();
    expect(parseRetryAfter(new Date(0).toUTCString(), 10_000)).toBe(0);
  });
});

describe('downloadStream', () => {
  it('使用不带 Range 的简单 GET 流式读取并单调汇报进度', async () => {
    const body = bytes(10);
    let tick = 0;
    const progress: number[] = [];
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.headers).toBeUndefined();
      return {
        ok: true,
        status: 200,
        body: {
          getReader() {
            let step = 0;
            return {
              read: async () => {
                tick += 200;
                if (step === 0) {
                  step += 1;
                  return { done: false, value: body.slice(0, 4) };
                }
                if (step === 1) {
                  step += 1;
                  return { done: false, value: body.slice(4) };
                }
                return { done: true, value: undefined };
              },
              cancel: vi.fn(),
            };
          },
        },
      } as unknown as Response;
    });

    const parts = await downloadStream({
      url: 'https://modelscope.cn/datasets/example/lean4-assets/resolve/master/wasm-lean4/lean.mjs',
      total: 10,
      timeoutMs: 10_000,
      retries: 1,
      signal: new AbortController().signal,
      fetchImpl,
      now: () => tick,
      onProgress: ({ loaded }) => progress.push(loaded),
    });

    expect(new Uint8Array(parts[0]!)).toEqual(body);
    expect(progress).toEqual([4, 10]);
  });

  it('downloadStream 429 遵守 Retry-After 并重试成功', async () => {
    const body = bytes(4);
    const sleeps: number[] = [];
    let calls = 0;

    const parts = await downloadStream({
      url: 'https://modelscope.cn/asset',
      total: 4,
      timeoutMs: 10_000,
      retries: 1,
      signal: new AbortController().signal,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      fetchImpl: vi.fn(async () => {
        calls += 1;
        if (calls === 1) {
          return new Response(null, { status: 429, headers: { 'Retry-After': '1' } });
        }
        return new Response(body, { status: 200 });
      }),
    });

    expect(calls).toBe(2);
    expect(sleeps).toEqual([1000]);
    expect(new Uint8Array(parts[0]!)).toEqual(body);
  });

  it('瞬时 HTTP 异常后会重试，超限则取消流并抛错', async () => {
    const body = bytes(4);
    let calls = 0;
    const parts = await downloadStream({
      url: 'https://modelscope.cn/asset',
      total: 4,
      timeoutMs: 10_000,
      retries: 1,
      signal: new AbortController().signal,
      sleep: async () => undefined,
      fetchImpl: vi.fn(async () => {
        calls += 1;
        if (calls === 1) return new Response(null, { status: 502 });
        return new Response(body, { status: 200 });
      }),
    });
    expect(calls).toBe(2);
    expect(new Uint8Array(parts[0]!)).toEqual(body);

    const cancel = vi.fn().mockResolvedValue(undefined);
    await expect(
      downloadStream({
        url: 'https://modelscope.cn/bad',
        total: 4,
        timeoutMs: 10_000,
        retries: 0,
        signal: new AbortController().signal,
        fetchImpl: vi.fn(
          async () =>
            ({
              ok: true,
              status: 200,
              body: {
                getReader: () => ({
                  read: async () => ({ done: false, value: new Uint8Array([1, 2, 3, 4, 5]) }),
                  cancel,
                }),
              },
            }) as unknown as Response,
        ),
      }),
    ).rejects.toThrow('returned more than 4 bytes');
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('chunkBytes 非正整数或外部已取消时立即拒绝', async () => {
    const fetchImpl = vi.fn();
    await expect(downloadRanges(base({ fetchImpl, chunkBytes: 0 }))).rejects.toThrow(
      'chunkBytes must be a positive safe integer',
    );
    await expect(downloadRanges(base({ fetchImpl, chunkBytes: -4 }))).rejects.toThrow(
      'chunkBytes must be a positive safe integer',
    );

    const controller = new AbortController();
    controller.abort(new Error('cancelled early'));
    await expect(
      downloadStream({
        url: 'https://modelscope.cn/aborted',
        total: 4,
        timeoutMs: 10_000,
        retries: 0,
        signal: controller.signal,
        fetchImpl,
      }),
    ).rejects.toThrow();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('downloadStream 遇到提前截断的流或非流式大小不匹配时会抛错', async () => {
    await expect(
      downloadStream({
        url: 'https://modelscope.cn/short-stream',
        total: 5,
        timeoutMs: 10_000,
        retries: 0,
        signal: new AbortController().signal,
        fetchImpl: vi.fn(
          async () =>
            ({
              ok: true,
              status: 200,
              body: {
                getReader: () => {
                  let sent = false;
                  return {
                    read: async () => {
                      if (!sent) {
                        sent = true;
                        return { done: false, value: new Uint8Array([1, 2]) };
                      }
                      return { done: true, value: undefined };
                    },
                    cancel: vi.fn(),
                  };
                },
              },
            }) as unknown as Response,
        ),
      }),
    ).rejects.toThrow('returned 2 bytes');

    await expect(
      downloadStream({
        url: 'https://modelscope.cn/short-buffer',
        total: 5,
        timeoutMs: 10_000,
        retries: 0,
        signal: new AbortController().signal,
        fetchImpl: vi.fn(async () => new Response(new Uint8Array([1, 2]), { status: 200 })),
      }),
    ).rejects.toThrow('returned 2 bytes');
  });

  it('downloadStream 读流中途卡死时触发 stallTimeoutMs 立即中止，持续有字节则正常完成', async () => {
    // 1. 读流卡死：发出 1 字节后挂起，应在 stallTimeoutMs 内中止且不重跑重试。
    const stalledFetch = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) =>
        ({
          ok: true,
          status: 200,
          body: {
            getReader: () => {
              let sent = false;
              return {
                read: () => {
                  if (!sent) {
                    sent = true;
                    return Promise.resolve({ done: false, value: new Uint8Array([9]) });
                  }
                  return new Promise<ReadableStreamReadResult<Uint8Array>>((_resolve, reject) => {
                    init?.signal?.addEventListener('abort', () => {
                      reject(init.signal?.reason ?? new Error('aborted'));
                    });
                  });
                },
                cancel: vi.fn(async () => undefined),
              };
            },
          },
        }) as unknown as Response,
    );

    const err = await downloadStream({
      url: 'https://modelscope.cn/stalled',
      total: 4,
      timeoutMs: 5_000,
      stallTimeoutMs: 25,
      retries: 2,
      signal: new AbortController().signal,
      fetchImpl: stalledFetch,
    }).catch((e: unknown) => e);

    expect(isStallError(err)).toBe(true);
    expect(stalledFetch).toHaveBeenCalledTimes(1);

    // 2. 慢速但持续有新字节到达：每次读块都刷新看门狗，不应误判卡死。
    const steadyFetch = vi.fn(
      async () =>
        ({
          ok: true,
          status: 200,
          body: {
            getReader: () => {
              let idx = 0;
              return {
                read: async () => {
                  if (idx >= 3) return { done: true, value: undefined };
                  await new Promise((resolve) => setTimeout(resolve, 15));
                  idx += 1;
                  return { done: false, value: new Uint8Array([idx]) };
                },
                cancel: vi.fn(async () => undefined),
              };
            },
          },
        }) as unknown as Response,
    );

    const parts = await downloadStream({
      url: 'https://modelscope.cn/steady',
      total: 3,
      timeoutMs: 5_000,
      stallTimeoutMs: 40,
      retries: 0,
      signal: new AbortController().signal,
      fetchImpl: steadyFetch,
    });
    expect(new Uint8Array(parts[0]!)).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('整文件流式下载预算耗尽时立即终止请求', async () => {
    const fetchImpl = vi.fn();
    await expect(
      downloadStream({
        url: 'https://modelscope.cn/zero-budget',
        total: 4,
        timeoutMs: 0,
        retries: 2,
        signal: new AbortController().signal,
        fetchImpl,
      }),
    ).rejects.toThrow(/stream .* failed/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('整文件退避等待超出预算时立即失败', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 502 }));
    const sleep = vi.fn(async () => undefined);

    await expect(
      downloadStream({
        url: 'https://modelscope.cn/slow-budget',
        total: 4,
        timeoutMs: 100,
        retries: 2,
        signal: new AbortController().signal,
        fetchImpl,
        sleep,
      }),
    ).rejects.toMatchObject({ status: 502 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('退避期间被取消时在下一轮循环顶部终止', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn(async () => new Response(null, { status: 502 }));

    await expect(
      downloadStream({
        url: 'https://modelscope.cn/cancel-in-backoff',
        total: 4,
        timeoutMs: 10_000,
        retries: 2,
        signal: controller.signal,
        fetchImpl,
        sleep: async () => {
          controller.abort(new Error('user cancelled'));
        },
      }),
    ).rejects.toThrow('user cancelled');
  });

  it('请求在途被取消时透传取消原因', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn(async () => {
      controller.abort(new Error('user cancelled'));
      throw new DOMException('aborted', 'AbortError');
    });

    await expect(
      downloadStream({
        url: 'https://modelscope.cn/cancel-in-flight',
        total: 4,
        timeoutMs: 10_000,
        retries: 2,
        signal: controller.signal,
        fetchImpl,
      }),
    ).rejects.toThrow(/aborted/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('高频读块在 120ms 内合并汇报，仅保留最终进度', async () => {
    const body = bytes(3);
    const progress: number[] = [];
    const fetchImpl = vi.fn(
      async () =>
        ({
          ok: true,
          status: 200,
          body: {
            getReader: () => {
              let idx = 0;
              return {
                read: async () => {
                  if (idx >= 3) return { done: true, value: undefined };
                  const slice = body.slice(idx, idx + 1);
                  idx += 1;
                  return { done: false, value: slice };
                },
                cancel: vi.fn(async () => undefined),
              };
            },
          },
        }) as unknown as Response,
    );

    const parts = await downloadStream({
      url: 'https://modelscope.cn/throttled',
      total: 3,
      timeoutMs: 5_000,
      retries: 0,
      signal: new AbortController().signal,
      fetchImpl,
      now: () => 0,
      onProgress: ({ loaded }) => progress.push(loaded),
    });

    expect(new Uint8Array(parts[0]!)).toEqual(body);
    expect(progress).toEqual([3]);
  });

  it('downloadStream 遇到 404 立即失败且不重试，遇到 408 仍重试成功', async () => {
    const sleep404 = vi.fn(async () => undefined);
    const fetch404 = vi.fn(async () => new Response('missing', { status: 404 }));

    await expect(
      downloadStream({
        url: 'https://modelscope.cn/missing',
        total: 4,
        timeoutMs: 10_000,
        retries: 3,
        signal: new AbortController().signal,
        fetchImpl: fetch404,
        sleep: sleep404,
      }),
    ).rejects.toMatchObject({ status: 404 });
    expect(fetch404).toHaveBeenCalledTimes(1);
    expect(sleep404).not.toHaveBeenCalled();

    const body = bytes(4);
    const sleep408 = vi.fn(async () => undefined);
    let calls = 0;
    const fetch408 = vi.fn(async () => {
      calls += 1;
      if (calls === 1) return new Response(null, { status: 408 });
      return new Response(body, { status: 200 });
    });

    const parts = await downloadStream({
      url: 'https://modelscope.cn/timeout-once',
      total: 4,
      timeoutMs: 10_000,
      retries: 2,
      signal: new AbortController().signal,
      fetchImpl: fetch408,
      sleep: sleep408,
    });
    expect(new Uint8Array(parts[0]!)).toEqual(body);
    expect(calls).toBe(2);
    expect(sleep408).toHaveBeenCalledTimes(1);
  });
});

describe('createDownloadLimiter', () => {
  it('拒绝非正整数上限', () => {
    expect(() => createDownloadLimiter(0)).toThrow(/positive safe integer/);
    expect(() => createDownloadLimiter(1.5)).toThrow(/positive safe integer/);
    expect(() => createDownloadLimiter(Number.NaN)).toThrow(/positive safe integer/);
  });

  it('重复释放不会放大并发额度', async () => {
    const limiter = createDownloadLimiter(1);
    const release = await limiter.acquire(new AbortController().signal);
    release();
    release();
    const again = await limiter.acquire(new AbortController().signal);
    again();
  });

  it('已取消的信号立即拒绝，排队中的等待者被取消同样拒绝', async () => {
    const limiter = createDownloadLimiter(1);
    const aborted = new AbortController();
    aborted.abort(new Error('already cancelled'));
    await expect(limiter.acquire(aborted.signal)).rejects.toThrow('already cancelled');

    const held = await limiter.acquire(new AbortController().signal);
    const queued = new AbortController();
    const waiting = limiter.acquire(queued.signal);
    queued.abort(new Error('queued cancelled'));
    await expect(waiting).rejects.toThrow('queued cancelled');
    held();
  });

  it('释放时跳过队列中已取消但未收到 abort 事件的等待者', async () => {
    const limiter = createDownloadLimiter(1);
    const release = await limiter.acquire(new AbortController().signal);
    const fake = {
      aborted: false,
      reason: undefined as unknown,
      listeners: [] as Array<() => void>,
      addEventListener(_type: string, listener: () => void) {
        fake.listeners.push(listener);
      },
      removeEventListener() {},
    };
    const waiting = limiter.acquire(fake as unknown as AbortSignal);

    // 模拟宿主丢弃 abort 事件：信号已取消，但监听器从未被调用。
    fake.aborted = true;
    fake.reason = new Error('lost abort');
    release();

    await expect(waiting).rejects.toThrow('lost abort');
  });
});

describe('probeRangeSupport', () => {
  it('只有 206 + Content-Range 才判定跨源支持分片，并取消探测响应体', async () => {
    const cancel = vi.fn();
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void input;
      void init;
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new Uint8Array([0]));
            controller.close();
          },
          cancel,
        }),
        { status: 206, headers: { 'Content-Range': 'bytes 0-0/10' } },
      );
    });

    await expect(
      probeRangeSupport('https://modelscope.cn/demo.bin', {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).resolves.toBe(true);
    expect(new Headers(fetchImpl.mock.calls[0]![1]?.headers).get('Range')).toBe('bytes=0-0');
    expect(cancel).toHaveBeenCalled();
  });

  it('200 全量响应、网络异常或 CORS 失败都退回单流下载', async () => {
    await expect(
      probeRangeSupport('https://mirror.test/a.bin', {
        fetchImpl: vi.fn(
          async () => new Response(new Uint8Array([1]), { status: 200 }),
        ) as unknown as typeof fetch,
      }),
    ).resolves.toBe(false);
    await expect(
      probeRangeSupport('https://mirror.test/a.bin', {
        fetchImpl: vi.fn(async () => {
          throw new TypeError('Failed to fetch');
        }) as unknown as typeof fetch,
      }),
    ).resolves.toBe(false);
  });

  it('206 但缺少 Content-Range 视为不支持', async () => {
    await expect(
      probeRangeSupport('https://mirror.test/a.bin', {
        fetchImpl: vi.fn(
          async () => new Response(new Uint8Array([1]), { status: 206 }),
        ) as unknown as typeof fetch,
      }),
    ).resolves.toBe(false);
  });

  it('带调用方 signal 时合并超时信号，取消后静默返回 false', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );

    const probe = probeRangeSupport('https://mirror.test/a.bin', {
      signal: controller.signal,
      timeoutMs: 5_000,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    controller.abort(new Error('cancelled'));
    await expect(probe).resolves.toBe(false);
  });

  it('探测超时后按不支持处理', async () => {
    await expect(
      probeRangeSupport('https://mirror.test/a.bin', {
        timeoutMs: 5,
        fetchImpl: vi.fn(
          async (_input: RequestInfo | URL, init?: RequestInit) =>
            new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
            }),
        ) as unknown as typeof fetch,
      }),
    ).resolves.toBe(false);
  });

  it('无 ReadableStream body 时，arrayBuffer 长度不匹配或读取失败也会触发进度清理回调', async () => {
    const progressEvents: Array<{ loaded: number; total: number }> = [];
    const mismatchFetch = vi.fn(async () => {
      return {
        ok: true,
        status: 206,
        headers: new Headers({ 'Content-Range': 'bytes 0-3/4' }),
        body: null,
        arrayBuffer: async () => new Uint8Array([1, 2]).buffer,
      } as unknown as Response;
    });
    await expect(
      downloadRanges(
        base({
          fetchImpl: mismatchFetch,
          total: 4,
          chunkBytes: 4,
          retries: 0,
          maxSplitDepth: 0,
          onProgress: (event) => progressEvents.push(event),
        }),
      ),
    ).rejects.toThrow(/returned 2 bytes/);
    expect(progressEvents.length).toBeGreaterThanOrEqual(1);
    expect(progressEvents.at(-1)).toEqual({ loaded: 0, total: 4 });

    const rejectEvents: Array<{ loaded: number; total: number }> = [];
    const rejectFetch = vi.fn(async () => {
      return {
        ok: true,
        status: 206,
        headers: new Headers({ 'Content-Range': 'bytes 0-3/4' }),
        body: null,
        arrayBuffer: async () => {
          throw new Error('arrayBuffer stream broken');
        },
      } as unknown as Response;
    });
    await expect(
      downloadRanges(
        base({
          fetchImpl: rejectFetch,
          total: 4,
          chunkBytes: 4,
          retries: 0,
          maxSplitDepth: 0,
          onProgress: (event) => rejectEvents.push(event),
        }),
      ),
    ).rejects.toThrow('arrayBuffer stream broken');
    expect(rejectEvents.length).toBeGreaterThanOrEqual(1);
    expect(rejectEvents.at(-1)).toEqual({ loaded: 0, total: 4 });
  });

  it('拆分 TTFB 与流卡死超时：慢首字节按 ttfbTimeoutMs 触发，首字节后按 stallTimeoutMs 监控', async () => {
    vi.useFakeTimers();
    try {
      const slowTtfbFetch = vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
          }),
      );
      const ttfbPromise = downloadRanges(
        base({
          fetchImpl: slowTtfbFetch as unknown as typeof fetch,
          total: 4,
          chunkBytes: 4,
          retries: 0,
          maxSplitDepth: 0,
          timeoutMs: 30_000,
          ttfbTimeoutMs: 500,
          stallTimeoutMs: 5_000,
        }),
      );
      const caughtTtfb = ttfbPromise.catch((err: unknown) => err);
      await vi.advanceTimersByTimeAsync(600);
      const ttfbErr = await caughtTtfb;
      expect(ttfbErr).toBeInstanceOf(Error);
      expect((ttfbErr as Error).message).toMatch(/stalled for 500ms/);

      // 首字节及时返回但读流卡死超过 stallTimeoutMs 时，应按 stallTimeoutMs 中止
      const streamStallFetch = vi.fn(
        async (_input: RequestInfo | URL, init?: RequestInit) =>
          ({
            ok: true,
            status: 206,
            headers: new Headers({ 'Content-Range': 'bytes 0-3/4' }),
            body: {
              getReader: () => ({
                read: () =>
                  new Promise<ReadableStreamReadResult<Uint8Array>>((_resolve, reject) => {
                    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
                  }),
                cancel: vi.fn().mockResolvedValue(undefined),
              }),
            },
          }) as unknown as Response,
      );
      const streamPromise = downloadRanges(
        base({
          fetchImpl: streamStallFetch as unknown as typeof fetch,
          total: 4,
          chunkBytes: 4,
          retries: 0,
          maxSplitDepth: 0,
          timeoutMs: 30_000,
          ttfbTimeoutMs: 500,
          stallTimeoutMs: 1_200,
        }),
      );
      const caughtStream = streamPromise.catch((err: unknown) => err);
      await vi.advanceTimersByTimeAsync(600);
      expect(streamStallFetch).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(700);
      const streamErr = await caughtStream;
      expect(streamErr).toBeInstanceOf(Error);
      expect((streamErr as Error).message).toMatch(/stalled for 1200ms/);
    } finally {
      vi.useRealTimers();
    }
  });
});
