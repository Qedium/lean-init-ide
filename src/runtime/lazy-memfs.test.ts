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

/** 构造只关心命名空间目录 / 文件句柄行为的 OPFS 存储。 */
const syncReaderStorage = (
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

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('readSegments', () => {
  it('支持跨分片拼接、短读重试与 SharedArrayBuffer 隔离写入', () => {
    const r1 = makeMemoryReader(new Uint8Array([0, 10, 11, 12, 99]), 2);
    const r2 = makeMemoryReader(new Uint8Array([20, 21, 22]), 2);
    const segments = [
      { reader: r1, fileOffset: 1, byteLength: 3 },
      { reader: r2, fileOffset: 0, byteLength: 3 },
    ];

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

  it('SharedArrayBuffer 目标遇到 0 字节读立即停止，不无限重试', () => {
    const idle: SyncPackReader = { read: () => 0, close: () => {} };
    const sabOut = new Uint8Array(new SharedArrayBuffer(4));
    expect(readSegments([{ reader: idle, fileOffset: 0, byteLength: 4 }], 0, sabOut, 0, 4)).toBe(0);
    expect([...sabOut]).toEqual([0, 0, 0, 0]);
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

describe('createLazyStreamOps', () => {
  it('对齐 MEMFS read 与 mmap（含异常清理 contents）并透传普通节点', () => {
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

  it('原始 stream_ops 没有 mmap 时不额外提供 mmap', () => {
    const lazyOps = createLazyStreamOps({ read: () => 0 });
    expect(lazyOps.mmap).toBeUndefined();
    expect(
      lazyOps.read(
        { node: { usedBytes: 0, contents: null, stream_ops: lazyOps } },
        new Uint8Array(1),
        0,
        1,
        0,
      ),
    ).toBe(0);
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

  it('提供 heapView 时 mmap 直接将 OPFS 分片写入 Wasm 堆，避免整文件临时数组分配', () => {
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

  it('Wasm64 bigint 指针被转换为 Number 后写入堆', () => {
    const heap = new Uint8Array(4096);
    const lazyOps = createLazyStreamOps(
      { read: () => 0, mmap: () => ({ ptr: 2048n, allocated: true }) },
      () => heap,
    );
    const reader = makeMemoryReader(new Uint8Array([1, 2, 3]));
    const node: LazyMemfsNode = {
      usedBytes: 3,
      contents: null,
      stream_ops: lazyOps,
      __lazySegments: [{ reader, fileOffset: 0, byteLength: 3 }],
    };

    expect(lazyOps.mmap?.({ node }, 3, 0, 1, 1)).toEqual({ ptr: 2048n, allocated: true });
    expect([...heap.subarray(2048, 2051)]).toEqual([1, 2, 3]);
  });

  it('mmap 返回越界指针时释放分配并抛错', () => {
    const heap = new Uint8Array(64);
    const freed: number[] = [];
    const lazyOps = createLazyStreamOps(
      { read: () => 0, mmap: () => ({ ptr: 4096, allocated: true }) },
      () => heap,
      (ptr) => freed.push(ptr),
    );
    const reader = makeMemoryReader(new Uint8Array([1, 2, 3]));
    const node: LazyMemfsNode = {
      usedBytes: 3,
      contents: null,
      stream_ops: lazyOps,
      __lazySegments: [{ reader, fileOffset: 0, byteLength: 3 }],
    };

    expect(() => lazyOps.mmap?.({ node }, 3, 0, 1, 1)).toThrow(/outside the wasm heap/);
    expect(freed).toEqual([4096]);
    expect(node.contents).toBeNull();
  });
  it('negative 与 NaN position 在 read 返回 0、在 mmap 抛出 RangeError', () => {
    const reader = makeMemoryReader(new Uint8Array([1, 2, 3]));
    const lazyOps = createLazyStreamOps({
      read: () => 0,
      mmap: () => ({ ptr: 0, allocated: true }),
    });
    const node: LazyMemfsNode = {
      usedBytes: 3,
      contents: null,
      stream_ops: lazyOps,
      __lazySegments: [{ reader, fileOffset: 0, byteLength: 3 }],
    };
    const buf = new Uint8Array(3);

    expect(lazyOps.read({ node }, buf, 0, 3, -1)).toBe(0);
    expect(lazyOps.read({ node }, buf, 0, 3, Number.NaN)).toBe(0);
    expect(() => lazyOps.mmap?.({ node }, 3, -1, 1, 1)).toThrow(RangeError);
    expect(() => lazyOps.mmap?.({ node }, 3, Number.NaN, 1, 1)).toThrow(RangeError);
  });
});

describe('openOpfsSyncReader', () => {
  it('read-only 抛 TypeError 时降级 readwrite-unsafe，并在锁冲突后重试成功', async () => {
    const reader = makeMemoryReader(new Uint8Array([1, 2]));
    const calls: Array<unknown> = [];
    let attempt = 0;
    const sleep = vi.fn(async () => undefined);

    const handle = await openOpfsSyncReader(
      'wasm64',
      'a.bin',
      syncReaderStorage(async (opts) => {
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
  });

  it('Safari/Firefox 忽略 read-only 锁冲突时尝试 readwrite-unsafe 成功', async () => {
    const reader = makeMemoryReader(new Uint8Array([1, 2]));
    const unsafeModes: Array<unknown> = [];
    const unsafeHandle = await openOpfsSyncReader(
      'wasm64',
      'a.bin',
      syncReaderStorage(async (opts) => {
        unsafeModes.push(opts);
        if (opts?.mode === 'read-only') {
          throw new DOMException('exclusive lock', 'NoModificationAllowedError');
        }
        return reader;
      }),
      async () => undefined,
    );
    expect(unsafeHandle).toBe(reader);
    expect(unsafeModes).toEqual([{ mode: 'read-only' }, { mode: 'readwrite-unsafe' }]);
  });

  it('持续锁冲突重试耗尽后降级为 File.arrayBuffer 内存读器', async () => {
    const sleep = vi.fn(async () => undefined);
    const fallbackReader = await openOpfsSyncReader(
      'wasm64',
      'a.bin',
      syncReaderStorage(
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
    // 越过文件尾、负偏移或 NaN 偏移均返回 0，不会把空白数据当成真实内容。
    expect(fallbackReader.read(out, { at: 3 })).toBe(0);
    expect(fallbackReader.read(out, { at: -1 })).toBe(0);
    expect(fallbackReader.read(out, { at: Number.NaN })).toBe(0);
    fallbackReader.close();
    expect(sleep).toHaveBeenCalledTimes(5);
  });

  it('宿主 File 不支持 arrayBuffer 时重试耗尽仍透传 NoModificationAllowedError', async () => {
    await expect(
      openOpfsSyncReader(
        'wasm64',
        'a.bin',
        syncReaderStorage(async () => {
          throw new DOMException('still locked', 'NoModificationAllowedError');
        }),
        async () => undefined,
      ),
    ).rejects.toThrow('still locked');
  });

  it('未注入 sleep 时使用真实指数退避等待', async () => {
    const reader = makeMemoryReader(new Uint8Array([1, 2]));
    let calls = 0;
    const started = Date.now();
    const handle = await openOpfsSyncReader(
      'wasm64',
      'a.bin',
      syncReaderStorage(async (opts) => {
        calls += 1;
        if (calls === 1 && opts?.mode === 'read-only') {
          throw new DOMException('locked', 'NoModificationAllowedError');
        }
        if (calls === 2) throw new DOMException('locked', 'NoModificationAllowedError');
        return reader;
      }),
    );

    expect(handle).toBe(reader);
    expect(Date.now() - started).toBeGreaterThanOrEqual(15);
  });

  it('readwrite-unsafe 也因锁冲突失败时透传原始 read-only 错误', async () => {
    await expect(
      openOpfsSyncReader(
        'wasm64',
        'a.bin',
        syncReaderStorage(async (opts) => {
          if (opts?.mode === 'read-only') {
            throw new DOMException('locked', 'NoModificationAllowedError');
          }
          throw new TypeError('unsafe unsupported');
        }),
        async () => undefined,
      ),
    ).rejects.toThrow('locked');
  });

  it('非降级类异常立即透传，不做 readwrite-unsafe 重试', async () => {
    const impl = vi.fn(async () => {
      throw new DOMException('disk error', 'UnknownError');
    });
    await expect(
      openOpfsSyncReader('wasm64', 'a.bin', syncReaderStorage(impl), async () => undefined),
    ).rejects.toThrow('disk error');
    expect(impl).toHaveBeenCalledTimes(1);
  });

  it('文件句柄缺少 createSyncAccessHandle 或 OPFS 不可用时明确抛错', async () => {
    const noSyncHandle: OpfsStorageLike = {
      getDirectory: async () => ({
        getDirectoryHandle: async () => ({
          getDirectoryHandle: async () => ({
            getDirectoryHandle: async () => {
              throw new Error('unused');
            },
            getFileHandle: async () => ({ getFile: async () => ({ size: 0 }) }),
            removeEntry: async () => {},
          }),
          getFileHandle: async () => ({ getFile: async () => ({ size: 0 }) }),
          removeEntry: async () => {},
        }),
        getFileHandle: async () => {
          throw new Error('unused');
        },
        removeEntry: async () => {},
      }),
    };
    await expect(openOpfsSyncReader('wasm64', 'a.bin', noSyncHandle)).rejects.toThrow(
      /createSyncAccessHandle is unavailable/,
    );

    // 未显式传入 storage 时读取 navigator.storage。
    vi.stubGlobal('navigator', {});
    await expect(openOpfsSyncReader('wasm64', 'a.bin')).rejects.toThrow(/OPFS getDirectory/);
  });

  it('未显式传入 storage 时从 navigator.storage 打开句柄', async () => {
    const reader = makeMemoryReader(new Uint8Array([9]));
    vi.stubGlobal('navigator', { storage: syncReaderStorage(async () => reader) });
    await expect(openOpfsSyncReader('wasm64', 'a.bin')).resolves.toBe(reader);
  });
});

describe('mountLazyMemfsFile', () => {
  it('共享包装后的 stream_ops 并将节点 size 设为真实字节数', () => {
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

  it('为惰性节点装配的 stream_ops 复用同一次包装并支持按需读取', () => {
    const baseOps: LazyMemfsStreamOps = { read: () => 0 };
    const nodes = new Map<string, LazyMemfsNode>();
    const fs: LazyFsApi = {
      mkdirTree: () => {},
      writeFile: (p, data) => {
        nodes.set(p, { usedBytes: data.byteLength, contents: data, stream_ops: baseOps });
      },
      lookupPath: (p) => ({ node: nodes.get(p)! }),
    };
    const reader = makeMemoryReader(new Uint8Array([5, 6, 7]));
    mountLazyMemfsFile(
      fs,
      '/lean/lib/lean/C.olean',
      3,
      [{ reader, fileOffset: 0, byteLength: 3 }],
      new WeakMap(),
    );

    const node = nodes.get('/lean/lib/lean/C.olean')!;
    const buffer = new Uint8Array(3);
    expect(node.stream_ops.read({ node }, buffer, 0, 3, 0)).toBe(3);
    expect([...buffer]).toEqual([5, 6, 7]);
  });
});
