import type { LessonPage } from '../../types';

export const lessonsEnIntro1: LessonPage[] = [
  {
    slug: 'what-is-lean',
    track: 'intro',
    navTitle: '01 · A compiler that does math',
    title: 'What Is Lean 4? A compiler that does math',
    lead: 'Forget proofs for a second: think of Lean as a meticulous math referee that checks every single step you submit.',
    blocks: [
      {
        kind: 'p',
        text: 'A teacher might say “this is obvious”. Lean does not accept “obvious”: it asks which definition or lemma you used. One wrong step and it stops you with a red line.',
      },
      {
        kind: 'p',
        text: 'In this lesson, `#eval` and `#check` print their output below each code block, while running `example` updates the pinned Goal panel on the right. Think of `⊢` as the referee’s scoreboard: above the line are the cards in your hand (local assumptions), below it is the conclusion you must hand over (current target).',
      },
      { kind: 'code', code: '#eval 2 + 3' },
      {
        kind: 'p',
        text: '`#eval` makes Lean compute the expression right there. `2 + 3` is not a string here; Lean really computes 5.',
      },
      { kind: 'code', code: '#check Nat.add' },
      {
        kind: 'p',
        text: '`#check` only asks “what is the type of this name?” without running it. `Nat.add` takes two naturals and returns a natural.',
      },
      { kind: 'code', code: 'example : 2 + 2 = 4 := rfl' },
      {
        kind: 'p',
        text: '`example : 2 + 2 = 4 := rfl` is a minimal proof. `rfl` means both sides simplify to exactly the same thing, so the referee stamps it immediately.',
      },
      {
        kind: 'note',
        text: 'Why a machine referee: an AI can produce text that looks like a proof while one step quietly swaps concepts. Lean does not read tone; it checks whether each step actually holds. That is what makes it stronger than “looks right”.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ 2 + 2 = 4\nAfter rfl: no goals left\n\nBelow the line is the conclusion the referee wants. rfl computes both sides to 4, so the conclusion holds automatically.',
      },
      {
        kind: 'note',
        text: 'Try it in the exercise editor: the code blocks above are read-only examples (`#eval 2 + 3`). Click “Try it in the editor” below to open the exercise starter, then change `#eval 6 * 7` to `#eval 6 *` and watch where Lean draws the red line.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why is there no by here?',
        text: '`rfl` is already a proof term, so it can sit directly after `:=`. You only need `:= by` when a proof takes several steps; the two forms are equivalent, but the tactic form is better for showing intermediate states.',
      },
      {
        kind: 'note',
        text: 'One takeaway: Lean is both a calculator and a type checker. `#eval` shows values, `#check` shows types, and `rfl` closes goals where both sides are equal by definition.',
      },
      {
        kind: 'note',
        text: 'The default wasm32 runtime ships Init built in with optional Std and Batteries packs—every lesson stays inside that boundary. In the full playground, wasm64 (64-bit) also supports on-demand full Mathlib 4 (10,035 modules, including import Mathlib.Tactic).',
      },
      {
        kind: 'p',
        text: 'The editor runs entirely in your browser: the first visit downloads about 102 MB, later visits use a persistent cache, and your code is never uploaded.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Change the `#eval` expression to something you like, then replace the `sorry` in `six_seven` with `rfl` and watch the Goal panel go from `⊢ 6 * 7 = 42` to no goals.',
      hint: '`#eval` shows a value and `#check` shows a type; `six_seven` closes with `rfl`. Change 6 to 5 and Lean reports an error immediately; change it back and it passes.',
      hints: [
        'Strategy: `#eval` and `#check` are query commands; the only proof obligation to close is `six_seven`.',
        'Key tactic: both sides of `6 * 7 = 42` reduce directly by computation, so `rfl` closes the goal.',
        'Full proof: replace `sorry` in `six_seven` with `rfl`.',
      ],
      cta: 'Try it in the editor',
      starter: '#eval 6 * 7\n#check Nat.mul\n\ntheorem six_seven : 6 * 7 = 42 := by\n  sorry\n',
    },
  },
  {
    slug: 'first-proof',
    track: 'intro',
    navTitle: '02 · Your first proof',
    title: 'Your first leak-proof proof',
    lead: 'Read assumptions above `⊢` and the target below it, then open step mode with `:= by` to use `rfl` and `exact`.',
    blocks: [
      {
        kind: 'p',
        text: 'In Lesson 01 we checked concrete `2 + 2 = 4`. Real theorems carry symbols and assumptions so one proof holds for every input, not just one test number.',
      },
      {
        kind: 'p',
        text: 'Watch the Goal panel on the right: assumptions and variables sit above `⊢`, while the conclusion the referee wants sits below `⊢`. As you step through tactics, `⊢` updates live.',
      },
      { kind: 'code', code: '#check (3 + 1 = 4)\n#eval 3 + 1' },
      {
        kind: 'p',
        text: 'A quick recap before proving: `#check` inspects the statement type and `#eval` computes a value; neither opens a proof goal.',
      },
      {
        kind: 'code',
        code: 'theorem add_zero_right (n : Nat) : n + 0 = n := by\n  rfl',
      },
      {
        kind: 'p',
        text: 'Even when `n` is an unknown natural number, opening step mode with `:= by` and running `rfl` closes it immediately because `+ 0` simplifies to `n` by definition.',
      },
      {
        kind: 'code',
        code: 'theorem use_given (P : Prop) (hp : P) : P := by\n  exact hp',
      },
      {
        kind: 'p',
        text: 'What if the answer is already given as an assumption? Anything before `:` like `(hp : P)` sits above `⊢`, and `exact hp` hands that matching evidence straight to the referee.',
      },
      {
        kind: 'goal',
        text: 'Start: P : Prop, hp : P ⊢ P\nNote: `(hp : P)` declared before `:` appears above `⊢` as an assumption in your hand.\nAfter exact hp: no goals left\nNote: `exact hp` turns in evidence matching the target `P`, clearing the Goal panel.',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor” and change `exact hq` to `exact Q` (or test `exact P` in place of `exact hp`) to see Lean distinguish a statement (`Prop`) from evidence, then try changing `a + 0` to `0 + a`.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why can rfl not prove 0 + a = a?',
        text: 'Addition unpacks its right-hand side first: `a + 0` simplifies straight to `a`, so `rfl` immediately sees both sides match. For `0 + a`, Lean tries to unpack `a`, but an unknown `a` cannot be unpacked mechanically yet—you need step-by-step climbing from 0 (induction) in Lesson 05.',
      },
      {
        kind: 'note',
        text: 'One takeaway: use `rfl` when both sides reduce identically, and `exact` when a hypothesis already matches the goal.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `nat_add_zero` (adding `0` on the right) and `return_given` (turning in an existing assumption) to practice `rfl` and `exact`.',
      hint: 'In `nat_add_zero`, both sides simplify to the same term, so use `rfl`; in `return_given`, you already have `hq : Q`, so finish with `exact hq`.',
      hints: [
        'Strategy: the two theorems demonstrate the two simplest proof moves: definitional equality and returning a hypothesis.',
        'Key tactic: use `rfl` for `nat_add_zero` (`a + 0` reduces to `a`), and `exact hq` for `return_given`.',
        'Full proof: fill `rfl` in `nat_add_zero`, and `exact hq` in `return_given`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'theorem nat_add_zero (a : Nat) : a + 0 = a := by\n  sorry\n\ntheorem return_given (Q : Prop) (hq : Q) : Q := by\n  sorry\n',
    },
  },
  {
    slug: 'implication',
    track: 'intro',
    navTitle: '03 · Write a proof function',
    title: 'Write an if…then… proof function',
    lead: 'Turn “if P then Q” into a relay of two moves: `intro` brings assumptions in, and `apply` steps backward through rules.',
    blocks: [
      {
        kind: 'p',
        text: 'The everyday example is “if it rains, the ground gets wet”. Lean’s `P → Q` means: whenever `P` holds, you can produce evidence for `Q`.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is `P → P`. Unlike Lesson 02, `P` is not above `⊢` yet—it sits on the left of the arrow—so you start with `intro` to bring it into your assumptions.',
      },
      { kind: 'code', code: 'theorem id_imp (P : Prop) : P → P := by\n  intro h\n  exact h' },
      {
        kind: 'p',
        text: '`intro h` moves the left side of `P → P` above `⊢` as `h : P`, leaving goal `P` for `exact h`.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ P → P\nNote: The goal still has an arrow `→`, so we cannot turn in a proof directly.\nAfter intro h: h : P ⊢ P\nNote: `intro h` moves `P` above `⊢` under the name `h`.\nAfter exact h: no goals left\nNote: The target matches `h`, so `exact h` closes the goal.',
      },
      {
        kind: 'code',
        code: 'theorem apply_once (P Q : Prop) (hp : P) (h : P → Q) : Q := by\n  apply h\n  exact hp',
      },
      {
        kind: 'p',
        text: 'Once you have assumptions, how do you use an implication rule? `apply h` matches `h : P → Q` against the goal `Q`, replacing it with its premise `⊢ P`, which `exact hp` closes.',
      },
      {
        kind: 'goal',
        text: 'Start: hp : P, h : P → Q ⊢ Q\nNote: You hold input `hp : P` and rule `h : P → Q`.\nAfter apply h: hp : P, h : P → Q ⊢ P\nNote: `apply h` works backward from the rule’s conclusion, asking only for `P`.\nAfter exact hp: no goals left\nNote: Handing over `hp` completes the step.',
      },
      {
        kind: 'code',
        code: 'theorem trans_imp (P Q R : Prop) (h1 : P → Q) (h2 : Q → R) : P → R := by\n  intro hp\n  apply h2\n  apply h1\n  exact hp',
      },
      {
        kind: 'p',
        text: 'Chaining two implications follows the same rhythm: `intro hp` takes `P`, then `apply h2` and `apply h1` step backward from `R` to `Q` and then to `P`.',
      },
      {
        kind: 'goal',
        text: 'Start: h1 : P → Q, h2 : Q → R ⊢ P → R\nNote: The goal starts with an arrow, so prepare to introduce `P`.\nAfter intro hp: hp : P ⊢ R\nNote: `hp : P` is now in scope and the target is `R`.\nAfter apply h2: hp : P ⊢ Q\nNote: Applying `h2 : Q → R` shrinks the goal to `Q`.\nAfter apply h1: hp : P ⊢ P\nNote: Applying `h1 : P → Q` shrinks the goal to `P`.\nAfter exact hp: no goals left\nNote: `hp` matches `⊢ P` directly.',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, start `chain` with `intro h1 h2 hp`, then swap `apply h2` and `apply h1` and watch Lean reject `h1` because the goal asks for `R`, not `Q`.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'How do intro, apply and exact h2 (h1 hp) relate?',
        text: '`P → Q` is a function type. `intro` brings the left side in as a parameter, while `apply` steps backward from the conclusion until `exact` matches a hypothesis. Once comfortable, you can compress `apply h2; apply h1; exact hp` into one forward term: `exact h2 (h1 hp)`.',
      },
      {
        kind: 'note',
        text: 'One takeaway: use `intro` when the goal has `→`, `apply` to step backward along a rule, and `exact` when a hypothesis fits.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `chain`: `(P → Q) → (Q → R) → P → R`, the arrow-only version of `trans_imp`.',
      hint: 'Use `intro h1 h2 hp` to pull all three premises into scope, then follow `apply h2`, `apply h1`, `exact hp` (or compactly `exact h2 (h1 hp)`).',
      hints: [
        'Strategy: pull all implication premises into the context, then push evidence forward through the chain to `R`.',
        'Key tactic: run `intro h1 h2 hp`, then work backward with `apply h2`, `apply h1`, and `exact hp`.',
        'Full proof: `intro h1 h2 hp`, followed by `apply h2`, `apply h1`, `exact hp` (or `exact h2 (h1 hp)`).',
      ],
      cta: 'Try it in the editor',
      starter: 'theorem chain (P Q R : Prop) : (P → Q) → (Q → R) → P → R := by\n  sorry\n',
    },
  },
  {
    slug: 'connectives',
    track: 'intro',
    navTitle: '04 · Pack and unpack',
    title: 'Pack and unpack: ∧ and ∨',
    lead: '`∧` means both conditions hold; `∨` means at least one does. Everyday “both…and…” and “either…or…” are exactly these.',
    blocks: [
      {
        kind: 'p',
        text: '“It is both raining and windy today” requires two things, which is `P ∧ Q`. “This weekend we hike or visit the museum” requires at least one, which is `P ∨ Q`.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is the conclusion. For `∧`, the referee wants two pieces of evidence; for `∨`, handing over one side is enough.',
      },
      {
        kind: 'code',
        code: 'theorem and_pair_demo (P Q : Prop) (hp : P) (hq : Q) : P ∧ Q := ⟨hp, hq⟩',
      },
      {
        kind: 'p',
        text: 'To prove `P ∧ Q`, give a proof of P and a proof of Q. `⟨hp, hq⟩` is shorthand for `And.intro`: both pieces of evidence in one parcel.',
      },
      {
        kind: 'code',
        code: 'theorem and_comm_demo (P Q : Prop) : P ∧ Q → Q ∧ P := by\n  intro h\n  exact ⟨h.2, h.1⟩',
      },
      {
        kind: 'p',
        text: 'Conversely, if you have `h : P ∧ Q`, then `h.1` gives P and `h.2` gives Q, like taking the two items out of a parcel.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ P ∧ Q → Q ∧ P\nAfter intro h: h : P ∧ Q ⊢ Q ∧ P\nTake h.2 and h.1: proofs of Q and P\nPack with ⟨h.2, h.1⟩: no goals left',
      },
      {
        kind: 'code',
        code: 'theorem or_comm_demo (P Q : Prop) : P ∨ Q → Q ∨ P := by\n  intro h\n  cases h with\n  | inl hp => exact Or.inr hp\n  | inr hq => exact Or.inl hq',
      },
      {
        kind: 'p',
        text: 'Disjunction is a bit more work: to prove `P ∨ Q`, give one side with `Or.inl` or `Or.inr`. To use `P ∨ Q`, you must `cases` it and handle both branches.',
      },
      {
        kind: 'goal',
        text: 'Start: ⊢ P ∨ Q → Q ∨ P\nAfter intro h: h : P ∨ Q ⊢ Q ∨ P\nBranch inl hp: hp : P ⊢ Q ∨ P, use Or.inr hp\nBranch inr hq: hq : Q ⊢ Q ∨ P, use Or.inl hq',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, change `Or.inr hp` to `Or.inl hp` in `or_comm_ex`, and read the type error: `hp` is evidence for P, not Q.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why can we not just exact h?',
        text: '`h` has type `P ∨ Q`, while the goal is `Q ∨ P`. They are different types, so Lean rejects it. You must `cases` h into two possibilities and build the matching side in each branch.',
      },
      {
        kind: 'note',
        text: 'One takeaway: `∧` packs with `⟨⟩` and unpacks with `.1` / `.2`; `∨` is built with `inl` / `inr` and used with `cases`.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove `or_comm_ex`: `(P ∨ Q) → (Q ∨ P)`, filling in both branches.',
      hint: 'Start with `intro h`, then `cases h with` to split into `inl` and `inr`; in each branch, use `Or.inl` or `Or.inr` to move the evidence to the other side.',
      hints: [
        'Strategy: split the disjunction hypothesis `P ∨ Q` into its two cases and repack each piece on the opposite side.',
        'Key tactic: `intro h`, then `cases h with` yielding `inl hp` and `inr hq`, answered by `Or.inr` and `Or.inl`.',
        'Full proof: `intro h` then `cases h with`, `| inl hp => exact Or.inr hp`, `| inr hq => exact Or.inl hq`.',
      ],
      cta: 'Try it in the editor',
      starter: 'theorem or_comm_ex (P Q : Prop) : P ∨ Q → Q ∨ P := by\n  sorry\n',
    },
  },
  {
    slug: 'induction',
    track: 'intro',
    navTitle: '05 · Dominoes',
    title: 'Mathematical induction: the domino principle',
    lead: '`n = 0` knocks over the first domino; `n + 1` says “if the previous one fell, the next one must fall too”.',
    blocks: [
      {
        kind: 'p',
        text: 'Imagine a row of dominoes. You only need two facts: the first one will fall; and whenever any one falls, the next one falls too. Then the whole row goes down. Mathematical induction is exactly those two facts.',
      },
      {
        kind: 'p',
        text: 'Below `⊢` is `a + b = b + a`. The referee wants it for every natural number, so expanding one step is not enough: you have to knock over the whole row.',
      },
      {
        kind: 'code',
        code: 'example (a : Nat) : a + 0 = a := rfl\n\nexample (a : Nat) : 0 + a = a := by\n  induction a with\n  | zero => rfl\n  | succ a ih => simp',
      },
      {
        kind: 'p',
        text: 'Two small examples first: `a + 0 = a` closes by `rfl` because addition recurses on its second argument; `0 + a = a` gets stuck and needs induction on `a`. `zero` knocks over the first domino; `succ a ih` says “assume the previous one fell (`ih`), prove the next one falls too”.',
      },
      {
        kind: 'goal',
        text: 'a + 0 = a: ⊢ a + 0 = a\nNote: Addition recurses on the second argument, so adding 0 on the right closes immediately with `rfl`.\n0 + a = a: ⊢ 0 + a = a\nzero branch: ⊢ 0 + 0 = 0\nNote: The base domino falls immediately with `rfl`.\nsucc branch: ih : 0 + a = a\ngoal: ⊢ 0 + succ a = succ a\nNote: Assuming the previous domino fell (`ih`), Lessons 06 and 07 unpack `rw` and `simp` to substitute `ih` inside.',
      },
      {
        kind: 'p',
        text: 'Now induct on `a` to prove commutativity. `induction a with` splits the goal into `a = 0` and `a = succ a` with an induction hypothesis `ih`.',
      },
      {
        kind: 'code',
        code: 'theorem add_comm (a b : Nat) : a + b = b + a := by\n  induction a with\n  | zero => simp\n  | succ a ih => simp only [Nat.succ_add, Nat.add_succ, ih]',
      },
      {
        kind: 'note',
        text: 'In `zero` we preview `simp` (covered in detail in Lessons 06–07) to reduce `0 + b` and `b + 0`; in `succ`, `Nat.succ_add` and `Nat.add_succ` pull `succ` outside before applying `ih`.',
      },
      {
        kind: 'goal',
        text: 'Before induction a: ⊢ a + b = b + a\nzero branch: ⊢ 0 + b = b + 0\nNote: Previewing `simp` (covered in Lesson 07) simplifies both `0 + b` and `b + 0`.\nsucc branch: ih : a + b = b + a\ngoal: ⊢ succ a + b = b + succ a\nNote: Pull `succ` to the outside with the helper lemmas, then close using `ih`.',
      },
      {
        kind: 'note',
        text: 'Try it in the editor (code blocks above are read-only): click “Try it in the editor”, change `| zero => simp` to `| zero => rfl` to see whether it still passes; then delete `ih` and watch which key fact `simp` is missing.',
        tone: 'warn',
      },
      {
        kind: 'details',
        summary: 'Why can rfl not prove 0 + a = a?',
        text: '`Nat.add` recurses on its second argument. `a + 0` reduces to `a`, so `a + 0 = a` is definitional; but in `0 + a` the second argument is the variable `a`, so recursion is stuck and you must induct on `a`.',
      },
      {
        kind: 'p',
        text: 'To inspect the proof state step by step, click “Try it in the editor” and put the cursor inside the `by` block: local assumptions and variables of the current branch sit above `⊢`, and the current target to prove sits below `⊢`.',
      },
      {
        kind: 'note',
        text: 'One takeaway: induction is recursion for proofs—handle `zero`, then assume `ih` and handle `succ`.',
      },
    ],
    exercise: {
      title: 'Exercise',
      body: 'Prove both `add_zero` and `zero_add`: one follows directly from the definition, the other needs induction on `a`.',
      hint: 'Keep the two branches of `induction a with`; the `zero` branch is usually one `simp` or `rfl`, and the `succ` branch must use `ih`.',
      hints: [
        'Strategy: `add_zero` holds by definition; `zero_add` adds on the left, so induct on `a`.',
        'Key tactic: `add_zero` uses `rfl`; `zero_add` uses `induction a with` with `rfl` for `zero` and `simp [Nat.add_succ, ih]` (a preview of `simp`, covered in Lesson 07) for `succ`.',
        'Full proof: `add_zero` takes `rfl`; `zero_add` takes `induction a with`, `  | zero => rfl`, `  | succ n ih => simp [Nat.add_succ, ih]`.',
      ],
      cta: 'Try it in the editor',
      starter:
        'theorem add_zero (a : Nat) : a + 0 = a := by\n  sorry\n\ntheorem zero_add (a : Nat) : 0 + a = a := by\n  sorry\n',
    },
  },
];
