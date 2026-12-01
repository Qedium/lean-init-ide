import { afterEach, describe, expect, it } from 'vitest';
import { evaluatePreToolUse, evaluateStopHook, getTraeScheduleWindow } from './trae-hook-guard.mjs';

afterEach(() => {
  delete process.env.TRAE_HOOK_NOW;
});

describe('Trae 无人值守监工 Hook（PreToolUse / Stop）', () => {
  it('PreToolUse 24 小时拦截危险 Shell 命令与受保护门禁路径写入', () => {
    expect(evaluatePreToolUse({ tool_input: { command: 'rm -rf /' } }).decision).toBe('block');
    expect(
      evaluatePreToolUse({ tool_input: { command: 'git push --force origin feat/x' } }).decision,
    ).toBe('block');
    expect(evaluatePreToolUse({ tool_input: { command: 'git push origin main' } }).decision).toBe(
      'block',
    );
    expect(evaluatePreToolUse({ tool_input: { file_path: '.trae/hooks.json' } }).decision).toBe(
      'block',
    );
    expect(
      evaluatePreToolUse({ tool_input: { file_path: '.github/workflows/ci.yml' } }).decision,
    ).toBe('block');

    expect(
      evaluatePreToolUse({ tool_input: { command: 'pnpm test', file_path: 'src/games-logic.ts' } })
        .decision,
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

  it('忙时直接放行；收工暂存窗仅在未提交或未推送时要求 Draft PR；闲时监督 TODO 与本地门禁', () => {
    process.env.TRAE_HOOK_NOW = '2026-12-01T10:30:00+08:00';
    expect(
      evaluateStopHook('- [ ] Phase 2: write STG levels\n', {
        gitState: { dirty: true, unpushed: true },
        gateResult: { ok: false, summary: 'typecheck failed' },
      }).decision,
    ).toBe('allow');

    process.env.TRAE_HOOK_NOW = '2026-12-01T08:50:00+08:00';
    const wrapBlock = evaluateStopHook('- [ ] Next level\n', {
      gitState: { dirty: false, unpushed: true },
    });
    expect(wrapBlock.decision).toBe('block');
    expect(wrapBlock.reason).toContain('09:00');
    expect(wrapBlock.reason).toContain('Draft PR');
    expect(
      evaluateStopHook('- [ ] Next level\n', {
        gitState: { dirty: false, unpushed: false },
      }).decision,
    ).toBe('allow');

    process.env.TRAE_HOOK_NOW = '2026-12-01T23:00:00+08:00';
    const blocked = evaluateStopHook('- [x] Phase 1\n- [ ] Phase 2: write STG levels\n');
    expect(blocked.decision).toBe('block');
    expect(blocked.reason).toContain('1 项未完成');
    expect(blocked.reason).toContain('Phase 2: write STG levels');

    expect(
      evaluateStopHook('- [x] Phase 1\n', { gateResult: { ok: false, summary: 'lint failed' } })
        .decision,
    ).toBe('block');
    expect(
      evaluateStopHook('- [x] Phase 1\n- [x] Phase 2\n', { gateResult: { ok: true } }).decision,
    ).toBe('allow');
    expect(evaluateStopHook('').decision).toBe('allow');
  });
});
