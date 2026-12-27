import type { LessonPage } from '../../types';

export const lessonsEnMath2: LessonPage[] = [
  {
    slug: 'math-primes',
    track: 'math',
    navTitle: '14 · Contradiction and primes',
    title: 'Proof by contradiction, with primes',
    lead: 'A prime is not “a number that looks special”; it satisfies two properties: at least 2, and its only divisors are 1 and itself.',
    prerequisites: ['intro', 'rcases', 'constructor', 'grind'],
    blocks: [
      {
        kind: 'p',
        text: 'When validating input in code you check `n >= 2` and then look for other factors. Lean’s `Prime` writes that check as a universal statement: every divisor must be 1 or n itself.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is `Prime n`. Unfold it into two parts: `2 ≤ n`, and “for every d, d ∣ n → d = 1 ∨ d = n”.',
      },
      {
        kind: 'code',
        code: 'def Prime (n : Nat) : Prop := 2 ≤ n ∧ ∀ d, d ∣ n → d = 1 ∨ d = n\n\n#check Prime',
      },
      {
        kind: 'p',
        text: 'Writing “the only divisors are 1 and itself” as a universal statement gives the definition of a prime.',
      },
      {
        kind: 'code',
        code: 'def Prime (n : Nat) : Prop := 2 ≤ n ∧ ∀ d, d ∣ n → d = 1 ∨ d = n\n\ntheorem not_prime_one : ¬ Prime 1 := by\n  intro h\n  rcases h with ⟨h2, _⟩\n  grind\n\ntheorem not_prime_four : ¬ Prime 4 := by\n  intro h\n  rcases h with ⟨_, hd⟩\n  have h2 : 2 ∣ 4 := ⟨2, rfl⟩\n  have h := hd 2 h2\n  grind',
      },
      {
        kind: 'p',
        text: 'To refute primality, find one extra divisor. For example, 4 has divisor 2, which is neither 1 nor 4.',
      },
      {
        kind: 'code',
        code: 'def Prime (n : Nat) : Prop := 2 ≤ n ∧ ∀ d, d ∣ n → d = 1 ∨ d = n\n\ntheorem prime_two : Prime 2 := by\n  constructor\n  · grind\n  · intro d hd\n    have hle : d ≤ 2 := Nat.le_of_dvd (by grind) hd\n    have hpos : 0 < d := Nat.pos_of_dvd_of_pos hd (by grind)\n    grind',
      },
      {
        kind: 'p',
        text: 'To prove that 2 is prime you must handle an arbitrary divisor `d`: it satisfies `d ≤ 2` and is positive, so it can only be 1 or 2.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ Prime 2, i.e. 2 ≤ 2 ∧ ∀ d, d ∣ 2 → d = 1 ∨ d = 2\nconstructor: split into two goals\nThe first goal 2 ≤ 2 is closed by grind\nThe second: intro d hd, bound d, conclude d = 1 or d = 2',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, start `not_prime_six` with `intro h`, then change `Prime 6` to `Prime 5` and see whether `grind` still finds a contradiction: 5 is prime, so the contradiction assumption no longer contradicts itself.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'What grind is saving you from writing by hand',
        text: 'In `not_prime_one`, `h2 : 2 ≤ 1` directly contradicts arithmetic (`omega` closes it too). In `not_prime_four`, `hd 2 h2` gives `2 = 1 ∨ 2 = 4`; splitting both branches with `rcases` and closing them by `decide` / `omega` works too—`grind` automates that arithmetic case split in one line.',
      },
      {
        kind: 'details',
        summary: 'Where do d ≤ 2 and 0 < d come from?',
        text: '`Nat.le_of_dvd` uses “d divides 2 and 2 is positive” to get `d ≤ 2`; `Nat.pos_of_dvd_of_pos` gives `d > 0`. Together they squeeze `d` between 1 and 2, so it must be one of them.',
      },
      {
        kind: 'note',
        text: 'One takeaway: proof by contradiction assumes the conclusion is false, then uses definitions and known facts to force a contradiction.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `not_prime_six`: 6 is not prime.',
      hint: 'Follow `not_prime_four`: assume `Prime 6`, find divisor 2 or 3, then use `grind` to show it is neither 1 nor 6.',
      hints: [
        'Strategy: assume `Prime 6` for contradiction and feed the proper divisor `2` into its universal condition.',
        'Key tactic: `intro ⟨_, h⟩`, then evaluate `h 2 ⟨3, rfl⟩` and derive the contradiction.',
        'Full proof: `intro ⟨_, h⟩; have := h 2 ⟨3, rfl⟩; grind`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'def Prime (n : Nat) : Prop := 2 ≤ n ∧ ∀ d, d ∣ n → d = 1 ∨ d = n\n\ntheorem not_prime_six : ¬ Prime 6 := by\n  sorry\n',
    },
  },
  {
    slug: 'math-sets',
    track: 'math',
    navTitle: '15 · Sets are predicates',
    title: 'A set is just a function returning Prop',
    lead: 'A set is not a container of elements; it is a rule that answers “is x in?”.',
    blocks: [
      {
        kind: 'p',
        text: 'In code you write `isEven(n): boolean`. In Lean a set is a function returning `Prop`: `x` belongs to `A` exactly when the proposition `A x` holds. It does not store elements; it decides membership on demand.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is the conclusion. Read `x ∈ A` as `A x`; read `Subset A B` as “for every x, A x → B x”.',
      },
      {
        kind: 'code',
        code: 'def Set (α : Type) := α → Prop\n\ndef evens : Set Nat := fun n => ∃ k, n = 2 * k\n\n#check evens\n#check evens 4',
      },
      {
        kind: 'p',
        text: 'In Lean you can define a set directly as `A : α → Prop`. `x` belongs to `A` when the proposition `A x` is true.',
      },
      {
        kind: 'code',
        code: 'def Set (α : Type) := α → Prop\n\ndef Subset {α : Type} (A B : Set α) : Prop := ∀ x, A x → B x\n\ntheorem subset_trans {α : Type} (A B C : Set α) (h1 : Subset A B) (h2 : Subset B C) : Subset A C := by\n  intro x hx\n  exact h2 x (h1 x hx)',
      },
      {
        kind: 'p',
        text: 'Subset means every element of `A` is in `B`. It is a universal statement, so the proof starts by `intro`ducing an element.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ Subset A C\nUnfold: ⊢ ∀ x, A x → C x\nintro x hx: x : α, hx : A x ⊢ C x\nFeed hx to h1 to get B x, then to h2 to get C x',
      },
      {
        kind: 'code',
        code: 'def Set (α : Type) := α → Prop\n\ndef Subset {α : Type} (A B : Set α) : Prop := ∀ x, A x → B x\n\ndef SetUnion {α : Type} (A B : Set α) : Set α := fun x => A x ∨ B x\n\ntheorem subset_union {α : Type} (A B : Set α) : Subset A (SetUnion A B) := by\n  intro x hx\n  exact Or.inl hx',
      },
      {
        kind: 'p',
        text: 'Union: an element of `A ∪ B` satisfies `A x` or `B x`, so `A` is always a subset of `A ∪ B`.',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, `intro x hx` in `subset_union_left`, then change `exact Or.inl hx` to `exact Or.inr hx` and see why the types no longer match.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why do set proofs always start with intro?',
        text: '`Subset`, `∈` and union all unfold into universal statements: “for every x, if … then …”. The first move for a universal is `intro` the element, then `intro` the premise.',
      },
      {
        kind: 'note',
        text: 'One takeaway: a set is a function `α → Prop`; a subset proof intros an element and pushes it through.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `subset_self` (`A ⊆ A`) and `subset_union_left` (`A ⊆ A ∪ B`).',
      hint: 'Unfold `Subset` and `intro x hx`, then `exact hx`, or use `Or.inl hx` to enter the left side of the union.',
      hints: [
        'Strategy: unfold `Subset` by introducing an element `x` and its membership `hx`, then pass it through or wrap it in `Or.inl`.',
        'Key tactic: `subset_self` uses `intro x hx; exact hx`; `subset_union_left` uses `intro x hx; exact Or.inl hx`.',
        'Full proof: `subset_self` is `intro x hx; exact hx`; `subset_union_left` is `intro x hx; exact Or.inl hx`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'def Set (α : Type) := α → Prop\n\ndef Subset {α : Type} (A B : Set α) : Prop := ∀ x, A x → B x\n\ndef SetUnion {α : Type} (A B : Set α) : Set α := fun x => A x ∨ B x\n\ntheorem subset_self {α : Type} (A : Set α) : Subset A A := by\n  sorry\n\ntheorem subset_union_left {α : Type} (A B : Set α) : Subset A (SetUnion A B) := by\n  sorry\n',
    },
  },
  {
    slug: 'math-functions',
    track: 'math',
    navTitle: '16 · Injective, surjective, bijective',
    title: 'Injective, surjective, and bijective functions',
    lead: 'Injective means different inputs never collide; surjective means every target is hit; both together make a bijection.',
    blocks: [
      {
        kind: 'p',
        text: 'Picture a classroom where every person needs a chair and no chair can hold two people. Injectivity prevents collisions (two people squeezed into one chair); surjectivity prevents misses (every chair occupied); both together make a perfect one-to-one pairing.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is a function property. Injective unfolds to “for all a, b, f a = f b → a = b”; surjective unfolds to “for every b, there exists a with f a = b”.',
      },
      {
        kind: 'code',
        code: 'def Injective {α β : Type} (f : α → β) : Prop := ∀ a b, f a = f b → a = b\n\ndef Surjective {α β : Type} (f : α → β) : Prop := ∀ b, ∃ a, f a = b\n\ndef Bijective {α β : Type} (f : α → β) : Prop := Injective f ∧ Surjective f\n\n#check Injective',
      },
      {
        kind: 'p',
        text: 'Injective: different inputs give different outputs. Surjective: every target has a preimage. Having both is a bijection.',
      },
      {
        kind: 'code',
        code: 'def Injective {α β : Type} (f : α → β) : Prop := ∀ a b, f a = f b → a = b\n\ntheorem injective_comp {α β γ : Type} (f : α → β) (g : β → γ)\n    (hf : Injective f) (hg : Injective g) : Injective (fun x => g (f x)) := by\n  intro a b h\n  apply hf\n  apply hg\n  exact h',
      },
      {
        kind: 'p',
        text: 'A composition of two injective functions is injective: from `g (f a) = g (f b)`, injectivity of `g` gives `f a = f b`, then injectivity of `f` gives `a = b`.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ Injective (fun x => g (f x)), i.e. ∀ a b, g (f a) = g (f b) → a = b\nintro a b h: h : g (f a) = g (f b)\nUse hg to get f a = f b, then hf to get a = b',
      },
      {
        kind: 'code',
        code: 'def Injective {α β : Type} (f : α → β) : Prop := ∀ a b, f a = f b → a = b\n\ndef Surjective {α β : Type} (f : α → β) : Prop := ∀ b, ∃ a, f a = b\n\ndef Bijective {α β : Type} (f : α → β) : Prop := Injective f ∧ Surjective f\n\ntheorem surjective_id {α : Type} : Surjective (fun x : α => x) := by\n  intro b\n  exact ⟨b, rfl⟩\n\ntheorem bijective_id {α : Type} : Bijective (fun x : α => x) := by\n  constructor\n  · intro a b h\n    exact h\n  · exact surjective_id',
      },
      {
        kind: 'p',
        text: 'The identity function is both injective and surjective, hence bijective.',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, start `surjective_comp` with `intro b`, then reverse the order of `hg b` and `hf` and see where Lean refuses: the outer surjection must provide the intermediate value first.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'apply or exact: which one?',
        text: '`exact` means “I have a complete proof, take it”. `apply` means “my goal looks like the conclusion of this lemma; turn the lemma’s premises into new goals”. For composed injectivity, `apply hg` turns `g ... = g ...` into `f ... = f ...`.',
      },
      {
        kind: 'note',
        text: 'One takeaway: injective prevents collisions, surjective prevents misses, bijective is a perfect pairing.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `surjective_comp`: the composition of two surjective functions is surjective.',
      hint: 'Start with `intro c`, unpack preimages with `rcases hg c with ⟨b, hb⟩` and `rcases hf b with ⟨a, ha⟩`, and finish with `exact ⟨a, by rw [ha, hb]⟩`.',
      hints: [
        'Strategy: to prove `g ∘ f` is surjective, take any target `c` and pull it back through `g` and then `f`.',
        'Key tactic: `intro c`, then `rcases hg c with ⟨b, hb⟩` and `rcases hf b with ⟨a, ha⟩`.',
        'Full proof: `intro c; rcases hg c with ⟨b, hb⟩; rcases hf b with ⟨a, ha⟩; exact ⟨a, by rw [ha, hb]⟩`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'def Surjective {α β : Type} (f : α → β) : Prop := ∀ b, ∃ a, f a = b\n\ntheorem surjective_comp {α β γ : Type} (f : α → β) (g : β → γ)\n    (hf : Surjective f) (hg : Surjective g) : Surjective (fun x => g (f x)) := by\n  sorry\n',
    },
  },
  {
    slug: 'math-relations',
    track: 'math',
    navTitle: '17 · Equivalence relations',
    title: 'Equivalence relations: three rules for sorting',
    lead: 'Reflexive, symmetric, transitive: three properties that justify grouping objects together.',
    blocks: [
      {
        kind: 'p',
        text: 'Grouping strings by length works because length is reflexive, symmetric and transitive. Those are exactly the three rules of an equivalence relation, and they make the grouping safe.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is something like `SameLength xs xs`. Unfold the definition to `xs.length = ys.length`, then check what each of the three properties needs.',
      },
      {
        kind: 'code',
        code: 'structure IsEquivalence {α : Type} (r : α → α → Prop) : Prop where\n  refl : ∀ x, r x x\n  symm : ∀ {x y}, r x y → r y x\n  trans : ∀ {x y z}, r x y → r y z → r x z\n\ndef SameLength {α : Type} (xs ys : List α) : Prop := xs.length = ys.length\n\n#check IsEquivalence',
      },
      {
        kind: 'p',
        text: 'Writing the three properties as a structure gives the definition of an equivalence relation.',
      },
      {
        kind: 'code',
        code: 'def SameLength {α : Type} (xs ys : List α) : Prop := xs.length = ys.length\n\ntheorem same_length_refl {α : Type} (xs : List α) : SameLength xs xs := rfl\n\ntheorem same_length_symm {α : Type} (xs ys : List α) (h : SameLength xs ys) :\n    SameLength ys xs := by\n  exact h.symm\n\ntheorem same_length_trans {α : Type} (xs ys zs : List α)\n    (h1 : SameLength xs ys) (h2 : SameLength ys zs) : SameLength xs zs := by\n  exact h1.trans h2',
      },
      {
        kind: 'p',
        text: '“Same length” is an equivalence relation: a length equals itself, equality can be flipped, and equalities compose.',
      },
      {
        kind: 'goal',
        text: 'same_length_refl: ⊢ SameLength xs xs, i.e. xs.length = xs.length, closed by rfl\nsame_length_symm: h : xs.length = ys.length ⊢ ys.length = xs.length, use h.symm\nsame_length_trans: h1 and h2 compose with h1.trans h2',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, in the `symm` field of `mod_two_equiv` try using the hypothesis `h : ModTwo x y` directly as `h` and see how Lean complains about the direction, then compare with `h.symm`.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why can a structure proof use where?',
        text: '`IsEquivalence` is a structure whose fields are propositions. Writing `where` followed by proofs for the three fields is just proving reflexivity, symmetry and transitivity separately.',
      },
      {
        kind: 'note',
        text: 'One takeaway: an equivalence relation is reflexive + symmetric + transitive; it gives you a legal way to sort data into piles.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `mod_two_equiv`: “congruent modulo 2” is reflexive, symmetric and transitive.',
      hint: 'Define `ModTwo x y` as `x % 2 = y % 2`; use `rfl`, `h.symm` and `h1.trans h2` for the three properties.',
      hints: [
        'Strategy: `ModTwo` is equality modulo 2, so it inherits reflexivity, symmetry, and transitivity directly from `=`.',
        'Key tactic: construct `IsEquivalence` using `rfl`, `h.symm`, and `h1.trans h2`.',
        'Full proof: `exact ⟨fun _ => rfl, fun h => h.symm, fun h1 h2 => h1.trans h2⟩`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'structure IsEquivalence {α : Type} (r : α → α → Prop) : Prop where\n  refl : ∀ x, r x x\n  symm : ∀ {x y}, r x y → r y x\n  trans : ∀ {x y z}, r x y → r y z → r x z\n\ndef ModTwo (x y : Nat) : Prop := x % 2 = y % 2\n\ntheorem mod_two_equiv : IsEquivalence ModTwo := by\n  sorry\n',
    },
  },
  {
    slug: 'math-strong-induction',
    track: 'math',
    navTitle: '18 · Strong induction',
    title: 'Strong induction: borrow every earlier step',
    lead: 'Some recurrences need the previous two terms, or all smaller terms; ordinary induction is not enough.',
    blocks: [
      {
        kind: 'p',
        text: 'The next Fibonacci number depends on the previous two, but ordinary induction only gives you one. Strong induction hands you “all smaller cases hold” as a package, so you can borrow whichever step you need.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is the bound for the current term. The strong hypothesis usually looks like `ih : ∀ m, m < n → ...`; when you use it, supply a concrete `m` and a proof of `m < n`.',
      },
      {
        kind: 'code',
        code: 'def fib : Nat → Nat\n  | 0 => 0\n  | 1 => 1\n  | n + 2 => fib n + fib (n + 1)\n\n#eval fib 10',
      },
      {
        kind: 'p',
        text: 'Fibonacci: `F(0)=0`, `F(1)=1`, and every later term is the sum of the previous two.',
      },
      {
        kind: 'code',
        code: 'def fib : Nat → Nat\n  | 0 => 0\n  | 1 => 1\n  | n + 2 => fib n + fib (n + 1)\n\ntheorem fib_lt_two_pow (n : Nat) : fib n ≤ 2 ^ n := by\n  induction n using Nat.strongRecOn with\n  | ind n ih =>\n    match n with\n    | 0 => simp [fib]\n    | 1 => simp [fib]\n    | k + 2 =>\n      have h1 := ih k (by grind)\n      have h2 := ih (k + 1) (by grind)\n      simp [fib, Nat.pow_succ]\n      grind',
      },
      {
        kind: 'p',
        text: 'Ordinary induction gives only the previous term; strong induction gives every smaller term. Lean’s `Nat.strongRecOn` hands you “for all `m < n`” directly.',
      },
      {
        kind: 'goal',
        text: 'Strong hypothesis: ih : ∀ m, m < n → fib m ≤ 2 ^ m\nk + 2 branch: ⊢ fib (k + 2) ≤ 2 ^ (k + 2)\nUnfold fib: ⊢ fib k + fib (k + 1) ≤ 2 ^ (k + 2)\nBound each term with ih k and ih (k + 1), then finish with powers',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, induct on `n` in `coin_2_3` and change the call to the strong induction hypothesis from `ih (k + 1)` to `ih k` to see whether `omega` or `simp` can still prove the bound; missing one earlier step usually gets you stuck.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why two induction hypotheses here?',
        text: '`fib (k + 2)` unfolds to depend on both `fib k` and `fib (k + 1)`. Strong induction holds for both, so you borrow each once; ordinary induction only gives you `fib (k + 1)`, which is not enough.',
      },
      {
        kind: 'note',
        text: 'One takeaway: strong induction = ordinary induction plus a bigger package saying “every smaller m holds”.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Use strong induction to prove `coin_2_3`: every integer `n + 2 ≥ 2` can be paid using 2-cent and 3-cent coins (`∃ a b, n + 2 = 2 * a + 3 * b`).',
      hint: 'Use `induction n using Nat.strongRecOn with | ind n ih => match n with`: `0 => exact ⟨1, 0, rfl⟩`, `1 => exact ⟨0, 1, rfl⟩`, and for `k + 2` borrow `ih k (by grind)` and add one more 2-cent coin (`⟨a + 1, b, by grind⟩`).',
      hints: [
        'Strategy: each inductive step reaches back two places, so apply strong induction via `Nat.strongRecOn`.',
        'Key tactic: base cases `0 => ⟨1, 0, rfl⟩` and `1 => ⟨0, 1, rfl⟩`; step `k + 2` calls `ih k (by grind)` and increments `a`.',
        'Full proof: `induction n using Nat.strongRecOn with | ind n ih => match n with | 0 => exact ⟨1, 0, rfl⟩ | 1 => exact ⟨0, 1, rfl⟩ | k + 2 => rcases ih k (by grind) with ⟨a, b, hab⟩; exact ⟨a + 1, b, by grind⟩`.',
      ],
      cta: 'Try it in the editor',
      starter: 'theorem coin_2_3 (n : Nat) : ∃ a b : Nat, n + 2 = 2 * a + 3 * b := by\n  sorry\n',
    },
  },
];
