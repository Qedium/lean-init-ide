import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  OPFS_PACK_ROOT,
  acquireOpfsNamespaceLock,
  attachOpfsNamespaceLease,
  clearOpfsPackRoot,
  isOpfsPackRef,
  openOpfsPackStore,
  opfsPackFileName,
  pruneStaleNamespaces,
  pruneStaleWasm64Namespaces,
  releaseAttachedOpfsNamespaceLease,
  takeAttachedOpfsNamespaceLease,
  type OpfsDirectoryHandle,
  type OpfsFileHandle,
  type OpfsLockLike,
  type OpfsLockManagerLike,
  type OpfsStorageLike,
  type OpfsWritable,
} from './opfs-pack-store';

type MemFile = { bytes: Uint8Array; lastModified?: number };

const SHA = '0123456789abcdef'.repeat(4);

const createFakeOpfs = (options: { throwOnWrite?: Error; noWritable?: boolean } = {}) => {
  const dirs = new Map<string, Map<string, MemFile>>();
  const removedRoots: string[] = [];
  const removedNamespaces: string[] = [];

  const getOrCreateNamespace = (name: string): Map<string, MemFile> => {
    let map = dirs.get(name);
    if (!map) {
      map = new Map();
      dirs.set(name, map);
    }
    return map;
  };

  const makeDirHandle = (files: Map<string, MemFile>): OpfsDirectoryHandle => ({
    async getDirectoryHandle() {
      return makeDirHandle(files);
    },
    async getFileHandle(fileName, opts) {
      if (!opts?.create && !files.has(fileName)) {
        throw new DOMException('Not found', 'NotFoundError');
      }
      if (opts?.create && !files.has(fileName)) {
        files.set(fileName, { bytes: new Uint8Array(0), lastModified: Date.now() });
      }
      const handle: OpfsFileHandle = {
        getFile: async () => {
          const entry = files.get(fileName);
          return {
            size: entry?.bytes.byteLength ?? 0,
            ...(entry !== undefined ? { lastModified: entry.lastModified } : {}),
          };
        },
        ...(options.noWritable
          ? {}
          : {
              createWritable: async (): Promise<OpfsWritable> => {
                let pending = new Uint8Array(0);
                return {
                  write: async (data: BufferSource) => {
                    if (options.throwOnWrite) throw options.throwOnWrite;
                    const view =
                      data instanceof ArrayBuffer
                        ? new Uint8Array(data)
                        : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
                    pending = new Uint8Array(view);
                  },
                  close: async () => {
                    files.set(fileName, { bytes: pending, lastModified: Date.now() });
                  },
                  abort: vi.fn(async () => undefined),
                };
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

  const rootDir: OpfsDirectoryHandle = {
    async getDirectoryHandle(name) {
      if (name !== OPFS_PACK_ROOT) throw new Error(`Unexpected root child: ${name}`);
      return {
        async getDirectoryHandle(ns) {
          return makeDirHandle(getOrCreateNamespace(ns));
        },
        async getFileHandle() {
          throw new Error('not expected');
        },
        async *keys() {
          for (const key of dirs.keys()) yield key;
        },
        async removeEntry(name) {
          removedNamespaces.push(name);
          dirs.delete(name);
        },
      };
    },
    async getFileHandle() {
      throw new Error('not expected');
    },
    async removeEntry(name) {
      removedRoots.push(name);
      if (name === OPFS_PACK_ROOT) dirs.clear();
    },
  };

  const storage: OpfsStorageLike = {
    getDirectory: async () => rootDir,
  };
  return { storage, dirs, removedRoots, removedNamespaces };
};

/** 最小 Web Locks 替身：支持 shared/exclusive 竞争与 ifAvailable。 */
const createFakeLocks = (): OpfsLockManagerLike & { heldNames: () => string[] } => {
  const shared = new Map<string, number>();
  const exclusive = new Set<string>();
  const waiters: Array<() => void> = [];
  const canAcquire = (name: string, mode: 'shared' | 'exclusive'): boolean =>
    mode === 'shared'
      ? !exclusive.has(name)
      : !exclusive.has(name) && (shared.get(name) ?? 0) === 0;
  const notify = () => {
    for (const waiter of waiters.splice(0)) waiter();
  };
  const wait = () => new Promise<void>((resolve) => waiters.push(resolve));

  return {
    heldNames: () => [...exclusive, ...shared.keys()],
    async request(name, options, callback) {
      const mode = options.mode ?? 'exclusive';
      while (!canAcquire(name, mode)) {
        if (options.ifAvailable) {
          await callback(null);
          return undefined;
        }
        await wait();
      }
      if (mode === 'shared') {
        shared.set(name, (shared.get(name) ?? 0) + 1);
      } else {
        exclusive.add(name);
      }
      const lock: OpfsLockLike = { name, mode };
      try {
        await callback(lock);
      } finally {
        if (mode === 'shared') {
          const count = (shared.get(name) ?? 1) - 1;
          if (count <= 0) shared.delete(name);
          else shared.set(name, count);
        } else {
          exclusive.delete(name);
        }
        notify();
      }
      return undefined;
    },
  };
};

/** 构造只关心命名空间目录行为的 OPFS 存储，其余层级固定为空实现。 */
const packDirStorage = (dir: Partial<OpfsDirectoryHandle>): OpfsStorageLike => ({
  getDirectory: async () => ({
    getDirectoryHandle: async () => ({
      getDirectoryHandle: async () => ({
        getDirectoryHandle: async () => {
          throw new Error('unused');
        },
        getFileHandle: async () => {
          throw new Error('unused');
        },
        removeEntry: async () => {},
        ...dir,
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

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('isOpfsPackRef', () => {
  it('严格校验结构与字节数字段', () => {
    expect(isOpfsPackRef({ __opfsPack: true, dir: 'wasm64', fileName: 'a.bin', bytes: 0 })).toBe(
      true,
    );
    expect(isOpfsPackRef({ __opfsPack: true, dir: 'wasm64', fileName: 'a.bin', bytes: 128 })).toBe(
      true,
    );
    expect(isOpfsPackRef(null)).toBe(false);
    expect(isOpfsPackRef(new ArrayBuffer(8))).toBe(false);
    expect(isOpfsPackRef({ __opfsPack: true, dir: '', fileName: 'a.bin', bytes: 1 })).toBe(false);
    expect(isOpfsPackRef({ __opfsPack: true, dir: 'wasm64', fileName: 'a.bin', bytes: -1 })).toBe(
      false,
    );
    expect(isOpfsPackRef({ __opfsPack: true, dir: 'wasm64', fileName: 'a.bin', bytes: 1.5 })).toBe(
      false,
    );
  });
});

describe('opfsPackFileName', () => {
  it('对逻辑名做安全转义并附带哈希前缀', () => {
    expect(opfsPackFileName('lean-init/00.pack', 'abcdef0123456789ffff')).toBe(
      'lean-init_00.pack.abcdef0123456789.bin',
    );
  });
});

describe('openOpfsPackStore', () => {
  it('写入后可命中原尺寸，SAB 视图被隔离拷贝，尺寸不符的损坏条目自动驱逐', async () => {
    const { storage, dirs } = createFakeOpfs();
    const store = await openOpfsPackStore('wasm64-test', storage);
    expect(store).not.toBeNull();
    expect(store!.dir).toBe('wasm64-test');

    expect(await store!.has('lean-init-64-00.pack', SHA, 4)).toBeNull();

    const ref = await store!.write('lean-init-64-00.pack', SHA, new Uint8Array([1, 2, 3, 4]));
    expect(ref).toEqual({
      __opfsPack: true,
      dir: 'wasm64-test',
      fileName: opfsPackFileName('lean-init-64-00.pack', SHA),
      bytes: 4,
    });
    expect(await store!.has('lean-init-64-00.pack', SHA, 4)).toEqual(ref);

    // 尺寸不符的损坏条目会自动驱逐并返回 null。
    expect(await store!.has('lean-init-64-00.pack', SHA, 99)).toBeNull();
    expect(dirs.get('wasm64-test')?.has(ref.fileName)).toBe(false);

    // 支持写入 SharedArrayBuffer 视图，不因共享内存报错。
    const sabView = new Uint8Array(new SharedArrayBuffer(3));
    sabView.set([7, 8, 9]);
    const ref2 = await store!.write('lean-std-64-00.pack', SHA, sabView);
    expect([...(dirs.get('wasm64-test')?.get(ref2.fileName)?.bytes ?? [])]).toEqual([7, 8, 9]);
  });

  it('读取元数据或清理损坏条目失败时静默降级为未命中', async () => {
    const removeEntry = vi.fn(async () => {
      throw new Error('directory busy');
    });
    const store = await openOpfsPackStore(
      'wasm64-corrupt',
      packDirStorage({
        getFileHandle: async (name) => {
          if (name.endsWith('.writing')) {
            throw new DOMException('missing', 'NotFoundError');
          }
          return { getFile: async () => ({ size: 1 }) };
        },
        removeEntry,
      }),
    );

    expect(await store!.has('lean-init-00.pack', SHA, 4)).toBeNull();
    expect(removeEntry).toHaveBeenCalledWith(opfsPackFileName('lean-init-00.pack', SHA));

    const throwingStore = await openOpfsPackStore(
      'wasm64-unreadable',
      packDirStorage({
        getFileHandle: async () => ({
          getFile: async () => {
            throw new DOMException('vanished', 'NotFoundError');
          },
        }),
      }),
    );
    expect(await throwingStore!.has('lean-init-00.pack', SHA, 4)).toBeNull();
  });

  it('Safari 主线程无 createWritable/createSyncAccessHandle 时仍成功打开 OPFS 以便透传命名空间', async () => {
    const { storage, dirs } = createFakeOpfs({ noWritable: true });
    const fileName = opfsPackFileName('lean-init-00.pack', SHA);
    dirs.set('wasm32-safari', new Map([[fileName, { bytes: new Uint8Array([1, 2, 3]) }]]));

    vi.stubGlobal('navigator', { storage });

    const store = await openOpfsPackStore('wasm32-safari');
    expect(store).not.toBeNull();
    expect(await store!.has('lean-init-00.pack', SHA, 3)).toEqual({
      __opfsPack: true,
      dir: 'wasm32-safari',
      fileName,
      bytes: 3,
    });
  });

  it('OPFS 不可用或 getDirectory 抛错时安全降级返回 null', async () => {
    vi.stubGlobal('navigator', {});
    expect(await openOpfsPackStore('ns')).toBeNull();

    const throwingStorage: OpfsStorageLike = {
      getDirectory: async () => {
        throw new Error('SecurityError');
      },
    };
    expect(await openOpfsPackStore('ns', throwingStorage)).toBeNull();
  });

  it('无 move() 时回退到直接写目标文件，临时文件清理失败不影响写入', async () => {
    const files = new Map<string, Uint8Array>();
    const removeEntry = vi.fn(async () => {
      throw new Error('directory busy');
    });
    const store = await openOpfsPackStore(
      'ns',
      packDirStorage({
        getFileHandle: async (fileName) => {
          if (!files.has(fileName)) files.set(fileName, new Uint8Array(0));
          return {
            getFile: async () => ({ size: files.get(fileName)?.byteLength ?? 0 }),
            createWritable: async () => ({
              write: async (data: BufferSource) => {
                files.set(fileName, new Uint8Array(data as ArrayBuffer));
              },
              close: async () => undefined,
            }),
          };
        },
        removeEntry,
      }),
    );

    const ref = await store!.write('lean-init-00.pack', SHA, new Uint8Array([1, 2]));
    expect(ref.bytes).toBe(2);
    // 探测到 move 缺失后清理临时文件（即使删除失败也继续写目标文件）。
    expect(removeEntry).toHaveBeenCalledWith(expect.stringContaining(`${ref.fileName}.tmp.`));
    expect(files.has(ref.fileName)).toBe(true);
    expect([...(files.get(ref.fileName) ?? [])]).toEqual([1, 2]);
  });

  it('write 失败会中止流并向上抛错，缺少 createWritable 时拒绝写入', async () => {
    const failing = createFakeOpfs({ throwOnWrite: new Error('QuotaExceededError') });
    const storeFail = await openOpfsPackStore('ns', failing.storage);
    await expect(storeFail!.write('a.pack', 'a'.repeat(64), new Uint8Array([1]))).rejects.toThrow(
      'QuotaExceededError',
    );

    const noWritable = createFakeOpfs({ noWritable: true });
    const storeReadOnly = await openOpfsPackStore('ns', noWritable.storage);
    await expect(
      storeReadOnly!.write('a.pack', 'a'.repeat(64), new Uint8Array([1])),
    ).rejects.toThrow(/createWritable/);
  });

  it('配额满时中止 writable 并清理临时文件后再抛出', async () => {
    const files = new Map<string, Uint8Array>();
    const removeEntry = vi.fn(async (name: string) => {
      void name;
      throw new Error('directory busy');
    });
    const abort = vi.fn(async () => {
      throw new Error('abort failed');
    });
    const store = await openOpfsPackStore(
      'ns',
      packDirStorage({
        getFileHandle: async (fileName) => {
          if (!files.has(fileName)) files.set(fileName, new Uint8Array(0));
          return {
            getFile: async () => ({ size: files.get(fileName)?.byteLength ?? 0 }),
            move: async (newName: string) => {
              const data = files.get(fileName);
              if (data) files.set(newName, data);
              files.delete(fileName);
            },
            createWritable: async () => ({
              write: async () => {
                throw new DOMException('quota', 'QuotaExceededError');
              },
              close: async () => undefined,
              abort,
            }),
          };
        },
        removeEntry,
      }),
    );

    await expect(store!.write('big.pack', SHA, new Uint8Array([1]))).rejects.toThrow('quota');
    expect(abort).toHaveBeenCalledTimes(1);
    const target = opfsPackFileName('big.pack', SHA);
    expect(removeEntry).toHaveBeenCalledWith(expect.stringContaining(`${target}.tmp.`));
    // 清理失败时临时文件残留，但绝不让清理错误覆盖配额错误。
    expect(files.size).toBe(1);
  });

  it('原子 move 失败时清理临时文件并透传错误', async () => {
    const files = new Map<string, Uint8Array>();
    const removeEntry = vi.fn(async (name: string) => {
      void name;
      throw new Error('directory busy');
    });
    const store = await openOpfsPackStore(
      'ns',
      packDirStorage({
        getFileHandle: async (fileName) => {
          if (!files.has(fileName)) files.set(fileName, new Uint8Array(0));
          return {
            getFile: async () => ({ size: files.get(fileName)?.byteLength ?? 0 }),
            move: async () => {
              throw new DOMException('locked', 'NoModificationAllowedError');
            },
            createWritable: async () => ({
              write: async (data: BufferSource) => {
                files.set(fileName, new Uint8Array(data as ArrayBuffer));
              },
              close: async () => undefined,
            }),
          };
        },
        removeEntry,
      }),
    );

    await expect(store!.write('a.pack', SHA, new Uint8Array([1]))).rejects.toThrow('locked');
    expect(removeEntry).toHaveBeenCalledTimes(1);
    expect([...files.keys()][0]).toContain('.tmp.');
  });

  it('move 可用但缺少 createWritable 时清理临时文件并拒绝写入', async () => {
    const removeEntry = vi.fn(async () => {
      throw new Error('directory busy');
    });
    const store = await openOpfsPackStore(
      'ns',
      packDirStorage({
        getFileHandle: async () => ({
          getFile: async () => ({ size: 0 }),
          move: async () => undefined,
        }),
        removeEntry,
      }),
    );

    await expect(store!.write('a.pack', SHA, new Uint8Array([1]))).rejects.toThrow(
      /createWritable/,
    );
    expect(removeEntry).toHaveBeenCalledTimes(1);
  });

  it('SyncAccessHandle 缺少 write/truncate 时关闭句柄并回退 createWritable', async () => {
    const files = new Map<string, Uint8Array>();
    const close = vi.fn(() => {
      throw new DOMException('already closed', 'InvalidStateError');
    });
    const store = await openOpfsPackStore(
      'ns',
      packDirStorage({
        getFileHandle: async (fileName) => {
          if (!files.has(fileName)) files.set(fileName, new Uint8Array(0));
          return {
            getFile: async () => ({ size: files.get(fileName)?.byteLength ?? 0 }),
            createSyncAccessHandle: async () => ({ read: () => 0, close }),
            createWritable: async () => ({
              write: async (data: BufferSource) => {
                files.set(fileName, new Uint8Array(data as ArrayBuffer));
              },
              close: async () => undefined,
            }),
          };
        },
      }),
    );

    const ref = await store!.write('a.pack', SHA, new Uint8Array([4, 5]));
    // 目标文件句柄与回退模式 `.ready` 标记句柄各关闭一次。
    expect(close).toHaveBeenCalledTimes(2);
    expect([...(files.get(ref.fileName) ?? [])]).toEqual([4, 5]);
    expect(files.has(`${ref.fileName}.ready`)).toBe(true);
  });

  it('SyncAccessHandle 写 0 字节时中止并清理残片', async () => {
    const removeEntry = vi.fn(async () => {
      throw new Error('directory busy');
    });
    const store = await openOpfsPackStore(
      'ns',
      packDirStorage({
        getFileHandle: async () => ({
          getFile: async () => ({ size: 0 }),
          createSyncAccessHandle: async () => ({
            read: () => 0,
            truncate: () => undefined,
            write: () => 0,
            close: () => undefined,
          }),
          createWritable: async () => ({
            write: async () => undefined,
            close: async () => undefined,
          }),
        }),
        removeEntry,
      }),
    );

    const target = opfsPackFileName('a.pack', SHA);
    await expect(store!.write('a.pack', SHA, new Uint8Array([1]))).rejects.toThrow(
      /returned 0 bytes/,
    );
    // 探测临时文件后清理一次，回退写前清理旧 `.ready` 一次、重建 `.writing` 前清理旧标记一次，写失败后再清理残片与 `.writing` 各一次。
    expect(removeEntry).toHaveBeenCalledTimes(5);
    expect(removeEntry).toHaveBeenCalledWith(`${target}.ready`);
    expect(removeEntry).toHaveBeenCalledWith(target);
    expect(removeEntry).toHaveBeenCalledWith(`${target}.writing`);
  });

  it('Dedicated Worker 存在 SyncAccessHandle + move() 时先写临时文件再原子重命名，失败时安全关闭并清理临时文件', async () => {
    const files = new Map<string, Uint8Array>();
    const events: string[] = [];
    let failOnSecondChunk = false;
    let throwOnClose = false;

    const makeAtomicSyncStorage = (): OpfsStorageLike => ({
      getDirectory: async () => ({
        getDirectoryHandle: async () => ({
          getDirectoryHandle: async () => ({
            getDirectoryHandle: async () => {
              throw new Error('unused');
            },
            getFileHandle: async (fileName) => {
              if (!files.has(fileName)) files.set(fileName, new Uint8Array(0));
              return {
                getFile: async () => ({ size: files.get(fileName)?.byteLength ?? 0 }),
                move: async (newName: string) => {
                  events.push(`move:${newName}`);
                  const data = files.get(fileName);
                  if (data) files.set(newName, data);
                  files.delete(fileName);
                },
                createSyncAccessHandle: async () => ({
                  read: () => 0,
                  truncate: (size: number) => {
                    events.push(`truncate:${size}`);
                    files.set(fileName, new Uint8Array(size));
                  },
                  write: (data: BufferSource, opts?: { at?: number }) => {
                    const view =
                      data instanceof ArrayBuffer
                        ? new Uint8Array(data)
                        : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
                    const at = opts?.at ?? 0;
                    if (failOnSecondChunk && at > 0) throw new Error('sync disk full');
                    // 刻意每次只接收 2 字节，覆盖分段 while 循环。
                    const chunkLen = Math.min(2, view.byteLength);
                    const prev = files.get(fileName) ?? new Uint8Array(0);
                    const next = new Uint8Array(Math.max(prev.byteLength, at + chunkLen));
                    next.set(prev);
                    next.set(view.subarray(0, chunkLen), at);
                    files.set(fileName, next);
                    events.push(`write:${at}+${chunkLen}`);
                    return chunkLen;
                  },
                  flush: () => {
                    events.push('flush');
                  },
                  close: () => {
                    events.push('close');
                    if (throwOnClose) throw new Error('close failed');
                  },
                }),
              };
            },
            removeEntry: async (name: string) => {
              events.push(`remove:${name}`);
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

    const store = await openOpfsPackStore('worker-sync', makeAtomicSyncStorage());
    const ref = await store!.write('lean-init-00.pack', SHA, new Uint8Array([1, 2, 3, 4, 5]));
    expect([...(files.get(ref.fileName) ?? [])]).toEqual([1, 2, 3, 4, 5]);
    expect(files.size).toBe(1);
    expect(events).toEqual([
      'truncate:0',
      'write:0+2',
      'write:2+2',
      'write:4+1',
      'flush',
      'close',
      `move:${ref.fileName}`,
    ]);

    // 写入失败且 sync.close() 也抛错时，仍能清理临时文件并透传原始写入错误。
    events.length = 0;
    failOnSecondChunk = true;
    throwOnClose = true;
    await expect(
      store!.write('lean-init-01.pack', SHA, new Uint8Array([9, 8, 7, 6])),
    ).rejects.toThrow('sync disk full');
    const failedFileName = opfsPackFileName('lean-init-01.pack', SHA);
    expect(files.has(failedFileName)).toBe(false);
    expect([...files.keys()].some((k) => k.includes('.tmp.'))).toBe(false);
    expect(events).toContain('close');
    expect(events.some((e) => e.startsWith(`remove:${failedFileName}.tmp.`))).toBe(true);
  });

  it('prune 保留指定集合、清理多余条目与崩溃残留临时文件，缺 keys 或遍历/删除抛错时静默返回', async () => {
    const { storage, dirs } = createFakeOpfs();
    const store = await openOpfsPackStore('wasm64-prune', storage);
    const keep = await store!.write('keep.pack', SHA, new Uint8Array([1]));
    const stale = await store!.write('stale.pack', SHA, new Uint8Array([2]));
    const crashedTemp = `${keep.fileName}.tmp.crashed`;
    dirs.get('wasm64-prune')?.set(crashedTemp, { bytes: new Uint8Array([3]) });

    await store!.prune(new Set([keep.fileName]));
    expect(dirs.get('wasm64-prune')?.has(keep.fileName)).toBe(true);
    expect(dirs.get('wasm64-prune')?.has(stale.fileName)).toBe(false);
    expect(dirs.get('wasm64-prune')?.has(crashedTemp)).toBe(false);

    const noKeys = await openOpfsPackStore('wasm64-nokeys', packDirStorage({}));
    await expect(noKeys!.prune(new Set())).resolves.toBeUndefined();

    const throwingKeys = await openOpfsPackStore(
      'wasm64-throw',
      packDirStorage({
        keys: () => ({
          [Symbol.asyncIterator]() {
            throw new Error('directory vanished');
          },
        }),
      }),
    );
    await expect(throwingKeys!.prune(new Set())).resolves.toBeUndefined();

    const rejectingRemove = vi.fn(async () => {
      throw new Error('busy');
    });
    const rejectingStore = await openOpfsPackStore(
      'wasm64-busy',
      packDirStorage({
        keys: async function* () {
          yield 'orphan.pack.bin';
        },
        removeEntry: rejectingRemove,
      }),
    );
    await expect(rejectingStore!.prune(new Set())).resolves.toBeUndefined();
    expect(rejectingRemove).toHaveBeenCalledWith('orphan.pack.bin');
  });

  it('createSyncAccessHandle 抛错时：原子模式清理临时文件，非原子模式保留已有目标文件', async () => {
    const atomicFiles = new Map<string, Uint8Array>();
    const atomicStore = await openOpfsPackStore(
      'ns-sync-init-atomic',
      packDirStorage({
        getFileHandle: async (fileName) => {
          if (!atomicFiles.has(fileName)) atomicFiles.set(fileName, new Uint8Array(0));
          return {
            getFile: async () => ({ size: atomicFiles.get(fileName)?.byteLength ?? 0 }),
            move: async () => undefined,
            createSyncAccessHandle: async () => {
              throw new Error('sync handle blocked');
            },
          };
        },
        removeEntry: async (name) => {
          atomicFiles.delete(name);
        },
      }),
    );

    await expect(atomicStore!.write('a.pack', SHA, new Uint8Array([1, 2]))).rejects.toThrow(
      'sync handle blocked',
    );
    expect(atomicFiles.size).toBe(0);

    const fileName = opfsPackFileName('a.pack', SHA);
    const nonAtomicFiles = new Map<string, Uint8Array>([[fileName, new Uint8Array([9, 8, 7])]]);
    const nonAtomicStore = await openOpfsPackStore(
      'ns-sync-init-nonatomic',
      packDirStorage({
        getFileHandle: async (name) => {
          if (!nonAtomicFiles.has(name)) nonAtomicFiles.set(name, new Uint8Array(0));
          return {
            getFile: async () => ({ size: nonAtomicFiles.get(name)?.byteLength ?? 0 }),
            createSyncAccessHandle: async () => {
              throw new Error('sync handle blocked');
            },
          };
        },
        removeEntry: async (name) => {
          nonAtomicFiles.delete(name);
        },
      }),
    );

    await expect(nonAtomicStore!.write('a.pack', SHA, new Uint8Array([1, 2]))).rejects.toThrow(
      'sync handle blocked',
    );
    expect(nonAtomicFiles.has(fileName)).toBe(true);
    expect([...(nonAtomicFiles.get(fileName) ?? [])]).toEqual([9, 8, 7]);
  });

  it('sync.close 抛错时（原子模式）仅调用一次 close，不调用 move，并清理临时文件', async () => {
    const files = new Map<string, Uint8Array>();
    const move = vi.fn(async () => undefined);
    const close = vi.fn(() => {
      throw new Error('close boom');
    });
    const store = await openOpfsPackStore(
      'ns-sync-close',
      packDirStorage({
        getFileHandle: async (fileName) => {
          if (!files.has(fileName)) files.set(fileName, new Uint8Array(0));
          return {
            getFile: async () => ({ size: files.get(fileName)?.byteLength ?? 0 }),
            move,
            createSyncAccessHandle: async () => ({
              read: () => 0,
              truncate: () => undefined,
              write: (data: BufferSource) => data.byteLength,
              flush: () => undefined,
              close,
            }),
          };
        },
        removeEntry: async (name) => {
          files.delete(name);
        },
      }),
    );

    await expect(store!.write('a.pack', SHA, new Uint8Array([1, 2, 3]))).rejects.toThrow(
      'close boom',
    );
    expect(close).toHaveBeenCalledTimes(1);
    expect(move).not.toHaveBeenCalled();
    expect(files.size).toBe(0);
  });

  it('createWritable 抛错时（原子模式）清理临时文件并透传错误', async () => {
    const files = new Map<string, Uint8Array>();
    const store = await openOpfsPackStore(
      'ns-writable-init',
      packDirStorage({
        getFileHandle: async (fileName) => {
          if (!files.has(fileName)) files.set(fileName, new Uint8Array(0));
          return {
            getFile: async () => ({ size: files.get(fileName)?.byteLength ?? 0 }),
            move: async () => undefined,
            createWritable: async () => {
              throw new Error('writable init failed');
            },
          };
        },
        removeEntry: async (name) => {
          files.delete(name);
        },
      }),
    );

    await expect(store!.write('a.pack', SHA, new Uint8Array([1, 2]))).rejects.toThrow(
      'writable init failed',
    );
    expect(files.size).toBe(0);
  });

  it('prune 保留活跃与未来时钟偏移的临时文件，清理过期临时文件与 legacy .tmp.crashed', async () => {
    const { storage, dirs } = createFakeOpfs();
    const store = await openOpfsPackStore('wasm64-prune-ttl', storage);
    const keep = await store!.write('keep.pack', SHA, new Uint8Array([1]));
    const now = Date.now();
    const recentTemp = `${keep.fileName}.tmp.${(now - 60_000).toString(36)}.abc12345`;
    const futureTemp = `${keep.fileName}.tmp.${(now + 60_000).toString(36)}.def67890`;
    const expiredTemp = `${keep.fileName}.tmp.${(now - 11 * 60_000).toString(36)}.old12345`;
    const crashedTemp = `${keep.fileName}.tmp.crashed`;
    const nsFiles = dirs.get('wasm64-prune-ttl')!;
    nsFiles.set(recentTemp, { bytes: new Uint8Array([2]) });
    nsFiles.set(futureTemp, { bytes: new Uint8Array([3]) });
    nsFiles.set(expiredTemp, { bytes: new Uint8Array([4]) });
    nsFiles.set(crashedTemp, { bytes: new Uint8Array([5]) });

    await store!.prune(new Set([keep.fileName]));
    expect(nsFiles.has(keep.fileName)).toBe(true);
    expect(nsFiles.has(recentTemp)).toBe(true);
    expect(nsFiles.has(futureTemp)).toBe(true);
    expect(nsFiles.has(expiredTemp)).toBe(false);
    expect(nsFiles.has(crashedTemp)).toBe(false);
  });

  it('并发标签页 has() 在无 move() 的回退 write() 进行中不会误删半写文件，完成后命中且损坏时连同标记一并清理', async () => {
    const files = new Map<string, Uint8Array>();
    const targetName = opfsPackFileName('lean-init-00.pack', SHA);
    const markerName = `${targetName}.ready`;
    // 预置旧的完成标记，验证新一轮回退写入启动前会先移除它。
    files.set(markerName, new Uint8Array(0));

    let releaseClose!: () => void;
    const closeGate = new Promise<void>((resolve) => {
      releaseClose = resolve;
    });
    let signalInFlight!: () => void;
    const inFlightReady = new Promise<void>((resolve) => {
      signalInFlight = resolve;
    });
    const removed: string[] = [];

    const sharedStorage = packDirStorage({
      async getFileHandle(name, opts) {
        if (!opts?.create && !files.has(name)) {
          throw new DOMException('Not found', 'NotFoundError');
        }
        if (opts?.create && !files.has(name)) {
          files.set(name, new Uint8Array(0));
        }
        return {
          getFile: async () => ({ size: files.get(name)?.byteLength ?? 0 }),
          createWritable: async () => {
            let pending = new Uint8Array(0);
            return {
              write: async (data: BufferSource) => {
                const view =
                  data instanceof ArrayBuffer
                    ? new Uint8Array(data)
                    : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
                pending = new Uint8Array(view);
                if (name === targetName) {
                  // 模拟流式写入已落盘一半字节，但 writable.close() 尚未完成。
                  files.set(name, pending.subarray(0, 2));
                  signalInFlight();
                }
              },
              close: async () => {
                if (name === targetName) {
                  await closeGate;
                }
                files.set(name, pending);
              },
            };
          },
        };
      },
      async removeEntry(name) {
        removed.push(name);
        files.delete(name);
      },
    });

    const tabA = await openOpfsPackStore('ns-race', sharedStorage);
    const tabB = await openOpfsPackStore('ns-race', sharedStorage);

    const writePromise = tabA!.write('lean-init-00.pack', SHA, new Uint8Array([1, 2, 3, 4]));
    await inFlightReady;

    // 写入在途期间：旧标记已被移除，目标文件为半成品（2 字节），tabB.has() 不得误删。
    expect(files.has(markerName)).toBe(false);
    expect(files.get(targetName)?.byteLength).toBe(2);
    expect(await tabB!.has('lean-init-00.pack', SHA, 4)).toBeNull();
    expect(files.has(targetName)).toBe(true);
    expect(removed).not.toContain(targetName);

    releaseClose();
    const ref = await writePromise;
    expect(files.has(markerName)).toBe(true);
    expect(await tabB!.has('lean-init-00.pack', SHA, 4)).toEqual(ref);

    // 写入完成后若尺寸不符（有 `.ready` 标记），应同时清理目标文件与标记。
    expect(await tabB!.has('lean-init-00.pack', SHA, 99)).toBeNull();
    expect(files.has(targetName)).toBe(false);
    expect(files.has(markerName)).toBe(false);
  });

  it('prune 保留被保留文件对应的 .ready 标记，并清理过期文件的 .ready 标记', async () => {
    const { storage, dirs } = createFakeOpfs();
    const store = await openOpfsPackStore('wasm64-prune-ready', storage);
    const keep = await store!.write('keep.pack', SHA, new Uint8Array([1]));
    const stale = await store!.write('stale.pack', SHA, new Uint8Array([2]));
    const nsFiles = dirs.get('wasm64-prune-ready')!;
    expect(nsFiles.has(`${keep.fileName}.ready`)).toBe(true);
    expect(nsFiles.has(`${stale.fileName}.ready`)).toBe(true);

    await store!.prune(new Set([keep.fileName]));
    expect(nsFiles.has(keep.fileName)).toBe(true);
    expect(nsFiles.has(`${keep.fileName}.ready`)).toBe(true);
    expect(nsFiles.has(stale.fileName)).toBe(false);
    expect(nsFiles.has(`${stale.fileName}.ready`)).toBe(false);
  });

  it('写回退创建 .writing 标记前先删除旧标记以刷新 lastModified', async () => {
    const target = opfsPackFileName('inflight.pack', SHA);
    const marker = `${target}.writing`;
    const files = new Map<string, MemFile>();
    const events: string[] = [];
    let markerLastModified = 0;
    files.set(marker, { bytes: new Uint8Array(0), lastModified: 1 });

    const dirHandle: OpfsDirectoryHandle = {
      async getDirectoryHandle() {
        return dirHandle;
      },
      async getFileHandle(name, opts) {
        if (!opts?.create && !files.has(name)) throw new Error('not found');
        if (opts?.create) {
          events.push(`create:${name}`);
          const lastModified = Date.now();
          if (name === marker) markerLastModified = lastModified;
          files.set(name, { bytes: new Uint8Array(0), lastModified });
        }
        return {
          getFile: async () => {
            const entry = files.get(name);
            return {
              size: entry?.bytes.byteLength ?? 0,
              ...(entry !== undefined ? { lastModified: entry.lastModified } : {}),
            };
          },
          createWritable: async (): Promise<OpfsWritable> => {
            let pending = new Uint8Array(0);
            return {
              write: async (data: BufferSource) => {
                const view =
                  data instanceof ArrayBuffer
                    ? new Uint8Array(data)
                    : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
                pending = new Uint8Array(view);
              },
              close: async () => {
                files.set(name, { bytes: pending, lastModified: Date.now() });
              },
              abort: async () => undefined,
            };
          },
        };
      },
      async removeEntry(name) {
        events.push(`remove:${name}`);
        files.delete(name);
      },
    };
    const store = await openOpfsPackStore('wasm64-marker-refresh', {
      getDirectory: async () => dirHandle,
    });

    await store!.write('inflight.pack', SHA, new Uint8Array([7]));
    expect(events.indexOf(`remove:${marker}`)).toBeLessThan(events.indexOf(`create:${marker}`));
    expect(markerLastModified).toBeGreaterThan(1);
  });

  it('prune 依据 lastModified 与 TTL 保护并发写入条目并清理僵尸 .writing 与过期临时文件', async () => {
    const { storage, dirs } = createFakeOpfs();
    const store = await openOpfsPackStore('wasm64-prune-ttl', storage);
    const keep = await store!.write('keep.pack', SHA, new Uint8Array([1]));
    const stale = await store!.write('stale.pack', SHA, new Uint8Array([2]));
    const nsFiles = dirs.get('wasm64-prune-ttl')!;
    const now = Date.now();
    const empty = new Uint8Array(0);

    const freshTarget = opfsPackFileName('fresh.pack', SHA);
    nsFiles.set(freshTarget, { bytes: new Uint8Array([9]), lastModified: now - 30_000 });
    nsFiles.set(`${freshTarget}.writing`, { bytes: empty, lastModified: now - 60_000 });

    const zombieTarget = opfsPackFileName('zombie.pack', SHA);
    nsFiles.set(zombieTarget, { bytes: new Uint8Array([8]), lastModified: now - 20 * 60_000 });
    nsFiles.set(`${zombieTarget}.writing`, {
      bytes: empty,
      lastModified: now - 11 * 60_000,
    });

    const recentTemp = `${stale.fileName}.tmp.${(now - 11 * 60_000).toString(36)}.recent01`;
    nsFiles.set(recentTemp, { bytes: new Uint8Array([3]), lastModified: now - 60_000 });
    const oldTemp = `${stale.fileName}.tmp.${(now - 11 * 60_000).toString(36)}.old00001`;
    nsFiles.set(oldTemp, { bytes: new Uint8Array([4]), lastModified: now - 11 * 60_000 });

    await store!.prune(new Set([keep.fileName]));

    expect(nsFiles.has(keep.fileName)).toBe(true);
    expect(nsFiles.has(freshTarget)).toBe(true);
    expect(nsFiles.has(`${freshTarget}.writing`)).toBe(true);
    expect(nsFiles.has(zombieTarget)).toBe(false);
    expect(nsFiles.has(`${zombieTarget}.writing`)).toBe(false);
    expect(nsFiles.has(recentTemp)).toBe(true);
    expect(nsFiles.has(oldTemp)).toBe(false);
    expect(nsFiles.has(stale.fileName)).toBe(false);
  });
});

describe('cross-tab OPFS namespace locks', () => {
  it('活跃标签页持有共享锁时跳过清理该命名空间，释放后恢复回收', async () => {
    const locks = createFakeLocks();
    const { storage, dirs } = createFakeOpfs();
    dirs.set('wasm32-old', new Map());
    dirs.set('wasm32-current', new Map());
    const storageWithLocks: OpfsStorageLike = { ...storage, locks };

    const lease = await acquireOpfsNamespaceLock('wasm32-old', storageWithLocks);
    expect(lease).not.toBeNull();
    expect(locks.heldNames()).toContain('lean-opfs-namespace:wasm32-old');

    await pruneStaleNamespaces('wasm32-', 'wasm32-current', storageWithLocks);
    expect(dirs.has('wasm32-old')).toBe(true);

    await lease!.release();
    expect(locks.heldNames()).not.toContain('lean-opfs-namespace:wasm32-old');
    await pruneStaleNamespaces('wasm32-', 'wasm32-current', storageWithLocks);
    expect(dirs.has('wasm32-old')).toBe(false);
    expect(dirs.has('wasm32-current')).toBe(true);
  });

  it('两个活跃标签页可同时持有共享锁，清理只跳过被锁命名空间', async () => {
    const locks = createFakeLocks();
    const { storage, dirs } = createFakeOpfs();
    dirs.set('wasm64-a', new Map());
    dirs.set('wasm64-b', new Map());
    dirs.set('wasm64-current', new Map());
    const storageWithLocks: OpfsStorageLike = { ...storage, locks };

    const [leaseA, leaseB] = await Promise.all([
      acquireOpfsNamespaceLock('wasm64-a', storageWithLocks),
      acquireOpfsNamespaceLock('wasm64-b', storageWithLocks),
    ]);
    expect(leaseA && leaseB).toBeTruthy();

    await pruneStaleNamespaces('wasm64-', 'wasm64-current', storageWithLocks);
    expect([...dirs.keys()]).toEqual(['wasm64-a', 'wasm64-b', 'wasm64-current']);

    await leaseA!.release();
    await pruneStaleNamespaces('wasm64-', 'wasm64-current', storageWithLocks);
    expect(dirs.has('wasm64-a')).toBe(false);
    expect(dirs.has('wasm64-b')).toBe(true);
    await leaseB!.release();
  });

  it('无 navigator.locks 时保守跳过清理，租约绑定可转移与释放', async () => {
    const { storage, dirs } = createFakeOpfs();
    dirs.set('wasm64-old', new Map());
    await pruneStaleNamespaces('wasm64-', 'wasm64-current', storage);
    expect(dirs.has('wasm64-old')).toBe(true);

    const locks = createFakeLocks();
    const lease = await acquireOpfsNamespaceLock('ns-transfer', { ...storage, locks });
    const holder = {};
    attachOpfsNamespaceLease(holder, lease);
    expect(takeAttachedOpfsNamespaceLease(holder)).toBe(lease);
    expect(takeAttachedOpfsNamespaceLease(holder)).toBeNull();
    attachOpfsNamespaceLease(holder, lease);
    await releaseAttachedOpfsNamespaceLease(holder);
    expect(locks.heldNames()).not.toContain('lean-opfs-namespace:ns-transfer');
  });
});

describe('pruneStaleWasm64Namespaces', () => {
  it('只清理旧 wasm64 目录，保留当前与其它架构', async () => {
    const { storage, dirs, removedNamespaces } = createFakeOpfs();
    dirs.set('wasm64-old', new Map());
    dirs.set('wasm64-current', new Map());
    dirs.set('ext-wasm32', new Map());

    await pruneStaleWasm64Namespaces('wasm64-current', {
      ...storage,
      locks: createFakeLocks(),
    });

    expect([...dirs.keys()]).toEqual(['wasm64-current', 'ext-wasm32']);
    expect(removedNamespaces).toEqual(['wasm64-old']);
  });

  it('存储不可用、getDirectory 抛错或删除目录失败时静默返回', async () => {
    vi.stubGlobal('navigator', {});
    await expect(pruneStaleWasm64Namespaces('wasm64-current')).resolves.toBeUndefined();

    await expect(
      pruneStaleWasm64Namespaces('wasm64-current', {
        getDirectory: async () => {
          throw new Error('SecurityError');
        },
      }),
    ).resolves.toBeUndefined();

    const removeEntry = vi.fn(async () => {
      throw new Error('busy');
    });
    const storage: OpfsStorageLike = {
      locks: createFakeLocks(),
      getDirectory: async () => ({
        getDirectoryHandle: async () => ({
          getDirectoryHandle: async () => {
            throw new Error('unused');
          },
          getFileHandle: async () => {
            throw new Error('unused');
          },
          async *keys() {
            yield 'wasm64-old';
            yield 'wasm64-current';
            yield 'ext-wasm32';
          },
          removeEntry,
        }),
        getFileHandle: async () => {
          throw new Error('unused');
        },
        removeEntry: async () => {},
      }),
    };
    await expect(pruneStaleWasm64Namespaces('wasm64-current', storage)).resolves.toBeUndefined();
    expect(removeEntry).toHaveBeenCalledWith('wasm64-old', { recursive: true });

    // 包根目录没有 keys() 时直接返回。
    const noKeys: OpfsStorageLike = {
      locks: createFakeLocks(),
      getDirectory: async () => ({
        getDirectoryHandle: async () => ({
          getDirectoryHandle: async () => {
            throw new Error('unused');
          },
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
    };
    await expect(pruneStaleWasm64Namespaces('wasm64-current', noKeys)).resolves.toBeUndefined();
  });
});

describe('openOpfsPackStore 非原子回退模式 .writing 在途守卫与 fail-closed 清理', () => {
  it('非原子写入进行中（即使目标文件字节数恰好相等）并发 has() 返回 null 且不删除在途文件', async () => {
    const fileName = opfsPackFileName('inflight.pack', SHA);
    const files = new Map<string, Uint8Array>();
    let releaseClose!: () => void;
    const closeGate = new Promise<void>((resolve) => {
      releaseClose = resolve;
    });
    let enteredClose!: () => void;
    const closeEntered = new Promise<void>((resolve) => {
      enteredClose = resolve;
    });

    const storage = packDirStorage({
      getFileHandle: async (name, opts) => {
        if (!files.has(name)) {
          if (!opts?.create) throw new Error('NotFoundError');
          files.set(name, new Uint8Array(0));
        }
        return {
          getFile: async () => ({ size: files.get(name)?.byteLength ?? 0 }),
          createWritable: async () => ({
            write: async (data) => {
              const view =
                data instanceof ArrayBuffer
                  ? new Uint8Array(data)
                  : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
              files.set(name, new Uint8Array(view));
            },
            close: async () => {
              if (name === fileName) {
                enteredClose();
                await closeGate;
              }
            },
            abort: async () => undefined,
          }),
        };
      },
      removeEntry: async (name) => {
        files.delete(name);
      },
    });

    const store = await openOpfsPackStore('ns-inflight-guard', storage);
    const payload = new Uint8Array([10, 20, 30, 40]);
    const writePromise = store!.write('inflight.pack', SHA, payload);

    // 停在 writable.close() 之前：目标文件字节数已等于 payload.byteLength，但 `.writing` 仍在
    await closeEntered;
    expect(files.get(fileName)?.byteLength).toBe(payload.byteLength);
    expect(files.has(`${fileName}.writing`)).toBe(true);
    expect(await store!.has('inflight.pack', SHA, payload.byteLength)).toBeNull();
    // 并发 has() 既不能误命中，也不能误删在途文件
    expect(files.has(fileName)).toBe(true);

    // 放行完成后，`.writing` 被清理、`.ready` 落盘，has() 正常命中
    releaseClose();
    await writePromise;
    expect(files.has(`${fileName}.writing`)).toBe(false);
    expect(files.has(`${fileName}.ready`)).toBe(true);
    expect(await store!.has('inflight.pack', SHA, payload.byteLength)).toEqual({
      __opfsPack: true,
      dir: 'ns-inflight-guard',
      fileName,
      bytes: payload.byteLength,
    });
  });

  it('非原子回退模式 .ready 落盘失败时 fail-closed 删除目标文件与 .writing 标记', async () => {
    const fileName = opfsPackFileName('ready-fail.pack', SHA);
    const files = new Map<string, Uint8Array>();

    const storage = packDirStorage({
      getFileHandle: async (name, opts) => {
        if (name === `${fileName}.ready` && opts?.create) {
          throw new Error('QuotaExceededError');
        }
        if (!files.has(name)) {
          if (!opts?.create) throw new Error('NotFoundError');
          files.set(name, new Uint8Array(0));
        }
        return {
          getFile: async () => ({ size: files.get(name)?.byteLength ?? 0 }),
          createWritable: async () => ({
            write: async (data) => {
              const view =
                data instanceof ArrayBuffer
                  ? new Uint8Array(data)
                  : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
              files.set(name, new Uint8Array(view));
            },
            close: async () => undefined,
            abort: async () => undefined,
          }),
        };
      },
      removeEntry: async (name) => {
        files.delete(name);
      },
    });

    const store = await openOpfsPackStore('ns-ready-fail', storage);
    await expect(store!.write('ready-fail.pack', SHA, new Uint8Array([1, 2, 3]))).rejects.toThrow(
      'QuotaExceededError',
    );
    expect(files.has(fileName)).toBe(false);
    expect(files.has(`${fileName}.writing`)).toBe(false);
    expect(files.has(`${fileName}.ready`)).toBe(false);
    expect(await store!.has('ready-fail.pack', SHA, 3)).toBeNull();
  });

  it('非原子回退模式写入异常（sync/writable 抛错）也会清理 .writing，避免后续 has() 永久卡死', async () => {
    const fileName = opfsPackFileName('write-err.pack', SHA);
    const files = new Map<string, Uint8Array>([[fileName, new Uint8Array([7, 8, 9])]]);

    const storage = packDirStorage({
      getFileHandle: async (name, opts) => {
        if (!files.has(name)) {
          if (!opts?.create) throw new Error('NotFoundError');
          files.set(name, new Uint8Array(0));
        }
        return {
          getFile: async () => ({ size: files.get(name)?.byteLength ?? 0 }),
          createSyncAccessHandle: async () => {
            throw new Error('sync handle blocked');
          },
        };
      },
      removeEntry: async (name) => {
        files.delete(name);
      },
    });

    const store = await openOpfsPackStore('ns-write-err', storage);
    await expect(store!.write('write-err.pack', SHA, new Uint8Array([1, 2]))).rejects.toThrow(
      'sync handle blocked',
    );
    // 原文件保留且 `.writing` 已清理，has() 可正常读取已有完整文件
    expect(files.has(`${fileName}.writing`)).toBe(false);
    expect(await store!.has('write-err.pack', SHA, 3)).toEqual({
      __opfsPack: true,
      dir: 'ns-write-err',
      fileName,
      bytes: 3,
    });
  });
});

describe('clearOpfsPackRoot', () => {
  it('递归删除包根目录，OPFS 不可用或抛错时静默返回', async () => {
    const { storage, dirs, removedRoots } = createFakeOpfs();
    dirs.set('wasm64-test', new Map());

    await clearOpfsPackRoot(storage);
    expect(removedRoots).toEqual([OPFS_PACK_ROOT]);
    expect(dirs.size).toBe(0);

    vi.stubGlobal('navigator', {});
    await expect(clearOpfsPackRoot()).resolves.toBeUndefined();

    const throwingStorage: OpfsStorageLike = {
      getDirectory: async () => {
        throw new Error('SecurityError');
      },
    };
    await expect(clearOpfsPackRoot(throwingStorage)).resolves.toBeUndefined();
  });
});
