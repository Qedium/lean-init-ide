// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WASM64_GLUE,
  WASM64_INDEX,
  WASM64_WASM,
  loadWasm64Runtime,
  wasm64AssetUrl,
  wasm64CandidateUrls,
  wasm64CdnUrl,
  type Wasm64Manifest,
} from './lean-wasm64-runtime';
import type { OpfsStorageLike } from './opfs-pack-store';

const sha256Hex = async (bytes: Uint8Array): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((v) => v.toString(16).padStart(2, '0')).join('');
};

describe('loadWasm64Runtime', () => {
  const fakeModule = { fake: true } as unknown as WebAssembly.Module;

  beforeEach(() => {
    vi.spyOn(WebAssembly, 'compile').mockResolvedValue(fakeModule);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:https://example.test/glue-64');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('清单为空时明确拒绝，不伪造成功', async () => {
    await expect(
      loadWasm64Runtime({
        manifest: { cacheKey: 'empty', leanVersion: '4.36.0-rc2', runtime: 'test', assets: [] },
      }),
    ).rejects.toThrow(/尚未发布/);
  });

  it('校验交付与解压字节，支持 /wasm-lean4-64/ 在 SW 未接管时回退 /cdn/', async () => {
    const glueBytes = new TextEncoder().encode('export default () => ({});');
    const wasmRaw = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
    const wasmZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 1]);
    const indexBytes = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const packRaw = new Uint8Array([10, 20, 30]);
    const packZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 2]);

    const manifest: Wasm64Manifest = {
      cacheKey: 'w64-test',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      assets: [
        {
          name: WASM64_GLUE,
          key: `wasm-lean4/4.36.0-rc2-wasm64/${WASM64_GLUE}`,
          bytes: glueBytes.byteLength,
          sha256: await sha256Hex(glueBytes),
        },
        {
          name: WASM64_WASM,
          key: `wasm-lean4/4.36.0-rc2-wasm64/${WASM64_WASM}`,
          bytes: wasmZst.byteLength,
          sha256: await sha256Hex(wasmZst),
          ranged: true,
          encoding: 'zstd',
          uncompressedBytes: wasmRaw.byteLength,
          uncompressedSha256: await sha256Hex(wasmRaw),
        },
        {
          name: WASM64_INDEX,
          key: `wasm-lean4/4.36.0-rc2-wasm64/${WASM64_INDEX}`,
          bytes: indexBytes.byteLength,
          sha256: await sha256Hex(indexBytes),
        },
        {
          name: 'lean-init-64-00.pack.zst.bin',
          key: 'wasm-lean4/4.36.0-rc2-wasm64/lean-init-64-00.pack.zst.bin',
          bytes: packZst.byteLength,
          sha256: await sha256Hex(packZst),
          ranged: true,
          encoding: 'zstd',
          uncompressedBytes: packRaw.byteLength,
          uncompressedSha256: await sha256Hex(packRaw),
        },
      ],
    };

    const requests: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      requests.push(url);
      // 模拟 SW 未接管：/wasm-lean4-64/ 返回 SPA HTML，触发回退 /cdn/。
      if (url.startsWith('/wasm-lean4-64/')) {
        return new Response('<html></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        });
      }
      if (url.includes(WASM64_GLUE)) return new Response(glueBytes, { status: 200 });
      if (url.includes(WASM64_WASM)) return new Response(wasmZst, { status: 200 });
      if (url.includes(WASM64_INDEX)) return new Response(indexBytes, { status: 200 });
      if (url.includes('lean-init-64-00.pack.zst.bin'))
        return new Response(packZst, { status: 200 });
      return new Response('not found', { status: 404 });
    };

    const stages: string[] = [];
    const runtime = await loadWasm64Runtime({
      manifest,
      fetchImpl,
      createZstd: async () => ({
        decode: (bytes) => (bytes[4] === 1 ? wasmRaw : packRaw),
      }),
      onStage: (stage) => stages.push(stage),
    });

    expect(runtime.glueUrl).toBe('blob:https://example.test/glue-64');
    expect(runtime.wasmModule).toBe(fakeModule);
    expect(runtime.library[WASM64_INDEX]).toEqual(indexBytes);
    expect(runtime.library['lean-init-64-00.pack']).toEqual(packRaw);
    expect(runtime.library['lean-init-64-00.pack']?.buffer).toBeInstanceOf(SharedArrayBuffer);
    expect(stages).toContain('compile');
    expect(requests.some((url) => url.startsWith('/wasm-lean4-64/'))).toBe(true);
    expect(
      requests.some((url) => url.startsWith('/cdn/wasm-lean4/4.36.0-rc2-wasm64/lean-lsp.wasm.zst')),
    ).toBe(true);

    runtime.dispose();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:https://example.test/glue-64');
  });

  it('SHA-256 不匹配时抛错拒绝加载', async () => {
    const glueBytes = new TextEncoder().encode('glue');
    const manifest: Wasm64Manifest = {
      cacheKey: 'bad',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      assets: [
        {
          name: WASM64_GLUE,
          key: `wasm-lean4/4.36.0-rc2-wasm64/${WASM64_GLUE}`,
          bytes: glueBytes.byteLength,
          sha256: '0'.repeat(64),
        },
      ],
    };
    await expect(
      loadWasm64Runtime({
        manifest,
        fetchImpl: async () => new Response(glueBytes, { status: 200 }),
      }),
    ).rejects.toThrow(/SHA-256/);
  });

  it('URL 构造把大文件路由到 /wasm-lean4-64/，小文件直接走 /cdn/', () => {
    const manifest: Wasm64Manifest = {
      cacheKey: 'ck1',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      assets: [],
    };
    expect(
      wasm64AssetUrl(manifest, {
        name: WASM64_WASM,
        key: 'wasm-lean4/4.36.0-rc2-wasm64/lean-lsp.wasm.zst',
        bytes: 10,
        sha256: 'ab'.repeat(32),
        ranged: true,
      }),
    ).toBe(`/wasm-lean4-64/${WASM64_WASM}?v=${'ab'.repeat(32)}`);
    expect(
      wasm64CdnUrl(manifest, {
        name: WASM64_GLUE,
        key: 'wasm-lean4/4.36.0-rc2-wasm64/lean-lsp-adapted.mjs',
        bytes: 10,
        sha256: 'cd'.repeat(32),
      }),
    ).toBe('/cdn/wasm-lean4/4.36.0-rc2-wasm64/lean-lsp-adapted.mjs?r=ck1&h=cdcdcdcdcdcd');
  });

  const cacheManifest = async () => {
    const glueBytes = new TextEncoder().encode('export default () => ({});');
    const wasmBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
    const indexBytes = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const prefix = 'wasm-lean4/4.36.0-rc2-wasm64';
    const manifest: Wasm64Manifest = {
      cacheKey: 'cache-test',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      assets: [
        {
          name: WASM64_GLUE,
          key: `${prefix}/${WASM64_GLUE}`,
          bytes: glueBytes.byteLength,
          sha256: await sha256Hex(glueBytes),
        },
        {
          name: WASM64_WASM,
          key: `${prefix}/${WASM64_WASM}`,
          bytes: wasmBytes.byteLength,
          sha256: await sha256Hex(wasmBytes),
        },
        {
          name: WASM64_INDEX,
          key: `${prefix}/${WASM64_INDEX}`,
          bytes: indexBytes.byteLength,
          sha256: await sha256Hex(indexBytes),
        },
      ],
    };
    const asset = (name: string) => manifest.assets.find((candidate) => candidate.name === name)!;
    return { manifest, glueBytes, wasmBytes, indexBytes, asset };
  };

  const createFakeCache = () => {
    const entries = new Map<string, Uint8Array>();
    return {
      entries,
      match: vi.fn(async (key: string) => {
        const bytes = entries.get(key);
        return bytes ? new Response(bytes as unknown as BodyInit) : undefined;
      }),
      put: vi.fn(async (key: string, response: Response) => {
        entries.set(key, new Uint8Array(await response.arrayBuffer()));
      }),
      delete: vi.fn(async (key: string) => entries.delete(key)),
    };
  };

  it('运行时缓存命中时不再发网络请求', async () => {
    const { manifest, glueBytes, wasmBytes, indexBytes, asset } = await cacheManifest();
    const cache = createFakeCache();
    cache.entries.set(wasm64CdnUrl(manifest, asset(WASM64_GLUE)), glueBytes);
    cache.entries.set(wasm64CdnUrl(manifest, asset(WASM64_WASM)), wasmBytes);
    cache.entries.set(wasm64CdnUrl(manifest, asset(WASM64_INDEX)), indexBytes);
    vi.stubGlobal('caches', { open: async () => cache });
    const fetchImpl = vi.fn(async () => {
      throw new Error('network should not be used');
    });

    const runtime = await loadWasm64Runtime({
      manifest,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(runtime.library[WASM64_INDEX]).toEqual(indexBytes);
  });

  it('缓存字节损坏时删除该条目并重新下载', async () => {
    const { manifest, glueBytes, wasmBytes, indexBytes, asset } = await cacheManifest();
    const cache = createFakeCache();
    const glueKey = wasm64CdnUrl(manifest, asset(WASM64_GLUE));
    cache.entries.set(glueKey, new Uint8Array([0, 0]));
    cache.entries.set(wasm64CdnUrl(manifest, asset(WASM64_WASM)), wasmBytes);
    cache.entries.set(wasm64CdnUrl(manifest, asset(WASM64_INDEX)), indexBytes);
    vi.stubGlobal('caches', { open: async () => cache });
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes(WASM64_GLUE)) return new Response(glueBytes, { status: 200 });
      return new Response('missing', { status: 404 });
    });

    const runtime = await loadWasm64Runtime({
      manifest,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(cache.delete).toHaveBeenCalledWith(glueKey);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(runtime.library[WASM64_INDEX]).toEqual(indexBytes);
  });

  it('单个源超过下载预算时中止，并把超时写进失败汇总', async () => {
    vi.useFakeTimers();
    try {
      const glue = new TextEncoder().encode('glue');
      const manifest: Wasm64Manifest = {
        cacheKey: 'timeout',
        leanVersion: '4.36.0-rc2',
        runtime: 'test',
        assets: [
          {
            name: WASM64_GLUE,
            key: `wasm-lean4/4.36.0-rc2-wasm64/${WASM64_GLUE}`,
            bytes: glue.byteLength,
            sha256: await sha256Hex(glue),
          },
        ],
      };
      const fetchImpl = ((_input: unknown, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        })) as typeof fetch;

      const loading = loadWasm64Runtime({ manifest, fetchImpl, assetTimeoutMs: 100 });
      const rejection = loading.catch((error: Error) => error);

      await vi.advanceTimersByTimeAsync(100);

      const error = (await rejection) as Error;
      expect(error.message).toContain('timeout after 100ms');
      expect(error.message).toContain('/cdn/');
    } finally {
      vi.useRealTimers();
    }
  });

  const zstdManifest = async (options: {
    uncompressedBytes?: number;
    uncompressedSha256?: string;
  }) => {
    const glueBytes = new TextEncoder().encode('export default () => ({});');
    const wasmZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 1]);
    const indexBytes = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const prefix = 'wasm-lean4/4.36.0-rc2-wasm64';
    const manifest: Wasm64Manifest = {
      cacheKey: 'zstd-test',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      assets: [
        {
          name: WASM64_GLUE,
          key: `${prefix}/${WASM64_GLUE}`,
          bytes: glueBytes.byteLength,
          sha256: await sha256Hex(glueBytes),
        },
        {
          name: WASM64_WASM,
          key: `${prefix}/${WASM64_WASM}`,
          bytes: wasmZst.byteLength,
          sha256: await sha256Hex(wasmZst),
          encoding: 'zstd',
          ...(options.uncompressedBytes !== undefined
            ? { uncompressedBytes: options.uncompressedBytes }
            : {}),
          ...(options.uncompressedSha256 !== undefined
            ? { uncompressedSha256: options.uncompressedSha256 }
            : {}),
        },
        {
          name: WASM64_INDEX,
          key: `${prefix}/${WASM64_INDEX}`,
          bytes: indexBytes.byteLength,
          sha256: await sha256Hex(indexBytes),
        },
      ],
    };
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes(WASM64_GLUE)) return new Response(glueBytes, { status: 200 });
      if (url.includes(WASM64_WASM)) return new Response(wasmZst, { status: 200 });
      return new Response(indexBytes, { status: 200 });
    }) as typeof fetch;
    return { manifest, fetchImpl };
  };

  it('zstd 资产缺少解压回执时拒绝加载', async () => {
    const { manifest, fetchImpl } = await zstdManifest({});

    await expect(loadWasm64Runtime({ manifest, fetchImpl })).rejects.toThrow(/缺少解压回执/);
  });

  it('解压后字节数与哈希不匹配时拒绝加载', async () => {
    const decoded = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
    const { manifest, fetchImpl } = await zstdManifest({
      uncompressedBytes: decoded.byteLength,
      uncompressedSha256: '0'.repeat(64),
    });

    await expect(
      loadWasm64Runtime({
        manifest,
        fetchImpl,
        createZstd: async () => ({ decode: () => decoded }),
      }),
    ).rejects.toThrow(/解压后校验失败/);
  });

  it('并发上限限制同时在途的资产请求', async () => {
    const glueBytes = new TextEncoder().encode('export default () => ({});');
    const wasmBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
    const indexBytes = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const extraBytes = new TextEncoder().encode('extra');
    const prefix = 'wasm-lean4/4.36.0-rc2-wasm64';
    const asset = async (name: string, bytes: Uint8Array) => ({
      name,
      key: `${prefix}/${name}`,
      bytes: bytes.byteLength,
      sha256: await sha256Hex(bytes),
    });
    const manifest: Wasm64Manifest = {
      cacheKey: 'concurrency-test',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      assets: [
        await asset(WASM64_GLUE, glueBytes),
        await asset(WASM64_WASM, wasmBytes),
        await asset(WASM64_INDEX, indexBytes),
        await asset('extra.mjs', extraBytes),
      ],
    };
    let active = 0;
    let maxActive = 0;
    const fetchImpl = (async (input: RequestInfo | URL) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      const url = String(input);
      if (url.includes(WASM64_GLUE)) return new Response(glueBytes, { status: 200 });
      if (url.includes(WASM64_WASM)) return new Response(wasmBytes, { status: 200 });
      if (url.includes(WASM64_INDEX)) return new Response(indexBytes, { status: 200 });
      return new Response(extraBytes, { status: 200 });
    }) as typeof fetch;

    await loadWasm64Runtime({ manifest, fetchImpl, concurrency: 2 });

    expect(maxActive).toBe(2);
  });

  it('清单缺少 wasm 模块时明确报错', async () => {
    const glueBytes = new TextEncoder().encode('export default () => ({});');
    const indexBytes = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const prefix = 'wasm-lean4/4.36.0-rc2-wasm64';
    const manifest: Wasm64Manifest = {
      cacheKey: 'missing-wasm',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      assets: [
        {
          name: WASM64_GLUE,
          key: `${prefix}/${WASM64_GLUE}`,
          bytes: glueBytes.byteLength,
          sha256: await sha256Hex(glueBytes),
        },
        {
          name: WASM64_INDEX,
          key: `${prefix}/${WASM64_INDEX}`,
          bytes: indexBytes.byteLength,
          sha256: await sha256Hex(indexBytes),
        },
      ],
    };
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes(WASM64_GLUE)) return new Response(glueBytes, { status: 200 });
      return new Response(indexBytes, { status: 200 });
    }) as typeof fetch;

    await expect(loadWasm64Runtime({ manifest, fetchImpl })).rejects.toThrow(
      /lean-lsp\.wasm\.zst 缺失/,
    );
  });

  it('国内/海外源排序复用 mirror 与 /cdn/，且绝不在浏览器侧请求 GitHub Release', () => {
    const manifest: Wasm64Manifest = {
      cacheKey: 'ck2',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      primary: { label: 'Pages Functions (R2)', baseUrl: '/cdn/' },
      fallback: {
        label: 'GitHub release',
        baseUrl:
          'https://github.com/Qedium/lean-init-ide/releases/download/runtime-v4.36.0-rc2-wasm64/',
      },
      mirror: {
        label: '魔搭镜像（国内）',
        baseUrl: 'https://modelscope.cn/datasets/HQZMSu/lean4-assets/resolve/master/',
        prefix: 'wasm-lean4/4.36.0-rc2-wasm64',
      },
      assets: [],
    };
    const glue = {
      name: WASM64_GLUE,
      key: 'wasm-lean4/4.36.0-rc2-wasm64/lean-lsp-adapted.mjs',
      source: 'lean-lsp-adapted.mjs',
      bytes: 10,
      sha256: 'cd'.repeat(32),
    };
    const domesticUrls = wasm64CandidateUrls(manifest, glue, true);
    expect(domesticUrls).toEqual([
      'https://modelscope.cn/datasets/HQZMSu/lean4-assets/resolve/master/wasm-lean4/4.36.0-rc2-wasm64/lean-lsp-adapted.mjs',
      '/cdn/wasm-lean4/4.36.0-rc2-wasm64/lean-lsp-adapted.mjs?r=ck2&h=cdcdcdcdcdcd',
    ]);
    const overseasUrls = wasm64CandidateUrls(manifest, glue, false);
    expect(overseasUrls).toEqual([
      '/cdn/wasm-lean4/4.36.0-rc2-wasm64/lean-lsp-adapted.mjs?r=ck2&h=cdcdcdcdcdcd',
      'https://modelscope.cn/datasets/HQZMSu/lean4-assets/resolve/master/wasm-lean4/4.36.0-rc2-wasm64/lean-lsp-adapted.mjs',
    ]);
  });

  it('HTTP 非 2xx 或字节长度不符时把具体原因写入失败汇总', async () => {
    const glue = new TextEncoder().encode('glue-bytes');
    const manifest: Wasm64Manifest = {
      cacheKey: 'bad-http-len',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      mirror: {
        label: '魔搭镜像',
        baseUrl: 'https://modelscope.cn/datasets/test/resolve/master/',
        prefix: 'wasm-lean4/4.36.0-rc2-wasm64',
      },
      assets: [
        {
          name: WASM64_GLUE,
          key: `wasm-lean4/4.36.0-rc2-wasm64/${WASM64_GLUE}`,
          bytes: glue.byteLength,
          sha256: await sha256Hex(glue),
        },
      ],
    };
    let call = 0;
    const fetchImpl = (async () => {
      call += 1;
      if (call === 1) return new Response('unavailable', { status: 503 });
      return new Response(new Uint8Array([1, 2]), { status: 200 });
    }) as typeof fetch;

    const err = await loadWasm64Runtime({ manifest, fetchImpl }).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toContain('HTTP 503');
    expect((err as Error).message).toContain('length 2 !=');
  });
  it('按 id 展开扩展依赖，把扩展索引与分片一起挂载', async () => {
    const glue = new TextEncoder().encode('export default () => ({});');
    const wasm = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
    const baseIndex = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const stdIndex = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const mathlibIndex = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const basePack = new Uint8Array([1]);
    const stdPack = new Uint8Array([2, 3]);
    const mathlibPack = new Uint8Array([4, 5, 6]);
    const asset = async (name: string, bytes: Uint8Array) => ({
      name,
      key: `wasm-lean4/4.36.0-rc2-wasm64/${name}`,
      bytes: bytes.byteLength,
      sha256: await sha256Hex(bytes),
    });
    const manifest: Wasm64Manifest = {
      cacheKey: 'ext-test',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      assets: [
        await asset(WASM64_GLUE, glue),
        await asset(WASM64_WASM, wasm),
        await asset(WASM64_INDEX, baseIndex),
        await asset('lean-init-64-00.pack.zst.bin', basePack),
      ],
      extensions: [
        {
          id: 'std',
          label: 'Std / Lean 核心',
          requires: [],
          assets: [
            await asset('lean-std-64.index.json', stdIndex),
            await asset('lean-std-64-00.pack.zst.bin', stdPack),
          ],
        },
        {
          id: 'mathlib',
          label: 'Mathlib 教学子集',
          requires: ['std'],
          assets: [
            await asset('lean-mathlib-64.index.json', mathlibIndex),
            await asset('lean-mathlib-64-00.pack.zst.bin', mathlibPack),
          ],
        },
      ],
    };
    const requests: string[] = [];
    const fetchImpl = (async (input: unknown) => {
      const url = String(input);
      requests.push(url);
      const name = url.split('/').pop()?.split('?')[0] ?? '';
      const file = [
        [WASM64_GLUE, glue],
        [WASM64_WASM, wasm],
        [WASM64_INDEX, baseIndex],
        ['lean-init-64-00.pack.zst.bin', basePack],
        ['lean-std-64.index.json', stdIndex],
        ['lean-std-64-00.pack.zst.bin', stdPack],
        ['lean-mathlib-64.index.json', mathlibIndex],
        ['lean-mathlib-64-00.pack.zst.bin', mathlibPack],
      ].find(([candidate]) => candidate === name);
      return file
        ? new Response(file[1] as unknown as BodyInit, { status: 200 })
        : new Response('missing', { status: 404 });
    }) as typeof fetch;

    const runtime = await loadWasm64Runtime({ manifest, extensions: ['mathlib'], fetchImpl });

    expect(Object.keys(runtime.library).sort()).toEqual([
      'lean-init-64-00.pack',
      'lean-init-64.index.json',
      'lean-mathlib-64-00.pack',
      'lean-mathlib-64.index.json',
      'lean-std-64-00.pack',
      'lean-std-64.index.json',
    ]);
    expect(runtime.library['lean-mathlib-64-00.pack']).toEqual(mathlibPack);
    expect(requests.some((url) => url.includes('lean-mathlib-64-00.pack'))).toBe(true);
  });

  it('未知扩展 id 被忽略，不会伪造挂载', async () => {
    const glue = new TextEncoder().encode('glue');
    const wasm = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
    const index = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const manifest: Wasm64Manifest = {
      cacheKey: 'unknown-ext',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      assets: [
        {
          name: WASM64_GLUE,
          key: `x/${WASM64_GLUE}`,
          bytes: glue.byteLength,
          sha256: await sha256Hex(glue),
        },
        {
          name: WASM64_WASM,
          key: `x/${WASM64_WASM}`,
          bytes: wasm.byteLength,
          sha256: await sha256Hex(wasm),
        },
        {
          name: WASM64_INDEX,
          key: `x/${WASM64_INDEX}`,
          bytes: index.byteLength,
          sha256: await sha256Hex(index),
        },
      ],
    };
    const runtime = await loadWasm64Runtime({
      manifest,
      extensions: ['nope'],
      fetchImpl: (async (input: unknown) => {
        const name = String(input).split('/').pop()?.split('?')[0];
        if (name === WASM64_GLUE) return new Response(glue, { status: 200 });
        if (name === WASM64_WASM) return new Response(wasm, { status: 200 });
        if (name === WASM64_INDEX) return new Response(index, { status: 200 });
        return new Response('missing', { status: 404 });
      }) as typeof fetch,
    });
    expect(Object.keys(runtime.library)).toEqual([WASM64_INDEX]);
  });

  it('OPFS 优先落盘分片、二次启动零下载命中、写入失败回退 SAB、dispose 清空引用', async () => {
    const glue = new TextEncoder().encode('export default () => ({});');
    const wasm = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
    const index = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const packZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 9]);
    const packRaw = new Uint8Array([10, 20, 30, 40]);
    const packRawSha = await sha256Hex(packRaw);

    const manifest: Wasm64Manifest = {
      cacheKey: 'opfs-w64',
      leanVersion: '4.36.0',
      runtime: 'test',
      assets: [
        {
          name: WASM64_GLUE,
          key: `x/${WASM64_GLUE}`,
          bytes: glue.byteLength,
          sha256: await sha256Hex(glue),
        },
        {
          name: WASM64_WASM,
          key: `x/${WASM64_WASM}`,
          bytes: wasm.byteLength,
          sha256: await sha256Hex(wasm),
        },
        {
          name: WASM64_INDEX,
          key: `x/${WASM64_INDEX}`,
          bytes: index.byteLength,
          sha256: await sha256Hex(index),
        },
        {
          name: 'lean-init-64-00.pack.zst.bin',
          key: 'x/lean-init-64-00.pack.zst.bin',
          bytes: packZst.byteLength,
          sha256: await sha256Hex(packZst),
          encoding: 'zstd',
          uncompressedBytes: packRaw.byteLength,
          uncompressedSha256: packRawSha,
        },
      ],
    };

    const files = new Map<string, Uint8Array>();
    let failWrite = false;
    const makeOpfsStorage = (): OpfsStorageLike => ({
      getDirectory: async () => ({
        getDirectoryHandle: async () => ({
          getDirectoryHandle: async () => ({
            getDirectoryHandle: async () => {
              throw new Error('unused');
            },
            getFileHandle: async (fileName, opts) => {
              if (!opts?.create && !files.has(fileName)) {
                throw new DOMException('Not found', 'NotFoundError');
              }
              return {
                getFile: async () => ({ size: files.get(fileName)?.byteLength ?? 0 }),
                createWritable: async () => {
                  let buf = new Uint8Array(0);
                  return {
                    write: async (data) => {
                      if (failWrite) throw new Error('quota exceeded');
                      const view =
                        data instanceof ArrayBuffer
                          ? new Uint8Array(data)
                          : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
                      buf = new Uint8Array(view);
                    },
                    close: async () => {
                      files.set(fileName, buf);
                    },
                    abort: async () => {},
                  };
                },
              };
            },
            removeEntry: async (name) => {
              files.delete(name);
            },
          }),
          getFileHandle: async () => {
            throw new Error('unused');
          },
          removeEntry: async () => {},
        }),
        getFileHandle: async () => {
          throw new Error('unused');
        },
        removeEntry: async () => {},
      }),
    });

    const fetchedPacks: string[] = [];
    const fetchImpl = (async (input: unknown) => {
      const name = String(input).split('/').pop()?.split('?')[0] ?? '';
      if (name === WASM64_GLUE) return new Response(glue, { status: 200 });
      if (name === WASM64_WASM) return new Response(wasm, { status: 200 });
      if (name === WASM64_INDEX) return new Response(index, { status: 200 });
      if (name === 'lean-init-64-00.pack.zst.bin') {
        fetchedPacks.push(name);
        return new Response(packZst, { status: 200 });
      }
      return new Response('missing', { status: 404 });
    }) as typeof fetch;

    const first = await loadWasm64Runtime({
      manifest,
      fetchImpl,
      opfsStorage: makeOpfsStorage(),
      createZstd: async () => ({ decode: () => packRaw }),
    });
    expect(fetchedPacks).toHaveLength(1);
    expect(first.library['lean-init-64-00.pack']).toBeUndefined();
    expect(first.opfsPacks?.['lean-init-64-00.pack']?.bytes).toBe(packRaw.byteLength);
    first.dispose();
    expect(Object.keys(first.library)).toEqual([]);
    expect(Object.keys(first.opfsPacks ?? {})).toEqual([]);

    // 二次加载：OPFS 命中后不再请求或解压该分片。
    fetchedPacks.length = 0;
    const second = await loadWasm64Runtime({
      manifest,
      fetchImpl,
      opfsStorage: makeOpfsStorage(),
    });
    expect(fetchedPacks).toHaveLength(0);
    expect(second.opfsPacks?.['lean-init-64-00.pack']?.bytes).toBe(packRaw.byteLength);
    second.dispose();

    // 清空 OPFS 并模拟磁盘写满：自动退回 SharedArrayBuffer 内存分片。
    files.clear();
    failWrite = true;
    const fallback = await loadWasm64Runtime({
      manifest,
      fetchImpl,
      opfsStorage: makeOpfsStorage(),
      createZstd: async () => ({ decode: () => packRaw }),
    });
    expect(fallback.opfsPacks).toBeUndefined();
    expect(fallback.library['lean-init-64-00.pack']).toEqual(packRaw);
    expect(fallback.library['lean-init-64-00.pack']?.buffer).toBeInstanceOf(SharedArrayBuffer);
    fallback.dispose();
  });

  it('B3：冷启写入 application/wasm 缓存并热启直出 compileStreaming，损坏缓存自动剔除回退', async () => {
    const glue = new TextEncoder().encode('export default () => ({});');
    const wasmZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 7]);
    const wasmRaw = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
    const wasmRawSha = await sha256Hex(wasmRaw);
    const index = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));

    const manifest: Wasm64Manifest = {
      cacheKey: 'b3-raw-wasm',
      leanVersion: '4.36.0',
      runtime: 'test',
      assets: [
        {
          name: WASM64_GLUE,
          key: `x/${WASM64_GLUE}`,
          bytes: glue.byteLength,
          sha256: await sha256Hex(glue),
        },
        {
          name: WASM64_WASM,
          key: `x/${WASM64_WASM}`,
          bytes: wasmZst.byteLength,
          sha256: await sha256Hex(wasmZst),
          encoding: 'zstd',
          uncompressedBytes: wasmRaw.byteLength,
          uncompressedSha256: wasmRawSha,
        },
        {
          name: WASM64_INDEX,
          key: `x/${WASM64_INDEX}`,
          bytes: index.byteLength,
          sha256: await sha256Hex(index),
        },
      ],
    };

    const entries = new Map<string, { bytes: Uint8Array; headers: Record<string, string> }>();
    const cache = {
      entries,
      match: vi.fn(async (key: string) => {
        const hit = entries.get(key);
        return hit
          ? new Response(hit.bytes as unknown as BodyInit, { headers: hit.headers })
          : undefined;
      }),
      put: vi.fn(async (key: string, response: Response) => {
        const bytes = new Uint8Array(await response.arrayBuffer());
        const headers: Record<string, string> = {};
        response.headers.forEach((value, name) => {
          headers[name.toLowerCase()] = value;
        });
        entries.set(key, { bytes, headers });
      }),
      delete: vi.fn(async (key: string) => entries.delete(key)),
    };
    vi.stubGlobal('caches', { open: async () => cache });

    const compileStreamingModule = { streamed: true } as unknown as WebAssembly.Module;
    const originalCompileStreaming = WebAssembly.compileStreaming;
    const compileStreamingSpy = vi.fn(async () => compileStreamingModule);
    Object.defineProperty(WebAssembly, 'compileStreaming', {
      configurable: true,
      writable: true,
      value: compileStreamingSpy,
    });

    try {
      let wasmFetches = 0;
      const fetchImpl = (async (input: unknown) => {
        const url = String(input);
        if (url.includes(WASM64_GLUE)) return new Response(glue, { status: 200 });
        if (url.includes(WASM64_WASM)) {
          wasmFetches += 1;
          return new Response(wasmZst, { status: 200 });
        }
        if (url.includes(WASM64_INDEX)) return new Response(index, { status: 200 });
        return new Response('missing', { status: 404 });
      }) as typeof fetch;

      const decodeSpy = vi.fn(() => wasmRaw);
      // 首次冷启：下载 zstd -> 解压校验 -> 写入 application/wasm 原包（跳过压缩态双存）。
      const cold = await loadWasm64Runtime({
        manifest,
        fetchImpl,
        createZstd: async () => ({ decode: decodeSpy }),
      });
      expect(wasmFetches).toBe(1);
      expect(decodeSpy).toHaveBeenCalledTimes(1);
      expect(cold.wasmModule).toBe(compileStreamingModule);
      const rawKey = `/wasm-lean4-64/lean-lsp.wasm?h=${wasmRawSha}`;
      expect(entries.get(rawKey)?.headers['content-type']).toBe('application/wasm');
      expect(entries.has(wasm64CdnUrl(manifest, manifest.assets[1]!))).toBe(false);
      cold.dispose();

      // 二次热启：直接命中原包并通过 compileStreaming 编译，零下载零 zstd 解压。
      wasmFetches = 0;
      decodeSpy.mockClear();
      compileStreamingSpy.mockClear();
      const hot = await loadWasm64Runtime({
        manifest,
        fetchImpl,
        createZstd: async () => ({ decode: decodeSpy }),
      });
      expect(wasmFetches).toBe(0);
      expect(decodeSpy).not.toHaveBeenCalled();
      expect(compileStreamingSpy).toHaveBeenCalledTimes(1);
      expect(hot.wasmModule).toBe(compileStreamingModule);
      hot.dispose();

      // 损坏原包缓存（Content-Length 与预期不符）：自动删掉脏缓存并回退冷启路径。
      entries.set(rawKey, {
        bytes: new Uint8Array([1, 2]),
        headers: { 'content-type': 'application/wasm', 'content-length': '2' },
      });
      wasmFetches = 0;
      const repaired = await loadWasm64Runtime({
        manifest,
        fetchImpl,
        createZstd: async () => ({ decode: decodeSpy }),
      });
      expect(cache.delete).toHaveBeenCalledWith(rawKey);
      expect(wasmFetches).toBe(1);
      expect(repaired.wasmModule).toBe(compileStreamingModule);
      repaired.dispose();

      // CacheStorage 写满抛错时静默降级到 WebAssembly.compile，不阻断启动。
      entries.delete(rawKey);
      cache.put.mockRejectedValueOnce(new DOMException('Quota exceeded', 'QuotaExceededError'));
      const quotaFallback = await loadWasm64Runtime({
        manifest,
        fetchImpl,
        createZstd: async () => ({ decode: decodeSpy }),
      });
      expect(quotaFallback.wasmModule).toBe(fakeModule);
      quotaFallback.dispose();
    } finally {
      Object.defineProperty(WebAssembly, 'compileStreaming', {
        configurable: true,
        writable: true,
        value: originalCompileStreaming,
      });
    }
  });

  it('B2：wasm64 Init 的 zstd 解压、SHA-256 与 OPFS 落盘通过 createAssetLoaderPool 下沉并完整释放池', async () => {
    const glue = new TextEncoder().encode('export default () => ({});');
    const wasmZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 10]);
    const wasmRaw = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
    const index = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const packOpfsZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 11]);
    const packOpfsRaw = new Uint8Array([1, 2, 3]);
    const packSabZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 12]);
    const packSabRaw = new Uint8Array([4, 5, 6, 7]);

    const manifest: Wasm64Manifest = {
      cacheKey: 'b2-w64-pool',
      leanVersion: '4.36.0',
      runtime: 'test',
      assets: [
        {
          name: WASM64_GLUE,
          key: `x/${WASM64_GLUE}`,
          bytes: glue.byteLength,
          sha256: await sha256Hex(glue),
        },
        {
          name: WASM64_WASM,
          key: `x/${WASM64_WASM}`,
          bytes: wasmZst.byteLength,
          sha256: await sha256Hex(wasmZst),
          encoding: 'zstd',
          uncompressedBytes: wasmRaw.byteLength,
          uncompressedSha256: await sha256Hex(wasmRaw),
        },
        {
          name: WASM64_INDEX,
          key: `x/${WASM64_INDEX}`,
          bytes: index.byteLength,
          sha256: await sha256Hex(index),
        },
        {
          name: 'lean-init-64-00.pack.zst.bin',
          key: 'x/lean-init-64-00.pack.zst.bin',
          bytes: packOpfsZst.byteLength,
          sha256: await sha256Hex(packOpfsZst),
          encoding: 'zstd',
          uncompressedBytes: packOpfsRaw.byteLength,
          uncompressedSha256: await sha256Hex(packOpfsRaw),
        },
        {
          name: 'lean-init-64-01.pack.zst.bin',
          key: 'x/lean-init-64-01.pack.zst.bin',
          bytes: packSabZst.byteLength,
          sha256: await sha256Hex(packSabZst),
          encoding: 'zstd',
          uncompressedBytes: packSabRaw.byteLength,
          uncompressedSha256: await sha256Hex(packSabRaw),
        },
      ],
    };

    const jobs: Array<{ logicalName: string; opfsNamespace: string | null }> = [];
    const poolDispose = vi.fn();
    const compileSpy = vi.spyOn(WebAssembly, 'compile').mockResolvedValue(fakeModule);

    const runtime = await loadWasm64Runtime({
      manifest,
      fetchImpl: (async (input: unknown) => {
        const name = String(input).split('/').pop()?.split('?')[0] ?? '';
        if (name === WASM64_GLUE) return new Response(glue, { status: 200 });
        if (name === WASM64_WASM) return new Response(wasmZst, { status: 200 });
        if (name === WASM64_INDEX) return new Response(index, { status: 200 });
        if (name === 'lean-init-64-00.pack.zst.bin')
          return new Response(packOpfsZst, { status: 200 });
        if (name === 'lean-init-64-01.pack.zst.bin')
          return new Response(packSabZst, { status: 200 });
        return new Response('missing', { status: 404 });
      }) as typeof fetch,
      createAssetLoaderPool: () => ({
        decode: async (job) => {
          jobs.push({ logicalName: job.logicalName, opfsNamespace: job.opfsNamespace });
          if (job.logicalName === WASM64_WASM) {
            return { raw: wasmRaw.slice().buffer };
          }
          if (job.logicalName === 'lean-init-64-00.pack') {
            return {
              pack: {
                __opfsPack: true,
                dir: 'wasm64-b2-w64-pool',
                fileName: 'lean-init-64-00.pack.bin',
                bytes: packOpfsRaw.byteLength,
              },
            };
          }
          return { raw: packSabRaw.slice().buffer, writeError: 'quota exceeded' };
        },
        dispose: poolDispose,
      }),
    });

    expect(poolDispose).toHaveBeenCalledTimes(1);
    expect(jobs.map((j) => j.logicalName).sort()).toEqual([
      'lean-init-64-00.pack',
      'lean-init-64-01.pack',
      WASM64_WASM,
    ]);
    expect(compileSpy).toHaveBeenCalledTimes(1);
    expect(runtime.opfsPacks?.['lean-init-64-00.pack']?.bytes).toBe(packOpfsRaw.byteLength);
    expect(runtime.library['lean-init-64-00.pack']).toBeUndefined();
    expect(runtime.library['lean-init-64-01.pack']).toEqual(packSabRaw);
    expect(runtime.library['lean-init-64-01.pack']?.buffer).toBeInstanceOf(SharedArrayBuffer);
    runtime.dispose();
  });

  it('on-demand Mathlib 扩展只按 import 闭包下载所需分片并裁剪 PackIndex，跳过未引用分片', async () => {
    const glue = new TextEncoder().encode('export default () => ({});');
    const wasmRaw = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
    const wasmZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 11]);
    const initIndex = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const initPackRaw = new Uint8Array([1, 2, 3, 4]);
    const initPackZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 12]);

    const mathlibPack0Raw = new Uint8Array(100);
    const mathlibPack0Zst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 20]);
    const mathlibPack1Raw = new Uint8Array(100);
    const mathlibPack1Zst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 21]);

    const mathlibIndex = new TextEncoder().encode(
      JSON.stringify({
        chunks: [
          {
            path: 'lean-mathlib-full-64-00.pack.zst.bin',
            offset: 0,
            uncompressedBytes: mathlibPack0Raw.byteLength,
          },
          {
            path: 'lean-mathlib-full-64-01.pack.zst.bin',
            offset: 100,
            uncompressedBytes: mathlibPack1Raw.byteLength,
          },
        ],
        files: [
          { path: 'Mathlib/Init.olean', offset: 0, bytes: 40 },
          { path: 'Mathlib/Data/Set/Defs.olean', offset: 40, bytes: 40 },
          { path: 'Mathlib/Analysis/SpecialFunctions.olean', offset: 110, bytes: 60 },
        ],
      }),
    );

    const depIndexRaw = new TextEncoder().encode(
      JSON.stringify({
        schema: 1,
        modules: {
          'Mathlib.Init': { chunk: 'chunk-0', imports: [], bytes: 40, depth: 0 },
          'Mathlib.Data.Set.Defs': {
            chunk: 'chunk-0',
            imports: ['Mathlib.Init'],
            bytes: 40,
            depth: 1,
          },
          'Mathlib.Analysis.SpecialFunctions': {
            chunk: 'chunk-1',
            imports: ['Mathlib.Init'],
            bytes: 60,
            depth: 1,
          },
        },
        chunks: [
          {
            id: 'chunk-0',
            modules: ['Mathlib.Init', 'Mathlib.Data.Set.Defs'],
            bytes: 80,
            dependsOn: [],
          },
          {
            id: 'chunk-1',
            modules: ['Mathlib.Analysis.SpecialFunctions'],
            bytes: 60,
            dependsOn: ['chunk-0'],
          },
        ],
      }),
    );
    const depIndexZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 22]);

    const manifest: Wasm64Manifest = {
      cacheKey: 'w64-ondemand',
      leanVersion: '4.36.0',
      runtime: 'test',
      assets: [
        {
          name: WASM64_GLUE,
          key: `wasm-lean4/4.36.0-wasm64/${WASM64_GLUE}`,
          bytes: glue.byteLength,
          sha256: await sha256Hex(glue),
        },
        {
          name: WASM64_WASM,
          key: `wasm-lean4/4.36.0-wasm64/${WASM64_WASM}`,
          bytes: wasmZst.byteLength,
          sha256: await sha256Hex(wasmZst),
          encoding: 'zstd',
          uncompressedBytes: wasmRaw.byteLength,
          uncompressedSha256: await sha256Hex(wasmRaw),
        },
        {
          name: WASM64_INDEX,
          key: `wasm-lean4/4.36.0-wasm64/${WASM64_INDEX}`,
          bytes: initIndex.byteLength,
          sha256: await sha256Hex(initIndex),
        },
        {
          name: 'lean-init-64-00.pack.zst.bin',
          key: 'wasm-lean4/4.36.0-wasm64/lean-init-64-00.pack.zst.bin',
          bytes: initPackZst.byteLength,
          sha256: await sha256Hex(initPackZst),
          encoding: 'zstd',
          uncompressedBytes: initPackRaw.byteLength,
          uncompressedSha256: await sha256Hex(initPackRaw),
        },
      ],
      extensions: [
        {
          id: 'mathlib-full',
          label: 'Mathlib (On-demand)',
          mode: 'on-demand',
          depIndexAsset: {
            name: 'mathlib-ondemand-index.json.zst',
            key: 'wasm-lean4/4.36.0-wasm64/mathlib-ondemand-index.json.zst',
            bytes: depIndexZst.byteLength,
            sha256: await sha256Hex(depIndexZst),
            encoding: 'zstd',
            uncompressedBytes: depIndexRaw.byteLength,
            uncompressedSha256: await sha256Hex(depIndexRaw),
          },
          assets: [
            {
              name: 'lean-mathlib-full-64.index.json',
              key: 'wasm-lean4/4.36.0-wasm64/lean-mathlib-full-64.index.json',
              bytes: mathlibIndex.byteLength,
              sha256: await sha256Hex(mathlibIndex),
            },
            {
              name: 'lean-mathlib-full-64-00.pack.zst.bin',
              key: 'wasm-lean4/4.36.0-wasm64/lean-mathlib-full-64-00.pack.zst.bin',
              bytes: mathlibPack0Zst.byteLength,
              sha256: await sha256Hex(mathlibPack0Zst),
              encoding: 'zstd',
              uncompressedBytes: mathlibPack0Raw.byteLength,
              uncompressedSha256: await sha256Hex(mathlibPack0Raw),
            },
            {
              name: 'lean-mathlib-full-64-01.pack.zst.bin',
              key: 'wasm-lean4/4.36.0-wasm64/lean-mathlib-full-64-01.pack.zst.bin',
              bytes: mathlibPack1Zst.byteLength,
              sha256: await sha256Hex(mathlibPack1Zst),
              encoding: 'zstd',
              uncompressedBytes: mathlibPack1Raw.byteLength,
              uncompressedSha256: await sha256Hex(mathlibPack1Raw),
            },
          ],
        },
      ],
    };

    const requested: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      const name = String(input).split('/').pop()?.split('?')[0] ?? '';
      requested.push(name);
      if (name === WASM64_GLUE) return new Response(glue, { status: 200 });
      if (name === WASM64_WASM) return new Response(wasmZst, { status: 200 });
      if (name === WASM64_INDEX) return new Response(initIndex, { status: 200 });
      if (name === 'lean-init-64-00.pack.zst.bin')
        return new Response(initPackZst, { status: 200 });
      if (name === 'lean-mathlib-full-64.index.json')
        return new Response(mathlibIndex, { status: 200 });
      if (name === 'mathlib-ondemand-index.json.zst')
        return new Response(depIndexZst, { status: 200 });
      if (name === 'lean-mathlib-full-64-00.pack.zst.bin')
        return new Response(mathlibPack0Zst, { status: 200 });
      if (name === 'lean-mathlib-full-64-01.pack.zst.bin')
        return new Response(mathlibPack1Zst, { status: 200 });
      return new Response('missing', { status: 404 });
    };

    const plans: Array<{ modules: number; chunks: number; heaviestImport?: string }> = [];
    const runtime = await loadWasm64Runtime({
      manifest,
      extensions: ['mathlib-full'],
      onDemandImports: ['Mathlib.Data.Set.Defs'],
      storageFreeBytes: 1024 * 1024 * 1024,
      onMathlibPlan: (plan) => plans.push(plan),
      fetchImpl,
      createZstd: async () => ({
        decode: (bytes) => {
          const tag = bytes[4];
          if (tag === 11) return wasmRaw;
          if (tag === 12) return initPackRaw;
          if (tag === 20) return mathlibPack0Raw;
          if (tag === 21) return mathlibPack1Raw;
          return depIndexRaw;
        },
      }),
    });

    // 只下载 chunk-00，绝对不碰未引用的 chunk-01
    expect(requested).toContain('lean-mathlib-full-64-00.pack.zst.bin');
    expect(requested).not.toContain('lean-mathlib-full-64-01.pack.zst.bin');
    expect(plans).toEqual([{ modules: 2, chunks: 1, heaviestImport: 'Mathlib.Data.Set.Defs' }]);

    const filteredIndex = JSON.parse(
      new TextDecoder().decode(new Uint8Array(runtime.library['lean-mathlib-full-64.index.json']!)),
    ) as { chunks: Array<{ path: string }>; files: Array<{ path: string }> };
    expect(filteredIndex.chunks.map((c) => c.path)).toEqual([
      'lean-mathlib-full-64-00.pack.zst.bin',
    ]);
    expect(filteredIndex.files.map((f) => f.path)).toEqual([
      'Mathlib/Init.olean',
      'Mathlib/Data/Set/Defs.olean',
    ]);
    runtime.dispose();
  });
});
