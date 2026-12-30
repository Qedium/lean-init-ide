// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  PERF_FACTS_END,
  PERF_FACTS_START,
  buildBaselineFromLogs,
  extractManagedBlock,
  renderPerfFactsBlock,
  syncManagedBlock,
  syncPerfDocs,
  validatePerfBaseline,
  type PerfBaseline,
} from './sync-perf-docs.ts';

const tempDirs: string[] = [];

const makeSampleBaseline = (overrides: Partial<PerfBaseline> = {}): PerfBaseline => ({
  schemaVersion: 1,
  source: 'github-actions',
  workflow: '.github/workflows/perf-baseline.yml',
  runner: 'ubuntu-latest',
  browser: 'chrome',
  runId: 46617654739,
  runUrl: 'https://github.com/Qedium/lean-init-ide/actions/runs/46617654739',
  commit: 'a'.repeat(40),
  measuredAt: '2026-12-01T09:51:17Z',
  runs: 2,
  metrics: {
    wasm32: {
      coldStartMs: 7103,
      hotStartMs: 651,
      coldDiagMs: 4314,
      hotDiagMs: 4247,
      coldJsHeapPeakBytes: 30671349,
      hotJsHeapPeakBytes: 28008326,
      coldLinearMemoryPeakBytes: 463994880,
      hotLinearMemoryPeakBytes: 463994880,
    },
    wasm64: {
      coldStartMs: 6495,
      hotStartMs: 1234,
      coldDiagMs: 4698,
      hotDiagMs: 4725,
      coldJsHeapPeakBytes: 349700129,
      hotJsHeapPeakBytes: 148862059,
      coldLinearMemoryPeakBytes: 1380909056,
      hotLinearMemoryPeakBytes: 1432190976,
      coldOpfsBytes: 303495911,
    },
  },
  ...overrides,
});

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('sync-perf-docs', () => {
  it('严格校验 github-actions 来源、runId/runUrl 一致性与 40 位 commit SHA', () => {
    expect(validatePerfBaseline(makeSampleBaseline())).toEqual([]);
    expect(validatePerfBaseline(makeSampleBaseline({ source: 'local' })).length).toBeGreaterThan(0);
    expect(validatePerfBaseline(makeSampleBaseline({ runId: 0 })).length).toBeGreaterThan(0);
    expect(validatePerfBaseline(makeSampleBaseline({ commit: 'short' })).length).toBeGreaterThan(0);
    expect(
      validatePerfBaseline(
        makeSampleBaseline({
          runUrl: 'https://github.com/Qedium/lean-init-ide/actions/runs/999',
        }),
      ).length,
    ).toBeGreaterThan(0);
  });

  it('从 CI PERF_MEASURE 日志聚合双架构中位数生成基线 JSON', () => {
    const dir = mkdtempSync(join(tmpdir(), 'perf-logs-'));
    tempDirs.push(dir);

    const sample1 = {
      wasm32: {
        coldStartMs: 7000,
        hotStartMs: 600,
        coldDiagMs: 4000,
        hotDiagMs: 4100,
        coldJsHeapPeakBytes: 30_000_000,
        hotJsHeapPeakBytes: 25_000_000,
        coldLinearMemory: { peakBytes: 460_000_000, lastBytes: 460_000_000 },
        hotLinearMemory: { peakBytes: 460_000_000, lastBytes: 460_000_000 },
      },
      wasm64: {
        coldStartMs: 6400,
        hotStartMs: 500,
        coldDiagMs: 4500,
        hotDiagMs: 4600,
        coldJsHeapPeakBytes: 340_000_000,
        hotJsHeapPeakBytes: 140_000_000,
        coldLinearMemory: { peakBytes: 1_300_000_000, lastBytes: 1_300_000_000 },
        hotLinearMemory: { peakBytes: 1_400_000_000, lastBytes: 1_400_000_000 },
        coldOpfs: { dirs: [{ name: 'wasm64-w64', files: 9, bytes: 405_000_000, partials: 0 }] },
      },
    };
    const sample2 = {
      wasm32: {
        coldStartMs: 7200,
        hotStartMs: 700,
        coldDiagMs: 4200,
        hotDiagMs: 4300,
        coldJsHeapPeakBytes: 32_000_000,
        hotJsHeapPeakBytes: 27_000_000,
        coldLinearMemory: { peakBytes: 464_000_000, lastBytes: 464_000_000 },
        hotLinearMemory: { peakBytes: 464_000_000, lastBytes: 464_000_000 },
      },
      wasm64: {
        coldStartMs: 6600,
        hotStartMs: 600,
        coldDiagMs: 4700,
        hotDiagMs: 4800,
        coldJsHeapPeakBytes: 360_000_000,
        hotJsHeapPeakBytes: 160_000_000,
        coldLinearMemory: { peakBytes: 1_320_000_000, lastBytes: 1_320_000_000 },
        hotLinearMemory: { peakBytes: 1_420_000_000, lastBytes: 1_420_000_000 },
        coldOpfs: { dirs: [{ name: 'wasm64-w64', files: 9, bytes: 405_000_000, partials: 0 }] },
      },
    };

    writeFileSync(join(dir, 'baseline-1.log'), `PERF_MEASURE ${JSON.stringify(sample1)}\n`);
    writeFileSync(join(dir, 'baseline-2.log'), `PERF_MEASURE ${JSON.stringify(sample2)}\n`);

    const built = buildBaselineFromLogs({
      dir,
      runs: 2,
      runId: 123456,
      commit: 'b'.repeat(40),
      measuredAt: '2026-12-01T12:00:00Z',
    });
    expect(validatePerfBaseline(built)).toEqual([]);
    expect(built.metrics.wasm32.coldStartMs).toBe(7100);
    expect(built.metrics.wasm32.hotStartMs).toBe(650);
    expect(built.metrics.wasm64.hotStartMs).toBe(550);
    expect(built.metrics.wasm64.coldOpfsBytes).toBe(405_000_000);
  });

  it('正确渲染并同步中英双语 PERF-FACTS 托管区块，缺失标记时明确报错', () => {
    const root = mkdtempSync(join(tmpdir(), 'perf-docs-'));
    tempDirs.push(root);
    mkdirSync(join(root, 'config'), { recursive: true });
    mkdirSync(join(root, 'docs'), { recursive: true });

    const baseline = makeSampleBaseline();
    writeFileSync(join(root, 'config/perf-baseline.json'), JSON.stringify(baseline));
    writeFileSync(
      join(root, 'docs/OPERATIONS.md'),
      `# 运维\n\n${PERF_FACTS_START}\nstale\n${PERF_FACTS_END}\n`,
    );
    writeFileSync(
      join(root, 'docs/OPERATIONS.en.md'),
      `# Ops\n\n${PERF_FACTS_START}\nstale\n${PERF_FACTS_END}\n`,
    );

    const first = syncPerfDocs(root);
    expect(first.drifted).toEqual(['docs/OPERATIONS.md', 'docs/OPERATIONS.en.md']);
    expect(extractManagedBlock(readFileSync(join(root, 'docs/OPERATIONS.md'), 'utf8'))).toBe(
      renderPerfFactsBlock(baseline, 'zh'),
    );
    expect(extractManagedBlock(readFileSync(join(root, 'docs/OPERATIONS.en.md'), 'utf8'))).toBe(
      renderPerfFactsBlock(baseline, 'en'),
    );

    const second = syncPerfDocs(root, { checkOnly: true });
    expect(second.drifted).toEqual([]);

    expect(() => syncManagedBlock('# 无标记', 'content')).toThrow(/PERF-FACTS:START/);
  });
});
