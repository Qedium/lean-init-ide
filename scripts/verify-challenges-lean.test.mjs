// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  collectChallengeCodeTasks,
  evaluateChallengeCompilationResult,
} from './verify-challenges-lean.mjs';

const run = (slug, kind, overrides = {}) =>
  evaluateChallengeCompilationResult(slug, kind, {
    exitCode: 0,
    stdout: '',
    stderr: '',
    source: '',
    ...overrides,
  });

describe('挑战真 Lean 门禁判定', () => {
  it('禁止 Mathlib / Lake / Std，允许 Init 战术', () => {
    expect(run('x', 'solution', { source: 'import Mathlib' }).ok).toBe(false);
    expect(run('x', 'solution', { source: 'import Std.Data.HashMap' }).ok).toBe(false);
    expect(run('x', 'solution', { source: 'theorem x : 1 = 1 := by decide' }).ok).toBe(true);
  });

  it('参考解法与出招卡禁止 sorry', () => {
    expect(run('x', 'solution', { source: 'theorem x : True := by sorry' }).ok).toBe(false);
    expect(run('x', 'tactic', { source: 'theorem x : True := by sorry' }).ok).toBe(false);
    expect(run('x', 'solution', { source: 'theorem x : True := trivial' }).ok).toBe(true);
  });

  it('allowSorry 只放行显式声明的模板，错误诊断仍然失败', () => {
    expect(
      run('x', 'starter', { source: 'theorem x : True := by sorry', allowSorry: true }).ok,
    ).toBe(true);
    expect(
      run('x', 'starter', {
        source: 'theorem x : True := by sorry',
        allowSorry: true,
        exitCode: 1,
        stderr: 'x.lean:1:0: error: unknown identifier',
      }).ok,
    ).toBe(false);
  });

  it('判假题的反例模板必须零 sorry，判真题的错误立场允许 sorry', () => {
    const challenge = (correct) => ({
      slug: 'demo',
      mode: 'verdict',
      starter: { zh: '', en: '' },
      solution: { zh: '', en: '' },
      verdict: { correct, wrong: 'other' },
      verdictBranches: {
        trueStarter: { zh: '', en: '' },
        falseStarter: { zh: '', en: '' },
      },
      tactics: [],
    });
    const falseBranch = (correct) =>
      collectChallengeCodeTasks([challenge(correct)]).find(
        (task) => task.kind === 'falseStarter' && task.locale === 'zh',
      );
    expect(falseBranch('verdict_false').allowSorry).toBe(false);
    expect(falseBranch('verdict_true').allowSorry).toBe(true);
  });
});
