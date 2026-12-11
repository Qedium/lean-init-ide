#!/usr/bin/env node
/**
 * CI 门禁分级刷新与新鲜度单源策略：
 * - 被 `.github/workflows/ci-refresh-open-prs.yml` 与 `.github/workflows/ci.yml` 共用，
 *   确保“推送时决定刷新谁”与“PR 内检查谁过期”使用完全一致的判定矩阵；
 * - 只有当 main 上改动了 PR 实际会触发的 CI/CD 门禁，且在途 PR 属于受影响的分类、非草稿且无合并冲突时，
 *   才由 CI_BOT_TOKEN 自动合入同步（无关 PR 与非 PR 工作流如 deploy/smoke/perf 一律跳过）。
 */
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { classifyFiles } from './detect-changes.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const GATE_SCOPE_ORDER = [
  'all',
  'docs',
  'code',
  'curriculum',
  'e2eUi',
  'e2eSmoke',
  'e2eLessons',
];

const ZERO_SHA = /^0+$/;

/** 返回某个 main 变更文件路径影响的 PR 门禁作用域；返回 null 表示不属于 PR 级门禁。 */
export const scopeForGateFile = (file) => {
  if (!file) return null;
  if (
    file === '.github/workflows/ci.yml' ||
    file === '.github/workflows/codeql.yml' ||
    file.startsWith('.github/actions/') ||
    file === 'scripts/detect-changes.mjs' ||
    file === 'scripts/pr-refresh-policy.mjs'
  ) {
    return 'all';
  }
  if (file === 'scripts/verify-docs.mjs') return 'docs';
  if (
    file === 'eslint.config.js' ||
    file === 'vitest.config.ts' ||
    file === 'scripts/verify-build.mjs' ||
    file === 'scripts/verify-manifest.mjs' ||
    file === 'scripts/patch-lsp.mjs' ||
    file.startsWith('scripts/patch-lsp/') ||
    file === 'scripts/generate-lsp-patch.mjs' ||
    file === 'src/architecture-invariants.test.ts'
  ) {
    return 'code';
  }
  if (file === 'src/curriculum-invariants.test.ts') return 'curriculum';
  if (file === 'scripts/e2e-ui.mjs') return 'e2eUi';
  if (file === 'scripts/e2e-lean.mjs' || file.startsWith('scripts/e2e/')) return 'e2eSmoke';
  if (file === 'scripts/e2e-lessons.mjs') return 'e2eLessons';
  return null;
};

/** 归纳本次 main 提交中真正影响 PR 门禁的文件与作用域集合。 */
export const classifyGateFiles = (files) => {
  const scopes = new Set();
  const gateFiles = [];
  for (const file of new Set((files ?? []).filter(Boolean))) {
    const scope = scopeForGateFile(file);
    if (!scope) continue;
    scopes.add(scope);
    gateFiles.push(file);
  }
  return {
    scopes: GATE_SCOPE_ORDER.filter((s) => scopes.has(s)),
    gateFiles,
  };
};

const isDocRelatedFile = (file) =>
  file.startsWith('docs/') ||
  /(?:^|\/)(?:README(?:\.zh-CN)?|AGENTS)\.md$/i.test(file) ||
  file.startsWith('.github/workflows/') ||
  file.startsWith('scripts/') ||
  file.startsWith('config/');

/** 按 PR 修改的文件分类，并计算该 PR 订阅了哪些门禁作用域。 */
export const classifyPrForRefresh = (prFiles) => {
  const cleanFiles = [...new Set((prFiles ?? []).filter(Boolean))];
  const c = classifyFiles(cleanFiles);

  let category = 'static-only';
  if (c.docsOnly) category = 'docs-only';
  else if (c.workflowsOnly) category = 'workflows-only';
  else if (c.fullLessons) category = 'runtime-full';
  else if (c.content) category = 'content';
  else if (c.smoke) category = 'runtime-smoke';
  else if (c.ui) category = 'ui-app';

  const scopes = new Set(['all']);
  if (c.docsOnly || c.workflowsOnly || cleanFiles.some(isDocRelatedFile)) scopes.add('docs');
  if (c.static) scopes.add('code');
  if (cleanFiles.some((f) => f.startsWith('src/i18n/') || f === 'src/challenges/challenges.ts')) {
    scopes.add('curriculum');
  }
  if (c.ui) scopes.add('e2eUi');
  if (c.smoke) scopes.add('e2eSmoke');
  if (c.content || c.fullLessons) scopes.add('e2eLessons');

  return {
    category,
    scopes: GATE_SCOPE_ORDER.filter((s) => scopes.has(s)),
  };
};

/**
 * 综合 PR 状态（跨仓 / 草稿 / 冲突）与门禁作用域交集，判定是否需要同步并重跑。
 */
export const evaluatePrRefresh = ({
  gateFiles,
  prFiles,
  isDraft = false,
  isCrossRepository = false,
  mergeable = 'MERGEABLE',
}) => {
  const pr = classifyPrForRefresh(prFiles);
  const gate = classifyGateFiles(gateFiles);

  if (isCrossRepository) {
    return {
      shouldRefresh: false,
      reason: 'cross-repo',
      category: pr.category,
      matchedScopes: [],
      gateScopes: gate.scopes,
      matchedGateFiles: [],
    };
  }
  if (isDraft) {
    return {
      shouldRefresh: false,
      reason: 'draft',
      category: pr.category,
      matchedScopes: [],
      gateScopes: gate.scopes,
      matchedGateFiles: [],
    };
  }
  if (mergeable === 'CONFLICTING') {
    return {
      shouldRefresh: false,
      reason: 'conflicting',
      category: pr.category,
      matchedScopes: [],
      gateScopes: gate.scopes,
      matchedGateFiles: [],
    };
  }
  if (gate.scopes.length === 0) {
    return {
      shouldRefresh: false,
      reason: 'no-pr-gate-change',
      category: pr.category,
      matchedScopes: [],
      gateScopes: [],
      matchedGateFiles: [],
    };
  }

  const prScopeSet = new Set(pr.scopes);
  const matchedScopes = gate.scopes.filter((s) => prScopeSet.has(s));
  const matchedGateFiles = gate.gateFiles.filter((f) => {
    const scope = scopeForGateFile(f);
    return scope !== null && prScopeSet.has(scope);
  });

  if (matchedScopes.length === 0) {
    return {
      shouldRefresh: false,
      reason: 'category-unaffected',
      category: pr.category,
      matchedScopes: [],
      gateScopes: gate.scopes,
      matchedGateFiles: [],
    };
  }

  return {
    shouldRefresh: true,
    reason: 'gate-upgrade-matches-pr',
    category: pr.category,
    matchedScopes,
    gateScopes: gate.scopes,
    matchedGateFiles,
  };
};

const git = (args) =>
  execFileSync('git', args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

const gitLines = (args) => {
  const out = git(args);
  return out ? out.split(/\r?\n/).filter(Boolean) : [];
};

const parseFlags = (argv) => {
  const flags = new Map();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      flags.set(arg, next);
      i += 1;
    } else {
      flags.set(arg, 'true');
    }
  }
  return flags;
};

const runCheckFreshness = (flags) => {
  const head = flags.get('--head') || 'HEAD';
  const base = flags.get('--base') || 'origin/main';
  const mergeBase = git(['merge-base', base, head]);
  const mainChanged = gitLines(['diff', '--name-only', `${mergeBase}..${base}`]);
  const prFiles = gitLines(['diff', '--name-only', `${mergeBase}..${head}`]);

  const verdict = evaluatePrRefresh({ gateFiles: mainChanged, prFiles });
  if (verdict.shouldRefresh) {
    console.error(
      `::error::${base} 上升级了影响本 PR（分类: ${verdict.category}）的 CI/CD 门禁（${verdict.matchedScopes.join(', ')}：${verdict.matchedGateFiles.join(', ')}），请先合并或 rebase ${base}。`,
    );
    process.exit(1);
  }
  console.log(
    `门禁新鲜度通过（PR 分类: ${verdict.category}；未包含 ${verdict.gateScopes.join(', ') || 'none'} 中与之交叉的门禁变更）。`,
  );
};

const runShouldRefresh = (flags) => {
  const gateBase = flags.get('--gate-base') || '';
  const gateHead = flags.get('--gate-head') || 'HEAD';
  const prHead = flags.get('--pr-head') || 'HEAD';
  const baseRef = flags.get('--base-ref') || 'origin/main';
  const isDraft = flags.get('--draft') === 'true';
  const mergeable = flags.get('--mergeable') || 'MERGEABLE';

  const gateFiles =
    gateBase && !ZERO_SHA.test(gateBase)
      ? gitLines(['diff', '--name-only', `${gateBase}..${gateHead}`])
      : gitLines(['show', '--pretty=', '--name-only', gateHead]);

  let prFiles;
  try {
    const prMergeBase = git(['merge-base', baseRef, prHead]);
    prFiles = gitLines(['diff', '--name-only', `${prMergeBase}..${prHead}`]);
  } catch {
    // 找不到共同祖先（如孤立历史）时，按空数组处理以免漏刷。
    prFiles = [];
  }

  const verdict = evaluatePrRefresh({
    gateFiles,
    prFiles,
    isDraft,
    isCrossRepository: false,
    mergeable,
  });
  console.log(JSON.stringify(verdict));
};

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const flags = parseFlags(process.argv.slice(2));
  if (flags.has('--check-freshness')) {
    runCheckFreshness(flags);
  } else if (flags.has('--should-refresh')) {
    runShouldRefresh(flags);
  } else {
    console.error('Usage: pr-refresh-policy.mjs --check-freshness | --should-refresh');
    process.exit(2);
  }
}
