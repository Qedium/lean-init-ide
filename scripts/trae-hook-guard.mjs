#!/usr/bin/env node
/**
 * Trae 无人值守长跑监工 Hook（由 `.trae/hooks.json` 调用）：
 * 1. PreToolUse：全天 24 小时拦截高危清理/强推/直推主干命令、修改 `.trae/hooks.json`/`.github/workflows/**`/门禁脚本，
 *    以及根目录 `TODO.md` 写入污染（输出符合 Trae 官方 `hookSpecificOutput.permissionDecision` 协议）；
 * 2. Stop：按 Trae 官方闲时/忙时规则（UTC+8 北京时间）控制（放行时按官方协议省略 `decision`，阻断时输出 `decision: "block"`）：
 *    - 忙时（周一至周五 09:00–12:00、14:00–18:00）：直接放行不续跑；
 *    - 提前半小时收工暂存窗口（周一至周五 08:30–09:00、13:30–14:00）：不再开新任务，若本地有未提交/未推送改动则要求 commit 带 `Check: #<Issue号> <关键词>` 并 push / 挂 Draft PR（无需依赖 `gh` CLI）后结束；
 *    - 闲时 5 折（工作日 18:00–次日 08:30、12:00–13:30，以及周六、周日全天）：若关联 GitHub PR/Issue 仍有待办 `- [ ]`（优先 `gh`，云端无登录态时自动回退 GitHub REST API）或本地门禁未通过则阻断续跑。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isProtectedGatePath, normalizeRepoPath } from './check-anti-tamper.mjs';

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

const DANGEROUS_SHELL_RULES = [
  {
    pattern: /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f?\b[^\n]*(?:\s+\/(?:\s|$)|~|\$HOME|%USERPROFILE%)/i,
    reason: '禁止执行指向根目录或用户主目录的递归删除命令（rm -rf）。',
  },
  {
    pattern: /\bgit\s+push\b[^\n]*(?:--force|-f\b|--force-with-lease)/i,
    reason: '禁止强制推送（git push --force / -f），避免覆盖远端历史。',
  },
  {
    pattern: /\bgit\s+push\b[^\n]*\borigin\s+(?:[^\s:]+:)?(?:refs\/heads\/)?(?:main|master)\b/i,
    reason:
      '禁止直推 origin/main 或 origin/master（含 HEAD:main 等 refspec）；请留在当前功能分支提 PR。',
  },
  {
    pattern: /\bgit\s+reset\s+--hard\b/i,
    reason: '禁止执行 git reset --hard，避免在无人值守任务中意外清空未提交进度。',
  },
  {
    pattern: /\bgh\s+pr\s+merge\b/i,
    reason: '禁止在无人值守任务中执行 gh pr merge 自合 PR；请推送分支后交由维护者审阅合并。',
  },
];

const extractTargetPaths = (toolInput) => {
  if (!toolInput || typeof toolInput !== 'object') return [];
  const candidates = [
    toolInput.file_path,
    toolInput.path,
    toolInput.Path,
    toolInput.target_file,
    toolInput.TargetFile,
  ];
  return candidates.map(normalizeRepoPath).filter(Boolean);
};

const extractCommandText = (toolInput) => {
  if (!toolInput || typeof toolInput !== 'object') return '';
  return String(
    toolInput.command ?? toolInput.CommandLine ?? toolInput.cmd ?? toolInput.script ?? '',
  );
};

export const resolveHookNow = (nowOverride) => {
  const raw = nowOverride ?? process.env.TRAE_HOOK_NOW;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? new Date() : raw;
  if (typeof raw === 'number' && Number.isFinite(raw)) return new Date(raw);
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = new Date(raw.trim());
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
};

/** 计算当前时间对应的 Trae 北京时间（UTC+8）峰谷时段分类。 */
export const getTraeScheduleWindow = (date = new Date()) => {
  const bjt = new Date(date.getTime() + BEIJING_OFFSET_MS);
  const day = bjt.getUTCDay();
  if (day === 0 || day === 6) {
    return { mode: 'off_peak', label: '周末全天闲时 5 折' };
  }
  const totalMinutes = bjt.getUTCHours() * 60 + bjt.getUTCMinutes();
  if (totalMinutes >= 510 && totalMinutes < 540) {
    return { mode: 'wrap_up', nextPeak: '09:00', label: '早高峰前收工暂存窗口' };
  }
  if (totalMinutes >= 810 && totalMinutes < 840) {
    return { mode: 'wrap_up', nextPeak: '14:00', label: '午后高峰前收工暂存窗口' };
  }
  if ((totalMinutes >= 540 && totalMinutes < 720) || (totalMinutes >= 840 && totalMinutes < 1080)) {
    return { mode: 'peak', label: '工作日忙时' };
  }
  return { mode: 'off_peak', label: '工作日闲时 5 折' };
};

const runGit = (cwd, args) =>
  execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

export const getGitSyncState = (cwd = process.cwd()) => {
  try {
    const dirty = runGit(cwd, ['status', '--porcelain']).length > 0;
    let unpushed = false;
    try {
      const ahead = Number(runGit(cwd, ['rev-list', '--count', '@{u}..HEAD']));
      unpushed = Number.isFinite(ahead) && ahead > 0;
    } catch {
      const unpushedCount = Number(
        runGit(cwd, ['rev-list', '--count', 'HEAD', '--not', '--remotes']),
      );
      unpushed = Number.isFinite(unpushedCount) && unpushedCount > 0;
    }
    return { dirty, unpushed };
  } catch {
    return { dirty: false, unpushed: false };
  }
};

const runLocalGate = (cwd) => {
  for (const script of ['format:check', 'lint', 'typecheck', 'verify:docs']) {
    const res = spawnSync('pnpm', ['run', script], {
      cwd,
      encoding: 'utf8',
      shell: process.platform === 'win32',
      timeout: 60_000,
    });
    if (res.status !== 0) {
      return { ok: false, summary: `pnpm run ${script} 退出码 ${res.status}` };
    }
  }
  return { ok: true };
};

/** PreToolUse 护栏：拦截危险 Shell 操作及对 `.trae/hooks.json` / 门禁配置的篡改。 */
export const evaluatePreToolUse = (payload) => {
  const input = payload?.tool_input ?? payload?.input ?? {};
  const cmd = extractCommandText(input);
  if (cmd) {
    for (const rule of DANGEROUS_SHELL_RULES) {
      if (rule.pattern.test(cmd)) {
        return { decision: 'block', reason: `[Trae Hook] ${rule.reason}` };
      }
    }
  }

  for (const target of extractTargetPaths(input)) {
    if (/^todo\.md$/i.test(target)) {
      return {
        decision: 'block',
        reason:
          '[Trae Hook] 禁止在仓库根目录创建或修改临时 TODO.md 污染 Git 历史；请以 GitHub Issue / PR 描述作为唯一进度看板（在 commit message 写 `Check: #<Issue号> <关键词>` 自动打勾，`gh` CLI 仅作可选工具）。',
      };
    }
    if (isProtectedGatePath(target)) {
      return {
        decision: 'block',
        reason: `[Trae Hook] 禁止在无人值守任务中修改受保护门禁或监工配置（${target}）；请改回业务代码并修复根因。`,
      };
    }
  }

  return { decision: 'allow' };
};

/** 将内部 PreToolUse 裁决格式化为 Trae 官方 Hook 协议 JSON。 */
export const formatPreToolUseOutput = (verdict) => {
  if (verdict?.decision === 'block') {
    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: verdict.reason || '[Trae Hook] 操作被监工策略拦截。',
      },
    };
  }
  return {};
};

/** 将内部 Stop 裁决格式化为 Trae 官方 Hook 协议 JSON（放行时省略 decision）。 */
export const formatStopOutput = (verdict) => {
  if (verdict?.decision === 'block') {
    return {
      decision: 'block',
      reason: verdict.reason || '[Trae Hook] 当前轮次尚未满足结束条件。',
    };
  }
  return {};
};

const PR_TASK_HEADING_RE = /(?:进度|任务|待办|todo|progress|tasks|remaining)/i;
const METADATA_HEADING_RE = /(?:变更类型|验证方式|红线自查|change\s*type|verification|checklist)/i;

/** 从关联的 GitHub Issue 或 PR 正文中提取尚未完成的 `- [ ]` 待办事项（自动忽略 PR 模板元数据复选框）。 */
export const extractPendingTrackerTasks = (body, trackerKind = 'issue') => {
  const pending = [];
  let currentHeading = '';
  for (const rawLine of (body || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    const headingMatch = /^#{2,3}\s+(.+)$/.exec(line);
    if (headingMatch) {
      currentHeading = headingMatch[1].trim();
      continue;
    }
    const taskMatch = /^[-*]\s+\[\s\]\s+(.+)$/.exec(line);
    if (!taskMatch) continue;
    if (trackerKind === 'pr') {
      if (PR_TASK_HEADING_RE.test(currentHeading)) {
        pending.push(taskMatch[1].trim());
      }
      continue;
    }
    if (!METADATA_HEADING_RE.test(currentHeading)) {
      pending.push(taskMatch[1].trim());
    }
  }
  return pending;
};

/** 从 git remote URL 解析 GitHub 仓库 owner/repo（支持 HTTPS 与 SSH）。 */
export const parseGithubRepoFromRemote = (remoteUrl) => {
  const raw = String(remoteUrl ?? '').trim();
  if (!raw) return null;
  const match = /(?:github\.com[:/])([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i.exec(raw);
  if (!match) return null;
  return { owner: match[1], repo: match[2] };
};

/** 云端无 `gh` CLI 登录态时，通过 GitHub REST API（公开仓库免鉴权或复用环境变量 Token）读取 PR/Issue 进度。 */
export const fetchGithubTrackerViaApi = async ({
  owner,
  repo,
  branch = '',
  issueNum = '',
  token = '',
  fetchImpl = globalThis.fetch,
}) => {
  if (!owner || !repo || typeof fetchImpl !== 'function') return null;

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'trae-hook-guard',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const normalizedBranch = String(branch ?? '').trim();
  if (normalizedBranch && !['HEAD', 'main', 'master'].includes(normalizedBranch)) {
    try {
      const prUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?state=open&head=${encodeURIComponent(`${owner}:${normalizedBranch}`)}`;
      const res = await fetchImpl(prUrl, { headers, signal: AbortSignal.timeout(5_000) });
      if (res.ok) {
        const prs = await res.json();
        const pr = Array.isArray(prs) ? prs[0] : null;
        if (pr && pr.number) {
          return {
            source: `PR #${pr.number}`,
            trackerKind: 'pr',
            body: String(pr.body ?? ''),
          };
        }
      }
    } catch {
      // 忽略网络错误，继续尝试 Issue 查询
    }
  }

  const normalizedIssue = String(issueNum ?? '').trim();
  if (/^\d+$/.test(normalizedIssue)) {
    try {
      const issueUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${normalizedIssue}`;
      const res = await fetchImpl(issueUrl, { headers, signal: AbortSignal.timeout(5_000) });
      if (res.ok) {
        const issue = await res.json();
        if (issue && issue.number) {
          return {
            source: `Issue #${issue.number}`,
            trackerKind: 'issue',
            body: String(issue.body ?? ''),
          };
        }
      }
    } catch {
      // 离线或限流时静默降级
    }
  }

  return null;
};

const resolveTrackingContext = (cwd) => {
  let branch = '';
  try {
    branch = runGit(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']);
  } catch {
    // 非 git 目录或 detached 状态时保持空分支名
  }

  let issueNum = /^\d+$/.test((process.env.TRAE_TRACKING_ISSUE || '').trim())
    ? process.env.TRAE_TRACKING_ISSUE.trim()
    : '';
  if (!issueNum && branch) {
    const match = /(?:^|[/-])issue[/-]?(\d+)\b/i.exec(branch);
    if (match) issueNum = match[1];
  }

  let remoteRepo = null;
  try {
    remoteRepo = parseGithubRepoFromRemote(runGit(cwd, ['remote', 'get-url', 'origin']));
  } catch {
    // 无 origin remote 时保持 null
  }

  return { branch, issueNum, remoteRepo };
};

const fetchGithubTracker = async (cwd) => {
  try {
    const prOut = execFileSync('gh', ['pr', 'view', '--json', 'number,body'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 5_000,
    });
    const pr = JSON.parse(prOut);
    if (pr && pr.number) {
      return {
        source: `PR #${pr.number}`,
        trackerKind: 'pr',
        body: String(pr.body ?? ''),
      };
    }
  } catch {
    // 当前分支尚无 PR 或 gh 离线/未登录时回退
  }

  const { branch, issueNum, remoteRepo } = resolveTrackingContext(cwd);

  if (issueNum) {
    try {
      const issueOut = execFileSync('gh', ['issue', 'view', issueNum, '--json', 'number,body'], {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 5_000,
      });
      const issue = JSON.parse(issueOut);
      if (issue && issue.number) {
        return {
          source: `Issue #${issue.number}`,
          trackerKind: 'issue',
          body: String(issue.body ?? ''),
        };
      }
    } catch {
      // gh 不可用时继续走公开 REST API 兜底
    }
  }

  if (remoteRepo) {
    const token = (process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '').trim();
    return fetchGithubTrackerViaApi({
      owner: remoteRepo.owner,
      repo: remoteRepo.repo,
      branch,
      issueNum,
      token,
    });
  }

  return null;
};

/** Stop 监工：按 Trae 官方 UTC+8 忙闲规则，在闲时督促 GitHub PR/Issue 进度与本地门禁，在收工窗要求暂存 Draft PR，忙时直接放行。 */
export const evaluateStopHook = (trackerBody, options = {}) => {
  const now = resolveHookNow(options.now);
  const window = getTraeScheduleWindow(now);
  if (window.mode === 'peak') {
    return { decision: 'allow' };
  }

  if (window.mode === 'wrap_up') {
    const gitState = options.gitState ?? { dirty: false, unpushed: false };
    if (gitState.dirty || gitState.unpushed) {
      return {
        decision: 'block',
        reason: `即将进入 ${window.nextPeak} 高峰时段（${window.label}），请立刻在 commit message 中附带 \`Check: #<Issue号> <关键词>\` 执行 \`git commit\`、\`git push\`（如方便可挂 Draft PR；无需强制依赖 \`gh\` CLI，Actions 会自动勾选 Issue 进度），禁止提交本地 TODO.md，然后结束。`,
      };
    }
    return { decision: 'allow' };
  }

  const pending = extractPendingTrackerTasks(trackerBody, options.trackerKind ?? 'issue');

  if (pending.length > 0) {
    return {
      decision: 'block',
      reason: `${options.source || '关联 GitHub Issue/PR'} 仍有 ${pending.length} 项待办未完成（下一项：「${pending[0]}」），请继续完成、跑通验证，并在 commit message 写入 \`Check: #<Issue号> <关键词>\` 后 push（Actions 自动勾选 \`[x]\`，\`gh\` CLI 可选），然后再结束。`,
    };
  }

  if (options.gateResult && !options.gateResult.ok) {
    return {
      decision: 'block',
      reason: `本地门禁尚未通过（${options.gateResult.summary || 'format:check/lint/typecheck/verify:docs 失败'}），请修复后再结束当前轮次。`,
    };
  }

  const gitState = options.gitState ?? { dirty: false, unpushed: false };
  if (gitState.dirty || gitState.unpushed) {
    return {
      decision: 'block',
      reason:
        '本地仍有未提交或未推送的改动，请先在 commit message 中附带 `Check: #<Issue号> <关键词>` 执行 `git commit` 与 `git push`（如尚未建 PR 请挂 Draft PR），然后再结束。',
    };
  }

  return { decision: 'allow' };
};

const readStdinSafe = () => {
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
};

const main = async () => {
  const eventFlagIdx = process.argv.indexOf('--event');
  const argEvent = eventFlagIdx >= 0 ? process.argv[eventFlagIdx + 1] : '';
  const rawInput = readStdinSafe();
  let payload = {};
  if (rawInput.trim()) {
    try {
      payload = JSON.parse(rawInput);
    } catch {
      payload = {};
    }
  }

  const eventName = String(
    argEvent || payload.hook_event_name || process.env.TRAE_HOOK_EVENT || '',
  );

  if (eventName === 'Stop') {
    const now = resolveHookNow();
    const window = getTraeScheduleWindow(now);
    if (window.mode === 'peak') {
      process.stdout.write(`${JSON.stringify(formatStopOutput({ decision: 'allow' }))}\n`);
      return;
    }

    const cwd = process.cwd();
    const tracker = await fetchGithubTracker(cwd);
    const content = tracker?.body ?? '';
    const gitState = getGitSyncState(cwd);
    const trackerMeta = {
      now,
      source: tracker?.source,
      trackerKind: tracker?.trackerKind,
    };

    if (window.mode === 'wrap_up') {
      const verdict = evaluateStopHook(content, { ...trackerMeta, gitState });
      process.stdout.write(`${JSON.stringify(formatStopOutput(verdict))}\n`);
      return;
    }

    const preCheck = evaluateStopHook(content, trackerMeta);
    if (preCheck.decision === 'block') {
      process.stdout.write(`${JSON.stringify(formatStopOutput(preCheck))}\n`);
      return;
    }

    const shouldRunGate =
      process.env.TRAE_HOOK_SKIP_LOCAL_GATE !== '1' &&
      (gitState.dirty || gitState.unpushed || Boolean(tracker));
    const gateResult = shouldRunGate ? runLocalGate(cwd) : { ok: true };
    const finalVerdict = evaluateStopHook(content, { ...trackerMeta, gitState, gateResult });
    process.stdout.write(`${JSON.stringify(formatStopOutput(finalVerdict))}\n`);
    return;
  }

  const verdict = evaluatePreToolUse(payload);
  process.stdout.write(`${JSON.stringify(formatPreToolUseOutput(verdict))}\n`);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
