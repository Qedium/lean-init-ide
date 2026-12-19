#!/usr/bin/env node
/**
 * CI 门禁分级刷新与新鲜度单源策略（Domino v2）：
 * - 被 `.github/workflows/ci-refresh-open-prs.yml` 与 `.github/workflows/pr-governance.yml` 共用，
 *   确保“推送时决定刷新谁”与“PR 内检查谁过期”使用完全一致的判定矩阵；
 * - Domino v2 确定性并发调度：
 *   1. 基于 `.github/ci-routes.json` 的显式 root / leaf 车道分级（缺失或无效时 fail-closed 到 root；
 *      `.github/**` 与 `ci-routes.json` 始终为 root）；
 *   2. Fast-first 排序：`(tierRank, prNumber)`，`docs_only (0) < leaf (1) < root (2)`；
 *   3. Root 在途保护：若最新 main 上已有非 BEHIND 的健康 root PR 正在运行 CI，则暂停刷新其余 BEHIND PR；
 *   4. 队头故障自动故障转移（Failover）：失败/冲突/草稿/阻塞的队头 PR 不阻塞后续健康 PR 推进；
 *   5. 正交 Leaf 确定性合批：无 root 在途且队头为 docs_only/leaf 时，贪心选取最多 `maxLeafBatch`（默认 3）
 *      个文件集合两两不相交且非全局车道两两不相交的 PR；root 严格强制 `batchSize = 1`；
 *   6. 双向白名单对齐：`chore/sync-cross-repo-pins` -> `main` 豁免 `review:deep` 与 `impact:tcb`。
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { classifyFiles } from './detect-changes.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_CI_ROUTES_PATH = resolve(REPO_ROOT, '.github/ci-routes.json');
export const DEFAULT_MAX_LEAF_BATCH = 3;

export const CROSS_REPO_PIN_SYNC_BRANCH = 'chore/sync-cross-repo-pins';
export const CROSS_REPO_PIN_SYNC_BASE = 'main';
export const CROSS_REPO_PIN_SYNC_EXEMPT_LABELS = Object.freeze(['review:deep', 'impact:tcb']);

export const TIER_RANK = Object.freeze({
  docs_only: 0,
  leaf: 1,
  root: 2,
});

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

const ACTIVE_CHECK_STATUSES = new Set(['IN_PROGRESS', 'QUEUED', 'PENDING', 'WAITING', 'REQUESTED']);
const ACTIVE_CHECK_STATES = new Set(['PENDING', 'EXPECTED']);
const FAILED_CHECK_CONCLUSIONS = new Set([
  'FAILURE',
  'TIMED_OUT',
  'CANCELLED',
  'ACTION_REQUIRED',
  'STARTUP_FAILURE',
]);
const FAILED_CHECK_STATES = new Set(['FAILURE', 'ERROR']);

const normalizeRepoPath = (rawPath) =>
  String(rawPath ?? '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');

/** 将简化 glob（支持 `**`、`*`、`?`）编译为 Anchored RegExp。 */
export const globToRegExp = (pattern) => {
  const normalized = normalizeRepoPath(pattern);
  let regex = '^';
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch === '*') {
      if (normalized[i + 1] === '*') {
        if (normalized[i + 2] === '/') {
          regex += '(?:.*/)?';
          i += 2;
        } else {
          regex += '.*';
          i += 1;
        }
      } else {
        regex += '[^/]*';
      }
    } else if (ch === '?') {
      regex += '[^/]';
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      regex += `\\${ch}`;
    } else {
      regex += ch;
    }
  }
  regex += '$';
  return new RegExp(regex);
};

/** 校验并规范化 `.github/ci-routes.json`；任何缺失或非法结构都返回 null（fail-closed）。 */
export const validateCiRoutes = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const lanes = raw.lanes;
  if (!lanes || typeof lanes !== 'object' || Array.isArray(lanes)) return null;

  const entries = Object.entries(lanes);
  if (entries.length === 0) return null;

  const compiled = {};
  for (const [laneId, cfg] of entries) {
    if (!laneId || !cfg || typeof cfg !== 'object') return null;
    if (cfg.tier !== 'root' && cfg.tier !== 'leaf') return null;
    const rawPatterns = Array.isArray(cfg.paths) ? cfg.paths : cfg.patterns;
    if (!Array.isArray(rawPatterns) || rawPatterns.length === 0) return null;
    const patterns = rawPatterns.map((p) => String(p ?? '').trim()).filter(Boolean);
    if (patterns.length === 0) return null;
    compiled[laneId] = {
      tier: cfg.tier,
      paths: patterns,
      patterns,
      matchers: patterns.map(globToRegExp),
    };
  }

  const maxLeafBatchRaw = Number(raw.defaults?.maxLeafBatch);
  const maxLeafBatch =
    Number.isInteger(maxLeafBatchRaw) && maxLeafBatchRaw >= 1
      ? maxLeafBatchRaw
      : DEFAULT_MAX_LEAF_BATCH;

  return {
    version: raw.version ?? 2,
    maxLeafBatch,
    lanes: compiled,
  };
};

/** 读取并解析 `.github/ci-routes.json`；缺失或解析失败时返回 null（调用方 fail-closed 到 root）。 */
export const loadCiRoutes = (routesPath = DEFAULT_CI_ROUTES_PATH) => {
  try {
    const content = readFileSync(routesPath, 'utf8');
    const parsed = JSON.parse(content);
    return validateCiRoutes(parsed);
  } catch {
    return null;
  }
};

const isAlwaysRootPath = (file) =>
  file.startsWith('.github/') || file === 'ci-routes.json' || file.endsWith('/ci-routes.json');

/**
 * 基于 `.github/ci-routes.json` 判定 PR 文件的 Domino v2 层级与命中车道。
 * - routes 缺失/非法、文件列表为空或存在未匹配车道的文件时，fail-closed 到 `root`；
 * - `.github/**` 与 `ci-routes.json` 始终判定为 `root` 且 `isGlobal: true`。
 */
export const classifyPrTier = (prFiles, routes = null) => {
  const cleanFiles = [...new Set((prFiles ?? []).map(normalizeRepoPath).filter(Boolean))];
  const compiledRoutes = routes?.lanes ? (validateCiRoutes(routes) ?? routes) : null;

  if (!compiledRoutes || !compiledRoutes.lanes || cleanFiles.length === 0) {
    return {
      tier: 'root',
      tierRank: TIER_RANK.root,
      lanes: [],
      isGlobal: true,
      unmatchedFiles: cleanFiles,
      reason: !compiledRoutes ? 'routes-missing-or-invalid' : 'empty-file-list',
    };
  }

  const laneEntries = Object.entries(compiledRoutes.lanes);
  const matchedLanes = new Set();
  const unmatchedFiles = [];
  let hasRoot = false;
  let hasAlwaysRoot = false;
  let onlyDocs = true;

  for (const file of cleanFiles) {
    if (isAlwaysRootPath(file)) {
      hasRoot = true;
      hasAlwaysRoot = true;
      onlyDocs = false;
    }

    let fileMatched = false;
    for (const [laneId, cfg] of laneEntries) {
      const matchers = cfg.matchers ?? (cfg.patterns ?? []).map(globToRegExp);
      if (matchers.some((re) => re.test(file))) {
        fileMatched = true;
        matchedLanes.add(laneId);
        if (cfg.tier === 'root') hasRoot = true;
        if (laneId !== 'docs') onlyDocs = false;
      }
    }

    if (!fileMatched) {
      unmatchedFiles.push(file);
      hasRoot = true;
      onlyDocs = false;
    }
  }

  const sortedLanes = [...matchedLanes].sort();
  if (hasRoot) {
    return {
      tier: 'root',
      tierRank: TIER_RANK.root,
      lanes: sortedLanes,
      isGlobal: hasAlwaysRoot || unmatchedFiles.length > 0 || true,
      unmatchedFiles,
      reason: hasAlwaysRoot
        ? 'always-root-path'
        : unmatchedFiles.length > 0
          ? 'unmatched-file-fail-closed'
          : 'root-lane',
    };
  }

  if (onlyDocs && sortedLanes.length === 1 && sortedLanes[0] === 'docs') {
    return {
      tier: 'docs_only',
      tierRank: TIER_RANK.docs_only,
      lanes: sortedLanes,
      isGlobal: false,
      unmatchedFiles: [],
      reason: 'docs-only',
    };
  }

  return {
    tier: 'leaf',
    tierRank: TIER_RANK.leaf,
    lanes: sortedLanes,
    isGlobal: false,
    unmatchedFiles: [],
    reason: 'leaf-lane',
  };
};

/** 判定 `statusCheckRollup` 中是否存在失败/超时/取消等异常检查项。 */
export const isCheckRollupFailed = (statusCheckRollup = []) => {
  if (!Array.isArray(statusCheckRollup)) return false;
  return statusCheckRollup.some((item) => {
    if (!item || typeof item !== 'object') return false;
    const conclusion = String(item.conclusion ?? '').toUpperCase();
    const state = String(item.state ?? '').toUpperCase();
    return FAILED_CHECK_CONCLUSIONS.has(conclusion) || FAILED_CHECK_STATES.has(state);
  });
};

/** 判定 `statusCheckRollup` 中是否存在活跃运行/排队中的检查项（且无失败）。 */
export const isCheckRollupActive = (statusCheckRollup = []) => {
  if (!Array.isArray(statusCheckRollup)) return false;
  if (isCheckRollupFailed(statusCheckRollup)) return false;
  return statusCheckRollup.some((item) => {
    if (!item || typeof item !== 'object') return false;
    const status = String(item.status ?? '').toUpperCase();
    const state = String(item.state ?? '').toUpperCase();
    return ACTIVE_CHECK_STATUSES.has(status) || ACTIVE_CHECK_STATES.has(state);
  });
};

/**
 * 双向白名单对齐：`chore/sync-cross-repo-pins` 针对 `main` 的 PR 豁免 `review:deep` 与 `impact:tcb`。
 */
export const isCrossRepoPinSyncExempt = ({ headRef = '', baseRef = 'main' } = {}) =>
  String(headRef).trim() === CROSS_REPO_PIN_SYNC_BRANCH &&
  String(baseRef).trim() === CROSS_REPO_PIN_SYNC_BASE;

/** 返回指定 PR 免除的治理标签列表。 */
export const exemptLabelsForPr = ({ headRef = '', baseRef = 'main' } = {}) =>
  isCrossRepoPinSyncExempt({ headRef, baseRef }) ? [...CROSS_REPO_PIN_SYNC_EXEMPT_LABELS] : [];

/** 返回某个 main 变更文件路径影响的 PR 门禁作用域；返回 null 表示不属于 PR 级门禁。 */
export const scopeForGateFile = (file) => {
  if (!file) return null;
  if (
    file === '.github/workflows/ci.yml' ||
    file === '.github/workflows/codeql.yml' ||
    file === '.github/ci-routes.json' ||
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

const getHealthReason = (pr, ciFailed) => {
  if (pr.isCrossRepository) return 'cross-repo';
  if (pr.isDraft) return 'draft';
  if (pr.mergeable === 'CONFLICTING') return 'conflicting';
  if (String(pr.mergeStateStatus ?? '').toUpperCase() === 'BLOCKED') return 'blocked';
  if (ciFailed) return 'ci-failed';
  return null;
};

const setsIntersect = (a, b) => {
  for (const item of a) {
    if (b.has(item)) return true;
  }
  return false;
};

/**
 * Domino v2 确定性并发调度器：
 * 输入所有同仓 open PR（含 `files`、`statusCheckRollup`、`isBehind` 等），
 * 输出本轮需要刷新的 PR 批次 `selected` 及被跳过/阻塞明细。
 */
export const selectRefreshBatch = ({
  prs = [],
  routes = null,
  maxLeafBatch = DEFAULT_MAX_LEAF_BATCH,
  gateFiles = null,
} = {}) => {
  const effectiveMaxLeafBatch =
    Number.isInteger(maxLeafBatch) && maxLeafBatch >= 1
      ? maxLeafBatch
      : (routes?.maxLeafBatch ?? DEFAULT_MAX_LEAF_BATCH);
  const hasGateFilter = Array.isArray(gateFiles) && gateFiles.length > 0;
  const gate = hasGateFilter ? classifyGateFiles(gateFiles) : null;

  const enriched = prs.map((pr) => {
    const rawFiles = Array.isArray(pr.files)
      ? pr.files.map((f) => (typeof f === 'string' ? f : f?.path)).filter(Boolean)
      : [];
    const normalizedFiles = [...new Set(rawFiles.map(normalizeRepoPath).filter(Boolean))].sort();
    const tierInfo = classifyPrTier(normalizedFiles, routes);
    const prMeta = classifyPrForRefresh(normalizedFiles);
    const rollup = pr.statusCheckRollup ?? [];
    const ciFailed = isCheckRollupFailed(rollup);
    const ciActive = isCheckRollupActive(rollup);
    const isBehind =
      typeof pr.isBehind === 'boolean'
        ? pr.isBehind
        : String(pr.mergeStateStatus ?? '').toUpperCase() === 'BEHIND';
    const healthFailure = getHealthReason(pr, ciFailed);
    const exemptLabels = exemptLabelsForPr({
      headRef: pr.headRefName ?? pr.headRef ?? '',
      baseRef: pr.baseRefName ?? pr.baseRef ?? 'main',
    });

    return {
      number: Number(pr.number),
      headRefName: pr.headRefName ?? pr.headRef ?? '',
      headRefOid: pr.headRefOid ?? pr.headOid ?? '',
      baseRefName: pr.baseRefName ?? pr.baseRef ?? 'main',
      isBehind,
      isCrossRepository: Boolean(pr.isCrossRepository),
      isDraft: Boolean(pr.isDraft),
      mergeable: pr.mergeable || 'UNKNOWN',
      mergeStateStatus: pr.mergeStateStatus || 'UNKNOWN',
      files: normalizedFiles,
      fileSet: new Set(normalizedFiles),
      category: prMeta.category,
      prScopes: prMeta.scopes,
      tier: tierInfo.tier,
      tierRank: tierInfo.tierRank,
      lanes: tierInfo.lanes,
      laneSet: new Set(tierInfo.lanes),
      isGlobal: tierInfo.isGlobal,
      ciFailed,
      ciActive,
      healthFailure,
      exemptLabels,
    };
  });

  // 1. Root 在途保护：任一非 BEHIND 的健康 root PR 正在运行 CI，则暂停刷新其余 BEHIND PR。
  const blockingRootPrs = enriched.filter(
    (pr) => !pr.isBehind && pr.tier === 'root' && pr.ciActive && pr.healthFailure === null,
  );
  if (blockingRootPrs.length > 0) {
    return {
      paused: true,
      reason: 'root-in-flight',
      maxLeafBatch: effectiveMaxLeafBatch,
      blockingPrs: blockingRootPrs.map((pr) => ({
        number: pr.number,
        headRefName: pr.headRefName,
        tier: pr.tier,
        lanes: pr.lanes,
      })),
      selected: [],
      skipped: enriched
        .filter((pr) => pr.isBehind)
        .map((pr) => ({
          number: pr.number,
          headRefName: pr.headRefName,
          tier: pr.tier,
          reason: 'root-in-flight',
        })),
    };
  }

  // 2. 筛选并按 (tierRank, prNumber) Fast-first 排序。
  const behindPrs = enriched
    .filter((pr) => pr.isBehind)
    .sort((a, b) => a.tierRank - b.tierRank || a.number - b.number);

  const skipped = [];
  const healthyCandidates = [];

  for (const pr of behindPrs) {
    if (pr.healthFailure) {
      skipped.push({
        number: pr.number,
        headRefName: pr.headRefName,
        tier: pr.tier,
        reason: pr.healthFailure,
      });
      continue;
    }

    if (hasGateFilter) {
      const verdict = evaluatePrRefresh({
        gateFiles,
        prFiles: pr.files,
        isDraft: pr.isDraft,
        isCrossRepository: pr.isCrossRepository,
        mergeable: pr.mergeable,
      });
      if (!verdict.shouldRefresh && gate.scopes.length > 0) {
        skipped.push({
          number: pr.number,
          headRefName: pr.headRefName,
          tier: pr.tier,
          reason: verdict.reason,
        });
        continue;
      }
    }

    healthyCandidates.push(pr);
  }

  if (healthyCandidates.length === 0) {
    return {
      paused: false,
      reason: 'no-healthy-candidates',
      maxLeafBatch: effectiveMaxLeafBatch,
      blockingPrs: [],
      selected: [],
      skipped,
    };
  }

  // 3. 队头是 root 时严格单跑 batchSize = 1；docs_only / leaf 时正交贪心合批。
  const head = healthyCandidates[0];
  const formatSelected = (pr) => ({
    number: pr.number,
    headRefName: pr.headRefName,
    headRefOid: pr.headRefOid,
    tier: pr.tier,
    tierRank: pr.tierRank,
    category: pr.category,
    lanes: pr.lanes,
    exemptLabels: pr.exemptLabels,
    filesCount: pr.files.length,
  });

  if (head.tier === 'root') {
    for (const pr of healthyCandidates.slice(1)) {
      skipped.push({
        number: pr.number,
        headRefName: pr.headRefName,
        tier: pr.tier,
        reason: 'root-serial-head',
      });
    }
    return {
      paused: false,
      reason: 'root-single',
      maxLeafBatch: effectiveMaxLeafBatch,
      blockingPrs: [],
      selected: [formatSelected(head)],
      skipped,
    };
  }

  const selected = [head];
  const usedFiles = new Set(head.fileSet);
  const usedLanes = new Set(head.laneSet);

  for (const pr of healthyCandidates.slice(1)) {
    if (selected.length >= effectiveMaxLeafBatch) {
      skipped.push({
        number: pr.number,
        headRefName: pr.headRefName,
        tier: pr.tier,
        reason: 'batch-limit',
      });
      continue;
    }
    if (pr.tier === 'root' || pr.isGlobal || pr.laneSet.size === 0) {
      skipped.push({
        number: pr.number,
        headRefName: pr.headRefName,
        tier: pr.tier,
        reason: 'non-leaf-or-global',
      });
      continue;
    }
    if (setsIntersect(pr.fileSet, usedFiles)) {
      skipped.push({
        number: pr.number,
        headRefName: pr.headRefName,
        tier: pr.tier,
        reason: 'overlapping-files',
      });
      continue;
    }
    if (setsIntersect(pr.laneSet, usedLanes)) {
      skipped.push({
        number: pr.number,
        headRefName: pr.headRefName,
        tier: pr.tier,
        reason: 'overlapping-lanes',
      });
      continue;
    }

    selected.push(pr);
    for (const f of pr.fileSet) usedFiles.add(f);
    for (const lane of pr.laneSet) usedLanes.add(lane);
  }

  return {
    paused: false,
    reason: selected.length > 1 ? 'leaf-orthogonal-batch' : 'leaf-single',
    maxLeafBatch: effectiveMaxLeafBatch,
    blockingPrs: [],
    selected: selected.map(formatSelected),
    skipped,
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

const runSelectBatch = (flags) => {
  const inputPath = flags.get('--input') || '';
  const routesPath = flags.get('--routes') || DEFAULT_CI_ROUTES_PATH;
  const maxLeafBatchFlag = Number(flags.get('--max-leaf-batch'));
  const gateBase = flags.get('--gate-base') || '';
  const gateHead = flags.get('--gate-head') || '';

  const rawInput = inputPath ? readFileSync(inputPath, 'utf8') : readFileSync(0, 'utf8');
  const prs = JSON.parse(rawInput || '[]');
  const routes = loadCiRoutes(routesPath);
  const maxLeafBatch =
    Number.isInteger(maxLeafBatchFlag) && maxLeafBatchFlag >= 1
      ? maxLeafBatchFlag
      : (routes?.maxLeafBatch ?? DEFAULT_MAX_LEAF_BATCH);

  let gateFiles = null;
  if (gateBase && gateHead && !ZERO_SHA.test(gateBase)) {
    try {
      gateFiles = gitLines(['diff', '--name-only', `${gateBase}..${gateHead}`]);
    } catch {
      gateFiles = null;
    }
  }

  const result = selectRefreshBatch({ prs, routes, maxLeafBatch, gateFiles });
  console.log(JSON.stringify(result));
};

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const flags = parseFlags(process.argv.slice(2));
  if (flags.has('--check-freshness')) {
    runCheckFreshness(flags);
  } else if (flags.has('--should-refresh')) {
    runShouldRefresh(flags);
  } else if (flags.has('--select-batch')) {
    runSelectBatch(flags);
  } else {
    console.error(
      'Usage: pr-refresh-policy.mjs --check-freshness | --should-refresh | --select-batch',
    );
    process.exit(2);
  }
}
