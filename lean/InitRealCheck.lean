/-
# InitRealCheck — `AxiomaticReal` API 兼容性与零自定义公理审计

本文件导入编译后的 `InitReal`，逐项验证：
1. 与历史教学模块 `lean/AxiomaticReal.lean` 完全一致的类型、运算符、记号 `ℝ` 与定理签名；
2. 对所有导出的关键定理执行 `#print axioms`，供 `scripts/verify-real-lean.mjs` 校验仅包含
   Lean 4 标准内核公理 `{propext, Classical.choice, Quot.sound}`。
-/

import InitReal

open Qedium Real

/-! ## API 签名与教学用法兼容性检查 -/

example (x : ℝ) : x + 0 = x := add_zero x
example (x y : ℝ) : x - y = x + -y := sub_eq_add_neg x y
example (x : ℝ) (hx : x ≠ 0) : x / x = 1 := div_self hx
example (x y : ℝ) : x ≤ y ↔ x < y ∨ x = y := le_iff_lt_or_eq
example (x : ℝ) : 0 ≤ abs x := abs_nonneg x
example (p : ℝ → Prop) (x : ℝ) (hx : p x) (hbdd : ∃ b, ∀ y, p y → y ≤ b) : x ≤ sSup p :=
  sSup_upper hx hbdd
example (p : ℝ → Prop) (b : ℝ) (hne : ∃ x, p x) (hb : ∀ x, p x → x ≤ b) : sSup p ≤ b :=
  sSup_least hne hb
example (x : ℝ) : ∃ n : Nat, x < natCast n := archimedean x
example (ε : ℝ) (hε : 0 < ε) : ∃ n : Nat, 0 < natCast n ∧ (natCast n)⁻¹ < ε :=
  exists_inv_lt_of_pos hε
example (f g : ℝ → ℝ) (a L M : ℝ) (hf : TendsTo f a L) (hg : TendsTo g a M) :
    TendsTo (fun x => f x + g x) a (L + M) := tendsTo_add hf hg
example (f : ℝ → ℝ) (a L c : ℝ) (hf : TendsTo f a L) :
    TendsTo (fun x => c * f x) a (c * L) := tendsTo_const_mul hf

/-! ## `#print axioms` 全量公理审计 -/

-- 域定理
#print axioms Qedium.Real.natCast_zero
#print axioms Qedium.Real.natCast_succ
#print axioms Qedium.Real.add_comm
#print axioms Qedium.Real.add_assoc
#print axioms Qedium.Real.add_zero
#print axioms Qedium.Real.zero_add
#print axioms Qedium.Real.add_neg
#print axioms Qedium.Real.neg_neg
#print axioms Qedium.Real.mul_comm
#print axioms Qedium.Real.mul_assoc
#print axioms Qedium.Real.mul_one
#print axioms Qedium.Real.one_mul
#print axioms Qedium.Real.mul_zero
#print axioms Qedium.Real.zero_mul
#print axioms Qedium.Real.mul_add
#print axioms Qedium.Real.add_mul
#print axioms Qedium.Real.mul_neg
#print axioms Qedium.Real.neg_mul
#print axioms Qedium.Real.mul_inv_cancel
#print axioms Qedium.Real.zero_ne_one
#print axioms Qedium.Real.sub_eq_add_neg
#print axioms Qedium.Real.sub_self
#print axioms Qedium.Real.div_eq_mul_inv
#print axioms Qedium.Real.div_self

-- 序定理
#print axioms Qedium.Real.le_refl
#print axioms Qedium.Real.le_trans
#print axioms Qedium.Real.le_antisymm
#print axioms Qedium.Real.le_iff_lt_or_eq
#print axioms Qedium.Real.lt_irrefl
#print axioms Qedium.Real.lt_trans
#print axioms Qedium.Real.lt_trichotomy
#print axioms Qedium.Real.add_lt_add_left
#print axioms Qedium.Real.add_le_add_left
#print axioms Qedium.Real.mul_pos
#print axioms Qedium.Real.zero_lt_one
#print axioms Qedium.Real.le_of_lt
#print axioms Qedium.Real.lt_of_le_of_ne

-- 绝对值
#print axioms Qedium.Real.abs_zero
#print axioms Qedium.Real.abs_neg
#print axioms Qedium.Real.abs_nonneg
#print axioms Qedium.Real.abs_of_nonneg
#print axioms Qedium.Real.abs_of_neg
#print axioms Qedium.Real.abs_eq_zero
#print axioms Qedium.Real.abs_pos_of_ne_zero
#print axioms Qedium.Real.le_abs_self
#print axioms Qedium.Real.neg_le_abs
#print axioms Qedium.Real.abs_add
#print axioms Qedium.Real.abs_sub_comm
#print axioms Qedium.Real.abs_le

-- 完备性与阿基米德性质
#print axioms Qedium.Real.sSup_upper
#print axioms Qedium.Real.sSup_least
#print axioms Qedium.Real.archimedean
#print axioms Qedium.Real.exists_inv_lt_of_pos

-- ε-δ 极限
#print axioms Qedium.Real.tendsTo_const
#print axioms Qedium.Real.tendsTo_id
#print axioms Qedium.Real.tendsTo_add
#print axioms Qedium.Real.tendsTo_const_mul
