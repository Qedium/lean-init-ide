import type { LessonPage } from '../../types';

export const lessonsEnMath3: LessonPage[] = [
  {
    slug: 'code-sorting',
    track: 'math',
    navTitle: '19 · Prove insertion sort correct',
    title: 'Prove insertion sort never sorts wrong',
    lead: 'The spec has two parts: the result is sorted, and no element was lost.',
    blocks: [
      {
        kind: 'p',
        text: 'A unit test for sorting covers a few arrays. Here we write “the result is sorted” and “no element is lost” as two theorems, and the compiler checks them for every input.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is the property being proved. For `Sorted (insertNat x xs)`, figure out what the `nil` and `cons` branches each need.',
      },
      {
        kind: 'code',
        code: 'def Sorted : List Nat → Prop\n  | [] => True\n  | [_] => True\n  | x :: y :: rest => x ≤ y ∧ Sorted (y :: rest)\n\ndef insertNat (x : Nat) : List Nat → List Nat\n  | [] => [x]\n  | y :: ys => if x ≤ y then x :: y :: ys else y :: insertNat x ys\n\ndef sort : List Nat → List Nat\n  | [] => []\n  | x :: xs => insertNat x (sort xs)\n\n#eval sort [3, 1, 2]',
      },
      {
        kind: 'p',
        text: 'First define “sorted”: empty and single-element lists are sorted; a longer list needs head ≤ second and a sorted tail. `sort` repeatedly inserts elements into an already sorted tail.',
      },
      {
        kind: 'code',
        code: 'def insertNat (x : Nat) : List Nat → List Nat\n  | [] => [x]\n  | y :: ys => if x ≤ y then x :: y :: ys else y :: insertNat x ys\n\ntheorem mem_insertNat (x y : Nat) (xs : List Nat) :\n    y ∈ insertNat x xs ↔ y = x ∨ y ∈ xs := by\n  induction xs with\n  | nil =>\n    unfold insertNat\n    simp\n  | cons z zs ih =>\n    unfold insertNat\n    by_cases h : x ≤ z\n    · simp [h]\n    · simp [h, ih, or_left_comm]',
      },
      {
        kind: 'p',
        text: 'Membership preservation: `y` is in `insertNat x xs` exactly when `y = x` or `y` was already in `xs`. This guarantees insertion creates no elements and loses none.',
      },
      {
        kind: 'note',
        text: 'This proof leaves zero `sorry`s: `sorted_insert` splits on empty, singleton, and two-or-more elements, `sort_sorted` chains it once per element, and you complete `mem_sort` in the exercise.',
      },
      {
        kind: 'goal',
        text: 'sorted_insert must prove: Sorted xs → Sorted (insertNat x xs)\nEmpty []: ⊢ Sorted [x]\nNote: `simp [insertNat, Sorted]` closes it immediately.\nSingleton [y]: split on x ≤ y vs ¬ x ≤ y\nNote: Each two-element result checks one adjacent `≤`.\nTwo+ elements y :: z :: zs: unpack hyz : y ≤ z and htail : Sorted (z :: zs)\nNote: When x > z, recurse structurally via `sorted_insert x (z :: zs) htail` to keep the tail sorted.',
      },
      {
        kind: 'code',
        code: 'def Sorted : List Nat → Prop\n  | [] => True\n  | [_] => True\n  | x :: y :: rest => x ≤ y ∧ Sorted (y :: rest)\n\ndef insertNat (x : Nat) : List Nat → List Nat\n  | [] => [x]\n  | y :: ys => if x ≤ y then x :: y :: ys else y :: insertNat x ys\n\ndef sort : List Nat → List Nat\n  | [] => []\n  | x :: xs => insertNat x (sort xs)\n\ntheorem sorted_insert (x : Nat) : (xs : List Nat) → Sorted xs → Sorted (insertNat x xs)\n  | [], _ => by simp [insertNat, Sorted]\n  | [y], _ => by\n    by_cases hxy : x ≤ y\n    · simp [insertNat, hxy, Sorted]\n    · have hyx : y ≤ x := by grind\n      simp [insertNat, hxy, Sorted, hyx]\n  | y :: z :: zs, h => by\n    rcases h with ⟨hyz, htail⟩\n    by_cases hxy : x ≤ y\n    · simp [insertNat, hxy, Sorted, hyz, htail]\n    · by_cases hxz : x ≤ z\n      · have hyx : y ≤ x := by grind\n        simp [insertNat, hxy, hxz, Sorted, hyx, htail]\n      · have ih := sorted_insert x (z :: zs) htail\n        simp [insertNat, hxz] at ih\n        simp [insertNat, hxy, hxz, Sorted, hyz, ih]\n\ntheorem sort_sorted (xs : List Nat) : Sorted (sort xs) := by\n  induction xs with\n  | nil => simp [sort, Sorted]\n  | cons x xs ih =>\n    simp [sort]\n    exact sorted_insert x (sort xs) ih',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, change `by_cases h : x ≤ z` to `by_cases h : z ≤ x` in the `cons` branch of `mem_insertNat` and see what inequality each branch must provide, and why flipping the direction stalls the proof.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why split the sorting proof in two?',
        text: '“No element lost” and “result sorted” are independent properties. Proving them separately keeps each induction focused; combining them makes the hypothesis carry two jobs and quickly becomes unreadable.',
      },
      {
        kind: 'note',
        text: 'One takeaway: algorithm correctness = a spec (sorted + no lost elements) + induction on the recursive structure.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'The lesson already proves `Sorted (sort xs)` and `mem_insertNat`; complete the second half of the spec by proving `mem_sort`, showing `sort` preserves list membership.',
      hint: 'Induct on `xs`: the `nil` branch simplifies with `simp [sort]`, and the `cons` branch rewrites `sort (y :: ys)` using `mem_insertNat` and the induction hypothesis `ih`.',
      hints: [
        'Strategy: induct on the list `xs` and reuse the provided `mem_insertNat` lemma on the `cons` branch.',
        'Key tactic: `nil` closes with `simp [sort]`; `cons` simplifies using `mem_insertNat` and `ih`.',
        'Full proof: `induction xs with | nil => simp [sort] | cons y ys ih => simp [sort, mem_insertNat, ih]`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'def insertNat (x : Nat) : List Nat → List Nat\n  | [] => [x]\n  | y :: ys => if x ≤ y then x :: y :: ys else y :: insertNat x ys\n\ndef sort : List Nat → List Nat\n  | [] => []\n  | x :: xs => insertNat x (sort xs)\n\ntheorem mem_insertNat (x y : Nat) (xs : List Nat) :\n    y ∈ insertNat x xs ↔ y = x ∨ y ∈ xs := by\n  induction xs with\n  | nil =>\n    unfold insertNat\n    simp\n  | cons z zs ih =>\n    unfold insertNat\n    by_cases h : x ≤ z\n    · simp [h]\n    · simp [h, ih, or_left_comm]\n\ntheorem mem_sort (x : Nat) (xs : List Nat) : x ∈ sort xs ↔ x ∈ xs := by\n  sorry\n',
    },
  },
  {
    slug: 'code-sum',
    track: 'math',
    navTitle: '20 · Concatenation and sums',
    title: 'Why concatenating two lists preserves sums',
    lead: 'List sum is the smallest complete example: write a recursive function, then prove its property by structural induction.',
    blocks: [
      {
        kind: 'p',
        text: 'When you write `sum(xs.concat(ys))`, your intuition says it should equal `sum(xs) + sum(ys)`. Lean asks you to turn that intuition into a theorem for all lists.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is the equality. Induct on `xs`: the empty list is the base case, and the cons case uses the induction hypothesis on the tail.',
      },
      {
        kind: 'code',
        code: 'def sum : List Nat → Nat\n  | [] => 0\n  | x :: xs => x + sum xs\n\n#eval sum [1, 2, 3]',
      },
      {
        kind: 'p',
        text: 'The definition copies the math: the empty list sums to 0, a non-empty list sums its head plus the sum of its tail.',
      },
      {
        kind: 'code',
        code: 'def sum : List Nat → Nat\n  | [] => 0\n  | x :: xs => x + sum xs\n\ntheorem sum_append (xs ys : List Nat) : sum (xs ++ ys) = sum xs + sum ys := by\n  induction xs with\n  | nil => simp [sum]\n  | cons x xs ih =>\n    simp [sum, ih]\n    grind',
      },
      {
        kind: 'p',
        text: 'Summing a concatenation equals summing the pieces and adding. Prove it by structural induction on the first list.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ sum (xs ++ ys) = sum xs + sum ys\ninduction xs with: xs is the argument that sum and ++ recurse on\nnil: simp [sum], both sides reduce to sum ys\ncons: use ih to replace sum (xs ++ ys), then finish with associativity',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, change `induction xs` to `induction ys` in `sum_append` and see whether the induction hypothesis is still enough. Induct on the argument that the function recurses on.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why induct on xs rather than ys?',
        text: 'Both `sum` and `++` recurse on their first argument. Inducting on `xs` lets the cons branch unfold both `sum (x :: xs ++ ys)` and `sum (x :: xs)`; inducting on `ys` leaves `xs` unknown and stuck.',
      },
      {
        kind: 'note',
        text: 'One takeaway: induct on whichever argument the recursive function recurses on.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Using the already proved `sum_append`, prove `sum_swap`: `sum (xs ++ ys) = sum ys + sum xs`.',
      hint: 'First `rw [sum_append]`, then swap the two terms on the right with `Nat.add_comm`. `sum_append` is already proved above, so do not reprove it.',
      hints: [
        'Strategy: `sum_append` is already proved above; you only need to commute the addition on the right-hand side.',
        'Key tactic: rewrite with `sum_append`, then apply `Nat.add_comm`.',
        'Full proof: `rw [sum_append, Nat.add_comm]`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'def sum : List Nat → Nat\n  | [] => 0\n  | x :: xs => x + sum xs\n\ntheorem sum_append (xs ys : List Nat) : sum (xs ++ ys) = sum xs + sum ys := by\n  induction xs with\n  | nil => simp [sum]\n  | cons x xs ih =>\n    simp [sum, ih]\n    grind\n\ntheorem sum_swap (xs ys : List Nat) : sum (xs ++ ys) = sum ys + sum xs := by\n  sorry\n',
    },
  },
  {
    slug: 'math-axioms',
    track: 'math',
    navTitle: '21 · sorry and axioms',
    title: 'The cheat detector: `sorry` and `#print axioms`',
    lead: '`sorry` is a TODO placeholder; `#print axioms` finds out whether a proof leaned on an axiom or left a back door.',
    blocks: [
      {
        kind: 'p',
        text: 'Writing `// TODO` is normal, but nobody treats a TODO as done. Lean’s `sorry` is a TODO in a proof: it makes any proposition “true” but leaves a `sorryAx` trace.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is what you must prove. `sorry` makes the goal disappear instantly, but the output tells you the proof depends on `sorryAx`.',
      },
      {
        kind: 'code',
        code: '#print axioms Nat.add_comm\n\n#check Classical.choice\n#check Classical.em',
      },
      {
        kind: 'p',
        text: '`#print axioms` lists the axioms a theorem depends on. Core arithmetic theorems usually depend on none.',
      },
      { kind: 'code', code: 'theorem cheat : 1 = 2 := by\n  sorry\n\n#print axioms cheat' },
      {
        kind: 'p',
        text: '`sorry` generates `sorryAx`, which makes any proposition “hold”. It is fine for drafts, not for delivery.',
      },
      {
        kind: 'goal',
        text: "Start: ⊢ 1 = 2\nAfter sorry: no goals left (but emits a warning and depends on sorryAx)\nAfter #print axioms cheat: prints 'cheat' depends on axioms: [sorryAx]",
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, replace `sorry` in `my_em` with `rfl` and see why `P ∨ ¬ P` cannot be closed by `rfl`; that gap is exactly what `sorry` was hiding.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why do core arithmetic theorems need no axioms?',
        text: 'Theorems like `Nat.add_comm` follow directly from inductive definitions and recursive functions; they need no extra assumptions. `Classical.choice` and `Classical.em` are the axioms you must explicitly accept, and they show up in `#print axioms`.',
      },
      {
        kind: 'note',
        text: 'One takeaway: search for `sorry` before shipping, then run `#print axioms`; a `sorryAx` means a hole is still open.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Use `#print axioms` on `my_em`: keep `sorry` first to see `sorryAx`, then replace it with a real proof.',
      hint: '`my_em` is the law of excluded middle; replace `sorry` with `Classical.em P`, then run `#print axioms my_em` to see the axiom list.',
      hints: [
        'Strategy: the law of excluded middle `P ∨ ¬ P` requires the classical axiom rather than pure constructive tactics.',
        'Key tactic: apply `Classical.em P` directly.',
        'Full proof: `exact Classical.em P` (then inspect the `#print axioms my_em` output).',
      ],
      cta: 'Try it in the editor',
      starter: 'theorem my_em (P : Prop) : P ∨ ¬ P := by\n  sorry\n\n#print axioms my_em\n',
    },
  },
  {
    slug: 'math-mathlib',
    track: 'math',
    navTitle: '22 · From Init to Mathlib',
    title: 'From the browser sandbox to Mathlib',
    lead: 'Where this site’s standard library ends, and how to move to a full local toolchain smoothly.',
    blocks: [
      {
        kind: 'p',
        text: 'The default wasm32 runtime ships lightweight Init plus optional Std and Batteries; switching to experimental wasm64 in the Playground also lets you load full Mathlib 4 (10,035 modules) on demand by importing specific modules. Move to a local Lake toolchain once you need multi-file projects or full umbrella imports.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is what this site can prove. The course’s `Even`, `Prime`, `IsGcd` are miniature versions; Mathlib has production-grade counterparts.',
      },
      {
        kind: 'code',
        code: 'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n#check Even\n#check Nat.gcd\n#check List.length',
      },
      {
        kind: 'p',
        text: 'The course’s `Even`, `Prime`, `IsGcd`, `Set`, `Injective`, `Sorted` all have industrial-grade versions in Mathlib.',
      },
      {
        kind: 'code',
        code: '#check Nat.gcd_dvd_left\n#check Nat.dvd_gcd\n#check List.mem_append',
      },
      {
        kind: 'p',
        text: 'Cheat sheet: `Even` / `Odd`, `Nat.Prime`, `Nat.gcd`, `Set`, `Function.Injective`, `List.Perm` are the Mathlib names for these concepts.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ ∃ k, 4 = 2 * k\nProvide witness 2: ⊢ 4 = 2 * 2\nrfl closes it: no goals left (#check only queries types and creates no goals)',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, replace `#check Nat.gcd_dvd_left` with `#check Nat.Prime`: on default `wasm32` it is undefined; switch to experimental `wasm64` in the Playground and enable Mathlib, then `import Mathlib.Data.Nat.Prime.Basic` to test on-demand loading, and compare with a local Lake project.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'How is the course mini-library different from Mathlib?',
        text: 'The mini-library keeps only the definitions needed for the proofs; names are close to Mathlib but not guaranteed compatible. Mathlib has full typeclass hierarchies, instances, naming conventions and automation. When migrating, search by concept rather than copying lesson code verbatim.',
      },
      {
        kind: 'note',
        text: 'One takeaway: use this site for intuition and proof patterns; move real engineering and research to a local Mathlib setup.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `even_four`, then use `#check` to compare `List.mem_append` and `Nat.gcd_dvd_left` with their local Mathlib names.',
      hint: 'The witness for `even_four` is 2; `#check` only looks up names and creates no goal.',
      hints: [
        'Strategy: prove the existential statement `∃ k, 4 = 2 * k` by handing over witness `k = 2`.',
        'Key tactic: use the anonymous constructor `⟨2, rfl⟩`.',
        'Full proof: `exact ⟨2, rfl⟩`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'theorem even_four : ∃ k, 4 = 2 * k := by\n  sorry\n\n#check List.mem_append\n#check Nat.gcd_dvd_left\n',
    },
  },
];
