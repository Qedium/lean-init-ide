import { describe, expect, it } from 'vitest';
import { getLemmaDoc } from './nng-lemma-docs';
import { nngLevelBySlug } from './nng-levels';
import {
  applyCandidateStep,
  assembleProofFromSteps,
  buildLemmaRewrite,
  evaluateTypewriterStep,
  explainNngStepError,
  extractTheoremHeader,
  extractUnsolvedGoal,
  parseGoalCard,
  parseGoalCards,
  resolveTacticInventoryAction,
  safeApplyEditorSnippet,
} from './nng-typewriter';

describe('NNG 单步护航（Typewriter）状态机', () => {
  const lvl1 = nngLevelBySlug('tutorial-1')!;
  const lvl2 = nngLevelBySlug('tutorial-2')!;
  const add1 = nngLevelBySlug('addition-1')!;
  const pow9 = nngLevelBySlug('power-9')!;

  it('提取定理头并按步拼装带 sorry 或多行归纳的证明文本', () => {
    const header = extractTheoremHeader(lvl1.starter.zh);
    expect(header).toBe('theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by');
    expect(assembleProofFromSteps(header, [])).toBe(`${header}\n  sorry\n`);
    expect(assembleProofFromSteps(header, ['rfl'])).toBe(`${header}\n  rfl\n`);
    expect(buildLemmaRewrite('add_zero', false)).toBe('rw [add_zero]');
    expect(buildLemmaRewrite('h', true)).toBe('rw [← h]');
  });

  it('连点两次 rfl 会被判定为重复并安全阻止', () => {
    const header = extractTheoremHeader(lvl1.starter.zh);
    const first = applyCandidateStep(header, [], 'rfl');
    expect(first.duplicate).toBe(false);
    expect(first.nextSteps).toEqual(['rfl']);

    const second = applyCandidateStep(header, first.nextSteps, 'rfl');
    expect(second.duplicate).toBe(true);
    expect(second.nextSteps).toEqual(['rfl']);
  });

  it('存在未填 induction sorry 占位时，下一条策略优先填入分支占位而不是错位追加', () => {
    const header = extractTheoremHeader(add1.starter.zh);
    const step1 = applyCandidateStep(
      header,
      [],
      'induction n with\n| zero => rw [add_zero]\n| succ d hd => sorry',
    );
    expect(step1.duplicate).toBe(false);
    const step2 = applyCandidateStep(header, step1.nextSteps, 'rw [add_succ, hd]');
    expect(step2.nextSteps).toEqual([
      'induction n with\n| zero => rw [add_zero]\n| succ d hd => rw [add_succ, hd]',
    ]);
    expect(step2.code).not.toContain('sorry');
  });

  it('仅含 unsolved goals 诊断时允许推进并抽取最新 Goal；含策略失败时安全拒收', () => {
    const header = extractTheoremHeader(pow9.starter.zh);
    const { nextSteps, code } = applyCandidateStep(header, [], 'rw [pow_two]');
    expect(nextSteps).toHaveLength(1);

    const unsolvedOnly = [
      {
        severity: 1,
        message: 'unsolved goals\na b : MyNat\n⊢ (a + b) * (a + b) = a * a + 2 * a * b + b * b',
      },
    ];
    expect(extractUnsolvedGoal(unsolvedOnly)).toContain('⊢ (a + b) * (a + b)');

    const progressed = evaluateTypewriterStep(
      pow9,
      'rw [pow_two]',
      code,
      unsolvedOnly,
      'zh',
      (t) => `forbidden:${t}`,
      (t) => `locked:${t}`,
    );
    expect(progressed).toEqual({
      kind: 'progressed',
      goalText: 'a b : MyNat\n⊢ (a + b) * (a + b) = a * a + 2 * a * b + b * b',
    });

    const rwFailed = [
      { severity: 1, message: "tactic 'rewrite' failed, did not find instance of the pattern" },
    ];
    const rejected = evaluateTypewriterStep(
      lvl2,
      'rw [h]',
      `${extractTheoremHeader(lvl2.starter.zh)}\n  rw [h]\n`,
      rwFailed,
      'zh',
      (t) => `forbidden:${t}`,
      (t) => `locked:${t}`,
    );
    expect(rejected.kind).toBe('rejected');
    if (rejected.kind === 'rejected') {
      expect(rejected.reason).toBe('tactic-error');
      expect(rejected.message).toContain('反向');
    }
  });

  it('零报错且无 sorry 时判定为通关，使用禁用/未解锁策略时拦截并提示', () => {
    const cleared = evaluateTypewriterStep(
      lvl1,
      'rfl',
      lvl1.solution.zh,
      [],
      'zh',
      (t) => `forbidden:${t}`,
      (t) => `locked:${t}`,
    );
    expect(cleared).toEqual({ kind: 'cleared', codeChars: 3 });

    const simpAttempt = evaluateTypewriterStep(
      lvl1,
      'simp',
      `${extractTheoremHeader(lvl1.starter.zh)}\n  simp\n`,
      [],
      'en',
      (t) => `forbidden:${t}`,
      (t) => `locked:${t}`,
    );
    expect(simpAttempt).toEqual({
      kind: 'rejected',
      reason: 'locked-tactic',
      message: 'locked:simp',
    });
  });

  it('自由编辑模式防呆写入阻止连续点击同一行代码，且错误翻译覆盖常见新手坑', () => {
    const s1 = safeApplyEditorSnippet('theorem t : True := by\n  sorry\n', 'rfl');
    expect(s1.changed).toBe(true);
    const s2 = safeApplyEditorSnippet(s1.code, 'rfl');
    expect(s2.changed).toBe(false);

    // 注释和字符串里提到 sorry 时不得误替换，只替换真实代码中的 sorry
    const commentedSorry = `-- 提示：不要保留 sorry\n/- 块注释里的 sorry -/\ntheorem t : True := by\n  sorry\n`;
    const s3 = safeApplyEditorSnippet(commentedSorry, 'trivial');
    expect(s3.changed).toBe(true);
    expect(s3.code).toContain('-- 提示：不要保留 sorry');
    expect(s3.code).toContain('/- 块注释里的 sorry -/');
    expect(s3.code).toContain('  trivial');
    expect(s3.code).not.toMatch(/^\s*sorry\s*$/m);

    expect(
      explainNngStepError([{ severity: 1, message: "tactic 'rfl' failed" }], 'rfl', 'en'),
    ).toContain('not equal yet');
    expect(
      explainNngStepError([{ severity: 1, message: "tactic 'rfl' failed" }], 'rfl', 'zh', ['rfl']),
    ).toContain('两边完全一致');
    expect(
      explainNngStepError(
        [{ severity: 1, message: 'failed to synthesize instance of type class' }],
        'rfl',
        'zh',
      ),
    ).toContain('failed to synthesize instance of type class');
    expect(getLemmaDoc('add_zero').sig).toBe('a + 0 = a');
    expect(getLemmaDoc('custom_lemma').name).toBe('custom_lemma');
  });

  it('parseGoalCard 拆分 Objects / Assumptions / Target 且 Tactics 图鉴动作分派准确', () => {
    expect(
      parseGoalCard('x y : MyNat\nh : y = x + 7\ncase succ\nhd : x = 0\n⊢ 2 * y = 2 * (x + 7)'),
    ).toEqual({
      objects: ['x y : MyNat'],
      assumptions: ['h : y = x + 7', 'case succ', 'hd : x = 0'],
      target: '2 * y = 2 * (x + 7)',
    });
    expect(parseGoalCard('')).toEqual({ objects: [], assumptions: [], target: '' });
    expect(parseGoalCard('a = b')).toEqual({ objects: [], assumptions: [], target: 'a = b' });

    expect(resolveTacticInventoryAction('rfl', lvl1)).toEqual({ mode: 'submit', value: 'rfl' });
    expect(resolveTacticInventoryAction('symm', lvl1)).toEqual({ mode: 'submit', value: 'symm' });
    expect(resolveTacticInventoryAction('rw_rev', lvl2)).toEqual({ mode: 'toggle-reverse' });
    expect(resolveTacticInventoryAction('rw', lvl2)).toEqual({ mode: 'prefill', value: 'rw []' });
    expect(resolveTacticInventoryAction('induction', add1)).toEqual({
      mode: 'submit',
      value: expect.stringMatching(/^induction\b/),
    });
    expect(resolveTacticInventoryAction('induction', lvl1)).toEqual({
      mode: 'prefill',
      value: 'induction n with d hd',
    });

    expect(
      parseGoalCards(
        'case zero\n⊢ 0 + 0 = 0\n\ncase succ\nd : ℕ\nhd : 0 + d = d\n⊢ 0 + d.succ = d.succ',
      ),
    ).toEqual([
      { caseName: 'case zero', objects: [], assumptions: [], target: '0 + 0 = 0' },
      {
        caseName: 'case succ',
        objects: ['d : ℕ'],
        assumptions: ['hd : 0 + d = d'],
        target: '0 + d.succ = d.succ',
      },
    ]);
  });

  it('兼容 Lean 4.36 反引号 rewrite 报错、跨行 ⊢ 目标解析，并拒绝空目标或夹带失败的诊断', () => {
    // 跨行/空行 `⊢` 绝不切成光秃秃空目标
    expect(parseGoalCards('m : ℕ\n⊢\n\n  m * succ 0 = m')).toEqual([
      { objects: ['m : ℕ'], assumptions: [], target: 'm * succ 0 = m' },
    ]);

    // 空 `⊢` 目标绝不作为合法剩余目标返回
    expect(extractUnsolvedGoal([{ severity: 1, message: 'unsolved goals\nm : ℕ\n⊢' }])).toBeNull();

    // Lean 4.36 反引号 `Tactic `rewrite` failed: Did not find an occurrence` 正确识别为拒收
    const mul1 = nngLevelBySlug('multiplication-1')!;
    const lean436RewriteErr = [
      {
        severity: 1,
        message:
          'Tactic `rewrite` failed: Did not find an occurrence of the pattern\n  2\nin the target expression\n  m * 1 = m',
      },
      { severity: 1, message: 'unsolved goals\nm : ℕ\n⊢ m * 1 = m' },
    ];
    const rejected = evaluateTypewriterStep(
      mul1,
      'rw [two_eq_succ_one]',
      `${extractTheoremHeader(mul1.starter.zh)}\n  rw [two_eq_succ_one]\n`,
      lean436RewriteErr,
      'zh',
      (t) => `forbidden:${t}`,
      (t) => `locked:${t}`,
    );
    expect(rejected.kind).toBe('rejected');
    if (rejected.kind === 'rejected') {
      expect(rejected.message).toContain('未在当前目标里找到可替换的模式');
    }

    // 即使混入 severity 2/3 或合并消息里的 rewrite 失败信号也绝不误判为推进
    const mixedDiag = [
      {
        severity: 1,
        message:
          'unsolved goals\nTactic `rewrite` failed: Did not find an occurrence of the pattern',
      },
    ];
    const rejectedMixed = evaluateTypewriterStep(
      mul1,
      'rw [two_eq_succ_one]',
      `${extractTheoremHeader(mul1.starter.zh)}\n  rw [two_eq_succ_one]\n`,
      mixedDiag,
      'zh',
      (t) => `forbidden:${t}`,
      (t) => `locked:${t}`,
    );
    expect(rejectedMixed.kind).toBe('rejected');
  });
});
