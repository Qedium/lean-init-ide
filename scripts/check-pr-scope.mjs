#!/usr/bin/env node
/**
 * PR 范围与爆炸半径硬门禁（PR Scope Gate）：
 * 1. 禁止在仓库根目录提交 `TODO.md`；
 * 2. 高危域互斥：`edge-sw-runtime` 与 `ui-curriculum` 禁止同 PR 混改（`human:fast-track` 标签豁免）；
 * 3. 爆炸半径提示：统计非测试、非文档、非锁文件改动，高危域 > 10 文件或 > 500 行（普通域 > 18 文件或 > 800 行）输出非阻塞提示（已废除 `allow-large-pr` 硬拦截）；
 * 4. 性能声明强制 `perf-ab`：若 PR 标题以 `perf(` / `perf:` 开头或含 `,perf)` 声明性能改动但无 `perf-ab` 标签，则拦截。
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const FAST_TRACK_LABEL = 'human:fast-track';
export const PERF_AB_LABEL = 'perf-ab';

export const HIGH_RISK_MAX_FILES = 10;
export const HIGH_RISK_MAX_LINES = 500;
export const NORMAL_MAX_FILES = 18;
export const NORMAL_MAX_LINES = 800;
export const LARGE_FILE_SOFT_LINES = 800;

const EDGE_SW_RUNTIME_PREFIXES = ['src/sw/', 'src/runtime/', 'functions/'];
const EDGE_SW_RUNTIME_EXACT = new Set(['public/_headers', 'public/_routes.json', 'wrangler.toml']);
const EDGE_SW_RUNTIME_REGEX = /^config\/lean4-[^/]+\.json$/;

const UI_CURRICULUM_PREFIXES = [
  'src/views/',
  'src/components/',
  'src/i18n/',
  'src/games/',
  'src/challenges/',
  'lean/',
];

const LOCKFILES = new Set(['pnpm-lock.yaml', 'package-lock.json', 'yarn.lock']);

export const normalizeRepoPath = (rawPath) =>
  String(rawPath ?? '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');

export const isEdgeSwRuntimePath = (rawPath) => {
  const path = normalizeRepoPath(rawPath);
  if (!path) return false;
  if (EDGE_SW_RUNTIME_EXACT.has(path)) return true;
  if (EDGE_SW_RUNTIME_REGEX.test(path)) return true;
  return EDGE_SW_RUNTIME_PREFIXES.some((prefix) => path.startsWith(prefix));
};

export const isUiCurriculumPath = (rawPath) => {
  const path = normalizeRepoPath(rawPath);
  if (!path) return false;
  return UI_CURRICULUM_PREFIXES.some((prefix) => path.startsWith(prefix));
};

export const isTestPath = (rawPath) => {
  const path = normalizeRepoPath(rawPath);
  if (!path) return false;
  return (
    /\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(path) ||
    path.startsWith('__tests__/') ||
    path.includes('/__tests__/')
  );
};

export const isDocPath = (rawPath) => {
  const path = normalizeRepoPath(rawPath);
  if (!path) return false;
  return path.startsWith('docs/') || /\.md$/i.test(path);
};

export const isLockfilePath = (rawPath) => LOCKFILES.has(normalizeRepoPath(rawPath));

export const isPerfPrTitle = (rawTitle) => {
  const title = String(rawTitle ?? '').trim();
  if (!title) return false;
  return (
    /^perf(?:\([^)]*\))?!?:/i.test(title) ||
    /^[a-z]+\([^)]*,\s*perf(?:\s*,[^)]*)?\)!?:/i.test(title) ||
    /,\s*perf\)/i.test(title)
  );
};

/** 解析 `git diff --numstat` 输出，返回 `Map<normalizedPath, changedLines>`。 */
export const parseNumstat = (rawStdout) => {
  const stats = new Map();
  for (const rawLine of String(rawStdout ?? '').split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    const parts = rawLine.split('\t');
    if (parts.length < 3) continue;
    const added = Number.parseInt(parts[0], 10);
    const deleted = Number.parseInt(parts[1], 10);
    const lines = (Number.isNaN(added) ? 0 : added) + (Number.isNaN(deleted) ? 0 : deleted);
    // 重命名格式如 `a/{old => new}` 或 `old => new`，取最后一个路径段或直接规范化。
    const rawPath = parts.slice(2).join('\t').trim();
    const renamed = rawPath.includes(' => ')
      ? rawPath
          .replace(/\{[^{}]* => ([^{}]*)\}/g, '$1')
          .split(' => ')
          .pop()
      : rawPath;
    const path = normalizeRepoPath(renamed);
    if (!path) continue;
    stats.set(path, (stats.get(path) ?? 0) + lines);
  }
  return stats;
};

/**
 * 评估 PR 范围与爆炸半径约束。
 * @param {object} options
 * @param {string[]} [options.changedPaths]
 * @param {Map<string, number> | Record<string, number>} [options.numstat]
 * @param {string[]} [options.labels]
 * @param {string} [options.title]
 * @param {string} [options.eventName]
 */
export const isLargeFileAuditPath = (rawPath) => {
  const path = normalizeRepoPath(rawPath);
  if (!path) return false;
  if (!(path.startsWith('src/') || path.startsWith('functions/'))) return false;
  if (!path.endsWith('.ts')) return false;
  if (isTestPath(path)) return false;
  if (path.startsWith('src/i18n/') || path === 'src/challenges/challenges.ts') return false;
  return true;
};

export const countEffectiveCodeLines = (source) =>
  String(source ?? '')
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      return (
        trimmed.length > 0 &&
        !trimmed.startsWith('//') &&
        !trimmed.startsWith('/*') &&
        !trimmed.startsWith('*') &&
        !trimmed.startsWith('*/')
      );
    }).length;

export const escapeAnnotationValue = (value) =>
  String(value ?? '')
    .replace(/%/g, '%25')
    .replace(/\r/g, '%0D')
    .replace(/\n/g, '%0A');

export const formatActionNotices = (verdict) => {
  const notices = [];
  for (const warning of verdict.warnings ?? []) {
    notices.push(`::notice title=PR Scope 软提示::${escapeAnnotationValue(warning)}`);
  }
  for (const item of verdict.stats?.largeFiles ?? []) {
    notices.push(
      `::notice file=${item.path},title=大文件软提示（非阻断）::${escapeAnnotationValue(
        `${item.path} 有效代码共 ${item.lines} 行（软参考线 ${LARGE_FILE_SOFT_LINES} 行）；高内聚模块可保留，无需为凑行数硬拆。`,
      )}`,
    );
  }
  return notices;
};

export const formatStepSummary = (verdict) => {
  const {
    countedFiles,
    countedLines,
    maxFiles,
    maxLines,
    isHighRisk,
    largeFiles = [],
  } = verdict.stats;
  const tier = isHighRisk ? '高危域（edge-sw-runtime）' : '普通域';
  const lines = [
    '### PR Scope 软提示（非阻断）',
    '',
    `- 变更规模（${tier}）：\`${countedFiles}/${maxFiles}\` 文件、\`${countedLines}/${maxLines}\` 行`,
  ];
  for (const warning of verdict.warnings ?? []) {
    lines.push(`- 提示：${warning}`);
  }
  if (largeFiles.length > 0) {
    lines.push(
      `- 本次触及的大文件（有效代码 > ${LARGE_FILE_SOFT_LINES} 行，仅作可读性参考，不阻断合入）：`,
    );
    for (const item of largeFiles) {
      lines.push(`  - \`${item.path}\`：${item.lines} 行`);
    }
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
};

export const evaluatePrScope = ({
  changedPaths = [],
  numstat = new Map(),
  fileLineCounts = new Map(),
  labels = [],
  title = '',
  eventName = 'pull_request',
} = {}) => {
  if (eventName !== 'pull_request') {
    return {
      ok: true,
      skipped: true,
      errors: [],
      stats: {
        isHighRisk: false,
        countedFiles: 0,
        countedLines: 0,
        maxFiles: NORMAL_MAX_FILES,
        maxLines: NORMAL_MAX_LINES,
        edgeSwHits: [],
        uiCurriculumHits: [],
        largeFiles: [],
      },
    };
  }

  const lineMap =
    numstat instanceof Map
      ? numstat
      : new Map(
          Object.entries(numstat ?? {}).map(([k, v]) => [normalizeRepoPath(k), Number(v) || 0]),
        );

  const normalizedPaths = [...new Set(changedPaths.map(normalizeRepoPath).filter(Boolean))].sort();
  const labelSet = new Set(labels.map((item) => String(item).trim().toLowerCase()));
  const errors = [];
  const warnings = [];

  // 1. 禁止根目录提交 TODO.md
  if (normalizedPaths.some((p) => p.toLowerCase() === 'todo.md')) {
    errors.push(
      '禁止在仓库根目录提交 `TODO.md`；任务拆解与进度看板请统一维护在 GitHub Issue / Discussion。',
    );
  }

  // 2. 高危域互斥：edge-sw-runtime vs ui-curriculum
  const edgeSwHits = normalizedPaths.filter(isEdgeSwRuntimePath);
  const uiCurriculumHits = normalizedPaths.filter(isUiCurriculumPath);
  if (edgeSwHits.length > 0 && uiCurriculumHits.length > 0 && !labelSet.has(FAST_TRACK_LABEL)) {
    errors.push(
      `高危域互斥拦截：同一 PR 混改了 \`edge-sw-runtime\`（${edgeSwHits.slice(0, 3).join(', ')} 等 ${edgeSwHits.length} 项）与 \`ui-curriculum\`（${uiCurriculumHits.slice(0, 3).join(', ')} 等 ${uiCurriculumHits.length} 项）。请拆分为独立 PR，或由维护者添加 \`${FAST_TRACK_LABEL}\` 标签豁免。`,
    );
  }

  // 3. 爆炸半径上限（排除测试、文档与锁文件）
  const countedPaths = normalizedPaths.filter(
    (p) => !isTestPath(p) && !isDocPath(p) && !isLockfilePath(p),
  );
  const countedFiles = countedPaths.length;
  const countedLines = countedPaths.reduce((sum, p) => sum + (lineMap.get(p) ?? 0), 0);
  const isHighRisk = edgeSwHits.length > 0;
  const maxFiles = isHighRisk ? HIGH_RISK_MAX_FILES : NORMAL_MAX_FILES;
  const maxLines = isHighRisk ? HIGH_RISK_MAX_LINES : NORMAL_MAX_LINES;

  if (countedFiles > maxFiles || countedLines > maxLines) {
    const tier = isHighRisk ? '高危域（edge-sw-runtime）' : '普通域';
    warnings.push(
      `爆炸半径提示（${tier}）：非测试/非文档/非锁文件改动共 ${countedFiles} 个文件（建议 ≤ ${maxFiles}）、${countedLines} 行（建议 ≤ ${maxLines}），请结合 PR Diff 摘要重点审查。`,
    );
  }

  // 4. 性能声明强制 perf-ab 标签
  if (isPerfPrTitle(title) && !labelSet.has(PERF_AB_LABEL)) {
    errors.push(
      `性能改动 PR 标题（\`${title.trim()}\`）声明了性能优化，但缺少 \`${PERF_AB_LABEL}\` 标签；请添加 \`${PERF_AB_LABEL}\` 标签以触发 wasm32 + wasm64 A/B 实测门禁。`,
    );
  }

  const fileLineMap =
    fileLineCounts instanceof Map
      ? fileLineCounts
      : new Map(
          Object.entries(fileLineCounts ?? {}).map(([k, v]) => [
            normalizeRepoPath(k),
            Number(v) || 0,
          ]),
        );

  const largeFiles = normalizedPaths
    .filter((p) => isLargeFileAuditPath(p))
    .map((p) => ({ path: p, lines: fileLineMap.get(p) ?? 0 }))
    .filter((item) => item.lines > LARGE_FILE_SOFT_LINES)
    .sort((a, b) => b.lines - a.lines);

  return {
    ok: errors.length === 0,
    skipped: false,
    errors,
    warnings,
    stats: {
      isHighRisk,
      countedFiles,
      countedLines,
      maxFiles,
      maxLines,
      edgeSwHits,
      uiCurriculumHits,
      largeFiles,
    },
  };
};

const parseCliArgs = (argv) => {
  const out = {
    base: process.env.BASE ?? '',
    head: 'HEAD',
    eventName: process.env.GITHUB_EVENT_NAME ?? 'pull_request',
    title: process.env.PR_TITLE ?? '',
    labelsJson: process.env.PR_LABELS_JSON ?? '[]',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--base' && argv[i + 1]) out.base = argv[++i];
    else if (arg === '--head' && argv[i + 1]) out.head = argv[++i];
    else if (arg === '--event' && argv[i + 1]) out.eventName = argv[++i];
    else if (arg === '--title' && argv[i + 1]) out.title = argv[++i];
    else if (arg === '--labels-json' && argv[i + 1]) out.labelsJson = argv[++i];
  }
  return out;
};

const parseLabels = (rawJson) => {
  try {
    const parsed = JSON.parse(rawJson || '[]');
    if (Array.isArray(parsed)) {
      return parsed.map((item) => (typeof item === 'string' ? item : String(item?.name ?? '')));
    }
  } catch {
    return [];
  }
  return [];
};

const runGitDiff = (flag, base, head) => {
  const execOpts = { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 };
  try {
    return execFileSync('git', ['diff', flag, `${base}...${head}`], execOpts);
  } catch {
    return execFileSync('git', ['diff', flag, `${base}..${head}`], execOpts);
  }
};

const main = () => {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.base) {
    throw new Error('check-pr-scope: 必须提供 --base <sha>');
  }

  const changedPaths = runGitDiff('--name-only', args.base, args.head)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const numstat = parseNumstat(runGitDiff('--numstat', args.base, args.head));
  const labels = parseLabels(args.labelsJson);

  const fileLineCounts = new Map();
  for (const relPath of changedPaths) {
    const normalized = normalizeRepoPath(relPath);
    if (!isLargeFileAuditPath(normalized) || !existsSync(normalized)) continue;
    fileLineCounts.set(normalized, countEffectiveCodeLines(readFileSync(normalized, 'utf8')));
  }

  const verdict = evaluatePrScope({
    changedPaths,
    numstat,
    fileLineCounts,
    labels,
    title: args.title,
    eventName: args.eventName,
  });

  if (verdict.skipped) {
    console.log(`PR Scope Gate: 非 pull_request 事件（${args.eventName}），跳过。`);
    return;
  }

  if (!verdict.ok) {
    console.error('[PR Scope Gate Blocked] PR 范围检查未通过：');
    for (const err of verdict.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  for (const notice of formatActionNotices(verdict)) {
    console.log(notice);
  }
  if (
    process.env.GITHUB_STEP_SUMMARY &&
    (verdict.warnings.length > 0 || verdict.stats.largeFiles.length > 0)
  ) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, formatStepSummary(verdict), 'utf8');
  }

  const { countedFiles, countedLines, maxFiles, maxLines, isHighRisk, largeFiles } = verdict.stats;
  console.log(
    `PR Scope Gate: 通过（${isHighRisk ? '高危域' : '普通域'}，计入 ${countedFiles}/${maxFiles} 文件、${countedLines}/${maxLines} 行，大文件软提示 ${largeFiles.length} 个）。`,
  );
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
