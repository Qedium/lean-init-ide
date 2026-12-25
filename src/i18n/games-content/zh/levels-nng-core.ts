export const gamesZhLevelsNngCore = {
  'nng:tutorial-1': {
    title: 'rfl 策略',
    story:
      '\n# 先读这里\n\n本游戏的每一关都要证明一个数学定理（即“目标”）。\n目标会是关于*数字*的陈述。游戏中的一些数字有已知的值，\n它们有像 $37$ 这样的名字。另一些数字则是未知的，\n叫作 $x$、$q$ 之类。我们知道 $x$ 是数字，但不知道具体是哪一个。\n\n在第一关，我们要证明定理 $37x + q = 37x + q$。\n你可以在下方的*对象*中看到 `x q : ℕ`，这表示 `x` 与 `q`\n都是数字。\n\n在 Lean 中，我们用*策略*（tactic）来解目标，第一个要学的策略\n叫 `rfl`，它能证明所有形如 $X = X$ 的定理。\n这个名字是“reflexivity”（自反性）的缩写。\n\n请执行 `rfl` 策略，证明 $37x+q=37x+q$。\n',
    hints: ['要使用策略 "rfl"，您可以在目标下的文本框中输入它，然后点击 "执行"。'],
    conclusion:
      '恭喜你！你已经完成了第一个证明！\n\n请记得，`rfl` 是一种*策略*。如果你对 `rfl` 策略有更多的兴趣想要深入了解，可以尝试点击右侧策略列表中的 `rfl` 查看详情。\n\n现在，请点击“下一关”，继续学习 `rw`（重写）策略。',
    unlocksTactics: [
      {
        name: 'rfl',
        doc: '## 概述',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['自反性策略 rfl'],
  },
  'nng:tutorial-2': {
    title: 'rw 策略',
    story:
      '\n本关的*目标*是 $2y=2(x+7)$，但为了帮助我们，\n有一个*假设* `h` 说明 $y = x + 7$。确认你能在假设列表中看到 `h`。\nLean 把 `h` 看作该假设的一个秘密证明，就像 `x` 是一个秘密数字一样。\n\n在使用 `rfl` 之前，我们必须“把 $y$ 代换进去”。\n在 Lean 中，我们通过用 `h` *重写*目标来做到这一点，\n使用的就是 `rw` 策略。这个名字是“rewrite”（重写）的缩写。\n',
    hints: [
      '首先执行 `rw [h]` 将 `y` 替换为 `x + 7`。',
      '你能从这里开始吗？如果还需要灵感，可以点击下方“解锁下一条提示”。',
      '现在可以用 `rfl` 了。',
    ],
    conclusion: '你现在已经学会了足够的策略来证明 `2 + 2 = 4`！让我们开始这段旅程吧。',
    unlocksTactics: [
      {
        name: 'rw',
        doc: '## 概述',
      },
      {
        name: 'repeat',
        doc: '## 小结',
      },
      {
        name: 'nth_rewrite',
        doc: '## 小结',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['重写 rw'],
  },
  'nng:tutorial-3': {
    title: '数字',
    story:
      '\n## 数字的诞生\n\nLean 中的数字由两条规则定义。\n\n* `0` 是数字。\n* 如果 `n` 是数字，那么 `n` 的*后继数* `succ n` 也是数字。\n\n`n` 的后继数就是 `n` 后面的那个数。让我们学习\n数数，并给几个小数字命名。\n\n## 数到四\n\n`0` 是数字，所以 `succ 0` 是数字。我们把这个新数字叫作 `1`。\n类似地，定义 `2 = succ 1`、`3 = succ 2`、`4 = succ 3`。\n这样我们就有了足够多的数字可以使用。\n\n`2 = succ 1` 的*证明*叫作 `two_eq_succ_one`。\n可以在右侧“本关已解锁定理”中查看它以及其他证明。\n\n让我们证明 $2$ 是零之后再之后的那个数字。\n',
    hints: [
      '从使用 `rw [two_eq_succ_one]` 开始，将 `2` 分解为它的定义。',
      '你能从这里接手吗？',
      '接下来用 `rw [one_eq_succ_zero]` 把 `1` 变成 `succ 0`。',
      '现在用 `rfl` 完成证明。',
    ],
    conclusion:
      '请注意，您可以先使用 `rw [two_eq_succ_one, one_eq_succ_zero]`\n然后再用 `rfl` 来快速通过这关。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`one_eq_succ_zero` 是 `1 = succ 0`的证明。',
      },
      {
        doc: '`two_eq_succ_one` 是 `2 = succ 1` 的证明。',
      },
      {
        doc: '`three_eq_succ_two` 是 `3 = succ 2` 的证明。',
      },
      {
        doc: '`four_eq_succ_three` 是 `4 = succ 3` 的证明。',
      },
    ],
    unlocksDefinitions: [
      {
        notation: 'ℕ',
        doc: '`ℕ` 是自然数，在这个游戏中简称为“数字”。它通过两条规则定义：',
      },
    ],
    quickChips: [
      '引理 one_eq_succ_zero',
      '引理 two_eq_succ_one',
      '引理 three_eq_succ_two',
      '引理 four_eq_succ_three',
    ],
  },
  'nng:tutorial-4': {
    title: '逆向重写',
    story:
      '如果 `h` 是 `X = Y` 的证明，那么 `rw [h]` 将\n `X` 转换为 `Y`s。但如果我们想要\n将 `Y`s 转换为 `X`s怎么办？我们使用左箭头 `←` 来告诉`rw`策略\n我们想要这个。输入\n`\\l` 然后按空格键来输入这个箭头。\n\n我们来证明一下 $2$ 就是 $0$ 之后再之后的数字。请将`succ (succ 0)`\n重写为 `2`。',
    hints: [
      '尝试用 `rw [← one_eq_succ_zero]` 将 `succ 0` 改为 `1`。',
      '你现在能将目标改为 "2 = 2 "吗？',
      '现在 `rw [← two_eq_succ_one]` 会把 `succ 1` 改为 `2`。',
    ],
    conclusion:
      '为什么我们不直接将 `succ n` 定义为 `n + 1`？因为我们还没有\n *定义* 加法！我们将在下一关做到这一点。',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['重写 rw [← one_eq_succ_zero]', '重写 rw [← two_eq_succ_one]', '自反性策略 rfl'],
  },
  'nng:tutorial-5': {
    title: '加零',
    story:
      '我们正寻求证明 `2 + 2 = 4`，但目前我们连*表述*它都做不到，因为加法尚未被定义。\n\n## 加法的定义\n\n如何实现将任意数字 $x$ 加到 $37$ 上呢？在这个游戏里，我们只有两种方式生成数字：$0$ 和后继数。因此，为了定义 `37 + x`，我们需要明白 `37 + 0` 和 `37 + succ x` 分别是什么。先从加 `0` 的情况开始探索。\n\n### 加 0\n\n为了让加法操作符合直觉，我们应当*定义* `37 + 0` 为 `37`。更广泛来说，对于任何数字 `a`，我们定义 `a + 0` 应等于 `a`。在 Lean 中，从这个定义直接衍生出的定理被命名为 `add_zero a`。比如，`add_zero 37` 证明了 `37 + 0 = 37`，`add_zero x` 证明了 `x + 0 = x`，而 `add_zero` 则证明了 `? + 0 = ?`。\n\n我们将定理记作 `add_zero x : x + 0 = x`，其中定理的名称位于前面，而定理的表述则位于后面。这和之前在*假设*中的记法很像。',
    hints: [
      '`rw [add_zero]` 会把 `b + 0` 改为 `b`。',
      '现在，`rw [add_zero]` 会把 `c + 0` 改为 `c`。',
    ],
    conclusion:
      '对于那些对快速通关游戏感兴趣的玩家，一个小技巧是使用 `repeat rw [add_zero]` 可以一次性完成两次重写操作。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_zero a` 是 `a + 0 = a` 的证明。',
      },
    ],
    unlocksDefinitions: [
      {
        notation: '+',
        doc: '`Add a b`，符号为 `a + b`，是\n自然数之和。\n通过以下两个假设定义：',
      },
    ],
    quickChips: ['引理 add_zero'],
  },
  'nng:tutorial-6': {
    title: '精准重写',
    story:
      '## 精准重写\n\n在上一个关卡中，有 `b + 0` 和 `c + 0`，\n而 `rw [add_zero]` 改变了它看到的第一个加0，\n也就是 `b + 0`。让我们学习如何告诉 Lean\n通过给 `add_zero` 一个明确的输入来首先改变 `c + 0`。',
    hints: [
      '尝试使用 `rw [add_zero c]`。',
      '`add_zero c` 是 `c + 0 = c` 的证明，所以可以用来改写目标了。现在你可以用 `rw [add_zero]` 或 `rw [add_zero b]` 把 `b + 0` 改成 `b`。您通常可以使用 `rw [add_zero]`，除非你需要精准控制改写的内容。',
    ],
    conclusion: '现在，让我们来学习皮亚诺加法的第二条公理——`add_succ`。',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['重写 rw [add_zero c]', '重写 rw [add_zero]', '自反性策略 rfl'],
  },
  'nng:tutorial-7': {
    title: '后继加法',
    story:
      'Lean 中的每个数字要么是 $0$ 要么是后继数。我们已经知道如何加 $0$，\n我们还需要弄清楚如何添加后继数。假设我们已经知道\n`37 + d = q`。 `37 + succ d` 的答案应该是什么？\n`succ d` 比 `d` 大1，因此 `37 + succ d` 应该是 `succ q`，\n也就是比 `q` 大1。更一般地说，`x + succ d` 应该\n为 `succ (x + d)`。让我们将其添加为定理。\n\n* `add_succ x d : x + succ d = succ (x + d)`\n\n如果您在证明目标中看到 `... + succ ...`，那么用 `rw [add_succ]` 改写\n通常是个好主意。\n\n现在让我们证明 `succ n = n + 1`。弄清楚如何引入 `+ succ` \n，然后再 `rw [add_succ]`。在右侧“定理”下的 `+`（加法）和\n `012`（数字）选项卡里\n看看你可以用哪些证明重写目标。\n\n在 Lean 中，每个数字要么是 $0$，要么是某个数字的后继数。我们已经掌握了如何加上 $0$，下一步需要明白如何加上后继数。设想我们已经知道 `37 + d = q`。那么 `37 + succ d` 应该是什么呢？由于 `succ d` 比 `d` 多 $1$，所以 `37 + succ d` 应该等于 `succ q`，也就是 `q` 加 $1$。更一般地，`x + succ d` 应等于 `succ (x + d)`。我们把这个规则加为一个引理：\n\n- `add_succ x d : x + succ d = succ (x + d)`\n\n当你在证明目标中遇到 `... + succ ...` 形式时，使用 `rw [add_succ]` 来重写通常是一个好策略。\n\n现在，让我们来证明 `succ n = n + 1`。思考如何先引入 `+ succ` 形式，然后再应用 `rw [add_succ]` 策略。请在右侧“定理”部分的 `+`（代表加法）和 `012`（代表数字）标签页中查找可以用来重写目标的定理。',
    hints: [
      '从展开 "1 "开始。',
      '`rw [one_eq_succ_zero]` 能这样做。',
      '现在，您可以 `rw [add_succ]`',
      '现在使用`rw [add_zero]`',
      '最后是 `rfl`。',
    ],
    conclusion: '【背景音乐】现在你准备好面对游戏里的第一个boss了吗？',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_succ a b` 是 `a + succ b = succ (a + b)` 的证明。',
      },
      {
        doc: '`succ_eq_add_one n` 是 `succ n = n + 1` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['引理 add_succ'],
  },
  'nng:tutorial-8': {
    title: '二加二等于四',
    story:
      '祝你好运！\n\n最后一个提示。如果 `h : X = Y`，那么 `rw [h]` 会将 *所有* 的 `X` 替换为 `Y`。如果你只想替换其中一个，比如第 3 个，那么请使用 `nth_rewrite 3 [h]`。',
    hints: [
      '我认为 `nth_rewrite 2 [two_eq_succ_one]` 比 `rw [two_eq_succ_one]` 更快。',
      '现在，您可以 `rw [add_succ]`',
    ],
    conclusion:
      '\n下面是一个展示多种技巧的 2+2=4 证明示例。\n\n```lean\nnth_rewrite 2 [two_eq_succ_one] -- 只把第二个 `2` 改成 `succ 1`。\nrw [add_succ]\nrw [one_eq_succ_zero]\nrw [add_succ, add_zero] -- 一次完成两次重写\nrw [← three_eq_succ_two] -- 把 `succ 2` 改成 `3`\nrw [← four_eq_succ_three]\nrfl\n```\n\n可选加练：你可以亲自运行这段证明。点击中栏顶部的「自由编辑模式」按钮切换到代码编辑器。\n在各行之间移动光标，就能查看任意位置的目标状态。如果你想保存，\n可以把代码剪切粘贴到别处，再粘贴上面的证明。移动光标\n四处查看。完成后，再次点击「单步护航模式」回到分步视图。\n\n你已经完成了教程世界！\n点击顶部「← 返回世界地图」回到世界地图，选择加法世界，在那里你将学习\n`induction` 策略。\n',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      '重写 rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero, add_succ, add_succ, add_zero]',
    ],
  },
  'nng:addition-1': {
    title: '零加律',
    story:
      '\n本关要证明 $0+n=n$，其中 $n$ 是一个未知的自然数。\n\n等等，我们不是已经知道了吗？不！我们已知的是 $n+0=n$，那是 `add_zero`。\n本关是 `zero_add`，两者并不相同。\n\n证明 `0 + n = n` 的难点在于，我们并没有关于 `0 + n` 的通用*公式*；只有先判断\n`n` 是 `0` 还是后继数，才能使用 `add_zero` 与 `add_succ`。`induction` 策略正是\n把情况分成这两种。\n\n基础情形要求我们证明 `0 + 0 = 0`，归纳步骤则要求我们证明：若 `0 + d = d`，\n则 `0 + succ d = succ d`。因为只有 `0` 和后继数能构造自然数，这样就覆盖了所有情况。\n\n看看你能否完成在 Lean 中的第一个归纳证明。\n\n（顺便说一句，如果你当前停留在「自由编辑模式」，可以点击中栏顶部的「单步护航模式」切换回分步推导视图。）\n',
    hints: [
      '你可以通过输入以下内容来开始对 `n` 进行归纳证明：\n`induction n with d hd`。',
      '现在你有两个目标。一旦你证明了第一个，你会自动跳到第二个。\n第一个目标是基础情形 $n = 0$。\n\n回想一下，你可以使用任何在你的清单中可见的引理的证明，或者任何显示在目标上方的假设\n（只要它是形如 `X = Y` 的形式）来重写目标。',
      '尝试重写 `add_zero`。',
      '现在看第二个目标。这里你有归纳假设\n    `hd : 0 + d = d`，需要证明 `0 + succ d = succ d`。',
      '使用 `add_succ`。',
      '此时你看到了 `0 + d` 这一项，因此可以用\n    `rw [hd]` 应用归纳假设。',
    ],
    conclusion:
      '如果我们知道 `x + y = y + x` ，那么证明这个引理就会很容易。那个定理\n  被称为 `add_comm`  并且它是 *成立的* ，但不幸的是它的证明 *用到了* \n  `add_zero` 和 `zero_add`！\n\n  让我们继续我们证明 `add_comm`，即 `x + y = y + x` 的旅程。',
    unlocksTactics: [
      {
        name: 'induction',
        doc: '## 概述',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`zero_add n` 是 `0 + n = n` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['归纳 induction'],
  },
  'nng:addition-2': {
    title: '后继加法律',
    story:
      '哦不！在前往 `add_comm` 的路上，一个野生的 `succ_add` 出现了。\n`succ_add a b` 是 `(succ a) + b = succ (a + b)` 的证明，对于数字 `a` 和 `b`。\n这个结果是证明 `x + y = y + x` 的中间步骤。这里我们再次遇到了向事物中加入 `b` 的问题，\n所以我们需要使用归纳法来分解成 `b = 0` 和 `b` 是后继数的情况。',
    hints: [
      '你可能想考虑一下，对 `a` 还是 `b` 进行归纳证明才是最好的主意。',
      '注意 `succ a + d` 表示 `(succ a) + d`。把光标\n  移到目标或假设中的任意 `succ` 上，就能看到它到底作用于什么。',
    ],
    conclusion: '做得好！现在你有足够的工具来对付这个世界的大Boss了。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`succ_add a b` 是 `succ a + b = succ (a + b)` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction b with d hd',
      '分支：rw [add_zero]',
      '重写 rw [add_zero]',
      '自反性策略 rfl',
    ],
  },
  'nng:addition-3': {
    title: 'add_comm（关卡Boss）',
    story: '【Boss战音乐】\n\n查看您的库存以查看您拥有的可用定理。\n这些应该足够了。',
    hints: ['对 `a` 或 `b` 进行归纳证明 —— 它们都是相同的。'],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_comm a b` 是 `a + b = b + a` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction b with d hd',
      '分支：rw [add_zero, zero_add]',
      '自反性策略 rfl',
      '分支：rw [add_succ, succ_add, hd]',
    ],
  },
  'nng:addition-4': {
    title: 'add_assoc（加法结合律）',
    story:
      '我们已经学会了将两个数相加；在这个关卡中，我们将学习如何将三个数相加。\n\n$x+y+z$ *意味*着什么？它可以意味着 $(x+y)+z$，也可以意味着 $x+(y+z)$。在 Lean 中，$x+y+z$ 意味着 $(x+y)+z$。\n\n但我们为什么要在意它的含义呢；$(x+y)+z$ 和 $x+(y+z)$ 是*相等*的！\n\n确实如此，但我们还没有证明它。现在让我们通过归纳来证明它。',
    hints: [
      '记住，当 Lean 写作 `a + b + c` 时，它的意思是 `(a + b) + c`。\n如果你不确定表达式中的括号在哪里，只需将光标悬停在它上面，\n看看什么被高亮显示。例如，将光标悬停在目标左侧的两个 `+` 符号上，\n你就会看到看不见的括号在哪里。',
    ],
    conclusion:
      '一个路过的数学家祝贺你证明了自然数是一个加法交换幺半群。\n\n在我们离开加法世界之前，让我们在另一关里练习使用 `add_assoc` 和 `add_comm`。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_assoc a b c` 是一个 `(a + b) + c = a + (b + c)` 的证明。\n请注意，在 Lean `(a + b) + c` 中显示\n为 `a + b + c`，因为加法符号被定义为左\n结合的。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction c with d hd',
      '分支：rw [add_zero, add_zero]',
      '自反性策略 rfl',
      '分支：rw [add_succ, add_succ, hd, add_succ]',
    ],
  },
  'nng:addition-5': {
    title: '加法右交换律',
    story:
      '`add_comm b c` 是一个 `b + c = c + b` 的证明。但如果您的目标是 `a + b + c = a + c + b`，那么 `rw [add_comm b c]` 将不起作用！因为目标是 `(a + b) + c = (a + c) + b`，所以目标中*直接*没有 `b + c` 项。\n\n使用结合律和交换律来证明 `add_right_comm`。您不需要使用归纳法。`add_assoc` 移动括号，`add_comm` 移动变量。\n\n请记住，您可以通过将显式变量添加为定理的输入来进行更有针对性的重写。\n例如，`rw [add_comm b]` 只会重写形如 `b + ? = ? + b` 的形式，而 `rw [add_comm b c]` 只会重写形如 `b + c = c + b` 的形式。',
    hints: [],
    conclusion:
      '你现在已经掌握了击败游戏最终 BOSS 所需的所有策略。\n你可以进入乘法世界，开始征服 BOSS 的冒险之旅。\n\n或者，你可以离开常规路线，在蕴涵世界中学习一些新的策略。\n这些策略可以让你证明更多关于加法的事实，例如从 `x + a = x` 推导 `a = 0`。\n\n点击「← 返回世界地图」，做出你的选择吧。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_right_comm a b c` 是 `(a + b) + c = (a + c) + b` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['重写 rw [add_assoc]', '重写 rw [add_comm b, add_assoc]', '自反性策略 rfl'],
  },
  'nng:multiplication-1': {
    title: '乘一律',
    story:
      '查看引理区中的新“*”标签，包含 `mul_zero` 和 `mul_succ`。\n目前这些是我们唯一知道的关于乘法的事实。\n让我们再证明九个。\n\n让我们从一个热身开始：这个不需要归纳，\n因为我们知道 `1` 是一个后继数。',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_zero m` 是 `m * 0 = 0` 的证明。',
      },
      {
        doc: '`mul_succ a b` 是 `a * succ b = a * b + a` 的证明。',
      },
      {
        doc: '`mul_one m` 是 `m * 1 = m` 的证明。',
      },
    ],
    unlocksDefinitions: [
      {
        notation: '*',
        doc: '`Mul a b`，其符号表示为 `a * b`，是自然数的常规乘积。它是通过两条规则定义的：',
      },
    ],
    quickChips: ['引理 mul_zero', '引理 mul_succ'],
  },
  'nng:multiplication-2': {
    title: '零乘律',
    story:
      '我们的第一个挑战是`mul_comm x y : x * y = y * x`，\n我们想通过归纳法来证明这一点。在证明0的目标下我们需要 `mul_zero` （我们有）和 `zero_mul` （我们没有），所以让我们从这里开始。',
    hints: ['你应当从 `induction` 开始。'],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`zero_mul m` 是 `0 * m = 0` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction m with d hd',
      '分支：rw [mul_zero]',
      '自反性策略 rfl',
      '分支：rw [mul_succ]',
    ],
  },
  'nng:multiplication-3': {
    title: '后继乘法律',
    story:
      '同样，我们有 `mul_succ`，\n但我们需要 `succ_mul`（猜猜它是什么意思 —— 也许你已经掌握了 Lean 的命名范式）。\n\n加法世界中的最后一关会在这个关卡中帮助你。\n如果你忘记了它是什么，你可以通过点击房屋图标回到主界面，然后看一看。\n你不会因此失去任何进度。',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`succ_mul a b` 是 `succ a * b = a * b + b` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction b with d hd',
      '分支：rw [mul_zero]',
      '重写 rw [mul_zero]',
      '重写 rw [add_zero]',
    ],
  },
  'nng:multiplication-4': {
    title: '乘法交换律',
    story:
      '乘法世界的第一个小 Boss 是 `mul_comm x y : x * y = y * x`。\n\n当你证明了这个定理后，我们将有一些“多余”的证明\n例如 `zero_mul`，它现在可以轻松地从 `mul_zero` 中推导出来。\n但无论如何我们都会保留这些证明，因为\n拥有适合工作的工具会很方便。',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_comm` 是乘法可交换的证明。更确切地说，\n`mul_comm a b` 是 `a * b = b * a` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction b with d hd',
      '分支：rw [zero_mul]',
      '重写 rw [mul_zero]',
      '自反性策略 rfl',
    ],
  },
  'nng:multiplication-5': {
    title: '一乘律',
    story:
      '您可以至少通过三种方式证明 $1\\times m=m$。\n通过归纳法，或使用 `succ_mul`，或\n通过使用交换律。你认为哪个最快？',
    hints: [],
    conclusion: '这是我的解法：\n```\nrw [mul_comm, mul_one]\nrfl\n```',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`one_mul m` 是证明 `1 * m = m`。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['重写 rw [mul_comm, mul_one]', '自反性策略 rfl'],
  },
  'nng:multiplication-6': {
    title: '二倍展开',
    story: '这个关卡比你想象的更重要；在之后与一个大boss战斗时，它将帮助你。',
    hints: [],
    conclusion: '这是我的解法：\n```\nrw [two_eq_succ_one, succ_mul, one_mul]\nrfl\n```',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`two_mul m` 是 `2 * m = m + m` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['重写 rw [two_eq_succ_one, succ_mul, one_mul]', '自反性策略 rfl'],
  },
  'nng:multiplication-7': {
    title: '乘法左分配律',
    story:
      '我们的下一个目标是“左右分配律”，意思是 $a(b+c)=ab+ac$ 和 $(b+c)a=ba+ca$。与其用这样稍显浮夸的名字，不如使用 Lean 中的证明名称，它们是描述性的。\n让我们从 `mul_add a b c` 开始，这是 `a * (b + c) = a * b + a * c` 的证明。注意左边包含一个乘法然后是一个加法。',
    hints: [
      '你可以对任何三个变量中的任何一个进行归纳。有些选择比其他选择更难以推进。你能仅用5次改写完成归纳步骤吗？',
      '对 `a` 的归纳最麻烦，然后是 `b`、\n而 `c` 是最简单的。',
    ],
    conclusion:
      '这是一个解决方案，不唯一：\n```\ninduction c with d hd\nrw [add_zero, mul_zero, add_zero]\nrfl\nrw [add_succ, mul_succ, hd, mul_succ, add_assoc]\nrfl\n```\n\n在 `a` 或 `b` 上进行数学归纳也可以，但需要多步骤。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '乘法对加法满足左分配律。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction c with d hd',
      '重写 rw [add_zero, mul_zero, add_zero]',
      '自反性策略 rfl',
      '重写 rw [add_succ, mul_succ, hd, mul_succ, add_assoc]',
    ],
  },
  'nng:multiplication-8': {
    title: '乘法右分配律',
    story:
      '用归纳法证明 `add_mul` 也很麻烦，但有个小窍门可以避免这个问题。\n可以避免这个问题。你能发现吗？',
    hints: [],
    conclusion: '这是我的证明：\n```\nrw [mul_comm, mul_add]\nrepeat rw [mul_comm c]\nrfl\n```',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_mul a b c` 是 $(a+b)c=ac+bc$ 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['重写 rw [mul_comm, mul_add]', '重复 repeat rw [mul_comm c]', '自反性策略 rfl'],
  },
  'nng:multiplication-9': {
    title: '乘法结合律',
    story: '我们现在有足够的工具去证明乘法服从结合律，\n乘法世界的boss关。祝你好运！',
    hints: [],
    conclusion:
      '一个路过的数学家指出，你已经证明了自然数是一个交换半环。\n\n如果你想开始通往最终Boss的旅程，那就前往幂世界。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_assoc a b c` 是 `(a * b) * c = a * (b * c)` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction c with d hd',
      '分支：rw [mul_zero, mul_zero, mul_zero]',
      '自反性策略 rfl',
      '分支：rw [mul_succ]',
    ],
  },
};
