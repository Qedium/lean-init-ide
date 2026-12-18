/**
 * NNG4 定理/引理图鉴的结构元数据：只保留名称与数学签名，
 * 双语说明迁移到 `src/i18n/games-content/{zh,en}.ts` 按语种懒加载。
 */
export type NngGeneratedLemmaDoc = {
  readonly name: string;
  readonly sig: string;
};

export const NNG_GENERATED_LEMMA_DOCS: Readonly<Record<string, NngGeneratedLemmaDoc>> = {
  one_eq_succ_zero: {
    name: 'one_eq_succ_zero',
    sig: '1 = succ 0',
  },
  two_eq_succ_one: {
    name: 'two_eq_succ_one',
    sig: '2 = succ 1',
  },
  three_eq_succ_two: {
    name: 'three_eq_succ_two',
    sig: '3 = succ 2',
  },
  four_eq_succ_three: {
    name: 'four_eq_succ_three',
    sig: '4 = succ 3',
  },
  add_zero: {
    name: 'add_zero',
    sig: 'a + 0 = a',
  },
  add_succ: {
    name: 'add_succ',
    sig: 'a + succ d = succ (a + d)',
  },
  succ_eq_add_one: {
    name: 'succ_eq_add_one',
    sig: '(n : ℕ) : succ n = n + 1',
  },
  zero_add: {
    name: 'zero_add',
    sig: '0 + n = n',
  },
  succ_add: {
    name: 'succ_add',
    sig: 'succ a + b = succ (a + b)',
  },
  add_comm: {
    name: 'add_comm',
    sig: 'a + b = b + a',
  },
  add_assoc: {
    name: 'add_assoc',
    sig: '(a + b) + c = a + (b + c)',
  },
  add_right_comm: {
    name: 'add_right_comm',
    sig: 'a + b + c = a + c + b',
  },
  mul_zero: {
    name: 'mul_zero',
    sig: 'a * 0 = 0',
  },
  mul_succ: {
    name: 'mul_succ',
    sig: 'a * succ b = a * b + a',
  },
  mul_one: {
    name: 'mul_one',
    sig: 'm * 1 = m',
  },
  zero_mul: {
    name: 'zero_mul',
    sig: '0 * m = 0',
  },
  succ_mul: {
    name: 'succ_mul',
    sig: 'succ a * b = a * b + b',
  },
  mul_comm: {
    name: 'mul_comm',
    sig: 'a * b = b * a',
  },
  one_mul: {
    name: 'one_mul',
    sig: '1 * m = m',
  },
  two_mul: {
    name: 'two_mul',
    sig: '2 * m = m + m',
  },
  mul_add: {
    name: 'mul_add',
    sig: 'a * (b + c) = a * b + a * c',
  },
  add_mul: {
    name: 'add_mul',
    sig: '(a + b) * c = a * c + b * c',
  },
  mul_assoc: {
    name: 'mul_assoc',
    sig: '(a * b) * c = a * (b * c)',
  },
  pow_zero: {
    name: 'pow_zero',
    sig: 'a ^ 0 = 1',
  },
  zero_pow_zero: {
    name: 'zero_pow_zero',
    sig: '0 ^ 0 = 1',
  },
  pow_succ: {
    name: 'pow_succ',
    sig: 'a ^ succ b = a ^ b * a',
  },
  zero_pow_succ: {
    name: 'zero_pow_succ',
    sig: '(m : ℕ) : (0 : ℕ) ^ (succ m) = 0',
  },
  pow_one: {
    name: 'pow_one',
    sig: 'a ^ 1 = a',
  },
  one_pow: {
    name: 'one_pow',
    sig: '(m : ℕ) : (1 : ℕ) ^ m = 1',
  },
  pow_two: {
    name: 'pow_two',
    sig: 'a ^ 2 = a * a',
  },
  pow_add: {
    name: 'pow_add',
    sig: 'a ^ (m + n) = a ^ m * a ^ n',
  },
  mul_pow: {
    name: 'mul_pow',
    sig: '(a b n : ℕ) : (a * b) ^ n = a ^ n * b ^ n',
  },
  pow_pow: {
    name: 'pow_pow',
    sig: '(a m n : ℕ) : (a ^ m) ^ n = a ^ (m * n)',
  },
  add_sq: {
    name: 'add_sq',
    sig: '(a + b) ^ 2 = a ^ 2 + 2 * a * b + b ^ 2',
  },
  succ_inj: {
    name: 'succ_inj',
    sig: 'succ a = succ b → a = b',
  },
  zero_ne_succ: {
    name: 'zero_ne_succ',
    sig: '0 ≠ succ a',
  },
  zero_ne_one: {
    name: 'zero_ne_one',
    sig: '(0 : ℕ) ≠ 1',
  },
  one_ne_zero: {
    name: 'one_ne_zero',
    sig: '(1 : ℕ) ≠ 0',
  },
  add_right_cancel: {
    name: 'add_right_cancel',
    sig: '(a b n : ℕ) : a + n = b + n → a = b',
  },
  add_left_cancel: {
    name: 'add_left_cancel',
    sig: '(a b n : ℕ) : n + a = n + b → a = b',
  },
  add_left_eq_self: {
    name: 'add_left_eq_self',
    sig: '(x y : ℕ) : x + y = y → x = 0',
  },
  add_right_eq_self: {
    name: 'add_right_eq_self',
    sig: '(x y : ℕ) : x + y = x → y = 0',
  },
  add_right_eq_zero: {
    name: 'add_right_eq_zero',
    sig: '(a b : ℕ) : a + b = 0 → a = 0',
  },
  add_left_eq_zero: {
    name: 'add_left_eq_zero',
    sig: '(a b : ℕ) : a + b = 0 → b = 0',
  },
  le_refl: {
    name: 'le_refl',
    sig: '(x : ℕ) : x ≤ x',
  },
  zero_le: {
    name: 'zero_le',
    sig: '(x : ℕ) : 0 ≤ x',
  },
  le_succ_self: {
    name: 'le_succ_self',
    sig: '(x : ℕ) : x ≤ succ x',
  },
  le_trans: {
    name: 'le_trans',
    sig: '(x y z : ℕ) (hxy : x ≤ y) (hyz : y ≤ z) : x ≤ z',
  },
  le_zero: {
    name: 'le_zero',
    sig: '(x : ℕ) (hx : x ≤ 0) : x = 0',
  },
  le_antisymm: {
    name: 'le_antisymm',
    sig: '(x y : ℕ) (hxy : x ≤ y) (hyx : y ≤ x) : x = y',
  },
  le_total: {
    name: 'le_total',
    sig: '(x y : ℕ) : x ≤ y ∨ y ≤ x',
  },
  le_of_succ_le_succ: {
    name: 'le_of_succ_le_succ',
    sig: '(x y : ℕ) (hx : succ x ≤ succ y) : x ≤ y',
  },
  le_one: {
    name: 'le_one',
    sig: '(x : ℕ) (hx : x ≤ 1) : x = 0 ∨ x = 1',
  },
  le_two: {
    name: 'le_two',
    sig: '(x : ℕ) (hx : x ≤ 2) : x = 0 ∨ x = 1 ∨ x = 2',
  },
  mul_le_mul_right: {
    name: 'mul_le_mul_right',
    sig: '(a b t : ℕ) (h : a ≤ b) : a * t ≤ b * t',
  },
  mul_left_ne_zero: {
    name: 'mul_left_ne_zero',
    sig: '(a b : ℕ) (h : a * b ≠ 0) : b ≠ 0',
  },
  eq_succ_of_ne_zero: {
    name: 'eq_succ_of_ne_zero',
    sig: '(a : ℕ) (ha : a ≠ 0) : ∃ n, a = succ n',
  },
  one_le_of_ne_zero: {
    name: 'one_le_of_ne_zero',
    sig: '(a : ℕ) (ha : a ≠ 0) : 1 ≤ a',
  },
  le_mul_right: {
    name: 'le_mul_right',
    sig: '(a b : ℕ) (h : a * b ≠ 0) : a ≤ a * b',
  },
  mul_right_eq_one: {
    name: 'mul_right_eq_one',
    sig: '(x y : ℕ) (h : x * y = 1) : x = 1',
  },
  mul_ne_zero: {
    name: 'mul_ne_zero',
    sig: '(a b : ℕ) (ha : a ≠ 0) (hb : b ≠ 0) : a * b ≠ 0',
  },
  mul_eq_zero: {
    name: 'mul_eq_zero',
    sig: '(a b : ℕ) (h : a * b = 0) : a = 0 ∨ b = 0',
  },
  mul_left_cancel: {
    name: 'mul_left_cancel',
    sig: '(a b c : ℕ) (ha : a ≠ 0) (h : a * b = a * c) : b = c',
  },
  mul_right_eq_self: {
    name: 'mul_right_eq_self',
    sig: '(a b : ℕ) (ha : a ≠ 0) (h : a * b = a) : b = 1',
  },
  add_left_comm: {
    name: 'add_left_comm',
    sig: '(a b c : ℕ) : a + (b + c) = b + (a + c)',
  },
  pred_succ: {
    name: 'pred_succ',
    sig: 'a = b',
  },
  is_zero_zero: {
    name: 'is_zero_zero',
    sig: 'succ a ≠ 0',
  },
  is_zero_succ: {
    name: 'is_zero_succ',
    sig: 'succ a ≠ 0',
  },
  succ_ne_zero: {
    name: 'succ_ne_zero',
    sig: 'succ a ≠ 0',
  },
  succ_ne_succ: {
    name: 'succ_ne_succ',
    sig: '(m n : ℕ) (h : m ≠ n) : succ m ≠ succ n',
  },
  h: {
    name: 'h',
    sig: 'y = x + 7',
  },
  zero_eq: {
    name: 'zero_eq',
    sig: '0 = zero',
  },
  stg_empty_subset: {
    name: 'stg_empty_subset',
    sig: '{α : Type} (s : MySet α) : MySet.subset MySet.empty s',
  },
  stg_subset_refl: {
    name: 'stg_subset_refl',
    sig: '{α : Type} (s : MySet α) : MySet.subset s s',
  },
  stg_subset_trans: {
    name: 'stg_subset_trans',
    sig: '{α : Type} (s t u : MySet α) (h1 : MySet.subset s t) (h2 : MySet.subset t u) : MySet.subset s u',
  },
  stg_mem_univ: {
    name: 'stg_mem_univ',
    sig: '{α : Type} (x : α) : MySet.univ x',
  },
  stg_empty_no_mem: {
    name: 'stg_empty_no_mem',
    sig: '{α : Type} (x : α) : ¬ MySet.empty x',
  },
  stg_subset_univ: {
    name: 'stg_subset_univ',
    sig: '{α : Type} (s : MySet α) : MySet.subset s MySet.univ',
  },
  stg_mem_union_left: {
    name: 'stg_mem_union_left',
    sig: '{α : Type} (s t : MySet α) (x : α) (h : s x) : MySet.union s t x',
  },
  stg_mem_union_right: {
    name: 'stg_mem_union_right',
    sig: '{α : Type} (s t : MySet α) (x : α) (h : t x) : MySet.union s t x',
  },
  stg_mem_inter: {
    name: 'stg_mem_inter',
    sig: '{α : Type} (s t : MySet α) (x : α) (h1 : s x) (h2 : t x) : MySet.inter s t x',
  },
  stg_union_comm: {
    name: 'stg_union_comm',
    sig: '{α : Type} (s t : MySet α) : MySet.union s t = MySet.union t s',
  },
  stg_inter_comm: {
    name: 'stg_inter_comm',
    sig: '{α : Type} (s t : MySet α) : MySet.inter s t = MySet.inter t s',
  },
  stg_union_idem: {
    name: 'stg_union_idem',
    sig: '{α : Type} (s : MySet α) : MySet.union s s = s',
  },
  stg_compl_union: {
    name: 'stg_compl_union',
    sig: '{α : Type} (s t : MySet α) : MySet.compl (MySet.union s t) = MySet.inter (MySet.compl s) (MySet.compl t)',
  },
  stg_compl_inter: {
    name: 'stg_compl_inter',
    sig: '{α : Type} (s t : MySet α) : MySet.compl (MySet.inter s t) = MySet.union (MySet.compl s) (MySet.compl t)',
  },
  stg_compl_compl: {
    name: 'stg_compl_compl',
    sig: '{α : Type} (s : MySet α) : MySet.compl (MySet.compl s) = s',
  },
  stg_sdiff_subset: {
    name: 'stg_sdiff_subset',
    sig: '{α : Type} (s t : MySet α) : MySet.subset (MySet.sdiff s t) s',
  },
  stg_sdiff_disjoint: {
    name: 'stg_sdiff_disjoint',
    sig: '{α : Type} (s t : MySet α) : MySet.inter (MySet.sdiff s t) t = MySet.empty',
  },
  stg_union_sdiff: {
    name: 'stg_union_sdiff',
    sig: '{α : Type} (s t : MySet α) : MySet.union (MySet.sdiff s t) (MySet.inter s t) = s',
  },
  stg_mem_powerset: {
    name: 'stg_mem_powerset',
    sig: '{α : Type} (s t : MySet α) : MySet.powerset s t ↔ MySet.subset t s',
  },
  stg_powerset_mono: {
    name: 'stg_powerset_mono',
    sig: '{α : Type} (s t u : MySet α) (h1 : MySet.subset s t) (h2 : MySet.powerset s u) : MySet.powerset t u',
  },
  stg_powerset_univ: {
    name: 'stg_powerset_univ',
    sig: '{α : Type} (s : MySet α) : MySet.powerset MySet.univ s',
  },
  stg_powerset_self: {
    name: 'stg_powerset_self',
    sig: '{α : Type} (s : MySet α) : MySet.powerset s s',
  },
  stg_powerset_empty: {
    name: 'stg_powerset_empty',
    sig: '{α : Type} (s : MySet α) : MySet.powerset s MySet.empty',
  },
  stg_powerset_inter: {
    name: 'stg_powerset_inter',
    sig: '{α : Type} (s t u : MySet α) (h1 : MySet.powerset s u) (h2 : MySet.powerset t u) : MySet.powerset (MySet.inter s t) u',
  },
  logic_and_comm: {
    name: 'logic_and_comm',
    sig: '(p q : Prop) : p ∧ q → q ∧ p',
  },
  logic_and_assoc: {
    name: 'logic_and_assoc',
    sig: '(p q r : Prop) : (p ∧ q) ∧ r → p ∧ q ∧ r',
  },
  logic_or_comm: {
    name: 'logic_or_comm',
    sig: '(p q : Prop) : p ∨ q → q ∨ p',
  },
  logic_imp_apply: {
    name: 'logic_imp_apply',
    sig: '(p q : Prop) (h : p → q) (hp : p) : q',
  },
  logic_imp_trans: {
    name: 'logic_imp_trans',
    sig: '(p q r : Prop) (h1 : q → r) (h2 : p → q) : p → r',
  },
  logic_curry: {
    name: 'logic_curry',
    sig: '(p q r : Prop) : (p ∧ q → r) → p → q → r',
  },
  logic_modus_tollens: {
    name: 'logic_modus_tollens',
    sig: '(p q : Prop) (h1 : p → q) (h2 : ¬ q) : ¬ p',
  },
  logic_double_neg_intro: {
    name: 'logic_double_neg_intro',
    sig: '(p : Prop) (hp : p) : ¬ ¬ p',
  },
  logic_absurd: {
    name: 'logic_absurd',
    sig: '(p q : Prop) (hp : p) (hnp : ¬ p) : q',
  },
  logic_excluded_middle: {
    name: 'logic_excluded_middle',
    sig: '(p : Prop) : p ∨ ¬ p',
  },
  logic_by_contra: {
    name: 'logic_by_contra',
    sig: '(p : Prop) (h : ¬ p → False) : p',
  },
  logic_not_or: {
    name: 'logic_not_or',
    sig: '(p q : Prop) : ¬ (p ∨ q) → ¬ p ∧ ¬ q',
  },
  logic_forall_apply: {
    name: 'logic_forall_apply',
    sig: '{α : Type} (p : α → Prop) (h : ∀ x, p x) (a : α) : p a',
  },
  logic_exists_intro: {
    name: 'logic_exists_intro',
    sig: '{α : Type} (p : α → Prop) (a : α) (ha : p a) : ∃ x, p x',
  },
  logic_exists_elim: {
    name: 'logic_exists_elim',
    sig: '{α : Type} (p : α → Prop) (q : Prop) (h : ∃ x, p x) (h2 : ∀ x, p x → q) : q',
  },
  logic_forall_and: {
    name: 'logic_forall_and',
    sig: '{α : Type} (p q : α → Prop) : (∀ x, p x ∧ q x) → (∀ x, p x) ∧ (∀ x, q x)',
  },
  logic_exists_or: {
    name: 'logic_exists_or',
    sig: '{α : Type} (p q : α → Prop) : (∃ x, p x ∨ q x) → (∃ x, p x) ∨ (∃ x, q x)',
  },
  logic_forall_imp: {
    name: 'logic_forall_imp',
    sig: '{α : Type} (p q : α → Prop) (h : ∀ x, p x → q x) (hp : ∀ x, p x) : ∀ x, q x',
  },
};

export const NNG_LEMMA_DOCS_META: Readonly<Record<string, NngGeneratedLemmaDoc>> =
  NNG_GENERATED_LEMMA_DOCS;
