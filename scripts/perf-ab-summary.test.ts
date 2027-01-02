// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildSummary, parseMeasureLine, type ArchSample } from './perf-ab-summary.ts';

const archSample = (
  cold: number | null | undefined,
  hot: number | null | undefined,
): ArchSample => ({
  ...(cold !== undefined ? { coldStartMs: cold } : {}),
  ...(hot !== undefined ? { hotStartMs: hot } : {}),
  coldDiagMs: typeof cold === 'number' ? cold + 100 : null,
  hotDiagMs: typeof hot === 'number' ? hot + 80 : null,
  coldJsHeapPeakBytes: 100 * 1024 * 1024,
  hotJsHeapPeakBytes: 60 * 1024 * 1024,
  coldLinearMemory: { peakBytes: 256 * 1024 * 1024 },
  hotLinearMemory: { peakBytes: 256 * 1024 * 1024 },
  coldOpfs: { dirs: [{ name: 'wasm64-test', files: 6, bytes: 1 }] },
  caches: { packEntries: [] },
});

const sample = (cold: number | null | undefined, hot: number | null | undefined) => ({
  wasm32: archSample(cold, hot),
  wasm64: archSample(cold, hot),
});

describe('perf-ab-summary', () => {
  it('解析 PERF_MEASURE 单行 JSON，并按 wasm32 / wasm64 分别对比冷热启动', () => {
    expect(parseMeasureLine(`prefix PERF_MEASURE ${JSON.stringify(sample(1000, 500))}`)).toEqual(
      sample(1000, 500),
    );

    const { text, failed } = buildSummary({
      baseSamples: [sample(1000, 500), sample(1020, 510)],
      headSamples: [sample(1100, 520), sample(1080, 505)],
      threshold: 0.15,
      runs: 2,
    });

    expect(failed).toBe(false);
    expect(text).toContain('### wasm32');
    expect(text).toContain('### wasm64');
    expect(text).toContain('冷启动首诊断');
    expect(text).toContain('Wasm 线性内存峰值');
    expect(text).toContain('✅ 通过');
  });

  it('任一架构冷/热启动回退超过阈值、双份占盘或缺采样都会判定失败', () => {
    const regress = buildSummary({
      baseSamples: [sample(1000, 500)],
      headSamples: [sample(1300, 510)],
      threshold: 0.15,
      runs: 1,
    });
    expect(regress.failed).toBe(true);
    expect(regress.text).toContain('❌ 未通过');

    const doubleStored = buildSummary({
      baseSamples: [sample(1000, 500)],
      headSamples: [
        {
          ...sample(1000, 500),
          wasm64: { ...archSample(1000, 500), caches: { packEntries: [{ bytes: 1 }] } },
        },
      ],
      threshold: 0.15,
      runs: 1,
    });
    expect(doubleStored.failed).toBe(true);

    expect(() =>
      buildSummary({
        baseSamples: [sample(1000, 500)],
        headSamples: [{ wasm32: archSample(1000, 500) }],
        threshold: 0.15,
        runs: 1,
      }),
    ).toThrow(/缺少 wasm64/);
  });

  it('coldStartMs 或 hotStartMs 为 0、负数、null、NaN 或 Infinity 时 fail-closed 抛错而非 NaN% 放行', () => {
    for (const invalid of [0, -10, null, undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() =>
        buildSummary({
          baseSamples: [sample(invalid, 500)],
          headSamples: [sample(invalid, 500)],
          threshold: 0.15,
          runs: 1,
        }),
      ).toThrow(/coldStartMs/);

      expect(() =>
        buildSummary({
          baseSamples: [sample(1000, 500)],
          headSamples: [sample(1000, invalid)],
          threshold: 0.15,
          runs: 1,
        }),
      ).toThrow(/hotStartMs/);
    }
  });
});
