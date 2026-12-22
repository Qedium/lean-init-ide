/**
 * 解析 HTTP Range 头，只接受单个 bytes 区间（Service Worker 的分片格式）。
 * 单独放成纯模块，便于单测边界，也让 Pages Function 与前端共用同一套语义。
 */
export type ByteRange = { start: number; end: number };

export const parseRangeHeader = (header: string | null, size: number): ByteRange | null => {
  if (header === null || !Number.isSafeInteger(size) || size <= 0) return null;
  const match = /^bytes=(\d+)-(\d*)$/.exec(header.trim());
  if (!match) return null;

  const start = Number(match[1]);
  if (!Number.isSafeInteger(start) || start < 0 || start >= size) {
    return null;
  }

  const rawEnd = match[2];
  if (rawEnd === '') {
    return { start, end: size - 1 };
  }

  const parsedEnd = Number(rawEnd);
  if (parsedEnd < start) return null;
  return { start, end: Number.isSafeInteger(parsedEnd) ? Math.min(parsedEnd, size - 1) : size - 1 };
};
