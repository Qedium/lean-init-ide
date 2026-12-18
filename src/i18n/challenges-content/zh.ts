/** 挑战与证明爬塔文案（zh），按需懒加载。 */
export const challengesZhContent = {
  challenges: {
    'even-plus-even': {
      title: '偶数 + 偶数还是偶数吗？',
      summary: '用「能被 2 整除」的定义，证明两个偶数相加仍然是偶数。',
      body: '偶数就是能写成 2 × 某个整数的数：2、4、6……都是偶数。现在把两个偶数加起来，比如 4 + 6 = 10，结果仍然是偶数。这不是巧合，而是一条对所有偶数都成立的规律。Lean 的任务，是让这条规律从定义里自动长出来。',
      hint: '先拆开两个「存在某个 k」假设，得到 a = 2x、b = 2y；新的 k 取 x + y。三张出招卡分别用 grind、纯 rw 和项式构造完成同一件事。',
      starter:
        '-- Even n 表示「n 是偶数」：存在某个自然数 k，使 n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n-- 要证明：两个偶数相加仍然是偶数\n-- ha : Even a 读作「a 是偶数」；hb : Even b 同理\ntheorem even_plus_even (a b : Nat) (ha : Even a) (hb : Even b) :\n    Even (a + b) := by\n  -- 目标：⊢ Even (a + b)\n  -- 第 1 步：用 rcases 拆开 ha，把 a 写成 2 * x\n  -- 第 2 步：再用 rcases 拆开 hb，把 b 写成 2 * y\n  -- 第 3 步：用 exact 说明新的 k 取 x + y\n  sorry\n',
      solution:
        '-- Even n 表示「n 是偶数」：存在某个自然数 k，使 n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\ntheorem even_plus_even (a b : Nat) (ha : Even a) (hb : Even b) :\n    Even (a + b) := by\n  -- 拆开 ha：把 a 替换成 2 * x\n  rcases ha with ⟨x, rfl⟩\n  -- 拆开 hb：把 b 替换成 2 * y\n  rcases hb with ⟨y, rfl⟩\n  -- 目标变成 Even (2 * x + 2 * y)，新的 k 取 x + y\n  -- 剩下的等式 2 * x + 2 * y = 2 * (x + y) 交给 grind\n  exact ⟨x + y, by grind⟩\n',
      tactics: [
        {
          label: '⚡ 自动流：grind 收尾',
          insert:
            'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\ntheorem even_plus_even (a b : Nat) (ha : Even a) (hb : Even b) :\n    Even (a + b) := by\n  rcases ha with ⟨x, rfl⟩\n  rcases hb with ⟨y, rfl⟩\n  exact ⟨x + y, by grind⟩\n',
          description: '拆开两个偶数后，把剩下的乘法等式整段交给 grind。',
        },
        {
          label: '🛠️ 手工流：只写 rw',
          insert:
            'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\ntheorem even_plus_even (a b : Nat) (ha : Even a) (hb : Even b) :\n    Even (a + b) := by\n  rcases ha with ⟨x, rfl⟩\n  rcases hb with ⟨y, rfl⟩\n  exact ⟨x + y, by rw [Nat.mul_add]⟩\n',
          description: '不用自动化，只用一条乘法分配律 rw 把等式改写整齐。',
        },
        {
          label: 'λ 极客流：项式构造',
          insert:
            'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\ntheorem even_plus_even (a b : Nat) (ha : Even a) (hb : Even b) :\n    Even (a + b) :=\n  Exists.elim ha fun x hx =>\n    Exists.elim hb fun y hy =>\n      ⟨x + y, by rw [hx, hy, Nat.mul_add]⟩\n',
          description: '不写 by，直接用 Exists.elim 交出证明项，点亮类型论极客勋章。',
        },
      ],
    },
    'add-comm': {
      title: '3 + 4 和 4 + 3 为什么一样？',
      summary: '用一条已经证明过的交换律，把 a + 2 直接改写成 2 + a。',
      body: '把 3 个苹果和 4 个苹果放到一起，无论先数哪一堆，总数都是 7。这个「加法交换律」看似显然，数学上却需要证明。Lean 的 Init 已经替你证好了通用的版本，你只要学会调用它。',
      hint: '`Nat.add_comm a b` 的类型正是 `a + b = b + a`。出招卡分别展示 omega、rw 和直接给出证明项三种写法。',
      starter:
        '-- 目标：证明 a + 2 = 2 + a\n-- 这只是加法交换律的一个特例：Lean 的 Init 已经证好了通用版本\ntheorem add_two_swap (a : Nat) : a + 2 = 2 + a := by\n  -- rw 是 rewrite（改写）：把一条等式套到目标上\n  -- 这里用 Nat.add_comm，把 a + 2 改写成 2 + a\n  sorry\n',
      solution:
        '-- 参考解法：只调用一次已经证好的交换律\ntheorem add_two_swap (a : Nat) : a + 2 = 2 + a := by\n  -- Nat.add_comm 说 a + b = b + a；改写后两边相同，目标自动关闭\n  rw [Nat.add_comm]\n',
      tactics: [
        {
          label: '⚡ 自动流：omega',
          insert: 'theorem add_two_swap (a : Nat) : a + 2 = 2 + a := by\n  omega\n',
          description: '不点名任何引理，让 omega 自己看出两边相等。',
        },
        {
          label: '🛠️ 手工流：rw [Nat.add_comm]',
          insert: 'theorem add_two_swap (a : Nat) : a + 2 = 2 + a := by\n  rw [Nat.add_comm]\n',
          description: '明确调用交换律，把左边改写成右边。',
        },
        {
          label: 'λ 极客流：直接给证明项',
          insert: 'theorem add_two_swap (a : Nat) : a + 2 = 2 + a :=\n  Nat.add_comm a 2\n',
          description: '把 Nat.add_comm 的实例本身当作证明，完全不用 by。',
        },
      ],
    },
    'not-even-and-odd': {
      title: '一个数能同时是奇数和偶数吗？',
      summary: '用余数定义奇偶：同一个数除以 2 不可能既余 0 又余 1。',
      body: '一个整数要么是奇数，要么是偶数，不可能两边都占。这个「显然」的事实，恰好是练习反证法的好例子：先假设它同时成立，再让 Lean 发现矛盾。',
      hint: '先用 `intro` 拿进「同时成立」的假设，再用 `rcases` 拆成 n % 2 = 0 与 n % 2 = 1；把前者代进后者就得到 0 = 1。',
      starter:
        '-- Even n 表示「n 除以 2 余 0」\ndef Even (n : Nat) : Prop := n % 2 = 0\n-- Odd n 表示「n 除以 2 余 1」\ndef Odd (n : Nat) : Prop := n % 2 = 1\n\n-- ¬ P 读作「P 不成立」：先假设 P，再推出矛盾\n-- Even n ∧ Odd n 读作「n 既是偶数又是奇数」\ntheorem not_even_and_odd (n : Nat) : ¬ (Even n ∧ Odd n) := by\n  -- 第 1 步：intro h，把「假设它同时成立」拿进来\n  -- 第 2 步：rcases h，拆出 n % 2 = 0 与 n % 2 = 1\n  -- 第 3 步：同一个数除以 2 不可能同时余 0 和余 1\n  sorry\n',
      solution:
        '-- Even n 表示「n 除以 2 余 0」\ndef Even (n : Nat) : Prop := n % 2 = 0\n-- Odd n 表示「n 除以 2 余 1」\ndef Odd (n : Nat) : Prop := n % 2 = 1\n\ntheorem not_even_and_odd (n : Nat) : ¬ (Even n ∧ Odd n) := by\n  -- 假设「n 同时是偶数和奇数」\n  intro h\n  -- 拆成 n % 2 = 0 与 n % 2 = 1\n  rcases h with ⟨he, ho⟩\n  simp only [Even, Odd] at he ho\n  -- 把 he 代进 ho，得到 0 = 1\n  rw [he] at ho\n  -- 0 不可能等于 1\n  exact Nat.succ_ne_zero 0 ho.symm\n',
      tactics: [
        {
          label: '🛠️ 手工流：代换后收尾',
          insert:
            'def Even (n : Nat) : Prop := n % 2 = 0\ndef Odd (n : Nat) : Prop := n % 2 = 1\n\ntheorem not_even_and_odd (n : Nat) : ¬ (Even n ∧ Odd n) := by\n  intro h\n  rcases h with ⟨he, ho⟩\n  simp only [Even, Odd] at he ho\n  rw [he] at ho\n  exact Nat.succ_ne_zero 0 ho.symm\n',
          description: '把余 0 的等式代进余 1 的等式，再用 0 ≠ 1 结束。',
        },
        {
          label: '⚡ 自动流：omega 判矛盾',
          insert:
            'def Even (n : Nat) : Prop := n % 2 = 0\ndef Odd (n : Nat) : Prop := n % 2 = 1\n\ntheorem not_even_and_odd (n : Nat) : ¬ (Even n ∧ Odd n) := by\n  intro h\n  rcases h with ⟨he, ho⟩\n  simp only [Even, Odd] at he ho\n  rw [he] at ho\n  omega\n',
          description: '同样代换出 0 = 1，让 omega 直接说「这不可能」。',
        },
        {
          label: 'λ 极客流：一行项式',
          insert:
            'def Even (n : Nat) : Prop := n % 2 = 0\ndef Odd (n : Nat) : Prop := n % 2 = 1\n\ntheorem not_even_and_odd (n : Nat) : ¬ (Even n ∧ Odd n) :=\n  fun ⟨he, ho⟩ =>\n    Nat.succ_ne_zero 0\n      (Eq.trans (Eq.symm (show n % 2 = 0 from he)) (show n % 2 = 1 from ho)).symm\n',
          description: '用函数直接消费「同时成立」的证据，全程没有 by。',
        },
      ],
    },
    'double-induction': {
      title: '每步跨 2 级台阶，走 n 步后一定在 2n 级吗？',
      summary: '从 0 级开始，每步跨 2 级；用归纳法证明走 n 步后正好在 2n 级。',
      body: '站在 0 级台阶上，每步跨 2 级：走 1 步到 2，走 3 步到 6。对任意步数 n，位置都应该是 2n。这种「一步一步走」的规律，最适合用归纳法证明。',
      hint: '对 n 做归纳。n = 0 时两边都是 0；n + 1 时先展开一步得到 `double n + 2`，再用归纳假设替换 `double n`。',
      starter:
        '-- 自定义「上台阶」过程：走 0 步停在 0 级，每多走一步就上升 2 级\ndef double : Nat → Nat\n  | 0 => 0\n  | n + 1 => double n + 2\n\n-- 目标：走 n 步之后，位置正好是 2 * n\ntheorem double_eq_two_mul (n : Nat) : double n = 2 * n := by\n  -- 对 n 做归纳法：\n  --   起点 n = 0：double 0 = 0，右边 2 * 0 也算出 0，用 rfl\n  --   递推：假设 double n = 2 * n，去证 double (n + 1) = 2 * (n + 1)\n  sorry\n',
      solution:
        '-- 自定义「上台阶」过程：走 0 步停在 0 级，每多走一步就上升 2 级\ndef double : Nat → Nat\n  | 0 => 0\n  | n + 1 => double n + 2\n\ntheorem double_eq_two_mul (n : Nat) : double n = 2 * n := by\n  induction n with\n  | zero =>\n    -- 起点：两边都按定义算成 0\n    rfl\n  | succ n ih =>\n    -- 先展开一步：double (n + 1) = double n + 2\n    have h : double (n + 1) = double n + 2 := rfl\n    -- 用归纳假设 ih 把 double n 换成 2 * n\n    rw [h, ih]\n    -- 剩下的算术交给 omega\n    omega\n',
      tactics: [
        {
          label: '⚡ 自动流：归纳 + omega',
          insert:
            'def double : Nat → Nat\n  | 0 => 0\n  | n + 1 => double n + 2\n\ntheorem double_eq_two_mul (n : Nat) : double n = 2 * n := by\n  induction n with\n  | zero => rfl\n  | succ n ih =>\n    have h : double (n + 1) = double n + 2 := rfl\n    rw [h, ih]\n    omega\n',
          description: '标准归纳：起点 rfl，递推里展开一步再让 omega 收尾。',
        },
        {
          label: '🛠️ 手工流：只用 rw',
          insert:
            'def double : Nat → Nat\n  | 0 => 0\n  | n + 1 => double n + 2\n\ntheorem double_eq_two_mul (n : Nat) : double n = 2 * n := by\n  induction n with\n  | zero => rfl\n  | succ n ih =>\n    have h : double (n + 1) = double n + 2 := rfl\n    rw [h, ih, Nat.mul_succ]\n',
          description: '不调用自动化，用乘法分配律把 2 * (n + 1) 改写整齐。',
        },
        {
          label: 'λ 极客流：Nat.rec 项式',
          insert:
            'def double : Nat → Nat\n  | 0 => 0\n  | n + 1 => double n + 2\n\ntheorem double_eq_two_mul (n : Nat) : double n = 2 * n :=\n  @Nat.rec (fun n => double n = 2 * n)\n    rfl\n    (fun n ih => by\n      rw [show double (n + 1) = double n + 2 from rfl, ih, Nat.mul_succ])\n    n\n',
          description: '用自然数递归器直接写出证明项，不写 induction。',
        },
      ],
    },
    'nat-sub-trap': {
      title: '自然数减法满足 (a - b) + b = a 吗？',
      summary: '先减后加，看似一定回到原点；但自然数没有负数。请选择立场，用证明或反例定案。',
      body: '在整数里，先减后加必然回到原点；可自然数只有 0 和正数，规则未必照搬。你的直觉站哪一边？题干不告诉你答案——先选「我判它为真」试着证明，或选「我判它为假」亲手找一个翻车的例子。',
      hint: '如果判假：先让 b 比 a 大，看看 a - b 会变成什么。反例分支里只改两个 `abbrev` 的数字即可，上面的出招卡能直接填好。',
      starter:
        '-- 先在上方选择你的立场，再动手：\n--   ⚖️ 我判它为真 → 载入「尝试证明」模板\n--   🔨 我判它为假 → 载入「举反例」模板',
      solution:
        '-- 反例：a = 0，b = 1\n-- 因为 b > a，a - b 被截断成 0，所以 (a - b) + b = b ≠ a\nabbrev counter_a : Nat := 0\nabbrev counter_b : Nat := 1\n\n-- 裁判机自动验算你的反例（无需修改下方代码）：\ntheorem verdict_false : (counter_a - counter_b) + counter_b ≠ counter_a := by\n  decide\n',
      tactics: [
        {
          label: '🃏 填入反例 a=0, b=1',
          insert:
            '-- 反例：a = 0，b = 1\n-- 因为 b > a，a - b 被截断成 0，所以 (a - b) + b = b ≠ a\nabbrev counter_a : Nat := 0\nabbrev counter_b : Nat := 1\n\n-- 裁判机自动验算你的反例（无需修改下方代码）：\ntheorem verdict_false : (counter_a - counter_b) + counter_b ≠ counter_a := by\n  decide\n',
          description: '0 - 1 被截断成 0，于是左边是 1、右边是 0，反例成立。',
        },
        {
          label: '🃏 再试 a=1, b=2',
          insert:
            '-- 反例：a = 1，b = 2\n-- 因为 b > a，a - b 被截断成 0，所以 (a - b) + b = b ≠ a\nabbrev counter_a : Nat := 1\nabbrev counter_b : Nat := 2\n\n-- 裁判机自动验算你的反例（无需修改下方代码）：\ntheorem verdict_false : (counter_a - counter_b) + counter_b ≠ counter_a := by\n  decide\n',
          description: '换一组更大的数，同样因为 b > a 而截断，反例依然成立。',
        },
        {
          label: '🃏 再试 a=7, b=9',
          insert:
            '-- 反例：a = 7，b = 9\n-- 因为 b > a，a - b 被截断成 0，所以 (a - b) + b = b ≠ a\nabbrev counter_a : Nat := 7\nabbrev counter_b : Nat := 9\n\n-- 裁判机自动验算你的反例（无需修改下方代码）：\ntheorem verdict_false : (counter_a - counter_b) + counter_b ≠ counter_a := by\n  decide\n',
          description: '把两个数字拉大，验证反例不是偶然。',
        },
      ],
      verdictBranches: {
        trueStarter:
          '-- 自然数减法在「不够减」时会截断到 0\n-- 你判它为真：尝试证明它对所有自然数都成立\ntheorem verdict_true (a b : Nat) : (a - b) + b = a := by\n  sorry\n',
        falseStarter:
          '-- 填入你认为能让 (a - b) + b = a 翻车的两个自然数：\nabbrev counter_a : Nat := 5\nabbrev counter_b : Nat := 3\n\n-- 裁判机自动验算你的反例（无需修改下方代码）：\ntheorem verdict_false : (counter_a - counter_b) + counter_b ≠ counter_a := by\n  decide\n',
      },
    },
    'even-sum-split': {
      title: 'a + b 是偶数，a 和 b 就一定都是偶数吗？',
      summary: '和是偶数，加数就一定都是偶数吗？先别急着下结论，选立场后用证明或反例定案。',
      body: '4 + 6 = 10 是偶数，两个加数也都是偶数；这很容易让人以为「和偶 ⇒ 加数偶」。但直觉给出的规律，未必覆盖所有组合。题干不剧透真假——判真就尝试证明，判假就找出让结论翻车的两个数。',
      hint: '如果判假：两个奇数相加会得到什么？反例分支里只改两个 `abbrev` 的数字，`decide` 会自动验算。',
      starter:
        '-- 先在上方选择你的立场，再动手：\n--   ⚖️ 我判它为真 → 载入「尝试证明」模板\n--   🔨 我判它为假 → 载入「举反例」模板',
      solution:
        '-- 反例：a = 1，b = 1\n-- 两个奇数相加是偶数，但每个加数本身都不是偶数\ndef isEven (n : Nat) : Bool := n % 2 == 0\n\nabbrev counter_a : Nat := 1\nabbrev counter_b : Nat := 1\n\n-- 裁判机自动验算你的反例（无需修改下方代码）：\ntheorem verdict_false :\n    isEven (counter_a + counter_b) = true ∧\n      (isEven counter_a = false ∨ isEven counter_b = false) := by\n  decide\n',
      tactics: [
        {
          label: '🃏 填入反例 a=1, b=1',
          insert:
            '-- 反例：a = 1，b = 1\n-- 两个奇数相加是偶数，但每个加数本身都不是偶数\ndef isEven (n : Nat) : Bool := n % 2 == 0\n\nabbrev counter_a : Nat := 1\nabbrev counter_b : Nat := 1\n\n-- 裁判机自动验算你的反例（无需修改下方代码）：\ntheorem verdict_false :\n    isEven (counter_a + counter_b) = true ∧\n      (isEven counter_a = false ∨ isEven counter_b = false) := by\n  decide\n',
          description: '1 + 1 = 2 是偶数，但两个加数都是奇数。',
        },
        {
          label: '🃏 再试 a=3, b=3',
          insert:
            '-- 反例：a = 3，b = 3\n-- 两个奇数相加是偶数，但每个加数本身都不是偶数\ndef isEven (n : Nat) : Bool := n % 2 == 0\n\nabbrev counter_a : Nat := 3\nabbrev counter_b : Nat := 3\n\n-- 裁判机自动验算你的反例（无需修改下方代码）：\ntheorem verdict_false :\n    isEven (counter_a + counter_b) = true ∧\n      (isEven counter_a = false ∨ isEven counter_b = false) := by\n  decide\n',
          description: '换一对奇数，和仍然是偶数，反例依旧成立。',
        },
        {
          label: '🃏 再试 a=5, b=7',
          insert:
            '-- 反例：a = 5，b = 7\n-- 两个奇数相加是偶数，但每个加数本身都不是偶数\ndef isEven (n : Nat) : Bool := n % 2 == 0\n\nabbrev counter_a : Nat := 5\nabbrev counter_b : Nat := 7\n\n-- 裁判机自动验算你的反例（无需修改下方代码）：\ntheorem verdict_false :\n    isEven (counter_a + counter_b) = true ∧\n      (isEven counter_a = false ∨ isEven counter_b = false) := by\n  decide\n',
          description: '把数字拉大，验证反例不是偶然。',
        },
      ],
      verdictBranches: {
        trueStarter:
          '-- isEven n 用计算的方式判断 n 是否为偶数\ndef isEven (n : Nat) : Bool := n % 2 == 0\n\n-- 你判它为真：两个加数的和是偶数，是否足以推出两个加数都是偶数？\ntheorem verdict_true (a b : Nat) :\n    isEven (a + b) = true → isEven a = true ∧ isEven b = true := by\n  sorry\n',
        falseStarter:
          '-- isEven n 用计算的方式判断 n 是否为偶数\ndef isEven (n : Nat) : Bool := n % 2 == 0\n\n-- 填入你怀疑的两个加数：它们要满足「和是偶数，但至少一个不是偶数」\nabbrev counter_a : Nat := 2\nabbrev counter_b : Nat := 2\n\n-- 裁判机自动验算你的反例（无需修改下方代码）：\ntheorem verdict_false :\n    isEven (counter_a + counter_b) = true ∧\n      (isEven counter_a = false ∨ isEven counter_b = false) := by\n  decide\n',
      },
    },
    'double-negation': {
      title: '否定两次，命题会变回原样吗？',
      summary: '「不成立的不成立」到底等于成立，还是比成立更弱？先选立场，再让 Lean 给出裁决。',
      body: '生活中「我不是不同意」往往不等于「我同意」，语气、语境都会削弱双重否定。但逻辑里的「不成立的不成立」只关心真假本身。题干不告诉你是真命题还是假命题：判真就尝试一行证明，判假就去找一个能推翻它的命题。',
      hint: '如果判真：把「P 不成立」当作新假设，它会直接和已知的 P 冲突。三张出招卡分别展示分步、项式和自动写法。',
      starter:
        '-- 先在上方选择你的立场，再动手：\n--   ⚖️ 我判它为真 → 载入「尝试证明」模板\n--   🔨 我判它为假 → 载入「举反例」模板',
      solution:
        '-- 判真：P 成立时，「P 不成立」会直接与 h 冲突\n-- 把「P 不成立」拿进来，它其实是一个从 P 推出矛盾的函数\ntheorem verdict_true (P : Prop) (h : P) : ¬¬P := by\n  intro hn\n  exact hn h\n',
      tactics: [
        {
          label: '🛠️ 分步流：intro + exact',
          insert:
            '-- 判真：P 成立时，「P 不成立」会直接与 h 冲突\ntheorem verdict_true (P : Prop) (h : P) : ¬¬P := by\n  intro hn\n  exact hn h\n',
          description: '先把「P 不成立」拿进来，再把手里的 P 丢给它。',
        },
        {
          label: 'λ 极客流：一行函数',
          insert: 'theorem verdict_true (P : Prop) (h : P) : ¬¬P :=\n  fun hn => hn h\n',
          description: '整条证明就是一个把 h 交给否定假设的函数。',
        },
        {
          label: '⚡ 自动流：grind',
          insert: 'theorem verdict_true (P : Prop) (h : P) : ¬¬P := by\n  grind\n',
          description: '不解释步骤，让 grind 自己发现两条假设互相矛盾。',
        },
      ],
      verdictBranches: {
        trueStarter:
          '-- 你判它为真：只要 P 成立，说「P 不成立」本身就不成立\ntheorem verdict_true (P : Prop) (h : P) : ¬¬P := by\n  sorry\n',
        falseStarter:
          '-- 你判它为假：试着找出一个命题 P，使「否定两次」成立、但 P 本身不成立\n-- 如果找不到，就切回「⚖️ 我判它为真」\ntheorem verdict_false : ∃ P : Prop, ¬¬P ∧ ¬P := by\n  sorry\n',
      },
    },
    'clamp-contract': {
      title: '找出区间裁剪函数的契约漏洞',
      summary: 'clamp 声称结果总在 [lo, hi] 内，但它缺少 lo ≤ hi 的前提，分支也写反了。',
      body: '区间裁剪函数负责把 x 限制在 [lo, hi] 里：太小就抬到 lo，太大就压到 hi。骨架里的版本既没有要求 lo ≤ hi，又把两个分支的返回值写反了。你可以修正实现，也可以给定理补上前提，只要保留核心结论即可。',
      hint: '先补 `h : lo ≤ hi`，否则 lo = 5、hi = 1 时结论直接为假；再检查两个 if 分支是否分别返回 lo 和 hi。出招卡会直接载入修好的完整文件。',
      starter:
        '-- 区间裁剪：把 x 限制在 [lo, hi] 内\n-- 漏洞：没有要求 lo ≤ hi，而且两个分支的返回值写反了\ndef clamp (lo hi x : Nat) : Nat :=\n  if x < lo then hi else if hi < x then lo else x\n\n-- 目标：裁剪后的值始终落在区间内\ntheorem clamp_in_range (lo hi x : Nat) :\n    lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi := by\n  sorry\n',
      solution:
        '-- 修正分支：太小时返回 lo，太大时返回 hi\ndef clamp (lo hi x : Nat) : Nat :=\n  if x < lo then lo else if hi < x then hi else x\n\n-- 补上缺失的前提 h : lo ≤ hi，核心结论保持不变\ntheorem clamp_in_range (lo hi x : Nat) (h : lo ≤ hi) :\n    lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi := by\n  by_cases h1 : x < lo\n  · simp only [clamp, ite_eq_left h1]\n    exact ⟨Nat.le_refl lo, h⟩\n  · by_cases h2 : hi < x\n    · simp only [clamp, ite_eq_right h1, ite_eq_left h2]\n      exact ⟨h, Nat.le_refl hi⟩\n    · simp only [clamp, ite_eq_right h1, ite_eq_right h2]\n      constructor <;> omega\n',
      tactics: [
        {
          label: '🔧 修分支 + 补前提',
          insert:
            'def clamp (lo hi x : Nat) : Nat :=\n  if x < lo then lo else if hi < x then hi else x\n\ntheorem clamp_in_range (lo hi x : Nat) (h : lo ≤ hi) :\n    lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi := by\n  by_cases h1 : x < lo\n  · simp only [clamp, ite_eq_left h1]\n    exact ⟨Nat.le_refl lo, h⟩\n  · by_cases h2 : hi < x\n    · simp only [clamp, ite_eq_right h1, ite_eq_left h2]\n      exact ⟨h, Nat.le_refl hi⟩\n    · simp only [clamp, ite_eq_right h1, ite_eq_right h2]\n      constructor <;> omega\n',
          description: '把两个 if 分支换回 lo / hi，并补上 lo ≤ hi 的前提。',
        },
        {
          label: '🩹 用 split 拆 if',
          insert:
            'def clamp (lo hi x : Nat) : Nat :=\n  if x < lo then lo else if hi < x then hi else x\n\ntheorem clamp_in_range (lo hi x : Nat) (h : lo ≤ hi) :\n    lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi := by\n  unfold clamp\n  split\n  · exact ⟨Nat.le_refl lo, h⟩\n  · split\n    · exact ⟨h, Nat.le_refl hi⟩\n    · omega\n',
          description: '展开 clamp 后让 split 自动分成三段，再分别处理。',
        },
        {
          label: '⚡ 自动流：simp 拆完再 omega',
          insert:
            'def clamp (lo hi x : Nat) : Nat :=\n  if x < lo then lo else if hi < x then hi else x\n\ntheorem clamp_in_range (lo hi x : Nat) (h : lo ≤ hi) :\n    lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi := by\n  unfold clamp\n  by_cases h1 : x < lo\n  · simp [h1, h]\n  · by_cases h2 : hi < x\n    · simp [h1, h2, h]\n    · simp [h1, h2]\n      omega\n',
          description: '用 simp 配合分支假设展开目标，最后交给 omega。',
        },
      ],
    },
    'budget-withdraw': {
      title: '修复账户扣款的余额守恒漏洞',
      summary:
        'withdraw 声称扣完再加回一定等于原余额，但它既把减法写成了加法，又漏掉了 amount ≤ balance 的前提。',
      body: '数字钱包的扣款函数本来应该在余额充足时返回 balance - amount，却被粗心写成了 balance + amount（越扣钱越多！）。更隐蔽的是，定理本身也没有要求 amount ≤ balance，自然数透支截断到 0 后照样守恒不了。像排查线上故障一样：修好扣款公式、补上前提，同时保持核心守恒结论不变。',
      hint: '先把 `withdraw` 分支里的 `balance + amount` 改回 `balance - amount`，再给定理参数加上 `(h : amount ≤ balance)`；展开 `withdraw` 后用 `ite_eq_left h` 与 `Nat.sub_add_cancel h`（或 `omega`）收尾。',
      starter:
        '-- 钱包扣款：当余额够扣时本应扣减 amount，但下面错写成了加法\n-- 漏洞：1) if 分支错写成 balance + amount  2) 定理漏掉了 (h : amount ≤ balance) 前提\ndef withdraw (balance amount : Nat) : Nat :=\n  if amount ≤ balance then balance + amount else balance\n\n-- 目标：扣款后加回 amount 仍然等于原余额（请保留核心等式结论）\ntheorem withdraw_conserves (balance amount : Nat) :\n    withdraw balance amount + amount = balance := by\n  sorry\n',
      solution:
        '-- 修复实现：余额充足时返回 balance - amount\ndef withdraw (balance amount : Nat) : Nat :=\n  if amount ≤ balance then balance - amount else balance\n\n-- 补上前提 (h : amount ≤ balance)，核心结论保持不变\ntheorem withdraw_conserves (balance amount : Nat) (h : amount ≤ balance) :\n    withdraw balance amount + amount = balance := by\n  unfold withdraw\n  rw [ite_eq_left h]\n  omega\n',
      tactics: [
        {
          label: '⚡ 自动流：展开 + omega',
          insert:
            'def withdraw (balance amount : Nat) : Nat :=\n  if amount ≤ balance then balance - amount else balance\n\ntheorem withdraw_conserves (balance amount : Nat) (h : amount ≤ balance) :\n    withdraw balance amount + amount = balance := by\n  unfold withdraw\n  rw [ite_eq_left h]\n  omega\n',
          description: '先把减法与前提修好，展开 withdraw 并代入条件 h 后交给 omega 收尾。',
        },
        {
          label: '🛠️ 手工流：split 分支',
          insert:
            'def withdraw (balance amount : Nat) : Nat :=\n  if amount ≤ balance then balance - amount else balance\n\ntheorem withdraw_conserves (balance amount : Nat) (h : amount ≤ balance) :\n    withdraw balance amount + amount = balance := by\n  unfold withdraw\n  split\n  · exact Nat.sub_add_cancel h\n  · contradiction\n',
          description:
            '不用自动化：用 split 拆开 if，再用 Nat.sub_add_cancel 和 contradiction 分别收尾。',
        },
        {
          label: 'λ 极客流：一行项式',
          insert:
            'def withdraw (balance amount : Nat) : Nat :=\n  if amount ≤ balance then balance - amount else balance\n\ntheorem withdraw_conserves (balance amount : Nat) (h : amount ≤ balance) :\n    withdraw balance amount + amount = balance :=\n  Eq.trans (congrArg (· + amount) (show withdraw balance amount = balance - amount from ite_eq_left h))\n    (Nat.sub_add_cancel h)\n',
          description: '不用 by，直接组合 ite_eq_left、congrArg 与 Nat.sub_add_cancel 交出证明项。',
        },
      ],
    },
    'collatz-bounty': {
      title: '考拉兹 3n + 1 猜想悬赏',
      summary: '铜牌和银牌可以当场证完；传说层的完整猜想至今无人解决。',
      body: '考拉兹规则很简单：偶数折半，奇数变成 3n + 1。猜想说，从任何大于 0 的自然数出发，反复执行都会回到 1。铜牌只验证一个具体例子，银牌证明一整族偶数都会折半，传说层才是完整猜想。完成铜牌或银牌即可点亮本关。',
      hint: '铜牌直接 decide 算两步；银牌先展开 collatzStep，再用 omega 说明 2 * (n + 1) 除以 2 就是 n + 1。传说层留作悬赏，不需要写出证明。',
      starter:
        '-- 考拉兹过程：偶数折半，奇数乘 3 加 1\ndef collatzStep (n : Nat) : Nat :=\n  if n % 2 = 0 then n / 2 else 3 * n + 1\n\n-- 从 n 出发，走 k 步是否到达 1\ndef collatzReach (n : Nat) : Nat → Prop\n  | 0 => n = 1\n  | k + 1 => collatzReach (collatzStep n) k\n\n-- 🥉 铜牌：两步之内，6 会变成 10\ntheorem tier_bronze : collatzStep (collatzStep 6) = 10 := by\n  sorry\n\n-- 🥈 银牌：任何偶数 2 * (n + 1) 一步折半到 n + 1\ntheorem tier_silver (n : Nat) : collatzStep (2 * (n + 1)) = n + 1 := by\n  sorry\n\n-- 👑 传说：所有大于 0 的自然数最终都会走到 1（考拉兹猜想，至今未解）\ntheorem tier_legend : ∀ n : Nat, n ≠ 0 → ∃ k : Nat, collatzReach n k := by\n  sorry\n',
      solution:
        '-- 考拉兹过程：偶数折半，奇数乘 3 加 1\ndef collatzStep (n : Nat) : Nat :=\n  if n % 2 = 0 then n / 2 else 3 * n + 1\n\n-- 从 n 出发，走 k 步是否到达 1\ndef collatzReach (n : Nat) : Nat → Prop\n  | 0 => n = 1\n  | k + 1 => collatzReach (collatzStep n) k\n\n-- 🥉 铜牌：6 → 3 → 10，交给编译器逐步算完\ntheorem tier_bronze : collatzStep (collatzStep 6) = 10 := by\n  decide\n\n-- 🥈 银牌：2 * (n + 1) 是偶数，折半后回到 n + 1\ntheorem tier_silver (n : Nat) : collatzStep (2 * (n + 1)) = n + 1 := by\n  unfold collatzStep\n  have hmod : (2 * (n + 1)) % 2 = 0 := by omega\n  rw [ite_eq_left hmod]\n  omega\n\n-- 👑 传说层是完整猜想，作为悬赏保留，标准解法不尝试证明它\n',
      tactics: [
        {
          label: '🏅 一键点亮铜牌 + 银牌',
          insert:
            '-- 考拉兹过程：偶数折半，奇数乘 3 加 1\ndef collatzStep (n : Nat) : Nat :=\n  if n % 2 = 0 then n / 2 else 3 * n + 1\n\n-- 从 n 出发，走 k 步是否到达 1\ndef collatzReach (n : Nat) : Nat → Prop\n  | 0 => n = 1\n  | k + 1 => collatzReach (collatzStep n) k\n\ntheorem tier_bronze : collatzStep (collatzStep 6) = 10 := by\n  decide\n\ntheorem tier_silver (n : Nat) : collatzStep (2 * (n + 1)) = n + 1 := by\n  unfold collatzStep\n  have hmod : (2 * (n + 1)) % 2 = 0 := by omega\n  rw [ite_eq_left hmod]\n  omega\n',
          description: '铜牌交给 decide，银牌展开一步后交给 omega，两枚一起拿下。',
        },
        {
          label: '🥉 只拿铜牌',
          insert:
            '-- 考拉兹过程：偶数折半，奇数乘 3 加 1\ndef collatzStep (n : Nat) : Nat :=\n  if n % 2 = 0 then n / 2 else 3 * n + 1\n\n-- 从 n 出发，走 k 步是否到达 1\ndef collatzReach (n : Nat) : Nat → Prop\n  | 0 => n = 1\n  | k + 1 => collatzReach (collatzStep n) k\n\ntheorem tier_bronze : collatzStep (collatzStep 6) = 10 := by\n  decide\n',
          description: '只验证 6 → 3 → 10 这个具体例子，银牌留给自己。',
        },
        {
          label: '🥈 只拿银牌',
          insert:
            '-- 考拉兹过程：偶数折半，奇数乘 3 加 1\ndef collatzStep (n : Nat) : Nat :=\n  if n % 2 = 0 then n / 2 else 3 * n + 1\n\n-- 从 n 出发，走 k 步是否到达 1\ndef collatzReach (n : Nat) : Nat → Prop\n  | 0 => n = 1\n  | k + 1 => collatzReach (collatzStep n) k\n\ntheorem tier_silver (n : Nat) : collatzStep (2 * (n + 1)) = n + 1 := by\n  unfold collatzStep\n  have hmod : (2 * (n + 1)) % 2 = 0 := by omega\n  rw [ite_eq_left hmod]\n  omega\n',
          description: '跳过铜牌，直接证明所有偶数 2 * (n + 1) 一步折半。',
        },
      ],
    },
    'goldbach-bounty': {
      title: '哥德巴赫猜想悬赏',
      summary:
        '铜牌验证 4 = 2 + 2、10 = 3 + 7；银牌证明无穷偶数族可拆成两个偶数；传说层是完整猜想。',
      body: '哥德巴赫猜想说：每个不小于 4 的偶数都能写成两个素数之和。4 = 2 + 2、10 = 3 + 7 都是小例子；银牌证明每个偶数都能拆成两个偶数之和，这一步是猜想证明里最基本的骨架。传说层给出完整陈述，至今无人解决。',
      hint: '铜牌用 decide 让编译器试除 2、3、7；银牌把 2 * (n + 1) 拆成 2 与 2 * n，两个加数都显然为偶数。',
      starter:
        '-- Even n 表示「n 是偶数」：存在某个自然数 k，使 n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n-- 只用试除法的素数判定：n 是否有 2 .. n-1 之间的因子\ndef hasProperDivisor (n : Nat) : Nat → Bool\n  | 0 => false\n  | 1 => false\n  | d + 2 => if n % (d + 2) = 0 then true else hasProperDivisor n (d + 1)\n\ndef isPrime (n : Nat) : Bool :=\n  decide (2 ≤ n) && !hasProperDivisor n (n - 1)\n\n-- 🥉 铜牌：4 = 2 + 2、10 = 3 + 7，且它们都是素数\ntheorem tier_bronze :\n    isPrime 2 = true ∧ isPrime 3 = true ∧ isPrime 7 = true ∧\n      4 = 2 + 2 ∧ 10 = 3 + 7 := by\n  sorry\n\n-- 🥈 银牌：每个偶数 2 * (n + 1) 都能拆成两个偶数之和\ntheorem tier_silver (n : Nat) :\n    ∃ a b : Nat, 2 * (n + 1) = a + b ∧ Even a ∧ Even b := by\n  sorry\n\n-- 👑 传说：每个不小于 4 的偶数都是两个素数之和（哥德巴赫猜想）\ntheorem tier_legend :\n    ∀ n : Nat, 4 ≤ n → Even n →\n      ∃ p q : Nat, isPrime p = true ∧ isPrime q = true ∧ n = p + q := by\n  sorry\n',
      solution:
        '-- Even n 表示「n 是偶数」：存在某个自然数 k，使 n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n-- 只用试除法的素数判定：n 是否有 2 .. n-1 之间的因子\ndef hasProperDivisor (n : Nat) : Nat → Bool\n  | 0 => false\n  | 1 => false\n  | d + 2 => if n % (d + 2) = 0 then true else hasProperDivisor n (d + 1)\n\ndef isPrime (n : Nat) : Bool :=\n  decide (2 ≤ n) && !hasProperDivisor n (n - 1)\n\n-- 🥉 铜牌：让编译器逐项验证素数与两个分解\ntheorem tier_bronze :\n    isPrime 2 = true ∧ isPrime 3 = true ∧ isPrime 7 = true ∧\n      4 = 2 + 2 ∧ 10 = 3 + 7 := by\n  decide\n\n-- 🥈 银牌：2 * (n + 1) = 2 + 2 * n，两个加数都是偶数\ntheorem tier_silver (n : Nat) :\n    ∃ a b : Nat, 2 * (n + 1) = a + b ∧ Even a ∧ Even b := by\n  refine ⟨2, 2 * n, by omega, ⟨1, rfl⟩, ⟨n, rfl⟩⟩\n\n-- 👑 传说层是完整猜想，作为悬赏保留，标准解法不尝试证明它\n',
      tactics: [
        {
          label: '🏅 一键点亮铜牌 + 银牌',
          insert:
            '-- Even n 表示「n 是偶数」：存在某个自然数 k，使 n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n-- 只用试除法的素数判定：n 是否有 2 .. n-1 之间的因子\ndef hasProperDivisor (n : Nat) : Nat → Bool\n  | 0 => false\n  | 1 => false\n  | d + 2 => if n % (d + 2) = 0 then true else hasProperDivisor n (d + 1)\n\ndef isPrime (n : Nat) : Bool :=\n  decide (2 ≤ n) && !hasProperDivisor n (n - 1)\n\ntheorem tier_bronze :\n    isPrime 2 = true ∧ isPrime 3 = true ∧ isPrime 7 = true ∧\n      4 = 2 + 2 ∧ 10 = 3 + 7 := by\n  decide\n\ntheorem tier_silver (n : Nat) :\n    ∃ a b : Nat, 2 * (n + 1) = a + b ∧ Even a ∧ Even b := by\n  refine ⟨2, 2 * n, by omega, ⟨1, rfl⟩, ⟨n, rfl⟩⟩\n',
          description: '铜牌让 decide 试除，银牌拆成 2 与 2 * n，两枚一起拿下。',
        },
        {
          label: '🥉 只拿铜牌',
          insert:
            '-- Even n 表示「n 是偶数」：存在某个自然数 k，使 n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n-- 只用试除法的素数判定：n 是否有 2 .. n-1 之间的因子\ndef hasProperDivisor (n : Nat) : Nat → Bool\n  | 0 => false\n  | 1 => false\n  | d + 2 => if n % (d + 2) = 0 then true else hasProperDivisor n (d + 1)\n\ndef isPrime (n : Nat) : Bool :=\n  decide (2 ≤ n) && !hasProperDivisor n (n - 1)\n\ntheorem tier_bronze :\n    isPrime 2 = true ∧ isPrime 3 = true ∧ isPrime 7 = true ∧\n      4 = 2 + 2 ∧ 10 = 3 + 7 := by\n  decide\n',
          description: '只验证 4 = 2 + 2 与 10 = 3 + 7 的素性，银牌留给自己。',
        },
        {
          label: '🥈 只拿银牌',
          insert:
            '-- Even n 表示「n 是偶数」：存在某个自然数 k，使 n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n-- 只用试除法的素数判定：n 是否有 2 .. n-1 之间的因子\ndef hasProperDivisor (n : Nat) : Nat → Bool\n  | 0 => false\n  | 1 => false\n  | d + 2 => if n % (d + 2) = 0 then true else hasProperDivisor n (d + 1)\n\ndef isPrime (n : Nat) : Bool :=\n  decide (2 ≤ n) && !hasProperDivisor n (n - 1)\n\ntheorem tier_silver (n : Nat) :\n    ∃ a b : Nat, 2 * (n + 1) = a + b ∧ Even a ∧ Even b := by\n  refine ⟨2, 2 * n, by omega, ⟨1, rfl⟩, ⟨n, rfl⟩⟩\n',
          description: '跳过铜牌，直接证明每个偶数都能拆成两个偶数。',
        },
      ],
    },
  },
  towerFloors: {
    f1: {
      monsterName: '镜像史莱姆',
      title: '1F · 镜像秒杀：rfl',
      premise: '第一层热身！史莱姆左右两边本来就相等（2 + 2 = 4），打出一张 rfl 直接一击秒杀。',
      initialGoals: ['主目标'],
      hints: [
        '目标是 2 + 2 = 4，先看左右两边是否已经相等。',
        '不需要拆前提，找一张「直接收尾」的牌。',
        '打出 rfl，一击秒杀史莱姆。',
      ],
      deck: [
        {
          label: '两边已相等，直接收尾',
          hint: '自反性公理：化简后两边一模一样时一刀秒。',
        },
        {
          label: '拆出「如果…」的前提',
          hint: '只有目标里有 → 才能拆出新假设。',
        },
      ],
      unlocks: 'rfl · 镜像斩',
    },
    f2: {
      monsterName: '替身哥布林',
      title: '2F · 武器代换：rw [h]',
      premise:
        '哥布林躲在未知数 x 与 y 背后！你手里有 hx : x = 3 和 hy : y = 2 两张代换卷轴，把它们全替换进去就能让 3 + 2 = 5 自动闭合。',
      initialGoals: ['主目标'],
      hints: [
        '目标里还有未知数 x 与 y，先想办法把它们换成常数。',
        'hx 负责把 x 换成 3，hy 负责把 y 换成 2，顺序可以交换。',
        '依次打出 rw [hx] 与 rw [hy]。',
      ],
      deck: [
        {
          label: '把 x 替换成 3',
          hint: '用等式 hx 把目标里的 x 换成已知常数 3。',
        },
        {
          label: '把 y 替换成 2',
          hint: '用等式 hy 把目标里的 y 换成已知常数 2。',
        },
        {
          label: '尝试直接收尾',
          hint: '未知数还没替换完时，两边并不定义相等。',
        },
      ],
      unlocks: 'rw [h] · 替身代换',
    },
    f3: {
      monsterName: '反转魔像',
      title: '3F · 反向破盾：rw [← h]',
      premise:
        '目标是 a = c，可手里的盾牌是 b = a 和 b = c！目标里根本没有 b，正向 rw 会打空——必须使用「反向代换 ←」把 a 变成 b！',
      initialGoals: ['主目标'],
      hints: [
        '目标 a = c 里没有 b，正向 rw 找不到入口。',
        '用 ← 反向代换先把 a 改写成 b，再正向把 b 改成 c。',
        '先 rw [← h1]，再 rw [h2]。',
      ],
      deck: [
        {
          label: '反向代换：把 a 换回 b',
          hint: '← 把等式 h1 右边的 a 替换成左边的 b。',
        },
        {
          label: '正向代换：把 b 换成 c',
          hint: '把目标里的 b 替换成 c。',
        },
        {
          label: '反向代换：把 c 换回 b',
          hint: '← 把等式 h2 右边的 c 替换成左边的 b。',
        },
        {
          label: '正向代换：把 b 换成 a',
          hint: '注意：目标 a = c 里当前根本没有 b！',
        },
      ],
      unlocks: 'rw [← h] · 镜像逆转',
    },
    f4: {
      monsterName: '契约守卫',
      title: '4F · 推理连击：intro + apply',
      premise:
        '遇到「如果 P 那么 R」（P → R）了！先用 intro 把假设 P 收入背包，再用 apply 沿推理链条一步步倒推到已知的 hp。',
      initialGoals: ['主目标'],
      hints: [
        '目标是 P → R，先用 intro 把前提 P 收进背包。',
        '沿着 hqr 从 R 倒推到 Q，再沿着 hpq 从 Q 倒推到 P。',
        'intro hp → apply hqr → apply hpq → exact hp。',
      ],
      deck: [
        {
          label: '收下前提 P 到背包',
          hint: '剥开 P → R，把 P 变成已知假设 hp : P。',
        },
        {
          label: '倒推：要证 R 先证 Q',
          hint: '既然 Q → R，只要改证 Q 就行。',
        },
        {
          label: '倒推：要证 Q 先证 P',
          hint: '既然 P → Q，只要改证 P 就行。',
        },
        {
          label: '交出背包里的 hp',
          hint: '当目标就是 P 且背包已有 hp : P 时一击必杀。',
        },
      ],
      unlocks: 'intro / apply · 推理锁链',
    },
    f5: {
      monsterName: '双盾分裂怪',
      title: '5F · 劈裂双盾：constructor',
      premise:
        'Boss 举起了「且（∧）」双护盾 Q ∧ P！打出 constructor 把它当场劈成两只小怪（先破 Q、再破 P），顺序错一招就会被反伤格挡！',
      initialGoals: ['双盾合体'],
      hints: [
        '目标 Q ∧ P 是一面合取双盾，需要左右分别证明。',
        '用 constructor 劈开双盾，锁定顺序是先左 Q 后右 P。',
        'constructor → exact hq → exact hp。',
      ],
      deck: [
        {
          label: '劈开 Q ∧ P 成两个子目标',
          hint: '合取 ∧ 需要左右两边分别攻破。',
        },
        {
          label: '交出 hq 击碎目标 Q',
          hint: '只能用来命中当前锁定的 Q 目标。',
        },
        {
          label: '交出 hp 击碎目标 P',
          hint: '只能用来命中当前锁定的 P 目标。',
        },
      ],
      unlocks: 'constructor · 分裂斩',
    },
    f6: {
      monsterName: '钱包印钞王',
      title: '6F · 终局算术核弹：unfold + omega',
      premise:
        '终极 Boss！safeWithdraw 把扣款函数包了一层。先用 unfold 剥开函数定义露出真面目，再祭出线性算术核弹 omega（或精确引理）一发清场！',
      initialGoals: ['守恒契约'],
      hints: [
        'safeWithdraw 把减法包在外壳里，先剥开函数定义。',
        '展开后露出 balance - amount，再交给线性算术或标准消去引理。',
        'unfold safeWithdraw → omega（或 exact Nat.sub_add_cancel h）。',
      ],
      deck: [
        {
          label: '展开 safeWithdraw 函数外壳',
          hint: '让目标直接暴露出 balance - amount。',
        },
        {
          label: '算术核弹：线性整数/自然数求解',
          hint: '在展开之后结合 h : amount ≤ balance 直接证死！',
        },
        {
          label: '精确引理：Nat.sub_add_cancel h',
          hint: '展开后也可以用标准库减加消去引理一击收尾。',
        },
        {
          label: '尝试直接 rfl',
          hint: '带有前提 h 的自然数减法消去不是纯定义化简。',
        },
      ],
      unlocks: 'omega · 算术终结技',
    },
    f7: {
      monsterName: '存在幽灵',
      title: '7F · 存在与否定：refine + decide',
      premise:
        '幽灵要求你证明「存在一个自然数 k，使 k + 4 = 7 且 k ≠ 4」。先用 refine 交出见证 k = 3，再分别击破合取的左右两半！',
      initialGoals: ['存在契约'],
      hints: [
        '∃ 目标先给 k 选满足条件的见证。',
        'k = 3 满足 k + 4 = 7 且 k ≠ 4。',
        'refine ⟨3, ?_⟩ → constructor → rfl → decide。',
      ],
      deck: [
        {
          label: '交出存在量词见证 k = 3',
          hint: 'refine 用具体见证 3 替换 ∃ 目标。',
        },
        {
          label: '劈开合取 ∧ 成两个子目标',
          hint: '先证 k + 4 = 7，再证 ¬ (k = 4)。',
        },
        {
          label: 'rfl 关闭 3 + 4 = 7',
          hint: '两边都按定义算成 7。',
        },
        {
          label: 'decide 判定 3 ≠ 4',
          hint: '有限可判定命题直接交给内核计算。',
        },
      ],
      unlocks: 'refine / decide · 存在判定',
    },
    f8: {
      monsterName: '归纳树妖',
      title: '8F · 结构归纳：induction + rw',
      premise:
        '树妖把 towerTriple 藏进了递归年轮！对 n 做结构归纳：零起点直接 rfl，后继步展开一步并用归纳假设 ih 与 Nat.mul_succ 收尾。',
      initialGoals: ['归纳阶梯'],
      hints: [
        '对任意自然数 n 做结构归纳。',
        'induction n with 分出 zero 与 succ；起点 rfl。',
        'induction n with → | zero => rfl → | succ n ih => have h : towerTriple (n + 1) = towerTriple n + 3 := rfl; rw [h, ih, Nat.mul_succ]。',
      ],
      deck: [
        {
          label: '对 n 发起结构归纳',
          hint: '拆成 zero 与 succ 两支，后者自带归纳假设 ih。',
        },
        {
          label: '零起点：两边都算成 0',
          hint: 'towerTriple 0 与 3 * 0 都化简为 0。',
        },
        {
          label: '后继步：展开一步再代换 ih',
          hint: '用 h 展开 towerTriple，再 rw [ih, Nat.mul_succ] 闭合两边。',
        },
      ],
      unlocks: 'induction · 归纳阶梯',
    },
    f9: {
      monsterName: '归并链蛇',
      title: '9F · 列表归并：List.length + 归纳',
      premise:
        '链蛇把两串数字缠在一起！证明合并 towerMerge xs ys 后的长度等于两边长度之和：对 xs 做结构归纳，小心展开 towerMerge 与 List.length_cons。',
      initialGoals: ['长度守恒'],
      hints: [
        '列表长度等式：对第一个列表 xs 归纳。',
        'nil 分支用 simp [towerMerge] 化简；cons 分支展开 towerMerge 与 List.length_cons。',
        'induction xs with → | nil => simp [towerMerge] → | cons x xs ih => simp only [towerMerge, List.length_cons]; rw [ih]; omega。',
      ],
      deck: [
        {
          label: '对列表 xs 发起结构归纳',
          hint: '列表只有 nil 与 cons 两种构造子。',
        },
        {
          label: '空表分支：化简两边为 ys.length',
          hint: 'simp [towerMerge] 展开定义并消去 0 + ys.length。',
        },
        {
          label: '非空分支：展开定义并用 ih',
          hint: '展开后把 ih 代入，再由 omega 整理加法结合。',
        },
      ],
      unlocks: 'List 归纳 · 长度守恒',
    },
    f10: {
      monsterName: '判定神谕',
      title: '10F · Prop 与可判定性：by_cases',
      premise:
        '神谕要你在任意可判定命题 P 上证明排中律 P ∨ ¬ P。用 Decidable P 把命题按真假分情况，两支分别交出对应的析取项。',
      initialGoals: ['排中契约'],
      hints: [
        '要证 P ∨ ¬ P，先按 P 分情况。',
        'by_cases h : P 会产生 h : P 与 h : ¬ P 两支。',
        'by_cases h : P → · exact Or.inl h → · exact Or.inr h。',
      ],
      deck: [
        {
          label: '按 P 是否成立分两支',
          hint: '依赖 [Decidable P] 自动判定并给出两支假设。',
        },
        {
          label: '左支：有 h : P，交 Or.inl h',
          hint: '直接命中析取的左边 P。',
        },
        {
          label: '右支：有 h : ¬ P，交 Or.inr h',
          hint: '直接命中析取的右边 ¬ P。',
        },
      ],
      unlocks: 'by_cases · 可判定性',
    },
    f11: {
      monsterName: '代数大法师',
      title: '11F · 经典代数：分配律展开',
      premise:
        '大法师抛出 (a + b) * (a + b) 的展开式！先用 Nat.add_mul 拆开外层加法，再用两次 Nat.mul_add 展开乘法，最后让 grind 整理加法次序。',
      initialGoals: ['平方展开'],
      hints: [
        '先把左边乘积的外层加法拆开。',
        'Nat.add_mul 拆 (a + b) * (a + b)，再用两次 Nat.mul_add 展开两个乘积。',
        'rw [Nat.add_mul] → rw [Nat.mul_add, Nat.mul_add] → grind。',
      ],
      deck: [
        {
          label: '用 Nat.add_mul 拆外层加法',
          hint: '把 (a + b) * c 改写成 a * c + b * c。',
        },
        {
          label: '两次 Nat.mul_add 展开乘法',
          hint: '把 a * (x + y) 与 b * (x + y) 各拆开一次。',
        },
        {
          label: 'grind 整理加法次序与结合',
          hint: '展开后只是加法重排，交给 grind 自动闭合。',
        },
      ],
      unlocks: '分配律 · 代数展开',
    },
    f12: {
      monsterName: '塔顶泰坦',
      title: '12F · 塔顶总 Boss：存在 + 合取 + 算术',
      premise:
        '塔顶泰坦把三道终极考验缝进一条定理：先交出见证 k = n + 1，再劈开合取分别用 rfl 与 omega 终结！',
      initialGoals: ['塔顶契约'],
      hints: [
        '目标为 ∃：先为 k 选一个见证。',
        '取 k = n + 1；第一半靠 rfl，第二半交给 omega。',
        'refine ⟨n + 1, ?_⟩ → constructor → rfl → omega。',
      ],
      deck: [
        {
          label: '交出见证 k = n + 1',
          hint: 'refine 用 n + 1 替换存在量词目标。',
        },
        {
          label: '劈开合取 ∧',
          hint: '先证 n + 1 = n + 1，再证线性等式。',
        },
        {
          label: 'rfl 关闭自反等式',
          hint: 'n + 1 = n + 1 直接成立。',
        },
        {
          label: 'omega 终结线性算术',
          hint: '2 * (n + 1) = n + n + 2 是线性恒等式。',
        },
      ],
      unlocks: 'refine / omega · 塔顶制霸',
    },
  },
  towerRules: {
    'f1.rfl': {
      message: '💥 暴击！2 + 2 化简为 4，两边相等一击秒杀！',
    },
    'f1.intro_hp': {
      message: '🛡️ 格挡：目标 2 + 2 = 4 不是「→」蕴含式，intro 没地方拆！',
    },
    'f2.rw_hx': {
      message: '⚔️ 命中！x 已被替换为 3，哥布林破去半盾！',
      mismatchMessage: '🛡️ 打空：目标里已经没有 x 了，试试还没用上的 hy！',
      winMessage: '💥 连击终结！3 + 2 = 5 由 rw 自动合拢，哥布林倒下！',
    },
    'f2.rw_hy': {
      message: '⚔️ 命中！y 已被替换为 2，哥布林破去半盾！',
      mismatchMessage: '🛡️ 打空：目标里已经没有 y 了，试试还没用上的 hx！',
      winMessage: '💥 连击终结！3 + 2 = 5 由 rw 自动合拢，哥布林倒下！',
    },
    'f2.rfl': {
      message: '🛡️ 格挡：目标里还留着未知数，先用 rw 把 hx / hy 代进去！',
    },
    'f3.rw_rev_h1': {
      message: '⚔️ 反向命中！a 变成 b，目标变为 b = c，马上用 h2 收尾！',
      mismatchMessage: '🛡️ 打空：当前目标里已经没有 a！',
      winMessage: '💥 破盾秒杀！反向代换直接凑出 b = b！',
    },
    'f3.rw_h2': {
      message: '⚔️ 命中：b 替换为 c。',
      mismatchMessage: '🛡️ 格挡！目标 a = c 里没有 b，正向 rw [h2] 找不到入口，试试 ← 反向代换！',
      winMessage: '💥 完美桥接！b 换成 c 后左右相等，魔像碎裂！',
    },
    'f3.rw_rev_h2': {
      message: '⚔️ 反向命中！c 变成 b，再用 ← h1 把 a 也变成 b！',
      mismatchMessage: '🛡️ 打空：当前目标里已经没有 c！',
      winMessage: '💥 破盾秒杀！反向代换凑出 b = b！',
    },
    'f3.rw_h1': {
      message: '⚔️ 命中：b 替换为 a。',
      mismatchMessage: '🛡️ 格挡！目标 a = c 里没有 b，正向 rw [h1] 打空了！',
      winMessage: '💥 完美桥接！b 换成 a 后左右相等，魔像碎裂！',
    },
    'f4.intro_hp': {
      message: '⚔️ 收入囊中！假设 hp : P 已进背包，目标缩成 R！',
      mismatchMessage: '🛡️ 已经剥开过前提 P 了，接下来该用 apply 倒推！',
    },
    'f4.apply_hqr': {
      message: '⚔️ 倒推成功！要证 R 先证 Q！',
      mismatchMessage: '🛡️ hqr 的结论是 R，当前目标不是 R（先把外层 P → 拿进来或检查当前目标）！',
    },
    'f4.apply_hpq': {
      message: '⚔️ 逼近终局！目标已经缩成 P，亮出背包里的 hp！',
      mismatchMessage: '🛡️ hpq 的结论是 Q，当前还够不到 Q（先用 apply hqr 把 R 变成 Q）！',
    },
    'f4.exact_hp': {
      message: '💥 推理链闭合！hp 精准穿透契约守卫！',
      mismatchMessage: '🛡️ 目标还不是 P（或背包还没拿到 hp : P），先完成前面步骤！',
    },
    'f5.constructor': {
      message: '⚔️ 双盾劈裂！Hydra 分裂成左盾 Q 与右盾 P，先击破左盾 Q！',
      mismatchMessage: '🛡️ 护盾已经劈开啦，直接击破剩余小盾牌！',
      goals: ['① 左护盾（先破）', '② 右护盾（待机）'],
    },
    'f5.exact_hq': {
      message: '⚔️ 左盾 Q 击碎！自动锁定最后一面右盾 P！',
      mismatchMessage: '🛡️ 格挡！先用 constructor 劈裂双盾（或当前锁定的不是 Q）！',
      winMessage: '💥 全部护盾清零！',
    },
    'f5.exact_hp': {
      message: '⚔️ P 击破！',
      mismatchMessage: '🛡️ 先用 constructor 把 Q ∧ P 劈成两个子目标！',
      winMessage: '💥 右盾 P 碎裂！双盾分裂怪彻底通关！',
      mismatchByTarget: ['🛡️ 打歪了！当前锁定的是左盾 Q，hp 只能破 P！'],
    },
    'f6.unfold_withdraw': {
      message: '⚔️ 剥开外壳！露出 (balance - amount) + amount = balance，快上核弹 omega！',
      mismatchMessage: '🛡️ 已经展开过 safeWithdraw 啦，直接上算术终结技！',
    },
    'f6.omega': {
      message: '💥 终极 Boss 击破！钱包余额守恒已在数学上永久证死！',
      mismatchMessage:
        '🛡️ 被函数外壳挡住了！omega 看不穿 safeWithdraw 的定义，先出 unfold safeWithdraw！',
    },
    'f6.exact_sub_add_cancel': {
      message: '💥 终极 Boss 击破！钱包余额守恒已在数学上永久证死！',
      mismatchMessage:
        '🛡️ 被函数外壳挡住了！omega 看不穿 safeWithdraw 的定义，先出 unfold safeWithdraw！',
    },
    'f6.rfl': {
      message: '🛡️ rfl 破不了带条件 h 的减法消去，展开后用 omega 或 Nat.sub_add_cancel h！',
    },
    'f7.use_witness': {
      message: '⚔️ 见证已就位，劈开合取！',
    },
    'f7.constructor': {
      message: '⚔️ 合取劈开！',
      goals: ['① 加法等式', '② 不等式'],
    },
    'f7.rfl': {
      message: '⚔️ 等式闭合！',
    },
    'f7.decide': {
      message: '💥 存在幽灵破盾！',
    },
    'f8.induction_nat': {
      message: '⚔️ 归纳展开！',
      goals: ['① 零起点', '② 后继步'],
    },
    'f8.nat_zero': {
      message: '⚔️ 零起点闭合！',
    },
    'f8.nat_succ': {
      message: '💥 归纳树妖倒下！',
    },
    'f9.induction_list': {
      message: '⚔️ 列表归纳展开！',
      goals: ['① 空表分支', '② 非空分支'],
    },
    'f9.list_nil': {
      message: '⚔️ 空表闭合！',
    },
    'f9.list_cons': {
      message: '💥 归并链蛇解开！',
    },
    'f10.by_cases_prop': {
      message: '⚔️ 按 P 分情况！',
      goals: ['① 假设 P 成立', '② 假设 ¬ P 成立'],
    },
    'f10.or_left': {
      message: '⚔️ 左支闭合！',
    },
    'f10.or_right': {
      message: '💥 排中律证毕！',
    },
    'f11.rw_add_mul': {
      message: '⚔️ 外层加法拆开！',
    },
    'f11.rw_mul_add': {
      message: '⚔️ 乘法展开完毕！',
    },
    'f11.grind': {
      message: '💥 代数大法师倒下！',
    },
    'f12.use_boss_witness': {
      message: '⚔️ 见证 n + 1 已交出！',
    },
    'f12.constructor': {
      message: '⚔️ 合取劈开！',
      goals: ['① 自反等式', '② 线性算术'],
    },
    'f12.rfl': {
      message: '⚔️ 自反等式闭合！',
    },
    'f12.omega': {
      message: '💥 塔顶泰坦倒下！',
    },
  },
};
