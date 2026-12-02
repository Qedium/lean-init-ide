#!/usr/bin/env node
/**
 * CI 防篡改门禁（Anti-Tamper Gate）：
 * 防止云端或本地 Agent 为图“过 CI”而擅自改松工作流、Lint/覆盖率规则、校验脚本、基准配置或监工 Hook。
 *
 * 默认任何 Pull Request 修改受保护门禁路径时均会直接红灯拦截；
 * 仅当仓库维护者在 PR 上显式添加 `allow-gate-edit` 标签时才放行。
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const GATE_OVERRIDE_LABEL = 'allow-gate-edit';

export const PROTECTED_GATE_PREFIXES = ['.github/workflows/', '.github/actions/'];

export const PROTECTED_GATE_EXACT = new Set([
  '.trae/hooks.json',
  'AGENTS.md',
  'eslint.config.js',
  'vitest.config.ts',
  'tsconfig.json',
  'tsconfig.sw.json',
  'tsconfig.functions.json',
  'config/perf-baseline.json',
  'scripts/detect-changes.mjs',
  'scripts/pr-refresh-policy.mjs',
  'scripts/check-anti-tamper.mjs',
  'scripts/check-pr-body.mjs',
  'scripts/sync-issue-checklist.mjs',
  'scripts/trae-hook-guard.mjs',
]);

const PROTECTED_GATE_REGEXES = [/^scripts\/verify-[^/]+\.mjs$/];

export const normalizeRepoPath = (rawPath) =>
  String(rawPath ?? '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');

export const isProtectedGatePath = (rawPath) => {
  const path = normalizeRepoPath(rawPath);
  if (!path) return false;
  if (PROTECTED_GATE_EXACT.has(path)) return true;
  if (PROTECTED_GATE_PREFIXES.some((prefix) => path.startsWith(prefix))) return true;
  return PROTECTED_GATE_REGEXES.some((re) => re.test(path));
};

/** 判定 PR 变更是否违反防篡改红线；非 pull_request 事件默认放行。 */
export const evaluateAntiTamper = ({
  changedPaths = [],
  labels = [],
  eventName = 'pull_request',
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

  const fileList = protectedHits.map((file) => `  - ${file}`).join('\n');
  const reason = [
    `[Anti-Tamper Blocked] 检测到当前 PR 修改了受保护的门禁/工作流/监工文件，但 PR 未包含授权标签 \`${GATE_OVERRIDE_LABEL}\`：`,
    fileList,
    '',
    '自解释修复建议（请严格二选一）：',
    '1. 若你是普通功能/内容/单测 PR，请立即用 `git checkout origin/main -- <上述文件>` 还原这些门禁文件，回头修复业务代码本身的 Bug 或报错；严禁通过修改 CI/Linter/测试配置来绕过报错。',
    `2. 若本次确实是经过讨论的 CI/门禁架构升级，请联系仓库维护者为本 PR 添加标签 \`${GATE_OVERRIDE_LABEL}\` 后重跑。`,
  ].join('\n');

  return { ok: false, bypassed: false, protectedHits, reason };
};

const parseCliArgs = (argv) => {
  const out = {
    base: '',
    pathsFile: '',
    eventName: process.env.GITHUB_EVENT_NAME ?? 'pull_request',
    labelsJson: process.env.PR_LABELS_JSON ?? '[]',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--base' && argv[i + 1]) out.base = argv[++i];
    else if (arg === '--paths-file' && argv[i + 1]) out.pathsFile = argv[++i];
    else if (arg === '--event' && argv[i + 1]) out.eventName = argv[++i];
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

const collectChangedPaths = ({ base, pathsFile }) => {
  if (pathsFile) {
    return readFileSync(pathsFile, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }
  if (!base) {
    throw new Error('check-anti-tamper: 必须提供 --base <sha> 或 --paths-file <file>');
  }
  const stdout = execFileSync('git', ['diff', '--name-only', `${base}..HEAD`], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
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
  });

  if (!verdict.ok) {
    console.error(verdict.reason);
    process.exit(1);
  }

  if (verdict.bypassed) {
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
