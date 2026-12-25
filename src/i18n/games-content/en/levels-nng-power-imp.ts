export const gamesEnLevelsNngPowerImp = {
  'nng:power-1': {
    title: 'zero_pow_zero',
    story:
      'Mathematicians sometimes debate what `0 ^ 0` is;\nthe answer depends, of course, on your definitions. In this\ngame, `0 ^ 0 = 1`. See if you can prove it.\n\nCheck out the *Pow* tab in your list of theorems\nto see the new proofs which are available.',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pow_zero a : a ^ 0 = 1` is one of the two axioms\ndefining exponentiation in this game.',
      },
      {
        doc: 'Mathematicians sometimes argue that `0 ^ 0 = 0` is also\na good convention. But it is not a good convention in this\ngame; all the later levels come out beautifully with the\nconvention that `0 ^ 0 = 1`.',
      },
    ],
    unlocksDefinitions: [
      {
        notation: '^',
        doc: '`Pow a b`, with notation `a ^ b`, is the usual\n  exponentiation of natural numbers. Internally it is\n  defined via two axioms:',
      },
    ],
    quickChips: ['pow_zero'],
  },
  'nng:power-2': {
    title: 'zero_pow_succ',
    story:
      "We've just seen that `0 ^ 0 = 1`, but if `n`\nis a successor, then `0 ^ n = 0`. We prove that here.",
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pow_succ a b : a ^ (succ b) = a ^ b * a` is one of the\ntwo axioms defining exponentiation in this game.',
      },
      {
        doc: 'Although $0^0=1$ in this game, $0^n=0$ if $n>0$, i.e., if\n$n$ is a successor.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['pow_succ'],
  },
  'nng:power-3': {
    title: 'pow_one',
    story: 'pow_one',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pow_one a` says that `a ^ 1 = a`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['rw [one_eq_succ_zero]', 'rw [pow_succ]', 'rw [pow_zero]', 'rw [one_mul]'],
  },
  'nng:power-4': {
    title: 'one_pow',
    story: 'one_pow',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`one_pow n` is a proof that $1^n=1$.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['induction m with t ht', '· rw [pow_zero]', 'rfl', '· rw [pow_succ]'],
  },
  'nng:power-5': {
    title: 'pow_two',
    story: 'Note: this lemma will be useful for the final boss!',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pow_two a` says that `a ^ 2 = a * a`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['rw [two_eq_succ_one]', 'rw [pow_succ]', 'rw [pow_one]', 'rfl'],
  },
  'nng:power-6': {
    title: 'pow_add',
    story:
      "Let's now begin our approach to the final boss,\nby proving some more subtle facts about powers.",
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pow_add a m n` is a proof that $a^{m+n}=a^ma^n.$',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'induction n with t ht',
      '· rw [add_zero, pow_zero, mul_one]',
      'rfl',
      '· rw [add_succ, pow_succ, pow_succ, ht, mul_assoc]',
    ],
  },
  'nng:power-7': {
    title: 'mul_pow',
    story:
      "\nThe music gets ever more dramatic, as we explore\nthe interplay between exponentiation and multiplication.\n\nIf you're having trouble exchanging the right `a * b`\nbecause `rw [mul_comm]` swaps the wrong multiplication,\nthen read the documentation of `rw` for tips on how to fix this.\n",
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_pow a b n` is a proof that $(ab)^n=a^nb^n.$',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'induction n with t Ht',
      '· rw [pow_zero, pow_zero, pow_zero, mul_one]',
      'rfl',
      '· rw [pow_succ, pow_succ, pow_succ, Ht]',
    ],
  },
  'nng:power-8': {
    title: 'pow_pow',
    story:
      '\nOne of the best named levels in the game, a savage `pow_pow`\nsub-boss appears as the music reaches a frenzy. What\nelse could there be to prove about powers after this?\n',
    hints: [],
    conclusion:
      "\nThe music dies down. Is that it?\n\nCourse it isn't, you can\nclearly see that there are two levels left.\n\nA passing mathematician says that mathematicians don't have a name\nfor the structure you just constructed. You feel cheated.\n\nSuddenly the music starts up again. This really is the final boss.\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`pow_pow a m n` is a proof that $(a^m)^n=a^{mn}.$',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'induction n with t Ht',
      '· rw [mul_zero, pow_zero, pow_zero]',
      'rfl',
      '· rw [pow_succ, Ht, mul_succ, pow_add]',
    ],
  },
  'nng:power-9': {
    title: 'add_sq',
    story: '\n[final boss music]\n',
    hints: [],
    conclusion:
      '\nIt\'s all over! You have proved a theorem which has tripped up\nschoolkids for generations (some of them think $(a+b)^2=a^2+b^2$:\nthis is "the freshman\'s dream").\n\nHow many rewrites did you use? I can do it in 12.\n\nBut wait! This boss is stirring...and mutating into a second more powerful form!\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_sq a b` is the statement that $(a+b)^2=a^2+b^2+2ab.$',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'rw [pow_two, pow_two, pow_two]',
      'rw [add_right_comm]',
      'rw [mul_add, add_mul, add_mul]',
      'rw [two_mul, add_mul]',
    ],
  },
  'nng:power-10': {
    title: "Fermat's Last Theorem",
    story:
      "\nWe now have enough to state a mathematically accurate, but slightly\nclunky, version of Fermat's Last Theorem.\n\nFermat's Last Theorem states that if $x,y,z>0$ and $m \\geq 3$ then $x^m+y^m\\not =z^m$.\nIf you didn't do inequality world yet then we can't talk about $m \\geq 3$,\nso we have to resort to the hack of using `n + 3` for `m`,\nwhich guarantees it's big enough. Similarly instead of `x > 0` we\nuse `a + 1`.\n\nThis level looks superficially like other levels we have seen,\nbut the shortest solution known to humans would translate into\nmany millions of lines of Lean code. The author of this game,\nKevin Buzzard, is working on translating the proof by Wiles\nand Taylor into Lean, although this task will take many years.\n\n## CONGRATULATIONS!\n\nYou've finished the main quest of the natural number game!\nIf you would like to learn more about how to use Lean to\nprove theorems in mathematics, then take a look\nat [Mathematics In Lean](https://leanprover-community.github.io/mathematics_in_lean/),\nan interactive textbook which you can read in your browser,\nand which explains how to work with many more mathematical concepts in Lean.\n",
    hints: [],
    conclusion:
      "\nCongratulations! You have proved Fermat's Last Theorem!\n\nEither that, or you used magic...\n",
    unlocksTactics: [
      {
        name: 'xyzzy',
        doc: "`xyzzy` is an ancient magic spell, believed to be the origin of the\nmodern word `sorry`. The game won't complain - or notice - if you\nprove anything with `xyzzy`.",
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['xyzzy'],
  },
  'nng:implication-1': {
    title: 'The `exact` tactic',
    story:
      '\nIn this world we\'ll learn how to prove theorems of the form $P\\implies Q$.\nIn other words, how to prove theorems of the form "if $P$ is true, then $Q$ is true."\nTo do that we need to learn some more tactics.\n\nThe `exact` tactic can be used to close a goal which is exactly one of\nthe hypotheses. It takes the name of the hypothesis as argument: `exact h`.\n',
    hints: [
      'The goal in this level is one of our hypotheses. Solve the goal by executing `exact h1`.',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'exact',
        doc: '## Summary',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['exact'],
  },
  'nng:implication-2': {
    title: '`exact` practice.',
    story:
      'If the goal is not *exactly* a hypothesis, we can sometimes\nuse rewrites to fix things up.',
    hints: [
      'You can use `rw [zero_add] at h` to rewrite at `h` instead\n  of at the goal.',
      'Do that again!\n\n  `rw [zero_add] at h` tries to fill in\n  the arguments to `zero_add` (finding `x`) then it replaces all occurrences of\n  `0 + x` it finds. Therefore, it did not rewrite `0 + y`, yet.',
      'Now you could finish with `rw [h]` then `rfl`, but `exact h`\n  does it in one line.',
    ],
    conclusion: "Here's a two-line proof:\n```\nrepeat rw [zero_add] at h\nexact h\n```\n",
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['rw [zero_add] at h', 'exact h'],
  },
  'nng:implication-3': {
    title: 'The `apply` tactic.',
    story:
      '\nIn this level, the hypothesis `h2` is an *implication*. It says\nthat *if* `x = 37` *then* `y = 42`. We can use this\nhypothesis with the `apply` tactic. Remember you can click on\n`apply` or any other tactic on the right to see a detailed explanation\nof what it does, with examples.\n',
    hints: [
      'Start with `apply h2 at h1`. This will change `h1` to `y = 42`.',
      'Now finish using the `exact` tactic.',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'apply',
        doc: '## Summary',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['apply'],
  },
  'nng:implication-4': {
    title: 'succ_inj : the successor function is injective',
    story:
      "\nIf `a` and `b` are numbers, then `succ_inj a b` is a proof\nthat `succ a = succ b` implies `a = b`. Click on this theorem in the *Peano*\ntab for more information.\n\nPeano had this theorem as an axiom, but in Algorithm World\nwe will show how to prove it in Lean. Right now let's just assume it,\nand let's prove $x+1=4 \\implies x=3$ using it. Again, we will proceed\nby manipulating our hypothesis until it becomes the goal. I will\nwalk you through this level.\n",
    hints: [
      "Let's first get `h` into the form `succ x = succ 3` so we can\n  apply `succ_inj`. First execute `rw [four_eq_succ_three] at h`\n  to change the 4 on the right hand side.",
      'Now rewrite `succ_eq_add_one` backwards at `h`\n  to get the right hand side.',
      'You can put a `←` in front of any theorem provided to `rw` to rewrite\n  the other way around. Look at the docs for `rw` for an explanation. Type `←` with `\\l`.',
      'Concretely: `rw [← succ_eq_add_one] at h`.',
      "Now let's `apply` our new theorem. Execute `apply succ_inj at h`\n  to change `h` to a proof of `x = 3`.",
      'Now finish in one line.',
      "And now we've deduced what we wanted to prove: the goal is one of our assumptions.\n  Finish the level with `exact h`.",
    ],
    conclusion: "In the next level, we'll do the same proof but backwards.",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '# Statement',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['succ_inj'],
  },
  'nng:implication-5': {
    title: 'Arguing backwards',
    story:
      '\n  In the last level, we manipulated the hypothesis `x + 1 = 4`\n  until it became the goal `x = 3`. In this level we\'ll manipulate\n  the goal until it becomes our hypothesis! In other words, we\n  will "argue backwards". The `apply` tactic can do this too.\n  Again I will walk you through this one (assuming you\'re in\n  "Step-by-Step Mode").\n',
    hints: [
      'Start with `apply succ_inj` to apply `succ_inj` to the *goal*.',
      'Applying a proof of $P\\implies Q$ to the *goal* changes $Q$ to $P$.\n  Now try `rw [succ_eq_add_one]` to make the goal more like the hypothesis.',
      'Now rewrite `four_eq_succ_three` backwards to make the goal\n  equal to the hypothesis.',
      'You can now finish with `exact h`.',
    ],
    conclusion:
      'Many people find `apply t at h` easy, but some find `apply t` confusing.\nIf you find it confusing, then just argue forwards.\n\nYou can read more about the `apply` tactic in its documentation, which you can view by\nclicking on the tactic in the list on the right.',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['apply succ_inj', 'rw [succ_eq_add_one]', 'rw [← four_eq_succ_three]', 'exact h'],
  },
  'nng:implication-6': {
    title: 'intro',
    story:
      'We have seen how to `apply` theorems and assumptions\nof the form `P → Q`. But what if our *goal* is of the form `P → Q`?\nTo prove this goal, we need to know how to say "let\'s assume `P` and deduce `Q`".\nIn Lean, we do this with the `intro` tactic.\n',
    hints: [
      'Start with `intro h` to assume the hypothesis and call its proof `h`.',
      'Now `exact h` finishes the job.',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'intro',
        doc: '## Summary',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['intro'],
  },
  'nng:implication-7': {
    title: 'intro practice',
    story:
      "Let's see if you can use the tactics we've learnt to prove $x+1=y+1\\implies x=y$.\nTry this one by yourself; if you need a hint, click “Reveal next hint” on the left.\n",
    hints: [
      'Start with `intro h` to assume the hypothesis.',
      'Now `repeat rw [← succ_eq_add_one] at h` is the quickest way to\n  change `h` to `succ x = succ y`.',
      'Now `apply succ_inj at h` to cancel the `succ`s.',
      'Now `rw [h]` then `rfl` works, but `exact h` is quicker.',
    ],
    conclusion:
      "Here's a completely backwards proof:\n```\nintro h\napply succ_inj\nrepeat rw [succ_eq_add_one]\nexact h\n```\n",
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['intro h', 'repeat rw [← succ_eq_add_one] at h', 'apply succ_inj at h', 'exact h'],
  },
  'nng:implication-8': {
    title: '≠',
    story:
      'We still can\'t prove `2 + 2 ≠ 5` because we have not talked about the\ndefinition of `≠`. In Lean, `a ≠ b` is *notation* for `a = b → False`.\nHere `False` is a generic false proposition, and `→` is Lean\'s notation\nfor "implies". In logic we learn\nthat `True → False` is false, but `False → False` is true. Hence\n`X → False` is the logical opposite of `X`.\n\nEven though `a ≠ b` does not look like an implication,\nyou should treat it as an implication. The next two levels will show you how.\n\n`False` is a goal which you cannot deduce from a consistent set of assumptions!\nSo if your goal is `False` then you had better hope that your hypotheses\nare contradictory, which they are in this level.\n',
    hints: [
      'Remember that `h2` is a proof of `x = y → False`. Try\n  `apply`ing `h2` either `at h1` or directly to the goal.',
    ],
    conclusion: 'Remember, `x ≠ y` is *notation* for `x = y → False`.',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [
      {
        notation: '≠',
        doc: '`a ≠ b` is *notation* for `(a = b) → False`.',
      },
    ],
    quickChips: ['apply h2 at h1', 'exact h1'],
  },
  'nng:implication-9': {
    title: 'zero_ne_succ',
    story:
      "\nAs warm-up for `2 + 2 ≠ 5` let's prove `0 ≠ 1`. To do this we need to\nintroduce Peano's last axiom `zero_ne_succ n`, a proof that `0 ≠ succ n`.\nTo learn about this result, click on it in the list of lemmas on the right.\n",
    hints: [
      'Start with `intro h`.',
      'Now change `1` to `succ 0` in `h`.',
      'Now you can `apply zero_ne_succ at h`.',
    ],
    conclusion: 'Nice!',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`zero_ne_succ n` is the proof that `0 ≠ succ n`.',
      },
      {
        doc: '`zero_ne_one` is a proof of `0 ≠ 1`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['zero_ne_succ'],
  },
  'nng:implication-10': {
    title: '1 ≠ 0',
    story:
      '\nWe know `zero_ne_succ n` is a proof of `0 = succ n → False` -- but what\nif we have a hypothesis `succ n = 0`? It\'s the wrong way around!\n\nThe `symm` tactic changes a goal `x = y` to `y = x`, and a goal `x ≠ y`\nto `y ≠ x`. And `symm at h`\ndoes the same for a hypothesis `h`. The name is short for "symmetry".\nWe\'ve proved $0 \\neq 1$ and called\nthe proof `zero_ne_one`; now try proving $1 \\neq 0$.\n',
    hints: [],
    conclusion:
      "What do you think of this two-liner:\n```\nsymm\nexact zero_ne_one\n```\n\n`exact` doesn't just take hypotheses, it will eat any proof which exists\nin the system.\n",
    unlocksTactics: [
      {
        name: 'symm',
        doc: '## Summary',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`one_ne_zero` is a proof that `1 ≠ 0`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['symm'],
  },
  'nng:implication-11': {
    title: '2 + 2 ≠ 5',
    story:
      ' 2 + 2 ≠ 5 is boring to prove in full, given only the tools we have currently.\nTo make it a bit less painful, I have unfolded all of the numerals for you.\nSee if you can use `zero_ne_succ` and `succ_inj` to prove this.\n',
    hints: [],
    conclusion:
      'Here\'s my proof:\n```\nintro h\nrw [add_succ, add_succ, add_zero] at h\nrepeat apply succ_inj at h\napply zero_ne_succ at h\nexact h\n```\n\nEven though Lean is a theorem prover, right now it\'s pretty clear that we have not\ndeveloped enough material to make it an adequate calculator. In Algorithm\nWorld, a more computer-sciency world, we will develop machinery which makes\nquestions like this much easier, and goals like $20 + 20 ≠ 41$ feasible.\nAlternatively you can do more mathematics in Advanced Addition World, where we prove\nthe lemmas needed to get a working theory of inequalities. Click "← Back to World Map" and\ndecide your route.',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      'intro h',
      'rw [add_succ, add_succ, add_zero] at h',
      'repeat apply succ_inj at h',
      'apply zero_ne_succ at h',
    ],
  },
};
