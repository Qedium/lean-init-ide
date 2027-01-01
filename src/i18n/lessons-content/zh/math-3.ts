import type { LessonPage } from '../../types';

export const lessonsZhMath3: LessonPage[] = [
  {
    slug: 'code-sorting',
    track: 'math',
    navTitle: '19 · 证明插入排序正确',
    title: '高潮实战：用数学证明插入排序永远不会排错',
    lead: '用 Lean 4 严格证明插入排序的两条规格：输出结果有序，且输入元素一个不丢。',
    blocks: [
      {
        kind: 'p',
        text: '你给排序写单元测试，只能覆盖几个数组。这里我们把「结果有序」和「元素不丢」写成两条定理，让编译器对所有输入一次性严格证明。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是当前要证的性质。看到 `Sorted (insertNat x xs)`，先想清楚 `nil` 和 `cons` 两个分支各自需要什么。',
      },
      {
        kind: 'code',
        code: 'def Sorted : List Nat → Prop\n  | [] => True\n  | [_] => True\n  | x :: y :: rest => x ≤ y ∧ Sorted (y :: rest)\n\ndef insertNat (x : Nat) : List Nat → List Nat\n  | [] => [x]\n  | y :: ys => if x ≤ y then x :: y :: ys else y :: insertNat x ys\n\ndef sort : List Nat → List Nat\n  | [] => []\n  | x :: xs => insertNat x (sort xs)\n\n#eval sort [3, 1, 2]',
      },
      {
        kind: 'p',
        text: '先定义「有序」：空表和单元素表天然有序，多元素表要求头 ≤ 第二个元素，并且尾部有序。`sort` 就是不断把元素插进已排好的尾部。',
      },
      {
        kind: 'code',
        code: 'def insertNat (x : Nat) : List Nat → List Nat\n  | [] => [x]\n  | y :: ys => if x ≤ y then x :: y :: ys else y :: insertNat x ys\n\ntheorem mem_insertNat (x y : Nat) (xs : List Nat) :\n    y ∈ insertNat x xs ↔ y = x ∨ y ∈ xs := by\n  induction xs with\n  | nil =>\n    unfold insertNat\n    simp\n  | cons z zs ih =>\n    unfold insertNat\n    by_cases h : x ≤ z\n    · simp [h]\n    · simp [h, ih, or_left_comm]',
      },
      {
        kind: 'p',
        text: '成员保持：`y` 在 `insertNat x xs` 里，当且仅当 `y = x` 或者 `y` 本来就在 `xs` 里。这条定理保证插入不会凭空造元素，也不会把元素弄丢。',
      },
      {
        kind: 'note',
        text: '完整证明不再留 `sorry`：`sorted_insert` 按空表、单元素、至少两个元素三种模式分类讨论，再由 `sort_sorted` 一行串联起来；最后在练习里自己补全 `mem_sort`。',
      },
      {
        kind: 'goal',
        text: 'sorted_insert 要证：Sorted xs → Sorted (insertNat x xs)\n空表 []：⊢ Sorted [x]\n说明：simp [insertNat, Sorted] 直接关闭。\n单元素 [y]：分 x ≤ y 与 ¬ x ≤ y\n说明：前两种元素大小关系各自满足相邻 ≤。\n至少两元素 y :: z :: zs：先拆分 hyz : y ≤ z 与 htail : Sorted (z :: zs)\n说明：若 x > z，说明 x 该放进更后面，递归调用 sorted_insert x (z :: zs) htail 维持尾部有序。',
      },
      {
        kind: 'code',
        code: 'def Sorted : List Nat → Prop\n  | [] => True\n  | [_] => True\n  | x :: y :: rest => x ≤ y ∧ Sorted (y :: rest)\n\ndef insertNat (x : Nat) : List Nat → List Nat\n  | [] => [x]\n  | y :: ys => if x ≤ y then x :: y :: ys else y :: insertNat x ys\n\ndef sort : List Nat → List Nat\n  | [] => []\n  | x :: xs => insertNat x (sort xs)\n\ntheorem sorted_insert (x : Nat) : (xs : List Nat) → Sorted xs → Sorted (insertNat x xs)\n  | [], _ => by simp [insertNat, Sorted]\n  | [y], _ => by\n    by_cases hxy : x ≤ y\n    · simp [insertNat, hxy, Sorted]\n    · have hyx : y ≤ x := by grind\n      simp [insertNat, hxy, Sorted, hyx]\n  | y :: z :: zs, h => by\n    rcases h with ⟨hyz, htail⟩\n    by_cases hxy : x ≤ y\n    · simp [insertNat, hxy, Sorted, hyz, htail]\n    · by_cases hxz : x ≤ z\n      · have hyx : y ≤ x := by grind\n        simp [insertNat, hxy, hxz, Sorted, hyx, htail]\n      · have ih := sorted_insert x (z :: zs) htail\n        simp [insertNat, hxz] at ih\n        simp [insertNat, hxy, hxz, Sorted, hyz, ih]\n\ntheorem sort_sorted (xs : List Nat) : Sorted (sort xs) := by\n  induction xs with\n  | nil => simp [sort, Sorted]\n  | cons x xs ih =>\n    simp [sort]\n    exact sorted_insert x (sort xs) ih',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），在 `mem_insertNat` 的 `cons` 分支里把 `by_cases h : x ≤ z` 改成 `by_cases h : z ≤ x`，看两个分支分别要交出什么不等式，为什么方向信息一变就卡住。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么把排序证明拆成两步？',
        text: '「元素不丢」和「结果有序」是两条独立性质。分开证，每步只关心一件事，出错时容易定位；合在一起证，归纳假设会同时承担两个职责，很快就看不清了。',
      },
      {
        kind: 'note',
        text: '一句话带走：算法正确性 = 规格（有序 + 不丢元素）+ 对递归结构做归纳。',
      },
    ],
    exercise: {
      title: '练习',
      body: '正文已经证出了 `Sorted (sort xs)` 和 `mem_insertNat`；轮到你补完规格的另一半——证明 `mem_sort`：排序前后列表里的元素集合完全一致。',
      hint: '对 `xs` 做列表归纳：`nil` 分支用 `simp [sort]`；`cons` 分支把 `sort (y :: ys)` 展开后用上现成的 `mem_insertNat` 和归纳假设 `ih`。',
      hints: [
        '思路方向：对输入列表 `xs` 做结构归纳，借助已经证明好的 `mem_insertNat` 把插入操作化简为成员关系。',
        '关键策略：`nil` 分支用 `simp [sort]`；`cons y ys ih` 分支展开 `sort` 后用 `rw [mem_insertNat, ih]` 收尾。',
        '完整写法：`induction xs with | nil => simp [sort] | cons y ys ih => simp [sort, mem_insertNat, ih]`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'def insertNat (x : Nat) : List Nat → List Nat\n  | [] => [x]\n  | y :: ys => if x ≤ y then x :: y :: ys else y :: insertNat x ys\n\ndef sort : List Nat → List Nat\n  | [] => []\n  | x :: xs => insertNat x (sort xs)\n\ntheorem mem_insertNat (x y : Nat) (xs : List Nat) :\n    y ∈ insertNat x xs ↔ y = x ∨ y ∈ xs := by\n  induction xs with\n  | nil =>\n    unfold insertNat\n    simp\n  | cons z zs ih =>\n    unfold insertNat\n    by_cases h : x ≤ z\n    · simp [h]\n    · simp [h, ih, or_left_comm]\n\ntheorem mem_sort (x : Nat) (xs : List Nat) : x ∈ sort xs ↔ x ∈ xs := by\n  sorry\n',
    },
  },
  {
    slug: 'code-sum',
    track: 'math',
    navTitle: '20 · 两段数组合并求和',
    title: '递归函数拆解：两段数组拼起来求和为什么一定相等',
    lead: '列表求和是最小但完整的例子：写一个递归函数，再用结构归纳证明它的性质。',
    blocks: [
      {
        kind: 'p',
        text: '你写 `sum(xs.concat(ys))` 时，直觉上它应该等于 `sum(xs) + sum(ys)`。Lean 要求把这个直觉变成一条对所有列表都成立的定理。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是等式。对 `xs` 做归纳：空表是基准情况，非空表用归纳假设把尾部换掉。',
      },
      {
        kind: 'code',
        code: 'def sum : List Nat → Nat\n  | [] => 0\n  | x :: xs => x + sum xs\n\n#eval sum [1, 2, 3]',
      },
      { kind: 'p', text: '求和的定义直接照抄数学：空表是 0，非空表是头加尾。' },
      {
        kind: 'code',
        code: 'def sum : List Nat → Nat\n  | [] => 0\n  | x :: xs => x + sum xs\n\ntheorem sum_append (xs ys : List Nat) : sum (xs ++ ys) = sum xs + sum ys := by\n  induction xs with\n  | nil => simp [sum]\n  | cons x xs ih =>\n    simp [sum, ih]\n    grind',
      },
      {
        kind: 'p',
        text: '拼接两个列表再求和，等于分别求和再相加。证明对第一个列表做结构归纳。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ sum (xs ++ ys) = sum xs + sum ys\ninduction xs with：xs 同时是 sum 和 ++ 递归的位置\nnil：simp [sum]，两边都化成 sum ys\ncons：用 ih 把 sum (xs ++ ys) 换掉，再用加法结合律收尾',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），把 `sum_append` 里的 `induction xs` 改成 `induction ys`，看归纳假设还够不够用。递归发生在哪个参数上，就归纳哪个。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么归纳 xs 而不是 ys？',
        text: '`sum` 和 `++` 都是对第一个参数递归展开的。对 `xs` 归纳，`cons` 分支才能同时展开 `sum (x :: xs ++ ys)` 和 `sum (x :: xs)`；对 `ys` 归纳，`xs` 仍然是未知的，展开不了。',
      },
      { kind: 'note', text: '一句话带走：递归函数对谁递归，就对谁归纳。' },
    ],
    exercise: {
      title: '练习',
      body: '利用已经证明的 `sum_append`，证明 `sum_swap`：`sum (xs ++ ys) = sum ys + sum xs`。',
      hint: '先 `rw [sum_append]`，再用 `Nat.add_comm` 交换右边两项；`sum_append` 已经在上方证好，不用重证。',
      hints: [
        '思路方向：题面已经给出了 `sum_append`，只需要把等式右边两项交换位置即可。',
        '关键策略：先 `rw [sum_append]`，再用 `Nat.add_comm` 交换 `sum xs` 与 `sum ys`。',
        '完整写法：`rw [sum_append, Nat.add_comm]`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'def sum : List Nat → Nat\n  | [] => 0\n  | x :: xs => x + sum xs\n\ntheorem sum_append (xs ys : List Nat) : sum (xs ++ ys) = sum xs + sum ys := by\n  induction xs with\n  | nil => simp [sum]\n  | cons x xs ih =>\n    simp [sum, ih]\n    grind\n\ntheorem sum_swap (xs ys : List Nat) : sum (xs ++ ys) = sum ys + sum xs := by\n  sorry\n',
    },
  },
  {
    slug: 'math-axioms',
    track: 'math',
    navTitle: '21 · sorry 与公理检查',
    title: '作弊检测器：`sorry` 和 `#print axioms`',
    lead: '`sorry` 是先占坑的 TODO；`#print axioms` 用来抓出证明里有没有偷用公理或留后门。',
    blocks: [
      {
        kind: 'p',
        text: '代码里写 `// TODO` 很常见，但没人会把 TODO 当成已完成。Lean 的 `sorry` 就是证明里的 TODO：它让任何命题「成立」，但会留下 `sorryAx` 的痕迹。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是你要证的结论。用 `sorry` 时目标会立刻消失，但输出区会告诉你这条证明依赖了 `sorryAx`。',
      },
      {
        kind: 'code',
        code: '#print axioms Nat.add_comm\n\n#check Classical.choice\n#check Classical.em',
      },
      {
        kind: 'p',
        text: '`#print axioms` 会列出定理依赖的公理。核心算术定理通常不依赖任何公理。',
      },
      { kind: 'code', code: 'theorem cheat : 1 = 2 := by\n  sorry\n\n#print axioms cheat' },
      {
        kind: 'p',
        text: '`sorry` 会生成 `sorryAx`，让任何命题「成立」。它适合草稿，不适合交付。',
      },
      {
        kind: 'goal',
        text: "证明开始：⊢ 1 = 2\n执行 sorry：没有剩余目标（但生成警告与 sorryAx 公理依赖）\n执行 #print axioms cheat：输出 'cheat' depends on axioms: [sorryAx]",
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），把 `my_em` 里的 `sorry` 换成 `rfl`，看 `P ∨ ¬ P` 为什么不能由 `rfl` 直接证出；这正是 `sorry` 掩盖的空缺。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么核心算术定理不依赖公理？',
        text: '`Nat.add_comm` 这类定理是从归纳定义和递归函数直接算出来的，不需要额外假设。`Classical.choice` 和 `Classical.em` 才是需要显式接受的公理；用它们会出现在 `#print axioms` 的输出里。',
      },
      {
        kind: 'note',
        text: '一句话带走：交付前搜一遍 `sorry`，再跑 `#print axioms`；看到 `sorryAx` 就说明有坑没填。',
      },
    ],
    exercise: {
      title: '练习',
      body: '用 `#print axioms` 检查 `my_em`：先保留 `sorry` 看它依赖 `sorryAx`，再把它换成真正的证明。',
      hint: '`my_em` 就是排中律；把 `sorry` 换成 `Classical.em P`，再跑 `#print axioms my_em` 看公理清单。',
      hints: [
        '思路方向：排中律 `P ∨ ¬ P` 不能在纯构造性核心里直接推导，需要引入经典公理。',
        '关键策略：直接使用 Lean 核心库提供的 `Classical.em P`。',
        '完整写法：`exact Classical.em P`（然后查看下方 `#print axioms my_em` 的输出）。',
      ],
      cta: '在编辑器中动手',
      starter: 'theorem my_em (P : Prop) : P ∨ ¬ P := by\n  sorry\n\n#print axioms my_em\n',
    },
  },
  {
    slug: 'math-mathlib',
    track: 'math',
    navTitle: '22 · 走进 Mathlib 生态',
    title: '从浏览器沙盒走进真实 Mathlib 生态',
    lead: '讲清本站内置标准库的边界，以及本地安装完整工具链的平滑过渡路线。',
    blocks: [
      {
        kind: 'p',
        text: '本站默认（wasm32）预装了轻量的 Init，外加可选的 Std 与 Batteries；如果你在编辑器切到 wasm64（64 位），还可以按需加载全量 Mathlib 4（10,035 模块，含 `import Mathlib.Tactic`）。当项目成长为多文件 Lake 工程或需要裸全量 `import Mathlib` 时，就该把代码搬到本地工具链。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是本站能证的东西。看到课程里的 `Even`、`Prime`、`IsGcd`，先记住它们只是迷你版；Mathlib 里有工业级实现。',
      },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n#check Even\n#check Nat.gcd\n#check List.length',
      },
      {
        kind: 'p',
        text: '课程里的 `Even`、`Prime`、`IsGcd`、`Set`、`Injective`、`Sorted`，在 Mathlib 里都有工业级版本。',
      },
      {
        kind: 'code',
        code: '#check Nat.gcd_dvd_left\n#check Nat.dvd_gcd\n#check List.mem_append',
      },
      {
        kind: 'p',
        text: '对照表：`Even` / `Odd`、`Nat.Prime`、`Nat.gcd`、`Set`、`Function.Injective`、`List.Perm` 分别是这些概念的 Mathlib 名字。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ ∃ k, 4 = 2 * k\n提供 witness 2：⊢ 4 = 2 * 2\nrfl 收尾：没有剩余目标（#check 只查询类型，不产生目标）',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），把 `#check Nat.gcd_dvd_left` 换成 `#check Nat.Prime`：默认 `wasm32` 下会提示未定义；在 Playground 里切到 `wasm64`（64 位）并启用 Mathlib 后 `import Mathlib.Data.Nat.Prime.Basic` 即可在线按需加载体验，再对比本地 Lake 项目的工作流。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '课程的迷你库和 Mathlib 差在哪？',
        text: '课程的迷你库只保留证明所需的最小定义，名字和 Mathlib 接近但不保证兼容；Mathlib 有完整的类型类、实例、引理命名规范和自动化策略。过渡时优先按概念找名字，而不是逐字复制课程代码。',
      },
      {
        kind: 'note',
        text: '一句话带走：本站练手感和证明思路，真实工程和数学研究搬到本地 Mathlib。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `even_four`，再用 `#check` 对比 `List.mem_append` 与 `Nat.gcd_dvd_left` 在本地 Mathlib 里的对应名字。',
      hint: '`even_four` 的 witness 取 2；`#check` 只查名字，不会产生证明目标。',
      hints: [
        '思路方向：把 `4 = 2 * k` 写成存在命题，交出见证者 `k = 2` 即可闭合。',
        '关键策略：用 `exact ⟨2, rfl⟩` 同时提供见证者和等式证明。',
        '完整写法：`exact ⟨2, rfl⟩`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'theorem even_four : ∃ k, 4 = 2 * k := by\n  sorry\n\n#check List.mem_append\n#check Nat.gcd_dvd_left\n',
    },
  },
];
