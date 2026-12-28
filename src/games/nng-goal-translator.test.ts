import { beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('覆盖空目标、False/True 以外未翻译条件、畸形符号与受限存储降级', () => {
    expect(
      translateGoalCardToPlain(
        { objects: ['bad :', ': ℕ', 'x : Prop', 'y : Type'], assumptions: [], target: '' },
        'zh',
      ),
    ).toEqual({
      objects: [
        { plain: 'bad :', raw: 'bad :' },
        { plain: ': ℕ', raw: ': ℕ' },
        { plain: '已知命题 x', raw: 'x : Prop' },
        { plain: '已知类型 y', raw: 'y : Type' },
      ],
      assumptions: [],
      target: { plain: '', raw: '' },
    });

    expect(
      translateGoalCardToPlain({ objects: [], assumptions: [], target: 'True' }, 'en').target.plain,
    ).toContain('try trivial');
    expect(
      translateGoalCardToPlain({ objects: [], assumptions: [], target: '∀ x, x = x' }, 'zh').target
        .plain,
    ).toContain('对所有取值都成立');
    expect(
      translateGoalCardToPlain({ objects: [], assumptions: [], target: '∃ x, x = 0' }, 'en').target
        .plain,
    ).toContain('try use');

    // 不成对括号/引号返回原文，不抛错；引号内转义与 «» 引用也可正常处理。
    expect(
      translateGoalCardToPlain({ objects: [], assumptions: [], target: '(a = b' }, 'en').target
        .plain,
    ).toBe('Prove: (a = b');
    expect(
      translateGoalCardToPlain({ objects: [], assumptions: [], target: 'P "a \\"b" = Q' }, 'en')
        .target.plain,
    ).toContain('P "a \\"b" equals Q');
    expect(
      translateGoalCardToPlain({ objects: [], assumptions: [], target: 'P «x = y» = Q' }, 'en')
        .target.plain,
    ).toContain('«x = y»');

    // 畸形 / 空侧运算式不误判为可翻译关系。
    expect(
      translateGoalCardToPlain({ objects: [], assumptions: [], target: '= b' }, 'en').target.plain,
    ).toBe('Prove: = b');
    expect(
      translateGoalCardToPlain({ objects: [], assumptions: [], target: '(a, b)' }, 'en').target
        .plain,
    ).toBe('Prove: a, b');
    expect(
      translateGoalCardToPlain(
        { objects: ['A : Set α'], assumptions: ['bad :'], target: 'A x' },
        'en',
      ).target.plain,
    ).toContain('x is an element of A');

    // Set 描述的否定、补集、并交、空集与无法识别应用的分支。
    expect(
      translateGoalCardToPlain(
        { objects: ['A B : MySet α', 'Z : ℕ'], assumptions: [], target: '¬(A ∪ B)' },
        'en',
      ).target.plain,
    ).toContain('(A ∪ B) does not hold');
    expect(
      translateGoalCardToPlain(
        {
          objects: ['A B : MySet α'],
          assumptions: [],
          target: 'MySet.subset (MySet.compl A) (MySet.inter A B)',
        },
        'en',
      ).target.plain,
    ).toContain('the complement of A');
    expect(
      translateGoalCardToPlain(
        { objects: ['A : MySet α'], assumptions: [], target: 'Unknown.head A B' },
        'en',
      ).target.plain,
    ).toBe('Prove: Unknown.head A B');
    expect(
      translateGoalCardToPlain(
        { objects: ['A B : Set α'], assumptions: ['h : MySet.compl A x', 'h2 : A x'], target: 'P' },
        'en',
      ).assumptions.map((item) => item.plain),
    ).toEqual([
      'Known set relation h: x is an element of the complement of A',
      'Known set relation h2: x is an element of A',
    ]);

    // 未知条件、全称/存在/等价/析取/合取/不等/小于等于/否定假设行。
    const assumptions = [
      'u : ∀ x, P x',
      'e : ∃ x, P x',
      'i : P ↔ Q',
      'o : P ∨ Q',
      'a : P ∧ Q',
      'n : P ≠ Q',
      'l : P ≤ Q',
      'g : ¬ P',
      'plain condition',
      'unknown : CustomPred x',
    ];
    const enAssumptions = translateGoalCardToPlain(
      { objects: [], assumptions, target: 'P' },
      'en',
    ).assumptions.map((item) => item.plain);
    expect(enAssumptions[0]).toContain('Known universal fact');
    expect(enAssumptions[1]).toContain('Known existential fact');
    expect(enAssumptions[2]).toContain('Known equivalence');
    expect(enAssumptions[3]).toContain('Known disjunction');
    expect(enAssumptions[4]).toContain('Known conjunction');
    expect(enAssumptions[5]).toContain('Known inequality');
    expect(enAssumptions[6]).toContain('Known order relation');
    expect(enAssumptions[7]).toContain('Known negation');
    expect(enAssumptions[8]).toBe('plain condition');
    expect(enAssumptions[9]).toBe('Known assumption unknown: CustomPred x');
    expect(
      translateGoalCardToPlain({ objects: [], assumptions, target: 'P' }, 'zh')
        .assumptions.slice(0, 2)
        .map((item) => item.plain),
    ).toEqual([expect.stringContaining('已知全称事实'), expect.stringContaining('已知存在事实')]);

    // 非集合目标行包含所有连接词与兜底分支。
    const targets: Array<[string, string, string]> = [
      ['P ∨ Q', '至少一个成立', 'at least one'],
      ['P ∧ Q', '同时成立', 'both sides'],
      ['P ≠ Q', '不等于', 'not equal to'],
      ['P ≤ Q', '小于等于', 'less than or equal to'],
      ['¬ P', '不成立', 'does not hold'],
      ['a = b', '等于右边', 'equals'],
      ['PlainGoal', '当前需要证明', 'Prove:'],
    ];
    for (const [target, zhText, enText] of targets) {
      expect(
        translateGoalCardToPlain({ objects: [], assumptions: [], target }, 'zh').target.plain,
      ).toContain(zhText);
      expect(
        translateGoalCardToPlain({ objects: [], assumptions: [], target }, 'en').target.plain,
      ).toContain(enText);
    }

    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    try {
      expect(readGoalDisplayMode()).toBe('plain');
      expect(() => writeGoalDisplayMode('lean')).not.toThrow();
    } finally {
      getSpy.mockRestore();
      setSpy.mockRestore();
    }
  });

  it('覆盖剩余分支标题/对象/补集空基与双空格应用等边界', () => {
    expect(
      translateGoalCardToPlain({ objects: [], assumptions: [], target: 'P' }, 'en').target.plain,
    ).toContain('Prove');
    expect(
      translateGoalCardToPlain(
        { caseName: 'case succ', objects: [], assumptions: [], target: 'P' },
        'en',
      ).caseBanner?.plain,
    ).toContain('Inductive step');
    expect(
      translateGoalCardToPlain(
        { caseName: 'case inl', objects: [], assumptions: [], target: 'P' },
        'en',
      ).caseBanner?.plain,
    ).toBe('Left branch case');
    expect(
      translateGoalCardToPlain(
        { caseName: 'case inr', objects: [], assumptions: [], target: 'P' },
        'zh',
      ).caseBanner?.plain,
    ).toContain('右分支');
    expect(
      translateGoalCardToPlain(
        { caseName: 'case custom', objects: [], assumptions: [], target: 'P' },
        'en',
      ).caseBanner?.plain,
    ).toBe('Current branch: custom');
    expect(
      translateGoalCardToPlain(
        { caseName: 'case other', objects: [], assumptions: [], target: 'P' },
        'zh',
      ).caseBanner?.plain,
    ).toContain('当前分支');
    expect(
      translateGoalCardToPlain({ objects: ['P : Prop'], assumptions: [], target: 'P' }, 'en')
        .objects[0]?.plain,
    ).toBe('Given proposition(s) P');
    expect(
      translateGoalCardToPlain({ objects: [], assumptions: [], target: 'Aᶜ = B' }, 'en').target
        .plain,
    ).toContain('complement');
    expect(
      translateGoalCardToPlain({ objects: [], assumptions: [], target: 'ᶜ = B' }, 'en').target
        .plain,
    ).toContain('equals B');
    expect(
      translateGoalCardToPlain(
        { objects: ['A : MySet α'], assumptions: [], target: 'MySet.subset  A  (MySet.empty)' },
        'en',
      ).target.plain,
    ).toContain('the empty set');
    expect(
      translateGoalCardToPlain({ objects: [], assumptions: ['h : a = b'], target: 'a = b' }, 'en')
        .target.plain,
    ).toContain('Prove that a equals b');
  });

  it.each([
    ['MySet.univ x', 'x 属于 全集', 'x is an element of the universal set'],
    ['MySet.subset s MySet.univ', 's 是 全集 的子集', 's is a subset of the universal set'],
    [
      'MySet.sdiff s t x',
      'x 属于 s 与 t 的差集',
      'x is an element of the set difference of s and t',
    ],
    ['x ∈ A \\ B', 'x 属于 A 与 B 的差集', 'x is an element of the set difference of A and B'],
    ['MySet.powerset s t', 't 属于 s 的幂集', 't is an element of the power set of s'],
    ['x ∈ 𝒫 A', 'x 属于 A 的幂集', 'x is an element of the power set of A'],
    ['MySet.mem s x', 'x 属于 s', 'x is an element of s'],
    [
      'MySet.inter (MySet.sdiff s t) t = MySet.empty',
      '(s 与 t 的差集) 与 t 的交集 等于 空集',
      'the intersection of (the set difference of s and t) and t equals the empty set',
    ],
    [
      'MySet.subset (MySet.sdiff s t) s',
      '(s 与 t 的差集) 是 s 的子集',
      '(the set difference of s and t) is a subset of s',
    ],
  ])('translates extended set operation %s in zh and en', (target, zh, en) => {
    const objects = ['α : Type', 's t : MySet α', 'A B : Set α', 'x : α'];
    expect(
      translateGoalCardToPlain({ objects, assumptions: [], target }, 'zh').target.plain,
    ).toContain(zh);
    expect(
      translateGoalCardToPlain({ objects, assumptions: [], target }, 'en').target.plain,
    ).toContain(en);
  });

  it('translates embedded set relations inside compound logical connectives and negations', () => {
    const objects = ['α : Type', 's t : MySet α', 'x : α'];
    const iffZh = translateGoalCardToPlain(
      { objects, assumptions: [], target: 'MySet.powerset s t ↔ MySet.subset t s' },
      'zh',
    ).target.plain;
    expect(iffZh).toContain('t 属于 s 的幂集 ↔ t 是 s 的子集');

    const disjEn = translateGoalCardToPlain(
      { objects, assumptions: [], target: 'MySet.sdiff s t x ∨ MySet.inter s t x' },
      'en',
    ).target.plain;
    expect(disjEn).toContain(
      'x is an element of the set difference of s and t ∨ x is an element of the intersection of s and t',
    );

    const negAssumption = translateGoalCardToPlain(
      { objects, assumptions: ['h : ¬ MySet.inter s t x'], target: 'False' },
      'zh',
    ).assumptions[0]?.plain;
    expect(negAssumption).toContain('x 属于 s 与 t 的交集 不成立');

    const dblNeg = translateGoalCardToPlain({ objects, assumptions: [], target: '¬ ¬ s x' }, 'zh')
      .target.plain;
    expect(dblNeg).toContain('¬ (x 属于 s) 不成立');

    const ruleEn = translateGoalCardToPlain(
      { objects, assumptions: ['h : MySet.empty x → s x'], target: 'True' },
      'en',
    ).assumptions[0]?.plain;
    expect(ruleEn).toContain('if x is an element of the empty set, then x is an element of s');
  });
});
