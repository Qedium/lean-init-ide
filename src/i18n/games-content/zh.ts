/** 游戏与图鉴文案（zh），按需懒加载。 */
export const gamesZhContent = {
  worlds: {
    'nng:tutorial': {
      title: '教程世界',
      subtitle:
        '欢迎进入教程世界！在这里，我们将掌握证明定理的初步技能。这个世界中的终极挑战是证明 `2 + 2 = 4` 这一定理。',
      summary:
        '欢迎进入教程世界！在这里，我们将掌握证明定理的初步技能。这个世界中的终极挑战是证明 `2 + 2 = 4` 这一定理。\n\n解决这些谜题并证明定理的过程中，你将使用一种名为*策略*的强大工具。证明定理的关键在于准确地应用这些策略。\n\n现在，让我们开始学习一些基本策略吧。请点击下面的“开始”按钮，开启你的证明之旅。',
    },
    'nng:addition': {
      title: '加法世界',
      subtitle:
        '欢迎来到加法世界！在这个世界中，我们将学习 `induction`（归纳）策略。这将使我们能够击败这个世界的Boss级别，即 `x + y = y + x`。',
      summary:
        '欢迎来到加法世界！在这个世界中，我们将学习 `induction`（归纳）策略。这将使我们能够击败这个世界的Boss级别，即 `x + y = y + x`。\n\n策略 `rw`（重写）、`rfl`（反射）和 `induction`（归纳）是你在加法世界、乘法世界和幂世界中击败所有关卡所需要策略。幂世界包含了游戏的最终Boss。\n\n这个游戏中还有更多的策略，但只有当你想进一步探索游戏时（例如如果你决定完成游戏的100%）才需要了解它们。',
    },
    'nng:multiplication': {
      title: '乘法世界',
      subtitle:
        '我们应该如何定义 `37 * x`？就像加法一样，我们需要在 $x=0$ 和 $x$ 是后继数时给出定义。',
      summary:
        '我们应该如何定义 `37 * x`？就像加法一样，我们需要在 $x=0$ 和 $x$ 是后继数时给出定义。\n\n0的情况很简单：我们定义 `37 * 0` 为 `0`。现在假设我们知道 `37 * d`。`37 * succ d` 应该是什么呢？嗯，那是 $d+1$ 个 $37$，它应该是 `37 * d + 37`。\n\n以下是 Lean 中的定义。\n\n  * `mul_zero a : a * 0 = 0`\n  * `mul_succ a d : a * succ d = a * d + a`\n\n在这个世界中，我们不仅要证明关于乘法的事实，如 `a * b = b * a`，我们还必须证明乘法与加法相互作用的事实，如 `a * (b + c) = a * b + a * c`。\n让我们开始吧。',
    },
    'nng:power': {
      title: '幂世界',
      subtitle:
        '这个世界引入了幂运算。如果你想定义 `37 ^ n`，那么像往常一样，你需要知道 `37 ^ 0` 是什么，以及在仅知 `37 ^ d` 的情况下，`37 ^ (succ d)` 是什么。',
      summary:
        '这个世界引入了幂运算。如果你想定义 `37 ^ n`，那么像往常一样，你需要知道 `37 ^ 0` 是什么，以及在仅知 `37 ^ d` 的情况下，`37 ^ (succ d)` 是什么。\n\n你可能已经猜到了这些一般定理的名称：\n\n  * `pow_zero (a : ℕ) : a ^ 0 = 1`\n  * `pow_succ (a b : ℕ) : a ^ succ b = a ^ b * a`\n\n仅用这些定理，你能通过最后的boss关卡吗？\n\n这个世界中的关卡由帝国理工学院的 UROP 学生 Sian Carey 在 2019 年夏天设计，她的项目得到了 Mary Lister McCammon 奖学金的资助。感谢 Sian，也感谢帝国理工学院对她的资助。',
    },
    'nng:implication': {
      title: '蕴含世界',
      subtitle: '我们已经证明了 $2+2=4$；在“蕴含世界”中，我们将学习如何证明 $2+2\\neq 5$。',
      summary:
        '我们已经证明了 $2+2=4$；在“蕴含世界”中，我们将学习如何证明 $2+2\\neq 5$。\n\n在加法世界中，我们证明了像 $x + y = y + x$ 这样的*等式*。在这第二个教程世界中，我们将学习一些新的策略，使我们能够证明像 $x+1=4 \\implies x=3$ 这样的*蕴含*。\n\n我们还将学习关于自然数的两个新的基本事实，这些是皮亚诺作为公理引入的。\n\n点击“开始”继续。',
    },
    'nng:advaddition': {
      title: '高级加法世界',
      subtitle:
        '在高级加法世界中，我们将证明一些基本的加法事实，如 $x+y=x\\implies y=0$。在这个世界中证明的定理将被用来在 `≤` 世界中构建不等式理论。',
      summary:
        '在高级加法世界中，我们将证明一些基本的加法事实，如 $x+y=x\\implies y=0$。在这个世界中证明的定理将被用来在 `≤` 世界中构建不等式理论。\n\n点击“开始”继续。',
    },
    'nng:le': {
      title: '≤ 世界',
      subtitle:
        '在这个世界中，我们定义 `a ≤ b` 并证明关于它的一些事实，例如“如果 `a ≤ b` 且 `b ≤ c` 那么 `a ≤ c`。”',
      summary:
        '在这个世界中，我们定义 `a ≤ b` 并证明关于它的一些事实，例如“如果 `a ≤ b` 且 `b ≤ c` 那么 `a ≤ c`。”\n\n`a ≤ b` 的定义是“存在一个数字 `c` 使得 `b = a + c`。”所以我们将不得不学习一种策略来证明“存在”定理，以及另一种策略来使用“存在”假设。\n\n点击“开始”继续。',
    },
    'nng:advmultiplication': {
      title: '高级乘法世界',
      subtitle:
        '高级 *加法* 世界证明了涉及加法的各种引理，例如 `x + y = 0 → x = 0` 和 `x + y = x → y = 0`。这些引理被用来证明 ≤ 世界中关于 ≤ 的基本事实。',
      summary:
        '高级 *加法* 世界证明了涉及加法的各种引理，例如 `x + y = 0 → x = 0` 和 `x + y = x → y = 0`。这些引理被用来证明 ≤ 世界中关于 ≤ 的基本事实。\n\n在高级乘法世界中，我们证明了关于乘法的类似事实，例如 `x * y = 1 → x = 1`，以及 `x * y = x → y = 1`（在后一个结果中假设 `x ≠ 0`）。这将为我们进入可除性世界做准备。\n\n乘法世界比加法世界更为复杂。同样，高级乘法世界比高级加法世界更为复杂。其中一个原因是某些中间结果只在额外假设下为真，即变量之一非零。这导致了一些意想不到的转折。',
    },
    'nng:algorithm': {
      title: '算法世界',
      subtitle:
        '像 $2+2=4$ 和 $a+b+c+d+e=e+d+c+b+a$ 这样的证明如果手工完成会非常繁琐。在算法世界中，我们将学习如何让计算机帮我们完成它们。',
      summary:
        '像 $2+2=4$ 和 $a+b+c+d+e=e+d+c+b+a$ 这样的证明如果手工完成会非常繁琐。在算法世界中，我们将学习如何让计算机帮我们完成它们。\n\n点击“开始”继续。',
    },
    'set-theory:stg-basics': {
      title: '集合与包含',
      subtitle: '从空集、全集与包含关系开始。',
      summary:
        '把集合看成类型上的谓词：`MySet α` 就是 `α → Prop`。这一世界练习最基础的空集、全集与包含关系，为后面的集合运算打好基础。',
    },
    'set-theory:stg-operations': {
      title: '并、交与补',
      subtitle: '学习集合运算的引入与交换律。',
      summary:
        '并集对应析取，交集对应合取。用 `Or.inl`、`Or.inr` 与构造子证明成员关系，再用函数外延与命题外延证明集合相等。',
    },
    'set-theory:stg-demorgan': {
      title: '德摩根律与差集',
      subtitle: '补集、差集与经典逻辑的分支。',
      summary:
        '德摩根律把补集与并交互相转换；差集则记录“属于前者但不属于后者”的元素。必要时用 `Classical.em` 对成员关系分类讨论。',
    },
    'set-theory:stg-powerset': {
      title: '幂集与单调性',
      subtitle: '把子集本身当作元素。',
      summary:
        '幂集 `powerset s` 收集 `s` 的所有子集；成员关系恰好就是包含关系。最后一世界练习幂集的单调性与交运算。',
    },
    'logic:logic-natural': {
      title: '自然演绎入门',
      subtitle: '合取、析取与蕴含的引入和消去。',
      summary:
        '这一世界只用命题逻辑最基本的规则：怎样引入与消去 `∧`、`∨`、`→`。每一步都对应构造子或模式匹配。',
    },
    'logic:logic-negation': {
      title: '否定与反证',
      subtitle: '从矛盾出发，或借助排中律。',
      summary:
        '否定 `¬ p` 就是 `p → False`。这一世界练习逆否、双重否定、矛盾消去与经典反证法，并引入排中律。',
    },
    'logic:logic-quantifiers': {
      title: '全称与存在',
      subtitle: '在 `∀` 与 `∃` 之间安全地搬运证明。',
      summary:
        '全称量词对应“任意给定一个元素”，存在量词对应“提供一个见证”。这一世界练习量词的引入、消去与嵌套转换。',
    },
  },
  levels: {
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
      hints: [
        '在这里，我们想要分别处理 `b = 0` 和 `b ≠ 0` 的情况，\n所以从 `cases b with d` 开始。',
      ],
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
    'set-theory:stg-empty-subset': {
      title: '空集是任何集合的子集',
      story:
        '`MySet.empty` 是恒为假的谓词。要证明它包含于任意集合 `s`，只需说明空集中的元素不可能存在。',
      hints: [
        '先用 `intro x hx` 引入任意元素与空集成员假设。',
        '`MySet.empty x` 的定义就是 `False`，因此可以用 `exact False.elim hx` 结束。',
      ],
      conclusion: '空集是最小的集合。记住：成员假设本身就是 `False`，可以直接消去。',
    },
    'set-theory:stg-subset-refl': {
      title: '包含关系具有自反性',
      story:
        '`MySet.subset s t` 的定义是逐元素蕴含。对 `s ⊆ s` 来说，同一个成员证明既可以是前提也可以是结论。',
      hints: ['先 `intro x hx` 展开包含关系。', '查看目标与假设，直接 `exact hx` 即可。'],
      conclusion: '包含关系是一个预序：自反且传递。下一关证明传递性。',
    },
    'set-theory:stg-subset-trans': {
      title: '包含关系具有传递性',
      story: '已知 `s ⊆ t` 与 `t ⊆ u`，要证明 `s ⊆ u`。把一个 `s` 的元素先送进 `t`，再送进 `u`。',
      hints: [
        '引入 `x` 与 `hx : s x`，目标变成 `u x`。',
        '先得到 `h1 x hx : t x`，再把它交给 `h2 x`。',
      ],
      conclusion: '自反加传递，说明包含关系可以像不等式一样链式使用。',
    },
    'set-theory:stg-mem-univ': {
      title: '全集包含一切元素',
      story: '`MySet.univ` 是恒为真的谓词。对任意元素 `x`，目标在定义展开后就是 `True`。',
      hints: [
        '不需要引入假设，直接观察目标。',
        '`MySet.univ x` 定义上就是 `True`，用 `trivial` 收尾。',
      ],
      conclusion: '全集是所有元素的容器。',
    },
    'set-theory:stg-empty-no-mem': {
      title: '空集不含任何元素',
      story: '这是空集的基本性质：假设 `x` 属于空集，就会直接得到矛盾。',
      hints: ['用 `intro h` 引入成员假设。', '假设 `h` 的类型正是 `False`，直接 `exact h`。'],
      conclusion: '空集与成员关系互相排斥。下一关把它升级为“包含于全集”。',
    },
    'set-theory:stg-subset-univ': {
      title: '任何集合都包含于全集',
      story: '把包含关系展开后，目标是恒真的 `MySet.univ x`。',
      hints: ['`intro x hx` 展开包含关系。', '目标化简为 `True`，用 `trivial`。'],
      conclusion: '空集最小、全集最大。基础世界完成，进入并交补运算。',
    },
    'set-theory:stg-mem-union-left': {
      title: '并集的左引入',
      story: '并集是析取。若 `x` 属于 `s`，那么它当然属于 `s ∪ t`，用 `Or.inl` 标记来自左侧。',
      hints: ['目标展开后是 `s x ∨ t x`。', '左侧成立，用 `exact Or.inl h`。'],
      conclusion: '并集的两条引入规则分别对应左右两个析取项。',
    },
    'set-theory:stg-mem-union-right': {
      title: '并集的右引入',
      story: '若 `x` 属于 `t`，那么它属于 `s ∪ t`，这次用 `Or.inr`。',
      hints: ['目标展开后仍是析取。', '右侧成立，用 `exact Or.inr h`。'],
      conclusion: '左右引入合起来，就能从任一分支构造并集成员。',
    },
    'set-theory:stg-mem-inter': {
      title: '交集的引入',
      story: '交集是合取。要证明 `x ∈ s ∩ t`，需要同时给出 `s x` 与 `t x` 两个证明。',
      hints: ['目标展开后是 `s x ∧ t x`。', '用匿名构造子 `⟨h1, h2⟩`。'],
      conclusion: '交集成员必须同时满足两个条件。',
    },
    'set-theory:stg-union-comm': {
      title: '并集交换律',
      story: '集合相等要靠函数外延与命题外延：先对每个元素证明双向蕴含，再升级为函数相等。',
      hints: [
        '先 `apply funext`，再 `intro x`，最后 `apply propext`。',
        '两个方向都对析取假设做 `cases`，并交换 `Or.inl` 与 `Or.inr`。',
      ],
      conclusion: '并集不关心左右顺序。',
    },
    'set-theory:stg-inter-comm': {
      title: '交集交换律',
      story: '交集交换律同样逐元素证明；这次只需交换合取的两个分量。',
      hints: ['外延展开步骤与并集交换律相同。', '两个方向都用 `exact ⟨h.2, h.1⟩`。'],
      conclusion: '交集同样不关心左右顺序。',
    },
    'set-theory:stg-union-idem': {
      title: '并集幂等律',
      story: '`s ∪ s = s`。正向要合并两个相同的分支，逆向只要选择左侧。',
      hints: [
        '沿用外延 + 命题外延的双向模板。',
        '正向对 `h : s x ∨ s x` 做 `cases`；逆向用 `Or.inl h`。',
      ],
      conclusion: '重复并置不会改变集合。运算世界完成，进入德摩根律。',
    },
    'set-theory:stg-compl-union': {
      title: '并集的补等于补集的交',
      story: '这是第一条德摩根律：`¬(s ∪ t)` 与 `¬s ∧ ¬t` 逐元素等价。',
      hints: [
        '先展开为逐元素双向蕴含。',
        '正向从 `h` 分别喂入 `Or.inl` 与 `Or.inr`；逆向对析取假设做 `cases`。',
      ],
      conclusion: '补集把并集翻成交集。',
    },
    'set-theory:stg-compl-inter': {
      title: '交集的补等于补集的并',
      story:
        '第二条德摩根律。正向需要知道至少有一边不成立，因此用 `Classical.em` 对 `s x` 分类讨论。',
      hints: [
        '先完成外延与 `propext` 展开。',
        '正向 `cases Classical.em (s x)`；若 `s x` 成立，则 `t x` 必须不成立。',
      ],
      conclusion: '两条德摩根律合起来，补集与并交可以自由对偶。',
    },
    'set-theory:stg-compl-compl': {
      title: '补集的对合律',
      story: '`¬¬s = s`。从 `¬¬s x` 回到 `s x` 需要经典反证法。',
      hints: [
        '外延展开后，正向目标是 `s x`。',
        '用 `Classical.byContradiction h` 把双重否定转成肯定。',
      ],
      conclusion: '补两次回到原集合。',
    },
    'set-theory:stg-sdiff-subset': {
      title: '差集包含于原集合',
      story: '差集的成员是一个合取：属于 `s` 且不属于 `t`。取它的第一个分量即可。',
      hints: ['`intro x hx` 展开包含关系。', '`hx.1` 正是 `s x`。'],
      conclusion: '差集永远不会超出第一个集合。',
    },
    'set-theory:stg-sdiff-disjoint': {
      title: '差集与原集合的交为空',
      story: '`(s \\ t) ∩ t = ∅`。正向同时拿到“属于 `t`”与“不属于 `t`”，直接矛盾。',
      hints: [
        '外延展开后，正向目标是 `False`。',
        '`h.1.2` 是 `¬ t x`，`h.2` 是 `t x`，把后者喂给前者。',
      ],
      conclusion: '差集把第二个集合从第一个集合中彻底剔除。',
    },
    'set-theory:stg-union-sdiff': {
      title: '差集与交集覆盖原集合',
      story:
        '`(s \\ t) ∪ (s ∩ t) = s`。每个 `s` 的元素要么在 `t` 中，要么不在；用 `Classical.em` 分类。',
      hints: [
        '外延展开后，逆向需要构造并集的一个分支。',
        '对 `t x` 做 `cases Classical.em`：成立走交集，不成立走差集。',
      ],
      conclusion: '差集与交集是原集合的一个二分。',
    },
    'set-theory:stg-mem-powerset': {
      title: '幂集成员就是子集',
      story: '`powerset s` 被定义为“是 `s` 的子集”的谓词，因此成员关系与包含关系定义上相等。',
      hints: ['两侧在定义展开后是同一个命题。', '直接用 `exact Iff.rfl`。'],
      conclusion: '幂集的元素本身就是原集合的子集。',
    },
    'set-theory:stg-powerset-mono': {
      title: '幂集的单调性',
      story: '若 `s ⊆ t`，且 `u` 是 `s` 的子集，那么 `u` 也是 `t` 的子集。把包含关系链起来即可。',
      hints: [
        '把 `h2` 看作 `MySet.subset u s`。',
        '`intro x hx` 后，先 `h2 x hx : s x`，再 `h1 x`。',
      ],
      conclusion: '更大的集合拥有更多子集。',
    },
    'set-theory:stg-powerset-univ': {
      title: '任何集合都是全集的子集',
      story: '`powerset univ s` 展开后就是 `s ⊆ univ`，上一世界已经证明过。',
      hints: ['目标展开后是包含关系。', '沿用 `intro x hx` 加 `trivial`。'],
      conclusion: '全集是幂集中最大的元素。',
    },
    'set-theory:stg-powerset-self': {
      title: '集合属于自身的幂集',
      story: '`powerset s s` 展开为 `s ⊆ s`，正是包含关系的自反性。',
      hints: ['展开目标，回到 `s ⊆ s`。', '`intro x hx` 后 `exact hx`。'],
      conclusion: '每个集合都是自己的子集，也是自己幂集的成员。',
    },
    'set-theory:stg-powerset-empty': {
      title: '空集属于任何幂集',
      story: '`powerset s empty` 展开为 `empty ⊆ s`，回到第一关的结论。',
      hints: ['展开目标，目标是空集包含于 `s`。', '`intro x hx` 后 `exact False.elim hx`。'],
      conclusion: '空集是每个幂集的最小成员。',
    },
    'set-theory:stg-powerset-inter': {
      title: '交集的幂集成员',
      story: '若 `u` 同时是 `s` 与 `t` 的子集，那么 `u` 也是 `s ∩ t` 的子集。要给出两个成员证明。',
      hints: [
        '把两个假设分别看作 `u ⊆ s` 与 `u ⊆ t`。',
        '`intro x hx` 后用 `⟨h1 x hx, h2 x hx⟩`。',
      ],
      conclusion: '集合论游戏完成！你已经用纯 Init 走完了集合运算、德摩根律与幂集。',
    },
    'logic:logic-and-comm': {
      title: '合取交换律',
      story: '已知 `p ∧ q`，要构造 `q ∧ p`。合取的假设可以分别取出左右两个分量。',
      hints: ['用 `intro h` 引入合取假设。', '用 `⟨h.2, h.1⟩` 交换两个分量。'],
      conclusion: '合取不关心书写顺序。',
    },
    'logic:logic-and-assoc': {
      title: '合取结合律',
      story: '`(p ∧ q) ∧ r` 与 `p ∧ (q ∧ r)` 携带同样的信息，只是括号位置不同。',
      hints: ['`h.1` 本身又是 `p ∧ q`。', '继续用 `.1` 与 `.2` 取到 `p`、`q`、`r`。'],
      conclusion: '合取可以按任意方式重新结合。',
    },
    'logic:logic-or-comm': {
      title: '析取交换律',
      story: '析取假设必须分类讨论：来自左边就送到右边，来自右边就送到左边。',
      hints: ['对 `h` 做 `cases`，得到两个分支。', '左分支用 `Or.inr`，右分支用 `Or.inl`。'],
      conclusion: '析取同样不关心左右顺序。',
    },
    'logic:logic-imp-apply': {
      title: '蕴含消去',
      story: '若手里有 `p → q` 与 `p`，那么直接应用函数即可得到 `q`。',
      hints: ['蕴含在 Lean 中就是函数类型。', '把 `hp` 作为参数传给 `h`。'],
      conclusion: '这就是逻辑中的肯定前件式。',
    },
    'logic:logic-imp-trans': {
      title: '蕴含传递',
      story: '由 `p → q` 与 `q → r` 得到 `p → r`：先引入 `p`，再依次应用两个蕴含。',
      hints: ['目标本身是函数，先 `intro hp`。', '组合 `h1 (h2 hp)`。'],
      conclusion: '蕴含可以像函数一样复合。',
    },
    'logic:logic-curry': {
      title: '柯里化',
      story: '`p ∧ q → r` 与 `p → q → r` 等价：把一对证据拆成两步给出。',
      hints: ['依次 `intro h hp hq`。', '把 `⟨hp, hq⟩` 交给 `h`。'],
      conclusion: '合取前提与分步前提可以互相转换。',
    },
    'logic:logic-modus-tollens': {
      title: '逆否推理',
      story: '若 `p` 蕴含 `q`，而 `q` 为假，那么 `p` 也不能为真。',
      hints: ['`¬ p` 就是 `p → False`，先 `intro hp`。', '把 `h1 hp` 交给 `h2`。'],
      conclusion: '这就是逆否命题的推理形式。',
    },
    'logic:logic-double-neg-intro': {
      title: '双重否定引入',
      story: '由 `p` 可以推出 `¬¬p`：假设 `¬p`，再与已知的 `p` 冲突。',
      hints: ['先 `intro hnp`。', '把 `hp` 交给 `hnp`。'],
      conclusion: '肯定命题总能推出它的双重否定。',
    },
    'logic:logic-absurd': {
      title: '矛盾消去',
      story: '同时拥有 `p` 与 `¬p` 时，可以推出任何命题 `q`。',
      hints: ['先观察 `hnp` 的类型。', '`exact absurd hp hnp` 直接得到目标。'],
      conclusion: '矛盾可以推出一切。',
    },
    'logic:logic-excluded-middle': {
      title: '排中律',
      story: '经典逻辑接受 `p ∨ ¬p`。Lean 的 Init 已经提供了 `Classical.em`。',
      hints: ['这是经典公理，不需要自己构造。', '使用 `exact Classical.em p` 即可。'],
      conclusion: '排中律是经典推理的核心工具。',
    },
    'logic:logic-by-contra': {
      title: '反证法',
      story: '若要证明 `p`，可以假设 `¬p` 并导出矛盾，这就是 `Classical.byContradiction`。',
      hints: ['`h` 正好是反证法需要的函数。', '使用 `exact Classical.byContradiction h`。'],
      conclusion: '反证法把否定假设变成肯定结论。',
    },
    'logic:logic-not-or': {
      title: '否定析取等价于合取否定',
      story: '若 `p ∨ q` 整体不成立，那么 `p` 与 `q` 分别都不成立。',
      hints: [
        '目标是合取，分别构造两个否定。',
        '左否定把 `Or.inl` 喂给 `h`，右否定把 `Or.inr` 喂给 `h`。',
      ],
      conclusion: '德摩根律在命题逻辑中的一条形式。',
    },
    'logic:logic-forall-apply': {
      title: '全称消去',
      story: '全称假设 `∀ x, p x` 可以应用到任意具体元素 `a` 上。',
      hints: ['全称量词在 Lean 中就是依赖函数。', '把 `a` 作为参数传给 `h`。'],
      conclusion: '全称实例化是最常用的量词规则。',
    },
    'logic:logic-exists-intro': {
      title: '存在引入',
      story: '要证明 `∃ x, p x`，只需给出一个见证 `a` 以及 `p a` 的证明。',
      hints: ['存在证明是一个对：见证与性质证明。', '用 `⟨a, ha⟩`。'],
      conclusion: '提供一个有效见证就足以证明存在。',
    },
    'logic:logic-exists-elim': {
      title: '存在消去',
      story: '若已知 `∃ x, p x`，且对所有 `x` 都能从 `p x` 推出 `q`，那么 `q` 成立。',
      hints: ['存在证明可以直接调用 `Exists.elim`。', '使用 `exact h.elim h2`。'],
      conclusion: '存在消去把见证交给一个统一处理函数。',
    },
    'logic:logic-forall-and': {
      title: '全称分配合取',
      story: '若对每个 `x` 都有 `p x ∧ q x`，那么可以分别得到两个全称命题。',
      hints: [
        '目标是合取，分别构造两个全称函数。',
        '两个分量分别是 `fun x => (h x).1` 与 `fun x => (h x).2`。',
      ],
      conclusion: '全称量词可以逐分量穿过合取。',
    },
    'logic:logic-exists-or': {
      title: '存在分配析取',
      story:
        '若存在某个 `x` 满足 `p x ∨ q x`，那么要么存在满足 `p` 的元素，要么存在满足 `q` 的元素。',
      hints: [
        '先对存在假设做 `Exists.elim` 取出见证。',
        '再对 `p a ∨ q a` 做析取消去，分别构造左右存在命题。',
      ],
      conclusion: '存在量词可以穿过析取，但见证会分到不同分支。',
    },
    'logic:logic-forall-imp': {
      title: '全称蕴含应用',
      story: '若每个 `x` 都满足 `p x → q x`，且每个 `x` 都满足 `p x`，那么每个 `x` 都满足 `q x`。',
      hints: ['目标是全称命题，先 `intro x`。', '把 `hp x` 交给 `h x`。'],
      conclusion: '逻辑游戏完成！你已经走完自然演绎、经典否定与量词转换。',
    },
  },
  lemmaDocs: {
    one_eq_succ_zero: '把 1 展开成 succ 0',
    two_eq_succ_one: '把 2 展开成 succ 1',
    three_eq_succ_two: '把 3 展开成 succ 2',
    four_eq_succ_three: '把 4 展开成 succ 3',
    add_zero: '右侧加 0 消去',
    add_succ: '把加数右边的 succ 提到最外层',
    succ_eq_add_one: '`succ_eq_add_one n` 是 `succ n = n + 1` 的证明。',
    zero_add: '左侧加 0 消去',
    succ_add: '把加数左边的 succ 提到最外层',
    add_comm: '交换加号两边顺序',
    add_assoc: '移动加法结合括号（正向向右、←向左）',
    add_right_comm: '直接交换三连加法的后两项',
    mul_zero: '右侧乘 0 归零',
    mul_succ: '按乘法定义拆开右边的 succ',
    mul_one: '右侧乘 1 保持不变',
    zero_mul: '左侧乘 0 归零',
    succ_mul: '拆开左因子里的 succ',
    mul_comm: '交换乘号两边顺序',
    one_mul: '左侧乘 1 保持不变',
    two_mul: '把 2 倍写成自相加',
    mul_add: '乘法对加法的左分配律',
    add_mul: '乘法对加法的右分配律',
    mul_assoc: '移动乘法结合括号',
    pow_zero: '任何数的 0 次方等于 1',
    zero_pow_zero: '特例：0 的 0 次方为 1',
    pow_succ: '按乘方定义拆开指数中的 succ',
    zero_pow_succ: '虽然在这个游戏中 $0^0=1$，但如果 $n>0$，即如果 $n$ 是后继数，那么 $0^n=0$。',
    pow_one: '一次幂等于自身',
    one_pow: '`one_pow n` 是 $1^n=1$ 的证明。',
    pow_two: '二次幂等于自乘',
    pow_add: '同底数幂相加法则',
    mul_pow: '`mul_pow a b n` 是 $(ab)^n=a^nb^n.',
    pow_pow: '`pow_pow a m n` 是 $(a^m)^n=a^{mn}$ 的证明。',
    add_sq: '二项式完全平方展开公式',
    succ_inj:
      '如果 \\( a \\) 和 \\( b \\) 是数字，那么 `succ_inj a b` 是 $ (\\operatorname{succ}(a) = \\operatorname{succ}(b))\\implies a=b $ 的证明。',
    zero_ne_succ: '`zero_ne_succ n` 是 `0 ≠ succ n` 的证明。',
    zero_ne_one: '`zero_ne_one` 是 `0 ≠ 1` 的证明。',
    one_ne_zero: '`one_ne_zero` 是 `1 ≠ 0` 的证明。',
    add_right_cancel: '`add_right_cancel a b n` 是 $a+n=b+n \\implies a=b$ 的定理。',
    add_left_cancel: '`add_left_cancel a b n` 是 $n+a=n+b \\implies a=b$ 的定理名字。',
    add_left_eq_self: '`add_left_eq_self x y` 是 $x + y = y\\implies x=0$ 的定理名字。',
    add_right_eq_self: '`add_right_eq_self x y` 是表示 $x + y = x\\implies y=0$ 的定理。',
    add_right_eq_zero: '一个 $a+b=0 \\implies a=0$ 的证明。',
    add_left_eq_zero: '一个$a+b=0 \\implies b=0$的证明。',
    le_refl: '`le_refl x` 是 `x ≤ x` 的证明。',
    zero_le: '`zero_le x` 是 `0 ≤ x` 的证明。',
    le_succ_self: '`le_succ_self x` 是 `x ≤ succ x` 的证明。',
    le_trans: '`le_trans x y z` 证明了如果 `x ≤ y` 和 `y ≤ z` 那么 `x ≤ z`。',
    le_zero: '`le_zero x` 是一个蕴含式 `x ≤ 0 → x = 0` 的证明。',
    le_antisymm: '`le_antisymm x y` 是如果 `x ≤ y` 和 `y ≤ x` 则 `x = y` 的证明。',
    le_total: '`le_total x y` 是 `x ≤ y` 或 `y ≤ x` 的证明。',
    le_of_succ_le_succ: '`le_of_succ_le_succ x y` 是如果 `succ x ≤ succ y` 那么 `x ≤ y` 的证明。',
    le_one: '`le_one x` 是“如果 `x ≤ 1` 那么 `x = 0` 或 `x = 1` ”的证明。',
    le_two: '`le_two x` 证明了如果 `x ≤ 2` 则 `x = 0` 或 `x = 1` 或 `x = 2`。',
    mul_le_mul_right: '`mul_le_mul_right a b t` 是 `a ≤ b → a * t ≤ b * t` 的证明。',
    mul_left_ne_zero: '`mul_left_ne_zero a b` 是`a * b ≠ 0 → b ≠ 0` 的证明。',
    eq_succ_of_ne_zero: '`eq_succ_of_ne_zero a` 是 `a≠0 → ∃ n, a = succ n` 的证明。',
    one_le_of_ne_zero: '`one_le_of_ne_zero a` 是 `a≠0 → 1≤a` 的证明。',
    le_mul_right: '`le_mul_right a b` 是 `a * b ≠ 0 → a ≤ a * b` 的证明。',
    mul_right_eq_one: '`mul_right_eq_one a b`证明了`a * b = 1 → a = 1`。',
    mul_ne_zero: '`mul_ne_zero a b` 是如果 `a ≠ 0` 且 `b ≠ 0`，那么 `a * b ≠ 0`证明。',
    mul_eq_zero: '`mul_eq_zero a b` 证明如果 `a * b = 0` 则 `a = 0` 或 `b = 0`。',
    mul_left_cancel: '`mul_left_cancel a b c` 证明了如果 `a ≠ 0` 且 `a * b = a * c` 则 `b = c` 。',
    mul_right_eq_self:
      '`mul_right_eq_self a b` 是命题如果 `a ≠ 0` 且 `a * b = a` 那么 `b = 1` 的证明。',
    add_left_comm: '`add_left_comm a b c` 是 `a + (b + c) = b + (a + c)` 的证明。',
    pred_succ: '`pred_succ n` 是 `pred (succ n) = n` 的证明。',
    is_zero_zero: '`is_zero_zero` 是 `is_zero 0 = True` 的证明。',
    is_zero_succ: '`is_zero_succ a` 是 `is_zero (succ a) = False` 的证明。',
    succ_ne_zero: '`succ_ne_zero a` 是 `succ a ≠ 0` 的证明。',
    succ_ne_succ: '`succ_ne_succ m n` 是 `m ≠ n → succ m ≠ succ n` 的证明。',
    h: '当前假设等式，可用 rw [h] 或 rw [← h] 替换',
    zero_eq: '把数字 0 与构造子 zero 互换',
    stg_empty_subset: '空集是任何集合的子集',
    stg_subset_refl: '包含关系具有自反性',
    stg_subset_trans: '包含关系具有传递性',
    stg_mem_univ: '全集包含一切元素',
    stg_empty_no_mem: '空集不含任何元素',
    stg_subset_univ: '任何集合都包含于全集',
    stg_mem_union_left: '并集的左引入',
    stg_mem_union_right: '并集的右引入',
    stg_mem_inter: '交集的引入',
    stg_union_comm: '并集交换律',
    stg_inter_comm: '交集交换律',
    stg_union_idem: '并集幂等律',
    stg_compl_union: '并集的补等于补集的交',
    stg_compl_inter: '交集的补等于补集的并',
    stg_compl_compl: '补集的对合律',
    stg_sdiff_subset: '差集包含于原集合',
    stg_sdiff_disjoint: '差集与原集合的交为空',
    stg_union_sdiff: '差集与交集覆盖原集合',
    stg_mem_powerset: '幂集成员就是子集',
    stg_powerset_mono: '幂集的单调性',
    stg_powerset_univ: '任何集合都是全集的子集',
    stg_powerset_self: '集合属于自身的幂集',
    stg_powerset_empty: '空集属于任何幂集',
    stg_powerset_inter: '交集的幂集成员',
    logic_and_comm: '合取交换律',
    logic_and_assoc: '合取结合律',
    logic_or_comm: '析取交换律',
    logic_imp_apply: '蕴含消去',
    logic_imp_trans: '蕴含传递',
    logic_curry: '柯里化',
    logic_modus_tollens: '逆否推理',
    logic_double_neg_intro: '双重否定引入',
    logic_absurd: '矛盾消去',
    logic_excluded_middle: '排中律',
    logic_by_contra: '反证法',
    logic_not_or: '否定析取等价于合取否定',
    logic_forall_apply: '全称消去',
    logic_exists_intro: '存在引入',
    logic_exists_elim: '存在消去',
    logic_forall_and: '全称分配合取',
    logic_exists_or: '存在分配析取',
    logic_forall_imp: '全称蕴含应用',
  },
  tacticDocs: {
    rfl: {
      summary: '当目标等号两边化简后完全一致时直接证毕。',
      examples: ['直接结束 `x = x` 或定义等价的等式目标', '先改写化简，再以 `rfl` 收尾'],
    },
    rw: {
      summary: '用已有等式假设或定理把目标中匹配的表达式替换掉。',
      examples: [
        '正向替换：把等式 `h` 的左边换成右边',
        '反向替换：把等式 `h` 的右边换回左边',
        '显式指定变量：只在 `b + c` 上套用 `add_comm`',
      ],
    },
    rw_rev: {
      summary: '反向改写：把等式右边替换回左边（也可用上方按钮切换默认方向）。',
      examples: [
        '把目标里的等式 `h` 右侧换回左侧',
        '反向套用结合律：把 `a + (b + c)` 变回 `(a + b) + c`',
      ],
    },
    induction: {
      summary: '对自然数变量做数学归纳：拆成 `0`（基例）与 `succ d`（附归纳假设 `hd`）。',
      examples: [
        '对变量 `n` 归纳，并把归纳假设命名为 `hd`',
        '换成目标中的变量 `b` 做归纳（通常挑递归定义在右侧的变量）',
      ],
    },
    repeat: {
      summary: '反复执行同一条策略，直到不再匹配为止。',
      examples: ['把所有 `add_succ` 一次性全部展开', '连续消去所有 `+ 0`'],
    },
    nth_rewrite: {
      summary: '只改写目标中第 `k` 次出现的匹配项（从 1 开始计数）。',
      examples: ['只改写第 2 处匹配的 `add_zero`', '反向改写第 1 处匹配的 `h`'],
    },
    exact: {
      summary: '当假设或表达式 `h` 与当前目标完全一致时直接交卷。',
      examples: ['直接使用已有假设 `h` 结束目标', '显式传入参数构造目标等式'],
    },
    apply: {
      summary: '用蕴含假设或定理 `h : P → Q` 反向匹配目标 `Q`，把目标化归为前提 `P`。',
      examples: ['把目标化归为蕴含 `h` 的前提条件', '用单射性把 `succ a = succ b` 归约到 `a = b`'],
    },
    intro: {
      summary: '遇到 `P → Q` 或 `∀ x, ...` 目标时，把前提或变量引入已知条件区。',
      examples: ['把 `P → Q` 中的 `P` 引入为假设 `h`', '一次引入变量 `x` 和条件 `hx`'],
    },
    symm: {
      summary: '交换当前等式目标 `a = b` 的左右两边，变成 `b = a`。',
      examples: ['翻转目标等号左右两侧', '翻转已知假设 `h` 的等号两侧'],
    },
    cases: {
      summary: '对变量、析取 `P ∨ Q` 或存在量词 `∃ x, ...` 做分情况讨论。',
      examples: [
        '把自然数 `n` 分成 `0` 与 `succ d` 两种情况',
        '把 `h : P ∨ Q` 拆成 `h1 : P` 与 `h2 : Q` 两支',
      ],
    },
    use: {
      summary: '证明存在量词目标 `∃ c, ...` 时，提供一个具体的见证值 `x`。',
      examples: ['以 `0` 作为存在量词的见证值', '用表达式 `a + b` 作为见证值'],
    },
    left: {
      summary: '证明析取目标 `P ∨ Q` 时，选择去证左边分支 `P`。',
      examples: ['把 `P ∨ Q` 变为只需证 `P`', '选左支并直接用 `h` 结束'],
    },
    right: {
      summary: '证明析取目标 `P ∨ Q` 时，选择去证右边分支 `Q`。',
      examples: ['把 `P ∨ Q` 变为只需证 `Q`', '选右支并直接用 `h` 结束'],
    },
    constructor: {
      summary: '把合取 `P ∧ Q` 或等价 `P ↔ Q` 目标拆成两个需要分别证明的子目标。',
      examples: ['拆开 `P ∧ Q` 或 `P ↔ Q` 目标', '拆开后对两支同时引入假设'],
    },
    have: {
      summary: '在当前上下文中声明并证明一个中间结论 `h`，供后续步骤使用。',
      examples: ['把已知前提应用到 `1` 得到新假设 `h2`', '显式写出中间结论类型并证明'],
    },
    simp: {
      summary: '自动使用简化规则与给定引理化简目标。',
      examples: ['使用默认简化库化简目标', '指定附带引理参与化简'],
    },
    simp_add: {
      summary: '算法世界专用：自动用加法结合/交换律化简纯加法等式。',
      examples: ['自动重排并化简加法表达式', '先代入假设再用 `simp_add` 收尾'],
    },
    decide: {
      summary: '对可判定的具体数值命题（如 `2 + 2 = 4`、`2 ≠ 3`）直接由内核判定证毕。',
      examples: ['直接判定具体常量等式或不等式', '引入假设后交给可判定性求解'],
    },
    trivial: {
      summary: '自动尝试 `rfl`、`assumption` 等基础收尾手段解决显然成立的目标。',
      examples: ['关闭 `True` 或显然等价的目标', '改写后顺手收尾'],
    },
    contrapose: {
      summary: '把 `h : P ⊢ Q` 转成逆否命题 `¬Q → ¬P` 来证（加 `!` 自动化简双重否定）。',
      examples: ['对假设 `h` 取逆否并自动推入否定号', '把当前蕴含目标转为逆否命题'],
    },
    tauto: {
      summary: '自动求解命题逻辑重言式（`∧`、`∨`、`→`、`¬`、`↔`）。',
      examples: ['直接关闭命题逻辑目标', '代入改写后由 `tauto` 收尾'],
    },
    change: {
      summary: '把当前目标（或假设）改写成定义等价、更直观的形式。',
      examples: ['把目标改写为定义等价的表达式', '把 `¬P` 显式改写为 `P → False`'],
    },
    revert: {
      summary: '`intro` 的逆操作：把局部变量或假设放回目标，常在 `induction` 前保留一般性。',
      examples: ['先把 `b` 放回目标再对 `a` 归纳', '把假设 `h` 移回目标变为蕴含前提'],
    },
    exfalso: {
      summary: '爆炸原理：把任意目标改为证明 `False`（当你能从假设推出矛盾时使用）。',
      examples: ['把当前目标改为 `False`', '转为 `False` 后套用否定假设 `h : P → False`'],
    },
    assumption: {
      summary: '在已知条件区里自动找一条与当前目标完全匹配的假设结束证明。',
      examples: ['自动匹配上下文中的同名目标假设', '引入假设并直接匹配收尾'],
    },
    contradiction: {
      summary:
        '当上下文中存在互相矛盾的假设（如 `h : P` 与 `hn : ¬P`，或 `0 = succ n`）时直接证毕。',
      examples: ['利用上下文中的矛盾直接收尾', '先改写暴露矛盾再结束'],
    },
    by_contra: {
      summary: '反证法：假设目标的否定 `h : ¬Goal`，转而推导矛盾 `False`。',
      examples: ['假设目标不成立（记作 `h`），去推 `False`', '反证并直接与已有前提矛盾'],
    },
    rcases: {
      summary: '递归拆解合取、析取或存在量词假设，一步取出内部成分。',
      examples: ['拆开 `P ∧ Q` 或 `∃ x, P x`', '把 `P ∨ Q` 拆成两个分支'],
    },
    ring: {
      summary: '自动验证交换半环/环上的多项式恒等式。',
      examples: ['自动展开并对比多项式等式', '代入假设后由 `ring` 收尾'],
    },
    xyzzy: {
      summary: 'NNG4 彩蛋战术，演示隐藏战术的存在。',
      examples: ['调用 NNG4 彩蛋指令'],
    },
    funext: {
      summary: '函数外延性：要证明两个函数相等 `f = g`，只需证对任意 `x` 有 `f x = g x`。',
      examples: ['引入任意元素 `x`，转为逐点相等', '展开后逐点相等直接收尾'],
    },
    propext: {
      summary: '命题外延性：证明两个命题相等 `P = Q` 时，转为证明双向等价 `P ↔ Q`。',
      examples: ['把集合/命题等式归约成 `↔`', '集合论常见起手：逐元素证明 `x ∈ A ↔ x ∈ B`'],
    },
  },
  ui: {
    lemmaFallback: '点击应用 rw [{name}]',
    tacticForwardNote: '正向替换：把目标中匹配等式左边的部分换成右边',
    tacticReverseNote: '反向替换：把目标中匹配等式右边的部分换回左边',
    tacticExplicitNote: '显式指定变量：精确作用于 `{args}` 对应的子项',
    'group:numerals': '基础与数字',
    'group:add': '加法 (+)',
    'group:mul': '乘法 (×)',
    'group:pow': '乘方 (^)',
    'group:le': '不等式 (≤)',
    'group:succ': '后继 (succ)',
    'group:other': '其他定理',
  },
  achievements: {
    'nng-all-clear': {
      title: '九大世界全清',
      description: '完整通关自然数游戏的九大世界，从 0 与 succ 一路证到算法世界。',
    },
    'stg-master': {
      title: 'STG 大师',
      description: '通关集合论游戏的全部世界：集合、并交补、德摩根律与幂集。',
    },
    'logic-master': {
      title: '逻辑大师',
      description: '通关逻辑游戏的全部世界：自然演绎、否定反证与量词转换。',
    },
    'all-games': {
      title: '全游通关',
      description: '点亮自然数、集合论与逻辑游戏的全部关卡，集齐全游徽章。',
    },
  },
};
