/**
 * 设备能力分档：决定持久缓存预算、是否自动启动 Lean 以及 Wasm 堆上限。
 *
 * 低端/移动设备的问题在于：
 * 1. 「下载 102MB + 写入缓存 + 解析 3.5MB Monaco」会和解压、wasm 堆抢内存与主线程；
 * 2. Safari/iOS 不暴露 `navigator.deviceMemory` 且现代 iPhone 均为 6 核，
 *    不能只看 `hardwareConcurrency <= 4`，需要结合 `(pointer: coarse)` 与 `(hover: none)` 识别触屏移动设备。
 *
 * wasm32 底层产物（`lean.wasm`）已以 `-sMAXIMUM_MEMORY=4294967296` 链接：
 * - iOS/iPadOS 与低内存档（`low`）保持保守 1 GiB + Jetsam-safe 阈值（65%/75%/85%）；
 * - 非 iOS（桌面端与 Android/非 iOS 移动旗舰，`standard`）释放完整 4 GiB 寻址上限，配合渐进式内存护栏与 RangeError 自动降级。
 */

export type IOSNavigatorLike = {
  readonly userAgent?: string;
  readonly platform?: string;
  readonly maxTouchPoints?: number;
};

/**
 * 显式识别 iOS / iPadOS（含 iPadOS 桌面 UA 模式）：
 * - `/iPhone|iPod|iPad/i.test(userAgent)` 命中传统 iPhone / iPod / iPad UA；
 * - `platform === 'MacIntel' && maxTouchPoints > 1` 命中开启桌面网站的 iPadOS。
 */
export const isIOSDevice = (nav?: IOSNavigatorLike): boolean => {
  const target: IOSNavigatorLike | undefined =
    nav ?? (typeof navigator === 'undefined' ? undefined : (navigator as IOSNavigatorLike));
  if (!target) return false;
  const ua = typeof target.userAgent === 'string' ? target.userAgent : '';
  if (/iPhone|iPod|iPad/i.test(ua)) return true;
  return (
    target.platform === 'MacIntel' &&
    typeof target.maxTouchPoints === 'number' &&
    target.maxTouchPoints > 1
  );
};

export type MemoryTier = 'low' | 'standard';

const MIB = 1024 * 1024;

export const CACHE_BUDGET_BYTES: Record<MemoryTier, number> = {
  /** 低内存 / iOS Jetsam-safe：只留常用资产，给解压与 wasm 堆腾空间。 */
  low: 128 * MIB,
  /** 默认：标准 512MiB 内存档位。 */
  standard: 512 * MIB,
};

/**
 * wasm32 运行时的单实例线性内存上限：按设备内存档位区分。
 * - iOS/iPadOS 或低内存设备（`low`）维持 1 GiB，避免 WebKit Jetsam 静默杀标签页；
 * - 非 iOS（桌面端与 Android/非 iOS 移动旗舰，`standard`）释放 wasm32 真正的 4 GiB（65,536 页）上限。
 */
export const WASM32_MEMORY_BUDGET_BYTES: Record<MemoryTier, number> = {
  low: 1024 * MIB,
  standard: 4096 * MIB,
};

/**
 * iOS / iPadOS 及低内存档位的 Jetsam-safe wasm32 护栏阈值：
 * 收紧告警/软回收/硬停机线（65% / 75% / 85%），空闲立即回收，抢在 Jetsam 强杀前释放堆。
 */
export const WASM32_LOW_MEMORY_THRESHOLDS = {
  warningThresholdRatio: 0.65,
  softThresholdRatio: 0.75,
  hardThresholdRatio: 0.85,
  idleRecycleDelayMs: 0,
} as const;

/**
 * 桌面端与非 iOS 旗舰 4 GiB wasm32 护栏阈值：
 * 相比 1 GiB 档位放宽告警/软回收比例，并留出 20 秒空闲回收宽限期，
 * 避免用户在 4 GiB 堆下稍作停顿就触发不必要的 Worker 重建。
 */
export const WASM32_STANDARD_MEMORY_THRESHOLDS = {
  warningThresholdRatio: 0.75,
  softThresholdRatio: 0.85,
  hardThresholdRatio: 0.94,
  idleRecycleDelayMs: 20_000,
} as const;

/**
 * wasm64 运行时的单实例线性内存守卫上限：按设备内存档位区分。
 * - iOS/iPadOS 或低内存设备（`low`）收敛为 2 GiB（2048 MiB），配合 1 GiB 降级阶梯防止 Jetsam；
 * - 非 iOS（桌面端与 Android/非 iOS 移动旗舰，`standard`）放宽至 16 GiB（16384 MiB），
 *   配合 `16 -> 8 -> 4 -> 2 GiB` 优雅 RangeError 降级阶梯，充分发挥 Memory64 寻址能力。
 */
export const WASM64_MEMORY_BUDGET_BYTES: Record<MemoryTier, number> = {
  low: 2048 * MIB,
  standard: 16384 * MIB,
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

/** 保守的 wasm32 兜底上限（1 GiB）；非 iOS 端请优先通过 `wasm32MaxMemoryBytes(tier)` 获取 4 GiB。 */
export const WASM32_MEMORY_BYTES = WASM32_MEMORY_BUDGET_BYTES.low;

export type MemorySignals = {
  /** navigator.deviceMemory，单位 GiB；Safari / Firefox 不提供。 */
  deviceMemory?: number;
  hardwareConcurrency?: number;
  /** 粗指针近似触屏设备；仅作低核数设备的辅助信号。 */
  coarsePointer?: boolean;
  /** 无法悬停（`(hover: none)`）；保留字段用于诊断，不再单独将非 iOS 触屏旗舰判为 low。 */
  noHover?: boolean;
  /** 显式识别的 iOS / iPadOS 设备信号（含 iPadOS 桌面 UA 模式）。 */
  isIOS?: boolean;
};

export const detectMemoryTier = (signals: MemorySignals): MemoryTier => {
  // iOS / iPadOS 独立进入 Jetsam-safe low 档位，防止静默杀标签页。
  if (signals.isIOS === true) {
    return 'low';
  }
  const memory = signals.deviceMemory;
  if (typeof memory === 'number' && memory > 0) {
    return memory <= 4 ? 'low' : 'standard';
  }
  // 非 iOS 设备不再因为「粗指针 + 无法悬停」统一降档，让 Android 旗舰平板/手机享受与桌面一致的上限与降级阶梯。
  // 仅在缺失 deviceMemory 且核心数 <= 4 的触屏设备上保持保守降档。
  const cores = signals.hardwareConcurrency;
  if (typeof cores === 'number' && cores > 0 && cores <= 4 && signals.coarsePointer === true) {
    return 'low';
  }
  return 'standard';
};

export const cacheBudgetBytes = (tier: MemoryTier): number => CACHE_BUDGET_BYTES[tier];

export const wasm32MaxMemoryBytes = (tier: MemoryTier): number => WASM32_MEMORY_BUDGET_BYTES[tier];

export const wasm64MaxMemoryBytes = (tier: MemoryTier): number => WASM64_MEMORY_BUDGET_BYTES[tier];

/** 按用户所选运行时架构与设备档位计算 Wasm 堆上限：wasm32 为 1 GiB / 4 GiB，wasm64 为 2 GiB / 16 GiB。 */
export const resolveRuntimeMemoryCeiling = (arch: LeanRuntimeArch, tier: MemoryTier): number =>
  arch === 'wasm64' ? wasm64MaxMemoryBytes(tier) : wasm32MaxMemoryBytes(tier);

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
 * 按运行时架构与设备档位给出内存护栏配置：
 * - wasm32 低内存/iOS 档使用 1 GiB + Jetsam-safe 阈值（65% / 75% / 85%，立即空闲回收）；
 * - wasm32 标准档释放 4 GiB + 20s 空闲宽限期；
 * - wasm64 低内存/iOS 档使用 2 GiB，标准档释放 16 GiB，配合更高 warning / soft / hard 线与空闲延迟回收；
 * - 挂载 Mathlib 时进一步收紧硬限与空闲回收宽限期。
 */
export const resolveRuntimeMemoryProfile = (
  arch: LeanRuntimeArch,
  tier: MemoryTier,
  options: RuntimeMemoryProfileOptions = {},
): RuntimeMemoryProfile => {
  if (arch === 'wasm64') {
    return {
      maxBytes: wasm64MaxMemoryBytes(tier),
      ...(options.mathlibActive ? WASM64_MATHLIB_MEMORY_THRESHOLDS : WASM64_MEMORY_THRESHOLDS),
    };
  }
  if (tier === 'standard') {
    return {
      maxBytes: WASM32_MEMORY_BUDGET_BYTES.standard,
      ...WASM32_STANDARD_MEMORY_THRESHOLDS,
    };
  }
  return {
    maxBytes: WASM32_MEMORY_BUDGET_BYTES.low,
    ...WASM32_LOW_MEMORY_THRESHOLDS,
  };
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
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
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
  let noHover: boolean | undefined;
  try {
    coarsePointer = media ? media('(pointer: coarse)').matches : undefined;
    noHover = media ? media('(hover: none)').matches : undefined;
  } catch {
    coarsePointer = undefined;
    noHover = undefined;
  }

  return {
    ...(typeof nav?.deviceMemory === 'number' ? { deviceMemory: nav.deviceMemory } : {}),
    ...(typeof nav?.hardwareConcurrency === 'number'
      ? { hardwareConcurrency: nav.hardwareConcurrency }
      : {}),
    ...(coarsePointer !== undefined ? { coarsePointer } : {}),
    ...(noHover !== undefined ? { noHover } : {}),
    isIOS: isIOSDevice(nav),
  };
};

export const currentMemoryTier = (): MemoryTier => detectMemoryTier(readMemorySignals());
