import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createLazyStreamOps,
  mountLazyMemfsFile,
  OPFS_READ_CHUNK_BYTES,
  openOpfsSyncReader,
  readSegments,
  type LazyFsApi,
  type LazyMemfsNode,
  type LazyMemfsStreamOps,
  type SyncPackReader,
} from './lazy-memfs';
import { OPFS_PACK_ROOT, type OpfsStorageLike } from './opfs-pack-store';

const makeMemoryReader = (
  data: Uint8Array,
  maxPerRead = data.byteLength,
): SyncPackReader & {
  seenBuffers: ArrayBufferLike[];
  closed: boolean;
} => {
  const seenBuffers: ArrayBufferLike[] = [];
  const state = { closed: false };
  return {
    seenBuffers,
    get closed() {
      return state.closed;
    },
    read(buffer: Uint8Array, options?: { at?: number }) {
      seenBuffers.push(buffer.buffer);
      const at = options?.at ?? 0;
      const available = Math.max(0, data.byteLength - at);
      const count = Math.min(available, buffer.byteLength, maxPerRead);
      if (count > 0) buffer.set(data.subarray(at, at + count), 0);
      return count;
    },
    close() {
      state.closed = true;
    },
  };
};

describe('lazy-memfs', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('readSegments 支持跨分片拼接、短读重试与 SharedArrayBuffer 隔离写入', () => {
    const r1 = makeMemoryReader(new Uint8Array([0, 10, 11, 12, 99]), 2);
    const r2 = makeMemoryReader(new Uint8Array([20, 21, 22]), 2);
    const segments = [
      { reader: r1, fileOffset: 1, byteLength: 3 },
      { reader: r2, fileOffset: 0, byteLength: 3 },
    ];

    // 普通 ArrayBuffer 读取跨分片区间 [1..5)。
    const out = new Uint8Array(8);
    expect(readSegments(segments, 1, out, 2, 4)).toBe(4);
    expect([...out.subarray(2, 6)]).toEqual([11, 12, 20, 21]);
    expect(readSegments(segments, 0, out, 0, 0)).toBe(0);

    // 写入 SharedArrayBuffer 目标时，绝不将 SAB 传给 SyncAccessHandle.read。
    const sabOut = new Uint8Array(new SharedArrayBuffer(6));
    expect(readSegments(segments, 0, sabOut, 0, 6)).toBe(6);
    expect([...sabOut]).toEqual([10, 11, 12, 20, 21, 22]);
    expect(r1.seenBuffers.every((buf) => !(buf instanceof SharedArrayBuffer))).toBe(true);
    expect(r2.seenBuffers.every((buf) => !(buf instanceof SharedArrayBuffer))).toBe(true);

    // 底层句柄提前 EOF 时停止读取并返回真实已读字节数。
    const truncated = makeMemoryReader(new Uint8Array([1]));
    expect(
      readSegments(
        [{ reader: truncated, fileOffset: 0, byteLength: 4 }],
        0,
        new Uint8Array(4),
        0,
        4,
      ),
    ).toBe(1);
  });

  it('createLazyStreamOps 对齐 MEMFS read 与 mmap（含异常清理 contents）并透传普通节点', () => {
    const baseRead = vi.fn(() => 99);
    let capturedMmapContents: Uint8Array | null = null;
    let shouldThrowInMmap = false;
    const baseMmap = vi.fn((stream: { node: LazyMemfsNode }, length: number, position: number) => {
      capturedMmapContents = stream.node.contents ? new Uint8Array(stream.node.contents) : null;
      if (shouldThrowInMmap) throw new Error('mmap alloc failed');
      return { ptr: 1024, allocated: true, length, position };
    });
    const baseOps: LazyMemfsStreamOps = { read: baseRead, mmap: baseMmap };
    const lazyOps = createLazyStreamOps(baseOps);

    // 无 __lazySegments 时直接透传给原生 MEMFS ops。
    const normalNode: LazyMemfsNode = {
      usedBytes: 3,
      contents: new Uint8Array([1, 2, 3]),
      stream_ops: baseOps,
    };
    expect(lazyOps.read({ node: normalNode }, new Uint8Array(3), 0, 3, 0)).toBe(99);
    expect(baseRead).toHaveBeenCalledTimes(1);
    lazyOps.mmap?.({ node: normalNode }, 3, 1, 1, 0);
    expect(baseMmap).toHaveBeenCalledWith({ node: normalNode }, 3, 1, 1, 0);

    // 挂载懒读节点：按需 read、越界归零、mmap 页对齐长度 > 文件剩余字节、且用后清零 contents。
    const reader = makeMemoryReader(new Uint8Array([10, 11, 12, 13, 14]));
    const lazyNode: LazyMemfsNode = {
      usedBytes: 5,
      contents: null,
      stream_ops: lazyOps,
      __lazySegments: [{ reader, fileOffset: 0, byteLength: 5 }],
    };
    const readBuf = new Uint8Array(4);
    expect(lazyOps.read({ node: lazyNode }, readBuf, 0, 4, 2)).toBe(3);
    expect([...readBuf]).toEqual([12, 13, 14, 0]);
    expect(lazyOps.read({ node: lazyNode }, readBuf, 0, 4, 10)).toBe(0);

    const mapped = lazyOps.mmap?.({ node: lazyNode }, 4096, 2, 1, 1) as {
      ptr: number;
      position: number;
    };
    expect(mapped).toEqual({ ptr: 1024, allocated: true, length: 4096, position: 0 });
    expect([...(capturedMmapContents ?? [])]).toEqual([12, 13, 14]);
    expect(lazyNode.contents).toBeNull();

    // position 超出文件尾或 mmap 内部抛错时，依然保证 finally 清空 contents。
    lazyOps.mmap?.({ node: lazyNode }, 4096, 10, 1, 1);
    expect([...(capturedMmapContents ?? [])]).toEqual([]);
    expect(lazyNode.contents).toBeNull();

    shouldThrowInMmap = true;
    expect(() => lazyOps.mmap?.({ node: lazyNode }, 16, 0, 1, 1)).toThrow('mmap alloc failed');
    expect(lazyNode.contents).toBeNull();
  });

  it('OPFS 短读在 read 与 mmap 均显式抛错，并在 heapView mmap 失败时释放 mmapAlloc', () => {
    const heap = new Uint8Array(4096);
    const freed: number[] = [];
    const baseMmap = vi.fn(() => ({ ptr: 128, allocated: true }));
    const lazyOpsWithHeap = createLazyStreamOps(
      { read: () => 0, mmap: baseMmap },
      () => heap,
      (ptr) => freed.push(ptr),
    );
    const truncated = makeMemoryReader(new Uint8Array([1, 2]));
    const node: LazyMemfsNode = {
      usedBytes: 5,
      contents: null,
      stream_ops: lazyOpsWithHeap,
      __lazySegments: [{ reader: truncated, fileOffset: 0, byteLength: 5 }],
    };

    expect(() => lazyOpsWithHeap.read({ node }, new Uint8Array(5), 0, 5, 0)).toThrow(
      /OPFS short read/,
    );
    expect(() => lazyOpsWithHeap.mmap?.({ node }, 4096, 0, 1, 1)).toThrow(/OPFS short read/);
    expect(freed).toEqual([128]);
    expect(node.contents).toBeNull();

    // 无 heapView 路径短读也抛错。
    const lazyOpsTemp = createLazyStreamOps({ read: () => 0, mmap: baseMmap });
    expect(() => lazyOpsTemp.mmap?.({ node }, 4096, 0, 1, 1)).toThrow(/OPFS short read/);
  });

  it('提供 heapView 时 mmap 直接把 OPFS 分片读进 Wasm 堆，不再分配整文件临时数组', () => {
    const heap = new Uint8Array(4096);
    const captured: { contents: Uint8Array | null } = { contents: null };
    const baseMmap = vi.fn((stream: { node: LazyMemfsNode }, _length: number, position: number) => {
      captured.contents = stream.node.contents;
      return { ptr: 64, allocated: true, position };
    });
    const lazyOps = createLazyStreamOps({ read: () => 0, mmap: baseMmap }, () => heap);
    const reader = makeMemoryReader(new Uint8Array([10, 11, 12, 13, 14]));
    const node: LazyMemfsNode = {
      usedBytes: 5,
      contents: null,
      stream_ops: lazyOps,
      __lazySegments: [{ reader, fileOffset: 0, byteLength: 5 }],
    };

    const mapped = lazyOps.mmap?.({ node }, 4096, 2, 1, 1) as { ptr: number; allocated: boolean };
    expect(mapped).toEqual({ ptr: 64, allocated: true, position: 2 });
    // 原生 mmap 只看到空 contents（负责在堆里分配 + 零初始化），整文件 temp 不再存在。
    expect(captured.contents?.byteLength).toBe(0);
    expect([...heap.subarray(64, 67)]).toEqual([12, 13, 14]);
    expect(node.contents).toBeNull();
  });

  it('mountLazyMemfsFile 共享包装后的 stream_ops 并将节点 size 设为真实字节数', () => {
    const baseOps: LazyMemfsStreamOps = {
      read: () => 0,
      mmap: () => ({ ptr: 0, allocated: true }),
    };
    const nodes = new Map<string, LazyMemfsNode>();
    const fs: LazyFsApi = {
      mkdirTree: () => {},
      writeFile: (p, data) => {
        nodes.set(p, { usedBytes: data.byteLength, contents: data, stream_ops: baseOps });
      },
      lookupPath: (p) => ({ node: nodes.get(p)! }),
    };
    const opsCache = new WeakMap<LazyMemfsStreamOps, LazyMemfsStreamOps>();
    const reader = makeMemoryReader(new Uint8Array([1, 2, 3, 4]));
    mountLazyMemfsFile(
      fs,
      '/lean/lib/lean/A.olean',
      2,
      [{ reader, fileOffset: 0, byteLength: 2 }],
      opsCache,
    );
    mountLazyMemfsFile(
      fs,
      '/lean/lib/lean/B.olean',
      2,
      [{ reader, fileOffset: 2, byteLength: 2 }],
      opsCache,
    );

    const nodeA = nodes.get('/lean/lib/lean/A.olean')!;
    const nodeB = nodes.get('/lean/lib/lean/B.olean')!;
    expect(nodeA.usedBytes).toBe(2);
    expect(nodeA.contents).toBeNull();
    expect(nodeA.stream_ops).toBe(nodeB.stream_ops);
    expect(nodeA.stream_ops).not.toBe(baseOps);
  });

  it('openOpfsSyncReader 支持 read-only -> readwrite-unsafe 降级、锁冲突重试与 File.arrayBuffer 内存回退', async () => {
    const reader = makeMemoryReader(new Uint8Array([1, 2]));
    const calls: Array<unknown> = [];
    let attempt = 0;
    const sleep = vi.fn(async () => undefined);

    const makeStorage = (
      impl: (opts?: {
        mode?: 'read-only' | 'readwrite' | 'readwrite-unsafe';
      }) => Promise<SyncPackReader>,
      fileData?: Uint8Array,
    ): OpfsStorageLike => ({
      getDirectory: async () => ({
        getDirectoryHandle: async (name) => {
          expect([OPFS_PACK_ROOT, 'wasm64']).toContain(name);
          const getFile = async () => ({
            size: fileData?.byteLength ?? 2,
            ...(fileData
              ? {
                  arrayBuffer: async () =>
                    fileData.buffer.slice(
                      fileData.byteOffset,
                      fileData.byteOffset + fileData.byteLength,
                    ) as ArrayBuffer,
                }
              : {}),
          });
          return {
            getDirectoryHandle: async () => ({
              getDirectoryHandle: async () => {
                throw new Error('unused');
              },
              getFileHandle: async () => ({
                getFile,
                createSyncAccessHandle: impl,
              }),
              removeEntry: async () => {},
            }),
            getFileHandle: async () => ({
              getFile,
              createSyncAccessHandle: impl,
            }),
            removeEntry: async () => {},
          };
        },
        getFileHandle: async () => {
          throw new Error('unused');
        },
        removeEntry: async () => {},
      }),
    });

    // TypeError fallback（老浏览器不支持 mode 选项）+ 2 次锁冲突后成功。
    const handle = await openOpfsSyncReader(
      'wasm64',
      'a.bin',
      makeStorage(async (opts) => {
        calls.push(opts);
        if (opts?.mode === 'read-only' || opts?.mode === 'readwrite-unsafe') {
          throw new TypeError('unsupported options');
        }
        attempt += 1;
        if (attempt < 3) throw new DOMException('locked', 'NoModificationAllowedError');
        return reader;
      }),
      sleep,
    );
    expect(handle).toBe(reader);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(calls[0]).toEqual({ mode: 'read-only' });
    expect(calls[1]).toEqual({ mode: 'readwrite-unsafe' });

    // Safari/Firefox 忽略 read-only 锁冲突时，尝试 readwrite-unsafe 成功。
    const unsafeModes: Array<unknown> = [];
    const unsafeHandle = await openOpfsSyncReader(
      'wasm64',
      'a.bin',
      makeStorage(async (opts) => {
        unsafeModes.push(opts);
        if (opts?.mode === 'read-only') {
          throw new DOMException('exclusive lock', 'NoModificationAllowedError');
        }
        return reader;
      }),
      sleep,
    );
    expect(unsafeHandle).toBe(reader);
    expect(unsafeModes).toEqual([{ mode: 'read-only' }, { mode: 'readwrite-unsafe' }]);

    // 持续锁冲突重试耗尽时，优雅降级为 file.getFile().arrayBuffer() 内存读器。
    const fallbackReader = await openOpfsSyncReader(
      'wasm64',
      'a.bin',
      makeStorage(
        async () => {
          throw new DOMException('still locked', 'NoModificationAllowedError');
        },
        new Uint8Array([42, 43, 44]),
      ),
      sleep,
    );
    const out = new Uint8Array(3);
    expect(fallbackReader.read(out, { at: 0 })).toBe(3);
    expect([...out]).toEqual([42, 43, 44]);
    fallbackReader.close();

    // 若宿主 File 不支持 arrayBuffer，重试耗尽后仍透传 NoModificationAllowedError。
    await expect(
      openOpfsSyncReader(
        'wasm64',
        'a.bin',
        makeStorage(async () => {
          throw new DOMException('still locked', 'NoModificationAllowedError');
        }),
        sleep,
      ),
    ).rejects.toThrow('still locked');

    // 无 OPFS 时明确抛错以便上层捕获。
    vi.stubGlobal('navigator', {});
    await expect(openOpfsSyncReader('wasm64', 'a.bin')).rejects.toThrow(/OPFS getDirectory/);
  });

  it('单段读取超过 64 MiB 时拆成多个底层 read，避免一次性大缓冲', () => {
    const total = OPFS_READ_CHUNK_BYTES + 1;
    const data = new Uint8Array(total);
    data[0] = 1;
    data[total - 1] = 7;
    const sizes: number[] = [];
    const reader: SyncPackReader = {
      read(buffer, options) {
        sizes.push(buffer.byteLength);
        const at = options?.at ?? 0;
        const count = Math.min(buffer.byteLength, total - at);
        if (count > 0) buffer.set(data.subarray(at, at + count), 0);
        return count;
      },
      close() {},
    };
    const out = new Uint8Array(total);
    expect(readSegments([{ reader, fileOffset: 0, byteLength: total }], 0, out, 0, total)).toBe(
      total,
    );
    expect(sizes).toEqual([OPFS_READ_CHUNK_BYTES, 1]);
    expect(out[0]).toBe(1);
    expect(out[total - 1]).toBe(7);
  });
});
