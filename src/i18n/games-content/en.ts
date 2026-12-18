/** 游戏与图鉴文案（en），按需懒加载。 */
export const gamesEnContent = {
  worlds: {
    'nng:tutorial': {
      title: 'Tutorial World',
      subtitle: 'Welcome to tutorial world! In this world we learn the basics',
      summary:
        'Welcome to tutorial world! In this world we learn the basics\nof proving theorems. The boss level of this world\nis the theorem `2 + 2 = 4`.\n\nYou prove theorems by solving puzzles using tools called *tactics*.\nThe aim is to prove the theorem by applying tactics\nin the right order.\n\nLet\'s learn some basic tactics. Click on "Start" below\nto begin your quest.\n',
    },
    'nng:addition': {
      title: 'Addition World',
      subtitle: "Welcome to Addition World! In this world we'll learn the `induction` tactic.",
      summary:
        "\nWelcome to Addition World! In this world we'll learn the `induction` tactic.\nThis will enable us to defeat the boss level of this world, namely `x + y = y + x`.\n\nThe tactics `rw`, `rfl` and `induction` are the only tactics you'll need to\nbeat all the levels in Addition World, Multiplication World, and Power World.\nPower World contains the final boss of the game.\n\nThere are plenty more tactics in this game, but you'll only need to know them if you\nwant to explore the game further (for example if you decide to 100%\nthe game).\n",
    },
    'nng:multiplication': {
      title: 'Multiplication World',
      subtitle: 'How should we define `37 * x`? Just like addition, we need to give definitions',
      summary:
        " How should we define `37 * x`? Just like addition, we need to give definitions\nwhen $x=0$ and when $x$ is a successor.\n\nThe zero case is easy: we define `37 * 0` to be `0`. Now say we know\n`37 * d`. What should `37 * succ d` be? Well, that's $(d+1)$ $37$s,\nso it should be `37 * d + 37`.\n\nHere are the definitions in Lean.\n\n  * `mul_zero a : a * 0 = 0`\n  * `mul_succ a d : a * succ d = a * d + a`\n\nIn this world, we must not only prove facts about multiplication like `a * b = b * a`,\nwe must also prove facts about how multiplication interacts with addition, like `a * (b + c) = a * b + a * c`.\nLet's get started.\n",
    },
    'nng:power': {
      title: 'Power World',
      subtitle: 'This world introduces exponentiation. If you want to define `37 ^ n`',
      summary:
        '\nThis world introduces exponentiation. If you want to define `37 ^ n`\nthen, as always, you will need to know what `37 ^ 0` is, and\nwhat `37 ^ (succ d)` is, given only `37 ^ d`.\n\nYou can probably guess the names of the general theorems:\n\n  * `pow_zero (a : ℕ) : a ^ 0 = 1`\n  * `pow_succ (a b : ℕ) : a ^ succ b = a ^ b * a`\n\nUsing only these, can you get past the final boss level?\n\nThe levels in this world were designed by Sian Carey, a UROP student\nat Imperial College London, funded by a Mary Lister McCammon Fellowship\nin the summer of 2019. Thanks to Sian and also thanks to Imperial\nCollege for funding her.\n',
    },
    'nng:implication': {
      title: 'Implication World',
      subtitle: "We've proved that $2+2=4$; in Implication World we'll learn",
      summary:
        "\nWe've proved that $2+2=4$; in Implication World we'll learn\nhow to prove $2+2\\neq 5$.\n\nIn Addition World we proved *equalities* like $x + y = y + x$.\nIn this second tutorial world we'll learn some new tactics,\nenabling us to prove *implications*\nlike $x+1=4 \\implies x=3.$\n\nWe'll also learn two new fundamental facts about\nnatural numbers, which Peano introduced as axioms.\n\nClick on \"Start\" to proceed.\n",
    },
    'nng:advaddition': {
      title: 'Advanced Addition World',
      subtitle: 'In Advanced Addition World we will prove some basic',
      summary:
        '\nIn Advanced Addition World we will prove some basic\naddition facts such as $x+y=x\\implies y=0$. The theorems\nproved in this world will be used to build\na theory of inequalities in `≤` World.\n\nClick on "Start" to proceed.\n',
    },
    'nng:le': {
      title: '≤ World',
      subtitle: 'In this world we define `a ≤ b` and prove standard facts',
      summary:
        '\nIn this world we define `a ≤ b` and prove standard facts\nabout it, such as "if `a ≤ b` and `b ≤ c` then `a ≤ c`."\n\nThe definition of `a ≤ b` is "there exists a number `c`\nsuch that `b = a + c`. " So we\'re going to have to learn\na tactic to prove "exists" theorems, and another one\nto use "exists" hypotheses.\n\nClick on "Start" to proceed.\n',
    },
    'nng:advmultiplication': {
      title: 'Advanced Multiplication World',
      subtitle: 'Advanced *Addition* World proved various implications',
      summary:
        '\nAdvanced *Addition* World proved various implications\ninvolving addition, such as `x + y = 0 → x = 0` and `x + y = x → y = 0`.\nThese lemmas were used to prove basic facts about ≤ in ≤ World.\n\nIn Advanced Multiplication World we prove analogous\nfacts about multiplication, such as `x * y = 1 → x = 1`, and\n`x * y = x → y = 1` (assuming `x ≠ 0` in the latter result). This will prepare\nus for Divisibility World.\n\nMultiplication World is more complex than Addition World. In the same\nway, Advanced Multiplication world is more complex than Advanced Addition\nWorld. One reason for this is that certain intermediate results are only\ntrue under the additional hypothesis that one of the variables is non-zero.\nThis causes some unexpected extra twists.\n',
    },
    'nng:algorithm': {
      title: 'Algorithm World',
      subtitle: 'Proofs like $2+2=4$ and $a+b+c+d+e=e+d+c+b+a$ are very tedious to do by hand.',
      summary:
        '\nProofs like $2+2=4$ and $a+b+c+d+e=e+d+c+b+a$ are very tedious to do by hand.\nIn Algorithm World we learn how to get the computer to do them for us.\n\nClick on "Start" to proceed.\n',
    },
    'set-theory:stg-basics': {
      title: 'Sets and Subsets',
      subtitle: 'Start from empty, universal sets and inclusion.',
      summary:
        'View a set as a predicate on a type: `MySet α` is `α → Prop`. This world practises empty and universal sets plus basic inclusion facts.',
    },
    'set-theory:stg-operations': {
      title: 'Union, Intersection and Complement',
      subtitle: 'Learn introduction rules and commutative laws.',
      summary:
        'Union is disjunction and intersection is conjunction. Use `Or.inl`, `Or.inr` and constructors for membership, then extensionality for set equality.',
    },
    'set-theory:stg-demorgan': {
      title: 'De Morgan Laws and Set Difference',
      subtitle: 'Complements, differences and classical case splits.',
      summary:
        'De Morgan laws swap complement with union and intersection; set difference keeps elements of the first set outside the second. Use `Classical.em` when a case split is needed.',
    },
    'set-theory:stg-powerset': {
      title: 'Powerset and Monotonicity',
      subtitle: 'Treat subsets themselves as elements.',
      summary:
        'The powerset `powerset s` collects all subsets of `s`; membership is exactly inclusion. This world practises monotonicity and intersections of powersets.',
    },
    'logic:logic-natural': {
      title: 'Natural Deduction',
      subtitle: 'Introduction and elimination for and, or and implication.',
      summary:
        'This world uses only the basic rules of propositional logic: how to introduce and eliminate `∧`, `∨` and `→`. Each step maps to a constructor or a case split.',
    },
    'logic:logic-negation': {
      title: 'Negation and Contradiction',
      subtitle: 'Reason from contradiction or use excluded middle.',
      summary:
        'Negation `¬ p` is `p → False`. This world practises contraposition, double negation, explosion and classical proof by contradiction, then introduces excluded middle.',
    },
    'logic:logic-quantifiers': {
      title: 'Universal and Existential',
      subtitle: 'Move proofs safely between `∀` and `∃`.',
      summary:
        'A universal quantifier says “for any given element”; an existential says “provide a witness”. This world practises introduction, elimination and nested conversions.',
    },
  },
  levels: {
    'nng:tutorial-1': {
      title: 'The rfl tactic',
      story:
        '\n# Read this first\n\nEach level in this game involves proving a mathematical theorem (the "Goal").\nThe goal will be a statement about *numbers*. Some numbers in this game have known values.\nThose numbers have names like $37$. Other numbers will be secret. They\'re called things\nlike $x$ and $q$. We know $x$ is a number, we just don\'t know which one.\n\nIn this first level we\'re going to prove the theorem that $37x + q = 37x + q$.\nYou can see `x q : ℕ` in the *Objects* below, which means that `x` and `q`\nare numbers.\n\nWe solve goals in Lean using *Tactics*, and the first tactic we\'re\ngoing to learn is called `rfl`, which proves all theorems of the form $X = X$.\nThe name is short for "reflexivity".\n\nProve that $37x+q=37x+q$ by executing the `rfl` tactic.\n',
      hints: [
        'In order to use the tactic `rfl` you can enter it in the text box\n  under the goal and hit "Execute".',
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
      quickChips: [
        'one_eq_succ_zero',
        'two_eq_succ_one',
        'three_eq_succ_two',
        'four_eq_succ_three',
      ],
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
      quickChips: [
        'apply succ_inj',
        'rw [succ_eq_add_one]',
        'rw [← four_eq_succ_three]',
        'exact h',
      ],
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
      quickChips: [
        'intro h',
        'repeat rw [← succ_eq_add_one] at h',
        'apply succ_inj at h',
        'exact h',
      ],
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
      conclusion:
        'You can read more about the `decide` tactic under “New This Level” on the right.',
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
      conclusion:
        'Together, left and right introduction build union membership from either branch.',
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
      story:
        'Intersection commutativity is also pointwise; this time simply swap the two conjuncts.',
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
      conclusion:
        'Repeating a union changes nothing. Operations complete; next are De Morgan laws.',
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
      story:
        'A difference member is a conjunction: in `s` and not in `t`. Take its first component.',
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
      hints: [
        'Introduce the conjunction with `intro h`.',
        'Swap the components with `⟨h.2, h.1⟩`.',
      ],
      conclusion: 'Conjunction ignores written order.',
    },
    'logic:logic-and-assoc': {
      title: 'Associativity of conjunction',
      story:
        '`(p ∧ q) ∧ r` and `p ∧ (q ∧ r)` carry the same information with different parentheses.',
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
      hints: [
        'An implication is just a function type in Lean.',
        'Pass `hp` as an argument to `h`.',
      ],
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
      hints: [
        'Inspect the type of `hnp` first.',
        '`exact absurd hp hnp` closes the goal directly.',
      ],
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
      story:
        'If every `x` satisfies `p x ∧ q x`, then the two universal statements hold separately.',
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
  },
  lemmaDocs: {
    one_eq_succ_zero: 'Unfold 1 into succ 0',
    two_eq_succ_one: 'Unfold 2 into succ 1',
    three_eq_succ_two: 'Unfold 3 into succ 2',
    four_eq_succ_three: 'Unfold 4 into succ 3',
    add_zero: 'Simplify adding 0 on the right',
    add_succ: 'Pull succ out from right addend',
    succ_eq_add_one: '`succ_eq_add_one n` is the proof that `succ n = n + 1`.',
    zero_add: 'Simplify adding 0 on the left',
    succ_add: 'Pull succ out from left addend',
    add_comm: 'Commute addition',
    add_assoc: 'Reassociate addition parentheses',
    add_right_comm: 'Swap the last two terms of a sum',
    mul_zero: 'Multiply by 0 on the right',
    mul_succ: 'Expand multiplication by succ',
    mul_one: 'Right multiplicative identity',
    zero_mul: 'Multiply by 0 on the left',
    succ_mul: 'Expand succ on the left of *',
    mul_comm: 'Commute multiplication',
    one_mul: 'Left multiplicative identity',
    two_mul: 'Expand 2 * m into m + m',
    mul_add: 'Left distributivity of * over +',
    add_mul: 'Right distributivity of * over +',
    mul_assoc: 'Reassociate multiplication',
    pow_zero: 'Any number to the 0th power is 1',
    zero_pow_zero: '0 ^ 0 = 1 by definition',
    pow_succ: 'Expand exponent succ step',
    zero_pow_succ: 'Although $0^0=1$ in this game, $0^n=0$ if $n>0$, i.e., if $n$ is a successor.',
    pow_one: 'Power of 1',
    one_pow: '`one_pow n` is a proof that $1^n=1$.',
    pow_two: 'Square equals self-product',
    pow_add: 'Exponent addition law',
    mul_pow: '`mul_pow a b n` is a proof that $(ab)^n=a^nb^n.$',
    pow_pow: '`pow_pow a m n` is a proof that $(a^m)^n=a^{mn}.$',
    add_sq: 'Binomial square identity',
    succ_inj:
      'If $a$ and $b$ are numbers, then `succ_inj a b` is the proof that $ (\\operatorname{succ}(a) = \\operatorname{succ}(b)) \\implies a=b$.',
    zero_ne_succ: '`zero_ne_succ n` is the proof that `0 ≠ succ n`.',
    zero_ne_one: '`zero_ne_one` is a proof of `0 ≠ 1`.',
    one_ne_zero: '`one_ne_zero` is a proof that `1 ≠ 0`.',
    add_right_cancel: '`add_right_cancel a b n` is the theorem that $a+n=b+n \\implies a=b.$',
    add_left_cancel: '`add_left_cancel a b n` is the theorem that $n+a=n+b \\implies a=b.$',
    add_left_eq_self: '`add_left_eq_self x y` is the theorem that $x + y = y \\implies x=0.$',
    add_right_eq_self: '`add_right_eq_self x y` is the theorem that $x + y = x \\implies y=0.$',
    add_right_eq_zero: 'A proof that $a+b=0 \\implies a=0$.',
    add_left_eq_zero: 'A proof that $a+b=0 \\implies b=0$.',
    le_refl: '`le_refl x` is a proof of `x ≤ x`.',
    zero_le: '`zero_le x` is a proof that `0 ≤ x`.',
    le_succ_self: '`le_succ_self x` is a proof that `x ≤ succ x`.',
    le_trans: '`le_trans x y z` is a proof that if `x ≤ y` and `y ≤ z` then `x ≤ z`.',
    le_zero: '`le_zero x` is a proof of the implication `x ≤ 0 → x = 0`.',
    le_antisymm: '`le_antisymm x y` is a proof that if `x ≤ y` and `y ≤ x` then `x = y`.',
    le_total: '`le_total x y` is a proof that `x ≤ y` or `y ≤ x`.',
    le_of_succ_le_succ:
      '`le_of_succ_le_succ x y` is a proof that if `succ x ≤ succ y` then `x ≤ y`.',
    le_one: '`le_one x` is a proof that if `x ≤ 1` then `x = 0` or `x = 1`.',
    le_two: '`le_two x` is a proof that if `x ≤ 2` then `x = 0` or `x = 1` or `x = 2`.',
    mul_le_mul_right: '`mul_le_mul_right a b t` is a proof that `a ≤ b → a * t ≤ b * t`.',
    mul_left_ne_zero: '`mul_left_ne_zero a b` is a proof that `a * b ≠ 0 → b ≠ 0`.',
    eq_succ_of_ne_zero: '`eq_succ_of_ne_zero a` is a proof that `a ≠ 0 → ∃ n, a = succ n`.',
    one_le_of_ne_zero: '`one_le_of_ne_zero a` is a proof that `a ≠ 0 → 1 ≤ a`.',
    le_mul_right: '`le_mul_right a b` is a proof that `a * b ≠ 0 → a ≤ a * b`.',
    mul_right_eq_one: '`mul_right_eq_one a b` is a proof that `a * b = 1 → a = 1`.',
    mul_ne_zero: '`mul_ne_zero a b` is a proof that if `a ≠ 0` and `b ≠ 0` then `a * b ≠ 0`.',
    mul_eq_zero: '`mul_eq_zero a b` is a proof that if `a * b = 0` then `a = 0` or `b = 0`.',
    mul_left_cancel:
      '`mul_left_cancel a b c` is a proof that if `a ≠ 0` and `a * b = a * c` then `b = c`.',
    mul_right_eq_self:
      '`mul_right_eq_self a b` is a proof that if `a ≠ 0` and `a * b = a` then `b = 1`.',
    add_left_comm: '`add_left_comm a b c` is a proof that `a + (b + c) = b + (a + c)`.',
    pred_succ: '`pred_succ n` is a proof of `pred (succ n) = n`.',
    is_zero_zero: '`is_zero_zero` is a proof of `is_zero 0 = True`.',
    is_zero_succ: '`is_zero_succ a` is a proof of `is_zero (succ a) = False`.',
    succ_ne_zero: '`succ_ne_zero a` is a proof of `succ a ≠ 0`.',
    succ_ne_succ: '`succ_ne_succ m n` is the proof that `m ≠ n → succ m ≠ succ n`.',
    h: 'Local hypothesis equality for rw [h] / rw [← h]',
    zero_eq: 'Convert between numeral 0 and zero',
    stg_empty_subset: 'The empty set is a subset of every set',
    stg_subset_refl: 'Inclusion is reflexive',
    stg_subset_trans: 'Inclusion is transitive',
    stg_mem_univ: 'The universal set contains every element',
    stg_empty_no_mem: 'The empty set has no elements',
    stg_subset_univ: 'Every set is contained in the universal set',
    stg_mem_union_left: 'Left introduction for union',
    stg_mem_union_right: 'Right introduction for union',
    stg_mem_inter: 'Introduction for intersection',
    stg_union_comm: 'Commutativity of union',
    stg_inter_comm: 'Commutativity of intersection',
    stg_union_idem: 'Idempotence of union',
    stg_compl_union: 'Complement of a union is the intersection of complements',
    stg_compl_inter: 'Complement of an intersection is the union of complements',
    stg_compl_compl: 'Double complement involution',
    stg_sdiff_subset: 'A set difference is contained in its first set',
    stg_sdiff_disjoint: 'A difference is disjoint from the second set',
    stg_union_sdiff: 'Difference and intersection cover the original set',
    stg_mem_powerset: 'Powerset membership is subset inclusion',
    stg_powerset_mono: 'Monotonicity of the powerset',
    stg_powerset_univ: 'Every set is a subset of the universal set',
    stg_powerset_self: 'A set belongs to its own powerset',
    stg_powerset_empty: 'The empty set belongs to every powerset',
    stg_powerset_inter: 'Membership in the powerset of an intersection',
    logic_and_comm: 'Commutativity of conjunction',
    logic_and_assoc: 'Associativity of conjunction',
    logic_or_comm: 'Commutativity of disjunction',
    logic_imp_apply: 'Implication elimination',
    logic_imp_trans: 'Transitivity of implication',
    logic_curry: 'Currying',
    logic_modus_tollens: 'Modus tollens',
    logic_double_neg_intro: 'Double negation introduction',
    logic_absurd: 'Explosion from contradiction',
    logic_excluded_middle: 'Excluded middle',
    logic_by_contra: 'Proof by contradiction',
    logic_not_or: 'Negating a disjunction yields both negations',
    logic_forall_apply: 'Universal elimination',
    logic_exists_intro: 'Existential introduction',
    logic_exists_elim: 'Existential elimination',
    logic_forall_and: 'Universal distributes over conjunction',
    logic_exists_or: 'Existential distributes over disjunction',
    logic_forall_imp: 'Applying a universal implication',
  },
  tacticDocs: {
    rfl: {
      summary: 'Closes a goal when both sides of `=` are definitionally equal.',
      examples: [
        'Closes `x = x` or definitionally equal goals',
        'Rewrite first, then finish with `rfl`',
      ],
    },
    rw: {
      summary: 'Rewrites occurrences in the goal using equalities or theorems.',
      examples: [
        'Forward: replace LHS of `h` with its RHS',
        'Reverse: replace RHS of `h` with its LHS',
        'Pass explicit args to rewrite `b + c` specifically',
      ],
    },
    rw_rev: {
      summary:
        'Reverse rewrite: replace the right-hand side of an equality with its left-hand side.',
      examples: [
        'Replace RHS of `h` with its LHS in the goal',
        'Reassociate `a + (b + c)` back into `(a + b) + c`',
      ],
    },
    induction: {
      summary:
        'Proves a goal by induction on a natural number `n`, creating `0` and `succ d` cases with IH `hd`.',
      examples: [
        'Induct on `n`, naming the predecessor `d` and IH `hd`',
        'Induct on `b` instead (usually the right-hand operand)',
      ],
    },
    repeat: {
      summary: 'Applies a tactic repeatedly until it can no longer make progress.',
      examples: [
        'Apply `add_succ` as many times as possible',
        'Repeatedly eliminate trailing `+ 0`',
      ],
    },
    nth_rewrite: {
      summary: 'Rewrites only the `k`-th matching occurrence (1-indexed) in the goal.',
      examples: [
        'Rewrite only the 2nd occurrence of `add_zero`',
        'Reverse-rewrite only the 1st occurrence of `h`',
      ],
    },
    exact: {
      summary: 'Closes the goal when term `h` has the exact type of the target.',
      examples: [
        'Close the goal directly with hypothesis `h`',
        'Supply explicit arguments to match the goal',
      ],
    },
    apply: {
      summary: 'Matches the conclusion of `h : P → Q` against the goal `Q`, leaving `P` to prove.',
      examples: [
        'Reduce goal `Q` to premise `P` using `h : P → Q`',
        'Apply `succ_inj` to strip `succ`',
      ],
    },
    intro: {
      summary: 'Moves a premise from `P → Q` or a variable from `∀ x, ...` into the hypotheses.',
      examples: [
        'Introduce hypothesis `h : P` for `P → Q`',
        'Introduce both variable `x` and hypothesis `hx`',
      ],
    },
    symm: {
      summary: 'Flips an equality goal `a = b` into `b = a`.',
      examples: ['Swap LHS and RHS of the goal', 'Swap LHS and RHS of hypothesis `h`'],
    },
    cases: {
      summary:
        'Performs case analysis on a variable, disjunction `P ∨ Q`, or existential `∃ x, ...`.',
      examples: ['Split `n` into `0` and `succ d`', 'Split `h : P ∨ Q` into two cases'],
    },
    use: {
      summary: 'Supplies a concrete witness `x` for an existential goal `∃ c, ...`.',
      examples: ['Provide `0` as the witness', 'Provide expression `a + b` as the witness'],
    },
    left: {
      summary: 'Chooses the left branch `P` when proving `P ∨ Q`.',
      examples: ['Reduce `P ∨ Q` to proving `P`', 'Pick left branch and close with `h`'],
    },
    right: {
      summary: 'Chooses the right branch `Q` when proving `P ∨ Q`.',
      examples: ['Reduce `P ∨ Q` to proving `Q`', 'Pick right branch and close with `h`'],
    },
    constructor: {
      summary: 'Splits a conjunction `P ∧ Q` or biconditional `P ↔ Q` into two subgoals.',
      examples: [
        'Split `P ∧ Q` or `P ↔ Q` into subgoals',
        'Split and introduce hypotheses in both',
      ],
    },
    have: {
      summary: 'Introduces an intermediate fact `h : P` into the local context.',
      examples: ['Specialize `h` to `1` as `h2`', 'Declare type of `h2` and prove inline'],
    },
    simp: {
      summary: 'Automatically simplifies the goal using simp lemmas and optional arguments.',
      examples: ['Simplify using default simp rules', 'Simplify with additional lemmas'],
    },
    simp_add: {
      summary: 'Algorithm world helper: simplifies pure addition equalities automatically.',
      examples: [
        'Rearrange and simplify addition expressions',
        'Rewrite with `h`, then finish with `simp_add`',
      ],
    },
    decide: {
      summary: 'Closes decidable concrete goals (like `2 + 2 = 4` or `2 ≠ 3`) by computation.',
      examples: ['Decide a concrete equality or inequality', 'Introduce and decide'],
    },
    trivial: {
      summary: 'Attempts simple closers like `rfl` and `assumption` to solve trivial goals.',
      examples: ['Closes `True` or immediately obvious goals', 'Rewrite and close if trivial'],
    },
    contrapose: {
      summary:
        'Transforms a goal into its contrapositive (`contrapose!` simplifies double negations).',
      examples: [
        'Contrapose using `h` and push negations',
        'Convert the current implication to its contrapositive',
      ],
    },
    tauto: {
      summary: 'Automatically proves propositional tautologies (`∧`, `∨`, `→`, `¬`, `↔`).',
      examples: ['Close a propositional logic goal', 'Rewrite first, then finish with `tauto`'],
    },
    change: {
      summary: 'Replaces the goal (or a hypothesis) with a definitionally equal expression.',
      examples: [
        'Restate goal in definitionally equal form',
        'Unfold `¬P` into `P → False` in `h`',
      ],
    },
    revert: {
      summary:
        'Inverse of `intro`: moves a variable/hypothesis back into the goal (useful before `induction`).',
      examples: [
        'Generalize `b` before inducting on `a`',
        'Move hypothesis `h` back into the goal',
      ],
    },
    exfalso: {
      summary: 'Changes any goal to `False` so you can finish by deriving a contradiction.',
      examples: ['Replace current goal with `False`', 'Switch to `False`, then apply `h`'],
    },
    assumption: {
      summary: 'Closes the goal if any hypothesis in context already matches it.',
      examples: ['Match any hypothesis equal to the goal', 'Introduce and close by assumption'],
    },
    contradiction: {
      summary: 'Closes the goal when the context contains contradictory hypotheses.',
      examples: [
        'Close the goal from contradictory hypotheses',
        'Rewrite to expose contradiction, then close',
      ],
    },
    by_contra: {
      summary: 'Proof by contradiction: assumes `h : ¬Goal` and changes the goal to `False`.',
      examples: ['Assume negation `h` and prove `False`', 'Assume negation and contradict `h1`'],
    },
    rcases: {
      summary: 'Recursively destructures conjunctions, disjunctions, or existentials in one step.',
      examples: ['Unpack `P ∧ Q` or `∃ x, P x`', 'Split `P ∨ Q` into two branches'],
    },
    ring: {
      summary: 'Automatically proves polynomial identities in commutative (semi)rings.',
      examples: ['Expand and match polynomial equality', 'Substitute `h`, then close with `ring`'],
    },
    xyzzy: {
      summary: 'NNG4 easter-egg tactic demonstrating hidden tactics.',
      examples: ['Invoke the NNG4 easter-egg tactic'],
    },
    funext: {
      summary: 'Function extensionality: reduces `f = g` to `f x = g x` for an arbitrary `x`.',
      examples: ['Introduce `x` to prove pointwise equality', 'Pointwise equality closed by `rfl`'],
    },
    propext: {
      summary: 'Propositional extensionality: reduces `P = Q` to `P ↔ Q`.',
      examples: ['Reduce equality of propositions to `↔`', 'Standard set equality opening'],
    },
  },
  ui: {
    lemmaFallback: 'Click to apply rw [{name}]',
    tacticForwardNote: 'Forward: replace the left-hand side with the right-hand side',
    tacticReverseNote: 'Reverse: replace the right-hand side back with the left-hand side',
    tacticExplicitNote: 'Pass explicit variables to target `{args}` specifically',
    'group:numerals': 'Basics & 0/1/2',
    'group:add': 'Addition (+)',
    'group:mul': 'Multiplication (×)',
    'group:pow': 'Powers (^)',
    'group:le': 'Inequalities (≤)',
    'group:succ': 'Successor (succ)',
    'group:other': 'Other Theorems',
  },
  achievements: {
    'nng-all-clear': {
      title: 'All Nine Worlds Cleared',
      description:
        'Clear all nine Natural Number Game worlds, from bare 0 and succ to the algorithm world.',
    },
    'stg-master': {
      title: 'STG Master',
      description:
        'Clear every Set Theory Game world: sets, operations, De Morgan laws and powersets.',
    },
    'logic-master': {
      title: 'Logic Master',
      description: 'Clear every Logic Game world: natural deduction, negation and quantifiers.',
    },
    'all-games': {
      title: 'Completionist',
      description: 'Light up every level across the natural number, set theory and logic games.',
    },
  },
};
