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

  it.each([
    ['x ∈ A', 'x 属于 A', 'x is an element of A'],
    ['A ⊆ B', 'A 是 B 的子集', 'A is a subset of B'],
    ['x ∈ A ∪ B', 'A 与 B 的并集', 'the union of A and B'],
    ['x ∈ A ∩ B', 'A 与 B 的交集', 'the intersection of A and B'],
    ['x ∈ Aᶜ', 'A 的补集', 'the complement of A'],
    ['A ∩ B = ∅', '等于 空集', 'equals the empty set'],
    ['x ∈ (A ∪ B) ∩ C', '(A 与 B 的并集) 与 C 的交集', '(the union of A and B) and C'],
    ['(x ∈ A)', 'x 属于 A', 'x is an element of A'],
  ])('explains the set relation %s without altering its original text', (target, zh, en) => {
    const card = { objects: ['A B C : Set α'], assumptions: [`h : ${target}`], target };
    for (const [locale, text] of [
      ['zh', zh],
      ['en', en],
    ] as const) {
      const translated = translateGoalCardToPlain(card, locale);
      expect(translated.target.plain).toContain(text);
      expect(translated.target.raw).toBe(target);
      expect(translated.assumptions[0]?.plain).toContain(text);
      expect(translated.assumptions[0]?.raw).toBe(`h : ${target}`);
    }
  });

  it('understands the Init-only set game’s actual predicate and subset forms', () => {
    const objects = ['α : Type', 's t : MySet α', 'x : α'];
    const assumptions = ['hx : MySet.empty x', 'hs : s x'];
    const en = translateGoalCardToPlain(
      { objects, assumptions, target: 'MySet.subset MySet.empty (MySet.union s t)' },
      'en',
    );
    expect(en.objects[1]?.plain).toBe('Given set(s) s, t');
    expect(en.target.plain).toContain('the empty set is a subset of (the union of s and t)');
    expect(en.assumptions[0]?.plain).toContain('x is an element of the empty set');
    expect(en.assumptions[1]?.plain).toContain('x is an element of s');
    const zh = translateGoalCardToPlain(
      { objects, assumptions, target: 'MySet.inter s t x' },
      'zh',
    );
    expect(zh.target.plain).toContain('x 属于 s 与 t 的交集');
  });

  it('keeps the outer logical connective and does not interpret nested symbols as the goal', () => {
    const explain = (target: string): string =>
      translateGoalCardToPlain({ objects: [], assumptions: [], target }, 'en').target.plain;
    expect(explain('(x ∈ A ↔ x ∈ B) → P')).toBe('Prove that (x ∈ A ↔ x ∈ B) implies P (try intro)');
    expect(explain('P → Q → R')).toBe('Prove that P implies Q → R (try intro)');
    expect(explain('P ∧ Q ∨ R')).toContain('at least one branch');
    expect(explain('¬ (x ∈ A)')).toBe(
      'Prove that (x is an element of A) does not hold (try intro)',
    );
    expect(explain('P "x ∈ A"')).toBe('Prove: P "x ∈ A"');
    expect(explain('P «x ∈ A»')).toBe('Prove: P «x ∈ A»');
    expect(explain('CustomPred (x ∈ A)')).toBe('Prove: CustomPred (x ∈ A)');
  });
});
