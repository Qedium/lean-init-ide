/-
# AxiomaticReal — 轻量公理化实数教学模块

本文件只依赖 Lean 4.36.0 的 `Init`（不引入 Std / Batteries / Mathlib），
用「完备有序域」公理直接刻画 `ℝ`，适合在 wasm32 默认运行时里秒开讲极限、
绝对值、上确界与 ε-δ 定义，而不必下载基于柯西序列构造的完整
`Mathlib.Data.Real.Basic`（wasm64 下约 1.90 GiB 内存 / 368 MiB 下载）。

这不是 Mathlib 的替代品：它刻意不提供柯西序列、截断、商结构等底层实现，
只保留中学 / 大一高数需要的运算、序、绝对值、`sSup`、完备性与阿基米德性质。
用法：

```lean
import AxiomaticReal
open Qedium Real

example (x : ℝ) : x + 0 = x := add_zero x
```

维护边界：本文件是教学模块的单一事实来源，不参与站点前端构建；
运行时若要把 `.olean` 打进 wasm32 资产包，需在
[Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm) 侧编译并发布。
-/

namespace Qedium

/-- 教学用实数类型：不暴露构造细节，只由下方公理约束。 -/
axiom Real : Type

namespace Real

noncomputable section

/-! ## 基础运算载体 -/

/-- 加法。 -/
axiom add : Real → Real → Real
/-- 相反数。 -/
axiom neg : Real → Real
/-- 乘法。 -/
axiom mul : Real → Real → Real
/-- 倒数。 -/
axiom inv : Real → Real
/-- 减法（由公理直接给出，保持实现无关）。 -/
axiom sub : Real → Real → Real
/-- 除法（由公理直接给出，保持实现无关）。 -/
axiom div : Real → Real → Real
/-- 零。 -/
axiom zero : Real
/-- 一。 -/
axiom one : Real
/-- 绝对值。 -/
axiom abs : Real → Real
/-- 严格小于。 -/
axiom lt : Real → Real → Prop
/-- 小于等于。 -/
axiom le : Real → Real → Prop
/-- 上确界：对任意实值谓词取最小上界；完备性由 `sSup_upper` 与 `sSup_least` 约束。 -/
axiom sSup : (Real → Prop) → Real

/-- 自然数到实数的递归嵌入，用于阿基米德性质并支持归约。 -/
def natCast : Nat → Real
  | 0 => zero
  | n + 1 => add (natCast n) one

instance : Add Real := ⟨add⟩
instance : Neg Real := ⟨neg⟩
instance : Mul Real := ⟨mul⟩
instance : Inv Real := ⟨inv⟩
instance : Sub Real := ⟨sub⟩
instance : Div Real := ⟨div⟩
instance : Zero Real := ⟨zero⟩
instance : One Real := ⟨one⟩
instance : LT Real := ⟨lt⟩
instance : LE Real := ⟨le⟩
instance : NatCast Real := ⟨natCast⟩
instance : OfNat Real 0 := ⟨zero⟩
instance : OfNat Real 1 := ⟨one⟩

@[simp] theorem natCast_zero : natCast 0 = 0 := rfl
@[simp] theorem natCast_succ (n : Nat) : natCast (n + 1) = natCast n + 1 := rfl

/-! ## 域公理 -/

axiom add_comm (x y : Real) : x + y = y + x
axiom add_assoc (x y z : Real) : x + y + z = x + (y + z)
@[simp] axiom add_zero (x : Real) : x + 0 = x
@[simp] axiom zero_add (x : Real) : 0 + x = x
@[simp] axiom add_neg (x : Real) : x + -x = 0
@[simp] axiom neg_neg (x : Real) : -(-x) = x

axiom mul_comm (x y : Real) : x * y = y * x
axiom mul_assoc (x y z : Real) : x * y * z = x * (y * z)
@[simp] axiom mul_one (x : Real) : x * 1 = x
@[simp] axiom one_mul (x : Real) : 1 * x = x
@[simp] axiom mul_zero (x : Real) : x * 0 = 0
@[simp] axiom zero_mul (x : Real) : 0 * x = 0
axiom mul_add (x y z : Real) : x * (y + z) = x * y + x * z
axiom add_mul (x y z : Real) : (x + y) * z = x * z + y * z
@[simp] axiom mul_neg (x y : Real) : x * -y = -(x * y)
@[simp] axiom neg_mul (x y : Real) : -x * y = -(x * y)

axiom mul_inv_cancel {x : Real} (hx : x ≠ 0) : x * x⁻¹ = 1
axiom zero_ne_one : (0 : Real) ≠ 1

@[simp] axiom sub_eq_add_neg (x y : Real) : x - y = x + -y
@[simp] axiom sub_self (x : Real) : x - x = 0
@[simp] axiom div_eq_mul_inv (x y : Real) : x / y = x * y⁻¹
@[simp] axiom div_self {x : Real} (hx : x ≠ 0) : x / x = 1

/-! ## 序公理（完备有序域） -/

@[simp] axiom le_refl (x : Real) : x ≤ x
axiom le_trans {x y z : Real} (hxy : x ≤ y) (hyz : y ≤ z) : x ≤ z
axiom le_antisymm {x y : Real} (hxy : x ≤ y) (hyx : y ≤ x) : x = y
axiom le_iff_lt_or_eq {x y : Real} : x ≤ y ↔ x < y ∨ x = y
axiom lt_irrefl (x : Real) : ¬x < x
axiom lt_trans {x y z : Real} (hxy : x < y) (hyz : y < z) : x < z
axiom lt_trichotomy (x y : Real) : x < y ∨ x = y ∨ y < x
axiom add_lt_add_left {x y : Real} (h : x < y) (z : Real) : z + x < z + y
axiom add_le_add_left {x y : Real} (h : x ≤ y) (z : Real) : z + x ≤ z + y
axiom mul_pos {x y : Real} (hx : 0 < x) (hy : 0 < y) : 0 < x * y
@[simp] axiom zero_lt_one : (0 : Real) < 1

/-- 由 `<` 推出的 `≤`。 -/
theorem le_of_lt {x y : Real} (h : x < y) : x ≤ y :=
  (le_iff_lt_or_eq).2 (Or.inl h)

/-- 非严格序的典型用法：`0 ≤ x` 且 `x ≠ 0` 时 `0 < x`。 -/
theorem lt_of_le_of_ne {x y : Real} (hle : x ≤ y) (hne : x ≠ y) : x < y := by
  rcases (le_iff_lt_or_eq).1 hle with hlt | heq
  · exact hlt
  · exact (hne heq).elim

/-! ## 绝对值 -/

@[simp] axiom abs_zero : abs 0 = 0
@[simp] axiom abs_neg (x : Real) : abs (-x) = abs x
axiom abs_nonneg (x : Real) : 0 ≤ abs x
axiom abs_of_nonneg {x : Real} (h : 0 ≤ x) : abs x = x
axiom abs_of_neg {x : Real} (h : x < 0) : abs x = -x
axiom abs_eq_zero {x : Real} : abs x = 0 ↔ x = 0
axiom abs_pos_of_ne_zero {x : Real} (h : x ≠ 0) : 0 < abs x
axiom le_abs_self (x : Real) : x ≤ abs x
axiom neg_le_abs (x : Real) : -x ≤ abs x
axiom abs_add (x y : Real) : abs (x + y) ≤ abs x + abs y
axiom abs_sub_comm (x y : Real) : abs (x - y) = abs (y - x)

/-- 三角不等式模板：`|x| ≤ a` 当且仅当 `-a ≤ x ≤ a`。 -/
axiom abs_le {x a : Real} : abs x ≤ a ↔ -a ≤ x ∧ x ≤ a

/-! ## 完备性与阿基米德性质 -/

/-- 上确界是上界（需有上界前提，避免无界谓词导致公理矛盾）。 -/
axiom sSup_upper {p : Real → Prop} {x : Real} (hx : p x) (hbdd : ∃ b, ∀ y, p y → y ≤ b) :
    x ≤ sSup p
/-- 上确界是最小的上界（需非空前提，避免空集导致公理矛盾）。 -/
axiom sSup_least {p : Real → Prop} {b : Real} (hne : ∃ x, p x) (hb : ∀ x, p x → x ≤ b) :
    sSup p ≤ b

/-- 阿基米德性质：任意实数都被某个自然数严格超过。 -/
axiom archimedean (x : Real) : ∃ n : Nat, x < natCast n

/-- 阿基米德性质的倒数形式：正实数总有更小的正倒数。 -/
axiom exists_inv_lt_of_pos {ε : Real} (hε : 0 < ε) : ∃ n : Nat, 0 < natCast n ∧ (natCast n)⁻¹ < ε

/-! ## ε-δ 极限模板 -/

/-- 标准 ε-δ 极限：`x → a` 时 `f x → L`。 -/
def TendsTo (f : Real → Real) (a L : Real) : Prop :=
  ∀ ε : Real,
    0 < ε →
      ∃ δ : Real,
        0 < δ ∧ ∀ x : Real, 0 < abs (x - a) → abs (x - a) < δ → abs (f x - L) < ε

/-- 常函数的极限等于该常数。 -/
theorem tendsTo_const (c a : Real) : TendsTo (fun _ => c) a c := by
  intro ε hε
  refine ⟨1, zero_lt_one, ?_⟩
  intro x _ _
  simpa using hε

/-- 恒等函数在 `a` 处趋于 `a`。 -/
theorem tendsTo_id (a : Real) : TendsTo (fun x => x) a a := by
  intro ε hε
  exact ⟨ε, hε, fun _ _ h => h⟩

/-- 极限对加法封闭（课堂模板；证明可用 `ε / 2` 完成）。 -/
axiom tendsTo_add {f g : Real → Real} {a L M : Real}
    (hf : TendsTo f a L) (hg : TendsTo g a M) :
    TendsTo (fun x => f x + g x) a (L + M)

/-- 极限对常数倍封闭（课堂模板）。 -/
axiom tendsTo_const_mul {f : Real → Real} {a L c : Real}
    (hf : TendsTo f a L) :
    TendsTo (fun x => c * f x) a (c * L)

end

end Real

end Qedium

/-- 教学代码里的常用记号：`ℝ` 直接指向公理化实数。 -/
notation "ℝ" => Qedium.Real
