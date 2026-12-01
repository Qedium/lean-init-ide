/**
 * 自然数游戏（NNG 改编版）核心关卡数据源（4 大世界 · 23 关）：
 * - 纯 Lean 4.36.0 `Init` 运行，零 Mathlib、零 `GameServer` 宏、零运行时改动；
 * - 通过 `buildLevelPrelude` 按关卡进度动态拼装 `MyNat` 基础公理与已解锁前置定理；
 * - 改编致谢：The Natural Number Game（Kevin Buzzard 等 / Imperial College London，Apache-2.0）。
 */
import type { Locale } from './i18n';
import { NNG_ADV_LEVELS } from './nng-levels-adv';
import {
  nngChip,
  nngText,
  type NngLevel,
  type NngQuickChip,
  type NngTacticId,
  type NngWorld,
  type NngWorldId,
} from './nng-level-types';

export type { NngLevel, NngQuickChip, NngTacticId, NngWorld, NngWorldId };

const t = nngText;
const chip = nngChip;

export const NNG_BASE_PRELUDE = `inductive MyNat where
  | zero : MyNat
  | succ : MyNat → MyNat
  deriving Repr, DecidableEq

namespace MyNat

def ofNat : Nat → MyNat
  | 0 => zero
  | n + 1 => succ (ofNat n)

instance (n : Nat) : OfNat MyNat n where
  ofNat := ofNat n

def add : MyNat → MyNat → MyNat
  | a, zero => a
  | a, succ b => succ (add a b)

instance : Add MyNat where
  add := add

def mul : MyNat → MyNat → MyNat
  | _, zero => zero
  | a, succ b => mul a b + a

instance : Mul MyNat where
  mul := mul

def pow : MyNat → MyNat → MyNat
  | _, zero => succ zero
  | a, succ b => pow a b * a

@[default_instance]
instance : HPow MyNat MyNat MyNat where
  hPow := pow

@[induction_eliminator]
theorem rec_zero {motive : MyNat → Prop}
    (zero : motive 0)
    (succ : ∀ d, motive d → motive (MyNat.succ d)) : ∀ n, motive n
  | MyNat.zero => zero
  | MyNat.succ d => succ d (rec_zero zero succ d)

theorem zero_eq : (0 : MyNat) = zero := rfl
theorem one_eq_succ_zero : (1 : MyNat) = succ 0 := rfl
theorem two_eq_succ_one : (2 : MyNat) = succ 1 := rfl
theorem three_eq_succ_two : (3 : MyNat) = succ 2 := rfl
theorem four_eq_succ_three : (4 : MyNat) = succ 3 := rfl

theorem add_zero (a : MyNat) : a + 0 = a := rfl
theorem add_succ (a d : MyNat) : a + succ d = succ (a + d) := rfl
theorem mul_zero (a : MyNat) : a * 0 = 0 := rfl
theorem mul_succ (a b : MyNat) : a * succ b = a * b + a := rfl
theorem pow_zero (a : MyNat) : a ^ 0 = 1 := rfl
theorem pow_succ (a b : MyNat) : a ^ succ b = a ^ b * a := rfl

macro "symm" : tactic => \`(tactic| apply Eq.symm)
macro "use " x:term : tactic => \`(tactic| refine ⟨$x, ?_⟩)

end MyNat
open MyNat`;

export const NNG_WORLDS: readonly NngWorld[] = [
  {
    id: 'tutorial',
    order: 1,
    badge: '01 · TUTORIAL',
    title: t('入门世界 · Tutorial World', 'Tutorial World'),
    subtitle: t('用 rfl 与 rw 迈出形式化证明第一步', 'First steps with rfl and rw'),
    summary: t(
      '10 秒看懂什么是 Goal：学会自反性 rfl、等式改写 rw，以及亲手算出 2 + 2 = 4。',
      'Learn what a Goal is in 10 seconds: master rfl, directional rw, and prove 2 + 2 = 4 from scratch.',
    ),
  },
  {
    id: 'addition',
    order: 2,
    badge: '02 · ADDITION',
    title: t('加法世界 · Addition World', 'Addition World'),
    subtitle: t(
      '解锁数学归纳法 induction，攻克交换律与结合律',
      'Unlock induction and prove add_comm & add_assoc',
    ),
    summary: t(
      '当有限次改写解决不了无限自然数时，数学归纳法登场：逐一证明 zero_add、succ_add、add_comm、add_assoc。',
      'Bring out mathematical induction to prove properties for all natural numbers: zero_add through add_right_comm.',
    ),
  },
  {
    id: 'multiplication',
    order: 3,
    badge: '03 · MULTIPLICATION',
    title: t('乘法世界 · Multiplication World', 'Multiplication World'),
    subtitle: t(
      '把加法公理铸成乘法交换律、分配律与结合律',
      'Build multiplication laws on top of addition',
    ),
    summary: t(
      '利用归纳法与刚解锁的加法定理，证明 0 * m = 0、乘法交换律、左分配律与乘法结合律。',
      'Combine induction with your addition theorems to prove zero_mul, mul_comm, mul_add, and mul_assoc.',
    ),
  },
  {
    id: 'power',
    order: 4,
    badge: '04 · POWER',
    title: t('乘方世界 · Power World', 'Power World'),
    subtitle: t(
      '冲击首期 Boss：二项式平方公式 (a + b) ^ 2',
      'Final Boss: (a + b) ^ 2 = a ^ 2 + 2 * a * b + b ^ 2',
    ),
    summary: t(
      '从 a ^ 0 = 1 与幂的加法法则出发，在最后一关亲手证出经典完全平方公式！',
      'Ride the exponent laws all the way to the finale: proving the binomial square identity by hand.',
    ),
  },
];

const TUTORIAL_LEMMAS = [
  'one_eq_succ_zero',
  'two_eq_succ_one',
  'three_eq_succ_two',
  'four_eq_succ_three',
  'add_zero',
  'add_succ',
];

export const NNG_LEVELS: readonly NngLevel[] = [
  // ==================== World 1: Tutorial ====================
  {
    slug: 'tutorial-1',
    world: 'tutorial',
    order: 1,
    theoremName: 'tutorial_1',
    title: t('1-1 · 自反性公理：rfl', '1-1 · The Reflexivity Tactic: rfl'),
    story: t(
      '等号左右两边长得一模一样！在 Lean 里，任何形式为 `X = X` 的目标都可以用一招 `rfl` 直接秒杀。',
      'Both sides of the equals sign are already identical. Whenever your goal looks like `X = X`, `rfl` clears it in one shot.',
    ),
    goalPreview: 'x q : MyNat\n⊢ 37 * x + q = 37 * x + q',
    hints: [
      t('把编辑器里的 `sorry` 删掉，改写成 `rfl`。', 'Replace `sorry` in the editor with `rfl`.'),
      t(
        '点击下方「rfl」快捷芯片，或者直接输入 `rfl`。',
        'Click the `rfl` chip below or type `rfl` directly.',
      ),
    ],
    starter: t(
      'theorem tutorial_1 (x q : MyNat) : 37 * x + q = 37 * x + q := by\n  sorry\n',
      'theorem tutorial_1 (x q : MyNat) : 37 * x + q = 37 * x + q := by\n  sorry\n',
    ),
    solution: t(
      'theorem tutorial_1 (x q : MyNat) : 37 * x + q = 37 * x + q := by\n  rfl\n',
      'theorem tutorial_1 (x q : MyNat) : 37 * x + q = 37 * x + q := by\n  rfl\n',
    ),
    allowedTactics: ['rfl'],
    unlockedLemmas: [],
    unlocksTactic: { id: 'rfl', code: 'rfl', name: t('自反性 rfl', 'Reflexivity rfl') },
    preludeTheorem: 'theorem tutorial_1 (x q : MyNat) : 37 * x + q = 37 * x + q := by rfl',
    quickChips: [chip(t('填入 rfl（两边相等）', 'Insert rfl'), 'rfl', 'tactic')],
  },
  {
    slug: 'tutorial-2',
    world: 'tutorial',
    order: 2,
    theoremName: 'tutorial_2',
    title: t('1-2 · 等式替换：rw', '1-2 · Rewriting Hypotheses: rw'),
    story: t(
      '已知条件里躺着一张 `h : y = x + 7`。用 `rw [h]` 把目标里的 `y` 替换成 `x + 7`，之后 `rw` 会自动帮你做 `rfl` 收尾！',
      'You have `h : y = x + 7` in your assumptions. Run `rw [h]` to substitute `x + 7` for `y`—and `rw` closes matching sides automatically.',
    ),
    goalPreview: 'x y : MyNat\nh : y = x + 7\n⊢ 2 * y = 2 * (x + 7)',
    hints: [t('用方括号传入假设名：`rw [h]`。', 'Pass the assumption inside brackets: `rw [h]`.')],
    starter: t(
      'theorem tutorial_2 (x y : MyNat) (h : y = x + 7) : 2 * y = 2 * (x + 7) := by\n  sorry\n',
      'theorem tutorial_2 (x y : MyNat) (h : y = x + 7) : 2 * y = 2 * (x + 7) := by\n  sorry\n',
    ),
    solution: t(
      'theorem tutorial_2 (x y : MyNat) (h : y = x + 7) : 2 * y = 2 * (x + 7) := by\n  rw [h]\n',
      'theorem tutorial_2 (x y : MyNat) (h : y = x + 7) : 2 * y = 2 * (x + 7) := by\n  rw [h]\n',
    ),
    allowedTactics: ['rfl', 'rw'],
    unlockedLemmas: ['h'],
    unlocksTactic: { id: 'rw', code: 'rw [...]', name: t('改写 rw', 'Rewrite rw') },
    preludeTheorem:
      'theorem tutorial_2 (x y : MyNat) (h : y = x + 7) : 2 * y = 2 * (x + 7) := by rw [h]',
    quickChips: [
      chip(t('rw [h]（正向替换）', 'rw [h]'), 'rw [h]', 'tactic'),
      chip(t('rfl', 'rfl'), 'rfl', 'tactic'),
    ],
  },
  {
    slug: 'tutorial-3',
    world: 'tutorial',
    order: 3,
    theoremName: 'tutorial_3',
    title: t('1-3 · 反向改写：rw [← h]', '1-3 · Rewriting Backwards: rw [← h]'),
    story: t(
      '这次目标反过来了：`x + 7` 在左边，而 `h` 是 `y = x + 7`。输入 `←`（`\\l` 加空格）即可让 `rw [← h]` 从右往左替换，把 `x + 7` 变成 `y`！',
      'Now `x + 7` sits in the goal while `h : y = x + 7` points left-to-right. Write `rw [← h]` (type `\\l `) to rewrite from right to left!',
    ),
    goalPreview: 'x y : MyNat\nh : y = x + 7\n⊢ 2 * (x + 7) = 2 * y',
    hints: [
      t(
        '`rw [← h]` 会把目标中匹配 `h` 右侧的表达式替换成左侧。',
        '`rw [← h]` replaces the RHS of `h` with its LHS.',
      ),
    ],
    starter: t(
      'theorem tutorial_3 (x y : MyNat) (h : y = x + 7) : 2 * (x + 7) = 2 * y := by\n  sorry\n',
      'theorem tutorial_3 (x y : MyNat) (h : y = x + 7) : 2 * (x + 7) = 2 * y := by\n  sorry\n',
    ),
    solution: t(
      'theorem tutorial_3 (x y : MyNat) (h : y = x + 7) : 2 * (x + 7) = 2 * y := by\n  rw [← h]\n',
      'theorem tutorial_3 (x y : MyNat) (h : y = x + 7) : 2 * (x + 7) = 2 * y := by\n  rw [← h]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm'],
    unlockedLemmas: ['h'],
    unlocksTactic: {
      id: 'rw_rev',
      code: 'rw [← ...]',
      name: t('反向改写 ←', 'Reverse rewrite ←'),
    },
    preludeTheorem:
      'theorem tutorial_3 (x y : MyNat) (h : y = x + 7) : 2 * (x + 7) = 2 * y := by rw [← h]',
    quickChips: [
      chip(t('rw [← h]（反向替换）', 'rw [← h]'), 'rw [← h]', 'tactic'),
      chip(t('symm（翻转等式）', 'symm'), 'symm', 'tactic'),
    ],
  },
  {
    slug: 'tutorial-4',
    world: 'tutorial',
    order: 4,
    theoremName: 'tutorial_4',
    title: t('1-4 · 数字的真实结构：succ', '1-4 · Numbers from Successors'),
    story: t(
      '在皮亚诺自然数 `MyNat` 里，每个正整数都是从 `0` 出发不断取后继 `succ` 搭起来的。连续用 `two_eq_succ_one` 与 `one_eq_succ_zero` 拆开 `2` 吧！',
      'Every `MyNat` numeral is built by applying `succ` to `0`. Unpack `2` into `succ (succ 0)` with two rewrites.',
    ),
    goalPreview: '⊢ 2 = succ (succ 0)',
    hints: [
      t(
        '按顺序先换 `2` 再换 `1`：`rw [two_eq_succ_one, one_eq_succ_zero]`。',
        'Rewrite `2` then `1`: `rw [two_eq_succ_one, one_eq_succ_zero]`.',
      ),
    ],
    starter: t(
      'theorem tutorial_4 : (2 : MyNat) = succ (succ 0) := by\n  sorry\n',
      'theorem tutorial_4 : (2 : MyNat) = succ (succ 0) := by\n  sorry\n',
    ),
    solution: t(
      'theorem tutorial_4 : (2 : MyNat) = succ (succ 0) := by\n  rw [two_eq_succ_one, one_eq_succ_zero]\n',
      'theorem tutorial_4 : (2 : MyNat) = succ (succ 0) := by\n  rw [two_eq_succ_one, one_eq_succ_zero]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm'],
    unlockedLemmas: ['one_eq_succ_zero', 'two_eq_succ_one'],
    preludeTheorem:
      'theorem tutorial_4 : (2 : MyNat) = succ (succ 0) := by rw [two_eq_succ_one, one_eq_succ_zero]',
    quickChips: [
      chip(t('two_eq_succ_one', 'two_eq_succ_one'), 'rw [two_eq_succ_one]', 'lemma'),
      chip(t('one_eq_succ_zero', 'one_eq_succ_zero'), 'rw [one_eq_succ_zero]', 'lemma'),
      chip(t('一步连写', 'Combined rw'), 'rw [two_eq_succ_one, one_eq_succ_zero]', 'tactic'),
    ],
  },
  {
    slug: 'tutorial-5',
    world: 'tutorial',
    order: 5,
    theoremName: 'tutorial_5',
    title: t('1-5 · 化简零加法：add_zero', '1-5 · Adding Zero: add_zero'),
    story: t(
      '定理 `add_zero (a : MyNat) : a + 0 = a` 每次会自动消掉最先遇到的一组 `+ 0`。连续使用两次 `add_zero` 清空括号里的 `+ 0`！',
      'The axiom `add_zero` turns `a + 0` into `a` once per mention. Apply it twice to clean up both `b + 0` and `c + 0`.',
    ),
    goalPreview: 'a b c : MyNat\n⊢ a + (b + 0) + (c + 0) = a + b + c',
    hints: [t('只需：`rw [add_zero, add_zero]`。', 'Just run `rw [add_zero, add_zero]`.')],
    starter: t(
      'theorem tutorial_5 (a b c : MyNat) : a + (b + 0) + (c + 0) = a + b + c := by\n  sorry\n',
      'theorem tutorial_5 (a b c : MyNat) : a + (b + 0) + (c + 0) = a + b + c := by\n  sorry\n',
    ),
    solution: t(
      'theorem tutorial_5 (a b c : MyNat) : a + (b + 0) + (c + 0) = a + b + c := by\n  rw [add_zero, add_zero]\n',
      'theorem tutorial_5 (a b c : MyNat) : a + (b + 0) + (c + 0) = a + b + c := by\n  rw [add_zero, add_zero]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm'],
    unlockedLemmas: ['add_zero', 'one_eq_succ_zero', 'two_eq_succ_one'],
    preludeTheorem:
      'theorem tutorial_5 (a b c : MyNat) : a + (b + 0) + (c + 0) = a + b + c := by rw [add_zero, add_zero]',
    quickChips: [
      chip(
        t('rw [add_zero, add_zero]', 'rw [add_zero, add_zero]'),
        'rw [add_zero, add_zero]',
        'lemma',
      ),
    ],
  },
  {
    slug: 'tutorial-6',
    world: 'tutorial',
    order: 6,
    theoremName: 'two_plus_two',
    title: t('1-6 · 入门 Boss：亲手证明 2 + 2 = 4', '1-6 · Tutorial Boss: 2 + 2 = 4'),
    story: t(
      '小学就会的 `2 + 2 = 4`，在数学根基里需要从 `4 = succ 3`、`3 = succ 2`、`2 = succ 1`、`1 = succ 0` 与 `add_succ`、`add_zero` 一步步推出来！',
      'Even `2 + 2 = 4` must be justified from peano axioms! Unpack numerals from 4 down to 0, then peel `+ succ` with `add_succ` and `add_zero`.',
    ),
    goalPreview: '⊢ 2 + 2 = 4',
    hints: [
      t(
        '先从大到小展开数字：`rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero]`。',
        'First unfold numerals top-down: `rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero]`.',
      ),
      t(
        '再展开两次 `add_succ` 和一次 `add_zero`，左右立刻完全一致！',
        'Then apply `add_succ` twice and `add_zero` once to match both sides.',
      ),
    ],
    starter: t(
      'theorem two_plus_two : (2 : MyNat) + 2 = 4 := by\n  sorry\n',
      'theorem two_plus_two : (2 : MyNat) + 2 = 4 := by\n  sorry\n',
    ),
    solution: t(
      'theorem two_plus_two : (2 : MyNat) + 2 = 4 := by\n  rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero, add_succ, add_succ, add_zero]\n',
      'theorem two_plus_two : (2 : MyNat) + 2 = 4 := by\n  rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero, add_succ, add_succ, add_zero]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm'],
    unlockedLemmas: TUTORIAL_LEMMAS,
    unlocksLemma: 'add_succ',
    preludeTheorem:
      'theorem two_plus_two : (2 : MyNat) + 2 = 4 := by rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero, add_succ, add_succ, add_zero]',
    quickChips: [
      chip(
        t('展开数字 4→0', 'Unfold 4→0'),
        'rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero]',
        'lemma',
      ),
      chip(t('化简加法 add_succ', 'Peel add_succ'), 'rw [add_succ, add_succ, add_zero]', 'lemma'),
    ],
  },

  // ==================== World 2: Addition ====================
  {
    slug: 'add-1',
    world: 'addition',
    order: 1,
    theoremName: 'zero_add',
    title: t('2-1 · 解锁归纳法：0 + n = n', '2-1 · Induction: zero_add'),
    story: t(
      '公理 `add_zero` 给了 `n + 0 = n`，但反过来的 `0 + n = n` 并不能靠单步改写证明！使用全新解锁的 `induction n with` 对 `n` 做数学归纳。',
      'We have `n + 0 = n`, not `0 + n = n`! Use the newly unlocked `induction n with` tactic to prove it for base `zero` and step `succ d hd`.',
    ),
    goalPreview: 'n : MyNat\n⊢ 0 + n = n',
    hints: [
      t(
        '写成两个分支：\n| zero => rw [add_zero]\n| succ d hd => rw [add_succ, hd]',
        'Split into:\n| zero => rw [add_zero]\n| succ d hd => rw [add_succ, hd]',
      ),
    ],
    starter: t(
      'theorem zero_add (n : MyNat) : 0 + n = n := by\n  sorry\n',
      'theorem zero_add (n : MyNat) : 0 + n = n := by\n  sorry\n',
    ),
    solution: t(
      'theorem zero_add (n : MyNat) : 0 + n = n := by\n  induction n with\n  | zero => rw [add_zero]\n  | succ d hd => rw [add_succ, hd]\n',
      'theorem zero_add (n : MyNat) : 0 + n = n := by\n  induction n with\n  | zero => rw [add_zero]\n  | succ d hd => rw [add_succ, hd]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: TUTORIAL_LEMMAS,
    unlocksTactic: {
      id: 'induction',
      code: 'induction ... with',
      name: t('数学归纳 induction', 'Induction'),
    },
    unlocksLemma: 'zero_add',
    preludeTheorem:
      'theorem zero_add (n : MyNat) : 0 + n = n := by\n  induction n with\n  | zero => rw [add_zero]\n  | succ d hd => rw [add_succ, hd]',
    quickChips: [
      chip(
        t('插入 induction n 框架', 'Insert induction n'),
        'induction n with\n  | zero => rw [add_zero]\n  | succ d hd => sorry',
        'tactic',
      ),
      chip(t('rw [add_succ, hd]', 'rw [add_succ, hd]'), 'rw [add_succ, hd]', 'lemma'),
    ],
  },
  {
    slug: 'add-2',
    world: 'addition',
    order: 2,
    theoremName: 'succ_add',
    title: t('2-2 · 前移后继：succ_add', '2-2 · Pulling succ Out: succ_add'),
    story: t(
      '注意 `add_succ` 只剥右边括号里的 `succ`。要把左边加数的 `succ a + b` 提成 `succ (a + b)`，必须对右侧变量 `b` 做归纳！',
      'Since `add_succ` recurses on the second argument, prove `succ a + b = succ (a + b)` by inducting on `b`.',
    ),
    goalPreview: 'a b : MyNat\n⊢ succ a + b = succ (a + b)',
    hints: [
      t(
        '对 `b` 做 `induction b with`，`succ` 分支里按 `add_succ, hd, add_succ` 改写即可。',
        'Induct on `b`, then in the `succ` branch run `rw [add_succ, hd, add_succ]`.',
      ),
    ],
    starter: t(
      'theorem succ_add (a b : MyNat) : succ a + b = succ (a + b) := by\n  sorry\n',
      'theorem succ_add (a b : MyNat) : succ a + b = succ (a + b) := by\n  sorry\n',
    ),
    solution: t(
      'theorem succ_add (a b : MyNat) : succ a + b = succ (a + b) := by\n  induction b with\n  | zero => rw [add_zero, add_zero]\n  | succ d hd => rw [add_succ, hd, add_succ]\n',
      'theorem succ_add (a b : MyNat) : succ a + b = succ (a + b) := by\n  induction b with\n  | zero => rw [add_zero, add_zero]\n  | succ d hd => rw [add_succ, hd, add_succ]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: [...TUTORIAL_LEMMAS, 'zero_add'],
    unlocksLemma: 'succ_add',
    preludeTheorem:
      'theorem succ_add (a b : MyNat) : succ a + b = succ (a + b) := by\n  induction b with\n  | zero => rw [add_zero, add_zero]\n  | succ d hd => rw [add_succ, hd, add_succ]',
    quickChips: [
      chip(
        t('induction b with', 'induction b with'),
        'induction b with\n  | zero => rw [add_zero, add_zero]\n  | succ d hd => sorry',
        'tactic',
      ),
      chip(
        t('rw [add_succ, hd, add_succ]', 'rw [add_succ, hd, add_succ]'),
        'rw [add_succ, hd, add_succ]',
        'lemma',
      ),
    ],
  },
  {
    slug: 'add-3',
    world: 'addition',
    order: 3,
    theoremName: 'add_comm',
    title: t('2-3 · 加法交换律：add_comm', '2-3 · Addition Commutes: add_comm'),
    story: t(
      '集齐 `zero_add` 与 `succ_add` 后，加法世界最重要的基石来了：证明 `a + b = b + a`！对 `b` 归纳试试看。',
      'With `zero_add` and `succ_add` in hand, prove `a + b = b + a` by inducting on `b`.',
    ),
    goalPreview: 'a b : MyNat\n⊢ a + b = b + a',
    hints: [
      t(
        'base 分支：`rw [add_zero, zero_add]`；step 分支：`rw [add_succ, hd, succ_add]`。',
        'Zero case: `rw [add_zero, zero_add]`; step case: `rw [add_succ, hd, succ_add]`.',
      ),
    ],
    starter: t(
      'theorem add_comm (a b : MyNat) : a + b = b + a := by\n  sorry\n',
      'theorem add_comm (a b : MyNat) : a + b = b + a := by\n  sorry\n',
    ),
    solution: t(
      'theorem add_comm (a b : MyNat) : a + b = b + a := by\n  induction b with\n  | zero => rw [add_zero, zero_add]\n  | succ d hd => rw [add_succ, hd, succ_add]\n',
      'theorem add_comm (a b : MyNat) : a + b = b + a := by\n  induction b with\n  | zero => rw [add_zero, zero_add]\n  | succ d hd => rw [add_succ, hd, succ_add]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: [...TUTORIAL_LEMMAS, 'zero_add', 'succ_add'],
    unlocksLemma: 'add_comm',
    preludeTheorem:
      'theorem add_comm (a b : MyNat) : a + b = b + a := by\n  induction b with\n  | zero => rw [add_zero, zero_add]\n  | succ d hd => rw [add_succ, hd, succ_add]',
    quickChips: [
      chip(t('zero_add', 'zero_add'), 'zero_add', 'lemma'),
      chip(t('succ_add', 'succ_add'), 'succ_add', 'lemma'),
      chip(
        t('完整归纳框架', 'Induction template'),
        'induction b with\n  | zero => rw [add_zero, zero_add]\n  | succ d hd => rw [add_succ, hd, succ_add]',
        'tactic',
      ),
    ],
  },
  {
    slug: 'add-4',
    world: 'addition',
    order: 4,
    theoremName: 'add_assoc',
    title: t('2-4 · 加法结合律：add_assoc', '2-4 · Addition Associativity: add_assoc'),
    story: t(
      '把括号从左边搬到右边：`(a + b) + c = a + (b + c)`。想想这里该对 `a`、`b` 还是 `c` 做归纳？',
      'Shift parentheses to the right: `(a + b) + c = a + (b + c)`. Induct on the rightmost variable `c`!',
    ),
    goalPreview: 'a b c : MyNat\n⊢ a + b + c = a + (b + c)',
    hints: [
      t(
        '对 `c` 归纳，遇到 `succ d hd` 时连续使用三次 `add_succ` 与一次 `hd`。',
        'Induct on `c`; in the `succ` branch rewrite with `add_succ` three times then `hd`.',
      ),
    ],
    starter: t(
      'theorem add_assoc (a b c : MyNat) : (a + b) + c = a + (b + c) := by\n  sorry\n',
      'theorem add_assoc (a b c : MyNat) : (a + b) + c = a + (b + c) := by\n  sorry\n',
    ),
    solution: t(
      'theorem add_assoc (a b c : MyNat) : (a + b) + c = a + (b + c) := by\n  induction c with\n  | zero => rw [add_zero, add_zero]\n  | succ d hd => rw [add_succ, add_succ, add_succ, hd]\n',
      'theorem add_assoc (a b c : MyNat) : (a + b) + c = a + (b + c) := by\n  induction c with\n  | zero => rw [add_zero, add_zero]\n  | succ d hd => rw [add_succ, add_succ, add_succ, hd]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: [...TUTORIAL_LEMMAS, 'zero_add', 'succ_add', 'add_comm'],
    unlocksLemma: 'add_assoc',
    preludeTheorem:
      'theorem add_assoc (a b c : MyNat) : (a + b) + c = a + (b + c) := by\n  induction c with\n  | zero => rw [add_zero, add_zero]\n  | succ d hd => rw [add_succ, add_succ, add_succ, hd]',
    quickChips: [
      chip(
        t('induction c with', 'induction c with'),
        'induction c with\n  | zero => rw [add_zero, add_zero]\n  | succ d hd => rw [add_succ, add_succ, add_succ, hd]',
        'tactic',
      ),
    ],
  },
  {
    slug: 'add-5',
    world: 'addition',
    order: 5,
    theoremName: 'add_right_comm',
    title: t('2-5 · 加法世界 Boss：add_right_comm', '2-5 · Addition Boss: add_right_comm'),
    story: t(
      '不需要归纳法！灵活组合结合律 `add_assoc` 与带具体参数的 `add_comm b c`，就能直接交换三连加法的后两项！',
      'No induction needed here! Combine `add_assoc`, `add_comm b c`, and `← add_assoc` to swap the last two summands.',
    ),
    goalPreview: 'a b c : MyNat\n⊢ a + b + c = a + c + b',
    hints: [
      t(
        '只需一行：`rw [add_assoc, add_comm b c, ← add_assoc]`。',
        'One line: `rw [add_assoc, add_comm b c, ← add_assoc]`.',
      ),
    ],
    starter: t(
      'theorem add_right_comm (a b c : MyNat) : a + b + c = a + c + b := by\n  sorry\n',
      'theorem add_right_comm (a b c : MyNat) : a + b + c = a + c + b := by\n  sorry\n',
    ),
    solution: t(
      'theorem add_right_comm (a b c : MyNat) : a + b + c = a + c + b := by\n  rw [add_assoc, add_comm b c, ← add_assoc]\n',
      'theorem add_right_comm (a b c : MyNat) : a + b + c = a + c + b := by\n  rw [add_assoc, add_comm b c, ← add_assoc]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: [...TUTORIAL_LEMMAS, 'zero_add', 'succ_add', 'add_comm', 'add_assoc'],
    unlocksLemma: 'add_right_comm',
    preludeTheorem:
      'theorem add_right_comm (a b c : MyNat) : a + b + c = a + c + b := by rw [add_assoc, add_comm b c, ← add_assoc]',
    quickChips: [
      chip(t('add_assoc', 'add_assoc'), 'add_assoc', 'lemma'),
      chip(t('add_comm b c', 'add_comm b c'), 'add_comm b c', 'lemma'),
      chip(t('← add_assoc', '← add_assoc'), '← add_assoc', 'lemma'),
    ],
  },

  ...NNG_ADV_LEVELS,
];

export const nngWorldById = (id?: string): NngWorld | undefined =>
  NNG_WORLDS.find((world) => world.id === id);

export const nngLevelBySlug = (slug?: string): NngLevel | undefined =>
  NNG_LEVELS.find((level) => level.slug === slug);

export const nngLevelsInWorld = (worldId: NngWorldId): NngLevel[] =>
  NNG_LEVELS.filter((level) => level.world === worldId).sort((a, b) => a.order - b.order);

export const nextNngLevel = (slug: string): NngLevel | undefined => {
  const index = NNG_LEVELS.findIndex((level) => level.slug === slug);
  if (index < 0 || index + 1 >= NNG_LEVELS.length) return undefined;
  return NNG_LEVELS[index + 1];
};

export const prevNngLevel = (slug: string): NngLevel | undefined => {
  const index = NNG_LEVELS.findIndex((level) => level.slug === slug);
  if (index <= 0) return undefined;
  return NNG_LEVELS[index - 1];
};

export const gamePath = (locale: Locale): string => `/${locale}/game`;

export const gameLevelPath = (locale: Locale, slug: string): string =>
  `/${locale}/game/${encodeURIComponent(slug)}`;

/** 为指定关卡构建纯 Init 隐藏前导代码：严格只注入“该关之前已证明的前置定理”。 */
export const buildLevelPrelude = (levelSlug: string): string => {
  const targetIndex = NNG_LEVELS.findIndex((level) => level.slug === levelSlug);
  const prior = targetIndex > 0 ? NNG_LEVELS.slice(0, targetIndex) : [];
  const theoremLines = prior.flatMap((level) => [
    level.preludeTheorem,
    ...(level.preludeCorollaries ?? []),
  ]);
  if (theoremLines.length === 0) return NNG_BASE_PRELUDE;
  return `${NNG_BASE_PRELUDE}\n\n${theoremLines.join('\n')}`;
};
