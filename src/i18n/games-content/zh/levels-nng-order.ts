export const gamesZhLevelsNngOrder = {
  'nng:advaddition-1': {
    title: '加法右消去律',
    story:
      '在这个世界中，探险将主要由您独自完成。\n\n`add_right_cancel a b n` 是定理 $a+n=b+n\\implies a=b$。',
    hints: ['从对 `n` 的归纳开始。'],
    conclusion: '好的！',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_right_cancel a b n` 是 $a+n=b+n \\implies a=b$ 的定理。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction n with d hd',
      '引入 intro h',
      '重复 repeat rw [add_zero] at h',
      '精确 exact h',
    ],
  },
  'nng:advaddition-2': {
    title: '加法左消去律',
    story:
      '`add_left_cancel a b n` 是定理 $n+a=n+b\\implies a=b$。你可以通过对 `n` 进行归纳来证明它，或者你可以从 `add_right_cancel` 推导出它。',
    hints: [],
    conclusion:
      '下面这个证明怎么样：\n```\nrepeat rw [add_comm n]\nexact add_right_cancel a b n\n```',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_left_cancel a b n` 是 $n+a=n+b \\implies a=b$ 的定理名字。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '重复 repeat rw [add_comm n]',
      '引入 intro h',
      '应用 apply add_right_cancel at h',
      '精确 exact h',
    ],
  },
  'nng:advaddition-3': {
    title: '左加等于自身',
    story: '`add_left_eq_self x y` 是 $x + y = y\\implies x=0$ 的定理名字。',
    hints: [],
    conclusion:
      '你对 `y` 使用归纳法了吗？\n下面是用 `add_right_cancel` 证明 `add_left_eq_self` 的两行证明。\n如果你想查看它，可以点击中栏顶部的「自由编辑模式」，\n然后粘贴这段证明并移动光标，\n就能随时查看假设和目标\n（不过这样会重设你当前的步骤）。再次点击「单步护航模式」即可切换回来。\n```\nnth_rewrite 2 [← zero_add y]\nexact add_right_cancel x 0 y\n```\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_left_eq_self x y` 是 $x + y = y\\implies x=0$ 的定理名字。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['引入 intro h', '精确 exact add_right_cancel x 0 y (by rw [h, zero_add])'],
  },
  'nng:advaddition-4': {
    title: '右加等于自身',
    story:
      '`add_right_eq_self x y` 是 $x + y = x\\implies y=0$ 的定理。我想到了两种方法，等你解出来了我再提。',
    hints: [],
    conclusion:
      '这里是使用 `add_left_eq_self` 的一个证明：\n```\nrw [add_comm]\nintro h\napply add_left_eq_self at h\nexact h\n```\n\n这里是一个使用相同思路的更短的证明：\n```\nrw [add_comm]\nexact add_left_eq_self y x\n```\n\n或者，你也可以通过对 `x` 进行归纳来证明它\n（证明中的 `.` 只是表示两个目标，\n可以省略）：\n\n```\n  induction x with d hd\n  · intro h\n    rw [zero_add] at h\n    assumption\n  · intro h\n    rw [succ_add] at h\n    apply succ_inj at h\n    apply hd at h\n    assumption\n```',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_right_eq_self x y` 是表示 $x + y = x\\implies y=0$ 的定理。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['重写 rw [add_comm]', '精确 exact add_left_eq_self y x'],
  },
  'nng:advaddition-5': {
    title: '右加为零',
    story:
      '在这一关中，让我们证明其中一个事实，而在下一关证明另一个。\n\n## 一种新的策略：`cases`\n\n`cases` 策略会将一个对象或假设分解为可能的创建方式。\n\n例如，有时你想分别处理 `b = 0` 和 `b = succ d` 这两种情况，但不需要与 `induction b with d hd` 一起来的归纳假设 `hd`。在这种情况下，你可以使用 `cases b with d`。制造一个数字有两种方式：它要么是零，要么是后继者。所以你最终会得到两个目标，一个是 `b = 0`，另一个是 `b = succ d`。\n\n另一个例子：如果你有一个假设 `h : False`，那么你就完成证明了，因为从 `False` 可以推出任何证明。这里 `cases h` 将证明目标，因为没有 *任何* 方法可以证明 `False`！所以你最终会没有目标，意味着你已经证明了一切。',
    hints: ['在这里，我们想要分别处理 `b = 0` 和 `b ≠ 0` 的情况，\n所以从 `cases b with d` 开始。'],
    conclusion: '做得好！',
    unlocksTactics: [
      {
        name: 'cases',
        doc: '## 概述',
      },
    ],
    unlocksTheorems: [
      {
        doc: '一个 $a+b=0 \\implies a=0$ 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['分类讨论 cases'],
  },
  'nng:advaddition-6': {
    title: '左加为零',
    story: '你可以模仿之前的证明来完成这个——或者你可以想出一种方法\n使用之前的证明。',
    hints: [],
    conclusion:
      '这个证明怎么样：\n\n```\nrw [add_comm]\nexact add_right_eq_zero b a\n```\n\n这里就是高级加法世界的结尾了！你将带着这些定理\n进入下一个世界，`≤` 世界。点击「← 返回世界地图」即可前往。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '一个$a+b=0 \\implies b=0$的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['重写 rw [add_comm]', '精确 exact add_right_eq_zero b a'],
  },
  'nng:le-1': {
    title: '`use` 策略',
    story:
      '`a ≤ b` 是 `∃ c, b = a + c` 的*符号表示*。这个“倒 E”代表“存在”。所以 `a ≤ b` 意味着存在一个数字 `c` 使得 `b = a + c`。这个定义有效是因为在这个游戏中没有负数。\n\n要*证明*一个“存在性”定理，可以使用 `use` 策略。\n让我们看一个例子。',
    hints: [
      '`x ≤ x` 成立是因为 `x = x + 0`。\n  因此这个证明应从 `use 0` 开始。',
      '你可以从这里开始。',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'use',
        doc: '## 概述',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`le_refl x` 是 `x ≤ x` 的证明。',
      },
    ],
    unlocksDefinitions: [
      {
        notation: '≤',
        doc: '`a ≤ b` 是 `∃ c, b = a + c` 的*符号表示*。',
      },
    ],
    quickChips: ['取 use'],
  },
  'nng:le-2': {
    title: '零小于等于 x',
    story: '\n要通关本关，你需要 `use` 一个满足 `x = 0 + _` 的值。\n',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`zero_le x` 是 `0 ≤ x` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['取 use x', '重写 rw [zero_add]', '自反性策略 rfl'],
  },
  'nng:le-3': {
    title: 'x 小于等于后继 x',
    story: '如果你使用错误的数字，你将卡在一个无法证明的目标中。\n你将在这里使用哪个数字？',
    hints: [],
    conclusion:
      '这是两行的证明：\n```\nuse 1\nexact succ_eq_add_one x\n```\n\n这是有效的，因为 `succ_eq_add_one x` 是 `succ x = x + 1` 的证明。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_succ_self x` 是 `x ≤ succ x` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['取 use 1', '重写 rw [succ_eq_add_one]', '自反性策略 rfl'],
  },
  'nng:le-4': {
    title: 'x ≤ y 且 y ≤ z 意味着 x ≤ z',
    story:
      '在本关，我们将不等视为 *假设* 。我们以前没有见过这个。\n`cases` 策略可用于拆解 `hxy` 假设。',
    hints: [
      '从 `cases hxy with a ha` 开始。',
      '现在 `ha` 是 `y = x + {a}` 的证明，而 `hxy` 已经消失。类似地，你可以用\n  `cases hyz with b hb` 把 `hyz` 拆成两部分。',
      '现在你需要弄清楚使用（ `use` ）哪个数字。看看你是否可以从这里继续。',
    ],
    conclusion:
      '一个路过的数学家指出，随着自反性和传递性的解决，你已经证明了 `≤` 是 `ℕ` 上的一个*预序*。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_trans x y z` 是以下命题的证明：若 `x ≤ y` 且 `y ≤ z`，则 `x ≤ z`。\n更准确地说，它证明了 `x ≤ y → (y ≤ z → x ≤ z)`。用文字表述：\n如果 $x \\le y$，那么（停顿）如果 $y \\le z$，则 $x \\le z$。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '分类讨论 cases hxy with a ha',
      '分类讨论 cases hyz with b hb',
      '取 use a + b',
      '重写 rw [hb, ha]',
    ],
  },
  'nng:le-5': {
    title: 'x 小于等于零则为零',
    story: '没有小于零的数，这是 "直觉上显而易见的"、\n但是在高级加法世界要你需要证明这一点。',
    hints: [
      '你想使用 `add_right_eq_zero`，这是你已经证明过的，但你需要从对你的假设使用 `symm at` 开始。',
    ],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_zero x` 是一个蕴含式 `x ≤ 0 → x = 0` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '分类讨论 cases hx with y hy',
      '对称 symm at hy',
      '应用 apply add_right_eq_zero at hy',
      '精确 exact hy',
    ],
  },
  'nng:le-6': {
    title: 'x ≤ y 且 y ≤ x 意味着 x = y',
    story:
      '这一关卡要求你证明 $\\leq$ 的 *反对称性* 。换句话说，如果 $x \\leq y$ 且 $y \\leq x$，那么 $x = y$。\n这是本游戏到目前最棘手的证明之一。祝你好运！',
    hints: [],
    conclusion:
      '这是我的证明：\n```\ncases hxy with a ha\ncases hyx with b hb\nrw [ha]\nrw [ha, add_assoc] at hb\nsymm at hb\napply add_right_eq_self at hb\napply add_right_eq_zero at hb\nrw [hb, add_zero]\nrfl\n```\n\n\n一位路过的数学家评论说，你已经运用“反对称性”证明了 `≤` 在 `ℕ` 上是一个*偏序*。\n\n这个世界中的 Boss 关卡是证明 `≤` 是一个全序。我们先学习两个更简单的策略。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_antisymm x y` 是如果 `x ≤ y` 和 `y ≤ x` 则 `x = y` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '分类讨论 cases hxy with a ha',
      '分类讨论 cases hyx with b hb',
      '重写 rw [ha]',
      '重写 rw [ha, add_assoc] at hb',
    ],
  },
  'nng:le-7': {
    title: '处理 `or`',
    story:
      '`≤`的完全性是这个世界的Boss关卡了，接下来就是它了。它表明如果`a`和`b`是自然数，\n那么`a ≤ b`或`b ≤ a`。但我们根本没有讨论过“或”（`or`）。这里有一个简要说明。\n\n1. “或”的符号是`∨`，你可以用`\\or`来输入它。\n2. 如果你的 *目标* 是一个“或”命题，那么有两个策略可以取得进展：`left`和`right`。\n但除非你的知道哪边是真的，否则不要选择一个方向。\n3. 如果你在 *假设* 中有一个“或”命题`h`，那么`cases h with h1 h2`会创建两个目标，一个假设左边是真的，另一个假设右边是真的。',
    hints: [
      '我们还不知道应该选左边还是右边。因此从 `cases h with hx hy` 开始。',
      '现在我们可以通过证明右边的声明来证明 `or` 命题，\n所以使用 `right` 策略。',
      '这一次，使用 `left` 策略。',
    ],
    conclusion: '准备好迎接这个世界的Boss关了吗？',
    unlocksTactics: [
      {
        name: 'left',
        doc: '## 概述\n`left` 策略将目标 `P ∨ Q` 转换为目标 `P`。当您的假设保证 `P ∨ Q` 为真的原因是由于 `P` 为真时，请使用它。',
      },
      {
        name: 'right',
        doc: '## 概述\n`right` 策略将 `P ∨ Q` 的目标更改为 `Q` 的目标。\n当您的假设`Q` 为真是 `P ∨ Q`为真的原因时使用它。',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['取左支 left', '取右支 right'],
  },
  'nng:le-8': {
    title: 'x ≤ y 或 y ≤ x',
    story:
      '我认为这是迄今为止最难的关卡。提示：如果 `a` 是一个数字，那么 `cases a with b` 会分解为 `a = 0` 和 `a = succ b` 两种情况。不要在你的假设不能保证你能证明最终目标之前选择证明左边或右边！\n\n我留下了一些隐藏的提示；如果你需要，请点击左侧“解锁下一条提示”！',
    hints: [
      '从 `induction y with d hd` 开始。',
      '尝试 `cases hd with h1 h2`。',
      '现在 `cases h2 with e he`。',
      '你仍然不知道该往哪边走，因此执行 `cases e with a`。',
    ],
    conclusion:
      '太棒了！\n\n一位路过的数学家评论说，您刚刚证明了自然数集 `ℕ` 是全序的。\n\n剩下的关卡会更容易一些。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_total x y` 是 `x ≤ y` 或 `y ≤ x` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction y with d hd',
      '取右支 right',
      '精确 exact zero_le x',
      '分类讨论 cases hd with h1 h2',
    ],
  },
  'nng:le-9': {
    title: '后继保持小于等于',
    story:
      '我们已经证明 `x ≤ 0` 蕴涵 `x = 0`。\n在这个世界的最后两关将证明哪些数字是 `≤ 1` 和 `≤ 2` 的。\n这个引理对证明它们将是有帮助的。',
    hints: [],
    conclusion:
      '这是一个证明（不唯一）：\n```\ncases hx with d hd\nuse d\nrw [succ_add] at hd\napply succ_inj at hd\nexact hd\n```',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_of_succ_le_succ x y` 是如果 `succ x ≤ succ y` 那么 `x ≤ y` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '分类讨论 cases hx with d hd',
      '取 use d',
      '重写 rw [succ_add] at hd',
      '应用 apply succ_inj at hd',
    ],
  },
  'nng:le-10': {
    title: 'x 小于等于 1',
    story:
      '我们已经看到了 `le_zero`，这是如果 `x ≤ 0` 那么 `x = 0` 的证明。\n现在我们将证明如果 `x ≤ 1` 那么 `x = 0` 或 `x = 1`。',
    hints: [],
    conclusion:
      '\n这是我的证明：\n```\ncases x with y\nleft\nrfl\nrw [one_eq_succ_zero] at hx ⊢\napply le_of_succ_le_succ at hx\napply le_zero at hx\nrw [hx]\nright\nrfl\n```\n\n`at hx ⊢` 中的 `⊢` 表示目标，因此这一行会同时\n改写 `hx` 和目标。用 `\\|-` 输入 `⊢`。\n\n如果你通过了本关，那么下一关也应该没问题！\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_one x` 是“如果 `x ≤ 1` 那么 `x = 0` 或 `x = 1` ”的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '分类讨论 cases x with y',
      '取左支 left',
      '自反性策略 rfl',
      '重写 rw [one_eq_succ_zero] at hx ⊢',
    ],
  },
  'nng:le-11': {
    title: '小于等于二',
    story:
      '我们需要这个引理来证明二是质数！\n\n你需要知道 `∨` 是右结合的。这意味着 `x = 0 ∨ x = 1 ∨ x = 2` 实际上意味着 `x = 0 ∨ (x = 1 ∨ x = 2)`。这会影响 `left` 和 `right` 的工作方式。',
    hints: [],
    conclusion:
      '很棒！\n\n发展序理论的下一步是发展 `≤` 与乘法之间相互作用的理论。\n如果你已经完成了乘法世界，那么就可以进入高级乘法世界。点击「← 返回世界地图」进入。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_two x` 证明了如果 `x ≤ 2` 则 `x = 0` 或 `x = 1` 或 `x = 2`。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '分类讨论 cases x with y',
      '取左支 left',
      '自反性策略 rfl',
      '分类讨论 cases y with z',
    ],
  },
};
