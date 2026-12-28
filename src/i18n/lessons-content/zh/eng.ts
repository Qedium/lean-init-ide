import type { LessonPage } from '../../types';

export const lessonsZhEng: LessonPage[] = [
  {
    slug: 'eng-hashmap',
    track: 'eng',
    navTitle: '23 · HashMap 存在性证明',
    title: '告别 KeyNotFound 与运行期 Panic：HashMap 的编译期存在性证明',
    lead: '把「这个 key 一定在表里」从一句注释，变成编译器能检查的证明。',
    requires: ['std'],
    blocks: [
      {
        kind: 'p',
        text: '后端代码里最常见的运行期事故之一，是 `map.get(key)` 拿到空值后继续用，最后在很远的地方 panic。Lean 的 `HashMap` 允许你随身携带一条 `k ∈ m` 的证明，取值时直接把它交给编译器。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是 `k ∈ m.insert k v`。`∈` 在 HashMap 上就是「contains 返回 true」；`⊢` 上面暂时没有假设，所以第一步是把插入和成员关系对应起来。',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\ndef scores : HashMap String Nat :=\n  (∅ : HashMap String Nat).insert "alice" 90 |>.insert "bob" 85\n\n#check scores',
      },
      {
        kind: 'p',
        text: '`scores["alice"]?` 用的是安全取值：返回 `Option`，不会 panic。先跑一眼，确认插入后能查到。',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\ndef scores : HashMap String Nat :=\n  (∅ : HashMap String Nat).insert "alice" 90 |>.insert "bob" 85\n\n#eval scores["alice"]?',
      },
      {
        kind: 'p',
        text: '插完立刻查自己，结果一定是 `some v`。这条引理是后面所有「插入后一定存在」证明的地基。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ (m.insert k v)[k]? = some v\nsimp 展开 HashMap 的查找与插入规则\n条件 k == k 为真，目标关闭',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\ntheorem lookup_after_insert (m : HashMap Nat Nat) (k v : Nat) :\n    (m.insert k v)[k]? = some v := by\n  simp',
      },
      {
        kind: 'p',
        text: '成员关系也能直接证：`k ∈ m.insert k v` 成立，因为插入的 key 一定在结果里。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ k ∈ m.insert k v\nrw [HashMap.mem_insert]\n目标变成 k = k ∨ k ∈ m\n左边直接成立',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\ntheorem mem_after_insert (m : HashMap Nat Nat) (k v : Nat) :\n    k ∈ m.insert k v := by\n  simp [HashMap.mem_insert]',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），先给 `mem_after_insert` 填上 `HashMap.mem_insert`，再在 `lookup_after_insert` 里误用 `HashMap.mem_insert` 代替 `HashMap.getElem?_insert_self`，看 Lean 为什么说类型对不上。成员关系和查找结果不是同一回事。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么不直接用 get! ？',
        text: '`m[k]!` 在 key 不存在时会 panic，只是把运行期风险藏得更深。先证明 `k ∈ m`，再用 `m[k]` 或携带证明的取值方式，才能把风险前移到编译期。',
      },
      {
        kind: 'p',
        text: "把 `k ∈ m` 写进函数签名，取值时用 `m[k]'h`：编译器要求每个调用点都先交出成员证明，`KeyNotFound` 这类运行期 panic 在类型检查阶段就没了。",
      },
      {
        kind: 'code',
        code: "import Std.Data.HashMap\n\nopen Std\n\ndef safeGet (m : HashMap Nat Nat) (k : Nat) (h : k ∈ m) : Nat := m[k]'h\n\ndef scores : HashMap Nat Nat := (∅ : HashMap Nat Nat).insert 1 42\n\nexample : safeGet scores 1 (by simp [scores]) = 42 := by\n  simp [safeGet, scores]",
      },
      {
        kind: 'note',
        text: '一句话带走：先证 `k ∈ m`，再取值；让「不可能发生」变成类型系统里的事实。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `k ∈ m.insert k v`，然后试着证明插入后 `(m.insert k v)[k]? = some v`。',
      hint: '成员关系用 `simp [HashMap.mem_insert]`；查找结果用 `simp` 就能关闭。注意两条定理说的不是同一件事。',
      hints: [
        '思路方向：第一条定理关心键是否存在（`∈`），第二条关心查找返回值（`[k]?`），分别调用对应的插入引理。',
        '关键策略：`mem_after_insert` 用 `simp [HashMap.mem_insert]`；`lookup_after_insert` 直接 `simp`。',
        '完整写法：`mem_after_insert` 填 `simp [HashMap.mem_insert]`，`lookup_after_insert` 填 `simp`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'import Std.Data.HashMap\n\nopen Std\n\ntheorem mem_after_insert (m : HashMap Nat Nat) (k v : Nat) :\n    k ∈ m.insert k v := by\n  sorry\n\ntheorem lookup_after_insert (m : HashMap Nat Nat) (k v : Nat) :\n    (m.insert k v)[k]? = some v := by\n  sorry\n',
    },
  },
  {
    slug: 'eng-bitvec',
    track: 'eng',
    navTitle: '24 · 位运算与溢出防线',
    title: '位运算与整数溢出防线：BitVec / UInt64 边界验证',
    lead: '面向系统、协议、加密与合约开发者：让「这个掩码对所有输入都成立」变成定理。',
    blocks: [
      {
        kind: 'p',
        text: '写协议解析时，你会用 `x & 0xFF` 取低八位，用 `a + b` 拼长度字段。单元测试只能试几个值；Lean 可以证明这两类操作对所有输入都成立，或者明确要求你交出「不会溢出」的证明。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是位向量等式或溢出条件。位向量可以看成一排固定宽度的布尔值，`⊢` 上面是你已经拿到的宽度和边界假设。',
      },
      {
        kind: 'code',
        code: 'example (x : BitVec 8) : x &&& 0xFF#8 = x := by\n  apply BitVec.eq_of_toNat_eq\n  have h255 : (0xFF#8).toNat = 255 := by decide\n  rw [BitVec.toNat_and, h255]\n  have hpow : (255 : Nat) = 2 ^ 8 - 1 := by rfl\n  rw [hpow, Nat.and_two_pow_sub_one_eq_mod, Nat.mod_eq_of_lt x.isLt]',
      },
      {
        kind: 'p',
        text: '`x &&& 0xFF#8 = x`：8 位向量和全 1 掩码按位与，还是它自己。证明先转成自然数，再用「与 `2^8 - 1` 取与等于取模」的引理。',
      },
      { kind: 'code', code: 'example (x : BitVec 8) : x ||| 0#8 = x := by\n  ext i\n  simp' },
      {
        kind: 'p',
        text: '`x ||| 0#8 = x`：和全 0 按位或，什么也不改。这条用逐位展开 `ext i` 就能收掉。',
      },
      { kind: 'code', code: 'example : (0xF0 : BitVec 8) &&& 0x0F = 0 := by\n  decide' },
      {
        kind: 'p',
        text: '具体数值的掩码计算可以直接 `decide`：编译器会把所有位算一遍，确认 `0xF0 &&& 0x0F` 确实是 0。',
      },
      {
        kind: 'code',
        code: 'example (a b : UInt32) (h : a.toNat + b.toNat < 2^32) :\n    (a + b).toNat = a.toNat + b.toNat := by\n  rw [UInt32.toNat_add, Nat.mod_eq_of_lt h]',
      },
      {
        kind: 'p',
        text: '溢出防线：如果 `a.toNat + b.toNat < 2^32`，那么 `a + b` 不会回绕，`toNat` 和普通加法一致。这条证明就是「长度字段拼接不会溢出」的编译期保单。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ (a + b).toNat = a.toNat + b.toNat\nrw [UInt32.toNat_add]：把 UInt32 加法转成 Nat 加法再取模\nrw [Nat.mod_eq_of_lt h]：用 h 说明没有超过 2^32，取模是恒等\n目标关闭',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），把 `no_overflow` 里的溢出条件 `h` 改成 `a.toNat + b.toNat < 2^16`，看证明是否还能过；再把 `UInt32` 换成 `UInt8`，体会宽度对边界的影响。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么不用 bv_decide？',
        text: '`bv_decide` 会把位向量问题编成 SAT 再求解，遇到大宽度或复杂表达式时在浏览器 WASM 里可能很慢甚至超时。本站课程改用 `decide`、`rw` 和 `Nat` 引理，结果一样可检查，但更可控。',
      },
      {
        kind: 'note',
        text: '一句话带走：位掩码恒等式可以逐位证或转成 Nat 证；溢出防护要把「不超过宽度」写成显式前提。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `no_overflow`：32 位加法在 `a.toNat + b.toNat < 2^32` 时不会回绕。',
      hint: '`rw [UInt32.toNat_add, Nat.mod_eq_of_lt h]`；先确认 `h` 的方向和 `Nat.mod_eq_of_lt` 需要的条件一致。',
      hints: [
        '思路方向：`UInt32` 加法会对 `2^32` 取模，条件 `h` 正好保证取模不改变结果。',
        '关键策略：先用 `UInt32.toNat_add` 把加法转为自然数加法取模，再用 `Nat.mod_eq_of_lt h` 去掉取模。',
        '完整写法：`rw [UInt32.toNat_add, Nat.mod_eq_of_lt h]`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'theorem no_overflow (a b : UInt32) (h : a.toNat + b.toNat < 2^32) :\n    (a + b).toNat = a.toNat + b.toNat := by\n  sorry\n',
    },
  },
  {
    slug: 'eng-rbmap',
    track: 'eng',
    navTitle: '25 · 有序树 TreeMap',
    title: '不只是玩具链表：有序树 TreeMap 实战',
    lead: '工业级 `O(log n)` 有序映射，插入后查找的正确性也能写成定理。',
    requires: ['std'],
    blocks: [
      {
        kind: 'p',
        text: '`HashMap` 查找快，但遍历顺序不稳定；需要按 key 排序输出时，你会换 `TreeMap`（红黑树）。`Std.TreeMap` 就是 Lean 标准库里的有序映射，插入和查找都是对数复杂度。',
      },
      {
        kind: 'note',
        text: '说明：本站的 Batteries 分包没有携带 `Batteries.Data.RBMap`，所以这门课用标准库的 `Std.TreeMap`。两者的接口和证明套路基本一致；在本地完整工具链里，把 import 换成 `Batteries.Data.RBMap` 即可。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是「插入后马上查」的等式。`⊢` 上面是树的比较函数和已有内容；证明只需要展开插入规则。',
      },
      {
        kind: 'code',
        code: 'import Std.Data.TreeMap\n\nopen Std\n\ndef prices : TreeMap Nat String compare :=\n  TreeMap.empty.insert 3 "c" |>.insert 1 "a" |>.insert 2 "b"\n\n#check prices\n#check @TreeMap.getElem?_erase_self',
      },
      {
        kind: 'p',
        text: '先建一棵小树并查一个 key。`#eval` 会按比较函数找到对应节点，输出 `some "b"`。',
      },
      {
        kind: 'code',
        code: 'import Std.Data.TreeMap\n\nopen Std\n\ndef prices : TreeMap Nat String compare :=\n  TreeMap.empty.insert 3 "c" |>.insert 1 "a" |>.insert 2 "b"\n\n#eval prices.get? 2',
      },
      {
        kind: 'p',
        text: '插入 `k` 后立刻查 `k`，一定拿到刚插入的 `v`。这条定理对任意树、任意 key 都成立，和树的平衡细节无关。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ (t.insert k v)[k]? = some v\nsimp 展开 TreeMap 的 getElem? 与 insert\n比较 k k 得到相等，目标关闭',
      },
      {
        kind: 'code',
        code: 'import Std.Data.TreeMap\n\nopen Std\n\ntheorem tree_lookup_after_insert (t : TreeMap Nat Nat compare) (k v : Nat) :\n    (t.insert k v)[k]? = some v := by\n  simp',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），把 `tree_erase_self` 里的 `t.erase k` 换成 `t.insert k k`，看 `(t.insert k k)[k]?` 为什么从 `none` 变成了 `some k`。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'TreeMap 和 HashMap 怎么选？',
        text: '只看单点查找，`HashMap` 平均更快；需要按 key 顺序遍历、范围查询、稳定输出时，`TreeMap` 更合适。两者的「插入后能查到」证明套路几乎一样，差别在底层结构。',
      },
      {
        kind: 'note',
        text: '一句话带走：`TreeMap` 用比较函数维持顺序；插入后查自己，永远能查到。',
      },
    ],
    exercise: {
      title: '练习',
      body: '正文已证插入后查找的定理 `tree_lookup_after_insert`；练习请你证明删除自己的 key 后查不到：`tree_erase_self`。',
      hint: '直接 `simp` 就会自动调用 `TreeMap.getElem?_erase_self` 化简成 `none = none`。',
      hints: [
        '思路方向：从 `TreeMap` 删除键 `k` 后再查询同一个键 `k`，结果必然为 `none`。',
        '关键策略：`simp` 会自动命中 `TreeMap.getElem?_erase_self` 引理。',
        '完整写法：`simp`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'import Std.Data.TreeMap\n\nopen Std\n\ntheorem tree_erase_self (t : TreeMap Nat Nat compare) (k : Nat) :\n    (t.erase k)[k]? = none := by\n  sorry\n',
    },
  },
  {
    slug: 'eng-array-bounds',
    track: 'eng',
    navTitle: '26 · 消除数组越界',
    title: '消除数组越界：把 `i < arr.size` 写进函数签名',
    lead: '把边界条件从运行期 if 检查，前移到函数签名和证明里。',
    prerequisites: ['rw', 'rfl', 'Array'],
    blocks: [
      {
        kind: 'p',
        text: '数组越界是后端和系统代码的经典事故：`arr[i]` 在 `i >= size` 时直接崩。Lean 的 `Array` 提供带下标的取值，也提供把「下标合法」作为参数的版本；只要签名里有 `i < arr.size`，调用者就必须先证明这一点。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是「安全取值一定拿得到值」。`⊢` 上面是 `h : i < arr.size`，这就是裁判认可的边界证据。',
      },
      {
        kind: 'code',
        code: 'theorem getElem?_eq_some {α} (arr : Array α) (i : Nat) (h : i < arr.size) :\n    arr[i]? = some arr[i] :=\n  Array.getElem?_eq_getElem (xs := arr) (i := i) h',
      },
      {
        kind: 'p',
        text: '`getElem?_eq_some` 把「下标合法」翻译成「安全取值返回 `some`」。它不是运行时检查，而是一条对任意数组都成立的定理。',
      },
      {
        kind: 'code',
        code: 'theorem getElem?_eq_some {α} (arr : Array α) (i : Nat) (h : i < arr.size) :\n    arr[i]? = some arr[i] :=\n  Array.getElem?_eq_getElem (xs := arr) (i := i) h\n\ntheorem getElem?_isSome (arr : Array Nat) (i : Nat) (h : i < arr.size) :\n    (arr[i]?).isSome = true := by\n  rw [getElem?_eq_some arr i h]\n  rfl',
      },
      {
        kind: 'p',
        text: '有了上一条，`isSome` 也一定是 `true`：先重写成 `some arr[i]`，再 `rfl`。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ (arr[i]?).isSome = true\nrw [getElem?_eq_some arr i h]：把安全取值换成 some arr[i]\n目标变成 (some arr[i]).isSome = true\nrfl 收尾',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），把 `getElem?_isSome` 里的 `h : i < arr.size` 改成 `h : i ≤ arr.size`，看哪一步开始过不去。边界放宽一格，证明立刻失效。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么不用 get! ？',
        text: '`arr[i]!` 越界会 panic，和 `HashMap` 的 `get!` 一样，只是把风险推迟到运行期。带 `i < arr.size` 的取值把检查交给调用者，编译器帮你确保每个调用点都做过检查。',
      },
      {
        kind: 'note',
        text: '一句话带走：把 `i < arr.size` 写进签名，让越界在编译期就过不去。',
      },
    ],
    exercise: {
      title: '练习',
      body: '证明 `getElem?_isSome`：下标合法 `h : i < arr.size` 时 `arr[i]?` 一定是 `some`。本关可用工具箱：`Array.getElem?_eq_getElem (xs := arr) (i := i) h : arr[i]? = some arr[i]`。',
      hint: '先用 `Array.getElem?_eq_getElem (xs := arr) (i := i) h` 改写，再 `rfl`。',
      hints: [
        '思路方向：目标是 `(arr[i]?).isSome = true`，只要先把 `arr[i]?` 重写成 `some arr[i]`，`isSome` 就会自动化简成 `true`。',
        '可用标准库引理：`rw [Array.getElem?_eq_getElem (xs := arr) (i := i) h]`（用具名参数把数组 `arr` 和下标证明 `h` 传给它）。',
        '完整两行证明：`rw [Array.getElem?_eq_getElem (xs := arr) (i := i) h]` 换行写 `rfl`。',
      ],
      cta: '在编辑器中动手',
      starter:
        '-- 本关可用工具箱：Array.getElem?_eq_getElem (xs := arr) (i := i) h : arr[i]? = some arr[i]\ntheorem getElem?_isSome (arr : Array Nat) (i : Nat) (h : i < arr.size) :\n    (arr[i]?).isSome = true := by\n  sorry\n',
    },
  },
  {
    slug: 'eng-state-machine',
    track: 'eng',
    navTitle: '27 · 状态机与账本守恒',
    title: '状态机与账本守恒：用 HashMap 验证核心业务不变量',
    lead: '用 `structure` 和 `HashMap` 建一个极简账本，证明任意合法转账下总余额守恒。',
    requires: ['std'],
    blocks: [
      {
        kind: 'p',
        text: '支付系统最怕「转着转着钱多了或少了」。单元测试只能跑几笔转账；我们把账本写成 `HashMap`，把 `transfer` 写成状态转移函数，再证明「总余额守恒」对所有合法输入都成立。',
      },
      {
        kind: 'p',
        text: '右侧 `⊢` 下面是守恒等式。`⊢` 上面有 `h : src ≠ dst`（两个账户不同）和 `hbal : amt ≤ balance m src`（余额够扣），这两条就是「合法转账」的定义。',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\nabbrev Ledger := HashMap Nat Nat\n\ndef balance (m : Ledger) (k : Nat) : Nat := m.getD k 0\n\n#eval balance (∅ : Ledger) 1',
      },
      {
        kind: 'p',
        text: '账本就是一个 `HashMap Nat Nat`，`balance` 用 `getD` 读取，缺失的账户按 0 处理。',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\nabbrev Ledger := HashMap Nat Nat\n\ndef balance (m : Ledger) (k : Nat) : Nat := m.getD k 0\n\ndef transfer (m : Ledger) (src dst amt : Nat) : Ledger :=\n  (m.insert src (balance m src - amt)).insert dst (balance m dst + amt)\n\n#eval balance (transfer (∅ : Ledger) 1 2 10) 2',
      },
      {
        kind: 'p',
        text: '`transfer` 先从源账户扣钱，再给目标账户加钱。注意用的是 `Nat` 减法：余额不足时会截断到 0，所以后面必须显式假设 `amt ≤ balance m src`。',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\nabbrev Ledger := HashMap Nat Nat\n\ndef balance (m : Ledger) (k : Nat) : Nat := m.getD k 0\n\ndef transfer (m : Ledger) (src dst amt : Nat) : Ledger :=\n  (m.insert src (balance m src - amt)).insert dst (balance m dst + amt)\n\ntheorem balance_src_after_transfer (m : Ledger) (src dst amt : Nat) (h : src ≠ dst) :\n    balance (transfer m src dst amt) src = balance m src - amt := by\n  simp [transfer, balance, HashMap.getD_insert, h.symm]',
      },
      {
        kind: 'p',
        text: '先证「源账户扣完之后就是旧余额减 amt」。这一步只需要展开插入和查找规则，再用 `src ≠ dst` 排除查错账户。',
      },
      {
        kind: 'code',
        code: "import Std.Data.HashMap\n\nopen Std\n\nabbrev Ledger := HashMap Nat Nat\n\ndef balance (m : Ledger) (k : Nat) : Nat := m.getD k 0\n\ndef transfer (m : Ledger) (src dst amt : Nat) : Ledger :=\n  (m.insert src (balance m src - amt)).insert dst (balance m dst + amt)\n\ntheorem total_conserved (m : Ledger) (src dst amt : Nat) (h : src ≠ dst)\n    (hbal : amt ≤ balance m src) :\n    balance (transfer m src dst amt) src + balance (transfer m src dst amt) dst\n      = balance m src + balance m dst := by\n  simp [transfer, balance, HashMap.getD_insert, h.symm]\n  have hbal' : amt ≤ m.getD src 0 := hbal\n  rw [← Nat.add_assoc, Nat.add_right_comm, Nat.sub_add_cancel hbal']",
      },
      {
        kind: 'p',
        text: '再证总余额守恒：源账户减去 amt，目标账户加上 amt，两边一抵消，总和不变。',
      },
      {
        kind: 'goal',
        text: '证明开始：⊢ balance (transfer m src dst amt) src + balance (transfer m src dst amt) dst\n        = balance m src + balance m dst\nsimp 展开 transfer、balance 和 getD_insert，用 h.symm 排除同账户\n目标变成 (balance m src - amt) + (balance m dst + amt) = ...\n用加法结合律和 Nat.sub_add_cancel hbal 收尾',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\nabbrev Ledger := HashMap Nat Nat\n\ndef balance (m : Ledger) (k : Nat) : Nat := m.getD k 0\n\ndef transfer (m : Ledger) (src dst amt : Nat) : Ledger :=\n  (m.insert src (balance m src - amt)).insert dst (balance m dst + amt)\n\ntheorem balance_nonneg (m : Ledger) (k : Nat) : 0 ≤ balance m k := Nat.zero_le _',
      },
      {
        kind: 'p',
        text: '余额非负是 `Nat` 自带的：它没有负数。这里把它也写成一条定理，提醒读者「选 Nat 而不是 Int」本身就是一个业务决定。',
      },
      {
        kind: 'note',
        text: '在编辑器中试改：点击「在编辑器中动手」（上方代码块只读），删掉 `balance_other_after_transfer` 里的 `hs : other ≠ src`，看守恒证明在哪一步断掉；再把 `balance` 的返回类型从 `Nat` 换成 `Int`，观察「余额非负」是否还需要额外证明。',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: '为什么不用一个 total 字段？',
        text: '真正的账本通常还会有审计总额字段，但那是冗余数据：它必须和所有账户余额保持一致，维护成本更高。这里选择从账户余额推导总额，证明一次守恒，就不需要额外同步。',
      },
      {
        kind: 'note',
        text: '一句话带走：状态机的不变量要写成定理；合法转移的前提（不同账户、余额够扣）要显式写进签名。',
      },
    ],
    exercise: {
      title: '练习',
      body: '除了 `total_conserved`，账本还有一个等价关键不变量：转账不能改写第三方账户。请证明 `balance_other_after_transfer`。',
      hint: '展开 `transfer`、`balance` 与 `HashMap.getD_insert`，用 `hs.symm` 和 `hd.symm` 排除掉 `src` 与 `dst` 即可：`simp [transfer, balance, HashMap.getD_insert, hs.symm, hd.symm]`。',
      hints: [
        '思路方向：账户 `other` 既不是转出方 `src` 也不是转入方 `dst`，连续两次 `insert` 都不会覆盖它的余额。',
        '关键策略：展开 `transfer` 与 `balance`，借助 `HashMap.getD_insert` 以及不等前提 `hs.symm`、`hd.symm` 简化。',
        '完整写法：`simp [transfer, balance, HashMap.getD_insert, hs.symm, hd.symm]`。',
      ],
      cta: '在编辑器中动手',
      starter:
        'import Std.Data.HashMap\n\nopen Std\n\nabbrev Ledger := HashMap Nat Nat\n\ndef balance (m : Ledger) (k : Nat) : Nat := m.getD k 0\n\ndef transfer (m : Ledger) (src dst amt : Nat) : Ledger :=\n  (m.insert src (balance m src - amt)).insert dst (balance m dst + amt)\n\ntheorem balance_other_after_transfer (m : Ledger) (src dst other amt : Nat)\n    (hs : other ≠ src) (hd : other ≠ dst) :\n    balance (transfer m src dst amt) other = balance m other := by\n  sorry\n',
    },
  },
];
