/**
 * wasm32 共享线性内存分配器：
 * 优先按请求的上限（桌面端 4 GiB / 65,536 页）分配 `WebAssembly.Memory({ shared: true })`；
 * 若宿主（如受限 WebView、32 位进程或虚拟地址空间紧张的浏览器）抛 `RangeError`，
 * 自动按 `2 GiB -> 1 GiB` 逐级降级，并把实际获批上限回传给内存守卫。
 */

import type { MemoryTier } from '../site/device';

const PAGE_BYTES = 65536;
const MIB = 1024 * 1024;

export const WASM32_INITIAL_PAGES = 4096; // 256 MiB
export const WASM32_MAX_PAGES = 65536; // 4 GiB
export const WASM32_INITIAL_MEMORY_BYTES = WASM32_INITIAL_PAGES * PAGE_BYTES; // 256 MiB
export const WASM32_MOBILE_MAX_MEMORY_BYTES = 1024 * MIB; // 1 GiB mobile ceiling
export const WASM32_MOBILE_PEAK_BUDGET_BYTES = 800 * MIB; // <= 800 MiB peak budget on low tier
export const WASM32_DESKTOP_MAX_MEMORY_BYTES = 4096 * MIB; // 4 GiB desktop wasm32 ceiling
export const WASM32_DESKTOP_PEAK_BUDGET_BYTES = 4096 * MIB; // <= 4 GiB peak budget on desktop
export const WASM32_SERVER_MAX_MEMORY_BYTES = 512 * MIB;

export type Wasm32MemoryBudgetSpec = {
  readonly maxMemoryBytes: number;
  readonly peakBudgetBytes: number;
};

export const WASM32_MEMORY_BUDGETS: Readonly<Record<MemoryTier, Wasm32MemoryBudgetSpec>> = {
  low: {
    maxMemoryBytes: WASM32_MOBILE_MAX_MEMORY_BYTES,
    peakBudgetBytes: WASM32_MOBILE_PEAK_BUDGET_BYTES,
  },
  standard: {
    maxMemoryBytes: WASM32_DESKTOP_MAX_MEMORY_BYTES,
    peakBudgetBytes: WASM32_DESKTOP_PEAK_BUDGET_BYTES,
  },
};

export const wasm32MemoryBudgetForTier = (tier: MemoryTier): Wasm32MemoryBudgetSpec =>
  WASM32_MEMORY_BUDGETS[tier];

export const WASM32_FALLBACK_MAX_BYTES = [2048 * MIB, 1024 * MIB] as const;
const FALLBACK_MAX_BYTES = WASM32_FALLBACK_MAX_BYTES;

export type AllocatedWasm32Memory = {
  readonly memory: WebAssembly.Memory;
  readonly maxMemoryBytes: number;
};

type MemoryConstructor = new (descriptor: WebAssembly.MemoryDescriptor) => WebAssembly.Memory;

const clampMaxPages = (bytes: number): number => {
  const pages = Math.floor(bytes / PAGE_BYTES);
  return Math.max(WASM32_INITIAL_PAGES, Math.min(WASM32_MAX_PAGES, pages));
};

export const allocateSharedWasm32Memory = (
  requestedMaxBytes: number,
  MemoryCtor: MemoryConstructor = WebAssembly.Memory,
): AllocatedWasm32Memory => {
  const primaryPages = clampMaxPages(requestedMaxBytes);
  const primaryBytes = primaryPages * PAGE_BYTES;
  const candidateBytes = [
    primaryBytes,
    ...FALLBACK_MAX_BYTES.filter((bytes) => bytes < primaryBytes),
  ];

  let lastError: unknown;
  for (const bytes of candidateBytes) {
    try {
      const memory = new MemoryCtor({
        initial: WASM32_INITIAL_PAGES,
        maximum: bytes / PAGE_BYTES,
        shared: true,
      });
      return { memory, maxMemoryBytes: bytes };
    } catch (error) {
      lastError = error;
      if (!(error instanceof RangeError)) throw error;
    }
  }
  throw lastError;
};
