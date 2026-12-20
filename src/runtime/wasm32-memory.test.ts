import { describe, expect, it } from 'vitest';
import {
  WASM32_DESKTOP_MAX_MEMORY_BYTES,
  WASM32_INITIAL_MEMORY_BYTES,
  WASM32_INITIAL_PAGES,
  WASM32_MAX_PAGES,
  WASM32_MOBILE_MAX_MEMORY_BYTES,
  WASM32_MOBILE_PEAK_BUDGET_BYTES,
  allocateSharedWasm32Memory,
  wasm32MemoryBudgetForTier,
} from './wasm32-memory';

const MIB = 1024 * 1024;

describe('allocateSharedWasm32Memory', () => {
  it('桌面端 4 GiB 请求直接按 65536 页分配共享内存', () => {
    const calls: WebAssembly.MemoryDescriptor[] = [];
    class FakeMemory {
      constructor(desc: WebAssembly.MemoryDescriptor) {
        calls.push(desc);
      }
    }

    const result = allocateSharedWasm32Memory(
      4096 * MIB,
      FakeMemory as unknown as typeof WebAssembly.Memory,
    );
    expect(result.maxMemoryBytes).toBe(4096 * MIB);
    expect(calls).toEqual([
      { initial: WASM32_INITIAL_PAGES, maximum: WASM32_MAX_PAGES, shared: true },
    ]);
  });

  it('4 GiB 触发 RangeError 时自动降级到 2 GiB，再失败降级到 1 GiB', () => {
    const calls: WebAssembly.MemoryDescriptor[] = [];
    class FallbackMemory {
      constructor(desc: WebAssembly.MemoryDescriptor) {
        calls.push(desc);
        if ((desc.maximum ?? 0) > 16384) {
          throw new RangeError('could not allocate shared memory');
        }
      }
    }

    const result = allocateSharedWasm32Memory(
      4096 * MIB,
      FallbackMemory as unknown as typeof WebAssembly.Memory,
    );
    expect(result.maxMemoryBytes).toBe(1024 * MIB);
    expect(calls.map((c) => c.maximum)).toEqual([65536, 32768, 16384]);
  });

  it('非 RangeError 异常立即向外抛出，不吞错重试', () => {
    const calls: WebAssembly.MemoryDescriptor[] = [];
    class TypeErrorMemory {
      constructor(desc: WebAssembly.MemoryDescriptor) {
        calls.push(desc);
        throw new TypeError('shared memory unsupported');
      }
    }

    expect(() =>
      allocateSharedWasm32Memory(
        4096 * MIB,
        TypeErrorMemory as unknown as typeof WebAssembly.Memory,
      ),
    ).toThrow(TypeError);
    expect(calls).toHaveLength(1);
  });

  it('超过 4 GiB 或小于初始堆的请求会被安全钳制到合法页数区间', () => {
    const calls: WebAssembly.MemoryDescriptor[] = [];
    class FakeMemory {
      constructor(desc: WebAssembly.MemoryDescriptor) {
        calls.push(desc);
      }
    }

    const clampedHigh = allocateSharedWasm32Memory(
      8192 * MIB,
      FakeMemory as unknown as typeof WebAssembly.Memory,
    );
    expect(clampedHigh.maxMemoryBytes).toBe(4096 * MIB);

    const clampedLow = allocateSharedWasm32Memory(
      64 * MIB,
      FakeMemory as unknown as typeof WebAssembly.Memory,
    );
    expect(clampedLow.maxMemoryBytes).toBe(256 * MIB);
    expect(calls.map((c) => c.maximum)).toEqual([65536, 4096]);
  });
});

describe('wasm32MemoryBudgetForTier', () => {
  it('enforces 1 GiB / <= 800 MiB peak budget on low mobile tier and 4 GiB on standard desktop', () => {
    expect(WASM32_INITIAL_MEMORY_BYTES).toBe(256 * MIB);
    expect(wasm32MemoryBudgetForTier('low')).toEqual({
      maxMemoryBytes: WASM32_MOBILE_MAX_MEMORY_BYTES,
      peakBudgetBytes: WASM32_MOBILE_PEAK_BUDGET_BYTES,
    });
    expect(WASM32_MOBILE_MAX_MEMORY_BYTES).toBe(1024 * MIB);
    expect(WASM32_MOBILE_PEAK_BUDGET_BYTES).toBe(800 * MIB);
    expect(wasm32MemoryBudgetForTier('standard')).toEqual({
      maxMemoryBytes: WASM32_DESKTOP_MAX_MEMORY_BYTES,
      peakBudgetBytes: 4096 * MIB,
    });
  });

  it('keeps baseline + teaching-tactics + init-real + lightweight aesop/plausible within 800 MiB low tier ceiling', () => {
    const mobile = wasm32MemoryBudgetForTier('low');
    const baselineBytes = WASM32_INITIAL_MEMORY_BYTES; // 256 MiB
    const teachingTacticsBytes = 2 * MIB; // actual TeachTactics .olean ~1.16 MiB
    const initRealBytes = 2 * MIB; // pure-Init real numbers pack
    const aesopSubsetBytes = 48 * MIB;
    const plausibleSubsetBytes = 32 * MIB;
    const combinedPeak =
      baselineBytes +
      teachingTacticsBytes +
      initRealBytes +
      aesopSubsetBytes +
      plausibleSubsetBytes;

    expect(combinedPeak).toBeLessThanOrEqual(mobile.peakBudgetBytes);
    expect(combinedPeak).toBeLessThan(mobile.maxMemoryBytes);

    const oversizedPackBytes = 600 * MIB;
    expect(baselineBytes + oversizedPackBytes).toBeGreaterThan(mobile.peakBudgetBytes);
  });
});
