export const gamesEnLevelsNngCore = {
  'nng:tutorial-1': {
    title: 'The rfl tactic',
    story:
      '\n# Read this first\n\nEach level in this game involves proving a mathematical theorem (the "Goal").\nThe goal will be a statement about *numbers*. Some numbers in this game have known values.\nThose numbers have names like $37$. Other numbers will be secret. They\'re called things\nlike $x$ and $q$. We know $x$ is a number, we just don\'t know which one.\n\nIn this first level we\'re going to prove the theorem that $37x + q = 37x + q$.\nYou can see `x q : ℕ` in the *Objects* below, which means that `x` and `q`\nare numbers.\n\nWe solve goals in Lean using *Tactics*, and the first tactic we\'re\ngoing to learn is called `rfl`, which proves all theorems of the form $X = X$.\nThe name is short for "reflexivity".\n\nProve that $37x+q=37x+q$ by executing the `rfl` tactic.\n',
    hints: [
      'In order to use the tactic `rfl` you can enter it in the text box\n  under the goal and hit "Apply Step".',
    ],
    conclusion:
      '\nCongratulations! You completed your first verified proof!\n\nRemember that `rfl` is a *tactic*. If you ever want information about the `rfl` tactic,\nyou can click on `rfl` in the list of tactics on the right.\n\nNow click on "Next" to learn about the `rw` tactic.\n',
    unlocksTactics: [
      {
        name: 'rfl',
        doc: '## Summary',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['rfl'],
  },
  'nng:tutorial-2': {
    title: 'The rw tactic',
    story:
      '\nIn this level the *goal* is $2y=2(x+7)$ but to help us we\nhave an *assumption* `h` saying that $y = x + 7$. Check that you can see `h` in\nyour list of assumptions. Lean thinks of `h` as being a secret proof of the\nassumption, rather like `x` is a secret number.\n\nBefore we can use `rfl`, we have to "substitute in for $y$".\nWe do this in Lean by *rewriting* the goal with `h`,\nusing the `rw` tactic. The name is short for "rewrite".\n',
    hints: [
      'First execute `rw [h]` to replace the `y` with `x + 7`.',
      'Can you take it from here? Click “Reveal next hint” if you need a nudge.',
      'Now `rfl` will work.',
    ],
    conclusion: "You now know enough tactics to prove `2 + 2 = 4`! Let's begin the journey.\n",
    unlocksTactics: [
      {
        name: 'rw',
        doc: '## Summary',
      },
      {
        name: 'repeat',
        doc: '## Summary',
      },
      {
        name: 'nth_rewrite',
        doc: '## Summary',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['rw'],
  },
  'nng:tutorial-3': {
    title: 'Numbers',
    story:
      "\n## The birth of number.\n\nNumbers in Lean are defined by two rules.\n\n* `0` is a number.\n* If `n` is a number, then the *successor* `succ n` of `n` is a number.\n\nThe successor of `n` means the number after `n`. Let's learn to\ncount, and name a few small numbers.\n\n## Counting to four.\n\n`0` is a number, so `succ 0` is a number. Let's call this new number `1`.\nSimilarly let's define `2 = succ 1`, `3 = succ 2` and `4 = succ 3`.\nThis gives us plenty of numbers to be getting along with.\n\nThe *proof* that `2 = succ 1` is called `two_eq_succ_one`.\nCheck out \"Unlocked Lemmas\" on the right\nfor this and other proofs.\n\nLet's prove that $2$ is the number after the number after zero.\n",
    hints: [
      'Start with `rw [two_eq_succ_one]` to begin to break `2` down into its definition.',
      'Can you take it from here?',
      'Next turn `1` into `succ 0` with `rw [one_eq_succ_zero]`.',
      'Now finish the job with `rfl`.',
    ],
    conclusion:
      '\nNote that you can do `rw [two_eq_succ_one, one_eq_succ_zero]`\nand then `rfl` to solve this level in two lines.\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`one_eq_succ_zero` is a proof of `1 = succ 0`.',
      },
      {
        doc: '`two_eq_succ_one` is a proof of `2 = succ 1`.',
      },
      {
        doc: '`three_eq_succ_two` is a proof of `3 = succ 2`.',
      },
      {
        doc: '`four_eq_succ_three` is a proof of `4 = succ 3`.',
      },
    ],
    unlocksDefinitions: [
      {
        notation: 'ℕ',
        doc: '`ℕ` is the natural numbers, just called "numbers" in this game. It\'s\ndefined via two rules:',
      },
    ],
    quickChips: ['one_eq_succ_zero', 'two_eq_succ_one', 'three_eq_succ_two', 'four_eq_succ_three'],
  },
  'nng:tutorial-4': {
    title: 'Rewriting backwards',
    story:
      "\nIf `h` is a proof of `X = Y` then `rw [h]` will\nturn `X`s into `Y`s. But what if we want to\nturn `Y`s into `X`s? To tell the `rw` tactic\nwe want this, we use a left arrow `←`. Type\n`\\l` and then hit the space bar to get this arrow.\n\nLet's prove that $2$ is the number after the number\nafter $0$ again, this time by changing `succ (succ 0)`\ninto `2`.\n",
    hints: [
      'Try `rw [← one_eq_succ_zero]` to change `succ 0` into `1`.',
      'Can you now change the goal into `2 = 2`?',
      'Now `rw [← two_eq_succ_one]` will change `succ 1` into `2`.',
    ],
    conclusion:
      "\nWhy did we not just define `succ n` to be `n + 1`? Because we have not\neven *defined* addition yet! We'll do that in the next level.\n",
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['rw [← one_eq_succ_zero]', 'rw [← two_eq_succ_one]', 'rfl'],
  },
  'nng:tutorial-5': {
    title: 'Adding zero',
    story:
      "\nWe'd like to prove `2 + 2 = 4` but right now\nwe can't even *state* it\nbecause we haven't yet defined addition.\n\n## Defining addition.\n\nHow are we going to add $37$ to an arbitrary number $x$? Well,\nthere are only two ways to make numbers in this game: $0$\nand successors. So to define `37 + x` we will need\nto know what `37 + 0` is and what `37 + succ x` is.\nLet's start with adding `0`.\n\n### Adding 0\n\nTo make addition agree with our intuition, we should *define* `37 + 0`\nto be `37`. More generally, we should define `a + 0` to be `a` for\nany number `a`. The name of this proof in Lean is `add_zero a`.\nFor example `add_zero 37` is a proof of `37 + 0 = 37`,\n`add_zero x` is a proof of `x + 0 = x`, and `add_zero` is a proof\nof `? + 0 = ?`.\n\nWe write `add_zero x : x + 0 = x`, so `proof : statement`.\n",
    hints: [
      '`rw [add_zero]` will change `b + 0` into `b`.',
      'Now `rw [add_zero]` will change `c + 0` into `c`.',
    ],
    conclusion:
      'Those of you interested in speedrunning the game may want to know\nthat `repeat rw [add_zero]` will do both rewrites at once.\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_zero a` is a proof that `a + 0 = a`.',
      },
    ],
    unlocksDefinitions: [
      {
        notation: '+',
        doc: '`Add a b`, with notation `a + b`, is\nthe usual sum of natural numbers. Internally it is defined\nvia the following two hypotheses:',
      },
    ],
    quickChips: ['add_zero'],
  },
  'nng:tutorial-6': {
    title: 'Precision rewriting',
    story:
      "\n## Precision rewriting\n\nIn the last level, there was `b + 0` and `c + 0`,\nand `rw [add_zero]` changed the first one it saw,\nwhich was `b + 0`. Let's learn how to tell Lean\nto change `c + 0` first by giving `add_zero` an\nexplicit input.\n",
    hints: [
      'Try `rw [add_zero c]`.',
      '`add_zero c` is a proof of `c + 0 = c` so that was what got rewritten.\n  You can now change `b + 0` to `b` with `rw [add_zero]` or `rw [add_zero b]`. You\n  can usually stick to `rw [add_zero]` unless you need real precision.',
    ],
    conclusion: "\nLet's now learn about Peano's second axiom for addition, `add_succ`.\n",
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: ['rw [add_zero c]', 'rw [add_zero]', 'rfl'],
  },
  'nng:tutorial-7': {
    title: 'add_succ',
    story:
      "\nEvery number in Lean is either $0$ or a successor. We know how to add $0$,\nbut we need to figure out how to add successors. Let's say we already know\nthat `37 + d = q`. What should the answer to `37 + succ d` be? Well,\n`succ d` is one bigger than `d`, so `37 + succ d` should be `succ q`,\nthe number one bigger than `q`. More generally `x + succ d` should\nbe `succ (x + d)`. Let's add this as a lemma.\n\n* `add_succ x d : x + succ d = succ (x + d)`\n\nIf you ever see `... + succ ...` in your goal, `rw [add_succ]` is\nnormally a good idea.\n\nLet's now prove that `succ n = n + 1`. Figure out how to get `+ succ` into\nthe picture, and then `rw [add_succ]`. Switch between the `+` (addition) and\n`012` (numerals) tabs under \"Theorems\" on the right to\nsee which proofs you can rewrite.\n",
    hints: [
      'Start by unravelling the `1`.',
      '`rw [one_eq_succ_zero]` will do this.',
      'Now you can `rw [add_succ]`',
      'And now `rw [add_zero]`',
      'And finally `rfl`.',
    ],
    conclusion: '[dramatic music]. Now are you ready to face the first boss of the game?',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_succ a b` is the proof of `a + succ b = succ (a + b)`.',
      },
      {
        doc: '`succ_eq_add_one n` is the proof that `succ n = n + 1`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['add_succ'],
  },
  'nng:tutorial-8': {
    title: '2+2=4',
    story:
      ' Good luck!\n\n  One last hint. If `h : X = Y` then `rw [h]` will change *all* `X`s into `Y`s.\n  If you only want to change one of them, say the 3rd one, then use\n  `nth_rewrite 3 [h]`.\n',
    hints: [
      '`nth_rewrite 2 [two_eq_succ_one]` is I think quicker than `rw [two_eq_succ_one]`.',
      'Now you can `rw [add_succ]`',
    ],
    conclusion:
      '\nHere is an example proof of 2+2=4 showing off various techniques.\n\n```lean\nnth_rewrite 2 [two_eq_succ_one] -- only change the second `2` to `succ 1`.\nrw [add_succ]\nrw [one_eq_succ_zero]\nrw [add_succ, add_zero] -- two rewrites at once\nrw [← three_eq_succ_two] -- change `succ 2` to `3`\nrw [← four_eq_succ_three]\nrfl\n```\n\nOptional extra: you can run this proof yourself. Switch the game into "Free Editor Mode" by clicking\nthe button at the top of the center pane. You can now see your proof\nwritten as several lines of code. Move your cursor between lines to see\nthe goal state at any point. Now cut and paste your code elsewhere if you\nwant to save it, and paste the above proof in instead. Move your cursor\naround to investigate. When you\'ve finished, click "Step-by-Step Mode"\nto return.\n\nYou have finished tutorial world!\nClick "← Back to World Map" to go back to the\noverworld, and select Addition World, where you will learn\nabout the `induction` tactic.\n',
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      'rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero, add_succ, add_succ, add_zero]',
    ],
  },
  'nng:addition-1': {
    title: 'zero_add',
    story:
      '\nIn this level we\'re going to prove that $0+n=n$, where $n$ is a secret natural number.\n\nWait, don\'t we already know that? No! We know that $n+0=n$, but that\'s `add_zero`.\nThis is `zero_add`, which is different.\n\nThe difficulty with proving `0 + n = n` is that we do not have a *formula* for\n`0 + n` in general, we can only use `add_zero` and `add_succ` once\nwe know whether `n` is `0` or a successor. The `induction` tactic splits into these two cases.\n\nThe base case will require us to prove `0 + 0 = 0`, and the inductive step\nwill ask us to show that if `0 + d = d` then `0 + succ d = succ d`. Because\n`0` and successor are the only way to make numbers, this will cover all the cases.\n\nSee if you can do your first induction proof in Lean.\n\n(By the way, if you are still in "Free Editor Mode" from the last world, you can swap\nback to "Step-by-Step Mode" using the mode toggle at the top of the center pane.)\n',
    hints: [
      'You can start a proof by induction on `n` by typing:\n  `induction n with d hd`.',
      'Now you have two goals. Once you proved the first, you will jump to the second one.\n    This first goal is the base case $n = 0$.\n\n    Recall that you can rewrite the proof of any lemma which is visible\n    in your inventory, or of any assumption displayed above the goal,\n    as long as it is of the form `X = Y`.',
      'try rewriting `add_zero`.',
      'Now for the second goal. Here you have the induction hypothesis\n    `hd : 0 + d = d`, and you need to prove that `0 + succ d = succ d`.',
      'Use `add_succ`.',
      'At this point you see the term `0 + d`, so you can use the\n    induction hypothesis with `rw [hd]`.',
    ],
    conclusion:
      "\n  This lemma would have been easy if we had known that `x + y = y + x`. That theorem\n  is called `add_comm` and it is *true*, but unfortunately its proof *uses* both\n  `add_zero` and `zero_add`!\n\n  Let's continue on our journey to `add_comm`, the proof of `x + y = y + x`.\n",
    unlocksTactics: [
      {
        name: 'induction',
        doc: '## Summary',
      },
    ],
    unlocksTheorems: [
      {
        doc: '`zero_add n` is the proof of `0 + n = n`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['induction'],
  },
  'nng:addition-2': {
    title: 'succ_add',
    story:
      "\nOh no! On the way to `add_comm`, a wild `succ_add` appears. `succ_add a b`\nis the proof that `(succ a) + b = succ (a + b)` for `a` and `b` numbers.\nThis result is what's standing in the way of `x + y = y + x`. Again\nwe have the problem that we are adding `b` to things, so we need\nto use induction to split into the cases where `b = 0` and `b` is a successor.\n",
    hints: [
      'You might want to think about whether induction\n  on `a` or `b` is the best idea.',
      "Note that `succ a + d` means `(succ a) + d`. Put your cursor\n  on any `succ` in the goal or assumptions to see what exactly it's eating.",
    ],
    conclusion: '\nWell done! You now have enough tools to tackle the main boss of this world.\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`succ_add a b` is a proof that `succ a + b = succ (a + b)`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['induction b with d hd', '· rw [add_zero]', 'rw [add_zero]', 'rfl'],
  },
  'nng:addition-3': {
    title: 'add_comm (level boss)',
    story:
      '\n[boss battle music]\n\nLook in your inventory to see the proofs you have available.\nThese should be enough.\n',
    hints: ["Induction on `a` or `b` -- it's all the same in this one."],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_comm a b` is a proof of `a + b = b + a`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'induction b with d hd',
      '· rw [add_zero, zero_add]',
      'rfl',
      '· rw [add_succ, succ_add, hd]',
    ],
  },
  'nng:addition-4': {
    title: 'add_assoc (associativity of addition)',
    story:
      "\n  We've been adding up two numbers; in this level we will add up three.\n\n  What does $x+y+z$ *mean*? It could either mean $(x+y)+z$, or it\n  could mean $x+(y+z)$. In Lean, $x+y+z$ means $(x+y)+z$.\n\n  But why do we care which one it means; $(x+y)+z$ and $x+(y+z)$ are *equal*!\n\n  That's true, but we didn't prove it yet. Let's prove it now by induction.\n",
    hints: [
      "Remember that when Lean writes `a + b + c`, it means `(a + b) + c`.\n  If you are not sure where the brackets are in an expression, just hover\n  your cursor over it and look at what gets highlighted. For example,\n  hover over both `+` symbols on the left hand side of the goal and\n  you'll see where the invisible brackets are.",
    ],
    conclusion:
      "\nA passing mathematician congratulates you on proving that naturals\nare an additive commutative monoid.\n\nLet's practice using `add_assoc` and `add_comm` in one more level,\nbefore we leave addition world.\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_assoc a b c` is a proof\nthat `(a + b) + c = a + (b + c)`. Note that in Lean `(a + b) + c` prints\nas `a + b + c`, because the notation for addition is defined to be left\nassociative.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'induction c with d hd',
      '· rw [add_zero, add_zero]',
      'rfl',
      '· rw [add_succ, add_succ, hd, add_succ]',
    ],
  },
  'nng:addition-5': {
    title: 'add_right_comm',
    story:
      "\n`add_comm b c` is a proof that `b + c = c + b`. But if your goal\nis `a + b + c = a + c + b` then `rw [add_comm b c]` will not\nwork! Because the goal means `(a + b) + c = (a + c) + b` so there\nis no `b + c` term *directly* in the goal.\n\nUse associativity and commutativity to prove `add_right_comm`.\nYou don't need induction. `add_assoc` moves brackets around,\nand `add_comm` moves variables around.\n\nRemember that you can do more targeted rewrites by\nadding explicit variables as inputs to theorems. For example `rw [add_comm b]`\nwill only do rewrites of the form `b + ? = ? + b`, and `rw [add_comm b c]`\nwill only do rewrites of the form `b + c = c + b`.\n",
    hints: [],
    conclusion:
      '\nYou\'ve now seen all the tactics you need to beat the final boss of the game.\nYou can begin the journey towards this boss by entering Multiplication World.\n\nOr you can go off the beaten track and learn some new tactics in Implication\nWorld. These tactics let you prove more facts about addition, such as\nhow to deduce `a = 0` from `x + a = x`.\n\nClick "← Back to World Map" and make your choice.\n',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_right_comm a b c` is a proof that `(a + b) + c = (a + c) + b`',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['rw [add_assoc]', 'rw [add_comm b, add_assoc]', 'rfl'],
  },
  'nng:multiplication-1': {
    title: 'mul_one',
    story:
      '\n\nSee the new "*" tab in your lemmas, containing `mul_zero` and `mul_succ`.\nRight now these are the only facts we know about multiplication.\nLet\'s prove nine more.\n\nLet\'s start with a warm-up: no induction needed for this one,\nbecause we know `1` is a successor.\n',
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_zero m` is the proof that `m * 0 = 0`.',
      },
      {
        doc: '`mul_succ a b` is the proof that `a * succ b = a * b + a`.',
      },
      {
        doc: '`mul_one m` is the proof that `m * 1 = m`.',
      },
    ],
    unlocksDefinitions: [
      {
        notation: '*',
        doc: '`Mul a b`, with notation `a * b`, is the usual\n  product of natural numbers. Internally it is\n  via two axioms:',
      },
    ],
    quickChips: ['mul_zero', 'mul_succ'],
  },
  'nng:multiplication-2': {
    title: 'zero_mul',
    story:
      "\nOur first challenge is `mul_comm x y : x * y = y * x`,\nand we want to prove it by induction. The zero\ncase will need `mul_zero` (which we have)\nand `zero_mul` (which we don't), so let's\nstart with this.\n",
    hints: ['You should start with `induction`.'],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`zero_mul m` is the proof that `0 * m = 0`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['induction m with d hd', '· rw [mul_zero]', 'rfl', '· rw [mul_succ]'],
  },
  'nng:multiplication-3': {
    title: 'succ_mul',
    story:
      "\nSimilarly we have `mul_succ`\nbut we're going to need `succ_mul` (guess what it says -- maybe you\nare getting the hang of Lean's naming conventions).\n\nThe last level from addition world might help you in this level.\nIf you can't remember what it is, you can go back to the\nhome screen by clicking the house icon and then taking a look.\nYou won't lose any progress.\n",
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`succ_mul a b` is the proof that `succ a * b = a * b + b`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['induction b with d hd', '· rw [mul_zero]', 'rw [mul_zero]', 'rw [add_zero]'],
  },
  'nng:multiplication-4': {
    title: 'mul_comm',
    story:
      "\nThe first sub-boss of Multiplication World is `mul_comm x y : x * y = y * x`.\n\nWhen you've proved this theorem we will have \"spare\" proofs\nsuch as `zero_mul`, which is now easily deducible from `mul_zero`.\nBut we'll keep hold of these proofs anyway, because it's convenient\nto have exactly the right tool for a job.\n",
    hints: [],
    conclusion: '',
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_comm` is the proof that multiplication is commutative. More precisely,\n`mul_comm a b` is the proof that `a * b = b * a`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['induction b with d hd', '· rw [zero_mul]', 'rw [mul_zero]', 'rfl'],
  },
  'nng:multiplication-5': {
    title: 'one_mul',
    story:
      '\nYou can prove $1\\times m=m$ in at least three ways.\nEither by induction, or by using `succ_mul`, or\nby using commutativity. Which do you think is quickest?\n',
    hints: [],
    conclusion: "\nHere's my solution:\n```\nrw [mul_comm, mul_one]\nrfl\n```\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`one_mul m` is the proof `1 * m = m`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['rw [mul_comm, mul_one]', 'rfl'],
  },
  'nng:multiplication-6': {
    title: 'two_mul',
    story:
      '\nThis level is more important than you think; it plays\na useful role when battling a big boss later on.\n',
    hints: [],
    conclusion: "\nHere's my solution:\n```\nrw [two_eq_succ_one, succ_mul, one_mul]\nrfl\n```\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`two_mul m` is the proof that `2 * m = m + m`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['rw [two_eq_succ_one, succ_mul, one_mul]', 'rfl'],
  },
  'nng:multiplication-7': {
    title: 'mul_add',
    story:
      '\nOur next goal is "left and right distributivity",\nmeaning $a(b+c)=ab+ac$ and $(b+c)a=ba+ca$. Rather than\nthese slightly pompous names, the name of the proofs\nin Lean are descriptive. Let\'s start with\n`mul_add a b c`, the proof of `a * (b + c) = a * b + a * c`.\nNote that the left hand side contains a multiplication\nand then an addition.\n',
    hints: [
      'You can do induction on any of the three variables. Some choices\n  are harder to push through than others. Can you do the inductive step in\n  5 rewrites only?',
      'Induction on `a` is the most troublesome, then `b`,\n  and `c` is the easiest.',
    ],
    conclusion:
      "\nHere's my solution:\n```\ninduction c with d hd\nrw [add_zero, mul_zero, add_zero]\nrfl\nrw [add_succ, mul_succ, hd, mul_succ, add_assoc]\nrfl\n```\n\nInducting on `a` or `b` also works, but might take longer.\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: 'Multiplication distributes\nover addition on the left.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'induction c with d hd',
      'rw [add_zero, mul_zero, add_zero]',
      'rfl',
      'rw [add_succ, mul_succ, hd, mul_succ, add_assoc]',
    ],
  },
  'nng:multiplication-8': {
    title: 'add_mul',
    story:
      "\n`add_mul` is just as fiddly to prove by induction; but there's a trick\nwhich avoids it. Can you spot it?\n",
    hints: [],
    conclusion:
      "\nHere's my proof:\n```\nrw [mul_comm, mul_add]\nrepeat rw [mul_comm c]\nrfl\n```\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`add_mul a b c` is a proof that $(a+b)c=ac+bc$.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: ['rw [mul_comm, mul_add]', 'repeat rw [mul_comm c]', 'rfl'],
  },
  'nng:multiplication-9': {
    title: 'mul_assoc',
    story:
      '\nWe now have enough to prove that multiplication is associative,\nthe boss level of multiplication world. Good luck!\n',
    hints: [],
    conclusion:
      "\nA passing mathematician notes that you've proved\nthat the natural numbers are a commutative semiring.\n\nIf you want to begin your journey to the final boss, head for Power World.\n",
    unlocksTactics: [],
    unlocksTheorems: [
      {
        doc: '`mul_assoc a b c` is a proof that `(a * b) * c = a * (b * c)`.',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      'induction c with d hd',
      '· rw [mul_zero, mul_zero, mul_zero]',
      'rfl',
      '· rw [mul_succ]',
    ],
  },
};
