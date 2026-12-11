/**
 * 设备能力分档：只影响持久缓存预算与是否自动启动 Lean。
 *
 * wasm 内存上限固定 1GiB（Init 导入峰值需要），这里不碰它。
 * 低端设备的问题不是堆上限不够，而是「下载 102MB + 写入缓存」会和解压、wasm 堆抢内存，
 * 所以只在低内存档位下调缓存预算，并把自动启动交还给用户。
 */

import {
  DEFAULT_HARD_THRESHOLD_RATIO,
  DEFAULT_SOFT_THRESHOLD_RATIO,
  DEFAULT_WARNING_THRESHOLD_RATIO,
} from '../runtime/lean-memory-guard';

export type MemoryTier = 'low' | 'standard';

const MIB = 1024 * 1024;

export const CACHE_BUDGET_BYTES: Record<MemoryTier, number> = {
  /** 低内存：只留常用资产，给解压与 wasm 堆腾空间。 */
  low: 128 * MIB,
  /** 默认：沿用 @wasm-idle/core 的 512MiB LRU。 */
  standard: 512 * MIB,
};

/**
 * wasm64 运行时的单实例线性内存守卫上限：按设备内存档位区分。
 * - 低内存/移动端（`low`）保持保守的 2.5 GiB（2560 MiB），高于 Std + 基础 Mathlib 基线（约 1.9 GiB）
 *   同时避免撑爆移动设备标签页；
 * - 桌面端（`standard`）放宽至 8 GiB（8192 MiB），发挥 Memory64 突破 4 GiB 寻址上限的能力，
 *   允许同时加载 `Ring` + `Linarith` + `NormNum` + `Nat.Prime` 等多战术组合而不被过紧的 3 GiB 天花板误杀。
 */
export const WASM64_MEMORY_BUDGET_BYTES: Record<MemoryTier, number> = {
  low: 2560 * MIB,
  standard: 8192 * MIB,
};

/**
 * wasm64 的内存护栏阈值：基线约 1.9 GiB，不能沿用 wasm32 的 0.6 / 0.72。
 * warning 只在日志里提示；soft 达到后才在空闲后回收，并额外留出宽限期，
 * 避免用户刚停手就重建 Worker、重新解压挂载上百 MB 的库。
 */
export const WASM64_MEMORY_THRESHOLDS = {
  warningThresholdRatio: 0.8,
  softThresholdRatio: 0.9,
  hardThresholdRatio: 0.97,
  idleRecycleDelayMs: 30_000,
} as const;

/**
 * 挂载 Mathlib 时的 wasm64 加强护栏：
 * Mathlib 模块解压与类型检查峰值波动更大，提前预警并在 90% 触发硬停机归因保护，防止 V8/标签页静默 OOM。
 */
export const WASM64_MATHLIB_MEMORY_THRESHOLDS = {
  warningThresholdRatio: 0.75,
  softThresholdRatio: 0.83,
  hardThresholdRatio: 0.9,
  idleRecycleDelayMs: 20_000,
} as const;

/**
 * ============================================================================
 * EXPERIMENTAL: Lean WebAssembly 运行时架构选择（默认仍为稳定的 wasm32）
 * ----------------------------------------------------------------------------
 * 注意：wasm64 目前仍属于实验性特性，可能存在稳定性、内存释放或浏览器兼容性问题，
 * 切勿将其作为默认或生产运行时使用，仅提供给有需要的用户手动切换试用。
 * ============================================================================
 */
export type LeanRuntimeArch = 'wasm32' | 'wasm64';

export const DEFAULT_RUNTIME_ARCH: LeanRuntimeArch = 'wasm32';

export const WASM32_MEMORY_BYTES = 1024 * MIB;

export type MemorySignals = {
  /** navigator.deviceMemory，单位 GiB；Safari / Firefox 不提供。 */
  deviceMemory?: number;
  hardwareConcurrency?: number;
  /** 粗指针近似触屏设备；触屏笔记本也可能命中，所以只作辅助信号。 */
  coarsePointer?: boolean;
};

export const detectMemoryTier = (signals: MemorySignals): MemoryTier => {
  const memory = signals.deviceMemory;
  if (typeof memory === 'number' && memory > 0) {
    return memory <= 4 ? 'low' : 'standard';
  }
  // deviceMemory 缺失时只对「核数少 + 触屏」降档，避免桌面浏览器被误判。
  const cores = signals.hardwareConcurrency;
  if (typeof cores === 'number' && cores > 0 && cores <= 4 && signals.coarsePointer === true) {
    return 'low';
  }
  return 'standard';
};

export const cacheBudgetBytes = (tier: MemoryTier): number => CACHE_BUDGET_BYTES[tier];

export const wasm64MaxMemoryBytes = (tier: MemoryTier): number => WASM64_MEMORY_BUDGET_BYTES[tier];

/** 按用户所选运行时架构计算 Wasm 堆上限：默认 wasm32 固定 1 GiB，实验性 wasm64 按设备分档。 */
export const resolveRuntimeMemoryCeiling = (arch: LeanRuntimeArch, tier: MemoryTier): number =>
  arch === 'wasm64' ? wasm64MaxMemoryBytes(tier) : WASM32_MEMORY_BYTES;

export type RuntimeMemoryProfile = {
  readonly maxBytes: number;
  readonly warningThresholdRatio?: number;
  readonly softThresholdRatio?: number;
  readonly hardThresholdRatio?: number;
  readonly idleRecycleDelayMs?: number;
};

export type RuntimeMemoryProfileOptions = {
  /** 是否已启用 Mathlib 扩展：启用时收紧 wasm64 护栏留出更多 OOM 安全缓冲。 */
  readonly mathlibActive?: boolean;
};

/**
 * 按运行时架构给出内存护栏配置：wasm32 继续沿用 1 GiB + 默认三级阈值；
 * wasm64 使用更高的 warning / soft / hard 线，并在空闲后延迟回收；
 * 挂载 Mathlib 时进一步收紧硬限与空闲回收宽限期。
 */
export const resolveRuntimeMemoryProfile = (
  arch: LeanRuntimeArch,
  tier: MemoryTier,
  options: RuntimeMemoryProfileOptions = {},
): RuntimeMemoryProfile =>
  arch === 'wasm64'
    ? {
        maxBytes: wasm64MaxMemoryBytes(tier),
        ...(options.mathlibActive ? WASM64_MATHLIB_MEMORY_THRESHOLDS : WASM64_MEMORY_THRESHOLDS),
      }
    : {
        maxBytes: WASM32_MEMORY_BYTES,
        warningThresholdRatio: DEFAULT_WARNING_THRESHOLD_RATIO,
        softThresholdRatio: DEFAULT_SOFT_THRESHOLD_RATIO,
        hardThresholdRatio: DEFAULT_HARD_THRESHOLD_RATIO,
        idleRecycleDelayMs: 0,
      };

/** 查询浏览器持久存储剩余配额（字节）；不可用或受限时返回 null。 */
export const probeStorageFreeBytes = async (
  storage?: Pick<StorageManager, 'estimate'> | null,
): Promise<number | null> => {
  const manager =
    storage !== undefined
      ? storage
      : typeof navigator === 'undefined'
        ? null
        : (navigator.storage ?? null);
  if (!manager || typeof manager.estimate !== 'function') return null;
  try {
    const estimate = await manager.estimate();
    if (
      typeof estimate.quota === 'number' &&
      Number.isFinite(estimate.quota) &&
      typeof estimate.usage === 'number' &&
      Number.isFinite(estimate.usage)
    ) {
      return Math.max(0, estimate.quota - estimate.usage);
    }
    return null;
  } catch {
    return null;
  }
};

type MemoryProbeScope = {
  Memory?: typeof WebAssembly.Memory;
};

/** 探测当前宿主是否同时支持 wasm64 与共享内存（`index: 'i64', shared: true`）。 */
export const probeMemory64Support = (scope: MemoryProbeScope = {}): boolean => {
  const Memory =
    scope.Memory ?? (typeof WebAssembly === 'undefined' ? undefined : WebAssembly.Memory);
  if (typeof Memory !== 'function') return false;
  try {
    // TS 内置 WebAssembly.MemoryDescriptor 尚未普遍包含 memory64 的 index 字段；
    // 不支持的引擎会直接抛 TypeError/RangeError，视为不支持 wasm64。
    new Memory({
      initial: 1,
      maximum: 16,
      shared: true,
      index: 'i64',
    } as unknown as WebAssembly.MemoryDescriptor);
    return true;
  } catch {
    return false;
  }
};

/** 低内存或用户开了省流模式时都不自动下载，交由用户确认。 */
export const shouldAutoStart = (tier: MemoryTier, saveData: boolean): boolean =>
  tier !== 'low' && !saveData;

type NavigatorSignals = {
  deviceMemory?: number;
  hardwareConcurrency?: number;
};

type SignalScope = {
  navigator?: NavigatorSignals;
  matchMedia?: (query: string) => { matches: boolean };
};

/** 读宿主环境的信号；注入 scope 只为单测，生产走全局 navigator / matchMedia。 */
export const readMemorySignals = (scope: SignalScope = {}): MemorySignals => {
  const nav: NavigatorSignals | undefined =
    scope.navigator ??
    (typeof navigator === 'undefined' ? undefined : (navigator as NavigatorSignals));
  const media =
    scope.matchMedia ??
    (typeof window === 'undefined' ? undefined : window.matchMedia?.bind(window));

  let coarsePointer: boolean | undefined;
  try {
    coarsePointer = media ? media('(pointer: coarse)').matches : undefined;
  } catch {
    coarsePointer = undefined;
  }

  return {
    deviceMemory: typeof nav?.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    hardwareConcurrency:
      typeof nav?.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined,
    coarsePointer,
  };
};

export const currentMemoryTier = (): MemoryTier => detectMemoryTier(readMemorySignals());
