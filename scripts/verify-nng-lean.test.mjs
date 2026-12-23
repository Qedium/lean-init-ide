// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  appendPrintAxioms,
  buildNngLevelCases,
  evaluateAxiomAudit,
  evaluateLevelCompilationResult,
  extractPreludeAxiomNames,
} from './verify-nng-lean.mjs';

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

  it('extractPreludeAxiomNames 与 appendPrintAxioms 正确提取前导公理并追加检查语句', () => {
    const prelude = [
      '-- axiom commented_out : False',
      'axiom prev_add_zero (n : MyNat) : n + 0 = n',
      'axiom _root_.«prev lemma» : True',
      '/- axiom nested_comment : False -/',
    ].join('\n');
    expect([...extractPreludeAxiomNames(prelude)]).toEqual(['prev_add_zero', '«prev lemma»']);
    expect([...extractPreludeAxiomNames('')]).toEqual([]);

    expect(appendPrintAxioms('theorem t : True := trivial', ['t', '_root_.u'])).toBe(
      'theorem t : True := trivial\n#print axioms _root_.t\n#print axioms _root_.u\n',
    );
    expect(appendPrintAxioms('theorem t : True := trivial', [])).toBe(
      'theorem t : True := trivial',
    );
  });

  it('evaluateAxiomAudit 仅放行标准公理及显式前导公理，拒绝 sorryAx/ofReduceBool/trustCompiler/缺失或重复输出', () => {
    expect(
      evaluateAxiomAudit(
        'add-1',
        "'add_zero' depends on axioms: [propext, Classical.choice, Quot.sound]\n",
        ['add_zero'],
      ),
    ).toEqual({ ok: true });

    expect(
      evaluateAxiomAudit('add-1', "'_root_.add_zero' does not depend on any axioms\n", [
        'add_zero',
      ]),
    ).toEqual({ ok: true });

    expect(
      evaluateAxiomAudit(
        'add-2',
        "'add_succ' depends on axioms: [propext, prev_add_zero]\n",
        ['add_succ'],
        { allowedExtraAxioms: new Set(['prev_add_zero']) },
      ),
    ).toEqual({ ok: true });

    const extraBad = evaluateAxiomAudit(
      'add-2',
      "'add_succ' depends on axioms: [prev_add_zero, custom_cheat]\n",
      ['add_succ'],
      { allowedExtraAxioms: new Set(['prev_add_zero']) },
    );
    expect(extraBad.ok).toBe(false);
    expect(extraBad.reason).toContain('custom_cheat');

    for (const badAx of ['sorryAx', 'Lean.ofReduceBool', 'Lean.trustCompiler', 'myCustomAxiom']) {
      const res = evaluateAxiomAudit('t', `'t' depends on axioms: [propext, ${badAx}]\n`, ['t']);
      expect(res.ok).toBe(false);
      expect(res.reason).toContain(badAx);
    }

    expect(evaluateAxiomAudit('t', "'t' does not depend on any axioms", []).ok).toBe(false);
    expect(evaluateAxiomAudit('t', '', ['t']).ok).toBe(false);
    expect(evaluateAxiomAudit('t', "'other' does not depend on any axioms\n", ['t']).ok).toBe(
      false,
    );
    expect(
      evaluateAxiomAudit(
        't',
        "'t' does not depend on any axioms\n't' does not depend on any axioms\n",
        ['t'],
      ).ok,
    ).toBe(false);
  });
});
