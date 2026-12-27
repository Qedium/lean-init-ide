import type { LessonPage } from '../../types';

export const lessonsZhMath1: LessonPage[] = [
  {
    slug: 'math-proof-style',
    track: 'math',
    navTitle: '10 · 中文草稿纸翻译成 Lean',
    title: '中文草稿纸怎么一行行翻译成 Lean',
    lead: '把「设、取、分情况、归纳」这些数学课上的说法，逐句对应到 Lean 策略。',
    blocks: [
      {
        kind: 'p',
        text: '数学课上写「不妨设 a = 2x」，老师能脑补出 x 是存在的；Lean 要求你先把「存在某个 x」拆成手里具体的 x。这不是两套数学，只是精确度不同。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是当前要证的结论。每翻译一句中文，就检查一次 `⊢` 上面的假设有没有多出来。',
      },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\nexample (a b : Nat) (ha : Even a) (hb : Even b) :\n    ∃ x y, a = 2 * x ∧ b = 2 * y := by\n  rcases ha with ⟨x, hx⟩\n  rcases hb with ⟨y, hy⟩\n  exact ⟨x, y, hx, hy⟩',
      },
      {
        kind: 'p',
        text: '对照一：「设 a = 2x、b = 2y」——用 `rcases` 把两个存在量词拆开，`x`、`y` 和等式就都进到 `⊢` 上面了。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ ∃ x y, a = 2 * x ∧ b = 2 * y\nrcases ha：x : Nat，hx : a = 2 * x（数学课上的「设 a = 2x」）\nrcases hb：y : Nat，hy : b = 2 * y\n用 ⟨x, y, hx, hy⟩ 交差',
      },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\ntheorem even_add_even (a b : Nat) (ha : Even a) (hb : Even b) :\n    Even (a + b) := by\n  rcases ha with ⟨x, hx⟩\n  rcases hb with ⟨y, hy⟩\n  refine ⟨x + y, ?_⟩\n  rw [hx, hy]\n  grind',
      },
      {
        kind: 'p',
        text: '对照二：「取 k = x + y」——说出 witness 就够了；Lean 用 `refine` 或 `exact` 把它交出去，剩下的等式再逐步改写。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ Even (a + b)，展开即 ⊢ ∃ k, a + b = 2 * k\nrcases：得到 x、y 与 hx : a = 2 * x、hy : b = 2 * y\nrefine ⟨x + y, ?_⟩：把新的 witness 交出去\n剩下的等式用 rw 和 grind 收尾',
      },
      {
        kind: 'code',
        code: 'example (n : Nat) : n = 0 ∨ n ≠ 0 := by\n  by_cases h : n = 0\n  · exact Or.inl h\n  · exact Or.inr h',
      },
      {
        kind: 'p',
        text: '对照三：「分情况讨论」——数学课上写「若 n = 0 则…，否则…」；Lean 用 `by_cases h : n = 0`，两个分支各证一次。',
      },
      {
        kind: 'p',
        text: '对照四：「数学归纳法」——先证 `n = 0`，再假设 `n = k` 成立并证 `n = k + 1`。Lean 写成 `induction n with | zero => ... | succ k ih => ...`。',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），先把 `even_eight` 里的 `sorry` 换成 `exact ⟨4, rfl⟩` 看它通过，再把结论里的 `Even 8` 改成 `Even 7`，看目标怎么变、为什么原来的见证者不再适用。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '自然语言里哪些词最容易被 Lean 卡住？',
        text: '「显然」「不妨设」「同理」最容易被卡。Lean 不接受「显然」，只接受你指出用了哪条引理、哪个假设。把这三个词当成提醒：该 `rcases`、该 `simp`、该复制一遍证明了。',
      },
      {
        kind: 'note',
        text: '一句话带走：把中文数学句子逐句换成策略——设用 `rcases`，取用 `⟨witness, 证明⟩`，分情况用 `by_cases`，归纳用 `induction`。',
      },
    ],
    exercise: {
      title: '练习',
      body: '把「偶数 + 偶数还是偶数」用中文写一遍，再逐句翻译成 Lean 策略；先证 `even_eight`，再证 `even_sum`。',
      hint: '先 `rcases` 拆两个定义，再给出新的 witness `x + y`，最后用 `rw` 和 `grind` 收尾。',
      hints: [
        '思路方向：先把 `Even` 拆成存在见证者的等式，再构造新的见证者把两个偶数合并。',
        '关键战术：`even_eight` 给 `⟨4, rfl⟩`；`even_sum` 用 `rcases ha with ⟨x, hx⟩` 和 `rcases hb with ⟨y, hy⟩`，交出 `x + y`。',
        '完整写法：`even_eight` 填 `exact ⟨4, rfl⟩`；`even_sum` 填 `rcases ha with ⟨x, hx⟩; rcases hb with ⟨y, hy⟩; exact ⟨x + y, by rw [hx, hy]; grind⟩`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\ntheorem even_eight : Even 8 := by\n  sorry\n\ntheorem even_sum (a b : Nat) (ha : Even a) (hb : Even b) : Even (a + b) := by\n  sorry\n',
    },
  },
  {
    slug: 'math-divisibility',
    track: 'math',
    navTitle: '11 · 整除不是除法',
    title: '整除不是除法，而是「能写成乘法」',
    lead: '`2 ∣ 6` 说的是「存在一个 k，使 6 = 2 × k」，它和 `2 / 6` 完全不是一回事。',
    prerequisites: ['intro', 'rcases', 'rw', '⟨ , ⟩'],
    blocks: [
      {
        kind: 'p',
        text: '代码里判断「能不能整除」，你可能会写 `n % d == 0`。Lean 的 `∣` 换了个角度：它不执行除法，而是要求你交出一个乘数 `k`。这样做的好处是，证明里永远不会出现除不尽的小数。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是 `2 ∣ 6`。先用定义把它读成 `∃ k, 6 = 2 * k`，再想清楚要交哪个 `k`。',
      },
      { kind: 'code', code: '#check (2 ∣ 6)\n\nexample : 2 ∣ 6 := ⟨3, rfl⟩' },
      {
        kind: 'p',
        text: '`⟨3, rfl⟩` 就是证据：`3` 是那个 `k`，`rfl` 表示 `6` 和 `2 × 3` 按定义相等。证明存在性命题，核心就是构造「见证者」（witness，即你具体找出来的那个数）。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ 2 ∣ 6\n把 ∣ 读成存在量词：⊢ ∃ k, 6 = 2 * k\n提供见证者 3：⊢ 6 = 2 * 3\nrfl 收尾：没有剩余目标',
      },
      {
        kind: 'p',
        text: '整除可以传递：如果 `a` 整除 `b`，`b` 整除 `c`，那么 `a` 整除 `c`。证明方法就是把两个见证者乘起来。',
      },
      {
        kind: 'code',
        code: 'theorem dvd_trans (a b c : Nat) (hab : a ∣ b) (hbc : b ∣ c) : a ∣ c := by\n  rcases hab with ⟨x, rfl⟩\n  rcases hbc with ⟨y, rfl⟩\n  exact ⟨x * y, by rw [Nat.mul_assoc]⟩',
      },
      {
        kind: 'p',
        text: '两个数都被 `a` 整除，它们的和也被 `a` 整除。同样是把两个见证者相加。',
      },
      {
        kind: 'code',
        code: 'theorem dvd_add (a b c : Nat) (hb : a ∣ b) (hc : a ∣ c) : a ∣ b + c := by\n  rcases hb with ⟨x, rfl⟩\n  rcases hc with ⟨y, rfl⟩\n  exact ⟨x + y, by rw [Nat.mul_add]⟩',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），把 `dvd_mul_right` 结论里的 `b * c` 改成 `b + c`，看 `rfl` 为什么关不掉新目标 `∃ k, b + c = a * k`。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '从 List 到数学：怎么把 ∣ 拆开？',
        text: '`rcases h with ⟨k, rfl⟩` 会直接把目标里的 `b` 替换成 `a * k`，所以后面经常能直接 `rfl` 或 `rw [Nat.mul_assoc]` 收尾。`rfl` 能成立，是因为替换后两边变成了同一个表达式。',
      },
      { kind: 'note', text: '一句话带走：`a ∣ b` 就是 `∃ k, b = a * k`；证明它，交出见证者。' },
    ],
    exercise: {
      title: '练习',
      body: '证明 `dvd_mul_right`：「如果 `a ∣ b`，那么 `a ∣ b * c`」。',
      hint: '`rcases h with ⟨k, rfl⟩`，然后交出新见证者 `k * c`，用 `rw [Nat.mul_assoc]`（或 `grind`）收尾。',
      hints: [
        '思路方向：整除 `a ∣ b` 本质上是 `∃ k, b = a * k`，拿到 `k` 后两边同乘 `c` 即可。',
        '关键战术：用 `rcases h with ⟨k, rfl⟩` 把 `b` 替换为 `a * k`，再交出见证者 `k * c` 并应用乘法结合律。',
        '完整写法：`rcases h with ⟨k, rfl⟩; exact ⟨k * c, by rw [Nat.mul_assoc]⟩`。',
      ],
      cta: '在编辑器中动手',
      starter: 'theorem dvd_mul_right (a b c : Nat) (h : a ∣ b) : a ∣ b * c := by\n  sorry\n',
    },
  },
  {
    slug: 'math-parity',
    track: 'math',
    navTitle: '12 · 奇偶的第一道完整证明',
    title: '奇数偶数的第一道完整证明',
    lead: '偶数就是 2 的倍数，奇数就是 2 的倍数加一；把这两句话写成定义，就能证明「偶数 + 偶数还是偶数」。',
    blocks: [
      {
        kind: 'p',
        text: '判断奇偶，代码里你会写 `n % 2 === 0`。Lean 把「偶数」定义成一个存在命题：存在 `k`，使 `n = 2 * k`。这样证明时你手里永远有一个具体的 `k`，而不是一个取模结果。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是结论。看到 `Even (a + b)`，先把它展开成 `∃ k, a + b = 2 * k`，再想 witness。',
      },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\ndef Odd (n : Nat) : Prop := ∃ k, n = 2 * k + 1\n\nexample : Even 6 := ⟨3, rfl⟩\nexample : Odd 7 := ⟨3, rfl⟩',
      },
      {
        kind: 'p',
        text: '定义不是越复杂越好，而是把「我知道它是什么」变成「机器也能检查它是什么」。偶数、奇数各用一行就能写完。',
      },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\ndef Odd (n : Nat) : Prop := ∃ k, n = 2 * k + 1\n\ntheorem even_add_even (a b : Nat) (ha : Even a) (hb : Even b) : Even (a + b) := by\n  rcases ha with ⟨x, rfl⟩\n  rcases hb with ⟨y, rfl⟩\n  exact ⟨x + y, by grind⟩',
      },
      {
        kind: 'p',
        text: '`Even a` 是一个存在命题。`rcases` 拆开它，就得到一个具体的 `k`；两个偶数相加，把两个 `k` 加在一起就是新的 witness。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ Even (a + b)，展开即 ⊢ ∃ k, a + b = 2 * k\nrcases ha with ⟨x, rfl⟩：a 被替换成 2 * x\nrcases hb with ⟨y, rfl⟩：b 被替换成 2 * y\n交 witness x + y，再用 grind 收尾',
      },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\ndef Odd (n : Nat) : Prop := ∃ k, n = 2 * k + 1\n\ntheorem odd_add_odd (a b : Nat) (ha : Odd a) (hb : Odd b) : Even (a + b) := by\n  rcases ha with ⟨x, rfl⟩\n  rcases hb with ⟨y, rfl⟩\n  exact ⟨x + y + 1, by grind⟩',
      },
      { kind: 'p', text: '奇数 + 奇数会多出一个 1，正好又凑成 2 的倍数。' },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\ndef Odd (n : Nat) : Prop := ∃ k, n = 2 * k + 1\n\ntheorem not_even_and_odd (n : Nat) : ¬ (Even n ∧ Odd n) := by\n  intro h\n  rcases h with ⟨⟨x, hx⟩, ⟨y, hy⟩⟩\n  grind',
      },
      {
        kind: 'p',
        text: '同一个数不能既是偶数又是奇数。假设两者都成立，`grind` 会发现 `2k = 2j + 1` 不可能。',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），在 `even_plus_odd` 里先写出 `rcases ha with ⟨x, hx⟩`、`rcases hb with ⟨y, hy⟩` 和 `refine ⟨x + y, ?_⟩`，再把 witness 从 `x + y` 改成 `x + y + 1`，看 `grind` 为什么不再通过。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'rcases 后面为什么能直接写 rfl？',
        text: '`rcases h with ⟨k, rfl⟩` 会用 `k` 把目标里的表达式替换掉。替换后如果两边变成同一个表达式，`rfl` 就能直接关闭。它不是在「猜」，而是定义相等。',
      },
      {
        kind: 'note',
        text: '一句话带走：把「偶数」写成 `∃ k, n = 2 * k`，证明就变成找 witness。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `even_plus_odd`：「偶数 + 奇数 = 奇数」。',
      hint: '分别 `rcases` 偶数和奇数定义，交出的 witness 应该是两个 `k` 相加。',
      hints: [
        '思路方向：分别拆开 `Even a` 和 `Odd b` 得到 `2 * x` 与 `2 * y + 1`，相加后提出公因子 `2`。',
        '关键战术：用 `rcases ha with ⟨x, hx⟩`、`rcases hb with ⟨y, hy⟩`，构造新见证者 `x + y`。',
        '完整写法：`rcases ha with ⟨x, hx⟩; rcases hb with ⟨y, hy⟩; exact ⟨x + y, by rw [hx, hy]; grind⟩`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\ndef Odd (n : Nat) : Prop := ∃ k, n = 2 * k + 1\n\ntheorem even_plus_odd (a b : Nat) (ha : Even a) (hb : Odd b) : Odd (a + b) := by\n  sorry\n',
    },
  },
  {
    slug: 'math-gcd',
    track: 'math',
    navTitle: '13 · 最大公约数的规格',
    title: '怎么用逻辑描述「最大公约数」而不只是算出来',
    lead: '「最大公约数」最重要的不是怎么算，而是它到底满足什么性质。',
    blocks: [
      {
        kind: 'p',
        text: '写后端接口时，你会先写 OpenAPI 规格，再写实现。`IsGcd` 就是最大公约数的规格：先把它该满足的性质写清楚，再谈算法。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是规格。`IsGcd a b d` 展开后有三件事：`d ∣ a`、`d ∣ b`，以及任何公约数都整除 `d`。',
      },
      {
        kind: 'code',
        code: 'def IsGcd (a b d : Nat) : Prop :=\n  d ∣ a ∧ d ∣ b ∧ ∀ e, e ∣ a → e ∣ b → e ∣ d\n\n#check IsGcd',
      },
      {
        kind: 'p',
        text: '`d` 是 `a`、`b` 的公约数，并且任何公约数都整除 `d`。这三句话就是最大公约数的规格。',
      },
      {
        kind: 'code',
        code: 'def IsGcd (a b d : Nat) : Prop :=\n  d ∣ a ∧ d ∣ b ∧ ∀ e, e ∣ a → e ∣ b → e ∣ d\n\ntheorem gcd_is_gcd (a b : Nat) : IsGcd a b (Nat.gcd a b) := by\n  constructor\n  · exact Nat.gcd_dvd_left a b\n  constructor\n  · exact Nat.gcd_dvd_right a b\n  · intro e hea heb\n    exact Nat.dvd_gcd hea heb',
      },
      {
        kind: 'p',
        text: 'Init 自带 `Nat.gcd`（底层是欧几里得算法）。我们不需要重写算法，只需要证明它满足上面这条规格。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ IsGcd a b (Nat.gcd a b)，展开为 (Nat.gcd a b ∣ a) ∧ (Nat.gcd a b ∣ b) ∧ 最大性\nconstructor：先拆成两个整除\n再用 Nat.gcd_dvd_left / Nat.gcd_dvd_right / Nat.dvd_gcd 分别满足三件事',
      },
      {
        kind: 'code',
        code: 'def IsGcd (a b d : Nat) : Prop :=\n  d ∣ a ∧ d ∣ b ∧ ∀ e, e ∣ a → e ∣ b → e ∣ d\n\ntheorem gcd_unique (a b d e : Nat) (hd : IsGcd a b d) (he : IsGcd a b e) : d = e := by\n  rcases hd with ⟨hda, hdb, hdg⟩\n  rcases he with ⟨hea, heb, heg⟩\n  exact Nat.dvd_antisymm (heg d hda hdb) (hdg e hea heb)',
      },
      {
        kind: 'p',
        text: '规格还有一个好处：满足规格的值唯一。如果 `d` 和 `e` 都满足 `IsGcd`，那么 `d = e`。',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），在 `gcd_swap` 里先 `rcases hd with ⟨hda, hdb, hdmax⟩`，试着先写 `exact hda`，看第一个目标为什么对不上（它要的是 `d ∣ b` 而不是 `d ∣ a`），再换成 `hdb`。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么不自己写一个 gcd 算法？',
        text: '你可以写，但写完还要证明它满足规格，工作量更大。直接证明现成的 `Nat.gcd` 满足规格，是把「实现」和「正确性」分开：以后换更快的实现，只要规格证明还在，依赖它的定理都不用改。',
      },
      {
        kind: 'note',
        text: '一句话带走：先写规格（`IsGcd`），再证实现满足它；这比「能算出结果」强得多。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `gcd_swap`：`IsGcd a b d → IsGcd b a d`，也就是公约数规格对调两个数后仍然成立。',
      hint: '`rcases hd` 拆成三部分，重新 `constructor`；注意交换 `∣` 的两个参数顺序后，引理的用法也要跟着换。',
      hints: [
        '思路方向：`IsGcd` 是三条性质的合取，只需要把前两条 `d ∣ a` 和 `d ∣ b` 的顺序调换即可。',
        '关键战术：用 `rcases hd with ⟨hda, hdb, hmax⟩` 拆开，再按新顺序组装 `⟨hdb, hda, fun e heb hea => hmax e hea heb⟩`。',
        '完整写法：`rcases hd with ⟨hda, hdb, hmax⟩; exact ⟨hdb, hda, fun e heb hea => hmax e hea heb⟩`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'def IsGcd (a b d : Nat) : Prop :=\n  d ∣ a ∧ d ∣ b ∧ ∀ e, e ∣ a → e ∣ b → e ∣ d\n\ntheorem gcd_swap (a b d : Nat) (hd : IsGcd a b d) : IsGcd b a d := by\n  sorry\n',
    },
  },
];
