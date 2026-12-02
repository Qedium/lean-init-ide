/**
 * NNG4 Tutorial 世界关卡数据（1:1 移植自 leanprover-community/NNG4）。
 * 故事、提示、定理陈述、解锁顺序与参考证明均取自上游 Apache-2.0 源码。
 */
import { nngChip, nngText, type NngLevel } from './nng-level-types';

export const NNG_TUTORIAL_LEVELS: readonly NngLevel[] = [
  {
    slug: 'tutorial-1',
    world: 'tutorial',
    order: 1,
    number: 1,
    theoremName: 'tutorial_1',
    theoremTab: '012',
    title: nngText('rfl策略', 'The rfl tactic'),
    story: nngText(
      '\n# Read this first\n\nEach level in this game involves proving a mathematical theorem (the "Goal").\nThe goal will be a statement about *numbers*. Some numbers in this game have known values.\nThose numbers have names like $37$. Other numbers will be secret. They\'re called things\nlike $x$ and $q$. We know $x$ is a number, we just don\'t know which one.\n\nIn this first level we\'re going to prove the theorem that $37x + q = 37x + q$.\nYou can see `x q : ℕ` in the *Objects* below, which means that `x` and `q`\nare numbers.\n\nWe solve goals in Lean using *Tactics*, and the first tactic we\'re\ngoing to learn is called `rfl`, which proves all theorems of the form $X = X$.\nThe name is short for "reflexivity".\n\nProve that $37x+q=37x+q$ by executing the `rfl` tactic.\n',
      '\n# Read this first\n\nEach level in this game involves proving a mathematical theorem (the "Goal").\nThe goal will be a statement about *numbers*. Some numbers in this game have known values.\nThose numbers have names like $37$. Other numbers will be secret. They\'re called things\nlike $x$ and $q$. We know $x$ is a number, we just don\'t know which one.\n\nIn this first level we\'re going to prove the theorem that $37x + q = 37x + q$.\nYou can see `x q : ℕ` in the *Objects* below, which means that `x` and `q`\nare numbers.\n\nWe solve goals in Lean using *Tactics*, and the first tactic we\'re\ngoing to learn is called `rfl`, which proves all theorems of the form $X = X$.\nThe name is short for "reflexivity".\n\nProve that $37x+q=37x+q$ by executing the `rfl` tactic.\n',
    ),
    goalPreview: 'x q : ℕ\n⊢ 37 * x + q = 37 * x + q',
    hints: [
      {
        text: nngText(
          '要使用策略 "rfl"，您可以在目标下的文本框中输入它，然后点击 "执行"。',
          'In order to use the tactic `rfl` you can enter it in the text box\n  under the goal and hit "Execute".',
        ),
        hidden: false,
      },
    ],
    statement: nngText(
      'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q',
      'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q',
    ),
    starter: nngText(
      'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  sorry\n',
      'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  rfl\n',
      'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  rfl\n',
    ),
    conclusion: nngText(
      '恭喜你！你已经完成了第一个证明！\n\n请记得，`rfl` 是一种*策略*。如果你对 `rfl` 策略有更多的兴趣想要深入了解，可以尝试点击右侧策略列表中的 `rfl` 查看详情。\n\n现在，请点击“下一关”，继续学习 `rw`（重写）策略。',
      '\nCongratulations! You completed your first verified proof!\n\nRemember that `rfl` is a *tactic*. If you ever want information about the `rfl` tactic,\nyou can click on `rfl` in the list of tactics on the right.\n\nNow click on "Next" to learn about the `rw` tactic.\n',
    ),
    allowedTactics: ['rfl'],
    unlockedLemmas: [],
    unlocksTactics: [
      {
        id: 'rfl',
        code: 'rfl',
        name: nngText('rfl', 'rfl'),
        doc: nngText('## 概述', '## Summary'),
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic')],
  },
  {
    slug: 'tutorial-2',
    world: 'tutorial',
    order: 2,
    number: 2,
    theoremName: 'tutorial_2',
    theoremTab: '012',
    title: nngText('rw 策略', 'the rw tactic'),
    story: nngText(
      '\nIn this level the *goal* is $2y=2(x+7)$ but to help us we\nhave an *assumption* `h` saying that $y = x + 7$. Check that you can see `h` in\nyour list of assumptions. Lean thinks of `h` as being a secret proof of the\nassumption, rather like `x` is a secret number.\n\nBefore we can use `rfl`, we have to "substitute in for $y$".\nWe do this in Lean by *rewriting* the goal with `h`,\nusing the `rw` tactic. The name is short for "rewrite".\n',
      '\nIn this level the *goal* is $2y=2(x+7)$ but to help us we\nhave an *assumption* `h` saying that $y = x + 7$. Check that you can see `h` in\nyour list of assumptions. Lean thinks of `h` as being a secret proof of the\nassumption, rather like `x` is a secret number.\n\nBefore we can use `rfl`, we have to "substitute in for $y$".\nWe do this in Lean by *rewriting* the goal with `h`,\nusing the `rw` tactic. The name is short for "rewrite".\n',
    ),
    goalPreview: 'x y : ℕ\nh : y = x + 7\n⊢ 2 * y = 2 * (x + 7)',
    hints: [
      {
        text: nngText(
          '首先执行 `rw [h]` 将 `y` 替换为 `x + 7`。',
          'First execute `rw [h]` to replace the `y` with `x + 7`.',
        ),
        hidden: false,
      },
      {
        text: nngText(
          '你能从这里开始吗？如果您需要提示，请点击 "显示更多帮助！"。',
          'Can you take it from here? Click on "Show more help!" if you need a hint.',
        ),
        hidden: false,
      },
      { text: nngText('现在可以用 `rfl` 了。', 'Now `rfl` will work.'), hidden: true },
    ],
    statement: nngText(
      'theorem tutorial_2 (x y : ℕ) (h : y = x + 7) : 2 * y = 2 * (x + 7)',
      'theorem tutorial_2 (x y : ℕ) (h : y = x + 7) : 2 * y = 2 * (x + 7)',
    ),
    starter: nngText(
      'theorem tutorial_2 (x y : ℕ) (h : y = x + 7) : 2 * y = 2 * (x + 7) := by\n  sorry\n',
      'theorem tutorial_2 (x y : ℕ) (h : y = x + 7) : 2 * y = 2 * (x + 7) := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem tutorial_2 (x y : ℕ) (h : y = x + 7) : 2 * y = 2 * (x + 7) := by\n  rw [h]\n  rfl\n',
      'theorem tutorial_2 (x y : ℕ) (h : y = x + 7) : 2 * y = 2 * (x + 7) := by\n  rw [h]\n  rfl\n',
    ),
    conclusion: nngText(
      '你现在已经学会了足够的策略来证明 `2 + 2 = 4`！让我们开始这段旅程吧。',
      "You now know enough tactics to prove `2 + 2 = 4`! Let's begin the journey.\n",
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: [],
    unlocksTactics: [
      {
        id: 'rw',
        code: 'rw',
        name: nngText('rw', 'rw'),
        doc: nngText('## 概述', '## Summary'),
      },
      {
        id: 'repeat',
        code: 'repeat',
        name: nngText('repeat', 'repeat'),
        doc: nngText('## 小结', '## Summary'),
        hidden: true,
      },
      {
        id: 'nth_rewrite',
        code: 'nth_rewrite',
        name: nngText('nth_rewrite', 'nth_rewrite'),
        doc: nngText('## 小结', '## Summary'),
        hidden: true,
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [nngChip(nngText('rw', 'rw'), 'rw [h]', 'tactic')],
  },
  {
    slug: 'tutorial-3',
    world: 'tutorial',
    order: 3,
    number: 3,
    theoremName: 'tutorial_3',
    theoremTab: '012',
    title: nngText('数字', 'Numbers'),
    story: nngText(
      '\n## The birth of number.\n\nNumbers in Lean are defined by two rules.\n\n* `0` is a number.\n* If `n` is a number, then the *successor* `succ n` of `n` is a number.\n\nThe successor of `n` means the number after `n`. Let\'s learn to\ncount, and name a few small numbers.\n\n## Counting to four.\n\n`0` is a number, so `succ 0` is a number. Let\'s call this new number `1`.\nSimilarly let\'s define `2 = succ 1`, `3 = succ 2` and `4 = succ 3`.\nThis gives us plenty of numbers to be getting along with.\n\nThe *proof* that `2 = succ 1` is called `two_eq_succ_one`.\nCheck out the "012" tab under "Theorems" on the right\nfor this and other proofs.\n\nLet\'s prove that $2$ is the number after the number after zero.\n',
      '\n## The birth of number.\n\nNumbers in Lean are defined by two rules.\n\n* `0` is a number.\n* If `n` is a number, then the *successor* `succ n` of `n` is a number.\n\nThe successor of `n` means the number after `n`. Let\'s learn to\ncount, and name a few small numbers.\n\n## Counting to four.\n\n`0` is a number, so `succ 0` is a number. Let\'s call this new number `1`.\nSimilarly let\'s define `2 = succ 1`, `3 = succ 2` and `4 = succ 3`.\nThis gives us plenty of numbers to be getting along with.\n\nThe *proof* that `2 = succ 1` is called `two_eq_succ_one`.\nCheck out the "012" tab under "Theorems" on the right\nfor this and other proofs.\n\nLet\'s prove that $2$ is the number after the number after zero.\n',
    ),
    goalPreview: '⊢ 2 = succ (succ 0)',
    hints: [
      {
        text: nngText(
          '从使用 `rw [two_eq_succ_one]` 开始，将 `2` 分解为它的定义。',
          'Start with `rw [two_eq_succ_one]` to begin to break `2` down into its definition.',
        ),
        hidden: false,
      },
      { text: nngText('你能从这里接手吗？', 'Can you take it from here?'), hidden: false },
      {
        text: nngText(
          "接下来用 `rw [one_eq_succ_zero]` 把 `1` 变成 `succ 0'。",
          'Next turn `1` into `succ 0` with `rw [one_eq_succ_zero]`.',
        ),
        hidden: true,
      },
      { text: nngText('现在用 `rfl` 完成证明。', 'Now finish the job with `rfl`.'), hidden: true },
    ],
    statement: nngText(
      'theorem tutorial_3 : 2 = succ (succ 0)',
      'theorem tutorial_3 : 2 = succ (succ 0)',
    ),
    starter: nngText(
      'theorem tutorial_3 : 2 = succ (succ 0) := by\n  sorry\n',
      'theorem tutorial_3 : 2 = succ (succ 0) := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem tutorial_3 : 2 = succ (succ 0) := by\n  rw [two_eq_succ_one]\n  rw [one_eq_succ_zero]\n  rfl\n',
      'theorem tutorial_3 : 2 = succ (succ 0) := by\n  rw [two_eq_succ_one]\n  rw [one_eq_succ_zero]\n  rfl\n',
    ),
    conclusion: nngText(
      '请注意，您可以先使用 `rw [two_eq_succ_one, one_eq_succ_zero]`\n然后再用 `rfl` 来快速通过这关。',
      '\nNote that you can do `rw [two_eq_succ_one, one_eq_succ_zero]`\nand then `rfl` to solve this level in two lines.\n',
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: [
      'one_eq_succ_zero',
      'two_eq_succ_one',
      'three_eq_succ_two',
      'four_eq_succ_three',
    ],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'one_eq_succ_zero',
        doc: nngText(
          '`one_eq_succ_zero` 是 `1 = succ 0`的证明。',
          '`one_eq_succ_zero` is a proof of `1 = succ 0`.',
        ),
      },
      {
        name: 'two_eq_succ_one',
        doc: nngText(
          '`two_eq_succ_one` 是 `2 = succ 1` 的证明。',
          '`two_eq_succ_one` is a proof of `2 = succ 1`.',
        ),
      },
      {
        name: 'three_eq_succ_two',
        doc: nngText(
          '`three_eq_succ_two` 是 `3 = succ 2` 的证明。',
          '`three_eq_succ_two` is a proof of `3 = succ 2`.',
        ),
      },
      {
        name: 'four_eq_succ_three',
        doc: nngText(
          '`four_eq_succ_three` 是 `4 = succ 3` 的证明。',
          '`four_eq_succ_three` is a proof of `4 = succ 3`.',
        ),
      },
    ],
    unlocksDefinitions: [
      {
        name: 'MyNat',
        notation: nngText('ℕ', 'ℕ'),
        doc: nngText(
          '`ℕ` 是自然数，在这个游戏中简称为“数字”。它通过两条规则定义：',
          '`ℕ` is the natural numbers, just called "numbers" in this game. It\'s\ndefined via two rules:',
        ),
      },
    ],
    quickChips: [
      nngChip(nngText('one_eq_succ_zero', 'one_eq_succ_zero'), 'rw [one_eq_succ_zero]', 'lemma'),
      nngChip(nngText('two_eq_succ_one', 'two_eq_succ_one'), 'rw [two_eq_succ_one]', 'lemma'),
      nngChip(nngText('three_eq_succ_two', 'three_eq_succ_two'), 'rw [three_eq_succ_two]', 'lemma'),
      nngChip(
        nngText('four_eq_succ_three', 'four_eq_succ_three'),
        'rw [four_eq_succ_three]',
        'lemma',
      ),
    ],
  },
  {
    slug: 'tutorial-4',
    world: 'tutorial',
    order: 4,
    number: 4,
    theoremName: 'tutorial_4',
    theoremTab: '012',
    title: nngText('逆向重写', 'rewriting backwards'),
    story: nngText(
      '如果 `h` 是 `X = Y` 的证明，那么 `rw [h]` 将\n `X` 转换为 `Y`s。但如果我们想要\n将 `Y`s 转换为 `X`s怎么办？我们使用左箭头 `←` 来告诉`rw`策略\n我们想要这个。输入\n`\\l` 然后按空格键来输入这个箭头。\n\n我们来证明一下 $2$ 就是 $0$ 之后再之后的数字。请将`succ (succ 0)`\n重写为 `2`。',
      "\nIf `h` is a proof of `X = Y` then `rw [h]` will\nturn `X`s into `Y`s. But what if we want to\nturn `Y`s into `X`s? To tell the `rw` tactic\nwe want this, we use a left arrow `←`. Type\n`\\l` and then hit the space bar to get this arrow.\n\nLet's prove that $2$ is the number after the number\nafter $0$ again, this time by changing `succ (succ 0)`\ninto `2`.\n",
    ),
    goalPreview: '⊢ 2 = succ (succ 0)',
    hints: [
      {
        text: nngText(
          '尝试用 `rw [← one_eq_succ_zero]` 将 `succ 0` 改为 `1`。',
          'Try `rw [← one_eq_succ_zero]` to change `succ 0` into `1`.',
        ),
        hidden: false,
      },
      {
        text: nngText(
          '你现在能将目标改为 "2 = 2 "吗？',
          'Can you now change the goal into `2 = 2`?',
        ),
        hidden: false,
      },
      {
        text: nngText(
          '现在 `rw [← two_eq_succ_one]` 会把 `succ 1` 改为 `2`。',
          'Now `rw [← two_eq_succ_one]` will change `succ 1` into `2`.',
        ),
        hidden: true,
      },
    ],
    statement: nngText(
      'theorem tutorial_4 : 2 = succ (succ 0)',
      'theorem tutorial_4 : 2 = succ (succ 0)',
    ),
    starter: nngText(
      'theorem tutorial_4 : 2 = succ (succ 0) := by\n  sorry\n',
      'theorem tutorial_4 : 2 = succ (succ 0) := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem tutorial_4 : 2 = succ (succ 0) := by\n  rw [← one_eq_succ_zero]\n  rw [← two_eq_succ_one]\n  rfl\n',
      'theorem tutorial_4 : 2 = succ (succ 0) := by\n  rw [← one_eq_succ_zero]\n  rw [← two_eq_succ_one]\n  rfl\n',
    ),
    conclusion: nngText(
      '为什么我们不直接将 `succ n` 定义为 `n + 1`？因为我们还没有\n *定义* 加法！我们将在下一关做到这一点。',
      "\nWhy did we not just define `succ n` to be `n + 1`? Because we have not\neven *defined* addition yet! We'll do that in the next level.\n",
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: [],
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      nngChip(
        nngText('rw [← one_eq_succ_zero]', 'rw [← one_eq_succ_zero]'),
        'rw [← one_eq_succ_zero]',
        'tactic',
      ),
      nngChip(
        nngText('rw [← two_eq_succ_one]', 'rw [← two_eq_succ_one]'),
        'rw [← two_eq_succ_one]',
        'tactic',
      ),
      nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic'),
    ],
  },
  {
    slug: 'tutorial-5',
    world: 'tutorial',
    order: 5,
    number: 5,
    theoremName: 'tutorial_5',
    theoremTab: '+',
    title: nngText('加零', 'Adding zero'),
    story: nngText(
      '我们正寻求证明 `2 + 2 = 4`，但目前我们连*表述*它都做不到，因为加法尚未被定义。\n\n## 加法的定义\n\n如何实现将任意数字 $x$ 加到 $37$ 上呢？在这个游戏里，我们只有两种方式生成数字：$0$ 和后继数。因此，为了定义 `37 + x`，我们需要明白 `37 + 0` 和 `37 + succ x` 分别是什么。先从加 `0` 的情况开始探索。\n\n### 加 0\n\n为了让加法操作符合直觉，我们应当*定义* `37 + 0` 为 `37`。更广泛来说，对于任何数字 `a`，我们定义 `a + 0` 应等于 `a`。在 Lean 中，从这个定义直接衍生出的定理被命名为 `add_zero a`。比如，`add_zero 37` 证明了 `37 + 0 = 37`，`add_zero x` 证明了 `x + 0 = x`，而 `add_zero` 则证明了 `? + 0 = ?`。\n\n我们将定理记作 `add_zero x : x + 0 = x`，其中定理的名称位于前面，而定理的表述则位于后面。这和之前在*假设*中的记法很像。',
      "\nWe'd like to prove `2 + 2 = 4` but right now\nwe can't even *state* it\nbecause we haven't yet defined addition.\n\n## Defining addition.\n\nHow are we going to add $37$ to an arbitrary number $x$? Well,\nthere are only two ways to make numbers in this game: $0$\nand successors. So to define `37 + x` we will need\nto know what `37 + 0` is and what `37 + succ x` is.\nLet's start with adding `0`.\n\n### Adding 0\n\nTo make addition agree with our intuition, we should *define* `37 + 0`\nto be `37`. More generally, we should define `a + 0` to be `a` for\nany number `a`. The name of this proof in Lean is `add_zero a`.\nFor example `add_zero 37` is a proof of `37 + 0 = 37`,\n`add_zero x` is a proof of `x + 0 = x`, and `add_zero` is a proof\nof `? + 0 = ?`.\n\nWe write `add_zero x : x + 0 = x`, so `proof : statement`.\n",
    ),
    goalPreview: 'a b c : ℕ\n⊢ a + (b + 0) + (c + 0) = a + b + c',
    hints: [
      {
        text: nngText(
          '`rw [add_zero]` 会把 `b + 0` 改为 `b`。',
          '`rw [add_zero]` will change `b + 0` into `b`.',
        ),
        hidden: false,
      },
      {
        text: nngText(
          '现在，`rw [add_zero]` 会把 `c + 0` 改为 `c`。',
          'Now `rw [add_zero]` will change `c + 0` into `c`.',
        ),
        hidden: false,
      },
    ],
    statement: nngText(
      'theorem tutorial_5 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c',
      'theorem tutorial_5 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c',
    ),
    starter: nngText(
      'theorem tutorial_5 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by\n  sorry\n',
      'theorem tutorial_5 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem tutorial_5 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by\n  rw [add_zero]\n  rw [add_zero]\n  rfl\n',
      'theorem tutorial_5 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by\n  rw [add_zero]\n  rw [add_zero]\n  rfl\n',
    ),
    conclusion: nngText(
      '对于那些对快速通关游戏感兴趣的玩家，一个小技巧是使用 `repeat rw [add_zero]` 可以一次性完成两次重写操作。',
      'Those of you interested in speedrunning the game may want to know\nthat `repeat rw [add_zero]` will do both rewrites at once.\n',
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: ['add_zero'],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'add_zero',
        doc: nngText(
          '`add_zero a` is a proof that `a + 0 = a`.',
          '`add_zero a` is a proof that `a + 0 = a`.',
        ),
      },
    ],
    unlocksDefinitions: [
      {
        name: 'Add',
        notation: nngText('+', '+'),
        doc: nngText(
          '`Add a b`，符号为 `a + b`，是\n自然数之和。\n通过以下两个假设定义：',
          '`Add a b`, with notation `a + b`, is\nthe usual sum of natural numbers. Internally it is defined\nvia the following two hypotheses:',
        ),
      },
    ],
    quickChips: [nngChip(nngText('add_zero', 'add_zero'), 'rw [add_zero]', 'lemma')],
  },
  {
    slug: 'tutorial-6',
    world: 'tutorial',
    order: 6,
    number: 6,
    theoremName: 'tutorial_6',
    theoremTab: '+',
    title: nngText('精准重写', 'Precision rewriting'),
    story: nngText(
      '## 精准重写\n\n在上一个关卡中，有 `b + 0` 和 `c + 0`，\n而 `rw [add_zero]` 改变了它看到的第一个加0，\n也就是 `b + 0`。让我们学习如何告诉 Lean\n通过给 `add_zero` 一个明确的输入来首先改变 `c + 0`。',
      "\n## Precision rewriting\n\nIn the last level, there was `b + 0` and `c + 0`,\nand `rw [add_zero]` changed the first one it saw,\nwhich was `b + 0`. Let's learn how to tell Lean\nto change `c + 0` first by giving `add_zero` an\nexplicit input.\n",
    ),
    goalPreview: 'a b c : ℕ\n⊢ a + (b + 0) + (c + 0) = a + b + c',
    hints: [
      { text: nngText('尝试使用 `rw [add_zero c]`。', 'Try `rw [add_zero c]`.'), hidden: false },
      {
        text: nngText(
          '`add_zero c` 是 `c + 0 = c` 的证明，所以可以用来改写目标了。现在你可以用 `rw [add_zero]` 或 `rw [add_zero b]` 把 `b + 0` 改成 `b`。您通常可以使用 `rw [add_zero]`，除非你需要精准控制改写的内容。',
          '`add_zero c` is a proof of `c + 0 = c` so that was what got rewritten.\n  You can now change `b + 0` to `b` with `rw [add_zero]` or `rw [add_zero b]`. You\n  can usually stick to `rw [add_zero]` unless you need real precision.',
        ),
        hidden: false,
      },
    ],
    statement: nngText(
      'theorem tutorial_6 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c',
      'theorem tutorial_6 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c',
    ),
    starter: nngText(
      'theorem tutorial_6 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by\n  sorry\n',
      'theorem tutorial_6 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem tutorial_6 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by\n  rw [add_zero c]\n  rw [add_zero]\n  rfl\n',
      'theorem tutorial_6 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by\n  rw [add_zero c]\n  rw [add_zero]\n  rfl\n',
    ),
    conclusion: nngText(
      '现在，让我们来学习皮亚诺加法的第二条公理——`add_succ`。',
      "\nLet's now learn about Peano's second axiom for addition, `add_succ`.\n",
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: [],
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      nngChip(nngText('rw [add_zero c]', 'rw [add_zero c]'), 'rw [add_zero c]', 'tactic'),
      nngChip(nngText('rw [add_zero]', 'rw [add_zero]'), 'rw [add_zero]', 'tactic'),
      nngChip(nngText('rfl', 'rfl'), 'rfl', 'tactic'),
    ],
  },
  {
    slug: 'tutorial-7',
    world: 'tutorial',
    order: 7,
    number: 7,
    theoremName: 'succ_eq_add_one',
    theoremTab: '012',
    title: nngText('add_succ', 'add_succ'),
    story: nngText(
      'Lean 中的每个数字要么是 $0$ 要么是后继数。我们已经知道如何加 $0$，\n我们还需要弄清楚如何添加后继数。假设我们已经知道\n`37 + d = q`。 `37 + succ d` 的答案应该是什么？\n`succ d` 比 `d` 大1，因此 `37 + succ d` 应该是 `succ q`，\n也就是比 `q` 大1。更一般地说，`x + succ d` 应该\n为 `succ (x + d)`。让我们将其添加为定理。\n\n* `add_succ x d : x + succ d = succ (x + d)`\n\n如果您在证明目标中看到 `... + succ ...`，那么用 `rw [add_succ]` 改写\n通常是个好主意。\n\n现在让我们证明 `succ n = n + 1`。弄清楚如何引入 `+ succ` \n，然后再 `rw [add_succ]`。在右侧“定理”下的 `+`（加法）和\n `012`（数字）选项卡里\n看看你可以用哪些证明重写目标。\n\n在 Lean 中，每个数字要么是 $0$，要么是某个数字的后继数。我们已经掌握了如何加上 $0$，下一步需要明白如何加上后继数。设想我们已经知道 `37 + d = q`。那么 `37 + succ d` 应该是什么呢？由于 `succ d` 比 `d` 多 $1$，所以 `37 + succ d` 应该等于 `succ q`，也就是 `q` 加 $1$。更一般地，`x + succ d` 应等于 `succ (x + d)`。我们把这个规则加为一个引理：\n\n- `add_succ x d : x + succ d = succ (x + d)`\n\n当你在证明目标中遇到 `... + succ ...` 形式时，使用 `rw [add_succ]` 来重写通常是一个好策略。\n\n现在，让我们来证明 `succ n = n + 1`。思考如何先引入 `+ succ` 形式，然后再应用 `rw [add_succ]` 策略。请在右侧“定理”部分的 `+`（代表加法）和 `012`（代表数字）标签页中查找可以用来重写目标的定理。',
      "\nEvery number in Lean is either $0$ or a successor. We know how to add $0$,\nbut we need to figure out how to add successors. Let's say we already know\nthat `37 + d = q`. What should the answer to `37 + succ d` be? Well,\n`succ d` is one bigger than `d`, so `37 + succ d` should be `succ q`,\nthe number one bigger than `q`. More generally `x + succ d` should\nbe `succ (x + d)`. Let's add this as a lemma.\n\n* `add_succ x d : x + succ d = succ (x + d)`\n\nIf you ever see `... + succ ...` in your goal, `rw [add_succ]` is\nnormally a good idea.\n\nLet's now prove that `succ n = n + 1`. Figure out how to get `+ succ` into\nthe picture, and then `rw [add_succ]`. Switch between the `+` (addition) and\n`012` (numerals) tabs under \"Theorems\" on the right to\nsee which proofs you can rewrite.\n",
    ),
    goalPreview: 'n : ℕ\n⊢ succ n = n + 1',
    hints: [
      { text: nngText('从展开 "1 "开始。', 'Start by unravelling the `1`.'), hidden: false },
      {
        text: nngText(
          '`rw [one_eq_succ_zero]` 能这样做。',
          '`rw [one_eq_succ_zero]` will do this.',
        ),
        hidden: true,
      },
      {
        text: nngText('现在，您可以 `rw [add_succ]`', 'Now you can `rw [add_succ]`'),
        hidden: true,
      },
      { text: nngText('现在使用`rw [add_zero]`', 'And now `rw [add_zero]`'), hidden: true },
      { text: nngText('最后是 `rfl`。', 'And finally `rfl`.'), hidden: true },
    ],
    statement: nngText(
      'theorem succ_eq_add_one (n : ℕ) : succ n = n + 1',
      'theorem succ_eq_add_one (n : ℕ) : succ n = n + 1',
    ),
    starter: nngText(
      'theorem succ_eq_add_one (n : ℕ) : succ n = n + 1 := by\n  sorry\n',
      'theorem succ_eq_add_one (n : ℕ) : succ n = n + 1 := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem succ_eq_add_one (n : ℕ) : succ n = n + 1 := by\n  rw [one_eq_succ_zero]\n  rw [add_succ]\n  rw [add_zero]\n  rfl\n',
      'theorem succ_eq_add_one (n : ℕ) : succ n = n + 1 := by\n  rw [one_eq_succ_zero]\n  rw [add_succ]\n  rw [add_zero]\n  rfl\n',
    ),
    conclusion: nngText(
      '【背景音乐】现在你准备好面对游戏里的第一个boss了吗？',
      '[dramatic music]. Now are you ready to face the first boss of the game?',
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: ['add_succ'],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'add_succ',
        doc: nngText(
          '`add_succ a b` 是 `a + succ b = succ (a + b)` 的证明。',
          '`add_succ a b` is the proof of `a + succ b = succ (a + b)`.',
        ),
      },
      {
        name: 'succ_eq_add_one',
        doc: nngText(
          '`succ_eq_add_one n` 是 `succ n = n + 1` 的证明。',
          '`succ_eq_add_one n` is the proof that `succ n = n + 1`.',
        ),
      },
    ],
    unlocksDefinitions: [],
    preludeTheorem: 'axiom succ_eq_add_one (n : ℕ) : succ n = n + 1',
    quickChips: [nngChip(nngText('add_succ', 'add_succ'), 'rw [add_succ]', 'lemma')],
  },
  {
    slug: 'tutorial-8',
    world: 'tutorial',
    order: 8,
    number: 8,
    theoremName: 'tutorial_8',
    theoremTab: '012',
    title: nngText('2+2=4', '2+2=4'),
    story: nngText(
      '祝你好运！\n\n最后一个提示。如果 `h : X = Y`，那么 `rw [h]` 会将 *所有* 的 `X` 替换为 `Y`。如果你只想替换其中一个，比如第 3 个，那么请使用 `nth_rewrite 3 [h]`。',
      ' Good luck!\n\n  One last hint. If `h : X = Y` then `rw [h]` will change *all* `X`s into `Y`s.\n  If you only want to change one of them, say the 3rd one, then use\n  `nth_rewrite 3 [h]`.\n',
    ),
    goalPreview: '⊢ (2 : ℕ) + 2 = 4',
    hints: [
      {
        text: nngText(
          '我认为 `nth_rewrite 2 [two_eq_succ_one]` 比 `rw [two_eq_succ_one]` 更快。',
          '`nth_rewrite 2 [two_eq_succ_one]` is I think quicker than `rw [two_eq_succ_one]`.',
        ),
        hidden: true,
      },
      {
        text: nngText('现在，您可以 `rw [add_succ]`', 'Now you can `rw [add_succ]`'),
        hidden: true,
      },
    ],
    statement: nngText(
      'theorem tutorial_8 : (2 : ℕ) + 2 = 4',
      'theorem tutorial_8 : (2 : ℕ) + 2 = 4',
    ),
    starter: nngText(
      'theorem tutorial_8 : (2 : ℕ) + 2 = 4 := by\n  sorry\n',
      'theorem tutorial_8 : (2 : ℕ) + 2 = 4 := by\n  sorry\n',
    ),
    solution: nngText(
      'theorem tutorial_8 : (2 : ℕ) + 2 = 4 := by\n  rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero, add_succ, add_succ, add_zero]\n  rfl\n',
      'theorem tutorial_8 : (2 : ℕ) + 2 = 4 := by\n  rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero, add_succ, add_succ, add_zero]\n  rfl\n',
    ),
    conclusion: nngText(
      '\nHere is an example proof of 2+2=4 showing off various techniques.\n\n```lean\nnth_rewrite 2 [two_eq_succ_one] -- only change the second `2` to `succ 1`.\nrw [add_succ]\nrw [one_eq_succ_zero]\nrw [add_succ, add_zero] -- two rewrites at once\nrw [← three_eq_succ_two] -- change `succ 2` to `3`\nrw [← four_eq_succ_three]\nrfl\n```\n\nOptional extra: you can run this proof yourself. Switch the game into "Raw code" mode by clicking\non the `>_` button in the top left. You can now see your proof\nwritten as several lines of code. Move your cursor between lines to see\nthe goal state at any point. Now cut and paste your code elsewhere if you\nwant to save it, and paste the above proof in instead. Move your cursor\naround to investigate. When you\'ve finished, use the `>_` menu again to\nmove back into "Typewriter" mode.\n\nYou have finished tutorial world!\nClick "Home" to go back to the\noverworld, and select Addition World, where you will learn\nabout the `induction` tactic.\n',
      '\nHere is an example proof of 2+2=4 showing off various techniques.\n\n```lean\nnth_rewrite 2 [two_eq_succ_one] -- only change the second `2` to `succ 1`.\nrw [add_succ]\nrw [one_eq_succ_zero]\nrw [add_succ, add_zero] -- two rewrites at once\nrw [← three_eq_succ_two] -- change `succ 2` to `3`\nrw [← four_eq_succ_three]\nrfl\n```\n\nOptional extra: you can run this proof yourself. Switch the game into "Raw code" mode by clicking\non the `>_` button in the top left. You can now see your proof\nwritten as several lines of code. Move your cursor between lines to see\nthe goal state at any point. Now cut and paste your code elsewhere if you\nwant to save it, and paste the above proof in instead. Move your cursor\naround to investigate. When you\'ve finished, use the `>_` menu again to\nmove back into "Typewriter" mode.\n\nYou have finished tutorial world!\nClick "Home" to go back to the\noverworld, and select Addition World, where you will learn\nabout the `induction` tactic.\n',
    ),
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: ['succ_eq_add_one'],
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      nngChip(
        nngText(
          'rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero, add_succ, add_succ, add_zero]',
          'rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero, add_succ, add_succ, add_zero]',
        ),
        'rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero, add_succ, add_succ, add_zero]',
        'tactic',
      ),
    ],
  },
];
