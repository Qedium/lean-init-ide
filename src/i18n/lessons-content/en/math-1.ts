import type { LessonPage } from '../../types';

export const lessonsEnMath1: LessonPage[] = [
  {
    slug: 'math-proof-style',
    track: 'math',
    navTitle: '10 · Translate a math draft',
    title: 'Translating a paper draft into Lean',
    lead: 'Map “assume, choose, split into cases, induct” from a math class onto Lean tactics.',
    blocks: [
      {
        kind: 'p',
        text: 'In a math class you write “without loss of generality, let a = 2x”, and the reader fills in that x exists. Lean wants you to unpack “there exists some x” into a concrete x first. It is the same math, just more precise.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is the current conclusion. After translating each sentence, check whether the assumptions above `⊢` grew.',
      },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\nexample (a b : Nat) (ha : Even a) (hb : Even b) :\n    ∃ x y, a = 2 * x ∧ b = 2 * y := by\n  rcases ha with ⟨x, hx⟩\n  rcases hb with ⟨y, hy⟩\n  exact ⟨x, y, hx, hy⟩',
      },
      {
        kind: 'p',
        text: 'Mapping one: “let a = 2x and b = 2y”—use `rcases` to unpack both existentials, so `x`, `y` and their equalities move above `⊢`.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ ∃ x y, a = 2 * x ∧ b = 2 * y\nrcases ha: x : Nat, hx : a = 2 * x (the math-class “let a = 2x”)\nrcases hb: y : Nat, hy : b = 2 * y\nFinish with ⟨x, y, hx, hy⟩',
      },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\ntheorem even_add_even (a b : Nat) (ha : Even a) (hb : Even b) :\n    Even (a + b) := by\n  rcases ha with ⟨x, hx⟩\n  rcases hb with ⟨y, hy⟩\n  refine ⟨x + y, ?_⟩\n  rw [hx, hy]\n  grind',
      },
      {
        kind: 'p',
        text: 'Mapping two: “take k = x + y”—saying the witness is enough in class; in Lean you hand it over with `refine` or `exact`, then rewrite the remaining equality.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ Even (a + b), which unfolds to ⊢ ∃ k, a + b = 2 * k\nrcases: get x, y and hx : a = 2 * x, hy : b = 2 * y\nrefine ⟨x + y, ?_⟩: hand over the new witness\nFinish the equality with rw and grind',
      },
      {
        kind: 'code',
        code: 'example (n : Nat) : n = 0 ∨ n ≠ 0 := by\n  by_cases h : n = 0\n  · exact Or.inl h\n  · exact Or.inr h',
      },
      {
        kind: 'p',
        text: 'Mapping three: “split into cases”—in class you write “if n = 0 then …, otherwise …”; in Lean you write `by_cases h : n = 0` and prove both branches.',
      },
      {
        kind: 'p',
        text: 'Mapping four: “mathematical induction”—prove `n = 0`, assume `n = k`, then prove `n = k + 1`. In Lean this is `induction n with | zero => ... | succ k ih => ...`.',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, replace `sorry` in `even_eight` with `exact ⟨4, rfl⟩` to see it pass, then change `Even 8` to `Even 7` and see how the goal changes and why the old witness no longer applies.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Which everyday words trip Lean up?',
        text: '“Obviously”, “without loss of generality” and “similarly” are the usual suspects. Lean does not accept “obviously”; it wants the specific lemma or hypothesis. Treat those words as prompts: unpack with `rcases`, simplify with `simp`, or repeat the proof.',
      },
      {
        kind: 'note',
        text: 'One takeaway: translate sentence by sentence—`rcases` for “let”, `⟨witness, proof⟩` for “take”, `by_cases` for cases, `induction` for induction.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Write “even + even is even” in plain English first, then translate it sentence by sentence into Lean tactics; prove `even_eight` first, then `even_sum`.',
      hint: '`rcases` both definitions, provide the new witness `x + y`, then finish with `rw` and `grind`.',
      hints: [
        'Strategy: destructure both `Even` hypotheses to extract their witnesses, then supply their sum as the new witness.',
        'Key tactic: `even_eight` takes `⟨4, rfl⟩`; `even_sum` uses `rcases ha with ⟨x, hx⟩` and `rcases hb with ⟨y, hy⟩`.',
        'Full proof: `even_eight` is `exact ⟨4, rfl⟩`; `even_sum` is `rcases ha with ⟨x, hx⟩; rcases hb with ⟨y, hy⟩; exact ⟨x + y, by rw [hx, hy]; grind⟩`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\ntheorem even_eight : Even 8 := by\n  sorry\n\ntheorem even_sum (a b : Nat) (ha : Even a) (hb : Even b) : Even (a + b) := by\n  sorry\n',
    },
  },
  {
    slug: 'math-divisibility',
    track: 'math',
    navTitle: '11 · Divisibility is multiplication',
    title: 'Divisibility is multiplication in disguise',
    lead: '`2 ∣ 6` says “there is a k with 6 = 2 × k”; it is not the same thing as `2 / 6`.',
    prerequisites: ['intro', 'rcases', 'rw', '⟨ , ⟩'],
    blocks: [
      {
        kind: 'p',
        text: 'To test divisibility in code you might write `n % d == 0`. Lean’s `∣` takes a different angle: instead of dividing, it asks you to produce the multiplier `k`. That way proofs never have to deal with fractions.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is `2 ∣ 6`. First read it as `∃ k, 6 = 2 * k`, then decide which `k` to submit.',
      },
      { kind: 'code', code: '#check (2 ∣ 6)\n\nexample : 2 ∣ 6 := ⟨3, rfl⟩' },
      {
        kind: 'p',
        text: '`⟨3, rfl⟩` is the evidence: `3` is the `k`, and `rfl` says `6` and `2 × 3` are equal by definition. Proving an existential is all about constructing the witness.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ 2 ∣ 6\nRead ∣ as an existential: ⊢ ∃ k, 6 = 2 * k\nProvide witness 3: ⊢ 6 = 2 * 3\nrfl closes it: no goals left',
      },
      {
        kind: 'p',
        text: 'Divisibility is transitive: if `a` divides `b` and `b` divides `c`, then `a` divides `c`. The proof multiplies the two witnesses.',
      },
      {
        kind: 'code',
        code: 'theorem dvd_trans (a b c : Nat) (hab : a ∣ b) (hbc : b ∣ c) : a ∣ c := by\n  rcases hab with ⟨x, rfl⟩\n  rcases hbc with ⟨y, rfl⟩\n  exact ⟨x * y, by rw [Nat.mul_assoc]⟩',
      },
      {
        kind: 'p',
        text: 'If both numbers are divisible by `a`, their sum is too—add the two witnesses.',
      },
      {
        kind: 'code',
        code: 'theorem dvd_add (a b c : Nat) (hb : a ∣ b) (hc : a ∣ c) : a ∣ b + c := by\n  rcases hb with ⟨x, rfl⟩\n  rcases hc with ⟨y, rfl⟩\n  exact ⟨x + y, by rw [Nat.mul_add]⟩',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, change `b * c` to `b + c` in the conclusion of `dvd_mul_right`, and see why `rfl` cannot close the new goal `∃ k, b + c = a * k`.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'From List to math: how do I unpack ∣?',
        text: '`rcases h with ⟨k, rfl⟩` replaces `b` in the goal with `a * k`, which is why `rfl` or `rw [Nat.mul_assoc]` often finishes immediately. `rfl` works because both sides become literally the same expression.',
      },
      {
        kind: 'note',
        text: 'One takeaway: `a ∣ b` means `∃ k, b = a * k`; to prove it, hand over the witness.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `dvd_mul_right`: if `a ∣ b`, then `a ∣ b * c`.',
      hint: '`rcases h with ⟨k, rfl⟩`, hand over the new witness `k * c`, and finish with `rw [Nat.mul_assoc]` (or `grind`).',
      hints: [
        'Strategy: unpack `a ∣ b` into `∃ k, b = a * k`, multiply both sides by `c`, and regroup.',
        'Key tactic: `rcases h with ⟨k, rfl⟩`, then supply witness `k * c` and rewrite with `Nat.mul_assoc`.',
        'Full proof: `rcases h with ⟨k, rfl⟩; exact ⟨k * c, by rw [Nat.mul_assoc]⟩`.',
      ],
      cta: 'Try it in the editor',
      starter: 'theorem dvd_mul_right (a b c : Nat) (h : a ∣ b) : a ∣ b * c := by\n  sorry\n',
    },
  },
  {
    slug: 'math-parity',
    track: 'math',
    navTitle: '12 · Your first parity proof',
    title: 'Your first complete parity proof',
    lead: 'Even means a multiple of 2; odd means a multiple of 2 plus 1. Write those down and “even + even is even” becomes provable.',
    blocks: [
      {
        kind: 'p',
        text: 'In code you check parity with `n % 2 === 0`. Lean defines “even” as an existential: there is a `k` with `n = 2 * k`. That way every proof has a concrete `k` in hand instead of a modulo result.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is the conclusion. When you see `Even (a + b)`, unfold it to `∃ k, a + b = 2 * k` and decide on the witness.',
      },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\ndef Odd (n : Nat) : Prop := ∃ k, n = 2 * k + 1\n\nexample : Even 6 := ⟨3, rfl⟩\nexample : Odd 7 := ⟨3, rfl⟩',
      },
      {
        kind: 'p',
        text: 'A definition should turn “I know what it is” into “the machine can check what it is”. Even and odd each take one line.',
      },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\ndef Odd (n : Nat) : Prop := ∃ k, n = 2 * k + 1\n\ntheorem even_add_even (a b : Nat) (ha : Even a) (hb : Even b) : Even (a + b) := by\n  rcases ha with ⟨x, rfl⟩\n  rcases hb with ⟨y, rfl⟩\n  exact ⟨x + y, by grind⟩',
      },
      {
        kind: 'p',
        text: '`Even a` is an existential. `rcases` unpacks it into a concrete `k`; to add two evens, add the two `k`s and that is the new witness.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ Even (a + b), i.e. ⊢ ∃ k, a + b = 2 * k\nrcases ha with ⟨x, rfl⟩: replace a by 2 * x\nrcases hb with ⟨y, rfl⟩: replace b by 2 * y\nHand over witness x + y, then finish with grind',
      },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\ndef Odd (n : Nat) : Prop := ∃ k, n = 2 * k + 1\n\ntheorem odd_add_odd (a b : Nat) (ha : Odd a) (hb : Odd b) : Even (a + b) := by\n  rcases ha with ⟨x, rfl⟩\n  rcases hb with ⟨y, rfl⟩\n  exact ⟨x + y + 1, by grind⟩',
      },
      {
        kind: 'p',
        text: 'Odd + odd produces an extra 1, which pairs up into another multiple of 2.',
      },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\ndef Odd (n : Nat) : Prop := ∃ k, n = 2 * k + 1\n\ntheorem not_even_and_odd (n : Nat) : ¬ (Even n ∧ Odd n) := by\n  intro h\n  rcases h with ⟨⟨x, hx⟩, ⟨y, hy⟩⟩\n  grind',
      },
      {
        kind: 'p',
        text: 'A number cannot be both even and odd. Assume both; `grind` sees that `2k = 2j + 1` is impossible.',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, start `even_plus_odd` with `rcases ha with ⟨x, hx⟩`, `rcases hb with ⟨y, hy⟩` and `refine ⟨x + y, ?_⟩`, then change the witness from `x + y` to `x + y + 1` and see why `grind` stops closing the goal.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why can rcases be followed directly by rfl?',
        text: '`rcases h with ⟨k, rfl⟩` substitutes `k` into the goal. If both sides become the same expression, `rfl` closes it. It is not guessing; it is definitional equality.',
      },
      {
        kind: 'note',
        text: 'One takeaway: write “even” as `∃ k, n = 2 * k`, and the proof becomes a search for a witness.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `even_plus_odd`: “even + odd is odd”.',
      hint: '`rcases` both definitions; the witness should be the two `k`s added together.',
      hints: [
        'Strategy: destructure `Even a` (`2 * x`) and `Odd b` (`2 * y + 1`), then combine their witnesses into `x + y`.',
        'Key tactic: `rcases ha with ⟨x, hx⟩` and `rcases hb with ⟨y, hy⟩`, then close the arithmetic with `grind`.',
        'Full proof: `rcases ha with ⟨x, hx⟩; rcases hb with ⟨y, hy⟩; exact ⟨x + y, by rw [hx, hy]; grind⟩`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\ndef Odd (n : Nat) : Prop := ∃ k, n = 2 * k + 1\n\ntheorem even_plus_odd (a b : Nat) (ha : Even a) (hb : Odd b) : Odd (a + b) := by\n  sorry\n',
    },
  },
  {
    slug: 'math-gcd',
    track: 'math',
    navTitle: '13 · Specify the GCD',
    title: 'Specifying the greatest common divisor',
    lead: 'The important part of a GCD is not how to compute it, but which properties it must satisfy.',
    blocks: [
      {
        kind: 'p',
        text: 'When you build a backend API you write an OpenAPI spec before the implementation. `IsGcd` is the spec for a greatest common divisor: write down the properties first, then talk about algorithms.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is the spec. `IsGcd a b d` unfolds into three facts: `d ∣ a`, `d ∣ b`, and every common divisor divides `d`.',
      },
      {
        kind: 'code',
        code: 'def IsGcd (a b d : Nat) : Prop :=\n  d ∣ a ∧ d ∣ b ∧ ∀ e, e ∣ a → e ∣ b → e ∣ d\n\n#check IsGcd',
      },
      {
        kind: 'p',
        text: '`d` divides both `a` and `b`, and every common divisor divides `d`. Those three sentences are the spec.',
      },
      {
        kind: 'code',
        code: 'def IsGcd (a b d : Nat) : Prop :=\n  d ∣ a ∧ d ∣ b ∧ ∀ e, e ∣ a → e ∣ b → e ∣ d\n\ntheorem gcd_is_gcd (a b : Nat) : IsGcd a b (Nat.gcd a b) := by\n  constructor\n  · exact Nat.gcd_dvd_left a b\n  constructor\n  · exact Nat.gcd_dvd_right a b\n  · intro e hea heb\n    exact Nat.dvd_gcd hea heb',
      },
      {
        kind: 'p',
        text: 'Init already ships `Nat.gcd` (Euclid’s algorithm underneath). We do not rewrite the algorithm; we prove that it satisfies the spec.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ IsGcd a b (Nat.gcd a b), i.e. (Nat.gcd a b ∣ a) ∧ (Nat.gcd a b ∣ b) ∧ maximality\nconstructor: split into the divisibility goals\nUse Nat.gcd_dvd_left / Nat.gcd_dvd_right / Nat.dvd_gcd for the three parts',
      },
      {
        kind: 'code',
        code: 'def IsGcd (a b d : Nat) : Prop :=\n  d ∣ a ∧ d ∣ b ∧ ∀ e, e ∣ a → e ∣ b → e ∣ d\n\ntheorem gcd_unique (a b d e : Nat) (hd : IsGcd a b d) (he : IsGcd a b e) : d = e := by\n  rcases hd with ⟨hda, hdb, hdg⟩\n  rcases he with ⟨hea, heb, heg⟩\n  exact Nat.dvd_antisymm (heg d hda hdb) (hdg e hea heb)',
      },
      {
        kind: 'p',
        text: 'A spec also buys uniqueness: if `d` and `e` both satisfy `IsGcd`, then `d = e`.',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, unpack `hd` with `rcases hd with ⟨hda, hdb, hdmax⟩` inside `gcd_swap`, try `exact hda` first, and see why the first goal does not match (it wants `d ∣ b`, not `d ∣ a`), then switch to `hdb`.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why not write my own gcd?',
        text: 'You can, but then you also have to prove that your implementation satisfies the spec. Proving the existing `Nat.gcd` correct separates implementation from correctness: a faster implementation can replace it later as long as the spec proof still holds.',
      },
      {
        kind: 'note',
        text: 'One takeaway: write the spec (`IsGcd`) first, then prove the implementation meets it; that is much stronger than “it computes a result”.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `gcd_swap`: `IsGcd a b d → IsGcd b a d`, i.e. the spec still holds after swapping the two numbers.',
      hint: '`rcases hd` into three parts and rebuild with `constructor`; when you swap the arguments of `∣`, the lemma applications must swap too.',
      hints: [
        'Strategy: `IsGcd` is a three-part conjunction; simply swap the first two conjuncts and flip the two divisor arguments.',
        'Key tactic: `rcases hd with ⟨hda, hdb, hmax⟩`, then repack with `hdb`, `hda`, and `fun e heb hea => hmax e hea heb`.',
        'Full proof: `rcases hd with ⟨hda, hdb, hmax⟩; exact ⟨hdb, hda, fun e heb hea => hmax e hea heb⟩`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'def IsGcd (a b d : Nat) : Prop :=\n  d ∣ a ∧ d ∣ b ∧ ∀ e, e ∣ a → e ∣ b → e ∣ d\n\ntheorem gcd_swap (a b d : Nat) (hd : IsGcd a b d) : IsGcd b a d := by\n  sorry\n',
    },
  },
];
