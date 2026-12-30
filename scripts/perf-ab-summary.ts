#!/usr/bin/env node
/**
 * 汇总 perf-ab 的双架构 A/B 采样日志：
 * - 每个分支各跑 2 次，取中位数；
 * - 分别对比 wasm32 / wasm64 的冷启动、热启动与首诊断耗时，回退超过阈值直接失败；
 * - 同时校验 wasm64 OPFS 命中与 CacheStorage 无 `.pack.zst.bin` 双份占盘；
 * - 输出 Markdown 到 GitHub Job Summary。
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MARKER = 'PERF_MEASURE ';
const ARCHES = ['wasm32', 'wasm64'] as const;

export type PerfArch = (typeof ARCHES)[number];

export interface OpfsDirEntry {
  name?: string;
  files?: number;
  bytes?: number;
  partials?: number;
}

export interface ArchSample {
  coldStartMs?: number | null;
  hotStartMs?: number | null;
  coldDiagMs?: number | null;
  hotDiagMs?: number | null;
  coldJsHeapPeakBytes?: number | null;
  hotJsHeapPeakBytes?: number | null;
  coldLinearMemory?: { peakBytes?: number; lastBytes?: number };
  hotLinearMemory?: { peakBytes?: number; lastBytes?: number };
  coldOpfs?: { dirs?: OpfsDirEntry[] };
  caches?: { packEntries?: unknown[] };
}

export type MeasureSample = Partial<Record<PerfArch, ArchSample>>;

interface ArchSummary {
  cold: number | null;
  hot: number | null;
  coldDiag: number | null;
  hotDiag: number | null;
  coldHeap: number | null;
  hotHeap: number | null;
  coldLinear: number | null;
  hotLinear: number | null;
  packEntries: number;
  opfsHit: boolean;
}

export interface BuildSummaryInput {
  baseSamples: MeasureSample[];
  headSamples: MeasureSample[];
  threshold: number;
  runs: number;
}

export const parseMeasureLine = (line: string): MeasureSample => {
  const index = line.lastIndexOf(MARKER);
  if (index < 0) throw new Error(`缺少 ${MARKER.trim()} 采样`);
  const parsed: unknown = JSON.parse(line.slice(index + MARKER.length));
  if (!parsed || typeof parsed !== 'object') throw new Error('采样不是对象');
  return parsed as MeasureSample;
};

export const readRuns = (dir: string, target: string, runs: number): MeasureSample[] =>
  Array.from({ length: runs }, (_, index) => {
    const file = `${dir}/${target}-${index + 1}.log`;
    const log = readFileSync(file, 'utf8');
    const line = log
      .split('\n')
      .filter((item) => item.includes(MARKER))
      .pop();
    if (!line) throw new Error(`${file} 缺少 ${MARKER.trim()} 采样`);
    return parseMeasureLine(line);
  });

const median = (values: number[]): number | null => {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[middle] ?? null;
  }
  const left = sorted[middle - 1];
  const right = sorted[middle];
  return left !== undefined && right !== undefined ? (left + right) / 2 : null;
};

const summarizeArch = (samples: MeasureSample[], arch: PerfArch): ArchSummary => {
  const values = samples.map((sample) => sample[arch]).filter((v): v is ArchSample => Boolean(v));
  if (values.length !== samples.length) {
    throw new Error(`采样缺少 ${arch} 数据（可能未安装支持 Memory64 的 Chrome 或运行被裁剪）`);
  }
  const numbers = (pick: (value: ArchSample) => number | null | undefined): number[] =>
    values
      .map(pick)
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
  const dirs = (value: ArchSample, scope: 'coldOpfs'): OpfsDirEntry[] =>
    (value[scope]?.dirs ?? []).filter((entry) => typeof entry.files === 'number');
  return {
    cold: median(numbers((value) => value.coldStartMs)),
    hot: median(numbers((value) => value.hotStartMs)),
    coldDiag: median(numbers((value) => value.coldDiagMs)),
    hotDiag: median(numbers((value) => value.hotDiagMs)),
    coldHeap: median(numbers((value) => value.coldJsHeapPeakBytes)),
    hotHeap: median(numbers((value) => value.hotJsHeapPeakBytes)),
    coldLinear: median(numbers((value) => value.coldLinearMemory?.peakBytes)),
    hotLinear: median(numbers((value) => value.hotLinearMemory?.peakBytes)),
    packEntries: Math.max(...values.map((value) => value.caches?.packEntries?.length ?? 0)),
    opfsHit:
      arch !== 'wasm64' ||
      values.every((value) => dirs(value, 'coldOpfs').some((entry) => (entry.files ?? 0) > 0)),
  };
};

const summarizeBranch = (samples: MeasureSample[]): Record<PerfArch, ArchSummary> => ({
  wasm32: summarizeArch(samples, 'wasm32'),
  wasm64: summarizeArch(samples, 'wasm64'),
});

export const buildSummary = ({
  baseSamples,
  headSamples,
  threshold,
  runs,
}: BuildSummaryInput): { text: string; failed: boolean } => {
  const base = summarizeBranch(baseSamples);
  const head = summarizeBranch(headSamples);
  const percent = (value: number): string => `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)}%`;
  const millis = (value: number | null): string =>
    value === null ? 'n/a' : `${Math.round(value)} ms`;
  const bytes = (value: number | null): string =>
    value === null ? 'n/a' : `${(value / 1024 / 1024).toFixed(1)} MiB`;
  const mark = (value: boolean): string => (value ? '✅' : '❌');

  let regressed = false;
  let doubleStored = false;
  let opfsMissing = false;

  const isPositiveFinite = (value: number | null): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value > 0;
  const requirePositiveMetric = (
    value: number | null,
    branch: string,
    arch: PerfArch,
    metric: string,
  ): number => {
    if (!isPositiveFinite(value)) {
      throw new Error(`${branch} ${arch} 缺少有效的正数 ${metric} 指标（收到 ${String(value)}）`);
    }
    return value;
  };

  const rows: string[] = [];
  for (const arch of ARCHES) {
    const b = base[arch];
    const h = head[arch];
    const bCold = requirePositiveMetric(b.cold, 'base', arch, 'coldStartMs');
    const hCold = requirePositiveMetric(h.cold, 'head', arch, 'coldStartMs');
    const bHot = requirePositiveMetric(b.hot, 'base', arch, 'hotStartMs');
    const hHot = requirePositiveMetric(h.hot, 'head', arch, 'hotStartMs');
    const coldDelta = (hCold - bCold) / bCold;
    const hotDelta = (hHot - bHot) / bHot;
    const coldDiagDelta =
      isPositiveFinite(b.coldDiag) && isPositiveFinite(h.coldDiag)
        ? (h.coldDiag - b.coldDiag) / b.coldDiag
        : null;
    const hotDiagDelta =
      isPositiveFinite(b.hotDiag) && isPositiveFinite(h.hotDiag)
        ? (h.hotDiag - b.hotDiag) / b.hotDiag
        : null;
    regressed ||= coldDelta > threshold || hotDelta > threshold;
    doubleStored ||= h.packEntries > 0;
    opfsMissing ||= !h.opfsHit;
    rows.push(
      `### ${arch}`,
      '',
      '| 指标 | main 基线 | 当前分支 | 差值 | 判定 |',
      '| --- | --- | --- | --- | --- |',
      `| 冷启动 | ${millis(b.cold)} | ${millis(h.cold)} | ${percent(coldDelta)} | ${mark(
        coldDelta <= threshold,
      )} |`,
      `| 热启动（OPFS 命中） | ${millis(b.hot)} | ${millis(h.hot)} | ${percent(hotDelta)} | ${mark(
        hotDelta <= threshold,
      )} |`,
      `| 冷启动首诊断 | ${millis(b.coldDiag)} | ${millis(h.coldDiag)} | ${
        coldDiagDelta === null ? 'n/a' : percent(coldDiagDelta)
      } | 观测 |`,
      `| 热启动首诊断 | ${millis(b.hotDiag)} | ${millis(h.hotDiag)} | ${
        hotDiagDelta === null ? 'n/a' : percent(hotDiagDelta)
      } | 观测 |`,
      `| 冷启动 JS 堆峰值 | ${bytes(b.coldHeap)} | ${bytes(h.coldHeap)} | n/a | 观测 |`,
      `| 热启动 JS 堆峰值 | ${bytes(b.hotHeap)} | ${bytes(h.hotHeap)} | n/a | 观测 |`,
      `| 冷启动 Wasm 线性内存峰值 | ${bytes(b.coldLinear)} | ${bytes(h.coldLinear)} | n/a | 观测 |`,
      `| 热启动 Wasm 线性内存峰值 | ${bytes(b.hotLinear)} | ${bytes(h.hotLinear)} | n/a | 观测 |`,
      ...(arch === 'wasm64'
        ? [
            `| CacheStorage \`.pack.zst.bin\` 条目 | ${b.packEntries} | ${h.packEntries} | n/a | ${mark(
              h.packEntries === 0,
            )} |`,
            `| OPFS wasm64 命中 | ${mark(b.opfsHit)} | ${mark(h.opfsHit)} | n/a | ${mark(
              h.opfsHit,
            )} |`,
          ]
        : []),
      '',
    );
  }

  const failed = regressed || doubleStored || opfsMissing;
  const lines = [
    '## Perf · wasm32 + wasm64 A/B（相对 main）',
    '',
    `- 每分支采样：${runs} 次，取中位数`,
    `- 回退阈值：${percent(threshold)}（冷/热启动与首诊断均观测，冷/热超阈值才阻断）`,
    `- 结论：${failed ? '❌ 未通过' : '✅ 通过'}`,
    '',
    ...rows,
    '### 原始采样',
    '',
    '```json',
    JSON.stringify({ base: baseSamples, head: headSamples }, null, 2),
    '```',
    '',
  ];
  if (failed) {
    lines.push('> ❌ 冷/热启动中位数回退超过阈值，或 OPFS / CacheStorage 回归，已阻断。');
    lines.push('');
  }
  return { text: lines.join('\n'), failed };
};

const main = (): void => {
  const dir = process.argv[2] ?? '/tmp';
  const threshold = Number(process.env.PERF_AB_THRESHOLD ?? '0.15');
  const runs = Number(process.env.PERF_AB_RUNS ?? '2');
  const { text, failed } = buildSummary({
    baseSamples: readRuns(dir, 'base', runs),
    headSamples: readRuns(dir, 'head', runs),
    threshold,
    runs,
  });
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  if (failed) process.exitCode = 1;
};

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main();
