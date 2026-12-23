#!/usr/bin/env node
/**
 * CI 防篡改门禁（Anti-Tamper Gate）：
 * 防止云端或本地 Agent 为图“过 CI”而擅自改松工作流、Lint/覆盖率规则、校验脚本、基准配置或监工 Hook。
 *
 * 默认任何 Pull Request 修改受保护门禁路径时均会直接红灯拦截；
 * 仅当仓库维护者在 PR 上显式添加 `allow-gate-edit` 标签时才放行，
 * 或由 `github-actions[bot]` 在 `chore/perf-baseline-sync` 分支上自动更新 `config/perf-baseline.json` 时自动豁免。
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const GATE_OVERRIDE_LABEL = 'allow-gate-edit';
export const PERF_BASELINE_BOT_AUTHOR = 'github-actions[bot]';
export const PERF_BASELINE_BOT_BRANCH = 'chore/perf-baseline-sync';
export const PERF_BASELINE_PATH = 'config/perf-baseline.json';

export const PROTECTED_GATE_PREFIXES = ['.github/workflows/', '.github/actions/', 'scripts/e2e/'];

export const PROTECTED_GATE_EXACT = new Set([
  '.trae/hooks.json',
  'AGENTS.md',
  'eslint.config.js',
  'vitest.config.ts',
  'tsconfig.json',
  'tsconfig.sw.json',
  'tsconfig.functions.json',
  PERF_BASELINE_PATH,
  'scripts/detect-changes.mjs',
  'scripts/pr-refresh-policy.mjs',
  'scripts/check-anti-tamper.mjs',
  'scripts/check-agent-guard.mjs',
  'scripts/check-agent-guard.test.mjs',
  'scripts/check-pr-body.mjs',
  'scripts/check-pr-scope.mjs',
  'scripts/local-gateway.mjs',
  'scripts/smoke.mjs',
  'scripts/sync-issue-checklist.mjs',
  'scripts/sync-perf-docs.mjs',
  '.github/trae-hook-guard.json',
]);

const PROTECTED_GATE_REGEXES = [
  /^scripts\/verify-[^/]+\.mjs$/,
  /^scripts\/e2e-[^/]+\.mjs$/,
  /(?:^|\/)AGENTS\.md$/,
];

export const normalizeRepoPath = (rawPath) =>
  String(rawPath ?? '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');

export const isProtectedGatePath = (rawPath) => {
  const path = normalizeRepoPath(rawPath);
  if (!path) return false;
  // 显式列入 PROTECTED_GATE_EXACT 的安全门禁文件（含 check-agent-guard.test.mjs）优先受保护，防止借 *.test.* 豁免形成盲区。
  if (PROTECTED_GATE_EXACT.has(path)) return true;
  // 其余新增或补充单元测试文件（*.test.ts / *.test.mjs 等）一律放行，绝不拦截外部贡献者或 AI 补充测试。
  if (/\.test\.[cm]?[jt]sx?$/i.test(path)) return false;
  if (PROTECTED_GATE_PREFIXES.some((prefix) => path.startsWith(prefix))) return true;
  return PROTECTED_GATE_REGEXES.some((re) => re.test(path));
};

/** 判定 PR 变更是否违反防篡改红线；非 pull_request 事件默认放行。 */
export const evaluateAntiTamper = ({
  changedPaths = [],
  labels = [],
  eventName = 'pull_request',
  author = '',
  headRef = '',
}) => {
  const normalizedPaths = [...new Set(changedPaths.map(normalizeRepoPath).filter(Boolean))].sort();
  const protectedHits = normalizedPaths.filter(isProtectedGatePath);
  if (eventName !== 'pull_request' || protectedHits.length === 0) {
    return { ok: true, bypassed: false, protectedHits };
  }

  const labelSet = new Set(labels.map((item) => String(item).trim().toLowerCase()));
  if (labelSet.has(GATE_OVERRIDE_LABEL)) {
    return { ok: true, bypassed: true, protectedHits };
  }

  const normalizedAuthor = String(author ?? '')
    .trim()
    .toLowerCase();
  const normalizedHeadRef = String(headRef ?? '').trim();
  if (
    normalizedAuthor === PERF_BASELINE_BOT_AUTHOR &&
    normalizedHeadRef === PERF_BASELINE_BOT_BRANCH &&
    protectedHits.every((file) => file === PERF_BASELINE_PATH)
  ) {
    return { ok: true, bypassed: true, bypassReason: 'perf-baseline-bot', protectedHits };
  }

  const fileList = protectedHits.map((file) => `  - ${file}`).join('\n');
  const reason = [
    `[Anti-Tamper Review Required] This PR modifies protected CI/governance files that require maintainer approval (\`${GATE_OVERRIDE_LABEL}\` label):`,
    fileList,
    '',
    'Welcome! External contributors do not have permission to add repository labels themselves — here is what to do:',
    `1. If you intentionally updated CI/gate rules, no extra action is needed: a maintainer will review your changes and add the \`${GATE_OVERRIDE_LABEL}\` label so CI can proceed.`,
    '2. If this is a regular feature, bugfix, lesson, or test PR (ordinary `src/**`, `docs/**`, and `*.test.*` files are never blocked) and a protected file was touched by mistake, please restore it with `git checkout origin/main -- <files>` and fix the underlying code/test directly.',
    '',
    `[防篡改门禁提示] 受保护的 CI/门禁文件需由仓库维护者审阅并添加 \`${GATE_OVERRIDE_LABEL}\` 标签后放行（普通业务代码、文档与 \`*.test.*\` 单测不会被拦截）：`,
    `1. 若你是有意改进 CI/门禁规则的外部贡献者，请等待维护者审阅并代为打上 \`${GATE_OVERRIDE_LABEL}\` 标签即可；`,
    '2. 若你是普通功能/修复 PR（或自动化 Agent）误改了门禁文件，请用 `git checkout origin/main -- <上述文件>` 还原并回到业务代码本身修复问题。',
  ].join('\n');

  return { ok: false, bypassed: false, protectedHits, reason };
};

const parseCliArgs = (argv) => {
  const out = {
    base: '',
    pathsFile: '',
    eventName: process.env.GITHUB_EVENT_NAME ?? 'pull_request',
    labelsJson: process.env.PR_LABELS_JSON ?? '[]',
    author: process.env.PR_AUTHOR ?? '',
    headRef: process.env.PR_HEAD_REF ?? process.env.GITHUB_HEAD_REF ?? '',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--base' && argv[i + 1]) out.base = argv[++i];
    else if (arg === '--paths-file' && argv[i + 1]) out.pathsFile = argv[++i];
    else if (arg === '--event' && argv[i + 1]) out.eventName = argv[++i];
    else if (arg === '--labels-json' && argv[i + 1]) out.labelsJson = argv[++i];
    else if (arg === '--author' && argv[i + 1]) out.author = argv[++i];
    else if (arg === '--head-ref' && argv[i + 1]) out.headRef = argv[++i];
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

/**
 * 收集变更文件路径：优先使用 merge-base 三点 diff（`base...head`），
 * 避免目标分支前进后把他人提交的受保护文件误算到当前 PR；
 * 若无共同祖先或历史过浅导致三点 diff 失败，则回退到两点 diff（`base..head`）。
 */
export const collectChangedPaths = ({ base, pathsFile, head = 'HEAD', cwd } = {}) => {
  if (pathsFile) {
    return readFileSync(pathsFile, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }
  if (!base) {
    throw new Error('check-anti-tamper: 必须提供 --base <sha> 或 --paths-file <file>');
  }
  const execOpts = {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    ...(cwd ? { cwd } : {}),
  };
  let stdout;
  try {
    stdout = execFileSync('git', ['diff', '--name-only', `${base}...${head}`], execOpts);
  } catch {
    stdout = execFileSync('git', ['diff', '--name-only', `${base}..${head}`], execOpts);
  }
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
};

const main = () => {
  const args = parseCliArgs(process.argv.slice(2));
  const changedPaths = collectChangedPaths(args);
  const labels = parseLabels(args.labelsJson);
  const verdict = evaluateAntiTamper({
    changedPaths,
    labels,
    eventName: args.eventName,
    author: args.author,
    headRef: args.headRef,
  });

  if (!verdict.ok) {
    console.error(verdict.reason);
    process.exit(1);
  }

  if (verdict.bypassed) {
    if (verdict.bypassReason === 'perf-baseline-bot') {
      console.log(
        `Anti-Tamper Gate: 已豁免 ${PERF_BASELINE_BOT_AUTHOR} 在 \`${PERF_BASELINE_BOT_BRANCH}\` 分支自动更新 \`${PERF_BASELINE_PATH}\`。`,
      );
      return;
    }
    console.log(
      `Anti-Tamper Gate: 已检测到授权标签 \`${GATE_OVERRIDE_LABEL}\`，放行门禁文件变更（${verdict.protectedHits.length} 项）。`,
    );
    return;
  }

  console.log(
    `Anti-Tamper Gate: 通过（共检查 ${changedPaths.length} 个变更文件，未触碰受保护门禁）。`,
  );
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
