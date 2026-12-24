#!/usr/bin/env node
/**
 * Zero-LLM L1/L2/L3 Structured PR Diff Engine (`pr-diff-summary`):
 * - L1 (Curriculum & Public Surface): `src/lessons/**`, `src/challenges/**`, `src/i18n/**`,
 *   `public/manifest*`, `src/views/**` -> `impact:curriculum`
 * - L2 (Runtime & TCB Security Boundary): `src/lean/**`, `src/worker/**`, `src/sw*`,
 *   `public/coi-*`, `.github/workflows/**`, `.github/trae-hook-guard.json`, `scripts/check-*`,
 *   `package.json`, `pnpm-lock.yaml` -> `impact:runtime` and/or `impact:tcb`
 * - L3 (Test & Code Health / Entropy): net files, net LOC, test files touched, and test
 *   assertion delta (`expect(`, `assert.`, `it(`, `test(`) with net drop warning.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

export const STICKY_COMMENT_MARKER = '<!-- qedium-pr-diff-summary -->';
export const PR_DIFF_SCHEMA = 'qedium-pr-diff-v1';

const L1_CURRICULUM_PREFIXES = [
  'src/lessons/',
  'src/challenges/',
  'src/i18n/',
  'public/manifest',
  'src/views/',
];

const L2_RUNTIME_PREFIXES = ['src/lean/', 'src/worker/', 'src/sw', 'public/coi-'];

const L2_TCB_PREFIXES = ['public/coi-', 'src/sw', '.github/workflows/', 'scripts/check-'];
const L2_TCB_EXACT = new Set(['.github/trae-hook-guard.json', 'package.json', 'pnpm-lock.yaml']);

const ASSERTION_LINE_RE = /(?:\bexpect\s*\(|\bassert\.[A-Za-z_][A-Za-z0-9_]*|\b(?:it|test)\s*\()/;

const unquoteGitPath = (raw) => {
  const trimmed = String(raw ?? '').trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/\\(["\\tn])/g, (_, ch) => {
      if (ch === 't') return '\t';
      if (ch === 'n') return '\n';
      return ch;
    });
  }
  return trimmed;
};

export const normalizeDiffPath = (raw) => {
  let cleaned = unquoteGitPath(raw).replace(/\\/g, '/');
  if (cleaned.startsWith('a/') || cleaned.startsWith('b/')) {
    cleaned = cleaned.slice(2);
  }
  return cleaned.replace(/^\.\//, '');
};

const parseDiffGitHeader = (line) => {
  const rest = line.slice('diff --git '.length).trim();
  const quoted = /^"a\/((?:[^"\\]|\\.)*)"\s+"b\/((?:[^"\\]|\\.)*)"$/.exec(rest);
  if (quoted) {
    return {
      oldPath: normalizeDiffPath(`"${quoted[1] ?? ''}"`),
      newPath: normalizeDiffPath(`"${quoted[2] ?? ''}"`),
    };
  }
  const plain = /^a\/(.+?) b\/(.+)$/.exec(rest);
  if (plain) {
    return {
      oldPath: normalizeDiffPath(plain[1] ?? ''),
      newPath: normalizeDiffPath(plain[2] ?? ''),
    };
  }
  return null;
};

const recordAuditPaths = (fd) => {
  const out = [];
  for (const candidate of [fd.path, fd.oldPath]) {
    if (!candidate || candidate === '/dev/null') continue;
    if (!out.includes(candidate)) out.push(candidate);
  }
  return out;
};

export const isTestPath = (rawPath) => {
  const p = normalizeDiffPath(rawPath);
  if (!p) return false;
  return (
    /\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(p) ||
    p.startsWith('__tests__/') ||
    p.includes('/__tests__/')
  );
};

export const isDocPath = (rawPath) => {
  const p = normalizeDiffPath(rawPath);
  if (!p) return false;
  return p.startsWith('docs/') || /\.md$/i.test(p);
};

export const isI18nPath = (rawPath) => normalizeDiffPath(rawPath).startsWith('src/i18n/');

export const isCurriculumSurfacePath = (rawPath) => {
  const p = normalizeDiffPath(rawPath);
  if (!p || isTestPath(p)) return false;
  return L1_CURRICULUM_PREFIXES.some((prefix) => p.startsWith(prefix));
};

export const isRuntimeBoundaryPath = (rawPath) => {
  const p = normalizeDiffPath(rawPath);
  if (!p || isTestPath(p)) return false;
  return L2_RUNTIME_PREFIXES.some((prefix) => p.startsWith(prefix));
};

export const isTcbBoundaryPath = (rawPath) => {
  const p = normalizeDiffPath(rawPath);
  if (!p || isTestPath(p)) return false;
  if (L2_TCB_EXACT.has(p)) return true;
  return L2_TCB_PREFIXES.some((prefix) => p.startsWith(prefix));
};

const isCommentOrBlankLine = (line) => {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
    return true;
  }
  return false;
};

/** Parse `git diff --unified=0` (or standard unified diff) into structured file diff records. */
export const parseUnifiedDiff = (diffText) => {
  const records = [];
  let curOld = null;
  let curNew = null;
  let curStatus = 'modified';
  let curAdded = [];
  let curRemoved = [];
  let inFile = false;

  const flush = () => {
    if (!inFile) return;
    const path = curNew && curNew !== '/dev/null' ? curNew : (curOld ?? '');
    if (path) {
      records.push({
        path,
        status: curStatus,
        oldPath: curOld,
        newPath: curNew,
        addedLines: curAdded,
        removedLines: curRemoved,
      });
    }
    curOld = null;
    curNew = null;
    curStatus = 'modified';
    curAdded = [];
    curRemoved = [];
    inFile = false;
  };

  for (const line of String(diffText ?? '').split(/\r?\n/)) {
    if (line.startsWith('diff --git ')) {
      flush();
      inFile = true;
      const parsed = parseDiffGitHeader(line);
      if (parsed) {
        curOld = parsed.oldPath;
        curNew = parsed.newPath;
      }
      continue;
    }
    if (!inFile) continue;
    if (line.startsWith('new file mode ')) {
      curStatus = 'added';
      continue;
    }
    if (line.startsWith('deleted file mode ')) {
      curStatus = 'deleted';
      continue;
    }
    if (line.startsWith('rename from ')) {
      curStatus = 'renamed';
      curOld = normalizeDiffPath(line.slice('rename from '.length));
      continue;
    }
    if (line.startsWith('rename to ')) {
      curStatus = 'renamed';
      curNew = normalizeDiffPath(line.slice('rename to '.length));
      continue;
    }
    if (line.startsWith('--- ')) {
      const raw = line.slice(4).trim();
      if (raw === '/dev/null') {
        curOld = '/dev/null';
        curStatus = 'added';
      } else {
        curOld = normalizeDiffPath(raw);
      }
      continue;
    }
    if (line.startsWith('+++ ')) {
      const raw = line.slice(4).trim();
      if (raw === '/dev/null') {
        curNew = '/dev/null';
        curStatus = 'deleted';
      } else {
        curNew = normalizeDiffPath(raw);
      }
      continue;
    }
    if (line.startsWith('@@') || line.startsWith('\\ ')) continue;
    if (line.startsWith('+')) {
      curAdded.push(line.slice(1));
    } else if (line.startsWith('-')) {
      curRemoved.push(line.slice(1));
    }
  }

  flush();
  return records;
};

/** Analyze parsed unified diff across L1/L2/L3 and assign deterministic review/impact labels. */
export const analyzePrDiff = (diffText, { baseRef = 'origin/main', headRef = 'HEAD' } = {}) => {
  const fileDiffs = parseUnifiedDiff(diffText);

  const l1Files = [];
  const l2RuntimeFiles = [];
  const l2TcbFiles = [];
  const testFiles = [];
  const assertionPerFile = [];

  let filesAdded = 0;
  let filesDeleted = 0;
  let filesModified = 0;
  let filesRenamed = 0;
  let linesAdded = 0;
  let linesRemoved = 0;
  let assertionsAdded = 0;
  let assertionsRemoved = 0;

  for (const fd of fileDiffs) {
    if (fd.status === 'added') filesAdded += 1;
    else if (fd.status === 'deleted') filesDeleted += 1;
    else if (fd.status === 'renamed') filesRenamed += 1;
    else filesModified += 1;

    linesAdded += fd.addedLines.length;
    linesRemoved += fd.removedLines.length;

    const auditPaths = recordAuditPaths(fd);
    for (const candidate of auditPaths) {
      if (isCurriculumSurfacePath(candidate)) l1Files.push(candidate);
      if (isRuntimeBoundaryPath(candidate)) l2RuntimeFiles.push(candidate);
      if (isTcbBoundaryPath(candidate)) l2TcbFiles.push(candidate);
    }

    const matchedTestPaths = auditPaths.filter((candidate) => isTestPath(candidate));
    if (matchedTestPaths.length > 0) {
      testFiles.push(...matchedTestPaths);
      let added = 0;
      let removed = 0;
      for (const line of fd.addedLines) {
        if (!isCommentOrBlankLine(line) && ASSERTION_LINE_RE.test(line)) added += 1;
      }
      for (const line of fd.removedLines) {
        if (!isCommentOrBlankLine(line) && ASSERTION_LINE_RE.test(line)) removed += 1;
      }
      if (added > 0 || removed > 0) {
        assertionPerFile.push({
          file: fd.path,
          added,
          removed,
          net_delta: added - removed,
        });
        assertionsAdded += added;
        assertionsRemoved += removed;
      }
    }
  }

  const sortedL1 = [...new Set(l1Files)].sort();
  const sortedRuntime = [...new Set(l2RuntimeFiles)].sort();
  const sortedTcb = [...new Set(l2TcbFiles)].sort();
  const sortedTests = [...new Set(testFiles)].sort();
  const assertionNetDelta = assertionsAdded - assertionsRemoved;
  const assertionDrop = assertionNetDelta < 0;

  const impactLabels = [];
  if (sortedL1.length > 0) impactLabels.push('impact:curriculum');
  if (sortedRuntime.length > 0) impactLabels.push('impact:runtime');
  if (sortedTcb.length > 0) impactLabels.push('impact:tcb');

  const isFastTrackEligible =
    fileDiffs.length > 0 &&
    sortedRuntime.length === 0 &&
    sortedTcb.length === 0 &&
    !assertionDrop &&
    fileDiffs.every((fd) => {
      const auditPaths = recordAuditPaths(fd);
      return (
        auditPaths.length > 0 &&
        auditPaths.every((p) => isDocPath(p) || isTestPath(p) || isI18nPath(p))
      );
    });

  let reviewLabel = 'review:standard';
  if (sortedTcb.length > 0 || sortedRuntime.length > 0 || assertionDrop) {
    reviewLabel = 'review:deep';
  } else if (isFastTrackEligible) {
    reviewLabel = 'review:fast';
  }

  return {
    schema: PR_DIFF_SCHEMA,
    base_ref: baseRef,
    head_ref: headRef,
    total_files: fileDiffs.length,
    files_added: filesAdded,
    files_deleted: filesDeleted,
    files_modified: filesModified,
    files_renamed: filesRenamed,
    net_files: filesAdded - filesDeleted,
    lines_added: linesAdded,
    lines_removed: linesRemoved,
    net_loc: linesAdded - linesRemoved,
    labels: {
      review: reviewLabel,
      impact: impactLabels,
      all: [reviewLabel, ...impactLabels],
    },
    l1_curriculum_surface: {
      touched_files: sortedL1,
      impact: sortedL1.length > 0,
    },
    l2_runtime_tcb: {
      runtime_files: sortedRuntime,
      tcb_files: sortedTcb,
      red_team_recommended: sortedRuntime.length > 0 || sortedTcb.length > 0,
    },
    l3_test_entropy: {
      test_files_touched: sortedTests.length,
      test_files: sortedTests,
      assertion_delta: {
        added: assertionsAdded,
        removed: assertionsRemoved,
        net_delta: assertionNetDelta,
        warning: assertionDrop,
        per_file: assertionPerFile,
      },
    },
  };
};

const formatSigned = (n) => (n > 0 ? `+${n}` : String(n));

/** Render sticky Markdown radar table for PR comments and GITHUB_STEP_SUMMARY. */
export const renderPrDiffMarkdown = (report) => {
  const l1 = report.l1_curriculum_surface;
  const l2 = report.l2_runtime_tcb;
  const l3 = report.l3_test_entropy;
  const delta = l3.assertion_delta;
  const l2Count = new Set([...l2.runtime_files, ...l2.tcb_files]).size;

  const l1Status = l1.impact ? `Touched (${l1.touched_files.length} file(s))` : 'None';
  const l2Status = l2.red_team_recommended
    ? `**High-Risk** (runtime: ${l2.runtime_files.length}, TCB: ${l2.tcb_files.length})`
    : 'None';
  const l3Status = delta.warning
    ? `**WARNING: Net assertion drop (${delta.net_delta})**`
    : `${l3.test_files_touched} test file(s), assertions ${formatSigned(delta.net_delta)}`;

  const l1StatusZh = l1.impact ? `命中（${l1.touched_files.length} 个文件）` : '无变更';
  const l2StatusZh = l2.red_team_recommended
    ? `**高风险**（运行时：${l2.runtime_files.length}，TCB：${l2.tcb_files.length}）`
    : '无变更';
  const l3StatusZh = delta.warning
    ? `**警告：测试断言净减少（${delta.net_delta}）**`
    : `${l3.test_files_touched} 个测试文件，断言净变化 ${formatSigned(delta.net_delta)}`;

  const zhLines = [
    '<details>',
    '<summary>简体中文</summary>',
    '',
    '### Qedium PR 结构化变更雷达（L1 / L2 / L3）',
    '',
    `对比范围：\`${report.base_ref}...${report.head_ref}\` ｜ 变更文件：\`${report.total_files}\`（净 \`${formatSigned(report.net_files)}\`）｜ 代码行：\`+${report.lines_added} / -${report.lines_removed}\`（净 \`${formatSigned(report.net_loc)}\`）`,
    `自动标签：${report.labels.all.map((lbl) => `\`${lbl}\``).join('、')}`,
    '',
    '| 层级 | 变更面 | 状态 |',
    '| :--- | :--- | :--- |',
    `| **L1** | 课程与公共页面表面 | ${l1StatusZh} |`,
    `| **L2** | 运行时与 TCB 安全边界 | ${l2StatusZh} |`,
    `| **L3** | 测试健康度与熵值 | ${l3StatusZh} |`,
  ];
  if (l2.red_team_recommended) {
    zhLines.push(
      '',
      `> **命中高风险运行时 / TCB 边界（${l2Count} 个文件）** — 合并前需深度审阅（\`review:deep\`）。`,
    );
  }
  if (delta.warning) {
    zhLines.push(
      '',
      `> **警告：测试断言净减少（\`${delta.net_delta}\`）** — 请确认未意外削弱测试覆盖率或安全不变量。`,
    );
  }
  zhLines.push('', '</details>', '');

  const lines = [
    STICKY_COMMENT_MARKER,
    ...zhLines,
    '## Qedium PR Structured Diff Radar (L1 / L2 / L3)',
    '',
    `Diff range: \`${report.base_ref}...${report.head_ref}\` | Files: \`${report.total_files}\` (net \`${formatSigned(report.net_files)}\`) | LOC: \`+${report.lines_added} / -${report.lines_removed}\` (net \`${formatSigned(report.net_loc)}\`) | Schema: \`${report.schema}\``,
    `Auto labels: ${report.labels.all.map((lbl) => `\`${lbl}\``).join(', ')}`,
    '',
    '| Layer | Surface | Status |',
    '| :--- | :--- | :--- |',
    `| **L1** | Curriculum & Public Surface | ${l1Status} |`,
    `| **L2** | Runtime & TCB Security Boundary | ${l2Status} |`,
    `| **L3** | Test & Code Health / Entropy | ${l3Status} |`,
  ];

  if (l2.red_team_recommended) {
    lines.push(
      '',
      `> **High-Risk Runtime / TCB Boundary Touched (${l2Count} file(s))** — Deep review (\`review:deep\`) required before merge.`,
    );
  }

  if (delta.warning) {
    lines.push(
      '',
      `> **WARNING: Net test assertions decreased (\`${delta.net_delta}\`)** — Verify no test coverage or safety invariants were unintentionally weakened.`,
    );
  }

  if (l1.touched_files.length > 0) {
    lines.push(
      '',
      `- **L1 files**: ${l1.touched_files
        .slice(0, 10)
        .map((p) => `\`${p}\``)
        .join(
          ', ',
        )}${l1.touched_files.length > 10 ? ` (+${l1.touched_files.length - 10} more)` : ''}`,
    );
  }
  if (l2.runtime_files.length > 0) {
    lines.push(
      `- **L2 runtime files**: ${l2.runtime_files
        .slice(0, 10)
        .map((p) => `\`${p}\``)
        .join(', ')}`,
    );
  }
  if (l2.tcb_files.length > 0) {
    lines.push(
      `- **L2 TCB files**: ${l2.tcb_files
        .slice(0, 10)
        .map((p) => `\`${p}\``)
        .join(', ')}`,
    );
  }
  if (delta.per_file.length > 0) {
    lines.push(
      `- **L3 test assertion delta**: Added \`${delta.added}\` | Removed \`${delta.removed}\` | Net \`${formatSigned(delta.net_delta)}\``,
    );
    for (const item of delta.per_file.slice(0, 10)) {
      lines.push(
        `  - \`${item.file}\`: +${item.added} / -${item.removed} (${formatSigned(item.net_delta)})`,
      );
    }
  }

  return `${lines.join('\n')}\n`;
};

export const runGitDiff = (baseRef, headRef, repoRoot = process.cwd()) => {
  try {
    return execFileSync('git', ['diff', '--unified=0', `${baseRef}...${headRef}`], {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    return execFileSync('git', ['diff', '--unified=0', baseRef, headRef], {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
};

export const parseCliArgs = (argv) => {
  const out = {
    baseRef: 'origin/main',
    headRef: 'HEAD',
    jsonOut: '',
    diffFile: '',
    repoRoot: process.cwd(),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--base-ref' && argv[i + 1]) out.baseRef = argv[++i];
    else if (arg === '--head-ref' && argv[i + 1]) out.headRef = argv[++i];
    else if (arg === '--json-out' && argv[i + 1]) out.jsonOut = argv[++i];
    else if (arg === '--diff-file' && argv[i + 1]) out.diffFile = argv[++i];
    else if (arg === '--repo-root' && argv[i + 1]) out.repoRoot = argv[++i];
  }
  return out;
};

const main = () => {
  const args = parseCliArgs(process.argv.slice(2));
  const diffText = args.diffFile
    ? readFileSync(args.diffFile, 'utf8')
    : runGitDiff(args.baseRef, args.headRef, args.repoRoot);
  const report = analyzePrDiff(diffText, { baseRef: args.baseRef, headRef: args.headRef });

  if (args.jsonOut) {
    mkdirSync(dirname(args.jsonOut), { recursive: true });
    writeFileSync(args.jsonOut, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  }
  process.stdout.write(renderPrDiffMarkdown(report));
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
