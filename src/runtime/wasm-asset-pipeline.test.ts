// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import {
  buildAssetCandidateUrls,
  compileFromRawCache,
  createAssetPipeline,
  createOptionalAssetWorkerPool,
  runAssetQueue,
  sha256Of,
  shareBytes,
  transferableBuffer,
  type ZstdDecoder,
} from './wasm-asset-pipeline';

describe('wasm-asset-pipeline', () => {
  it('buildAssetCandidateUrls includes ranged URL and deduplicates /cdn/ with hash', () => {
    const urls = buildAssetCandidateUrls({
      manifest: {
        cacheKey: 'k1',
        runtime: 'Lean 4',
        primary: { label: 'R2', baseUrl: '/cdn/' },
        fallback: { label: 'GH', baseUrl: 'https://gh.example/' },
      },
      asset: {
        name: 'lean.wasm.gz.bin',
        key: 'wasm-lean4/k1/lean.wasm.gz.bin',
        bytes: 100,
        sha256: 'abcdef0123456789'.repeat(4),
        contentType: 'application/octet-stream',
        ranged: true,
      },
      rangedUrl: (_m, a) => `/wasm-lean4/${a.name}?v=${a.sha256}`,
      cdnUrl: (m, a) => `/cdn/${a.key}?r=${m.cacheKey}&h=${a.sha256.slice(0, 12)}`,
    });

    expect(urls[0]).toBe(`/wasm-lean4/lean.wasm.gz.bin?v=${'abcdef0123456789'.repeat(4)}`);
    const cdnMatches = urls.filter((u) => u.startsWith('/cdn/wasm-lean4/k1/lean.wasm.gz.bin'));
    expect(cdnMatches).toEqual(['/cdn/wasm-lean4/k1/lean.wasm.gz.bin?r=k1&h=abcdef012345']);

    const prodUrls = buildAssetCandidateUrls({
      manifest: {
        cacheKey: 'k1',
        runtime: 'Lean 4',
        primary: { label: 'R2', baseUrl: '/cdn/' },
        fallback: { label: 'GH', baseUrl: 'https://gh.example/' },
      },
      asset: {
        name: 'lean.wasm.gz.bin',
        key: 'wasm-lean4/k1/lean.wasm.gz.bin',
        bytes: 100,
        sha256: 'abcdef0123456789'.repeat(4),
        contentType: 'application/octet-stream',
        ranged: true,
      },
      rangedUrl: (_m, a) => `/wasm-lean4/${a.name}?v=${a.sha256}`,
      cdnUrl: (m, a) => `/cdn/${a.key}?r=${m.cacheKey}&h=${a.sha256.slice(0, 12)}`,
      pageOrigin: 'https://criticalthinking.de5.net',
    });
    expect(prodUrls).toEqual([
      `/wasm-lean4/lean.wasm.gz.bin?v=${'abcdef0123456789'.repeat(4)}`,
      'https://assets.criticalthinking.de5.net/wasm-lean4/k1/lean.wasm.gz.bin',
      '/cdn/wasm-lean4/k1/lean.wasm.gz.bin?r=k1&h=abcdef012345',
    ]);
  });

  it('shareBytes returns a SharedArrayBuffer-backed copy', () => {
    const src = new Uint8Array([1, 2, 3, 4]);
    const shared = shareBytes(src);
    expect(shared.buffer).toBeInstanceOf(SharedArrayBuffer);
    expect(Array.from(shared)).toEqual([1, 2, 3, 4]);
    src[0] = 99;
    expect(shared[0]).toBe(1);
  });

  it('transferableBuffer reuses full buffer and slices subarrays', () => {
    const full = new Uint8Array([1, 2, 3, 4]);
    expect(transferableBuffer(full)).toBe(full.buffer);

    const view = full.subarray(1, 3);
    const sliced = transferableBuffer(view);
    expect(sliced).not.toBe(full.buffer);
    expect(Array.from(new Uint8Array(sliced))).toEqual([2, 3]);
  });

  it('compileFromRawCache rejects mismatched content-type or content-length', async () => {
    const badType = new Response(new Uint8Array([0, 97, 115, 109]), {
      headers: { 'Content-Type': 'text/plain', 'Content-Length': '4' },
    });
    expect(await compileFromRawCache(badType, 4)).toBeUndefined();

    const badLen = new Response(new Uint8Array([0, 97, 115, 109]), {
      headers: { 'Content-Type': 'application/wasm', 'Content-Length': '8' },
    });
    expect(await compileFromRawCache(badLen, 4)).toBeUndefined();
  });

  it('createOptionalAssetWorkerPool skips creation when createZstd is injected', () => {
    const pool = createOptionalAssetWorkerPool({
      createZstd: async () => ({ decode: (b) => b }),
    });
    expect(pool).toBeNull();
  });

  it('createOptionalAssetWorkerPool handles factory errors gracefully', () => {
    const pool = createOptionalAssetWorkerPool({
      createAssetLoaderPool: () => {
        throw new Error('worker blocked');
      },
    });
    expect(pool).toBeNull();
  });

  it('runAssetQueue processes all items with bounded concurrency', async () => {
    const seen: number[] = [];
    let inFlight = 0;
    let maxInFlight = 0;

    await runAssetQueue(
      [1, 2, 3, 4, 5, 6],
      async (item) => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        seen.push(item);
        inFlight -= 1;
      },
      2,
    );

    expect(seen.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(maxInFlight).toBeLessThanOrEqual(2);
  });

  it('runAssetQueue returns immediately for empty list', async () => {
    const fn = vi.fn(async () => {});
    await runAssetQueue([], fn, 4);
    expect(fn).not.toHaveBeenCalled();
  });

  it('createZstd rejection resets zstdPromise so a subsequent decode retries cleanly', async () => {
    const payload = new Uint8Array([10, 20, 30, 40]);
    const payloadHash = await sha256Of(payload);
    const createZstd = vi
      .fn<() => Promise<ZstdDecoder>>()
      .mockRejectedValueOnce(new Error('zstd wasm load failed'))
      .mockResolvedValueOnce({ decode: () => payload });

    const pipeline = createAssetPipeline({
      arch: 'wasm64',
      label: 'test',
      cache: null,
      opfsStore: null,
      fetchImpl: vi.fn(),
      createZstd,
      workerPool: null,
      sourceMode: null,
      candidateUrls: () => [],
      cacheUrl: (asset) => `/${asset.key}`,
      rawWasmCacheUrl: (sha) => `/raw/${sha}`,
    });

    const asset = {
      name: 'init.pack',
      key: 'init.pack',
      bytes: 2,
      sha256: '0'.repeat(64),
      encoding: 'zstd',
      uncompressedBytes: payload.byteLength,
      uncompressedSha256: payloadHash,
    };

    await expect(pipeline.decodeCompressed(asset, new Uint8Array([1, 2]))).rejects.toThrow(
      'zstd wasm load failed',
    );
    const decoded = await pipeline.decodeCompressed(asset, new Uint8Array([1, 2]));
    expect(Array.from(decoded)).toEqual([10, 20, 30, 40]);
    expect(createZstd).toHaveBeenCalledTimes(2);
  });

  it('late rejection from a pre-dispose createZstd does not clear a newer in-flight promise', async () => {
    const payload = new Uint8Array([5, 6, 7]);
    const payloadHash = await sha256Of(payload);
    let rejectFirst!: (reason?: unknown) => void;
    let resolveSecond!: (decoder: ZstdDecoder) => void;

    const createZstd = vi
      .fn<() => Promise<ZstdDecoder>>()
      .mockImplementationOnce(
        () =>
          new Promise<ZstdDecoder>((_resolve, reject) => {
            rejectFirst = reject;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<ZstdDecoder>((resolve) => {
            resolveSecond = resolve;
          }),
      );

    const pipeline = createAssetPipeline({
      arch: 'wasm64',
      label: 'test',
      cache: null,
      opfsStore: null,
      fetchImpl: vi.fn(),
      createZstd,
      workerPool: null,
      sourceMode: null,
      candidateUrls: () => [],
      cacheUrl: (asset) => `/${asset.key}`,
      rawWasmCacheUrl: (sha) => `/raw/${sha}`,
    });

    const asset = {
      name: 'std.pack',
      key: 'std.pack',
      bytes: 2,
      sha256: '1'.repeat(64),
      encoding: 'zstd',
      uncompressedBytes: payload.byteLength,
      uncompressedSha256: payloadHash,
    };

    const firstCall = pipeline.decodeCompressed(asset, new Uint8Array([1, 2]));
    pipeline.dispose();

    const secondCall = pipeline.decodeCompressed(asset, new Uint8Array([1, 2]));
    const thirdCall = pipeline.decodeCompressed(asset, new Uint8Array([1, 2]));

    rejectFirst(new Error('stale pre-dispose failure'));
    await expect(firstCall).rejects.toThrow('stale pre-dispose failure');

    // A fourth call before secondCall settles must still reuse the second in-flight promise.
    const fourthCall = pipeline.decodeCompressed(asset, new Uint8Array([1, 2]));
    expect(createZstd).toHaveBeenCalledTimes(2);

    resolveSecond({ decode: () => payload });
    const [d2, d3, d4] = await Promise.all([secondCall, thirdCall, fourthCall]);
    expect(Array.from(d2)).toEqual([5, 6, 7]);
    expect(Array.from(d3)).toEqual([5, 6, 7]);
    expect(Array.from(d4)).toEqual([5, 6, 7]);
    expect(createZstd).toHaveBeenCalledTimes(2);
  });

  it('processWasmAsset emits cache-hit before compile when raw wasm hits CacheStorage', async () => {
    const fakeModule = { fake: true } as unknown as WebAssembly.Module;
    const rawBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
    const compileSpy = vi.spyOn(WebAssembly, 'compile').mockResolvedValue(fakeModule);
    const streamSpy = vi.spyOn(WebAssembly, 'compileStreaming').mockResolvedValue(fakeModule);
    const stages: string[] = [];
    const cache = {
      match: vi.fn(
        async () =>
          new Response(rawBytes, {
            headers: {
              'Content-Type': 'application/wasm',
              'Content-Length': String(rawBytes.byteLength),
            },
          }),
      ),
      put: vi.fn(async () => {}),
      delete: vi.fn(async () => true),
    } as unknown as Cache;

    const pipeline = createAssetPipeline({
      arch: 'wasm64',
      label: 'wasm64',
      cache,
      opfsStore: null,
      fetchImpl: vi.fn(),
      workerPool: null,
      sourceMode: null,
      onStage: (stage) => stages.push(stage),
      candidateUrls: () => [],
      cacheUrl: (asset) => `/${asset.key}`,
      rawWasmCacheUrl: (sha) => `/raw/${sha}`,
    });

    const asset = {
      name: 'lean-lsp.wasm.zst',
      key: 'lean-lsp.wasm.zst',
      bytes: 2,
      sha256: '2'.repeat(64),
      encoding: 'zstd',
      uncompressedBytes: rawBytes.byteLength,
      uncompressedSha256: await sha256Of(rawBytes),
    };

    const mod = await pipeline.processWasmAsset(asset);
    expect(mod).toBe(fakeModule);
    expect(stages).toEqual(['cache-hit', 'compile']);

    streamSpy.mockRestore();
    compileSpy.mockRestore();
  });
});
