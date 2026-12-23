/**
 * Emscripten MEMFS 懒读与懒 mmap 适配器（Worker 专用）：
 *
 * 将 `.pack` 分片保留在 OPFS 磁盘上，启动时只在 MEMFS 注册 0 字节节点与分段描述符；
 * 只有当 Lean 真正 `read()` 或 `mmap()` 打开某个 `.olean`/`.ir` 文件时，才通过
 * `FileSystemSyncAccessHandle.read()` 同步按段读取，并在 `mmap` 拷入 Wasm 线性内存后
 * 立刻释放 JS 临时缓冲，避免未用到的 2 GB 库文件占满浏览器内存。
 */
import { OPFS_PACK_ROOT, type OpfsStorageLike, type SyncPackReader } from './opfs-pack-store';

export type { SyncPackReader };

export type LazyFileSegment = {
  readonly reader: SyncPackReader;
  readonly fileOffset: number;
  readonly byteLength: number;
};

export type LazyMemfsNode = {
  usedBytes: number;
  contents: Uint8Array | null;
  stream_ops: LazyMemfsStreamOps;
  __lazySegments?: readonly LazyFileSegment[];
};

export type LazyMemfsStreamOps = {
  read: (
    stream: { node: LazyMemfsNode },
    buffer: Uint8Array,
    offset: number,
    length: number,
    position: number,
  ) => number;
  mmap?: (
    stream: { node: LazyMemfsNode },
    length: number,
    position: number,
    prot: number,
    flags: number,
  ) => unknown;
  [key: string]: unknown;
};

export type LazyFsApi = {
  mkdirTree: (path: string) => void;
  writeFile: (path: string, data: Uint8Array, options?: { canOwn?: boolean }) => void;
  lookupPath?: (path: string) => { node: LazyMemfsNode };
};

const EMPTY_BYTES = new Uint8Array(0);
/**
 * 极小型中转缓冲只用于「共享内存目标」：FileSystemSyncAccessHandle 拒绝
 * SharedArrayBuffer 视图，所以要先读进非共享 scratch 再拷贝进 Wasm 堆。
 * 1 MiB 在减少同步读调用次数与控制常驻内存之间取平衡。
 */
const SCRATCH_CHUNK_BYTES = 1024 * 1024;
/**
 * 主 Worker 按固定 64 MiB 分片从 OPFS 读取：即便上层请求整段 `.olean`，
 * 单次 `SyncAccessHandle.read` 也不会一次申请超大 JS 中间缓冲。
 */
export const OPFS_READ_CHUNK_BYTES = 64 * 1024 * 1024;
const RETRY_DELAYS_MS = [20, 40, 80, 160, 320] as const;

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const readExactFromSegment = (
  reader: SyncPackReader,
  fileAt: number,
  dest: Uint8Array,
  destOffset: number,
  byteLength: number,
  scratch?: Uint8Array,
): number => {
  const isShared =
    typeof SharedArrayBuffer === 'function' && dest.buffer instanceof SharedArrayBuffer;
  if (isShared) {
    // FileSystemSyncAccessHandle.read 拒绝 SharedArrayBuffer 视图（如 Emscripten HEAPU8）；
    // 使用模块级可复用非共享 scratch 分块中转，避免为每次小读新建分配。
    const buf = scratch ?? new Uint8Array(SCRATCH_CHUNK_BYTES);
    let done = 0;
    while (done < byteLength) {
      const chunkLen = Math.min(byteLength - done, buf.byteLength);
      const read = reader.read(buf.subarray(0, chunkLen), { at: fileAt + done });
      if (read <= 0) break;
      dest.set(buf.subarray(0, read), destOffset + done);
      done += read;
    }
    return done;
  }

  let done = 0;
  while (done < byteLength) {
    const chunkLength = Math.min(byteLength - done, OPFS_READ_CHUNK_BYTES);
    const read = reader.read(dest.subarray(destOffset + done, destOffset + done + chunkLength), {
      at: fileAt + done,
    });
    if (read <= 0) break;
    done += read;
  }
  return done;
};

/** 从逻辑文件偏移 `position` 起，按段连续读取最多 `length` 字节写入 `dest[destOffset..]`。 */
export const readSegments = (
  segments: readonly LazyFileSegment[],
  position: number,
  dest: Uint8Array,
  destOffset: number,
  length: number,
  scratch?: Uint8Array,
): number => {
  if (length <= 0) return 0;
  let segStart = 0;
  let totalRead = 0;

  for (const segment of segments) {
    const segEnd = segStart + segment.byteLength;
    const readStart = Math.max(position, segStart);
    const readEnd = Math.min(position + length, segEnd);
    if (readStart < readEnd) {
      const overlapLen = readEnd - readStart;
      const done = readExactFromSegment(
        segment.reader,
        segment.fileOffset + (readStart - segStart),
        dest,
        destOffset + (readStart - position),
        overlapLen,
        scratch,
      );
      totalRead += done;
      if (done < overlapLen) break;
    }
    segStart = segEnd;
  }

  return totalRead;
};

export type LazyHeapView = () => Uint8Array;
export type LazyFreePtr = (ptr: number) => void;

type MmapResult = number | { readonly ptr?: unknown; readonly allocated?: unknown };

const mmapPointer = (result: MmapResult): number | null => {
  const raw = typeof result === 'number' ? result : result?.ptr;
  if (typeof raw === 'number' && Number.isSafeInteger(raw)) return raw;
  if (typeof raw === 'bigint' && raw <= BigInt(Number.MAX_SAFE_INTEGER)) return Number(raw);
  return null;
};

/**
 * 包装 MEMFS 原生 `stream_ops`：`read` / `mmap` 仅对带 `__lazySegments` 的节点按需走 OPFS。
 *
 * `heapView` 给出当前 Wasm 线性内存视图（每次调用都重新取，兼容内存扩容）。提供时，
 * `mmap` 先让原生 MEMFS 在 Wasm 堆里分配并零初始化目标区间，再把 OPFS 分片直接读进
 * 这段线性内存，避免「整文件 JS 临时数组 → 再拷贝进 Wasm 堆」的双份峰值。
 */
export const createLazyStreamOps = (
  baseOps: LazyMemfsStreamOps,
  heapView?: LazyHeapView,
  freePtr?: LazyFreePtr,
): LazyMemfsStreamOps => {
  const scratch = new Uint8Array(SCRATCH_CHUNK_BYTES);
  const baseMmap = baseOps.mmap;

  return {
    ...baseOps,
    read(stream, buffer, offset, length, position) {
      const segments = stream.node.__lazySegments;
      if (!segments) {
        return baseOps.read(stream, buffer, offset, length, position);
      }
      if (!(position >= 0)) return 0;
      const available = Math.max(0, stream.node.usedBytes - position);
      const toRead = Math.min(available, length);
      if (toRead <= 0) return 0;
      const read = readSegments(segments, position, buffer, offset, toRead, scratch);
      if (read !== toRead) {
        throw new Error(`OPFS short read: expected ${toRead} bytes, got ${read}`);
      }
      return read;
    },
    ...(baseMmap
      ? {
          mmap(stream, length, position, prot, flags) {
            const segments = stream.node.__lazySegments;
            if (!segments) {
              return baseMmap(stream, length, position, prot, flags);
            }
            if (!(position >= 0)) {
              throw new RangeError(`Invalid mmap position: ${position}`);
            }
            const available = Math.max(0, stream.node.usedBytes - position);
            const actual = Math.min(available, length);

            if (heapView) {
              // contents 指向非堆空数组：原生 mmap 走 mmapAlloc(length) 分配并零初始化，
              // 返回的 ptr 可直接作为 OPFS 读取目标，不再需要整文件 temp。
              stream.node.contents = EMPTY_BYTES;
              try {
                const mapped = baseMmap(stream, length, position, prot, flags) as MmapResult;
                const ptr = mmapPointer(mapped);
                const allocated =
                  typeof mapped === 'object' && mapped !== null && Boolean(mapped.allocated);
                if (actual > 0) {
                  try {
                    const heap = heapView();
                    if (ptr === null || ptr < 0 || ptr + actual > heap.byteLength) {
                      throw new Error('lazy mmap pointer is outside the wasm heap');
                    }
                    const read = readSegments(segments, position, heap, ptr, actual, scratch);
                    if (read !== actual) {
                      throw new Error(
                        `OPFS short read during mmap: expected ${actual} bytes, got ${read}`,
                      );
                    }
                  } catch (error) {
                    if (allocated && ptr !== null && ptr > 0) {
                      try {
                        freePtr?.(ptr);
                      } catch {
                        // 释放 Wasm 堆失败不覆盖原始 I/O 异常。
                      }
                    }
                    throw error;
                  }
                }
                return mapped;
              } finally {
                stream.node.contents = null;
              }
            }

            const temp = new Uint8Array(actual);
            // 按 64 MiB 分片读取，限制单次底层 read 的中间缓冲大小。
            for (let offset = 0; offset < actual; offset += OPFS_READ_CHUNK_BYTES) {
              const chunkLength = Math.min(OPFS_READ_CHUNK_BYTES, actual - offset);
              const read = readSegments(segments, position + offset, temp, offset, chunkLength);
              if (read !== chunkLength) {
                throw new Error(
                  `OPFS short read during mmap: expected ${chunkLength} bytes, got ${read}`,
                );
              }
            }
            stream.node.contents = temp;
            try {
              // temp 已从 position 起始精确切片：传入 position=0 给 Emscripten 原生 mmap，
              // 它会在 Wasm 线性内存中 mmapAlloc(length) 并拷入 temp，随后立刻归还 temp。
              return baseMmap(stream, length, 0, prot, flags);
            } finally {
              stream.node.contents = null;
            }
          },
        }
      : {}),
  };
};

const createMemoryFallbackReader = (bytes: Uint8Array): SyncPackReader => ({
  read(buffer: Uint8Array, options?: { at?: number }): number {
    const at = options?.at ?? 0;
    if (!(at >= 0) || at >= bytes.byteLength) return 0;
    const count = Math.min(buffer.byteLength, bytes.byteLength - at);
    if (count > 0) buffer.set(bytes.subarray(at, at + count), 0);
    return count;
  },
  close(): void {
    // 内存回退读器无底层 OPFS 句柄需要关闭。
  },
});

/**
 * 在 Worker 内打开 OPFS 分片的同步读句柄：
 * 1. 优先 `read-only` 共享读锁；
 * 2. 遇到 Safari/Firefox 不支持或忽略 `read-only` 导致 `NoModificationAllowedError` 时，
 *    尝试 `readwrite-unsafe`（或默认模式）并指数退避重试；
 * 3. 多标签页持续持锁导致重试耗尽时，优雅降级为 `file.getFile().arrayBuffer()` 内存读器，
 *    避免崩溃多标签启动。
 */
export const openOpfsSyncReader = async (
  dirName: string,
  fileName: string,
  storage?: OpfsStorageLike,
  sleep: (ms: number) => Promise<void> = defaultSleep,
): Promise<SyncPackReader> => {
  const resolved =
    storage ??
    (typeof navigator === 'undefined'
      ? undefined
      : (navigator.storage as OpfsStorageLike | undefined));
  if (typeof resolved?.getDirectory !== 'function') {
    throw new Error('OPFS getDirectory is unavailable in this worker.');
  }

  const root = await resolved.getDirectory();
  const packRoot = await root.getDirectoryHandle(OPFS_PACK_ROOT);
  const dir = await packRoot.getDirectoryHandle(dirName);
  const file = await dir.getFileHandle(fileName);
  if (typeof file.createSyncAccessHandle !== 'function') {
    throw new Error('OPFS createSyncAccessHandle is unavailable.');
  }

  const openOnce = async (): Promise<SyncPackReader> => {
    try {
      return await file.createSyncAccessHandle!({ mode: 'read-only' });
    } catch (error) {
      const name = (error as { name?: string })?.name;
      if (
        error instanceof TypeError ||
        name === 'NotSupportedError' ||
        name === 'NoModificationAllowedError'
      ) {
        try {
          return await file.createSyncAccessHandle!({ mode: 'readwrite-unsafe' });
        } catch (unsafeError) {
          const unsafeName = (unsafeError as { name?: string })?.name;
          if (unsafeError instanceof TypeError || unsafeName === 'NotSupportedError') {
            if (name === 'NoModificationAllowedError') throw error;
            return await file.createSyncAccessHandle!();
          }
          throw unsafeError;
        }
      }
      throw error;
    }
  };

  for (let attempt = 0; ; attempt += 1) {
    try {
      return await openOnce();
    } catch (error) {
      const name = (error as { name?: string })?.name;
      if (name === 'NoModificationAllowedError') {
        if (attempt < RETRY_DELAYS_MS.length) {
          await sleep(RETRY_DELAYS_MS[attempt]!);
          continue;
        }
        // 多标签页/Safari/Firefox 排他锁持续占用时降级为 File.arrayBuffer() 内存读器。
        const blob = await file.getFile();
        if (typeof blob.arrayBuffer === 'function') {
          return createMemoryFallbackReader(new Uint8Array(await blob.arrayBuffer()));
        }
      }
      throw error;
    }
  }
};

/** 在 MEMFS 中创建 0 字节懒读文件节点，供成千上万个 `.olean` 共享同一份包装后的 `stream_ops`。 */
export const mountLazyMemfsFile = (
  fs: LazyFsApi,
  target: string,
  byteLength: number,
  segments: readonly LazyFileSegment[],
  opsCache: WeakMap<LazyMemfsStreamOps, LazyMemfsStreamOps>,
  heapView?: LazyHeapView,
  freePtr?: LazyFreePtr,
): void => {
  fs.writeFile(target, EMPTY_BYTES);
  const node = fs.lookupPath!(target).node;
  let lazyOps = opsCache.get(node.stream_ops);
  if (!lazyOps) {
    lazyOps = createLazyStreamOps(node.stream_ops, heapView, freePtr);
    opsCache.set(node.stream_ops, lazyOps);
  }
  node.usedBytes = byteLength;
  node.contents = null;
  node.__lazySegments = segments;
  node.stream_ops = lazyOps;
};
