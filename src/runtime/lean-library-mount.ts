/**
 * Lean 运行时库分片挂载（wasm32 / wasm64 共用）：
 * - OPFS 分片挂载为 0 字节懒读 MEMFS 节点，仅按需读取实际打开的 `.olean`；
 * - 无 OPFS 回退到 `library` SAB 时，单分片文件直接零拷贝传递 `subarray` 视图。
 */
import {
  mountLazyMemfsFile,
  openOpfsSyncReader,
  readSegments,
  type LazyFileSegment,
  type LazyFreePtr,
  type LazyFsApi,
  type LazyHeapView,
  type LazyMemfsStreamOps,
  type SyncPackReader,
} from './lazy-memfs';
import { parsePackIndexJson, type PackIndex } from './manifest-schema';
import type { OpfsPackRef } from './opfs-pack-store';

export const LIBRARY_ROOT = '/lean/lib/lean';

/**
 * 允许挂载的库路径：首个目录是模块根（Init / Std / Lean / Lake / Batteries / Mathlib /
 * Aesop / Qq …），后续只允许普通标识符与点号。禁止 `..`、绝对路径与其它后缀。
 */
const LIBRARY_PATH =
  /^[A-Za-z0-9_]+(\/[A-Za-z0-9_.-]+)*\.(olean(\.server|\.private)?|ilean|ir|ir\.sig)$/;

/**
 * 校验库条目相对路径：满足允许的字符与后缀，且任何路径段都不得为 `.` 或 `..`。
 */
export const isValidLibraryPath = (filePath: string): boolean => {
  if (!LIBRARY_PATH.test(filePath)) return false;
  return filePath.split('/').every((segment) => segment !== '.' && segment !== '..');
};

/** 最小的 UTC TZif 文件：Lean 的 IO 时间处理需要真实的 /etc/localtime。 */
export const UTC_TZIF = Uint8Array.from([
  84, 90, 105, 102, 50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 85, 84, 67, 0, 84, 90, 105,
  102, 50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 85, 84, 67, 0, 10, 85, 84, 67, 48, 10,
]);

type SabChunk = {
  readonly kind: 'sab';
  readonly offset: number;
  readonly uncompressedBytes: number;
  readonly bytes: Uint8Array;
};

type OpfsChunk = {
  readonly kind: 'opfs';
  readonly offset: number;
  readonly uncompressedBytes: number;
  readonly reader: SyncPackReader;
};

type ResolvedChunk = SabChunk | OpfsChunk;

/** 剥离 `.gz` / `.gz.bin` / `.zst` / `.zst.bin` 压缩后缀，得到逻辑分片名。 */
export const normalizeChunkLogicalName = (chunkPath: string): string =>
  chunkPath.replace(/\.(?:gz|zst)(?:\.bin)?$/, '');

const parseSortedIndexes = (
  library: Readonly<Record<string, Uint8Array>>,
): Array<{ key: string; index: PackIndex }> => {
  const indexKeys = Object.keys(library)
    .filter((key) => key.endsWith('.index.json'))
    .sort();
  if (indexKeys.length === 0) throw new Error('Lean 库索引缺失');
  const decoder = new TextDecoder();
  return indexKeys.map((key) => {
    const indexBytes = library[key];
    if (!indexBytes) throw new Error(`Lean 库索引 ${key} 缺失`);
    // TextDecoder.decode 在浏览器里拒绝 SharedArrayBuffer 视图（"must not be shared"），
    // 索引只有数百 KB，先复制成普通缓冲再解码。
    return {
      key,
      index: parsePackIndexJson(decoder.decode(new Uint8Array(indexBytes)), `Lean 库索引 ${key}`),
    };
  });
};

const resolveSabChunks = (
  chunks: PackIndex['chunks'],
  library: Readonly<Record<string, Uint8Array>>,
): SabChunk[] =>
  chunks
    .map((chunk) => {
      const bytes = library[normalizeChunkLogicalName(chunk.path)];
      if (!(bytes instanceof Uint8Array) || bytes.byteLength !== chunk.uncompressedBytes) {
        throw new Error(`Lean 库分片 ${chunk.path} 缺失或长度不符`);
      }
      return {
        kind: 'sab' as const,
        offset: chunk.offset,
        uncompressedBytes: chunk.uncompressedBytes,
        bytes,
      };
    })
    .sort((left, right) => left.offset - right.offset);

const extractSabFile = (
  file: PackIndex['files'][number],
  chunks: readonly SabChunk[],
): Uint8Array => {
  const parts: Uint8Array[] = [];
  let total = 0;
  let coveredEnd = file.offset;
  for (const chunk of chunks) {
    const start = Math.max(file.offset, chunk.offset, coveredEnd);
    const end = Math.min(file.offset + file.bytes, chunk.offset + chunk.uncompressedBytes);
    if (start >= end) continue;
    parts.push(chunk.bytes.subarray(start - chunk.offset, end - chunk.offset));
    total += end - start;
    coveredEnd = end;
  }
  if (total !== file.bytes) throw new Error(`Lean 库条目 ${file.path} 被截断`);
  // 单分片文件直接零拷贝传回 SharedArrayBuffer subarray，只对跨分片文件拼接新缓冲。
  if (parts.length === 1) return parts[0]!;
  const out = new Uint8Array(file.bytes);
  let written = 0;
  for (const part of parts) {
    out.set(part, written);
    written += part.byteLength;
  }
  return out;
};

/**
 * 把每个 `<prefix>.index.json` 描述的分片还原成 `{ path, bytes }`（单分片文件零拷贝视图）。
 * 主要保留给单测直接校验索引校验与拼接逻辑。
 */
export const unpackLibraries = (
  library: Readonly<Record<string, Uint8Array>>,
): Array<{ path: string; bytes: Uint8Array }> => {
  const indexes = parseSortedIndexes(library);
  const mounted = new Map<string, Uint8Array>();
  for (const { index } of indexes) {
    const chunks = resolveSabChunks(index.chunks, library);
    for (const file of index.files) {
      if (!isValidLibraryPath(file.path)) throw new Error(`Lean 库条目非法: ${file.path}`);
      if (mounted.has(file.path)) throw new Error(`Lean 库条目重复: ${file.path}`);
      mounted.set(file.path, extractSabFile(file, chunks));
    }
  }
  return [...mounted].map(([path, bytes]) => ({ path, bytes }));
};

/** 单库入口（兼容旧调用点与单测）：等价于展开 library 里所有索引。 */
export const unpackLibrary = unpackLibraries;

export type OpenOpfsReader = (dirName: string, fileName: string) => Promise<SyncPackReader>;

/**
 * 流式挂载全部分片到 MEMFS：
 * - OPFS 分片挂载为 0 字节懒读节点，关闭由返回的句柄列表统一管理；
 * - SAB 分片（零 OPFS 或单分片回退）直接流式传入 `writeFile(..., { canOwn: true })`，不再攒全量数组。
 */
export const mountLibraries = async (
  fs: LazyFsApi,
  library: Readonly<Record<string, Uint8Array>>,
  opfsPacks?: Readonly<Record<string, OpfsPackRef>>,
  openReader: OpenOpfsReader = (dir, file) => openOpfsSyncReader(dir, file),
  heapView?: LazyHeapView,
  freePtr?: LazyFreePtr,
): Promise<SyncPackReader[]> => {
  const indexes = parseSortedIndexes(library);
  const createdDirs = new Set<string>();
  const seenPaths = new Set<string>();
  const opsCache = new WeakMap<LazyMemfsStreamOps, LazyMemfsStreamOps>();
  const readerByName = new Map<string, SyncPackReader>();
  const openedReaders: SyncPackReader[] = [];
  const supportsLazy = typeof fs.lookupPath === 'function';

  const ensureParentDir = (target: string): void => {
    const dir = target.slice(0, target.lastIndexOf('/'));
    if (dir && !createdDirs.has(dir)) {
      fs.mkdirTree(dir);
      createdDirs.add(dir);
    }
  };

  try {
    for (const { index } of indexes) {
      const chunks: ResolvedChunk[] = [];
      for (const chunk of index.chunks) {
        const logicalName = normalizeChunkLogicalName(chunk.path);
        const opfsRef = opfsPacks?.[logicalName];
        if (opfsRef && supportsLazy) {
          if (opfsRef.bytes !== chunk.uncompressedBytes) {
            throw new Error(`Lean 库分片 ${chunk.path} 缺失或长度不符`);
          }
          let reader = readerByName.get(logicalName);
          if (!reader) {
            reader = await openReader(opfsRef.dir, opfsRef.fileName);
            readerByName.set(logicalName, reader);
            openedReaders.push(reader);
          }
          chunks.push({
            kind: 'opfs',
            offset: chunk.offset,
            uncompressedBytes: chunk.uncompressedBytes,
            reader,
          });
        } else {
          const bytes = library[logicalName];
          if (!(bytes instanceof Uint8Array) || bytes.byteLength !== chunk.uncompressedBytes) {
            throw new Error(`Lean 库分片 ${chunk.path} 缺失或长度不符`);
          }
          chunks.push({
            kind: 'sab',
            offset: chunk.offset,
            uncompressedBytes: chunk.uncompressedBytes,
            bytes,
          });
        }
      }
      chunks.sort((left, right) => left.offset - right.offset);

      // index.files 与 chunks 都按 offset 升序：用双指针顺序推进，把每个 index 的
      // 重叠扫描从 O(F × C) 降到 O(F + C)，为全量 Mathlib（6 万+ 文件）铺路。
      // 正常产物已排序；遇到手工/旧版乱序索引时只做一次 O(F log F) 兜底排序。
      let orderedFiles = index.files;
      for (let cursor = 1; cursor < orderedFiles.length; cursor += 1) {
        if (orderedFiles[cursor - 1]!.offset > orderedFiles[cursor]!.offset) {
          orderedFiles = [...orderedFiles].sort((left, right) => left.offset - right.offset);
          break;
        }
      }
      let chunkCursor = 0;
      for (const file of orderedFiles) {
        if (!isValidLibraryPath(file.path)) throw new Error(`Lean 库条目非法: ${file.path}`);
        if (seenPaths.has(file.path)) throw new Error(`Lean 库条目重复: ${file.path}`);
        seenPaths.add(file.path);

        const fileEnd = file.offset + file.bytes;
        while (
          chunkCursor < chunks.length &&
          chunks[chunkCursor]!.offset + chunks[chunkCursor]!.uncompressedBytes <= file.offset
        ) {
          chunkCursor += 1;
        }

        const overlaps: Array<{
          chunk: ResolvedChunk;
          localStart: number;
          localEnd: number;
        }> = [];
        let covered = 0;
        let coveredEnd = file.offset;
        for (let cursor = chunkCursor; cursor < chunks.length; cursor += 1) {
          const chunk = chunks[cursor]!;
          if (chunk.offset >= fileEnd) break;
          const start = Math.max(file.offset, chunk.offset, coveredEnd);
          const end = Math.min(fileEnd, chunk.offset + chunk.uncompressedBytes);
          if (start >= end) continue;
          overlaps.push({
            chunk,
            localStart: start - chunk.offset,
            localEnd: end - chunk.offset,
          });
          covered += end - start;
          coveredEnd = end;
        }
        if (covered !== file.bytes) throw new Error(`Lean 库条目 ${file.path} 被截断`);

        const target = `${LIBRARY_ROOT}/${file.path}`;
        ensureParentDir(target);

        if (overlaps.length > 0 && overlaps.every((item) => item.chunk.kind === 'opfs')) {
          const segments: LazyFileSegment[] = overlaps.map((item) => ({
            reader: (item.chunk as OpfsChunk).reader,
            fileOffset: item.localStart,
            byteLength: item.localEnd - item.localStart,
          }));
          mountLazyMemfsFile(fs, target, file.bytes, segments, opsCache, heapView, freePtr);
        } else if (overlaps.length === 1 && overlaps[0]!.chunk.kind === 'sab') {
          const only = overlaps[0]!;
          fs.writeFile(
            target,
            (only.chunk as SabChunk).bytes.subarray(only.localStart, only.localEnd),
            { canOwn: true },
          );
        } else {
          const out = new Uint8Array(file.bytes);
          let written = 0;
          for (const item of overlaps) {
            const len = item.localEnd - item.localStart;
            if (item.chunk.kind === 'sab') {
              out.set(item.chunk.bytes.subarray(item.localStart, item.localEnd), written);
            } else {
              const read = readSegments(
                [{ reader: item.chunk.reader, fileOffset: item.localStart, byteLength: len }],
                0,
                out,
                written,
                len,
              );
              if (read !== len) {
                throw new Error(
                  `OPFS 分片短读 (${file.path}): 预期 ${len} 字节，实际 ${read} 字节`,
                );
              }
            }
            written += len;
          }
          fs.writeFile(target, out, { canOwn: true });
        }
      }
    }
    return openedReaders;
  } catch (error) {
    for (const reader of openedReaders) {
      try {
        reader.close();
      } catch {
        // 清理失败不覆盖真实异常。
      }
    }
    throw error;
  }
};
