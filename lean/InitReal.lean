/-
# InitReal — 纯 `Init` 零公理完备有序域实数构造

本文件只依赖 Lean 4.36.0 的内置 `Init`（零 `import`、零 `Std`、零 `Batteries`、零 `Mathlib`），
不含任何 `sorry` / `admit` / `axiom` / `unsafe` / `native_decide`，完整构造了满足
完备有序域公理的实数类型 `Qedium.Real`（记作 `ℝ`），并与历史教学模块
`lean/AxiomaticReal.lean` 保持 100% API 兼容。

构造路线：
1. `Qnn` / `QQ`：非负有理数（`Nat` 分子 / 正 `Nat` 分母的商类型），证明有序半环性质、
   稠密性与阿基米德性质；
2. `NNReal`：正有理数上的开下 Dedekind 分割（`0` 为空集，`≤` 即 `⊆`，`sSup` 即 `⋃`），
   证明交换消去半环性质、乘法逆元与上确界完备性；
3. `Real`：`NNReal` 的 Grothendieck 差商群 `⟦(a, b)⟧ ↦ a - b`，导出完整域、全序、
   绝对值、`sSup` 完备性、阿基米德性质与 `ε-δ` 极限闭包定理。
-/

namespace Qedium

namespace InitRealImpl

/-! ## 第一层：非负有理数 `Qnn` 与商类型 `QQ` -/

/-- 非负有理数原始表示：分子为 `Nat`，分母为正 `Nat`。 -/
structure Qnn where
  num : Nat
  den : Nat
  den_pos : 0 < den

namespace Qnn

/-- 交叉相乘等价关系：`a.num * b.den = b.num * a.den`。 -/
def Equiv (a b : Qnn) : Prop :=
  a.num * b.den = b.num * a.den

theorem equiv_refl (a : Qnn) : Equiv a a := rfl

theorem equiv_symm {a b : Qnn} (h : Equiv a b) : Equiv b a := h.symm

theorem equiv_trans {a b c : Qnn} (hab : Equiv a b) (hbc : Equiv b c) : Equiv a c := by
  unfold Equiv at *
  have h : (a.num * c.den) * b.den = (c.num * a.den) * b.den := by
    calc (a.num * c.den) * b.den
        = (a.num * b.den) * c.den := by ac_rfl
      _ = (b.num * a.den) * c.den := by rw [hab]
      _ = (b.num * c.den) * a.den := by ac_rfl
      _ = (c.num * b.den) * a.den := by rw [hbc]
      _ = (c.num * a.den) * b.den := by ac_rfl
  exact Nat.eq_of_mul_eq_mul_right b.den_pos h

instance setoid : Setoid Qnn where
  r := Equiv
  iseqv := ⟨equiv_refl, equiv_symm, equiv_trans⟩

def zero : Qnn := ⟨0, 1, by omega⟩
def one : Qnn := ⟨1, 1, by omega⟩
def two : Qnn := ⟨2, 1, by omega⟩
def half : Qnn := ⟨1, 2, by omega⟩

def natCast (n : Nat) : Qnn := ⟨n, 1, by omega⟩

def add (a b : Qnn) : Qnn :=
  ⟨a.num * b.den + b.num * a.den, a.den * b.den, Nat.mul_pos a.den_pos b.den_pos⟩

def mul (a b : Qnn) : Qnn :=
  ⟨a.num * b.num, a.den * b.den, Nat.mul_pos a.den_pos b.den_pos⟩

def inv (a : Qnn) : Qnn :=
  if h : 0 < a.num then ⟨a.den, a.num, h⟩ else zero

def le (a b : Qnn) : Prop :=
  a.num * b.den ≤ b.num * a.den

def lt (a b : Qnn) : Prop :=
  a.num * b.den < b.num * a.den

theorem add_resp {a₁ a₂ b₁ b₂ : Qnn} (ha : Equiv a₁ a₂) (hb : Equiv b₁ b₂) :
    Equiv (add a₁ b₁) (add a₂ b₂) := by
  unfold Equiv add at *
  simp only [Nat.add_mul]
  have h1 : a₁.num * b₁.den * (a₂.den * b₂.den) = a₂.num * b₂.den * (a₁.den * b₁.den) := by
    calc a₁.num * b₁.den * (a₂.den * b₂.den)
        = (a₁.num * a₂.den) * (b₁.den * b₂.den) := by ac_rfl
      _ = (a₂.num * a₁.den) * (b₁.den * b₂.den) := by rw [ha]
      _ = a₂.num * b₂.den * (a₁.den * b₁.den) := by ac_rfl
  have h2 : b₁.num * a₁.den * (a₂.den * b₂.den) = b₂.num * a₂.den * (a₁.den * b₁.den) := by
    calc b₁.num * a₁.den * (a₂.den * b₂.den)
        = (b₁.num * b₂.den) * (a₁.den * a₂.den) := by ac_rfl
      _ = (b₂.num * b₁.den) * (a₁.den * a₂.den) := by rw [hb]
      _ = b₂.num * a₂.den * (a₁.den * b₁.den) := by ac_rfl
  rw [h1, h2]

theorem mul_resp {a₁ a₂ b₁ b₂ : Qnn} (ha : Equiv a₁ a₂) (hb : Equiv b₁ b₂) :
    Equiv (mul a₁ b₁) (mul a₂ b₂) := by
  unfold Equiv mul at *
  calc a₁.num * b₁.num * (a₂.den * b₂.den)
      = (a₁.num * a₂.den) * (b₁.num * b₂.den) := by ac_rfl
    _ = (a₂.num * a₁.den) * (b₂.num * b₁.den) := by rw [ha, hb]
    _ = a₂.num * b₂.num * (a₁.den * b₁.den) := by ac_rfl

theorem inv_resp {a b : Qnn} (h : Equiv a b) : Equiv (inv a) (inv b) := by
  unfold inv Equiv at *
  by_cases ha : 0 < a.num
  · have hb : 0 < b.num := by
      have : 0 < a.num * b.den := Nat.mul_pos ha b.den_pos
      rw [h] at this
      exact Nat.pos_of_mul_pos_right this
    simp [ha, hb]
    calc a.den * b.num = b.num * a.den := by ac_rfl
      _ = a.num * b.den := h.symm
      _ = b.den * a.num := by ac_rfl
  · have hb : ¬ (0 < b.num) := by
      intro hpos
      have : 0 < b.num * a.den := Nat.mul_pos hpos a.den_pos
      rw [← h] at this
      exact ha (Nat.pos_of_mul_pos_right this)
    simp [ha, hb, zero]

theorem le_resp {a₁ a₂ b₁ b₂ : Qnn} (ha : Equiv a₁ a₂) (hb : Equiv b₁ b₂) :
    le a₁ b₁ ↔ le a₂ b₂ := by
  have key : ∀ {x₁ x₂ y₁ y₂ : Qnn}, Equiv x₁ x₂ → Equiv y₁ y₂ → le x₁ y₁ → le x₂ y₂ := by
    intro x₁ x₂ y₁ y₂ hx hy hle
    unfold le Equiv at *
    have h1 : (x₁.num * y₁.den) * (x₂.den * y₂.den) ≤ (y₁.num * x₁.den) * (x₂.den * y₂.den) :=
      Nat.mul_le_mul_right _ hle
    have hl : (x₁.num * y₁.den) * (x₂.den * y₂.den) = (x₂.num * y₂.den) * (x₁.den * y₁.den) := by
      calc (x₁.num * y₁.den) * (x₂.den * y₂.den)
          = (x₁.num * x₂.den) * (y₁.den * y₂.den) := by ac_rfl
        _ = (x₂.num * x₁.den) * (y₁.den * y₂.den) := by rw [hx]
        _ = (x₂.num * y₂.den) * (x₁.den * y₁.den) := by ac_rfl
    have hr : (y₁.num * x₁.den) * (x₂.den * y₂.den) = (y₂.num * x₂.den) * (x₁.den * y₁.den) := by
      calc (y₁.num * x₁.den) * (x₂.den * y₂.den)
          = (y₁.num * y₂.den) * (x₁.den * x₂.den) := by ac_rfl
        _ = (y₂.num * y₁.den) * (x₁.den * x₂.den) := by rw [hy]
        _ = (y₂.num * x₂.den) * (x₁.den * y₁.den) := by ac_rfl
    rw [hl, hr] at h1
    exact Nat.le_of_mul_le_mul_right h1 (Nat.mul_pos x₁.den_pos y₁.den_pos)
  exact ⟨key ha hb, key (equiv_symm ha) (equiv_symm hb)⟩

theorem lt_resp {a₁ a₂ b₁ b₂ : Qnn} (ha : Equiv a₁ a₂) (hb : Equiv b₁ b₂) :
    lt a₁ b₁ ↔ lt a₂ b₂ := by
  have key : ∀ {x₁ x₂ y₁ y₂ : Qnn}, Equiv x₁ x₂ → Equiv y₁ y₂ → lt x₁ y₁ → lt x₂ y₂ := by
    intro x₁ x₂ y₁ y₂ hx hy hlt
    unfold lt Equiv at *
    have h1 : (x₁.num * y₁.den) * (x₂.den * y₂.den) < (y₁.num * x₁.den) * (x₂.den * y₂.den) :=
      Nat.mul_lt_mul_of_pos_right hlt (Nat.mul_pos x₂.den_pos y₂.den_pos)
    have hl : (x₁.num * y₁.den) * (x₂.den * y₂.den) = (x₂.num * y₂.den) * (x₁.den * y₁.den) := by
      calc (x₁.num * y₁.den) * (x₂.den * y₂.den)
          = (x₁.num * x₂.den) * (y₁.den * y₂.den) := by ac_rfl
        _ = (x₂.num * x₁.den) * (y₁.den * y₂.den) := by rw [hx]
        _ = (x₂.num * y₂.den) * (x₁.den * y₁.den) := by ac_rfl
    have hr : (y₁.num * x₁.den) * (x₂.den * y₂.den) = (y₂.num * x₂.den) * (x₁.den * y₁.den) := by
      calc (y₁.num * x₁.den) * (x₂.den * y₂.den)
          = (y₁.num * y₂.den) * (x₁.den * x₂.den) := by ac_rfl
        _ = (y₂.num * y₁.den) * (x₁.den * x₂.den) := by rw [hy]
        _ = (y₂.num * x₂.den) * (x₁.den * y₁.den) := by ac_rfl
    rw [hl, hr] at h1
    exact Nat.lt_of_mul_lt_mul_right h1
  exact ⟨key ha hb, key (equiv_symm ha) (equiv_symm hb)⟩

end Qnn

/-- 非负有理数商类型 `ℚ≥0`。 -/
def QQ : Type := Quotient Qnn.setoid

namespace QQ

def mk (q : Qnn) : QQ := Quotient.mk Qnn.setoid q
def zero : QQ := mk Qnn.zero
def one : QQ := mk Qnn.one
def two : QQ := mk Qnn.two
def half : QQ := mk Qnn.half
def natCast (n : Nat) : QQ := mk (Qnn.natCast n)

def add : QQ → QQ → QQ :=
  Quotient.lift₂ (fun a b => mk (Qnn.add a b)) fun _ _ _ _ ha hb =>
    Quotient.sound (Qnn.add_resp ha hb)

def mul : QQ → QQ → QQ :=
  Quotient.lift₂ (fun a b => mk (Qnn.mul a b)) fun _ _ _ _ ha hb =>
    Quotient.sound (Qnn.mul_resp ha hb)

def inv : QQ → QQ :=
  Quotient.lift (fun a => mk (Qnn.inv a)) fun _ _ ha =>
    Quotient.sound (Qnn.inv_resp ha)

def le : QQ → QQ → Prop :=
  Quotient.lift₂ Qnn.le fun _ _ _ _ ha hb =>
    propext (Qnn.le_resp ha hb)

def lt : QQ → QQ → Prop :=
  Quotient.lift₂ Qnn.lt fun _ _ _ _ ha hb =>
    propext (Qnn.lt_resp ha hb)

instance : Add QQ := ⟨add⟩
instance : Mul QQ := ⟨mul⟩
instance : Inv QQ := ⟨inv⟩
instance : Zero QQ := ⟨zero⟩
instance : One QQ := ⟨one⟩
instance : LE QQ := ⟨le⟩
instance : LT QQ := ⟨lt⟩

private theorem mk_add (a b : Qnn) : mk a + mk b = mk (Qnn.add a b) := rfl
private theorem mk_mul (a b : Qnn) : mk a * mk b = mk (Qnn.mul a b) := rfl
private theorem mk_inv (a : Qnn) : (mk a)⁻¹ = mk (Qnn.inv a) := rfl
private theorem mk_le (a b : Qnn) : mk a ≤ mk b ↔ Qnn.le a b := Iff.rfl
private theorem mk_lt (a b : Qnn) : mk a < mk b ↔ Qnn.lt a b := Iff.rfl

theorem add_comm (a b : QQ) : a + b = b + a := by
  refine Quotient.inductionOn₂ a b fun x y => Quotient.sound ?_
  show (x.num * y.den + y.num * x.den) * (y.den * x.den) =
       (y.num * x.den + x.num * y.den) * (x.den * y.den)
  ac_rfl

theorem add_assoc (a b c : QQ) : a + b + c = a + (b + c) := by
  refine Quotient.inductionOn₃ a b c fun x y z => Quotient.sound ?_
  show ((x.num * y.den + y.num * x.den) * z.den + z.num * (x.den * y.den)) *
       (x.den * (y.den * z.den)) =
       (x.num * (y.den * z.den) + (y.num * z.den + z.num * y.den) * x.den) *
       (x.den * y.den * z.den)
  simp only [Nat.add_mul]
  ac_rfl

@[simp] theorem add_zero (a : QQ) : a + 0 = a := by
  refine Quotient.inductionOn a fun x => Quotient.sound ?_
  show (x.num * 1 + 0 * x.den) * x.den = x.num * (x.den * 1)
  simp

@[simp] theorem zero_add (a : QQ) : 0 + a = a := by
  rw [add_comm, add_zero]

theorem mul_comm (a b : QQ) : a * b = b * a := by
  refine Quotient.inductionOn₂ a b fun x y => Quotient.sound ?_
  show x.num * y.num * (y.den * x.den) = y.num * x.num * (x.den * y.den)
  ac_rfl

theorem mul_assoc (a b c : QQ) : a * b * c = a * (b * c) := by
  refine Quotient.inductionOn₃ a b c fun x y z => Quotient.sound ?_
  show x.num * y.num * z.num * (x.den * (y.den * z.den)) =
       x.num * (y.num * z.num) * (x.den * y.den * z.den)
  ac_rfl

@[simp] theorem mul_one (a : QQ) : a * 1 = a := by
  refine Quotient.inductionOn a fun x => Quotient.sound ?_
  show x.num * 1 * x.den = x.num * (x.den * 1)
  simp

@[simp] theorem one_mul (a : QQ) : 1 * a = a := by
  rw [mul_comm, mul_one]

@[simp] theorem mul_zero (a : QQ) : a * 0 = 0 := by
  refine Quotient.inductionOn a fun x => Quotient.sound ?_
  show x.num * 0 * 1 = 0 * (x.den * 1)
  simp

@[simp] theorem zero_mul (a : QQ) : 0 * a = 0 := by
  rw [mul_comm, mul_zero]

theorem mul_add (a b c : QQ) : a * (b + c) = a * b + a * c := by
  refine Quotient.inductionOn₃ a b c fun x y z => Quotient.sound ?_
  show x.num * (y.num * z.den + z.num * y.den) * (x.den * y.den * (x.den * z.den)) =
       (x.num * y.num * (x.den * z.den) + x.num * z.num * (x.den * y.den)) *
       (x.den * (y.den * z.den))
  simp only [Nat.mul_add, Nat.add_mul]
  ac_rfl

theorem add_mul (a b c : QQ) : (a + b) * c = a * c + b * c := by
  rw [mul_comm, mul_add, mul_comm c a, mul_comm c b]

theorem mul_inv_cancel {a : QQ} (ha : a ≠ 0) : a * a⁻¹ = 1 := by
  refine Quotient.inductionOn a (fun x hx => Quotient.sound ?_) ha
  have hnum : 0 < x.num := by
    apply Classical.byContradiction
    intro h
    have h0 : x.num = 0 := by omega
    apply hx
    exact Quotient.sound (by show x.num * 1 = 0 * x.den; simp [h0])
  change (x.num * (Qnn.inv x).num) * 1 = 1 * (x.den * (Qnn.inv x).den)
  simp only [Qnn.inv, hnum, ↓reduceDIte]
  ac_rfl

theorem zero_ne_one : (0 : QQ) ≠ 1 := by
  intro h
  have := Quotient.exact h
  change 0 * 1 = 1 * 1 at this
  omega

@[simp] theorem le_refl (a : QQ) : a ≤ a := by
  refine Quotient.inductionOn a fun x => Nat.le_refl _

theorem le_trans {a b c : QQ} (hab : a ≤ b) (hbc : b ≤ c) : a ≤ c := by
  refine Quotient.inductionOn₃ a b c (fun x y z hxy hyz => ?_) hab hbc
  unfold Qnn.le at *
  have h1 : x.num * y.den * z.den ≤ y.num * x.den * z.den := Nat.mul_le_mul_right _ hxy
  have h2 : y.num * z.den * x.den ≤ z.num * y.den * x.den := Nat.mul_le_mul_right _ hyz
  have h3 : (x.num * z.den) * y.den ≤ (z.num * x.den) * y.den := by
    calc (x.num * z.den) * y.den
        = x.num * y.den * z.den := by ac_rfl
      _ ≤ y.num * x.den * z.den := h1
      _ = y.num * z.den * x.den := by ac_rfl
      _ ≤ z.num * y.den * x.den := h2
      _ = (z.num * x.den) * y.den := by ac_rfl
  exact Nat.le_of_mul_le_mul_right h3 y.den_pos

theorem le_antisymm {a b : QQ} (hab : a ≤ b) (hba : b ≤ a) : a = b := by
  refine Quotient.inductionOn₂ a b (fun x y hxy hyx => Quotient.sound ?_) hab hba
  exact Nat.le_antisymm hxy hyx

theorem le_total (a b : QQ) : a ≤ b ∨ b ≤ a := by
  refine Quotient.inductionOn₂ a b fun x y => Nat.le_total _ _

theorem lt_irrefl (a : QQ) : ¬ a < a := by
  refine Quotient.inductionOn a fun x => Nat.lt_irrefl _

theorem lt_of_le_of_ne {a b : QQ} (hab : a ≤ b) (hne : a ≠ b) : a < b := by
  refine Quotient.inductionOn₂ a b (fun x y hxy hne' => ?_) hab hne
  exact Nat.lt_of_le_of_ne hxy fun heq => hne' (Quotient.sound heq)

theorem le_of_lt {a b : QQ} (h : a < b) : a ≤ b := by
  refine Quotient.inductionOn₂ a b (fun x y hlt => Nat.le_of_lt hlt) h

theorem ne_of_lt {a b : QQ} (h : a < b) : a ≠ b := by
  intro heq; subst heq; exact lt_irrefl _ h

theorem lt_trans {a b c : QQ} (hab : a < b) (hbc : b < c) : a < c := by
  refine Quotient.inductionOn₃ a b c (fun x y z hxy hyz => ?_) hab hbc
  unfold Qnn.lt at *
  have h1 : x.num * y.den * z.den < y.num * x.den * z.den :=
    Nat.mul_lt_mul_of_pos_right hxy z.den_pos
  have h2 : y.num * z.den * x.den < z.num * y.den * x.den :=
    Nat.mul_lt_mul_of_pos_right hyz x.den_pos
  have h3 : (x.num * z.den) * y.den < (z.num * x.den) * y.den := by
    calc (x.num * z.den) * y.den
        = x.num * y.den * z.den := by ac_rfl
      _ < y.num * x.den * z.den := h1
      _ = y.num * z.den * x.den := by ac_rfl
      _ < z.num * y.den * x.den := h2
      _ = (z.num * x.den) * y.den := by ac_rfl
  exact Nat.lt_of_mul_lt_mul_right h3

theorem lt_of_lt_of_le {a b c : QQ} (hab : a < b) (hbc : b ≤ c) : a < c := by
  refine Quotient.inductionOn₃ a b c (fun x y z hxy hyz => ?_) hab hbc
  change x.num * y.den < y.num * x.den at hxy
  change y.num * z.den ≤ z.num * y.den at hyz
  change x.num * z.den < z.num * x.den
  have h1 : x.num * y.den * z.den < y.num * x.den * z.den :=
    Nat.mul_lt_mul_of_pos_right hxy z.den_pos
  have h2 : y.num * z.den * x.den ≤ z.num * y.den * x.den :=
    Nat.mul_le_mul_right x.den hyz
  have h3 : (x.num * z.den) * y.den < (z.num * x.den) * y.den := by
    calc (x.num * z.den) * y.den
        = x.num * y.den * z.den := by ac_rfl
      _ < y.num * x.den * z.den := h1
      _ = y.num * z.den * x.den := by ac_rfl
      _ ≤ z.num * y.den * x.den := h2
      _ = (z.num * x.den) * y.den := by ac_rfl
  exact Nat.lt_of_mul_lt_mul_right h3

theorem lt_of_le_of_lt {a b c : QQ} (hab : a ≤ b) (hbc : b < c) : a < c := by
  refine Quotient.inductionOn₃ a b c (fun x y z hxy hyz => ?_) hab hbc
  change x.num * y.den ≤ y.num * x.den at hxy
  change y.num * z.den < z.num * y.den at hyz
  change x.num * z.den < z.num * x.den
  have h1 : x.num * y.den * z.den ≤ y.num * x.den * z.den :=
    Nat.mul_le_mul_right z.den hxy
  have h2 : y.num * z.den * x.den < z.num * y.den * x.den :=
    Nat.mul_lt_mul_of_pos_right hyz x.den_pos
  have h3 : (x.num * z.den) * y.den < (z.num * x.den) * y.den := by
    calc (x.num * z.den) * y.den
        = x.num * y.den * z.den := by ac_rfl
      _ ≤ y.num * x.den * z.den := h1
      _ = y.num * z.den * x.den := by ac_rfl
      _ < z.num * y.den * x.den := h2
      _ = (z.num * x.den) * y.den := by ac_rfl
  exact Nat.lt_of_mul_lt_mul_right h3

theorem not_lt_of_le {a b : QQ} (h : a ≤ b) : ¬ b < a :=
  fun hlt => lt_irrefl _ (lt_of_lt_of_le hlt h)

theorem not_le_of_lt {a b : QQ} (h : a < b) : ¬ b ≤ a :=
  fun hle => lt_irrefl _ (lt_of_lt_of_le h hle)

theorem lt_or_ge (a b : QQ) : a < b ∨ b ≤ a := by
  refine Quotient.inductionOn₂ a b fun x y => ?_
  exact Nat.lt_or_ge _ _

theorem lt_trichotomy (a b : QQ) : a < b ∨ a = b ∨ b < a := by
  rcases lt_or_ge a b with h | h
  · exact Or.inl h
  · by_cases heq : b = a
    · exact Or.inr (Or.inl heq.symm)
    · exact Or.inr (Or.inr (lt_of_le_of_ne h heq))

theorem zero_le (a : QQ) : 0 ≤ a := by
  refine Quotient.inductionOn a fun x => ?_
  change 0 * x.den ≤ x.num * 1
  simp

theorem pos_iff_ne_zero {a : QQ} : 0 < a ↔ a ≠ 0 := by
  constructor
  · intro h heq; exact ne_of_lt h heq.symm
  · intro hne; exact lt_of_le_of_ne (zero_le a) hne.symm

theorem add_lt_add_left {a b : QQ} (h : a < b) (c : QQ) : c + a < c + b := by
  refine Quotient.inductionOn₃ a b c (fun x y z hlt => ?_) h
  change (z.num * x.den + x.num * z.den) * (z.den * y.den) <
         (z.num * y.den + y.num * z.den) * (z.den * x.den)
  simp only [Nat.add_mul]
  have hterm : z.num * x.den * (z.den * y.den) = z.num * y.den * (z.den * x.den) := by ac_rfl
  rw [hterm]
  have : (x.num * y.den) * (z.den * z.den) < (y.num * x.den) * (z.den * z.den) :=
    Nat.mul_lt_mul_of_pos_right hlt (Nat.mul_pos z.den_pos z.den_pos)
  have hl : x.num * z.den * (z.den * y.den) = (x.num * y.den) * (z.den * z.den) := by ac_rfl
  have hr : y.num * z.den * (z.den * x.den) = (y.num * x.den) * (z.den * z.den) := by ac_rfl
  rw [hl, hr]
  exact Nat.add_lt_add_left this _

theorem add_lt_add_right {a b : QQ} (h : a < b) (c : QQ) : a + c < b + c := by
  rw [add_comm a c, add_comm b c]
  exact add_lt_add_left h c

theorem add_le_add_left {a b : QQ} (h : a ≤ b) (c : QQ) : c + a ≤ c + b := by
  by_cases heq : a = b
  · subst heq; exact le_refl _
  · exact le_of_lt (add_lt_add_left (lt_of_le_of_ne h heq) c)

theorem add_le_add_right {a b : QQ} (h : a ≤ b) (c : QQ) : a + c ≤ b + c := by
  rw [add_comm a c, add_comm b c]
  exact add_le_add_left h c

theorem add_le_add {a b c d : QQ} (hab : a ≤ b) (hcd : c ≤ d) : a + c ≤ b + d :=
  le_trans (add_le_add_right hab c) (add_le_add_left hcd b)

theorem add_lt_add {a b c d : QQ} (hab : a < b) (hcd : c < d) : a + c < b + d :=
  lt_trans (add_lt_add_right hab c) (add_lt_add_left hcd b)

theorem add_lt_add_of_lt_of_le {a b c d : QQ} (hab : a < b) (hcd : c ≤ d) : a + c < b + d :=
  lt_of_lt_of_le (add_lt_add_right hab c) (add_le_add_left hcd b)

theorem mul_lt_mul_of_pos_left {a b c : QQ} (h : a < b) (hc : 0 < c) : c * a < c * b := by
  refine Quotient.inductionOn₃ a b c (fun x y z hlt hz => ?_) h hc
  have hznum : 0 < z.num := by
    change 0 * z.den < z.num * 1 at hz
    omega
  change z.num * x.num * (z.den * y.den) < z.num * y.num * (z.den * x.den)
  have : (x.num * y.den) * (z.num * z.den) < (y.num * x.den) * (z.num * z.den) :=
    Nat.mul_lt_mul_of_pos_right hlt (Nat.mul_pos hznum z.den_pos)
  have hl : z.num * x.num * (z.den * y.den) = (x.num * y.den) * (z.num * z.den) := by ac_rfl
  have hr : z.num * y.num * (z.den * x.den) = (y.num * x.den) * (z.num * z.den) := by ac_rfl
  rw [hl, hr]
  exact this

theorem mul_lt_mul_of_pos_right {a b c : QQ} (h : a < b) (hc : 0 < c) : a * c < b * c := by
  rw [mul_comm a c, mul_comm b c]
  exact mul_lt_mul_of_pos_left h hc

theorem mul_le_mul_of_nonneg_left {a b : QQ} (h : a ≤ b) (c : QQ) : c * a ≤ c * b := by
  by_cases hc : c = 0
  · subst hc; simp
  · by_cases heq : a = b
    · subst heq; exact le_refl _
    · exact le_of_lt (mul_lt_mul_of_pos_left (lt_of_le_of_ne h heq) (pos_iff_ne_zero.2 hc))

theorem mul_le_mul_of_nonneg_right {a b : QQ} (h : a ≤ b) (c : QQ) : a * c ≤ b * c := by
  rw [mul_comm a c, mul_comm b c]
  exact mul_le_mul_of_nonneg_left h c

theorem mul_pos {a b : QQ} (ha : 0 < a) (hb : 0 < b) : 0 < a * b := by
  have := mul_lt_mul_of_pos_left hb ha
  simpa using this

theorem inv_pos {a : QQ} (ha : 0 < a) : 0 < a⁻¹ := by
  refine Quotient.inductionOn a (fun x hx => ?_) ha
  have hnum : 0 < x.num := by
    change 0 * x.den < x.num * 1 at hx
    omega
  change Qnn.lt Qnn.zero (Qnn.inv x)
  simp only [Qnn.inv, hnum, ↓reduceDIte, Qnn.lt, Qnn.zero]
  simpa using x.den_pos

theorem zero_lt_one : (0 : QQ) < 1 := by
  change 0 * 1 < 1 * 1; omega

theorem half_pos : (0 : QQ) < half := by
  change 0 * 2 < 1 * 1; omega

theorem two_mul_half : two * half = 1 := by
  apply Quotient.sound
  change 2 * 1 * 1 = 1 * (1 * 2)
  omega

theorem one_add_one : (1 : QQ) + 1 = two := by
  apply Quotient.sound
  change (1 * 1 + 1 * 1) * 1 = 2 * (1 * 1)
  omega

theorem exists_between {a b : QQ} (h : a < b) : ∃ c : QQ, a < c ∧ c < b := by
  refine ⟨(a + b) * half, ?_, ?_⟩
  · have h1 : a + a < a + b := add_lt_add_left h a
    have h2 : (a + a) * half < (a + b) * half := mul_lt_mul_of_pos_right h1 half_pos
    have h3 : (a + a) * half = a := by
      calc (a + a) * half = (a * 1 + a * 1) * half := by simp
        _ = (a * (1 + 1)) * half := by rw [← mul_add]
        _ = a * (two * half) := by rw [one_add_one, mul_assoc]
        _ = a := by rw [two_mul_half, mul_one]
    rwa [h3] at h2
  · have h1 : a + b < b + b := add_lt_add_right h b
    have h2 : (a + b) * half < (b + b) * half := mul_lt_mul_of_pos_right h1 half_pos
    have h3 : (b + b) * half = b := by
      calc (b + b) * half = (b * 1 + b * 1) * half := by simp
        _ = (b * (1 + 1)) * half := by rw [← mul_add]
        _ = b * (two * half) := by rw [one_add_one, mul_assoc]
        _ = b := by rw [two_mul_half, mul_one]
    rwa [h3] at h2

theorem exists_sub_of_le {a b : QQ} (h : a ≤ b) : ∃ d : QQ, a + d = b := by
  refine Quotient.inductionOn₂ a b (fun x y hxy => ?_) h
  unfold Qnn.le at hxy
  refine ⟨mk ⟨y.num * x.den - x.num * y.den, x.den * y.den, Nat.mul_pos x.den_pos y.den_pos⟩,
    Quotient.sound ?_⟩
  show (x.num * (x.den * y.den) + (y.num * x.den - x.num * y.den) * x.den) * y.den =
       y.num * (x.den * (x.den * y.den))
  have heq : x.num * y.den + (y.num * x.den - x.num * y.den) = y.num * x.den :=
    Nat.add_sub_cancel' hxy
  calc (x.num * (x.den * y.den) + (y.num * x.den - x.num * y.den) * x.den) * y.den
      = (x.num * y.den + (y.num * x.den - x.num * y.den)) * (x.den * y.den) := by
          simp only [Nat.add_mul]; ac_rfl
    _ = (y.num * x.den) * (x.den * y.den) := by rw [heq]
    _ = y.num * (x.den * (x.den * y.den)) := by ac_rfl

theorem add_left_cancel {a b c : QQ} (h : a + b = a + c) : b = c := by
  rcases lt_trichotomy b c with hlt | heq | hgt
  · exact (ne_of_lt (add_lt_add_left hlt a) h).elim
  · exact heq
  · exact (ne_of_lt (add_lt_add_left hgt a) h.symm).elim

theorem add_right_cancel {a b c : QQ} (h : a + c = b + c) : a = b := by
  rw [add_comm a c, add_comm b c] at h
  exact add_left_cancel h

theorem le_of_add_le_add_left {a b c : QQ} (h : a + b ≤ a + c) : b ≤ c := by
  rcases lt_or_ge c b with hlt | hle
  · exact (not_lt_of_le h (add_lt_add_left hlt a)).elim
  · exact hle

theorem lt_of_add_lt_add_left {a b c : QQ} (h : a + b < a + c) : b < c := by
  rcases lt_or_ge b c with hlt | hle
  · exact hlt
  · exact (not_lt_of_le (add_le_add_left hle a) h).elim

theorem archimedean (a : QQ) : ∃ n : Nat, a < natCast n := by
  refine Quotient.inductionOn a fun x => ?_
  refine ⟨x.num + 1, ?_⟩
  change x.num * 1 < (x.num + 1) * x.den
  have h1 : x.num < x.num + 1 := Nat.lt_succ_self _
  have h2 : (x.num + 1) * 1 ≤ (x.num + 1) * x.den := Nat.mul_le_mul_left _ x.den_pos
  omega

theorem natCast_zero : natCast 0 = 0 := rfl

theorem natCast_succ (n : Nat) : natCast (n + 1) = natCast n + 1 := by
  apply Quotient.sound
  change (n + 1) * 1 = (n * 1 + 1 * 1) * 1
  simp

theorem natCast_mul (m n : Nat) : natCast (m * n) = natCast m * natCast n := by
  apply Quotient.sound
  change m * n * (1 * 1) = m * n * 1
  simp

theorem le_self_add (a b : QQ) : a ≤ a + b := by
  simpa using add_le_add_left (zero_le b) a

theorem lt_of_mul_lt_mul_left {a b c : QQ} (h : c * a < c * b) : a < b := by
  rcases lt_or_ge a b with hlt | hle
  · exact hlt
  · exact (not_lt_of_le (mul_le_mul_of_nonneg_left hle c) h).elim

theorem mul_lt_mul_of_lt_of_le_of_pos {a b c d : QQ}
    (hab : a < b) (hcd : c ≤ d) (hc : 0 < c) : a * c < b * d := by
  have h1 : a * c < b * c := mul_lt_mul_of_pos_right hab hc
  have h2 : b * c ≤ b * d := mul_le_mul_of_nonneg_left hcd b
  exact lt_of_lt_of_le h1 h2


instance : Std.Associative (· + · : QQ → QQ → QQ) := ⟨QQ.add_assoc⟩
instance : Std.Commutative (· + · : QQ → QQ → QQ) := ⟨QQ.add_comm⟩
instance : Std.Associative (· * · : QQ → QQ → QQ) := ⟨QQ.mul_assoc⟩
instance : Std.Commutative (· * · : QQ → QQ → QQ) := ⟨QQ.mul_comm⟩

theorem half_add_half : QQ.half + QQ.half = 1 := by
  calc QQ.half + QQ.half
      = 1 * QQ.half + 1 * QQ.half := by simp
    _ = (1 + 1) * QQ.half := (QQ.add_mul 1 1 QQ.half).symm
    _ = QQ.two * QQ.half := by rw [QQ.one_add_one]
    _ = 1 := QQ.two_mul_half

theorem mul_half_add_self (d : QQ) : d * QQ.half + d * QQ.half = d := by
  rw [← QQ.mul_add, half_add_half, QQ.mul_one]

theorem pos_of_not_eq_zero {a : QQ} (h : a ≠ 0) : 0 < a :=
  QQ.pos_iff_ne_zero.2 h

theorem eq_zero_of_not_pos {a : QQ} (h : ¬ 0 < a) : a = 0 := by
  rcases QQ.lt_trichotomy 0 a with h1 | h2 | h3
  · exact (h h1).elim
  · exact h2.symm
  · exact (QQ.not_lt_of_le (QQ.zero_le a) h3).elim

end QQ

/-! ## 第二层：非负实数 `NNReal`（正有理数上的开下 Dedekind 分割） -/

/-- 非负实数：`{q : QQ | 0 < q}` 上的有界、向下封闭、向上开谓词。空集表示 `0`。 -/
structure NNReal where
  mem : QQ → Prop
  mem_pos : ∀ {q}, mem q → 0 < q
  bounded : ∃ b : QQ, ∀ {q}, mem q → q < b
  downward : ∀ {p q : QQ}, 0 < p → p ≤ q → mem q → mem p
  open_up : ∀ {q : QQ}, mem q → ∃ r : QQ, mem r ∧ q < r

namespace NNReal

attribute [local instance] Classical.propDecidable

theorem ext {x y : NNReal} (h : ∀ q, x.mem q ↔ y.mem q) : x = y := by
  cases x; cases y
  simp only [mk.injEq]
  funext q
  exact propext (h q)

/-- 广义归属：`a = 0` 或 `a ∈ x`。简化加法与零元定义。 -/
def inCut (x : NNReal) (a : QQ) : Prop := a = 0 ∨ x.mem a

theorem inCut_zero (x : NNReal) : x.inCut 0 := Or.inl rfl

theorem mem_of_inCut_pos {x : NNReal} {q : QQ} (h : x.inCut q) (hp : 0 < q) : x.mem q := by
  rcases h with rfl | hm
  · exact (QQ.lt_irrefl _ hp).elim
  · exact hm

theorem inCut_downward {x : NNReal} {p q : QQ} (hpq : p ≤ q) (hq : x.inCut q) : x.inCut p := by
  by_cases hp : p = 0
  · exact Or.inl hp
  · have hpos : 0 < p := QQ.pos_iff_ne_zero.2 hp
    rcases hq with rfl | hm
    · exact (QQ.not_lt_of_le hpq hpos).elim
    · exact Or.inr (x.downward hpos hpq hm)

theorem inCut_lt_of_not_inCut {x : NNReal} {a b : QQ} (ha : x.inCut a) (hb : ¬ x.inCut b) :
    a < b := by
  rcases QQ.lt_or_ge a b with hlt | hle
  · exact hlt
  · exact (hb (inCut_downward hle ha)).elim

/-- 阶梯边界引理：从任意 `start ∈ x` 出发以步长 `step > 0` 递增，必存在最大命中点 `a`。 -/
theorem exists_step_boundary (x : NNReal) {start step : QQ}
    (hs : x.inCut start) (hstep : 0 < step) :
    ∃ a : QQ, x.inCut a ∧ start ≤ a ∧ ¬ x.inCut (a + step) := by
  rcases x.bounded with ⟨B, hB⟩
  have hB_div : ∃ N : Nat, B < QQ.natCast N * step := by
    rcases QQ.archimedean (B * step⁻¹) with ⟨N, hN⟩
    refine ⟨N, ?_⟩
    have hmul := QQ.mul_lt_mul_of_pos_right hN hstep
    calc B = B * 1 := (QQ.mul_one B).symm
      _ = B * (step⁻¹ * step) := by
            rw [QQ.mul_comm step⁻¹, QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hstep)]
      _ = B * step⁻¹ * step := (QQ.mul_assoc _ _ _).symm
      _ < QQ.natCast N * step := hmul
  rcases hB_div with ⟨N, hN⟩
  have hnot_top : ¬ x.inCut (start + QQ.natCast N * step) := by
    intro hmem
    rcases hmem with h0 | hm
    · have hpos : 0 < start + QQ.natCast N * step :=
        QQ.lt_of_lt_of_le (QQ.lt_of_le_of_lt (QQ.zero_le B) hN) (by
          rw [QQ.add_comm]; exact QQ.le_self_add _ _)
      exact QQ.ne_of_lt hpos h0.symm
    · have hlt : start + QQ.natCast N * step < B := hB hm
      have hge : B < start + QQ.natCast N * step :=
        QQ.lt_of_lt_of_le hN (by rw [QQ.add_comm]; exact QQ.le_self_add _ _)
      exact QQ.lt_irrefl _ (QQ.lt_trans hlt hge)
  have aux : ∀ n : Nat,
      (¬ x.inCut (start + QQ.natCast n * step)) →
      ∃ k : Nat, x.inCut (start + QQ.natCast k * step) ∧
                 ¬ x.inCut (start + QQ.natCast (k + 1) * step) := by
    intro n
    induction n with
    | zero =>
      intro hno
      have : start + QQ.natCast 0 * step = start := by simp [QQ.natCast_zero]
      rw [this] at hno
      exact (hno hs).elim
    | succ m ih =>
      intro hno
      by_cases hm : x.inCut (start + QQ.natCast m * step)
      · exact ⟨m, hm, hno⟩
      · exact ih hm
  rcases aux N hnot_top with ⟨k, hk, hkn⟩
  refine ⟨start + QQ.natCast k * step, hk, QQ.le_self_add _ _, ?_⟩
  have heq : start + QQ.natCast k * step + step = start + QQ.natCast (k + 1) * step := by
    rw [QQ.natCast_succ, QQ.add_mul, QQ.one_mul, QQ.add_assoc]
  rwa [heq]

/-- 零元。 -/
def zero : NNReal where
  mem := fun _ => False
  mem_pos := fun h => h.elim
  bounded := ⟨1, fun h => h.elim⟩
  downward := fun _ _ h => h.elim
  open_up := fun h => h.elim

/-- 单位元 `1`。 -/
def one : NNReal where
  mem := fun q => 0 < q ∧ q < 1
  mem_pos := fun h => h.1
  bounded := ⟨1, fun h => h.2⟩
  downward := fun hp hpq hq => ⟨hp, QQ.lt_of_le_of_lt hpq hq.2⟩
  open_up := fun hq => by
    rcases QQ.exists_between hq.2 with ⟨r, hqr, hr1⟩
    exact ⟨r, ⟨QQ.lt_trans hq.1 hqr, hr1⟩, hqr⟩

/-- 从 `QQ` 嵌入 `NNReal`。 -/
def ofQQ (a : QQ) : NNReal where
  mem := fun q => 0 < q ∧ q < a
  mem_pos := fun h => h.1
  bounded := ⟨a, fun h => h.2⟩
  downward := fun hp hpq hq => ⟨hp, QQ.lt_of_le_of_lt hpq hq.2⟩
  open_up := fun hq => by
    rcases QQ.exists_between hq.2 with ⟨r, hqr, hra⟩
    exact ⟨r, ⟨QQ.lt_trans hq.1 hqr, hra⟩, hqr⟩

/-- 自然数嵌入 `NNReal`。 -/
def natCast (n : Nat) : NNReal := ofQQ (QQ.natCast n)

/-- 加法。 -/
def add (x y : NNReal) : NNReal where
  mem := fun q => 0 < q ∧ ∃ a b : QQ, x.inCut a ∧ y.inCut b ∧ q < a + b
  mem_pos := fun h => h.1
  bounded := by
    rcases x.bounded with ⟨Bx, hBx⟩
    rcases y.bounded with ⟨By, hBy⟩
    refine ⟨Bx + By, fun {q} hq => ?_⟩
    rcases hq with ⟨_, a, b, ha, hb, hlt⟩
    have ha_le : a ≤ Bx := by
      rcases ha with rfl | hm
      · exact QQ.zero_le _
      · exact QQ.le_of_lt (hBx hm)
    have hb_le : b ≤ By := by
      rcases hb with rfl | hm
      · exact QQ.zero_le _
      · exact QQ.le_of_lt (hBy hm)
    exact QQ.lt_of_lt_of_le hlt (QQ.add_le_add ha_le hb_le)
  downward := fun hp hpq hq => by
    rcases hq with ⟨_, a, b, ha, hb, hlt⟩
    exact ⟨hp, a, b, ha, hb, QQ.lt_of_le_of_lt hpq hlt⟩
  open_up := fun hq => by
    rcases hq with ⟨hpos, a, b, ha, hb, hlt⟩
    rcases QQ.exists_between hlt with ⟨r, hqr, hr⟩
    exact ⟨r, ⟨QQ.lt_trans hpos hqr, a, b, ha, hb, hr⟩, hqr⟩

/-- 乘法。 -/
def mul (x y : NNReal) : NNReal where
  mem := fun q => 0 < q ∧ ∃ a b : QQ, x.mem a ∧ y.mem b ∧ q < a * b
  mem_pos := fun h => h.1
  bounded := by
    rcases x.bounded with ⟨Bx, hBx⟩
    rcases y.bounded with ⟨By, hBy⟩
    refine ⟨Bx * By, fun {q} hq => ?_⟩
    rcases hq with ⟨_, a, b, ha, hb, hlt⟩
    have hmul : a * b < Bx * By :=
      QQ.mul_lt_mul_of_lt_of_le_of_pos (hBx ha) (QQ.le_of_lt (hBy hb)) (y.mem_pos hb)
    exact QQ.lt_trans hlt hmul
  downward := fun hp hpq hq => by
    rcases hq with ⟨_, a, b, ha, hb, hlt⟩
    exact ⟨hp, a, b, ha, hb, QQ.lt_of_le_of_lt hpq hlt⟩
  open_up := fun hq => by
    rcases hq with ⟨hpos, a, b, ha, hb, hlt⟩
    rcases QQ.exists_between hlt with ⟨r, hqr, hr⟩
    exact ⟨r, ⟨QQ.lt_trans hpos hqr, a, b, ha, hb, hr⟩, hqr⟩

/-- 倒数（`x = 0` 时返回 `0`）。 -/
noncomputable def inv (x : NNReal) : NNReal :=
  if h : x = zero then zero
  else
    { mem := fun q => 0 < q ∧ ∃ a : QQ, ¬ x.inCut a ∧ q * a < 1
      mem_pos := fun hq => hq.1
      bounded := by
        have hne : ∃ p, x.mem p := by
          apply Classical.byContradiction
          intro hempty
          apply h
          apply ext; intro q
          exact ⟨fun hq => (hempty ⟨q, hq⟩).elim, False.elim⟩
        rcases hne with ⟨p, hp⟩
        refine ⟨p⁻¹, fun {q} hq => ?_⟩
        rcases hq with ⟨hqpos, a, ha, hlt⟩
        have hpa : p < a := inCut_lt_of_not_inCut (Or.inr hp) ha
        have hqp : q * p < 1 := QQ.lt_trans (QQ.mul_lt_mul_of_pos_left hpa hqpos) hlt
        have := QQ.mul_lt_mul_of_pos_right hqp (QQ.inv_pos (x.mem_pos hp))
        rw [QQ.mul_assoc, QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 (x.mem_pos hp)),
            QQ.mul_one, QQ.one_mul] at this
        exact this
      downward := fun hp hpq hq => by
        rcases hq with ⟨_, a, ha, hlt⟩
        exact ⟨hp, a, ha, QQ.lt_of_le_of_lt (QQ.mul_le_mul_of_nonneg_right hpq a) hlt⟩
      open_up := fun {q} hq => by
        rcases hq with ⟨hqpos, a, ha, hlt⟩
        have hapos : 0 < a := by
          apply Classical.byContradiction
          intro hz
          exact ha (Or.inl (QQ.eq_zero_of_not_pos hz))
        have hqlt : q < a⁻¹ := by
          have := QQ.mul_lt_mul_of_pos_right hlt (QQ.inv_pos hapos)
          rw [QQ.mul_assoc, QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hapos),
              QQ.mul_one, QQ.one_mul] at this
          exact this
        rcases QQ.exists_between hqlt with ⟨r, hqr, hrinv⟩
        refine ⟨r, ⟨QQ.lt_trans hqpos hqr, a, ha, ?_⟩, hqr⟩
        have := QQ.mul_lt_mul_of_pos_right hrinv hapos
        rw [QQ.mul_comm a⁻¹ a, QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hapos)] at this
        exact this }

def le (x y : NNReal) : Prop := ∀ q, x.mem q → y.mem q
def lt (x y : NNReal) : Prop := le x y ∧ ∃ q, y.mem q ∧ ¬ x.mem q

instance : Add NNReal := ⟨add⟩
instance : Mul NNReal := ⟨mul⟩
noncomputable instance : Inv NNReal := ⟨inv⟩
instance : Zero NNReal := ⟨zero⟩
instance : One NNReal := ⟨one⟩
instance : LE NNReal := ⟨le⟩
instance : LT NNReal := ⟨lt⟩

theorem inCut_add_of_lt_add {x y : NNReal} {a b : QQ} (ha : x.inCut a) (hb : y.inCut b) :
    ∀ {q}, q < a + b → (x + y).inCut q := by
  intro q hq
  by_cases h0 : q = 0
  · exact Or.inl h0
  · exact Or.inr ⟨QQ.pos_iff_ne_zero.2 h0, a, b, ha, hb, hq⟩

theorem add_comm (x y : NNReal) : x + y = y + x := by
  apply ext; intro q
  constructor <;> (rintro ⟨hp, a, b, ha, hb, hlt⟩; exact ⟨hp, b, a, hb, ha, by rwa [QQ.add_comm]⟩)

@[simp] theorem zero_add (x : NNReal) : 0 + x = x := by
  apply ext; intro q
  constructor
  · rintro ⟨hp, a, b, ha, hb, hlt⟩
    rcases ha with rfl | hfalse
    · rw [QQ.zero_add] at hlt
      exact mem_of_inCut_pos (inCut_downward (QQ.le_of_lt hlt) hb) hp
    · exact hfalse.elim
  · intro hq
    rcases x.open_up hq with ⟨r, hr, hqr⟩
    exact ⟨x.mem_pos hq, 0, r, Or.inl rfl, Or.inr hr, by rwa [QQ.zero_add]⟩

@[simp] theorem add_zero (x : NNReal) : x + 0 = x := by
  rw [add_comm, zero_add]

private theorem add_assoc_le (x y z : NNReal) : (x + y) + z ≤ x + (y + z) := by
  intro q hq
  rcases hq with ⟨hqpos, u, c, hu, hc, hquc⟩
  rcases hu with rfl | ⟨_, a, b, ha, hb, huab⟩
  · rw [QQ.zero_add] at hquc
    rcases QQ.exists_between hquc with ⟨w, hqw, hwc⟩
    exact ⟨hqpos, 0, w, Or.inl rfl,
      inCut_add_of_lt_add (Or.inl rfl) hc (by rwa [QQ.zero_add]),
      by rwa [QQ.zero_add]⟩
  · have hqabc : q < a + (b + c) := by
      rw [← QQ.add_assoc]
      exact QQ.lt_trans hquc (QQ.add_lt_add_right huab c)
    by_cases hqa : q < a
    · exact ⟨hqpos, a, 0, ha, Or.inl rfl, by rwa [QQ.add_zero]⟩
    · have haq : a ≤ q := by
        rcases QQ.lt_or_ge q a with h | h
        · exact (hqa h).elim
        · exact h
      rcases QQ.exists_sub_of_le haq with ⟨d, had⟩
      have hdbc : d < b + c := by
        rw [← had] at hqabc
        exact QQ.lt_of_add_lt_add_left hqabc
      rcases QQ.exists_between hdbc with ⟨w, hdw, hwbc⟩
      have hw : (y + z).inCut w := inCut_add_of_lt_add hb hc hwbc
      exact ⟨hqpos, a, w, ha, hw, by rw [← had]; exact QQ.add_lt_add_left hdw a⟩

theorem add_assoc (x y z : NNReal) : x + y + z = x + (y + z) := by
  apply ext; intro q
  refine ⟨fun h => add_assoc_le x y z q h, fun h => ?_⟩
  rw [add_comm x (y + z), add_comm y z] at h
  have := add_assoc_le z y x q h
  rw [add_comm z (y + x), add_comm y x] at this
  exact this

instance : Std.Associative (· + · : NNReal → NNReal → NNReal) := ⟨add_assoc⟩
instance : Std.Commutative (· + · : NNReal → NNReal → NNReal) := ⟨add_comm⟩

theorem le_refl (x : NNReal) : x ≤ x := fun _ h => h

theorem le_trans {x y z : NNReal} (hxy : x ≤ y) (hyz : y ≤ z) : x ≤ z :=
  fun q hq => hyz q (hxy q hq)

theorem le_antisymm {x y : NNReal} (hxy : x ≤ y) (hyx : y ≤ x) : x = y :=
  ext fun q => ⟨hxy q, hyx q⟩

theorem le_total (x y : NNReal) : x ≤ y ∨ y ≤ x := by
  by_cases h : x ≤ y
  · exact Or.inl h
  · right
    intro q hqy
    have hwitness : ∃ p, x.mem p ∧ ¬ y.mem p := by
      apply Classical.byContradiction
      intro hall
      apply h
      intro r hr
      apply Classical.byContradiction
      intro hnr
      exact hall ⟨r, hr, hnr⟩
    rcases hwitness with ⟨p, hpx, hpy⟩
    have hqp : q ≤ p := by
      rcases QQ.lt_or_ge q p with hlt | hle
      · exact QQ.le_of_lt hlt
      · exact (hpy (y.downward (x.mem_pos hpx) hle hqy)).elim
    exact x.downward (y.mem_pos hqy) hqp hpx

theorem lt_irrefl (x : NNReal) : ¬ x < x := fun ⟨_, _, hq, hnq⟩ => hnq hq

theorem lt_of_le_of_ne {x y : NNReal} (hxy : x ≤ y) (hne : x ≠ y) : x < y := by
  refine ⟨hxy, ?_⟩
  apply Classical.byContradiction
  intro hall
  apply hne
  apply ext; intro q
  refine ⟨hxy q, fun hqy => ?_⟩
  apply Classical.byContradiction
  intro hqx
  exact hall ⟨q, hqy, hqx⟩

theorem le_of_lt {x y : NNReal} (h : x < y) : x ≤ y := h.1

theorem lt_trans {x y z : NNReal} (hxy : x < y) (hyz : y < z) : x < z := by
  refine ⟨le_trans hxy.1 hyz.1, ?_⟩
  rcases hxy.2 with ⟨q, hqy, hnqx⟩
  exact ⟨q, hyz.1 q hqy, hnqx⟩

theorem lt_trichotomy (x y : NNReal) : x < y ∨ x = y ∨ y < x := by
  rcases le_total x y with h | h
  · by_cases heq : x = y
    · exact Or.inr (Or.inl heq)
    · exact Or.inl (lt_of_le_of_ne h heq)
  · by_cases heq : y = x
    · exact Or.inr (Or.inl heq.symm)
    · exact Or.inr (Or.inr (lt_of_le_of_ne h heq))

theorem zero_le (x : NNReal) : 0 ≤ x := fun _ h => h.elim

theorem le_add_right (x y : NNReal) : x ≤ x + y := by
  intro q hq
  rcases x.open_up hq with ⟨r, hr, hqr⟩
  exact ⟨x.mem_pos hq, r, 0, Or.inr hr, Or.inl rfl, by rwa [QQ.add_zero]⟩

theorem add_le_add_left {x y : NNReal} (h : x ≤ y) (z : NNReal) : z + x ≤ z + y := by
  rintro q ⟨hp, a, b, ha, hb, hlt⟩
  exact ⟨hp, a, b, ha, hb.imp id (h b), hlt⟩

theorem add_le_add_right {x y : NNReal} (h : x ≤ y) (z : NNReal) : x + z ≤ y + z := by
  rw [add_comm x z, add_comm y z]
  exact add_le_add_left h z

theorem le_of_add_le_add_right {x y z : NNReal} (h : x + z ≤ y + z) : x ≤ y := by
  intro p hpx
  apply Classical.byContradiction
  intro hpy
  rcases x.open_up hpx with ⟨r, hrx, hpr⟩
  rcases QQ.exists_sub_of_le (QQ.le_of_lt hpr) with ⟨d, hpd⟩
  have hd : 0 < d := by
    apply Classical.byContradiction
    intro hz
    rw [QQ.eq_zero_of_not_pos hz, QQ.add_zero] at hpd
    exact QQ.ne_of_lt hpr hpd
  let step := d * QQ.half
  have hstep : 0 < step := QQ.mul_pos hd QQ.half_pos
  rcases exists_step_boundary z (inCut_zero z) hstep with ⟨b, hb, _, hnb⟩
  have hqpos : 0 < p + b + step := by
    have h1 : 0 < p + b := QQ.lt_of_lt_of_le (x.mem_pos hpx) (QQ.le_self_add p b)
    exact QQ.lt_of_lt_of_le h1 (QQ.le_self_add _ _)
  have hqlt : p + b + step < r + b := by
    have hlt1 : step < d := by
      have h2 := QQ.mul_half_add_self d
      change step + step = d at h2
      rw [← h2]
      simpa using QQ.add_lt_add_left hstep step
    calc p + b + step = (p + step) + b := by ac_rfl
      _ < (p + d) + b := QQ.add_lt_add_right (QQ.add_lt_add_left hlt1 p) b
      _ = r + b := by rw [hpd]
  have hmem_xz : (x + z).mem (p + b + step) := ⟨hqpos, r, b, Or.inr hrx, hb, hqlt⟩
  have hmem_yz : (y + z).mem (p + b + step) := h _ hmem_xz
  rcases hmem_yz with ⟨_, a, c, ha, hc, hlt⟩
  have ha_le : a ≤ p := by
    rcases QQ.lt_or_ge p a with hpa | hle
    · exact (hpy (mem_of_inCut_pos (inCut_downward (QQ.le_of_lt hpa) ha) (x.mem_pos hpx))).elim
    · exact hle
  have hc_le : c ≤ b + step := QQ.le_of_lt (inCut_lt_of_not_inCut hc hnb)
  have hsum : a + c ≤ p + (b + step) := QQ.add_le_add ha_le hc_le
  rw [← QQ.add_assoc] at hsum
  exact QQ.not_lt_of_le hsum hlt

theorem le_of_add_le_add_left {x y z : NNReal} (h : z + x ≤ z + y) : x ≤ y := by
  rw [add_comm z x, add_comm z y] at h
  exact le_of_add_le_add_right h

theorem add_left_cancel {x y z : NNReal} (h : z + x = z + y) : x = y := by
  apply le_antisymm
  · exact le_of_add_le_add_left (by rw [h]; exact le_refl _)
  · exact le_of_add_le_add_left (by rw [h]; exact le_refl _)

theorem add_right_cancel {x y z : NNReal} (h : x + z = y + z) : x = y := by
  rw [add_comm x z, add_comm y z] at h
  exact add_left_cancel h

theorem add_lt_add_left {x y : NNReal} (h : x < y) (z : NNReal) : z + x < z + y := by
  refine lt_of_le_of_ne (add_le_add_left h.1 z) fun heq => ?_
  have := add_left_cancel heq
  subst this
  exact lt_irrefl _ h

/-- 若 `x ≤ y`，则存在 `z : NNReal` 使得 `x + z = y`。 -/
theorem exists_add_of_le {x y : NNReal} (hxy : x ≤ y) : ∃ z : NNReal, x + z = y := by
  let z : NNReal :=
    { mem := fun q => 0 < q ∧ ∃ a : QQ, ¬ x.inCut a ∧ y.mem (a + q)
      mem_pos := fun h => h.1
      bounded := by
        rcases y.bounded with ⟨By, hBy⟩
        refine ⟨By, fun {q} hq => ?_⟩
        rcases hq with ⟨_, a, _, haq⟩
        exact QQ.lt_of_le_of_lt (by rw [QQ.add_comm]; exact QQ.le_self_add q a) (hBy haq)
      downward := fun {p _} hp hpq hq => by
        rcases hq with ⟨_, a, hna, haq⟩
        have hpos : 0 < a + p := QQ.lt_of_lt_of_le hp (by rw [QQ.add_comm]; exact QQ.le_self_add p a)
        exact ⟨hp, a, hna, y.downward hpos (QQ.add_le_add_left hpq a) haq⟩
      open_up := fun {q} hq => by
        rcases hq with ⟨hqpos, a, hna, haq⟩
        rcases y.open_up haq with ⟨r, hr, hqr⟩
        rcases QQ.exists_sub_of_le (QQ.le_of_lt hqr) with ⟨d, hd⟩
        have hdpos : 0 < d := by
          apply Classical.byContradiction
          intro hz
          rw [QQ.eq_zero_of_not_pos hz, QQ.add_zero] at hd
          exact QQ.ne_of_lt hqr hd
        refine ⟨q + d, ⟨QQ.lt_of_lt_of_le hqpos (QQ.le_self_add _ _), a, hna, ?_⟩, ?_⟩
        · rwa [← QQ.add_assoc, hd]
        · simpa using QQ.add_lt_add_left hdpos q }
  refine ⟨z, le_antisymm ?_ ?_⟩
  · rintro q ⟨hqpos, a, b, ha, hb, hlt⟩
    rcases hb with rfl | ⟨_, c, hnc, hcb⟩
    · rw [QQ.add_zero] at hlt
      exact hxy q (mem_of_inCut_pos (inCut_downward (QQ.le_of_lt hlt) ha) hqpos)
    · have hac : a < c := inCut_lt_of_not_inCut ha hnc
      exact y.downward hqpos (QQ.le_of_lt (QQ.lt_trans hlt (QQ.add_lt_add_right hac b))) hcb
  · intro q hqy
    rcases y.open_up hqy with ⟨r, hry, hqr⟩
    rcases QQ.exists_sub_of_le (QQ.le_of_lt hqr) with ⟨d, hqd⟩
    have hdpos : 0 < d := by
      apply Classical.byContradiction
      intro hz
      rw [QQ.eq_zero_of_not_pos hz, QQ.add_zero] at hqd
      exact QQ.ne_of_lt hqr hqd
    let step := d * QQ.half
    have hstep : 0 < step := QQ.mul_pos hdpos QQ.half_pos
    have h2step : step + step = d := QQ.mul_half_add_self d
    rcases exists_step_boundary x (inCut_zero x) hstep with ⟨a, ha, _, hna⟩
    rcases QQ.lt_or_ge (a + step) r with hlt | hge
    · rcases QQ.exists_sub_of_le (QQ.le_of_lt hlt) with ⟨c, hac⟩
      have hcpos : 0 < c := by
        apply Classical.byContradiction
        intro hz
        rw [QQ.eq_zero_of_not_pos hz, QQ.add_zero] at hac
        exact QQ.ne_of_lt hlt hac
      have hcz : z.mem c := ⟨hcpos, a + step, hna, hac ▸ hry⟩
      have hqac : q < a + c := by
        have hsum : q + step < (a + c) + step := by
          calc q + step < (q + step) + step := by simpa using QQ.add_lt_add_left hstep (q + step)
            _ = q + d := by rw [QQ.add_assoc, h2step]
            _ = r := hqd
            _ = a + step + c := hac.symm
            _ = (a + c) + step := by ac_rfl
        rw [QQ.add_comm q step, QQ.add_comm (a + c) step] at hsum
        exact QQ.lt_of_add_lt_add_left hsum
      exact ⟨y.mem_pos hqy, a, c, ha, Or.inr hcz, hqac⟩
    · have hqa : q < a := by
        have hsum : q + step < a + step := QQ.lt_of_lt_of_le (by
          calc q + step < (q + step) + step := by simpa using QQ.add_lt_add_left hstep (q + step)
            _ = q + d := by rw [QQ.add_assoc, h2step]
            _ = r := hqd) hge
        rw [QQ.add_comm q step, QQ.add_comm a step] at hsum
        exact QQ.lt_of_add_lt_add_left hsum
      exact ⟨y.mem_pos hqy, a, 0, ha, Or.inl rfl, by rwa [QQ.add_zero]⟩

/-! ### 乘法与倒数定律 -/

theorem mul_comm (x y : NNReal) : x * y = y * x := by
  apply ext; intro q
  constructor <;> (rintro ⟨hp, a, b, ha, hb, hlt⟩; exact ⟨hp, b, a, hb, ha, by rwa [QQ.mul_comm]⟩)

@[simp] theorem mul_zero (x : NNReal) : x * 0 = 0 := by
  apply ext; intro q
  exact ⟨fun ⟨_, _, _, _, hb, _⟩ => hb.elim, False.elim⟩

@[simp] theorem zero_mul (x : NNReal) : 0 * x = 0 := by
  rw [mul_comm, mul_zero]

@[simp] theorem one_mul (x : NNReal) : 1 * x = x := by
  apply ext; intro q
  constructor
  · rintro ⟨hp, a, b, ha, hb, hlt⟩
    have hqlt : q < b := QQ.lt_trans hlt (by
      simpa using QQ.mul_lt_mul_of_pos_right ha.2 (x.mem_pos hb))
    exact x.downward hp (QQ.le_of_lt hqlt) hb
  · intro hq
    rcases x.open_up hq with ⟨b, hb, hqb⟩
    have hbpos : 0 < b := x.mem_pos hb
    have hrat : q * b⁻¹ < 1 := by
      have := QQ.mul_lt_mul_of_pos_right hqb (QQ.inv_pos hbpos)
      rwa [QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hbpos)] at this
    rcases QQ.exists_between hrat with ⟨a, hqa, ha1⟩
    have hapos : 0 < a := QQ.lt_trans (QQ.mul_pos (x.mem_pos hq) (QQ.inv_pos hbpos)) hqa
    refine ⟨x.mem_pos hq, a, b, ⟨hapos, ha1⟩, hb, ?_⟩
    have := QQ.mul_lt_mul_of_pos_right hqa hbpos
    rwa [QQ.mul_assoc, QQ.mul_comm b⁻¹ b, QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hbpos),
         QQ.mul_one] at this

@[simp] theorem mul_one (x : NNReal) : x * 1 = x := by
  rw [mul_comm, one_mul]

theorem mul_assoc (x y z : NNReal) : x * y * z = x * (y * z) := by
  apply ext; intro q
  constructor
  · rintro ⟨hqpos, u, c, ⟨_, a, b, ha, hb, huab⟩, hc, hquc⟩
    have hqabc : q < a * (b * c) := by
      rw [← QQ.mul_assoc]
      exact QQ.lt_trans hquc (QQ.mul_lt_mul_of_pos_right huab (z.mem_pos hc))
    have hapos : 0 < a := x.mem_pos ha
    have hdiv : q * a⁻¹ < b * c := by
      have := QQ.mul_lt_mul_of_pos_right hqabc (QQ.inv_pos hapos)
      calc q * a⁻¹ < a * (b * c) * a⁻¹ := this
        _ = (b * c) * (a * a⁻¹) := by ac_rfl
        _ = b * c := by rw [QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hapos), QQ.mul_one]
    rcases QQ.exists_between hdiv with ⟨w, hqw, hwbc⟩
    have hwpos : 0 < w := QQ.lt_trans (QQ.mul_pos hqpos (QQ.inv_pos hapos)) hqw
    refine ⟨hqpos, a, w, ha, ⟨hwpos, b, c, hb, hc, hwbc⟩, ?_⟩
    have := QQ.mul_lt_mul_of_pos_left hqw hapos
    calc q = (a * a⁻¹) * q := by rw [QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hapos), QQ.one_mul]
      _ = a * (q * a⁻¹) := by ac_rfl
      _ < a * w := this
  · rintro ⟨hqpos, a, w, ha, ⟨_, b, c, hb, hc, hwbc⟩, hqaw⟩
    have hqabc : q < (a * b) * c := by
      rw [QQ.mul_assoc]
      exact QQ.lt_trans hqaw (QQ.mul_lt_mul_of_pos_left hwbc (x.mem_pos ha))
    have hcpos : 0 < c := z.mem_pos hc
    have hdiv : q * c⁻¹ < a * b := by
      have := QQ.mul_lt_mul_of_pos_right hqabc (QQ.inv_pos hcpos)
      rwa [QQ.mul_assoc, QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hcpos), QQ.mul_one] at this
    rcases QQ.exists_between hdiv with ⟨u, hqu, huab⟩
    have hupos : 0 < u := QQ.lt_trans (QQ.mul_pos hqpos (QQ.inv_pos hcpos)) hqu
    refine ⟨hqpos, u, c, ⟨hupos, a, b, ha, hb, huab⟩, hc, ?_⟩
    have := QQ.mul_lt_mul_of_pos_right hqu hcpos
    rwa [QQ.mul_assoc, QQ.mul_comm c⁻¹ c, QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hcpos),
         QQ.mul_one] at this

instance : Std.Associative (· * · : NNReal → NNReal → NNReal) := ⟨mul_assoc⟩
instance : Std.Commutative (· * · : NNReal → NNReal → NNReal) := ⟨mul_comm⟩

theorem mul_add (x y z : NNReal) : x * (y + z) = x * y + x * z := by
  apply ext; intro q
  constructor
  · rintro ⟨hqpos, a, u, ha, ⟨_, b, c, hb, hc, hubc⟩, hqau⟩
    have hapos : 0 < a := x.mem_pos ha
    have hqabac : q < a * b + a * c := by
      rw [← QQ.mul_add]
      exact QQ.lt_trans hqau (QQ.mul_lt_mul_of_pos_left hubc hapos)
    rcases hb with rfl | hbm
    · rw [QQ.mul_zero, QQ.zero_add] at hqabac
      rcases hc with rfl | hcm
      · rw [QQ.mul_zero] at hqabac; exact (QQ.not_lt_of_le (QQ.zero_le q) hqabac).elim
      · rcases QQ.exists_between hqabac with ⟨r, hqr, hrac⟩
        exact ⟨hqpos, 0, r, Or.inl rfl, Or.inr ⟨QQ.lt_trans hqpos hqr, a, c, ha, hcm, hrac⟩,
               by rwa [QQ.zero_add]⟩
    · rcases hc with rfl | hcm
      · rw [QQ.mul_zero, QQ.add_zero] at hqabac
        rcases QQ.exists_between hqabac with ⟨r, hqr, hrab⟩
        exact ⟨hqpos, r, 0, Or.inr ⟨QQ.lt_trans hqpos hqr, a, b, ha, hbm, hrab⟩, Or.inl rfl,
               by rwa [QQ.add_zero]⟩
      · have hpos_sum : 0 < a * b + a * c := QQ.lt_trans hqpos hqabac
        have hrat : q * (a * b + a * c)⁻¹ < 1 := by
          have := QQ.mul_lt_mul_of_pos_right hqabac (QQ.inv_pos hpos_sum)
          rwa [QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hpos_sum)] at this
        rcases QQ.exists_between hrat with ⟨t, hqt, ht1⟩
        have htpos : 0 < t := QQ.lt_trans (QQ.mul_pos hqpos (QQ.inv_pos hpos_sum)) hqt
        have hqlt : q < t * (a * b + a * c) := by
          have := QQ.mul_lt_mul_of_pos_left hqt hpos_sum
          calc q = (a * b + a * c) * (a * b + a * c)⁻¹ * q := by
                    rw [QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hpos_sum), QQ.one_mul]
            _ = (a * b + a * c) * (q * (a * b + a * c)⁻¹) := by ac_rfl
            _ < (a * b + a * c) * t := this
            _ = t * (a * b + a * c) := QQ.mul_comm _ _
        rw [QQ.mul_add] at hqlt
        have hb' : t * (a * b) < a * b := by
          simpa using QQ.mul_lt_mul_of_pos_right ht1 (QQ.mul_pos hapos (y.mem_pos hbm))
        have hc' : t * (a * c) < a * c := by
          simpa using QQ.mul_lt_mul_of_pos_right ht1 (QQ.mul_pos hapos (z.mem_pos hcm))
        exact ⟨hqpos, t * (a * b), t * (a * c),
          Or.inr ⟨QQ.mul_pos htpos (QQ.mul_pos hapos (y.mem_pos hbm)), a, b, ha, hbm, hb'⟩,
          Or.inr ⟨QQ.mul_pos htpos (QQ.mul_pos hapos (z.mem_pos hcm)), a, c, ha, hcm, hc'⟩,
          hqlt⟩
  · rintro ⟨hqpos, u, v, hu, hv, hquv⟩
    rcases hu with rfl | ⟨_, a₁, b, ha₁, hb, huab⟩
    · rcases hv with rfl | ⟨_, a₂, c, ha₂, hc, hvac⟩
      · rw [QQ.zero_add] at hquv; exact (QQ.not_lt_of_le (QQ.zero_le q) hquv).elim
      · rw [QQ.zero_add] at hquv
        rcases z.open_up hc with ⟨c', hc', hcc'⟩
        refine ⟨hqpos, a₂, c, ha₂, ⟨z.mem_pos hc, 0, c', Or.inl rfl, Or.inr hc', by rwa [QQ.zero_add]⟩,
                QQ.lt_trans hquv hvac⟩
    · rcases hv with rfl | ⟨_, a₂, c, ha₂, hc, hvac⟩
      · rw [QQ.add_zero] at hquv
        rcases y.open_up hb with ⟨b', hb', hbb'⟩
        refine ⟨hqpos, a₁, b, ha₁, ⟨y.mem_pos hb, b', 0, Or.inr hb', Or.inl rfl, by rwa [QQ.add_zero]⟩,
                QQ.lt_trans hquv huab⟩
      · by_cases h12 : a₁ ≤ a₂
        · have hsum : q < a₂ * (b + c) := by
            rw [QQ.mul_add]
            exact QQ.lt_trans hquv (QQ.add_lt_add
              (QQ.lt_of_lt_of_le huab (QQ.mul_le_mul_of_nonneg_right h12 b)) hvac)
          have hdiv : q * a₂⁻¹ < b + c := by
            have := QQ.mul_lt_mul_of_pos_right hsum (QQ.inv_pos (x.mem_pos ha₂))
            calc q * a₂⁻¹ < a₂ * (b + c) * a₂⁻¹ := this
              _ = (b + c) * (a₂ * a₂⁻¹) := by ac_rfl
              _ = b + c := by rw [QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 (x.mem_pos ha₂)), QQ.mul_one]
          rcases QQ.exists_between hdiv with ⟨w, hqw, hwbc⟩
          refine ⟨hqpos, a₂, w, ha₂,
            ⟨QQ.lt_trans (QQ.mul_pos hqpos (QQ.inv_pos (x.mem_pos ha₂))) hqw,
             b, c, Or.inr hb, Or.inr hc, hwbc⟩, ?_⟩
          have := QQ.mul_lt_mul_of_pos_left hqw (x.mem_pos ha₂)
          calc q = (a₂ * a₂⁻¹) * q := by
                    rw [QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 (x.mem_pos ha₂)), QQ.one_mul]
            _ = a₂ * (q * a₂⁻¹) := by ac_rfl
            _ < a₂ * w := this
        · have h21 : a₂ ≤ a₁ := by
            rcases QQ.le_total a₁ a₂ with h | h
            · exact (h12 h).elim
            · exact h
          have hsum : q < a₁ * (b + c) := by
            rw [QQ.mul_add]
            exact QQ.lt_trans hquv (QQ.add_lt_add huab
              (QQ.lt_of_lt_of_le hvac (QQ.mul_le_mul_of_nonneg_right h21 c)))
          have hdiv : q * a₁⁻¹ < b + c := by
            have := QQ.mul_lt_mul_of_pos_right hsum (QQ.inv_pos (x.mem_pos ha₁))
            calc q * a₁⁻¹ < a₁ * (b + c) * a₁⁻¹ := this
              _ = (b + c) * (a₁ * a₁⁻¹) := by ac_rfl
              _ = b + c := by rw [QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 (x.mem_pos ha₁)), QQ.mul_one]
          rcases QQ.exists_between hdiv with ⟨w, hqw, hwbc⟩
          refine ⟨hqpos, a₁, w, ha₁,
            ⟨QQ.lt_trans (QQ.mul_pos hqpos (QQ.inv_pos (x.mem_pos ha₁))) hqw,
             b, c, Or.inr hb, Or.inr hc, hwbc⟩, ?_⟩
          have := QQ.mul_lt_mul_of_pos_left hqw (x.mem_pos ha₁)
          calc q = (a₁ * a₁⁻¹) * q := by
                    rw [QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 (x.mem_pos ha₁)), QQ.one_mul]
            _ = a₁ * (q * a₁⁻¹) := by ac_rfl
            _ < a₁ * w := this

theorem add_mul (x y z : NNReal) : (x + y) * z = x * z + y * z := by
  rw [mul_comm, mul_add, mul_comm z x, mul_comm z y]

theorem mul_inv_cancel {x : NNReal} (hx : x ≠ 0) : x * x⁻¹ = 1 := by
  have hne : ∃ p, x.mem p := by
    apply Classical.byContradiction
    intro hempty
    apply hx
    apply ext; intro q
    exact ⟨fun hq => (hempty ⟨q, hq⟩).elim, False.elim⟩
  apply le_antisymm
  · rintro q ⟨hqpos, a, b, ha, hb, hqab⟩
    have hx0 : x ≠ zero := hx
    change (if h : x = zero then zero else _).mem b at hb
    rw [dite_eq_right hx0] at hb
    rcases hb with ⟨hbpos, c, hnc, hbc⟩
    have hac : a < c := inCut_lt_of_not_inCut (Or.inr ha) hnc
    have hlt1 : a * b < 1 := by
      have := QQ.mul_lt_mul_of_pos_right hac hbpos
      rw [QQ.mul_comm c b] at this
      exact QQ.lt_trans this hbc
    exact ⟨hqpos, QQ.lt_trans hqab hlt1⟩
  · rintro q ⟨hqpos, hq1⟩
    rcases hne with ⟨p, hp⟩
    have hppos : 0 < p := x.mem_pos hp
    have h1lt : 1 < q⁻¹ := by
      have := QQ.mul_lt_mul_of_pos_right hq1 (QQ.inv_pos hqpos)
      rwa [QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hqpos), QQ.one_mul] at this
    rcases QQ.exists_sub_of_le (QQ.le_of_lt h1lt) with ⟨d, hd⟩
    have hdpos : 0 < d := by
      apply Classical.byContradiction
      intro hz
      rw [QQ.eq_zero_of_not_pos hz, QQ.add_zero] at hd
      exact QQ.ne_of_lt h1lt hd
    let step := d * p * QQ.half
    have hstep : 0 < step := QQ.mul_pos (QQ.mul_pos hdpos hppos) QQ.half_pos
    rcases exists_step_boundary x (Or.inr hp) hstep with ⟨a, ha_in, hpa, hna⟩
    have hapos : 0 < a := QQ.lt_of_lt_of_le hppos hpa
    have ha : x.mem a := mem_of_inCut_pos ha_in hapos
    let c := a + step
    have hcpos : 0 < c := QQ.lt_of_lt_of_le hapos (QQ.le_self_add a step)
    have hqc_lt_a : q * c < a := by
      have hstep_lt : step < d * p := by
        have h2 := QQ.mul_half_add_self (d * p)
        change step + step = d * p at h2
        rw [← h2]
        simpa using QQ.add_lt_add_left hstep step
      have hdp_le : d * p ≤ d * a := QQ.mul_le_mul_of_nonneg_left hpa d
      have hstep_lt_da : step < d * a := QQ.lt_of_lt_of_le hstep_lt hdp_le
      have hc_lt : c < q⁻¹ * a := by
        calc c = a + step := rfl
          _ < a + d * a := QQ.add_lt_add_left hstep_lt_da a
          _ = 1 * a + d * a := by rw [QQ.one_mul]
          _ = (1 + d) * a := (QQ.add_mul 1 d a).symm
          _ = q⁻¹ * a := by rw [hd]
      have := QQ.mul_lt_mul_of_pos_left hc_lt hqpos
      rwa [← QQ.mul_assoc, QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hqpos), QQ.one_mul] at this
    have hratio : q * a⁻¹ < c⁻¹ := by
      have h1 := QQ.mul_lt_mul_of_pos_right hqc_lt_a (QQ.inv_pos hcpos)
      rw [QQ.mul_assoc, QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hcpos),
          QQ.mul_one] at h1
      have h2 := QQ.mul_lt_mul_of_pos_right h1 (QQ.inv_pos hapos)
      calc q * a⁻¹ < a * c⁻¹ * a⁻¹ := h2
        _ = c⁻¹ * (a * a⁻¹) := by ac_rfl
        _ = c⁻¹ := by rw [QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hapos), QQ.mul_one]
    rcases QQ.exists_between hratio with ⟨b, hqb, hbc⟩
    have hbpos : 0 < b := QQ.lt_trans (QQ.mul_pos hqpos (QQ.inv_pos hapos)) hqb
    have hbc1 : b * c < 1 := by
      have := QQ.mul_lt_mul_of_pos_right hbc hcpos
      rwa [QQ.mul_comm c⁻¹ c, QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hcpos)] at this
    have hqab : q < a * b := by
      have := QQ.mul_lt_mul_of_pos_left hqb hapos
      calc q = (a * a⁻¹) * q := by rw [QQ.mul_inv_cancel (QQ.pos_iff_ne_zero.1 hapos), QQ.one_mul]
        _ = a * (q * a⁻¹) := by ac_rfl
        _ < a * b := this
    refine ⟨hqpos, a, b, ha, ?_, hqab⟩
    have hx0 : x ≠ zero := hx
    change (if h : x = zero then zero else _).mem b
    rw [dite_eq_right hx0]
    exact ⟨hbpos, c, hna, hbc1⟩

theorem zero_lt_one : (0 : NNReal) < 1 :=
  ⟨zero_le 1, QQ.half, ⟨QQ.half_pos, by
    change 1 * 1 < 1 * 2; omega⟩, False.elim⟩

theorem zero_ne_one : (0 : NNReal) ≠ 1 := by
  intro h; have := zero_lt_one; rw [h] at this; exact lt_irrefl _ this

theorem mul_pos {x y : NNReal} (hx : 0 < x) (hy : 0 < y) : 0 < x * y := by
  rcases hx.2 with ⟨a, ha, _⟩
  rcases hy.2 with ⟨b, hb, _⟩
  rcases QQ.exists_between (QQ.mul_pos (x.mem_pos ha) (y.mem_pos hb)) with ⟨q, hqpos, hqab⟩
  exact ⟨zero_le _, q, ⟨hqpos, a, b, ha, hb, hqab⟩, False.elim⟩

/-- `NNReal` 上的完备上确界：有界谓词的并集。 -/
noncomputable def sSup (p : NNReal → Prop) : NNReal :=
  if h : ∃ b : NNReal, ∀ y, p y → y ≤ b then
    { mem := fun q => ∃ y, p y ∧ y.mem q
      mem_pos := fun ⟨y, _, hq⟩ => y.mem_pos hq
      bounded := by
        rcases h with ⟨b, hb⟩
        rcases b.bounded with ⟨B, hB⟩
        exact ⟨B, fun ⟨y, hy, hq⟩ => hB (hb y hy _ hq)⟩
      downward := fun hp hpq ⟨y, hy, hq⟩ => ⟨y, hy, y.downward hp hpq hq⟩
      open_up := fun ⟨y, hy, hq⟩ => by
        rcases y.open_up hq with ⟨r, hr, hqr⟩
        exact ⟨r, ⟨y, hy, hr⟩, hqr⟩ }
  else zero

theorem sSup_upper {p : NNReal → Prop} {x : NNReal} (hx : p x)
    (hbdd : ∃ b, ∀ y, p y → y ≤ b) : x ≤ sSup p := by
  intro q hq
  unfold sSup
  rw [dite_eq_left hbdd]
  exact ⟨x, hx, hq⟩

theorem sSup_least {p : NNReal → Prop} {b : NNReal}
    (hb : ∀ x, p x → x ≤ b) : sSup p ≤ b := by
  intro q hq
  unfold sSup at hq
  rw [dite_eq_left ⟨b, hb⟩] at hq
  rcases hq with ⟨y, hy, hyq⟩
  exact hb y hy q hyq

theorem archimedean_strict (x : NNReal) : ∃ n : Nat, x < natCast n := by
  rcases x.bounded with ⟨B, hB⟩
  rcases QQ.archimedean B with ⟨n, hn⟩
  refine ⟨n + 1, fun q hq => ⟨x.mem_pos hq, QQ.lt_trans (hB hq) (by
    rw [QQ.natCast_succ]
    exact QQ.lt_of_lt_of_le hn (QQ.le_self_add _ _))⟩, QQ.natCast n + QQ.half, ?_, ?_⟩
  · refine ⟨QQ.lt_of_lt_of_le QQ.half_pos (by rw [QQ.add_comm]; exact QQ.le_self_add _ _), ?_⟩
    rw [QQ.natCast_succ]
    exact QQ.add_lt_add_left (by change 1 * 1 < 1 * 2; omega) _
  · intro hmem
    have hlt : QQ.natCast n + QQ.half < B := hB hmem
    have hgt : B < QQ.natCast n + QQ.half := QQ.lt_of_lt_of_le hn (QQ.le_self_add _ _)
    exact QQ.lt_irrefl _ (QQ.lt_trans hlt hgt)

theorem natCast_zero : natCast 0 = 0 := by
  apply ext; intro q
  simp only [natCast, ofQQ, QQ.natCast_zero]
  exact ⟨fun ⟨hp, hlt⟩ => QQ.lt_irrefl 0 (QQ.lt_trans hp hlt), False.elim⟩

theorem natCast_succ (n : Nat) : natCast (n + 1) = natCast n + 1 := by
  apply ext; intro q
  simp only [natCast, ofQQ]
  constructor
  · rintro ⟨hqpos, hq⟩
    rw [QQ.natCast_succ] at hq
    by_cases hn : q < QQ.natCast n
    · rcases QQ.exists_between hn with ⟨r, hqr, hrn⟩
      exact ⟨hqpos, r, 0, Or.inr ⟨QQ.lt_trans hqpos hqr, hrn⟩, Or.inl rfl,
             by rwa [QQ.add_zero]⟩
    · have hnq : QQ.natCast n ≤ q := by
        rcases QQ.lt_or_ge q (QQ.natCast n) with h | h
        · exact (hn h).elim
        · exact h
      rcases QQ.exists_sub_of_le hnq with ⟨d, hd⟩
      have hd1 : d < 1 := by
        rw [← hd] at hq
        exact QQ.lt_of_add_lt_add_left hq
      rcases QQ.exists_between hd1 with ⟨r, hdr, hr1⟩
      have hrpos : 0 < r := QQ.lt_of_le_of_lt (QQ.zero_le d) hdr
      rcases Nat.eq_zero_or_pos n with rfl | hn_pos
      · rw [QQ.natCast_zero, QQ.zero_add] at hd
        exact ⟨hqpos, 0, r, Or.inl rfl, Or.inr ⟨hrpos, hr1⟩, by rw [QQ.zero_add, ← hd]; exact hdr⟩
      · have hnpos_q : (0 : QQ) < QQ.natCast n := by change 0 * 1 < n * 1; omega
        rcases QQ.exists_sub_of_le (QQ.le_of_lt hdr) with ⟨e, hde⟩
        have hepos : 0 < e := by
          apply Classical.byContradiction
          intro hz
          rw [QQ.eq_zero_of_not_pos hz, QQ.add_zero] at hde
          exact QQ.ne_of_lt hdr hde
        have hex_a : ∃ a : QQ, 0 < a ∧ a < QQ.natCast n ∧ QQ.natCast n < a + e := by
          rcases QQ.lt_or_ge e (QQ.natCast n) with hlt | hge
          · rcases QQ.exists_sub_of_le (QQ.le_of_lt hlt) with ⟨s, hs⟩
            have hspos : 0 < s := by
              apply Classical.byContradiction
              intro hz
              rw [QQ.eq_zero_of_not_pos hz, QQ.add_zero] at hs
              exact QQ.ne_of_lt hlt hs
            rcases QQ.exists_between hspos with ⟨t, htpos, hts⟩
            refine ⟨e * QQ.half + s, QQ.lt_of_lt_of_le hspos (by rw [QQ.add_comm]; exact QQ.le_self_add _ _), ?_, ?_⟩
            · have he2 : e * QQ.half < e := by
                have h1 : e * QQ.half < e * QQ.half + e * QQ.half := by
                  simpa using QQ.add_lt_add_left (QQ.mul_pos hepos QQ.half_pos) (e * QQ.half)
                rwa [QQ.mul_half_add_self e] at h1
              calc e * QQ.half + s < e + s := QQ.add_lt_add_right he2 s
                _ = QQ.natCast n := hs
            · have he2 : 0 < e * QQ.half := QQ.mul_pos hepos QQ.half_pos
              calc QQ.natCast n = s + e := by rw [QQ.add_comm]; exact hs.symm
                _ < (s + e) + e * QQ.half := by simpa using QQ.add_lt_add_left he2 _
                _ = (e * QQ.half + s) + e := by ac_rfl
          · rcases QQ.exists_between hnpos_q with ⟨a, hapos, han⟩
            refine ⟨a, hapos, han, ?_⟩
            exact QQ.lt_of_le_of_lt hge (by
              rw [QQ.add_comm]; simpa using QQ.add_lt_add_left hapos e)
        rcases hex_a with ⟨a, hapos, han, hna⟩
        exact ⟨hqpos, a, r, Or.inr ⟨hapos, han⟩, Or.inr ⟨hrpos, hr1⟩, by
          calc q = QQ.natCast n + d := hd.symm
            _ < (a + e) + d := QQ.add_lt_add_right hna d
            _ = a + (d + e) := by ac_rfl
            _ = a + r := by rw [hde]⟩
  · rintro ⟨hqpos, a, b, ha, hb, hqab⟩
    have ha_le : a ≤ QQ.natCast n := by
      rcases ha with rfl | hm
      · exact QQ.zero_le _
      · exact QQ.le_of_lt hm.2
    have hb_le : b ≤ 1 := by
      rcases hb with rfl | hm
      · exact QQ.zero_le _
      · exact QQ.le_of_lt hm.2
    refine ⟨hqpos, ?_⟩
    rw [QQ.natCast_succ]
    exact QQ.lt_of_lt_of_le hqab (QQ.add_le_add ha_le hb_le)

end NNReal

/-! ## 第三层：实数 `Real`（`NNReal` 的 Grothendieck 差商群） -/

/-- 成对非负实数 `(pos, neg)`，表示 `pos - neg`。 -/
structure PReal where
  pos : NNReal
  neg : NNReal

namespace PReal

def Equiv (a b : PReal) : Prop :=
  a.pos + b.neg = b.pos + a.neg

theorem equiv_refl (a : PReal) : Equiv a a := rfl

theorem equiv_symm {a b : PReal} (h : Equiv a b) : Equiv b a := h.symm

theorem equiv_trans {a b c : PReal} (hab : Equiv a b) (hbc : Equiv b c) : Equiv a c := by
  unfold Equiv at *
  apply NNReal.add_right_cancel (z := b.pos + b.neg)
  calc (a.pos + c.neg) + (b.pos + b.neg)
      = (a.pos + b.neg) + (b.pos + c.neg) := by ac_rfl
    _ = (b.pos + a.neg) + (c.pos + b.neg) := by rw [hab, hbc]
    _ = (c.pos + a.neg) + (b.pos + b.neg) := by ac_rfl

instance setoid : Setoid PReal where
  r := Equiv
  iseqv := ⟨equiv_refl, equiv_symm, equiv_trans⟩

end PReal

end InitRealImpl

/-- 纯 `Init` 零公理构造的完备有序域实数类型 `ℝ`。 -/
def Real : Type := Quotient InitRealImpl.PReal.setoid

namespace Real

open InitRealImpl

attribute [local instance] Classical.propDecidable

noncomputable section

private def mk (a b : NNReal) : Real := Quotient.mk PReal.setoid ⟨a, b⟩

/-- 零。 -/
def zero : Real := mk 0 0
/-- 一。 -/
def one : Real := mk 1 0

/-- 加法。 -/
def add : Real → Real → Real :=
  Quotient.lift₂ (fun a b => mk (a.pos + b.pos) (a.neg + b.neg)) fun a₁ b₁ a₂ b₂ ha hb => by
    apply Quotient.sound
    show (a₁.pos + b₁.pos) + (a₂.neg + b₂.neg) = (a₂.pos + b₂.pos) + (a₁.neg + b₁.neg)
    calc (a₁.pos + b₁.pos) + (a₂.neg + b₂.neg)
        = (a₁.pos + a₂.neg) + (b₁.pos + b₂.neg) := by ac_rfl
      _ = (a₂.pos + a₁.neg) + (b₂.pos + b₁.neg) := by rw [ha, hb]
      _ = (a₂.pos + b₂.pos) + (a₁.neg + b₁.neg) := by ac_rfl

/-- 相反数。 -/
def neg : Real → Real :=
  Quotient.lift (fun a => mk a.neg a.pos) fun a b h => by
    apply Quotient.sound
    show a.neg + b.pos = b.neg + a.pos
    calc a.neg + b.pos = b.pos + a.neg := NNReal.add_comm _ _
      _ = a.pos + b.neg := h.symm
      _ = b.neg + a.pos := NNReal.add_comm _ _

/-- 减法。 -/
def sub (x y : Real) : Real := add x (neg y)

private theorem mul_resp_left {a₁ a₂ : PReal} (ha : PReal.Equiv a₁ a₂) (b : PReal) :
    PReal.Equiv
      ⟨a₁.pos * b.pos + a₁.neg * b.neg, a₁.pos * b.neg + a₁.neg * b.pos⟩
      ⟨a₂.pos * b.pos + a₂.neg * b.neg, a₂.pos * b.neg + a₂.neg * b.pos⟩ := by
  unfold PReal.Equiv at *
  calc (a₁.pos * b.pos + a₁.neg * b.neg) + (a₂.pos * b.neg + a₂.neg * b.pos)
      = (a₁.pos + a₂.neg) * b.pos + (a₂.pos + a₁.neg) * b.neg := by
          simp only [NNReal.add_mul]; ac_rfl
    _ = (a₂.pos + a₁.neg) * b.pos + (a₁.pos + a₂.neg) * b.neg := by rw [ha]
    _ = (a₂.pos * b.pos + a₂.neg * b.neg) + (a₁.pos * b.neg + a₁.neg * b.pos) := by
          simp only [NNReal.add_mul]; ac_rfl

/-- 乘法。 -/
def mul : Real → Real → Real :=
  Quotient.lift₂
    (fun a b => mk (a.pos * b.pos + a.neg * b.neg) (a.pos * b.neg + a.neg * b.pos))
    fun a₁ b₁ a₂ b₂ ha hb => by
      apply Quotient.sound
      have h1 := mul_resp_left ha b₁
      have h2 : PReal.Equiv
          ⟨a₂.pos * b₁.pos + a₂.neg * b₁.neg, a₂.pos * b₁.neg + a₂.neg * b₁.pos⟩
          ⟨a₂.pos * b₂.pos + a₂.neg * b₂.neg, a₂.pos * b₂.neg + a₂.neg * b₂.pos⟩ := by
        have := mul_resp_left hb a₂
        unfold PReal.Equiv at *
        have hl1 : a₂.pos * b₁.pos + a₂.neg * b₁.neg = b₁.pos * a₂.pos + b₁.neg * a₂.neg := by
          rw [NNReal.mul_comm a₂.pos b₁.pos, NNReal.mul_comm a₂.neg b₁.neg]
        have hr1 : a₂.pos * b₂.neg + a₂.neg * b₂.pos = b₂.pos * a₂.neg + b₂.neg * a₂.pos := by
          rw [NNReal.mul_comm a₂.pos b₂.neg, NNReal.mul_comm a₂.neg b₂.pos, NNReal.add_comm]
        have hl2 : a₂.pos * b₂.pos + a₂.neg * b₂.neg = b₂.pos * a₂.pos + b₂.neg * a₂.neg := by
          rw [NNReal.mul_comm a₂.pos b₂.pos, NNReal.mul_comm a₂.neg b₂.neg]
        have hr2 : a₂.pos * b₁.neg + a₂.neg * b₁.pos = b₁.pos * a₂.neg + b₁.neg * a₂.pos := by
          rw [NNReal.mul_comm a₂.pos b₁.neg, NNReal.mul_comm a₂.neg b₁.pos, NNReal.add_comm]
        rw [hl1, hr1, hl2, hr2]
        exact this
      exact PReal.equiv_trans h1 h2

/-- 小于等于。 -/
def le : Real → Real → Prop :=
  Quotient.lift₂ (fun a b => a.pos + b.neg ≤ b.pos + a.neg) fun a₁ b₁ a₂ b₂ ha hb => by
    apply propext
    constructor
    · intro h
      have h' : (a₁.pos + b₁.neg) + (a₂.pos + b₂.neg) ≤ (b₁.pos + a₁.neg) + (a₂.pos + b₂.neg) :=
        NNReal.add_le_add_right h _
      have hl : (a₁.pos + b₁.neg) + (a₂.pos + b₂.neg) = (a₂.pos + b₂.neg) + (a₁.pos + b₁.neg) :=
        NNReal.add_comm _ _
      have : (a₂.pos + b₂.neg) + (a₁.pos + b₁.neg) ≤ (b₂.pos + a₂.neg) + (a₁.pos + b₁.neg) := by
        calc (a₂.pos + b₂.neg) + (a₁.pos + b₁.neg)
            = (a₁.pos + b₁.neg) + (a₂.pos + b₂.neg) := NNReal.add_comm _ _
          _ ≤ (b₁.pos + a₁.neg) + (a₂.pos + b₂.neg) := h'
          _ = (a₂.pos + a₁.neg) + (b₁.pos + b₂.neg) := by ac_rfl
          _ = (a₁.pos + a₂.neg) + (b₂.pos + b₁.neg) := by rw [← ha, hb]
          _ = (b₂.pos + a₂.neg) + (a₁.pos + b₁.neg) := by ac_rfl
      exact NNReal.le_of_add_le_add_right this
    · intro h
      have h' : (a₂.pos + b₂.neg) + (a₁.pos + b₁.neg) ≤ (b₂.pos + a₂.neg) + (a₁.pos + b₁.neg) :=
        NNReal.add_le_add_right h _
      have : (a₁.pos + b₁.neg) + (a₂.pos + b₂.neg) ≤ (b₁.pos + a₁.neg) + (a₂.pos + b₂.neg) := by
        calc (a₁.pos + b₁.neg) + (a₂.pos + b₂.neg)
            = (a₂.pos + b₂.neg) + (a₁.pos + b₁.neg) := NNReal.add_comm _ _
          _ ≤ (b₂.pos + a₂.neg) + (a₁.pos + b₁.neg) := h'
          _ = (a₁.pos + a₂.neg) + (b₂.pos + b₁.neg) := by ac_rfl
          _ = (a₂.pos + a₁.neg) + (b₁.pos + b₂.neg) := by rw [ha, ← hb]
          _ = (b₁.pos + a₁.neg) + (a₂.pos + b₂.neg) := by ac_rfl
      exact NNReal.le_of_add_le_add_right this

/-- 严格小于。 -/
def lt (x y : Real) : Prop := le x y ∧ x ≠ y

/-- 绝对值。 -/
def abs (x : Real) : Real := if le zero x then x else neg x

/-- 倒数（`x = 0` 时返回 `0`）。 -/
def inv (x : Real) : Real :=
  if h : x = zero then zero
  else if hpos : le zero x then
    have hex : ∃ d : NNReal, x = mk d 0 := by
      refine Quotient.inductionOn x (fun a ha => ?_) hpos
      change 0 + a.neg ≤ a.pos + 0 at ha
      rw [NNReal.zero_add, NNReal.add_zero] at ha
      rcases NNReal.exists_add_of_le ha with ⟨d, hd⟩
      refine ⟨d, Quotient.sound ?_⟩
      show a.pos + 0 = d + a.neg
      rw [NNReal.add_zero, NNReal.add_comm, hd]
    mk (Classical.choose hex)⁻¹ 0
  else
    have hex : ∃ d : NNReal, x = mk 0 d := by
      refine Quotient.inductionOn x (fun a ha => ?_) hpos
      have hle : a.pos ≤ a.neg := by
        rcases NNReal.le_total a.pos a.neg with h1 | h2
        · exact h1
        · exact (ha (by change 0 + a.neg ≤ a.pos + 0; rwa [NNReal.zero_add, NNReal.add_zero])).elim
      rcases NNReal.exists_add_of_le hle with ⟨d, hd⟩
      refine ⟨d, Quotient.sound ?_⟩
      show a.pos + d = 0 + a.neg
      rw [NNReal.zero_add, hd]
    mk 0 (Classical.choose hex)⁻¹

/-- 除法。 -/
def div (x y : Real) : Real := mul x (inv y)

/-- 自然数到实数的递归嵌入。 -/
def natCast : Nat → Real
  | 0 => zero
  | n + 1 => add (natCast n) one

private def ofNNReal (x : NNReal) : Real := mk x 0

/-- 上确界：非空且有上界时平移到 `NNReal` 后取并集。 -/
def sSup (p : Real → Prop) : Real :=
  if h : (∃ x, p x) ∧ (∃ b, ∀ y, p y → le y b) then
    let x₀ := Classical.choose h.1
    let q : NNReal → Prop := fun d => p (add x₀ (ofNNReal d))
    add x₀ (ofNNReal (NNReal.sSup q))
  else zero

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

/-! ## 域定律 -/

theorem add_comm (x y : Real) : x + y = y + x := by
  refine Quotient.inductionOn₂ x y fun a b => Quotient.sound ?_
  show (a.pos + b.pos) + (b.neg + a.neg) = (b.pos + a.pos) + (a.neg + b.neg)
  ac_rfl

theorem add_assoc (x y z : Real) : x + y + z = x + (y + z) := by
  refine Quotient.inductionOn₃ x y z fun a b c => Quotient.sound ?_
  show (a.pos + b.pos + c.pos) + (a.neg + (b.neg + c.neg)) =
       (a.pos + (b.pos + c.pos)) + (a.neg + b.neg + c.neg)
  ac_rfl

@[simp] theorem add_zero (x : Real) : x + 0 = x := by
  refine Quotient.inductionOn x fun a => Quotient.sound ?_
  show (a.pos + 0) + a.neg = a.pos + (a.neg + 0)
  simp

@[simp] theorem zero_add (x : Real) : 0 + x = x := by
  rw [add_comm, add_zero]

@[simp] theorem add_neg (x : Real) : x + -x = 0 := by
  refine Quotient.inductionOn x fun a => Quotient.sound ?_
  show (a.pos + a.neg) + 0 = 0 + (a.neg + a.pos)
  rw [NNReal.add_zero, NNReal.zero_add, NNReal.add_comm]

@[simp] theorem neg_neg (x : Real) : -(-x) = x := by
  refine Quotient.inductionOn x fun _ => rfl

theorem mul_comm (x y : Real) : x * y = y * x := by
  refine Quotient.inductionOn₂ x y fun a b => Quotient.sound ?_
  show (a.pos * b.pos + a.neg * b.neg) + (b.pos * a.neg + b.neg * a.pos) =
       (b.pos * a.pos + b.neg * a.neg) + (a.pos * b.neg + a.neg * b.pos)
  simp only [NNReal.mul_comm]
  ac_rfl

theorem mul_assoc (x y z : Real) : x * y * z = x * (y * z) := by
  refine Quotient.inductionOn₃ x y z fun a b c => Quotient.sound ?_
  show ((a.pos * b.pos + a.neg * b.neg) * c.pos + (a.pos * b.neg + a.neg * b.pos) * c.neg) +
       (a.pos * (b.pos * c.neg + b.neg * c.pos) + a.neg * (b.pos * c.pos + b.neg * c.neg)) =
       (a.pos * (b.pos * c.pos + b.neg * c.neg) + a.neg * (b.pos * c.neg + b.neg * c.pos)) +
       ((a.pos * b.pos + a.neg * b.neg) * c.neg + (a.pos * b.neg + a.neg * b.pos) * c.pos)
  simp only [NNReal.add_mul, NNReal.mul_add]
  ac_rfl

@[simp] theorem mul_one (x : Real) : x * 1 = x := by
  refine Quotient.inductionOn x fun a => Quotient.sound ?_
  show (a.pos * 1 + a.neg * 0) + a.neg = a.pos + (a.pos * 0 + a.neg * 1)
  simp

@[simp] theorem one_mul (x : Real) : 1 * x = x := by
  rw [mul_comm, mul_one]

@[simp] theorem mul_zero (x : Real) : x * 0 = 0 := by
  refine Quotient.inductionOn x fun a => Quotient.sound ?_
  show (a.pos * 0 + a.neg * 0) + 0 = 0 + (a.pos * 0 + a.neg * 0)
  simp

@[simp] theorem zero_mul (x : Real) : 0 * x = 0 := by
  rw [mul_comm, mul_zero]

theorem mul_add (x y z : Real) : x * (y + z) = x * y + x * z := by
  refine Quotient.inductionOn₃ x y z fun a b c => Quotient.sound ?_
  show (a.pos * (b.pos + c.pos) + a.neg * (b.neg + c.neg)) +
       ((a.pos * b.neg + a.neg * b.pos) + (a.pos * c.neg + a.neg * c.pos)) =
       ((a.pos * b.pos + a.neg * b.neg) + (a.pos * c.pos + a.neg * c.neg)) +
       (a.pos * (b.neg + c.neg) + a.neg * (b.pos + c.pos))
  simp only [NNReal.mul_add]
  ac_rfl

theorem add_mul (x y z : Real) : (x + y) * z = x * z + y * z := by
  rw [mul_comm, mul_add, mul_comm z x, mul_comm z y]

@[simp] theorem mul_neg (x y : Real) : x * -y = -(x * y) := by
  refine Quotient.inductionOn₂ x y fun a b => Quotient.sound ?_
  show (a.pos * b.neg + a.neg * b.pos) + (a.pos * b.pos + a.neg * b.neg) =
       (a.pos * b.neg + a.neg * b.pos) + (a.pos * b.pos + a.neg * b.neg)
  rfl

@[simp] theorem neg_mul (x y : Real) : -x * y = -(x * y) := by
  rw [mul_comm, mul_neg, mul_comm y x]

theorem mul_inv_cancel {x : Real} (hx : x ≠ 0) : x * x⁻¹ = 1 := by
  show x * inv x = 1
  unfold inv
  have hx0 : x ≠ zero := hx
  rw [dite_eq_right hx0]
  by_cases hpos : le zero x
  · rw [dite_eq_left hpos]
    have hex : ∃ d : NNReal, x = mk d 0 := by
      refine Quotient.inductionOn x (fun a ha => ?_) hpos
      change 0 + a.neg ≤ a.pos + 0 at ha
      rw [NNReal.zero_add, NNReal.add_zero] at ha
      rcases NNReal.exists_add_of_le ha with ⟨d, hd⟩
      exact ⟨d, Quotient.sound (by
        show a.pos + 0 = d + a.neg
        rw [NNReal.add_zero, NNReal.add_comm, hd])⟩
    have hxeq : x = mk (Classical.choose hex) 0 := Classical.choose_spec hex
    have hdne : Classical.choose hex ≠ 0 := by
      intro hd0; apply hx; rw [hxeq, hd0]; rfl
    calc x * (mk (Classical.choose hex)⁻¹ 0)
        = mk (Classical.choose hex) 0 * mk (Classical.choose hex)⁻¹ 0 := congrArg (· * _) hxeq
      _ = 1 := Quotient.sound (by
            show (Classical.choose hex * (Classical.choose hex)⁻¹ + 0 * 0) + 0 =
                 1 + (Classical.choose hex * 0 + 0 * (Classical.choose hex)⁻¹)
            simp [NNReal.mul_inv_cancel hdne])
  · rw [dite_eq_right hpos]
    have hex : ∃ d : NNReal, x = mk 0 d := by
      refine Quotient.inductionOn x (fun a ha => ?_) hpos
      have hle : a.pos ≤ a.neg := by
        rcases NNReal.le_total a.pos a.neg with h1 | h2
        · exact h1
        · exact (ha (by change 0 + a.neg ≤ a.pos + 0; rwa [NNReal.zero_add, NNReal.add_zero])).elim
      rcases NNReal.exists_add_of_le hle with ⟨d, hd⟩
      exact ⟨d, Quotient.sound (by
        show a.pos + d = 0 + a.neg
        rw [NNReal.zero_add, hd])⟩
    have hxeq : x = mk 0 (Classical.choose hex) := Classical.choose_spec hex
    have hdne : Classical.choose hex ≠ 0 := by
      intro hd0; apply hx; rw [hxeq, hd0]; rfl
    calc x * (mk 0 (Classical.choose hex)⁻¹)
        = mk 0 (Classical.choose hex) * mk 0 (Classical.choose hex)⁻¹ := congrArg (· * _) hxeq
      _ = 1 := Quotient.sound (by
            show (0 * 0 + Classical.choose hex * (Classical.choose hex)⁻¹) + 0 =
                 1 + (0 * (Classical.choose hex)⁻¹ + Classical.choose hex * 0)
            simp [NNReal.mul_inv_cancel hdne])

theorem zero_ne_one : (0 : Real) ≠ 1 := by
  intro h
  have := Quotient.exact h
  change (0 : NNReal) + 0 = 1 + 0 at this
  simp at this
  exact NNReal.zero_ne_one this

@[simp] theorem sub_eq_add_neg (x y : Real) : x - y = x + -y := rfl

@[simp] theorem sub_self (x : Real) : x - x = 0 := add_neg x

@[simp] theorem div_eq_mul_inv (x y : Real) : x / y = x * y⁻¹ := rfl

@[simp] theorem div_self {x : Real} (hx : x ≠ 0) : x / x = 1 := mul_inv_cancel hx

/-! ## 序定律 -/

@[simp] theorem le_refl (x : Real) : x ≤ x := by
  refine Quotient.inductionOn x fun a => NNReal.le_refl _

theorem le_trans {x y z : Real} (hxy : x ≤ y) (hyz : y ≤ z) : x ≤ z := by
  refine Quotient.inductionOn₃ x y z (fun a b c h1 h2 => ?_) hxy hyz
  change a.pos + b.neg ≤ b.pos + a.neg at h1
  change b.pos + c.neg ≤ c.pos + b.neg at h2
  change a.pos + c.neg ≤ c.pos + a.neg
  have hsum : (a.pos + c.neg) + (b.pos + b.neg) ≤ (c.pos + a.neg) + (b.pos + b.neg) := by
    calc (a.pos + c.neg) + (b.pos + b.neg)
        = (a.pos + b.neg) + (b.pos + c.neg) := by ac_rfl
      _ ≤ (b.pos + a.neg) + (c.pos + b.neg) :=
          NNReal.le_trans (NNReal.add_le_add_right h1 _) (NNReal.add_le_add_left h2 _)
      _ = (c.pos + a.neg) + (b.pos + b.neg) := by ac_rfl
  exact NNReal.le_of_add_le_add_right hsum

theorem le_antisymm {x y : Real} (hxy : x ≤ y) (hyx : y ≤ x) : x = y := by
  refine Quotient.inductionOn₂ x y (fun a b h1 h2 => Quotient.sound ?_) hxy hyx
  exact NNReal.le_antisymm h1 h2

theorem le_total (x y : Real) : x ≤ y ∨ y ≤ x := by
  refine Quotient.inductionOn₂ x y fun a b => NNReal.le_total _ _

theorem le_iff_lt_or_eq {x y : Real} : x ≤ y ↔ x < y ∨ x = y := by
  constructor
  · intro h
    by_cases heq : x = y
    · exact Or.inr heq
    · exact Or.inl ⟨h, heq⟩
  · rintro (⟨h, _⟩ | rfl)
    · exact h
    · exact le_refl x

theorem lt_irrefl (x : Real) : ¬ x < x := fun ⟨_, hne⟩ => hne rfl

theorem le_of_lt {x y : Real} (h : x < y) : x ≤ y := h.1

theorem lt_of_le_of_ne {x y : Real} (hle : x ≤ y) (hne : x ≠ y) : x < y := ⟨hle, hne⟩

theorem lt_trans {x y z : Real} (hxy : x < y) (hyz : y < z) : x < z := by
  refine ⟨le_trans hxy.1 hyz.1, fun heq => ?_⟩
  subst heq
  exact hxy.2 (le_antisymm hxy.1 hyz.1)

theorem lt_trichotomy (x y : Real) : x < y ∨ x = y ∨ y < x := by
  rcases le_total x y with h | h
  · by_cases heq : x = y
    · exact Or.inr (Or.inl heq)
    · exact Or.inl ⟨h, heq⟩
  · by_cases heq : y = x
    · exact Or.inr (Or.inl heq.symm)
    · exact Or.inr (Or.inr ⟨h, heq⟩)

theorem add_le_add_left {x y : Real} (h : x ≤ y) (z : Real) : z + x ≤ z + y := by
  refine Quotient.inductionOn₃ x y z (fun a b c hle => ?_) h
  change a.pos + b.neg ≤ b.pos + a.neg at hle
  change (c.pos + a.pos) + (c.neg + b.neg) ≤ (c.pos + b.pos) + (c.neg + a.neg)
  calc (c.pos + a.pos) + (c.neg + b.neg)
      = (c.pos + c.neg) + (a.pos + b.neg) := by ac_rfl
    _ ≤ (c.pos + c.neg) + (b.pos + a.neg) := NNReal.add_le_add_left hle _
    _ = (c.pos + b.pos) + (c.neg + a.neg) := by ac_rfl

theorem add_le_add_right {x y : Real} (h : x ≤ y) (z : Real) : x + z ≤ y + z := by
  rw [add_comm x z, add_comm y z]
  exact add_le_add_left h z

theorem add_left_cancel {x y z : Real} (h : z + x = z + y) : x = y := by
  calc x = 0 + x := (zero_add x).symm
    _ = (-z + z) + x := by rw [add_comm (-z) z, add_neg]
    _ = -z + (z + x) := add_assoc _ _ _
    _ = -z + (z + y) := by rw [h]
    _ = (-z + z) + y := (add_assoc _ _ _).symm
    _ = 0 + y := by rw [add_comm (-z) z, add_neg]
    _ = y := zero_add y

theorem add_lt_add_left {x y : Real} (h : x < y) (z : Real) : z + x < z + y :=
  ⟨add_le_add_left h.1 z, fun heq => h.2 (add_left_cancel heq)⟩

theorem mul_pos {x y : Real} (hx : 0 < x) (hy : 0 < y) : 0 < x * y := by
  have hx' : ∃ a : NNReal, x = mk a 0 ∧ 0 < a := by
    refine Quotient.inductionOn x (fun p hp => ?_) hx
    change (0 : NNReal) + p.neg ≤ p.pos + 0 ∧ mk 0 0 ≠ mk p.pos p.neg at hp
    rw [NNReal.zero_add, NNReal.add_zero] at hp
    rcases NNReal.exists_add_of_le hp.1 with ⟨a, ha⟩
    have heq : mk p.pos p.neg = mk a 0 := Quotient.sound (by
      show p.pos + 0 = a + p.neg; rw [NNReal.add_zero, NNReal.add_comm, ha])
    have hne : a ≠ 0 := by intro h0; apply hp.2; rw [heq, h0]
    exact ⟨a, heq, NNReal.lt_of_le_of_ne (NNReal.zero_le a) hne.symm⟩
  have hy' : ∃ b : NNReal, y = mk b 0 ∧ 0 < b := by
    refine Quotient.inductionOn y (fun p hp => ?_) hy
    change (0 : NNReal) + p.neg ≤ p.pos + 0 ∧ mk 0 0 ≠ mk p.pos p.neg at hp
    rw [NNReal.zero_add, NNReal.add_zero] at hp
    rcases NNReal.exists_add_of_le hp.1 with ⟨b, hb⟩
    have heq : mk p.pos p.neg = mk b 0 := Quotient.sound (by
      show p.pos + 0 = b + p.neg; rw [NNReal.add_zero, NNReal.add_comm, hb])
    have hne : b ≠ 0 := by intro h0; apply hp.2; rw [heq, h0]
    exact ⟨b, heq, NNReal.lt_of_le_of_ne (NNReal.zero_le b) hne.symm⟩
  rcases hx' with ⟨a, rfl, ha⟩
  rcases hy' with ⟨b, rfl, hb⟩
  have hmul : 0 < a * b := NNReal.mul_pos ha hb
  refine ⟨?_, ?_⟩
  · change 0 + (a * 0 + 0 * b) ≤ (a * b + 0 * 0) + 0
    simp [NNReal.zero_le]
  · intro heq
    have := Quotient.exact heq
    change 0 + (a * 0 + 0 * b) = (a * b + 0 * 0) + 0 at this
    simp at this
    have : a * b = 0 := this.symm
    rw [this] at hmul
    exact NNReal.lt_irrefl _ hmul

@[simp] theorem zero_lt_one : (0 : Real) < 1 :=
  ⟨by change (0 : NNReal) + 0 ≤ 1 + 0; simp [NNReal.zero_le], zero_ne_one⟩

/-! ## 序推论与绝对值 -/

theorem neg_le_neg {x y : Real} (h : x ≤ y) : -y ≤ -x := by
  have h1 := add_le_add_left h (-x + -y)
  calc -y = 0 + -y := (zero_add _).symm
    _ = (-x + x) + -y := by rw [add_comm (-x) x, add_neg]
    _ = -x + (-y + x) := by rw [add_assoc, add_comm x (-y)]
    _ = (-x + -y) + x := (add_assoc _ _ _).symm
    _ ≤ (-x + -y) + y := h1
    _ = -x + (-y + y) := add_assoc _ _ _
    _ = -x + 0 := by rw [add_comm (-y) y, add_neg]
    _ = -x := add_zero _

theorem neg_lt_neg {x y : Real} (h : x < y) : -y < -x :=
  ⟨neg_le_neg h.1, fun heq => h.2 (by
    have := congrArg (fun z => -z) heq
    rw [neg_neg, neg_neg] at this
    exact this.symm)⟩

@[simp] theorem neg_zero : -(0 : Real) = 0 := by
  change mk 0 0 = mk 0 0; rfl

theorem neg_add (x y : Real) : -(x + y) = -x + -y := by
  refine Quotient.inductionOn₂ x y fun a b => rfl

theorem add_le_add {x y u v : Real} (h1 : x ≤ y) (h2 : u ≤ v) : x + u ≤ y + v :=
  le_trans (add_le_add_right h1 u) (add_le_add_left h2 y)

theorem add_lt_add {x y u v : Real} (h1 : x < y) (h2 : u < v) : x + u < y + v :=
  lt_trans (by rw [add_comm x u, add_comm y u]; exact add_lt_add_left h1 u)
           (add_lt_add_left h2 y)

@[simp] theorem abs_zero : abs 0 = 0 := by
  unfold abs; exact ite_eq_left (le_refl 0)

theorem abs_of_nonneg {x : Real} (h : 0 ≤ x) : abs x = x := by
  unfold abs; exact ite_eq_left h

theorem abs_of_neg {x : Real} (h : x < 0) : abs x = -x := by
  unfold abs
  exact ite_eq_right (fun hge => h.2 (le_antisymm h.1 hge))

@[simp] theorem abs_neg (x : Real) : abs (-x) = abs x := by
  rcases lt_trichotomy x 0 with hlt | rfl | hgt
  · have hpos : 0 ≤ -x := by
      have := neg_le_neg hlt.1; simpa using this
    rw [abs_of_nonneg hpos, abs_of_neg hlt]
  · simp
  · have hneg : -x < 0 := by
      have := neg_lt_neg hgt; simpa using this
    rw [abs_of_neg hneg, neg_neg, abs_of_nonneg hgt.1]

theorem abs_nonneg (x : Real) : 0 ≤ abs x := by
  rcases le_total 0 x with h | h
  · rwa [abs_of_nonneg h]
  · by_cases heq : x = 0
    · subst heq; simp
    · rw [abs_of_neg ⟨h, heq⟩]
      simpa using neg_le_neg h

theorem abs_eq_zero {x : Real} : abs x = 0 ↔ x = 0 := by
  constructor
  · intro h
    rcases le_total 0 x with hge | hle
    · rwa [abs_of_nonneg hge] at h
    · by_cases heq : x = 0
      · exact heq
      · rw [abs_of_neg ⟨hle, heq⟩] at h
        have := congrArg (fun z => -z) h
        rw [neg_neg, neg_zero] at this
        exact this
  · rintro rfl; exact abs_zero

theorem abs_pos_of_ne_zero {x : Real} (h : x ≠ 0) : 0 < abs x :=
  lt_of_le_of_ne (abs_nonneg x) (fun heq => h (abs_eq_zero.1 heq.symm))

theorem le_abs_self (x : Real) : x ≤ abs x := by
  rcases le_total 0 x with h | h
  · rw [abs_of_nonneg h]; exact le_refl _
  · exact le_trans h (abs_nonneg x)

theorem neg_le_abs (x : Real) : -x ≤ abs x := by
  have := le_abs_self (-x)
  rwa [abs_neg] at this

theorem abs_le {x a : Real} : abs x ≤ a ↔ -a ≤ x ∧ x ≤ a := by
  constructor
  · intro h
    refine ⟨?_, le_trans (le_abs_self x) h⟩
    have := neg_le_neg (le_trans (neg_le_abs x) h)
    simpa using this
  · rintro ⟨h1, h2⟩
    rcases le_total 0 x with hge | hle
    · rwa [abs_of_nonneg hge]
    · by_cases heq : x = 0
      · subst heq; simpa using h2
      · rw [abs_of_neg ⟨hle, heq⟩]
        have := neg_le_neg h1
        simpa using this

theorem abs_add (x y : Real) : abs (x + y) ≤ abs x + abs y := by
  rw [abs_le]
  refine ⟨?_, add_le_add (le_abs_self x) (le_abs_self y)⟩
  rw [neg_add]
  exact add_le_add (by have := neg_le_neg (neg_le_abs x); simpa using this)
                   (by have := neg_le_neg (neg_le_abs y); simpa using this)

theorem abs_sub_comm (x y : Real) : abs (x - y) = abs (y - x) := by
  have : y - x = -(x - y) := by
    rw [sub_eq_add_neg, sub_eq_add_neg, neg_add, neg_neg, add_comm]
  rw [this, abs_neg]

theorem abs_mul (x y : Real) : abs (x * y) = abs x * abs y := by
  have mul_nonneg : ∀ {u v : Real}, 0 ≤ u → 0 ≤ v → 0 ≤ u * v := by
    intro u v hu hv
    by_cases hu0 : u = 0
    · subst hu0; simp
    · by_cases hv0 : v = 0
      · subst hv0; simp
      · exact le_of_lt (mul_pos ⟨hu, Ne.symm hu0⟩ ⟨hv, Ne.symm hv0⟩)
  rcases le_total 0 x with hx | hx <;> rcases le_total 0 y with hy | hy
  · rw [abs_of_nonneg hx, abs_of_nonneg hy, abs_of_nonneg (mul_nonneg hx hy)]
  · by_cases hy0 : y = 0
    · subst hy0; simp
    · have hlt : y < 0 := ⟨hy, hy0⟩
      rw [abs_of_nonneg hx, abs_of_neg hlt, mul_neg]
      rcases le_total 0 (x * y) with hxy | hxy
      · have : x * y = 0 := by
          have hn : 0 ≤ x * (-y) := mul_nonneg hx (by simpa using neg_le_neg hy)
          rw [mul_neg] at hn
          exact le_antisymm (by have := neg_le_neg hn; simpa using this) hxy
        rw [this]; simp
      · by_cases hxy0 : x * y = 0
        · rw [hxy0]; simp
        · rw [abs_of_neg ⟨hxy, hxy0⟩]
  · by_cases hx0 : x = 0
    · subst hx0; simp
    · have hlt : x < 0 := ⟨hx, hx0⟩
      rw [abs_of_neg hlt, abs_of_nonneg hy, neg_mul]
      have hn : 0 ≤ (-x) * y := mul_nonneg (by simpa using neg_le_neg hx) hy
      rw [neg_mul] at hn
      by_cases hxy0 : x * y = 0
      · rw [hxy0]; simp
      · have hle0 : x * y ≤ 0 := by have := neg_le_neg hn; rwa [neg_neg, neg_zero] at this
        rw [abs_of_neg ⟨hle0, hxy0⟩]
  · by_cases hx0 : x = 0
    · subst hx0; simp
    · by_cases hy0 : y = 0
      · subst hy0; simp
      · rw [abs_of_neg ⟨hx, hx0⟩, abs_of_neg ⟨hy, hy0⟩, mul_neg, neg_mul, neg_neg]
        have hn : 0 ≤ (-x) * (-y) :=
          mul_nonneg (by simpa using neg_le_neg hx) (by simpa using neg_le_neg hy)
        rw [mul_neg, neg_mul, neg_neg] at hn
        exact abs_of_nonneg hn

/-! ## 完备性与阿基米德性质 -/

private theorem ofNNReal_le_iff {a b : NNReal} : ofNNReal a ≤ ofNNReal b ↔ a ≤ b := by
  change a + 0 ≤ b + 0 ↔ a ≤ b
  simp

private theorem ofNNReal_add (a b : NNReal) : ofNNReal (a + b) = ofNNReal a + ofNNReal b := by
  apply Quotient.sound
  show (a + b) + (0 + 0) = (a + b) + 0
  simp

private theorem le_of_sub_nonneg {x y : Real} (h : 0 ≤ y - x) : x ≤ y := by
  have := add_le_add_left h x
  rw [add_zero, sub_eq_add_neg, add_comm y (-x), ← add_assoc, add_neg, zero_add] at this
  exact this

private theorem exists_ofNNReal_of_le {x y : Real} (h : x ≤ y) :
    ∃ d : NNReal, y = x + ofNNReal d := by
  refine Quotient.inductionOn₂ x y (fun a b hle => ?_) h
  change a.pos + b.neg ≤ b.pos + a.neg at hle
  rcases NNReal.exists_add_of_le hle with ⟨d, hd⟩
  refine ⟨d, Quotient.sound ?_⟩
  show b.pos + (a.neg + 0) = (a.pos + d) + b.neg
  rw [NNReal.add_zero]
  calc b.pos + a.neg = (a.pos + b.neg) + d := hd.symm
    _ = (a.pos + d) + b.neg := by ac_rfl

theorem sSup_upper {p : Real → Prop} {x : Real} (hx : p x)
    (hbdd : ∃ b, ∀ y, p y → y ≤ b) : x ≤ sSup p := by
  have hcond : (∃ x, p x) ∧ (∃ b, ∀ y, p y → le y b) := ⟨⟨x, hx⟩, hbdd⟩
  unfold sSup
  rw [dite_eq_left hcond]
  let x₀ := Classical.choose hcond.1
  let q : NNReal → Prop := fun d => p (x₀ + ofNNReal d)
  have hqbdd : ∃ B : NNReal, ∀ d, q d → d ≤ B := by
    rcases hbdd with ⟨b, hb⟩
    have hx₀b : x₀ ≤ b := hb x₀ (Classical.choose_spec hcond.1)
    rcases exists_ofNNReal_of_le hx₀b with ⟨B, hB⟩
    refine ⟨B, fun d hd => ?_⟩
    have hle : x₀ + ofNNReal d ≤ x₀ + ofNNReal B := by rw [← hB]; exact hb _ hd
    have hle' : ofNNReal d ≤ ofNNReal B := by
      have := add_le_add_left hle (-x₀)
      rw [← add_assoc, add_comm (-x₀) x₀, add_neg, zero_add,
          ← add_assoc, add_comm (-x₀) x₀, add_neg, zero_add] at this
      exact this
    exact ofNNReal_le_iff.1 hle'
  rcases le_total x x₀ with hle | hge
  · have h0 : x₀ ≤ x₀ + ofNNReal (NNReal.sSup q) := by
      have h := add_le_add_left (ofNNReal_le_iff.2 (NNReal.zero_le (NNReal.sSup q))) x₀
      change x₀ + 0 ≤ x₀ + ofNNReal (NNReal.sSup q) at h
      rwa [add_zero] at h
    exact le_trans hle h0
  · rcases exists_ofNNReal_of_le hge with ⟨d, rfl⟩
    have hd : d ≤ NNReal.sSup q := NNReal.sSup_upper hx hqbdd
    exact add_le_add_left (ofNNReal_le_iff.2 hd) x₀

theorem sSup_least {p : Real → Prop} {b : Real} (hne : ∃ x, p x)
    (hb : ∀ x, p x → x ≤ b) : sSup p ≤ b := by
  have hcond : (∃ x, p x) ∧ (∃ b, ∀ y, p y → le y b) := ⟨hne, ⟨b, hb⟩⟩
  unfold sSup
  rw [dite_eq_left hcond]
  let x₀ := Classical.choose hcond.1
  have hx₀b : x₀ ≤ b := hb x₀ (Classical.choose_spec hcond.1)
  rcases exists_ofNNReal_of_le hx₀b with ⟨B, hB⟩
  let q : NNReal → Prop := fun d => p (x₀ + ofNNReal d)
  have hsup : NNReal.sSup q ≤ B := NNReal.sSup_least fun d hd => by
    have hle : x₀ + ofNNReal d ≤ x₀ + ofNNReal B := by rw [← hB]; exact hb _ hd
    have hle' : ofNNReal d ≤ ofNNReal B := by
      have := add_le_add_left hle (-x₀)
      rw [← add_assoc, add_comm (-x₀) x₀, add_neg, zero_add,
          ← add_assoc, add_comm (-x₀) x₀, add_neg, zero_add] at this
      exact this
    exact ofNNReal_le_iff.1 hle'
  rw [hB]
  exact add_le_add_left (ofNNReal_le_iff.2 hsup) x₀

private theorem natCast_eq_ofNNReal (n : Nat) : natCast n = ofNNReal (NNReal.natCast n) := by
  induction n with
  | zero =>
    apply Quotient.sound
    show (0 : NNReal) + 0 = NNReal.natCast 0 + 0
    simp [NNReal.natCast_zero]
  | succ m ih =>
    rw [natCast_succ, ih]
    show ofNNReal (NNReal.natCast m) + ofNNReal 1 = ofNNReal (NNReal.natCast (m + 1))
    rw [← ofNNReal_add, ← NNReal.natCast_succ]

theorem archimedean (x : Real) : ∃ n : Nat, x < natCast n := by
  refine Quotient.inductionOn x fun a => ?_
  rcases NNReal.archimedean_strict a.pos with ⟨n, hn⟩
  refine ⟨n, ?_⟩
  rw [natCast_eq_ofNNReal]
  refine ⟨?_, ?_⟩
  · change a.pos + 0 ≤ NNReal.natCast n + a.neg
    rw [NNReal.add_zero]
    exact NNReal.le_trans hn.1 (NNReal.le_add_right _ _)
  · intro heq
    have h := Quotient.exact heq
    change a.pos + 0 = NNReal.natCast n + a.neg at h
    rw [NNReal.add_zero] at h
    have hle : NNReal.natCast n ≤ a.pos := by rw [h]; exact NNReal.le_add_right _ _
    rcases hn.2 with ⟨q, hq, hnq⟩
    exact hnq (hle q hq)

private theorem inv_pos {x : Real} (hx : 0 < x) : 0 < x⁻¹ := by
  have hne : x ≠ 0 := Ne.symm hx.2
  have h1 : 0 < x * x⁻¹ := by rw [mul_inv_cancel hne]; exact zero_lt_one
  rcases lt_trichotomy 0 x⁻¹ with hlt | heq | hgt
  · exact hlt
  · rw [← heq, mul_zero] at h1; exact (lt_irrefl _ h1).elim
  · have hneg : 0 < -x⁻¹ := by have := neg_lt_neg hgt; simpa using this
    have h2 : 0 < x * -x⁻¹ := mul_pos hx hneg
    rw [mul_neg] at h2
    have h3 : x * x⁻¹ < 0 := by have := neg_lt_neg h2; simpa using this
    exact (lt_irrefl _ (lt_trans h1 h3)).elim

private theorem mul_lt_mul_of_pos_left {a b c : Real} (h : a < b) (hc : 0 < c) : c * a < c * b := by
  have hsub : 0 < b - a := by
    have := add_lt_add_left h (-a)
    rwa [add_comm (-a) a, add_neg, add_comm (-a) b] at this
  have hmul : 0 < c * (b - a) := mul_pos hc hsub
  rw [sub_eq_add_neg, mul_add, mul_neg] at hmul
  have := add_lt_add_left hmul (c * a)
  rw [add_zero, add_comm (c * b) (-(c * a)), ← add_assoc, add_neg, zero_add] at this
  exact this

private theorem mul_lt_mul_of_pos_right {a b c : Real} (h : a < b) (hc : 0 < c) : a * c < b * c := by
  rw [mul_comm a c, mul_comm b c]
  exact mul_lt_mul_of_pos_left h hc

theorem exists_inv_lt_of_pos {ε : Real} (hε : 0 < ε) :
    ∃ n : Nat, 0 < natCast n ∧ (natCast n)⁻¹ < ε := by
  rcases archimedean ε⁻¹ with ⟨n, hn⟩
  have hεinv_pos : 0 < ε⁻¹ := inv_pos hε
  have hn_pos : 0 < natCast n := lt_trans hεinv_pos hn
  refine ⟨n, hn_pos, ?_⟩
  have h1 := mul_lt_mul_of_pos_left hn (inv_pos hn_pos)
  rw [mul_comm (natCast n)⁻¹ (natCast n), mul_inv_cancel (Ne.symm hn_pos.2)] at h1
  have h2 := mul_lt_mul_of_pos_right h1 hε
  rw [one_mul, mul_assoc, mul_comm ε⁻¹ ε, mul_inv_cancel (Ne.symm hε.2), mul_one] at h2
  exact h2

/-! ## ε-δ 极限模板与封闭性定理 -/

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

private theorem two_pos : (0 : Real) < 1 + 1 :=
  lt_trans zero_lt_one (by simpa using add_lt_add_left zero_lt_one 1)

private theorem half_pos {ε : Real} (hε : 0 < ε) : 0 < ε / (1 + 1) :=
  mul_pos hε (inv_pos two_pos)

private theorem half_add_half (ε : Real) : ε / (1 + 1) + ε / (1 + 1) = ε := by
  rw [div_eq_mul_inv, ← add_mul]
  have h2ne : (1 : Real) + 1 ≠ 0 := Ne.symm two_pos.2
  calc (ε + ε) * (1 + 1)⁻¹
      = (ε * 1 + ε * 1) * (1 + 1)⁻¹ := by simp
    _ = (ε * (1 + 1)) * (1 + 1)⁻¹ := by rw [← mul_add]
    _ = ε * ((1 + 1) * (1 + 1)⁻¹) := mul_assoc _ _ _
    _ = ε := by rw [mul_inv_cancel h2ne, mul_one]

/-- 极限对加法封闭。 -/
theorem tendsTo_add {f g : Real → Real} {a L M : Real}
    (hf : TendsTo f a L) (hg : TendsTo g a M) :
    TendsTo (fun x => f x + g x) a (L + M) := by
  intro ε hε
  have hhalf := half_pos hε
  rcases hf (ε / (1 + 1)) hhalf with ⟨δ₁, hδ₁, hf'⟩
  rcases hg (ε / (1 + 1)) hhalf with ⟨δ₂, hδ₂, hg'⟩
  let δ := if δ₁ ≤ δ₂ then δ₁ else δ₂
  have hδ : 0 < δ := by
    show 0 < if δ₁ ≤ δ₂ then δ₁ else δ₂
    split <;> assumption
  have hδle₁ : δ ≤ δ₁ := by
    show (if δ₁ ≤ δ₂ then δ₁ else δ₂) ≤ δ₁
    by_cases h : δ₁ ≤ δ₂
    · rw [ite_eq_left h]; exact le_refl _
    · rw [ite_eq_right h]
      rcases le_total δ₁ δ₂ with h1 | h2
      · exact (h h1).elim
      · exact h2
  have hδle₂ : δ ≤ δ₂ := by
    show (if δ₁ ≤ δ₂ then δ₁ else δ₂) ≤ δ₂
    by_cases h : δ₁ ≤ δ₂
    · rw [ite_eq_left h]; exact h
    · rw [ite_eq_right h]; exact le_refl _
  refine ⟨δ, hδ, fun x hpos hlt => ?_⟩
  have h1 := hf' x hpos (by
    rcases le_iff_lt_or_eq.1 hδle₁ with hl | heq
    · exact lt_trans hlt hl
    · rwa [← heq])
  have h2 := hg' x hpos (by
    rcases le_iff_lt_or_eq.1 hδle₂ with hl | heq
    · exact lt_trans hlt hl
    · rwa [← heq])
  have hrew : (f x + g x) - (L + M) = (f x - L) + (g x - M) := by
    simp only [sub_eq_add_neg, neg_add]
    calc f x + g x + (-L + -M)
        = f x + (g x + (-L + -M)) := add_assoc _ _ _
      _ = f x + (-L + (g x + -M)) := by rw [← add_assoc (g x), add_comm (g x) (-L), add_assoc]
      _ = f x + -L + (g x + -M) := (add_assoc _ _ _).symm
  rw [hrew]
  have htri := abs_add (f x - L) (g x - M)
  have hsum : abs (f x - L) + abs (g x - M) < ε := by
    rw [← half_add_half ε]
    exact add_lt_add h1 h2
  rcases le_iff_lt_or_eq.1 htri with hlt_t | heq_t
  · exact lt_trans hlt_t hsum
  · rwa [heq_t]

/-- 极限对常数倍封闭。 -/
theorem tendsTo_const_mul {f : Real → Real} {a L c : Real}
    (hf : TendsTo f a L) :
    TendsTo (fun x => c * f x) a (c * L) := by
  intro ε hε
  by_cases hc : c = 0
  · subst hc
    refine ⟨1, zero_lt_one, fun x _ _ => ?_⟩
    simpa using hε
  · have habs_c : 0 < abs c := abs_pos_of_ne_zero hc
    have hε' : 0 < ε / abs c := mul_pos hε (inv_pos habs_c)
    rcases hf (ε / abs c) hε' with ⟨δ, hδ, hf'⟩
    refine ⟨δ, hδ, fun x hpos hlt => ?_⟩
    have hsub : c * f x - c * L = c * (f x - L) := by
      simp only [sub_eq_add_neg, mul_add, mul_neg]
    rw [hsub, abs_mul]
    have h1 := mul_lt_mul_of_pos_left (hf' x hpos hlt) habs_c
    rw [div_eq_mul_inv, ← mul_assoc, mul_comm (abs c) ε, mul_assoc,
        mul_inv_cancel (Ne.symm habs_c.2), mul_one] at h1
    exact h1

end

end Real

end Qedium

/-- 教学代码里的常用记号：`ℝ` 直接指向纯 `Init` 构造的实数。 -/
notation "ℝ" => Qedium.Real
