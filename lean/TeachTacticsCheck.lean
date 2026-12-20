/-
# TeachTacticsCheck — `TeachTactics` API、教学策略与零自定义公理审计

本文件导入编译后的 `TeachTactics`，逐项验证：
1. 全部 4 个教学策略（`teach_arith` / `teach_set` / `teach_parity` / `teach_ring`）可用；
2. `BasicSet` 与 `BasicNumberTheory` 导出定理签名与教学用法正确；
3. 对关键导出定理执行 `#print axioms`，供 `scripts/verify-teach-tactics-lean.mjs`
   校验仅依赖 Lean 4 标准内核公理 `{propext, Classical.choice, Quot.sound}`。
-/

import TeachTactics

open Qedium.TeachTactics

/-! ## 教学策略端到端检查 -/

example (a b : Nat) (h : a ≤ b) : a + 1 ≤ b + 1 := by teach_arith
example : 17 % 5 = 2 := by teach_arith
example (a b : Int) : a + b = b + a := by teach_arith

example {α : Type} (s t : Set α) : union s t = union t s := by teach_set
example {α : Type} (s t : Set α) : compl (union s t) = inter (compl s) (compl t) := by teach_set
example {α : Type} (r s t : Set α) :
    inter r (union s t) = union (inter r s) (inter r t) := by teach_set

example : EvenNat 42 := ⟨21, by teach_parity⟩
example : OddNat 99 := ⟨49, by teach_parity⟩
example : EvenInt (-8) := ⟨-4, by teach_parity⟩

example (a b c : Nat) : a * (b + c) = a * b + a * c := by teach_ring
example (a b c : Int) : (a + b) * c = a * c + b * c := by teach_ring
example (a b c : Nat) : (a * b) * c = c * (b * a) := by teach_ring

/-! ## API 用法检查 -/

example {α β : Type} (f : α → β) (s : Set α) : s ⊆ preimage f (image f s) :=
  subset_preimage_image f s

example : ∃ p : Nat, IsPrime p ∧ 10 < p := exists_prime_gt 10

/-! ## `#print axioms` 公理审计 -/

-- BasicSet
#print axioms Qedium.TeachTactics.set_ext
#print axioms Qedium.TeachTactics.subset_refl
#print axioms Qedium.TeachTactics.subset_trans
#print axioms Qedium.TeachTactics.subset_antisymm
#print axioms Qedium.TeachTactics.union_comm
#print axioms Qedium.TeachTactics.inter_comm
#print axioms Qedium.TeachTactics.union_assoc
#print axioms Qedium.TeachTactics.inter_assoc
#print axioms Qedium.TeachTactics.compl_union
#print axioms Qedium.TeachTactics.compl_inter
#print axioms Qedium.TeachTactics.compl_compl
#print axioms Qedium.TeachTactics.inter_union_distrib_left
#print axioms Qedium.TeachTactics.union_inter_distrib_left
#print axioms Qedium.TeachTactics.preimage_union
#print axioms Qedium.TeachTactics.preimage_inter
#print axioms Qedium.TeachTactics.preimage_compl
#print axioms Qedium.TeachTactics.subset_preimage_image
#print axioms Qedium.TeachTactics.image_preimage_subset
#print axioms Qedium.TeachTactics.injective_comp
#print axioms Qedium.TeachTactics.surjective_comp
#print axioms Qedium.TeachTactics.bijective_comp

-- BasicNumberTheory
#print axioms Qedium.TeachTactics.evenNat_add
#print axioms Qedium.TeachTactics.oddNat_add_oddNat
#print axioms Qedium.TeachTactics.oddNat_mul_oddNat
#print axioms Qedium.TeachTactics.not_evenNat_and_oddNat
#print axioms Qedium.TeachTactics.evenNat_or_oddNat
#print axioms Qedium.TeachTactics.evenInt_add
#print axioms Qedium.TeachTactics.oddInt_mul_oddInt
#print axioms Qedium.TeachTactics.evenInt_or_oddInt
#print axioms Qedium.TeachTactics.dvd_trans_nat
#print axioms Qedium.TeachTactics.dvd_add_nat
#print axioms Qedium.TeachTactics.dvd_sub_nat
#print axioms Qedium.TeachTactics.dvd_trans_int
#print axioms Qedium.TeachTactics.dvd_add_int
#print axioms Qedium.TeachTactics.modEqNat_add
#print axioms Qedium.TeachTactics.modEqNat_mul
#print axioms Qedium.TeachTactics.isPrime_two
#print axioms Qedium.TeachTactics.isPrime_three
#print axioms Qedium.TeachTactics.isPrime_five
#print axioms Qedium.TeachTactics.exists_prime_dvd_of_ge_two
#print axioms Qedium.TeachTactics.not_dvd_factorial_add_one
#print axioms Qedium.TeachTactics.exists_prime_gt
