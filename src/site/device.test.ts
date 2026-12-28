import { describe, expect, it } from 'vitest';
import {
  CACHE_BUDGET_BYTES,
  DEFAULT_RUNTIME_ARCH,
  WASM32_LOW_MEMORY_THRESHOLDS,
  WASM32_MEMORY_BUDGET_BYTES,
  WASM32_MEMORY_BYTES,
  WASM32_STANDARD_MEMORY_THRESHOLDS,
  WASM64_MATHLIB_MEMORY_THRESHOLDS,
  WASM64_MEMORY_BUDGET_BYTES,
  cacheBudgetBytes,
  detectMemoryTier,
  isIOSDevice,
  probeMemory64Support,
  probeStorageFreeBytes,
  readMemorySignals,
  resolveRuntimeMemoryCeiling,
  resolveRuntimeMemoryProfile,
  shouldAutoStart,
  wasm32MaxMemoryBytes,
  wasm64MaxMemoryBytes,
} from './device';

const MIB = 1024 * 1024;

describe('isIOSDevice', () => {
  it('显式识别 iPhone / iPod / iPad 与 iPadOS 桌面模式，不误伤 macOS 与 Android', () => {
    expect(
      isIOSDevice({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15',
      }),
    ).toBe(true);
    expect(
      isIOSDevice({
        userAgent: 'Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X)',
      }),
    ).toBe(true);
    expect(
      isIOSDevice({
        userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15',
      }),
    ).toBe(true);
    // iPadOS 开启桌面网站：UA 伪装成 Macintosh，但 platform === 'MacIntel' && maxTouchPoints > 1
    expect(
      isIOSDevice({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
        platform: 'MacIntel',
        maxTouchPoints: 5,
      }),
    ).toBe(true);
    // 普通 macOS 桌面机
    expect(
      isIOSDevice({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
        platform: 'MacIntel',
        maxTouchPoints: 0,
      }),
    ).toBe(false);
    // Android 旗舰手机/平板
    expect(
      isIOSDevice({
        userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro) AppleWebKit/537.36 Chrome/131.0',
        platform: 'Linux armv8l',
        maxTouchPoints: 5,
      }),
    ).toBe(false);
  });
});

describe('detectMemoryTier', () => {
  it('iOS / iPadOS 独立进入 Jetsam-safe low 档位（即便传入高核数或伪造 deviceMemory）', () => {
    expect(
      detectMemoryTier({
        isIOS: true,
        hardwareConcurrency: 6,
        coarsePointer: true,
        noHover: true,
      }),
    ).toBe('low');
    expect(detectMemoryTier({ isIOS: true, deviceMemory: 8, hardwareConcurrency: 10 })).toBe('low');
  });

  it('把 4GiB 及以下的非 iOS 设备判为 low', () => {
    expect(detectMemoryTier({ deviceMemory: 1 })).toBe('low');
    expect(detectMemoryTier({ deviceMemory: 2 })).toBe('low');
    expect(detectMemoryTier({ deviceMemory: 4 })).toBe('low');
  });

  it('把 6GiB 及以上判为 standard', () => {
    expect(detectMemoryTier({ deviceMemory: 6 })).toBe('standard');
    expect(detectMemoryTier({ deviceMemory: 8 })).toBe('standard');
  });

  it('非 iOS 触屏旗舰（Android 平板/手机等）不再仅因粗指针+无法悬停被降档为 low', () => {
    expect(
      detectMemoryTier({
        isIOS: false,
        hardwareConcurrency: 8,
        coarsePointer: true,
        noHover: true,
      }),
    ).toBe('standard');
    expect(
      detectMemoryTier({
        isIOS: false,
        hardwareConcurrency: 10,
        coarsePointer: true,
        noHover: true,
      }),
    ).toBe('standard');
    // 触屏桌面笔记本同样保持 standard。
    expect(detectMemoryTier({ hardwareConcurrency: 8, coarsePointer: true, noHover: false })).toBe(
      'standard',
    );
  });

  it('deviceMemory 缺失时，只有核心数 <= 4 且是触屏才保守降档', () => {
    expect(detectMemoryTier({ hardwareConcurrency: 4, coarsePointer: true })).toBe('low');
    expect(detectMemoryTier({ hardwareConcurrency: 4, coarsePointer: false })).toBe('standard');
    expect(detectMemoryTier({ hardwareConcurrency: 16, coarsePointer: true })).toBe('standard');
    expect(detectMemoryTier({})).toBe('standard');
  });

  it('忽略非法 deviceMemory 值，退回核心数判断', () => {
    expect(detectMemoryTier({ deviceMemory: 0, hardwareConcurrency: 2, coarsePointer: true })).toBe(
      'low',
    );
    expect(detectMemoryTier({ deviceMemory: Number.NaN })).toBe('standard');
  });
});

describe('cacheBudgetBytes', () => {
  it('低内存/iOS 档位把缓存压到 128MiB，标准档位保持 512MiB', () => {
    expect(cacheBudgetBytes('low')).toBe(128 * MIB);
    expect(cacheBudgetBytes('standard')).toBe(512 * MIB);
    expect(CACHE_BUDGET_BYTES.low).toBeLessThan(CACHE_BUDGET_BYTES.standard);
  });
});

describe('shouldAutoStart', () => {
  it('低内存/iOS 或省流模式都不自动启动', () => {
    expect(shouldAutoStart('low', false)).toBe(false);
    expect(shouldAutoStart('standard', true)).toBe(false);
    expect(shouldAutoStart('standard', false)).toBe(true);
  });
});

describe('readMemorySignals', () => {
  it('从注入的 scope 读取信号（含 coarsePointer、noHover 与 isIOS）', () => {
    expect(
      readMemorySignals({
        navigator: {
          deviceMemory: 2,
          hardwareConcurrency: 8,
          userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro)',
        },
        matchMedia: (query) => ({
          matches: query === '(pointer: coarse)' || query === '(hover: none)',
        }),
      }),
    ).toEqual({
      deviceMemory: 2,
      hardwareConcurrency: 8,
      coarsePointer: true,
      noHover: true,
      isIOS: false,
    });

    expect(
      readMemorySignals({
        navigator: {
          userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
          platform: 'MacIntel',
          maxTouchPoints: 5,
        },
        matchMedia: () => ({ matches: true }),
      }).isIOS,
    ).toBe(true);
  });

  it('缺少设备信号时只回填能读到的字段', () => {
    expect(readMemorySignals({ navigator: {}, matchMedia: () => ({ matches: false }) })).toEqual({
      deviceMemory: undefined,
      hardwareConcurrency: undefined,
      coarsePointer: false,
      noHover: false,
      isIOS: false,
    });
  });

  it('生产路径不带 scope 时也能正常返回', () => {
    const signals = readMemorySignals();
    expect(signals).toHaveProperty('coarsePointer');
    expect(signals).toHaveProperty('noHover');
    expect(signals).toHaveProperty('isIOS');
  });

  it('matchMedia 抛错时不影响其它信号', () => {
    const signals = readMemorySignals({
      navigator: { deviceMemory: 8 },
      matchMedia: () => {
        throw new Error('unsupported');
      },
    });
    expect(signals.deviceMemory).toBe(8);
    expect(signals.coarsePointer).toBeUndefined();
    expect(signals.noHover).toBeUndefined();
    expect(signals.isIOS).toBe(false);
  });
});

describe('wasm32/wasm64 memory ceilings & probeMemory64Support', () => {
  it('iOS/低内存与标准档位返回对应的 wasm32 (1/4 GiB) 与 wasm64 (2/16 GiB) 堆上限', () => {
    expect(wasm32MaxMemoryBytes('low')).toBe(1024 * MIB);
    expect(wasm32MaxMemoryBytes('standard')).toBe(4096 * MIB);
    expect(WASM32_MEMORY_BUDGET_BYTES.low).toBeLessThan(WASM32_MEMORY_BUDGET_BYTES.standard);
    expect(wasm64MaxMemoryBytes('low')).toBe(2048 * MIB);
    expect(wasm64MaxMemoryBytes('standard')).toBe(16384 * MIB);
    expect(WASM64_MEMORY_BUDGET_BYTES.low).toBeLessThan(WASM64_MEMORY_BUDGET_BYTES.standard);
  });

  it('探测 memory64 shared 能力并安全处理异常与缺失构造器', () => {
    const received: unknown[] = [];
    class OkMemory {
      constructor(desc: unknown) {
        received.push(desc);
      }
    }
    expect(probeMemory64Support({ Memory: OkMemory as unknown as typeof WebAssembly.Memory })).toBe(
      true,
    );
    expect(received[0]).toMatchObject({ initial: 1, maximum: 16, shared: true, index: 'i64' });

    class BadMemory {
      constructor() {
        throw new TypeError('i64 not supported');
      }
    }
    expect(
      probeMemory64Support({ Memory: BadMemory as unknown as typeof WebAssembly.Memory }),
    ).toBe(false);
    expect(probeMemory64Support({ Memory: undefined })).toBeTypeOf('boolean');

    const origWasm = globalThis.WebAssembly;
    Object.defineProperty(globalThis, 'WebAssembly', { value: undefined, configurable: true });
    expect(probeMemory64Support()).toBe(false);
    Object.defineProperty(globalThis, 'WebAssembly', { value: origWasm, configurable: true });
  });

  it('默认架构为 wasm32（低档 1GiB / 标准档 4GiB），切换到 wasm64 时按档位返回 2GiB / 16GiB', () => {
    expect(DEFAULT_RUNTIME_ARCH).toBe('wasm32');
    expect(resolveRuntimeMemoryCeiling('wasm32', 'low')).toBe(WASM32_MEMORY_BYTES);
    expect(resolveRuntimeMemoryCeiling('wasm32', 'standard')).toBe(4096 * MIB);
    expect(resolveRuntimeMemoryCeiling('wasm64', 'low')).toBe(2048 * MIB);
    expect(resolveRuntimeMemoryCeiling('wasm64', 'standard')).toBe(16384 * MIB);
  });

  it('wasm32 标准档 4GiB + 20s 宽限期，低档/iOS 使用 Jetsam-safe 65%/75%/85% 立即回收；wasm64 标准档 16GiB', () => {
    const wasm32Low = resolveRuntimeMemoryProfile('wasm32', 'low');
    expect(wasm32Low).toEqual({
      maxBytes: WASM32_MEMORY_BYTES,
      ...WASM32_LOW_MEMORY_THRESHOLDS,
      warningThresholdRatio: 0.65,
      softThresholdRatio: 0.75,
      hardThresholdRatio: 0.85,
      idleRecycleDelayMs: 0,
    });

    const wasm32Std = resolveRuntimeMemoryProfile('wasm32', 'standard');
    expect(wasm32Std).toEqual({
      maxBytes: 4096 * MIB,
      ...WASM32_STANDARD_MEMORY_THRESHOLDS,
    });

    const wasm64 = resolveRuntimeMemoryProfile('wasm64', 'standard');
    expect(wasm64).toEqual({
      maxBytes: 16384 * MIB,
      warningThresholdRatio: 0.8,
      softThresholdRatio: 0.9,
      hardThresholdRatio: 0.97,
      idleRecycleDelayMs: 30_000,
    });
    expect(wasm64.maxBytes * wasm64.warningThresholdRatio!).toBeGreaterThan(1.9 * 1024 * MIB);

    const wasm64Mathlib = resolveRuntimeMemoryProfile('wasm64', 'standard', {
      mathlibActive: true,
    });
    expect(wasm64Mathlib).toEqual({
      maxBytes: 16384 * MIB,
      ...WASM64_MATHLIB_MEMORY_THRESHOLDS,
    });
    expect(wasm64Mathlib.hardThresholdRatio!).toBeLessThan(wasm64.hardThresholdRatio!);
    expect(wasm64Mathlib.maxBytes * wasm64Mathlib.warningThresholdRatio!).toBeGreaterThan(
      3 * 1024 * MIB,
    );

    const wasm64LowMathlib = resolveRuntimeMemoryProfile('wasm64', 'low', {
      mathlibActive: true,
    });
    expect(wasm64LowMathlib.maxBytes).toBe(2048 * MIB);
  });

  it('probeStorageFreeBytes 读取剩余配额并在异常时返回 null', async () => {
    expect(
      await probeStorageFreeBytes({
        estimate: async () => ({ quota: 2_000_000_000, usage: 500_000_000 }),
      }),
    ).toBe(1_500_000_000);
    expect(
      await probeStorageFreeBytes({
        estimate: async () => ({ quota: 100, usage: 200 }),
      }),
    ).toBe(0);
    expect(
      await probeStorageFreeBytes({
        estimate: async () => {
          throw new Error('blocked');
        },
      }),
    ).toBeNull();
    expect(await probeStorageFreeBytes(null)).toBeNull();
  });

  it('probeStorageFreeBytes 覆盖缺失 estimate、非有限字段与默认 navigator.storage 分支', async () => {
    expect(await probeStorageFreeBytes({} as never)).toBeNull();
    expect(
      await probeStorageFreeBytes({
        estimate: async () => ({ quota: Number.POSITIVE_INFINITY, usage: 1 }),
      }),
    ).toBeNull();
    expect(
      await probeStorageFreeBytes({
        estimate: async () => ({ quota: 100, usage: Number.NaN }),
      }),
    ).toBeNull();
    const free = await probeStorageFreeBytes();
    expect(free === null || typeof free === 'number').toBe(true);
  });
});
