/**
 * NNG4 multiplication 世界关卡结构元数据：故事/提示/图鉴文案由按语种懒加载的 games-content 提供。
 */
import { NNG_ADDITION_END } from './nng-levels-addition';
import { buildNngWorldLevels } from './nng-progression';

export const { levels: NNG_MULTIPLICATION_LEVELS, next: NNG_MULTIPLICATION_END } =
  buildNngWorldLevels(
    [
      {
        slug: 'multiplication-1',
        world: 'multiplication',
        order: 1,
        number: 1,
        theoremName: 'mul_one',
        theoremTab: '*',
        goalPreview: 'm : ℕ\n⊢ m * 1 = m',
        statementCode: 'theorem mul_one (m : ℕ) : m * 1 = m',
        starterCode: 'theorem mul_one (m : ℕ) : m * 1 = m := by\n  sorry\n',
        solutionCode:
          'theorem mul_one (m : ℕ) : m * 1 = m := by\n  rw [one_eq_succ_zero]\n  rw [mul_succ]\n  rw [mul_zero]\n  rw [zero_add]\n  rfl\n',
        addLemmas: ['add_right_comm', 'mul_zero', 'mul_succ'],
        hints: [],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'mul_zero',
          },
          {
            name: 'mul_succ',
          },
          {
            name: 'mul_one',
          },
        ],
        unlocksDefinitions: [
          {
            name: 'Mul',
          },
        ],
        quickChips: [
          {
            snippet: 'rw [mul_zero]',
            kind: 'lemma',
          },
          {
            snippet: 'rw [mul_succ]',
            kind: 'lemma',
          },
        ],
        preludeTheorem: 'axiom mul_one (m : ℕ) : m * 1 = m',
      },
      {
        slug: 'multiplication-2',
        world: 'multiplication',
        order: 2,
        number: 2,
        theoremName: 'zero_mul',
        theoremTab: '',
        goalPreview: 'm : ℕ\n⊢ 0 * m = 0',
        statementCode: 'theorem zero_mul (m : ℕ) : 0 * m = 0',
        starterCode: 'theorem zero_mul (m : ℕ) : 0 * m = 0 := by\n  sorry\n',
        solutionCode:
          'theorem zero_mul (m : ℕ) : 0 * m = 0 := by\n  induction m with d hd\n  · rw [mul_zero]\n    rfl\n  · rw [mul_succ]\n    rw [hd]\n    rw [add_zero]\n    rfl\n',
        addLemmas: ['mul_one'],
        hints: [
          {
            hidden: true,
          },
        ],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'zero_mul',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'induction m with d hd',
            kind: 'tactic',
          },
          {
            snippet: '· rw [mul_zero]',
            kind: 'tactic',
          },
          {
            snippet: 'rfl',
            kind: 'tactic',
          },
          {
            snippet: '· rw [mul_succ]',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom zero_mul (m : ℕ) : 0 * m = 0',
      },
      {
        slug: 'multiplication-3',
        world: 'multiplication',
        order: 3,
        number: 3,
        theoremName: 'succ_mul',
        theoremTab: '*',
        goalPreview: 'a b : ℕ\n⊢ succ a * b = a * b + b',
        statementCode: 'theorem succ_mul (a b : ℕ) : succ a * b = a * b + b',
        starterCode: 'theorem succ_mul (a b : ℕ) : succ a * b = a * b + b := by\n  sorry\n',
        solutionCode:
          'theorem succ_mul (a b : ℕ) : succ a * b = a * b + b := by\n  induction b with d hd\n  · rw [mul_zero]\n    rw [mul_zero]\n    rw [add_zero]\n    rfl\n  · rw [mul_succ]\n    rw [mul_succ]\n    rw [hd]\n    rw [add_succ]\n    rw [add_succ]\n    rw [add_right_comm]\n    rfl\n',
        addLemmas: ['zero_mul'],
        hints: [],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'succ_mul',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'induction b with d hd',
            kind: 'tactic',
          },
          {
            snippet: '· rw [mul_zero]',
            kind: 'tactic',
          },
          {
            snippet: 'rw [mul_zero]',
            kind: 'tactic',
          },
          {
            snippet: 'rw [add_zero]',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom succ_mul (a b : ℕ) : succ a * b = a * b + b',
      },
      {
        slug: 'multiplication-4',
        world: 'multiplication',
        order: 4,
        number: 4,
        theoremName: 'mul_comm',
        theoremTab: '*',
        goalPreview: 'a b : ℕ\n⊢ a * b = b * a',
        statementCode: 'theorem mul_comm (a b : ℕ) : a * b = b * a',
        starterCode: 'theorem mul_comm (a b : ℕ) : a * b = b * a := by\n  sorry\n',
        solutionCode:
          'theorem mul_comm (a b : ℕ) : a * b = b * a := by\n  induction b with d hd\n  · rw [zero_mul]\n    rw [mul_zero]\n    rfl\n  · rw [succ_mul]\n    rw [← hd]\n    rw [mul_succ]\n    rfl\n',
        addLemmas: ['succ_mul'],
        hints: [],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'mul_comm',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'induction b with d hd',
            kind: 'tactic',
          },
          {
            snippet: '· rw [zero_mul]',
            kind: 'tactic',
          },
          {
            snippet: 'rw [mul_zero]',
            kind: 'tactic',
          },
          {
            snippet: 'rfl',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom mul_comm (a b : ℕ) : a * b = b * a',
      },
      {
        slug: 'multiplication-5',
        world: 'multiplication',
        order: 5,
        number: 5,
        theoremName: 'one_mul',
        theoremTab: '*',
        goalPreview: 'm : ℕ\n⊢ 1 * m = m',
        statementCode: 'theorem one_mul (m : ℕ) : 1 * m = m',
        starterCode: 'theorem one_mul (m : ℕ) : 1 * m = m := by\n  sorry\n',
        solutionCode:
          'theorem one_mul (m : ℕ) : 1 * m = m := by\n  rw [mul_comm, mul_one]\n  rfl\n',
        addLemmas: ['mul_comm'],
        hints: [],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'one_mul',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'rw [mul_comm, mul_one]',
            kind: 'tactic',
          },
          {
            snippet: 'rfl',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom one_mul (m : ℕ) : 1 * m = m',
      },
      {
        slug: 'multiplication-6',
        world: 'multiplication',
        order: 6,
        number: 6,
        theoremName: 'two_mul',
        theoremTab: '*',
        goalPreview: 'm : ℕ\n⊢ 2 * m = m + m',
        statementCode: 'theorem two_mul (m : ℕ) : 2 * m = m + m',
        starterCode: 'theorem two_mul (m : ℕ) : 2 * m = m + m := by\n  sorry\n',
        solutionCode:
          'theorem two_mul (m : ℕ) : 2 * m = m + m := by\n  rw [two_eq_succ_one, succ_mul, one_mul]\n  rfl\n',
        addLemmas: ['one_mul'],
        hints: [],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'two_mul',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'rw [two_eq_succ_one, succ_mul, one_mul]',
            kind: 'tactic',
          },
          {
            snippet: 'rfl',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom two_mul (m : ℕ) : 2 * m = m + m',
      },
      {
        slug: 'multiplication-7',
        world: 'multiplication',
        order: 7,
        number: 7,
        theoremName: 'mul_add',
        theoremTab: '*',
        goalPreview: 'a b c : ℕ\n⊢ a * (b + c) = a * b + a * c',
        statementCode: 'theorem mul_add (a b c : ℕ) : a * (b + c) = a * b + a * c',
        starterCode: 'theorem mul_add (a b c : ℕ) : a * (b + c) = a * b + a * c := by\n  sorry\n',
        solutionCode:
          'theorem mul_add (a b c : ℕ) : a * (b + c) = a * b + a * c := by\n  induction c with d hd\n  rw [add_zero, mul_zero, add_zero]\n  rfl\n  rw [add_succ, mul_succ, hd, mul_succ, add_assoc]\n  rfl\n',
        addLemmas: ['two_mul'],
        hints: [
          {
            hidden: false,
          },
          {
            hidden: true,
          },
        ],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'mul_add',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'induction c with d hd',
            kind: 'tactic',
          },
          {
            snippet: 'rw [add_zero, mul_zero, add_zero]',
            kind: 'tactic',
          },
          {
            snippet: 'rfl',
            kind: 'tactic',
          },
          {
            snippet: 'rw [add_succ, mul_succ, hd, mul_succ, add_assoc]',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom mul_add (a b c : ℕ) : a * (b + c) = a * b + a * c',
      },
      {
        slug: 'multiplication-8',
        world: 'multiplication',
        order: 8,
        number: 8,
        theoremName: 'add_mul',
        theoremTab: '*',
        goalPreview: 'a b c : ℕ\n⊢ (a + b) * c = a * c + b * c',
        statementCode: 'theorem add_mul (a b c : ℕ) : (a + b) * c = a * c + b * c',
        starterCode: 'theorem add_mul (a b c : ℕ) : (a + b) * c = a * c + b * c := by\n  sorry\n',
        solutionCode:
          'theorem add_mul (a b c : ℕ) : (a + b) * c = a * c + b * c := by\n  rw [mul_comm, mul_add]\n  repeat rw [mul_comm c]\n  rfl\n',
        addLemmas: ['mul_add'],
        hints: [],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'add_mul',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'rw [mul_comm, mul_add]',
            kind: 'tactic',
          },
          {
            snippet: 'repeat rw [mul_comm c]',
            kind: 'tactic',
          },
          {
            snippet: 'rfl',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom add_mul (a b c : ℕ) : (a + b) * c = a * c + b * c',
      },
      {
        slug: 'multiplication-9',
        world: 'multiplication',
        order: 9,
        number: 9,
        theoremName: 'mul_assoc',
        theoremTab: '*',
        goalPreview: 'a b c : ℕ\n⊢ (a * b) * c = a * (b * c)',
        statementCode: 'theorem mul_assoc (a b c : ℕ) : (a * b) * c = a * (b * c)',
        starterCode: 'theorem mul_assoc (a b c : ℕ) : (a * b) * c = a * (b * c) := by\n  sorry\n',
        solutionCode:
          'theorem mul_assoc (a b c : ℕ) : (a * b) * c = a * (b * c) := by\n  induction c with d hd\n  · rw [mul_zero, mul_zero, mul_zero]\n    rfl\n  · rw [mul_succ]\n    rw [mul_succ]\n    rw [hd]\n    rw [mul_add]\n    rfl\n',
        addLemmas: ['add_mul'],
        hints: [],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'mul_assoc',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'induction c with d hd',
            kind: 'tactic',
          },
          {
            snippet: '· rw [mul_zero, mul_zero, mul_zero]',
            kind: 'tactic',
          },
          {
            snippet: 'rfl',
            kind: 'tactic',
          },
          {
            snippet: '· rw [mul_succ]',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom mul_assoc (a b c : ℕ) : (a * b) * c = a * (b * c)',
      },
    ],
    NNG_ADDITION_END,
  );
