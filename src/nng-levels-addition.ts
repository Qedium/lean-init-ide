/**
 * NNG4 Addition 世界关卡数据（1:1 移植自 leanprover-community/NNG4）。
 * 故事、提示、定理陈述、解锁顺序与参考证明均取自上游 Apache-2.0 源码。
 */
import { nngChip, nngText, type NngLevel } from './nng-level-types';

export const NNG_ADDITION_LEVELS: readonly NngLevel[] = [
  {
    slug: 'addition-1',
    world: 'addition',
    order: 1,
    number: 1,
    theoremName: 'zero_add',
    theoremTab: '+',
    title: nngText('zero_add', 'zero_add'),
    story: nngText(
      '\nIn this level we\'re going to prove that $0+n=n$, where $n$ is a secret natural number.\n\nWait, don\'t we already know that? No! We know that $n+0=n$, but that\'s `add_zero`.\nThis is `zero_add`, which is different.\n\nThe difficulty with proving `0 + n = n` is that we do not have a *formula* for\n`0 + n` in general, we can only use `add_zero` and `add_succ` once\nwe know whether `n` is `0` or a successor. The `induction` tactic splits into these two cases.\n\nThe base case will require us to prove `0 + 0 = 0`, and the inductive step\nwill ask us to show that if `0 + d = d` then `0 + succ d = succ d`. Because\n`0` and successor are the only way to make numbers, this will cover all the cases.\n\nSee if you can do your first induction proof in Lean.\n\n(By the way, if you are still in the "Raw code" mode from the last world, you can swap\nback to "Typewriter" mode by clicking the `>_` button in the top right.)\n',
      '\nIn this level we\'re going to prove that $0+n=n$, where $n$ is a secret natural number.\n\nWait, don\'t we already know that? No! We know that $n+0=n$, but that\'s `add_zero`.\nThis is `zero_add`, which is different.\n\nThe difficulty with proving `0 + n = n` is that we do not have a *formula* for\n`0 + n` in general, we can only use `add_zero` and `add_succ` once\nwe know whether `n` is `0` or a successor. The `induction` tactic splits into these two cases.\n\nThe base case will require us to prove `0 + 0 = 0`, and the inductive step\nwill ask us to show that if `0 + d = d` then `0 + succ d = succ d`. Because\n`0` and successor are the only way to make numbers, this will cover all the cases.\n\nSee if you can do your first induction proof in Lean.\n\n(By the way, if you are still in the "Raw code" mode from the last world, you can swap\nback to "Typewriter" mode by clicking the `>_` button in the top right.)\n',
    ),
    goalPreview: 'n : ℕ\n⊢ 0 + n = n',
    hints: [
      {
        text: nngText(
          '你可以通过输入以下内容来开始对 `n` 进行归纳证明：\n`induction n with d hd`。',
          'You can start a proof by induction on `n` by typing:\n  `induction n with d hd`.',
        ),
        hidden: false,
      },
      {
        text: nngText(
          '现在你有两个目标。一旦你证明了第一个，你会自动跳到第二个。\n第一个目标是基础情形 $n = 0$。\n\n回想一下，你可以使用任何在你的清单中可见的引理的证明，或者任何显示在目标上方的假设\n（只要它是形如 `X = Y` 的形式）来重写目标。',
          'Now you have two goals. Once you proved the first, you will jump to the second one.\n    This first goal is the base case $n = 0$.\n\n    Recall that you can rewrite the proof of any lemma which is visible\n    in your inventory, or of any assumption displayed above the goal,\n    as long as it is of the form `X = Y`.',
        ),
        hidden: false,
      },
      { text: nngText('尝试重写 `add_zero`。', 'try rewriting `add_zero`.'), hidden: true },
      {
        text: nngText(
          'Now for the second goal. Here you have the induction hypothesis\n    `{hd} : 0 + {d} = {d}`, and you need to prove that `0 + succ {d} = succ {d}`.',
          'Now for the second goal. Here you have the induction hypothesis\n    `{hd} : 0 + {d} = {d}`, and you need to prove that `0 + succ {d} = succ {d}`.',
        ),
        hidden: false,
      },
      { text: nngText('使用 `add_succ`。', 'Use `add_succ`.'), hidden: true },
      {
        text: nngText(
          'At this point you see the term `0 + {d}`, so you can use the\n    induction hypothesis with `rw [{hd}]`.',
          'At this point you see the term `0 + {d}`, so you can use the\n    induction hypothesis with `rw [{hd}]`.',
        ),
        hidden: true,
      },
    ],
    statement: nngText(
      'theorem zero_add (n : ℕ) : 0 + n = n',
      'theorem zero_add (n : ℕ) : 0 + n = n',
    ),
    starter: nngText(
      'theorem zero_add (n : ℕ) : 0 + n = n := by\n  sorry\n',
      'theorem zero_add (n : ℕ) : 0 + n = n := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem zero_add (n : ℕ) : 0 + n = n := by\n  induction n with d hd\n  ·\n    rw [add_zero]\n    rfl\n  ·\n    rw [add_succ]\n    rw [hd]\n    rfl\n',
      'theorem zero_add (n : ℕ) : 0 + n = n := by\n  induction n with d hd\n  ·\n    rw [add_zero]\n    rfl\n  ·\n    rw [add_succ]\n    rw [hd]\n    rfl\n',
    ),
    conclusion: nngText(
      '如果我们知道 `x + y = y + x` ，那么证明这个引理就会很容易。那个定理\n  被称为 `add_comm`  并且它是 *成立的* ，但不幸的是它的证明 *用到了* \n  `add_zero` 和 `zero_add`！\n\n  让我们继续我们证明 `add_comm`，即 `x + y = y + x` 的旅程。',
      "\n  This lemma would have been easy if we had known that `x + y = y + x`. That theorem\n  is called `add_comm` and it is *true*, but unfortunately its proof *uses* both\n  `add_zero` and `zero_add`!\n\n  Let's continue on our journey to `add_comm`, the proof of `x + y = y + x`.\n",
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: ['succ_eq_add_one'],
    unlocksTactics: [
      {
        id: 'induction',
        code: 'induction',
        name: nngText('induction', 'induction'),
        doc: nngText('## 概述', '## Summary'),
      },
    ],
    unlocksTheorems: [
      {
        name: 'zero_add',
        doc: nngText(
          '`zero_add n` is the proof of `0 + n = n`.',
          '`zero_add n` is the proof of `0 + n = n`.',
        ),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom zero_add (n : ℕ) : 0 + n = n',
    quickChips: [nngChip(nngText('induction', 'induction'), 'induction n with d hd', 'tactic')],
  },
  {
    slug: 'addition-2',
    world: 'addition',
    order: 2,
    number: 2,
    theoremName: 'succ_add',
    theoremTab: '+',
    title: nngText('succ_add', 'succ_add'),
    story: nngText(
      '哦不！在前往 `add_comm` 的路上，一个野生的 `succ_add` 出现了。\n`succ_add a b` 是 `(succ a) + b = succ (a + b)` 的证明，对于数字 `a` 和 `b`。\n这个结果是证明 `x + y = y + x` 的中间步骤。这里我们再次遇到了向事物中加入 `b` 的问题，\n所以我们需要使用归纳法来分解成 `b = 0` 和 `b` 是后继数的情况。',
      "\nOh no! On the way to `add_comm`, a wild `succ_add` appears. `succ_add a b`\nis the proof that `(succ a) + b = succ (a + b)` for `a` and `b` numbers.\nThis result is what's standing in the way of `x + y = y + x`. Again\nwe have the problem that we are adding `b` to things, so we need\nto use induction to split into the cases where `b = 0` and `b` is a successor.\n",
    ),
    goalPreview: 'a b : ℕ\n⊢ succ a + b = succ (a + b)',
    hints: [
      {
        text: nngText(
          '你可能想考虑一下，对 `a` 还是 `b` 进行归纳证明才是最好的主意。',
          'You might want to think about whether induction\n  on `a` or `b` is the best idea.',
        ),
        hidden: true,
      },
      {
        text: nngText(
          "Note that `succ a + {d}` means `(succ a) + {d}`. Put your cursor\n  on any `succ` in the goal or assumptions to see what exactly it's eating.",
          "Note that `succ a + {d}` means `(succ a) + {d}`. Put your cursor\n  on any `succ` in the goal or assumptions to see what exactly it's eating.",
        ),
        hidden: false,
      },
    ],
    statement: nngText(
      'theorem succ_add (a b : ℕ) : succ a + b = succ (a + b)',
      'theorem succ_add (a b : ℕ) : succ a + b = succ (a + b)',
    ),
    starter: nngText(
      'theorem succ_add (a b : ℕ) : succ a + b = succ (a + b) := by\n  sorry\n',
      'theorem succ_add (a b : ℕ) : succ a + b = succ (a + b) := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem succ_add (a b : ℕ) : succ a + b = succ (a + b) := by\n  induction b with d hd\n  · rw [add_zero]\n    rw [add_zero]\n    rfl\n  ·\n    rw [add_succ, add_succ, hd]\n    rfl\n',
      'theorem succ_add (a b : ℕ) : succ a + b = succ (a + b) := by\n  induction b with d hd\n  · rw [add_zero]\n    rw [add_zero]\n    rfl\n  ·\n    rw [add_succ, add_succ, hd]\n    rfl\n',
    ),
    conclusion: nngText(
      '做得好！现在你有足够的工具来对付这个世界的大Boss了。',
      '\nWell done! You now have enough tools to tackle the main boss of this world.\n',
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: ['succ_eq_add_one', 'zero_add'],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'succ_add',
        doc: nngText(
          '`succ_add a b` 是 `succ a + b = succ (a + b)` 的证明。',
          '`succ_add a b` is a proof that `succ a + b = succ (a + b)`.',
        ),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom succ_add (a b : ℕ) : succ a + b = succ (a + b)',
    quickChips: [
      nngChip(
        nngText('induction b with d hd', 'induction b with d hd'),
        'induction b with d hd',
        'tactic',
      ),
      nngChip(nngText('· rw [add_zero]', '· rw [add_zero]'), '· rw [add_zero]', 'tactic'),
      nngChip(nngText('rw [add_zero]', 'rw [add_zero]'), 'rw [add_zero]', 'tactic'),
      nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic'),
    ],
  },
  {
    slug: 'addition-3',
    world: 'addition',
    order: 3,
    number: 3,
    theoremName: 'add_comm',
    theoremTab: '+',
    title: nngText('add_comm（关卡Boss）', 'add_comm (level boss)'),
    story: nngText(
      '【Boss战音乐】\n\n查看您的库存以查看您拥有的可用定理。\n这些应该足够了。',
      '\n[boss battle music]\n\nLook in your inventory to see the proofs you have available.\nThese should be enough.\n',
    ),
    goalPreview: 'a b : ℕ\n⊢ a + b = b + a',
    hints: [
      {
        text: nngText(
          '对 `a` 或 `b` 进行归纳证明 —— 它们都是相同的。',
          "Induction on `a` or `b` -- it's all the same in this one.",
        ),
        hidden: true,
      },
    ],
    statement: nngText(
      'theorem add_comm (a b : ℕ) : a + b = b + a',
      'theorem add_comm (a b : ℕ) : a + b = b + a',
    ),
    starter: nngText(
      'theorem add_comm (a b : ℕ) : a + b = b + a := by\n  sorry\n',
      'theorem add_comm (a b : ℕ) : a + b = b + a := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem add_comm (a b : ℕ) : a + b = b + a := by\n  induction b with d hd\n  · rw [add_zero, zero_add]\n    rfl\n  · rw [add_succ, succ_add, hd]\n    rfl\n',
      'theorem add_comm (a b : ℕ) : a + b = b + a := by\n  induction b with d hd\n  · rw [add_zero, zero_add]\n    rfl\n  · rw [add_succ, succ_add, hd]\n    rfl\n',
    ),
    conclusion: nngText('', ''),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: ['succ_eq_add_one', 'zero_add', 'succ_add'],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'add_comm',
        doc: nngText(
          '`add_comm a b` 是 `a + b = b + a` 的证明。',
          '`add_comm a b` is a proof of `a + b = b + a`.',
        ),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom add_comm (a b : ℕ) : a + b = b + a',
    quickChips: [
      nngChip(
        nngText('induction b with d hd', 'induction b with d hd'),
        'induction b with d hd',
        'tactic',
      ),
      nngChip(
        nngText('· rw [add_zero, zero_add]', '· rw [add_zero, zero_add]'),
        '· rw [add_zero, zero_add]',
        'tactic',
      ),
      nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic'),
      nngChip(
        nngText('· rw [add_succ, succ_add, hd]', '· rw [add_succ, succ_add, hd]'),
        '· rw [add_succ, succ_add, hd]',
        'tactic',
      ),
    ],
  },
  {
    slug: 'addition-4',
    world: 'addition',
    order: 4,
    number: 4,
    theoremName: 'add_assoc',
    theoremTab: '+',
    title: nngText('add_assoc（加法结合律）', 'add_assoc (associativity of addition)'),
    story: nngText(
      '我们已经学会了将两个数相加；在这个关卡中，我们将学习如何将三个数相加。\n\n$x+y+z$ *意味*着什么？它可以意味着 $(x+y)+z$，也可以意味着 $x+(y+z)$。在 Lean 中，$x+y+z$ 意味着 $(x+y)+z$。\n\n但我们为什么要在意它的含义呢；$(x+y)+z$ 和 $x+(y+z)$ 是*相等*的！\n\n确实如此，但我们还没有证明它。现在让我们通过归纳来证明它。',
      "\n  We've been adding up two numbers; in this level we will add up three.\n\n  What does $x+y+z$ *mean*? It could either mean $(x+y)+z$, or it\n  could mean $x+(y+z)$. In Lean, $x+y+z$ means $(x+y)+z$.\n\n  But why do we care which one it means; $(x+y)+z$ and $x+(y+z)$ are *equal*!\n\n  That's true, but we didn't prove it yet. Let's prove it now by induction.\n",
    ),
    goalPreview: 'a b c : ℕ\n⊢ a + b + c = a + (b + c)',
    hints: [
      {
        text: nngText(
          '记住，当 Lean 写作 `a + b + c` 时，它的意思是 `(a + b) + c`。\n如果你不确定表达式中的括号在哪里，只需将光标悬停在它上面，\n看看什么被高亮显示。例如，将光标悬停在目标左侧的两个 `+` 符号上，\n你就会看到看不见的括号在哪里。',
          "Remember that when Lean writes `a + b + c`, it means `(a + b) + c`.\n  If you are not sure where the brackets are in an expression, just hover\n  your cursor over it and look at what gets highlighted. For example,\n  hover over both `+` symbols on the left hand side of the goal and\n  you'll see where the invisible brackets are.",
        ),
        hidden: false,
      },
    ],
    statement: nngText(
      'theorem add_assoc (a b c : ℕ) : a + b + c = a + (b + c)',
      'theorem add_assoc (a b c : ℕ) : a + b + c = a + (b + c)',
    ),
    starter: nngText(
      'theorem add_assoc (a b c : ℕ) : a + b + c = a + (b + c) := by\n  sorry\n',
      'theorem add_assoc (a b c : ℕ) : a + b + c = a + (b + c) := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem add_assoc (a b c : ℕ) : a + b + c = a + (b + c) := by\n  induction c with d hd\n  · rw [add_zero, add_zero]\n    rfl\n  · rw [add_succ, add_succ, hd, add_succ]\n    rfl\n',
      'theorem add_assoc (a b c : ℕ) : a + b + c = a + (b + c) := by\n  induction c with d hd\n  · rw [add_zero, add_zero]\n    rfl\n  · rw [add_succ, add_succ, hd, add_succ]\n    rfl\n',
    ),
    conclusion: nngText(
      '一个路过的数学家祝贺你证明了自然数是一个加法交换幺半群。\n\n在我们离开加法世界之前，让我们在另一关里练习使用 `add_assoc` 和 `add_comm`。',
      "\nA passing mathematician congratulates you on proving that naturals\nare an additive commutative monoid.\n\nLet's practice using `add_assoc` and `add_comm` in one more level,\nbefore we leave addition world.\n",
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: ['succ_eq_add_one', 'zero_add', 'succ_add', 'add_comm'],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'add_assoc',
        doc: nngText(
          '`add_assoc a b c` 是一个 `(a + b) + c = a + (b + c)` 的证明。\n请注意，在 Lean `(a + b) + c` 中显示\n为 `a + b + c`，因为加法符号被定义为左\n结合的。',
          '`add_assoc a b c` is a proof\nthat `(a + b) + c = a + (b + c)`. Note that in Lean `(a + b) + c` prints\nas `a + b + c`, because the notation for addition is defined to be left\nassociative.',
        ),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom add_assoc (a b c : ℕ) : a + b + c = a + (b + c)',
    quickChips: [
      nngChip(
        nngText('induction c with d hd', 'induction c with d hd'),
        'induction c with d hd',
        'tactic',
      ),
      nngChip(
        nngText('· rw [add_zero, add_zero]', '· rw [add_zero, add_zero]'),
        '· rw [add_zero, add_zero]',
        'tactic',
      ),
      nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic'),
      nngChip(
        nngText(
          '· rw [add_succ, add_succ, hd, add_succ]',
          '· rw [add_succ, add_succ, hd, add_succ]',
        ),
        '· rw [add_succ, add_succ, hd, add_succ]',
        'tactic',
      ),
    ],
  },
  {
    slug: 'addition-5',
    world: 'addition',
    order: 5,
    number: 5,
    theoremName: 'add_right_comm',
    theoremTab: '+',
    title: nngText('add_right_comm', 'add_right_comm'),
    story: nngText(
      '`add_comm b c` 是一个 `b + c = c + b` 的证明。但如果您的目标是 `a + b + c = a + c + b`，那么 `rw [add_comm b c]` 将不起作用！因为目标是 `(a + b) + c = (a + c) + b`，所以目标中*直接*没有 `b + c` 项。\n\n使用结合律和交换律来证明 `add_right_comm`。您不需要使用归纳法。`add_assoc` 移动括号，`add_comm` 移动变量。\n\n请记住，您可以通过将显式变量添加为定理的输入来进行更有针对性的重写。\n例如，`rw [add_comm b]` 只会重写形如 `b + ? = ? + b` 的形式，而 `rw [add_comm b c]` 只会重写形如 `b + c = c + b` 的形式。',
      "\n`add_comm b c` is a proof that `b + c = c + b`. But if your goal\nis `a + b + c = a + c + b` then `rw [add_comm b c]` will not\nwork! Because the goal means `(a + b) + c = (a + c) + b` so there\nis no `b + c` term *directly* in the goal.\n\nUse associativity and commutativity to prove `add_right_comm`.\nYou don't need induction. `add_assoc` moves brackets around,\nand `add_comm` moves variables around.\n\nRemember that you can do more targeted rewrites by\nadding explicit variables as inputs to theorems. For example `rw [add_comm b]`\nwill only do rewrites of the form `b + ? = ? + b`, and `rw [add_comm b c]`\nwill only do rewrites of the form `b + c = c + b`.\n",
    ),
    goalPreview: 'a b c : ℕ\n⊢ a + b + c = a + c + b',
    hints: [],
    statement: nngText(
      'theorem add_right_comm (a b c : ℕ) : a + b + c = a + c + b',
      'theorem add_right_comm (a b c : ℕ) : a + b + c = a + c + b',
    ),
    starter: nngText(
      'theorem add_right_comm (a b c : ℕ) : a + b + c = a + c + b := by\n  sorry\n',
      'theorem add_right_comm (a b c : ℕ) : a + b + c = a + c + b := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem add_right_comm (a b c : ℕ) : a + b + c = a + c + b := by\n  rw [add_assoc]\n  rw [add_comm b, add_assoc]\n  rfl\n',
      'theorem add_right_comm (a b c : ℕ) : a + b + c = a + c + b := by\n  rw [add_assoc]\n  rw [add_comm b, add_assoc]\n  rfl\n',
    ),
    conclusion: nngText(
      '你现在已经掌握了击败游戏最终 BOSS 所需的所有策略。\n你可以进入乘法世界，开始征服 BOSS 的冒险之旅。\n\n或者，你可以离开常规路线，在蕴涵世界中学习一些新的策略。\n这些策略可以让你证明更多关于加法的事实，例如从 `x + a = x` 推导 `a = 0`。\n\n点击“离开世界”，做出你的选择吧。',
      '\nYou\'ve now seen all the tactics you need to beat the final boss of the game.\nYou can begin the journey towards this boss by entering Multiplication World.\n\nOr you can go off the beaten track and learn some new tactics in Implication\nWorld. These tactics let you prove more facts about addition, such as\nhow to deduce `a = 0` from `x + a = x`.\n\nClick "Home" and make your choice.\n',
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev', 'induction'],
    unlockedLemmas: ['succ_eq_add_one', 'zero_add', 'succ_add', 'add_comm', 'add_assoc'],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'add_right_comm',
        doc: nngText(
          '`add_right_comm a b c` is a proof that `(a + b) + c = (a + c) + b`',
          '`add_right_comm a b c` is a proof that `(a + b) + c = (a + c) + b`',
        ),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom add_right_comm (a b c : ℕ) : a + b + c = a + c + b',
    quickChips: [
      nngChip(nngText('rw [add_assoc]', 'rw [add_assoc]'), 'rw [add_assoc]', 'tactic'),
      nngChip(
        nngText('rw [add_comm b, add_assoc]', 'rw [add_comm b, add_assoc]'),
        'rw [add_comm b, add_assoc]',
        'tactic',
      ),
      nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic'),
    ],
  },
];
