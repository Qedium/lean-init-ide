#!/usr/bin/env node
/**
 * 汇总 perf-ab-wasm64 的 A/B 采样日志：
 * - 每个分支各跑 2 次，取中位数；
 * - 对比冷启动 / 热启动耗时，回退超过阈值直接失败；
 * - 同时校验 OPFS 命中与 CacheStorage 无 `.pack.zst.bin` 双份占盘；
 * - 输出 Markdown 到 GitHub Job Summary。
 */
import { appendFileSync, readFileSync } from 'node:fs';

const dir = process.argv[2] ?? '/tmp';
const threshold = Number(process.env.PERF_AB_THRESHOLD ?? '0.15');
const runs = Number(process.env.PERF_AB_RUNS ?? '2');
const marker = 'WASM64_MEASURE ';

const readRuns = (target) =>
  Array.from({ length: runs }, (_, index) => {
    const file = `${dir}/${target}-${index + 1}.log`;
    const log = readFileSync(file, 'utf8');
    const line = log
      .split('\n')
      .filter((item) => item.includes(marker))
      .pop();
    if (!line) throw new Error(`${file} 缺少 ${marker.trim()} 采样`);
    return JSON.parse(line.slice(line.lastIndexOf(marker) + marker.length));
  });

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

const summarize = (target) => {
  const samples = readRuns(target);
  const numbers = (key) =>
    samples.map((sample) => sample[key]).filter((value) => typeof value === 'number');
  return {
    samples,
    cold: median(numbers('coldStartMs')),
    hot: median(numbers('hotStartMs')),
    coldHeap: median(numbers('coldJsHeapPeakBytes')),
    hotHeap: median(numbers('hotJsHeapPeakBytes')),
    packEntries: Math.max(...samples.map((sample) => sample.caches?.packEntries?.length ?? 0)),
    opfsHit: samples.every((sample) =>
      (sample.coldOpfs?.dirs ?? []).some((entry) => entry.files > 0),
    ),
  };
};

const percent = (value) => `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)}%`;
const millis = (value) => (value === null ? 'n/a' : `${Math.round(value)} ms`);
const bytes = (value) => (value === null ? 'n/a' : `${(value / 1024 / 1024).toFixed(1)} MiB`);

const base = summarize('base');
const head = summarize('head');
const coldDelta = (head.cold - base.cold) / base.cold;
const hotDelta = (head.hot - base.hot) / base.hot;
const regressed = coldDelta > threshold || hotDelta > threshold;
const doubleStored = head.packEntries > 0 || base.packEntries > 0;
const opfsMissing = !head.opfsHit || !base.opfsHit;
const failed = regressed || doubleStored || opfsMissing;

const mark = (value) => (value ? '✅' : '❌');
const lines = [
  '## Perf · wasm64 A/B（相对 main）',
  '',
  `- 每分支采样：${runs} 次，取中位数`,
  `- 回退阈值：${percent(threshold)}`,
  `- 结论：${failed ? '❌ 未通过' : '✅ 通过'}`,
  '',
  '| 指标 | main 基线 | 当前分支 | 差值 | 判定 |',
  '| --- | --- | --- | --- | --- |',
  `| 冷启动 | ${millis(base.cold)} | ${millis(head.cold)} | ${percent(coldDelta)} | ${mark(
    coldDelta <= threshold,
  )} |`,
  `| 热启动（OPFS 命中） | ${millis(base.hot)} | ${millis(head.hot)} | ${percent(hotDelta)} | ${mark(
    hotDelta <= threshold,
  )} |`,
  `| 冷启动主线程 JS 堆峰值 | ${bytes(base.coldHeap)} | ${bytes(head.coldHeap)} | n/a | 观测 |`,
  `| 热启动主线程 JS 堆峰值 | ${bytes(base.hotHeap)} | ${bytes(head.hotHeap)} | n/a | 观测 |`,
  `| CacheStorage \`.pack.zst.bin\` 条目 | ${base.packEntries} | ${head.packEntries} | n/a | ${mark(
    !doubleStored,
  )} |`,
  `| OPFS wasm64 命中 | ${mark(base.opfsHit)} | ${mark(head.opfsHit)} | n/a | ${mark(!opfsMissing)} |`,
  '',
  '### 原始采样',
  '',
  '```json',
  JSON.stringify({ base: base.samples, head: head.samples }, null, 2),
  '```',
  '',
];

if (failed) {
  lines.push('> ❌ 冷/热启动中位数回退超过阈值，或 OPFS / CacheStorage 回归，已阻断。');
  lines.push('');
}

const summary = lines.join('\n');
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
if (failed) process.exitCode = 1;
