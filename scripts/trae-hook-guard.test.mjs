import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  classifyCiRollup,
  DEFAULT_CONFIG_PATH,
  evaluateHumanGateHandoff,
  evaluatePreToolUse,
  evaluateStopHook,
  FALLBACK_ENGINE_PATH,
  fetchGithubTrackerViaApi,
  formatPreToolUseOutput,
  formatSessionStartOutput,
  formatStopOutput,
  getTraeScheduleWindow,
  GUARD_CONFIG,
  isProtectedGatePath,
  parseGithubRepoFromRemote,
  resolveEnginePath,
  SESSION_START_CONTEXT,
} from './trae-hook-guard.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const HOOK_SCRIPT = resolve(SCRIPT_DIR, 'trae-hook-guard.mjs');

afterEach(() => {
  delete process.env.TRAE_HOOK_NOW;
});

describe('Trae 无人值守监工 Hook（SessionStart / PreToolUse / Stop）', () => {
  it('`.trae/hooks.json` 符合官方 schema（顶层 version: 1、Stop group 级 loop_limit: 20 与显式 timeout）', () => {
    const hooksPath = resolve(SCRIPT_DIR, '../.trae/hooks.json');
    const raw = existsSync(hooksPath)
      ? readFileSync(hooksPath, 'utf8')
      : execFileSync('git', ['show', 'HEAD:.trae/hooks.json'], {
          cwd: resolve(SCRIPT_DIR, '..'),
          encoding: 'utf8',
        });
    const config = JSON.parse(raw);
    expect(config.version).toBe(1);
    expect(config.hooks.PreToolUse[0].matcher).toBe('.*');
    expect(config.hooks.PreToolUse[0].hooks[0].timeout).toBe(10);
    expect(config.hooks.Stop[0].loop_limit).toBe(20);
    expect(config.hooks.Stop[0].hooks[0].loop_limit).toBeUndefined();
    expect(config.hooks.Stop[0].hooks[0].timeout).toBeGreaterThanOrEqual(120);
  });

  it('SessionStart 输出符合官方 hookSpecificOutput.additionalContext 协议并注入双语规则', () => {
    const out = formatSessionStartOutput(SESSION_START_CONTEXT);
    expect(out).toEqual({
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: SESSION_START_CONTEXT,
      },
    });
    expect(SESSION_START_CONTEXT).toContain('lane:agent-1..4,status:in-progress');
    expect(SESSION_START_CONTEXT).toContain('allow-gate-edit');
    expect(SESSION_START_CONTEXT).toContain('简体中文');

    const cliRun = spawnSync(process.execPath, [HOOK_SCRIPT, '--event', 'SessionStart'], {
      input: JSON.stringify({ hook_event_name: 'SessionStart' }),
      encoding: 'utf8',
    });
    expect(cliRun.status).toBe(0);
    const parsed = JSON.parse(cliRun.stdout);
    expect(parsed.hookSpecificOutput?.hookEventName).toBe('SessionStart');
    expect(parsed.hookSpecificOutput?.additionalContext).toContain('lean-init-ide');
  });

  it('stdout 格式化严格遵守 Trae 官方 PreToolUse 与 Stop JSON 协议', () => {
    const preBlock = formatPreToolUseOutput({ decision: 'block', reason: '禁止强推' });
    expect(preBlock).toEqual({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: '禁止强推',
      },
    });
    expect(preBlock.decision).toBeUndefined();
    expect(formatPreToolUseOutput({ decision: 'allow' })).toEqual({});

    expect(formatStopOutput({ decision: 'block', reason: '还有待办' })).toEqual({
      decision: 'block',
      reason: '还有待办',
    });
    const stopAllow = formatStopOutput({ decision: 'allow' });
    expect(stopAllow).toEqual({});
    expect(stopAllow.decision).toBeUndefined();
  });

  it('CLI 端到端执行输出官方协议格式（PreToolUse 拦截/放行、Stop 忙时放行）', () => {
    const blockedRun = spawnSync(process.execPath, [HOOK_SCRIPT, '--event', 'PreToolUse'], {
      input: JSON.stringify({ tool_input: { command: 'git push origin HEAD:main' } }),
      encoding: 'utf8',
    });
    expect(blockedRun.status).toBe(0);
    const blockedJson = JSON.parse(blockedRun.stdout);
    expect(blockedJson.hookSpecificOutput?.hookEventName).toBe('PreToolUse');
    expect(blockedJson.hookSpecificOutput?.permissionDecision).toBe('deny');
    expect(blockedJson.hookSpecificOutput?.permissionDecisionReason).toContain('HEAD:main');

    const allowedRun = spawnSync(process.execPath, [HOOK_SCRIPT, '--event', 'PreToolUse'], {
      input: JSON.stringify({ tool_input: { command: 'pnpm test' } }),
      encoding: 'utf8',
    });
    expect(allowedRun.status).toBe(0);
    expect(JSON.parse(allowedRun.stdout)).toEqual({});

    const peakStopRun = spawnSync(process.execPath, [HOOK_SCRIPT, '--event', 'Stop'], {
      input: JSON.stringify({ hook_event_name: 'Stop' }),
      encoding: 'utf8',
      env: { ...process.env, TRAE_HOOK_NOW: '2026-12-01T10:30:00+08:00' },
    });
    expect(peakStopRun.status).toBe(0);
    expect(JSON.parse(peakStopRun.stdout)).toEqual({});
  });

  it('PreToolUse 24 小时拦截危险 Shell 命令、受保护门禁路径与根目录 TODO.md 写入', () => {
    expect(evaluatePreToolUse({ tool_input: { command: 'rm -rf /' } }).decision).toBe('block');
    expect(
      evaluatePreToolUse({ tool_input: { command: 'git push --force origin feat/x' } }).decision,
    ).toBe('block');
    expect(evaluatePreToolUse({ tool_input: { command: 'git push origin main' } }).decision).toBe(
      'block',
    );
    expect(
      evaluatePreToolUse({ tool_input: { command: 'git push origin HEAD:main' } }).decision,
    ).toBe('block');
    expect(
      evaluatePreToolUse({ tool_input: { command: 'git reset --hard HEAD~1' } }).decision,
    ).toBe('block');
    expect(
      evaluatePreToolUse({ tool_input: { command: 'gh pr merge 255 --squash' } }).decision,
    ).toBe('block');
    expect(evaluatePreToolUse({ tool_input: { file_path: '.trae/hooks.json' } }).decision).toBe(
      'block',
    );
    expect(
      evaluatePreToolUse({ tool_input: { file_path: '.github/workflows/ci.yml' } }).decision,
    ).toBe('block');
    expect(evaluatePreToolUse({ tool_input: { file_path: 'TODO.md' } }).decision).toBe('block');
    expect(evaluatePreToolUse({ tool_input: { file_path: './todo.md' } }).decision).toBe('block');

    expect(
      evaluatePreToolUse({
        tool_input: { command: 'pnpm test', file_path: 'src/games/games-logic.ts' },
      }).decision,
    ).toBe('allow');
    expect(evaluatePreToolUse({ tool_input: { command: 'gh pr view 255' } }).decision).toBe(
      'allow',
    );
  });

  it('解析 GitHub remote URL 并在无 gh 登录态时通过 REST API 兜底查询 PR / Issue', async () => {
    expect(parseGithubRepoFromRemote('https://github.com/Qedium/lean-init-ide.git')).toEqual({
      owner: 'Qedium',
      repo: 'lean-init-ide',
    });
    expect(parseGithubRepoFromRemote('git@github.com:Qedium/lean-init-ide.git')).toEqual({
      owner: 'Qedium',
      repo: 'lean-init-ide',
    });
    expect(parseGithubRepoFromRemote('ssh://git@github.com/Qedium/lean-init-ide')).toEqual({
      owner: 'Qedium',
      repo: 'lean-init-ide',
    });
    expect(parseGithubRepoFromRemote('https://gitlab.com/foo/bar.git')).toBeNull();

    const calls = [];
    const mockFetchPr = async (url, init) => {
      calls.push({ url, headers: init.headers });
      return {
        ok: true,
        json: async () => [{ number: 225, body: '## 进度\n- [ ] Task A\n' }],
      };
    };
    const prResult = await fetchGithubTrackerViaApi({
      owner: 'Qedium',
      repo: 'lean-init-ide',
      branch: 'test/issue-223-ui',
      issueNum: '223',
      token: 'tok_123',
      fetchImpl: mockFetchPr,
    });
    expect(prResult).toEqual({
      source: 'PR #225',
      trackerKind: 'pr',
      body: '## 进度\n- [ ] Task A\n',
    });
    expect(calls[0].headers.Authorization).toBe('Bearer tok_123');

    const mockFetchIssueFallback = async (url) => {
      if (url.includes('/pulls?')) {
        return { ok: true, json: async () => [] };
      }
      return {
        ok: true,
        json: async () => ({ number: 223, body: '- [ ] crash-recovery.test.ts\n' }),
      };
    };
    const issueResult = await fetchGithubTrackerViaApi({
      owner: 'Qedium',
      repo: 'lean-init-ide',
      branch: 'test/issue-223-ui',
      issueNum: '223',
      fetchImpl: mockFetchIssueFallback,
    });
    expect(issueResult).toEqual({
      source: 'Issue #223',
      trackerKind: 'issue',
      body: '- [ ] crash-recovery.test.ts\n',
    });

    const failedResult = await fetchGithubTrackerViaApi({
      owner: 'Qedium',
      repo: 'lean-init-ide',
      branch: 'main',
      issueNum: '223',
      fetchImpl: async () => {
        throw new Error('offline');
      },
    });
    expect(failedResult).toBeNull();
  });

  it('按 Trae 官方 UTC+8 规则精确划分闲时 / 收工暂存窗 / 忙时', () => {
    expect(getTraeScheduleWindow(new Date('2026-12-01T02:00:00+08:00')).mode).toBe('off_peak');
    expect(getTraeScheduleWindow(new Date('2026-12-01T08:45:00+08:00')).mode).toBe('wrap_up');
    expect(getTraeScheduleWindow(new Date('2026-12-01T09:30:00+08:00')).mode).toBe('peak');
    expect(getTraeScheduleWindow(new Date('2026-12-01T12:30:00+08:00')).mode).toBe('off_peak');
    expect(getTraeScheduleWindow(new Date('2026-12-01T13:45:00+08:00')).mode).toBe('wrap_up');
    expect(getTraeScheduleWindow(new Date('2026-12-01T15:00:00+08:00')).mode).toBe('peak');
    expect(getTraeScheduleWindow(new Date('2026-12-01T21:00:00+08:00')).mode).toBe('off_peak');
    expect(getTraeScheduleWindow(new Date('2026-12-05T11:00:00+08:00')).mode).toBe('off_peak');
    expect(getTraeScheduleWindow(new Date('2026-12-06T16:00:00+08:00')).mode).toBe('off_peak');
  });

  it('CI 检查汇总按名称去重并优先采用最新成功状态，准确识别失败与排队项', () => {
    const rollup = [
      {
        name: '静态检查',
        status: 'COMPLETED',
        conclusion: 'CANCELLED',
        completedAt: '2026-12-01T10:00:00Z',
      },
      {
        name: '静态检查',
        status: 'COMPLETED',
        conclusion: 'SUCCESS',
        completedAt: '2026-12-01T10:05:00Z',
      },
      { name: '单元测试', status: 'IN_PROGRESS', conclusion: '' },
      { name: '构建产物', status: 'COMPLETED', conclusion: 'FAILURE' },
    ];
    expect(classifyCiRollup(rollup)).toEqual({
      failed: ['构建产物'],
      pending: ['单元测试'],
    });
  });

  it('忙时直接放行；收工暂存窗要求 commit Check 指令 + push；闲时监督 Issue/PR 待办、本地门禁与 CI 全绿释放槽位', () => {
    process.env.TRAE_HOOK_NOW = '2026-12-01T10:30:00+08:00';
    expect(
      evaluateStopHook('- [ ] Phase 2: write STG levels\n', {
        gitState: { dirty: true, unpushed: true },
        gateResult: { ok: false, summary: 'typecheck failed' },
        trackerKind: 'issue',
        source: 'Issue #126',
      }).decision,
    ).toBe('allow');

    process.env.TRAE_HOOK_NOW = '2026-12-01T08:50:00+08:00';
    const wrapBlock = evaluateStopHook('- [ ] Next level\n', {
      gitState: { dirty: false, unpushed: true },
    });
    expect(wrapBlock.decision).toBe('block');
    expect(wrapBlock.reason).toContain('09:00');
    expect(wrapBlock.reason).toContain('Draft PR');
    expect(wrapBlock.reason).toContain('Check: #');
    expect(
      evaluateStopHook('- [ ] Next level\n', {
        gitState: { dirty: false, unpushed: false },
      }).decision,
    ).toBe('allow');

    process.env.TRAE_HOOK_NOW = '2026-12-01T23:00:00+08:00';
    const blocked = evaluateStopHook('- [x] Phase 1\n- [ ] Phase 2: write STG levels\n', {
      trackerKind: 'issue',
      source: 'Issue #126',
    });
    expect(blocked.decision).toBe('block');
    expect(blocked.reason).toContain('Issue #126');
    expect(blocked.reason).toContain('1 项待办未完成');
    expect(blocked.reason).toContain('Phase 2: write STG levels');

    const prBlocked = evaluateStopHook(
      '## 进度\n- [x] Step 1\n- [ ] Step 2\n## 验证方式\n- [ ] 真机 E2E\n',
      { trackerKind: 'pr', source: 'PR #134' },
    );
    expect(prBlocked.decision).toBe('block');
    expect(prBlocked.reason).toContain('PR #134');
    expect(prBlocked.reason).toContain('Step 2');

    const prMetadataOnlyUnchecked = [
      '## 变更摘要',
      '同步进度',
      '## 进度',
      '- [x] Step 1',
      '## 变更类型',
      '- [ ] 新功能',
      '## 验证方式',
      '- [x] `pnpm test`',
      '- [ ] `pnpm run e2e`',
    ].join('\n');
    expect(
      evaluateStopHook(prMetadataOnlyUnchecked, {
        trackerKind: 'pr',
        source: 'PR #134',
        gateResult: { ok: true },
      }).decision,
    ).toBe('allow');

    expect(
      evaluateStopHook('- [x] Phase 1\n', {
        trackerKind: 'issue',
        gateResult: { ok: false, summary: 'lint failed' },
      }).decision,
    ).toBe('block');
    expect(
      evaluateStopHook('- [x] Phase 1\n- [x] Phase 2\n', {
        trackerKind: 'issue',
        gateResult: { ok: true },
      }).decision,
    ).toBe('allow');
    const dirtyOffPeak = evaluateStopHook('- [x] Phase 1\n', {
      trackerKind: 'issue',
      gateResult: { ok: true },
      gitState: { dirty: true, unpushed: false },
    });
    expect(dirtyOffPeak.decision).toBe('block');
    expect(dirtyOffPeak.reason).toContain('git push');

    // PR 已 OPEN、非 Draft、工作区干净已推送且 CI 全绿 -> 直接放行释放车道槽位
    expect(
      evaluateStopHook('## 进度\n- [ ] Follow-up item\n', {
        trackerKind: 'pr',
        source: 'PR #256',
        prState: 'OPEN',
        isDraft: false,
        gitState: { dirty: false, unpushed: false },
        gateResult: { ok: true },
        ciState: { ok: true, prState: 'OPEN', isDraft: false },
      }).decision,
    ).toBe('allow');

    // CI 失败时阻断
    const ciBlocked = evaluateStopHook('## 进度\n- [x] Done\n', {
      trackerKind: 'pr',
      source: 'PR #256',
      prState: 'OPEN',
      isDraft: false,
      gitState: { dirty: false, unpushed: false },
      gateResult: { ok: true },
      ciState: { ok: false, summary: 'PR #256 有 1 项 CI 检查失败：单元测试' },
    });
    expect(ciBlocked.decision).toBe('block');
    expect(ciBlocked.reason).toContain('CI/CD 监工拦截');

    // MERGED / CLOSED PR 立即放行
    expect(
      evaluateStopHook('- [ ] Residual task\n', {
        prState: 'MERGED',
        gitState: { dirty: true, unpushed: true },
      }).decision,
    ).toBe('allow');

    expect(evaluateStopHook('').decision).toBe('allow');
  });
});

describe('统一配置驱动启动器与 humanGateLabels 非阻塞交接', () => {
  it('`.github/trae-hook-guard.json` 已加载且包含完整 humanGateLabels 与本地门禁配置', () => {
    expect(existsSync(DEFAULT_CONFIG_PATH)).toBe(true);
    expect(existsSync(FALLBACK_ENGINE_PATH)).toBe(true);
    expect(GUARD_CONFIG.repo).toBe('lean-init-ide');
    expect(GUARD_CONFIG.allowTestFiles).toBe(true);
    expect(GUARD_CONFIG.humanGateLabels).toEqual([
      'review:deep',
      'impact:tcb',
      'human:architecture',
      'needs-human-review',
    ]);
    expect(GUARD_CONFIG.localGates.length).toBe(4);
    expect(isProtectedGatePath('scripts/trae-hook-guard.mjs', GUARD_CONFIG)).toBe(true);
    expect(isProtectedGatePath('scripts/check-agent-guard.test.mjs', GUARD_CONFIG)).toBe(true);
    expect(isProtectedGatePath('scripts/e2e/helper.test.mjs', GUARD_CONFIG)).toBe(false);
  });

  it('resolveEnginePath 按 QEDIUM_CONTROL_PLANE_DIR → 兄弟 .github → 本地副本顺序解析', () => {
    expect(resolveEnginePath({}, '/nonexistent/repo')).toBe(FALLBACK_ENGINE_PATH);
    expect(
      resolveEnginePath({ QEDIUM_CONTROL_PLANE_DIR: '/nonexistent/cp' }, '/nonexistent/repo'),
    ).toBe(FALLBACK_ENGINE_PATH);
    expect(existsSync(resolveEnginePath())).toBe(true);
  });

  it('evaluateHumanGateHandoff 与 evaluateStopHook 对人工审批门禁标签执行非阻塞槽位交接', () => {
    const noHandoff = evaluateHumanGateHandoff(['review:fast'], {
      config: GUARD_CONFIG,
      source: 'PR #300',
    });
    expect(noHandoff.handoff).toBe(false);

    const handoff = evaluateHumanGateHandoff(['review:deep', 'IMPACT:TCB'], {
      config: GUARD_CONFIG,
      source: 'PR #301',
    });
    expect(handoff.handoff).toBe(true);
    expect(handoff.matchedLabels).toEqual(['review:deep', 'impact:tcb']);
    expect(handoff.nextAction).toBe('release_slot_and_claim_next');
    expect(handoff.message).toContain('agent:ready');

    process.env.TRAE_HOOK_NOW = '2026-12-01T23:00:00+08:00';
    const stopRes = evaluateStopHook('## 进度\n- [ ] Waiting on human review\n', {
      config: GUARD_CONFIG,
      trackerKind: 'pr',
      source: 'PR #301',
      prState: 'OPEN',
      isDraft: false,
      labels: ['needs-human-review'],
      gitState: { dirty: false, unpushed: false },
      gateResult: { ok: true },
      ciState: { ok: true, prState: 'OPEN', isDraft: false },
    });
    expect(stopRes.decision).toBe('allow');
    expect(stopRes.handoff).toBe(true);
    expect(stopRes.matchedLabels).toEqual(['needs-human-review']);
    expect(stopRes.reason).toContain('非阻塞交接');
  });
});
