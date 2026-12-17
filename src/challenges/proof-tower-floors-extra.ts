/**
 * 证明爬塔天梯 7–12 层扩展关卡数据（类型与关卡牌组）。
 */
import type { LocalizedText } from './challenges';
import type {
  TowerCard,
  TowerFloor,
  TowerFloorId,
  TowerGoalNode,
  TowerTacticId,
} from './proof-tower-floors';

const t = (zh: string, en: string): LocalizedText => ({ zh, en });

const card = (
  id: TowerCard['id'],
  code: string,
  kind: TowerCard['kind'],
  label: LocalizedText,
  hint: LocalizedText,
): TowerCard => ({ id, code, kind, label, hint });

export const EXTRA_TOWER_FLOORS: readonly TowerFloor[] = [
  {
    id: 'f7',
    level: 7,
    monsterId: 'wraith',
    monsterName: t('存在幽灵', 'Witness Wraith'),
    title: t('7F · 存在与否定：refine + decide', '7F · Witness & Negation: refine + decide'),
    premise: t(
      '幽灵要求你证明「存在一个自然数 k，使 k + 4 = 7 且 k ≠ 4」。先用 refine 交出见证 k = 3，再分别击破合取的左右两半！',
      'The wraith demands a witness: there exists a Nat k with k + 4 = 7 and k ≠ 4. Hand over k = 3 with refine, split the conjunction, then close each half.',
    ),
    headerCode: 'theorem tower_f7 : ∃ k : Nat, k + 4 = 7 ∧ ¬ (k = 4) := by',
    starterCode: 'theorem tower_f7 : ∃ k : Nat, k + 4 = 7 ∧ ¬ (k = 4) := by\n  sorry\n',
    initialHypotheses: [],
    initialGoals: [
      {
        id: 'main',
        label: t('存在契约', 'Existential Contract'),
        target: '∃ k : Nat, k + 4 = 7 ∧ ¬ (k = 4)',
      },
    ],
    hints: [
      t('∃ 目标先给 k 选满足条件的见证。', 'Pick a witness for k that satisfies both parts.'),
      t('k = 3 满足 k + 4 = 7 且 k ≠ 4。', 'k = 3 satisfies k + 4 = 7 and k ≠ 4.'),
      t(
        'refine ⟨3, ?_⟩ → constructor → rfl → decide。',
        'refine ⟨3, ?_⟩ → constructor → rfl → decide.',
      ),
    ],
    deck: [
      card(
        'use_witness',
        'refine ⟨3, ?_⟩',
        'finish',
        t('交出存在量词见证 k = 3', 'Hand over witness k = 3'),
        t('refine 用具体见证 3 替换 ∃ 目标。', 'refine substitutes the witness 3 into the ∃ goal.'),
      ),
      card(
        'constructor',
        'constructor',
        'split',
        t('劈开合取 ∧ 成两个子目标', 'Split the conjunction ∧'),
        t('先证 k + 4 = 7，再证 ¬ (k = 4)。', 'Prove k + 4 = 7 first, then ¬ (k = 4).'),
      ),
      card(
        'rfl',
        'rfl',
        'finish',
        t('rfl 关闭 3 + 4 = 7', 'Close 3 + 4 = 7 by rfl'),
        t('两边都按定义算成 7。', 'Both sides compute to 7.'),
      ),
      card(
        'decide',
        'decide',
        'auto',
        t('decide 判定 3 ≠ 4', 'Decide 3 ≠ 4'),
        t('有限可判定命题直接交给内核计算。', 'Let the kernel evaluate the decidable proposition.'),
      ),
    ],
    parSteps: 4,
    unlocks: t('refine / decide · 存在判定', 'refine / decide · Witness & Decision'),
    unlocksCode: 'refine / decide',
  },
  {
    id: 'f8',
    level: 8,
    monsterId: 'treant',
    monsterName: t('归纳树妖', 'Induction Treant'),
    title: t('8F · 结构归纳：induction + rw', '8F · Structural Induction: induction + rw'),
    premise: t(
      '树妖把 towerTriple 藏进了递归年轮！对 n 做结构归纳：零起点直接 rfl，后继步展开一步并用归纳假设 ih 与 Nat.mul_succ 收尾。',
      'The treant hides towerTriple inside recursive rings! Induct on n: rfl for zero, then unfold one step and finish the successor with ih and Nat.mul_succ.',
    ),
    preambleCode: 'def towerTriple : Nat → Nat\n  | 0 => 0\n  | n + 1 => towerTriple n + 3\n',
    headerCode: 'theorem tower_f8 (n : Nat) : towerTriple n = 3 * n := by',
    starterCode:
      'def towerTriple : Nat → Nat\n  | 0 => 0\n  | n + 1 => towerTriple n + 3\n\ntheorem tower_f8 (n : Nat) : towerTriple n = 3 * n := by\n  sorry\n',
    initialHypotheses: ['n : Nat'],
    initialGoals: [
      { id: 'main', label: t('归纳阶梯', 'Induction Ladder'), target: 'towerTriple n = 3 * n' },
    ],
    hints: [
      t('对任意自然数 n 做结构归纳。', 'Induct on n for every natural number.'),
      t(
        'induction n with 分出 zero 与 succ；起点 rfl。',
        'induction n with splits zero and succ; base is rfl.',
      ),
      t(
        'induction n with → | zero => rfl → | succ n ih => have h : towerTriple (n + 1) = towerTriple n + 3 := rfl; rw [h, ih, Nat.mul_succ]。',
        'induction n with → | zero => rfl → | succ n ih => have h : towerTriple (n + 1) = towerTriple n + 3 := rfl; rw [h, ih, Nat.mul_succ].',
      ),
    ],
    deck: [
      card(
        'induction_nat',
        'induction n with',
        'split',
        t('对 n 发起结构归纳', 'Start structural induction on n'),
        t(
          '拆成 zero 与 succ 两支，后者自带归纳假设 ih。',
          'Splits into zero and succ branches; ih is available in succ.',
        ),
      ),
      card(
        'nat_zero',
        '| zero => rfl',
        'finish',
        t('零起点：两边都算成 0', 'Zero case: both sides compute to 0'),
        t('towerTriple 0 与 3 * 0 都化简为 0。', 'towerTriple 0 and 3 * 0 both reduce to 0.'),
      ),
      card(
        'nat_succ',
        '| succ n ih =>\n    have h : towerTriple (n + 1) = towerTriple n + 3 := rfl\n    rw [h, ih, Nat.mul_succ]',
        'rewrite',
        t('后继步：展开一步再代换 ih', 'Successor: unfold one step and rewrite with ih'),
        t(
          '用 h 展开 towerTriple，再 rw [ih, Nat.mul_succ] 闭合两边。',
          'Unfold towerTriple via h, then rw [ih, Nat.mul_succ] closes both sides.',
        ),
      ),
    ],
    parSteps: 3,
    unlocks: t('induction · 归纳阶梯', 'induction · Induction Ladder'),
    unlocksCode: 'induction',
  },
  {
    id: 'f9',
    level: 9,
    monsterId: 'serpent',
    monsterName: t('归并链蛇', 'Merge Serpent'),
    title: t('9F · 列表归并：List.length + 归纳', '9F · List Merge: List.length + induction'),
    premise: t(
      '链蛇把两串数字缠在一起！证明合并 towerMerge xs ys 后的长度等于两边长度之和：对 xs 做结构归纳，小心展开 towerMerge 与 List.length_cons。',
      'The serpent tangles two lists! Prove that merging towerMerge xs ys preserves length as the sum of both lengths: induct on xs and unfold towerMerge with List.length_cons.',
    ),
    preambleCode:
      'def towerMerge : List Nat → List Nat → List Nat\n  | [], ys => ys\n  | x :: xs, ys => x :: towerMerge xs ys\n',
    headerCode:
      'theorem tower_f9 (xs ys : List Nat) :\n    (towerMerge xs ys).length = xs.length + ys.length := by',
    starterCode:
      'def towerMerge : List Nat → List Nat → List Nat\n  | [], ys => ys\n  | x :: xs, ys => x :: towerMerge xs ys\n\ntheorem tower_f9 (xs ys : List Nat) :\n    (towerMerge xs ys).length = xs.length + ys.length := by\n  sorry\n',
    initialHypotheses: ['xs : List Nat', 'ys : List Nat'],
    initialGoals: [
      {
        id: 'main',
        label: t('长度守恒', 'Length Invariant'),
        target: '(towerMerge xs ys).length = xs.length + ys.length',
      },
    ],
    hints: [
      t(
        '列表长度等式：对第一个列表 xs 归纳。',
        'For a list-length identity, induct on the first list xs.',
      ),
      t(
        'nil 分支用 simp [towerMerge] 化简；cons 分支展开 towerMerge 与 List.length_cons。',
        'The nil branch simplifies with simp [towerMerge]; the cons branch unfolds towerMerge and List.length_cons.',
      ),
      t(
        'induction xs with → | nil => simp [towerMerge] → | cons x xs ih => simp only [towerMerge, List.length_cons]; rw [ih]; omega。',
        'induction xs with → | nil => simp [towerMerge] → | cons x xs ih => simp only [towerMerge, List.length_cons]; rw [ih]; omega.',
      ),
    ],
    deck: [
      card(
        'induction_list',
        'induction xs with',
        'split',
        t('对列表 xs 发起结构归纳', 'Start structural induction on xs'),
        t('列表只有 nil 与 cons 两种构造子。', 'A list has only nil and cons constructors.'),
      ),
      card(
        'list_nil',
        '| nil => simp [towerMerge]',
        'finish',
        t('空表分支：化简两边为 ys.length', 'Nil branch: simplify both sides to ys.length'),
        t(
          'simp [towerMerge] 展开定义并消去 0 + ys.length。',
          'simp [towerMerge] unfolds the definition and removes 0 + ys.length.',
        ),
      ),
      card(
        'list_cons',
        '| cons x xs ih =>\n    simp only [towerMerge, List.length_cons]\n    rw [ih]\n    omega',
        'rewrite',
        t('非空分支：展开定义并用 ih', 'Cons branch: unfold definitions and use ih'),
        t(
          '展开后把 ih 代入，再由 omega 整理加法结合。',
          'Unfold, substitute ih, then let omega sort out associativity.',
        ),
      ),
    ],
    parSteps: 3,
    unlocks: t('List 归纳 · 长度守恒', 'List induction · Length Invariant'),
    unlocksCode: 'induction / List.length',
  },
  {
    id: 'f10',
    level: 10,
    monsterId: 'oracle',
    monsterName: t('判定神谕', 'Decidable Oracle'),
    title: t('10F · Prop 与可判定性：by_cases', '10F · Prop & Decidability: by_cases'),
    premise: t(
      '神谕要你在任意可判定命题 P 上证明排中律 P ∨ ¬ P。用 Decidable P 把命题按真假分情况，两支分别交出对应的析取项。',
      'The oracle asks for the law of excluded middle P ∨ ¬ P for any decidable P. Case-split using Decidable P and hand back the matching disjunct.',
    ),
    headerCode: 'theorem tower_f10 (P : Prop) [Decidable P] : P ∨ ¬ P := by',
    starterCode: 'theorem tower_f10 (P : Prop) [Decidable P] : P ∨ ¬ P := by\n  sorry\n',
    initialHypotheses: ['P : Prop', '[Decidable P]'],
    initialGoals: [{ id: 'main', label: t('排中契约', 'Excluded Middle'), target: 'P ∨ ¬ P' }],
    hints: [
      t('要证 P ∨ ¬ P，先按 P 分情况。', 'To prove P ∨ ¬ P, case-split on whether P holds.'),
      t(
        'by_cases h : P 会产生 h : P 与 h : ¬ P 两支。',
        'by_cases h : P creates branches with h : P and h : ¬ P.',
      ),
      t(
        'by_cases h : P → · exact Or.inl h → · exact Or.inr h。',
        'by_cases h : P → · exact Or.inl h → · exact Or.inr h.',
      ),
    ],
    deck: [
      card(
        'by_cases_prop',
        'by_cases h : P',
        'split',
        t('按 P 是否成立分两支', 'Case-split on whether P holds'),
        t(
          '依赖 [Decidable P] 自动判定并给出两支假设。',
          'Uses [Decidable P] to split the goal into both cases.',
        ),
      ),
      card(
        'or_left',
        '· exact Or.inl h',
        'finish',
        t('左支：有 h : P，交 Or.inl h', 'Left branch: h : P, present Or.inl h'),
        t('直接命中析取的左边 P。', 'Matches the left disjunct P directly.'),
      ),
      card(
        'or_right',
        '· exact Or.inr h',
        'finish',
        t('右支：有 h : ¬ P，交 Or.inr h', 'Right branch: h : ¬ P, present Or.inr h'),
        t('直接命中析取的右边 ¬ P。', 'Matches the right disjunct ¬ P directly.'),
      ),
    ],
    parSteps: 3,
    unlocks: t('by_cases · 可判定性', 'by_cases · Decidability'),
    unlocksCode: 'by_cases / Or',
  },
  {
    id: 'f11',
    level: 11,
    monsterId: 'archmage',
    monsterName: t('代数大法师', 'Algebra Archmage'),
    title: t('11F · 经典代数：分配律展开', '11F · Classic Algebra: distributive expansion'),
    premise: t(
      '大法师抛出 (a + b) * (a + b) 的展开式！先用 Nat.add_mul 拆开外层加法，再用两次 Nat.mul_add 展开乘法，最后让 grind 整理加法次序。',
      'The archmage throws out (a + b) * (a + b)! Split the outer addition with Nat.add_mul, expand both products with Nat.mul_add twice, then let grind tidy the sums.',
    ),
    headerCode:
      'theorem tower_f11 (a b : Nat) :\n    (a + b) * (a + b) = a * a + (a * b + b * a) + b * b := by',
    starterCode:
      'theorem tower_f11 (a b : Nat) :\n    (a + b) * (a + b) = a * a + (a * b + b * a) + b * b := by\n  sorry\n',
    initialHypotheses: ['a : Nat', 'b : Nat'],
    initialGoals: [
      {
        id: 'main',
        label: t('平方展开', 'Square Expansion'),
        target: '(a + b) * (a + b) = a * a + (a * b + b * a) + b * b',
      },
    ],
    hints: [
      t('先把左边乘积的外层加法拆开。', 'First split the outer addition of the product.'),
      t(
        'Nat.add_mul 拆 (a + b) * (a + b)，再用两次 Nat.mul_add 展开两个乘积。',
        'Nat.add_mul splits (a + b) * (a + b), then two Nat.mul_add steps expand both products.',
      ),
      t(
        'rw [Nat.add_mul] → rw [Nat.mul_add, Nat.mul_add] → grind。',
        'rw [Nat.add_mul] → rw [Nat.mul_add, Nat.mul_add] → grind.',
      ),
    ],
    deck: [
      card(
        'rw_add_mul',
        'rw [Nat.add_mul]',
        'rewrite',
        t('用 Nat.add_mul 拆外层加法', 'Split outer addition with Nat.add_mul'),
        t('把 (a + b) * c 改写成 a * c + b * c。', 'Rewrites (a + b) * c into a * c + b * c.'),
      ),
      card(
        'rw_mul_add',
        'rw [Nat.mul_add, Nat.mul_add]',
        'rewrite',
        t('两次 Nat.mul_add 展开乘法', 'Expand both products with Nat.mul_add'),
        t(
          '把 a * (x + y) 与 b * (x + y) 各拆开一次。',
          'Expands both a * (x + y) and b * (x + y).',
        ),
      ),
      card(
        'grind',
        'grind',
        'auto',
        t('grind 整理加法次序与结合', 'Let grind tidy sum order and grouping'),
        t(
          '展开后只是加法重排，交给 grind 自动闭合。',
          'After expansion only addition rearranging remains; grind closes it.',
        ),
      ),
    ],
    parSteps: 3,
    unlocks: t('分配律 · 代数展开', 'distributivity · Algebraic Expansion'),
    unlocksCode: 'Nat.add_mul / Nat.mul_add',
  },
  {
    id: 'f12',
    level: 12,
    monsterId: 'titan',
    monsterName: t('塔顶泰坦', 'Tower Titan'),
    title: t(
      '12F · 塔顶总 Boss：存在 + 合取 + 算术',
      '12F · Final Boss: witness + split + algebra',
    ),
    premise: t(
      '塔顶泰坦把三道终极考验缝进一条定理：先交出见证 k = n + 1，再劈开合取分别用 rfl 与 omega 终结！',
      'The Tower Titan fuses all trials into one theorem: hand over the witness k = n + 1, split the conjunction, then finish with rfl and omega.',
    ),
    headerCode: 'theorem tower_f12 (n : Nat) :\n    ∃ k : Nat, k = n + 1 ∧ 2 * k = n + n + 2 := by',
    starterCode:
      'theorem tower_f12 (n : Nat) :\n    ∃ k : Nat, k = n + 1 ∧ 2 * k = n + n + 2 := by\n  sorry\n',
    initialHypotheses: ['n : Nat'],
    initialGoals: [
      {
        id: 'main',
        label: t('塔顶契约', 'Tower Summit Contract'),
        target: '∃ k : Nat, k = n + 1 ∧ 2 * k = n + n + 2',
      },
    ],
    hints: [
      t('目标为 ∃：先为 k 选一个见证。', 'The goal is ∃—pick a witness for k first.'),
      t(
        '取 k = n + 1；第一半靠 rfl，第二半交给 omega。',
        'Take k = n + 1; the first half closes by rfl and the second by omega.',
      ),
      t(
        'refine ⟨n + 1, ?_⟩ → constructor → rfl → omega。',
        'refine ⟨n + 1, ?_⟩ → constructor → rfl → omega.',
      ),
    ],
    deck: [
      card(
        'use_boss_witness',
        'refine ⟨n + 1, ?_⟩',
        'finish',
        t('交出见证 k = n + 1', 'Hand over witness k = n + 1'),
        t(
          'refine 用 n + 1 替换存在量词目标。',
          'refine substitutes n + 1 into the existential goal.',
        ),
      ),
      card(
        'constructor',
        'constructor',
        'split',
        t('劈开合取 ∧', 'Split the conjunction ∧'),
        t('先证 n + 1 = n + 1，再证线性等式。', 'Prove n + 1 = n + 1, then the linear equation.'),
      ),
      card(
        'rfl',
        'rfl',
        'finish',
        t('rfl 关闭自反等式', 'Close the reflexive equality by rfl'),
        t('n + 1 = n + 1 直接成立。', 'n + 1 = n + 1 holds directly.'),
      ),
      card(
        'omega',
        'omega',
        'auto',
        t('omega 终结线性算术', 'Finish linear arithmetic with omega'),
        t('2 * (n + 1) = n + n + 2 是线性恒等式。', '2 * (n + 1) = n + n + 2 is linear.'),
      ),
    ],
    parSteps: 4,
    unlocks: t('refine / omega · 塔顶制霸', 'refine / omega · Summit Mastery'),
    unlocksCode: 'refine / omega / decide',
  },
];

export type TowerStepRule = {
  target: string;
  message: LocalizedText;
  nextTarget?: string;
  goals?: readonly TowerGoalNode[];
  close?: boolean;
  win?: boolean;
};

const goal = (id: string, zh: string, en: string, target: string): TowerGoalNode => ({
  id,
  label: t(zh, en),
  target,
});

const RULES: Partial<Record<TowerFloorId, Record<string, TowerStepRule>>> = {
  f7: {
    use_witness: {
      target: '∃ k : Nat, k + 4 = 7 ∧ ¬ (k = 4)',
      nextTarget: '3 + 4 = 7 ∧ ¬ (3 = 4)',
      message: t('⚔️ 见证已就位，劈开合取！', '⚔️ Witness placed—split the conjunction!'),
    },
    ['constructor']: {
      target: '3 + 4 = 7 ∧ ¬ (3 = 4)',
      goals: [
        goal('eq', '① 加法等式', '1. Addition equation', '3 + 4 = 7'),
        goal('neq', '② 不等式', '2. Inequality', '¬ (3 = 4)'),
      ],
      message: t('⚔️ 合取劈开！', '⚔️ Conjunction split!'),
    },
    rfl: {
      target: '3 + 4 = 7',
      close: true,
      message: t('⚔️ 等式闭合！', '⚔️ Equation closed!'),
    },
    decide: {
      target: '¬ (3 = 4)',
      win: true,
      message: t('💥 存在幽灵破盾！', '💥 Witness Wraith defeated!'),
    },
  },
  f8: {
    induction_nat: {
      target: 'towerTriple n = 3 * n',
      goals: [
        goal('zero', '① 零起点', '1. Base', 'towerTriple 0 = 3 * 0'),
        goal('succ', '② 后继步', '2. Successor', 'towerTriple (n + 1) = 3 * (n + 1)'),
      ],
      message: t('⚔️ 归纳展开！', '⚔️ Induction opened!'),
    },
    nat_zero: {
      target: 'towerTriple 0 = 3 * 0',
      close: true,
      message: t('⚔️ 零起点闭合！', '⚔️ Base closed!'),
    },
    nat_succ: {
      target: 'towerTriple (n + 1) = 3 * (n + 1)',
      win: true,
      message: t('💥 归纳树妖倒下！', '💥 Induction Treant falls!'),
    },
  },
  f9: {
    induction_list: {
      target: '(towerMerge xs ys).length = xs.length + ys.length',
      goals: [
        goal(
          'nil',
          '① 空表分支',
          '1. Nil branch',
          '(towerMerge [] ys).length = [].length + ys.length',
        ),
        goal(
          'cons',
          '② 非空分支',
          '2. Cons branch',
          '(towerMerge (x :: xs) ys).length = (x :: xs).length + ys.length',
        ),
      ],
      message: t('⚔️ 列表归纳展开！', '⚔️ List induction opened!'),
    },
    list_nil: {
      target: '(towerMerge [] ys).length = [].length + ys.length',
      close: true,
      message: t('⚔️ 空表闭合！', '⚔️ Nil branch closed!'),
    },
    list_cons: {
      target: '(towerMerge (x :: xs) ys).length = (x :: xs).length + ys.length',
      win: true,
      message: t('💥 归并链蛇解开！', '💥 Merge Serpent unwinds!'),
    },
  },
  f10: {
    by_cases_prop: {
      target: 'P ∨ ¬ P',
      goals: [
        goal('pos', '① 假设 P 成立', '1. Assume P', 'P'),
        goal('neg', '② 假设 ¬ P 成立', '2. Assume ¬ P', '¬ P'),
      ],
      message: t('⚔️ 按 P 分情况！', '⚔️ Case-split on P!'),
    },
    or_left: {
      target: 'P',
      close: true,
      message: t('⚔️ 左支闭合！', '⚔️ Left branch closed!'),
    },
    or_right: {
      target: '¬ P',
      win: true,
      message: t('💥 排中律证毕！', '💥 Excluded middle proved!'),
    },
  },
  f11: {
    rw_add_mul: {
      target: '(a + b) * (a + b) = a * a + (a * b + b * a) + b * b',
      nextTarget: 'a * (a + b) + b * (a + b) = a * a + (a * b + b * a) + b * b',
      message: t('⚔️ 外层加法拆开！', '⚔️ Outer addition split!'),
    },
    rw_mul_add: {
      target: 'a * (a + b) + b * (a + b) = a * a + (a * b + b * a) + b * b',
      nextTarget: '(a * a + a * b) + (b * a + b * b) = a * a + (a * b + b * a) + b * b',
      message: t('⚔️ 乘法展开完毕！', '⚔️ Products expanded!'),
    },
    grind: {
      target: '(a * a + a * b) + (b * a + b * b) = a * a + (a * b + b * a) + b * b',
      win: true,
      message: t('💥 代数大法师倒下！', '💥 Algebra Archmage falls!'),
    },
  },
  f12: {
    use_boss_witness: {
      target: '∃ k : Nat, k = n + 1 ∧ 2 * k = n + n + 2',
      nextTarget: 'n + 1 = n + 1 ∧ 2 * (n + 1) = n + n + 2',
      message: t('⚔️ 见证 n + 1 已交出！', '⚔️ Witness n + 1 handed over!'),
    },
    ['constructor']: {
      target: 'n + 1 = n + 1 ∧ 2 * (n + 1) = n + n + 2',
      goals: [
        goal('eq', '① 自反等式', '1. Reflexive equality', 'n + 1 = n + 1'),
        goal('arith', '② 线性算术', '2. Linear arithmetic', '2 * (n + 1) = n + n + 2'),
      ],
      message: t('⚔️ 合取劈开！', '⚔️ Conjunction split!'),
    },
    rfl: {
      target: 'n + 1 = n + 1',
      close: true,
      message: t('⚔️ 自反等式闭合！', '⚔️ Reflexive equality closed!'),
    },
    omega: {
      target: '2 * (n + 1) = n + n + 2',
      win: true,
      message: t('💥 塔顶泰坦倒下！', '💥 Tower Titan falls!'),
    },
  },
};

export const towerStepRule = (
  floorId: TowerFloorId,
  cardId: TowerTacticId,
): TowerStepRule | undefined => RULES[floorId]?.[cardId] as TowerStepRule | undefined;
