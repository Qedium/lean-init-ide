// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildNngLevelCases, evaluateLevelCompilationResult } from './verify-nng-lean.mjs';

describe('NNG 全量真 Lean 编译结果判定（verify-nng-lean）', () => {
  it('starter 仅当含真实代码 sorry 且退出码为 0 时通过', () => {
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

    const lineCommentSorry = evaluateLevelCompilationResult('tutorial-1', 'starter', {
      exitCode: 0,
      source: '-- replace sorry with rfl\ntheorem tutorial_1 : x = x := by rfl',
    });
    expect(lineCommentSorry.ok).toBe(false);

    const nestedBlockSorry = evaluateLevelCompilationResult('tutorial-1', 'starter', {
      exitCode: 0,
      source: '/- outer /- inner sorry -/ still comment -/\ntheorem tutorial_1 : x = x := by rfl',
    });
    expect(nestedBlockSorry.ok).toBe(false);

    const stringSorry = evaluateLevelCompilationResult('tutorial-1', 'starter', {
      exitCode: 0,
      source: 'def note := "sorry"\ntheorem tutorial_1 : x = x := by rfl',
    });
    expect(stringSorry.ok).toBe(false);

    const brokenSyntax = evaluateLevelCompilationResult('tutorial-1', 'starter', {
      exitCode: 1,
      stderr: 'tutorial-1.lean:106:6: error: invalid atom',
      source: 'theorem tutorial_1 : x = x := by sorry',
    });
    expect(brokenSyntax.ok).toBe(false);
    expect(brokenSyntax.reason).toContain('invalid atom');
  });

  it('solution 必须零报错、零 sorry 警告且退出码为 0（忽略注释与字符串内的 sorry）', () => {
    expect(
      evaluateLevelCompilationResult('tutorial-1', 'solution', {
        exitCode: 0,
        stdout: '',
        stderr: '',
        source: 'theorem tutorial_1 : x = x := by rfl',
      }),
    ).toEqual({ ok: true });

    expect(
      evaluateLevelCompilationResult('tutorial-1', 'solution', {
        exitCode: 0,
        source: '-- sorry used in hint\ntheorem tutorial_1 : x = x := by rfl',
      }),
    ).toEqual({ ok: true });

    expect(
      evaluateLevelCompilationResult('tutorial-1', 'solution', {
        exitCode: 0,
        source:
          '/- outer /- sorry -/ outer -/\ndef note := "sorry"\ntheorem tutorial_1 : x = x := by rfl',
      }),
    ).toEqual({ ok: true });

    const afterNestedBlock = evaluateLevelCompilationResult('tutorial-1', 'solution', {
      exitCode: 0,
      source: '/- outer /- inner -/ -/\ntheorem tutorial_1 : x = x := by sorry',
    });
    expect(afterNestedBlock.ok).toBe(false);
    expect(afterNestedBlock.reason).toContain('sorry');

    const afterLineComment = evaluateLevelCompilationResult('tutorial-1', 'solution', {
      exitCode: 0,
      source: '-- comment\ntheorem tutorial_1 : x = x := by sorry',
    });
    expect(afterLineComment.ok).toBe(false);
    expect(afterLineComment.reason).toContain('sorry');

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

  it('为每个 NNG 关卡同时展开 zh 与 en 的 starter 与 solution 编译用例', () => {
    const cases = buildNngLevelCases([
      {
        slug: 'tutorial-1',
        starter: { zh: '-- zh\ntheorem t := by sorry', en: '-- en\ntheorem t := by sorry' },
        solution: { zh: '-- zh\ntheorem t := by rfl', en: '-- en\ntheorem t := by rfl' },
      },
    ]);
    expect(cases).toEqual([
      {
        slug: 'tutorial-1',
        lang: 'zh',
        kind: 'starter',
        fileName: 'tutorial-1_starter_zh.lean',
        source: '-- zh\ntheorem t := by sorry',
      },
      {
        slug: 'tutorial-1',
        lang: 'zh',
        kind: 'solution',
        fileName: 'tutorial-1_sol_zh.lean',
        source: '-- zh\ntheorem t := by rfl',
      },
      {
        slug: 'tutorial-1',
        lang: 'en',
        kind: 'starter',
        fileName: 'tutorial-1_starter_en.lean',
        source: '-- en\ntheorem t := by sorry',
      },
      {
        slug: 'tutorial-1',
        lang: 'en',
        kind: 'solution',
        fileName: 'tutorial-1_sol_en.lean',
        source: '-- en\ntheorem t := by rfl',
      },
    ]);
  });
});
