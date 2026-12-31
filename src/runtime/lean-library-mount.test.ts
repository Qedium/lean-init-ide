import { describe, expect, it, vi } from 'vitest';
import type { LazyFsApi, LazyMemfsNode, SyncPackReader } from './lazy-memfs';
import {
  LIBRARY_ROOT,
  isValidLibraryPath,
  mountLibraries,
  normalizeChunkLogicalName,
  unpackLibraries,
} from './lean-library-mount';

const encodeIndex = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

const createMockFs = () => {
  const dirs = new Set<string>();
  const files = new Map<string, Uint8Array>();
  const nodes = new Map<string, LazyMemfsNode>();

  const fs: LazyFsApi = {
    mkdirTree(path: string) {
      dirs.add(path);
    },
    writeFile(path: string, data: Uint8Array) {
      files.set(path, data);
      nodes.set(path, {
        usedBytes: data.byteLength,
        contents: data,
        stream_ops: {
          read: () => 0,
        },
      });
    },
    lookupPath(path: string) {
      const node = nodes.get(path);
      if (!node) throw new Error(`missing node: ${path}`);
      return { node };
    },
  };

  return { fs, dirs, files, nodes };
};

const createMockReader = (data: Uint8Array): SyncPackReader & { closeCount: number } => {
  const reader = {
    closeCount: 0,
    read(buffer: Uint8Array, options?: { at?: number }) {
      const at = options?.at ?? 0;
      const slice = data.subarray(at, at + buffer.byteLength);
      buffer.set(slice);
      return slice.byteLength;
    },
    close() {
      reader.closeCount += 1;
    },
  };
  return reader;
};

describe('isValidLibraryPath', () => {
  it.each([
    'Init.olean',
    'Init/Prelude.olean',
    'Init/Foo.Bar.olean',
    'Init/Foo.Bar.olean.server',
    'Init/Foo.Bar.olean.private',
    'Init/Foo.ilean',
    'Mathlib/Data/Nat/Basic.ir',
    'Mathlib/Data/Nat/Basic.ir.sig',
    'Std/Data/HashMap-v1.olean',
    'Lake/Build/Module_1.olean',
  ])('接受合法库路径: %s', (path) => {
    expect(isValidLibraryPath(path)).toBe(true);
  });

  it.each([
    // .. 路径穿越
    'Init/../Mathlib.olean',
    'Init/../../etc/passwd.olean',
    '../etc/passwd.olean',
    'Init/Sub/../Leaf.olean',
    'Init/..',
    // . 当前目录段
    'Init/./Foo.olean',
    './Foo.olean',
    'Init/Sub/./Leaf.olean',
    // 绝对路径与反斜杠
    '/Init/Foo.olean',
    'Init\\Foo.olean',
    'Init\\..\\Mathlib.olean',
    // 空路径段与非法后缀
    'Init//Foo.olean',
    'Init/Foo.txt',
    'Init/Foo.olean.extra',
    'Init/.olean',
    '',
  ])('拒绝非法库路径: %s', (path) => {
    expect(isValidLibraryPath(path)).toBe(false);
  });
});

describe('normalizeChunkLogicalName', () => {
  it('剥离 .gz / .gz.bin / .zst / .zst.bin 压缩后缀', () => {
    expect(normalizeChunkLogicalName('init-64.pack.gz')).toBe('init-64.pack');
    expect(normalizeChunkLogicalName('init-64.pack.gz.bin')).toBe('init-64.pack');
    expect(normalizeChunkLogicalName('init-64.pack.zst')).toBe('init-64.pack');
    expect(normalizeChunkLogicalName('init-64.pack.zst.bin')).toBe('init-64.pack');
    expect(normalizeChunkLogicalName('init-64.pack')).toBe('init-64.pack');
    // 仅剥离末尾一次压缩后缀
    expect(normalizeChunkLogicalName('init-64.gz.zst.bin')).toBe('init-64.gz');
  });
});

describe('unpackLibraries 路径穿越防护', () => {
  it('拒绝包含 .. 或 . 段的条目，同时保留含点号的合法文件名', () => {
    const valid = unpackLibraries({
      'lean-init-64.index.json': encodeIndex({
        chunks: [{ path: 'base.zst.bin', offset: 0, uncompressedBytes: 4 }],
        files: [{ path: 'Init/Foo.Bar.olean.server', offset: 0, bytes: 4 }],
      }),
      base: new Uint8Array([1, 2, 3, 4]),
    });
    expect(valid).toEqual([
      { path: 'Init/Foo.Bar.olean.server', bytes: new Uint8Array([1, 2, 3, 4]) },
    ]);

    for (const badPath of [
      'Init/../Mathlib.olean',
      'Init/../../etc/passwd.olean',
      'Init/./Foo.olean',
      '/Init/Foo.olean',
      'Init\\Foo.olean',
      'Init//Foo.olean',
      'Init/Foo.txt',
    ]) {
      expect(() =>
        unpackLibraries({
          'lean-init-64.index.json': encodeIndex({
            chunks: [{ path: 'base.zst', offset: 0, uncompressedBytes: 4 }],
            files: [{ path: badPath, offset: 0, bytes: 4 }],
          }),
          base: new Uint8Array([1, 2, 3, 4]),
        }),
      ).toThrow(/非法/);
    }
  });
});

describe('mountLibraries', () => {
  it('index.files 乱序时执行兜底排序并正确挂载全部文件', async () => {
    const { fs, files } = createMockFs();
    const index = {
      chunks: [
        { path: 'c2.zst', offset: 4, uncompressedBytes: 4 },
        { path: 'c1.zst', offset: 0, uncompressedBytes: 4 },
      ],
      files: [
        { path: 'Init/Last.olean', offset: 6, bytes: 2 },
        { path: 'Init/Cross.olean', offset: 2, bytes: 4 },
        { path: 'Init/First.olean', offset: 0, bytes: 2 },
      ],
    };

    const readers = await mountLibraries(fs, {
      'lean-init-64.index.json': encodeIndex(index),
      c1: new Uint8Array([10, 11, 12, 13]),
      c2: new Uint8Array([14, 15, 16, 17]),
    });

    expect(readers).toEqual([]);
    expect([...files.get(`${LIBRARY_ROOT}/Init/First.olean`)!]).toEqual([10, 11]);
    expect([...files.get(`${LIBRARY_ROOT}/Init/Cross.olean`)!]).toEqual([12, 13, 14, 15]);
    expect([...files.get(`${LIBRARY_ROOT}/Init/Last.olean`)!]).toEqual([16, 17]);
  });

  it('拒绝包含 .. 或 . 路径段的条目且关闭已打开的 OPFS 句柄', async () => {
    const { fs } = createMockFs();
    const reader = createMockReader(new Uint8Array([1, 2, 3, 4]));
    const openReader = vi.fn(async () => reader);

    await expect(
      mountLibraries(
        fs,
        {
          'lean-init-64.index.json': encodeIndex({
            chunks: [{ path: 'base.zst.bin', offset: 0, uncompressedBytes: 4 }],
            files: [{ path: 'Init/../Mathlib.olean', offset: 0, bytes: 4 }],
          }),
        },
        { base: { __opfsPack: true, dir: 'packs', fileName: 'base.pack', bytes: 4 } },
        openReader,
      ),
    ).rejects.toThrow(/非法/);

    expect(openReader).toHaveBeenCalledTimes(1);
    expect(reader.closeCount).toBe(1);
  });

  it('opfsRef.bytes 与 chunk.uncompressedBytes 不一致时拒绝挂载并关闭已打开的句柄', async () => {
    const { fs } = createMockFs();
    const firstReader = createMockReader(new Uint8Array([1, 2, 3, 4]));
    const openReader = vi.fn(async () => firstReader);

    await expect(
      mountLibraries(
        fs,
        {
          'lean-init-64.index.json': encodeIndex({
            chunks: [
              { path: 'first.zst', offset: 0, uncompressedBytes: 4 },
              { path: 'second.zst', offset: 4, uncompressedBytes: 8 },
            ],
            files: [{ path: 'Init/Foo.Bar.olean', offset: 0, bytes: 4 }],
          }),
        },
        {
          first: { __opfsPack: true, dir: 'packs', fileName: 'first.pack', bytes: 4 },
          second: { __opfsPack: true, dir: 'packs', fileName: 'second.pack', bytes: 6 },
        },
        openReader,
      ),
    ).rejects.toThrow(/长度不符/);

    expect(openReader).toHaveBeenCalledTimes(1);
    expect(firstReader.closeCount).toBe(1);
  });

  it('重叠分片按先到覆盖去重，拒绝因重复计字节绕过截断校验', async () => {
    const { fs, files } = createMockFs();
    await mountLibraries(
      fs,
      {
        'lean-init-64.index.json': encodeIndex({
          chunks: [
            { path: 'first.zst', offset: 0, uncompressedBytes: 4 },
            { path: 'second.zst', offset: 2, uncompressedBytes: 4 },
          ],
          files: [{ path: 'Init/Overlap.olean', offset: 0, bytes: 6 }],
        }),
        first: new Uint8Array([10, 11, 12, 13]),
        second: new Uint8Array([92, 93, 14, 15]),
      },
      {},
    );
    expect([...files.get(`${LIBRARY_ROOT}/Init/Overlap.olean`)!]).toEqual([10, 11, 12, 13, 14, 15]);

    const { fs: fsTrunc } = createMockFs();
    await expect(
      mountLibraries(
        fsTrunc,
        {
          'lean-init-64.index.json': encodeIndex({
            chunks: [
              { path: 'a.zst', offset: 0, uncompressedBytes: 4 },
              { path: 'b.zst', offset: 2, uncompressedBytes: 2 },
            ],
            files: [{ path: 'Init/Truncated.olean', offset: 0, bytes: 6 }],
          }),
          a: new Uint8Array([1, 2, 3, 4]),
          b: new Uint8Array([3, 4]),
        },
        {},
      ),
    ).rejects.toThrow(/被截断/);
  });
});
