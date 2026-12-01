import { describe, expect, it } from 'vitest';
import { evaluatePreToolUse, evaluateStopHook } from './trae-hook-guard.mjs';

describe('Trae 无人值守监工 Hook（PreToolUse / Stop）', () => {
  it('PreToolUse 拦截危险 Shell 命令与受保护门禁路径写入', () => {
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

  it('Stop Hook 在 TODO.md 仍有未勾选项时阻断结束，全勾选或无 TODO 时放行', () => {
    const blocked = evaluateStopHook('- [x] Phase 1\n- [ ] Phase 2: write STG levels\n');
    expect(blocked.decision).toBe('block');
    expect(blocked.reason).toContain('1 项未完成');
    expect(blocked.reason).toContain('Phase 2: write STG levels');

    expect(evaluateStopHook('- [x] Phase 1\n- [x] Phase 2\n').decision).toBe('allow');
    expect(evaluateStopHook('').decision).toBe('allow');
  });
});
