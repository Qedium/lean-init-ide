// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildChallengeCases,
  evaluateChallengeCompilationResult,
} from './verify-challenges-lean.mjs';

describe('挑战真 Lean 编译结果判定（verify-challenges-lean）', () => {
  it('solution 要求零 sorry、零报错、零警告', () => {
    expect(
      evaluateChallengeCompilationResult('zh:add-comm:solution', 'solution', {
        exitCode: 0,
        source: 'theorem demo : 1 = 1 := rfl',
      }),
    ).toEqual({ ok: true });

    expect(
      evaluateChallengeCompilationResult('zh:add-comm:solution', 'solution', {
        exitCode: 0,
        stderr: "foo.lean:1:0: warning: unused variable 'x'",
        source: 'theorem demo (x : Nat) : 1 = 1 := rfl',
      }).ok,
    ).toBe(false);

    expect(
      evaluateChallengeCompilationResult('zh:add-comm:solution', 'solution', {
        exitCode: 0,
        source: 'theorem demo : 1 = 1 := by sorry',
      }).ok,
    ).toBe(false);
  });

  it('启用 expectedTargets 时校验 #print axioms 公理白名单并拒收非标准公理', () => {
    expect(
      evaluateChallengeCompilationResult('zh:add-comm:solution', 'solution', {
        exitCode: 0,
        stdout: "'demo' does not depend on any axioms\n",
        source: 'theorem demo : 1 = 1 := rfl',
        expectedTargets: ['demo'],
      }),
    ).toEqual({ ok: true });

    const badAxiom = evaluateChallengeCompilationResult('zh:add-comm:solution', 'solution', {
      exitCode: 0,
      stdout: "'demo' depends on axioms: [propext, Lean.trustCompiler]\n",
      source: 'theorem demo : 1 = 1 := rfl',
      expectedTargets: ['demo'],
    });
    expect(badAxiom.ok).toBe(false);
    expect(badAxiom.reason).toContain('Lean.trustCompiler');

    const missing = evaluateChallengeCompilationResult('zh:add-comm:solution', 'solution', {
      exitCode: 0,
      stdout: '',
      source: 'theorem demo : 1 = 1 := rfl',
      expectedTargets: ['demo'],
    });
    expect(missing.ok).toBe(false);
    expect(missing.reason).toContain('未解析到');
  });

  it('仅允许指定的判假分支占位模板出现 decide 反例拒收', () => {
    expect(
      evaluateChallengeCompilationResult('zh:nat-sub-trap:verdict-false', 'verdict-branch', {
        exitCode: 1,
        stderr: 'x.lean:7:2: error: Tactic `decide` proved that the proposition is false',
        source: 'theorem verdict_false : False := by decide',
      }),
    ).toEqual({ ok: true });

    expect(
      evaluateChallengeCompilationResult('zh:double-negation:verdict-false', 'verdict-branch', {
        exitCode: 1,
        stderr: 'x.lean:7:2: error: Tactic `decide` proved that the proposition is false',
        source: 'theorem verdict_false : False := by decide',
      }).ok,
    ).toBe(false);
  });

  it('展开 starter、solution、verdictBranches 与 set-code 出招卡', () => {
    const cases = buildChallengeCases([
      {
        slug: 'demo',
        mode: 'verdict',
        starter: { zh: 's-zh', en: 's-en' },
        solution: { zh: 'sol-zh', en: 'sol-en' },
        verdictBranches: {
          trueStarter: { zh: 't-zh', en: 't-en' },
          falseStarter: { zh: 'f-zh', en: 'f-en' },
        },
        tactics: [
          { action: 'set-code', insert: { zh: 'tac-zh', en: 'tac-en' } },
          { action: 'replace-sorry', insert: { zh: 'skip-zh', en: 'skip-en' } },
        ],
      },
    ]);

    expect(cases).toHaveLength(10);
    expect(cases.filter((c) => c.kind === 'tactic')).toHaveLength(2);
    expect(cases.filter((c) => c.kind === 'verdict-branch')).toHaveLength(4);
  });

  it('空挑战数组显式抛错', () => {
    expect(() => buildChallengeCases([])).toThrow(/缺少关卡数据/);
  });
});
