/**
 * wasm64 (Memory64) 共享线性内存分配器：
 * - 非 iOS（桌面端与 Android/非 iOS 旗舰）优先按 16 GiB 分配，触发 `RangeError` 时
 *   按 `16 GiB -> 8 GiB -> 4 GiB -> 2 GiB` 逐级优雅降级；
 * - iOS / iPadOS（`low` 档位）默认 2 GiB，触发 `RangeError` 时降级到 1 GiB，
 *   避免静默 Jetsam 强杀标签页。
 */

import type { MemoryTier } from '../site/device';

const PAGE_BYTES = 65536;
const MIB = 1024 * 1024;

export const WASM64_INITIAL_PAGES = 4096; // 256 MiB
export const WASM64_INITIAL_MEMORY_BYTES = WASM64_INITIAL_PAGES * PAGE_BYTES; // 256 MiB
export const WASM64_MAX_PAGES = 262144; // 16 GiB
export const WASM64_IOS_MAX_MEMORY_BYTES = 2048 * MIB; // 2 GiB unified iOS/iPadOS ceiling
export const WASM64_DESKTOP_MAX_MEMORY_BYTES = 16384 * MIB; // 16 GiB non-iOS ceiling

export const WASM64_DESKTOP_FALLBACK_MAX_BYTES = [8192 * MIB, 4096 * MIB, 2048 * MIB] as const;
export const WASM64_IOS_FALLBACK_MAX_BYTES = [1024 * MIB] as const;

export const WASM64_MEMORY_BUDGETS: Readonly<Record<MemoryTier, number>> = {
  low: WASM64_IOS_MAX_MEMORY_BYTES,
  standard: WASM64_DESKTOP_MAX_MEMORY_BYTES,
};

export const wasm64MaxMemoryBytesForTier = (tier: MemoryTier): number =>
  WASM64_MEMORY_BUDGETS[tier];

export type AllocatedWasm64Memory = {
  readonly memory: WebAssembly.Memory;
  readonly maxMemoryBytes: number;
};

type Memory64Descriptor = WebAssembly.MemoryDescriptor & {
  readonly index: 'i64';
};

type MemoryConstructor = new (descriptor: WebAssembly.MemoryDescriptor) => WebAssembly.Memory;

const clampMaxPages = (bytes: number): number => {
  const pages = Math.floor(bytes / PAGE_BYTES);
  return Math.max(WASM64_INITIAL_PAGES, Math.min(WASM64_MAX_PAGES, pages));
};

/** 计算从请求上限开始的 Memory64 `RangeError` 降级阶梯（字节）。 */
export const buildWasm64FallbackLadder = (requestedMaxBytes: number): readonly number[] => {
  const primaryPages = clampMaxPages(requestedMaxBytes);
  const primaryBytes = primaryPages * PAGE_BYTES;
  const ladder =
    primaryBytes <= WASM64_IOS_MAX_MEMORY_BYTES
      ? WASM64_IOS_FALLBACK_MAX_BYTES
      : WASM64_DESKTOP_FALLBACK_MAX_BYTES;
  return [primaryBytes, ...ladder.filter((bytes) => bytes < primaryBytes)];
};

export const allocateSharedWasm64Memory = (
  requestedMaxBytes: number,
  MemoryCtor: MemoryConstructor = WebAssembly.Memory,
): AllocatedWasm64Memory => {
  const candidateBytes = buildWasm64FallbackLadder(requestedMaxBytes);

  let lastError: unknown;
  for (const bytes of candidateBytes) {
    try {
      const descriptor: Memory64Descriptor = {
        initial: WASM64_INITIAL_PAGES,
        maximum: bytes / PAGE_BYTES,
        shared: true,
        index: 'i64',
      };
      const memory = new MemoryCtor(descriptor as unknown as WebAssembly.MemoryDescriptor);
      return { memory, maxMemoryBytes: bytes };
    } catch (error) {
      lastError = error;
      if (!(error instanceof RangeError)) throw error;
    }
  }
  throw lastError;
};
