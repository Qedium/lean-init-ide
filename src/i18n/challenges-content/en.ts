/** 挑战与证明爬塔文案（en），按需懒加载。 */
export const challengesEnContent = {
  challenges: {
    'even-plus-even': {
      title: 'Is even + even always even?',
      summary:
        'Use the definition of “divisible by 2” to prove that two even numbers add up to an even number.',
      body: 'An even number can be written as 2 × some integer: 2, 4, 6… are all even. Add two of them—4 + 6 = 10—and the result is still even. That is not a coincidence; it holds for every pair of even numbers. Your job is to make Lean derive that rule from the definition.',
      hint: 'Unpack both “there exists some k” assumptions to get a = 2x and b = 2y; the new k is x + y. The three cards finish it with grind, pure rw, or a proof term.',
      starter:
        '-- Even n means "n is even": there is a natural number k with n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n-- Goal: prove that the sum of two even numbers is still even\n-- ha : Even a reads "a is even"; hb : Even b is the same for b\ntheorem even_plus_even (a b : Nat) (ha : Even a) (hb : Even b) :\n    Even (a + b) := by\n  -- Goal: ⊢ Even (a + b)\n  -- Step 1: use rcases on ha to write a as 2 * x\n  -- Step 2: use rcases on hb to write b as 2 * y\n  -- Step 3: use exact to say the new k is x + y\n  sorry\n',
      solution:
        '-- Even n means "n is even": there is a natural number k with n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\ntheorem even_plus_even (a b : Nat) (ha : Even a) (hb : Even b) :\n    Even (a + b) := by\n  -- Unpack ha: replace a with 2 * x\n  rcases ha with ⟨x, rfl⟩\n  -- Unpack hb: replace b with 2 * y\n  rcases hb with ⟨y, rfl⟩\n  -- The goal is now Even (2 * x + 2 * y), so the new k is x + y\n  -- grind finishes the equality 2 * x + 2 * y = 2 * (x + y)\n  exact ⟨x + y, by grind⟩\n',
      tactics: [
        {
          label: '⚡ Automation: grind closure',
          insert:
            'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\ntheorem even_plus_even (a b : Nat) (ha : Even a) (hb : Even b) :\n    Even (a + b) := by\n  rcases ha with ⟨x, rfl⟩\n  rcases hb with ⟨y, rfl⟩\n  exact ⟨x + y, by grind⟩\n',
          description:
            'Unpack both evens, then hand the remaining multiplication equality to grind.',
        },
        {
          label: '🛠️ Handcrafted: rw only',
          insert:
            'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\ntheorem even_plus_even (a b : Nat) (ha : Even a) (hb : Even b) :\n    Even (a + b) := by\n  rcases ha with ⟨x, rfl⟩\n  rcases hb with ⟨y, rfl⟩\n  exact ⟨x + y, by rw [Nat.mul_add]⟩\n',
          description: 'No automation: a single distributivity rewrite tidies the equality.',
        },
        {
          label: 'λ Type Theorist: proof term',
          insert:
            'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\ntheorem even_plus_even (a b : Nat) (ha : Even a) (hb : Even b) :\n    Even (a + b) :=\n  Exists.elim ha fun x hx =>\n    Exists.elim hb fun y hy =>\n      ⟨x + y, by rw [hx, hy, Nat.mul_add]⟩\n',
          description: 'No by block: build the proof term directly with Exists.elim.',
        },
      ],
    },
    'add-comm': {
      title: 'Why is 3 + 4 the same as 4 + 3?',
      summary: 'Rewrite a + 2 into 2 + a with an already proven commutativity lemma.',
      body: 'Put 3 apples and 4 apples together and the total is 7 no matter which pile you count first. This “commutativity of addition” looks obvious, yet mathematics still proves it. Lean’s Init already ships the general proof; you just need to invoke it.',
      hint: '`Nat.add_comm a b` has exactly the type `a + b = b + a`. The cards show omega, rw, and a direct proof term.',
      starter:
        "-- Goal: prove a + 2 = 2 + a\n-- This is a special case of commutativity; Lean's Init already proves the general version\ntheorem add_two_swap (a : Nat) : a + 2 = 2 + a := by\n  -- rw means rewrite: apply an equation to the goal\n  -- Use Nat.add_comm here to turn a + 2 into 2 + a\n  sorry\n",
      solution:
        '-- Reference solution: call the already proven commutativity lemma once\ntheorem add_two_swap (a : Nat) : a + 2 = 2 + a := by\n  -- Nat.add_comm says a + b = b + a; after rewriting, both sides are identical\n  rw [Nat.add_comm]\n',
      tactics: [
        {
          label: '⚡ Automation: omega',
          insert: 'theorem add_two_swap (a : Nat) : a + 2 = 2 + a := by\n  omega\n',
          description: 'Do not name a lemma; let omega notice both sides are equal.',
        },
        {
          label: '🛠️ Handcrafted: rw [Nat.add_comm]',
          insert: 'theorem add_two_swap (a : Nat) : a + 2 = 2 + a := by\n  rw [Nat.add_comm]\n',
          description: 'Call commutativity explicitly to rewrite the left side into the right one.',
        },
        {
          label: 'λ Type Theorist: direct term',
          insert: 'theorem add_two_swap (a : Nat) : a + 2 = 2 + a :=\n  Nat.add_comm a 2\n',
          description: 'Use the Nat.add_comm instance itself as the proof, with no by block.',
        },
      ],
    },
    'not-even-and-odd': {
      title: 'Can a number be odd and even at once?',
      summary:
        'Define parity by remainders: one number cannot leave both remainder 0 and remainder 1 modulo 2.',
      body: 'An integer is either odd or even, never both. This “obvious” fact is a perfect exercise in proof by contradiction: assume both hold, then let Lean expose the contradiction.',
      hint: 'Use `intro` to bring the “both hold” assumption into scope, `rcases` it into n % 2 = 0 and n % 2 = 1, then substitute the first into the second to get 0 = 1.',
      starter:
        '-- Even n means "n leaves remainder 0 modulo 2"\ndef Even (n : Nat) : Prop := n % 2 = 0\n-- Odd n means "n leaves remainder 1 modulo 2"\ndef Odd (n : Nat) : Prop := n % 2 = 1\n\n-- ¬ P reads "P does not hold": assume P, then derive a contradiction\n-- Even n ∧ Odd n reads "n is both even and odd"\ntheorem not_even_and_odd (n : Nat) : ¬ (Even n ∧ Odd n) := by\n  -- Step 1: intro h, bringing the "both hold" assumption into scope\n  -- Step 2: rcases h into n % 2 = 0 and n % 2 = 1\n  -- Step 3: one number cannot leave both remainder 0 and remainder 1\n  sorry\n',
      solution:
        '-- Even n means "n leaves remainder 0 modulo 2"\ndef Even (n : Nat) : Prop := n % 2 = 0\n-- Odd n means "n leaves remainder 1 modulo 2"\ndef Odd (n : Nat) : Prop := n % 2 = 1\n\ntheorem not_even_and_odd (n : Nat) : ¬ (Even n ∧ Odd n) := by\n  -- Assume "n is both even and odd"\n  intro h\n  -- Split it into n % 2 = 0 and n % 2 = 1\n  rcases h with ⟨he, ho⟩\n  simp only [Even, Odd] at he ho\n  -- Substitute he into ho to get 0 = 1\n  rw [he] at ho\n  -- 0 cannot equal 1\n  exact Nat.succ_ne_zero 0 ho.symm\n',
      tactics: [
        {
          label: '🛠️ Handcrafted: rewrite & close',
          insert:
            'def Even (n : Nat) : Prop := n % 2 = 0\ndef Odd (n : Nat) : Prop := n % 2 = 1\n\ntheorem not_even_and_odd (n : Nat) : ¬ (Even n ∧ Odd n) := by\n  intro h\n  rcases h with ⟨he, ho⟩\n  simp only [Even, Odd] at he ho\n  rw [he] at ho\n  exact Nat.succ_ne_zero 0 ho.symm\n',
          description:
            'Substitute the remainder-0 equation into the remainder-1 equation, then use 0 ≠ 1.',
        },
        {
          label: '⚡ Automation: omega contradiction',
          insert:
            'def Even (n : Nat) : Prop := n % 2 = 0\ndef Odd (n : Nat) : Prop := n % 2 = 1\n\ntheorem not_even_and_odd (n : Nat) : ¬ (Even n ∧ Odd n) := by\n  intro h\n  rcases h with ⟨he, ho⟩\n  simp only [Even, Odd] at he ho\n  rw [he] at ho\n  omega\n',
          description:
            'Substitute to 0 = 1 exactly the same way, then let omega declare it impossible.',
        },
        {
          label: 'λ Type Theorist: one-line term',
          insert:
            'def Even (n : Nat) : Prop := n % 2 = 0\ndef Odd (n : Nat) : Prop := n % 2 = 1\n\ntheorem not_even_and_odd (n : Nat) : ¬ (Even n ∧ Odd n) :=\n  fun ⟨he, ho⟩ =>\n    Nat.succ_ne_zero 0\n      (Eq.trans (Eq.symm (show n % 2 = 0 from he)) (show n % 2 = 1 from ho)).symm\n',
          description: 'Consume the “both hold” evidence with a function; there is no by at all.',
        },
      ],
    },
    'double-induction': {
      title: 'Climbing two steps at a time: does n steps land on 2n?',
      summary:
        'Start at step 0 and climb two at a time; prove by induction that n steps land exactly on 2n.',
      body: 'Stand on step 0 and climb two steps at a time: one step lands on 2, three steps land on 6. For any number of steps n the position should be 2n. Rules about “one step after another” are exactly what induction is for.',
      hint: 'Induct on n. At n = 0 both sides are 0; at n + 1, unfold one step to get `double n + 2`, then replace `double n` with the induction hypothesis.',
      starter:
        '-- A custom "climb" process: 0 steps stay at 0, each extra step goes up 2\ndef double : Nat → Nat\n  | 0 => 0\n  | n + 1 => double n + 2\n\n-- Goal: after n steps the position is exactly 2 * n\ntheorem double_eq_two_mul (n : Nat) : double n = 2 * n := by\n  -- Induct on n:\n  --   base n = 0: double 0 = 0, and 2 * 0 also computes to 0, so rfl\n  --   step: assume double n = 2 * n, prove double (n + 1) = 2 * (n + 1)\n  sorry\n',
      solution:
        '-- A custom "climb" process: 0 steps stay at 0, each extra step goes up 2\ndef double : Nat → Nat\n  | 0 => 0\n  | n + 1 => double n + 2\n\ntheorem double_eq_two_mul (n : Nat) : double n = 2 * n := by\n  induction n with\n  | zero =>\n    -- Base case: both sides compute to 0 by definition\n    rfl\n  | succ n ih =>\n    -- Unfold one step: double (n + 1) = double n + 2\n    have h : double (n + 1) = double n + 2 := rfl\n    -- Use the induction hypothesis ih to replace double n with 2 * n\n    rw [h, ih]\n    -- omega finishes the remaining arithmetic\n    omega\n',
      tactics: [
        {
          label: '⚡ Automation: induction + omega',
          insert:
            'def double : Nat → Nat\n  | 0 => 0\n  | n + 1 => double n + 2\n\ntheorem double_eq_two_mul (n : Nat) : double n = 2 * n := by\n  induction n with\n  | zero => rfl\n  | succ n ih =>\n    have h : double (n + 1) = double n + 2 := rfl\n    rw [h, ih]\n    omega\n',
          description:
            'Standard induction: rfl at the base, unfold one step and let omega finish the successor case.',
        },
        {
          label: '🛠️ Handcrafted: rw only',
          insert:
            'def double : Nat → Nat\n  | 0 => 0\n  | n + 1 => double n + 2\n\ntheorem double_eq_two_mul (n : Nat) : double n = 2 * n := by\n  induction n with\n  | zero => rfl\n  | succ n ih =>\n    have h : double (n + 1) = double n + 2 := rfl\n    rw [h, ih, Nat.mul_succ]\n',
          description: 'No automation: use distributivity to tidy 2 * (n + 1).',
        },
        {
          label: 'λ Type Theorist: Nat.rec term',
          insert:
            'def double : Nat → Nat\n  | 0 => 0\n  | n + 1 => double n + 2\n\ntheorem double_eq_two_mul (n : Nat) : double n = 2 * n :=\n  @Nat.rec (fun n => double n = 2 * n)\n    rfl\n    (fun n ih => by\n      rw [show double (n + 1) = double n + 2 from rfl, ih, Nat.mul_succ])\n    n\n',
          description:
            'Write the proof term with the natural-number recursor instead of induction.',
        },
      ],
    },
    'nat-sub-trap': {
      title: 'Does natural subtraction satisfy (a - b) + b = a?',
      summary:
        'Subtract then add: it looks like you always return to the start. But natural numbers have no negatives. Pick a stance and settle it with a proof or a counterexample.',
      body: 'With integers, subtracting then adding always returns to the start; but natural numbers start at 0, so the rule may not carry over unchanged. Which way does your intuition lean? The prompt does not reveal the answer—choose “true” and try to prove it, or choose “false” and hunt for a counterexample.',
      hint: 'If you judge it false: make b larger than a and watch what a - b becomes. In the counterexample branch you only edit two `abbrev` numbers; the cards above can fill them for you.',
      starter:
        '-- Pick a stance above first:\n--   ⚖️ I judge it TRUE → load the "try to prove it" template\n--   🔨 I judge it FALSE → load the "build a counterexample" template',
      solution:
        '-- Counterexample: a = 0, b = 1\n-- Since b > a, a - b truncates to 0, so (a - b) + b = b ≠ a\nabbrev counter_a : Nat := 0\nabbrev counter_b : Nat := 1\n\n-- The judge checks your counterexample automatically (do not edit below):\ntheorem verdict_false : (counter_a - counter_b) + counter_b ≠ counter_a := by\n  decide\n',
      tactics: [
        {
          label: '🃏 Counterexample: a=0, b=1',
          insert:
            '-- Counterexample: a = 0, b = 1\n-- Since b > a, a - b truncates to 0, so (a - b) + b = b ≠ a\nabbrev counter_a : Nat := 0\nabbrev counter_b : Nat := 1\n\n-- The judge checks your counterexample automatically (do not edit below):\ntheorem verdict_false : (counter_a - counter_b) + counter_b ≠ counter_a := by\n  decide\n',
          description: '0 - 1 truncates to 0, so the left side is 1 while the right side is 0.',
        },
        {
          label: '🃏 Counterexample: a=1, b=2',
          insert:
            '-- Counterexample: a = 1, b = 2\n-- Since b > a, a - b truncates to 0, so (a - b) + b = b ≠ a\nabbrev counter_a : Nat := 1\nabbrev counter_b : Nat := 2\n\n-- The judge checks your counterexample automatically (do not edit below):\ntheorem verdict_false : (counter_a - counter_b) + counter_b ≠ counter_a := by\n  decide\n',
          description:
            'Try a larger pair; b > a still triggers truncation, so the counterexample holds.',
        },
        {
          label: '🃏 Counterexample: a=7, b=9',
          insert:
            '-- Counterexample: a = 7, b = 9\n-- Since b > a, a - b truncates to 0, so (a - b) + b = b ≠ a\nabbrev counter_a : Nat := 7\nabbrev counter_b : Nat := 9\n\n-- The judge checks your counterexample automatically (do not edit below):\ntheorem verdict_false : (counter_a - counter_b) + counter_b ≠ counter_a := by\n  decide\n',
          description: 'Scale the numbers up to check the counterexample is not a fluke.',
        },
      ],
      verdictBranches: {
        trueStarter:
          '-- Natural subtraction truncates at 0 when there is "not enough to subtract"\n-- You judge it TRUE: try to prove it for all natural numbers\ntheorem verdict_true (a b : Nat) : (a - b) + b = a := by\n  sorry\n',
        falseStarter:
          '-- Fill in two natural numbers that you think break (a - b) + b = a:\nabbrev counter_a : Nat := 5\nabbrev counter_b : Nat := 3\n\n-- The judge checks your counterexample automatically (do not edit below):\ntheorem verdict_false : (counter_a - counter_b) + counter_b ≠ counter_a := by\n  decide\n',
      },
    },
    'even-sum-split': {
      title: 'If a + b is even, must both a and b be even?',
      summary:
        'If a sum is even, must every addend be even? Do not jump to a conclusion: pick a stance, then settle it with a proof or a counterexample.',
      body: '4 + 6 = 10 is even, and both addends are even; that makes “even sum ⇒ even addends” feel obvious. But a rule suggested by intuition need not cover every combination. The prompt does not spoil the truth value—judge it true and try to prove it, or judge it false and find two numbers that break it.',
      hint: 'If you judge it false: what do two odd numbers add up to? In the counterexample branch you only edit two `abbrev` numbers, and `decide` verifies them automatically.',
      starter:
        '-- Pick a stance above first:\n--   ⚖️ I judge it TRUE → load the "try to prove it" template\n--   🔨 I judge it FALSE → load the "build a counterexample" template',
      solution:
        '-- Counterexample: a = 1, b = 1\n-- Two odd numbers add up to an even number, but neither addend is even\ndef isEven (n : Nat) : Bool := n % 2 == 0\n\nabbrev counter_a : Nat := 1\nabbrev counter_b : Nat := 1\n\n-- The judge checks your counterexample automatically (do not edit below):\ntheorem verdict_false :\n    isEven (counter_a + counter_b) = true ∧\n      (isEven counter_a = false ∨ isEven counter_b = false) := by\n  decide\n',
      tactics: [
        {
          label: '🃏 Counterexample: a=1, b=1',
          insert:
            '-- Counterexample: a = 1, b = 1\n-- Two odd numbers add up to an even number, but neither addend is even\ndef isEven (n : Nat) : Bool := n % 2 == 0\n\nabbrev counter_a : Nat := 1\nabbrev counter_b : Nat := 1\n\n-- The judge checks your counterexample automatically (do not edit below):\ntheorem verdict_false :\n    isEven (counter_a + counter_b) = true ∧\n      (isEven counter_a = false ∨ isEven counter_b = false) := by\n  decide\n',
          description: '1 + 1 = 2 is even, yet both addends are odd.',
        },
        {
          label: '🃏 Counterexample: a=3, b=3',
          insert:
            '-- Counterexample: a = 3, b = 3\n-- Two odd numbers add up to an even number, but neither addend is even\ndef isEven (n : Nat) : Bool := n % 2 == 0\n\nabbrev counter_a : Nat := 3\nabbrev counter_b : Nat := 3\n\n-- The judge checks your counterexample automatically (do not edit below):\ntheorem verdict_false :\n    isEven (counter_a + counter_b) = true ∧\n      (isEven counter_a = false ∨ isEven counter_b = false) := by\n  decide\n',
          description: 'Another pair of odd numbers still sums to an even number.',
        },
        {
          label: '🃏 Counterexample: a=5, b=7',
          insert:
            '-- Counterexample: a = 5, b = 7\n-- Two odd numbers add up to an even number, but neither addend is even\ndef isEven (n : Nat) : Bool := n % 2 == 0\n\nabbrev counter_a : Nat := 5\nabbrev counter_b : Nat := 7\n\n-- The judge checks your counterexample automatically (do not edit below):\ntheorem verdict_false :\n    isEven (counter_a + counter_b) = true ∧\n      (isEven counter_a = false ∨ isEven counter_b = false) := by\n  decide\n',
          description: 'Scale the numbers up to check the counterexample is not a fluke.',
        },
      ],
      verdictBranches: {
        trueStarter:
          '-- isEven n decides whether n is even by computation\ndef isEven (n : Nat) : Bool := n % 2 == 0\n\n-- You judge it TRUE: does an even sum force both addends to be even?\ntheorem verdict_true (a b : Nat) :\n    isEven (a + b) = true → isEven a = true ∧ isEven b = true := by\n  sorry\n',
        falseStarter:
          '-- isEven n decides whether n is even by computation\ndef isEven (n : Nat) : Bool := n % 2 == 0\n\n-- Fill in two addends that make the sum even while at least one is not even:\nabbrev counter_a : Nat := 2\nabbrev counter_b : Nat := 2\n\n-- The judge checks your counterexample automatically (do not edit below):\ntheorem verdict_false :\n    isEven (counter_a + counter_b) = true ∧\n      (isEven counter_a = false ∨ isEven counter_b = false) := by\n  decide\n',
      },
    },
    'double-negation': {
      title: 'Does negating twice restore the original statement?',
      summary:
        'Does “not not true” mean true, or something weaker? Pick a stance and let Lean decide.',
      body: 'In everyday speech, “I don’t disagree” is weaker than “I agree”—tone and context water down the double negative. Logic, however, only cares about truth and falsity. The prompt does not say whether this is true: judge it true and try a one-line proof, or judge it false and hunt for a proposition that breaks it.',
      hint: 'If you judge it true: treat “P does not hold” as a new assumption; it immediately clashes with the known P. The three cards show a step-by-step proof, a term, and an automatic proof.',
      starter:
        '-- Pick a stance above first:\n--   ⚖️ I judge it TRUE → load the "try to prove it" template\n--   🔨 I judge it FALSE → load the "build a counterexample" template',
      solution:
        '-- Judged true: when P holds, “P does not hold” clashes directly with h\n-- Bring in "P does not hold"; it is a function from P to a contradiction\ntheorem verdict_true (P : Prop) (h : P) : ¬¬P := by\n  intro hn\n  exact hn h\n',
      tactics: [
        {
          label: '🛠️ Handcrafted: intro + exact',
          insert:
            '-- Judged true: when P holds, "P does not hold" clashes directly with h\ntheorem verdict_true (P : Prop) (h : P) : ¬¬P := by\n  intro hn\n  exact hn h\n',
          description: 'Bring in “P does not hold”, then hand it the known P.',
        },
        {
          label: 'λ Type Theorist: one-line function',
          insert: 'theorem verdict_true (P : Prop) (h : P) : ¬¬P :=\n  fun hn => hn h\n',
          description: 'The whole proof is a function that hands h to the negated assumption.',
        },
        {
          label: '⚡ Automation: grind',
          insert: 'theorem verdict_true (P : Prop) (h : P) : ¬¬P := by\n  grind\n',
          description: 'Skip the steps and let grind discover the contradiction.',
        },
      ],
      verdictBranches: {
        trueStarter:
          '-- You judge it TRUE: if P holds, saying "P does not hold" is itself impossible\ntheorem verdict_true (P : Prop) (h : P) : ¬¬P := by\n  sorry\n',
        falseStarter:
          '-- You judge it FALSE: find a proposition P where double negation holds but P fails\n-- If you cannot find one, switch back to "⚖️ I judge it TRUE"\ntheorem verdict_false : ∃ P : Prop, ¬¬P ∧ ¬P := by\n  sorry\n',
      },
    },
    'clamp-contract': {
      title: 'Find the contract hole in the interval clamp',
      summary:
        'clamp claims the result always lies in [lo, hi], but it lacks the premise lo ≤ hi and its branches are reversed.',
      body: 'An interval clamp keeps x inside [lo, hi]: lift it to lo when too small, press it to hi when too large. The skeleton neither assumes lo ≤ hi nor returns the right branch values. You may fix the implementation or add the missing premise, as long as the core conclusion stays intact.',
      hint: 'Add `h : lo ≤ hi` first, otherwise the claim is false when lo = 5 and hi = 1; then check that the two if branches return lo and hi respectively. The cards load a complete fixed file.',
      starter:
        '-- Interval clamp: keep x inside [lo, hi]\n-- Hole: it never assumes lo ≤ hi, and the two branches return reversed values\ndef clamp (lo hi x : Nat) : Nat :=\n  if x < lo then hi else if hi < x then lo else x\n\n-- Goal: the clamped value always lies inside the interval\ntheorem clamp_in_range (lo hi x : Nat) :\n    lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi := by\n  sorry\n',
      solution:
        '-- Fix the branches: return lo when too small, hi when too large\ndef clamp (lo hi x : Nat) : Nat :=\n  if x < lo then lo else if hi < x then hi else x\n\n-- Add the missing premise h : lo ≤ hi while keeping the core conclusion unchanged\ntheorem clamp_in_range (lo hi x : Nat) (h : lo ≤ hi) :\n    lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi := by\n  by_cases h1 : x < lo\n  · simp only [clamp, ite_eq_left h1]\n    exact ⟨Nat.le_refl lo, h⟩\n  · by_cases h2 : hi < x\n    · simp only [clamp, ite_eq_right h1, ite_eq_left h2]\n      exact ⟨h, Nat.le_refl hi⟩\n    · simp only [clamp, ite_eq_right h1, ite_eq_right h2]\n      constructor <;> omega\n',
      tactics: [
        {
          label: '🔧 Fix branches + add premise',
          insert:
            'def clamp (lo hi x : Nat) : Nat :=\n  if x < lo then lo else if hi < x then hi else x\n\ntheorem clamp_in_range (lo hi x : Nat) (h : lo ≤ hi) :\n    lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi := by\n  by_cases h1 : x < lo\n  · simp only [clamp, ite_eq_left h1]\n    exact ⟨Nat.le_refl lo, h⟩\n  · by_cases h2 : hi < x\n    · simp only [clamp, ite_eq_right h1, ite_eq_left h2]\n      exact ⟨h, Nat.le_refl hi⟩\n    · simp only [clamp, ite_eq_right h1, ite_eq_right h2]\n      constructor <;> omega\n',
          description: 'Swap the two if branches back to lo / hi and add the lo ≤ hi premise.',
        },
        {
          label: '🩹 Handcrafted: split branches',
          insert:
            'def clamp (lo hi x : Nat) : Nat :=\n  if x < lo then lo else if hi < x then hi else x\n\ntheorem clamp_in_range (lo hi x : Nat) (h : lo ≤ hi) :\n    lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi := by\n  unfold clamp\n  split\n  · exact ⟨Nat.le_refl lo, h⟩\n  · split\n    · exact ⟨h, Nat.le_refl hi⟩\n    · omega\n',
          description: 'Unfold clamp and let split produce the three cases, then handle each.',
        },
        {
          label: '⚡ Automation: simp + omega',
          insert:
            'def clamp (lo hi x : Nat) : Nat :=\n  if x < lo then lo else if hi < x then hi else x\n\ntheorem clamp_in_range (lo hi x : Nat) (h : lo ≤ hi) :\n    lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi := by\n  unfold clamp\n  by_cases h1 : x < lo\n  · simp [h1, h]\n  · by_cases h2 : hi < x\n    · simp [h1, h2, h]\n    · simp [h1, h2]\n      omega\n',
          description:
            'Use simp with the branch hypotheses to unfold the goal, then finish with omega.',
        },
      ],
    },
    'budget-withdraw': {
      title: 'Fix the balance-conservation hole in account withdrawal',
      summary:
        'withdraw claims withdrawing and adding back restores the balance, yet it adds instead of subtracting and omits amount ≤ balance.',
      body: 'A wallet withdrawal function should return balance - amount when funds are sufficient, but a bug turned minus into plus (free money!). Worse, the theorem omits the premise amount ≤ balance, so natural-number truncation breaks conservation when overdrawing. Patch the formula and add the missing premise while keeping the core conservation equation intact.',
      hint: 'Change `balance + amount` back to `balance - amount` in `withdraw`, and add `(h : amount ≤ balance)` to the theorem; unfold `withdraw` and close with `ite_eq_left h` plus `Nat.sub_add_cancel h` (or `omega`).',
      starter:
        '-- Wallet withdrawal: when funds cover amount it should subtract, not add\n-- Holes: 1) the if branch adds instead of subtracting  2) the theorem omits (h : amount ≤ balance)\ndef withdraw (balance amount : Nat) : Nat :=\n  if amount ≤ balance then balance + amount else balance\n\n-- Goal: withdrawing amount and adding it back equals the original balance\ntheorem withdraw_conserves (balance amount : Nat) :\n    withdraw balance amount + amount = balance := by\n  sorry\n',
      solution:
        '-- Fix the formula: return balance - amount when funds suffice\ndef withdraw (balance amount : Nat) : Nat :=\n  if amount ≤ balance then balance - amount else balance\n\n-- Add the missing premise (h : amount ≤ balance) while keeping the core equation unchanged\ntheorem withdraw_conserves (balance amount : Nat) (h : amount ≤ balance) :\n    withdraw balance amount + amount = balance := by\n  unfold withdraw\n  rw [ite_eq_left h]\n  omega\n',
      tactics: [
        {
          label: '⚡ Automation: unfold + omega',
          insert:
            'def withdraw (balance amount : Nat) : Nat :=\n  if amount ≤ balance then balance - amount else balance\n\ntheorem withdraw_conserves (balance amount : Nat) (h : amount ≤ balance) :\n    withdraw balance amount + amount = balance := by\n  unfold withdraw\n  rw [ite_eq_left h]\n  omega\n',
          description:
            'Fix the subtraction and premise, unfold withdraw with h, and let omega close it.',
        },
        {
          label: '🛠️ Handcrafted: split branches',
          insert:
            'def withdraw (balance amount : Nat) : Nat :=\n  if amount ≤ balance then balance - amount else balance\n\ntheorem withdraw_conserves (balance amount : Nat) (h : amount ≤ balance) :\n    withdraw balance amount + amount = balance := by\n  unfold withdraw\n  split\n  · exact Nat.sub_add_cancel h\n  · contradiction\n',
          description:
            'No automation: split the if branch, then finish with Nat.sub_add_cancel and contradiction.',
        },
        {
          label: 'λ Type Theorist: one-line term',
          insert:
            'def withdraw (balance amount : Nat) : Nat :=\n  if amount ≤ balance then balance - amount else balance\n\ntheorem withdraw_conserves (balance amount : Nat) (h : amount ≤ balance) :\n    withdraw balance amount + amount = balance :=\n  Eq.trans (congrArg (· + amount) (show withdraw balance amount = balance - amount from ite_eq_left h))\n    (Nat.sub_add_cancel h)\n',
          description:
            'No by block: compose ite_eq_left, congrArg and Nat.sub_add_cancel directly as a proof term.',
        },
      ],
    },
    'collatz-bounty': {
      title: 'The Collatz 3n + 1 bounty',
      summary:
        'The bronze and silver tiers are provable today; the legendary full conjecture remains open.',
      body: 'The Collatz rule is simple: halve evens, map odds to 3n + 1. The conjecture says every positive natural number eventually reaches 1. Bronze checks one concrete example, silver proves a whole family of even numbers halves, and the legend is the full conjecture. Finish bronze or silver to light up this challenge.',
      hint: 'Bronze uses decide to compute two steps; silver unfolds collatzStep and uses omega to show 2 * (n + 1) divided by 2 is n + 1. Leave the legend as the open bounty.',
      starter:
        '-- Collatz step: halve evens, map odds to 3n + 1\ndef collatzStep (n : Nat) : Nat :=\n  if n % 2 = 0 then n / 2 else 3 * n + 1\n\n-- Starting from n, does k steps reach 1?\ndef collatzReach (n : Nat) : Nat → Prop\n  | 0 => n = 1\n  | k + 1 => collatzReach (collatzStep n) k\n\n-- 🥉 Bronze: within two steps, 6 becomes 10\ntheorem tier_bronze : collatzStep (collatzStep 6) = 10 := by\n  sorry\n\n-- 🥈 Silver: every even number 2 * (n + 1) halves to n + 1 in one step\ntheorem tier_silver (n : Nat) : collatzStep (2 * (n + 1)) = n + 1 := by\n  sorry\n\n-- 👑 Legend: every positive natural number eventually reaches 1 (Collatz, still open)\ntheorem tier_legend : ∀ n : Nat, n ≠ 0 → ∃ k : Nat, collatzReach n k := by\n  sorry\n',
      solution:
        '-- Collatz step: halve evens, map odds to 3n + 1\ndef collatzStep (n : Nat) : Nat :=\n  if n % 2 = 0 then n / 2 else 3 * n + 1\n\n-- Starting from n, does k steps reach 1?\ndef collatzReach (n : Nat) : Nat → Prop\n  | 0 => n = 1\n  | k + 1 => collatzReach (collatzStep n) k\n\n-- 🥉 Bronze: 6 → 3 → 10, let the compiler compute each step\ntheorem tier_bronze : collatzStep (collatzStep 6) = 10 := by\n  decide\n\n-- 🥈 Silver: 2 * (n + 1) is even, so halving returns n + 1\ntheorem tier_silver (n : Nat) : collatzStep (2 * (n + 1)) = n + 1 := by\n  unfold collatzStep\n  have hmod : (2 * (n + 1)) % 2 = 0 := by omega\n  rw [ite_eq_left hmod]\n  omega\n\n-- 👑 The legend is the full conjecture, kept as an open bounty and not attempted here\n',
      tactics: [
        {
          label: '🏅 Claim Bronze + Silver',
          insert:
            '-- Collatz step: halve evens, map odds to 3n + 1\ndef collatzStep (n : Nat) : Nat :=\n  if n % 2 = 0 then n / 2 else 3 * n + 1\n\n-- Starting from n, does k steps reach 1?\ndef collatzReach (n : Nat) : Nat → Prop\n  | 0 => n = 1\n  | k + 1 => collatzReach (collatzStep n) k\n\ntheorem tier_bronze : collatzStep (collatzStep 6) = 10 := by\n  decide\n\ntheorem tier_silver (n : Nat) : collatzStep (2 * (n + 1)) = n + 1 := by\n  unfold collatzStep\n  have hmod : (2 * (n + 1)) % 2 = 0 := by omega\n  rw [ite_eq_left hmod]\n  omega\n',
          description:
            'decide takes bronze, and omega finishes silver after one unfold—both badges at once.',
        },
        {
          label: '🥉 Claim Bronze only',
          insert:
            '-- Collatz step: halve evens, map odds to 3n + 1\ndef collatzStep (n : Nat) : Nat :=\n  if n % 2 = 0 then n / 2 else 3 * n + 1\n\n-- Starting from n, does k steps reach 1?\ndef collatzReach (n : Nat) : Nat → Prop\n  | 0 => n = 1\n  | k + 1 => collatzReach (collatzStep n) k\n\ntheorem tier_bronze : collatzStep (collatzStep 6) = 10 := by\n  decide\n',
          description: 'Verify only the concrete example 6 → 3 → 10 and leave silver for later.',
        },
        {
          label: '🥈 Claim Silver only',
          insert:
            '-- Collatz step: halve evens, map odds to 3n + 1\ndef collatzStep (n : Nat) : Nat :=\n  if n % 2 = 0 then n / 2 else 3 * n + 1\n\n-- Starting from n, does k steps reach 1?\ndef collatzReach (n : Nat) : Nat → Prop\n  | 0 => n = 1\n  | k + 1 => collatzReach (collatzStep n) k\n\ntheorem tier_silver (n : Nat) : collatzStep (2 * (n + 1)) = n + 1 := by\n  unfold collatzStep\n  have hmod : (2 * (n + 1)) % 2 = 0 := by omega\n  rw [ite_eq_left hmod]\n  omega\n',
          description: 'Skip bronze and prove that every even 2 * (n + 1) halves in one step.',
        },
      ],
    },
    'goldbach-bounty': {
      title: 'The Goldbach bounty',
      summary:
        'Bronze verifies 4 = 2 + 2 and 10 = 3 + 7; silver handles an infinite family of even numbers; the legend is the full conjecture.',
      body: 'Goldbach’s conjecture says every even number at least 4 is a sum of two primes. 4 = 2 + 2 and 10 = 3 + 7 are small examples; silver proves every even number splits into two even numbers, the basic skeleton of any proof. The legend states the full conjecture, still open.',
      hint: 'Bronze uses decide to trial-divide 2, 3 and 7; silver splits 2 * (n + 1) into 2 and 2 * n, both obviously even.',
      starter:
        '-- Even n means "n is even": there is a natural number k with n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n-- Trial-division primality: does n have a factor between 2 and n-1?\ndef hasProperDivisor (n : Nat) : Nat → Bool\n  | 0 => false\n  | 1 => false\n  | d + 2 => if n % (d + 2) = 0 then true else hasProperDivisor n (d + 1)\n\ndef isPrime (n : Nat) : Bool :=\n  decide (2 ≤ n) && !hasProperDivisor n (n - 1)\n\n-- 🥉 Bronze: 4 = 2 + 2 and 10 = 3 + 7, with all primes verified\ntheorem tier_bronze :\n    isPrime 2 = true ∧ isPrime 3 = true ∧ isPrime 7 = true ∧\n      4 = 2 + 2 ∧ 10 = 3 + 7 := by\n  sorry\n\n-- 🥈 Silver: every even 2 * (n + 1) splits into a sum of two even numbers\ntheorem tier_silver (n : Nat) :\n    ∃ a b : Nat, 2 * (n + 1) = a + b ∧ Even a ∧ Even b := by\n  sorry\n\n-- 👑 Legend: every even number at least 4 is a sum of two primes (Goldbach)\ntheorem tier_legend :\n    ∀ n : Nat, 4 ≤ n → Even n →\n      ∃ p q : Nat, isPrime p = true ∧ isPrime q = true ∧ n = p + q := by\n  sorry\n',
      solution:
        '-- Even n means "n is even": there is a natural number k with n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n-- Trial-division primality: does n have a factor between 2 and n-1?\ndef hasProperDivisor (n : Nat) : Nat → Bool\n  | 0 => false\n  | 1 => false\n  | d + 2 => if n % (d + 2) = 0 then true else hasProperDivisor n (d + 1)\n\ndef isPrime (n : Nat) : Bool :=\n  decide (2 ≤ n) && !hasProperDivisor n (n - 1)\n\n-- 🥉 Bronze: let the compiler verify the primes and both decompositions\ntheorem tier_bronze :\n    isPrime 2 = true ∧ isPrime 3 = true ∧ isPrime 7 = true ∧\n      4 = 2 + 2 ∧ 10 = 3 + 7 := by\n  decide\n\n-- 🥈 Silver: 2 * (n + 1) = 2 + 2 * n, and both addends are even\ntheorem tier_silver (n : Nat) :\n    ∃ a b : Nat, 2 * (n + 1) = a + b ∧ Even a ∧ Even b := by\n  refine ⟨2, 2 * n, by omega, ⟨1, rfl⟩, ⟨n, rfl⟩⟩\n\n-- 👑 The legend is the full conjecture, kept as an open bounty and not attempted here\n',
      tactics: [
        {
          label: '🏅 Claim Bronze + Silver',
          insert:
            '-- Even n means "n is even": there is a natural number k with n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n-- Trial-division primality: does n have a factor between 2 and n-1?\ndef hasProperDivisor (n : Nat) : Nat → Bool\n  | 0 => false\n  | 1 => false\n  | d + 2 => if n % (d + 2) = 0 then true else hasProperDivisor n (d + 1)\n\ndef isPrime (n : Nat) : Bool :=\n  decide (2 ≤ n) && !hasProperDivisor n (n - 1)\n\ntheorem tier_bronze :\n    isPrime 2 = true ∧ isPrime 3 = true ∧ isPrime 7 = true ∧\n      4 = 2 + 2 ∧ 10 = 3 + 7 := by\n  decide\n\ntheorem tier_silver (n : Nat) :\n    ∃ a b : Nat, 2 * (n + 1) = a + b ∧ Even a ∧ Even b := by\n  refine ⟨2, 2 * n, by omega, ⟨1, rfl⟩, ⟨n, rfl⟩⟩\n',
          description:
            'decide trial-divides for bronze, and silver splits into 2 and 2 * n—both at once.',
        },
        {
          label: '🥉 Claim Bronze only',
          insert:
            '-- Even n means "n is even": there is a natural number k with n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n-- Trial-division primality: does n have a factor between 2 and n-1?\ndef hasProperDivisor (n : Nat) : Nat → Bool\n  | 0 => false\n  | 1 => false\n  | d + 2 => if n % (d + 2) = 0 then true else hasProperDivisor n (d + 1)\n\ndef isPrime (n : Nat) : Bool :=\n  decide (2 ≤ n) && !hasProperDivisor n (n - 1)\n\ntheorem tier_bronze :\n    isPrime 2 = true ∧ isPrime 3 = true ∧ isPrime 7 = true ∧\n      4 = 2 + 2 ∧ 10 = 3 + 7 := by\n  decide\n',
          description: 'Verify only the primality behind 4 = 2 + 2 and 10 = 3 + 7.',
        },
        {
          label: '🥈 Claim Silver only',
          insert:
            '-- Even n means "n is even": there is a natural number k with n = 2 * k\ndef Even (n : Nat) : Prop := ∃ k, n = 2 * k\n\n-- Trial-division primality: does n have a factor between 2 and n-1?\ndef hasProperDivisor (n : Nat) : Nat → Bool\n  | 0 => false\n  | 1 => false\n  | d + 2 => if n % (d + 2) = 0 then true else hasProperDivisor n (d + 1)\n\ndef isPrime (n : Nat) : Bool :=\n  decide (2 ≤ n) && !hasProperDivisor n (n - 1)\n\ntheorem tier_silver (n : Nat) :\n    ∃ a b : Nat, 2 * (n + 1) = a + b ∧ Even a ∧ Even b := by\n  refine ⟨2, 2 * n, by omega, ⟨1, rfl⟩, ⟨n, rfl⟩⟩\n',
          description:
            'Skip bronze and prove directly that every even number splits into two evens.',
        },
      ],
    },
  },
  towerFloors: {
    f1: {
      monsterName: 'Mirror Slime',
      title: '1F · Instant Mirror: rfl',
      premise:
        'Warmup floor! Both sides (2 + 2 and 4) are already equal—play rfl for an instant KO.',
      initialGoals: ['Main Goal'],
      hints: [
        'The goal is 2 + 2 = 4—check whether both sides already coincide.',
        'No premise to unpack—pick a card that closes the goal directly.',
        'Play rfl for an instant KO on the slime.',
      ],
      deck: [
        {
          label: 'Both sides match: close goal',
          hint: 'Reflexivity: closes when both sides simplify to the same term.',
        },
        {
          label: 'Unpack an implication premise',
          hint: 'Only applies when the goal is an implication (→).',
        },
      ],
      unlocks: 'rfl · Reflexive Strike',
    },
    f2: {
      monsterName: 'Shadow Goblin',
      title: '2F · Weapon Rewrite: rw [h]',
      premise:
        'The goblin hides behind x and y! Use hx : x = 3 and hy : y = 2 to rewrite both—Lean closes 3 + 2 = 5 automatically on the final rewrite.',
      initialGoals: ['Main Goal'],
      hints: [
        'Unknowns x and y remain—replace them with constants first.',
        'hx rewrites x to 3 and hy rewrites y to 2, in either order.',
        'Play rw [hx] then rw [hy].',
      ],
      deck: [
        {
          label: 'Replace x with 3',
          hint: 'Rewrites x using hx : x = 3.',
        },
        {
          label: 'Replace y with 2',
          hint: 'Rewrites y using hy : y = 2.',
        },
        {
          label: 'Try closing directly',
          hint: 'Fails while unrewritten variables remain.',
        },
      ],
      unlocks: 'rw [h] · Equality Rewrite',
    },
    f3: {
      monsterName: 'Reverse Golem',
      title: '3F · Reverse Shield: rw [← h]',
      premise:
        'Goal is a = c, but you hold b = a and b = c. Since b is absent from the goal, forward rw misses—flip a rule with ← first!',
      initialGoals: ['Main Goal'],
      hints: [
        'The goal a = c contains no b, so forward rw has no target.',
        'Use ← to turn a into b first, then rewrite b into c.',
        'Play rw [← h1], then rw [h2].',
      ],
      deck: [
        {
          label: 'Reverse: rewrite a back to b',
          hint: 'Arrow ← flips b = a to replace a with b.',
        },
        {
          label: 'Forward: replace b with c',
          hint: 'Rewrites b into c using h2 : b = c.',
        },
        {
          label: 'Reverse: rewrite c back to b',
          hint: 'Arrow ← flips b = c to replace c with b.',
        },
        {
          label: 'Forward: replace b with a',
          hint: 'Watch out: b is not in a = c yet!',
        },
      ],
      unlocks: 'rw [← h] · Reverse Rewrite',
    },
    f4: {
      monsterName: 'Contract Sentinel',
      title: '4F · Logic Chain: intro + apply',
      premise:
        'Facing an implication P → R! Move P into your pack with intro hp, then chain backwards with apply until exact hp finishes it.',
      initialGoals: ['Main Goal'],
      hints: [
        'The goal is P → R—bring P into your pack with intro first.',
        'Backchain hqr from R to Q, then hpq from Q to P.',
        'intro hp → apply hqr → apply hpq → exact hp.',
      ],
      deck: [
        {
          label: 'Assume P as hp',
          hint: 'Turns P → R into goal R with hp : P.',
        },
        {
          label: 'Backchain hqr: R ← Q',
          hint: 'Matches conclusion R and reduces goal to Q.',
        },
        {
          label: 'Backchain hpq: Q ← P',
          hint: 'Matches conclusion Q and reduces goal to P.',
        },
        {
          label: 'Present hp from pack',
          hint: 'Closes goal P when hp : P is in context.',
        },
      ],
      unlocks: 'intro / apply · Logic Chain',
    },
    f5: {
      monsterName: 'Twin-Shield Hydra',
      title: '5F · Split Twin Shields: constructor',
      premise:
        'The Hydra holds a ∧ twin shield (Q ∧ P)! Split it into two subgoals with constructor, then defeat Q first and P second.',
      initialGoals: ['Twin Shield'],
      hints: [
        'Q ∧ P is a twin shield—conjunction needs both halves proved.',
        'Split it with constructor: left shield Q first, right shield P second.',
        'constructor → exact hq → exact hp.',
      ],
      deck: [
        {
          label: 'Split Q ∧ P into 2 shields',
          hint: 'Splits ∧ goal into left (Q) then right (P).',
        },
        {
          label: 'Strike goal Q with hq',
          hint: 'Closes the active goal when it is Q.',
        },
        {
          label: 'Strike goal P with hp',
          hint: 'Closes the active goal when it is P.',
        },
      ],
      unlocks: 'constructor · Dual Split',
    },
    f6: {
      monsterName: 'Wallet Exploit King',
      title: '6F · Boss Finisher: unfold + omega',
      premise:
        'Final Boss! safeWithdraw wraps subtraction behind a helper. Peel it open with unfold safeWithdraw, then detonate omega!',
      initialGoals: ['Balance Invariant'],
      hints: [
        'safeWithdraw wraps subtraction behind a helper—unfold it first.',
        'After unfolding, balance - amount is exposed; finish with linear arithmetic or the cancel lemma.',
        'unfold safeWithdraw → omega (or exact Nat.sub_add_cancel h).',
      ],
      deck: [
        {
          label: 'Unfold safeWithdraw body',
          hint: 'Expands safeWithdraw to balance - amount.',
        },
        {
          label: 'Arithmetic nuke: solve linear goal',
          hint: 'Solves linear Nat inequalities once unfolded.',
        },
        {
          label: 'Exact lemma: Nat.sub_add_cancel h',
          hint: 'Standard library lemma matching n - m + m = n.',
        },
        {
          label: 'Try bare rfl',
          hint: 'Subtraction cancellation requires h, not rfl.',
        },
      ],
      unlocks: 'omega · Linear Solver',
    },
    f7: {
      monsterName: 'Witness Wraith',
      title: '7F · Witness & Negation: refine + decide',
      premise:
        'The wraith demands a witness: there exists a Nat k with k + 4 = 7 and k ≠ 4. Hand over k = 3 with refine, split the conjunction, then close each half.',
      initialGoals: ['Existential Contract'],
      hints: [
        'Pick a witness for k that satisfies both parts.',
        'k = 3 satisfies k + 4 = 7 and k ≠ 4.',
        'refine ⟨3, ?_⟩ → constructor → rfl → decide.',
      ],
      deck: [
        {
          label: 'Hand over witness k = 3',
          hint: 'refine substitutes the witness 3 into the ∃ goal.',
        },
        {
          label: 'Split the conjunction ∧',
          hint: 'Prove k + 4 = 7 first, then ¬ (k = 4).',
        },
        {
          label: 'Close 3 + 4 = 7 by rfl',
          hint: 'Both sides compute to 7.',
        },
        {
          label: 'Decide 3 ≠ 4',
          hint: 'Let the kernel evaluate the decidable proposition.',
        },
      ],
      unlocks: 'refine / decide · Witness & Decision',
    },
    f8: {
      monsterName: 'Induction Treant',
      title: '8F · Structural Induction: induction + rw',
      premise:
        'The treant hides towerTriple inside recursive rings! Induct on n: rfl for zero, then unfold one step and finish the successor with ih and Nat.mul_succ.',
      initialGoals: ['Induction Ladder'],
      hints: [
        'Induct on n for every natural number.',
        'induction n with splits zero and succ; base is rfl.',
        'induction n with → | zero => rfl → | succ n ih => have h : towerTriple (n + 1) = towerTriple n + 3 := rfl; rw [h, ih, Nat.mul_succ].',
      ],
      deck: [
        {
          label: 'Start structural induction on n',
          hint: 'Splits into zero and succ branches; ih is available in succ.',
        },
        {
          label: 'Zero case: both sides compute to 0',
          hint: 'towerTriple 0 and 3 * 0 both reduce to 0.',
        },
        {
          label: 'Successor: unfold one step and rewrite with ih',
          hint: 'Unfold towerTriple via h, then rw [ih, Nat.mul_succ] closes both sides.',
        },
      ],
      unlocks: 'induction · Induction Ladder',
    },
    f9: {
      monsterName: 'Merge Serpent',
      title: '9F · List Merge: List.length + induction',
      premise:
        'The serpent tangles two lists! Prove that merging towerMerge xs ys preserves length as the sum of both lengths: induct on xs and unfold towerMerge with List.length_cons.',
      initialGoals: ['Length Invariant'],
      hints: [
        'For a list-length identity, induct on the first list xs.',
        'The nil branch simplifies with simp [towerMerge]; the cons branch unfolds towerMerge and List.length_cons.',
        'induction xs with → | nil => simp [towerMerge] → | cons x xs ih => simp only [towerMerge, List.length_cons]; rw [ih]; omega.',
      ],
      deck: [
        {
          label: 'Start structural induction on xs',
          hint: 'A list has only nil and cons constructors.',
        },
        {
          label: 'Nil branch: simplify both sides to ys.length',
          hint: 'simp [towerMerge] unfolds the definition and removes 0 + ys.length.',
        },
        {
          label: 'Cons branch: unfold definitions and use ih',
          hint: 'Unfold, substitute ih, then let omega sort out associativity.',
        },
      ],
      unlocks: 'List induction · Length Invariant',
    },
    f10: {
      monsterName: 'Decidable Oracle',
      title: '10F · Prop & Decidability: by_cases',
      premise:
        'The oracle asks for the law of excluded middle P ∨ ¬ P for any decidable P. Case-split using Decidable P and hand back the matching disjunct.',
      initialGoals: ['Excluded Middle'],
      hints: [
        'To prove P ∨ ¬ P, case-split on whether P holds.',
        'by_cases h : P creates branches with h : P and h : ¬ P.',
        'by_cases h : P → · exact Or.inl h → · exact Or.inr h.',
      ],
      deck: [
        {
          label: 'Case-split on whether P holds',
          hint: 'Uses [Decidable P] to split the goal into both cases.',
        },
        {
          label: 'Left branch: h : P, present Or.inl h',
          hint: 'Matches the left disjunct P directly.',
        },
        {
          label: 'Right branch: h : ¬ P, present Or.inr h',
          hint: 'Matches the right disjunct ¬ P directly.',
        },
      ],
      unlocks: 'by_cases · Decidability',
    },
    f11: {
      monsterName: 'Algebra Archmage',
      title: '11F · Classic Algebra: distributive expansion',
      premise:
        'The archmage throws out (a + b) * (a + b)! Split the outer addition with Nat.add_mul, expand both products with Nat.mul_add twice, then let grind tidy the sums.',
      initialGoals: ['Square Expansion'],
      hints: [
        'First split the outer addition of the product.',
        'Nat.add_mul splits (a + b) * (a + b), then two Nat.mul_add steps expand both products.',
        'rw [Nat.add_mul] → rw [Nat.mul_add, Nat.mul_add] → grind.',
      ],
      deck: [
        {
          label: 'Split outer addition with Nat.add_mul',
          hint: 'Rewrites (a + b) * c into a * c + b * c.',
        },
        {
          label: 'Expand both products with Nat.mul_add',
          hint: 'Expands both a * (x + y) and b * (x + y).',
        },
        {
          label: 'Let grind tidy sum order and grouping',
          hint: 'After expansion only addition rearranging remains; grind closes it.',
        },
      ],
      unlocks: 'distributivity · Algebraic Expansion',
    },
    f12: {
      monsterName: 'Tower Titan',
      title: '12F · Final Boss: witness + split + algebra',
      premise:
        'The Tower Titan fuses all trials into one theorem: hand over the witness k = n + 1, split the conjunction, then finish with rfl and omega.',
      initialGoals: ['Tower Summit Contract'],
      hints: [
        'The goal is ∃—pick a witness for k first.',
        'Take k = n + 1; the first half closes by rfl and the second by omega.',
        'refine ⟨n + 1, ?_⟩ → constructor → rfl → omega.',
      ],
      deck: [
        {
          label: 'Hand over witness k = n + 1',
          hint: 'refine substitutes n + 1 into the existential goal.',
        },
        {
          label: 'Split the conjunction ∧',
          hint: 'Prove n + 1 = n + 1, then the linear equation.',
        },
        {
          label: 'Close the reflexive equality by rfl',
          hint: 'n + 1 = n + 1 holds directly.',
        },
        {
          label: 'Finish linear arithmetic with omega',
          hint: '2 * (n + 1) = n + n + 2 is linear.',
        },
      ],
      unlocks: 'refine / omega · Summit Mastery',
    },
  },
  towerRules: {
    'f1.rfl': {
      message: '💥 Direct hit! 2 + 2 simplifies to 4 — KO!',
    },
    'f1.intro_hp': {
      message: '🛡️ Blocked: 2 + 2 = 4 has no → for intro!',
    },
    'f2.rw_hx': {
      message: '⚔️ Hit! Replaced x with 3 — one variable left!',
      mismatchMessage: '🛡️ Missed: x is already replaced — try hy!',
      winMessage: '💥 Combo KO! 3 + 2 = 5 closes automatically!',
    },
    'f2.rw_hy': {
      message: '⚔️ Hit! Replaced y with 2 — one variable left!',
      mismatchMessage: '🛡️ Missed: y is already replaced — try hx!',
      winMessage: '💥 Combo KO! 3 + 2 = 5 closes automatically!',
    },
    'f2.rfl': {
      message: '🛡️ Blocked: unknown variables remain — rewrite them first!',
    },
    'f3.rw_rev_h1': {
      message: '⚔️ Reverse hit! a turned into b — finish with rw [h2]!',
      mismatchMessage: '🛡️ Missed: a is no longer in the goal!',
      winMessage: '💥 Shield shattered! Reverse rewrite yields b = b!',
    },
    'f3.rw_h2': {
      message: '⚔️ Hit: replaced b with c.',
      mismatchMessage: '🛡️ Missed! No b in a = c for forward rw [h2] — try reverse ←!',
      winMessage: '💥 Bridge complete! c = c closes automatically!',
    },
    'f3.rw_rev_h2': {
      message: '⚔️ Reverse hit! c turned into b — finish with rw [← h1]!',
      mismatchMessage: '🛡️ Missed: c is no longer in the goal!',
      winMessage: '💥 Shield shattered! Reverse rewrite yields b = b!',
    },
    'f3.rw_h1': {
      message: '⚔️ Hit: replaced b with a.',
      mismatchMessage: '🛡️ Missed! No b in a = c for forward rw [h1]!',
      winMessage: '💥 Bridge complete! a = a closes automatically!',
    },
    'f4.intro_hp': {
      message: '⚔️ Gained hp : P! Goal shrinks to R.',
      mismatchMessage: '🛡️ P is already in your pack—use apply to backchain!',
    },
    'f4.apply_hqr': {
      message: '⚔️ Backchained hqr! Now prove Q.',
      mismatchMessage: '🛡️ hqr proves R, which does not match the current goal!',
    },
    'f4.apply_hpq': {
      message: '⚔️ One hit left! Goal is P — finish with exact hp!',
      mismatchMessage: '🛡️ hpq targets Q—backchain from R using hqr first!',
    },
    'f4.exact_hp': {
      message: '💥 Chain closed! exact hp defeats the Sentinel!',
      mismatchMessage: '🛡️ Goal is not P yet (or hp is not in context)!',
    },
    'f5.constructor': {
      message: '⚔️ Split! Two subgoals spawned — clear Q first!',
      mismatchMessage: '🛡️ Already split — strike the active subgoal!',
      goals: ['1. Left Shield (active)', '2. Right Shield (queued)'],
    },
    'f5.exact_hq': {
      message: '⚔️ Shield Q shattered! Switching lock to P!',
      mismatchMessage: '🛡️ Blocked! Split Q ∧ P first or match the active target!',
      winMessage: '💥 All shields shattered!',
    },
    'f5.exact_hp': {
      message: '⚔️ P cleared!',
      mismatchMessage: '🛡️ Split Q ∧ P with constructor first!',
      winMessage: '💥 Shield P shattered! Twin-Shield Hydra defeated!',
      mismatchByTarget: ['🛡️ Wrong shield! Active goal is Q, not P!'],
    },
    'f6.unfold_withdraw': {
      message: '⚔️ Unfolded! Launch omega or Nat.sub_add_cancel h!',
      mismatchMessage: '🛡️ Already unfolded — finish with omega!',
    },
    'f6.omega': {
      message: '💥 Final Boss KO! Wallet conservation is mathematically proved!',
      mismatchMessage: '🛡️ Blocked by wrapper! Unfold safeWithdraw before finishing!',
    },
    'f6.exact_sub_add_cancel': {
      message: '💥 Final Boss KO! Wallet conservation is mathematically proved!',
      mismatchMessage: '🛡️ Blocked by wrapper! Unfold safeWithdraw before finishing!',
    },
    'f6.rfl': {
      message: '🛡️ rfl cannot use hypothesis h — unfold and use omega!',
    },
    'f7.use_witness': {
      message: '⚔️ Witness placed—split the conjunction!',
    },
    'f7.constructor': {
      message: '⚔️ Conjunction split!',
      goals: ['1. Addition equation', '2. Inequality'],
    },
    'f7.rfl': {
      message: '⚔️ Equation closed!',
    },
    'f7.decide': {
      message: '💥 Witness Wraith defeated!',
    },
    'f8.induction_nat': {
      message: '⚔️ Induction opened!',
      goals: ['1. Base', '2. Successor'],
    },
    'f8.nat_zero': {
      message: '⚔️ Base closed!',
    },
    'f8.nat_succ': {
      message: '💥 Induction Treant falls!',
    },
    'f9.induction_list': {
      message: '⚔️ List induction opened!',
      goals: ['1. Nil branch', '2. Cons branch'],
    },
    'f9.list_nil': {
      message: '⚔️ Nil branch closed!',
    },
    'f9.list_cons': {
      message: '💥 Merge Serpent unwinds!',
    },
    'f10.by_cases_prop': {
      message: '⚔️ Case-split on P!',
      goals: ['1. Assume P', '2. Assume ¬ P'],
    },
    'f10.or_left': {
      message: '⚔️ Left branch closed!',
    },
    'f10.or_right': {
      message: '💥 Excluded middle proved!',
    },
    'f11.rw_add_mul': {
      message: '⚔️ Outer addition split!',
    },
    'f11.rw_mul_add': {
      message: '⚔️ Products expanded!',
    },
    'f11.grind': {
      message: '💥 Algebra Archmage falls!',
    },
    'f12.use_boss_witness': {
      message: '⚔️ Witness n + 1 handed over!',
    },
    'f12.constructor': {
      message: '⚔️ Conjunction split!',
      goals: ['1. Reflexive equality', '2. Linear arithmetic'],
    },
    'f12.rfl': {
      message: '⚔️ Reflexive equality closed!',
    },
    'f12.omega': {
      message: '💥 Tower Titan falls!',
    },
  },
};
