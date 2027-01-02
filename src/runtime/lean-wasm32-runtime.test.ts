// @vitest-environment node
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  WASM32_GLUE,
  WASM32_INDEX,
  WASM32_WASM,
  loadWasm32Runtime,
  resolveWasm32ExtensionIds,
  wasm32AssetUrl,
  wasm32CandidateUrls,
  wasm32CdnUrl,
  type Wasm32Asset,
  type Wasm32Manifest,
} from './lean-wasm32-runtime';
import { OnDemandBudgetExceededError } from './mathlib-on-demand';
import {
  attachOpfsNamespaceLease,
  opfsPackFileName,
  type OpfsDirectoryHandle,
  type OpfsFileHandle,
  type OpfsStorageLike,
} from './opfs-pack-store';

// 最小合法 Wasm 模块（仅包含 magic + version，8 字节）。
const EMPTY_WASM = Uint8Array.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

const glueBytes = new TextEncoder().encode('export default function createLean() {}');
const indexBytes = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
const packRaw = new TextEncoder().encode('PACK-RAW-CONTENT');
const packCompressed = new Uint8Array([0x28, 0xb5, ...packRaw]);
const wasmCompressed = new Uint8Array([0x28, 0xb5, ...EMPTY_WASM]);

const makeAsset = (
  name: string,
  bytes: Uint8Array,
  extra: Partial<Wasm32Asset> = {},
): Wasm32Asset => ({
  name,
  key: `wasm-lean4/4.36.0/${name}`,
  bytes: bytes.byteLength,
  sha256: sha256(bytes),
  ...extra,
});

const zstdAssets = (): Wasm32Asset[] => [
  makeAsset(WASM32_GLUE, glueBytes),
  makeAsset(WASM32_WASM, wasmCompressed, {
    ranged: true,
    encoding: 'zstd',
    uncompressedBytes: EMPTY_WASM.byteLength,
    uncompressedSha256: sha256(EMPTY_WASM),
  }),
  makeAsset(WASM32_INDEX, indexBytes),
  makeAsset('lean-init-00.pack.gz.bin', packCompressed, {
    ranged: true,
    encoding: 'zstd',
    uncompressedBytes: packRaw.byteLength,
    uncompressedSha256: sha256(packRaw),
  }),
];

const makeManifest = (
  assets: Wasm32Asset[],
  cacheKey = 'zcov1',
  extra: Partial<Wasm32Manifest> = {},
): Wasm32Manifest => ({
  cacheKey,
  runtime: 'Lean 4.36.0 Init',
  primary: { label: 'R2', baseUrl: '/cdn/' },
  assets,
  ...extra,
});

const payloads = (): Record<string, Uint8Array> => ({
  [WASM32_GLUE]: glueBytes,
  [WASM32_WASM]: wasmCompressed,
  [WASM32_INDEX]: indexBytes,
  'lean-init-00.pack.gz.bin': packCompressed,
});

const fetchBySuffix = (
  payloadBySuffix: Record<string, Uint8Array>,
  missing: ReadonlySet<string> = new Set(),
) => {
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    const entry = Object.entries(payloadBySuffix).find(([name]) => url.includes(name));
    if (!entry || missing.has(entry[0])) return new Response('not found', { status: 404 });
    return new Response(entry[1] as unknown as BodyInit, {
      status: 200,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
  };
  return { fetchImpl, calls };
};

const createZstd = async () => ({
  init: async () => undefined,
  decode: (bytes: Uint8Array) => bytes.subarray(2),
});

const createCacheStub = () => {
  const entries = new Map<string, Response>();
  const cache = {
    match: vi.fn(async (url: string) => entries.get(url)?.clone()),
    put: vi.fn(async (url: string, response: Response) => {
      entries.set(url, response.clone());
    }),
    delete: vi.fn(async (url: string) => entries.delete(url)),
  };
  vi.stubGlobal('caches', { open: vi.fn(async () => cache) });
  return { entries, cache };
};

const rawWasmCacheUrl = (): string => `/wasm-lean4/lean.wasm?h=${sha256(EMPTY_WASM)}`;

const rawWasmResponse = (bytes: Uint8Array = EMPTY_WASM): Response =>
  new Response(bytes as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/wasm',
      'Content-Length': String(bytes.byteLength),
    },
  });

const createMemoryOpfs = (
  failPackWrite = false,
): {
  storage: OpfsStorageLike;
  files: Map<string, Uint8Array>;
} => {
  const files = new Map<string, Uint8Array>();
  const makeDir = (prefix: string): OpfsDirectoryHandle => ({
    async getDirectoryHandle(name) {
      return makeDir(prefix ? `${prefix}/${name}` : name);
    },
    async getFileHandle(name, opts) {
      const full = `${prefix}/${name}`;
      if (failPackWrite && opts?.create && name.endsWith('.bin')) {
        throw new Error('QuotaExceededError');
      }
      if (!opts?.create && !files.has(full)) throw new Error('NotFoundError');
      const handle: OpfsFileHandle = {
        async getFile() {
          const data = files.get(full);
          if (!data) throw new Error('NotFoundError');
          return { size: data.byteLength };
        },
        async createWritable() {
          const chunks: Uint8Array[] = [];
          return {
            async write(data) {
              const view =
                data instanceof Uint8Array
                  ? data
                  : new Uint8Array(ArrayBuffer.isView(data) ? data.buffer : data);
              chunks.push(new Uint8Array(view));
            },
            async close() {
              const total = chunks.reduce((s, c) => s + c.byteLength, 0);
              const out = new Uint8Array(total);
              let off = 0;
              for (const c of chunks) {
                out.set(c, off);
                off += c.byteLength;
              }
              files.set(full, out);
            },
          };
        },
      };
      return handle;
    },
    async removeEntry(name) {
      const target = `${prefix}/${name}`;
      for (const key of [...files.keys()]) {
        if (key === target || key.startsWith(`${target}/`)) files.delete(key);
      }
    },
    async *keys() {
      const seen = new Set<string>();
      const head = prefix ? `${prefix}/` : '';
      for (const key of files.keys()) {
        if (!key.startsWith(head)) continue;
        const part = key.slice(head.length).split('/')[0];
        if (part && !seen.has(part)) {
          seen.add(part);
          yield part;
        }
      }
    },
  });
  return {
    storage: { getDirectory: async () => makeDir('') },
    files,
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('wasm32CandidateUrls', () => {
  it('ranged 资产走 /wasm-lean4/ 供 SW 拦截并收敛到同源 CDN，跳过无 CORS 的魔搭镜像与 GitHub Release', () => {
    const manifest = makeManifest([], 'ztest', {
      fallback: { label: 'GitHub', baseUrl: 'https://github.com/Qedium/lean4-wasm/releases/' },
      mirror: {
        label: 'ModelScope',
        baseUrl: 'https://modelscope.cn/datasets/m/resolve/master/',
        prefix: 'wasm-lean4/4.36.0',
      },
    });
    const rangedAsset = {
      name: WASM32_WASM,
      key: 'wasm-lean4/4.36.0/lean.wasm.gz.bin',
      bytes: 100,
      sha256: 'a'.repeat(64),
      ranged: true,
    };
    expect(wasm32AssetUrl(manifest, rangedAsset)).toBe(
      `/wasm-lean4/${WASM32_WASM}?v=${'a'.repeat(64)}`,
    );
    for (const domestic of [false, true]) {
      const urls = wasm32CandidateUrls(manifest, rangedAsset, domestic);
      expect(urls).toEqual([
        `/wasm-lean4/${WASM32_WASM}?v=${'a'.repeat(64)}`,
        wasm32CdnUrl(manifest, rangedAsset),
      ]);
      expect(urls.some((u) => u.includes('modelscope.cn'))).toBe(false);
      expect(urls.some((u) => u.startsWith('https://github.com/'))).toBe(false);
    }
  });

  it('缺省 primary 时回退到 /cdn/，无同源候选时仍保证 CDN 兜底', () => {
    const plainAsset: Wasm32Asset = {
      name: 'notes.txt',
      key: 'wasm-lean4/4.36.0/notes.txt',
      bytes: 3,
      sha256: 'b'.repeat(64),
    };
    const defaults = makeManifest([plainAsset], 'zdefault');
    // 去掉可选字段，覆盖默认 primary / fallback 分支。
    const bare = { cacheKey: 'zdefault', runtime: 'Lean', assets: [plainAsset] } as Wasm32Manifest;
    expect(wasm32CandidateUrls(bare, plainAsset)).toEqual([wasm32CdnUrl(bare, plainAsset)]);
    expect(wasm32CandidateUrls(defaults, plainAsset)).toEqual([wasm32CdnUrl(defaults, plainAsset)]);

    const absolutePrimary = makeManifest([plainAsset], 'zabs', {
      primary: { label: 'R2', baseUrl: 'https://assets.example.com/cdn/' },
    });
    // 浏览器侧过滤跨源地址后仍追加同源 CDN。
    expect(wasm32CandidateUrls(absolutePrimary, plainAsset)).toEqual([
      wasm32CdnUrl(absolutePrimary, plainAsset),
    ]);
  });
});

describe('loadWasm32Runtime', () => {
  it('校验 SHA-256、解压 zstd、写入 OPFS 并合并 Std 扩展包（OPFS + SAB 索引）', async () => {
    const manifest = makeManifest(zstdAssets(), 'zunit1');
    const { fetchImpl } = fetchBySuffix(payloads());
    const { storage, files } = createMemoryOpfs();
    const stdIndexSab = new SharedArrayBuffer(4);
    const stdOpfsRef = {
      __opfsPack: true as const,
      dir: 'ext-wasm32',
      fileName: 'lean-std-00.pack.abc.bin',
      bytes: 128,
    };

    const runtime = await loadWasm32Runtime({
      manifest,
      fetchImpl,
      opfsStorage: storage,
      createZstd,
      extensionPacks: {
        'lean-std.index.json': stdIndexSab,
        'lean-std-00.pack': stdOpfsRef,
      },
    });

    expect(runtime.glueText).toContain('createLean');
    expect(runtime.wasmModule).toBeInstanceOf(WebAssembly.Module);
    expect(runtime.library[WASM32_INDEX]).toBeInstanceOf(Uint8Array);
    expect(runtime.library['lean-std.index.json']).toBeInstanceOf(Uint8Array);
    expect(runtime.opfsPacks?.['lean-init-00.pack']?.dir).toBe('wasm32-zunit1');
    expect(runtime.opfsPacks?.['lean-std-00.pack']).toEqual(stdOpfsRef);
    expect([...files.keys()].some((k) => k.includes('wasm32-zunit1/lean-init-00.pack'))).toBe(true);

    runtime.dispose();
    expect(Object.keys(runtime.library)).toEqual([]);
  });

  it('二次启动命中 OPFS 分片时跳过下载与解压', async () => {
    const manifest = makeManifest(zstdAssets(), 'zopfs');
    const { storage, files } = createMemoryOpfs();
    const first = await loadWasm32Runtime({
      manifest,
      fetchImpl: fetchBySuffix(payloads()).fetchImpl,
      opfsStorage: storage,
      createZstd,
    });
    first.dispose();
    expect([...files.keys()].some((k) => k.includes('lean-init-00.pack'))).toBe(true);

    const { fetchImpl, calls } = fetchBySuffix(payloads());
    const second = await loadWasm32Runtime({
      manifest,
      fetchImpl,
      opfsStorage: storage,
      createZstd,
    });

    expect(second.opfsPacks?.['lean-init-00.pack']?.dir).toBe('wasm32-zopfs');
    expect(calls.some((url) => url.includes('lean-init-00.pack'))).toBe(false);
    second.dispose();
  });

  it('OPFS 落盘失败时降级为 SharedArrayBuffer 分片，并把压缩包回填到 CacheStorage', async () => {
    const manifest = makeManifest(zstdAssets(), 'zquota');
    const { storage } = createMemoryOpfs(true);
    const { entries } = createCacheStub();
    const packAsset = zstdAssets().find((asset) => asset.name === 'lean-init-00.pack.gz.bin')!;

    const runtime = await loadWasm32Runtime({
      manifest,
      fetchImpl: fetchBySuffix(payloads()).fetchImpl,
      opfsStorage: storage,
      createZstd,
    });

    expect(runtime.opfsPacks).toBeUndefined();
    expect(runtime.library['lean-init-00.pack']).toBeInstanceOf(Uint8Array);
    expect(entries.has(wasm32CdnUrl(manifest, packAsset))).toBe(true);
    runtime.dispose();
  });

  it('启动完成后清理 OPFS 崩溃残留临时文件与过期分片', async () => {
    const manifest = makeManifest(zstdAssets(), 'zprune');
    const { storage, files } = createMemoryOpfs();
    const packAsset = zstdAssets().find((asset) => asset.name === 'lean-init-00.pack.gz.bin')!;
    const keepName = opfsPackFileName('lean-init-00.pack', packAsset.uncompressedSha256!);
    files.set(`lean-packs-v1/wasm32-zprune/${keepName}.tmp.crashed`, new Uint8Array([1]));
    files.set(
      'lean-packs-v1/wasm32-zprune/lean-old.pack.0000000000000000.bin',
      new Uint8Array([2]),
    );

    const runtime = await loadWasm32Runtime({
      manifest,
      fetchImpl: fetchBySuffix(payloads()).fetchImpl,
      opfsStorage: storage,
      createZstd,
    });

    expect(files.has(`lean-packs-v1/wasm32-zprune/${keepName}`)).toBe(true);
    expect(files.has(`lean-packs-v1/wasm32-zprune/${keepName}.tmp.crashed`)).toBe(false);
    expect(files.has('lean-packs-v1/wasm32-zprune/lean-old.pack.0000000000000000.bin')).toBe(false);
    runtime.dispose();
  });

  it('缺少解压回执或回执不匹配时拒绝启动', async () => {
    const missingReceipt = zstdAssets().map((asset) => {
      if (asset.name !== WASM32_WASM) return asset;
      const rest = { ...asset };
      delete rest.uncompressedBytes;
      delete rest.uncompressedSha256;
      return rest;
    });
    await expect(
      loadWasm32Runtime({
        manifest: makeManifest(missingReceipt, 'zmissing'),
        fetchImpl: fetchBySuffix(payloads()).fetchImpl,
        createZstd,
      }),
    ).rejects.toThrow(`wasm32 资产 ${WASM32_WASM} 缺少解压回执`);

    const badHash = zstdAssets().map((asset) =>
      asset.name === WASM32_WASM ? { ...asset, uncompressedSha256: 'f'.repeat(64) } : asset,
    );
    await expect(
      loadWasm32Runtime({
        manifest: makeManifest(badHash, 'zbad'),
        fetchImpl: fetchBySuffix(payloads()).fetchImpl,
        createZstd,
      }),
    ).rejects.toThrow(`wasm32 资产 ${WASM32_WASM} 解压后校验失败`);
  });

  it('跳过 producer-receipt.json，并下载不在库中的附录资产后丢弃', async () => {
    const notes = new TextEncoder().encode('hello');
    const manifest = makeManifest(
      [
        makeAsset(WASM32_GLUE, glueBytes),
        makeAsset(WASM32_WASM, EMPTY_WASM),
        makeAsset(WASM32_INDEX, indexBytes),
        makeAsset('producer-receipt.json', new TextEncoder().encode('{}')),
        makeAsset('notes.txt', notes),
      ],
      'zextra',
    );
    const { fetchImpl, calls } = fetchBySuffix({
      ...payloads(),
      [WASM32_WASM]: EMPTY_WASM,
      'notes.txt': notes,
    });

    const runtime = await loadWasm32Runtime({ manifest, fetchImpl });

    expect(calls.some((url) => url.includes('producer-receipt.json'))).toBe(false);
    expect(calls.some((url) => url.includes('notes.txt'))).toBe(true);
    expect(Object.keys(runtime.library)).toEqual([WASM32_INDEX]);
    runtime.dispose();
  });

  it('缺少 wasm / glue / index 任一必需资产时给出明确错误并清理已加载分片', async () => {
    const without = (name: string) => zstdAssets().filter((asset) => asset.name !== name);
    const fetchImpl = fetchBySuffix(payloads()).fetchImpl;

    await expect(
      loadWasm32Runtime({
        manifest: makeManifest(without(WASM32_WASM), 'zno-wasm'),
        fetchImpl,
        createZstd,
      }),
    ).rejects.toThrow(`wasm32 资产 ${WASM32_WASM} 缺失`);
    await expect(
      loadWasm32Runtime({
        manifest: makeManifest(without(WASM32_GLUE), 'zno-glue'),
        fetchImpl,
        createZstd,
      }),
    ).rejects.toThrow(`wasm32 资产 ${WASM32_GLUE} 缺失`);
    await expect(
      loadWasm32Runtime({
        manifest: makeManifest(without(WASM32_INDEX), 'zno-index'),
        fetchImpl,
        createZstd,
      }),
    ).rejects.toThrow(`wasm32 资产 ${WASM32_INDEX} 缺失`);
  });

  it('命中原始 wasm 缓存时直接流式编译，跳过网络下载', async () => {
    const { entries } = createCacheStub();
    entries.set(rawWasmCacheUrl(), rawWasmResponse());
    const manifest = makeManifest(zstdAssets(), 'zcached');
    const { fetchImpl, calls } = fetchBySuffix(payloads());

    const runtime = await loadWasm32Runtime({ manifest, fetchImpl, createZstd });

    expect(runtime.wasmModule).toBeInstanceOf(WebAssembly.Module);
    expect(calls.some((url) => url.includes(WASM32_WASM))).toBe(false);
    runtime.dispose();
  });

  it('缓存内容损坏时删除旧条目，重新下载后写回并编译', async () => {
    const { entries, cache } = createCacheStub();
    entries.set(rawWasmCacheUrl(), rawWasmResponse(new Uint8Array([1, 2, 3])));
    const manifest = makeManifest(zstdAssets(), 'zreput');
    const { fetchImpl, calls } = fetchBySuffix(payloads());

    const runtime = await loadWasm32Runtime({ manifest, fetchImpl, createZstd });

    expect(cache.delete).toHaveBeenCalledWith(rawWasmCacheUrl());
    expect(cache.put).toHaveBeenCalledWith(rawWasmCacheUrl(), expect.any(Response));
    expect(entries.has(rawWasmCacheUrl())).toBe(true);
    expect(calls.some((url) => url.includes(WASM32_WASM))).toBe(true);
    runtime.dispose();
  });

  it('缓存 match 抛错时静默回退下载，put 抛错时仍完成编译', async () => {
    const { cache } = createCacheStub();
    cache.match.mockRejectedValue(new Error('SecurityError'));
    cache.put.mockRejectedValue(new Error('QuotaExceededError'));
    const manifest = makeManifest(zstdAssets(), 'zcachefail');

    const runtime = await loadWasm32Runtime({
      manifest,
      fetchImpl: fetchBySuffix(payloads()).fetchImpl,
      createZstd,
    });

    expect(runtime.wasmModule).toBeInstanceOf(WebAssembly.Module);
    expect(runtime.library[WASM32_INDEX]).toBeInstanceOf(Uint8Array);
    runtime.dispose();
  });

  it('流式编译失败时回退到 WebAssembly.compile', async () => {
    const { entries } = createCacheStub();
    entries.set(rawWasmCacheUrl(), rawWasmResponse());
    vi.spyOn(WebAssembly, 'compileStreaming').mockRejectedValue(new Error('stream failed'));
    const manifest = makeManifest(zstdAssets(), 'zfellback');

    const runtime = await loadWasm32Runtime({
      manifest,
      fetchImpl: fetchBySuffix(payloads()).fetchImpl,
      createZstd,
    });

    expect(runtime.wasmModule).toBeInstanceOf(WebAssembly.Module);
    runtime.dispose();
  });

  it('Worker 池可用时由 Worker 解压 wasm 并落盘分片，结束后释放池', async () => {
    const opfsRef = {
      __opfsPack: true as const,
      dir: 'wasm32-zpool',
      fileName: 'lean-init-00.pack.123.bin',
      bytes: packRaw.byteLength,
    };
    const decode = vi.fn(async (job: { logicalName: string }) =>
      job.logicalName === WASM32_WASM ? { raw: EMPTY_WASM.slice().buffer } : { pack: opfsRef },
    );
    const dispose = vi.fn();
    const manifest = makeManifest(zstdAssets(), 'zpool');

    const runtime = await loadWasm32Runtime({
      manifest,
      fetchImpl: fetchBySuffix(payloads()).fetchImpl,
      createAssetLoaderPool: () => ({ decode, dispose }),
    });

    expect(decode).toHaveBeenCalledTimes(2);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(runtime.wasmModule).toBeInstanceOf(WebAssembly.Module);
    expect(runtime.opfsPacks?.['lean-init-00.pack']).toEqual(opfsRef);
    runtime.dispose();
  });

  it('Worker 池解压结果缺少 raw 或 pack 时报错', async () => {
    const fetchImpl = fetchBySuffix(payloads()).fetchImpl;
    const wasmOnly = zstdAssets().filter((asset) => asset.name !== 'lean-init-00.pack.gz.bin');

    await expect(
      loadWasm32Runtime({
        manifest: makeManifest(wasmOnly, 'zpoolempty'),
        fetchImpl,
        createAssetLoaderPool: () => ({ decode: vi.fn(async () => ({})), dispose: vi.fn() }),
      }),
    ).rejects.toThrow(`wasm32 资产 ${WASM32_WASM} 解压结果缺失`);

    // wasm 走明文下载，只有 pack 需要 Worker 解压；返回空结果时暴露缺失的 pack。
    const plainWasm = makeManifest(
      zstdAssets().map((asset) =>
        asset.name === WASM32_WASM ? makeAsset(WASM32_WASM, EMPTY_WASM) : asset,
      ),
      'zpoolpack',
    );
    await expect(
      loadWasm32Runtime({
        manifest: plainWasm,
        fetchImpl: fetchBySuffix({ ...payloads(), [WASM32_WASM]: EMPTY_WASM }).fetchImpl,
        createAssetLoaderPool: () => ({ decode: vi.fn(async () => ({})), dispose: vi.fn() }),
      }),
    ).rejects.toThrow('wasm32 资产 lean-init-00.pack.gz.bin 解压结果缺失');
  });

  it('Worker 池创建失败时回退主线程解压', async () => {
    const manifest = makeManifest(zstdAssets(), 'znopool');

    const runtime = await loadWasm32Runtime({
      manifest,
      fetchImpl: fetchBySuffix(payloads()).fetchImpl,
      createZstd,
      createAssetLoaderPool: () => {
        throw new Error('Worker unavailable');
      },
    });

    expect(runtime.wasmModule).toBeInstanceOf(WebAssembly.Module);
    runtime.dispose();
  });
});

describe('loadWasm32Runtime — schema-1 on-demand extensions & memory guardrails', () => {
  const MIB = 1024 * 1024;
  const enc = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));
  const chunk0Raw = new TextEncoder().encode('AESOP-CHUNK-0');
  const chunk1Raw = new TextEncoder().encode('AESOP-CHUNK-1');
  const chunk0Zst = new Uint8Array([0x28, 0xb5, ...chunk0Raw]);
  const chunk1Zst = new Uint8Array([0x28, 0xb5, ...chunk1Raw]);

  const makeOnDemandManifest = (
    cacheKey: string,
    overrides?: { chunk0UncompressedBytes?: number },
  ) => {
    const depIndex = enc({
      schema: 1,
      modules: {
        'Aesop.Base': {
          chunk: 'chunk-0',
          imports: [],
          bytes: overrides?.chunk0UncompressedBytes ?? chunk0Raw.byteLength,
          depth: 0,
        },
        'Aesop.Main': {
          chunk: 'chunk-0',
          imports: ['Aesop.Base'],
          bytes: chunk0Raw.byteLength,
          depth: 1,
        },
        'Aesop.Extra': {
          chunk: 'chunk-1',
          imports: [],
          bytes: chunk1Raw.byteLength,
          depth: 0,
        },
      },
      chunks: [
        {
          id: 'chunk-0',
          modules: ['Aesop.Base', 'Aesop.Main'],
          bytes: chunk0Raw.byteLength,
          dependsOn: [],
        },
        { id: 'chunk-1', modules: ['Aesop.Extra'], bytes: chunk1Raw.byteLength, dependsOn: [] },
      ],
    });
    const packIdx = enc({
      chunks: [
        {
          path: 'aesop-00.pack.zst',
          offset: 0,
          uncompressedBytes: chunk0Raw.byteLength,
          uncompressedSha256: sha256(chunk0Raw),
        },
        {
          path: 'aesop-01.pack.zst',
          offset: chunk0Raw.byteLength,
          uncompressedBytes: chunk1Raw.byteLength,
          uncompressedSha256: sha256(chunk1Raw),
        },
      ],
      files: [
        { path: 'Aesop/Base.olean', offset: 0, bytes: 4 },
        { path: 'Aesop/Main.olean', offset: 4, bytes: chunk0Raw.byteLength - 4 },
        { path: 'Aesop/Extra.olean', offset: chunk0Raw.byteLength, bytes: chunk1Raw.byteLength },
      ],
    });

    const manifest: Wasm32Manifest = {
      ...makeManifest(zstdAssets(), cacheKey),
      extensions: [
        {
          id: 'aesop',
          label: 'Aesop',
          mode: 'on-demand',
          requires: [],
          depIndexAsset: makeAsset('aesop-ondemand-index.json', depIndex),
          assets: [
            makeAsset('aesop.index.json', packIdx),
            makeAsset('aesop-00.pack.zst.bin', chunk0Zst, {
              encoding: 'zstd',
              uncompressedBytes: chunk0Raw.byteLength,
              uncompressedSha256: sha256(chunk0Raw),
            }),
            makeAsset('aesop-01.pack.zst.bin', chunk1Zst, {
              encoding: 'zstd',
              uncompressedBytes: chunk1Raw.byteLength,
              uncompressedSha256: sha256(chunk1Raw),
            }),
          ],
        },
      ],
    };
    return { manifest, depIndex, packIdx };
  };

  const makeOpfsFixture = (seed?: Record<string, Uint8Array>) => {
    const dirs = new Map<string, Map<string, Uint8Array>>();
    const makeDir = (name: string): OpfsDirectoryHandle => {
      if (!dirs.has(name)) dirs.set(name, new Map());
      const files = dirs.get(name)!;
      return {
        getDirectoryHandle: async (sub) => makeDir(`${name}/${sub}`),
        getFileHandle: async (fileName, opts) => {
          if (!files.has(fileName)) {
            if (!opts?.create) throw new DOMException('missing', 'NotFoundError');
            files.set(fileName, new Uint8Array());
          }
          const handle: OpfsFileHandle = {
            getFile: async () => new File([files.get(fileName)! as BlobPart], fileName),
            createWritable: async () => {
              let data = new Uint8Array();
              return {
                write: async (chunk) => {
                  data =
                    chunk instanceof Uint8Array
                      ? new Uint8Array(chunk)
                      : new Uint8Array(chunk as ArrayBuffer);
                },
                close: async () => {
                  files.set(fileName, data);
                },
                abort: async () => {},
              };
            },
          };
          return handle;
        },
        removeEntry: async (entryName) => {
          files.delete(entryName);
        },
        keys: async function* () {
          yield* files.keys();
        },
      };
    };
    if (seed) {
      for (const [dirName, content] of Object.entries(seed)) {
        const idx = dirName.lastIndexOf('/');
        const parent = dirName.slice(0, idx);
        const file = dirName.slice(idx + 1);
        if (!dirs.has(parent)) dirs.set(parent, new Map());
        dirs.get(parent)!.set(file, content);
      }
    }
    const storage: OpfsStorageLike = {
      getDirectory: async () => makeDir('root'),
    };
    return { storage, dirs };
  };

  it('resolves transitive wasm32 extension requires in dependency order', () => {
    const manifest: Wasm32Manifest = {
      ...makeManifest(zstdAssets(), 'zres'),
      extensions: [
        { id: 'std', label: 'Std', requires: [], assets: [] },
        { id: 'aesop', label: 'Aesop', mode: 'on-demand', requires: ['std'], assets: [] },
      ],
    };
    expect(resolveWasm32ExtensionIds(['aesop'], manifest)).toEqual(['std', 'aesop']);
  });

  it('downloads only closure chunks, trims PackIndex, reuses prewarmed indexes, and mounts via OPFS', async () => {
    const {
      manifest,
      depIndex: depBytes,
      packIdx: idxBytes,
    } = makeOnDemandManifest('zondemand-trim');
    const ext = manifest.extensions![0]!;

    const map: Record<string, Uint8Array> = {
      ...payloads(),
      'aesop-00.pack.zst.bin': chunk0Zst,
      'aesop-01.pack.zst.bin': chunk1Zst,
      'aesop.index.json': idxBytes,
      'aesop-ondemand-index.json': depBytes,
    };
    const { fetchImpl, calls } = fetchBySuffix(map);
    const opfs = makeOpfsFixture();
    const plans: Array<{ extensionId: string; modules: number; chunks: number }> = [];
    const customZstd = async () => ({
      init: async () => {},
      decode: (input: Uint8Array) => {
        if (input.byteLength === chunk0Zst.byteLength) return chunk0Raw;
        if (input.byteLength === chunk1Zst.byteLength) return chunk1Raw;
        return input.slice(2);
      },
    });

    const runtime = await loadWasm32Runtime({
      manifest,
      extensions: [ext.id],
      extensionPacks: {
        'aesop.index.json': idxBytes.buffer as ArrayBuffer,
        'aesop-ondemand-index.json': depBytes.buffer as ArrayBuffer,
      },
      onDemandImports: ['Aesop.Main'],
      memoryTier: 'standard',
      opfsStorage: opfs.storage,
      fetchImpl,
      createZstd: customZstd,
      onDemandPlan: (p) => plans.push(p),
    });

    // Only chunk-0 was downloaded; chunk-1 and prewarmed indexes were skipped.
    expect(calls.some((url) => url.includes('aesop-00.pack.zst.bin'))).toBe(true);
    expect(calls.some((url) => url.includes('aesop-01.pack.zst.bin'))).toBe(false);
    expect(calls.some((url) => url.includes('aesop.index.json'))).toBe(false);
    expect(calls.some((url) => url.includes('aesop-ondemand-index.json'))).toBe(false);

    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({ extensionId: 'aesop', modules: 2, chunks: 1 });
    expect(runtime.opfsPacks?.['aesop-00.pack']).toBeDefined();

    const trimmedIndex = JSON.parse(
      new TextDecoder().decode(runtime.library['aesop.index.json']),
    ) as {
      chunks: Array<{ path: string }>;
      files: Array<{ path: string }>;
    };
    expect(trimmedIndex.chunks.map((c) => c.path)).toEqual(['aesop-00.pack.zst']);
    expect(trimmedIndex.files.map((f) => f.path)).toEqual(['Aesop/Base.olean', 'Aesop/Main.olean']);
    runtime.dispose();
  });

  it('reuses OPFS-cached on-demand chunk without downloading it again', async () => {
    const { manifest, depIndex, packIdx } = makeOnDemandManifest('zondemand-reuse');
    const cachedFileName = opfsPackFileName('aesop-00.pack', sha256(chunk0Raw));
    const opfs = makeOpfsFixture({
      [`root/lean-packs-v1/wasm32-zondemand-reuse/${cachedFileName}`]: chunk0Raw,
    });
    const map: Record<string, Uint8Array> = {
      ...payloads(),
      'aesop-00.pack.zst.bin': chunk0Zst,
      'aesop-01.pack.zst.bin': chunk1Zst,
      'aesop.index.json': packIdx,
      'aesop-ondemand-index.json': depIndex,
    };
    const { fetchImpl, calls } = fetchBySuffix(map);

    const runtime = await loadWasm32Runtime({
      manifest,
      extensions: ['aesop'],
      onDemandImports: ['Aesop.Base'],
      opfsStorage: opfs.storage,
      fetchImpl,
      createZstd,
    });

    expect(calls.some((url) => url.includes('aesop-00.pack.zst.bin'))).toBe(false);
    expect(runtime.opfsPacks?.['aesop-00.pack']).toMatchObject({
      __opfsPack: true,
      fileName: cachedFileName,
      bytes: chunk0Raw.byteLength,
    });
    runtime.dispose();
  });

  it('rejects low 1 GiB mobile tier before downloading chunks when peak exceeds 800 MiB', async () => {
    const { manifest, depIndex, packIdx } = makeOnDemandManifest('zondemand-low-oom', {
      chunk0UncompressedBytes: 280 * MIB,
    });
    const ext = manifest.extensions![0]!;
    const { fetchImpl, calls } = fetchBySuffix({
      ...payloads(),
      'aesop.index.json': packIdx,
      'aesop-ondemand-index.json': depIndex,
      'aesop-00.pack.zst.bin': chunk0Zst,
    });

    let caught: unknown;
    try {
      await loadWasm32Runtime({
        manifest,
        extensions: [ext.id],
        onDemandImports: ['Aesop.Base'],
        memoryTier: 'low',
        baselineMemoryBytes: 560 * MIB, // 560 + 280 = 840 MiB > 800 MiB
        fetchImpl,
        createZstd,
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(OnDemandBudgetExceededError);
    expect((caught as OnDemandBudgetExceededError).decision).toMatchObject({
      allowed: false,
      reason: 'peak-memory-exceeded',
      arch: 'wasm32',
      tier: 'low',
      maxPeakMemoryBytes: 800 * MIB,
      estimatedPeakMemoryBytes: 840 * MIB,
    });
    expect(calls.some((url) => url.includes('aesop-00.pack.zst.bin'))).toBe(false);
  });

  it('allows low 1 GiB mobile tier when teaching-tactics + init-real + aesop subset stay within 800 MiB', async () => {
    const {
      manifest: baseManifest,
      depIndex,
      packIdx,
    } = makeOnDemandManifest('zondemand-low-ok', {
      chunk0UncompressedBytes: 32 * MIB,
    });
    const teachingIdx = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const initRealIdx = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const manifest: Wasm32Manifest = {
      ...baseManifest,
      extensions: [
        ...baseManifest.extensions!,
        {
          id: 'teaching-tactics',
          label: 'Teaching Tactics',
          mode: 'eager',
          assets: [
            {
              name: 'teaching-tactics.index.json',
              key: 'teaching-tactics.index.json',
              bytes: teachingIdx.byteLength,
              sha256: sha256(teachingIdx),
            },
          ],
        },
        {
          id: 'init-real',
          label: 'Init Real',
          mode: 'eager',
          assets: [
            {
              name: 'init-real.index.json',
              key: 'init-real.index.json',
              bytes: initRealIdx.byteLength,
              sha256: sha256(initRealIdx),
            },
          ],
        },
      ],
    };

    const { fetchImpl, calls } = fetchBySuffix({
      ...payloads(),
      'aesop.index.json': packIdx,
      'aesop-ondemand-index.json': depIndex,
      'aesop-00.pack.zst.bin': chunk0Zst,
      'teaching-tactics.index.json': teachingIdx,
      'init-real.index.json': initRealIdx,
    });

    const runtime = await loadWasm32Runtime({
      manifest,
      extensions: ['aesop', 'teaching-tactics', 'init-real'],
      onDemandImports: ['Aesop.Base'],
      memoryTier: 'low',
      baselineMemoryBytes: 512 * MIB, // 512 + 32 = 544 MiB <= 800 MiB mobile ceiling
      fetchImpl,
      createZstd,
    });

    expect(calls.some((url) => url.includes('aesop-00.pack.zst.bin'))).toBe(true);
    expect(calls.some((url) => url.includes('aesop-01.pack.zst.bin'))).toBe(false);
    expect(runtime.library['teaching-tactics.index.json']).toBeDefined();
    expect(runtime.library['init-real.index.json']).toBeDefined();
    runtime.dispose();
  });

  it('扩展包接管租约后若 prune 抛错，catch 分支仍会释放 extensionLease', async () => {
    createCacheStub();
    const { fetchImpl } = fetchBySuffix(payloads());
    const release = vi.fn(async () => undefined);
    let fileNameReads = 0;
    const badPackRef = {
      __opfsPack: true as const,
      dir: 'ext-wasm32-test',
      bytes: 16,
      get fileName(): string {
        fileNameReads += 1;
        if (fileNameReads <= 2) return 'lean-std-00.pack.bin';
        throw new Error('prune keep boom');
      },
    };
    const extensionPacks = {
      'lean-std-00.pack': badPackRef,
    };
    attachOpfsNamespaceLease(extensionPacks, { release });

    const packDir: OpfsDirectoryHandle = {
      getDirectoryHandle: async () => packDir,
      getFileHandle: async () => ({
        getFile: async () => ({
          size: packRaw.byteLength,
          arrayBuffer: async () => packRaw.slice().buffer,
        }),
        createWritable: async () => ({
          write: async () => undefined,
          close: async () => undefined,
        }),
      }),
      removeEntry: async () => undefined,
      async *keys() {},
    };
    const rootDir: OpfsDirectoryHandle = {
      getDirectoryHandle: async () => packDir,
      getFileHandle: async () => {
        throw new Error('unexpected root file');
      },
      removeEntry: async () => undefined,
    };
    const opfsStorage: OpfsStorageLike = {
      getDirectory: async () => rootDir,
    };

    const manifest = makeManifest(zstdAssets(), 'zcov-lease-catch');
    await expect(
      loadWasm32Runtime({
        manifest,
        fetchImpl,
        createZstd,
        extensionPacks,
        opfsStorage,
      }),
    ).rejects.toThrow(/prune keep boom/);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('按需扩展无匹配分片或含原型链 import 名时，不把未裁剪预热 .index.json 透传到 library', async () => {
    createCacheStub();
    const { manifest, depIndex, packIdx } = makeOnDemandManifest('zondemand-trim');
    const prewarmedIndex = new SharedArrayBuffer(packIdx.byteLength);
    new Uint8Array(prewarmedIndex).set(packIdx);
    const prewarmedDep = new SharedArrayBuffer(depIndex.byteLength);
    new Uint8Array(prewarmedDep).set(depIndex);

    const runtime = await loadWasm32Runtime({
      manifest,
      fetchImpl: fetchBySuffix(payloads()).fetchImpl,
      createZstd,
      extensions: ['aesop'],
      onDemandImports: ['toString', 'constructor'],
      extensionPacks: {
        'aesop.index.json': prewarmedIndex,
        'aesop-ondemand-index.json': prewarmedDep,
      },
    });

    expect(runtime.library['aesop.index.json']).toBeUndefined();
    runtime.dispose();
  });
});
