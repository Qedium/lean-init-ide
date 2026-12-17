import { describe, expect, it } from 'vitest';
import {
  CACHE_BUDGET_BYTES,
  DEFAULT_RUNTIME_ARCH,
  WASM32_MEMORY_BUDGET_BYTES,
  WASM32_MEMORY_BYTES,
  WASM32_STANDARD_MEMORY_THRESHOLDS,
  WASM64_MATHLIB_MEMORY_THRESHOLDS,
  WASM64_MEMORY_BUDGET_BYTES,
  cacheBudgetBytes,
  detectMemoryTier,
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

describe('detectMemoryTier', () => {
  it('把 4GiB 及以下的设备判为 low', () => {
    expect(detectMemoryTier({ deviceMemory: 1 })).toBe('low');
    expect(detectMemoryTier({ deviceMemory: 2 })).toBe('low');
    expect(detectMemoryTier({ deviceMemory: 4 })).toBe('low');
  });

  it('把 6GiB 及以上判为 standard', () => {
    expect(detectMemoryTier({ deviceMemory: 6 })).toBe('standard');
    expect(detectMemoryTier({ deviceMemory: 8 })).toBe('standard');
  });

  it('deviceMemory 缺失时，粗指针且无法悬停（iOS MobileSafari 等）直接判为 low', () => {
    // 现代 iPhone（6 核）与 iPad（8-10 核）不提供 deviceMemory，需通过 coarsePointer + noHover 识别。
    expect(detectMemoryTier({ hardwareConcurrency: 6, coarsePointer: true, noHover: true })).toBe(
      'low',
    );
    expect(detectMemoryTier({ hardwareConcurrency: 10, coarsePointer: true, noHover: true })).toBe(
      'low',
    );
    // 触屏桌面笔记本可悬停（noHover: false），保持 standard。
    expect(detectMemoryTier({ hardwareConcurrency: 8, coarsePointer: true, noHover: false })).toBe(
      'standard',
    );
  });

  it('deviceMemory 与 hover 信号均缺失时，只有核心少且是触屏才降档', () => {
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
  it('低内存档位把缓存压到 128MiB，标准档位保持 512MiB', () => {
    expect(cacheBudgetBytes('low')).toBe(128 * MIB);
    expect(cacheBudgetBytes('standard')).toBe(512 * MIB);
    expect(CACHE_BUDGET_BYTES.low).toBeLessThan(CACHE_BUDGET_BYTES.standard);
  });
});

describe('shouldAutoStart', () => {
  it('低内存或省流模式都不自动启动', () => {
    expect(shouldAutoStart('low', false)).toBe(false);
    expect(shouldAutoStart('standard', true)).toBe(false);
    expect(shouldAutoStart('standard', false)).toBe(true);
  });
});

describe('readMemorySignals', () => {
  it('从注入的 scope 读取信号（含 coarsePointer 与 noHover）', () => {
    expect(
      readMemorySignals({
        navigator: { deviceMemory: 2, hardwareConcurrency: 8 },
        matchMedia: (query) => ({
          matches: query === '(pointer: coarse)' || query === '(hover: none)',
        }),
      }),
    ).toEqual({ deviceMemory: 2, hardwareConcurrency: 8, coarsePointer: true, noHover: true });
  });

  it('缺少设备信号时只回填能读到的字段', () => {
    expect(readMemorySignals({ navigator: {}, matchMedia: () => ({ matches: false }) })).toEqual({
      deviceMemory: undefined,
      hardwareConcurrency: undefined,
      coarsePointer: false,
      noHover: false,
    });
  });

  it('生产路径不带 scope 时也能正常返回', () => {
    const signals = readMemorySignals();
    expect(signals).toHaveProperty('coarsePointer');
    expect(signals).toHaveProperty('noHover');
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
  });
});

describe('wasm32/wasm64 memory ceilings & probeMemory64Support', () => {
  it('低内存与标准档位返回对应的 wasm32 / wasm64 堆上限', () => {
    expect(wasm32MaxMemoryBytes('low')).toBe(1024 * MIB);
    expect(wasm32MaxMemoryBytes('standard')).toBe(4096 * MIB);
    expect(WASM32_MEMORY_BUDGET_BYTES.low).toBeLessThan(WASM32_MEMORY_BUDGET_BYTES.standard);
    // wasm64 基线（Std + Mathlib）约 1.9 GiB，低档位也必须高于基线。
    expect(wasm64MaxMemoryBytes('low')).toBe(2560 * MIB);
    expect(wasm64MaxMemoryBytes('standard')).toBe(8192 * MIB);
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

  it('默认架构为 wasm32（低档 1GiB / 标准档 4GiB），切换到 wasm64 时按档位返回对应上限', () => {
    expect(DEFAULT_RUNTIME_ARCH).toBe('wasm32');
    expect(resolveRuntimeMemoryCeiling('wasm32', 'low')).toBe(WASM32_MEMORY_BYTES);
    expect(resolveRuntimeMemoryCeiling('wasm32', 'standard')).toBe(4096 * MIB);
    expect(resolveRuntimeMemoryCeiling('wasm64', 'low')).toBe(2560 * MIB);
    expect(resolveRuntimeMemoryCeiling('wasm64', 'standard')).toBe(8192 * MIB);
  });

  it('wasm32 桌面档释放 4GiB 并配置宽限期，低档维持 1GiB 默认护栏；wasm64 使用更高阈值', () => {
    const wasm32Low = resolveRuntimeMemoryProfile('wasm32', 'low');
    expect(wasm32Low).toEqual({
      maxBytes: WASM32_MEMORY_BYTES,
      warningThresholdRatio: 0.6,
      softThresholdRatio: 0.72,
      hardThresholdRatio: 0.9,
      idleRecycleDelayMs: 0,
    });

    const wasm32Std = resolveRuntimeMemoryProfile('wasm32', 'standard');
    expect(wasm32Std).toEqual({
      maxBytes: 4096 * MIB,
      ...WASM32_STANDARD_MEMORY_THRESHOLDS,
    });

    const wasm64 = resolveRuntimeMemoryProfile('wasm64', 'standard');
    expect(wasm64).toEqual({
      maxBytes: 8192 * MIB,
      warningThresholdRatio: 0.8,
      softThresholdRatio: 0.9,
      hardThresholdRatio: 0.97,
      idleRecycleDelayMs: 30_000,
    });
    // 基线约 1.9 GiB 必须落在 warning 线以下，否则一加载就告警/回收。
    expect(wasm64.maxBytes * wasm64.warningThresholdRatio!).toBeGreaterThan(1.9 * 1024 * MIB);

    const wasm64Mathlib = resolveRuntimeMemoryProfile('wasm64', 'standard', {
      mathlibActive: true,
    });
    expect(wasm64Mathlib).toEqual({
      maxBytes: 8192 * MIB,
      ...WASM64_MATHLIB_MEMORY_THRESHOLDS,
    });
    expect(wasm64Mathlib.hardThresholdRatio!).toBeLessThan(wasm64.hardThresholdRatio!);
    // 桌面端同时导入多组 Mathlib 战术（~2.7 GiB）不得再被旧 3 GiB 天花板误杀。
    expect(wasm64Mathlib.maxBytes * wasm64Mathlib.warningThresholdRatio!).toBeGreaterThan(
      3 * 1024 * MIB,
    );

    const wasm64LowMathlib = resolveRuntimeMemoryProfile('wasm64', 'low', {
      mathlibActive: true,
    });
    expect(wasm64LowMathlib.maxBytes).toBe(2560 * MIB);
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
