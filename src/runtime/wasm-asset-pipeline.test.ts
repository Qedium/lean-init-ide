// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import {
  buildAssetCandidateUrls,
  compileFromRawCache,
  createOptionalAssetWorkerPool,
  runAssetQueue,
  shareBytes,
  transferableBuffer,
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
});
