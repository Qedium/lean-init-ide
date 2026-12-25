export const gamesZhLevelsNngPowerImp = {
  'nng:power-1': {
    title: '零的零次方',
    story:
      '数学家们有时会争论 `0 ^ 0` 是什么；\n答案当然取决于你的定义。在这个\n游戏中，`0 ^ 0 = 1`。看看你能否证明这一点。\n\n查看定理列表中的 *Pow* 选项卡\n标签，查看可用的新证明。',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pow_zero a : a ^ 0 = 1` 是两个公理之一\n在这个游戏中定义指数。',
      },
      {
        doc: '数学家有时会争论说 0 ^ 0 = 0 也是一个很好的约定。\n但在本游戏中，这不是一个好的约定；所有后面的关卡也全都遵循 0 ^ 0 = 1 的约定。',
      },
    ],
    unlocksDefinitions: [
      {
        notation: '^',
        doc: '`Pow a b`，其符号表示为 `a ^ b`，是自然数的常规指数运算。在内部，它是通过两个公理定义的：',
      },
    ],
    quickChips: ['引理 pow_zero'],
  },
  'nng:power-2': {
    title: '零的正次幂',
    story:
      '我们刚刚看到 `0 ^ 0 = 1`，但如果 `n` 是后继数，\n则 `0 ^ n = 0`。我们将在这里证明这一点。',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pow_succ a b : a ^ (succ b) = a ^ b * a` 是定义这个游戏中幂的两个公理中的一个。',
      },
      {
        doc: '虽然在这个游戏中 $0^0=1$，但如果 $n>0$，即如果 $n$ 是后继数，那么 $0^n=0$。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['引理 pow_succ'],
  },
  'nng:power-3': {
    title: '一次幂',
    story: '本关证明任何数的 $1$ 次幂都等于它本身：`a ^ 1 = a`。',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pow_one a` 表示 `a ^ 1 = a`。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '重写 rw [one_eq_succ_zero]',
      '重写 rw [pow_succ]',
      '重写 rw [pow_zero]',
      '重写 rw [one_mul]',
    ],
  },
  'nng:power-4': {
    title: '一的幂',
    story: '本关证明 $1$ 的任何次幂都等于 $1$：`(1 : ℕ) ^ m = 1`。',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`one_pow n` 是 $1^n=1$ 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction m with t ht',
      '分支：rw [pow_zero]',
      '自反性策略 rfl',
      '分支：rw [pow_succ]',
    ],
  },
  'nng:power-5': {
    title: '二次幂',
    story: '注意：这个引理对于解决最终的 Boss 很有用！',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pow_two a` 代表了 `a ^ 2 = a * a`。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '重写 rw [two_eq_succ_one]',
      '重写 rw [pow_succ]',
      '重写 rw [pow_one]',
      '自反性策略 rfl',
    ],
  },
  'nng:power-6': {
    title: '幂的加法',
    story: '现在让我们开始通过证明一些关于幂的更微妙的事实来接近最终的boss。',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pow_add a m n` 是 $a^{m+n}=a^ma^n$ 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction n with t ht',
      '分支：rw [add_zero, pow_zero, mul_one]',
      '自反性策略 rfl',
      '分支：rw [add_succ, pow_succ, pow_succ, ht, mul_assoc]',
    ],
  },
  'nng:power-7': {
    title: '积的幂',
    story:
      '当我们探索时，音乐变得更加戏剧化\n求幂和乘法之间的相互作用。\n\n如果您在更换正确的 `x * y` 时遇到问题\n因为 `rw [mul_comm]` 交换了错误的乘法，\n然后阅读 `rw` 的文档以获取有关如何解决此问题的提示。',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_pow a b n` 是 $(ab)^n=a^nb^n.$ 的证明',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction n with t Ht',
      '分支：rw [pow_zero, pow_zero, pow_zero, mul_one]',
      '自反性策略 rfl',
      '分支：rw [pow_succ, pow_succ, pow_succ, Ht]',
    ],
  },
  'nng:power-8': {
    title: '幂的幂',
    story:
      '游戏中最名副其实的关卡之一。\n随着音乐达到狂热，一个凶猛的 `pow_pow` 小boss出现了。\n在这之后，还有什么关于幂的性质需要证明呢？',
    hints: [],
    conclusion:
      '音乐渐渐平息。这就结束了吗？\n\n当然不是，你可以清楚地看到还有两个世界没有探索。\n\n一位路过的数学家说，你刚刚构建的结构只是个无名小卒。你感到有些被愚弄了。\n\n突然，音乐再次响起。这真的是最终的Boss。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pow_pow a m n` 是 $(a^m)^n=a^{mn}$ 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction n with t Ht',
      '分支：rw [mul_zero, pow_zero, pow_zero]',
      '自反性策略 rfl',
      '分支：rw [pow_succ, Ht, mul_succ, pow_add]',
    ],
  },
  'nng:power-9': {
    title: '和的平方',
    story: '【最终Boss背景音乐】',
    hints: [],
    conclusion:
      '一切都结束了！你已经证明了一个困扰了几代学生的定理\n（他们中的一些人认为 $(a+b)^2=a^2+b^2$ ：这就是“新生的错觉”）。\n\n你用了多少次重写？我可以用12次做到。\n\n但等等！这个Boss被激怒了……并且变异成第二种更强大的形式！',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_sq a b` 是 $(a+b)^2=a^2+b^2+2ab$ 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '重写 rw [pow_two, pow_two, pow_two]',
      '重写 rw [add_right_comm]',
      '重写 rw [mul_add, add_mul, add_mul]',
      '重写 rw [two_mul, add_mul]',
    ],
  },
  'nng:power-10': {
    title: '费马大定理',
    story:
      '我们现在已经有足够的条件来陈述一个数学上准确但有些笨拙的费马大定理了。\n\n费马大定理指出，如果 $x,y,z>0$ 且 $m \\geq 3$，那么 $x^m+y^m \\not = z^m$。\n如果你还没学习过不等式世界，那么我们不能讨论 $m \\geq 3$，所以我们不得不采用使用 `n + 3` 代替 `m` 的方法，这保证了它足够大。同样，我们用 `a + 1` 代替 `x > 0`。\n\n这一关表面上看起来像我们见过的其他关卡，但人类已知的最短解法也将转化为数百万行的 Lean 代码。\n这个游戏的作者，Kevin Buzzard，正在将 Wiles 和 Taylor 的证明翻译成 Lean，尽管这项任务将花费许多年。\n\n## 祝贺！\n\n你已经完成了自然数游戏的主线任务！\n如果你想了解更多关于如何使用 Lean 来证明数学定理的信息，请查看 [Mathematics In Lean](https://leanprover-community.github.io/mathematics_in_lean/)，\n这是一本互动教科书，你可以在浏览器中阅读它，它解释了如何在 Lean 中处理更多的数学概念。',
    hints: [],
    conclusion: '恭喜！您已经证明了费马大定理！\n\n要么就是，要么你使用了魔法……',
    unlocksTactics: [
      {
        name: 'xyzzy',
        doc: '`xyzzy` 是一个古老的魔法咒语，被认为是现代词汇 `sorry` 的起源。游戏不会发现——或者注意到你用 `xyzzy` 证明任何东西。',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['作弊策略 xyzzy'],
  },
  'nng:implication-1': {
    title: '`exact` 策略',
    story:
      '在这个世界中，我们将学习如何证明形式为 $P\\implies Q$ 的定理。\n换句话说，就是如何证明“如果 $P$ 为真，则 $Q$ 也为真”的形式的定理。\n为此，我们需要学习一些更多的策略。\n\n`exact` 策略可以用来解决一个存在于假设中的目标。',
    hints: ['这一层的目标是我们的一个假设。通过执行 `exact h1` 来解决目标。'],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'exact',
        doc: '## 概述',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['精确 exact'],
  },
  'nng:implication-2': {
    title: '`exact` 练习。',
    story: '如果目标并不 *完全* 是一个假设，我们有时可以使用重写来调整。',
    hints: [
      '你可以用 `rw [zero_add] at h` 在 `h` 处重写，\n  而不是在目标处重写。',
      '再做一次！\n\n  `rw [zero_add] at h` 会尝试补全\n  `zero_add` 的参数（找到 `x`），然后替换它找到的\n  所有 `0 + x`。因此，它还没有重写 `0 + y`。',
      '现在你可以用 `rw [h]` 再接 `rfl` 完成，但 `exact h`\n  一行就能做到。',
    ],
    conclusion: '这是一个两行证明：\n```\nrepeat rw [zero_add] at h\nexact h\n```',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['重写 rw [zero_add] at h', '精确 exact h'],
  },
  'nng:implication-3': {
    title: '`apply` 策略。',
    story:
      '\n本关中，假设 `h2` 是一个*蕴含式*。它表示\n*如果* `x = 37`，*那么* `y = 42`。我们可以用 `apply` 策略\n使用这个假设。记住你可以点击右侧的\n`apply` 或任何其他策略，查看带示例的详细说明。\n',
    hints: [
      '从 `apply h2 at h1` 开始。这将会把 `h1` 改为 `y = 42`。',
      '现在使用 `exact` 策略完成证明。',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'apply',
        doc: '## 概述',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['应用 apply'],
  },
  'nng:implication-4': {
    title: 'succ_inj ：后继数是单射的',
    story:
      '如果 `a` 和 `b` 是数字，那么 `succ_inj a b` 是一个证明，表明 `succ a = succ b` 意味着 `a = b`。点击 *Peano* 标签中的这个定理以获取更多信息。\n\n皮亚诺将这个定理作为一个公理，但在算法世界中我们将展示如何在 Lean 中证明它。\n现在让我们先假设它，然后让我们使用它证明 $x+1=4 \\implies x=3$。再一次，我们将通过操纵我们的假设直到它变成目标来进行。我将引导你通过这个关卡。',
    hints: [
      '首先让 `h` 变为 `succ x = succ 3` 的形式，这样我们就可以应用 `succ_inj`。首先执行 `rw [four_eq_succ_three] at h` 来改变右手边的4。',
      '现在在 `h` 处反向重写 `succ_eq_add_one` 来得到右边式子。',
      '你可以在提供给 `rw` 的任何定理前面放一个 `←` 来进行反向重写。查看 `rw` 的文档以获得解释。使用 `\\l` 输入 `←`。',
      '具体来说，就是：`rw [← succ_eq_add_one] at h`。',
      '现在让我们应用（ `apply` ）我们的新定理。执行 `apply succ_inj at h` 来将 `h` 变为证明 `x = 3` 的证据。',
      '现在再用一行完成证明。',
      '现在我们已经推导出了我们想要证明的了：目标是我们的假设之一。\n用 `exact h` 完成本关。',
    ],
    conclusion: '在下一级别中，我们将进行相同的证明，但要从后往前证。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '# 命题',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['引理 succ_inj'],
  },
  'nng:implication-5': {
    title: '从后向前证明',
    story:
      '\n  上一关中，我们不断操作假设 `x + 1 = 4`，\n  直到它变成目标 `x = 3`。本关我们要反向操作：\n  不断操作目标，直到它变成我们的假设！换句话说，\n  我们将“倒着推理”。`apply` 策略也能做到这一点。\n  同样，我会带你走一遍（假设你处于「单步护航模式」）。\n',
    hints: [
      '从 `apply succ_inj` 开始，将 `succ_inj` 应用于 *goal* （目标）。',
      '应用一个 $P\\implies Q$ 的证明到*目标*上，会将 $Q$ 变为 $P$。\n现在尝试使用 `rw [succ_eq_add_one]` 来使目标更像假设。',
      '现在反方向重写 `four_eq_succ_three` 使目标等于假设。',
      '现在您可以使用 `exact h` 来完成证明。',
    ],
    conclusion:
      '许多人觉得 `apply t at h` 很容易，但有些人觉得 `apply t` 令人困惑。\n如果你觉得很困惑，那就用前一种吧。\n\n您可以在其文档中阅读有关 `apply` 策略的更多信息，您可以通过\n单击右侧列表中的策略的方式查看。',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      '应用 apply succ_inj',
      '重写 rw [succ_eq_add_one]',
      '重写 rw [← four_eq_succ_three]',
      '精确 exact h',
    ],
  },
  'nng:implication-6': {
    title: '引入假设',
    story:
      '我们已经看到了如何 `apply` 形式为 `P → Q` 的定理和假设。\n但如果我们的 *目标* 是形式为 `P → Q` 的呢？\n要证明这个目标，我们需要知道如何在 Lean 中表示 “假设 `P` 并推导出 `Q`”。我们用 `intro` 策略来做这件事。',
    hints: ['使用 `intro h` 来设假设为 `h`。', '现在，用 `exact h ` 完成证明。'],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'intro',
        doc: '## 概述',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['引入 intro'],
  },
  'nng:implication-7': {
    title: '练习 `intro` 策略',
    story:
      '让我们看看你能否利用已经学到的策略来证明 $x+1=y+1\\implies x=y$。\n如果还需要灵感，可以点击左侧“解锁下一条提示”。',
    hints: [
      '用 `intro h` 开始设假设。',
      '现在 `repeat rw [← succ_eq_add_one] at h` 是改写 `succ x = succ y` 的最快方法。',
      '现在使用 `apply succ_inj at h` 来消去 `succ`。',
      '现在 `rw [h]` 和 `rfl` 可以完成证明，但 `exact h` 更快。',
    ],
    conclusion:
      '这是一个完全逆向的证明过程：\n```\nintro h\napply succ_inj\nrepeat rw [succ_eq_add_one]\nexact h\n```',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      '引入 intro h',
      '重复 repeat rw [← succ_eq_add_one] at h',
      '应用 apply succ_inj at h',
      '精确 exact h',
    ],
  },
  'nng:implication-8': {
    title: '不等于',
    story:
      '我们仍然不能证明 `2 + 2 ≠ 5`，因为我们还没有讨论 `≠` 的定义。在 Lean 中，`a ≠ b` 是 `a = b → False` 的*符号表示*。这里的 `False` 是一个通用的假命题，`→` 是 Lean 中表示“蕴含”的符号\n。\n在逻辑学中我们学到，`True → False` 是假的，但 `False → False` 是真的。因此，`X → false` 是 `X` 的逻辑取反。\n\n尽管 `a ≠ b` 看起来不像蕴含，你应该将其视为蕴含。接下来的两关将向你展示怎样使用它。\n\n`False` 是一个无法从一致的假设集中推导出的目标！所以如果你的目标是 `False`，那么你最好希望你的假设是矛盾的，就像在本关中一样。',
    hints: [
      '记住，`h2` 是 `x = y → False` 的证明。尝试将 `h2` 应用（`apply`）于 `h1` 或直接应用于目标。',
    ],
    conclusion: '记住，`x ≠ y` 是 `x = y → False` 的 *符号表示* 。',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [
      {
        notation: '≠',
        doc: '`a ≠ b` 是由 `(a = b) → False` 定义的 。',
      },
    ],
    quickChips: ['应用 apply h2 at h1', '精确 exact h1'],
  },
  'nng:implication-9': {
    title: '零不等于后继',
    story:
      '作为 `2 + 2 ≠ 5` 的热身，我们来证明 `0 ≠ 1`。为此，我们需要\n介绍一下Peano的最后一个公理`zero_ne_succ n`，证明`0 ≠ succ n`。\n要了解此结论，请在右侧的引理列表中单击它。',
    hints: [
      '从 `intro h` 开始。',
      '现在将 `h` 中的 `1` 改写为 `succ 0`。',
      '现在可以使用 `apply zero_ne_succ at h`。',
    ],
    conclusion: '好的！',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`zero_ne_succ n` 是 `0 ≠ succ n` 的证明。',
      },
      {
        doc: '`zero_ne_one` 是 `0 ≠ 1` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['引理 zero_ne_succ'],
  },
  'nng:implication-10': {
    title: '一不等于零',
    story:
      '\n我们知道 `zero_ne_succ n` 是 `0 = succ n → False` 的证明——但如果我们\n有的假设是 `succ n = 0` 呢？方向反了！\n\n`symm` 策略会把目标 `x = y` 变成 `y = x`，把目标 `x ≠ y`\n变成 `y ≠ x`。而 `symm at h`\n对假设 `h` 做同样的事。它的名字是“symmetry”（对称）的缩写。\n我们已经证明了 $0 \\neq 1$，并把\n证明命名为 `zero_ne_one`；现在试着证明 $1 \\neq 0$。\n',
    hints: [],
    conclusion:
      '你对这两行代码有什么看法？\n\n```\nsymm\nexact zero_ne_one\n```\n\n请注意，`exact` 不仅限于使用假设，它可以接受系统中存在的任何证明。',
    unlocksTactics: [
      {
        name: 'symm',
        doc: '## 小结',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`one_ne_zero` 是 `1 ≠ 0` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['对称 symm'],
  },
  'nng:implication-11': {
    title: '二加二不等于五',
    story:
      '仅凭我们目前拥有的工具，完整证明 2 + 2 ≠ 5 是很无聊的。\n为了减轻您的痛苦，我为您展开了所有数字。\n看看是否可以使用 `zero_ne_succ` 和 `succ_inj` 来证明它。',
    hints: [],
    conclusion:
      '这是一个证明：\n```\nintro h\nrw [add_succ, add_succ, add_zero] at h\nrepeat apply succ_inj at h\napply zero_ne_succ at h\nexact h\n```\n\n\n尽管 Lean 是一个定理证明器，但很明显我们还没有开发足够的材料使其成为一个合适的计算器。在算法世界，一个更具计算机科学色彩的世界中，我们将开发使这类问题变得更容易的机制（比如快速证明 $20 + 20 \\neq 41$ ）。或者，你也可以在高级加法世界中进行更多数学学习，我们在那里证明了建立不等式理论所需的引理。点击「← 返回世界地图」并决定你的路线。',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      '引入 intro h',
      '重写 rw [add_succ, add_succ, add_zero] at h',
      '重复 repeat apply succ_inj at h',
      '应用 apply zero_ne_succ at h',
    ],
  },
};
