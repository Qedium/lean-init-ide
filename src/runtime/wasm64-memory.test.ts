import { describe, expect, it } from 'vitest';
import {
  WASM64_DESKTOP_MAX_MEMORY_BYTES,
  WASM64_INITIAL_MEMORY_BYTES,
  WASM64_INITIAL_PAGES,
  WASM64_IOS_MAX_MEMORY_BYTES,
  WASM64_MAX_PAGES,
  allocateSharedWasm64Memory,
  buildWasm64FallbackLadder,
  wasm64MaxMemoryBytesForTier,
} from './wasm64-memory';

const MIB = 1024 * 1024;

describe('wasm64-memory', () => {
  it('exposes 16 GiB non-iOS ceiling and 2 GiB iOS ceiling', () => {
    expect(WASM64_INITIAL_MEMORY_BYTES).toBe(256 * MIB);
    expect(WASM64_DESKTOP_MAX_MEMORY_BYTES).toBe(16384 * MIB);
    expect(WASM64_IOS_MAX_MEMORY_BYTES).toBe(2048 * MIB);
    expect(wasm64MaxMemoryBytesForTier('standard')).toBe(16384 * MIB);
    expect(wasm64MaxMemoryBytesForTier('low')).toBe(2048 * MIB);
  });

  it('allocates 16 GiB shared i64 memory directly when host allows', () => {
    const calls: unknown[] = [];
    class OkMemory64 {
      constructor(desc: unknown) {
        calls.push(desc);
      }
    }

    const result = allocateSharedWasm64Memory(
      16384 * MIB,
      OkMemory64 as unknown as typeof WebAssembly.Memory,
    );
    expect(result.maxMemoryBytes).toBe(16384 * MIB);
    expect(calls).toEqual([
      { initial: WASM64_INITIAL_PAGES, maximum: WASM64_MAX_PAGES, shared: true, index: 'i64' },
    ]);
  });

  it('falls back 16 GiB -> 8 GiB -> 4 GiB -> 2 GiB on RangeError', () => {
    expect(buildWasm64FallbackLadder(16384 * MIB)).toEqual([
      16384 * MIB,
      8192 * MIB,
      4096 * MIB,
      2048 * MIB,
    ]);

    const calls: number[] = [];
    class FallbackMemory64 {
      constructor(desc: WebAssembly.MemoryDescriptor) {
        const max = desc.maximum ?? 0;
        calls.push(max);
        if (max > 32768) {
          throw new RangeError('could not reserve memory64 VA space');
        }
      }
    }

    const result = allocateSharedWasm64Memory(
      16384 * MIB,
      FallbackMemory64 as unknown as typeof WebAssembly.Memory,
    );
    expect(result.maxMemoryBytes).toBe(2048 * MIB);
    expect(calls).toEqual([262144, 131072, 65536, 32768]);
  });

  it('falls back 2 GiB -> 1 GiB for iOS ceiling on RangeError', () => {
    expect(buildWasm64FallbackLadder(2048 * MIB)).toEqual([2048 * MIB, 1024 * MIB]);

    const calls: number[] = [];
    class IosFallbackMemory64 {
      constructor(desc: WebAssembly.MemoryDescriptor) {
        const max = desc.maximum ?? 0;
        calls.push(max);
        if (max > 16384) {
          throw new RangeError('jetsam ceiling');
        }
      }
    }

    const result = allocateSharedWasm64Memory(
      2048 * MIB,
      IosFallbackMemory64 as unknown as typeof WebAssembly.Memory,
    );
    expect(result.maxMemoryBytes).toBe(1024 * MIB);
    expect(calls).toEqual([32768, 16384]);
  });

  it('rethrows non-RangeError immediately without retrying fallback ladder', () => {
    const calls: unknown[] = [];
    class TypeErrorMemory64 {
      constructor(desc: unknown) {
        calls.push(desc);
        throw new TypeError('i64 unsupported');
      }
    }

    expect(() =>
      allocateSharedWasm64Memory(
        16384 * MIB,
        TypeErrorMemory64 as unknown as typeof WebAssembly.Memory,
      ),
    ).toThrow(TypeError);
    expect(calls).toHaveLength(1);
  });
});
