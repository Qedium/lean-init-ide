import type { LessonPage } from '../../types';

export const lessonsZhMath2: LessonPage[] = [
  {
    slug: 'math-primes',
    track: 'math',
    navTitle: '14 · 反证法与素数',
    title: '反证法怎么写：想找反例却把自己逼进死胡同',
    lead: '素数不是「看起来很特别」的数，而是满足两条性质的数：至少为 2，且因子只有 1 和它自己。',
    prerequisites: ['intro', 'rcases', 'constructor', 'grind'],
    blocks: [
      {
        kind: 'p',
        text: '代码里校验输入，你会先写 `n >= 2`，再检查有没有其它因子。Lean 的 `Prime` 就是把这个检查写成一条全称命题：任何因子都只能是 1 或 n 本身。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是 `Prime n`。先展开成两条：`2 ≤ n`，以及「对所有 d，d ∣ n → d = 1 ∨ d = n」。',
      },
      {
        kind: 'code',
        code: 'def Prime (n : Nat) : Prop := 2 ≤ n ∧ ∀ d, d ∣ n → d = 1 ∨ d = n\n\n#check Prime',
      },
      { kind: 'p', text: '把「只有 1 和它自己两个因子」写成一个全称命题，就得到素数的定义。' },
      {
        kind: 'code',
        code: 'def Prime (n : Nat) : Prop := 2 ≤ n ∧ ∀ d, d ∣ n → d = 1 ∨ d = n\n\ntheorem not_prime_one : ¬ Prime 1 := by\n  intro h\n  rcases h with ⟨h2, _⟩\n  grind\n\ntheorem not_prime_four : ¬ Prime 4 := by\n  intro h\n  rcases h with ⟨_, hd⟩\n  have h2 : 2 ∣ 4 := ⟨2, rfl⟩\n  have h := hd 2 h2\n  grind',
      },
      {
        kind: 'p',
        text: '反驳一个数是素数，只需要找到一个「多余的因子」。比如 4 有因子 2，而 2 既不是 1 也不是 4。',
      },
      {
        kind: 'code',
        code: 'def Prime (n : Nat) : Prop := 2 ≤ n ∧ ∀ d, d ∣ n → d = 1 ∨ d = n\n\ntheorem prime_two : Prime 2 := by\n  constructor\n  · grind\n  · intro d hd\n    have hle : d ≤ 2 := Nat.le_of_dvd (by grind) hd\n    have hpos : 0 < d := Nat.pos_of_dvd_of_pos hd (by grind)\n    grind',
      },
      {
        kind: 'p',
        text: '证明 2 是素数则要处理任意因子 `d`：它必须先满足 `d ≤ 2`，又必须是正数，所以只能是 1 或 2。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ Prime 2，展开为 2 ≤ 2 ∧ ∀ d, d ∣ 2 → d = 1 ∨ d = 2\nconstructor：分成两个目标\n第一个目标 2 ≤ 2 直接由 grind 收掉\n第二个目标 intro d hd，再用整除的界推出 d = 1 或 d = 2',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），在 `not_prime_six` 里先 `intro h`，再把 `Prime 6` 改成 `Prime 5`，看 `grind` 还能不能找到矛盾——5 是素数，反证假设不再自相矛盾。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '看看 grind 背后替你省了哪几步',
        text: '`not_prime_one` 中 `h2 : 2 ≤ 1` 与算术公理直接矛盾（手写等价于 `omega` 或 `contradiction`）；`not_prime_four` 中 `hd 2 h2` 得出 `2 = 1 ∨ 2 = 4`，`rcases` 拆成两条分支后分别 `contradiction` / `decide` 即可收尾，`grind` 把这段枯燥算术分类一次跑完了。',
      },
      {
        kind: 'details',
        summary: 'd ≤ 2 和 0 < d 是从哪来的？',
        text: '`Nat.le_of_dvd` 用「`d` 整除 2 且 2 大于 0」推出 `d ≤ 2`；`Nat.pos_of_dvd_of_pos` 推出 `d > 0`。这两个界把 `d` 夹在 1 和 2 之间，所以只能取这两个值。',
      },
      {
        kind: 'note',
        text: '一句话带走：反证法就是假设结论不成立，再用定义和已知条件把矛盾逼出来。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `not_prime_six`：6 不是素数。',
      hint: '用 `not_prime_four` 的套路：假设 `Prime 6`，找到因子 2 或 3，再用 `grind` 推出它既不是 1 也不是 6。',
      hints: [
        '思路方向：用反证法假设 `Prime 6`，把 `d = 2` 代入素数定义中的全称条件得出矛盾。',
        '关键策略：先 `intro ⟨_, h⟩`，再对 `2 ∣ 6` 调用 `h 2 (by decide)`（或 `⟨3, rfl⟩`）。',
        '完整写法：`intro ⟨_, h⟩; have := h 2 ⟨3, rfl⟩; grind`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'def Prime (n : Nat) : Prop := 2 ≤ n ∧ ∀ d, d ∣ n → d = 1 ∨ d = n\n\ntheorem not_prime_six : ¬ Prime 6 := by\n  sorry\n',
    },
  },
  {
    slug: 'math-sets',
    track: 'math',
    navTitle: '15 · 集合就是判断函数',
    title: '集合其实就是返回 Prop 的判断函数',
    lead: '集合不是列表，而是一条规则：给我一个元素，我回答它在不在。',
    blocks: [
      {
        kind: 'p',
        text: '代码里你会写 `isEven(n): boolean`。Lean 的集合就是一个返回 `Prop` 的函数：`x` 属于 `A`，就是命题 `A x` 成立。它不把所有元素装进一个容器，而是现场判断。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是结论。看到 `x ∈ A`，就把它读成 `A x`；看到 `Subset A B`，就展开成「对所有 x，A x → B x」。',
      },
      {
        kind: 'code',
        code: 'def Set (α : Type) := α → Prop\n\ndef evens : Set Nat := fun n => ∃ k, n = 2 * k\n\n#check evens\n#check evens 4',
      },
      {
        kind: 'p',
        text: '在 Lean 里可以直接把集合定义成 `A : α → Prop`。`x` 属于 `A`，就是命题 `A x` 为真。',
      },
      {
        kind: 'code',
        code: 'def Set (α : Type) := α → Prop\n\ndef Subset {α : Type} (A B : Set α) : Prop := ∀ x, A x → B x\n\ntheorem subset_trans {α : Type} (A B C : Set α) (h1 : Subset A B) (h2 : Subset B C) : Subset A C := by\n  intro x hx\n  exact h2 x (h1 x hx)',
      },
      {
        kind: 'p',
        text: '子集：`A` 的每个元素都在 `B` 里。这是一条全称命题，证明就是 `intro` 一个元素再往下推。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ Subset A C\n展开 Subset：⊢ ∀ x, A x → C x\n执行 intro x hx：x : α，hx : A x ⊢ C x\n把 hx 喂给 h1：得到 B x，再喂给 h2：得到 C x',
      },
      {
        kind: 'code',
        code: 'def Set (α : Type) := α → Prop\n\ndef Subset {α : Type} (A B : Set α) : Prop := ∀ x, A x → B x\n\ndef SetUnion {α : Type} (A B : Set α) : Set α := fun x => A x ∨ B x\n\ntheorem subset_union {α : Type} (A B : Set α) : Subset A (SetUnion A B) := by\n  intro x hx\n  exact Or.inl hx',
      },
      {
        kind: 'p',
        text: '并集：`A ∪ B` 的元素满足 `A x` 或 `B x`，所以 `A` 一定是 `A ∪ B` 的子集。',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），在 `subset_union_left` 里先 `intro x hx`，再把 `exact Or.inl hx` 换成 `exact Or.inr hx`，看类型为什么对不上。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '集合证明为什么总是 intro？',
        text: '因为 `Subset`、`∈`、并集展开后都是全称命题：「对所有 x，如果……那么……」。全称命题的第一步就是 `intro` 把 x 拿进来，再 `intro` 把前提拿进来。',
      },
      {
        kind: 'note',
        text: '一句话带走：集合就是 `α → Prop` 的函数；子集证明就是 `intro` 一个元素再推。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `subset_self`（`A ⊆ A`）和 `subset_union_left`（`A ⊆ A ∪ B`）。',
      hint: '`Subset` 展开后先 `intro x hx`，然后直接 `exact hx`，或者用 `Or.inl hx` 进入并集的左边。',
      hints: [
        '思路方向：把 `Subset` 展开成 `∀ x, A x → B x` 后，两道题都只需要把元素所属关系直接传递或包进左分支。',
        '关键策略：`subset_self` 用 `intro x hx; exact hx`；`subset_union_left` 用 `intro x hx; exact Or.inl hx`。',
        '完整写法：`subset_self` 填 `intro x hx; exact hx`；`subset_union_left` 填 `intro x hx; exact Or.inl hx`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'def Set (α : Type) := α → Prop\n\ndef Subset {α : Type} (A B : Set α) : Prop := ∀ x, A x → B x\n\ndef SetUnion {α : Type} (A B : Set α) : Set α := fun x => A x ∨ B x\n\ntheorem subset_self {α : Type} (A : Set α) : Subset A A := by\n  sorry\n\ntheorem subset_union_left {α : Type} (A B : Set α) : Subset A (SetUnion A B) := by\n  sorry\n',
    },
  },
  {
    slug: 'math-functions',
    track: 'math',
    navTitle: '16 · 单射、满射、双射',
    title: '单射、满射、双射：不撞车、不漏掉、一一对应',
    lead: '单射保证不同输入不撞到同一个输出，满射保证目标都能被达到，两者都有就是双射。',
    blocks: [
      {
        kind: 'p',
        text: '想象一间教室，每个人都要有一把椅子，且两把椅子不能坐同一个人。单射保证「不撞车」（不同的人不会挤到同一把椅子），满射保证「不漏掉」（每把椅子都有人坐），两者都有就是一一对应。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是函数性质。单射展开后是「对所有 a、b，f a = f b → a = b」；满射展开后是「对每个 b，存在 a 使 f a = b」。',
      },
      {
        kind: 'code',
        code: 'def Injective {α β : Type} (f : α → β) : Prop := ∀ a b, f a = f b → a = b\n\ndef Surjective {α β : Type} (f : α → β) : Prop := ∀ b, ∃ a, f a = b\n\ndef Bijective {α β : Type} (f : α → β) : Prop := Injective f ∧ Surjective f\n\n#check Injective',
      },
      {
        kind: 'p',
        text: '单射：不同输入给出不同输出。满射：每个目标值都有原像。两者都有就是双射。',
      },
      {
        kind: 'code',
        code: 'def Injective {α β : Type} (f : α → β) : Prop := ∀ a b, f a = f b → a = b\n\ntheorem injective_comp {α β γ : Type} (f : α → β) (g : β → γ)\n    (hf : Injective f) (hg : Injective g) : Injective (fun x => g (f x)) := by\n  intro a b h\n  apply hf\n  apply hg\n  exact h',
      },
      {
        kind: 'p',
        text: '两个单射复合还是单射：如果 `g (f a) = g (f b)`，先用 `g` 的单射得到 `f a = f b`，再用 `f` 的单射得到 `a = b`。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ Injective (fun x => g (f x))，展开为 ∀ a b, g (f a) = g (f b) → a = b\nintro a b h：h : g (f a) = g (f b)\n用 hg 得到 f a = f b，再用 hf 得到 a = b',
      },
      {
        kind: 'code',
        code: 'def Injective {α β : Type} (f : α → β) : Prop := ∀ a b, f a = f b → a = b\n\ndef Surjective {α β : Type} (f : α → β) : Prop := ∀ b, ∃ a, f a = b\n\ndef Bijective {α β : Type} (f : α → β) : Prop := Injective f ∧ Surjective f\n\ntheorem surjective_id {α : Type} : Surjective (fun x : α => x) := by\n  intro b\n  exact ⟨b, rfl⟩\n\ntheorem bijective_id {α : Type} : Bijective (fun x : α => x) := by\n  constructor\n  · intro a b h\n    exact h\n  · exact surjective_id',
      },
      { kind: 'p', text: '恒等函数既单又满，所以是双射。' },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），在 `surjective_comp` 里先 `intro c`，再把 `hg c` 与 `hf` 的拆解顺序调换，看 Lean 在哪一步拒绝——外层满射要先给出中间值。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'apply 和 exact 到底怎么选？',
        text: '`exact` 是「我有一个完整的证明，直接交」。`apply` 是「我要证的结论长得像某个引理的结论，先把引理的前提变成新目标」。复合单射里常用 `apply hg`，把目标从 `g ... = g ...` 变成 `f ... = f ...`。',
      },
      { kind: 'note', text: '一句话带走：单射防撞车，满射防漏掉，双射就是一一对应。' },
    ],
    exercise: {
      title: '练习',
      body: '证明 `surjective_comp`：两个满射函数的复合仍然是满射函数。',
      hint: '先 `intro c`；依次用 `rcases hg c with ⟨b, hb⟩` 和 `rcases hf b with ⟨a, ha⟩` 找出原像，再用 `exact ⟨a, by rw [ha, hb]⟩` 收尾。',
      hints: [
        '思路方向：要证明复合函数 `g ∘ f` 满射，对任意目标元素 `c` 依次通过 `g` 和 `f` 逆推原像。',
        '关键策略：先 `intro c`，再用 `rcases hg c with ⟨b, hb⟩` 和 `rcases hf b with ⟨a, ha⟩` 找原像。',
        '完整写法：`intro c; rcases hg c with ⟨b, hb⟩; rcases hf b with ⟨a, ha⟩; exact ⟨a, by rw [ha, hb]⟩`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'def Surjective {α β : Type} (f : α → β) : Prop := ∀ b, ∃ a, f a = b\n\ntheorem surjective_comp {α β γ : Type} (f : α → β) (g : β → γ)\n    (hf : Surjective f) (hg : Surjective g) : Surjective (fun x => g (f x)) := by\n  sorry\n',
    },
  },
  {
    slug: 'math-relations',
    track: 'math',
    navTitle: '17 · 等价关系',
    title: '等价关系：给数据分类的三大铁律',
    lead: '自反、对称、传递三条等价关系铁律，在 Lean 4 里把数据安全分堆并严格证明。',
    blocks: [
      {
        kind: 'p',
        text: '代码里按字符串长度分组：长度等于自己、可以交换、可以传递。这三条刚好就是等价关系的三条铁律，满足它们就能安全地把数据分堆。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是 `SameLength xs xs` 之类的结论。先把定义展开成 `xs.length = ys.length`，再看三条性质各自要证什么。',
      },
      {
        kind: 'code',
        code: 'structure IsEquivalence {α : Type} (r : α → α → Prop) : Prop where\n  refl : ∀ x, r x x\n  symm : ∀ {x y}, r x y → r y x\n  trans : ∀ {x y z}, r x y → r y z → r x z\n\ndef SameLength {α : Type} (xs ys : List α) : Prop := xs.length = ys.length\n\n#check IsEquivalence',
      },
      { kind: 'p', text: '把三条性质写成一个结构，就是等价关系的定义。' },
      {
        kind: 'code',
        code: 'def SameLength {α : Type} (xs ys : List α) : Prop := xs.length = ys.length\n\ntheorem same_length_refl {α : Type} (xs : List α) : SameLength xs xs := rfl\n\ntheorem same_length_symm {α : Type} (xs ys : List α) (h : SameLength xs ys) :\n    SameLength ys xs := by\n  exact h.symm\n\ntheorem same_length_trans {α : Type} (xs ys zs : List α)\n    (h1 : SameLength xs ys) (h2 : SameLength ys zs) : SameLength xs zs := by\n  exact h1.trans h2',
      },
      { kind: 'p', text: '「长度相同」就是一个等价关系：长度等于自己、可以交换、可以传递。' },
      {
        kind: 'goal',
        text: 'same_length_refl：⊢ SameLength xs xs，展开为 xs.length = xs.length，rfl 收尾\nsame_length_symm：h : xs.length = ys.length ⊢ ys.length = xs.length，用 h.symm\nsame_length_trans：h1、h2 直接 h1.trans h2',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），在 `mod_two_equiv` 的 `symm` 分支里把假设 `h : ModTwo x y` 当成 `h` 直接用，看方向不一致时 Lean 怎么报错；再改成 `h.symm` 对比。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'structure 的证明为什么能写 where？',
        text: '`IsEquivalence` 被声明成 `Prop` 上的结构，每个字段都是一个待证命题。写 `where` 后面跟三个字段的证明，就等于分别证明自反、对称、传递。',
      },
      {
        kind: 'note',
        text: '一句话带走：等价关系 = 自反 + 对称 + 传递；它给你一个合法的「分堆」依据。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `mod_two_equiv`：「模 2 同余」满足自反、对称、传递。',
      hint: '把 `ModTwo x y` 定义成 `x % 2 = y % 2`；三条性质分别用 `rfl`、`h.symm`、`h1.trans h2`。',
      hints: [
        '思路方向：`ModTwo` 定义为取模相等，只需逐条满足自反、对称、传递三条公理。',
        '关键策略：用 `constructor`（或匿名构造器 `⟨...⟩`），三条分别对应 `rfl`、`h.symm`、`h1.trans h2`。',
        '完整写法：`exact ⟨fun _ => rfl, fun h => h.symm, fun h1 h2 => h1.trans h2⟩`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'structure IsEquivalence {α : Type} (r : α → α → Prop) : Prop where\n  refl : ∀ x, r x x\n  symm : ∀ {x y}, r x y → r y x\n  trans : ∀ {x y z}, r x y → r y z → r x z\n\ndef ModTwo (x y : Nat) : Prop := x % 2 = y % 2\n\ntheorem mod_two_equiv : IsEquivalence ModTwo := by\n  sorry\n',
    },
  },
  {
    slug: 'math-strong-induction',
    track: 'math',
    navTitle: '18 · 强归纳',
    title: '强归纳：不止看前一步，前面所有步都能借来用',
    lead: '有些递推关系要用到前两项甚至所有更小的项；这时普通归纳不够。',
    blocks: [
      {
        kind: 'p',
        text: '斐波那契的下一项依赖前两项，普通归纳只给你前一项，不够用。强归纳把「所有更小的项都成立」整包交给你，想借哪一步就借哪一步。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是当前项的上界。强归纳假设通常写成 `ih : ∀ m, m < n → ...`，用的时候给它一个具体的 `m` 和 `m < n` 的证明。',
      },
      {
        kind: 'code',
        code: 'def fib : Nat → Nat\n  | 0 => 0\n  | 1 => 1\n  | n + 2 => fib n + fib (n + 1)\n\n#eval fib 10',
      },
      { kind: 'p', text: '斐波那契数列：`F(0)=0`，`F(1)=1`，之后每一项等于前两项之和。' },
      {
        kind: 'code',
        code: 'def fib : Nat → Nat\n  | 0 => 0\n  | 1 => 1\n  | n + 2 => fib n + fib (n + 1)\n\ntheorem fib_lt_two_pow (n : Nat) : fib n ≤ 2 ^ n := by\n  induction n using Nat.strongRecOn with\n  | ind n ih =>\n    match n with\n    | 0 => simp [fib]\n    | 1 => simp [fib]\n    | k + 2 =>\n      have h1 := ih k (by grind)\n      have h2 := ih (k + 1) (by grind)\n      simp [fib, Nat.pow_succ]\n      grind',
      },
      {
        kind: 'p',
        text: '普通归纳只给你前一项；强归纳给你所有更小的项。Lean 的 `Nat.strongRecOn` 把「对所有 `m < n` 成立」直接交给你。',
      },
      {
        kind: 'goal',
        text: '强归纳假设：ih : ∀ m, m < n → fib m ≤ 2 ^ m\nk + 2 分支：⊢ fib (k + 2) ≤ 2 ^ (k + 2)\n展开 fib：⊢ fib k + fib (k + 1) ≤ 2 ^ (k + 2)\n分别用 ih k 和 ih (k + 1) 放缩，再用幂的运算收尾',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），在 `coin_2_3` 里对 `n` 做强归纳，试着把 `k + 2` 分支里的 `ih k (by grind)` 改成 `ih (k + 1) (by grind)`，看为什么多加一枚 2 元硬币后等式对不上——凑钱的递推需要回退两步。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么这里要拿两个归纳假设？',
        text: '`fib (k + 2)` 展开后同时依赖 `fib k` 和 `fib (k + 1)`。强归纳假设对两者都成立，所以可以各借一次；普通归纳只给 `fib (k + 1)`，不够。',
      },
      {
        kind: 'note',
        text: '一句话带走：强归纳 = 普通归纳 + 「所有更小的 m 都成立」这个更大的假设包。',
      },
    ],
    exercise: {
      title: '练习',
      body: '用强归纳证明 `coin_2_3`：任何大于等于 2 的整数 `n + 2` 都能用 2 元和 3 元硬币凑出来（`∃ a b, n + 2 = 2 * a + 3 * b`）。',
      hint: '套用 `induction n using Nat.strongRecOn with | ind n ih => match n with`：`0 => exact ⟨1, 0, rfl⟩`，`1 => exact ⟨0, 1, rfl⟩`，`k + 2 =>` 借用更小一步的 `ih k (by grind)`，再多加一枚 2 元硬币（`⟨a + 1, b, by grind⟩`）。',
      hints: [
        '思路方向：普通归纳只能回退一步，这里需要一次回退两步，因此对 `n` 使用强归纳 `Nat.strongRecOn`。',
        '关键策略：基例 `n = 0` 取 `(1, 0)`，`n = 1` 取 `(0, 1)`；`n = k + 2` 时调用 `ih k (by grind)` 再把 `a` 加 1。',
        '完整写法：`induction n using Nat.strongRecOn with | ind n ih => match n with | 0 => exact ⟨1, 0, rfl⟩ | 1 => exact ⟨0, 1, rfl⟩ | k + 2 => rcases ih k (by grind) with ⟨a, b, hab⟩; exact ⟨a + 1, b, by grind⟩`。',
      ],
      cta: '在编辑器中动手',
      starter: 'theorem coin_2_3 (n : Nat) : ∃ a b : Nat, n + 2 = 2 * a + 3 * b := by\n  sorry\n',
    },
  },
];
