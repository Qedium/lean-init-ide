/**
 * NNG4 tutorial 世界关卡结构元数据：故事/提示/图鉴文案由按语种懒加载的 games-content 提供。
 */
import { localizeNngLevel } from './content-localize';
import type { NngLevel } from './nng-level-types';

export const NNG_TUTORIAL_LEVELS: readonly NngLevel[] = [
  localizeNngLevel({
    slug: 'tutorial-1',
    world: 'tutorial',
    order: 1,
    number: 1,
    theoremName: 'tutorial_1',
    theoremTab: '012',
    goalPreview: 'x q : ℕ\n⊢ 37 * x + q = 37 * x + q',
    statementCode: 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q',
    starterCode: 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  sorry\n',
    solutionCode: 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  rfl\n',
    allowedTactics: ['rfl'],
    unlockedLemmas: [],
    hints: [
      {
        hidden: false,
      },
    ],
    unlocksTactics: [
      {
        id: 'rfl',
        code: 'rfl',
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      {
        snippet: 'rfl',
        kind: 'tactic',
      },
    ],
  }),
  localizeNngLevel({
    slug: 'tutorial-2',
    world: 'tutorial',
    order: 2,
    number: 2,
    theoremName: 'tutorial_2',
    theoremTab: '012',
    goalPreview: 'x y : ℕ\nh : y = x + 7\n⊢ 2 * y = 2 * (x + 7)',
    statementCode: 'theorem tutorial_2 (x y : ℕ) (h : y = x + 7) : 2 * y = 2 * (x + 7)',
    starterCode:
      'theorem tutorial_2 (x y : ℕ) (h : y = x + 7) : 2 * y = 2 * (x + 7) := by\n  sorry\n',
    solutionCode:
      'theorem tutorial_2 (x y : ℕ) (h : y = x + 7) : 2 * y = 2 * (x + 7) := by\n  rw [h]\n  rfl\n',
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: [],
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
    ],
    unlocksTactics: [
      {
        id: 'rw',
        code: 'rw',
      },
      {
        id: 'repeat',
        code: 'repeat',
        hidden: true,
      },
      {
        id: 'nth_rewrite',
        code: 'nth_rewrite',
        hidden: true,
      },
    ],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      {
        snippet: 'rw [h]',
        kind: 'tactic',
      },
    ],
  }),
  localizeNngLevel({
    slug: 'tutorial-3',
    world: 'tutorial',
    order: 3,
    number: 3,
    theoremName: 'tutorial_3',
    theoremTab: '012',
    goalPreview: '⊢ 2 = succ (succ 0)',
    statementCode: 'theorem tutorial_3 : 2 = succ (succ 0)',
    starterCode: 'theorem tutorial_3 : 2 = succ (succ 0) := by\n  sorry\n',
    solutionCode:
      'theorem tutorial_3 : 2 = succ (succ 0) := by\n  rw [two_eq_succ_one]\n  rw [one_eq_succ_zero]\n  rfl\n',
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: [
      'one_eq_succ_zero',
      'two_eq_succ_one',
      'three_eq_succ_two',
      'four_eq_succ_three',
    ],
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
        hidden: true,
      },
    ],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'one_eq_succ_zero',
      },
      {
        name: 'two_eq_succ_one',
      },
      {
        name: 'three_eq_succ_two',
      },
      {
        name: 'four_eq_succ_three',
      },
    ],
    unlocksDefinitions: [
      {
        name: 'MyNat',
      },
    ],
    quickChips: [
      {
        snippet: 'rw [one_eq_succ_zero]',
        kind: 'lemma',
      },
      {
        snippet: 'rw [two_eq_succ_one]',
        kind: 'lemma',
      },
      {
        snippet: 'rw [three_eq_succ_two]',
        kind: 'lemma',
      },
      {
        snippet: 'rw [four_eq_succ_three]',
        kind: 'lemma',
      },
    ],
  }),
  localizeNngLevel({
    slug: 'tutorial-4',
    world: 'tutorial',
    order: 4,
    number: 4,
    theoremName: 'tutorial_4',
    theoremTab: '012',
    goalPreview: '⊢ 2 = succ (succ 0)',
    statementCode: 'theorem tutorial_4 : 2 = succ (succ 0)',
    starterCode: 'theorem tutorial_4 : 2 = succ (succ 0) := by\n  sorry\n',
    solutionCode:
      'theorem tutorial_4 : 2 = succ (succ 0) := by\n  rw [← one_eq_succ_zero]\n  rw [← two_eq_succ_one]\n  rfl\n',
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: [
      'one_eq_succ_zero',
      'two_eq_succ_one',
      'three_eq_succ_two',
      'four_eq_succ_three',
    ],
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
    ],
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      {
        snippet: 'rw [← one_eq_succ_zero]',
        kind: 'tactic',
      },
      {
        snippet: 'rw [← two_eq_succ_one]',
        kind: 'tactic',
      },
      {
        snippet: 'rfl',
        kind: 'tactic',
      },
    ],
  }),
  localizeNngLevel({
    slug: 'tutorial-5',
    world: 'tutorial',
    order: 5,
    number: 5,
    theoremName: 'tutorial_5',
    theoremTab: '+',
    goalPreview: 'a b c : ℕ\n⊢ a + (b + 0) + (c + 0) = a + b + c',
    statementCode: 'theorem tutorial_5 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c',
    starterCode:
      'theorem tutorial_5 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by\n  sorry\n',
    solutionCode:
      'theorem tutorial_5 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by\n  rw [add_zero]\n  rw [add_zero]\n  rfl\n',
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: [
      'one_eq_succ_zero',
      'two_eq_succ_one',
      'three_eq_succ_two',
      'four_eq_succ_three',
      'add_zero',
    ],
    hints: [
      {
        hidden: false,
      },
      {
        hidden: false,
      },
    ],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'add_zero',
      },
    ],
    unlocksDefinitions: [
      {
        name: 'Add',
      },
    ],
    quickChips: [
      {
        snippet: 'rw [add_zero]',
        kind: 'lemma',
      },
    ],
  }),
  localizeNngLevel({
    slug: 'tutorial-6',
    world: 'tutorial',
    order: 6,
    number: 6,
    theoremName: 'tutorial_6',
    theoremTab: '+',
    goalPreview: 'a b c : ℕ\n⊢ a + (b + 0) + (c + 0) = a + b + c',
    statementCode: 'theorem tutorial_6 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c',
    starterCode:
      'theorem tutorial_6 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by\n  sorry\n',
    solutionCode:
      'theorem tutorial_6 (a b c : ℕ) : a + (b + 0) + (c + 0) = a + b + c := by\n  rw [add_zero c]\n  rw [add_zero]\n  rfl\n',
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: [
      'one_eq_succ_zero',
      'two_eq_succ_one',
      'three_eq_succ_two',
      'four_eq_succ_three',
      'add_zero',
    ],
    hints: [
      {
        hidden: false,
      },
      {
        hidden: false,
      },
    ],
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      {
        snippet: 'rw [add_zero c]',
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
  }),
  localizeNngLevel({
    slug: 'tutorial-7',
    world: 'tutorial',
    order: 7,
    number: 7,
    theoremName: 'succ_eq_add_one',
    theoremTab: '012',
    goalPreview: 'n : ℕ\n⊢ succ n = n + 1',
    statementCode: 'theorem succ_eq_add_one (n : ℕ) : succ n = n + 1',
    starterCode: 'theorem succ_eq_add_one (n : ℕ) : succ n = n + 1 := by\n  sorry\n',
    solutionCode:
      'theorem succ_eq_add_one (n : ℕ) : succ n = n + 1 := by\n  rw [one_eq_succ_zero]\n  rw [add_succ]\n  rw [add_zero]\n  rfl\n',
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: [
      'one_eq_succ_zero',
      'two_eq_succ_one',
      'three_eq_succ_two',
      'four_eq_succ_three',
      'add_zero',
      'add_succ',
    ],
    hints: [
      {
        hidden: false,
      },
      {
        hidden: true,
      },
      {
        hidden: true,
      },
      {
        hidden: true,
      },
      {
        hidden: true,
      },
    ],
    unlocksTactics: [],
    unlocksTheorems: [
      {
        name: 'add_succ',
      },
      {
        name: 'succ_eq_add_one',
      },
    ],
    unlocksDefinitions: [],
    quickChips: [
      {
        snippet: 'rw [add_succ]',
        kind: 'lemma',
      },
    ],
    preludeTheorem: 'axiom succ_eq_add_one (n : ℕ) : succ n = n + 1',
  }),
  localizeNngLevel({
    slug: 'tutorial-8',
    world: 'tutorial',
    order: 8,
    number: 8,
    theoremName: 'tutorial_8',
    theoremTab: '012',
    goalPreview: '⊢ (2 : ℕ) + 2 = 4',
    statementCode: 'theorem tutorial_8 : (2 : ℕ) + 2 = 4',
    starterCode: 'theorem tutorial_8 : (2 : ℕ) + 2 = 4 := by\n  sorry\n',
    solutionCode:
      'theorem tutorial_8 : (2 : ℕ) + 2 = 4 := by\n  rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero, add_succ, add_succ, add_zero]\n  rfl\n',
    allowedTactics: ['rfl', 'rw', 'repeat', 'nth_rewrite', 'rw_rev'],
    unlockedLemmas: [
      'one_eq_succ_zero',
      'two_eq_succ_one',
      'three_eq_succ_two',
      'four_eq_succ_three',
      'add_zero',
      'add_succ',
      'succ_eq_add_one',
    ],
    hints: [
      {
        hidden: true,
      },
      {
        hidden: true,
      },
    ],
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [
      {
        snippet:
          'rw [four_eq_succ_three, three_eq_succ_two, two_eq_succ_one, one_eq_succ_zero, add_succ, add_succ, add_zero]',
        kind: 'tactic',
      },
    ],
  }),
];
