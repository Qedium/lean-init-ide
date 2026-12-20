/-
# TeachTactics.BasicNumberTheory — 纯 `Init` 轻量初等数论模块

本文件仅依赖 Lean 4 内置 `Init`（零 `import`、零 Mathlib），
涵盖奇偶性（`EvenNat` / `OddNat` / `EvenInt` / `OddInt`）、整除性、
同余 `ModEqNat` / `ModEqInt`、素数定义 `IsPrime` 以及欧几里得素数无穷性定理。
-/

namespace Qedium.TeachTactics

/-! ## 自然数奇偶性 -/

def EvenNat (n : Nat) : Prop := ∃ k : Nat, n = 2 * k
def OddNat (n : Nat) : Prop := ∃ k : Nat, n = 2 * k + 1

theorem evenNat_zero : EvenNat 0 := ⟨0, rfl⟩
theorem oddNat_one : OddNat 1 := ⟨0, rfl⟩

theorem evenNat_add {a b : Nat} (ha : EvenNat a) (hb : EvenNat b) : EvenNat (a + b) := by
  rcases ha with ⟨k, hk⟩
  rcases hb with ⟨m, hm⟩
  exact ⟨k + m, by omega⟩

theorem evenNat_mul_left {a b : Nat} (ha : EvenNat a) : EvenNat (a * b) := by
  rcases ha with ⟨k, hk⟩
  exact ⟨k * b, by rw [hk]; ac_rfl⟩

theorem evenNat_mul_right {a b : Nat} (hb : EvenNat b) : EvenNat (a * b) := by
  rcases hb with ⟨k, hk⟩
  exact ⟨a * k, by rw [hk]; ac_rfl⟩

theorem oddNat_add_oddNat {a b : Nat} (ha : OddNat a) (hb : OddNat b) : EvenNat (a + b) := by
  rcases ha with ⟨k, hk⟩
  rcases hb with ⟨m, hm⟩
  exact ⟨k + m + 1, by omega⟩

theorem evenNat_add_oddNat {a b : Nat} (ha : EvenNat a) (hb : OddNat b) : OddNat (a + b) := by
  rcases ha with ⟨k, hk⟩
  rcases hb with ⟨m, hm⟩
  exact ⟨k + m, by omega⟩

theorem oddNat_mul_oddNat {a b : Nat} (ha : OddNat a) (hb : OddNat b) : OddNat (a * b) := by
  rcases ha with ⟨k, rfl⟩
  rcases hb with ⟨m, rfl⟩
  exact ⟨2 * k * m + k + m, by
    calc (2 * k + 1) * (2 * m + 1)
        = (2 * k) * (2 * m) + 2 * k + 2 * m + 1 := by
          simp [Nat.add_mul, Nat.mul_add]; omega
      _ = 2 * (2 * k * m) + 2 * k + 2 * m + 1 := by
          have h : (2 * k) * (2 * m) = 2 * (2 * k * m) := by ac_rfl
          rw [h]
      _ = 2 * (2 * k * m + k + m) + 1 := by omega⟩

theorem not_evenNat_and_oddNat {n : Nat} : ¬ (EvenNat n ∧ OddNat n) := by
  rintro ⟨⟨k, hk⟩, ⟨m, hm⟩⟩
  omega

theorem evenNat_or_oddNat (n : Nat) : EvenNat n ∨ OddNat n := by
  by_cases h : n % 2 = 0
  · exact Or.inl ⟨n / 2, by omega⟩
  · exact Or.inr ⟨n / 2, by omega⟩

/-! ## 整数奇偶性 -/

def EvenInt (z : Int) : Prop := ∃ k : Int, z = 2 * k
def OddInt (z : Int) : Prop := ∃ k : Int, z = 2 * k + 1

theorem evenInt_zero : EvenInt 0 := ⟨0, rfl⟩
theorem oddInt_one : OddInt 1 := ⟨0, rfl⟩

theorem evenInt_neg {z : Int} (hz : EvenInt z) : EvenInt (-z) := by
  rcases hz with ⟨k, hk⟩
  exact ⟨-k, by omega⟩

theorem oddInt_neg {z : Int} (hz : OddInt z) : OddInt (-z) := by
  rcases hz with ⟨k, hk⟩
  exact ⟨-k - 1, by omega⟩

theorem evenInt_add {a b : Int} (ha : EvenInt a) (hb : EvenInt b) : EvenInt (a + b) := by
  rcases ha with ⟨k, hk⟩
  rcases hb with ⟨m, hm⟩
  exact ⟨k + m, by omega⟩

theorem oddInt_add_oddInt {a b : Int} (ha : OddInt a) (hb : OddInt b) : EvenInt (a + b) := by
  rcases ha with ⟨k, hk⟩
  rcases hb with ⟨m, hm⟩
  exact ⟨k + m + 1, by omega⟩

theorem evenInt_add_oddInt {a b : Int} (ha : EvenInt a) (hb : OddInt b) : OddInt (a + b) := by
  rcases ha with ⟨k, hk⟩
  rcases hb with ⟨m, hm⟩
  exact ⟨k + m, by omega⟩

theorem evenInt_mul_left {a b : Int} (ha : EvenInt a) : EvenInt (a * b) := by
  rcases ha with ⟨k, rfl⟩
  exact ⟨k * b, by rw [Int.mul_assoc]⟩

theorem oddInt_mul_oddInt {a b : Int} (ha : OddInt a) (hb : OddInt b) : OddInt (a * b) := by
  rcases ha with ⟨k, rfl⟩
  rcases hb with ⟨m, rfl⟩
  exact ⟨2 * k * m + k + m, by
    calc (2 * k + 1) * (2 * m + 1)
        = (2 * k) * (2 * m) + 2 * k + 2 * m + 1 := by
          simp [Int.add_mul, Int.mul_add]; omega
      _ = 2 * (2 * k * m) + 2 * k + 2 * m + 1 := by
          have h : (2 * k) * (2 * m) = 2 * (2 * k * m) := by
            rw [Int.mul_comm (2 * k) (2 * m), Int.mul_assoc 2 m (2 * k),
                Int.mul_comm m (2 * k)]
          rw [h]
      _ = 2 * (2 * k * m + k + m) + 1 := by omega⟩

theorem evenInt_or_oddInt (z : Int) : EvenInt z ∨ OddInt z := by
  by_cases h : z % 2 = 0
  · exact Or.inl ⟨z / 2, by omega⟩
  · exact Or.inr ⟨z / 2, by omega⟩

/-! ## 整除性引理 -/

theorem dvd_refl_nat (a : Nat) : a ∣ a := ⟨1, (Nat.mul_one a).symm⟩

theorem dvd_trans_nat {a b c : Nat} (hab : a ∣ b) (hbc : b ∣ c) : a ∣ c := by
  rcases hab with ⟨k, rfl⟩
  rcases hbc with ⟨m, rfl⟩
  exact ⟨k * m, by ac_rfl⟩

theorem dvd_add_nat {a b c : Nat} (hab : a ∣ b) (hac : a ∣ c) : a ∣ (b + c) := by
  rcases hab with ⟨k, rfl⟩
  rcases hac with ⟨m, rfl⟩
  exact ⟨k + m, by rw [Nat.mul_add]⟩

theorem dvd_sub_nat {a b c : Nat} (hab : a ∣ b) (hac : a ∣ c) : a ∣ (b - c) := by
  rcases hab with ⟨k, rfl⟩
  rcases hac with ⟨m, rfl⟩
  exact ⟨k - m, by rw [Nat.mul_sub_left_distrib]⟩

theorem dvd_mul_right_nat {a b : Nat} (c : Nat) (h : a ∣ b) : a ∣ (b * c) := by
  rcases h with ⟨k, rfl⟩
  exact ⟨k * c, by ac_rfl⟩

theorem dvd_mul_left_nat {a b : Nat} (c : Nat) (h : a ∣ b) : a ∣ (c * b) := by
  rcases h with ⟨k, rfl⟩
  exact ⟨c * k, by ac_rfl⟩

theorem dvd_of_dvd_add_left_nat {a b c : Nat} (hab : a ∣ b) (hsum : a ∣ (b + c)) : a ∣ c := by
  have h := dvd_sub_nat hsum hab
  rwa [Nat.add_sub_cancel_left] at h

theorem dvd_antisymm_nat {a b : Nat} (hab : a ∣ b) (hba : b ∣ a) : a = b :=
  Nat.dvd_antisymm hab hba

theorem dvd_refl_int (a : Int) : a ∣ a := ⟨1, (Int.mul_one a).symm⟩

theorem dvd_trans_int {a b c : Int} (hab : a ∣ b) (hbc : b ∣ c) : a ∣ c := by
  rcases hab with ⟨k, rfl⟩
  rcases hbc with ⟨m, rfl⟩
  exact ⟨k * m, by rw [Int.mul_assoc]⟩

theorem dvd_add_int {a b c : Int} (hab : a ∣ b) (hac : a ∣ c) : a ∣ (b + c) := by
  rcases hab with ⟨k, rfl⟩
  rcases hac with ⟨m, rfl⟩
  exact ⟨k + m, by rw [Int.mul_add]⟩

theorem dvd_sub_int {a b c : Int} (hab : a ∣ b) (hac : a ∣ c) : a ∣ (b - c) := by
  rcases hab with ⟨k, rfl⟩
  rcases hac with ⟨m, rfl⟩
  exact ⟨k - m, by rw [Int.mul_sub]⟩

theorem dvd_neg_int {a b : Int} (h : a ∣ b) : a ∣ (-b) := by
  rcases h with ⟨k, rfl⟩
  exact ⟨-k, by rw [Int.mul_neg]⟩

theorem dvd_mul_right_int {a b : Int} (c : Int) (h : a ∣ b) : a ∣ (b * c) := by
  rcases h with ⟨k, rfl⟩
  exact ⟨k * c, by rw [Int.mul_assoc]⟩

theorem dvd_mul_left_int {a b : Int} (c : Int) (h : a ∣ b) : a ∣ (c * b) := by
  rcases h with ⟨k, rfl⟩
  exact ⟨c * k, by rw [← Int.mul_assoc, Int.mul_comm c a, Int.mul_assoc]⟩

/-! ## 同余关系 -/

def ModEqNat (n a b : Nat) : Prop := a % n = b % n
def ModEqInt (n a b : Int) : Prop := a % n = b % n

theorem modEqNat_refl (n a : Nat) : ModEqNat n a a := rfl
theorem modEqNat_symm {n a b : Nat} (h : ModEqNat n a b) : ModEqNat n b a := h.symm
theorem modEqNat_trans {n a b c : Nat} (hab : ModEqNat n a b) (hbc : ModEqNat n b c) :
    ModEqNat n a c := hab.trans hbc

theorem modEqNat_add {n a b c d : Nat} (h1 : ModEqNat n a b) (h2 : ModEqNat n c d) :
    ModEqNat n (a + c) (b + d) := by
  unfold ModEqNat at *
  rw [Nat.add_mod, h1, h2, ← Nat.add_mod]

theorem modEqNat_mul {n a b c d : Nat} (h1 : ModEqNat n a b) (h2 : ModEqNat n c d) :
    ModEqNat n (a * c) (b * d) := by
  unfold ModEqNat at *
  rw [Nat.mul_mod, h1, h2, ← Nat.mul_mod]

theorem modEqInt_refl (n a : Int) : ModEqInt n a a := rfl
theorem modEqInt_symm {n a b : Int} (h : ModEqInt n a b) : ModEqInt n b a := h.symm
theorem modEqInt_trans {n a b c : Int} (hab : ModEqInt n a b) (hbc : ModEqInt n b c) :
    ModEqInt n a c := hab.trans hbc

/-! ## 素数与欧几里得素数无穷性定理 -/

/-- 素数定义：大于等于 2，且正因子只有 1 与自身。 -/
def IsPrime (p : Nat) : Prop :=
  2 ≤ p ∧ ∀ d : Nat, d ∣ p → d = 1 ∨ d = p

theorem isPrime_ge_two {p : Nat} (hp : IsPrime p) : 2 ≤ p := hp.1
theorem isPrime_pos {p : Nat} (hp : IsPrime p) : 0 < p := Nat.lt_of_lt_of_le (by omega) hp.1
theorem isPrime_ne_zero {p : Nat} (hp : IsPrime p) : p ≠ 0 := Nat.ne_of_gt (isPrime_pos hp)
theorem isPrime_ne_one {p : Nat} (hp : IsPrime p) : p ≠ 1 := by
  have := hp.1
  omega

theorem isPrime_two : IsPrime 2 := by
  refine ⟨by omega, fun d hd => ?_⟩
  have hle : d ≤ 2 := Nat.le_of_dvd (by omega) hd
  match d with
  | 0 => rcases hd with ⟨k, hk⟩; simp at hk
  | 1 => exact Or.inl rfl
  | 2 => exact Or.inr rfl
  | d + 3 => omega

theorem isPrime_three : IsPrime 3 := by
  refine ⟨by omega, fun d hd => ?_⟩
  have hle : d ≤ 3 := Nat.le_of_dvd (by omega) hd
  match d with
  | 0 => rcases hd with ⟨k, hk⟩; simp at hk
  | 1 => exact Or.inl rfl
  | 2 => rcases hd with ⟨k, hk⟩; omega
  | 3 => exact Or.inr rfl
  | d + 4 => omega

theorem isPrime_five : IsPrime 5 := by
  refine ⟨by omega, fun d hd => ?_⟩
  have hle : d ≤ 5 := Nat.le_of_dvd (by omega) hd
  match d with
  | 0 => rcases hd with ⟨k, hk⟩; simp at hk
  | 1 => exact Or.inl rfl
  | 2 => rcases hd with ⟨k, hk⟩; omega
  | 3 => rcases hd with ⟨k, hk⟩; omega
  | 4 => rcases hd with ⟨k, hk⟩; omega
  | 5 => exact Or.inr rfl
  | d + 6 => omega

private theorem minFac_aux : ∀ n : Nat, 2 ≤ n → ∃ p : Nat, IsPrime p ∧ p ∣ n := by
  intro n
  induction n using Nat.strongRecOn with
  | ind n ih =>
    intro hn
    by_cases hprime : IsPrime n
    · exact ⟨n, hprime, dvd_refl_nat n⟩
    · have hnot : ¬ ∀ d : Nat, d ∣ n → d = 1 ∨ d = n := fun h => hprime ⟨hn, h⟩
      have hex : ∃ d : Nat, d ∣ n ∧ d ≠ 1 ∧ d ≠ n := by
        exact Classical.byContradiction fun hall =>
          hnot fun d hd =>
            Classical.byContradiction fun hor =>
              hall ⟨d, hd, fun h1 => hor (Or.inl h1), fun hn' => hor (Or.inr hn')⟩
      rcases hex with ⟨d, hd, hd1, hdn⟩
      have hd_pos : 0 < d := Nat.pos_of_dvd_of_pos hd (by omega)
      have hd_le : d ≤ n := Nat.le_of_dvd (by omega) hd
      have hd_lt : d < n := Nat.lt_of_le_of_ne hd_le hdn
      have hd_ge2 : 2 ≤ d := by omega
      rcases ih d hd_lt hd_ge2 with ⟨p, hp, hpd⟩
      exact ⟨p, hp, dvd_trans_nat hpd hd⟩

/-- 每个大于等于 2 的自然数都存在素因子。 -/
theorem exists_prime_dvd_of_ge_two (n : Nat) (hn : 2 ≤ n) : ∃ p : Nat, IsPrime p ∧ p ∣ n :=
  minFac_aux n hn

/-- 纯 `Init` 阶乘定义。 -/
def factorial : Nat → Nat
  | 0 => 1
  | n + 1 => (n + 1) * factorial n

theorem dvd_factorial {k n : Nat} (hk : 1 ≤ k) (hkn : k ≤ n) : k ∣ factorial n := by
  induction n with
  | zero => omega
  | succ m ih =>
    change k ∣ (m + 1) * factorial m
    by_cases h : k = m + 1
    · rw [h]
      exact ⟨factorial m, rfl⟩
    · exact dvd_mul_left_nat (m + 1) (ih (by omega))

theorem factorial_pos (n : Nat) : 0 < factorial n := by
  induction n with
  | zero => decide
  | succ m ih =>
    change 0 < (m + 1) * factorial m
    exact Nat.mul_pos (Nat.succ_pos m) ih

theorem not_dvd_factorial_add_one {p n : Nat} (hp : 2 ≤ p) (hpn : p ≤ n) :
    ¬ p ∣ (factorial n + 1) := by
  intro hdvd
  have hfac : p ∣ factorial n := dvd_factorial (by omega) hpn
  have h1 : p ∣ 1 := dvd_of_dvd_add_left_nat hfac hdvd
  have hle : p ≤ 1 := Nat.le_of_dvd (by omega) h1
  omega

/-- 欧几里得定理：对于任意 `n : Nat`，总存在严格大于 `n` 的素数。 -/
theorem exists_prime_gt (n : Nat) : ∃ p : Nat, IsPrime p ∧ n < p := by
  let m := factorial n + 1
  have hm : 2 ≤ m := by
    have hpos := factorial_pos n
    omega
  rcases exists_prime_dvd_of_ge_two m hm with ⟨p, hp, hpm⟩
  refine ⟨p, hp, ?_⟩
  by_cases hle : p ≤ n
  · exact False.elim (not_dvd_factorial_add_one hp.1 hle hpm)
  · omega

end Qedium.TeachTactics
