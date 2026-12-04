// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { collectLessonCodeTasks, evaluateLessonCompilationResult } from './verify-lessons-lean.mjs';

const run = (slug, kind, overrides = {}) =>
  evaluateLessonCompilationResult(slug, kind, {
    exitCode: 0,
    stdout: '',
    stderr: '',
    source: '',
    ...overrides,
  });

describe('课程真 Lean 门禁判定', () => {
  it('starter 必须保留 sorry 且零错误', () => {
    expect(run('first-proof', 'starter', { source: 'theorem x : 1 = 1 := by sorry' }).ok).toBe(
      true,
    );
    expect(run('first-proof', 'starter', { source: 'theorem x : 1 = 1 := rfl' }).ok).toBe(false);
    expect(
      run('first-proof', 'starter', {
        source: 'theorem x : 1 = 1 := by sorry',
        exitCode: 1,
        stderr: 'x.lean:1:0: error: type mismatch',
      }).ok,
    ).toBe(false);
  });

  it('正文默认禁止 sorry，但 math-axioms 允许演示 sorryAx', () => {
    expect(run('first-proof', 'code', { source: 'theorem x : 1 = 1 := by sorry' }).ok).toBe(false);
    expect(run('math-axioms', 'code', { source: 'theorem x : 1 = 2 := by sorry' }).ok).toBe(true);
  });

  it('错误诊断与非零退出都显式失败', () => {
    expect(
      run('first-proof', 'code', {
        source: 'theorem x : 1 = 1 := rfl',
        exitCode: 1,
        stderr: 'x.lean:1:0: error: unknown identifier',
      }).ok,
    ).toBe(false);
    expect(
      run('first-proof', 'code', {
        source: 'theorem x : 1 = 1 := rfl',
        stdout: 'warning: declaration uses sorry',
      }).ok,
    ).toBe(false);
  });

  it('收集每篇课程的正文代码块与练习骨架', () => {
    const tasks = collectLessonCodeTasks([
      {
        slug: 'demo',
        blocks: [
          { kind: 'p', text: 'hi' },
          { kind: 'code', code: '#eval 1 + 1' },
          { kind: 'goal', text: '⊢ 1 = 1' },
        ],
        exercise: { starter: 'theorem x : True := by sorry' },
      },
      { slug: 'no-exercise', blocks: [{ kind: 'code', code: '#check Nat' }] },
    ]);
    expect(tasks).toEqual([
      { slug: 'demo', kind: 'code', label: 'demo/block-2', source: '#eval 1 + 1' },
      {
        slug: 'demo',
        kind: 'starter',
        label: 'demo/starter',
        source: 'theorem x : True := by sorry',
      },
      { slug: 'no-exercise', kind: 'code', label: 'no-exercise/block-1', source: '#check Nat' },
    ]);
  });
});
