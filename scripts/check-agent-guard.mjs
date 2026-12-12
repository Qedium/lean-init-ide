#!/usr/bin/env node
/**
 * Agent 外部 @ 分诊与 PR 凭据防泄露门禁（Agent Zero-Trust Guard）：
 * 1. `--triage-mention`：用于 `issue_comment` 工作流，根据 GitHub 服务端 `author_association`
 *    严格划分外部请求（`external-request`）与维护者请求（`maintainer-request`），防止机器人互 @ 死循环；
 * 2. `--check-pr`：用于 `CI · 应用` 的 `changes` 门禁，扫描 PR diff 新增行与 PR 正文中的高置信度凭据泄露，
 *    并对 `external-request` PR 强制锁死受保护门禁路径（即使被贴 `allow-gate-edit` 也拒绝放行）。
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  GATE_OVERRIDE_LABEL,
  isProtectedGatePath,
  normalizeRepoPath,
} from './check-anti-tamper.mjs';

export const AGENT_BOT_LOGIN = 'androidpoeple-agent-bot';
export const QUEUE_LABEL = 'agent-queue';
export const EXTERNAL_REQUEST_LABEL = 'external-request';
export const MAINTAINER_REQUEST_LABEL = 'maintainer-request';

const IGNORED_ACTORS = new Set([
  AGENT_BOT_LOGIN,
  'github-actions[bot]',
  'dependabot[bot]',
  'renovate[bot]',
]);

const MAINTAINER_ASSOCIATIONS = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

const MENTION_RE = new RegExp(`(^|[^A-Za-z0-9_-])@${AGENT_BOT_LOGIN}(?=$|[^A-Za-z0-9_-])`, 'i');

const SECRET_RULES = [
  { name: 'GitHub classic PAT / OAuth token', pattern: /\bgh[pousr]_[A-Za-z0-9]{36}\b/g },
  { name: 'GitHub fine-grained PAT', pattern: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g },
  {
    name: 'Private key block',
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/g,
  },
  { name: 'Google API key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { name: 'AWS access key ID', pattern: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'Generic sk- API key', pattern: /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{24,}\b/g },
  {
    name: 'Bot internal credential identifier',
    pattern:
      /\b(?:ENTE_CLI_VAULT_KEY|BW_SESSION)\b|\.(?:config\/Bitwarden CLI\/session\.key|local\/share\/ente-cli\/vault\.key)/g,
  },
  {
    name: 'Bot internal Proton mailbox',
    pattern: /\bandroidpeople-ageent-bot@proton\.me\b/i,
  },
];

const SELF_GUARD_PATHS = new Set(['scripts/check-agent-guard.mjs']);

export const triageMention = ({
  commentBody = '',
  commentAuthor = '',
  authorAssociation = 'NONE',
}) => {
  const actor = String(commentAuthor ?? '').trim();
  const body = String(commentBody ?? '');
  const association = String(authorAssociation ?? 'NONE')
    .trim()
    .toUpperCase();

  if (!actor || IGNORED_ACTORS.has(actor.toLowerCase())) {
    return { shouldQueue: false, reason: 'ignored-actor' };
  }

  if (!MENTION_RE.test(body)) {
    return { shouldQueue: false, reason: 'no-mention' };
  }

  const isMaintainer = MAINTAINER_ASSOCIATIONS.has(association);
  const tierLabel = isMaintainer ? MAINTAINER_REQUEST_LABEL : EXTERNAL_REQUEST_LABEL;

  const replyBody = isMaintainer
    ? ''
    : [
        `Thanks for reaching out, @${actor}! Your request has been queued under \`${EXTERNAL_REQUEST_LABEL}\`.`,
        '',
        'For supply-chain security, any code or doc change proposed by `@androidpoeple-agent-bot` for external requests is always submitted as a Pull Request, scanned by CI anti-tamper & secret checks, and requires maintainer review before merge.',
        '',
        `感谢反馈 @${actor}！该请求已标记为 \`${EXTERNAL_REQUEST_LABEL}\` 并进入队列。出于供应链安全考虑，外部触发的所有改动一律仅通过 PR 提交、经过防篡改与凭据扫描门禁，并由仓库维护者审阅后合并。`,
      ].join('\n');

  return {
    shouldQueue: true,
    isMaintainer,
    tierLabel,
    queueLabel: QUEUE_LABEL,
    replyBody,
  };
};

export const scanTextForSecrets = (text, sourceLabel = 'text') => {
  const findings = [];
  const raw = String(text ?? '');
  if (!raw) return findings;

  for (const rule of SECRET_RULES) {
    rule.pattern.lastIndex = 0;
    if (rule.pattern.test(raw)) {
      findings.push({ source: sourceLabel, rule: rule.name });
    }
  }
  return findings;
};

export const extractAddedLinesFromDiff = (diffText) => {
  const addedByFile = new Map();
  let currentFile = '';

  for (const line of String(diffText ?? '').split(/\r?\n/)) {
    if (line.startsWith('+++ b/')) {
      currentFile = normalizeRepoPath(line.slice(6));
      continue;
    }
    if (line.startsWith('+++ ')) {
      currentFile = '';
      continue;
    }
    if (!currentFile || SELF_GUARD_PATHS.has(currentFile)) continue;
    if (line.startsWith('+') && !line.startsWith('+++')) {
      const list = addedByFile.get(currentFile) ?? [];
      list.push(line.slice(1));
      addedByFile.set(currentFile, list);
    }
  }
  return addedByFile;
};

export const evaluatePrAgentGuard = ({
  diffText = '',
  prBody = '',
  labels = [],
  changedPaths = [],
}) => {
  const errors = [];
  const labelSet = new Set(labels.map((item) => String(item ?? '').trim()).filter(Boolean));
  const isExternalRequest = labelSet.has(EXTERNAL_REQUEST_LABEL);

  const addedByFile = extractAddedLinesFromDiff(diffText);
  for (const [file, lines] of addedByFile.entries()) {
    const hits = scanTextForSecrets(lines.join('\n'), file);
    for (const hit of hits) {
      errors.push(`疑似凭据/敏感标识泄露 [${hit.rule}]（位置：${hit.source}）`);
    }
  }

  const bodyHits = scanTextForSecrets(prBody, 'PR body');
  for (const hit of bodyHits) {
    errors.push(`疑似凭据/敏感标识泄露 [${hit.rule}]（位置：${hit.source}）`);
  }

  if (isExternalRequest) {
    const protectedHits = [...new Set(changedPaths.map(normalizeRepoPath).filter(Boolean))]
      .filter(isProtectedGatePath)
      .sort();
    if (protectedHits.length > 0) {
      errors.push(
        `带有 \`${EXTERNAL_REQUEST_LABEL}\` 标签的 PR 严禁修改受保护门禁路径（即使存在 \`${GATE_OVERRIDE_LABEL}\` 标签亦不放行）：${protectedHits.join(', ')}`,
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    isExternalRequest,
  };
};

const collectGitDiff = (baseRef) =>
  execFileSync('git', ['diff', '--unified=0', `${baseRef}...HEAD`], {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });

const collectChangedPaths = (baseRef) =>
  execFileSync('git', ['diff', '--name-only', `${baseRef}...HEAD`], { encoding: 'utf8' })
    .split(/\r?\n/)
    .map(normalizeRepoPath)
    .filter(Boolean);

const parseLabelsJson = (raw) => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
};

const writeGithubOutputs = (outputs) => {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  const lines = [];
  for (const [key, value] of Object.entries(outputs)) {
    const str = String(value ?? '');
    if (str.includes('\n')) {
      const delimiter = `EOF_${key}_${randomBytes(12).toString('hex')}`;
      lines.push(`${key}<<${delimiter}\n${str}\n${delimiter}\n`);
    } else {
      lines.push(`${key}=${str}\n`);
    }
  }
  appendFileSync(outputPath, lines.join(''), 'utf8');
};

const parseCliArgs = (argv) => {
  const opts = { mode: '', base: 'HEAD^' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--triage-mention') opts.mode = 'triage';
    else if (arg === '--check-pr') opts.mode = 'check-pr';
    else if (arg === '--base' && argv[i + 1]) {
      opts.base = argv[i + 1];
      i += 1;
    }
  }
  return opts;
};

const main = () => {
  const { mode, base } = parseCliArgs(process.argv.slice(2));

  if (mode === 'triage') {
    const result = triageMention({
      commentBody: process.env.COMMENT_BODY ?? '',
      commentAuthor: process.env.COMMENT_AUTHOR ?? '',
      authorAssociation: process.env.AUTHOR_ASSOCIATION ?? 'NONE',
    });
    writeGithubOutputs({
      should_queue: result.shouldQueue ? 'true' : 'false',
      tier_label: result.tierLabel ?? '',
      queue_label: result.queueLabel ?? '',
      reply_body: result.replyBody ?? '',
    });
    console.log(JSON.stringify(result));
    return;
  }

  if (mode === 'check-pr') {
    const diffText = collectGitDiff(base);
    const changedPaths = collectChangedPaths(base);
    const labels = parseLabelsJson(process.env.PR_LABELS_JSON ?? '[]');
    const prBody = process.env.PR_BODY ?? '';
    const result = evaluatePrAgentGuard({ diffText, prBody, labels, changedPaths });
    if (!result.ok) {
      console.error('❌ Agent Zero-Trust Guard 拦截：\n- ' + result.errors.join('\n- '));
      process.exit(1);
    }
    console.log('✅ Agent Zero-Trust Guard 通过（无凭据泄露，外部请求边界合规）。');
    return;
  }

  console.error(
    'Usage: node scripts/check-agent-guard.mjs <--triage-mention | --check-pr --base <ref>>',
  );
  process.exit(2);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
