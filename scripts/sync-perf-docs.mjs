#!/usr/bin/env node
/**
 * 性能与内存实测单一事实源（config/perf-baseline.json）同步脚本：
 * - 只认 GitHub Actions 产出的结构化基线 JSON（source === "github-actions" + runId + commit）；
 * - 可在 CI 中从 `/tmp/baseline-*.log` 的 PERF_MEASURE 行直接生成最新 JSON 与双语文档；
 * - 也可由 `pnpm run sync:perf-docs` / `--check` 校验或刷新托管区块。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseMeasureLine } from './perf-ab-summary.mjs';

export const PERF_FACTS_START = '<!-- PERF-FACTS:START -->';
export const PERF_FACTS_END = '<!-- PERF-FACTS:END -->';
export const README_PERF_START = '<!-- perf-baseline:start -->';
export const README_PERF_END = '<!-- perf-baseline:end -->';
export const PERF_BASELINE_PATH = 'config/perf-baseline.json';
export const PERF_DOCS = [
  { path: 'docs/OPERATIONS.md', locale: 'zh' },
  { path: 'docs/OPERATIONS.en.md', locale: 'en' },
];
export const README_PERF_DOCS = [
  { path: 'README.md', locale: 'en' },
  { path: 'README.zh-CN.md', locale: 'zh' },
];

const REPO_URL = 'https://github.com/Qedium/lean-init-ide';
const REQUIRED_ARCH_FIELDS = [
  'coldStartMs',
  'hotStartMs',
  'coldDiagMs',
  'hotDiagMs',
  'coldJsHeapPeakBytes',
  'hotJsHeapPeakBytes',
  'coldLinearMemoryPeakBytes',
  'hotLinearMemoryPeakBytes',
];

const isNonNegativeFinite = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  const raw = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.round(raw);
};

/** 校验性能基线 JSON 是否来自 GitHub Actions 且字段完整合法。 */
export const validatePerfBaseline = (data) => {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return ['config/perf-baseline.json 必须是 JSON 对象'];
  }
  if (data.schemaVersion !== 1) {
    errors.push('config/perf-baseline.json: schemaVersion 必须为 1');
  }
  if (data.source !== 'github-actions') {
    errors.push(
      'config/perf-baseline.json: source 必须为 "github-actions"（禁止写入本地手测数据）',
    );
  }
  if (typeof data.workflow !== 'string' || !data.workflow.startsWith('.github/workflows/')) {
    errors.push('config/perf-baseline.json: 缺少合法的 workflow 路径');
  }
  if (typeof data.runner !== 'string' || !data.runner.trim()) {
    errors.push('config/perf-baseline.json: 缺少 runner 字段');
  }
  if (typeof data.browser !== 'string' || !data.browser.trim()) {
    errors.push('config/perf-baseline.json: 缺少 browser 字段');
  }
  if (typeof data.runId !== 'number' || !Number.isInteger(data.runId) || data.runId <= 0) {
    errors.push('config/perf-baseline.json: 缺少合法的正整数 runId');
  }
  const expectedRunUrl = `${REPO_URL}/actions/runs/${data.runId}`;
  if (data.runUrl !== expectedRunUrl) {
    errors.push(`config/perf-baseline.json: runUrl 必须匹配 ${expectedRunUrl}`);
  }
  if (typeof data.commit !== 'string' || !/^[a-f0-9]{40}$/.test(data.commit)) {
    errors.push('config/perf-baseline.json: commit 必须是 40 位小写十六进制 SHA');
  }
  if (typeof data.measuredAt !== 'string' || Number.isNaN(Date.parse(data.measuredAt))) {
    errors.push('config/perf-baseline.json: measuredAt 必须是合法的 ISO-8601 时间戳');
  }
  if (typeof data.runs !== 'number' || !Number.isInteger(data.runs) || data.runs <= 0) {
    errors.push('config/perf-baseline.json: runs 必须是正整数');
  }

  for (const arch of ['wasm32', 'wasm64']) {
    const entry = data.metrics?.[arch];
    if (!entry || typeof entry !== 'object') {
      errors.push(`config/perf-baseline.json: metrics.${arch} 缺失`);
      continue;
    }
    for (const field of REQUIRED_ARCH_FIELDS) {
      if (!isNonNegativeFinite(entry[field])) {
        errors.push(`config/perf-baseline.json: metrics.${arch}.${field} 必须是非负数字`);
      }
    }
    if (arch === 'wasm64' && !isNonNegativeFinite(entry.coldOpfsBytes)) {
      errors.push('config/perf-baseline.json: metrics.wasm64.coldOpfsBytes 必须是非负数字');
    }
  }
  return errors;
};

const pickArchMetrics = (samples, arch) => {
  const rows = samples.map((sample) => sample[arch]).filter(Boolean);
  if (rows.length !== samples.length) {
    throw new Error(`日志缺少 ${arch} 的 PERF_MEASURE 数据`);
  }
  const collect = (pick, label) => {
    const nums = rows.map(pick).filter((v) => typeof v === 'number' && Number.isFinite(v));
    if (nums.length !== rows.length) {
      throw new Error(`日志中 ${arch}.${label} 存在缺失或非数值采样`);
    }
    return median(nums);
  };
  return {
    coldStartMs: collect((r) => r.coldStartMs, 'coldStartMs'),
    hotStartMs: collect((r) => r.hotStartMs, 'hotStartMs'),
    coldDiagMs: collect((r) => r.coldDiagMs, 'coldDiagMs'),
    hotDiagMs: collect((r) => r.hotDiagMs, 'hotDiagMs'),
    coldJsHeapPeakBytes: collect((r) => r.coldJsHeapPeakBytes, 'coldJsHeapPeakBytes'),
    hotJsHeapPeakBytes: collect((r) => r.hotJsHeapPeakBytes, 'hotJsHeapPeakBytes'),
    coldLinearMemoryPeakBytes: collect(
      (r) => r.coldLinearMemory?.peakBytes,
      'coldLinearMemory.peakBytes',
    ),
    hotLinearMemoryPeakBytes: collect(
      (r) => r.hotLinearMemory?.peakBytes,
      'hotLinearMemory.peakBytes',
    ),
    ...(arch === 'wasm64'
      ? {
          coldOpfsBytes: collect((r) => r.coldOpfs?.dirs?.[0]?.bytes, 'coldOpfs.dirs[0].bytes'),
        }
      : {}),
  };
};

/** 从 CI 日志目录 `<dir>/baseline-1..N.log` 聚合中位数生成 `config/perf-baseline.json` 对象。 */
export const buildBaselineFromLogs = ({
  dir,
  runs,
  runId,
  commit,
  measuredAt = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  workflow = '.github/workflows/perf-baseline.yml',
  runner = 'ubuntu-latest',
  browser = 'chrome',
  prefix = 'baseline',
}) => {
  const samples = Array.from({ length: runs }, (_, index) => {
    const file = `${dir}/${prefix}-${index + 1}.log`;
    const log = readFileSync(file, 'utf8');
    const line = log
      .split('\n')
      .filter((item) => item.includes('PERF_MEASURE '))
      .pop();
    if (!line) throw new Error(`${file} 缺少 PERF_MEASURE 采样`);
    return parseMeasureLine(line);
  });

  return {
    schemaVersion: 1,
    source: 'github-actions',
    workflow,
    runner,
    browser,
    runId,
    runUrl: `${REPO_URL}/actions/runs/${runId}`,
    commit,
    measuredAt,
    runs,
    metrics: {
      wasm32: pickArchMetrics(samples, 'wasm32'),
      wasm64: pickArchMetrics(samples, 'wasm64'),
    },
  };
};

const formatMs = (value) => `${Math.round(value)} ms`;
const formatMiB = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MiB`;

/** 根据 `config/perf-baseline.json` 渲染 `<!-- PERF-FACTS -->` 托管区块（中/英双语）。 */
export const renderPerfFactsBlock = (baseline, locale = 'zh') => {
  const errors = validatePerfBaseline(baseline);
  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }
  const w32 = baseline.metrics.wasm32;
  const w64 = baseline.metrics.wasm64;
  const shortSha = baseline.commit.slice(0, 7);
  const commitUrl = `${REPO_URL}/commit/${baseline.commit}`;

  if (locale === 'en') {
    return [
      `> Machine-generated from [config/perf-baseline.json](../${PERF_BASELINE_PATH}); do not hand-edit. Source: GitHub Actions [Run #${baseline.runId}](${baseline.runUrl}) · commit [\`${shortSha}\`](${commitUrl}) · \`${baseline.runner}\` + \`${baseline.browser}\` · median of ${baseline.runs} runs · ${baseline.measuredAt}`,
      '',
      '| Metric | wasm32 (default) | wasm64 (experimental) |',
      '| --- | --- | --- |',
      `| Cold start (\`initialize\`) | ${formatMs(w32.coldStartMs)} | ${formatMs(w64.coldStartMs)} |`,
      `| Hot start (OPFS / cache hit) | ${formatMs(w32.hotStartMs)} | ${formatMs(w64.hotStartMs)} |`,
      `| Cold start first diagnostic | ${formatMs(w32.coldDiagMs)} | ${formatMs(w64.coldDiagMs)} |`,
      `| Hot start first diagnostic | ${formatMs(w32.hotDiagMs)} | ${formatMs(w64.hotDiagMs)} |`,
      `| Cold main-thread JS heap peak | ${formatMiB(w32.coldJsHeapPeakBytes)} | ${formatMiB(w64.coldJsHeapPeakBytes)} |`,
      `| Hot main-thread JS heap peak | ${formatMiB(w32.hotJsHeapPeakBytes)} | ${formatMiB(w64.hotJsHeapPeakBytes)} |`,
      `| Cold Wasm linear memory peak | ${formatMiB(w32.coldLinearMemoryPeakBytes)} | ${formatMiB(w64.coldLinearMemoryPeakBytes)} |`,
      `| Hot Wasm linear memory peak | ${formatMiB(w32.hotLinearMemoryPeakBytes)} | ${formatMiB(w64.hotLinearMemoryPeakBytes)} |`,
      `| Cold OPFS pack disk usage | n/a | ${formatMiB(w64.coldOpfsBytes)} |`,
    ].join('\n');
  }

  return [
    `> 由 [config/perf-baseline.json](../${PERF_BASELINE_PATH}) 自动生成，严禁手工修改；仅采信标准 CI 实测：GitHub Actions [Run #${baseline.runId}](${baseline.runUrl}) · 提交 [\`${shortSha}\`](${commitUrl}) · \`${baseline.runner}\` + \`${baseline.browser}\` · ${baseline.runs} 次采样中位数 · ${baseline.measuredAt}`,
    '',
    '| 指标 | wasm32（默认） | wasm64（实验性） |',
    '| --- | --- | --- |',
    `| 冷启动（\`initialize\`） | ${formatMs(w32.coldStartMs)} | ${formatMs(w64.coldStartMs)} |`,
    `| 热启动（OPFS / 缓存命中） | ${formatMs(w32.hotStartMs)} | ${formatMs(w64.hotStartMs)} |`,
    `| 冷启动首诊断耗时 | ${formatMs(w32.coldDiagMs)} | ${formatMs(w64.coldDiagMs)} |`,
    `| 热启动首诊断耗时 | ${formatMs(w32.hotDiagMs)} | ${formatMs(w64.hotDiagMs)} |`,
    `| 冷启动主线程 JS 堆峰值 | ${formatMiB(w32.coldJsHeapPeakBytes)} | ${formatMiB(w64.coldJsHeapPeakBytes)} |`,
    `| 热启动主线程 JS 堆峰值 | ${formatMiB(w32.hotJsHeapPeakBytes)} | ${formatMiB(w64.hotJsHeapPeakBytes)} |`,
    `| 冷启动 Wasm 线性内存峰值 | ${formatMiB(w32.coldLinearMemoryPeakBytes)} | ${formatMiB(w64.coldLinearMemoryPeakBytes)} |`,
    `| 热启动 Wasm 线性内存峰值 | ${formatMiB(w32.hotLinearMemoryPeakBytes)} | ${formatMiB(w64.hotLinearMemoryPeakBytes)} |`,
    `| 冷启动 OPFS 分片落盘体积 | n/a | ${formatMiB(w64.coldOpfsBytes)} |`,
  ].join('\n');
};

/** 根据 `config/perf-baseline.json` 渲染 README 内的 `<!-- perf-baseline:start -->` 摘要行。 */
export const renderReadmePerfSnippet = (baseline, locale = 'zh') => {
  const errors = validatePerfBaseline(baseline);
  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }
  const w32 = baseline.metrics.wasm32;
  const w64 = baseline.metrics.wasm64;
  const date = baseline.measuredAt.slice(0, 10);
  const w32WarmSec = ((w32.hotStartMs + w32.hotDiagMs) / 1000).toFixed(1);
  const w32PeakMiB = Math.round(w32.hotLinearMemoryPeakBytes / 1024 / 1024);
  const w64WarmSec = ((w64.hotStartMs + w64.hotDiagMs) / 1000).toFixed(1);
  const w64PeakGiB = (w64.hotLinearMemoryPeakBytes / 1024 / 1024 / 1024).toFixed(2);
  const w64OpfsMiB = Math.round(w64.coldOpfsBytes / 1024 / 1024);

  if (locale === 'en') {
    return `**Measured startup & memory baseline** ([\`config/perf-baseline.json\`](${PERF_BASELINE_PATH}), snapshot \`${date}\`, GitHub Actions [Run #${baseline.runId}](${baseline.runUrl}) \`${baseline.runner}\` ${baseline.browser}): warm start + first diagnostic takes ~${w32WarmSec} s on \`wasm32\` (linear memory peak ~${w32PeakMiB} MiB) and ~${w64WarmSec} s on \`wasm64\` (linear memory peak ~${w64PeakGiB} GiB, OPFS cache ~${w64OpfsMiB} MiB). Real-world latency depends on device CPU, RAM, and network speed. For Mathlib tactic closure sizes, see the [Mathlib 4 on-demand support matrix](docs/MATHLIB-SUBSET.en.md).`;
  }

  return `**实测启动与内存基线**（[\`config/perf-baseline.json\`](${PERF_BASELINE_PATH})，快照 \`${date}\`，GitHub Actions [Run #${baseline.runId}](${baseline.runUrl}) \`${baseline.runner}\` ${baseline.browser}）：命中本地缓存后的热启动 + 首次诊断，\`wasm32\` 约 ${w32WarmSec} 秒（线性内存峰值约 ${w32PeakMiB} MiB），\`wasm64\` 约 ${w64WarmSec} 秒（线性内存峰值约 ${w64PeakGiB} GiB、OPFS 缓存约 ${w64OpfsMiB} MiB）；实际耗时随设备性能与网络波动。Mathlib 常用模块与战术闭包开销详见 [Mathlib 4 按需支持表](docs/MATHLIB-SUBSET.md)。`;
};

/** 抽取文档中托管起止标记之间的正文。 */
export const extractManagedBlock = (
  content,
  startMarker = PERF_FACTS_START,
  endMarker = PERF_FACTS_END,
) => {
  const start = content.indexOf(startMarker);
  const end = content.indexOf(endMarker);
  if (start < 0 || end < 0 || end < start) return null;
  return content.slice(start + startMarker.length, end).trim();
};

/** 替换文档内托管起止标记之间的正文。 */
export const syncManagedBlock = (
  content,
  rendered,
  startMarker = PERF_FACTS_START,
  endMarker = PERF_FACTS_END,
) => {
  const start = content.indexOf(startMarker);
  const end = content.indexOf(endMarker);
  if (start < 0 || end < 0 || end < start) {
    throw new Error(`缺少 ${startMarker} / ${endMarker} 托管标记`);
  }
  const before = content.slice(0, start + startMarker.length);
  const after = content.slice(end);
  return `${before}\n${rendered}\n${after}`;
};

export const syncPerfDocs = (rootDir, { checkOnly = false } = {}) => {
  const baselinePath = resolve(rootDir, PERF_BASELINE_PATH);
  if (!existsSync(baselinePath)) {
    throw new Error(`缺少 ${PERF_BASELINE_PATH}`);
  }
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
  const errors = validatePerfBaseline(baseline);
  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }

  const drifted = [];
  for (const doc of PERF_DOCS) {
    const full = resolve(rootDir, doc.path);
    const content = readFileSync(full, 'utf8');
    const rendered = renderPerfFactsBlock(baseline, doc.locale);
    const current = extractManagedBlock(content);
    if (current !== rendered) {
      drifted.push(doc.path);
      if (!checkOnly) {
        writeFileSync(full, syncManagedBlock(content, rendered), 'utf8');
      }
    }
  }
  for (const doc of README_PERF_DOCS) {
    const full = resolve(rootDir, doc.path);
    if (!existsSync(full)) continue;
    const content = readFileSync(full, 'utf8');
    const current = extractManagedBlock(content, README_PERF_START, README_PERF_END);
    if (current === null) continue;
    const rendered = renderReadmePerfSnippet(baseline, doc.locale);
    if (current !== rendered) {
      drifted.push(doc.path);
      if (!checkOnly) {
        writeFileSync(
          full,
          syncManagedBlock(content, rendered, README_PERF_START, README_PERF_END),
          'utf8',
        );
      }
    }
  }
  return { drifted, baseline };
};

const main = () => {
  const rootDir = resolve('.');
  const args = process.argv.slice(2);
  const fromLogsIndex = args.indexOf('--from-logs');
  const checkOnly = args.includes('--check');

  if (fromLogsIndex >= 0) {
    const dir = args[fromLogsIndex + 1];
    if (!dir) throw new Error('用法：sync-perf-docs.mjs --from-logs <dir>');
    const runId = Number(process.env.GITHUB_RUN_ID);
    const commit = process.env.GITHUB_SHA ?? '';
    const runs = Number(process.env.PERF_BASELINE_RUNS ?? '2');
    if (!Number.isInteger(runId) || runId <= 0) {
      throw new Error('缺少有效的 GITHUB_RUN_ID（仅允许在 GitHub Actions 内泵入基线）');
    }
    const baseline = buildBaselineFromLogs({ dir, runs, runId, commit });
    const errors = validatePerfBaseline(baseline);
    if (errors.length > 0) throw new Error(errors.join('\n'));
    writeFileSync(resolve(rootDir, PERF_BASELINE_PATH), `${JSON.stringify(baseline, null, 2)}\n`);
  }

  const { drifted } = syncPerfDocs(rootDir, { checkOnly });
  if (checkOnly && drifted.length > 0) {
    console.error(`性能实测文档已漂移：${drifted.join(', ')}；请运行 pnpm run sync:perf-docs`);
    process.exit(1);
  }
  console.log(
    checkOnly
      ? '性能实测文档与 config/perf-baseline.json 一致'
      : `已同步性能实测文档（${PERF_DOCS.map((d) => d.path).join(', ')}）`,
  );
};

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main();
}
