// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  OPFS_PREFETCH_CHUNK_BYTES,
  PREFETCH_PARTIAL_SUFFIX,
  PrefetchQuotaError,
  runWasm64Prefetch,
  sha256HexOf,
  type PrefetchPack,
} from './wasm64-prefetch-core';
import {
  OPFS_PACK_ROOT,
  opfsPackFileName,
  type OpfsDirectoryHandle,
  type OpfsFileHandle,
  type OpfsStorageLike,
  type SyncPackReader,
} from './opfs-pack-store';

type MemFile = { bytes: Uint8Array };

const createFakeOpfs = (options: { noMove?: boolean; quota?: number; usage?: number } = {}) => {
  const dirs = new Map<string, Map<string, MemFile>>();
  const getNamespace = (name: string): Map<string, MemFile> => {
    let map = dirs.get(name);
    if (!map) {
      map = new Map();
      dirs.set(name, map);
    }
    return map;
  };

  const makeDir = (files: Map<string, MemFile>): OpfsDirectoryHandle => ({
    async getDirectoryHandle() {
      return makeDir(files);
    },
    async getFileHandle(name, opts) {
      if (!opts?.create && !files.has(name)) {
        throw new DOMException('Not found', 'NotFoundError');
      }
      const handle: OpfsFileHandle = {
        getFile: async () => ({ size: files.get(name)?.bytes.byteLength ?? 0 }),
        createSyncAccessHandle: async (): Promise<SyncPackReader> => {
          let bytes = new Uint8Array(files.get(name)?.bytes ?? new Uint8Array(0));
          return {
            read(buffer, readOptions) {
              const at = readOptions?.at ?? 0;
              const count = Math.min(buffer.byteLength, Math.max(0, bytes.byteLength - at));
              buffer.set(bytes.subarray(at, at + count));
              return count;
            },
            close() {
              files.set(name, { bytes });
            },
            // 写句柄额外方法由 runWasm64Prefetch 动态探测。
            write(buffer: Uint8Array, writeOptions?: { at?: number }) {
              const at = writeOptions?.at ?? 0;
              const end = at + buffer.byteLength;
              if (end > bytes.byteLength) {
                const next = new Uint8Array(end);
                next.set(bytes);
                bytes = next;
              }
              bytes.set(buffer, at);
              files.set(name, { bytes });
              return buffer.byteLength;
            },
            flush() {},
          } as SyncPackReader;
        },
        ...(options.noMove
          ? {}
          : {
              move: async (target: string) => {
                const current = files.get(name);
                if (!current) throw new DOMException('Not found', 'NotFoundError');
                files.set(target, { bytes: current.bytes });
                files.delete(name);
              },
            }),
      };
      return handle;
    },
    async removeEntry(name) {
      files.delete(name);
    },
    async *keys() {
      for (const key of files.keys()) yield key;
    },
  });

  const root: OpfsDirectoryHandle = {
    async getDirectoryHandle(name) {
      if (name !== OPFS_PACK_ROOT) throw new Error(`unexpected root ${name}`);
      return {
        async getDirectoryHandle(namespace) {
          return makeDir(getNamespace(namespace));
        },
        async getFileHandle() {
          throw new Error('unexpected file at pack root');
        },
        async removeEntry() {},
      };
    },
    async getFileHandle() {
      throw new Error('unexpected file at storage root');
    },
    async removeEntry() {},
  };

  const storage: OpfsStorageLike = {
    getDirectory: async () => root,
    ...(options.quota !== undefined && options.usage !== undefined
      ? { estimate: async () => ({ quota: options.quota, usage: options.usage }) }
      : {}),
  };
  return { storage, dirs };
};

const packRaw = new Uint8Array([9, 8, 7, 6, 5, 4]);
const packZst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd]);

const makePack = async (overrides: Partial<PrefetchPack> = {}): Promise<PrefetchPack> => ({
  name: 'lean-init-64-00.pack.zst.bin',
  logicalName: 'lean-init-64-00.pack',
  urls: ['/wasm-lean4-64/lean-init-64-00.pack.zst.bin'],
  bytes: packZst.byteLength,
  sha256: await sha256HexOf(packZst),
  uncompressedBytes: packRaw.byteLength,
  uncompressedSha256: await sha256HexOf(packRaw),
  ...overrides,
});

const okFetch =
  (bytes: Uint8Array): typeof fetch =>
  async () =>
    new Response(bytes as unknown as BodyInit, { status: 200 });

describe('wasm64-prefetch-core', () => {
  it('写入 .partial、读回校验后原子重命名为正式缓存文件', async () => {
    const { storage, dirs } = createFakeOpfs();
    const pack = await makePack();
    const outcome = await runWasm64Prefetch([pack], {
      namespace: 'wasm64-test',
      storage,
      fetchImpl: okFetch(packZst),
      createZstd: async () => ({ decode: () => packRaw }),
    });

    const fileName = opfsPackFileName(pack.logicalName, pack.uncompressedSha256);
    expect(outcome.failed).toEqual({});
    expect(outcome.refs[pack.logicalName]).toEqual({
      __opfsPack: true,
      dir: 'wasm64-test',
      fileName,
      bytes: packRaw.byteLength,
    });
    const files = dirs.get('wasm64-test')!;
    expect([...(files.get(fileName)?.bytes ?? [])]).toEqual([...packRaw]);
    expect(files.has(`${fileName}${PREFETCH_PARTIAL_SUFFIX}`)).toBe(false);
  });

  it('多源回退：首个源 404 时继续尝试下一个源', async () => {
    const { storage } = createFakeOpfs();
    const pack = await makePack({
      urls: ['/cdn/missing.pack', 'https://mirror.example/lean-init-64-00.pack.zst.bin'],
    });
    const calls: string[] = [];
    const fetchImpl = (async (input: unknown) => {
      const url = String(input);
      calls.push(url);
      if (url.startsWith('/')) return new Response('missing', { status: 404 });
      return new Response(packZst, { status: 200 });
    }) as typeof fetch;

    const outcome = await runWasm64Prefetch([pack], {
      namespace: 'ns',
      storage,
      fetchImpl,
      createZstd: async () => ({ decode: () => packRaw }),
    });

    expect(outcome.refs[pack.logicalName]?.bytes).toBe(packRaw.byteLength);
    expect(calls).toEqual([
      '/cdn/missing.pack',
      'https://mirror.example/lean-init-64-00.pack.zst.bin',
    ]);
  });

  it('压缩包 SHA-256 不符时记录失败，不写任何正式文件', async () => {
    const { storage, dirs } = createFakeOpfs();
    const pack = await makePack();
    const outcome = await runWasm64Prefetch([pack], {
      namespace: 'ns',
      storage,
      fetchImpl: okFetch(new Uint8Array([1, 2, 3, 4])),
      createZstd: async () => ({ decode: () => packRaw }),
    });

    expect(outcome.refs).toEqual({});
    expect(outcome.failed[pack.logicalName]).toMatch(/length|SHA-256/);
    expect(dirs.get('ns')?.size).toBe(0);
  });

  it('配额预检不足时抛 PrefetchQuotaError，交给上层回退内存路径', async () => {
    const { storage } = createFakeOpfs({ quota: 10, usage: 9 });
    const pack = await makePack();
    await expect(
      runWasm64Prefetch([pack], {
        namespace: 'ns',
        storage,
        fetchImpl: okFetch(packZst),
        createZstd: async () => ({ decode: () => packRaw }),
      }),
    ).rejects.toBeInstanceOf(PrefetchQuotaError);
  });

  it('缺少 move 能力时退化为重新写正式文件并清理 .partial', async () => {
    const { storage, dirs } = createFakeOpfs({ noMove: true });
    const pack = await makePack();
    const outcome = await runWasm64Prefetch([pack], {
      namespace: 'ns',
      storage,
      fetchImpl: okFetch(packZst),
      createZstd: async () => ({ decode: () => packRaw }),
    });

    const fileName = opfsPackFileName(pack.logicalName, pack.uncompressedSha256);
    expect(outcome.refs[pack.logicalName]?.fileName).toBe(fileName);
    expect([...(dirs.get('ns')?.get(fileName)?.bytes ?? [])]).toEqual([...packRaw]);
    expect(dirs.get('ns')?.has(`${fileName}${PREFETCH_PARTIAL_SUFFIX}`)).toBe(false);
  });

  it('启动时清理上次崩溃遗留的 .partial 文件', async () => {
    const { storage, dirs } = createFakeOpfs();
    dirs.set('ns', new Map([['stale.bin.partial', { bytes: new Uint8Array([1]) }]]));
    const pack = await makePack();
    await runWasm64Prefetch([pack], {
      namespace: 'ns',
      storage,
      fetchImpl: okFetch(packZst),
      createZstd: async () => ({ decode: () => packRaw }),
    });
    expect(dirs.get('ns')?.has('stale.bin.partial')).toBe(false);
  });

  it('空清单直接返回，不接触 OPFS', async () => {
    const outcome = await runWasm64Prefetch([], {
      namespace: 'ns',
      createZstd: async () => ({ decode: () => packRaw }),
    });
    expect(outcome).toEqual({ refs: {}, failed: {} });
  });

  it('固定 64 MiB 分片常量供 Worker 与写盘路径共用', () => {
    expect(OPFS_PREFETCH_CHUNK_BYTES).toBe(64 * 1024 * 1024);
  });
});
