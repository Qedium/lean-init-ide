/-
# TeachTactics.BasicSet — 纯 `Init` 轻量教学集合论模块

本文件仅依赖 Lean 4 内置 `Init`（零 `import`、零 Mathlib），
提供教学场景常用的 `Set α := α → Prop` 定义、基本运算、外延性、
德摩根律、分配律、像/原像性质以及函数单射/满射/双射引理。
-/

namespace Qedium.TeachTactics

universe u v w

/-- 轻量集合类型：谓词 `α → Prop`。 -/
def Set (α : Type u) : Type u := α → Prop

instance {α : Type u} : Membership α (Set α) := ⟨fun s x => s x⟩

/-- 子集关系：`s ⊆ t`。 -/
def Subset {α : Type u} (s t : Set α) : Prop :=
  ∀ ⦃x : α⦄, x ∈ s → x ∈ t

instance {α : Type u} : HasSubset (Set α) := ⟨Subset⟩

/-- 空集。 -/
def empty {α : Type u} : Set α := fun _ => False

/-- 全集。 -/
def univ {α : Type u} : Set α := fun _ => True

/-- 并集 `s ∪ t`。 -/
def union {α : Type u} (s t : Set α) : Set α := fun x => x ∈ s ∨ x ∈ t

/-- 交集 `s ∩ t`。 -/
def inter {α : Type u} (s t : Set α) : Set α := fun x => x ∈ s ∧ x ∈ t

/-- 补集 `sᶜ`。 -/
def compl {α : Type u} (s : Set α) : Set α := fun x => x ∉ s

/-- 差集 `s \ t`。 -/
def diff {α : Type u} (s t : Set α) : Set α := fun x => x ∈ s ∧ x ∉ t

/-- 像 `f '' s`。 -/
def image {α : Type u} {β : Type v} (f : α → β) (s : Set α) : Set β :=
  fun y => ∃ x, x ∈ s ∧ f x = y

/-- 原像 `f ⁻¹' t`。 -/
def preimage {α : Type u} {β : Type v} (f : α → β) (t : Set β) : Set α :=
  fun x => f x ∈ t

@[simp] theorem mem_empty {α : Type u} (x : α) : x ∈ (empty : Set α) ↔ False := Iff.rfl
@[simp] theorem mem_univ {α : Type u} (x : α) : x ∈ (univ : Set α) ↔ True := Iff.rfl
@[simp] theorem mem_union {α : Type u} (s t : Set α) (x : α) :
    x ∈ union s t ↔ x ∈ s ∨ x ∈ t := Iff.rfl
@[simp] theorem mem_inter {α : Type u} (s t : Set α) (x : α) :
    x ∈ inter s t ↔ x ∈ s ∧ x ∈ t := Iff.rfl
@[simp] theorem mem_compl {α : Type u} (s : Set α) (x : α) :
    x ∈ compl s ↔ x ∉ s := Iff.rfl
@[simp] theorem mem_diff {α : Type u} (s t : Set α) (x : α) :
    x ∈ diff s t ↔ x ∈ s ∧ x ∉ t := Iff.rfl
@[simp] theorem mem_image {α : Type u} {β : Type v} (f : α → β) (s : Set α) (y : β) :
    y ∈ image f s ↔ ∃ x, x ∈ s ∧ f x = y := Iff.rfl
@[simp] theorem mem_preimage {α : Type u} {β : Type v} (f : α → β) (t : Set β) (x : α) :
    x ∈ preimage f t ↔ f x ∈ t := Iff.rfl

/-! ## 外延性与子集偏序 -/

theorem set_ext {α : Type u} {s t : Set α} (h : ∀ x, x ∈ s ↔ x ∈ t) : s = t := by
  funext x
  exact propext (h x)

theorem subset_refl {α : Type u} (s : Set α) : s ⊆ s := fun _ hx => hx

theorem subset_trans {α : Type u} {r s t : Set α} (hrs : r ⊆ s) (hst : s ⊆ t) : r ⊆ t :=
  fun _ hx => hst (hrs hx)

theorem subset_antisymm {α : Type u} {s t : Set α} (hst : s ⊆ t) (hts : t ⊆ s) : s = t :=
  set_ext fun _ => ⟨fun hx => hst hx, fun hx => hts hx⟩

theorem empty_subset {α : Type u} (s : Set α) : empty ⊆ s := fun _ hx => False.elim hx

theorem subset_univ {α : Type u} (s : Set α) : s ⊆ univ := fun _ _ => trivial

/-! ## 集合代数律 -/

theorem union_comm {α : Type u} (s t : Set α) : union s t = union t s :=
  set_ext fun _ => by simp [Or.comm]

theorem inter_comm {α : Type u} (s t : Set α) : inter s t = inter t s :=
  set_ext fun x => by simp [And.comm]

theorem union_assoc {α : Type u} (r s t : Set α) :
    union (union r s) t = union r (union s t) :=
  set_ext fun x => by simp [or_assoc]

theorem inter_assoc {α : Type u} (r s t : Set α) :
    inter (inter r s) t = inter r (inter s t) :=
  set_ext fun x => by simp [and_assoc]

theorem union_idem {α : Type u} (s : Set α) : union s s = s :=
  set_ext fun x => by simp

theorem inter_idem {α : Type u} (s : Set α) : inter s s = s :=
  set_ext fun x => by simp

theorem union_empty {α : Type u} (s : Set α) : union s empty = s :=
  set_ext fun x => by simp

theorem inter_univ {α : Type u} (s : Set α) : inter s univ = s :=
  set_ext fun x => by simp

theorem inter_empty {α : Type u} (s : Set α) : inter s empty = empty :=
  set_ext fun x => by simp

theorem union_univ {α : Type u} (s : Set α) : union s univ = univ :=
  set_ext fun x => by simp

/-! ## 德摩根律与分配律 -/

theorem compl_union {α : Type u} (s t : Set α) :
    compl (union s t) = inter (compl s) (compl t) :=
  set_ext fun x => by simp [not_or]

theorem compl_inter {α : Type u} (s t : Set α) :
    compl (inter s t) = union (compl s) (compl t) :=
  set_ext fun x => by
    simp only [mem_compl, mem_inter, mem_union]
    exact ⟨fun h => Classical.byCases
      (fun hs => Or.inr (fun ht => h ⟨hs, ht⟩))
      (fun hs => Or.inl hs),
      fun h ⟨hs, ht⟩ => h.elim (fun hns => hns hs) (fun hnt => hnt ht)⟩

theorem compl_compl {α : Type u} (s : Set α) : compl (compl s) = s :=
  set_ext fun x => by
    simp only [mem_compl]
    exact ⟨Classical.not_not.mp, fun h hn => hn h⟩

theorem inter_union_distrib_left {α : Type u} (r s t : Set α) :
    inter r (union s t) = union (inter r s) (inter r t) :=
  set_ext fun x => by simp [and_or_left]

theorem union_inter_distrib_left {α : Type u} (r s t : Set α) :
    union r (inter s t) = inter (union r s) (union r t) :=
  set_ext fun x => by simp [or_and_left]

/-! ## 像与原像 -/

theorem preimage_union {α : Type u} {β : Type v} (f : α → β) (s t : Set β) :
    preimage f (union s t) = union (preimage f s) (preimage f t) :=
  set_ext fun _ => Iff.rfl

theorem preimage_inter {α : Type u} {β : Type v} (f : α → β) (s t : Set β) :
    preimage f (inter s t) = inter (preimage f s) (preimage f t) :=
  set_ext fun _ => Iff.rfl

theorem preimage_compl {α : Type u} {β : Type v} (f : α → β) (s : Set β) :
    preimage f (compl s) = compl (preimage f s) :=
  set_ext fun _ => Iff.rfl

theorem image_empty {α : Type u} {β : Type v} (f : α → β) :
    image f (empty : Set α) = empty :=
  set_ext fun _ => by simp

theorem image_mono {α : Type u} {β : Type v} (f : α → β) {s t : Set α} (hst : s ⊆ t) :
    image f s ⊆ image f t :=
  fun _ ⟨x, hx, hfx⟩ => ⟨x, hst hx, hfx⟩

theorem preimage_mono {α : Type u} {β : Type v} (f : α → β) {s t : Set β} (hst : s ⊆ t) :
    preimage f s ⊆ preimage f t :=
  fun _ hx => hst hx

theorem subset_preimage_image {α : Type u} {β : Type v} (f : α → β) (s : Set α) :
    s ⊆ preimage f (image f s) :=
  fun x hx => ⟨x, hx, rfl⟩

theorem image_preimage_subset {α : Type u} {β : Type v} (f : α → β) (t : Set β) :
    image f (preimage f t) ⊆ t := by
  rintro y ⟨x, hx, rfl⟩
  exact hx

/-! ## 函数单射、满射与双射 -/

def Injective {α : Type u} {β : Type v} (f : α → β) : Prop :=
  ∀ ⦃a b : α⦄, f a = f b → a = b

def Surjective {α : Type u} {β : Type v} (f : α → β) : Prop :=
  ∀ b : β, ∃ a : α, f a = b

def Bijective {α : Type u} {β : Type v} (f : α → β) : Prop :=
  Injective f ∧ Surjective f

theorem injective_id (α : Type u) : Injective (fun x : α => x) :=
  fun _ _ h => h

theorem surjective_id (α : Type u) : Surjective (fun x : α => x) :=
  fun b => ⟨b, rfl⟩

theorem bijective_id (α : Type u) : Bijective (fun x : α => x) :=
  ⟨injective_id α, surjective_id α⟩

theorem injective_comp {α : Type u} {β : Type v} {γ : Type w}
    {g : β → γ} {f : α → β} (hg : Injective g) (hf : Injective f) :
    Injective (fun x => g (f x)) :=
  fun _ _ h => hf (hg h)

theorem surjective_comp {α : Type u} {β : Type v} {γ : Type w}
    {g : β → γ} {f : α → β} (hg : Surjective g) (hf : Surjective f) :
    Surjective (fun x => g (f x)) := fun c => by
  rcases hg c with ⟨b, hb⟩
  rcases hf b with ⟨a, ha⟩
  exact ⟨a, by dsimp; rw [ha, hb]⟩

theorem bijective_comp {α : Type u} {β : Type v} {γ : Type w}
    {g : β → γ} {f : α → β} (hg : Bijective g) (hf : Bijective f) :
    Bijective (fun x => g (f x)) :=
  ⟨injective_comp hg.1 hf.1, surjective_comp hg.2 hf.2⟩

theorem injective_of_comp {α : Type u} {β : Type v} {γ : Type w}
    {g : β → γ} {f : α → β} (h : Injective (fun x => g (f x))) : Injective f :=
  fun _ _ hab => h (congrArg g hab)

theorem surjective_of_comp {α : Type u} {β : Type v} {γ : Type w}
    {g : β → γ} {f : α → β} (h : Surjective (fun x => g (f x))) : Surjective g := fun c => by
  rcases h c with ⟨a, ha⟩
  exact ⟨f a, ha⟩

end Qedium.TeachTactics
