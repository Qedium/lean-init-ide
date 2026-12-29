import type { LessonPage } from '../../types';

export const lessonsZhIntro1: LessonPage[] = [
  {
    slug: 'what-is-lean',
    track: 'intro',
    navTitle: '01 · 会做数学题的编译器',
    title: '会做数学题的编译器',
    lead: '先别管证明，把它当成一个一丝不苟的数学裁判：你交上去的每一步，它都逐条核对。',
    blocks: [
      {
        kind: 'p',
        text: '数学课上老师可能会说「这里显然成立」。Lean 不接受「显然」：它要求你指出用了哪条定义、哪条引理。写错一步，它当场用红线拦住。',
      },
      {
        kind: 'p',
        text: '本节的 `#eval` 和 `#check` 会把结果打印在对应代码块下方；而运行 `example` 时，右侧固定的 Goal 面板会同步更新。把 `⊢` 想成裁判的记分牌：上面是你手里已经摸到的牌（局部假设），下面是裁判要你交出的结论（当前目标）。',
      },
      { kind: 'code', code: '#eval 2 + 3' },
      {
        kind: 'p',
        text: '`#eval` 让 Lean 当场把表达式算给你看。`2 + 3` 不是一段字符串，Lean 真的算出了 5。',
      },
      { kind: 'code', code: '#check Nat.add' },
      {
        kind: 'p',
        text: '`#check` 只问「这个名字是什么类型」，不运行它。`Nat.add` 的类型是两个自然数进、一个自然数出。',
      },
      { kind: 'code', code: 'example : 2 + 2 = 4 := rfl' },
      {
        kind: 'p',
        text: '`example : 2 + 2 = 4 := rfl` 是一个最小证明。`rfl` 的意思是：两边化简完一模一样，裁判直接盖章放行。',
      },
      {
        kind: 'note',
        text: '为什么需要机器裁判：AI 能写出一段看起来很像证明的文字，但其中一步可能偷换了概念。Lean 不读语气，只检查每一步是否真的成立——这正是它比「看起来对」强的地方。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ 2 + 2 = 4\n执行 rfl：没有剩余目标\n\n⊢ 下面就是裁判要的结论。rfl 把两边都算成 4，结论自动成立。',
      },
      {
        kind: 'note',
        text: '在练习编辑器中试改：上方代码块为只读示例（`#eval 2 + 3`）；点击下方「在编辑器中动手」打开练习模板后，把模板开头的 `#eval 6 * 7` 改成 `#eval 6 *`（故意少写一个数字），看 Lean 的红线拦在哪一行。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么这里不用写 by？',
        text: '`rfl` 本身就是一个证明，可以直接接在 `:=` 后面。只有需要多步操作时，才写 `:= by` 再换行；两种写法等价，后者适合展示中间过程。',
      },
      {
        kind: 'note',
        text: '一句话带走：Lean 既是计算器也是类型检查器。`#eval` 看值，`#check` 看类型，`rfl` 收掉两边相等的目标。',
      },
      {
        kind: 'note',
        text: '默认运行时（wasm32）内置 Init，工程课按需加载 Std 与 Batteries，全部课程都在这个范围内；编辑器里的 wasm64（64 位）运行时额外支持全量 Mathlib 4（10,035 模块，含 import Mathlib.Tactic）按需分片加载。',
      },
      {
        kind: 'p',
        text: '编辑器完整地跑在你的浏览器里：首次需要下载约 102 MB 运行时，之后会缓存；代码不会上传到任何服务器。',
      },
    ],
    exercise: {
      title: '练习',
      body: '把 `#eval` 的算式换成你喜欢的；再把 `six_seven` 里的 `sorry` 换成 `rfl`，看 Goal 面板如何从 `⊢ 6 * 7 = 42` 变成没有目标。',
      hint: '`#eval` 看值，`#check` 看类型；`six_seven` 用 `rfl` 就能关闭。把 6 改成 5，Lean 会立刻报错，改回来又通过。',
      hints: [
        '思路方向：`#eval` 和 `#check` 只是查询命令，真正需要补全的只有 `six_seven` 的等式证明。',
        '关键策略：等号两边 `6 * 7` 和 `42` 都是具体自然数计算，交给 `rfl` 让内核直接归约核对即可。',
        '完整写法：把 `six_seven` 中的 `sorry` 替换为 `rfl`。',
      ],
      cta: '在编辑器中动手',
      starter: '#eval 6 * 7\n#check Nat.mul\n\ntheorem six_seven : 6 * 7 = 42 := by\n  sorry\n',
    },
  },
  {
    slug: 'first-proof',
    track: 'intro',
    navTitle: '02 · 第一个零漏洞证明',
    title: '你的第一个零漏洞证明',
    lead: '不用背术语：读懂条件与目标分界线，再用 rfl 和 exact 让裁判盖章过关。',
    blocks: [
      {
        kind: 'p',
        text: '上一节我们验证了具体的 `2 + 2 = 4`。真正做证明时，定理往往带着「未知量」和「已知条件」——不仅对某一个数字成立，而是对任意输入都成立。',
      },
      {
        kind: 'p',
        text: '盯住右侧 Goal 面板：`⊢` 上面是你手里拿到的前提和变量，`⊢` 下面才是裁判要你交出的目标。每执行一行策略，`⊢` 会实时更新。',
      },
      { kind: 'code', code: '#check (3 + 1 = 4)\n#eval 3 + 1' },
      {
        kind: 'p',
        text: '先温习一眼规则与算值：`#check` 看一条等式命题长什么样，`#eval` 直接算出得数；这一块不打开证明状态。',
      },
      {
        kind: 'code',
        code: 'theorem add_zero_right (n : Nat) : n + 0 = n := by\n  rfl',
      },
      {
        kind: 'p',
        text: '即使 `n` 是任意自然数，写成 `:= by` 后，一行 `rfl` 也能收工——因为加法定义里 `+ 0` 本身就化简为 `n`。',
      },
      {
        kind: 'code',
        code: 'theorem use_given (P : Prop) (hp : P) : P := by\n  exact hp',
      },
      {
        kind: 'p',
        text: '如果条件就握在手里怎么办？`(hp : P)` 放在冒号左边，意味着裁判已经把 `hp` 发到了 `⊢` 上方；`exact hp` 就是「把手里一模一样的这张牌交出去」。',
      },
      {
        kind: 'goal',
        text: '证明开始：P : Prop, hp : P ⊢ P\n说明：冒号前声明的 `hp : P` 会出现在 `⊢` 上方，作为已知条件。\n执行 exact hp：没有剩余目标\n说明：`exact hp` 直接把手里与目标完全一致的证据交差，证明完成。',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），把 `exact hq` 改成 `exact Q`（对应上方的 `exact hp` 改成 `exact P`），看报错怎么区分「命题本身」与「命题成立的证据」；再试着把 `a + 0` 改成 `0 + a`。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么 rfl 证不了 0 + a = a？',
        text: '加法的规则默认先把右边拆开：`a + 0` 拆到头直接变成 `a`，所以 `rfl` 一眼就看出两边相等；但 `0 + a` 要先拆开 `a`，可 `a` 还是个未知数、拆不动，`rfl` 算到一半就卡住了，必须留给第 05 节用「从 0 一步步往上推」来解决。',
      },
      {
        kind: 'note',
        text: '一句话带走：等号两边化简后完全一致用 `rfl`；手头已经有现成证据与目标一样用 `exact`。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `nat_add_zero`（任意自然数加 `0`）和 `return_given`（直接交出已知条件），体会 `rfl` 与 `exact` 的分工。',
      hint: '`nat_add_zero` 等号两边按定义化简相等，填 `rfl`；`return_given` 已有前提 `hq : Q`，填 `exact hq` 即可。',
      hints: [
        '思路方向：两道定理各考一种最基本的关闭方式——「计算相等」与「直接交出现成前提」。',
        '关键策略：`nat_add_zero` 用 `rfl`（`a + 0` 按定义等于 `a`）；`return_given` 用 `exact hq` 把上下文里的 `hq` 原样交出去。',
        '完整写法：`nat_add_zero` 填 `rfl`，`return_given` 填 `exact hq`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'theorem nat_add_zero (a : Nat) : a + 0 = a := by\n  sorry\n\ntheorem return_given (Q : Prop) (hq : Q) : Q := by\n  sorry\n',
    },
  },
  {
    slug: 'implication',
    track: 'intro',
    navTitle: '03 · 写一个证明函数',
    title: '写一个 if…then… 风格的证明函数',
    lead: '把「如果 P 那么 Q」变成两招接力：用 intro 接假设，用 apply 一步步倒推。',
    blocks: [
      {
        kind: 'p',
        text: '生活里最常见的推理是「如果下雨，地就会湿」。Lean 里的 `P → Q` 就是这句话：只要假设 `P` 成立，你就能交出 `Q` 成立的证据。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是 `P → P`。和上节不同，这次 `P` 还没发到你手里，它还在箭头左边，所以要先用 `intro` 把前提收进上下文。',
      },
      { kind: 'code', code: 'theorem id_imp (P : Prop) : P → P := by\n  intro h\n  exact h' },
      {
        kind: 'p',
        text: '`intro h` 把目标 `P → P` 变成「已有假设 `h : P`，要证 `P`」；接着就是上节刚学的 `exact h`。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ P → P\n说明：目标带箭头 `→`，前提还在左边，无法直接交差。\n执行 intro h：h : P ⊢ P\n说明：`intro h` 把左边的 `P` 收到 `⊢` 上方并命名为 `h`。\n执行 exact h：没有剩余目标\n说明：目标缩成 `P`，正好与已知假设 `h` 相同，`exact h` 结束。',
      },
      {
        kind: 'code',
        code: 'theorem apply_once (P Q : Prop) (hp : P) (h : P → Q) : Q := by\n  apply h\n  exact hp',
      },
      {
        kind: 'p',
        text: '有前提之后，怎么使用一条「如果…那么…」规则？`apply h` 会对照目标 `⊢ Q`，把目标倒推回规则的前提 `⊢ P`，接着 `exact hp` 收尾。',
      },
      {
        kind: 'goal',
        text: '证明开始：hp : P, h : P → Q ⊢ Q\n说明：手里有原料 `hp : P` 和推理规则 `h : P → Q`。\n执行 apply h：hp : P, h : P → Q ⊢ P\n说明：`apply h` 把「要证 `Q`」变成「只需先交出 `P`」。\n执行 exact hp：没有剩余目标\n说明：把手里的 `hp` 交出去，推理闭合。',
      },
      {
        kind: 'code',
        code: 'theorem trans_imp (P Q R : Prop) (h1 : P → Q) (h2 : Q → R) : P → R := by\n  intro hp\n  apply h2\n  apply h1\n  exact hp',
      },
      {
        kind: 'p',
        text: '两条规则接起来也一样拆解：先 `intro hp` 接住 `P`，再从终点的 `h2` 一步步倒推到 `h1`，每行 `⊢` 都看得见目标在缩短。',
      },
      {
        kind: 'goal',
        text: '证明开始：h1 : P → Q, h2 : Q → R ⊢ P → R\n说明：目标是蕴含式 `P → R`，先准备拆箭头。\n执行 intro hp：hp : P ⊢ R\n说明：`P` 进上下文，`⊢` 只剩结论 `R`。\n执行 apply h2：hp : P ⊢ Q\n说明：套用 `h2 : Q → R`，目标退回 `Q`。\n执行 apply h1：hp : P ⊢ P\n说明：套用 `h1 : P → Q`，目标退回 `P`。\n执行 exact hp：没有剩余目标\n说明：`hp : P` 直接闭合最后目标。',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），在 `chain` 里先 `intro h1 h2 hp`，再把 `apply h2` 和 `apply h1` 调换顺序，看 Lean 怎么提示「目标要的是 `R`，但 `h1` 只能推出 `Q`」。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'intro、apply 和函数写法 exact h2 (h1 hp) 是什么关系？',
        text: '目标 `P → Q` 是函数类型，`intro h` 把箭头左边收成前提；`apply` 从结论逆推，把新目标拆到你能直接用 `exact` 收尾为止。熟悉后也可以一行写成 `exact h2 (h1 hp)`（正着把 `hp` 先喂给 `h1` 再喂给 `h2`），两种写法完全等价。',
      },
      {
        kind: 'note',
        text: '一句话带走：目标有 `→` 先 `intro` 接参数；要用 `→` 规则推结论就 `apply`，倒推到手里有的假设用 `exact`。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `chain`：`(P → Q) → (Q → R) → P → R`，也就是箭头版的三段串联推理。',
      hint: '先用 `intro h1 h2 hp` 把三条条件一次收进上下文；接着照正文顺序 `apply h2`、`apply h1`、`exact hp`（也可以直接写 `exact h2 (h1 hp)`）。',
      hints: [
        '思路方向：目标是一串箭头 `→`，先逐个把前提收进上下文，再沿着蕴含链把证据送到 `R`。',
        '关键策略：用 `intro h1 h2 hp` 引入三条前提，再按倒推顺序 `apply h2`、`apply h1`、`exact hp`。',
        '完整写法：`intro h1 h2 hp`，换行依次写 `apply h2`、`apply h1`、`exact hp`（或一行 `exact h2 (h1 hp)`）。',
      ],
      cta: '在编辑器中动手',
      starter: 'theorem chain (P Q R : Prop) : (P → Q) → (Q → R) → P → R := by\n  sorry\n',
    },
  },
  {
    slug: 'connectives',
    track: 'intro',
    navTitle: '04 · 打包与拆包',
    title: '打包与拆包：同时满足（∧）和二选一（∨）',
    lead: '`∧` 是「两个都要满足」，`∨` 是「至少满足一个」；生活里的「又……又……」和「要么……要么……」就是它们。',
    blocks: [
      {
        kind: 'p',
        text: '「今天既下雨又刮风」要求两件事都成立，这就是 `P ∧ Q`。「周末去爬山或去博物馆」只要求至少一件成立，这就是 `P ∨ Q`。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是结论。遇到 `∧`，裁判要你交两件证据；遇到 `∨`，交其中一件就够。',
      },
      {
        kind: 'code',
        code: 'theorem and_pair_demo (P Q : Prop) (hp : P) (hq : Q) : P ∧ Q := ⟨hp, hq⟩',
      },
      {
        kind: 'p',
        text: '要证明 `P ∧ Q`，需要同时给出 `P` 的证明和 `Q` 的证明。`⟨hp, hq⟩` 是 `And.intro` 的简写，相当于把两件证据一起交上去。',
      },
      {
        kind: 'code',
        code: 'theorem and_comm_demo (P Q : Prop) : P ∧ Q → Q ∧ P := by\n  intro h\n  exact ⟨h.2, h.1⟩',
      },
      {
        kind: 'p',
        text: '反过来，手里有 `h : P ∧ Q` 时，`h.1` 给出 `P`，`h.2` 给出 `Q`，就像从包裹里分别取出两件东西。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ P ∧ Q → Q ∧ P\n执行 intro h：h : P ∧ Q ⊢ Q ∧ P\n取 h.2 和 h.1：得到 Q 与 P 的证明\n用 ⟨h.2, h.1⟩ 打包：没有剩余目标',
      },
      {
        kind: 'code',
        code: 'theorem or_comm_demo (P Q : Prop) : P ∨ Q → Q ∨ P := by\n  intro h\n  cases h with\n  | inl hp => exact Or.inr hp\n  | inr hq => exact Or.inl hq',
      },
      {
        kind: 'p',
        text: '析取要麻烦一点：要证 `P ∨ Q`，只需给出其中一边，用 `Or.inl` 或 `Or.inr`。要使用 `P ∨ Q`，则必须 `cases` 分两种情况讨论。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ P ∨ Q → Q ∨ P\n执行 intro h：h : P ∨ Q ⊢ Q ∨ P\n分支 inl hp：hp : P ⊢ Q ∨ P，用 Or.inr hp\n分支 inr hq：hq : Q ⊢ Q ∨ P，用 Or.inl hq',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），在 `or_comm_ex` 里把 `Or.inr hp` 改成 `Or.inl hp`，看 Lean 报的类型错误——`hp` 是 `P` 的证据，不是 `Q` 的。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么不能直接 exact h？',
        text: '`h` 的类型是 `P ∨ Q`，而目标是 `Q ∨ P`。两边不是同一个类型，Lean 不接受。必须 `cases` 把 `h` 拆成两种情况，分别构造对方需要的那个分支。',
      },
      {
        kind: 'note',
        text: '一句话带走：`∧` 用 `⟨⟩` 打包、用 `.1` / `.2` 拆包；`∨` 用 `inl` / `inr` 构造、用 `cases` 使用。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `or_comm_ex`：`(P ∨ Q) → (Q ∨ P)`，把两个分支都写完整。',
      hint: '先 `intro h`，再 `cases h with` 分成 `inl` 和 `inr` 两支；每支只需要用 `Or.inl` 或 `Or.inr` 把证据换到另一边。',
      hints: [
        '思路方向：前提是析取 `P ∨ Q`，要分两种情况各自构造出 `Q ∨ P` 的相反侧证据。',
        '关键策略：先 `intro h`，再用 `cases h with` 分出 `inl hp` 和 `inr hq` 两支，分别使用 `Or.inr` 与 `Or.inl`。',
        '完整写法：`intro h` 换行 `cases h with`，两支分别写 `| inl hp => exact Or.inr hp` 与 `| inr hq => exact Or.inl hq`。',
      ],
      cta: '在编辑器中动手',
      starter: 'theorem or_comm_ex (P Q : Prop) : P ∨ Q → Q ∨ P := by\n  sorry\n',
    },
  },
  {
    slug: 'induction',
    track: 'intro',
    navTitle: '05 · 多米诺骨牌',
    title: '多米诺骨牌：为什么「前一张倒了，下一张也会倒」能推倒整排',
    lead: '`n = 0` 是推倒第一张牌，`n + 1` 是「前一张倒了，下一张必倒」。',
    blocks: [
      {
        kind: 'p',
        text: '书架上有一排多米诺骨牌。你只需要确认两件事：第一张会被推倒；以及任意一张倒下时，下一张一定会跟着倒。这样整排都会倒。数学归纳法就是这两句话。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是 `a + b = b + a`。裁判要求你对所有自然数都成立，所以不能只展开一步，必须推倒整排多米诺。',
      },
      {
        kind: 'code',
        code: 'example (a : Nat) : a + 0 = a := rfl\n\nexample (a : Nat) : 0 + a = a := by\n  induction a with\n  | zero => rfl\n  | succ a ih => simp',
      },
      {
        kind: 'p',
        text: '先看两个小例子：`a + 0 = a` 能直接 `rfl`，因为加法对第二个参数递归；`0 + a = a` 卡住了，必须对 `a` 做归纳。`zero` 是推倒第一张牌，`succ a ih` 是「假设前一张倒了（`ih`），证明下一张也倒」。',
      },
      {
        kind: 'goal',
        text: 'a + 0 = a：⊢ a + 0 = a\n说明：加法对第二个参数递归，右边是 0 可以直接用 `rfl` 关闭。\n0 + a = a：⊢ 0 + a = a\nzero 分支：⊢ 0 + 0 = 0\n说明：第一张骨牌倒下，直接 `rfl`。\nsucc 分支：ih : 0 + a = a\n目标：⊢ 0 + succ a = succ a\n说明：前一张骨牌已倒（`ih`），下一节和第 07 节将详细展开 `simp` / `rw` 如何把归纳假设代进去。',
      },
      {
        kind: 'p',
        text: '现在对 `a` 做归纳，证明交换律。`induction a with` 把目标拆成两种情况：`a = 0`，以及 `a = succ a` 并附带归纳假设 `ih`。',
      },
      {
        kind: 'code',
        code: 'theorem add_comm (a b : Nat) : a + b = b + a := by\n  induction a with\n  | zero => simp\n  | succ a ih => simp only [Nat.succ_add, Nat.add_succ, ih]',
      },
      {
        kind: 'note',
        text: '`zero` 分支里先预览一下自动化归约 `simp`（第 06–07 节会系统讲解 `rw` 和 `simp`），它把 `0 + b` 化成 `b`；`succ` 分支里 `Nat.succ_add` 把 `succ a + b` 变成 `succ (a + b)`，再用 `ih` 收尾。',
      },
      {
        kind: 'goal',
        text: 'induction a 前：⊢ a + b = b + a\nzero 分支：⊢ 0 + b = b + 0\n说明：先预览 `simp` 消除 `+ 0` 与 `0 +` 的结构差（第 07 节详讲）。\nsucc 分支：ih : a + b = b + a\n目标：⊢ succ a + b = b + succ a\n说明：先靠两条结构引理把 `succ` 抽出来，再代换 `ih`。',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），把 `| zero => simp` 改成 `| zero => rfl`，看 Lean 是否还能通过；再把 `ih` 删掉，看 `simp` 少了哪条关键信息。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么 0 + a = a 不能 rfl？',
        text: '`Nat.add` 是对第二个参数递归定义的。`a + 0` 能直接化成 `a`，所以 `a + 0 = a` 是定义相等；但 `0 + a` 里第二个参数是变量 `a`，递归卡住了，只能对 `a` 做归纳。',
      },
      {
        kind: 'p',
        text: '写完后想逐步看证明状态，点「在编辑器中动手」，把光标移到 `by` 块内部：Goal 面板中 `⊢` 上方是当前分支的局部假设与变量，`⊢` 下方才是这条定理当前要证的目标。',
      },
      {
        kind: 'note',
        text: '一句话带走：归纳就是递归的证明版——先处理 `zero`，再假设 `ih` 处理 `succ`。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `add_zero` 和 `zero_add`：一个能直接由定义得出，另一个需要对 `a` 做归纳。',
      hint: '保持 `induction a with` 两个分支；`zero` 分支通常一行 `simp` 或 `rfl`，`succ` 分支记得用上 `ih`。',
      hints: [
        '思路方向：`add_zero` 可直接归约；`zero_add` 需要在第二个位置做加法，必须对 `a` 做结构归纳。',
        '关键策略：`add_zero` 用 `rfl`；`zero_add` 用 `induction a with`，基例 `zero` 用 `rfl`，归纳步 `succ n ih` 用 `rw [Nat.add_succ, ih]`（`rw` 按等式改写目标，第 06 节详讲）或 `simp [ih]`（第 07 节详讲）。',
        '完整写法：`add_zero` 填 `rfl`；`zero_add` 填 `induction a with`、`  | zero => rfl`、`  | succ n ih => simp [Nat.add_succ, ih]`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'theorem add_zero (a : Nat) : a + 0 = a := by\n  sorry\n\ntheorem zero_add (a : Nat) : 0 + a = a := by\n  sorry\n',
    },
  },
];
