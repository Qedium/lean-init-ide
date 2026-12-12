// @vitest-environment node
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  WASM32_GLUE,
  WASM32_INDEX,
  WASM32_WASM,
  loadWasm32Runtime,
  wasm32AssetUrl,
  wasm32CandidateUrls,
  wasm32CdnUrl,
  type Wasm32Manifest,
} from './lean-wasm32-runtime';
import type { OpfsDirectoryHandle, OpfsFileHandle, OpfsStorageLike } from './opfs-pack-store';

// 最小合法 Wasm 模块（仅包含 magic + version，8 字节）。
const EMPTY_WASM = Uint8Array.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

const createMemoryOpfs = (): {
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

describe('loadWasm32Runtime', () => {
  it('ranged 资产走 /wasm-lean4/ 供 SW 拦截并收敛到同源 CDN，跳过无 CORS 的魔搭镜像与 GitHub Release', () => {
    const manifest: Wasm32Manifest = {
      cacheKey: 'ztest',
      runtime: 'Lean 4.36.0 Init',
      primary: { label: 'R2', baseUrl: '/cdn/' },
      fallback: { label: 'GitHub', baseUrl: 'https://github.com/Qedium/lean4-wasm/releases/' },
      mirror: {
        label: 'ModelScope',
        baseUrl: 'https://modelscope.cn/datasets/m/resolve/master/',
        prefix: 'wasm-lean4/4.36.0',
      },
      assets: [],
    };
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

  it('校验 SHA-256、解压 zstd、写入 OPFS 并合并 Std 扩展包（OPFS + SAB 索引）', async () => {
    const glueBytes = new TextEncoder().encode('export default function createLean() {}');
    const indexBytes = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
    const packRaw = new TextEncoder().encode('PACK-RAW-CONTENT');
    // 伪压缩流：直接用前缀标识，单测 createZstd 去掉前缀即可。
    const packCompressed = new Uint8Array([0x28, 0xb5, ...packRaw]);
    const wasmCompressed = new Uint8Array([0x28, 0xb5, ...EMPTY_WASM]);

    const manifest: Wasm32Manifest = {
      cacheKey: 'zunit1',
      runtime: 'Lean 4.36.0 Init',
      primary: { label: 'R2', baseUrl: '/cdn/' },
      assets: [
        {
          name: WASM32_GLUE,
          key: 'wasm-lean4/4.36.0/lean.mjs',
          bytes: glueBytes.byteLength,
          sha256: sha256(glueBytes),
        },
        {
          name: WASM32_WASM,
          key: 'wasm-lean4/4.36.0/lean.wasm.gz.bin',
          bytes: wasmCompressed.byteLength,
          sha256: sha256(wasmCompressed),
          ranged: true,
          encoding: 'zstd',
          uncompressedBytes: EMPTY_WASM.byteLength,
          uncompressedSha256: sha256(EMPTY_WASM),
        },
        {
          name: WASM32_INDEX,
          key: 'wasm-lean4/4.36.0/lean-init.index.json',
          bytes: indexBytes.byteLength,
          sha256: sha256(indexBytes),
        },
        {
          name: 'lean-init-00.pack.gz.bin',
          key: 'wasm-lean4/4.36.0/lean-init-00.pack.gz.bin',
          bytes: packCompressed.byteLength,
          sha256: sha256(packCompressed),
          ranged: true,
          encoding: 'zstd',
          uncompressedBytes: packRaw.byteLength,
          uncompressedSha256: sha256(packRaw),
        },
      ],
    };

    const payloadBySuffix: Record<string, Uint8Array> = {
      [WASM32_GLUE]: glueBytes,
      [WASM32_WASM]: wasmCompressed,
      [WASM32_INDEX]: indexBytes,
      'lean-init-00.pack.gz.bin': packCompressed,
    };

    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      const entry = Object.entries(payloadBySuffix).find(([name]) => url.includes(name));
      if (!entry) return new Response('not found', { status: 404 });
      return new Response(entry[1] as unknown as BodyInit, {
        status: 200,
        headers: { 'Content-Type': 'application/octet-stream' },
      });
    };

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
      createZstd: async () => ({
        decode: (bytes) => bytes.subarray(2),
      }),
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
});
