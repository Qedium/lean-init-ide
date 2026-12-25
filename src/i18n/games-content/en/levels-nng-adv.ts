export const gamesEnLevelsNngAdv = {
  'nng:advmultiplication-1': {
    title: 'mul_le_mul_right',
    story: "Let's warm up with an easy one, which works even if `t = 0`.",
    hints: [],
    conclusion: 'My proof:\n```\ncases h with d hd\nuse d * t\nrw [hd, add_mul]\nrfl\n```\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_le_mul_right a b t` is a proof that `a ≤ b → a * t ≤ b * t`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['cases h with d hd', 'use d * t', 'rw [hd, add_mul]', 'rfl'],
  },
  'nng:advmultiplication-2': {
    title: 'mul_left_ne_zero',
    story:
      "If you have completed Algorithm World then you can use the `contrapose` tactic\nhere. If not then I'll talk you through a manual approach.",
    hints: [
      'We want to reduce this to a hypothesis `b = 0` and a goal `a * b = 0`,\n  which is logically equivalent but much easier to prove. Remember that `X ≠ 0`\n  is notation for `X = 0 → False`. Click “Reveal next hint” if you need more hints.',
      'Start with `intro hb`.',
      'Now `apply h` and you can probably take it from here.',
    ],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_left_ne_zero a b` is a proof that `a * b ≠ 0 → b ≠ 0`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['intro hb', 'apply h', 'rw [hb, mul_zero]', 'rfl'],
  },
  'nng:advmultiplication-3': {
    title: 'eq_succ_of_ne_zero',
    story:
      'Multiplication usually makes a number bigger, but multiplication by zero can make\nit smaller. Thus many lemmas about inequalities and multiplication need the\nhypothesis `a ≠ 0`. Here is a key lemma that enables us to use this hypothesis.\nTo help us with the proof, we can use the `tauto` tactic. The name is short for\n"tautology". Click on the tactic\'s name on the right to see what it does.\n',
    hints: [
      'Start with `cases a with d` to do a case split on `a = 0` and `a = succ d`.',
      'In the "base case" we have a hypothesis `ha : 0 ≠ 0`, and you can deduce anything\n  from a false statement. The `tauto` tactic will close this goal.',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'tauto',
        doc: '# Summary',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`eq_succ_of_ne_zero a` is a proof that `a ≠ 0 → ∃ n, a = succ n`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['tauto'],
  },
  'nng:advmultiplication-4': {
    title: 'one_le_of_ne_zero',
    story: 'The previous lemma can be used to prove this one.\n',
    hints: [
      'Use the previous lemma with `apply eq_succ_of_ne_zero at ha`.',
      'Now take apart the existence statement with `cases ha with n hn`.',
    ],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`one_le_of_ne_zero a` is a proof that `a ≠ 0 → 1 ≤ a`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'apply eq_succ_of_ne_zero at ha',
      'cases ha with n hn',
      'use n',
      'rw [hn, succ_eq_add_one, add_comm]',
    ],
  },
  'nng:advmultiplication-5': {
    title: 'le_mul_right',
    story:
      '\nOne day this game will have a Prime Number World, with a final boss\nof proving that $2$ is prime.\nTo do this, we will have to rule out things like $2 = 37 × 42$.\nWe will do this by proving that any factor of $2$ is at most $2$,\nwhich we will do using this lemma. The proof I have in mind manipulates the hypothesis\nuntil it becomes the goal, using `mul_left_ne_zero`, `one_le_of_ne_zero` and\n`mul_le_mul_right`.\n',
    hints: [],
    conclusion:
      "Here's what I was thinking of:\n```\napply mul_left_ne_zero at h\napply one_le_of_ne_zero at h\napply mul_le_mul_right 1 b a at h\nrw [one_mul, mul_comm] at h\nexact h\n```\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_mul_right a b` is a proof that `a * b ≠ 0 → a ≤ a * b`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'apply mul_left_ne_zero at h',
      'apply one_le_of_ne_zero at h',
      'apply mul_le_mul_right 1 b a at h',
      'rw [one_mul, mul_comm] at h',
    ],
  },
  'nng:advmultiplication-6': {
    title: 'mul_right_eq_one',
    story:
      "\nThis level proves `x * y = 1 → x = 1`, the multiplicative analogue of Advanced Addition\nWorld's `x + y = 0 → x = 0`. The strategy is to prove that `x ≤ 1` and then use the\nlemma `le_one` from `≤` world.\n\nWe'll prove it using a new and very useful tactic called `have`.\n",
    hints: [
      "We want to use `le_mul_right`, but we need a hypothesis `x * y ≠ 0`\n  which we don't have. Yet. Execute `have h2 : x * y ≠ 0` (you can type `≠` with `\\ne`).\n  You'll be asked to\n  prove it, and then you'll have a new hypothesis which you can apply\n  `le_mul_right` to.",
      'Now you can `apply le_mul_right at h2`.',
      'Now `rw [h] at h2` so you can `apply le_one at h2`.',
      'Now `cases h2 with h0 h1` and deal with the two\n  cases separately.',
      '`tauto` is good enough to solve this goal.',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'have',
        doc: '# Summary',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`mul_right_eq_one a b` is a proof that `a * b = 1 → a = 1`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['have'],
  },
  'nng:advmultiplication-7': {
    title: 'mul_ne_zero',
    story:
      '\nThis level proves that if `a ≠ 0` and `b ≠ 0` then `a * b ≠ 0`. One strategy\nis to write both `a` and `b` as `succ` of something, deduce that `a * b` is\nalso `succ` of something, and then `apply zero_ne_succ`.\n',
    hints: ['Start with `apply eq_succ_of_ne_zero at ha` and `... at hb`'],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_ne_zero a b` is a proof that if `a ≠ 0` and `b ≠ 0` then `a * b ≠ 0`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'apply eq_succ_of_ne_zero at ha',
      'apply eq_succ_of_ne_zero at hb',
      'cases ha with c hc',
      'cases hb with d hd',
    ],
  },
  'nng:advmultiplication-8': {
    title: 'mul_eq_zero',
    story:
      '\nThis level proves that if `a * b = 0` then `a = 0` or `b = 0`. It is\nlogically equivalent to the last level, so there is a very short proof.\n',
    hints: [
      'Start with `have h2 := mul_ne_zero a b`.',
      'Now the goal can be deduced from `h2` by pure logic, so use the `tauto`\n  tactic.',
    ],
    conclusion:
      "Here's the short proof:\n```\nhave h2 := mul_ne_zero a b\ntauto\n```\nThis works because, given `mul_ne_zero a b`,\nthe argument is reduced to pure logic.\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_eq_zero a b` is a proof that if `a * b = 0` then `a = 0` or `b = 0`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'have h2 := mul_ne_zero a b',
      'by_cases ha : a = 0',
      '· exact Or.inl ha',
      '· right',
    ],
  },
  'nng:advmultiplication-9': {
    title: 'mul_left_cancel',
    story:
      '\nIn this level we prove that if `a * b = a * c` and `a ≠ 0` then `b = c`. It is tricky, for\nseveral reasons. One of these is that\nwe need to introduce a new idea: we will need to understand the concept of\nmathematical induction a little better.\n\nStarting with `induction b with d hd` is too naive, because in the inductive step\nthe hypothesis is `a * d = a * c → d = c` but what we know is `a * succ d = a * c`,\nso the induction hypothesis does not apply!\n\nAssume `a ≠ 0` is fixed. The actual statement we want to prove by induction on `b` is\n"for all `c`, if `a * b = a * c` then `b = c`". This *can* be proved by induction,\nbecause we now have the flexibility to change `c`.\n',
    hints: [
      'The way to start this proof is `induction b with d hd generalizing c`.',
      'Use `mul_eq_zero` and remember that `tauto` will solve a goal\n  if there are hypotheses `a = 0` and `a ≠ 0`.',
      'The inductive hypothesis `hd` is "For all natural numbers `c`, `a * d = a * c → d = c`".\n    You can `apply` it `at` any hypothesis of the form `a * d = a * ?`.',
      'Split into cases `c = 0` and `c = succ e` with `cases c with e`.',
    ],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_left_cancel a b c` is a proof that if `a ≠ 0` and `a * b = a * c` then `b = c`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'induction b with d hd generalizing c',
      '· rw [mul_zero] at h',
      'symm at h',
      'have h1 := mul_eq_zero a c h',
    ],
  },
  'nng:advmultiplication-10': {
    title: 'mul_right_eq_self',
    story:
      'The lemma proved in the final level of this world will be helpful\nin Divisibility World.\n',
    hints: [
      'Reduce to the previous lemma with `nth_rewrite 2 [← mul_one a] at h`',
      'You can now `apply mul_left_cancel at h`',
    ],
    conclusion:
      '\nA two-line proof is\n\n```\nnth_rewrite 2 [← mul_one a] at h\nexact mul_left_cancel a b 1 ha h\n```\n\nWe now have all the tools necessary to set up the basic theory of divisibility of naturals.\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_right_eq_self a b` is a proof that if `a ≠ 0` and `a * b = a` then `b = 1`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['apply mul_left_cancel a b 1 ha', 'rw [mul_one]', 'exact h'],
  },
  'nng:algorithm-1': {
    title: 'add_left_comm',
    story:
      "Having to rearrange variables manually using commutativity and\nassociativity is very tedious. We start by reminding you of this. `add_left_comm`\nis a key component in the first algorithm which we'll explain, but we need\nto prove it manually.\n\nRemember that you can do precision commutativity rewriting\nwith things like `rw [add_comm b c]`. And remember that\n`a + b + c` means `(a + b) + c`.\n",
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_left_comm a b c` is a proof that `a + (b + c) = b + (a + c)`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['rw [← add_assoc]', 'rw [add_comm a b]', 'rw [add_assoc]', 'rfl'],
  },
  'nng:algorithm-2': {
    title: 'making life easier',
    story:
      "\nIn some later worlds, we're going to see some much nastier levels,\nlike `(a + a + 1) + (b + b + 1) = (a + b + 1) + (a + b + 1)`.\nBrackets need to be moved around, and variables need to be swapped.\n\nIn this level, `(a + b) + (c + d) = ((a + c) + d) + b`,\nlet's forget about the brackets and just think about\nthe variable order.\nTo turn `a+b+c+d` into `a+c+d+b` we need to swap `b` and `c`,\nand then swap `b` and `d`. But this is easier than you\nthink with `add_left_comm`.\n",
    hints: [
      'Start with `repeat rw [add_assoc]` to push all the brackets to the right.',
      'Now use `rw [add_left_comm b c]` to switch `b` and `c` on the left\n  hand side.',
      'Finally use a targeted `add_comm` to switch `b` and `d`.',
      '`rw [add_comm b d]`.',
    ],
    conclusion:
      "\nSo that's the algorithm: now let's use automation to perform it\nautomatically.\n",
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['repeat rw [add_assoc]', 'rw [add_left_comm b c]', 'rw [add_comm b d]', 'rfl'],
  },
  'nng:algorithm-3': {
    title: 'making life simple',
    story:
      '\nLean\'s simplifier, `simp`, is "`rw` on steroids". It will rewrite every lemma\ntagged with `simp` and every lemma fed to it by the user, as much as it can.\n\nThis level is not a level which you want to solve by hand.\nGet the simplifier to solve it for you.\n',
    hints: ['Solve this level in one line with `simp [add_left_comm, add_comm]`'],
    conclusion: "\nLet's now make our own tactic to do this.\n",
    unlocksTactics: [
      {
        name: 'simp',
        doc: '# Overview',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['simp'],
  },
  'nng:algorithm-4': {
    title: 'the simplest approach',
    story:
      '\nYou can make your own tactics in Lean.\nThis code here\n```\nmacro "simp_add" : tactic => `(tactic|(\n  simp [add_assoc, add_left_comm, add_comm]))\n```\nwas used to create a new tactic `simp_add`, which runs\n`simp [add_assoc, add_left_comm, add_comm]`.\nTry running `simp_add` to solve this level!\n',
    hints: [],
    conclusion:
      "\nLet's now move on to a more efficient approach to questions\ninvolving numerals, such as `20 + 20 = 40`.\n",
    unlocksTactics: [
      {
        name: 'simp_add',
        doc: '# Overview',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['simp_add'],
  },
  'nng:algorithm-5': {
    title: 'pred',
    story:
      "\nWe now start work on an algorithm to do addition more efficiently. Recall that\nwe defined addition by recursion, saying what it did on `0` and successors.\nIt is an axiom of Lean that recursion is a valid\nway to define functions from types such as the naturals.\n\nLet's define a new function `pred` from the naturals to the naturals, which\nattempts to subtract 1 from the input. The definition is this:\n\n```\npred 0 := 37\npred (succ n) := n\n```\n\nWe cannot subtract one from 0, so we just return a junk value. As well as this\ndefinition, we also create a new lemma `pred_succ`, which says that `pred (succ n) = n`.\nLet's use this lemma to prove `succ_inj`, the theorem which\nPeano assumed as an axiom and which we have already used extensively without justification.\n",
    hints: ['Start with `rw [← pred_succ a]` and take it from there.'],
    conclusion:
      "\nNice! You've proved `succ_inj`!\nLet's now prove Peano's other axiom, that successors can't be $0$.\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pred_succ n` is a proof of `pred (succ n) = n`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['pred_succ'],
  },
  'nng:algorithm-6': {
    title: 'is_zero',
    story:
      "\nWe define a function `is_zero` thus:\n\n```\nis_zero 0 := True\nis_zero (succ n) := False\n```\n\nWe also create two lemmas, `is_zero_zero` and `is_zero_succ n`, saying that `is_zero 0 = True`\nand `is_zero (succ n) = False`. Let's use these lemmas to prove `succ_ne_zero`, Peano's\nLast Axiom. Actually, we have been using `zero_ne_succ` before, but it's handy to have\nthis opposite version too, which can be proved in the same way. Note: you can\ncheat here by using `zero_ne_succ` but the point of this world is to show\nyou how to *prove* results like that.\n\nIf you can turn your goal into `True`, then the `trivial` tactic will solve it.\n",
    hints: [
      'Start with `intro h` (remembering that `X ≠ Y` is just notation\n  for `X = Y → False`).',
      "We're going to change that `False` into `True`. Start by changing it into\n  `is_zero (succ a)` by executing `rw [← is_zero_succ a]`.",
      'See if you can take it from here. Look at the new lemmas and tactic\n  available on the right.',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'trivial',
        doc: '# Summary',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`is_zero_zero` is a proof of `is_zero 0 = True`.',
      },
      {
        doc: '`is_zero_succ a` is a proof of `is_zero (succ a) = False`.',
      },
      {
        doc: '`succ_ne_zero a` is a proof of `succ a ≠ 0`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['trivial', 'is_zero_zero', 'is_zero_succ'],
  },
  'nng:algorithm-7': {
    title: 'An algorithm for equality',
    story:
      '\nHere we begin to\ndevelop an algorithm which, given two naturals `a` and `b`, returns the answer\nto "does `a = b`?"\n\nHere is the algorithm. First note that `a` and `b` are numbers, and hence\nare either `0` or successors.\n\n*) If `a` and `b` are both `0`, return "yes".\n\n*) If one is `0` and the other is `succ n`, return "no".\n\n*) If `a = succ m` and `b = succ n`, then return the answer to "does `m = n`?"\n\nOur job now is to *prove* that this algorithm always gives the correct answer. The proof that\n`0 = 0` is `rfl`. The proof that `0 ≠ succ n` is `zero_ne_succ n`, and the proof\nthat `succ m ≠ 0` is `succ_ne_zero m`. The proof that if `h : m = n` then\n`succ m = succ n` is `rw [h]` and then `rfl`. This level is a proof of the one\nremaining job we have to do: if `a ≠ b` then `succ a ≠ succ b`.\n',
    hints: [
      'Start with `contrapose h`, to change the goal into its\n  contrapositive, namely a hypothesis of `succ m = succ n` and a goal of `m = n`.',
      'Can you take it from here? (note: if you try `contrapose h` again, it will\n  take you back to where you started!)',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'contrapose',
        doc: '# Summary',
      },
      {
        name: 'contrapose',
        doc: '# Summary',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`succ_ne_succ m n` is the proof that `m ≠ n → succ m ≠ succ n`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['intro hsucc', 'apply h', 'exact succ_inj hsucc'],
  },
  'nng:algorithm-8': {
    title: 'decide',
    story:
      "\nImplementing the algorithm for equality of naturals, and the proof that it is correct,\nlooks like this:\n\n```\ninstance instDecidableEq : DecidableEq ℕ\n| 0, 0 => isTrue <| by\n  show 0 = 0\n  rfl\n| succ m, 0 => isFalse <| by\n  show succ m ≠ 0\n  exact succ_ne_zero m\n| 0, succ n => isFalse <| by\n  show 0 ≠ succ n\n  exact zero_ne_succ n\n| succ m, succ n =>\n  match instDecidableEq m n with\n  | isTrue (h : m = n) => isTrue <| by\n    show succ m = succ n\n    rw [h]\n    rfl\n  | isFalse (h : m ≠ n) => isFalse <| by\n    show succ m ≠ succ n\n    exact succ_ne_succ m n h\n```\n\nThis Lean code is a formally verified algorithm for deciding equality\nbetween two naturals. I've typed it in already, behind the scenes.\nBecause the algorithm is formally verified to be correct, we can\nuse it in Lean proofs. You can run the algorithm with the `decide` tactic.\n",
    hints: [],
    conclusion: 'You can read more about the `decide` tactic under “New This Level” on the right.',
    unlocksTactics: [
      {
        name: 'decide',
        doc: '# Summary',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['decide'],
  },
  'nng:algorithm-9': {
    title: 'decide again',
    story:
      '\nWe gave a pretty unsatisfactory proof of `2 + 2 ≠ 5` earlier on; now give a nicer one.\n',
    hints: [],
    conclusion:
      "Congratulations! You've finished Algorithm World. These algorithms\nwill be helpful for you in Even-Odd World (when someone gets around to\nimplementing it).",
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['decide'],
  },
};
