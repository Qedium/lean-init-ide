export const gamesEnWorlds = {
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
};

export const gamesEnUi = {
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
};

export const gamesEnAchievements = {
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
};
