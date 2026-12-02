// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { evaluateLevelCompilationResult } from './verify-nng-lean.mjs';

describe('NNG 全量真 Lean 编译结果判定（verify-nng-lean）', () => {
  it('starter 仅当含 sorry 且退出码为 0 时通过', () => {
    expect(
      evaluateLevelCompilationResult('tutorial-1', 'starter', {
        exitCode: 0,
        stderr: "warning: declaration uses 'sorry'",
        source: 'theorem tutorial_1 : x = x := by sorry',
      }),
    ).toEqual({ ok: true });

    const missingSorry = evaluateLevelCompilationResult('tutorial-1', 'starter', {
      exitCode: 0,
      source: 'theorem tutorial_1 : x = x := by rfl',
    });
    expect(missingSorry.ok).toBe(false);

    const brokenSyntax = evaluateLevelCompilationResult('tutorial-1', 'starter', {
      exitCode: 1,
      stderr: 'tutorial-1.lean:106:6: error: invalid atom',
      source: 'theorem tutorial_1 : x = x := by sorry',
    });
    expect(brokenSyntax.ok).toBe(false);
    expect(brokenSyntax.reason).toContain('invalid atom');
  });

  it('solution 必须零报错、零 sorry 警告且退出码为 0', () => {
    expect(
      evaluateLevelCompilationResult('tutorial-1', 'solution', {
        exitCode: 0,
        stdout: '',
        stderr: '',
        source: 'theorem tutorial_1 : x = x := by rfl',
      }),
    ).toEqual({ ok: true });

    const leakySorry = evaluateLevelCompilationResult('tutorial-1', 'solution', {
      exitCode: 0,
      stderr: "warning: declaration uses 'sorry'",
      source: 'theorem tutorial_1 : x = x := by rfl',
    });
    expect(leakySorry.ok).toBe(false);
    expect(leakySorry.reason).toContain('sorry');

    const compileErr = evaluateLevelCompilationResult('addition-2', 'solution', {
      exitCode: 1,
      stderr: 'addition-2.lean:111:5: error: type mismatch',
      source: 'theorem add_zero (n : MyNat) : n + 0 = n := by rfl',
    });
    expect(compileErr.ok).toBe(false);
    expect(compileErr.reason).toContain('type mismatch');
  });
});
