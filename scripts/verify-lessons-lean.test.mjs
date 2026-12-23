// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildLessonCases,
  evaluateLessonCompilationResult,
  findUnexpectedWarning,
} from './verify-lessons-lean.mjs';

describe('课程真 Lean 编译结果判定（verify-lessons-lean）', () => {
  it('练习骨架必须包含 sorry 且退出码为 0，代码块允许教学 sorry 但禁止其他警告', () => {
    expect(
      evaluateLessonCompilationResult('zh:intro:starter', 'starter', {
        exitCode: 0,
        stderr: "warning: declaration uses 'sorry'",
        source: 'theorem demo : True := by\n  sorry\n',
      }),
    ).toEqual({ ok: true });

    expect(
      evaluateLessonCompilationResult('zh:intro:starter', 'starter', {
        exitCode: 0,
        source: 'theorem demo : True := by\n  trivial\n',
      }).ok,
    ).toBe(false);

    expect(
      evaluateLessonCompilationResult('zh:intro:starter', 'starter', {
        exitCode: 0,
        source: '-- sorry in comment\ntheorem demo : True := by\n  trivial\n',
      }).ok,
    ).toBe(false);

    expect(
      evaluateLessonCompilationResult('zh:intro:starter', 'starter', {
        exitCode: 0,
        source: '/- outer /- sorry -/ still comment -/\ntheorem demo : True := by\n  trivial\n',
      }).ok,
    ).toBe(false);

    expect(
      evaluateLessonCompilationResult('zh:intro:starter', 'starter', {
        exitCode: 0,
        source: 'def note := "sorry"\ntheorem demo : True := by\n  trivial\n',
      }).ok,
    ).toBe(false);

    expect(
      evaluateLessonCompilationResult('zh:intro:starter', 'starter', {
        exitCode: 0,
        stderr: "warning: declaration uses 'sorry'",
        source: '/- outer /- inner -/ -/\ntheorem demo : True := by\n  sorry\n',
      }),
    ).toEqual({ ok: true });

    expect(
      evaluateLessonCompilationResult('zh:intro:code-1', 'code', {
        exitCode: 0,
        stderr: "demo.lean:1:0: warning: unused variable 'x'",
        source: 'def demo (x : Nat) : Nat := 1',
      }).ok,
    ).toBe(false);

    expect(
      evaluateLessonCompilationResult('zh:intro:code-1', 'code', {
        exitCode: 1,
        stderr: 'demo.lean:1:8: error: `and_self` has already been declared',
        source: 'theorem and_self : True := trivial',
      }).ok,
    ).toBe(false);

    expect(findUnexpectedWarning("foo.lean:2:0: warning: declaration uses 'sorry'")).toBe(
      undefined,
    );
  });

  it('将双语课程展开为 code 与 starter 片段并保留 requires 元数据', () => {
    const cases = buildLessonCases({
      zh: [
        {
          slug: 'demo-lesson',
          requires: ['std'],
          blocks: [
            { kind: 'p', text: 'text' },
            { kind: 'code', code: '#eval 1 + 1' },
          ],
          exercise: { starter: 'theorem t : True := by sorry' },
        },
      ],
      en: [
        {
          slug: 'demo-lesson',
          blocks: [{ kind: 'code', code: '#eval 2 + 2' }],
        },
      ],
    });

    expect(cases).toHaveLength(3);
    expect(cases[0]).toMatchObject({
      id: 'zh:demo-lesson:code-1',
      kind: 'code',
      requires: ['std'],
    });
    expect(cases[1]).toMatchObject({
      id: 'zh:demo-lesson:starter',
      kind: 'starter',
      requires: ['std'],
    });
    expect(cases[2]).toMatchObject({
      id: 'en:demo-lesson:code-1',
      kind: 'code',
      requires: [],
    });
  });

  it('空课程数组显式抛错', () => {
    expect(() => buildLessonCases({ zh: [] })).toThrow(/缺少课程数据/);
  });
});
