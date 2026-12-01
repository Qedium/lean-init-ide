/**
 * 自然数游戏（NNG 改编版）高阶世界关卡（World 3 乘法世界 · World 4 乘方世界）。
 */
import { nngChip, nngText, type NngLevel } from './nng-level-types';

export const NNG_ADV_LEVELS: readonly NngLevel[] = [
  // ==================== World 3: Multiplication ====================
  {
    slug: 'mul-1',
    world: 'multiplication',
    order: 1,
    theoremName: 'zero_mul',
    title: nngText('3-1 · 左乘零：zero_mul', '3-1 · Zero Times Any Number: zero_mul'),
    story: nngText(
      '欢迎来到乘法世界！我们只自带了右侧公理 `mul_zero : a * 0 = 0` 和 `mul_succ : a * succ b = a * b + a`。先用归纳法证出 `0 * m = 0`。',
      'Welcome to Multiplication World! Using `mul_zero` and `mul_succ`, prove by induction that `0 * m = 0`.',
    ),
    goalPreview: 'm : MyNat\n⊢ 0 * m = 0',
    hints: [
      nngText(
        '对 `m` 归纳：base 用 `mul_zero`，step 用 `rw [mul_succ, hd, add_zero]`。',
        'Induct on `m`: `rw [mul_zero]` then `rw [mul_succ, hd, add_zero]`.',
      ),
    ],
    starter: nngText(
      'theorem zero_mul (m : MyNat) : 0 * m = 0 := by\n  sorry\n',
      'theorem zero_mul (m : MyNat) : 0 * m = 0 := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem zero_mul (m : MyNat) : 0 * m = 0 := by\n  induction m with\n  | zero => rw [mul_zero]\n  | succ d hd => rw [mul_succ, hd, add_zero]\n',
      'theorem zero_mul (m : MyNat) : 0 * m = 0 := by\n  induction m with\n  | zero => rw [mul_zero]\n  | succ d hd => rw [mul_succ, hd, add_zero]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: ['mul_zero', 'mul_succ', 'add_zero', 'add_succ', 'add_right_comm'],
    unlocksLemma: 'zero_mul',
    preludeTheorem:
      'theorem zero_mul (m : MyNat) : 0 * m = 0 := by\n  induction m with\n  | zero => rw [mul_zero]\n  | succ d hd => rw [mul_succ, hd, add_zero]',
    quickChips: [
      nngChip(nngText('mul_zero', 'mul_zero'), 'mul_zero', 'lemma'),
      nngChip(nngText('mul_succ', 'mul_succ'), 'mul_succ', 'lemma'),
      nngChip(
        nngText('induction m with', 'induction m with'),
        'induction m with\n  | zero => rw [mul_zero]\n  | succ d hd => rw [mul_succ, hd, add_zero]',
        'tactic',
      ),
    ],
  },
  {
    slug: 'mul-2',
    world: 'multiplication',
    order: 2,
    theoremName: 'succ_mul',
    title: nngText('3-2 · 拆左后继乘法：succ_mul', '3-2 · Successor on Left: succ_mul'),
    story: nngText(
      '这关把刚刚证出的 `add_right_comm` 派上大用场：展开 `succ a * succ d` 和 `a * succ d` 后，用 `add_succ` 与 `add_right_comm` 整理项序！',
      'Here `add_right_comm` shines! After expanding both sides with `mul_succ` and `add_succ`, finish with `add_right_comm`.',
    ),
    goalPreview: 'a b : MyNat\n⊢ succ a * b = a * b + b',
    hints: [
      nngText(
        '对 `b` 做归纳：`succ` 分支中使用 `rw [mul_succ, mul_succ, hd, add_succ, add_succ, add_right_comm]`。',
        'Induct on `b`: in `succ d hd`, run `rw [mul_succ, mul_succ, hd, add_succ, add_succ, add_right_comm]`.',
      ),
    ],
    starter: nngText(
      'theorem succ_mul (a b : MyNat) : succ a * b = a * b + b := by\n  sorry\n',
      'theorem succ_mul (a b : MyNat) : succ a * b = a * b + b := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem succ_mul (a b : MyNat) : succ a * b = a * b + b := by\n  induction b with\n  | zero => rw [mul_zero, mul_zero, add_zero]\n  | succ d hd => rw [mul_succ, mul_succ, hd, add_succ, add_succ, add_right_comm]\n',
      'theorem succ_mul (a b : MyNat) : succ a * b = a * b + b := by\n  induction b with\n  | zero => rw [mul_zero, mul_zero, add_zero]\n  | succ d hd => rw [mul_succ, mul_succ, hd, add_succ, add_succ, add_right_comm]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: ['mul_zero', 'mul_succ', 'zero_mul', 'add_zero', 'add_succ', 'add_right_comm'],
    unlocksLemma: 'succ_mul',
    preludeTheorem:
      'theorem succ_mul (a b : MyNat) : succ a * b = a * b + b := by\n  induction b with\n  | zero => rw [mul_zero, mul_zero, add_zero]\n  | succ d hd => rw [mul_succ, mul_succ, hd, add_succ, add_succ, add_right_comm]',
    quickChips: [
      nngChip(nngText('add_right_comm', 'add_right_comm'), 'add_right_comm', 'lemma'),
      nngChip(
        nngText('induction b with', 'induction b with'),
        'induction b with\n  | zero => rw [mul_zero, mul_zero, add_zero]\n  | succ d hd => sorry',
        'tactic',
      ),
    ],
  },
  {
    slug: 'mul-3',
    world: 'multiplication',
    order: 3,
    theoremName: 'mul_comm',
    title: nngText('3-3 · 乘法交换律：mul_comm', '3-3 · Multiplication Commutes: mul_comm'),
    story: nngText(
      '结构和 `add_comm` 如出一辙！对 `b` 归纳，配合 `zero_mul` 与 `succ_mul` 即可一气呵成证出 `a * b = b * a`。',
      'Just like `add_comm`, induct on `b` using `zero_mul` and `succ_mul` to prove `a * b = b * a`.',
    ),
    goalPreview: 'a b : MyNat\n⊢ a * b = b * a',
    hints: [
      nngText(
        'zero 分支用 `rw [mul_zero, zero_mul]`；succ 分支用 `rw [mul_succ, hd, succ_mul]`。',
        'Zero: `rw [mul_zero, zero_mul]`; succ: `rw [mul_succ, hd, succ_mul]`.',
      ),
    ],
    starter: nngText(
      'theorem mul_comm (a b : MyNat) : a * b = b * a := by\n  sorry\n',
      'theorem mul_comm (a b : MyNat) : a * b = b * a := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem mul_comm (a b : MyNat) : a * b = b * a := by\n  induction b with\n  | zero => rw [mul_zero, zero_mul]\n  | succ d hd => rw [mul_succ, hd, succ_mul]\n',
      'theorem mul_comm (a b : MyNat) : a * b = b * a := by\n  induction b with\n  | zero => rw [mul_zero, zero_mul]\n  | succ d hd => rw [mul_succ, hd, succ_mul]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: ['mul_zero', 'mul_succ', 'zero_mul', 'succ_mul'],
    unlocksLemma: 'mul_comm',
    preludeTheorem:
      'theorem mul_comm (a b : MyNat) : a * b = b * a := by\n  induction b with\n  | zero => rw [mul_zero, zero_mul]\n  | succ d hd => rw [mul_succ, hd, succ_mul]',
    quickChips: [
      nngChip(nngText('zero_mul', 'zero_mul'), 'zero_mul', 'lemma'),
      nngChip(nngText('succ_mul', 'succ_mul'), 'succ_mul', 'lemma'),
    ],
  },
  {
    slug: 'mul-4',
    world: 'multiplication',
    order: 4,
    theoremName: 'mul_one',
    title: nngText('3-4 · 乘法单位元：mul_one', '3-4 · Multiplicative Identity: mul_one'),
    story: nngText(
      '把 `1` 写成 `succ 0`，展开 `mul_succ` 和 `mul_zero`，再借用 Addition World 学到的 `zero_add` 收尾（通关后同步解锁 `one_mul`）。',
      'Expand `1` with `one_eq_succ_zero`, then step through `mul_succ`, `mul_zero`, and `zero_add` (this also unlocks `one_mul`).',
    ),
    goalPreview: 'm : MyNat\n⊢ m * 1 = m',
    hints: [
      nngText(
        '一行直接搞定：`rw [one_eq_succ_zero, mul_succ, mul_zero, zero_add]`。',
        'Single line: `rw [one_eq_succ_zero, mul_succ, mul_zero, zero_add]`.',
      ),
    ],
    starter: nngText(
      'theorem mul_one (m : MyNat) : m * 1 = m := by\n  sorry\n',
      'theorem mul_one (m : MyNat) : m * 1 = m := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem mul_one (m : MyNat) : m * 1 = m := by\n  rw [one_eq_succ_zero, mul_succ, mul_zero, zero_add]\n',
      'theorem mul_one (m : MyNat) : m * 1 = m := by\n  rw [one_eq_succ_zero, mul_succ, mul_zero, zero_add]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: ['one_eq_succ_zero', 'mul_succ', 'mul_zero', 'zero_add'],
    unlocksLemma: 'mul_one / one_mul',
    preludeTheorem:
      'theorem mul_one (m : MyNat) : m * 1 = m := by rw [one_eq_succ_zero, mul_succ, mul_zero, zero_add]',
    preludeCorollaries: ['theorem one_mul (m : MyNat) : 1 * m = m := by rw [mul_comm, mul_one]'],
    quickChips: [
      nngChip(
        nngText('rw [one_eq_succ_zero, mul_succ, mul_zero, zero_add]', 'Unfold & simplify'),
        'rw [one_eq_succ_zero, mul_succ, mul_zero, zero_add]',
        'lemma',
      ),
    ],
  },
  {
    slug: 'mul-5',
    world: 'multiplication',
    order: 5,
    theoremName: 'two_mul',
    title: nngText('3-5 · 二倍等于相加：two_mul', '3-5 · Two Times a Number: two_mul'),
    story: nngText(
      '后面证明完全平方公式 `(a + b) ^ 2 = a ^ 2 + 2 * a * b + b ^ 2` 时会直接用到这条引理！拆开 `2 = succ 1` 再配合 `succ_mul` 与 `one_mul`。',
      'You will need `2 * m = m + m` for the Power World finale! Rewrite `2 = succ 1`, then apply `succ_mul` and `one_mul`.',
    ),
    goalPreview: 'm : MyNat\n⊢ 2 * m = m + m',
    hints: [
      nngText(
        '`rw [two_eq_succ_one, succ_mul, one_mul]`。',
        '`rw [two_eq_succ_one, succ_mul, one_mul]`.',
      ),
    ],
    starter: nngText(
      'theorem two_mul (m : MyNat) : 2 * m = m + m := by\n  sorry\n',
      'theorem two_mul (m : MyNat) : 2 * m = m + m := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem two_mul (m : MyNat) : 2 * m = m + m := by\n  rw [two_eq_succ_one, succ_mul, one_mul]\n',
      'theorem two_mul (m : MyNat) : 2 * m = m + m := by\n  rw [two_eq_succ_one, succ_mul, one_mul]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: ['two_eq_succ_one', 'succ_mul', 'one_mul'],
    unlocksLemma: 'two_mul',
    preludeTheorem:
      'theorem two_mul (m : MyNat) : 2 * m = m + m := by rw [two_eq_succ_one, succ_mul, one_mul]',
    quickChips: [
      nngChip(nngText('two_eq_succ_one', 'two_eq_succ_one'), 'two_eq_succ_one', 'lemma'),
      nngChip(nngText('succ_mul', 'succ_mul'), 'succ_mul', 'lemma'),
      nngChip(nngText('one_mul', 'one_mul'), 'one_mul', 'lemma'),
    ],
  },
  {
    slug: 'mul-6',
    world: 'multiplication',
    order: 6,
    theoremName: 'mul_add',
    title: nngText('3-6 · 左分配律：mul_add', '3-6 · Left Distributivity: mul_add'),
    story: nngText(
      '证明乘法对加法的左分配律 `a * (b + c) = a * b + a * c`；通关后还会自动把右分配律 `add_mul` 一并加入你的定理库！',
      'Prove left distributivity `a * (b + c) = a * b + a * c` by inducting on `c` (this also unlocks right distributivity `add_mul`).',
    ),
    goalPreview: 'a b c : MyNat\n⊢ a * (b + c) = a * b + a * c',
    hints: [
      nngText(
        '对 `c` 做归纳：`succ` 分支按 `add_succ, mul_succ, mul_succ, hd, add_assoc` 展开并重新结合括号。',
        'Induct on `c`; in the `succ` branch rewrite `add_succ`, `mul_succ`, `mul_succ`, `hd`, and `add_assoc`.',
      ),
    ],
    starter: nngText(
      'theorem mul_add (a b c : MyNat) : a * (b + c) = a * b + a * c := by\n  sorry\n',
      'theorem mul_add (a b c : MyNat) : a * (b + c) = a * b + a * c := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem mul_add (a b c : MyNat) : a * (b + c) = a * b + a * c := by\n  induction c with\n  | zero => rw [add_zero, mul_zero, add_zero]\n  | succ d hd => rw [add_succ, mul_succ, mul_succ, hd, add_assoc]\n',
      'theorem mul_add (a b c : MyNat) : a * (b + c) = a * b + a * c := by\n  induction c with\n  | zero => rw [add_zero, mul_zero, add_zero]\n  | succ d hd => rw [add_succ, mul_succ, mul_succ, hd, add_assoc]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: ['add_zero', 'add_succ', 'mul_zero', 'mul_succ', 'add_assoc'],
    unlocksLemma: 'mul_add / add_mul',
    preludeTheorem:
      'theorem mul_add (a b c : MyNat) : a * (b + c) = a * b + a * c := by\n  induction c with\n  | zero => rw [add_zero, mul_zero, add_zero]\n  | succ d hd => rw [add_succ, mul_succ, mul_succ, hd, add_assoc]',
    preludeCorollaries: [
      'theorem add_mul (a b c : MyNat) : (a + b) * c = a * c + b * c := by rw [mul_comm, mul_add, mul_comm a c, mul_comm b c]',
    ],
    quickChips: [
      nngChip(
        nngText('induction c with', 'induction c with'),
        'induction c with\n  | zero => rw [add_zero, mul_zero, add_zero]\n  | succ d hd => rw [add_succ, mul_succ, mul_succ, hd, add_assoc]',
        'tactic',
      ),
    ],
  },
  {
    slug: 'mul-7',
    world: 'multiplication',
    order: 7,
    theoremName: 'mul_assoc',
    title: nngText('3-7 · 乘法世界 Boss：mul_assoc', '3-7 · Multiplication Boss: mul_assoc'),
    story: nngText(
      '用刚证完的 `mul_add` 来攻克乘法结合律 `(a * b) * c = a * (b * c)`，为最后的乘方世界扫清一切障碍！',
      'Use your fresh `mul_add` theorem to prove `(a * b) * c = a * (b * c)` and unlock Power World!',
    ),
    goalPreview: 'a b c : MyNat\n⊢ a * b * c = a * (b * c)',
    hints: [
      nngText(
        '对 `c` 归纳：`succ` 分支中使用 `rw [mul_succ, mul_succ, mul_add, hd]`。',
        'Induct on `c`; in the `succ` branch use `rw [mul_succ, mul_succ, mul_add, hd]`.',
      ),
    ],
    starter: nngText(
      'theorem mul_assoc (a b c : MyNat) : (a * b) * c = a * (b * c) := by\n  sorry\n',
      'theorem mul_assoc (a b c : MyNat) : (a * b) * c = a * (b * c) := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem mul_assoc (a b c : MyNat) : (a * b) * c = a * (b * c) := by\n  induction c with\n  | zero => rw [mul_zero, mul_zero, mul_zero]\n  | succ d hd => rw [mul_succ, mul_succ, mul_add, hd]\n',
      'theorem mul_assoc (a b c : MyNat) : (a * b) * c = a * (b * c) := by\n  induction c with\n  | zero => rw [mul_zero, mul_zero, mul_zero]\n  | succ d hd => rw [mul_succ, mul_succ, mul_add, hd]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: ['mul_zero', 'mul_succ', 'mul_add'],
    unlocksLemma: 'mul_assoc',
    preludeTheorem:
      'theorem mul_assoc (a b c : MyNat) : (a * b) * c = a * (b * c) := by\n  induction c with\n  | zero => rw [mul_zero, mul_zero, mul_zero]\n  | succ d hd => rw [mul_succ, mul_succ, mul_add, hd]',
    quickChips: [
      nngChip(
        nngText('induction c with', 'induction c with'),
        'induction c with\n  | zero => rw [mul_zero, mul_zero, mul_zero]\n  | succ d hd => rw [mul_succ, mul_succ, mul_add, hd]',
        'tactic',
      ),
    ],
  },

  // ==================== World 4: Power ====================
  {
    slug: 'pow-1',
    world: 'power',
    order: 1,
    theoremName: 'zero_pow_zero',
    title: nngText('4-1 · 零的零次方：0 ^ 0 = 1', '4-1 · Zero to Zero: zero_pow_zero'),
    story: nngText(
      '来到压轴的乘方世界！在自然数构造中，公理 `pow_zero` 直接规定了任意自然数的 0 次方都等于 1——包括 `0 ^ 0`。',
      'Welcome to Power World! By definition of `pow_zero`, every `MyNat` raised to the `0`th power equals `1`—even `0 ^ 0`.',
    ),
    goalPreview: '⊢ 0 ^ 0 = 1',
    hints: [nngText('直接用公理：`rw [pow_zero]`。', 'Simply rewrite with `rw [pow_zero]`.')],
    starter: nngText(
      'theorem zero_pow_zero : (0 : MyNat) ^ (0 : MyNat) = 1 := by\n  sorry\n',
      'theorem zero_pow_zero : (0 : MyNat) ^ (0 : MyNat) = 1 := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem zero_pow_zero : (0 : MyNat) ^ (0 : MyNat) = 1 := by\n  rw [pow_zero]\n',
      'theorem zero_pow_zero : (0 : MyNat) ^ (0 : MyNat) = 1 := by\n  rw [pow_zero]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: ['pow_zero', 'pow_succ'],
    unlocksLemma: 'zero_pow_zero',
    preludeTheorem: 'theorem zero_pow_zero : (0 : MyNat) ^ (0 : MyNat) = 1 := by rw [pow_zero]',
    quickChips: [nngChip(nngText('rw [pow_zero]', 'rw [pow_zero]'), 'rw [pow_zero]', 'lemma')],
  },
  {
    slug: 'pow-2',
    world: 'power',
    order: 2,
    theoremName: 'pow_one',
    title: nngText('4-2 · 一次幂：a ^ 1 = a', '4-2 · Power of One: pow_one'),
    story: nngText(
      '拆开 `1 = succ 0`，结合 `pow_succ`、`pow_zero` 与乘法世界的 `one_mul`，证明 `a ^ 1 = a`。',
      'Unfold `1 = succ 0`, apply `pow_succ` and `pow_zero`, and finish with `one_mul`.',
    ),
    goalPreview: 'a : MyNat\n⊢ a ^ 1 = a',
    hints: [
      nngText(
        '`rw [one_eq_succ_zero, pow_succ, pow_zero, one_mul]`。',
        '`rw [one_eq_succ_zero, pow_succ, pow_zero, one_mul]`.',
      ),
    ],
    starter: nngText(
      'theorem pow_one (a : MyNat) : a ^ (1 : MyNat) = a := by\n  sorry\n',
      'theorem pow_one (a : MyNat) : a ^ (1 : MyNat) = a := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem pow_one (a : MyNat) : a ^ (1 : MyNat) = a := by\n  rw [one_eq_succ_zero, pow_succ, pow_zero, one_mul]\n',
      'theorem pow_one (a : MyNat) : a ^ (1 : MyNat) = a := by\n  rw [one_eq_succ_zero, pow_succ, pow_zero, one_mul]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: ['one_eq_succ_zero', 'pow_succ', 'pow_zero', 'one_mul'],
    unlocksLemma: 'pow_one',
    preludeTheorem:
      'theorem pow_one (a : MyNat) : a ^ (1 : MyNat) = a := by rw [one_eq_succ_zero, pow_succ, pow_zero, one_mul]',
    quickChips: [
      nngChip(
        nngText('rw [one_eq_succ_zero, pow_succ, pow_zero, one_mul]', 'Prove pow_one'),
        'rw [one_eq_succ_zero, pow_succ, pow_zero, one_mul]',
        'lemma',
      ),
    ],
  },
  {
    slug: 'pow-3',
    world: 'power',
    order: 3,
    theoremName: 'pow_two',
    title: nngText('4-3 · 平方的定义：a ^ 2 = a * a', '4-3 · Squaring: pow_two'),
    story: nngText(
      '马上用上刚才证明的 `pow_one`！把指数 `2` 拆成 `succ 1`，`a ^ 2` 就干净利落地化成了 `a * a`。',
      'Put `pow_one` right to work: expand `2 = succ 1` with `pow_succ` and `pow_one` to obtain `a * a`.',
    ),
    goalPreview: 'a : MyNat\n⊢ a ^ 2 = a * a',
    hints: [
      nngText(
        '`rw [two_eq_succ_one, pow_succ, pow_one]`。',
        '`rw [two_eq_succ_one, pow_succ, pow_one]`.',
      ),
    ],
    starter: nngText(
      'theorem pow_two (a : MyNat) : a ^ (2 : MyNat) = a * a := by\n  sorry\n',
      'theorem pow_two (a : MyNat) : a ^ (2 : MyNat) = a * a := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem pow_two (a : MyNat) : a ^ (2 : MyNat) = a * a := by\n  rw [two_eq_succ_one, pow_succ, pow_one]\n',
      'theorem pow_two (a : MyNat) : a ^ (2 : MyNat) = a * a := by\n  rw [two_eq_succ_one, pow_succ, pow_one]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: ['two_eq_succ_one', 'pow_succ', 'pow_one'],
    unlocksLemma: 'pow_two',
    preludeTheorem:
      'theorem pow_two (a : MyNat) : a ^ (2 : MyNat) = a * a := by rw [two_eq_succ_one, pow_succ, pow_one]',
    quickChips: [
      nngChip(
        nngText('rw [two_eq_succ_one, pow_succ, pow_one]', 'Prove pow_two'),
        'rw [two_eq_succ_one, pow_succ, pow_one]',
        'lemma',
      ),
    ],
  },
  {
    slug: 'pow-4',
    world: 'power',
    order: 4,
    theoremName: 'pow_add',
    title: nngText('4-4 · 同底数幂相乘：pow_add', '4-4 · Sum of Exponents: pow_add'),
    story: nngText(
      '对指数 `n` 做数学归纳，用 `pow_succ` 和乘法结合律 `mul_assoc` 证明中学最熟的幂律 `a ^ (m + n) = a ^ m * a ^ n`！',
      'Induct on `n` and pair `pow_succ` with `mul_assoc` to prove `a ^ (m + n) = a ^ m * a ^ n`.',
    ),
    goalPreview: 'a m n : MyNat\n⊢ a ^ (m + n) = a ^ m * a ^ n',
    hints: [
      nngText(
        'zero 分支用 `rw [add_zero, pow_zero, mul_one]`；succ 分支用 `rw [add_succ, pow_succ, pow_succ, hd, mul_assoc]`。',
        'Zero: `rw [add_zero, pow_zero, mul_one]`; succ: `rw [add_succ, pow_succ, pow_succ, hd, mul_assoc]`.',
      ),
    ],
    starter: nngText(
      'theorem pow_add (a m n : MyNat) : a ^ (m + n) = a ^ m * a ^ n := by\n  sorry\n',
      'theorem pow_add (a m n : MyNat) : a ^ (m + n) = a ^ m * a ^ n := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem pow_add (a m n : MyNat) : a ^ (m + n) = a ^ m * a ^ n := by\n  induction n with\n  | zero => rw [add_zero, pow_zero, mul_one]\n  | succ d hd => rw [add_succ, pow_succ, pow_succ, hd, mul_assoc]\n',
      'theorem pow_add (a m n : MyNat) : a ^ (m + n) = a ^ m * a ^ n := by\n  induction n with\n  | zero => rw [add_zero, pow_zero, mul_one]\n  | succ d hd => rw [add_succ, pow_succ, pow_succ, hd, mul_assoc]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: ['add_zero', 'add_succ', 'pow_zero', 'pow_succ', 'mul_one', 'mul_assoc'],
    unlocksLemma: 'pow_add',
    preludeTheorem:
      'theorem pow_add (a m n : MyNat) : a ^ (m + n) = a ^ m * a ^ n := by\n  induction n with\n  | zero => rw [add_zero, pow_zero, mul_one]\n  | succ d hd => rw [add_succ, pow_succ, pow_succ, hd, mul_assoc]',
    quickChips: [
      nngChip(
        nngText('induction n with', 'induction n with'),
        'induction n with\n  | zero => rw [add_zero, pow_zero, mul_one]\n  | succ d hd => rw [add_succ, pow_succ, pow_succ, hd, mul_assoc]',
        'tactic',
      ),
    ],
  },
  {
    slug: 'pow-5',
    world: 'power',
    order: 5,
    theoremName: 'add_sq',
    title: nngText(
      '4-5 · 终极 Boss：完全平方公式',
      '4-5 · Final Boss: Binomial Square (a + b) ^ 2',
    ),
    story: nngText(
      '从 `inductive MyNat` 的两个构造子出发，整套算术大厦已在你手下建成！调动 `pow_two`、`mul_add`、`add_mul`、`mul_comm`、`two_mul` 与 `add_assoc` 拿下首期终极 Boss！',
      'From bare Peano `zero` and `succ`, you built arithmetic from scratch. Combine `pow_two`, `mul_add`, `add_mul`, `mul_comm`, `two_mul`, and `add_assoc` to claim the crown!',
    ),
    goalPreview: 'a b : MyNat\n⊢ (a + b) ^ 2 = a ^ 2 + 2 * a * b + b ^ 2',
    hints: [
      nngText(
        '第 1 步：`rw [pow_two, pow_two, pow_two]` 把全部平方化成自乘。',
        'Step 1: `rw [pow_two, pow_two, pow_two]` turns every square into multiplication.',
      ),
      nngText(
        '第 2 步：展开乘积 `rw [mul_add, add_mul, add_mul, mul_comm b a]`，右侧 `rw [two_mul, add_mul]`，最后 `rw [← add_assoc, ← add_assoc]` 对齐括号！',
        'Step 2: `rw [mul_add, add_mul, add_mul, mul_comm b a, two_mul, add_mul, ← add_assoc, ← add_assoc]`.',
      ),
    ],
    starter: nngText(
      'theorem add_sq (a b : MyNat) : (a + b) ^ (2 : MyNat) = a ^ (2 : MyNat) + 2 * a * b + b ^ (2 : MyNat) := by\n  sorry\n',
      'theorem add_sq (a b : MyNat) : (a + b) ^ (2 : MyNat) = a ^ (2 : MyNat) + 2 * a * b + b ^ (2 : MyNat) := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem add_sq (a b : MyNat) : (a + b) ^ (2 : MyNat) = a ^ (2 : MyNat) + 2 * a * b + b ^ (2 : MyNat) := by\n  rw [pow_two, pow_two, pow_two]\n  rw [mul_add, add_mul, add_mul]\n  rw [mul_comm b a]\n  rw [two_mul, add_mul]\n  rw [← add_assoc, ← add_assoc]\n',
      'theorem add_sq (a b : MyNat) : (a + b) ^ (2 : MyNat) = a ^ (2 : MyNat) + 2 * a * b + b ^ (2 : MyNat) := by\n  rw [pow_two, pow_two, pow_two]\n  rw [mul_add, add_mul, add_mul]\n  rw [mul_comm b a]\n  rw [two_mul, add_mul]\n  rw [← add_assoc, ← add_assoc]\n',
    ),
    allowedTactics: ['rfl', 'rw', 'rw_rev', 'symm', 'induction'],
    unlockedLemmas: ['pow_two', 'mul_add', 'add_mul', 'mul_comm', 'two_mul', 'add_assoc'],
    unlocksLemma: 'add_sq',
    preludeTheorem:
      'theorem add_sq (a b : MyNat) : (a + b) ^ (2 : MyNat) = a ^ (2 : MyNat) + 2 * a * b + b ^ (2 : MyNat) := by\n  rw [pow_two, pow_two, pow_two, mul_add, add_mul, add_mul, mul_comm b a, two_mul, add_mul, ← add_assoc, ← add_assoc]',
    quickChips: [
      nngChip(
        nngText('拆全部平方 pow_two', 'Unfold pow_two'),
        'rw [pow_two, pow_two, pow_two]',
        'lemma',
      ),
      nngChip(nngText('乘法分配律展开', 'Distribute'), 'rw [mul_add, add_mul, add_mul]', 'lemma'),
      nngChip(
        nngText('交换并拆 2 * a', 'mul_comm & two_mul'),
        'rw [mul_comm b a, two_mul, add_mul]',
        'lemma',
      ),
      nngChip(nngText('对齐加法括号', 'Reassociate +'), 'rw [← add_assoc, ← add_assoc]', 'lemma'),
    ],
  },
];
