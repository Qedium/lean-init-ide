export const gamesEnLevelsNngOrder = {
  'nng:advaddition-1': {
    title: 'add_right_cancel',
    story:
      'In this world I will mostly leave you on your own.\n\n`add_right_cancel a b n` is the theorem that $a+n=b+n\\implies a=b$.\n',
    hints: ['Start with induction on `n`.'],
    conclusion: 'Nice!',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_right_cancel a b n` is the theorem that $a+n=b+n \\implies a=b.$',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['induction n with d hd', 'intro h', 'repeat rw [add_zero] at h', 'exact h'],
  },
  'nng:advaddition-2': {
    title: 'add_left_cancel',
    story:
      '`add_left_cancel a b n` is the theorem that $n+a=n+b\\implies a=b$.\nYou can prove it by induction on `n` or you can deduce it from `add_right_cancel`.\n',
    hints: [],
    conclusion:
      'How about this for a proof:\n```\nrepeat rw [add_comm n]\nexact add_right_cancel a b n\n```\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_left_cancel a b n` is the theorem that $n+a=n+b \\implies a=b.$',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['repeat rw [add_comm n]', 'intro h', 'apply add_right_cancel at h', 'exact h'],
  },
  'nng:advaddition-3': {
    title: 'add_left_eq_self',
    story: '\n`add_left_eq_self x y` is the theorem that $x + y = y\\implies x=0.$\n',
    hints: [],
    conclusion:
      'Did you use induction on `y`?\nHere\'s a two-line proof of `add_left_eq_self` which uses `add_right_cancel`.\nIf you want to inspect it, you can switch to "Free Editor Mode" at the top of the center pane\nand then paste the proof and move your cursor around it\nto see the hypotheses and goal at any given point\n(although you\'ll lose your own proof this way). Click "Step-by-Step Mode" to switch back.\n```\nnth_rewrite 2 [← zero_add y]\nexact add_right_cancel x 0 y\n```\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_left_eq_self x y` is the theorem that $x + y = y \\implies x=0.$',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['intro h', 'exact add_right_cancel x 0 y (by rw [h, zero_add])'],
  },
  'nng:advaddition-4': {
    title: 'add_right_eq_self',
    story:
      "`add_right_eq_self x y` is the theorem that $x + y = x\\implies y=0.$\nTwo ways to do it spring to mind; I'll mention them when you've solved it.\n",
    hints: [],
    conclusion:
      "Here's a proof using `add_left_eq_self`:\n```\nrw [add_comm]\nintro h\napply add_left_eq_self at h\nexact h\n```\n\nand here's an even shorter one using the same idea:\n```\nrw [add_comm]\nexact add_left_eq_self y x\n```\n\nAlternatively you can just prove it by induction on `x`:\n\n```\ninduction x with d hd\nintro h\nrw [zero_add] at h\nexact h\nintro h\nrw [succ_add] at h\napply succ_inj at h\napply hd at h\nexact h\n```\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_right_eq_self x y` is the theorem that $x + y = x \\implies y=0.$',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['rw [add_comm]', 'exact add_left_eq_self y x'],
  },
  'nng:advaddition-5': {
    title: 'add_right_eq_zero',
    story:
      "The next result we'll need in `≤` World is that if `a + b = 0` then `a = 0` and `b = 0`.\nLet's prove one of these facts in this level, and the other in the next.\n\n## A new tactic: `cases`\n\nThe `cases` tactic will split an object or hypothesis up into the possible ways\nthat it could have been created.\n\nFor example, sometimes you want to deal with the two cases `b = 0` and `b = succ d` separately,\nbut don't need the inductive hypothesis `hd` that comes with `induction b with d hd`.\nIn this situation you can use `cases b with d` instead. There are two ways to make\na number: it's either zero or a successor. So you will end up with two goals, one\nwith `b = 0` and one with `b = succ d`.\n\nAnother example: if you have a hypothesis `h : False` then you are done, because a false statement implies\nany statement. Here `cases h` will close the goal, because there are *no* ways to\nmake a proof of `False`! So you will end up with no goals, meaning you have proved everything.\n\n",
    hints: [
      'Here we want to deal with the cases `b = 0` and `b ≠ 0` separately,\n  so start with `cases b with d`.',
    ],
    conclusion: 'Well done!',
    unlocksTactics: [
      {
        name: 'cases',
        doc: '## Summary',
      },
    ],
    unlocksTheorems: [
      {
        doc: 'A proof that $a+b=0 \\implies a=0$.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['cases'],
  },
  'nng:advaddition-6': {
    title: 'add_left_eq_zero',
    story:
      'You can just mimic the previous proof to do this one -- or you can figure out a way\nof using it.\n',
    hints: [],
    conclusion:
      'How about this for a proof:\n\n```\nrw [add_comm]\nexact add_right_eq_zero b a\n```\n\nThat\'s the end of Advanced Addition World! You\'ll need these theorems\nfor the next world, `≤` World. Click "← Back to World Map" to access it.\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: 'A proof that $a+b=0 \\implies b=0$.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['rw [add_comm]', 'exact add_right_eq_zero b a'],
  },
  'nng:le-1': {
    title: 'The `use` tactic',
    story:
      '\n`a ≤ b` is *notation* for `∃ c, b = a + c`. This "backwards E"\nmeans "there exists". So `a ≤ b` means that there exists\na number `c` such that `b = a + c`. This definition works\nbecause there are no negative numbers in this game.\n\nTo *prove* an "exists" statement, use the `use` tactic.\nLet\'s see an example.\n',
    hints: [
      'The reason `x ≤ x` is because `x = x + 0`.\n  So you should start this proof with `use 0`.',
      'You can probably take it from here.',
    ],
    conclusion: '',
    unlocksTactics: [
      {
        name: 'use',
        doc: '## Summary',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`le_refl x` is a proof of `x ≤ x`.',
      },
    ],
    unlocksDefinitions: [
      {
        notation: '≤',
        doc: '`a ≤ b` is *notation* for `∃ c, b = a + c`.',
      },
    ],
    quickChips: ['use'],
  },
  'nng:le-2': {
    title: '0 ≤ x',
    story: '\nTo solve this level, you need to `use` something such that `x = 0 + _`.\n',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`zero_le x` is a proof that `0 ≤ x`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['use x', 'rw [zero_add]', 'rfl'],
  },
  'nng:le-3': {
    title: 'x ≤ succ x',
    story:
      "If you `use` the wrong number, you get stuck with a goal you can't prove.\nWhat number will you `use` here?",
    hints: [],
    conclusion:
      "\nHere's a two-liner:\n```\nuse 1\nexact succ_eq_add_one x\n```\n\nThis works because `succ_eq_add_one x` is a proof of `succ x = x + 1`.\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_succ_self x` is a proof that `x ≤ succ x`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['use 1', 'rw [succ_eq_add_one]', 'rfl'],
  },
  'nng:le-4': {
    title: 'x ≤ y and y ≤ z implies x ≤ z',
    story:
      '\nIn this level, we see inequalities as *hypotheses*. We have not seen this before.\nThe `cases` tactic can be used to take `hxy` apart.\n',
    hints: [
      'Start with `cases hxy with a ha`.',
      'Now `ha` is a proof that `y = x + {a}`, and `hxy` has vanished. Similarly, you can destruct\n  `hyz` into its parts with `cases hyz with b hb`.',
      'Now you need to figure out which number to `use`. See if you can take it from here.',
    ],
    conclusion:
      '\nA passing mathematician remarks that with reflexivity and transitivity out of the way,\nyou have proved that `≤` is a *preorder* on `ℕ`.\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_trans x y z` is a proof that if `x ≤ y` and `y ≤ z` then `x ≤ z`.\nMore precisely, it is a proof that `x ≤ y → (y ≤ z → x ≤ z)`. In words,\nIf $x \\le y$ then (pause) if $y \\le z$ then $x \\le z$.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['cases hxy with a ha', 'cases hyz with b hb', 'use a + b', 'rw [hb, ha]'],
  },
  'nng:le-5': {
    title: 'x ≤ 0 → x = 0',
    story:
      '\nIt\'s "intuitively obvious" that there are no numbers less than zero,\nbut to prove it you will need a result which you showed in advanced\naddition world.\n',
    hints: [
      "You want to use `add_right_eq_zero`, which you already\n  proved, but you'll have to start with `symm at` your hypothesis.",
    ],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_zero x` is a proof of the implication `x ≤ 0 → x = 0`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['cases hx with y hy', 'symm at hy', 'apply add_right_eq_zero at hy', 'exact hy'],
  },
  'nng:le-6': {
    title: 'x ≤ y and y ≤ x implies x = y',
    story:
      "\nThis level asks you to prove *antisymmetry* of $\\leq$.\nIn other words, if $x \\leq y$ and $y \\leq x$ then $x = y$.\nIt's the trickiest one so far. Good luck!\n",
    hints: [],
    conclusion:
      "\nHere's my proof:\n```\ncases hxy with a ha\ncases hyx with b hb\nrw [ha]\nrw [ha, add_assoc] at hb\nsymm at hb\napply add_right_eq_self at hb\napply add_right_eq_zero at hb\nrw [hb, add_zero]\nrfl\n```\n\nA passing mathematician remarks that with antisymmetry as well,\nyou have proved that `≤` is a *partial order* on `ℕ`.\n\nThe boss level of this world is to prove\nthat `≤` is a total order. Let's learn two more easy tactics\nfirst.\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_antisymm x y` is a proof that if `x ≤ y` and `y ≤ x` then `x = y`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'cases hxy with a ha',
      'cases hyx with b hb',
      'rw [ha]',
      'rw [ha, add_assoc] at hb',
    ],
  },
  'nng:le-7': {
    title: 'Dealing with `or`',
    story:
      '\nTotality of `≤` is the boss level of this world, and it\'s coming up next. It says that\nif `a` and `b` are naturals then either `a ≤ b` or `b ≤ a`.\nBut we haven\'t talked about `or` at all. Here\'s a run-through.\n\n1) The notation for "or" is `∨`. You won\'t need to type it, but you can\ntype it with `\\or`.\n\n2) If you have an "or" statement in the *goal*, then two tactics make\nprogress: `left` and `right`. But don\'t choose a direction unless your\nhypotheses guarantee that it\'s the correct one.\n\n3) If you have an "or" statement as a *hypothesis* `h`, then\n`cases h with h1 h2` will create two goals, one where you went left,\nand the other where you went right.\n',
    hints: [
      "We don't know whether to go left or right yet. So start with `cases h with hx hy`.",
      'Now we can prove the `or` statement by proving the statement on the right,\n  so use the `right` tactic.',
      'This time, use the `left` tactic.',
    ],
    conclusion: '\nReady for the boss level of this world?\n',
    unlocksTactics: [
      {
        name: 'left',
        doc: '# Summary\nThe `left` tactic changes a goal of `P ∨ Q` into a goal of `P`.\nUse it when your hypotheses guarantee that the reason that `P ∨ Q`\nis true is because in fact `P` is true.',
      },
      {
        name: 'right',
        doc: '# Summary\nThe `right` tactic changes a goal of `P ∨ Q` into a goal of `Q`.\nUse it when your hypotheses guarantee that the reason that `P ∨ Q`\nis true is because in fact `Q` is true.',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['left', 'right'],
  },
  'nng:le-8': {
    title: 'x ≤ y or y ≤ x',
    story:
      "\nThis is I think the toughest level yet. Tips: if `a` is a number\nthen `cases a with b` will split into cases `a = 0` and `a = succ b`.\nAnd don't go left or right until your hypotheses guarantee that\nyou can prove the resulting goal!\n\nI've left hidden hints; if you need them,\nclick “Reveal next hint” on the left.\n",
    hints: [
      'Start with `induction y with d hd`.',
      'Try `cases hd with h1 h2`.',
      'Now `cases h2 with e he`.',
      "You still don't know which way to go, so do `cases e with a`.",
    ],
    conclusion:
      "\nVery well done.\n\nA passing mathematician remarks that with you've just proved that `ℕ` is totally\nordered.\n\nThe final few levels in this world are much easier.\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_total x y` is a proof that `x ≤ y` or `y ≤ x`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['induction y with d hd', 'right', 'exact zero_le x', 'cases hd with h1 h2'],
  },
  'nng:le-9': {
    title: 'succ x ≤ succ y → x ≤ y',
    story:
      "\nWe've proved that `x ≤ 0` implies `x = 0`. The last two levels\nin this world will prove which numbers are `≤ 1` and `≤ 2`.\nThis lemma will be helpful for them.\n",
    hints: [],
    conclusion:
      "\nHere's my proof:\n```\ncases hx with d hd\nuse d\nrw [succ_add] at hd\napply succ_inj at hd\nexact hd\n```\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_of_succ_le_succ x y` is a proof that if `succ x ≤ succ y` then `x ≤ y`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['cases hx with d hd', 'use d', 'rw [succ_add] at hd', 'apply succ_inj at hd'],
  },
  'nng:le-10': {
    title: 'x ≤ 1',
    story:
      "\nWe've seen `le_zero`, the proof that if `x ≤ 0` then `x = 0`.\nNow we'll prove that if `x ≤ 1` then `x = 0` or `x = 1`.\n",
    hints: [],
    conclusion:
      "\nHere's my proof:\n```\ncases x with y\nleft\nrfl\nrw [one_eq_succ_zero] at hx ⊢\napply le_of_succ_le_succ at hx\napply le_zero at hx\nrw [hx]\nright\nrfl\n```\n\nThe `⊢` in `at hx ⊢` stands for the goal, so that line rewrites\nin `hx` and in the goal at the same time. Type `⊢` with `\\|-`.\n\nIf you solved this level then you should be fine with the next level!\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_one x` is a proof that if `x ≤ 1` then `x = 0` or `x = 1`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['cases x with y', 'left', 'rfl', 'rw [one_eq_succ_zero] at hx ⊢'],
  },
  'nng:le-11': {
    title: 'le_two',
    story:
      "\nWe'll need this lemma to prove that two is prime!\n\nYou'll need to know that `∨` is right associative. This means that\n`x = 0 ∨ x = 1 ∨ x = 2` actually means `x = 0 ∨ (x = 1 ∨ x = 2)`.\nThis affects how `left` and `right` work.\n",
    hints: [],
    conclusion:
      '\nNice!\n\nThe next step in the development of order theory is to develop\nthe theory of the interplay between `≤` and multiplication.\nIf you\'ve already done Multiplication World, you\'re now ready for\nAdvanced Multiplication World. Click "← Back to World Map" to access it.\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`le_two x` is a proof that if `x ≤ 2` then `x = 0` or `x = 1` or `x = 2`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['cases x with y', 'left', 'rfl', 'cases y with z'],
  },
};
