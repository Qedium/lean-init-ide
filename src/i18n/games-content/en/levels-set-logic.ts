export const gamesEnLevelsSetLogic = {
  'set-theory:stg-empty-subset': {
    title: 'The empty set is a subset of every set',
    story:
      '`MySet.empty` is the constantly false predicate. To show it is contained in any set `s`, eliminate the impossible membership hypothesis.',
    hints: [
      'Start with `intro x hx` to introduce an arbitrary element and the empty-membership hypothesis.',
      '`MySet.empty x` is definitionally `False`, so finish with `exact False.elim hx`.',
    ],
    conclusion:
      'The empty set is the smallest set. The membership hypothesis is itself `False`, so it can be eliminated directly.',
  },
  'set-theory:stg-subset-refl': {
    title: 'Inclusion is reflexive',
    story:
      '`MySet.subset s t` is a pointwise implication. For `s ⊆ s`, the same membership proof serves as both premise and conclusion.',
    hints: [
      'First unfold inclusion with `intro x hx`.',
      'Inspect the goal and hypothesis, then close it with `exact hx`.',
    ],
    conclusion:
      'Inclusion is a preorder: reflexive and transitive. The next level proves transitivity.',
  },
  'set-theory:stg-subset-trans': {
    title: 'Inclusion is transitive',
    story:
      'Given `s ⊆ t` and `t ⊆ u`, prove `s ⊆ u` by sending an element of `s` into `t` and then into `u`.',
    hints: [
      'Introduce `x` and `hx : s x`; the goal becomes `u x`.',
      'First obtain `h1 x hx : t x`, then feed it to `h2 x`.',
    ],
    conclusion: 'Reflexivity plus transitivity lets inclusion be chained like an inequality.',
  },
  'set-theory:stg-mem-univ': {
    title: 'The universal set contains every element',
    story:
      '`MySet.univ` is the constantly true predicate. After unfolding, the goal for any `x` is simply `True`.',
    hints: [
      'No hypothesis is needed; inspect the goal directly.',
      '`MySet.univ x` is definitionally `True`; finish with `trivial`.',
    ],
    conclusion: 'The universal set is the container of all elements.',
  },
  'set-theory:stg-empty-no-mem': {
    title: 'The empty set has no elements',
    story:
      'This is the fundamental property of the empty set: assuming `x` belongs to it yields a contradiction.',
    hints: [
      'Introduce the membership hypothesis with `intro h`.',
      'The hypothesis `h` has type `False`; close with `exact h`.',
    ],
    conclusion:
      'The empty set and membership exclude each other. Next we upgrade this to inclusion in the universal set.',
  },
  'set-theory:stg-subset-univ': {
    title: 'Every set is contained in the universal set',
    story: 'After unfolding inclusion, the goal is the always-true `MySet.univ x`.',
    hints: ['Unfold inclusion with `intro x hx`.', 'The goal reduces to `True`; use `trivial`.'],
    conclusion:
      'Empty is the least set and universal is the greatest. Basics complete; move on to operations.',
  },
  'set-theory:stg-mem-union-left': {
    title: 'Left introduction for union',
    story:
      'Union is disjunction. If `x` is in `s`, it is in `s ∪ t`; use `Or.inl` for the left side.',
    hints: [
      'After unfolding, the goal is `s x ∨ t x`.',
      'The left side holds; use `exact Or.inl h`.',
    ],
    conclusion: 'The two introduction rules for union correspond to its two disjuncts.',
  },
  'set-theory:stg-mem-union-right': {
    title: 'Right introduction for union',
    story: 'If `x` is in `t`, it is in `s ∪ t`; this time use `Or.inr`.',
    hints: [
      'After unfolding, the goal is still a disjunction.',
      'The right side holds; use `exact Or.inr h`.',
    ],
    conclusion: 'Together, left and right introduction build union membership from either branch.',
  },
  'set-theory:stg-mem-inter': {
    title: 'Introduction for intersection',
    story:
      'Intersection is conjunction. To prove `x ∈ s ∩ t`, provide proofs of both `s x` and `t x`.',
    hints: [
      'After unfolding, the goal is `s x ∧ t x`.',
      'Use the anonymous constructor `⟨h1, h2⟩`.',
    ],
    conclusion: 'An intersection member must satisfy both conditions.',
  },
  'set-theory:stg-union-comm': {
    title: 'Commutativity of union',
    story:
      'Set equality goes through function and proposition extensionality: prove a pointwise iff, then lift to function equality.',
    hints: [
      'Use `apply funext`, then `intro x`, then `apply propext`.',
      'In both directions, `cases` on the disjunction and swap `Or.inl` with `Or.inr`.',
    ],
    conclusion: 'Union does not care about the order of its arguments.',
  },
  'set-theory:stg-inter-comm': {
    title: 'Commutativity of intersection',
    story: 'Intersection commutativity is also pointwise; this time simply swap the two conjuncts.',
    hints: [
      'The extensionality steps are the same as for union.',
      'Use `exact ⟨h.2, h.1⟩` in both directions.',
    ],
    conclusion: 'Intersection also ignores argument order.',
  },
  'set-theory:stg-union-idem': {
    title: 'Idempotence of union',
    story: '`s ∪ s = s`. Forward merges two identical branches; backward picks the left side.',
    hints: [
      'Reuse the extensionality and propext template.',
      'Forward: `cases` on `h : s x ∨ s x`; backward: use `Or.inl h`.',
    ],
    conclusion: 'Repeating a union changes nothing. Operations complete; next are De Morgan laws.',
  },
  'set-theory:stg-compl-union': {
    title: 'Complement of a union is the intersection of complements',
    story: 'This is the first De Morgan law: `¬(s ∪ t)` is pointwise equivalent to `¬s ∧ ¬t`.',
    hints: [
      'First unfold to a pointwise iff.',
      'Forward: feed `Or.inl` and `Or.inr` into `h`. Backward: `cases` on the disjunction.',
    ],
    conclusion: 'Complement turns a union into an intersection.',
  },
  'set-theory:stg-compl-inter': {
    title: 'Complement of an intersection is the union of complements',
    story:
      'The second De Morgan law. Forward needs to know that at least one side fails, so split on `s x` with `Classical.em`.',
    hints: [
      'First complete the extensionality and `propext` steps.',
      'Forward: `cases Classical.em (s x)`; if `s x` holds, then `t x` must fail.',
    ],
    conclusion: 'Together, the two De Morgan laws let complement dualise union and intersection.',
  },
  'set-theory:stg-compl-compl': {
    title: 'Double complement involution',
    story: '`¬¬s = s`. Returning from `¬¬s x` to `s x` needs classical proof by contradiction.',
    hints: [
      'After extensionality, the forward goal is `s x`.',
      'Use `Classical.byContradiction h` to turn double negation into the positive statement.',
    ],
    conclusion: 'Complementing twice returns the original set.',
  },
  'set-theory:stg-sdiff-subset': {
    title: 'A set difference is contained in its first set',
    story: 'A difference member is a conjunction: in `s` and not in `t`. Take its first component.',
    hints: ['Unfold inclusion with `intro x hx`.', '`hx.1` is exactly `s x`.'],
    conclusion: 'A difference never escapes its first set.',
  },
  'set-theory:stg-sdiff-disjoint': {
    title: 'A difference is disjoint from the second set',
    story:
      '`(s \\ t) ∩ t = ∅`. Forward obtains both membership and non-membership in `t`, a direct contradiction.',
    hints: [
      'After extensionality, the forward goal is `False`.',
      '`h.1.2` is `¬ t x` and `h.2` is `t x`; apply the former to the latter.',
    ],
    conclusion: 'Difference removes the second set completely from the first.',
  },
  'set-theory:stg-union-sdiff': {
    title: 'Difference and intersection cover the original set',
    story:
      '`(s \\ t) ∪ (s ∩ t) = s`. Each element of `s` either lies in `t` or not; split with `Classical.em`.',
    hints: [
      'After extensionality, the backward direction must pick a union branch.',
      'Case on `Classical.em (t x)`: true goes to intersection, false to difference.',
    ],
    conclusion: 'Difference and intersection form a two-part split of the original set.',
  },
  'set-theory:stg-mem-powerset': {
    title: 'Powerset membership is subset inclusion',
    story:
      '`powerset s` is defined as the predicate “is a subset of `s`”, so membership is definitionally inclusion.',
    hints: [
      'After unfolding, both sides are the same proposition.',
      'Use `exact Iff.rfl` directly.',
    ],
    conclusion: 'Elements of a powerset are themselves subsets of the original set.',
  },
  'set-theory:stg-powerset-mono': {
    title: 'Monotonicity of the powerset',
    story:
      'If `s ⊆ t` and `u` is a subset of `s`, then `u` is a subset of `t`. Chain the inclusions.',
    hints: [
      'Read `h2` as `MySet.subset u s`.',
      'After `intro x hx`, use `h2 x hx : s x` and then `h1 x`.',
    ],
    conclusion: 'A larger set has more subsets.',
  },
  'set-theory:stg-powerset-univ': {
    title: 'Every set is a subset of the universal set',
    story: '`powerset univ s` unfolds to `s ⊆ univ`, already proved in the previous world.',
    hints: ['The goal unfolds to an inclusion.', 'Reuse `intro x hx` followed by `trivial`.'],
    conclusion: 'The universal set is the largest element of the powerset.',
  },
  'set-theory:stg-powerset-self': {
    title: 'A set belongs to its own powerset',
    story: '`powerset s s` unfolds to `s ⊆ s`, exactly reflexivity of inclusion.',
    hints: ['Unfold the goal back to `s ⊆ s`.', 'After `intro x hx`, use `exact hx`.'],
    conclusion: 'Every set is a subset of itself and a member of its own powerset.',
  },
  'set-theory:stg-powerset-empty': {
    title: 'The empty set belongs to every powerset',
    story: '`powerset s empty` unfolds to `empty ⊆ s`, the first level result.',
    hints: [
      'Unfold the goal to empty being contained in `s`.',
      'After `intro x hx`, use `exact False.elim hx`.',
    ],
    conclusion: 'The empty set is the least member of every powerset.',
  },
  'set-theory:stg-powerset-inter': {
    title: 'Membership in the powerset of an intersection',
    story:
      'If `u` is a subset of both `s` and `t`, then `u` is a subset of `s ∩ t`. Provide both membership proofs.',
    hints: [
      'Read the hypotheses as `u ⊆ s` and `u ⊆ t`.',
      'After `intro x hx`, use `⟨h1 x hx, h2 x hx⟩`.',
    ],
    conclusion:
      'Set Theory Game complete! You have covered operations, De Morgan laws and powersets in pure Init.',
  },
  'logic:logic-and-comm': {
    title: 'Commutativity of conjunction',
    story: 'Given `p ∧ q`, construct `q ∧ p`. A conjunction hypothesis exposes both components.',
    hints: ['Introduce the conjunction with `intro h`.', 'Swap the components with `⟨h.2, h.1⟩`.'],
    conclusion: 'Conjunction ignores written order.',
  },
  'logic:logic-and-assoc': {
    title: 'Associativity of conjunction',
    story: '`(p ∧ q) ∧ r` and `p ∧ (q ∧ r)` carry the same information with different parentheses.',
    hints: ['`h.1` is itself `p ∧ q`.', 'Keep using `.1` and `.2` to reach `p`, `q` and `r`.'],
    conclusion: 'Conjunction can be regrouped freely.',
  },
  'logic:logic-or-comm': {
    title: 'Commutativity of disjunction',
    story:
      'A disjunction hypothesis must be split: send a left proof to the right, and a right proof to the left.',
    hints: [
      '`cases` on `h` to obtain two branches.',
      'Use `Or.inr` for the left branch and `Or.inl` for the right branch.',
    ],
    conclusion: 'Disjunction also ignores left-right order.',
  },
  'logic:logic-imp-apply': {
    title: 'Implication elimination',
    story: 'If you hold `p → q` and `p`, applying the function directly yields `q`.',
    hints: ['An implication is just a function type in Lean.', 'Pass `hp` as an argument to `h`.'],
    conclusion: 'This is modus ponens.',
  },
  'logic:logic-imp-trans': {
    title: 'Transitivity of implication',
    story:
      'From `p → q` and `q → r` obtain `p → r`: introduce `p`, then apply both implications in turn.',
    hints: ['The goal is itself a function; start with `intro hp`.', 'Compose as `h1 (h2 hp)`.'],
    conclusion: 'Implications compose like functions.',
  },
  'logic:logic-curry': {
    title: 'Currying',
    story: '`p ∧ q → r` is equivalent to `p → q → r`: split a pair of proofs into two steps.',
    hints: ['Introduce `h`, `hp` and `hq` in turn.', 'Pass `⟨hp, hq⟩` to `h`.'],
    conclusion: 'A conjunctive premise and a curried premise are interchangeable.',
  },
  'logic:logic-modus-tollens': {
    title: 'Modus tollens',
    story: 'If `p` implies `q` and `q` is false, then `p` cannot be true.',
    hints: ['`¬ p` is `p → False`; start with `intro hp`.', 'Feed `h1 hp` to `h2`.'],
    conclusion: 'This is reasoning with the contrapositive.',
  },
  'logic:logic-double-neg-intro': {
    title: 'Double negation introduction',
    story: 'From `p` derive `¬¬p`: assume `¬p` and contradict the known `p`.',
    hints: ['Start with `intro hnp`.', 'Apply `hnp` to `hp`.'],
    conclusion: 'A positive proposition always implies its double negation.',
  },
  'logic:logic-absurd': {
    title: 'Explosion from contradiction',
    story: 'Holding both `p` and `¬p` lets you derive any proposition `q`.',
    hints: ['Inspect the type of `hnp` first.', '`exact absurd hp hnp` closes the goal directly.'],
    conclusion: 'A contradiction implies anything.',
  },
  'logic:logic-excluded-middle': {
    title: 'Excluded middle',
    story: 'Classical logic accepts `p ∨ ¬p`. Lean Init already provides `Classical.em`.',
    hints: [
      'This is a classical axiom; no manual construction is needed.',
      'Use `exact Classical.em p`.',
    ],
    conclusion: 'Excluded middle is the core tool of classical reasoning.',
  },
  'logic:logic-by-contra': {
    title: 'Proof by contradiction',
    story:
      'To prove `p`, assume `¬p` and derive a contradiction; this is `Classical.byContradiction`.',
    hints: [
      '`h` is exactly the function proof by contradiction needs.',
      'Use `exact Classical.byContradiction h`.',
    ],
    conclusion: 'Proof by contradiction turns a negative hypothesis into a positive conclusion.',
  },
  'logic:logic-not-or': {
    title: 'Negating a disjunction yields both negations',
    story: 'If `p ∨ q` fails as a whole, then `p` and `q` each fail.',
    hints: [
      'The goal is a conjunction; build both negations.',
      'The left negation feeds `Or.inl` to `h`; the right feeds `Or.inr`.',
    ],
    conclusion: 'One propositional form of De Morgan law.',
  },
  'logic:logic-forall-apply': {
    title: 'Universal elimination',
    story: 'A universal hypothesis `∀ x, p x` can be applied to any concrete element `a`.',
    hints: [
      'A universal quantifier is a dependent function in Lean.',
      'Pass `a` as an argument to `h`.',
    ],
    conclusion: 'Universal instantiation is the most common quantifier rule.',
  },
  'logic:logic-exists-intro': {
    title: 'Existential introduction',
    story: 'To prove `∃ x, p x`, provide a witness `a` together with a proof of `p a`.',
    hints: ['An existential proof is a pair: witness and property proof.', 'Use `⟨a, ha⟩`.'],
    conclusion: 'A valid witness suffices to prove existence.',
  },
  'logic:logic-exists-elim': {
    title: 'Existential elimination',
    story: 'If `∃ x, p x` holds and every `x` with `p x` yields `q`, then `q` holds.',
    hints: ['An existential proof can call `Exists.elim` directly.', 'Use `exact h.elim h2`.'],
    conclusion: 'Existential elimination hands the witness to a uniform handler.',
  },
  'logic:logic-forall-and': {
    title: 'Universal distributes over conjunction',
    story: 'If every `x` satisfies `p x ∧ q x`, then the two universal statements hold separately.',
    hints: [
      'The goal is a conjunction; build two universal functions.',
      'The components are `fun x => (h x).1` and `fun x => (h x).2`.',
    ],
    conclusion: 'A universal quantifier distributes componentwise through conjunction.',
  },
  'logic:logic-exists-or': {
    title: 'Existential distributes over disjunction',
    story:
      'If some `x` satisfies `p x ∨ q x`, then either some element satisfies `p` or some element satisfies `q`.',
    hints: [
      'First use `Exists.elim` to extract the witness.',
      'Then eliminate the disjunction and build the left or right existential.',
    ],
    conclusion:
      'Existential distributes through disjunction, with the witness split across branches.',
  },
  'logic:logic-forall-imp': {
    title: 'Applying a universal implication',
    story:
      'If every `x` satisfies `p x → q x` and every `x` satisfies `p x`, then every `x` satisfies `q x`.',
    hints: ['The goal is universal; start with `intro x`.', 'Feed `hp x` to `h x`.'],
    conclusion:
      'Logic Game complete! You have covered natural deduction, classical negation and quantifier conversions.',
  },
};
