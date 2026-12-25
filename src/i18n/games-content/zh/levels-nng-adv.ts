export const gamesZhLevelsNngAdv = {
  'nng:advmultiplication-1': {
    title: '乘法保持不等式（右）',
    story: '让我们用一个简单的问题来热热身，即使 `t = 0` 也可以。',
    hints: [],
    conclusion: '我的证明：\n```\ncases h with d hd\nuse d * t\nrw [hd, add_mul]\nrfl\n```',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_le_mul_right a b t` 是 `a ≤ b → a * t ≤ b * t` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '分类讨论 cases h with d hd',
      '取 use d * t',
      '重写 rw [hd, add_mul]',
      '自反性策略 rfl',
    ],
  },
  'nng:advmultiplication-2': {
    title: '左因子非零',
    story:
      '如果你已经完成了算法世界，那么你可以在这里使用 `contrapose` 策略。\n如果没有，那么我会指导你使用一种手动方法。',
    hints: [
      '我们想将这个问题简化为假设 `b = 0` 和目标 `a * b = 0`，这在逻辑上是等价的，但更容易证明。\n记住，`x ≠ 0` 是 `x = 0 → False` 的符号表示。如果需要下一步启发，请点击左侧「解锁下一条提示」。',
      '从 `intro hb` 开始。',
      '现在使用 `apply h`，你也许可以从这里开始证明。',
    ],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_left_ne_zero a b` 是`a * b ≠ 0 → b ≠ 0` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['引入 intro hb', '应用 apply h', '重写 rw [hb, mul_zero]', '自反性策略 rfl'],
  },
  'nng:advmultiplication-3': {
    title: '非零即为后继',
    story:
      '乘法通常会让数变大，但乘以零可能让数变小。因此许多关于不等式与乘法的引理\n都需要假设 `a ≠ 0`。下面这条关键引理让我们能够使用这个假设。\n为了帮助证明，我们可以使用 `tauto` 策略。它的名字是\n“tautology”（恒真式）的缩写。点击右侧的策略名可以查看它的作用。\n',
    hints: [
      '从用 `cases a with d` 开始，对 `a = 0` 和 `a = succ d` 进行类讨论。',
      '在“基础情形”中，我们有一个假设 `ha : 0 ≠ 0`，你可以从一个假命题中推导出任何东西。`tauto` 策略将证明这个目标。',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'tauto',
        doc: '## 概述',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`eq_succ_of_ne_zero a` 是 `a≠0 → ∃ n, a = succ n` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['恒真证明策略 tauto'],
  },
  'nng:advmultiplication-4': {
    title: '非零则至少为一',
    story: '先前的引理可以用来证明这个引理。',
    hints: [
      '通过`apply eq_succ_of_ne_zero at ha`来使用前面的引理。',
      '现在用 `cases ha with n hn` 分类讨论存在性定理。',
    ],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`one_le_of_ne_zero a` 是 `a≠0 → 1≤a` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '应用 apply eq_succ_of_ne_zero at ha',
      '分类讨论 cases ha with n hn',
      '取 use n',
      '重写 rw [hn, succ_eq_add_one, add_comm]',
    ],
  },
  'nng:advmultiplication-5': {
    title: '乘法不小于自身（右）',
    story:
      '在质数世界中，我们将证明 $2$ 是质数。为此，我们必须排除像 $2 ≠ 37 × 42$ 这样的情况。\n我们将通过证明 $2$ 的任何因数最多是 $2$ 来做到这一点，我们将使用这个引理来实现。\n我脑海中的证明会操作假设，直到它变成目标，几乎使用我们到目前为止在这个世界中已经证明的所有内容。',
    hints: [],
    conclusion:
      '我是这么想的：\n```\napply mul_left_ne_zero at h\napply one_le_of_ne_zero at h\napply mul_le_mul_right 1 b a at h\nrw [one_mul, mul_comm] at h\nexact h\n```',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_mul_right a b` 是 `a * b ≠ 0 → a ≤ a * b` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '应用 apply mul_left_ne_zero at h',
      '应用 apply one_le_of_ne_zero at h',
      '应用 apply mul_le_mul_right 1 b a at h',
      '重写 rw [one_mul, mul_comm] at h',
    ],
  },
  'nng:advmultiplication-6': {
    title: '乘积为一（右）',
    story:
      '在这个关卡，我们证明了 `x * y = 1 → x = 1`，这是高级加法世界中 `x + y = 0 → x = 0` 的乘法类比。策略是证明 `x ≤ 1`，然后使用来自 `≤` 世界的引理 `le_one`。\n\n我们将使用一个新的非常有用的策略叫做 `have` 来证明它。',
    hints: [
      '我们想使用 `le_mul_right`，但我们需要一个我们还没有的假设 `x * y ≠ 0`。\n现在执行 `have h2 : x * y ≠ 0`（你可以用 `\\ne` 输入 `≠`）。\n你将被要求证明它，然后你将有一个新的假设，你可以应用 `le_mul_right` 到这个假设上。',
      '现在，您可以`apply le_mul_right at h2`。',
      '现在用 `rw [h] at h2`，就可以 `apply le_one at h2`。',
      '现在使用 `cases h2 with h0 h1` a，并分类讨论这两种情况。',
      '`tauto` 足以证明这一目标。',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'have',
        doc: '# 小结',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`mul_right_eq_one a b`证明了`a * b = 1 → a = 1`。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['辅助命题 have'],
  },
  'nng:advmultiplication-7': {
    title: '乘积非零',
    story:
      '这个关卡要证明如果 `a ≠ 0` 且 `b ≠ 0`，那么 `a * b ≠ 0`。\n一种策略是将 `a` 和 `b` 都写成某物的 `succ`（后继），推断出 `a * b` 也是某物的 `succ`，然后应用 `zero_ne_succ`。',
    hints: ['以`在 ha 处应用 eq_succ_of_ne_zero` 和`......在 hb` 开头'],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_ne_zero a b` 是如果 `a ≠ 0` 且 `b ≠ 0`，那么 `a * b ≠ 0`证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '应用 apply eq_succ_of_ne_zero at ha',
      '应用 apply eq_succ_of_ne_zero at hb',
      '分类讨论 cases ha with c hc',
      '分类讨论 cases hb with d hd',
    ],
  },
  'nng:advmultiplication-8': {
    title: '乘积为零',
    story:
      '这个关卡要证明如果 `a * b = 0` 那么 `a = 0` 或者 `b = 0`。这在逻辑上等同上一个关卡，所以有一个非常简短的证明。',
    hints: [
      '从 `have h2 := mul_ne_zero a b` 开始。',
      '现在，目标可以通过纯粹的逻辑从 `h2` 推导出来，所以使用 `tauto` 策略。',
    ],
    conclusion:
      '下面是简短的证明：\n```\nhave h2 := mul_ne_zero a b\ntauto\n```\n这之所以可行，是因为有了 `mul_ne_zero a b`，\n论证就化归为纯逻辑。\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_eq_zero a b` 证明如果 `a * b = 0` 则 `a = 0` 或 `b = 0`。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '辅助命题 have h2 := mul_ne_zero a b',
      '分情况 by_cases ha : a = 0',
      '分支：exact Or.inl ha',
      '分支：right',
    ],
  },
  'nng:advmultiplication-9': {
    title: '乘法左消去律',
    story:
      '在这个关卡中，我们证明了如果 `a * b = a * c` 且 `a ≠ 0` 那么 `b = c`。这是有些难的，因为几个原因。其中之一是我们需要引入一个新的想法：我们需要更好地理解数学归纳法的概念。\n\n从 `induction b with d hd` 开始太天真了，因为在归纳步骤中，假设是 `a * d = a * c → d = c`，但我们所知的是 `a * succ d = a * c`，所以归纳假设不适用！\n\n现在假设 `a ≠ 0` 是固定的。我们想要通过对 `b` 进行归纳来证明“对于所有的 `c`，如果 `a * b = a * c` 那么 `b = c`。这*可以*通过归纳来证明，因为我们现在有了改变 `c` 的灵活性。”',
    hints: [
      '开始证明的方法是 `induction b with d hd generalizing c`。',
      '使用 `mul_eq_zero` 并记住，如果存在假设 `a = 0` 和 `a ≠ 0`，那么 `tauto` 将解决一个目标。',
      '归纳假设 `hd` 是“对于所有自然数 `c`，`a * d = a * c → d = c`”的证明。你可以在任何形式为 `a * d = a * ?` 的假设上应用（`apply`）它。',
      '用 `c cases c with e` 分成 `c = 0` 和 `c = succ e` 两种情况讨论。',
    ],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_left_cancel a b c` 证明了如果 `a ≠ 0` 且 `a * b = a * c` 则 `b = c` 。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '归纳 induction b with d hd generalizing c',
      '分支：rw [mul_zero] at h',
      '对称 symm at h',
      '辅助命题 have h1 := mul_eq_zero a c h',
    ],
  },
  'nng:advmultiplication-10': {
    title: '乘后等于自身（右）',
    story: '在这个世界的最后一个关卡证明的引理将在可除性世界中很有帮助。',
    hints: [
      '使用 `nth_rewrite 2 [← mul_one a] at h` 将问题简化为之前的引理。',
      '现在您可以 `apply mul_left_cancel at h` 。',
    ],
    conclusion:
      '这里有个两行的证明\n\n```\nnth_rewrite 2 [← mul_one a] at h\nexact mul_left_cancel a b 1 ha h\n```\n\n现在我们拥有了建立自然数可除性基本理论所需的所有工具。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_right_eq_self a b` 是命题如果 `a ≠ 0` 且 `a * b = a` 那么 `b = 1` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['应用 apply mul_left_cancel a b 1 ha', '重写 rw [mul_one]', '精确 exact h'],
  },
  'nng:algorithm-1': {
    title: '加法左交换律',
    story:
      '我们首先提醒您一点，手动使用交换律和结合律来重新排列变量是非常繁琐的。\n`add_left_comm` 是我们将要解释的第一个算法中的关键组件，但我们需要手动证明它。\n\n请记住，您可以使用 `rw [add_comm b c]` 之类的命令进行精确的交换律重写。并记住 `a + b + c` 表示 `(a + b) + c`。',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_left_comm a b c` 是 `a + (b + c) = b + (a + c)` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      '重写 rw [← add_assoc]',
      '重写 rw [add_comm a b]',
      '重写 rw [add_assoc]',
      '自反性策略 rfl',
    ],
  },
  'nng:algorithm-2': {
    title: '让生活更轻松',
    story:
      '在一些后续的世界中，我们将看到一些更棘手的关卡，比如 `(a + a + 1) + (b + b + 1) = (a + b + 1) + (a + b + 1)`。需要移动括号，还需要交换变量。\n\n在这个关卡中，`(a + b) + (c + d) = ((a + c) + d) + b`，让我们忘掉括号，只考虑变量的顺序。\n要将 `a+b+c+d` 转换成 `a+c+d+b`，我们需要交换 `b` 和 `c`，然后交换 `b` 和 `d`。但是使用 `add_left_comm` 比你想象的要简单。',
    hints: [
      '从 `repeat rw [add_assoc]` 开始，将所有的括号推到右边。',
      '现在使用 `rw [add_left_comm b c]` 将左侧的 `b` 和 `c` 交换。',
      '最后用一次针对性的 `add_comm` 交换 `b` 与 `d`。',
      '最后用 `rw [add_comm b d]` 完成交换。',
    ],
    conclusion: '所以这就是算法：现在让我们使用机器来自动执行它。',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      '重复 repeat rw [add_assoc]',
      '重写 rw [add_left_comm b c]',
      '重写 rw [add_comm b d]',
      '自反性策略 rfl',
    ],
  },
  'nng:algorithm-3': {
    title: '让生活变得简单',
    story:
      'Lean 的简化器 `simp` 是加强版的 `rw` 。它将用每个用户提供给它的引理\n以及所有标记为 `simp` 的引理重写目标。\n\n这个关卡不是能轻松手动解决的关卡。\n使用简化器来为解决这个问题。',
    hints: ['用 `simp [add_assoc, add_left_comm, add_comm]` 在一行中证明这一关'],
    conclusion: '现在让我们制定自己的策略来做到这一点。',
    unlocksTactics: [
      {
        name: 'simp',
        doc: '## 概述',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['化简策略 simp'],
  },
  'nng:algorithm-4': {
    title: '最简单的方法',
    story:
      '你可以在 Lean 中创建自己的策略。\n这里的代码\n```\nmacro "simp_add" : tactic => `(tactic|(\n  simp [add_assoc, add_left_comm, add_comm]))\n```\n被用来创建一个新的策略 `simp_add`，它会执行\n`simp [add_assoc, add_left_comm, add_comm]`。\n尝试运行 `simp_add` 来解决这个关卡！',
    hints: [],
    conclusion: '现在让我们转向更有效的\n涉及数字问题的方法，例如证明 `20 + 20 = 40`。',
    unlocksTactics: [
      {
        name: 'simp_add',
        doc: '## 概述',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['加法化简策略 simp_add'],
  },
  'nng:algorithm-5': {
    title: '前驱函数',
    story:
      '我们现在开始研究一个更高效进行加法计算的算法。回想一下，我们通过递归定义了加法，说明了它对 `0` 和后继者的作用。Lean 的一个公理是递归是从像自然数这样的类型定义函数的有效方式。\n\n让我们定义一个从自然数到自然数的新函数 `pred`，它试图从输入中减去 1。定义如下：\n\n```\npred 0 := 37\npred (succ n) := n\n```\n\n我们不能从 0 中减去 1，所以我们只是返回一个无用的值。除了这个定义之外，我们还创建了一个新的引理 `pred_succ`，它说 `pred (succ n) = n`。让我们使用这个引理来证明 `succ_inj`，这是皮亚诺假设为公理的定理，我们在没有证明它的情况下已经广泛使用了。',
    hints: ['从 `rw [← pred_succ a]` 开始，然后再继续。'],
    conclusion:
      '好的！您已经证明了 `succ_inj`！\n现在让我们证明皮亚诺的另一个公理，后继数不可能是 $0$。',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pred_succ n` 是 `pred (succ n) = n` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['引理 pred_succ'],
  },
  'nng:algorithm-6': {
    title: '零判定',
    story:
      '我们这样定义一个函数 `is_zero` ：\n\n```\nis_zero 0 := True\nis_zero (succ n) := False\n```\n\n我们还创建两个引理 `is_zero_zero` 和 `is_zero_succ n`，表示 `is_zero 0 = True`\n和 `is_zero (succ n) = False`。让我们使用这些引理来证明 `succ_ne_zero`，Peano 的\n最后的公理。实际上，我们之前一直在使用 `zero_ne_succ`，但是有一个逆向的版本会很方便。\n它可以用同样的方式证明。注意：你可以\n通过使用 `zero_ne_succ` 在这里作弊，但这个世界的重点是展示\n你如何 *证明* 这样的结果。\n\n如果你能把你的目标变成`True`，那么`trivial` 策略（tactic）就能解决它。',
    hints: [
      '从 `intro h` 开始（记住 `X ≠ Y` 只是 `X = Y → False` 的符号表示）。',
      '我们将要把那个 `False` 变成 `True`。首先通过执行 `rw [← is_zero_succ a]` 把它变成 `is_zero (succ a)`。',
      '看看你是否可以从这里开始。查看右侧可用的新引理和策略。',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'trivial',
        doc: '## 概述',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`is_zero_zero` 是 `is_zero 0 = True` 的证明。',
      },
      {
        doc: '`is_zero_succ a` 是 `is_zero (succ a) = False` 的证明。',
      },
      {
        doc: '`succ_ne_zero a` 是 `succ a ≠ 0` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['平凡证明策略 trivial', '引理 is_zero_zero', '引理 is_zero_succ'],
  },
  'nng:algorithm-7': {
    title: '用于证明等价的算法',
    story:
      '我们开始开发一个算法，给定两个自然数 `a` 和 `b`，返回对“`a = b`？”的回答。\n\n这是算法。首先注意到 `a` 和 `b` 是数字，因此要么是 `0` 要么是后继者。\n\n* 如果 `a` 和 `b` 都是 `0`，返回“是”。\n* 如果一个是 `0` 而另一个是 `succ n`，返回“否”。\n* 如果 `a = succ m` 且 `b = succ n`，那么返回对“`m = n`？”的答案。\n\n现在我们的任务是*证明*这个算法总能给出正确的答案。证明 `0 = 0` 是 `rfl`。证明 `0 ≠ succ n` 的是 `zero_ne_succ n`，证明 `succ m ≠ 0` 的是 `succ_ne_zero m`。如果有假设 `h : m = n`，那么证明 `succ m = succ n` 可以使用 `rw [h]` 然后 `rfl`。这一关是证明我们要做的剩余工作之一：如果 `a ≠ b`，那么 `succ a ≠ succ b`。',
    hints: [
      '从 `contrapose h` 开始，将目标转变为其逆否命题，即假设为 `succ m = succ m`，目标为 `m = n`。',
      '你能处理接下来的证明吗？（注意：如果你再次尝试 `contrapose h`，它会把你带回到开始的地方！）',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'contrapose',
        doc: '## 概述',
      },
      {
        name: 'contrapose',
        doc: '## 概述',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`succ_ne_succ m n` 是 `m ≠ n → succ m ≠ succ n` 的证明。',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['引入 intro hsucc', '应用 apply h', '精确 exact succ_inj hsucc'],
  },
  'nng:algorithm-8': {
    title: '判定策略',
    story:
      '实现自然数等式的算法，以及证明它是正确的，看起来像这样：\n\n```\ninstance instDecidableEq : DecidableEq ℕ\n| 0, 0 => isTrue <| by\n  show 0 = 0\n  rfl\n| succ m, 0 => isFalse <| by\n  show succ m ≠ 0\n  exact succ_ne_zero m\n| 0, succ n => isFalse <| by\n  show 0 ≠ succ n\n  exact zero_ne_succ n\n| succ m, succ n =>\n  match instDecidableEq m n with\n  | isTrue (h : m = n) => isTrue <| by\n    show succ m = succ n\n    rw [h]\n    rfl\n  | isFalse (h : m ≠ n) => isFalse <| by\n    show succ m ≠ succ n\n    exact succ_ne_succ m n h\n```\n\n这段 Lean 代码是一个用于判断两个自然数之间等式的正式验证算法。\n我已经在游戏幕后输入了它。因为这个算法已经正式验证为正确，我们可以在 Lean 证明中使用它。\n你可以用 `decide` 策略运行这个算法。',
    hints: [],
    conclusion: '你可以从左侧「解锁下一条提示」或右侧「本关新解锁」中进一步了解 `decide` 策略。',
    unlocksTactics: [
      {
        name: 'decide',
        doc: '## 概述',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['判定策略 decide'],
  },
  'nng:algorithm-9': {
    title: '还是`decide`',
    story: '我们前面给出的 `2 + 2 ≠ 5` 证明并不令人满意，现在给出一个更好的证明。',
    hints: [],
    conclusion: '恭喜！您已经完成了《算法世界》。这些算法\n将对您在奇偶世界中有所帮助。',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['判定策略 decide'],
  },
};
