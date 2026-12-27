import type { LessonPage } from '../../types';

export const lessonsEnIntro2: LessonPage[] = [
  {
    slug: 'rewrite',
    track: 'intro',
    navTitle: '06 · Substitution',
    title: 'Substitution: how `rw` shortens the goal',
    lead: '`rw` is the substitution you learned in algebra: take a known equality and replace part of the goal with it.',
    blocks: [
      {
        kind: 'p',
        text: 'When solving `x + 2 = 5` you substitute `x = 3` and get `3 + 2 = 5`. `rw` does exactly that: it takes a known equality and replaces the matching expression in the goal.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is the conclusion. `rw` edits that region; after each rewrite, check whether `⊢` is closer to “both sides look the same”.',
      },
      {
        kind: 'code',
        code: 'theorem add_comm_rw (a b : Nat) : a + b = b + a := by\n  rw [Nat.add_comm]',
      },
      {
        kind: 'p',
        text: '`rw [Nat.add_comm]` replaces `a + b` with `b + a`, so both sides become identical and Lean closes the goal with `rfl` automatically.',
      },
      { kind: 'code', code: 'theorem eq_swap (a b : Nat) (h : a = b) : b = a := by\n  rw [h]' },
      {
        kind: 'p',
        text: 'By default `rw` uses an equality left-to-right; `rw [← h]` uses it right-to-left. The direction depends on how you wrote the equality.',
      },
      {
        kind: 'goal',
        text: 'Start: h : a = b ⊢ b = a\nAfter rw [h]: replace a with b in the goal, giving ⊢ b = b\nrw notices both sides are equal and closes the goal with rfl',
      },
      {
        kind: 'code',
        code: 'theorem add_assoc_rw (a b c : Nat) : a + b + c = a + (b + c) := by\n  rw [Nat.add_assoc]',
      },
      {
        kind: 'p',
        text: 'Associativity also works with `rw`: `Nat.add_assoc` rewrites `(a + b) + c` into `a + (b + c)`, and the goal becomes an identity.',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, change `rw [Nat.add_comm]` to `rw [← Nat.add_comm]`, and look at what the goal becomes—and why it no longer closes automatically.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'When do I need rw [← h]?',
        text: 'Look at the direction of your equality and of the goal. If the equality is `a = b`, the goal contains `b`, and you want `a`, use `← h`. When unsure, run `rw [h]` first and inspect the result.',
      },
      {
        kind: 'note',
        text: 'One takeaway: `rw` is substitution with evidence; if the direction is wrong, add `←`.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Use `rw` to prove `eq_swap`: `b = a` from `h : a = b`, then try rewriting the associativity equality backwards once.',
      hint: '`rw [h]` replaces `a` with `b` in the goal; if nothing moves, check that the left side of the equality matches the expression in the goal exactly.',
      hints: [
        'Strategy: use the equality hypothesis `h : a = b` to align both sides of `b = a`.',
        'Key tactic: `rw [h]` replaces `a` with `b` in the goal, turning it into `b = b`.',
        'Full proof: `rw [h]` (or equivalently `exact h.symm`).',
      ],
      cta: 'Try it in the editor',
      starter: 'theorem eq_swap (a b : Nat) (h : a = b) : b = a := by\n  sorry\n',
    },
  },
  {
    slug: 'simp',
    track: 'intro',
    navTitle: '07 · Simplify by rules',
    title: 'Simplify by rules: let `simp` reduce the goal',
    lead: '`simp` works like combining like terms: it repeatedly applies a set of basic equalities until nothing is left to simplify.',
    blocks: [
      {
        kind: 'p',
        text: 'When simplifying an algebraic expression, you repeatedly use basic identities such as `x + 0 = x` and `(x + y) + z = x + (y + z)`. `simp` does the same for proofs: it applies lemmas tagged `@[simp]` over and over until the goal is as simple as it gets.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is the goal; when `simp` works, you see it shrink and eventually disappear.',
      },
      { kind: 'code', code: 'theorem add_zero_simp (a : Nat) : a + 0 = a := by\n  simp' },
      {
        kind: 'p',
        text: 'A goal like `a + 0 = a` closes with one `simp`. You do not have to name the rule.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ a + 0 = a\nAfter simp: both sides reduce to the same expression, no goals left',
      },
      {
        kind: 'p',
        text: '`simp only` uses exactly the lemmas you list and nothing else, so every step is easy to check. Prefer it when writing longer proofs.',
      },
      {
        kind: 'code',
        code: 'theorem succ_add_simp (a b : Nat) : Nat.succ a + b = Nat.succ (a + b) := by\n  simp only [Nat.succ_add]',
      },
      {
        kind: 'p',
        text: '`simp only [Nat.succ_add]` does one job: rewrite `Nat.succ a + b` into `Nat.succ (a + b)`.',
      },
      {
        kind: 'details',
        summary: 'rw or simp: which one?',
        text: 'When the goal is one or two explicit equalities, `rw` is more controllable. When the goal is a pile of small simplifications and you only care about the normal form, `simp` is less work. `simp only` is the middle ground: automation, but you choose the rules.',
      },
      {
        kind: 'code',
        code: 'theorem add_succ_simp (a b : Nat) : a + Nat.succ b = Nat.succ (a + b) := by\n  simp only [Nat.add_succ]',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, change `simp only [Nat.add_succ]` to plain `simp` to see if it still passes; then misspell the lemma name and read the “unknown lemma” error.',
        tone: 'warn',
      },
      {
        kind: 'note',
        text: 'One takeaway: `simp` reduces the goal to its simplest form by applying rules; when it makes no progress, the goal needs `intro`, `cases` or `induction`.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `add_zero_twice` with both `simp` and `simp only`, and compare how controllable the two versions feel.',
      hint: '`simp` picks rules automatically; `simp only [Nat.add_zero]` allows just that one. A misspelled lemma name produces an “unknown identifier” error.',
      hints: [
        'Strategy: both `+ 0` terms cancel using the additive identity lemma.',
        'Key tactic: use `simp` or restrict to `simp only [Nat.add_zero]` to keep the proof minimal.',
        'Full proof: replace `sorry` with `simp only [Nat.add_zero]`.',
      ],
      cta: 'Try it in the editor',
      starter: 'theorem add_zero_twice (a : Nat) : a + 0 + 0 = a := by\n  sorry\n',
    },
  },
  {
    slug: 'quantifiers',
    track: 'intro',
    navTitle: '08 · ∀ and ∃',
    title: '∀ takes an argument, ∃ provides a witness',
    lead: 'Treat `∀` as an ordinary function parameter; `∃` requires a concrete value (a witness) plus a proof.',
    blocks: [
      {
        kind: 'p',
        text: '`∀ n, P n` is an ordinary function: the caller gives you `n`, and you return a proof of `P n`. `∃ n, P n` is like exhibiting an example: you must hand over a concrete `n` and a proof that it satisfies `P`.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is the conclusion. When you see `∀`, `intro` the parameter; when you see `∃`, decide which concrete value to submit.',
      },
      {
        kind: 'code',
        code: 'theorem forall_apply (P : Nat → Prop) (h : ∀ n, P n) : P 0 := h 0',
      },
      {
        kind: 'p',
        text: '`forall_apply` simply calls `h 0`: since `h` holds for every `n`, passing `0` gives a proof of `P 0`.',
      },
      { kind: 'code', code: 'theorem exists_intro : ∃ n : Nat, n + n = 4 := ⟨2, rfl⟩' },
      {
        kind: 'p',
        text: 'The proof of `∃ n, n + n = 4` is `⟨2, rfl⟩`: `2` is the witness, and `rfl` proves that it really satisfies the property.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ ∃ n, n + n = 4\nProvide witness 2: ⊢ 2 + 2 = 4\nrfl closes it: no goals left',
      },
      {
        kind: 'code',
        code: 'theorem exists_swap (P Q : Nat → Prop) (h : ∃ n, P n ∧ Q n) : ∃ n, Q n ∧ P n := by\n  cases h with\n  | intro n hn => exact ⟨n, hn.2, hn.1⟩',
      },
      {
        kind: 'p',
        text: 'To use an existential, you must unpack it: `cases h with | intro n hn => ...`, where `n` is the witness and `hn` is the proof that it satisfies the property.',
      },
      {
        kind: 'goal',
        text: 'Start: h : ∃ n, P n ∧ Q n ⊢ ∃ n, Q n ∧ P n\nAfter cases h: n : Nat, hn : P n ∧ Q n ⊢ ∃ n, Q n ∧ P n\nUse the same n as witness and swap hn.1 / hn.2',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, change the `2` in `⟨2, rfl⟩` to `3`, and see why `rfl` cannot close `3 + 3 = 4`. A witness is not arbitrary.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'A mnemonic for ∀ and ∃',
        text: '`∀` goes in: use `intro` to bring the parameter into scope. `∃` goes out: use `⟨witness, proof⟩` to hand it over. When using an existential, do the reverse and `cases` it apart.',
      },
      {
        kind: 'note',
        text: 'One takeaway: `∀` is a function parameter, `∃` is a concrete witness; one uses `intro`, the other uses `⟨⟩`.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `exists_six`: `∃ n : Nat, n + n = 6`, then prove `forall_three`: `(∀ n, P n) → P 3`.',
      hint: 'For the existential, pick the witness first (3 works) and then prove the equality. For the universal, `intro` the parameter or call the hypothesis as in `forall_apply`.',
      hints: [
        'Strategy: for `∃`, provide a concrete witness and prove the equation; for `∀`, apply the hypothesis to `3`.',
        'Key tactic: `exists_six` uses `exact ⟨3, rfl⟩`; `forall_three` uses `exact h 3`.',
        'Full proof: fill `exact ⟨3, rfl⟩` in `exists_six`, and `exact h 3` in `forall_three`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'theorem exists_six : ∃ n : Nat, n + n = 6 := by\n  sorry\n\ntheorem forall_three (P : Nat → Prop) (h : ∀ n, P n) : P 3 := by\n  sorry\n',
    },
  },
  {
    slug: 'list-structure',
    track: 'intro',
    navTitle: '09 · Build a data structure',
    title: 'Build your own data structure',
    lead: '`List Nat` is a linked list: either empty or a head plus a tail, and induction only needs those two cases.',
    blocks: [
      {
        kind: 'p',
        text: 'A mathematical sequence can be defined like this: either the empty sequence, or one element followed by a shorter sequence. Lean’s `List Nat` has exactly those two constructors: `[]` and `x :: xs`. So induction on a list always has two branches.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is the conclusion. In the `nil` branch the list is empty; in the `cons` branch you get the head, the tail, and an induction hypothesis for the tail.',
      },
      {
        kind: 'code',
        code: 'theorem length_map_zero (xs : List Nat) : (xs.map (fun x => x + 0)).length = xs.length := by\n  induction xs with\n  | nil => rfl\n  | cons x xs ih =>\n    simp only [List.map_cons, List.length_cons]\n    rw [ih]',
      },
      {
        kind: 'p',
        text: '`induction xs with` splits the goal into `nil` and `cons`. In the `cons` branch, `ih` says the statement holds for the tail; use it to finish the whole list.',
      },
      {
        kind: 'goal',
        text: 'Before induction xs: ⊢ (xs.map (fun x => x + 0)).length = xs.length\nnil branch: ⊢ ([].map ...).length = [].length, rfl\ncons branch: ih is the hypothesis for xs, then simp finishes',
      },
      {
        kind: 'p',
        text: 'Plain `simp` would use `List.length_map` and close the goal without touching the induction hypothesis; here `simp only` unfolds the constructors and `rw [ih]` uses the hypothesis explicitly.',
      },
      {
        kind: 'code',
        code: 'structure Point where\n  x : Nat\n  y : Nat\n\ndef Point.sum (p : Point) : Nat := p.x + p.y\n\n#eval (Point.mk 3 4).sum',
      },
      {
        kind: 'p',
        text: 'A `structure` packs several fields into a new type; the anonymous constructor fills them in declaration order, and dot notation accesses them. It can also describe mathematical objects such as points and vectors.',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, change `Point.mk 3 4` to `Point.mk 3`, and read the error saying a field is missing.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why not just simp?',
        text: 'Plain `simp` passes too, but it never uses the induction hypothesis `ih`, so you do not see how structural induction works. `simp only` + `rw [ih]` lays every step out in the open.',
      },
      {
        kind: 'note',
        text: 'One takeaway: list induction has only `nil` and `cons`; a `structure` is just a name for a group of values.',
      },
      {
        kind: 'note',
        text: 'Next comes the math track. You will reuse three moves constantly: write a definition, construct a witness, and induct on a data structure. Only the objects change.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `scale_one`: `p.scale 1 = p`, then add a `z` field to `Point` and see how many arguments the constructor needs.',
      hint: '`p.scale 1` unfolds to `⟨p.x * 1, p.y * 1⟩`; simplify each field. After adding `z`, the `⟨...⟩` constructor needs one more component.',
      hints: [
        'Strategy: unpack the structure `p` into its fields so `p.scale 1` simplifies field by field.',
        'Key tactic: `cases p` followed by `simp [Point.scale]` simplifies `x * 1` and `y * 1`.',
        'Full proof: `cases p; simp [Point.scale]`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'structure Point where\n  x : Nat\n  y : Nat\n\ndef Point.scale (p : Point) (k : Nat) : Point :=\n  ⟨p.x * k, p.y * k⟩\n\ntheorem scale_one (p : Point) : p.scale 1 = p := by\n  sorry\n',
    },
  },
];
