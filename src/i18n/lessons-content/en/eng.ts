import type { LessonPage } from '../../types';

export const lessonsEnEng: LessonPage[] = [
  {
    slug: 'eng-hashmap',
    track: 'eng',
    navTitle: '23 · HashMap membership',
    title: 'No more KeyNotFound: compile-time HashMap membership',
    lead: 'Turn “this key is definitely present” from a comment into a proof the compiler checks.',
    requires: ['std'],
    blocks: [
      {
        kind: 'p',
        text: 'One of the most common production crashes is calling `map.get(key)`, getting nothing, and panicking somewhere far away. Lean’s `HashMap` lets you carry a proof of `k ∈ m`, so the lookup can hand that proof to the compiler.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is `k ∈ m.insert k v`. On a HashMap, `∈` means “contains returns true”; there are no assumptions above the line yet, so the first step is to connect insertion with membership.',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\ndef scores : HashMap String Nat :=\n  (∅ : HashMap String Nat).insert "alice" 90 |>.insert "bob" 85\n\n#check scores',
      },
      {
        kind: 'p',
        text: '`scores["alice"]?` is the safe lookup: it returns an `Option` and never panics. Run it once to confirm the inserted key can be found.',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\ndef scores : HashMap String Nat :=\n  (∅ : HashMap String Nat).insert "alice" 90 |>.insert "bob" 85\n\n#eval scores["alice"]?',
      },
      {
        kind: 'p',
        text: 'Looking up a key immediately after inserting it always returns `some v`. This lemma is the foundation for every “inserted keys exist” proof.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ (m.insert k v)[k]? = some v\nsimp unfolds the HashMap lookup and insert rules\nThe condition k == k is true, so the goal closes',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\ntheorem lookup_after_insert (m : HashMap Nat Nat) (k v : Nat) :\n    (m.insert k v)[k]? = some v := by\n  simp',
      },
      {
        kind: 'p',
        text: 'Membership is also direct: `k ∈ m.insert k v` holds because the inserted key is definitely in the result.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ k ∈ m.insert k v\nrw [HashMap.mem_insert]\nGoal becomes k = k ∨ k ∈ m\nThe left side holds immediately',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\ntheorem mem_after_insert (m : HashMap Nat Nat) (k v : Nat) :\n    k ∈ m.insert k v := by\n  simp [HashMap.mem_insert]',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, fill `mem_after_insert` with `HashMap.mem_insert`, then try using `HashMap.mem_insert` in place of `HashMap.getElem?_insert_self` in `lookup_after_insert` and read why the lemma types do not match. Membership and lookup results are different statements.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why not just use get! ?',
        text: '`m[k]!` panics when the key is missing, which just hides the runtime risk deeper. Prove `k ∈ m` first, then use `m[k]` or a lookup that carries the proof, and the risk moves to compile time.',
      },
      {
        kind: 'p',
        text: "Put `k ∈ m` in the function signature and fetch with `m[k]'h`: the compiler demands a membership proof at every call site, so `KeyNotFound`-style runtime panics disappear during type checking.",
      },
      {
        kind: 'code',
        code: "import Std.Data.HashMap\n\nopen Std\n\ndef safeGet (m : HashMap Nat Nat) (k : Nat) (h : k ∈ m) : Nat := m[k]'h\n\ndef scores : HashMap Nat Nat := (∅ : HashMap Nat Nat).insert 1 42\n\nexample : safeGet scores 1 (by simp [scores]) = 42 := by\n  simp [safeGet, scores]",
      },
      {
        kind: 'note',
        text: 'One takeaway: prove `k ∈ m` before looking up; make “cannot happen” a fact in the type system.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `k ∈ m.insert k v`, then prove `(m.insert k v)[k]? = some v`.',
      hint: 'Use `simp [HashMap.mem_insert]` for membership and plain `simp` for the lookup. The two theorems do not say the same thing.',
      hints: [
        'Strategy: the first theorem proves key membership (`∈`) and the second proves lookup (`[k]?`); use the matching `HashMap` lemma.',
        'Key tactic: `mem_after_insert` uses `simp [HashMap.mem_insert]`; `lookup_after_insert` closes with `simp`.',
        'Full proof: fill `simp [HashMap.mem_insert]` in `mem_after_insert`, and `simp` in `lookup_after_insert`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'import Std.Data.HashMap\n\nopen Std\n\ntheorem mem_after_insert (m : HashMap Nat Nat) (k v : Nat) :\n    k ∈ m.insert k v := by\n  sorry\n\ntheorem lookup_after_insert (m : HashMap Nat Nat) (k v : Nat) :\n    (m.insert k v)[k]? = some v := by\n  sorry\n',
    },
  },
  {
    slug: 'eng-bitvec',
    track: 'eng',
    navTitle: '24 · Bit operations and overflow',
    title: 'Bit operations and overflow guards: BitVec & UInt64',
    lead: 'For systems, protocol, crypto and smart-contract developers: prove a mask works for every input, not just the ones in your test.',
    blocks: [
      {
        kind: 'p',
        text: 'When parsing a protocol you use `x & 0xFF` to take the low byte, and `a + b` to combine length fields. A unit test tries a few values; Lean can prove these operations work for every input, or demand an explicit “no overflow” proof.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is a bit-vector identity or an overflow condition. A bit vector is a fixed-width row of booleans; above the line you have width and boundary assumptions.',
      },
      {
        kind: 'code',
        code: 'example (x : BitVec 8) : x &&& 0xFF#8 = x := by\n  apply BitVec.eq_of_toNat_eq\n  have h255 : (0xFF#8).toNat = 255 := by decide\n  rw [BitVec.toNat_and, h255]\n  have hpow : (255 : Nat) = 2 ^ 8 - 1 := by rfl\n  rw [hpow, Nat.and_two_pow_sub_one_eq_mod, Nat.mod_eq_of_lt x.isLt]',
      },
      {
        kind: 'p',
        text: '`x &&& 0xFF#8 = x`: an 8-bit vector ANDed with an all-ones mask is unchanged. The proof converts to Nat and uses the lemma that AND with `2^8 - 1` is modulo arithmetic.',
      },
      { kind: 'code', code: 'example (x : BitVec 8) : x ||| 0#8 = x := by\n  ext i\n  simp' },
      {
        kind: 'p',
        text: '`x ||| 0#8 = x`: ORing with all zeros changes nothing. Expanding bit by bit with `ext i` closes it.',
      },
      { kind: 'code', code: 'example : (0xF0 : BitVec 8) &&& 0x0F = 0 := by\n  decide' },
      {
        kind: 'p',
        text: 'Concrete masks can be checked with `decide`: the compiler computes every bit and confirms `0xF0 &&& 0x0F` is 0.',
      },
      {
        kind: 'code',
        code: 'example (a b : UInt32) (h : a.toNat + b.toNat < 2^32) :\n    (a + b).toNat = a.toNat + b.toNat := by\n  rw [UInt32.toNat_add, Nat.mod_eq_of_lt h]',
      },
      {
        kind: 'p',
        text: 'Overflow guard: if `a.toNat + b.toNat < 2^32`, then `a + b` does not wrap and `toNat` agrees with ordinary addition. This is the compile-time guarantee that combining length fields will not overflow.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ (a + b).toNat = a.toNat + b.toNat\nrw [UInt32.toNat_add]: turn UInt32 addition into Nat addition plus modulo\nrw [Nat.mod_eq_of_lt h]: h says we stay below 2^32, so modulo is identity\nThe goal closes',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, change the overflow hypothesis `h` in `no_overflow` to `a.toNat + b.toNat < 2^16` and see whether the proof still passes; then switch `UInt32` to `UInt8` and feel how width changes the boundary.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why not bv_decide?',
        text: '`bv_decide` encodes bit-vector goals as SAT and solves them; for large widths or complex expressions it can be slow or time out in browser WASM. These lessons use `decide`, `rw` and Nat lemmas instead: just as checkable, but more predictable.',
      },
      {
        kind: 'note',
        text: 'One takeaway: bit-mask identities can be proved bit by bit or reduced to Nat; overflow safety needs an explicit “stays within the width” premise.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `no_overflow`: 32-bit addition does not wrap when `a.toNat + b.toNat < 2^32`.',
      hint: '`rw [UInt32.toNat_add, Nat.mod_eq_of_lt h]`; first check that the direction of `h` matches what `Nat.mod_eq_of_lt` expects.',
      hints: [
        'Strategy: `UInt32` addition wraps modulo `2^32`; hypothesis `h` says the sum stays strictly below that modulus.',
        'Key tactic: rewrite with `UInt32.toNat_add` and then `Nat.mod_eq_of_lt h`.',
        'Full proof: `rw [UInt32.toNat_add, Nat.mod_eq_of_lt h]`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'theorem no_overflow (a b : UInt32) (h : a.toNat + b.toNat < 2^32) :\n    (a + b).toNat = a.toNat + b.toNat := by\n  sorry\n',
    },
  },
  {
    slug: 'eng-rbmap',
    track: 'eng',
    navTitle: '25 · Ordered TreeMap',
    title: 'Not a toy list: ordered TreeMap in practice',
    lead: 'An industrial `O(log n)` ordered map, with a theorem that insertion then lookup is correct.',
    requires: ['std'],
    blocks: [
      {
        kind: 'p',
        text: '`HashMap` is fast but iteration order is unstable. When you need output sorted by key, you switch to `TreeMap` (a red-black tree). `Std.TreeMap` is Lean’s ordered map with logarithmic insertion and lookup.',
      },
      {
        kind: 'note',
        text: 'Note: this site’s Batteries pack does not ship `Batteries.Data.RBMap`, so this lesson uses the standard-library `Std.TreeMap`. The interfaces and proof patterns are essentially the same; with a full local toolchain, change the import to `Batteries.Data.RBMap`.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is “lookup right after insert”. Above the line are the comparison function and the existing tree; the proof only needs to unfold insertion.',
      },
      {
        kind: 'code',
        code: 'import Std.Data.TreeMap\n\nopen Std\n\ndef prices : TreeMap Nat String compare :=\n  TreeMap.empty.insert 3 "c" |>.insert 1 "a" |>.insert 2 "b"\n\n#check prices\n#check @TreeMap.getElem?_erase_self',
      },
      {
        kind: 'p',
        text: 'Build a small tree and query a key. `#eval` follows the comparison function to the right node and prints `some "b"`.',
      },
      {
        kind: 'code',
        code: 'import Std.Data.TreeMap\n\nopen Std\n\ndef prices : TreeMap Nat String compare :=\n  TreeMap.empty.insert 3 "c" |>.insert 1 "a" |>.insert 2 "b"\n\n#eval prices.get? 2',
      },
      {
        kind: 'p',
        text: 'After inserting `k`, looking up `k` always returns the inserted `v`, for any tree and key, independent of balancing details.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ (t.insert k v)[k]? = some v\nsimp unfolds TreeMap getElem? and insert\nComparing k with k yields equal, so the goal closes',
      },
      {
        kind: 'code',
        code: 'import Std.Data.TreeMap\n\nopen Std\n\ntheorem tree_lookup_after_insert (t : TreeMap Nat Nat compare) (k v : Nat) :\n    (t.insert k v)[k]? = some v := by\n  simp',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, change `t.erase k` to `t.insert k k` in `tree_erase_self` and see why `(t.insert k k)[k]?` is no longer `none` but `some k`.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'TreeMap or HashMap?',
        text: 'For pure point lookups `HashMap` is usually faster. When you need ordered traversal, range queries or stable output, `TreeMap` is the right tool. The “insert then lookup” proof pattern is nearly identical; only the underlying structure differs.',
      },
      {
        kind: 'note',
        text: 'One takeaway: `TreeMap` keeps order through its comparison function; lookup right after insert always finds the value.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'The lesson proves `tree_lookup_after_insert`; now prove deletion removes a key cleanly: `tree_erase_self`.',
      hint: 'Plain `simp` applies `TreeMap.getElem?_erase_self` and reduces both sides to `none = none`.',
      hints: [
        'Strategy: erasing key `k` from a `TreeMap` guarantees that looking up `k` returns `none`.',
        'Key tactic: `simp` applies `TreeMap.getElem?_erase_self` automatically.',
        'Full proof: `simp`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'import Std.Data.TreeMap\n\nopen Std\n\ntheorem tree_erase_self (t : TreeMap Nat Nat compare) (k : Nat) :\n    (t.erase k)[k]? = none := by\n  sorry\n',
    },
  },
  {
    slug: 'eng-array-bounds',
    track: 'eng',
    navTitle: '26 · Eliminate out-of-bounds',
    title: 'Prevent out-of-bounds: `i < arr.size` in signatures',
    lead: 'Move the boundary check from a runtime if to the function signature and its proof.',
    prerequisites: ['rw', 'rfl', 'Array'],
    blocks: [
      {
        kind: 'p',
        text: 'Out-of-bounds access is a classic backend and systems crash: `arr[i]` explodes when `i >= size`. Lean’s `Array` offers indexed access and a version that takes “the index is valid” as an argument; if the signature contains `i < arr.size`, every caller must prove it first.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is “safe lookup definitely returns a value”. Above the line is `h : i < arr.size`, the boundary evidence the referee accepts.',
      },
      {
        kind: 'code',
        code: 'theorem getElem?_eq_some {α} (arr : Array α) (i : Nat) (h : i < arr.size) :\n    arr[i]? = some arr[i] :=\n  Array.getElem?_eq_getElem (xs := arr) (i := i) h',
      },
      {
        kind: 'p',
        text: '`getElem?_eq_some` translates “the index is valid” into “safe lookup returns `some`”. It is not a runtime check; it is a theorem for every array.',
      },
      {
        kind: 'code',
        code: 'theorem getElem?_eq_some {α} (arr : Array α) (i : Nat) (h : i < arr.size) :\n    arr[i]? = some arr[i] :=\n  Array.getElem?_eq_getElem (xs := arr) (i := i) h\n\ntheorem getElem?_isSome (arr : Array Nat) (i : Nat) (h : i < arr.size) :\n    (arr[i]?).isSome = true := by\n  rw [getElem?_eq_some arr i h]\n  rfl',
      },
      {
        kind: 'p',
        text: 'Given the previous theorem, `isSome` must be `true`: rewrite to `some arr[i]` and finish with `rfl`.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ (arr[i]?).isSome = true\nrw [getElem?_eq_some arr i h]: replace safe lookup with some arr[i]\nGoal becomes (some arr[i]).isSome = true\nrfl closes it',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, change `h : i < arr.size` to `h : i ≤ arr.size` in `getElem?_isSome` and see where the proof stops working. Relaxing the boundary by one kills the proof.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why not get! ?',
        text: '`arr[i]!` panics when out of bounds, just like `HashMap`’s `get!`: it postpones the risk to runtime. Indexing with `i < arr.size` hands the check to the caller, and the compiler ensures every call site did it.',
      },
      {
        kind: 'note',
        text: 'One takeaway: put `i < arr.size` in the signature so out-of-bounds access fails at compile time.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `getElem?_isSome`: `arr[i]?` is `some` whenever `h : i < arr.size`. Toolbox: `Array.getElem?_eq_getElem (xs := arr) (i := i) h : arr[i]? = some arr[i]`.',
      hint: 'First `rw [Array.getElem?_eq_getElem (xs := arr) (i := i) h]`, then `rfl`.',
      hints: [
        'Direction: rewrite `arr[i]?` into `some arr[i]` so `.isSome` reduces to `true`.',
        'Lemma to call: `rw [Array.getElem?_eq_getElem (xs := arr) (i := i) h]`.',
        'Full two-line proof: `rw [Array.getElem?_eq_getElem (xs := arr) (i := i) h]` followed by `rfl`.',
      ],
      cta: 'Try it in the editor',
      starter:
        '-- Toolbox: Array.getElem?_eq_getElem (xs := arr) (i := i) h : arr[i]? = some arr[i]\ntheorem getElem?_isSome (arr : Array Nat) (i : Nat) (h : i < arr.size) :\n    (arr[i]?).isSome = true := by\n  sorry\n',
    },
  },
  {
    slug: 'eng-state-machine',
    track: 'eng',
    navTitle: '27 · Ledger conservation',
    title: 'State machines and ledger conservation',
    lead: 'Build a tiny ledger with `structure` and `HashMap`, then prove that every legal transfer conserves the total balance.',
    requires: ['std'],
    blocks: [
      {
        kind: 'p',
        text: 'A payment system fears money appearing or disappearing. Unit tests cover a few transfers; we model the ledger as a `HashMap`, write `transfer` as a state transition, and prove total-balance conservation for every legal input.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is the conservation equality. Above the line are `h : src ≠ dst` (different accounts) and `hbal : amt ≤ balance m src` (enough funds); those two assumptions define a legal transfer.',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\nabbrev Ledger := HashMap Nat Nat\n\ndef balance (m : Ledger) (k : Nat) : Nat := m.getD k 0\n\n#eval balance (∅ : Ledger) 1',
      },
      {
        kind: 'p',
        text: 'A ledger is just a `HashMap Nat Nat`; `balance` uses `getD`, so a missing account reads as 0.',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\nabbrev Ledger := HashMap Nat Nat\n\ndef balance (m : Ledger) (k : Nat) : Nat := m.getD k 0\n\ndef transfer (m : Ledger) (src dst amt : Nat) : Ledger :=\n  (m.insert src (balance m src - amt)).insert dst (balance m dst + amt)\n\n#eval balance (transfer (∅ : Ledger) 1 2 10) 2',
      },
      {
        kind: 'p',
        text: '`transfer` subtracts from the source and adds to the destination. It uses `Nat` subtraction: an insufficient balance truncates to 0, which is why the signature later requires `amt ≤ balance m src`.',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\nabbrev Ledger := HashMap Nat Nat\n\ndef balance (m : Ledger) (k : Nat) : Nat := m.getD k 0\n\ndef transfer (m : Ledger) (src dst amt : Nat) : Ledger :=\n  (m.insert src (balance m src - amt)).insert dst (balance m dst + amt)\n\ntheorem balance_src_after_transfer (m : Ledger) (src dst amt : Nat) (h : src ≠ dst) :\n    balance (transfer m src dst amt) src = balance m src - amt := by\n  simp [transfer, balance, HashMap.getD_insert, h.symm]',
      },
      {
        kind: 'p',
        text: 'First prove that the source account ends up with its old balance minus `amt`. Unfold insert and lookup, and use `src ≠ dst` to rule out reading the wrong account.',
      },
      {
        kind: 'code',
        code: "import Std.Data.HashMap\n\nopen Std\n\nabbrev Ledger := HashMap Nat Nat\n\ndef balance (m : Ledger) (k : Nat) : Nat := m.getD k 0\n\ndef transfer (m : Ledger) (src dst amt : Nat) : Ledger :=\n  (m.insert src (balance m src - amt)).insert dst (balance m dst + amt)\n\ntheorem total_conserved (m : Ledger) (src dst amt : Nat) (h : src ≠ dst)\n    (hbal : amt ≤ balance m src) :\n    balance (transfer m src dst amt) src + balance (transfer m src dst amt) dst\n      = balance m src + balance m dst := by\n  simp [transfer, balance, HashMap.getD_insert, h.symm]\n  have hbal' : amt ≤ m.getD src 0 := hbal\n  rw [← Nat.add_assoc, Nat.add_right_comm, Nat.sub_add_cancel hbal']",
      },
      {
        kind: 'p',
        text: 'Then prove conservation: the source loses `amt`, the destination gains `amt`, and the total is unchanged.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ balance (transfer m src dst amt) src + balance (transfer m src dst amt) dst\n        = balance m src + balance m dst\nsimp unfolds transfer, balance and getD_insert; h.symm rules out the same account\nGoal becomes (balance m src - amt) + (balance m dst + amt) = ...\nFinish with associativity and Nat.sub_add_cancel hbal',
      },
      {
        kind: 'code',
        code: 'import Std.Data.HashMap\n\nopen Std\n\nabbrev Ledger := HashMap Nat Nat\n\ndef balance (m : Ledger) (k : Nat) : Nat := m.getD k 0\n\ndef transfer (m : Ledger) (src dst amt : Nat) : Ledger :=\n  (m.insert src (balance m src - amt)).insert dst (balance m dst + amt)\n\ntheorem balance_nonneg (m : Ledger) (k : Nat) : 0 ≤ balance m k := Nat.zero_le _',
      },
      {
        kind: 'p',
        text: 'Non-negative balances come for free with `Nat`: there are no negative numbers. The theorem is still worth stating, because choosing `Nat` over `Int` is a business decision.',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, delete `hs : other ≠ src` in `balance_other_after_transfer` and see where conservation breaks; then change the return type of `balance` from `Nat` to `Int` and check whether “balance is non-negative” still needs an extra proof.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why not keep a total field?',
        text: 'A real ledger may keep an audit total, but that is redundant data: it must stay in sync with every account balance. Here the total is derived from the accounts, so proving conservation once removes the need for another synchronization invariant.',
      },
      {
        kind: 'note',
        text: 'One takeaway: write state-machine invariants as theorems, and put the preconditions of a legal transition (different accounts, enough funds) in the signature.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Alongside `total_conserved`, a ledger must also leave unrelated accounts untouched: prove `balance_other_after_transfer`.',
      hint: 'Unfold `transfer`, `balance` and `HashMap.getD_insert`, using `hs.symm` and `hd.symm` to rule out `src` and `dst`: `simp [transfer, balance, HashMap.getD_insert, hs.symm, hd.symm]`.',
      hints: [
        'Strategy: since `other` differs from both `src` and `dst`, neither `insert` touches its balance.',
        'Key tactic: unfold `transfer` and `balance` and simplify with `HashMap.getD_insert`, `hs.symm`, and `hd.symm`.',
        'Full proof: `simp [transfer, balance, HashMap.getD_insert, hs.symm, hd.symm]`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'import Std.Data.HashMap\n\nopen Std\n\nabbrev Ledger := HashMap Nat Nat\n\ndef balance (m : Ledger) (k : Nat) : Nat := m.getD k 0\n\ndef transfer (m : Ledger) (src dst amt : Nat) : Ledger :=\n  (m.insert src (balance m src - amt)).insert dst (balance m dst + amt)\n\ntheorem balance_other_after_transfer (m : Ledger) (src dst other amt : Nat)\n    (hs : other ≠ src) (hd : other ≠ dst) :\n    balance (transfer m src dst amt) other = balance m other := by\n  sorry\n',
    },
  },
];
