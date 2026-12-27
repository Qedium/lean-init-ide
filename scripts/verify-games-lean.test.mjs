// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { evaluateGameCompilationResult } from './verify-games-lean.mjs';

describe('game verification compilation result evaluation (verify-games-lean)', () => {
  it('requires sorry and exitCode 0 for starter snippets', () => {
    expect(
      evaluateGameCompilationResult('set-union-comm', 'starter', {
        exitCode: 0,
        stderr: "warning: declaration uses 'sorry'",
        source: 'theorem set_union_comm : True := by\n  sorry\n',
      }),
    ).toEqual({ ok: true });

    const missingSorry = evaluateGameCompilationResult('set-union-comm', 'starter', {
      exitCode: 0,
      source: 'theorem set_union_comm : True := by\n  trivial\n',
    });
    expect(missingSorry.ok).toBe(false);
    expect(missingSorry.reason).toContain('sorry');

    const compileFail = evaluateGameCompilationResult('set-union-comm', 'starter', {
      exitCode: 1,
      stderr: 'level.lean:2:2: error: invalid atom',
      source: 'theorem set_union_comm : True := by\n  sorry\n',
    });
    expect(compileFail.ok).toBe(false);
    expect(compileFail.reason).toContain('invalid atom');
  });

  it('rejects sorry, errors, and warnings in solution snippets', () => {
    expect(
      evaluateGameCompilationResult('logic-mp', 'solution', {
        exitCode: 0,
        source: 'theorem logic_mp : True := trivial\n',
      }),
    ).toEqual({ ok: true });

    const withSorry = evaluateGameCompilationResult('logic-mp', 'solution', {
      exitCode: 0,
      source: 'theorem logic_mp : True := by sorry\n',
    });
    expect(withSorry.ok).toBe(false);
    expect(withSorry.reason).toContain('sorry');

    const withWarning = evaluateGameCompilationResult('logic-mp', 'solution', {
      exitCode: 0,
      stderr: "warning: unused variable 'x'",
      source: 'theorem logic_mp (x : Nat) : True := trivial\n',
    });
    expect(withWarning.ok).toBe(false);
    expect(withWarning.reason).toContain('Lean 警告');

    const withFileWarning = evaluateGameCompilationResult('logic-mp', 'solution', {
      exitCode: 0,
      stderr: "logic-mp.lean:3:4: warning: unused variable 'x'",
      source: 'theorem logic_mp (x : Nat) : True := trivial\n',
    });
    expect(withFileWarning.ok).toBe(false);
    expect(withFileWarning.reason).toContain("logic-mp.lean:3:4: warning: unused variable 'x'");

    const withError = evaluateGameCompilationResult('logic-mp', 'solution', {
      exitCode: 1,
      stderr: 'logic-mp.lean:1:0: error: type mismatch',
      source: 'theorem logic_mp : True := trivial\n',
    });
    expect(withError.ok).toBe(false);
    expect(withError.reason).toContain('type mismatch');
  });

  it('enforces #print axioms allowlist while honoring allowedExtraAxioms from prelude', () => {
    expect(
      evaluateGameCompilationResult('logic-and', 'solution', {
        exitCode: 0,
        stdout: "'logic_and' depends on axioms: [propext, prev_level_ax]\n",
        source: 'theorem logic_and : True := trivial\n',
        expectedTargets: ['logic_and'],
        allowedExtraAxioms: new Set(['prev_level_ax']),
      }),
    ).toEqual({ ok: true });

    const badAxiom = evaluateGameCompilationResult('logic-and', 'solution', {
      exitCode: 0,
      stdout: "'logic_and' depends on axioms: [propext, Lean.trustCompiler]\n",
      source: 'theorem logic_and : True := trivial\n',
      expectedTargets: ['logic_and'],
      allowedExtraAxioms: new Set(['prev_level_ax']),
    });
    expect(badAxiom.ok).toBe(false);
    expect(badAxiom.reason).toContain('Lean.trustCompiler');
  });
});
