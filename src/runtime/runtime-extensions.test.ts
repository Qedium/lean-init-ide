import { runWithConcurrency } from './runtime-extensions';
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetCnMirrorSessionState } from '../sw/cn-mirror';
import type { OpfsDirectoryHandle, OpfsStorageLike } from './opfs-pack-store';

const sha256 = async (bytes: Uint8Array): Promise<string> => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

const enc = (obj: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(obj));

// 真实场景回归夹具：
// 1. wasm32 包含 > 2 MiB 大分片，强制走同源 Range 分片下载并汇报连续进度；
// 2. wasm64 索引 chunk.path 不带 `.bin` 且缺少 uncompressedSha256，需自动匹配清单中的 `.zst.bin` 与回执哈希。
const { rawSmall, compSmall, rawLarge, compLarge, emptyIndexBytes } = vi.hoisted(() => ({
  rawSmall: new Uint8Array([10, 20, 30, 40]),
  compSmall: new Uint8Array([1, 2, 3]),
  rawLarge: new Uint8Array([55, 66, 77, 88]),
  compLarge: new Uint8Array(2 * 1024 * 1024 + 128).fill(7),
  emptyIndexBytes: new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] })),
}));

vi.mock('../../config/lean4-runtime.json', async () => {
  const indexBytes = new TextEncoder().encode(
    JSON.stringify({
      chunks: [
        {
          path: 'lean-batteries-00.pack.gz.bin',
          offset: 0,
          uncompressedBytes: rawLarge.byteLength,
          uncompressedSha256: await (async () => {
            const c = new Uint8Array(rawLarge);
            const d = await globalThis.crypto.subtle.digest('SHA-256', c.buffer);
            return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
          })(),
        },
      ],
      files: [],
    }),
  );
  const digestOf = async (b: Uint8Array) => {
    const c = new Uint8Array(b);
    const d = await globalThis.crypto.subtle.digest('SHA-256', c.buffer);
    return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
  };
  return {
    default: {
      schemaVersion: 1,
      cacheKey: 'z-test-32',
      runtime: 'test32',
      bucket: '',
      primary: { label: 'Pages', baseUrl: '/cdn/' },
      fallback: { label: 'GitHub', baseUrl: 'https://github.com/test/' },
      mirror: { label: 'Mirror', baseUrl: 'https://mirror.example.com/', prefix: 'wasm-lean4' },
      assets: [],
      extensions: [
        {
          id: 'std',
          label: 'Std',
          requires: [],
          assets: [
            {
              name: 'lean-std.index.json',
              key: 'wasm-lean4/ext/lean-std.index.json',
              bytes: emptyIndexBytes.byteLength,
              sha256: await digestOf(emptyIndexBytes),
              contentType: 'application/json',
            },
          ],
        },
        {
          id: 'batteries',
          label: 'Batteries',
          requires: ['std'],
          assets: [
            {
              name: 'lean-batteries.index.json',
              key: 'wasm-lean4/ext/lean-batteries.index.json',
              bytes: indexBytes.byteLength,
              sha256: await digestOf(indexBytes),
              contentType: 'application/json',
            },
            {
              name: 'lean-batteries-00.pack.gz.bin',
              key: 'wasm-lean4/ext/lean-batteries-00.pack.gz.bin',
              bytes: compLarge.byteLength,
              sha256: await digestOf(compLarge),
              contentType: 'application/octet-stream',
            },
          ],
        },
      ],
    },
  };
});

vi.mock('../../config/lean4-wasm64-runtime.json', async () => {
  const digestOf = async (b: Uint8Array) => {
    const c = new Uint8Array(b);
    const d = await globalThis.crypto.subtle.digest('SHA-256', c.buffer);
    return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
  };
  const stdIdx = new TextEncoder().encode(
    JSON.stringify({
      // 还原真实线上 wasm64 索引：chunk.path 无 .bin，且条目没有 uncompressedSha256。
      chunks: [
        { path: 'lean-std-64-00.pack.zst', offset: 0, uncompressedBytes: rawSmall.byteLength },
      ],
      files: [],
    }),
  );
  const mathIdx = new TextEncoder().encode(
    JSON.stringify({
      chunks: [
        { path: 'lean-mathlib-64-00.pack.zst', offset: 0, uncompressedBytes: rawSmall.byteLength },
      ],
      files: [],
    }),
  );
  return {
    default: {
      schemaVersion: 1,
      experimental: true,
      arch: 'wasm64',
      cacheKey: 'w64-test',
      runtime: 'test64',
      bucket: '',
      primary: { label: 'Pages', baseUrl: '/cdn/' },
      fallback: { label: 'GitHub', baseUrl: 'https://github.com/test64/' },
      mirror: { label: 'Mirror', baseUrl: 'https://mirror.example.com/', prefix: 'wasm64' },
      assets: [],
      extensions: [
        {
          id: 'std',
          label: 'Std / Lean',
          requires: [],
          assets: [
            {
              name: 'lean-std-64.index.json',
              key: 'wasm64/ext/lean-std-64.index.json',
              bytes: stdIdx.byteLength,
              sha256: await digestOf(stdIdx),
              contentType: 'application/json',
            },
            {
              name: 'lean-std-64-00.pack.zst.bin',
              key: 'wasm64/ext/lean-std-64-00.pack.zst.bin',
              bytes: compSmall.byteLength,
              sha256: await digestOf(compSmall),
              contentType: 'application/octet-stream',
              encoding: 'zstd',
              uncompressedBytes: rawSmall.byteLength,
              uncompressedSha256: await digestOf(rawSmall),
            },
          ],
        },
        {
          id: 'mathlib',
          label: 'Mathlib',
          requires: ['std'],
          assets: [
            {
              name: 'lean-mathlib-64.index.json',
              key: 'wasm64/ext/lean-mathlib-64.index.json',
              bytes: mathIdx.byteLength,
              sha256: await digestOf(mathIdx),
              contentType: 'application/json',
            },
            {
              name: 'lean-mathlib-64-00.pack.zst.bin',
              key: 'wasm64/ext/lean-mathlib-64-00.pack.zst.bin',
              bytes: compSmall.byteLength,
              sha256: await digestOf(compSmall),
              contentType: 'application/octet-stream',
              encoding: 'zstd',
              uncompressedBytes: rawSmall.byteLength,
              uncompressedSha256: await digestOf(rawSmall),
            },
          ],
        },
      ],
    },
  };
});

const w32IndexBytes = enc({
  chunks: [
    {
      path: 'lean-batteries-00.pack.gz.bin',
      offset: 0,
      uncompressedBytes: rawLarge.byteLength,
      uncompressedSha256: await sha256(rawLarge),
    },
  ],
  files: [],
});
const w64StdIndexBytes = enc({
  chunks: [{ path: 'lean-std-64-00.pack.zst', offset: 0, uncompressedBytes: rawSmall.byteLength }],
  files: [],
});
const w64MathlibIndexBytes = enc({
  chunks: [
    { path: 'lean-mathlib-64-00.pack.zst', offset: 0, uncompressedBytes: rawSmall.byteLength },
  ],
  files: [],
});

const { loadExtensionPacks, extensionMirrorFirst } = await import('./runtime-extensions');

const createMockOpfs = (options?: {
  failWrites?: boolean;
  namespaces?: readonly string[];
}): {
  storage: OpfsStorageLike;
  files: Map<string, Uint8Array>;
  dirs: Set<string>;
  removedNamespaces: string[];
} => {
  const files = new Map<string, Uint8Array>();
  const dirs = new Set<string>(options?.namespaces ?? []);
  const removedNamespaces: string[] = [];
  const ensureDir = (prefix: string): OpfsDirectoryHandle => ({
    getDirectoryHandle: async (name: string) => {
      if (prefix === 'root/lean-packs-v1') dirs.add(name);
      return ensureDir(`${prefix}/${name}`);
    },
    removeEntry: async (name: string) => {
      if (prefix === 'root/lean-packs-v1') {
        dirs.delete(name);
        removedNamespaces.push(name);
      }
      for (const key of [...files.keys()]) {
        if (key.startsWith(`${prefix}/${name}/`)) files.delete(key);
      }
    },
    keys: async function* () {
      if (prefix === 'root/lean-packs-v1') {
        yield* [...dirs];
        return;
      }
      const childPrefix = `${prefix}/`;
      const children = new Set<string>();
      for (const key of files.keys()) {
        if (!key.startsWith(childPrefix)) continue;
        children.add(key.slice(childPrefix.length).split('/')[0]!);
      }
      yield* children;
    },
    getFileHandle: async (name: string, opts?: { create?: boolean }) => {
      const key = `${prefix}/${name}`;
      if (!files.has(key) && !opts?.create) throw new Error('NotFoundError');
      return {
        getFile: async () => {
          const data = files.get(key) ?? new Uint8Array();
          return {
            size: data.byteLength,
            arrayBuffer: async () =>
              data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer,
          };
        },
        createWritable: async () => {
          const chunks: Uint8Array[] = [];
          return {
            write: async (chunk: BufferSource | Blob | string) => {
              if (options?.failWrites) throw new Error('QuotaExceededError');
              if (chunk instanceof Uint8Array) chunks.push(new Uint8Array(chunk));
              else if (ArrayBuffer.isView(chunk)) {
                chunks.push(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
              }
            },
            close: async () => {
              const total = chunks.reduce((s, c) => s + c.byteLength, 0);
              const out = new Uint8Array(total);
              let off = 0;
              for (const c of chunks) {
                out.set(c, off);
                off += c.byteLength;
              }
              files.set(key, out);
            },
            abort: async () => {},
          };
        },
      };
    },
  });
  return {
    storage: { getDirectory: async () => ensureDir('root') },
    files,
    dirs,
    removedNamespaces,
  };
};

describe('extensionMirrorFirst', () => {
  it('浏览器端已剥离无 CORS 镜像直连，任何时区与偏好均返回 false', () => {
    expect(extensionMirrorFirst(null, 'zh-CN,zh;q=0.9', 'Asia/Shanghai')).toBe(false);
    expect(extensionMirrorFirst('mirror', 'en-US', 'UTC')).toBe(false);
    expect(extensionMirrorFirst('cdn', 'zh-CN', 'Asia/Shanghai')).toBe(false);
    expect(extensionMirrorFirst('github', 'zh-CN', 'Asia/Shanghai')).toBe(false);
  });
});

describe('loadExtensionPacks', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetCnMirrorSessionState();
  });

  it('无论 Asia/Shanghai 还是 UTC 时区，扩展包均只走同源 /cdn/ 且不请求跨源镜像', async () => {
    for (const timeZone of ['Asia/Shanghai', 'UTC']) {
      const opfs = createMockOpfs();
      const seenUrls: string[] = [];
      const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        seenUrls.push(url);
        if (url.startsWith('/cdn/')) {
          return new Response(new Uint8Array(emptyIndexBytes), { status: 200 });
        }
        return new Response('not found', { status: 404 });
      }) as unknown as typeof fetch;

      const timeZoneSpy = vi
        .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
        .mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);
      vi.stubGlobal('window', {});
      try {
        await loadExtensionPacks(['std'], undefined, 'wasm32', {
          opfsStorage: opfs.storage,
          fetchImpl,
          createDecoder: async () => ({ init: async () => {}, decode: () => rawSmall }),
        });
      } finally {
        timeZoneSpy.mockRestore();
        vi.unstubAllGlobals();
      }

      expect(seenUrls).toHaveLength(1);
      expect(seenUrls[0]?.startsWith('/cdn/')).toBe(true);
      expect(
        seenUrls.every(
          (url) => new URL(url, 'https://example.test').origin === 'https://example.test',
        ),
      ).toBe(true);
    }
  });

  it('wasm64 Std / Mathlib 兼容 .pack.zst 与清单 .pack.zst.bin，并使用清单 uncompressedSha256 读写 OPFS', async () => {
    const opfs = createMockOpfs();
    const seenUrls: string[] = [];
    const table: Record<string, Uint8Array> = {
      'lean-std-64.index.json': w64StdIndexBytes,
      'lean-std-64-00.pack.zst.bin': compSmall,
      'lean-mathlib-64.index.json': w64MathlibIndexBytes,
      'lean-mathlib-64-00.pack.zst.bin': compSmall,
    };
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      seenUrls.push(url);
      const name = Object.keys(table).find((k) => url.includes(k));
      if (!name) return new Response('not found', { status: 404 });
      return new Response(new Uint8Array(table[name]!), { status: 200 });
    }) as unknown as typeof fetch;

    const decoder = { init: async () => {}, decode: () => rawSmall };
    const packs = await loadExtensionPacks(['std', 'mathlib'], undefined, 'wasm64', {
      opfsStorage: opfs.storage,
      fetchImpl,
      createDecoder: async () => decoder,
    });

    const smallPrefix = (await sha256(rawSmall)).slice(0, 16);
    expect(seenUrls.some((u) => u.includes('&h='))).toBe(true);
    expect(packs['lean-std-64-00.pack']).toEqual({
      __opfsPack: true,
      dir: 'wasm64-w64-test',
      fileName: `lean-std-64-00.pack.${smallPrefix}.bin`,
      bytes: rawSmall.byteLength,
    });
    expect(packs['lean-mathlib-64-00.pack']).toEqual({
      __opfsPack: true,
      dir: 'wasm64-w64-test',
      fileName: `lean-mathlib-64-00.pack.${smallPrefix}.bin`,
      bytes: rawSmall.byteLength,
    });

    // 二次加载应直接命中 OPFS，跳过下载 .pack.zst.bin。
    seenUrls.length = 0;
    await loadExtensionPacks(['std'], undefined, 'wasm64', {
      opfsStorage: opfs.storage,
      fetchImpl,
      createDecoder: async () => decoder,
    });
    expect(seenUrls.some((u) => u.includes('lean-std-64-00.pack.zst.bin'))).toBe(false);
  });

  it('wasm64 传入自定义 options.manifest 时按 manifest.cacheKey 隔离 OPFS 命名空间', async () => {
    const opfs = createMockOpfs();
    const customManifest = {
      revision: 'w64-custom-rev',
      runtime: 'Lean 4.36.0 wasm64',
      cacheKey: 'w64-custom-override',
      bucket: 'test-bucket',
      primary: { label: 'R2', baseUrl: '/cdn/' },
      fallback: { label: 'CDN', baseUrl: '/cdn/' },
      assets: [],
      extensions: [
        {
          id: 'std' as const,
          label: 'Std',
          requires: [],
          assets: [
            {
              name: 'lean-std-64.index.json',
              key: 'wasm64/lean-std-64.index.json',
              contentType: 'application/json',
              bytes: w64StdIndexBytes.byteLength,
              sha256: await sha256(w64StdIndexBytes),
            },
            {
              name: 'lean-std-64-00.pack.zst.bin',
              key: 'wasm64/lean-std-64-00.pack.zst.bin',
              contentType: 'application/octet-stream',
              bytes: compSmall.byteLength,
              sha256: await sha256(compSmall),
              encoding: 'zstd' as const,
              uncompressedBytes: rawSmall.byteLength,
              uncompressedSha256: await sha256(rawSmall),
            },
          ],
        },
      ],
    };
    const table: Record<string, Uint8Array> = {
      'lean-std-64.index.json': w64StdIndexBytes,
      'lean-std-64-00.pack.zst.bin': compSmall,
    };
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      const name = Object.keys(table).find((k) => url.includes(k));
      if (!name) return new Response('not found', { status: 404 });
      return new Response(new Uint8Array(table[name]!), { status: 200 });
    }) as unknown as typeof fetch;

    const decoder = { init: async () => {}, decode: () => rawSmall };
    const packs = await loadExtensionPacks(['std'], undefined, 'wasm64', {
      manifest: customManifest,
      opfsStorage: opfs.storage,
      fetchImpl,
      createDecoder: async () => decoder,
    });
    const smallPrefix = (await sha256(rawSmall)).slice(0, 16);
    expect(packs['lean-std-64-00.pack']).toEqual({
      __opfsPack: true,
      dir: 'wasm64-w64-custom-override',
      fileName: `lean-std-64-00.pack.${smallPrefix}.bin`,
      bytes: rawSmall.byteLength,
    });
  });

  it('wasm32 扩展 OPFS 按 cacheKey 分区并清理旧 ext-wasm32 命名空间', async () => {
    const opfs = createMockOpfs({
      namespaces: ['ext-wasm32', 'ext-wasm32-old', 'wasm64-current'],
    });
    opfs.storage.locks = {
      request: async (name, options, callback) => {
        const mode = options.mode ?? 'exclusive';
        if (mode === 'exclusive' && options.ifAvailable) {
          await callback({ name, mode });
          return;
        }
        await callback({ name, mode });
      },
    };
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('lean-std.index.json')) {
        return new Response(new Uint8Array(emptyIndexBytes), { status: 200 });
      }
      return new Response('not found', { status: 404 });
    }) as unknown as typeof fetch;

    await loadExtensionPacks(['std'], undefined, 'wasm32', {
      opfsStorage: opfs.storage,
      fetchImpl,
      createDecoder: async () => ({ init: async () => {}, decode: () => rawSmall }),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(opfs.dirs.has('ext-wasm32-z-test-32')).toBe(true);
    expect(opfs.dirs.has('wasm64-current')).toBe(true);
    expect(opfs.dirs.has('ext-wasm32')).toBe(false);
    expect(opfs.dirs.has('ext-wasm32-old')).toBe(false);
    expect(opfs.removedNamespaces.sort()).toEqual(['ext-wasm32', 'ext-wasm32-old']);
  });

  it('sourceMode 为 cdn 时大分片跳过国内镜像解析并直接走同源 Range', async () => {
    const opfs = createMockOpfs();
    const seenUrls: string[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      seenUrls.push(url);
      if (url.includes('lean-batteries.index.json')) {
        return new Response(new Uint8Array(w32IndexBytes), { status: 200 });
      }
      const range = new Headers(init?.headers).get('Range') ?? '';
      const match = /^bytes=(\d+)-(\d+)$/.exec(range);
      if (!match) return new Response('range required', { status: 400 });
      const start = Number(match[1]);
      const end = Number(match[2]);
      return new Response(compLarge.subarray(start, end + 1), {
        status: 206,
        headers: { 'Content-Range': `bytes ${start}-${end}/${compLarge.byteLength}` },
      });
    }) as unknown as typeof fetch;

    const packs = await loadExtensionPacks(['batteries'], undefined, 'wasm32', {
      opfsStorage: opfs.storage,
      fetchImpl,
      sourceMode: 'cdn',
      createDecoder: async () => ({ init: async () => {}, decode: () => rawLarge }),
    });

    expect(packs['lean-batteries-00.pack']).toBeDefined();
    expect(seenUrls.some((url) => url.includes('mirror=1'))).toBe(false);
    expect(seenUrls.some((url) => url.includes('_cn-mirror-batch'))).toBe(false);
  });

  it('wasm64 无 OPFS 时预加载直接返回空，由运行时在 Worker 内纯内存挂载', async () => {
    const fetchImpl = vi.fn();
    const packs = await loadExtensionPacks(['std'], undefined, 'wasm64', {
      retainInMemory: false,
      opfsStorage: {
        getDirectory: async () => {
          throw new Error('quota exceeded');
        },
      },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(packs).toEqual({});
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('wasm64 预加载遇到 QuotaExceededError 时停止落盘且不抛错，剩余交给运行时内存加载', async () => {
    const opfs = createMockOpfs({ failWrites: true });
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('lean-std-64.index.json')) {
        return new Response(new Uint8Array(w64StdIndexBytes), { status: 200 });
      }
      if (url.includes('lean-std-64-00.pack.zst.bin')) {
        return new Response(new Uint8Array(compSmall), { status: 200 });
      }
      return new Response('not found', { status: 404 });
    }) as unknown as typeof fetch;

    const packs = await loadExtensionPacks(['std'], undefined, 'wasm64', {
      retainInMemory: false,
      opfsStorage: opfs.storage,
      fetchImpl,
      createDecoder: async () => ({ init: async () => {}, decode: () => rawSmall }),
    });

    // 只有索引进入了返回值；失败分片不保留 SAB，由运行时自行内存加载。
    expect(Object.keys(packs)).toEqual(['lean-std-64.index.json']);
    expect(Object.keys(packs).some((key) => key.endsWith('.pack'))).toBe(false);
  });

  it('wasm32 大分片走同源 Range 分片下载并推进实时进度；同源失败时不让镜像 CORS 掩盖真实错误', async () => {
    const opfs = createMockOpfs();
    const rangeHeaders: string[] = [];
    const ratios: number[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('lean-batteries.index.json')) {
        return new Response(new Uint8Array(w32IndexBytes), { status: 200 });
      }
      if (url.includes('mirror=1')) {
        return new Response(JSON.stringify({ url: null, reason: 'non-cn' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('lean-batteries-00.pack.gz.bin')) {
        const range = new Headers(init?.headers).get('Range') ?? '';
        rangeHeaders.push(range);
        const match = /^bytes=(\d+)-(\d+)$/.exec(range);
        if (!match) return new Response('range required', { status: 400 });
        const start = Number(match[1]);
        const end = Number(match[2]);
        return new Response(compLarge.subarray(start, end + 1), {
          status: 206,
          headers: { 'Content-Range': `bytes ${start}-${end}/${compLarge.byteLength}` },
        });
      }
      return new Response('not found', { status: 404 });
    }) as unknown as typeof fetch;

    const packs = await loadExtensionPacks(['batteries'], (ratio) => ratios.push(ratio), 'wasm32', {
      opfsStorage: opfs.storage,
      fetchImpl,
      createDecoder: async () => ({ init: async () => {}, decode: () => rawLarge }),
    });

    const largePrefix = (await sha256(rawLarge)).slice(0, 16);
    expect(rangeHeaders).toEqual(['bytes=0-2097151', 'bytes=2097152-2097279']);
    expect(ratios.some((r) => r > 0 && r < 1)).toBe(true);
    expect(ratios.at(-1)).toBe(1);
    expect(packs['lean-batteries-00.pack']).toEqual({
      __opfsPack: true,
      dir: 'ext-wasm32-z-test-32',
      fileName: `lean-batteries-00.pack.${largePrefix}.bin`,
      bytes: rawLarge.byteLength,
    });

    // 当同源 /cdn 返回 500 且镜像发生浏览器 CORS 错误时，应保留并抛出同源 HTTP 500 错误，而非镜像的 Failed to fetch。
    const failingFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.startsWith('/cdn/')) return new Response('origin error', { status: 500 });
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;

    await expect(
      loadExtensionPacks(['std'], undefined, 'wasm32', {
        opfsStorage: opfs.storage,
        fetchImpl: failingFetch,
        createDecoder: async () => ({ init: async () => {}, decode: () => rawSmall }),
      }),
    ).rejects.toThrow(/HTTP 500/);
  });

  it('显式 sourceMode 为 mirror 时大分片解析到魔搭二跳直链后走匿名 CORS 流式直连并校验 SHA-256', async () => {
    const opfs = createMockOpfs();
    const hop2 =
      'https://cdn-lfs-cn-1.modelscope.cn/prod/lfs-objects/ab/cd/batteries?auth_key=1797088861-a-0-b';
    const seen: Array<{ url: string; mode?: RequestMode; credentials?: RequestCredentials }> = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      seen.push({
        url,
        ...(init?.mode !== undefined ? { mode: init.mode } : {}),
        ...(init?.credentials !== undefined ? { credentials: init.credentials } : {}),
      });
      if (url.includes('lean-batteries.index.json')) {
        return new Response(new Uint8Array(w32IndexBytes), { status: 200 });
      }
      if (url.includes('mirror=1')) {
        return new Response(JSON.stringify({ url: hop2 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === hop2) {
        return new Response(new Uint8Array(compLarge), { status: 200 });
      }
      return new Response('unexpected', { status: 500 });
    }) as unknown as typeof fetch;

    const packs = await loadExtensionPacks(['batteries'], undefined, 'wasm32', {
      opfsStorage: opfs.storage,
      fetchImpl,
      sourceMode: 'mirror',
      createDecoder: async () => ({ init: async () => {}, decode: () => rawLarge }),
    });

    expect(packs['lean-batteries-00.pack']).toBeDefined();
    const hop2Call = seen.find((entry) => entry.url === hop2);
    expect(hop2Call).toEqual({ url: hop2, mode: 'cors', credentials: 'omit' });
  });

  it('生产主站健康直连 R2 时扩展包零调用 /cdn/ 与魔搭镜像解析端点', async () => {
    const opfs = createMockOpfs();
    const seenUrls: string[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      seenUrls.push(url);
      if (url.includes('lean-batteries.index.json')) {
        return new Response(new Uint8Array(w32IndexBytes), { status: 200 });
      }
      if (url.startsWith('https://assets.criticalthinking.de5.net/')) {
        const range = new Headers(init?.headers).get('Range') ?? '';
        const match = /^bytes=(\d+)-(\d+)$/.exec(range);
        if (!match) return new Response('range required', { status: 400 });
        const start = Number(match[1]);
        const end = Number(match[2]);
        return new Response(compLarge.subarray(start, end + 1), {
          status: 206,
          headers: { 'Content-Range': `bytes ${start}-${end}/${compLarge.byteLength}` },
        });
      }
      return new Response('unexpected', { status: 500 });
    }) as unknown as typeof fetch;

    const timeZoneSpy = vi
      .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
      .mockReturnValue({ timeZone: 'UTC' } as Intl.ResolvedDateTimeFormatOptions);
    vi.stubGlobal('location', { origin: 'https://criticalthinking.de5.net' });
    try {
      const packs = await loadExtensionPacks(['batteries'], undefined, 'wasm32', {
        opfsStorage: opfs.storage,
        fetchImpl,
        createDecoder: async () => ({ init: async () => {}, decode: () => rawLarge }),
      });
      expect(packs['lean-batteries-00.pack']).toBeDefined();
    } finally {
      timeZoneSpy.mockRestore();
      vi.unstubAllGlobals();
    }

    expect(seenUrls.some((url) => url.startsWith('/cdn/'))).toBe(false);
    expect(seenUrls.some((url) => url.includes('mirror=1'))).toBe(false);
    expect(
      seenUrls.every((url) => url.startsWith('https://assets.criticalthinking.de5.net/')),
    ).toBe(true);
  });

  it('wasm32 on-demand 扩展只预热 index 与 depIndex 并保留 depIndex 缓冲，不下载任何分片', async () => {
    const depIndexBytes = enc({
      schema: 1,
      modules: { Aesop: { chunk: 'chunk-0', imports: [], bytes: 1024, depth: 0 } },
      chunks: [{ id: 'chunk-0', modules: ['Aesop'], bytes: 1024, dependsOn: [] }],
    });
    const idxBytes = enc({
      chunks: [{ path: 'aesop-00.pack.zst', offset: 0, uncompressedBytes: rawSmall.byteLength }],
      files: [{ path: 'Aesop.olean', offset: 0, bytes: rawSmall.byteLength }],
    });
    const requested: string[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      requested.push(url);
      if (url.includes('aesop.index.json')) return new Response(new Uint8Array(idxBytes));
      if (url.includes('aesop-ondemand-index.json'))
        return new Response(new Uint8Array(depIndexBytes));
      return new Response('unexpected', { status: 404 });
    }) as unknown as typeof fetch;

    const customManifest = {
      revision: 'w32-od',
      cacheKey: 'w32-od',
      runtime: 'Lean wasm32',
      bucket: '',
      primary: { label: 'R2', baseUrl: '/cdn/' },
      fallback: { label: 'GH', baseUrl: '' },
      assets: [],
      extensions: [
        {
          id: 'aesop' as const,
          label: 'Aesop',
          mode: 'on-demand' as const,
          requires: [],
          depIndexAsset: {
            name: 'aesop-ondemand-index.json',
            key: 'wasm-lean4/aesop-ondemand-index.json',
            bytes: depIndexBytes.byteLength,
            sha256: await sha256(depIndexBytes),
            contentType: 'application/json',
          },
          assets: [
            {
              name: 'aesop.index.json',
              key: 'wasm-lean4/aesop.index.json',
              bytes: idxBytes.byteLength,
              sha256: await sha256(idxBytes),
              contentType: 'application/json',
            },
            {
              name: 'aesop-00.pack.zst.bin',
              key: 'wasm-lean4/aesop-00.pack.zst.bin',
              bytes: compSmall.byteLength,
              sha256: await sha256(compSmall),
              contentType: 'application/octet-stream',
              encoding: 'zstd',
              uncompressedBytes: rawSmall.byteLength,
              uncompressedSha256: await sha256(rawSmall),
            },
          ],
        },
      ],
    };

    const packs = await loadExtensionPacks(['aesop'], undefined, 'wasm32', {
      manifest: customManifest,
      fetchImpl,
      opfsStorage: createMockOpfs().storage,
      createDecoder: async () => ({ init: async () => {}, decode: () => rawSmall }),
    });

    expect(Object.keys(packs).sort()).toEqual(['aesop-ondemand-index.json', 'aesop.index.json']);
    expect(requested.some((url) => url.includes('aesop-00.pack'))).toBe(false);
    expect(
      JSON.parse(new TextDecoder().decode(packs['aesop-ondemand-index.json'] as ArrayBuffer)),
    ).toMatchObject({ schema: 1 });
  });

  it('获取命名空间锁后在准备阶段抛错时仍会释放 Web Lock 租约', async () => {
    const opfs = createMockOpfs();
    let released = false;
    let releaseLock: () => void = () => undefined;
    const lockReleased = new Promise<void>((resolve) => {
      releaseLock = () => {
        released = true;
        resolve();
      };
    });
    const request = vi.fn(
      async (
        name: string,
        options: { mode?: 'exclusive' | 'shared'; ifAvailable?: boolean },
        callback: (
          lock: { name: string; mode: 'exclusive' | 'shared' } | null,
        ) => void | Promise<void>,
      ) => {
        await callback({ name, mode: options.mode ?? 'shared' });
        releaseLock();
      },
    );
    opfs.storage.locks = { request };

    const opts = {
      opfsStorage: opfs.storage,
      fetchImpl: vi.fn() as unknown as typeof fetch,
      createDecoder: async () => ({ init: async () => {}, decode: () => rawSmall }),
    };
    Object.defineProperty(opts, 'sourceMode', {
      enumerable: true,
      get() {
        throw new Error('early options getter boom');
      },
    });

    await expect(loadExtensionPacks(['std'], undefined, 'wasm32', opts)).rejects.toThrow(
      'early options getter boom',
    );
    await lockReleased;
    expect(request).toHaveBeenCalledTimes(1);
    expect(released).toBe(true);
  });

  it('加载扩展包时先获取命名空间锁再打开 OPFS，且 OPFS 不可用时立即释放锁', async () => {
    const events: string[] = [];
    let released = false;
    const request = vi.fn((_name: string, _opts: unknown, cb: () => Promise<void>) => {
      events.push('lock-acquired');
      return new Promise<void>((resolve) => {
        void Promise.resolve(cb()).finally(() => {
          released = true;
          events.push('lock-released');
          resolve();
        });
      });
    });
    vi.stubGlobal('navigator', { locks: { request } });

    const failingOpfsStorage: OpfsStorageLike = {
      getDirectory: async () => {
        events.push('open-opfs');
        throw new Error('OPFS unavailable');
      },
    };

    const packs = await loadExtensionPacks(['std'], undefined, 'wasm64', {
      opfsStorage: failingOpfsStorage,
      retainInMemory: false,
      fetchImpl: vi.fn() as unknown as typeof fetch,
    });

    expect(packs).toEqual({});
    expect(events).toEqual(['lock-acquired', 'open-opfs', 'lock-released']);
    expect(released).toBe(true);
  });
});

describe('runWithConcurrency', () => {
  it('并发失败时保留首个错误且不被后续失败覆盖', async () => {
    const firstErr = new Error('first failure');
    const secondErr = new Error('second failure');
    const started: string[] = [];

    await expect(
      runWithConcurrency(['a', 'b', 'c'], 2, async (item) => {
        started.push(item);
        if (item === 'a') {
          await new Promise((r) => setTimeout(r, 5));
          throw firstErr;
        }
        if (item === 'b') {
          await new Promise((r) => setTimeout(r, 25));
          throw secondErr;
        }
      }),
    ).rejects.toBe(firstErr);

    expect(started).toEqual(['a', 'b']);
  });

  it('任务以 undefined reject 时不会静默吞掉错误并立即停止派发后续项', async () => {
    const started: string[] = [];
    let caught = false;
    let caughtValue: unknown = Symbol('not-caught');

    try {
      await runWithConcurrency(['a', 'b'], 1, async (item) => {
        started.push(item);
        if (item === 'a') {
          throw undefined;
        }
      });
    } catch (error) {
      caught = true;
      caughtValue = error;
    }

    expect(caught).toBe(true);
    expect(caughtValue).toBeUndefined();
    expect(started).toEqual(['a']);
  });
});
