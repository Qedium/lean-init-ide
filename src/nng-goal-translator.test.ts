import { beforeEach, describe, expect, it } from 'vitest';
import {
  readGoalDisplayMode,
  translateGoalCardToPlain,
  writeGoalDisplayMode,
} from './nng-goal-translator';

describe('NNG Goal 小白直觉模式翻译器（nng-goal-translator）', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('读写 Goal 显示模式，默认 plain 且可切至 lean', () => {
    expect(readGoalDisplayMode()).toBe('plain');
    writeGoalDisplayMode('lean');
    expect(readGoalDisplayMode()).toBe('lean');
    writeGoalDisplayMode('plain');
    expect(readGoalDisplayMode()).toBe('plain');
  });

  it('翻译自然数归纳分支、对象、已知等式与目标为通俗中/英文', () => {
    const zh = translateGoalCardToPlain(
      {
        caseName: 'case succ',
        objects: ['d : ℕ', 'A : Set α', 'P : Prop', 'X : Type', 'f : ℕ → ℕ'],
        assumptions: [
          'hd : 0 + d = d',
          'h1 : P → Q',
          'h2 : P ∧ Q',
          'h3 : P ∨ Q',
          'h4 : ∀ x, x = x',
          'h5 : ∃ x, x = 0',
          'h6 : a ≠ b',
          'h7 : a ≤ b',
          'h8 : ¬P',
          'h9 : P ↔ Q',
          'h10 : CustomPred a',
        ],
        target: '0 + succ d = succ d',
      },
      'zh',
    );
    expect(zh.caseBanner?.plain).toContain('递推步骤');
    expect(zh.objects.map((o) => o.plain)).toEqual([
      '已知变量 d 是自然数',
      '已知集合 A',
      '已知命题 P',
      '已知类型 X',
      '已知变量 f（类型为 ℕ → ℕ）',
    ]);
    expect(zh.assumptions[0]?.plain).toContain('rw [hd]');
    expect(zh.assumptions[1]?.plain).toContain('只要有 P');
    expect(zh.target.plain).toContain('左边 0 + succ d 等于右边 succ d');
    expect(zh.target.raw).toBe('0 + succ d = succ d');

    const en = translateGoalCardToPlain(
      {
        caseName: 'case zero',
        objects: ['m : MyNat'],
        assumptions: ['h : m = 0'],
        target: 'm * 1 = m',
      },
      'en',
    );
    expect(en.caseBanner?.plain).toContain('Base case');
    expect(en.objects[0]?.plain).toContain('natural number');
    expect(en.assumptions[0]?.plain).toContain('Known equality');
    expect(en.target.plain).toBe('Prove that m * 1 equals m');
  });

  it('覆盖逻辑、存在、全称、不等式与矛盾等目标语句及分支名', () => {
    const cases: Array<[string, string, string]> = [
      ['False', '矛盾', 'contradiction'],
      ['True', 'trivial', 'trivial'],
      ['∀ x, x = x', 'intro', 'intro'],
      ['∃ x, x = 0', 'use', 'witness'],
      ['P ↔ Q', 'constructor', 'constructor'],
      ['P → Q', 'intro', 'implies'],
      ['P ∧ Q', 'constructor', 'both'],
      ['P ∨ Q', 'left / right', 'branch'],
      ['a ≠ b', '不等于', 'not equal'],
      ['a ≤ b', '小于等于', 'less than or equal'],
      ['CustomGoal', 'CustomGoal', 'CustomGoal'],
    ];
    for (const [target, zhSub, enSub] of cases) {
      expect(
        translateGoalCardToPlain({ objects: [], assumptions: [], target }, 'zh').target.plain,
      ).toContain(zhSub);
      expect(
        translateGoalCardToPlain({ objects: [], assumptions: [], target }, 'en').target.plain,
      ).toContain(enSub);
    }

    expect(
      translateGoalCardToPlain(
        { caseName: 'case inl', objects: [], assumptions: [], target: 'P' },
        'zh',
      ).caseBanner?.plain,
    ).toContain('左分支');
    expect(
      translateGoalCardToPlain(
        { caseName: 'case inr', objects: [], assumptions: [], target: 'P' },
        'en',
      ).caseBanner?.plain,
    ).toContain('Right branch');
    expect(
      translateGoalCardToPlain(
        { caseName: 'case custom', objects: [], assumptions: [], target: 'P' },
        'zh',
      ).caseBanner?.plain,
    ).toContain('custom');
  });
});
