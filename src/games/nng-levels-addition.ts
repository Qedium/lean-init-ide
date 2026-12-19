/**
 * NNG4 addition 世界关卡结构元数据：故事/提示/图鉴文案由按语种懒加载的 games-content 提供。
 */
import { NNG_TUTORIAL_END } from './nng-levels-tutorial';
import { buildNngWorldLevels } from './nng-progression';

export const { levels: NNG_ADDITION_LEVELS, next: NNG_ADDITION_END } = buildNngWorldLevels(
  [
    {
      slug: 'addition-1',
      world: 'addition',
      order: 1,
      number: 1,
      theoremName: 'zero_add',
      theoremTab: '+',
      goalPreview: 'n : ℕ\n⊢ 0 + n = n',
      statementCode: 'theorem zero_add (n : ℕ) : 0 + n = n',
      starterCode: 'theorem zero_add (n : ℕ) : 0 + n = n := by\n  sorry\n',
      solutionCode:
        'theorem zero_add (n : ℕ) : 0 + n = n := by\n  induction n with d hd\n  ·\n    rw [add_zero]\n    rfl\n  ·\n    rw [add_succ]\n    rw [hd]\n    rfl\n',
      addTactics: ['induction'],
      hints: [
        {
          hidden: false,
        },
        {
          hidden: false,
        },
        {
          hidden: true,
        },
        {
          hidden: false,
        },
        {
          hidden: true,
        },
        {
          hidden: true,
        },
      ],
      unlocksTactics: [
        {
          id: 'induction',
          code: 'induction',
        },
      ],
      unlocksTheorems: [
        {
          name: 'zero_add',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'induction n with d hd',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom zero_add (n : ℕ) : 0 + n = n',
    },
    {
      slug: 'addition-2',
      world: 'addition',
      order: 2,
      number: 2,
      theoremName: 'succ_add',
      theoremTab: '+',
      goalPreview: 'a b : ℕ\n⊢ succ a + b = succ (a + b)',
      statementCode: 'theorem succ_add (a b : ℕ) : succ a + b = succ (a + b)',
      starterCode: 'theorem succ_add (a b : ℕ) : succ a + b = succ (a + b) := by\n  sorry\n',
      solutionCode:
        'theorem succ_add (a b : ℕ) : succ a + b = succ (a + b) := by\n  induction b with d hd\n  · rw [add_zero]\n    rw [add_zero]\n    rfl\n  ·\n    rw [add_succ, add_succ, hd]\n    rfl\n',
      addLemmas: ['zero_add'],
      hints: [
        {
          hidden: true,
        },
        {
          hidden: false,
        },
      ],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'succ_add',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'induction b with d hd',
          kind: 'tactic',
        },
        {
          snippet: '· rw [add_zero]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [add_zero]',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom succ_add (a b : ℕ) : succ a + b = succ (a + b)',
    },
    {
      slug: 'addition-3',
      world: 'addition',
      order: 3,
      number: 3,
      theoremName: 'add_comm',
      theoremTab: '+',
      goalPreview: 'a b : ℕ\n⊢ a + b = b + a',
      statementCode: 'theorem add_comm (a b : ℕ) : a + b = b + a',
      starterCode: 'theorem add_comm (a b : ℕ) : a + b = b + a := by\n  sorry\n',
      solutionCode:
        'theorem add_comm (a b : ℕ) : a + b = b + a := by\n  induction b with d hd\n  · rw [add_zero, zero_add]\n    rfl\n  · rw [add_succ, succ_add, hd]\n    rfl\n',
      addLemmas: ['succ_add'],
      hints: [
        {
          hidden: true,
        },
      ],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'add_comm',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'induction b with d hd',
          kind: 'tactic',
        },
        {
          snippet: '· rw [add_zero, zero_add]',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
        {
          snippet: '· rw [add_succ, succ_add, hd]',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom add_comm (a b : ℕ) : a + b = b + a',
    },
    {
      slug: 'addition-4',
      world: 'addition',
      order: 4,
      number: 4,
      theoremName: 'add_assoc',
      theoremTab: '+',
      goalPreview: 'a b c : ℕ\n⊢ a + b + c = a + (b + c)',
      statementCode: 'theorem add_assoc (a b c : ℕ) : a + b + c = a + (b + c)',
      starterCode: 'theorem add_assoc (a b c : ℕ) : a + b + c = a + (b + c) := by\n  sorry\n',
      solutionCode:
        'theorem add_assoc (a b c : ℕ) : a + b + c = a + (b + c) := by\n  induction c with d hd\n  · rw [add_zero, add_zero]\n    rfl\n  · rw [add_succ, add_succ, hd, add_succ]\n    rfl\n',
      addLemmas: ['add_comm'],
      hints: [
        {
          hidden: false,
        },
      ],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'add_assoc',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'induction c with d hd',
          kind: 'tactic',
        },
        {
          snippet: '· rw [add_zero, add_zero]',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
        {
          snippet: '· rw [add_succ, add_succ, hd, add_succ]',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom add_assoc (a b c : ℕ) : a + b + c = a + (b + c)',
    },
    {
      slug: 'addition-5',
      world: 'addition',
      order: 5,
      number: 5,
      theoremName: 'add_right_comm',
      theoremTab: '+',
      goalPreview: 'a b c : ℕ\n⊢ a + b + c = a + c + b',
      statementCode: 'theorem add_right_comm (a b c : ℕ) : a + b + c = a + c + b',
      starterCode: 'theorem add_right_comm (a b c : ℕ) : a + b + c = a + c + b := by\n  sorry\n',
      solutionCode:
        'theorem add_right_comm (a b c : ℕ) : a + b + c = a + c + b := by\n  rw [add_assoc]\n  rw [add_comm b, add_assoc]\n  rfl\n',
      addLemmas: ['add_assoc'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'add_right_comm',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'rw [add_assoc]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [add_comm b, add_assoc]',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom add_right_comm (a b c : ℕ) : a + b + c = a + c + b',
    },
  ],
  NNG_TUTORIAL_END,
);
