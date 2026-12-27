import type { LessonPage } from '../../types';

export const lessonsZhIntro2: LessonPage[] = [
  {
    slug: 'rewrite',
    track: 'intro',
    navTitle: '06 · 等量代换',
    title: '等量代换：`rw` 怎么把目标越变越短',
    lead: '`rw` 就是中学里的等量代换：拿一条已知等式，把目标里的某一部分换掉。',
    blocks: [
      {
        kind: 'p',
        text: '解方程时你会把 `x = 3` 代进 `x + 2 = 5`，得到 `3 + 2 = 5`。`rw` 做的是同一件事：拿一条已知等式，替换目标里出现的表达式。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是待证结论。`rw` 每次都会改这块区域；改完之后先检查 `⊢` 是不是离「两边一样」更近了。',
      },
      {
        kind: 'code',
        code: 'theorem add_comm_rw (a b : Nat) : a + b = b + a := by\n  rw [Nat.add_comm]',
      },
      {
        kind: 'p',
        text: '`rw [Nat.add_comm]` 把目标里的 `a + b` 换成 `b + a`，于是两边变得一模一样，Lean 自动用 `rfl` 关闭目标。',
      },
      { kind: 'code', code: 'theorem eq_swap (a b : Nat) (h : a = b) : b = a := by\n  rw [h]' },
      {
        kind: 'p',
        text: '`rw` 默认从左往右用；写成 `rw [← h]` 就反过来，把右边换成左边。方向和你的等式写法有关。',
      },
      {
        kind: 'goal',
        text: '证明开始：h : a = b ⊢ b = a\n执行 rw [h]：把目标里的 a 换成 b，得到 ⊢ b = b\nrw 发现两边相同，自动用 rfl 关闭目标',
      },
      {
        kind: 'code',
        code: 'theorem add_assoc_rw (a b c : Nat) : a + b + c = a + (b + c) := by\n  rw [Nat.add_assoc]',
      },
      {
        kind: 'p',
        text: '结合律也能用 `rw`：`Nat.add_assoc` 把 `(a + b) + c` 改写成 `a + (b + c)`，目标直接变成等式两边相同。',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），把 `rw [Nat.add_comm]` 改成 `rw [← Nat.add_comm]`，看目标被改成了什么，为什么这次没有自动关闭。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '什么时候要写 rw [← h]？',
        text: '看你的等式和目标的「方向」。如果等式是 `a = b`，目标里出现 `b` 而你想要 `a`，就要用 `← h` 反向替换。拿不准时先写 `rw [h]`，看目标变成什么再决定。',
      },
      { kind: 'note', text: '一句话带走：`rw` 是带证据的等量代换；方向反了就用 `←`。' },
    ],
    exercise: {
      title: '练习',
      body: '用 `rw` 证明 `eq_swap`：`b = a`（已知 `h : a = b`），再试着把结合律的等式反向改写一次。',
      hint: '`rw [h]` 会把目标里的 `a` 换成 `b`；如果目标没动，检查等式左右是不是和目标里的表达式完全一致。',
      hints: [
        '思路方向：手里有等式 `h : a = b`，想把目标 `b = a` 的两边对齐，需要改写其中一个位置。',
        '关键战术：用 `rw [h]` 把目标里的 `a` 替换成 `b`，目标就变成 `b = b`。',
        '完整写法：`rw [h]`（此时目标自动闭合；或直接写 `exact h.symm`）。',
      ],
      cta: '在编辑器中动手',
      starter: 'theorem eq_swap (a b : Nat) (h : a = b) : b = a := by\n  sorry\n',
    },
  },
  {
    slug: 'simp',
    track: 'intro',
    navTitle: '07 · 按规则化简',
    title: '按规则化简：交给 `simp` 把目标化到最简',
    lead: '`simp` 像合并同类项：按一组基本等式反复化简，直到目标不能再简。',
    blocks: [
      {
        kind: 'p',
        text: '化简代数式时，你会反复套用 `x + 0 = x`、`(x + y) + z = x + (y + z)` 这类基本等式。`simp` 也是这样：它反复应用库里标了 `@[simp]` 的等式，把目标化到最简。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是目标；`simp` 生效时，你会看到它一步步变短，最后变成「没有目标」。',
      },
      { kind: 'code', code: 'theorem add_zero_simp (a : Nat) : a + 0 = a := by\n  simp' },
      {
        kind: 'p',
        text: '像 `a + 0 = a` 这种由定义直接可化的目标，一行 `simp` 就结束。它不需要你告诉它用哪条规则。',
      },
      { kind: 'goal', text: '证明开始：⊢ a + 0 = a\n执行 simp：化简到两边相同，没有剩余目标' },
      {
        kind: 'p',
        text: '`simp only` 只使用你列出的引理，不额外展开任何东西，每一步用了哪条等式都清楚可见。写较长的证明时更推荐这种写法。',
      },
      {
        kind: 'code',
        code: 'theorem succ_add_simp (a b : Nat) : Nat.succ a + b = Nat.succ (a + b) := by\n  simp only [Nat.succ_add]',
      },
      {
        kind: 'p',
        text: '`simp only [Nat.succ_add]` 只做一件事：把 `Nat.succ a + b` 改写成 `Nat.succ (a + b)`。',
      },
      {
        kind: 'details',
        summary: 'rw 和 simp 到底怎么选？',
        text: '目标是一两条明确等式时，`rw` 更可控；目标是大量琐碎化简、或者你只关心「化到最简」时，`simp` 更省事。`simp only` 是两者的折中：自动化，但规则由你指定。',
      },
      {
        kind: 'code',
        code: 'theorem add_succ_simp (a b : Nat) : a + Nat.succ b = Nat.succ (a + b) := by\n  simp only [Nat.add_succ]',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），把 `simp only [Nat.add_succ]` 改成 `simp`，看它是否还能过；再故意写错引理名，看 Lean 怎么提示「未知引理」。',
        tone: 'warn',
      },
      {
        kind: 'note',
        text: '一句话带走：`simp` 按规则把目标化简到最简形式；它不动的时候，说明目标需要 `intro`、`cases` 或 `induction`。',
      },
    ],
    exercise: {
      title: '练习',
      body: '分别用 `simp` 和 `simp only` 证明 `add_zero_twice`，比较两种写法的可控性。',
      hint: '`simp` 会自动选规则；`simp only [Nat.add_zero]` 只允许这一条。引理名写错时，Lean 会直接报「unknown identifier」。',
      hints: [
        '思路方向：目标里的两个 `+ 0` 都能用同一条加法单位元引理消除。',
        '关键战术：用 `simp` 自动简化，或显式限定 `simp only [Nat.add_zero]` 保持证明可控。',
        '完整写法：把 `sorry` 替换为 `simp only [Nat.add_zero]`。',
      ],
      cta: '在编辑器中动手',
      starter: 'theorem add_zero_twice (a : Nat) : a + 0 + 0 = a := by\n  sorry\n',
    },
  },
  {
    slug: 'quantifiers',
    track: 'intro',
    navTitle: '08 · ∀ 和 ∃',
    title: '全称 ∀ 和存在 ∃：一个像函数参数，一个要给出见证',
    lead: '遇到 `∀` 就当普通函数接参数；遇到 `∃` 就必须给出一个具体数值（见证）加一段证明。',
    blocks: [
      {
        kind: 'p',
        text: '`∀ n, P n` 就是一个普通函数：调用者给你 `n`，你返回 `P n` 的证明。`∃ n, P n` 像举出一个具体例子：你必须交出一个具体的 `n`，再附上它满足 `P` 的证明。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是结论。看到 `∀`，先用 `intro` 把参数接进来；看到 `∃`，先想清楚要交哪个具体值。',
      },
      {
        kind: 'code',
        code: 'theorem forall_apply (P : Nat → Prop) (h : ∀ n, P n) : P 0 := h 0',
      },
      {
        kind: 'p',
        text: '`forall_apply` 直接调用 `h 0`：既然 `h` 对任意 `n` 都成立，那么给 `0` 也能拿到 `P 0` 的证明。',
      },
      { kind: 'code', code: 'theorem exists_intro : ∃ n : Nat, n + n = 4 := ⟨2, rfl⟩' },
      {
        kind: 'p',
        text: '`∃ n, n + n = 4` 的证明是 `⟨2, rfl⟩`：`2` 是见证（witness），`rfl` 证明它确实满足性质。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ ∃ n, n + n = 4\n提供 witness 2：⊢ 2 + 2 = 4\nrfl 收尾：没有剩余目标',
      },
      {
        kind: 'code',
        code: 'theorem exists_swap (P Q : Nat → Prop) (h : ∃ n, P n ∧ Q n) : ∃ n, Q n ∧ P n := by\n  cases h with\n  | intro n hn => exact ⟨n, hn.2, hn.1⟩',
      },
      {
        kind: 'p',
        text: '使用存在命题时必须拆开它：`cases h with | intro n hn => ...`，`n` 是见证，`hn` 是它满足性质的证明。',
      },
      {
        kind: 'goal',
        text: '证明开始：h : ∃ n, P n ∧ Q n ⊢ ∃ n, Q n ∧ P n\ncases h 后：n : Nat，hn : P n ∧ Q n ⊢ ∃ n, Q n ∧ P n\n用同一个 n 作为见证，把 hn.1 / hn.2 交换顺序',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），把 `⟨2, rfl⟩` 里的 `2` 改成 `3`，看 `rfl` 为什么关不掉 `3 + 3 = 4`。见证不是随便填的。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '∀ 和 ∃ 的记忆口诀',
        text: '`∀` 进：用 `intro` 把参数拿进来。`∃` 出：用 `⟨witness, 证明⟩` 把它交出去。使用 `∃` 时反过来，用 `cases` 拆开。',
      },
      {
        kind: 'note',
        text: '一句话带走：`∀` 当函数接参，`∃` 交具体见证；一个 `intro`，一个 `⟨⟩`。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `exists_six`：`∃ n : Nat, n + n = 6`，再证明 `forall_three`：`(∀ n, P n) → P 3`。',
      hint: '存在命题先想 witness（这里 3 就行），再证等式；全称命题用 `intro` 接参数，或者像 `forall_apply` 那样直接调用。',
      hints: [
        '思路方向：存在量词 `∃` 需要先交出一个具体数值再验算；全称量词 `∀` 可以直接代入参数 `3`。',
        '关键战术：`exists_six` 用 `exact ⟨3, rfl⟩`（或 `refine ⟨3, ?_⟩`）；`forall_three` 用 `exact h 3`。',
        '完整写法：`exists_six` 填 `exact ⟨3, rfl⟩`，`forall_three` 填 `exact h 3`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'theorem exists_six : ∃ n : Nat, n + n = 6 := by\n  sorry\n\ntheorem forall_three (P : Nat → Prop) (h : ∀ n, P n) : P 3 := by\n  sorry\n',
    },
  },
  {
    slug: 'list-structure',
    track: 'intro',
    navTitle: '09 · 自己造数据结构',
    title: '自己造数据结构：链表和结构体也能写进证明里',
    lead: '`List Nat` 和常见的链表一样：要么空，要么一个头加一个尾；归纳证明也只需要这两种情况。',
    blocks: [
      {
        kind: 'p',
        text: '数学里的序列可以这样定义：要么是空序列，要么是一个元素后面接一个更短的序列。Lean 的 `List Nat` 正是这两个构造子：`[]` 和 `x :: xs`。所以对列表做归纳，永远只有两个分支。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是结论。列表归纳时，`nil` 分支是空表，`cons` 分支会多给你头和尾，以及尾的归纳假设。',
      },
      {
        kind: 'code',
        code: 'theorem length_map_zero (xs : List Nat) : (xs.map (fun x => x + 0)).length = xs.length := by\n  induction xs with\n  | nil => rfl\n  | cons x xs ih =>\n    simp only [List.map_cons, List.length_cons]\n    rw [ih]',
      },
      {
        kind: 'p',
        text: '`induction xs with` 把目标拆成 `nil` 和 `cons`。`cons` 分支里 `ih` 是「对尾成立」的假设，用它把整个列表的结论推出来。',
      },
      {
        kind: 'goal',
        text: 'induction xs 前：⊢ (xs.map (fun x => x + 0)).length = xs.length\nnil 分支：⊢ ([].map ...).length = [].length，rfl\ncons 分支：ih 是关于 xs 的归纳假设，simp 收尾',
      },
      {
        kind: 'p',
        text: '`simp` 默认会用 `List.length_map` 直接证掉目标，归纳假设反而用不上；这里用 `simp only` 只展开构造子，再 `rw [ih]` 显式使用它。',
      },
      {
        kind: 'code',
        code: 'structure Point where\n  x : Nat\n  y : Nat\n\ndef Point.sum (p : Point) : Nat := p.x + p.y\n\n#eval (Point.mk 3 4).sum',
      },
      {
        kind: 'p',
        text: '`structure` 把若干字段打包成一个类型，匿名构造子按声明顺序填值；点号可以直接访问字段。它也能用来描述几何点、向量这类数学对象。',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），把 `Point.mk 3 4` 改成 `Point.mk 3`，看 Lean 怎么提示「少了一个字段」。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么这里不直接 simp？',
        text: '直接 `simp` 也能过，但那样归纳假设 `ih` 根本没被用上，你就看不到结构归纳的工作方式。`simp only` + `rw [ih]` 是把每一步摊开给你看。',
      },
      {
        kind: 'note',
        text: '一句话带走：列表归纳只有 `nil` 和 `cons` 两支；`structure` 就是给一组值起个名字。',
      },
      {
        kind: 'note',
        text: '下一节进入数学篇。你会反复用到今天的三件事：把概念写成定义、构造 witness、对数据结构做归纳。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `scale_one`：`p.scale 1 = p`，再给 `Point` 加一个 `z` 字段，观察构造子需要几个参数。',
      hint: '`p.scale 1` 展开后是 `⟨p.x * 1, p.y * 1⟩`；分别化简两个字段即可。加 `z` 字段后，`⟨...⟩` 要多填一个分量。',
      hints: [
        '思路方向：把 `p.scale 1` 展开成结构体字面量后，与 `p` 逐字段比较相等。',
        '关键战术：用 `cases p with | mk x y =>` 拆开结构体，再用 `simp [Point.scale]` 化简 `x * 1` 和 `y * 1`。',
        '完整写法：`cases p; simp [Point.scale]`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'structure Point where\n  x : Nat\n  y : Nat\n\ndef Point.scale (p : Point) (k : Nat) : Point :=\n  ⟨p.x * k, p.y * k⟩\n\ntheorem scale_one (p : Point) : p.scale 1 = p := by\n  sorry\n',
    },
  },
];
