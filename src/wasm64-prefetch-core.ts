/**
 * wasm64 大资产包的 OPFS 预取核心（纯逻辑，不依赖 Worker 全局对象）。
 *
 * 短生命周期预取 Worker 只做三件事：下载压缩分片并校验 SHA-256、解压、写入 OPFS。
 * 写盘流程固定为「写 `<name>.partial` → 读回逐字节校验 → 原子重命名」，校验失败或
 * 磁盘配额不足时抛错，由主线程优雅回退到原有内存加载路径。
 *
 * 这里只依赖注入进来的 `storage` / `fetchImpl` / zstd 解码器，便于 Node 单测覆盖；
 * 真正的 Worker 装配在 `wasm64-prefetch-worker.ts`。
 */
import {
  OPFS_PACK_ROOT,
  opfsPackFileName,
  type OpfsDirectoryHandle,
  type OpfsFileHandle,
  type OpfsPackRef,
  type OpfsStorageLike,
  type SyncPackReader,
  type SyncPackWriter,
} from './opfs-pack-store';

/** 预取与主 Worker 读盘都按固定 64 MiB 分片，避免一次性在 JS 堆分配超大中间缓冲。 */
export const OPFS_PREFETCH_CHUNK_BYTES = 64 * 1024 * 1024;
/** 临时文件后缀：只有校验通过的 `.partial` 才会被重命名为正式缓存文件。 */
export const PREFETCH_PARTIAL_SUFFIX = '.partial';
/** 读回校验用的小缓冲，控制峰值内存。 */
const READBACK_CHUNK_BYTES = 4 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 60 * 60_000;

export type PrefetchPack = {
  readonly name: string;
  readonly logicalName: string;
  readonly urls: readonly string[];
  readonly bytes: number;
  readonly sha256: string;
  readonly uncompressedBytes: number;
  readonly uncompressedSha256: string;
};

export type PrefetchZstd = {
  decode: (bytes: Uint8Array, size: number) => Uint8Array | Promise<Uint8Array>;
};

export type PrefetchOutcome = {
  readonly refs: Record<string, OpfsPackRef>;
  readonly failed: Record<string, string>;
};

export type PrefetchOptions = {
  readonly namespace: string;
  readonly storage?: OpfsStorageLike;
  readonly fetchImpl?: typeof fetch;
  readonly createZstd: () => Promise<PrefetchZstd>;
  readonly timeoutMs?: number;
  readonly concurrency?: number;
  readonly sha256?: (bytes: Uint8Array) => Promise<string>;
};

/** 配额预检失败：上层据此直接回退内存路径，不再尝试写盘。 */
export class PrefetchQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PrefetchQuotaError';
  }
}

const toHex = (digest: ArrayBuffer): string =>
  [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('');

export const sha256HexOf = async (bytes: Uint8Array): Promise<string> =>
  toHex(await crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource));

const resolveStorage = (storage?: OpfsStorageLike): OpfsStorageLike | undefined =>
  storage ??
  (typeof navigator === 'undefined'
    ? undefined
    : (navigator.storage as OpfsStorageLike | undefined));

const openNamespace = async (
  storage: OpfsStorageLike | undefined,
  namespace: string,
): Promise<OpfsDirectoryHandle> => {
  if (typeof storage?.getDirectory !== 'function') {
    throw new Error('OPFS getDirectory is unavailable in this worker.');
  }
  const root = await storage.getDirectory();
  const packRoot = await root.getDirectoryHandle(OPFS_PACK_ROOT);
  return packRoot.getDirectoryHandle(namespace, { create: true });
};

const removeEntry = async (dir: OpfsDirectoryHandle, name: string): Promise<void> => {
  try {
    await dir.removeEntry(name);
  } catch {
    // 不存在或已被清理：忽略。
  }
};

const openSyncHandle = async (
  file: OpfsFileHandle,
  mode: 'read-only' | 'readwrite',
): Promise<SyncPackReader> => {
  if (typeof file.createSyncAccessHandle !== 'function') {
    throw new Error('OPFS createSyncAccessHandle is unavailable.');
  }
  try {
    return await file.createSyncAccessHandle({ mode });
  } catch (error) {
    const name = (error as { name?: string })?.name;
    if (error instanceof TypeError || name === 'NotSupportedError') {
      return await file.createSyncAccessHandle();
    }
    throw error;
  }
};

type WritableSyncHandle = SyncPackWriter;

const asWriter = (handle: SyncPackReader): WritableSyncHandle => {
  const writer = handle as unknown as WritableSyncHandle;
  if (typeof writer.write !== 'function') {
    throw new Error('OPFS sync handle is not writable.');
  }
  return writer;
};

const fetchVerified = async (
  pack: PrefetchPack,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  hash: (bytes: Uint8Array) => Promise<string>,
): Promise<Uint8Array> => {
  const errors: string[] = [];
  for (const url of pack.urls) {
    const sameOrigin = url.startsWith('/');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      // 魔搭镜像会 302 到 cdn-lfs 域；同源路径仍禁止重定向。
      const response = await fetchImpl(url, {
        redirect: sameOrigin ? 'error' : 'follow',
        signal: controller.signal,
      });
      if (!response.ok) {
        errors.push(`${url}: HTTP ${response.status}`);
        continue;
      }
      if (sameOrigin && (response.headers.get('content-type') ?? '').includes('text/html')) {
        errors.push(`${url}: SPA HTML fallback`);
        continue;
      }
      const delivered = new Uint8Array(await response.arrayBuffer());
      if (delivered.byteLength !== pack.bytes) {
        errors.push(`${url}: length ${delivered.byteLength} != ${pack.bytes}`);
        continue;
      }
      if ((await hash(delivered)) !== pack.sha256) {
        errors.push(`${url}: SHA-256 mismatch`);
        continue;
      }
      return delivered;
    } catch (error) {
      errors.push(
        controller.signal.aborted
          ? `${url}: timeout after ${timeoutMs}ms`
          : `${url}: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(`wasm64 资产 ${pack.name} 所有源均失败: ${errors.join(' | ')}`);
};

const decodePack = async (
  pack: PrefetchPack,
  zstd: PrefetchZstd,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  hash: (bytes: Uint8Array) => Promise<string>,
): Promise<Uint8Array> => {
  // 独立作用域：decode 返回后 compressed 立刻离开词法作用域，校验与落盘期不再双重占内存。
  const decoded = await (async () => {
    const delivered = await fetchVerified(pack, fetchImpl, timeoutMs, hash);
    return zstd.decode(delivered, pack.uncompressedBytes);
  })();
  if (decoded.byteLength !== pack.uncompressedBytes) {
    throw new Error(`wasm64 资产 ${pack.name} 解压后长度不符`);
  }
  if ((await hash(decoded)) !== pack.uncompressedSha256) {
    throw new Error(`wasm64 资产 ${pack.name} 解压后 SHA-256 不符`);
  }
  return decoded;
};

const writeAll = (handle: WritableSyncHandle, bytes: Uint8Array): void => {
  for (let offset = 0; offset < bytes.byteLength; offset += OPFS_PREFETCH_CHUNK_BYTES) {
    const length = Math.min(OPFS_PREFETCH_CHUNK_BYTES, bytes.byteLength - offset);
    handle.write(bytes.subarray(offset, offset + length), { at: offset });
  }
  handle.flush?.();
};

const sameBytes = (left: Uint8Array, right: Uint8Array): boolean => {
  if (left.byteLength !== right.byteLength) return false;
  for (let index = 0; index < left.byteLength; index += 1) {
    if (left[index] !== right[index]) return false;
  }
  return true;
};

/** 写完后按 4 MiB 读回逐字节比对，确认 `.partial` 落盘完整后才允许重命名。 */
const verifyOnDisk = (handle: SyncPackReader, expected: Uint8Array): void => {
  const scratch = new Uint8Array(READBACK_CHUNK_BYTES);
  for (let offset = 0; offset < expected.byteLength; offset += READBACK_CHUNK_BYTES) {
    const length = Math.min(READBACK_CHUNK_BYTES, expected.byteLength - offset);
    let done = 0;
    while (done < length) {
      const read = handle.read(scratch.subarray(0, length - done), { at: offset + done });
      if (read <= 0) throw new Error(`OPFS 读回校验提前结束（${offset + done} 字节）`);
      const actual = scratch.subarray(0, read);
      const wanted = expected.subarray(offset + done, offset + done + read);
      if (!sameBytes(actual, wanted))
        throw new Error(`OPFS 读回校验不一致（${offset + done} 字节）`);
      done += read;
    }
  }
};

const commitPartial = async (
  dir: OpfsDirectoryHandle,
  file: OpfsFileHandle,
  partialName: string,
  fileName: string,
  decoded: Uint8Array,
): Promise<void> => {
  await removeEntry(dir, fileName);
  if (typeof file.move === 'function') {
    try {
      await file.move(fileName);
      return;
    } catch {
      // 部分浏览器不提供 OPFS move 或同名占用：退化为重新写正式文件。
    }
  }
  const target = await dir.getFileHandle(fileName, { create: true });
  const writer = asWriter(await openSyncHandle(target, 'readwrite'));
  try {
    writeAll(writer, decoded);
  } finally {
    writer.close();
  }
  await removeEntry(dir, partialName);
};

const prefetchOne = async (
  pack: PrefetchPack,
  dir: OpfsDirectoryHandle,
  namespace: string,
  zstd: PrefetchZstd,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  hash: (bytes: Uint8Array) => Promise<string>,
): Promise<OpfsPackRef> => {
  const fileName = opfsPackFileName(pack.logicalName, pack.uncompressedSha256);
  const partialName = `${fileName}${PREFETCH_PARTIAL_SUFFIX}`;
  await removeEntry(dir, partialName);

  const decoded = await decodePack(pack, zstd, fetchImpl, timeoutMs, hash);
  const file = await dir.getFileHandle(partialName, { create: true });
  let handle: WritableSyncHandle;
  try {
    handle = asWriter(await openSyncHandle(file, 'readwrite'));
  } catch (error) {
    // 仅创建了空的 `.partial` 时也要清理，避免下次启动误判。
    await removeEntry(dir, partialName);
    throw error;
  }
  try {
    writeAll(handle, decoded);
    verifyOnDisk(handle, decoded);
  } catch (error) {
    try {
      handle.close();
    } catch {
      // 关闭失败不覆盖真实异常。
    }
    await removeEntry(dir, partialName);
    throw error;
  }
  handle.close();

  try {
    await commitPartial(dir, file, partialName, fileName, decoded);
  } catch (error) {
    await removeEntry(dir, partialName);
    throw error;
  }
  return { __opfsPack: true, dir: namespace, fileName, bytes: pack.uncompressedBytes };
};

const cleanStalePartials = async (dir: OpfsDirectoryHandle): Promise<void> => {
  if (typeof dir.keys !== 'function') return;
  const stale: string[] = [];
  try {
    for await (const name of dir.keys()) {
      if (name.endsWith(PREFETCH_PARTIAL_SUFFIX)) stale.push(name);
    }
  } catch {
    return;
  }
  for (const name of stale) await removeEntry(dir, name);
};

const checkQuota = async (
  storage: OpfsStorageLike | undefined,
  packs: readonly PrefetchPack[],
): Promise<void> => {
  if (typeof storage?.estimate !== 'function') return;
  let estimate: { quota?: number; usage?: number } | undefined;
  try {
    estimate = await storage.estimate();
  } catch {
    return;
  }
  if (!estimate) return;
  const { quota, usage } = estimate;
  if (typeof quota !== 'number' || typeof usage !== 'number') return;
  const required = packs.reduce((sum, pack) => sum + pack.uncompressedBytes, 0);
  if (quota - usage < required) {
    throw new PrefetchQuotaError(
      `OPFS 配额不足：可用 ${quota - usage} 字节，需要 ${required} 字节`,
    );
  }
};

/**
 * 在短生命周期 Worker 内预取全部大包。任何单个包失败只记录到 `failed`，
 * 不影响其它包；全部失败由调用方回退到原内存路径。
 */
export const runWasm64Prefetch = async (
  packs: readonly PrefetchPack[],
  options: PrefetchOptions,
): Promise<PrefetchOutcome> => {
  const refs: Record<string, OpfsPackRef> = {};
  const failed: Record<string, string> = {};
  if (packs.length === 0) return { refs, failed };

  const storage = resolveStorage(options.storage);
  await checkQuota(storage, packs);
  const dir = await openNamespace(storage, options.namespace);
  await cleanStalePartials(dir);

  const zstd = await options.createZstd();
  const fetchImpl = options.fetchImpl ?? fetch;
  const hash = options.sha256 ?? sha256HexOf;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const queue = [...packs];
  const workers = Math.max(1, Math.min(options.concurrency ?? 2, queue.length));

  await Promise.all(
    Array.from({ length: workers }, async () => {
      for (let pack = queue.shift(); pack; pack = queue.shift()) {
        try {
          refs[pack.logicalName] = await prefetchOne(
            pack,
            dir,
            options.namespace,
            zstd,
            fetchImpl,
            timeoutMs,
            hash,
          );
        } catch (error) {
          failed[pack.logicalName] = error instanceof Error ? error.message : String(error);
        }
      }
    }),
  );

  return { refs, failed };
};
