import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { evaluatePreToolUse, evaluateStopHook, getTraeScheduleWindow } from './trae-hook-guard.mjs';

afterEach(() => {
  delete process.env.TRAE_HOOK_NOW;
});

describe('Trae 无人值守监工 Hook（PreToolUse / Stop）', () => {
  it('`.trae/hooks.json` 符合官方 schema（顶层 version: 1 与 Stop group 级 loop_limit: 20）', () => {
    const hooksPath = resolve(dirname(fileURLToPath(import.meta.url)), '../.trae/hooks.json');
    const config = JSON.parse(readFileSync(hooksPath, 'utf8'));
    expect(config.version).toBe(1);
    expect(config.hooks.PreToolUse[0].matcher).toBe('.*');
    expect(config.hooks.Stop[0].loop_limit).toBe(20);
    expect(config.hooks.Stop[0].hooks[0].loop_limit).toBeUndefined();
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

  it('忙时直接放行；收工暂存窗要求 commit Check 指令 + push；闲时监督 Issue/PR 待办与本地门禁', () => {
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

    expect(evaluateStopHook('').decision).toBe('allow');
  });
});
