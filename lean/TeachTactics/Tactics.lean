/-
# TeachTactics.Tactics — 纯 `Init` 轻量教学策略宏

本文件仅依赖 Lean 4 内置 `Init`（零 `import`、零 Mathlib），
提供 4 个面向教学与浏览器 wasm32 轻量环境的策略包装器：
- `teach_arith`：线性自然数/整数算术与可判定命题（`omega` / `decide` / `rfl`）；
- `teach_set`：集合外延与布尔成员运算（`set_ext` + `simp` + `grind`）；
- `teach_parity`：奇偶性定义展开与算术收尾（`omega` / `ac_rfl`）；
- `teach_ring`：交换半环/环等式（`ac_rfl` / `omega` / `simp`）。
-/

import TeachTactics.BasicSet
import TeachTactics.BasicNumberTheory

namespace Qedium.TeachTactics

/-- 教学线性算术与可判定性策略：优先尝试 `rfl`、`omega`，最后回退到 `decide`。 -/
macro "teach_arith" : tactic =>
  `(tactic|
    first
      | rfl
      | omega
      | decide
      | fail "teach_arith could not close this goal. Try splitting cases or providing an intermediate `have` step.")

/-- 教学集合策略：展开基础集合运算后尝试用成员等价与 `grind` 收尾。 -/
macro "teach_set" : tactic =>
  `(tactic|
    first
      | rfl
      | (simp only [mem_empty, mem_univ, mem_union, mem_inter, mem_compl, mem_diff,
                    mem_image, mem_preimage]
         grind)
      | (apply set_ext
         intro x
         simp only [mem_empty, mem_univ, mem_union, mem_inter, mem_compl, mem_diff,
                    mem_image, mem_preimage]
         grind)
      | (intro x hx
         simp only [mem_empty, mem_univ, mem_union, mem_inter, mem_compl, mem_diff,
                    mem_image, mem_preimage] at hx ⊢
         grind)
      | fail "teach_set could not close this goal. Try `apply set_ext` and inspect the element membership goal.")

/-- 教学奇偶性策略：展开 `EvenNat`/`OddNat`/`EvenInt`/`OddInt` 并尝试 `omega` 收尾。 -/
macro "teach_parity" : tactic =>
  `(tactic|
    first
      | rfl
      | (simp only [EvenNat, OddNat, EvenInt, OddInt] at *; omega)
      | (unfold EvenNat OddNat EvenInt OddInt at *; grind)
      | fail "teach_parity could not close this goal. Try `rcases` on the Even/Odd witness first.")

/-- 教学代数恒等式策略：基于 `Init` 内置 `ac_rfl`、`omega` 与基础分配律。 -/
macro "teach_ring" : tactic =>
  `(tactic|
    first
      | rfl
      | ac_rfl
      | omega
      | simp only [Nat.add_mul, Nat.mul_add, Nat.add_assoc, Nat.mul_assoc,
                   Int.add_mul, Int.mul_add, Int.add_assoc, Int.mul_assoc]
      | (simp only [Nat.add_mul, Nat.mul_add, Nat.add_assoc, Nat.mul_assoc,
                    Int.add_mul, Int.mul_add, Int.add_assoc, Int.mul_assoc]
         ac_rfl)
      | (simp only [Nat.add_mul, Nat.mul_add, Nat.add_assoc, Nat.mul_assoc,
                    Int.add_mul, Int.mul_add, Int.add_assoc, Int.mul_assoc]
         omega)
      | fail "teach_ring could not close this goal. Only pure-Init identities (no Mathlib `ring`) are supported here.")

end Qedium.TeachTactics
