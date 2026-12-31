/**
 * 基于 OPFS（Origin Private File System）的分片包落盘存储：
 * 将解压并校验通过的 `.pack` 大文件（Init 260–387 MiB、Std/Mathlib 240 MiB–1.72 GiB）
 * 存入独立目录 `lean-packs-v1/<namespace>/`，避免在主线程与 Worker 间常驻 GB 级
 * SharedArrayBuffer / MEMFS 拷贝，并在二次启动时跳过重下载与 Zstd 解压。
 */

import { opfsNamespaceLockName } from './runtime-cache-names';

export const OPFS_PACK_ROOT = 'lean-packs-v1';

export type OpfsLockLike = {
  readonly name?: string | null;
  readonly mode?: string;
};

export type OpfsLockManagerLike = {
  request: (
    name: string,
    options: { mode?: 'exclusive' | 'shared'; ifAvailable?: boolean },
    callback: (lock: OpfsLockLike | null) => Promise<void> | void,
  ) => Promise<unknown>;
  query?: () => Promise<{
    readonly held?: ReadonlyArray<OpfsLockLike>;
    readonly pending?: ReadonlyArray<OpfsLockLike>;
  }>;
};

export type OpfsLockLease = {
  readonly release: () => Promise<void>;
};

export type SyncPackReader = {
  read: (buffer: Uint8Array, options?: { at?: number }) => number;
  close: () => void;
};

type SyncPackAccessHandle = SyncPackReader & {
  truncate?: (size: number) => void;
  write?: (data: BufferSource, options?: { at?: number }) => number;
  flush?: () => void;
};

export type OpfsPackRef = {
  readonly __opfsPack: true;
  readonly dir: string;
  readonly fileName: string;
  readonly bytes: number;
};

export type OpfsWritable = {
  write: (data: BufferSource) => Promise<void>;
  close: () => Promise<void>;
  abort?: (reason?: unknown) => Promise<void>;
};

export type OpfsFileHandle = {
  getFile: () => Promise<{
    readonly size: number;
    readonly lastModified?: number;
    arrayBuffer?: () => Promise<ArrayBuffer>;
  }>;
  createWritable?: () => Promise<OpfsWritable>;
  createSyncAccessHandle?: (options?: {
    mode?: 'read-only' | 'readwrite' | 'readwrite-unsafe';
  }) => Promise<SyncPackAccessHandle>;
  move?: (newName: string) => Promise<void>;
};

export type OpfsDirectoryHandle = {
  getDirectoryHandle: (
    name: string,
    options?: { create?: boolean },
  ) => Promise<OpfsDirectoryHandle>;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<OpfsFileHandle>;
  removeEntry: (name: string, options?: { recursive?: boolean }) => Promise<void>;
  keys?: () => AsyncIterable<string>;
};

export type OpfsStorageLike = {
  getDirectory?: () => Promise<OpfsDirectoryHandle>;
  /** 测试或受限环境可注入；缺省使用 `navigator.locks`。 */
  locks?: OpfsLockManagerLike | null;
};

export type OpfsPackStore = {
  readonly dir: string;
  has: (logicalName: string, sha256: string, expectedBytes: number) => Promise<OpfsPackRef | null>;
  write: (logicalName: string, sha256: string, bytes: Uint8Array) => Promise<OpfsPackRef>;
  prune: (keepFileNames: ReadonlySet<string>) => Promise<void>;
};

export const isOpfsPackRef = (value: unknown): value is OpfsPackRef => {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<OpfsPackRef>;
  return (
    candidate.__opfsPack === true &&
    typeof candidate.dir === 'string' &&
    candidate.dir.length > 0 &&
    typeof candidate.fileName === 'string' &&
    candidate.fileName.length > 0 &&
    typeof candidate.bytes === 'number' &&
    Number.isInteger(candidate.bytes) &&
    candidate.bytes >= 0
  );
};

export const opfsPackFileName = (logicalName: string, sha256: string): string =>
  `${logicalName.replace(/[^A-Za-z0-9._-]/g, '_')}.${sha256.slice(0, 16)}.bin`;

const TEMP_FILE_TTL_MS = 10 * 60 * 1000;
const TEMP_SUFFIX_RE = /\.tmp\.([0-9a-z]+)\.[0-9a-z]+$/;
const READY_MARKER_SUFFIX = '.ready';
const WRITING_MARKER_SUFFIX = '.writing';

const makeTempFileName = (fileName: string): string =>
  `${fileName}.tmp.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 10) || '0'}`;

const makeReadyMarkerName = (fileName: string): string => `${fileName}${READY_MARKER_SUFFIX}`;
const makeWritingMarkerName = (fileName: string): string => `${fileName}${WRITING_MARKER_SUFFIX}`;

const isKeptFile = (name: string, keepFileNames: ReadonlySet<string>): boolean => {
  if (keepFileNames.has(name)) return true;
  if (name.endsWith(READY_MARKER_SUFFIX)) {
    return keepFileNames.has(name.slice(0, -READY_MARKER_SUFFIX.length));
  }
  if (name.endsWith(WRITING_MARKER_SUFFIX)) {
    return keepFileNames.has(name.slice(0, -WRITING_MARKER_SUFFIX.length));
  }
  return false;
};

const hasWritingMarker = async (
  dirHandle: OpfsDirectoryHandle,
  fileName: string,
): Promise<boolean> => {
  try {
    await dirHandle.getFileHandle(makeWritingMarkerName(fileName));
    return true;
  } catch {
    return false;
  }
};

const writeWritingMarker = async (
  dirHandle: OpfsDirectoryHandle,
  fileName: string,
): Promise<void> => {
  const markerName = makeWritingMarkerName(fileName);
  // 先删后建确保重写的 `.writing` 标记刷新 mtime，避免旧时间戳被 prune 误判为僵尸标记。
  await dirHandle.removeEntry(markerName).catch(() => undefined);
  await dirHandle.getFileHandle(markerName, { create: true });
};

const hasReadyMarker = async (
  dirHandle: OpfsDirectoryHandle,
  fileName: string,
): Promise<boolean> => {
  try {
    await dirHandle.getFileHandle(makeReadyMarkerName(fileName));
    return true;
  } catch {
    return false;
  }
};

const writeReadyMarker = async (
  dirHandle: OpfsDirectoryHandle,
  fileName: string,
): Promise<void> => {
  const markerName = makeReadyMarkerName(fileName);
  const markerHandle = await dirHandle.getFileHandle(markerName, { create: true });
  if (typeof markerHandle.createSyncAccessHandle === 'function') {
    let sync: SyncPackAccessHandle | undefined;
    let syncClosed = false;
    try {
      sync = await markerHandle.createSyncAccessHandle();
      if (typeof sync.truncate === 'function') {
        sync.truncate(0);
        sync.flush?.();
      }
      syncClosed = true;
      sync.close();
      return;
    } catch {
      if (!syncClosed) {
        try {
          sync?.close();
        } catch {
          // 忽略关闭异常，回退到 createWritable 或保留空标记文件。
        }
      }
    }
  }
  if (typeof markerHandle.createWritable === 'function') {
    const writable = await markerHandle.createWritable();
    try {
      await writable.write(new Uint8Array(0));
      await writable.close();
    } catch (error) {
      await writable.abort?.(error).catch(() => undefined);
      await dirHandle.removeEntry(markerName).catch(() => undefined);
      throw error;
    }
  }
};

const isActiveTempFile = (name: string, now = Date.now()): boolean => {
  const match = TEMP_SUFFIX_RE.exec(name);
  if (!match?.[1]) return false;
  const createdAt = Number.parseInt(match[1], 36);
  return Number.isFinite(createdAt) && now - createdAt < TEMP_FILE_TTL_MS;
};

const readLastModified = async (
  dirHandle: OpfsDirectoryHandle,
  name: string,
): Promise<number | undefined> => {
  try {
    const handle = await dirHandle.getFileHandle(name);
    const file = await handle.getFile();
    return typeof file.lastModified === 'number' && Number.isFinite(file.lastModified)
      ? file.lastModified
      : undefined;
  } catch {
    return undefined;
  }
};

const isFreshLastModified = (lastModified: number | undefined, now: number): boolean =>
  lastModified !== undefined && now - lastModified < TEMP_FILE_TTL_MS;

const resolveStorage = (storage?: OpfsStorageLike): OpfsStorageLike | undefined =>
  storage ??
  (typeof navigator === 'undefined'
    ? undefined
    : (navigator.storage as OpfsStorageLike | undefined));

const resolveLockManager = (storage?: OpfsStorageLike): OpfsLockManagerLike | undefined => {
  if (storage?.locks !== undefined) {
    return storage.locks ?? undefined;
  }
  if (typeof navigator === 'undefined') return undefined;
  const locks = (navigator as unknown as { locks?: OpfsLockManagerLike | null }).locks;
  return typeof locks?.request === 'function' ? locks : undefined;
};

/**
 * 持有指定 OPFS 命名空间的共享锁，直到调用 `release()`。
 *
 * 活跃标签页在运行时生命周期内持有共享锁；其它标签页启动清理旧命名空间时尝试获取
 * 独占锁（`ifAvailable`），拿不到即跳过删除，避免删掉正在被 Worker 读取的分片。
 * 不支持 `navigator.locks` 的环境返回 `null`，清理流程保守跳过以免误删活跃目录。
 */
export const acquireOpfsNamespaceLock = async (
  namespace: string,
  storage?: OpfsStorageLike,
): Promise<OpfsLockLease | null> => {
  const locks = resolveLockManager(storage);
  if (!locks) return null;

  let releaseGate: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    releaseGate = resolve;
  });
  let acquired = false;
  let signalAcquired: (() => void) | undefined;
  const acquiredPromise = new Promise<void>((resolve) => {
    signalAcquired = resolve;
  });

  let requestPromise: Promise<unknown>;
  try {
    requestPromise = locks.request(
      opfsNamespaceLockName(namespace),
      { mode: 'shared' },
      async () => {
        acquired = true;
        signalAcquired?.();
        await gate;
      },
    );
  } catch {
    return null;
  }
  const settledRequest = requestPromise.catch(() => undefined);
  void settledRequest.then(() => signalAcquired?.());
  await acquiredPromise;
  if (!acquired) {
    releaseGate?.();
    await settledRequest;
    return null;
  }

  let released = false;
  return {
    release: async () => {
      if (released) return;
      released = true;
      releaseGate?.();
      await settledRequest;
    },
  };
};

const tryWithExclusiveNamespaceLock = async <T>(
  namespace: string,
  storage: OpfsStorageLike | undefined,
  task: () => Promise<T>,
  fallback: T,
): Promise<T> => {
  const locks = resolveLockManager(storage);
  // 缺少 Web Locks 时无法判断是否有其它活跃标签页正在读取旧目录，保守跳过清理。
  if (!locks) return fallback;
  let result = fallback;
  try {
    await locks.request(
      opfsNamespaceLockName(namespace),
      { mode: 'exclusive', ifAvailable: true },
      async (lock) => {
        if (!lock) return;
        result = await task();
      },
    );
  } catch {
    return fallback;
  }
  return result;
};

const attachedNamespaceLeases = new WeakMap<object, OpfsLockLease>();

/** 把命名空间租约绑定到返回对象（如扩展包 Map），由消费方接管或释放。 */
export const attachOpfsNamespaceLease = (target: object, lease: OpfsLockLease | null): void => {
  if (lease) attachedNamespaceLeases.set(target, lease);
};

/** 取出并移除绑定在对象上的租约；没有时返回 null。 */
export const takeAttachedOpfsNamespaceLease = (
  target: object | null | undefined,
): OpfsLockLease | null => {
  if (!target) return null;
  const lease = attachedNamespaceLeases.get(target) ?? null;
  if (lease) attachedNamespaceLeases.delete(target);
  return lease;
};

/** 释放绑定在对象上的租约（若存在）。 */
export const releaseAttachedOpfsNamespaceLease = async (
  target: object | null | undefined,
): Promise<void> => {
  const lease = takeAttachedOpfsNamespaceLease(target);
  if (lease) await lease.release();
};

/**
 * 打开指定命名空间下的 OPFS 分片目录。
 *
 * 注意：Safari/WebKit 主线程暴露 `navigator.storage.getDirectory()` 与目录/读取 API，
 * 但不暴露 `FileSystemFileHandle.prototype.createWritable`（同步写入由 Dedicated Worker
 * 的 `createSyncAccessHandle` 完成）。因此这里仅探测 `getDirectory` 与目录访问权限，
 * 确保 Safari 主线程能正常执行 `has()`/`prune()` 并将 `opfsNamespace` 透传给 Asset Loader Worker。
 */
export const openOpfsPackStore = async (
  namespace: string,
  storage?: OpfsStorageLike,
): Promise<OpfsPackStore | null> => {
  const resolved = resolveStorage(storage);
  if (typeof resolved?.getDirectory !== 'function') return null;

  let dirHandle: OpfsDirectoryHandle;
  try {
    const root = await resolved.getDirectory();
    const packRoot = await root.getDirectoryHandle(OPFS_PACK_ROOT, { create: true });
    dirHandle = await packRoot.getDirectoryHandle(namespace, { create: true });
  } catch {
    return null;
  }

  let moveSupported: boolean | undefined;

  return {
    dir: namespace,
    async has(logicalName, sha256, expectedBytes) {
      const fileName = opfsPackFileName(logicalName, sha256);
      try {
        if (await hasWritingMarker(dirHandle, fileName)) {
          return null;
        }
        const handle = await dirHandle.getFileHandle(fileName);
        const file = await handle.getFile();
        if (file.size === expectedBytes) {
          return { __opfsPack: true, dir: namespace, fileName, bytes: expectedBytes };
        }
        // 非原子回退写入期间目标文件尚无 `.ready` 标记，切勿误删正在写入的半成品文件。
        if (await hasReadyMarker(dirHandle, fileName)) {
          await dirHandle.removeEntry(fileName).catch(() => undefined);
          await dirHandle.removeEntry(makeReadyMarkerName(fileName)).catch(() => undefined);
        }
        return null;
      } catch {
        return null;
      }
    },
    async write(logicalName, sha256, bytes) {
      const fileName = opfsPackFileName(logicalName, sha256);
      // Dedicated Worker 与 WritableStream 均拒绝 SharedArrayBuffer 视图；若是共享视图先做一次隔离拷贝。
      const payload = (
        typeof SharedArrayBuffer === 'function' && bytes.buffer instanceof SharedArrayBuffer
          ? new Uint8Array(bytes)
          : bytes
      ) as Uint8Array<ArrayBuffer>;

      // 优先写入临时文件再原子 move 到最终文件名，避免并发标签页 has() 观测到半写文件并误删。
      let targetName = fileName;
      let handle: OpfsFileHandle;
      let useAtomicMove = false;

      if (moveSupported !== false) {
        const tmpName = makeTempFileName(fileName);
        const tmpHandle = await dirHandle.getFileHandle(tmpName, { create: true });
        if (typeof tmpHandle.move === 'function') {
          moveSupported = true;
          useAtomicMove = true;
          targetName = tmpName;
          handle = tmpHandle;
        } else {
          moveSupported = false;
          await dirHandle.removeEntry(tmpName).catch(() => undefined);
          await dirHandle.removeEntry(makeReadyMarkerName(fileName)).catch(() => undefined);
          await writeWritingMarker(dirHandle, fileName);
          try {
            handle = await dirHandle.getFileHandle(fileName, { create: true });
          } catch (error) {
            await dirHandle.removeEntry(makeWritingMarkerName(fileName)).catch(() => undefined);
            throw error;
          }
        }
      } else {
        await dirHandle.removeEntry(makeReadyMarkerName(fileName)).catch(() => undefined);
        await writeWritingMarker(dirHandle, fileName);
        try {
          handle = await dirHandle.getFileHandle(fileName, { create: true });
        } catch (error) {
          await dirHandle.removeEntry(makeWritingMarkerName(fileName)).catch(() => undefined);
          throw error;
        }
      }

      const commitWrite = async (): Promise<void> => {
        if (useAtomicMove) {
          try {
            await handle.move!(fileName);
          } catch (error) {
            await dirHandle.removeEntry(targetName).catch(() => undefined);
            throw error;
          }
          return;
        }
        // 回退模式仅在句柄 close() 成功后落盘 `.ready` 标记，供并发标签页区分在途写入与损坏残片；
        // `.ready` 落盘失败时 fail-closed 删除目标文件，并在 finally 清理 `.writing` 在途标记。
        try {
          await writeReadyMarker(dirHandle, fileName);
        } catch (error) {
          await dirHandle.removeEntry(fileName).catch(() => undefined);
          throw error;
        } finally {
          await dirHandle.removeEntry(makeWritingMarkerName(fileName)).catch(() => undefined);
        }
      };

      const cleanupTemp = async (): Promise<void> => {
        if (useAtomicMove) {
          await dirHandle.removeEntry(targetName).catch(() => undefined);
        } else {
          await dirHandle.removeEntry(makeWritingMarkerName(fileName)).catch(() => undefined);
        }
      };

      // Dedicated Worker 优先使用 SyncAccessHandle 同步写，绕开 Chrome createWritable 的额外拷贝。
      if (typeof handle.createSyncAccessHandle === 'function') {
        let sync: SyncPackAccessHandle;
        try {
          sync = await handle.createSyncAccessHandle();
        } catch (error) {
          await cleanupTemp();
          throw error;
        }
        if (typeof sync.write === 'function' && typeof sync.truncate === 'function') {
          let syncClosed = false;
          try {
            sync.truncate(0);
            let offset = 0;
            while (offset < payload.byteLength) {
              const written = sync.write(payload.subarray(offset), { at: offset });
              if (written <= 0) {
                throw new Error('OPFS sync write returned 0 bytes.');
              }
              offset += written;
            }
            sync.flush?.();
            syncClosed = true;
            sync.close();
          } catch (error) {
            if (!syncClosed) {
              try {
                sync.close();
              } catch {
                // 关闭句柄失败不掩盖原始写入错误，且保证后续清理残片仍能执行。
              }
            }
            await dirHandle
              .removeEntry(useAtomicMove ? targetName : fileName)
              .catch(() => undefined);
            if (!useAtomicMove) {
              await dirHandle.removeEntry(makeWritingMarkerName(fileName)).catch(() => undefined);
            }
            throw error;
          }
          await commitWrite();
          return { __opfsPack: true, dir: namespace, fileName, bytes: bytes.byteLength };
        }
        try {
          sync.close();
        } catch {
          // 忽略只读句柄关闭异常。
        }
      }

      if (typeof handle.createWritable !== 'function') {
        await cleanupTemp();
        throw new Error('OPFS createWritable is unavailable.');
      }
      let writable: OpfsWritable;
      try {
        writable = await handle.createWritable();
      } catch (error) {
        await cleanupTemp();
        throw error;
      }
      try {
        await writable.write(payload as unknown as BufferSource);
        await writable.close();
      } catch (error) {
        await writable.abort?.(error).catch(() => undefined);
        await dirHandle.removeEntry(useAtomicMove ? targetName : fileName).catch(() => undefined);
        if (!useAtomicMove) {
          await dirHandle.removeEntry(makeWritingMarkerName(fileName)).catch(() => undefined);
        }
        throw error;
      }
      await commitWrite();
      return { __opfsPack: true, dir: namespace, fileName, bytes: bytes.byteLength };
    },
    async prune(keepFileNames) {
      if (typeof dirHandle.keys !== 'function') return;
      const now = Date.now();
      const names: string[] = [];
      try {
        for await (const name of dirHandle.keys()) names.push(name);
      } catch {
        return;
      }
      const freshWritingTargets = new Set<string>();
      for (const name of names) {
        if (!name.endsWith(WRITING_MARKER_SUFFIX)) continue;
        const target = name.slice(0, -WRITING_MARKER_SUFFIX.length);
        if (keepFileNames.has(target)) continue;
        const lastModified = await readLastModified(dirHandle, name);
        if (isFreshLastModified(lastModified, now)) freshWritingTargets.add(target);
      }
      const stale: string[] = [];
      for (const name of names) {
        if (isKeptFile(name, keepFileNames)) continue;
        const isWritingMarker = name.endsWith(WRITING_MARKER_SUFFIX);
        if (isWritingMarker) {
          const target = name.slice(0, -WRITING_MARKER_SUFFIX.length);
          if (freshWritingTargets.has(target)) continue;
          stale.push(name);
          continue;
        }
        if (freshWritingTargets.has(name)) continue;
        if (TEMP_SUFFIX_RE.test(name)) {
          if (isActiveTempFile(name, now)) continue;
          const lastModified = await readLastModified(dirHandle, name);
          if (isFreshLastModified(lastModified, now)) continue;
        }
        stale.push(name);
      }
      for (const name of stale) {
        await dirHandle.removeEntry(name).catch(() => undefined);
      }
    },
  };
};

/**
 * 清理旧 `cacheKey` 遗留的 wasm64 分片目录。
 * 扩展包与 Init 共用 `wasm64-<cacheKey>` 命名空间，因此只删除前缀匹配且非当前命名空间的目录；
 * `ext-wasm32` 等其它架构目录不受影响。
 */
export const pruneStaleNamespaces = async (
  prefix: string,
  keepNamespace: string,
  storage?: OpfsStorageLike,
): Promise<void> => {
  const resolved = resolveStorage(storage);
  if (typeof resolved?.getDirectory !== 'function') return;
  try {
    const root = await resolved.getDirectory();
    const packRoot = await root.getDirectoryHandle(OPFS_PACK_ROOT);
    if (typeof packRoot.keys !== 'function') return;
    const stale: string[] = [];
    for await (const name of packRoot.keys()) {
      if (name.startsWith(prefix) && name !== keepNamespace) stale.push(name);
    }
    for (const name of stale) {
      await tryWithExclusiveNamespaceLock(
        name,
        resolved,
        async () => {
          await packRoot.removeEntry(name, { recursive: true }).catch(() => undefined);
          return true;
        },
        false,
      );
    }
  } catch {
    // OPFS 不可用或目录尚未创建时静默忽略。
  }
};

export const pruneStaleWasm64Namespaces = (
  keepNamespace: string,
  storage?: OpfsStorageLike,
): Promise<void> => pruneStaleNamespaces('wasm64-', keepNamespace, storage);

/** 清理全部 OPFS 缓存的 Lean 分片目录（供 `?fresh` 等重置场景调用）。 */
export const clearOpfsPackRoot = async (storage?: OpfsStorageLike): Promise<void> => {
  const resolved = resolveStorage(storage);
  if (typeof resolved?.getDirectory !== 'function') return;
  try {
    const root = await resolved.getDirectory();
    await root.removeEntry(OPFS_PACK_ROOT, { recursive: true });
  } catch {
    // OPFS 不可用或目录尚未创建时静默忽略。
  }
};
