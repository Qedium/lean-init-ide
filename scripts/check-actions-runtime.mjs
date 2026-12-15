#!/usr/bin/env node
/**
 * GitHub Actions 运行时、供应链卫生与版本锁定门禁：
 * 1. 所有外部 `uses:` 必须锁定到 40 位完整 commit SHA（拒绝 `@v4`、`@main` 等可变引用）；
 * 2. 拒绝已废弃 Node.js 20 时代的官方 `actions/*` 主版本（通过行尾版本注释 `# vN` 校验）；
 * 3. 工作流供应链卫生：剥离注释后校验顶层 `permissions:`、`runs-on:` 工作流的 `timeout-minutes:`、
 *    禁止 `pull_request_target`、以及每个 `actions/checkout@` step 必须显式 `persist-credentials: false`；
 * 4. 上游 Tag 反查：联网通过 `git ls-remote --tags` 核验 SHA 与行尾 `# v...` 注释版本一致
 *    （离线自动降级为 warning，可用 `SKIP_PIN_CHECK=1` 关闭）。
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SHA40_RE = /^[0-9a-f]{40}$/i;
const USES_RE = /^\s*(?:-\s*)?uses:\s*['"]?([^\s'"#]+)['"]?(?:\s*#\s*(.*))?$/;
const TAG_COMMENT_RE = /^(v[0-9][0-9A-Za-z.\-_]*)\b/;
const TOP_LEVEL_PERMISSIONS_RE = /^permissions:[ \t]*(?:\S|$)/m;
const RUNS_ON_RE = /^[ \t]*runs-on:[ \t]*\S/m;
const TIMEOUT_MINUTES_RE = /^[ \t]*timeout-minutes:[ \t]*\d+/m;
const PULL_REQUEST_TARGET_RE = /(?:^|\n)[ \t]*(?:-[ \t]*)?pull_request_target[ \t]*(?::|$)/;
const CHECKOUT_ACTION_RE = /(?:^|\/)checkout@/;
const PERSIST_CRED_FALSE_RE = /persist-credentials:[ \t]*false/;

/** 官方 actions/* 要求达到原生 Node 24 支持的最低主版本号 */
export const MIN_NODE24_MAJOR = Object.freeze({
  'actions/checkout': 6,
  'actions/setup-node': 6,
  'actions/cache': 5,
  'actions/upload-artifact': 6,
  'actions/download-artifact': 7,
  'actions/github-script': 8,
  'actions/setup-python': 6,
});

function collectYamlFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectYamlFiles(full, out);
    } else if (/\.ya?ml$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function stripYamlComments(content) {
  return content.replace(/^[ \t]*#.*/gm, '');
}

function extractStepBlock(lines, startIndex) {
  const keyCol = lines[startIndex].indexOf('uses:');
  const block = [];
  for (let j = startIndex + 1; j < lines.length; j += 1) {
    const line = lines[j];
    if (!line.trim()) continue;
    const indent = line.search(/\S/);
    if (indent < keyCol) break;
    block.push(line);
  }
  return block.join('\n');
}

function majorOf(tag) {
  return (tag.match(/^v\d+/i) || [tag])[0].toLowerCase();
}

export function fetchUpstreamTags(repo) {
  try {
    const out = execFileSync('git', ['ls-remote', '--tags', `https://github.com/${repo}`], {
      encoding: 'utf8',
      timeout: 30000,
      env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const byTag = new Map();
    const tagOfSha = new Map();
    for (const line of out.split('\n')) {
      const [sha, refName] = line.split('\t');
      if (!sha || !refName || !SHA40_RE.test(sha)) continue;
      const m = refName.match(/^refs\/tags\/(.+?)(\^\{\})?$/);
      if (!m) continue;
      const tag = m[1];
      if (m[2] || !byTag.has(tag)) {
        byTag.set(tag, sha);
        if (!tagOfSha.has(sha)) tagOfSha.set(sha, tag);
      }
    }
    return { ok: true, byTag, tagOfSha };
  } catch (err) {
    return { ok: false, error: String(err instanceof Error ? err.message : err).split('\n')[0] };
  }
}

/**
 * 审计单个 YAML 文本中的 `uses:` 引用。
 * @param {string} content
 * @param {string} fileLabel
 * @returns {string[]} 违规说明列表
 */
export function auditWorkflowContent(content, fileLabel) {
  const errors = [];
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    if (/^\s*#/.test(raw)) continue;
    const match = USES_RE.exec(raw);
    if (!match) continue;

    const target = match[1];
    const comment = (match[2] ?? '').trim();

    // 跳过本地复用工作流/组合 Action（./.github/...）与容器镜像（docker://...）
    if (target.startsWith('./') || target.startsWith('docker://')) continue;

    const atIndex = target.lastIndexOf('@');
    if (atIndex <= 0) {
      errors.push(`${fileLabel}:${i + 1} 缺少版本引用：${target}`);
      continue;
    }

    const actionPath = target.slice(0, atIndex);
    const ref = target.slice(atIndex + 1);
    const repoKey = actionPath.split('/').slice(0, 2).join('/');
    const minMajor = MIN_NODE24_MAJOR[repoKey];

    if (!SHA40_RE.test(ref)) {
      const tagMajorMatch = /^v(\d+)(?:\.|$)/i.exec(ref);
      const node20Hint =
        minMajor !== undefined && tagMajorMatch && Number(tagMajorMatch[1]) < minMajor
          ? `（且 ${ref} 属于已废弃的 Node 20 版本，最低需 v${minMajor}+）`
          : '';
      errors.push(
        `${fileLabel}:${i + 1} 必须锁定 40 位完整 commit SHA，禁止可变引用 ${target}${node20Hint}`,
      );
      continue;
    }

    if (minMajor !== undefined && comment) {
      const commentMajor = /\bv(\d+)(?:\.|\b)/i.exec(comment);
      if (commentMajor && Number(commentMajor[1]) < minMajor) {
        errors.push(
          `${fileLabel}:${i + 1} 标注版本 v${commentMajor[1]} 低于 Node 24 最低要求（${repoKey} 需 >= v${minMajor}）`,
        );
      }
    }
  }

  return errors;
}

/**
 * 审计工作流文件（`.github/workflows/*.yml`）的供应链卫生基线。
 * @param {string} content
 * @param {string} fileLabel
 * @returns {string[]} 违规说明列表
 */
export function auditWorkflowHygiene(content, fileLabel) {
  const errors = [];
  const stripped = stripYamlComments(content);

  if (!TOP_LEVEL_PERMISSIONS_RE.test(stripped)) {
    errors.push(`${fileLabel}: 缺少顶层 permissions: 最小权限声明`);
  }
  if (RUNS_ON_RE.test(stripped) && !TIMEOUT_MINUTES_RE.test(stripped)) {
    errors.push(`${fileLabel}: 包含 runs-on: 的工作流必须显式声明 timeout-minutes:`);
  }
  if (PULL_REQUEST_TARGET_RE.test(stripped)) {
    errors.push(`${fileLabel}: 禁止使用 pull_request_target（供应链高危入口）`);
  }

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    if (/^\s*#/.test(raw)) continue;
    const match = USES_RE.exec(raw);
    if (!match) continue;
    const target = match[1];
    if (!CHECKOUT_ACTION_RE.test(target)) continue;
    const stepBody = extractStepBlock(lines, i);
    if (!PERSIST_CRED_FALSE_RE.test(stepBody)) {
      errors.push(`${fileLabel}:${i + 1} ${target} step 必须显式设置 persist-credentials: false`);
    }
  }

  return errors;
}

/**
 * 提取工作流中带 `# v...` 注释的 40 位 SHA 锁定条目，用于上游 tag 反查。
 */
export function extractPinTasks(content, fileLabel) {
  const tasks = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    if (/^\s*#/.test(raw)) continue;
    const match = USES_RE.exec(raw);
    if (!match) continue;
    const target = match[1];
    const comment = (match[2] ?? '').trim();
    if (target.startsWith('./') || target.startsWith('docker://')) continue;
    const atIndex = target.lastIndexOf('@');
    if (atIndex <= 0) continue;
    const actionPath = target.slice(0, atIndex);
    const pin = target.slice(atIndex + 1);
    if (!SHA40_RE.test(pin)) continue;
    const tagMatch = TAG_COMMENT_RE.exec(comment);
    if (!tagMatch) continue;
    const parts = actionPath.split('/');
    if (parts.length < 2) continue;
    tasks.push({
      file: fileLabel,
      line: i + 1,
      repo: `${parts[0]}/${parts[1]}`,
      pin,
      tag: tagMatch[1],
    });
  }
  return tasks;
}

/**
 * 校验 SHA pin 确实对应上游仓库已发布 tag 且与注释主版本一致。
 */
export function verifyPinnedActionTags(tasks, { fetchTags = fetchUpstreamTags } = {}) {
  const errors = [];
  const warnings = [];
  const cache = new Map();

  for (const task of tasks) {
    if (!cache.has(task.repo)) {
      cache.set(task.repo, fetchTags(task.repo));
    }
    const info = cache.get(task.repo);
    if (!info || !info.ok) {
      warnings.push(
        `${task.file}:${task.line} 无法联网校验 ${task.repo} 的 tag（${info?.error ?? 'unknown'}），已跳过`,
      );
      continue;
    }

    const exact = info.byTag.get(task.tag);
    if (exact) {
      if (exact === task.pin) continue;
      const actual = info.tagOfSha.get(task.pin);
      if (!actual) {
        errors.push(
          `${task.file}:${task.line} ${task.repo}@${task.pin.slice(0, 12)}… 不是 ${task.repo} 任何已发布 tag 的 commit（注释写 ${task.tag}）`,
        );
      } else if (majorOf(actual) === majorOf(task.tag)) {
        warnings.push(
          `${task.file}:${task.line} ${task.repo} pin 实际对应 ${actual}，注释仅写了 ${task.tag}`,
        );
      } else {
        errors.push(
          `${task.file}:${task.line} ${task.repo} pin 实际对应 ${actual}，与注释 ${task.tag} 主版本不一致`,
        );
      }
      continue;
    }

    const actual = info.tagOfSha.get(task.pin);
    if (actual) {
      errors.push(
        `${task.file}:${task.line} ${task.repo} 不存在 tag ${task.tag}；pin 实际对应 ${actual}`,
      );
    } else {
      warnings.push(
        `${task.file}:${task.line} ${task.repo} 上未找到 tag ${task.tag}，也无法确认 pin ${task.pin.slice(0, 12)}… 来源`,
      );
    }
  }

  return { errors, warnings };
}

export function auditGithubDir(
  rootDir,
  { skipPinCheck = process.env.SKIP_PIN_CHECK === '1', fetchTags = fetchUpstreamTags } = {},
) {
  const githubDir = path.join(rootDir, '.github');
  const workflowFiles = collectYamlFiles(path.join(githubDir, 'workflows'));
  const actionFiles = collectYamlFiles(path.join(githubDir, 'actions'));
  const files = [...workflowFiles, ...actionFiles];
  const workflowSet = new Set(workflowFiles);
  const errors = [];
  const warnings = [];
  const pinTasks = [];

  for (const file of files) {
    const rel = path.relative(rootDir, file).replace(/\\/g, '/');
    const content = fs.readFileSync(file, 'utf8');
    errors.push(...auditWorkflowContent(content, rel));
    if (workflowSet.has(file)) {
      errors.push(...auditWorkflowHygiene(content, rel));
    }
    if (!skipPinCheck) {
      pinTasks.push(...extractPinTasks(content, rel));
    }
  }

  if (!skipPinCheck && pinTasks.length > 0) {
    const pinResult = verifyPinnedActionTags(pinTasks, { fetchTags });
    errors.push(...pinResult.errors);
    warnings.push(...pinResult.warnings);
  }

  return { filesCount: files.length, pinsChecked: pinTasks.length, errors, warnings };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const rootDir = process.cwd();
  const { filesCount, pinsChecked, errors, warnings } = auditGithubDir(rootDir);
  if (warnings.length > 0) {
    console.warn('[Actions Runtime Gate Warnings]');
    for (const warn of warnings) console.warn(`  ~ ${warn}`);
  }
  if (errors.length > 0) {
    console.error(
      '[Actions Runtime Gate Blocked] 发现不合规的 GitHub Actions 引用或供应链卫生问题：',
    );
    for (const err of errors) console.error(`  - ${err}`);
    console.error(
      '请升级至原生 Node 24 版本、锁定 40 位完整 commit SHA（且与注释 tag 一致），并满足工作流最小权限与 persist-credentials: false 要求。',
    );
    process.exit(1);
  }
  console.log(
    `Actions Runtime Gate: 通过（共检查 ${filesCount} 个工作流/Action 文件，校验 ${pinsChecked} 条上游 pin 映射，全部符合全 SHA 锁定、Node 24 与供应链卫生要求）。`,
  );
}
