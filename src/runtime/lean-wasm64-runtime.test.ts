// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WASM64_GLUE,
  WASM64_INDEX,
  WASM64_WASM,
  loadWasm64Runtime,
  patchWasm64GluePthreadPool,
  wasm64AssetUrl,
  wasm64CandidateUrls,
  wasm64CdnUrl,
  type Wasm64Asset,
  type Wasm64Extension,
  type Wasm64Manifest,
} from './lean-wasm64-runtime';
import type { OpfsStorageLike } from './opfs-pack-store';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const DEFAULT_PREFIX = 'wasm-lean4/4.36.0-rc2-wasm64';
const DEFAULT_GLUE_BYTES = encoder.encode('export default () => ({});');
const DEFAULT_WASM_BYTES = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
const EMPTY_INDEX_BYTES = encoder.encode(JSON.stringify({ chunks: [], files: [] }));
const FAKE_GLUE_URL = 'blob:https://example.test/glue-64';
const fakeModule = { fake: true } as unknown as WebAssembly.Module;

const sha256Hex = async (bytes: Uint8Array): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((v) => v.toString(16).padStart(2, '0')).join('');
};

const createAsset = async (
  name: string,
  bytes: Uint8Array,
  options: {
    prefix?: string;
    ranged?: boolean;
    source?: string;
    sha256?: string;
  } = {},
): Promise<Wasm64Asset> => ({
  name,
  key: `${options.prefix ?? DEFAULT_PREFIX}/${name}`,
  bytes: bytes.byteLength,
  sha256: options.sha256 ?? (await sha256Hex(bytes)),
  ...(options.ranged !== undefined ? { ranged: options.ranged } : {}),
  ...(options.source !== undefined ? { source: options.source } : {}),
});

const createZstdAsset = async (
  name: string,
  compressed: Uint8Array,
  uncompressed?: Uint8Array,
  options: {
    prefix?: string;
    ranged?: boolean;
    uncompressedBytes?: number;
    uncompressedSha256?: string;
  } = {},
): Promise<Wasm64Asset> => {
  const uncompressedBytes = options.uncompressedBytes ?? uncompressed?.byteLength;
  const uncompressedSha256 =
    options.uncompressedSha256 ?? (uncompressed ? await sha256Hex(uncompressed) : undefined);
  return {
    ...(await createAsset(name, compressed, {
      ...(options.prefix !== undefined ? { prefix: options.prefix } : {}),
      ...(options.ranged !== undefined ? { ranged: options.ranged } : {}),
    })),
    encoding: 'zstd',
    ...(uncompressedBytes !== undefined ? { uncompressedBytes } : {}),
    ...(uncompressedSha256 !== undefined ? { uncompressedSha256 } : {}),
  };
};

const createCoreManifest = async (
  options: {
    cacheKey?: string;
    leanVersion?: string;
    prefix?: string;
    glueBytes?: Uint8Array;
    wasmAsset?: Wasm64Asset | null;
    indexBytes?: Uint8Array;
    extraAssets?: readonly Wasm64Asset[];
    extensions?: readonly Wasm64Extension[];
  } = {},
): Promise<{
  manifest: Wasm64Manifest;
  glueBytes: Uint8Array;
  wasmBytes: Uint8Array;
  indexBytes: Uint8Array;
  asset: (name: string) => Wasm64Asset;
}> => {
  const prefix = options.prefix ?? DEFAULT_PREFIX;
  const glueBytes = options.glueBytes ?? DEFAULT_GLUE_BYTES;
  const wasmBytes = DEFAULT_WASM_BYTES;
  const indexBytes = options.indexBytes ?? EMPTY_INDEX_BYTES;

  const assets: Wasm64Asset[] = [await createAsset(WASM64_GLUE, glueBytes, { prefix })];
  if (options.wasmAsset !== null) {
    assets.push(options.wasmAsset ?? (await createAsset(WASM64_WASM, wasmBytes, { prefix })));
  }
  assets.push(await createAsset(WASM64_INDEX, indexBytes, { prefix }));
  if (options.extraAssets) {
    assets.push(...options.extraAssets);
  }

  const manifest: Wasm64Manifest = {
    cacheKey: options.cacheKey ?? 'w64-test',
    leanVersion: options.leanVersion ?? '4.36.0-rc2',
    runtime: 'test',
    assets,
    ...(options.extensions ? { extensions: options.extensions } : {}),
  };

  return {
    manifest,
    glueBytes,
    wasmBytes,
    indexBytes,
    asset: (name: string) => manifest.assets.find((candidate) => candidate.name === name)!,
  };
};

const extractFileName = (input: RequestInfo | URL): string =>
  String(input).split('/').pop()?.split('?')[0] ?? '';

const createFileMapFetch = (
  files: Record<string, Uint8Array>,
  options: {
    onRequest?: (url: string, fileName: string) => Response | undefined;
  } = {},
): typeof fetch =>
  (async (input: RequestInfo | URL) => {
    const url = String(input);
    const fileName = extractFileName(input);
    const override = options.onRequest?.(url, fileName);
    if (override) return override;
    const payload = files[fileName];
    return payload
      ? new Response(payload as unknown as BodyInit, { status: 200 })
      : new Response('missing', { status: 404 });
  }) as typeof fetch;

const createFakeCache = () => {
  const entries = new Map<string, { bytes: Uint8Array; headers: Record<string, string> }>();
  return {
    entries,
    seed: (key: string, bytes: Uint8Array, headers: Record<string, string> = {}) => {
      entries.set(key, { bytes, headers });
    },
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
};

const createFakeOpfsStorage = () => {
  const files = new Map<string, Uint8Array>();
  let failWrite = false;

  const storage = (): OpfsStorageLike => ({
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
          async *keys() {
            for (const name of files.keys()) yield name;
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

  return {
    files,
    storage,
    setFailWrite: (value: boolean) => {
      failWrite = value;
    },
  };
};

const installRuntimeStubs = () => {
  beforeEach(() => {
    vi.spyOn(WebAssembly, 'compile').mockResolvedValue(fakeModule);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue(FAKE_GLUE_URL);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
};

describe('wasm64AssetUrl, wasm64CdnUrl, and wasm64CandidateUrls', () => {
  it('routes ranged assets to /wasm-lean4-64/ and non-ranged assets to /cdn/ with cacheKey and hash prefix', () => {
    const manifest: Wasm64Manifest = {
      cacheKey: 'ck1',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      assets: [],
    };
    expect(
      wasm64AssetUrl(manifest, {
        name: WASM64_WASM,
        key: `${DEFAULT_PREFIX}/${WASM64_WASM}`,
        bytes: 10,
        sha256: 'ab'.repeat(32),
        ranged: true,
      }),
    ).toBe(`/wasm-lean4-64/${WASM64_WASM}?v=${'ab'.repeat(32)}`);
    expect(
      wasm64CdnUrl(manifest, {
        name: WASM64_GLUE,
        key: `${DEFAULT_PREFIX}/${WASM64_GLUE}`,
        bytes: 10,
        sha256: 'cd'.repeat(32),
      }),
    ).toBe(`/cdn/${DEFAULT_PREFIX}/${WASM64_GLUE}?r=ck1&h=cdcdcdcdcdcd`);
  });

  it('converges browser candidate URLs to same-origin /cdn/ regardless of domestic flag, omitting non-CORS mirrors and GitHub Releases', () => {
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
        prefix: DEFAULT_PREFIX,
      },
      assets: [],
    };
    const glue: Wasm64Asset = {
      name: WASM64_GLUE,
      key: `${DEFAULT_PREFIX}/${WASM64_GLUE}`,
      source: WASM64_GLUE,
      bytes: 10,
      sha256: 'cd'.repeat(32),
    };
    const expected = [`/cdn/${DEFAULT_PREFIX}/${WASM64_GLUE}?r=ck2&h=cdcdcdcdcdcd`];

    expect(wasm64CandidateUrls(manifest, glue, true)).toEqual(expected);
    expect(wasm64CandidateUrls(manifest, glue, false)).toEqual(expected);
  });
});

describe('loadWasm64Runtime — manifest validation & required assets', () => {
  installRuntimeStubs();

  it('rejects when manifest has no assets (unpublished runtime)', async () => {
    await expect(
      loadWasm64Runtime({
        manifest: { cacheKey: 'empty', leanVersion: '4.36.0-rc2', runtime: 'test', assets: [] },
      }),
    ).rejects.toThrow(/尚未发布/);
  });

  it('rejects when required wasm module asset is missing from manifest', async () => {
    const { manifest, glueBytes, indexBytes } = await createCoreManifest({
      cacheKey: 'missing-wasm',
      wasmAsset: null,
    });
    const fetchImpl = createFileMapFetch({
      [WASM64_GLUE]: glueBytes,
      [WASM64_INDEX]: indexBytes,
    });

    await expect(loadWasm64Runtime({ manifest, fetchImpl })).rejects.toThrow(
      /lean-lsp\.wasm\.zst 缺失/,
    );
  });
});

describe('loadWasm64Runtime — asset fetching, integrity, caching, timeout & concurrency', () => {
  installRuntimeStubs();

  it('verifies delivered and zstd-decompressed bytes, falls back from /wasm-lean4-64/ SPA HTML to /cdn/, and revokes glue URL on dispose', async () => {
    const wasmRaw = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
    const wasmZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 1]);
    const packRaw = new Uint8Array([10, 20, 30]);
    const packZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 2]);

    const { manifest, glueBytes, indexBytes } = await createCoreManifest({
      cacheKey: 'w64-test',
      wasmAsset: await createZstdAsset(WASM64_WASM, wasmZst, wasmRaw, { ranged: true }),
      extraAssets: [
        await createZstdAsset('lean-init-64-00.pack.zst.bin', packZst, packRaw, { ranged: true }),
      ],
    });

    const requests: string[] = [];
    const fetchImpl = createFileMapFetch(
      {
        [WASM64_GLUE]: glueBytes,
        [WASM64_WASM]: wasmZst,
        [WASM64_INDEX]: indexBytes,
        'lean-init-64-00.pack.zst.bin': packZst,
      },
      {
        onRequest: (url) => {
          requests.push(url);
          // Simulate SW not intercepting /wasm-lean4-64/: SPA HTML response triggers /cdn/ fallback.
          if (url.startsWith('/wasm-lean4-64/')) {
            return new Response('<html></html>', {
              status: 200,
              headers: { 'Content-Type': 'text/html' },
            });
          }
          return undefined;
        },
      },
    );

    const stages: string[] = [];
    const runtime = await loadWasm64Runtime({
      manifest,
      fetchImpl,
      createZstd: async () => ({
        decode: (bytes) => (bytes[4] === 1 ? wasmRaw : packRaw),
      }),
      onStage: (stage) => stages.push(stage),
    });

    expect(runtime.glueUrl).toBe(FAKE_GLUE_URL);
    expect(runtime.wasmModule).toBe(fakeModule);
    expect(runtime.library[WASM64_INDEX]).toEqual(indexBytes);
    expect(runtime.library['lean-init-64-00.pack']).toEqual(packRaw);
    expect(runtime.library['lean-init-64-00.pack']?.buffer).toBeInstanceOf(SharedArrayBuffer);
    expect(stages).toContain('compile');
    expect(requests.some((url) => url.startsWith('/wasm-lean4-64/'))).toBe(true);
    expect(requests.some((url) => url.startsWith(`/cdn/${DEFAULT_PREFIX}/${WASM64_WASM}`))).toBe(
      true,
    );

    runtime.dispose();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(FAKE_GLUE_URL);
  });

  it('rejects when delivered asset SHA-256 does not match manifest', async () => {
    const glueBytes = encoder.encode('glue');
    const manifest: Wasm64Manifest = {
      cacheKey: 'bad',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      assets: [await createAsset(WASM64_GLUE, glueBytes, { sha256: '0'.repeat(64) })],
    };

    await expect(
      loadWasm64Runtime({
        manifest,
        fetchImpl: async () => new Response(glueBytes, { status: 200 }),
      }),
    ).rejects.toThrow(/SHA-256/);
  });

  it('rejects zstd assets missing uncompressed byte length or SHA-256 receipt', async () => {
    const wasmZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 1]);
    const { manifest, glueBytes, indexBytes } = await createCoreManifest({
      cacheKey: 'zstd-test',
      wasmAsset: await createZstdAsset(WASM64_WASM, wasmZst),
    });
    const fetchImpl = createFileMapFetch({
      [WASM64_GLUE]: glueBytes,
      [WASM64_WASM]: wasmZst,
      [WASM64_INDEX]: indexBytes,
    });

    await expect(loadWasm64Runtime({ manifest, fetchImpl })).rejects.toThrow(/缺少解压回执/);
  });

  it('rejects when zstd-decompressed bytes fail length or SHA-256 verification', async () => {
    const wasmZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 1]);
    const decoded = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
    const { manifest, glueBytes, indexBytes } = await createCoreManifest({
      cacheKey: 'zstd-test',
      wasmAsset: await createZstdAsset(WASM64_WASM, wasmZst, decoded, {
        uncompressedSha256: '0'.repeat(64),
      }),
    });
    const fetchImpl = createFileMapFetch({
      [WASM64_GLUE]: glueBytes,
      [WASM64_WASM]: wasmZst,
      [WASM64_INDEX]: indexBytes,
    });

    await expect(
      loadWasm64Runtime({
        manifest,
        fetchImpl,
        createZstd: async () => ({ decode: () => decoded }),
      }),
    ).rejects.toThrow(/解压后校验失败/);
  });

  it('serves assets from runtime CacheStorage without issuing network requests on cache hit', async () => {
    const { manifest, glueBytes, wasmBytes, indexBytes, asset } = await createCoreManifest({
      cacheKey: 'cache-test',
    });
    const cache = createFakeCache();
    cache.seed(wasm64CdnUrl(manifest, asset(WASM64_GLUE)), glueBytes);
    cache.seed(wasm64CdnUrl(manifest, asset(WASM64_WASM)), wasmBytes);
    cache.seed(wasm64CdnUrl(manifest, asset(WASM64_INDEX)), indexBytes);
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

  it('evicts corrupted CacheStorage entries and re-downloads from network', async () => {
    const { manifest, glueBytes, wasmBytes, indexBytes, asset } = await createCoreManifest({
      cacheKey: 'cache-test',
    });
    const cache = createFakeCache();
    const glueKey = wasm64CdnUrl(manifest, asset(WASM64_GLUE));
    cache.seed(glueKey, new Uint8Array([0, 0]));
    cache.seed(wasm64CdnUrl(manifest, asset(WASM64_WASM)), wasmBytes);
    cache.seed(wasm64CdnUrl(manifest, asset(WASM64_INDEX)), indexBytes);
    vi.stubGlobal('caches', { open: async () => cache });

    const fetchImpl = vi.fn(
      createFileMapFetch({
        [WASM64_GLUE]: glueBytes,
      }),
    );

    const runtime = await loadWasm64Runtime({
      manifest,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(cache.delete).toHaveBeenCalledWith(glueKey);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(runtime.library[WASM64_INDEX]).toEqual(indexBytes);
  });

  it('aborts a stalled source after assetTimeoutMs and includes timeout and source URL in failure summary', async () => {
    vi.useFakeTimers();
    try {
      const glue = encoder.encode('glue');
      const manifest: Wasm64Manifest = {
        cacheKey: 'timeout',
        leanVersion: '4.36.0-rc2',
        runtime: 'test',
        assets: [await createAsset(WASM64_GLUE, glue)],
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

  it('records HTTP non-2xx status and byte length mismatch details in failure summary', async () => {
    const glue = encoder.encode('glue-bytes');
    const manifest: Wasm64Manifest = {
      cacheKey: 'bad-http-len',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      mirror: {
        label: '魔搭镜像',
        baseUrl: 'https://modelscope.cn/datasets/test/resolve/master/',
        prefix: DEFAULT_PREFIX,
      },
      assets: [await createAsset(WASM64_GLUE, glue)],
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

  it('caps concurrent in-flight asset requests to the configured concurrency limit', async () => {
    const extraBytes = encoder.encode('extra');
    const { manifest, glueBytes, wasmBytes, indexBytes } = await createCoreManifest({
      cacheKey: 'concurrency-test',
      extraAssets: [await createAsset('extra.mjs', extraBytes)],
    });

    const baseFetch = createFileMapFetch({
      [WASM64_GLUE]: glueBytes,
      [WASM64_WASM]: wasmBytes,
      [WASM64_INDEX]: indexBytes,
      'extra.mjs': extraBytes,
    });
    let active = 0;
    let maxActive = 0;
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return baseFetch(input, init);
    }) as typeof fetch;

    await loadWasm64Runtime({ manifest, fetchImpl, concurrency: 2 });

    expect(maxActive).toBe(2);
  });
});

describe('loadWasm64Runtime — extension dependency resolution & on-demand Mathlib', () => {
  installRuntimeStubs();

  it('expands transitive extension dependencies and mounts all extension indices and pack chunks', async () => {
    const basePack = new Uint8Array([1]);
    const stdPack = new Uint8Array([2, 3]);
    const mathlibPack = new Uint8Array([4, 5, 6]);

    const { manifest, glueBytes, wasmBytes, indexBytes } = await createCoreManifest({
      cacheKey: 'ext-test',
      extraAssets: [await createAsset('lean-init-64-00.pack.zst.bin', basePack)],
      extensions: [
        {
          id: 'std',
          label: 'Std / Lean 核心',
          requires: [],
          assets: [
            await createAsset('lean-std-64.index.json', EMPTY_INDEX_BYTES),
            await createAsset('lean-std-64-00.pack.zst.bin', stdPack),
          ],
        },
        {
          id: 'mathlib',
          label: 'Mathlib 教学子集',
          requires: ['std'],
          assets: [
            await createAsset('lean-mathlib-64.index.json', EMPTY_INDEX_BYTES),
            await createAsset('lean-mathlib-64-00.pack.zst.bin', mathlibPack),
          ],
        },
      ],
    });

    const requests: string[] = [];
    const fetchImpl = createFileMapFetch(
      {
        [WASM64_GLUE]: glueBytes,
        [WASM64_WASM]: wasmBytes,
        [WASM64_INDEX]: indexBytes,
        'lean-init-64-00.pack.zst.bin': basePack,
        'lean-std-64.index.json': EMPTY_INDEX_BYTES,
        'lean-std-64-00.pack.zst.bin': stdPack,
        'lean-mathlib-64.index.json': EMPTY_INDEX_BYTES,
        'lean-mathlib-64-00.pack.zst.bin': mathlibPack,
      },
      {
        onRequest: (url) => {
          requests.push(url);
          return undefined;
        },
      },
    );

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

  it('ignores unknown extension ids without mounting extra libraries', async () => {
    const { manifest, glueBytes, wasmBytes, indexBytes } = await createCoreManifest({
      cacheKey: 'unknown-ext',
      prefix: 'x',
      glueBytes: encoder.encode('glue'),
    });
    const fetchImpl = createFileMapFetch({
      [WASM64_GLUE]: glueBytes,
      [WASM64_WASM]: wasmBytes,
      [WASM64_INDEX]: indexBytes,
    });

    const runtime = await loadWasm64Runtime({
      manifest,
      extensions: ['nope'],
      fetchImpl,
    });

    expect(Object.keys(runtime.library)).toEqual([WASM64_INDEX]);
  });

  it('loads only import-closure chunks for on-demand Mathlib, filters PackIndex, and skips unreferenced chunks', async () => {
    const prefix = 'wasm-lean4/4.36.0-wasm64';
    const wasmRaw = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
    const wasmZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 11]);
    const initPackRaw = new Uint8Array([1, 2, 3, 4]);
    const initPackZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 12]);
    const mathlibPack0Raw = new Uint8Array(100);
    const mathlibPack0Zst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 20]);
    const mathlibPack1Raw = new Uint8Array(100);
    const mathlibPack1Zst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 21]);

    const mathlibIndex = encoder.encode(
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

    const depIndexRaw = encoder.encode(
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

    const { manifest, glueBytes, indexBytes } = await createCoreManifest({
      cacheKey: 'w64-ondemand',
      leanVersion: '4.36.0',
      prefix,
      wasmAsset: await createZstdAsset(WASM64_WASM, wasmZst, wasmRaw, { prefix }),
      extraAssets: [
        await createZstdAsset('lean-init-64-00.pack.zst.bin', initPackZst, initPackRaw, { prefix }),
      ],
      extensions: [
        {
          id: 'mathlib-full',
          label: 'Mathlib (On-demand)',
          mode: 'on-demand',
          depIndexAsset: await createZstdAsset(
            'mathlib-ondemand-index.json.zst',
            depIndexZst,
            depIndexRaw,
            { prefix },
          ),
          assets: [
            await createAsset('lean-mathlib-full-64.index.json', mathlibIndex, { prefix }),
            await createZstdAsset(
              'lean-mathlib-full-64-00.pack.zst.bin',
              mathlibPack0Zst,
              mathlibPack0Raw,
              { prefix },
            ),
            await createZstdAsset(
              'lean-mathlib-full-64-01.pack.zst.bin',
              mathlibPack1Zst,
              mathlibPack1Raw,
              { prefix },
            ),
          ],
        },
      ],
    });

    const requested: string[] = [];
    const fetchImpl = createFileMapFetch(
      {
        [WASM64_GLUE]: glueBytes,
        [WASM64_WASM]: wasmZst,
        [WASM64_INDEX]: indexBytes,
        'lean-init-64-00.pack.zst.bin': initPackZst,
        'lean-mathlib-full-64.index.json': mathlibIndex,
        'mathlib-ondemand-index.json.zst': depIndexZst,
        'lean-mathlib-full-64-00.pack.zst.bin': mathlibPack0Zst,
        'lean-mathlib-full-64-01.pack.zst.bin': mathlibPack1Zst,
      },
      {
        onRequest: (_url, fileName) => {
          requested.push(fileName);
          return undefined;
        },
      },
    );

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

    expect(requested).toContain('lean-mathlib-full-64-00.pack.zst.bin');
    expect(requested).not.toContain('lean-mathlib-full-64-01.pack.zst.bin');
    expect(plans).toEqual([
      { modules: 2, chunks: 1, totalBytes: 5, heaviestImport: 'Mathlib.Data.Set.Defs' },
    ]);

    const filteredIndex = JSON.parse(
      decoder.decode(new Uint8Array(runtime.library['lean-mathlib-full-64.index.json']!)),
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

describe('loadWasm64Runtime — raw wasm CacheStorage & compileStreaming', () => {
  const compileStreamingModule = { streamed: true } as unknown as WebAssembly.Module;
  const originalCompileStreaming = WebAssembly.compileStreaming;
  let compileStreamingSpy: ReturnType<typeof vi.fn>;

  installRuntimeStubs();

  beforeEach(() => {
    compileStreamingSpy = vi.fn(async () => compileStreamingModule);
    Object.defineProperty(WebAssembly, 'compileStreaming', {
      configurable: true,
      writable: true,
      value: compileStreamingSpy,
    });
  });

  afterEach(() => {
    Object.defineProperty(WebAssembly, 'compileStreaming', {
      configurable: true,
      writable: true,
      value: originalCompileStreaming,
    });
  });

  const setupRawWasmFixture = async () => {
    const wasmZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 7]);
    const wasmRaw = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
    const wasmRawSha = await sha256Hex(wasmRaw);
    const { manifest, glueBytes, indexBytes, asset } = await createCoreManifest({
      cacheKey: 'raw-wasm-cache',
      leanVersion: '4.36.0',
      prefix: 'x',
      wasmAsset: await createZstdAsset(WASM64_WASM, wasmZst, wasmRaw, { prefix: 'x' }),
    });
    const cache = createFakeCache();
    vi.stubGlobal('caches', { open: async () => cache });

    let wasmFetches = 0;
    const fetchImpl = createFileMapFetch(
      {
        [WASM64_GLUE]: glueBytes,
        [WASM64_WASM]: wasmZst,
        [WASM64_INDEX]: indexBytes,
      },
      {
        onRequest: (_url, fileName) => {
          if (fileName === WASM64_WASM) wasmFetches += 1;
          return undefined;
        },
      },
    );
    const decodeSpy = vi.fn(() => wasmRaw);

    return {
      manifest,
      cache,
      asset,
      rawKey: `/wasm-lean4-64/lean-lsp.wasm?h=${wasmRawSha}`,
      fetchImpl,
      decodeSpy,
      getWasmFetches: () => wasmFetches,
      resetWasmFetches: () => {
        wasmFetches = 0;
      },
    };
  };

  it('caches raw application/wasm on cold start without duplicating zstd bytes and compiles via compileStreaming on cold and hot starts', async () => {
    const {
      manifest,
      cache,
      asset,
      rawKey,
      fetchImpl,
      decodeSpy,
      getWasmFetches,
      resetWasmFetches,
    } = await setupRawWasmFixture();

    // Cold start: download zstd -> decode & verify -> store raw application/wasm (skipping compressed cache entry).
    const cold = await loadWasm64Runtime({
      manifest,
      fetchImpl,
      createZstd: async () => ({ decode: decodeSpy }),
    });
    expect(getWasmFetches()).toBe(1);
    expect(decodeSpy).toHaveBeenCalledTimes(1);
    expect(cold.wasmModule).toBe(compileStreamingModule);
    expect(cache.entries.get(rawKey)?.headers['content-type']).toBe('application/wasm');
    expect(cache.entries.has(wasm64CdnUrl(manifest, asset(WASM64_WASM)))).toBe(false);
    cold.dispose();

    // Hot start: hit raw wasm cache directly with compileStreaming, zero fetch and zero zstd decode.
    resetWasmFetches();
    decodeSpy.mockClear();
    compileStreamingSpy.mockClear();
    const hot = await loadWasm64Runtime({
      manifest,
      fetchImpl,
      createZstd: async () => ({ decode: decodeSpy }),
    });
    expect(getWasmFetches()).toBe(0);
    expect(decodeSpy).not.toHaveBeenCalled();
    expect(compileStreamingSpy).toHaveBeenCalledTimes(1);
    expect(hot.wasmModule).toBe(compileStreamingModule);
    hot.dispose();
  });

  it('evicts corrupted raw wasm cache entries with mismatched Content-Length and falls back to cold download', async () => {
    const { manifest, cache, rawKey, fetchImpl, decodeSpy, getWasmFetches } =
      await setupRawWasmFixture();
    cache.seed(rawKey, new Uint8Array([1, 2]), {
      'content-type': 'application/wasm',
      'content-length': '2',
    });

    const repaired = await loadWasm64Runtime({
      manifest,
      fetchImpl,
      createZstd: async () => ({ decode: decodeSpy }),
    });

    expect(cache.delete).toHaveBeenCalledWith(rawKey);
    expect(getWasmFetches()).toBe(1);
    expect(repaired.wasmModule).toBe(compileStreamingModule);
    repaired.dispose();
  });

  it('falls back silently to WebAssembly.compile when CacheStorage put fails with QuotaExceededError', async () => {
    const { manifest, cache, fetchImpl, decodeSpy } = await setupRawWasmFixture();
    cache.put.mockRejectedValue(new DOMException('Quota exceeded', 'QuotaExceededError'));

    const quotaFallback = await loadWasm64Runtime({
      manifest,
      fetchImpl,
      createZstd: async () => ({ decode: decodeSpy }),
    });

    expect(quotaFallback.wasmModule).toBe(fakeModule);
    quotaFallback.dispose();
  });
});

describe('loadWasm64Runtime — OPFS pack persistence & worker-pool offloading', () => {
  installRuntimeStubs();

  const setupOpfsFixture = async () => {
    const packZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 9]);
    const packRaw = new Uint8Array([10, 20, 30, 40]);
    const { manifest, glueBytes, wasmBytes, indexBytes } = await createCoreManifest({
      cacheKey: 'opfs-w64',
      leanVersion: '4.36.0',
      prefix: 'x',
      extraAssets: [
        await createZstdAsset('lean-init-64-00.pack.zst.bin', packZst, packRaw, { prefix: 'x' }),
      ],
    });
    const opfs = createFakeOpfsStorage();
    const fetchedPacks: string[] = [];
    const fetchImpl = createFileMapFetch(
      {
        [WASM64_GLUE]: glueBytes,
        [WASM64_WASM]: wasmBytes,
        [WASM64_INDEX]: indexBytes,
        'lean-init-64-00.pack.zst.bin': packZst,
      },
      {
        onRequest: (_url, fileName) => {
          if (fileName === 'lean-init-64-00.pack.zst.bin') fetchedPacks.push(fileName);
          return undefined;
        },
      },
    );

    return { manifest, packRaw, packZst, opfs, fetchedPacks, fetchImpl };
  };

  it('persists decoded pack chunks to OPFS on cold start, skips pack download on warm start, and clears references on dispose', async () => {
    const { manifest, packRaw, opfs, fetchedPacks, fetchImpl } = await setupOpfsFixture();
    opfs.files.set('lean-old.pack.0000000000000000.bin', new Uint8Array([1]));
    opfs.files.set('lean-init-64-00.pack.stale.bin.tmp.crashed', new Uint8Array([2]));

    const first = await loadWasm64Runtime({
      manifest,
      fetchImpl,
      opfsStorage: opfs.storage(),
      createZstd: async () => ({ decode: () => packRaw }),
    });
    expect(fetchedPacks).toHaveLength(1);
    expect(first.library['lean-init-64-00.pack']).toBeUndefined();
    expect(first.opfsPacks?.['lean-init-64-00.pack']?.bytes).toBe(packRaw.byteLength);
    const keptFileName = first.opfsPacks?.['lean-init-64-00.pack']?.fileName;
    expect(keptFileName && opfs.files.has(keptFileName)).toBe(true);
    expect(opfs.files.has('lean-old.pack.0000000000000000.bin')).toBe(false);
    expect(opfs.files.has('lean-init-64-00.pack.stale.bin.tmp.crashed')).toBe(false);

    first.dispose();
    expect(Object.keys(first.library)).toEqual([]);
    expect(Object.keys(first.opfsPacks ?? {})).toEqual([]);

    // Warm start: OPFS hit skips downloading and decoding the pack chunk.
    fetchedPacks.length = 0;
    const second = await loadWasm64Runtime({
      manifest,
      fetchImpl,
      opfsStorage: opfs.storage(),
    });
    expect(fetchedPacks).toHaveLength(0);
    expect(second.opfsPacks?.['lean-init-64-00.pack']?.bytes).toBe(packRaw.byteLength);
    second.dispose();
  });

  it('falls back to SharedArrayBuffer in library when OPFS pack write fails and caches the compressed pack', async () => {
    const { manifest, packRaw, packZst, opfs, fetchImpl } = await setupOpfsFixture();
    opfs.setFailWrite(true);
    const cache = createFakeCache();
    vi.stubGlobal('caches', { open: async () => cache });
    const packAsset = manifest.assets.find(
      (asset) => asset.name === 'lean-init-64-00.pack.zst.bin',
    )!;

    const fallback = await loadWasm64Runtime({
      manifest,
      fetchImpl,
      opfsStorage: opfs.storage(),
      createZstd: async () => ({ decode: () => packRaw }),
    });

    expect(fallback.opfsPacks).toBeUndefined();
    expect(fallback.library['lean-init-64-00.pack']).toEqual(packRaw);
    expect(fallback.library['lean-init-64-00.pack']?.buffer).toBeInstanceOf(SharedArrayBuffer);
    const cached = cache.entries.get(wasm64CdnUrl(manifest, packAsset));
    expect(cached?.bytes).toEqual(packZst);
    fallback.dispose();
  });

  it('offloads zstd decode, SHA-256 verification, and OPFS writes to createAssetLoaderPool and disposes the pool', async () => {
    const wasmZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 10]);
    const wasmRaw = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
    const packOpfsZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 11]);
    const packOpfsRaw = new Uint8Array([1, 2, 3]);
    const packSabZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 12]);
    const packSabRaw = new Uint8Array([4, 5, 6, 7]);

    const { manifest, glueBytes, indexBytes } = await createCoreManifest({
      cacheKey: 'w64-pool',
      leanVersion: '4.36.0',
      prefix: 'x',
      wasmAsset: await createZstdAsset(WASM64_WASM, wasmZst, wasmRaw, { prefix: 'x' }),
      extraAssets: [
        await createZstdAsset('lean-init-64-00.pack.zst.bin', packOpfsZst, packOpfsRaw, {
          prefix: 'x',
        }),
        await createZstdAsset('lean-init-64-01.pack.zst.bin', packSabZst, packSabRaw, {
          prefix: 'x',
        }),
      ],
    });

    const jobs: Array<{ logicalName: string; opfsNamespace: string | null }> = [];
    const poolDispose = vi.fn();
    const compileSpy = vi.spyOn(WebAssembly, 'compile').mockResolvedValue(fakeModule);

    const runtime = await loadWasm64Runtime({
      manifest,
      fetchImpl: createFileMapFetch({
        [WASM64_GLUE]: glueBytes,
        [WASM64_WASM]: wasmZst,
        [WASM64_INDEX]: indexBytes,
        'lean-init-64-00.pack.zst.bin': packOpfsZst,
        'lean-init-64-01.pack.zst.bin': packSabZst,
      }),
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
                dir: 'wasm64-w64-pool',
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
});

describe('patchWasm64GluePthreadPool', () => {
  it('allows overriding Emscripten compiled-in pthreadPoolSize via Module["pthreadPoolSize"]', () => {
    const raw = 'initMainThread(){var pthreadPoolSize=16;while(pthreadPoolSize--){}}';
    const patched = patchWasm64GluePthreadPool(raw);
    expect(patched).toBe(
      'initMainThread(){var pthreadPoolSize=Module["pthreadPoolSize"]??16;while(pthreadPoolSize--){}}',
    );
  });

  it('returns glue unchanged when no literal pthreadPoolSize declaration is present', () => {
    const raw = 'initMainThread(){var other=16;}';
    expect(patchWasm64GluePthreadPool(raw)).toBe(raw);
  });
});
