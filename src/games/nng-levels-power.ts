/**
 * NNG4 power 世界关卡结构元数据：故事/提示/图鉴文案由按语种懒加载的 games-content 提供。
 */
import { NNG_MULTIPLICATION_END } from './nng-levels-multiplication';
import { buildNngWorldLevels } from './nng-progression';

export const { levels: NNG_POWER_LEVELS, next: NNG_POWER_END } = buildNngWorldLevels(
  [
    {
      slug: 'power-1',
      world: 'power',
      order: 1,
      number: 1,
      theoremName: 'zero_pow_zero',
      theoremTab: '^',
      goalPreview: '⊢ (0 : ℕ) ^ 0 = 1',
      statementCode: 'theorem zero_pow_zero : (0 : ℕ) ^ 0 = 1',
      starterCode: 'theorem zero_pow_zero : (0 : ℕ) ^ 0 = 1 := by\n  sorry\n',
      solutionCode: 'theorem zero_pow_zero : (0 : ℕ) ^ 0 = 1 := by\n  rw [pow_zero]\n  rfl\n',
      addLemmas: ['mul_assoc', 'pow_zero'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'pow_zero',
        },
        {
          name: 'zero_pow_zero',
        },
      ],
      unlocksDefinitions: [
        {
          name: 'Pow',
        },
      ],
      quickChips: [
        {
          snippet: 'rw [pow_zero]',
          kind: 'lemma',
        },
      ],
      preludeTheorem: 'axiom zero_pow_zero : (0 : ℕ) ^ 0 = 1',
    },
    {
      slug: 'power-2',
      world: 'power',
      order: 2,
      number: 2,
      theoremName: 'zero_pow_succ',
      theoremTab: '^',
      goalPreview: 'm : ℕ\n⊢ (0 : ℕ) ^ (succ m) = 0',
      statementCode: 'theorem zero_pow_succ (m : ℕ) : (0 : ℕ) ^ (succ m) = 0',
      starterCode: 'theorem zero_pow_succ (m : ℕ) : (0 : ℕ) ^ (succ m) = 0 := by\n  sorry\n',
      solutionCode:
        'theorem zero_pow_succ (m : ℕ) : (0 : ℕ) ^ (succ m) = 0 := by\n  rw [pow_succ]\n  rw [mul_zero]\n  rfl\n',
      addLemmas: ['zero_pow_zero', 'pow_succ'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'pow_succ',
        },
        {
          name: 'zero_pow_succ',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'rw [pow_succ]',
          kind: 'lemma',
        },
      ],
      preludeTheorem: 'axiom zero_pow_succ (m : ℕ) : (0 : ℕ) ^ (succ m) = 0',
    },
    {
      slug: 'power-3',
      world: 'power',
      order: 3,
      number: 3,
      theoremName: 'pow_one',
      theoremTab: '^',
      goalPreview: 'a : ℕ\n⊢ a ^ 1 = a',
      statementCode: 'theorem pow_one (a : ℕ) : a ^ 1 = a',
      starterCode: 'theorem pow_one (a : ℕ) : a ^ 1 = a := by\n  sorry\n',
      solutionCode:
        'theorem pow_one (a : ℕ) : a ^ 1 = a := by\n  rw [one_eq_succ_zero]\n  rw [pow_succ]\n  rw [pow_zero]\n  rw [one_mul]\n  rfl\n',
      addLemmas: ['zero_pow_succ'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'pow_one',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'rw [one_eq_succ_zero]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [pow_succ]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [pow_zero]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [one_mul]',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom pow_one (a : ℕ) : a ^ 1 = a',
    },
    {
      slug: 'power-4',
      world: 'power',
      order: 4,
      number: 4,
      theoremName: 'one_pow',
      theoremTab: '^',
      goalPreview: 'm : ℕ\n⊢ (1 : ℕ) ^ m = 1',
      statementCode: 'theorem one_pow (m : ℕ) : (1 : ℕ) ^ m = 1',
      starterCode: 'theorem one_pow (m : ℕ) : (1 : ℕ) ^ m = 1 := by\n  sorry\n',
      solutionCode:
        'theorem one_pow (m : ℕ) : (1 : ℕ) ^ m = 1 := by\n  induction m with t ht\n  · rw [pow_zero]\n    rfl\n  · rw [pow_succ]\n    rw [ht]\n    rw [mul_one]\n    rfl\n',
      addLemmas: ['pow_one'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'one_pow',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'induction m with t ht',
          kind: 'tactic',
        },
        {
          snippet: '· rw [pow_zero]',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
        {
          snippet: '· rw [pow_succ]',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom one_pow (m : ℕ) : (1 : ℕ) ^ m = 1',
    },
    {
      slug: 'power-5',
      world: 'power',
      order: 5,
      number: 5,
      theoremName: 'pow_two',
      theoremTab: '^',
      goalPreview: 'a : ℕ\n⊢ a ^ 2 = a * a',
      statementCode: 'theorem pow_two (a : ℕ) : a ^ 2 = a * a',
      starterCode: 'theorem pow_two (a : ℕ) : a ^ 2 = a * a := by\n  sorry\n',
      solutionCode:
        'theorem pow_two (a : ℕ) : a ^ 2 = a * a := by\n  rw [two_eq_succ_one]\n  rw [pow_succ]\n  rw [pow_one]\n  rfl\n',
      addLemmas: ['one_pow'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'pow_two',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'rw [two_eq_succ_one]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [pow_succ]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [pow_one]',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom pow_two (a : ℕ) : a ^ 2 = a * a',
    },
    {
      slug: 'power-6',
      world: 'power',
      order: 6,
      number: 6,
      theoremName: 'pow_add',
      theoremTab: '^',
      goalPreview: 'a m n : ℕ\n⊢ a ^ (m + n) = a ^ m * a ^ n',
      statementCode: 'theorem pow_add (a m n : ℕ) : a ^ (m + n) = a ^ m * a ^ n',
      starterCode: 'theorem pow_add (a m n : ℕ) : a ^ (m + n) = a ^ m * a ^ n := by\n  sorry\n',
      solutionCode:
        'theorem pow_add (a m n : ℕ) : a ^ (m + n) = a ^ m * a ^ n := by\n  induction n with t ht\n  · rw [add_zero, pow_zero, mul_one]\n    rfl\n  · rw [add_succ, pow_succ, pow_succ, ht, mul_assoc]\n    rfl\n',
      addLemmas: ['pow_two'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'pow_add',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'induction n with t ht',
          kind: 'tactic',
        },
        {
          snippet: '· rw [add_zero, pow_zero, mul_one]',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
        {
          snippet: '· rw [add_succ, pow_succ, pow_succ, ht, mul_assoc]',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom pow_add (a m n : ℕ) : a ^ (m + n) = a ^ m * a ^ n',
    },
    {
      slug: 'power-7',
      world: 'power',
      order: 7,
      number: 7,
      theoremName: 'mul_pow',
      theoremTab: '^',
      goalPreview: 'a b n : ℕ\n⊢ (a * b) ^ n = a ^ n * b ^ n',
      statementCode: 'theorem mul_pow (a b n : ℕ) : (a * b) ^ n = a ^ n * b ^ n',
      starterCode: 'theorem mul_pow (a b n : ℕ) : (a * b) ^ n = a ^ n * b ^ n := by\n  sorry\n',
      solutionCode:
        'theorem mul_pow (a b n : ℕ) : (a * b) ^ n = a ^ n * b ^ n := by\n  induction n with t Ht\n  · rw [pow_zero, pow_zero, pow_zero, mul_one]\n    rfl\n  · rw [pow_succ, pow_succ, pow_succ, Ht]\n    repeat rw [mul_assoc]\n    rw [mul_comm a (_ * b), mul_assoc, mul_comm b a]\n    rfl\n',
      addLemmas: ['pow_add'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'mul_pow',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'induction n with t Ht',
          kind: 'tactic',
        },
        {
          snippet: '· rw [pow_zero, pow_zero, pow_zero, mul_one]',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
        {
          snippet: '· rw [pow_succ, pow_succ, pow_succ, Ht]',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom mul_pow (a b n : ℕ) : (a * b) ^ n = a ^ n * b ^ n',
    },
    {
      slug: 'power-8',
      world: 'power',
      order: 8,
      number: 8,
      theoremName: 'pow_pow',
      theoremTab: '^',
      goalPreview: 'a m n : ℕ\n⊢ (a ^ m) ^ n = a ^ (m * n)',
      statementCode: 'theorem pow_pow (a m n : ℕ) : (a ^ m) ^ n = a ^ (m * n)',
      starterCode: 'theorem pow_pow (a m n : ℕ) : (a ^ m) ^ n = a ^ (m * n) := by\n  sorry\n',
      solutionCode:
        'theorem pow_pow (a m n : ℕ) : (a ^ m) ^ n = a ^ (m * n) := by\n  induction n with t Ht\n  · rw [mul_zero, pow_zero, pow_zero]\n    rfl\n  · rw [pow_succ, Ht, mul_succ, pow_add]\n    rfl\n',
      addLemmas: ['mul_pow'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'pow_pow',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'induction n with t Ht',
          kind: 'tactic',
        },
        {
          snippet: '· rw [mul_zero, pow_zero, pow_zero]',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
        {
          snippet: '· rw [pow_succ, Ht, mul_succ, pow_add]',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom pow_pow (a m n : ℕ) : (a ^ m) ^ n = a ^ (m * n)',
    },
    {
      slug: 'power-9',
      world: 'power',
      order: 9,
      number: 9,
      theoremName: 'add_sq',
      theoremTab: '^',
      goalPreview: 'a b : ℕ\n⊢ (a + b) ^ 2 = a ^ 2 + b ^ 2 + 2 * a * b',
      statementCode: 'theorem add_sq (a b : ℕ) : (a + b) ^ 2 = a ^ 2 + b ^ 2 + 2 * a * b',
      starterCode:
        'theorem add_sq (a b : ℕ) : (a + b) ^ 2 = a ^ 2 + b ^ 2 + 2 * a * b := by\n  sorry\n',
      solutionCode:
        'theorem add_sq (a b : ℕ) : (a + b) ^ 2 = a ^ 2 + b ^ 2 + 2 * a * b := by\n  rw [pow_two, pow_two, pow_two]\n  rw [add_right_comm]\n  rw [mul_add, add_mul, add_mul]\n  rw [two_mul, add_mul]\n  rw [mul_comm b a]\n  rw [← add_assoc, ← add_assoc]\n  rfl\n',
      addLemmas: ['pow_pow'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'add_sq',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'rw [pow_two, pow_two, pow_two]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [add_right_comm]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [mul_add, add_mul, add_mul]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [two_mul, add_mul]',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom add_sq (a b : ℕ) : (a + b) ^ 2 = a ^ 2 + b ^ 2 + 2 * a * b',
    },
    {
      slug: 'power-10',
      world: 'power',
      order: 10,
      number: 10,
      theoremName: 'power_10',
      theoremTab: '^',
      goalPreview: 'a b c n : ℕ\n⊢ (a + 1) ^ (n + 3) + (b + 1) ^ (n + 3) ≠ (c + 1) ^ (n + 3)',
      statementCode:
        'theorem power_10 (a b c n : ℕ) : (a + 1) ^ (n + 3) + (b + 1) ^ (n + 3) ≠ (c + 1) ^ (n + 3)',
      starterCode:
        'theorem power_10 (a b c n : ℕ) : (a + 1) ^ (n + 3) + (b + 1) ^ (n + 3) ≠ (c + 1) ^ (n + 3) := by\n  sorry\n',
      solutionCode:
        'theorem power_10 (a b c n : ℕ) : (a + 1) ^ (n + 3) + (b + 1) ^ (n + 3) ≠ (c + 1) ^ (n + 3) := by\n  xyzzy\n',
      addTactics: ['xyzzy'],
      addLemmas: ['add_sq'],
      hints: [],
      unlocksTactics: [
        {
          id: 'xyzzy',
          code: 'xyzzy',
          hidden: true,
        },
      ],
      unlocksTheorems: [],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'xyzzy',
          kind: 'tactic',
        },
      ],
    },
  ],
  NNG_MULTIPLICATION_END,
);
