/**
 * NNG4 Multiplication 世界关卡数据（1:1 移植自 leanprover-community/NNG4）。
 * 故事、提示、定理陈述、解锁顺序与参考证明均取自上游 Apache-2.0 源码。
 */
import { nngChip, nngText, type NngLevel } from './nng-level-types';

export const NNG_MULTIPLICATION_LEVELS: readonly NngLevel[] = [
  {
    slug: 'multiplication-1',
    world: 'multiplication',
    order: 1,
    number: 1,
    theoremName: 'mul_one',
    theoremTab: '*',
    title: nngText('mul_one', 'mul_one'),
    story: nngText(
      '查看引理区中的新“*”标签，包含 `mul_zero` 和 `mul_succ`。\n目前这些是我们唯一知道的关于乘法的事实。\n让我们再证明九个。\n\n让我们从一个热身开始：这个不需要归纳，\n因为我们知道 `1` 是一个后继数。',
      '\n\nSee the new "*" tab in your lemmas, containing `mul_zero` and `mul_succ`.\nRight now these are the only facts we know about multiplication.\nLet\'s prove nine more.\n\nLet\'s start with a warm-up: no induction needed for this one,\nbecause we know `1` is a successor.\n',
    ),
    goalPreview: 'm : ℕ\n⊢ m * 1 = m',
    hints: [],
    statement: nngText(
      'theorem mul_one (m : ℕ) : m * 1 = m',
      'theorem mul_one (m : ℕ) : m * 1 = m',
    ),
    starter: nngText(
      'theorem mul_one (m : ℕ) : m * 1 = m := by\n  sorry\n',
      'theorem mul_one (m : ℕ) : m * 1 = m := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem mul_one (m : ℕ) : m * 1 = m := by\n  rw [one_eq_succ_zero]\n  rw [mul_succ]\n  rw [mul_zero]\n  rw [zero_add]\n  rfl\n',
      'theorem mul_one (m : ℕ) : m * 1 = m := by\n  rw [one_eq_succ_zero]\n  rw [mul_succ]\n  rw [mul_zero]\n  rw [zero_add]\n  rfl\n',
    ),
    conclusion: nngText('', ''),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: [
      'mul_zero',
      'mul_succ',
      'succ_eq_add_one',
      'zero_add',
      'succ_add',
      'add_comm',
      'add_assoc',
      'add_right_comm',
    ],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'mul_zero',
        doc: nngText(
          '`mul_zero m` 是 `m * 0 = 0` 的证明。',
          '`mul_zero m` is the proof that `m * 0 = 0`.',
        ),
      },
      {
        name: 'mul_succ',
        doc: nngText(
          '`mul_succ a b` 是 `a * succ b = a * b + a` 的证明。',
          '`mul_succ a b` is the proof that `a * succ b = a * b + a`.',
        ),
      },
      {
        name: 'mul_one',
        doc: nngText(
          '`mul_one m` 是 `m * 1 = m` 的证明。',
          '`mul_one m` is the proof that `m * 1 = m`.',
        ),
      },
    ],
    unlocksDefinitions: [
      {
        name: 'Mul',
        notation: nngText('*', '*'),
        doc: nngText(
          '`Mul a b`，其符号表示为 `a * b`，是自然数的常规乘积。它是通过两条规则定义的：',
          '`Mul a b`, with notation `a * b`, is the usual\n  product of natural numbers. Internally it is\n  via two axioms:',
        ),
      },
    ],
    preludeTheorem: 'axiom mul_one (m : ℕ) : m * 1 = m',
    quickChips: [
      nngChip(nngText('mul_zero', 'mul_zero'), 'rw [mul_zero]', 'lemma'),
      nngChip(nngText('mul_succ', 'mul_succ'), 'rw [mul_succ]', 'lemma'),
    ],
  },
  {
    slug: 'multiplication-2',
    world: 'multiplication',
    order: 2,
    number: 2,
    theoremName: 'zero_mul',
    theoremTab: '',
    title: nngText('zero_mul', 'zero_mul'),
    story: nngText(
      '我们的第一个挑战是`mul_comm x y : x * y = y * x`，\n我们想通过归纳法来证明这一点。在证明0的目标下我们需要 `mul_zero` （我们有）和 `zero_mul` （我们没有），所以让我们从这里开始。',
      "\nOur first challenge is `mul_comm x y : x * y = y * x`,\nand we want to prove it by induction. The zero\ncase will need `mul_zero` (which we have)\nand `zero_mul` (which we don't), so let's\nstart with this.\n",
    ),
    goalPreview: 'm : ℕ\n⊢ 0 * m = 0',
    hints: [
      {
        text: nngText('You should start with `induction`.', 'You should start with `induction`.'),
        hidden: true,
      },
    ],
    statement: nngText(
      'theorem zero_mul (m : ℕ) : 0 * m = 0',
      'theorem zero_mul (m : ℕ) : 0 * m = 0',
    ),
    starter: nngText(
      'theorem zero_mul (m : ℕ) : 0 * m = 0 := by\n  sorry\n',
      'theorem zero_mul (m : ℕ) : 0 * m = 0 := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem zero_mul (m : ℕ) : 0 * m = 0 := by\n  induction m with d hd\n  · rw [mul_zero]\n    rfl\n  · rw [mul_succ]\n    rw [hd]\n    rw [add_zero]\n    rfl\n',
      'theorem zero_mul (m : ℕ) : 0 * m = 0 := by\n  induction m with d hd\n  · rw [mul_zero]\n    rfl\n  · rw [mul_succ]\n    rw [hd]\n    rw [add_zero]\n    rfl\n',
    ),
    conclusion: nngText('', ''),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: [
      'succ_eq_add_one',
      'zero_add',
      'succ_add',
      'add_comm',
      'add_assoc',
      'add_right_comm',
      'mul_one',
    ],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'zero_mul',
        doc: nngText(
          '`zero_mul m` is the proof that `0 * m = 0`.',
          '`zero_mul m` is the proof that `0 * m = 0`.',
        ),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom zero_mul (m : ℕ) : 0 * m = 0',
    quickChips: [
      nngChip(
        nngText('induction m with d hd', 'induction m with d hd'),
        'induction m with d hd',
        'tactic',
      ),
      nngChip(nngText('· rw [mul_zero]', '· rw [mul_zero]'), '· rw [mul_zero]', 'tactic'),
      nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic'),
      nngChip(nngText('· rw [mul_succ]', '· rw [mul_succ]'), '· rw [mul_succ]', 'tactic'),
    ],
  },
  {
    slug: 'multiplication-3',
    world: 'multiplication',
    order: 3,
    number: 3,
    theoremName: 'succ_mul',
    theoremTab: '*',
    title: nngText('succ_mul', 'succ_mul'),
    story: nngText(
      '同样，我们有 `mul_succ`，\n但我们需要 `succ_mul`（猜猜它是什么意思 —— 也许你已经掌握了 Lean 的命名范式）。\n\n加法世界中的最后一关会在这个关卡中帮助你。\n如果你忘记了它是什么，你可以通过点击房屋图标回到主界面，然后看一看。\n你不会因此失去任何进度。',
      "\nSimilarly we have `mul_succ`\nbut we're going to need `succ_mul` (guess what it says -- maybe you\nare getting the hang of Lean's naming conventions).\n\nThe last level from addition world might help you in this level.\nIf you can't remember what it is, you can go back to the\nhome screen by clicking the house icon and then taking a look.\nYou won't lose any progress.\n",
    ),
    goalPreview: 'a b : ℕ\n⊢ succ a * b = a * b + b',
    hints: [],
    statement: nngText(
      'theorem succ_mul (a b : ℕ) : succ a * b = a * b + b',
      'theorem succ_mul (a b : ℕ) : succ a * b = a * b + b',
    ),
    starter: nngText(
      'theorem succ_mul (a b : ℕ) : succ a * b = a * b + b := by\n  sorry\n',
      'theorem succ_mul (a b : ℕ) : succ a * b = a * b + b := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem succ_mul (a b : ℕ) : succ a * b = a * b + b := by\n  induction b with d hd\n  · rw [mul_zero]\n    rw [mul_zero]\n    rw [add_zero]\n    rfl\n  · rw [mul_succ]\n    rw [mul_succ]\n    rw [hd]\n    rw [add_succ]\n    rw [add_succ]\n    rw [add_right_comm]\n    rfl\n',
      'theorem succ_mul (a b : ℕ) : succ a * b = a * b + b := by\n  induction b with d hd\n  · rw [mul_zero]\n    rw [mul_zero]\n    rw [add_zero]\n    rfl\n  · rw [mul_succ]\n    rw [mul_succ]\n    rw [hd]\n    rw [add_succ]\n    rw [add_succ]\n    rw [add_right_comm]\n    rfl\n',
    ),
    conclusion: nngText('', ''),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: [
      'succ_eq_add_one',
      'zero_add',
      'succ_add',
      'add_comm',
      'add_assoc',
      'add_right_comm',
      'mul_one',
      'zero_mul',
    ],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'succ_mul',
        doc: nngText(
          '`succ_mul a b` is the proof that `succ a * b = a * b + b`.',
          '`succ_mul a b` is the proof that `succ a * b = a * b + b`.',
        ),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom succ_mul (a b : ℕ) : succ a * b = a * b + b',
    quickChips: [
      nngChip(
        nngText('induction b with d hd', 'induction b with d hd'),
        'induction b with d hd',
        'tactic',
      ),
      nngChip(nngText('· rw [mul_zero]', '· rw [mul_zero]'), '· rw [mul_zero]', 'tactic'),
      nngChip(nngText('rw [mul_zero]', 'rw [mul_zero]'), 'rw [mul_zero]', 'tactic'),
      nngChip(nngText('rw [add_zero]', 'rw [add_zero]'), 'rw [add_zero]', 'tactic'),
    ],
  },
  {
    slug: 'multiplication-4',
    world: 'multiplication',
    order: 4,
    number: 4,
    theoremName: 'mul_comm',
    theoremTab: '*',
    title: nngText('mul_comm', 'mul_comm'),
    story: nngText(
      '乘法世界的第一个小 Boss 是 `mul_comm x y : x * y = y * x`。\n\n当你证明了这个定理后，我们将有一些“多余”的证明\n例如 `zero_mul`，它现在可以轻松地从 `mul_zero` 中推导出来。\n但无论如何我们都会保留这些证明，因为\n拥有适合工作的工具会很方便。',
      "\nThe first sub-boss of Multiplication World is `mul_comm x y : x * y = y * x`.\n\nWhen you've proved this theorem we will have \"spare\" proofs\nsuch as `zero_mul`, which is now easily deducible from `mul_zero`.\nBut we'll keep hold of these proofs anyway, because it's convenient\nto have exactly the right tool for a job.\n",
    ),
    goalPreview: 'a b : ℕ\n⊢ a * b = b * a',
    hints: [],
    statement: nngText(
      'theorem mul_comm (a b : ℕ) : a * b = b * a',
      'theorem mul_comm (a b : ℕ) : a * b = b * a',
    ),
    starter: nngText(
      'theorem mul_comm (a b : ℕ) : a * b = b * a := by\n  sorry\n',
      'theorem mul_comm (a b : ℕ) : a * b = b * a := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem mul_comm (a b : ℕ) : a * b = b * a := by\n  induction b with d hd\n  · rw [zero_mul]\n    rw [mul_zero]\n    rfl\n  · rw [succ_mul]\n    rw [← hd]\n    rw [mul_succ]\n    rfl\n',
      'theorem mul_comm (a b : ℕ) : a * b = b * a := by\n  induction b with d hd\n  · rw [zero_mul]\n    rw [mul_zero]\n    rfl\n  · rw [succ_mul]\n    rw [← hd]\n    rw [mul_succ]\n    rfl\n',
    ),
    conclusion: nngText('', ''),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: [
      'succ_eq_add_one',
      'zero_add',
      'succ_add',
      'add_comm',
      'add_assoc',
      'add_right_comm',
      'mul_one',
      'zero_mul',
      'succ_mul',
    ],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'mul_comm',
        doc: nngText(
          '`mul_comm` 是乘法可交换的证明。更确切地说，\n`mul_comm a b` 是 `a * b = b * a` 的证明。',
          '`mul_comm` is the proof that multiplication is commutative. More precisely,\n`mul_comm a b` is the proof that `a * b = b * a`.',
        ),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom mul_comm (a b : ℕ) : a * b = b * a',
    quickChips: [
      nngChip(
        nngText('induction b with d hd', 'induction b with d hd'),
        'induction b with d hd',
        'tactic',
      ),
      nngChip(nngText('· rw [zero_mul]', '· rw [zero_mul]'), '· rw [zero_mul]', 'tactic'),
      nngChip(nngText('rw [mul_zero]', 'rw [mul_zero]'), 'rw [mul_zero]', 'tactic'),
      nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic'),
    ],
  },
  {
    slug: 'multiplication-5',
    world: 'multiplication',
    order: 5,
    number: 5,
    theoremName: 'one_mul',
    theoremTab: '*',
    title: nngText('one_mul', 'one_mul'),
    story: nngText(
      '您可以至少通过三种方式证明 $1\\times m=m$。\n通过归纳法，或使用 `succ_mul`，或\n通过使用交换律。你认为哪个最快？',
      '\nYou can prove $1\\times m=m$ in at least three ways.\nEither by induction, or by using `succ_mul`, or\nby using commutativity. Which do you think is quickest?\n',
    ),
    goalPreview: 'm : ℕ\n⊢ 1 * m = m',
    hints: [],
    statement: nngText(
      'theorem one_mul (m : ℕ) : 1 * m = m',
      'theorem one_mul (m : ℕ) : 1 * m = m',
    ),
    starter: nngText(
      'theorem one_mul (m : ℕ) : 1 * m = m := by\n  sorry\n',
      'theorem one_mul (m : ℕ) : 1 * m = m := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem one_mul (m : ℕ) : 1 * m = m := by\n  rw [mul_comm, mul_one]\n  rfl\n',
      'theorem one_mul (m : ℕ) : 1 * m = m := by\n  rw [mul_comm, mul_one]\n  rfl\n',
    ),
    conclusion: nngText(
      '这是我的解法：\n```\nrw [mul_comm, mul_one]\nrfl\n```',
      "\nHere's my solution:\n```\nrw [mul_comm, mul_one]\nrfl\n```\n",
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: [
      'succ_eq_add_one',
      'zero_add',
      'succ_add',
      'add_comm',
      'add_assoc',
      'add_right_comm',
      'mul_one',
      'zero_mul',
      'succ_mul',
      'mul_comm',
    ],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'one_mul',
        doc: nngText('`one_mul m` 是证明 `1 * m = m`。', '`one_mul m` is the proof `1 * m = m`.'),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom one_mul (m : ℕ) : 1 * m = m',
    quickChips: [
      nngChip(
        nngText('rw [mul_comm, mul_one]', 'rw [mul_comm, mul_one]'),
        'rw [mul_comm, mul_one]',
        'tactic',
      ),
      nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic'),
    ],
  },
  {
    slug: 'multiplication-6',
    world: 'multiplication',
    order: 6,
    number: 6,
    theoremName: 'two_mul',
    theoremTab: '*',
    title: nngText('two_mul', 'two_mul'),
    story: nngText(
      '这个关卡比你想象的更重要；在之后与一个大boss战斗时，它将帮助你。',
      '\nThis level is more important than you think; it plays\na useful role when battling a big boss later on.\n',
    ),
    goalPreview: 'm : ℕ\n⊢ 2 * m = m + m',
    hints: [],
    statement: nngText(
      'theorem two_mul (m : ℕ) : 2 * m = m + m',
      'theorem two_mul (m : ℕ) : 2 * m = m + m',
    ),
    starter: nngText(
      'theorem two_mul (m : ℕ) : 2 * m = m + m := by\n  sorry\n',
      'theorem two_mul (m : ℕ) : 2 * m = m + m := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem two_mul (m : ℕ) : 2 * m = m + m := by\n  rw [two_eq_succ_one, succ_mul, one_mul]\n  rfl\n',
      'theorem two_mul (m : ℕ) : 2 * m = m + m := by\n  rw [two_eq_succ_one, succ_mul, one_mul]\n  rfl\n',
    ),
    conclusion: nngText(
      '这是我的解法：\n```\nrw [two_eq_succ_one, succ_mul, one_mul]\nrfl\n```',
      "\nHere's my solution:\n```\nrw [two_eq_succ_one, succ_mul, one_mul]\nrfl\n```\n",
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: [
      'succ_eq_add_one',
      'zero_add',
      'succ_add',
      'add_comm',
      'add_assoc',
      'add_right_comm',
      'mul_one',
      'zero_mul',
      'succ_mul',
      'mul_comm',
      'one_mul',
    ],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'two_mul',
        doc: nngText(
          '`two_mul m` 是 `2 * m = m + m` 的证明。',
          '`two_mul m` is the proof that `2 * m = m + m`.',
        ),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom two_mul (m : ℕ) : 2 * m = m + m',
    quickChips: [
      nngChip(
        nngText(
          'rw [two_eq_succ_one, succ_mul, one_mul]',
          'rw [two_eq_succ_one, succ_mul, one_mul]',
        ),
        'rw [two_eq_succ_one, succ_mul, one_mul]',
        'tactic',
      ),
      nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic'),
    ],
  },
  {
    slug: 'multiplication-7',
    world: 'multiplication',
    order: 7,
    number: 7,
    theoremName: 'mul_add',
    theoremTab: '*',
    title: nngText('mul_add', 'mul_add'),
    story: nngText(
      '我们的下一个目标是“左右分配律”，意思是 $a(b+c)=ab+ac$ 和 $(b+c)a=ba+ca$。与其用这样稍显浮夸的名字，不如使用 Lean 中的证明名称，它们是描述性的。\n让我们从 `mul_add a b c` 开始，这是 `a * (b + c) = a * b + a * c` 的证明。注意左边包含一个乘法然后是一个加法。',
      '\nOur next goal is "left and right distributivity",\nmeaning $a(b+c)=ab+ac$ and $(b+c)a=ba+ca$. Rather than\nthese slightly pompous names, the name of the proofs\nin Lean are descriptive. Let\'s start with\n`mul_add a b c`, the proof of `a * (b + c) = a * b + a * c`.\nNote that the left hand side contains a multiplication\nand then an addition.\n',
    ),
    goalPreview: 'a b c : ℕ\n⊢ a * (b + c) = a * b + a * c',
    hints: [
      {
        text: nngText(
          '你可以对任何三个变量中的任何一个进行归纳。有些选择比其他选择更难以推进。你能仅用5次改写完成归纳步骤吗？',
          'You can do induction on any of the three variables. Some choices\n  are harder to push through than others. Can you do the inductive step in\n  5 rewrites only?',
        ),
        hidden: false,
      },
      {
        text: nngText(
          '对 `a` 的归纳最麻烦，然后是 `b`、\n而 `c` 是最简单的。',
          'Induction on `a` is the most troublesome, then `b`,\n  and `c` is the easiest.',
        ),
        hidden: true,
      },
    ],
    statement: nngText(
      'theorem mul_add (a b c : ℕ) : a * (b + c) = a * b + a * c',
      'theorem mul_add (a b c : ℕ) : a * (b + c) = a * b + a * c',
    ),
    starter: nngText(
      'theorem mul_add (a b c : ℕ) : a * (b + c) = a * b + a * c := by\n  sorry\n',
      'theorem mul_add (a b c : ℕ) : a * (b + c) = a * b + a * c := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem mul_add (a b c : ℕ) : a * (b + c) = a * b + a * c := by\n  induction c with d hd\n  rw [add_zero, mul_zero, add_zero]\n  rfl\n  rw [add_succ, mul_succ, hd, mul_succ, add_assoc]\n  rfl\n',
      'theorem mul_add (a b c : ℕ) : a * (b + c) = a * b + a * c := by\n  induction c with d hd\n  rw [add_zero, mul_zero, add_zero]\n  rfl\n  rw [add_succ, mul_succ, hd, mul_succ, add_assoc]\n  rfl\n',
    ),
    conclusion: nngText(
      '这是一个解决方案，不唯一：\n```\ninduction c with d hd\nrw [add_zero, mul_zero, add_zero]\nrfl\nrw [add_succ, mul_succ, hd, mul_succ, add_assoc]\nrfl\n```\n\n在 `a` 或 `b` 上进行数学归纳也可以，但需要多步骤。',
      "\nHere's my solution:\n```\ninduction c with d hd\nrw [add_zero, mul_zero, add_zero]\nrfl\nrw [add_succ, mul_succ, hd, mul_succ, add_assoc]\nrfl\n```\n\nInducting on `a` or `b` also works, but might take longer.\n",
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: [
      'succ_eq_add_one',
      'zero_add',
      'succ_add',
      'add_comm',
      'add_assoc',
      'add_right_comm',
      'mul_one',
      'zero_mul',
      'succ_mul',
      'mul_comm',
      'one_mul',
      'two_mul',
    ],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'mul_add',
        doc: nngText(
          'Multiplication distributes\nover addition on the left.',
          'Multiplication distributes\nover addition on the left.',
        ),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom mul_add (a b c : ℕ) : a * (b + c) = a * b + a * c',
    quickChips: [
      nngChip(
        nngText('induction c with d hd', 'induction c with d hd'),
        'induction c with d hd',
        'tactic',
      ),
      nngChip(
        nngText('rw [add_zero, mul_zero, add_zero]', 'rw [add_zero, mul_zero, add_zero]'),
        'rw [add_zero, mul_zero, add_zero]',
        'tactic',
      ),
      nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic'),
      nngChip(
        nngText(
          'rw [add_succ, mul_succ, hd, mul_succ, add_assoc]',
          'rw [add_succ, mul_succ, hd, mul_succ, add_assoc]',
        ),
        'rw [add_succ, mul_succ, hd, mul_succ, add_assoc]',
        'tactic',
      ),
    ],
  },
  {
    slug: 'multiplication-8',
    world: 'multiplication',
    order: 8,
    number: 8,
    theoremName: 'add_mul',
    theoremTab: '*',
    title: nngText('add_mul', 'add_mul'),
    story: nngText(
      '用归纳法证明 `add_mul` 也很麻烦，但有个小窍门可以避免这个问题。\n可以避免这个问题。你能发现吗？',
      "\n`add_mul` is just as fiddly to prove by induction; but there's a trick\nwhich avoids it. Can you spot it?\n",
    ),
    goalPreview: 'a b c : ℕ\n⊢ (a + b) * c = a * c + b * c',
    hints: [],
    statement: nngText(
      'theorem add_mul (a b c : ℕ) : (a + b) * c = a * c + b * c',
      'theorem add_mul (a b c : ℕ) : (a + b) * c = a * c + b * c',
    ),
    starter: nngText(
      'theorem add_mul (a b c : ℕ) : (a + b) * c = a * c + b * c := by\n  sorry\n',
      'theorem add_mul (a b c : ℕ) : (a + b) * c = a * c + b * c := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem add_mul (a b c : ℕ) : (a + b) * c = a * c + b * c := by\n  rw [mul_comm, mul_add]\n  repeat rw [mul_comm c]\n  rfl\n',
      'theorem add_mul (a b c : ℕ) : (a + b) * c = a * c + b * c := by\n  rw [mul_comm, mul_add]\n  repeat rw [mul_comm c]\n  rfl\n',
    ),
    conclusion: nngText(
      '这是我的证明：\n```\nrw [mul_comm, mul_add]\nrepeat rw [mul_comm c]\nrfl\n```',
      "\nHere's my proof:\n```\nrw [mul_comm, mul_add]\nrepeat rw [mul_comm c]\nrfl\n```\n",
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: [
      'succ_eq_add_one',
      'zero_add',
      'succ_add',
      'add_comm',
      'add_assoc',
      'add_right_comm',
      'mul_one',
      'zero_mul',
      'succ_mul',
      'mul_comm',
      'one_mul',
      'two_mul',
      'mul_add',
    ],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'add_mul',
        doc: nngText(
          '`add_mul a b c` 是 $(a+b)c=ac+bc$ 的证明。',
          '`add_mul a b c` is a proof that $(a+b)c=ac+bc$.',
        ),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom add_mul (a b c : ℕ) : (a + b) * c = a * c + b * c',
    quickChips: [
      nngChip(
        nngText('rw [mul_comm, mul_add]', 'rw [mul_comm, mul_add]'),
        'rw [mul_comm, mul_add]',
        'tactic',
      ),
      nngChip(
        nngText('repeat rw [mul_comm c]', 'repeat rw [mul_comm c]'),
        'repeat rw [mul_comm c]',
        'tactic',
      ),
      nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic'),
    ],
  },
  {
    slug: 'multiplication-9',
    world: 'multiplication',
    order: 9,
    number: 9,
    theoremName: 'mul_assoc',
    theoremTab: '*',
    title: nngText('mul_assoc', 'mul_assoc'),
    story: nngText(
      '我们现在有足够的工具去证明乘法服从结合律，\n乘法世界的boss关。祝你好运！',
      '\nWe now have enough to prove that multiplication is associative,\nthe boss level of multiplication world. Good luck!\n',
    ),
    goalPreview: 'a b c : ℕ\n⊢ (a * b) * c = a * (b * c)',
    hints: [],
    statement: nngText(
      'theorem mul_assoc (a b c : ℕ) : (a * b) * c = a * (b * c)',
      'theorem mul_assoc (a b c : ℕ) : (a * b) * c = a * (b * c)',
    ),
    starter: nngText(
      'theorem mul_assoc (a b c : ℕ) : (a * b) * c = a * (b * c) := by\n  sorry\n',
      'theorem mul_assoc (a b c : ℕ) : (a * b) * c = a * (b * c) := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem mul_assoc (a b c : ℕ) : (a * b) * c = a * (b * c) := by\n  induction c with d hd\n  · rw [mul_zero, mul_zero, mul_zero]\n    rfl\n  · rw [mul_succ]\n    rw [mul_succ]\n    rw [hd]\n    rw [mul_add]\n    rfl\n',
      'theorem mul_assoc (a b c : ℕ) : (a * b) * c = a * (b * c) := by\n  induction c with d hd\n  · rw [mul_zero, mul_zero, mul_zero]\n    rfl\n  · rw [mul_succ]\n    rw [mul_succ]\n    rw [hd]\n    rw [mul_add]\n    rfl\n',
    ),
    conclusion: nngText(
      '一个路过的数学家指出，你已经证明了自然数是一个交换半环。\n\n如果你想开始通往最终Boss的旅程，那就前往幂世界。',
      "\nA passing mathematician notes that you've proved\nthat the natural numbers are a commutative semiring.\n\nIf you want to begin your journey to the final boss, head for Power World.\n",
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: [
      'succ_eq_add_one',
      'zero_add',
      'succ_add',
      'add_comm',
      'add_assoc',
      'add_right_comm',
      'mul_one',
      'zero_mul',
      'succ_mul',
      'mul_comm',
      'one_mul',
      'two_mul',
      'mul_add',
      'add_mul',
    ],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'mul_assoc',
        doc: nngText(
          '`mul_assoc a b c` is a proof that `(a * b) * c = a * (b * c)`.',
          '`mul_assoc a b c` is a proof that `(a * b) * c = a * (b * c)`.',
        ),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom mul_assoc (a b c : ℕ) : (a * b) * c = a * (b * c)',
    quickChips: [
      nngChip(
        nngText('induction c with d hd', 'induction c with d hd'),
        'induction c with d hd',
        'tactic',
      ),
      nngChip(
        nngText('· rw [mul_zero, mul_zero, mul_zero]', '· rw [mul_zero, mul_zero, mul_zero]'),
        '· rw [mul_zero, mul_zero, mul_zero]',
        'tactic',
      ),
      nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic'),
      nngChip(nngText('· rw [mul_succ]', '· rw [mul_succ]'), '· rw [mul_succ]', 'tactic'),
    ],
  },
];
