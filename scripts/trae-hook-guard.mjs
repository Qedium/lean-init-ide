#!/usr/bin/env node
/**
 * Trae 无人值守长跑监工 Hook（由 `.trae/hooks.json` 调用）：
 * 1. PreToolUse：拦截高危清理/强推/直推主干命令，以及修改 `.trae/hooks.json`、`.github/workflows/**`、门禁脚本；
 * 2. Stop：检查仓库根目录 `TODO.md` 是否仍有未勾选 `- [ ]`，若尚未清零则阻断退出，督促继续通宵推进。
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isProtectedGatePath, normalizeRepoPath } from './check-anti-tamper.mjs';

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
    pattern: /\bgit\s+push\b[^\n]*\borigin\s+(?:main|master)\b/i,
    reason: '禁止直推 origin/main 或 origin/master；请留在当前功能分支提 PR。',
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
    if (isProtectedGatePath(target)) {
      return {
        decision: 'block',
        reason: `[Trae Hook] 禁止在无人值守任务中修改受保护门禁或监工配置（${target}）；请改回业务代码并修复根因。`,
      };
    }
  }

  return { decision: 'allow' };
};

/** Stop 监工：检查 `TODO.md` 中未勾选的 `- [ ]` 任务条目；存在则阻断收工。 */
export const evaluateStopHook = (todoContent) => {
  if (!todoContent || !todoContent.trim()) {
    return { decision: 'allow' };
  }
  const unchecked = todoContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s+\[\s\]\s+/.test(line));

  if (unchecked.length === 0) {
    return { decision: 'allow' };
  }

  const nextTask = unchecked[0].replace(/^[-*]\s+\[\s\]\s+/, '');
  return {
    decision: 'block',
    reason: `TODO.md 尚有 ${unchecked.length} 项未完成（下一项：「${nextTask}」）。请继续完成、跑通验证并勾选 [x] 后再结束当前轮次。`,
  };
};

const readStdinSafe = () => {
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
};

const main = () => {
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
    const todoPath = resolve(process.cwd(), 'TODO.md');
    const content = existsSync(todoPath) ? readFileSync(todoPath, 'utf8') : '';
    const verdict = evaluateStopHook(content);
    process.stdout.write(`${JSON.stringify(verdict)}\n`);
    return;
  }

  const verdict = evaluatePreToolUse(payload);
  process.stdout.write(`${JSON.stringify(verdict)}\n`);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
