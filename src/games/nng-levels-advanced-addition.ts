/**
 * NNG4 advaddition 世界关卡结构元数据：故事/提示/图鉴文案由按语种懒加载的 games-content 提供。
 */
import { NNG_IMPLICATION_END } from './nng-levels-implication';
import { buildNngWorldLevels } from './nng-progression';

export const { levels: NNG_ADVADDITION_LEVELS, next: NNG_ADVADDITION_END } = buildNngWorldLevels(
  [
    {
      slug: 'advaddition-1',
      world: 'advaddition',
      order: 1,
      number: 1,
      theoremName: 'add_right_cancel',
      theoremTab: '+',
      goalPreview: 'a b n : ℕ\n⊢ a + n = b + n → a = b',
      statementCode: 'theorem add_right_cancel (a b n : ℕ) : a + n = b + n → a = b',
      starterCode: 'theorem add_right_cancel (a b n : ℕ) : a + n = b + n → a = b := by\n  sorry\n',
      solutionCode:
        'theorem add_right_cancel (a b n : ℕ) : a + n = b + n → a = b := by\n  induction n with d hd\n  intro h\n  repeat rw [add_zero] at h\n  exact h\n  intro h\n  repeat rw [add_succ] at h\n  apply succ_inj at h\n  apply hd at h\n  exact h\n',
      hints: [
        {
          hidden: true,
        },
      ],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'add_right_cancel',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'induction n with d hd',
          kind: 'tactic',
        },
        {
          snippet: 'intro h',
          kind: 'tactic',
        },
        {
          snippet: 'repeat rw [add_zero] at h',
          kind: 'tactic',
        },
        {
          snippet: 'exact h',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom add_right_cancel (a b n : ℕ) : a + n = b + n → a = b',
    },
    {
      slug: 'advaddition-2',
      world: 'advaddition',
      order: 2,
      number: 2,
      theoremName: 'add_left_cancel',
      theoremTab: '+',
      goalPreview: 'a b n : ℕ\n⊢ n + a = n + b → a = b',
      statementCode: 'theorem add_left_cancel (a b n : ℕ) : n + a = n + b → a = b',
      starterCode: 'theorem add_left_cancel (a b n : ℕ) : n + a = n + b → a = b := by\n  sorry\n',
      solutionCode:
        'theorem add_left_cancel (a b n : ℕ) : n + a = n + b → a = b := by\n  repeat rw [add_comm n]\n  intro h\n  apply add_right_cancel at h\n  exact h\n',
      addLemmas: ['add_right_cancel'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'add_left_cancel',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'repeat rw [add_comm n]',
          kind: 'tactic',
        },
        {
          snippet: 'intro h',
          kind: 'tactic',
        },
        {
          snippet: 'apply add_right_cancel at h',
          kind: 'tactic',
        },
        {
          snippet: 'exact h',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom add_left_cancel (a b n : ℕ) : n + a = n + b → a = b',
    },
    {
      slug: 'advaddition-3',
      world: 'advaddition',
      order: 3,
      number: 3,
      theoremName: 'add_left_eq_self',
      theoremTab: '+',
      goalPreview: 'x y : ℕ\n⊢ x + y = y → x = 0',
      statementCode: 'theorem add_left_eq_self (x y : ℕ) : x + y = y → x = 0',
      starterCode: 'theorem add_left_eq_self (x y : ℕ) : x + y = y → x = 0 := by\n  sorry\n',
      solutionCode:
        'theorem add_left_eq_self (x y : ℕ) : x + y = y → x = 0 := by\n  intro h\n  exact add_right_cancel x 0 y (by rw [h, zero_add]; rfl)\n',
      addLemmas: ['add_left_cancel'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'add_left_eq_self',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'intro h',
          kind: 'tactic',
        },
        {
          snippet: 'exact add_right_cancel x 0 y (by rw [h, zero_add])',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom add_left_eq_self (x y : ℕ) : x + y = y → x = 0',
    },
    {
      slug: 'advaddition-4',
      world: 'advaddition',
      order: 4,
      number: 4,
      theoremName: 'add_right_eq_self',
      theoremTab: '+',
      goalPreview: 'x y : ℕ\n⊢ x + y = x → y = 0',
      statementCode: 'theorem add_right_eq_self (x y : ℕ) : x + y = x → y = 0',
      starterCode: 'theorem add_right_eq_self (x y : ℕ) : x + y = x → y = 0 := by\n  sorry\n',
      solutionCode:
        'theorem add_right_eq_self (x y : ℕ) : x + y = x → y = 0 := by\n  rw [add_comm]\n  exact add_left_eq_self y x\n',
      addLemmas: ['add_left_eq_self'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'add_right_eq_self',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'rw [add_comm]',
          kind: 'tactic',
        },
        {
          snippet: 'exact add_left_eq_self y x',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom add_right_eq_self (x y : ℕ) : x + y = x → y = 0',
      preludeCorollaries: ['axiom succ_ne_zero {a : ℕ} : succ a ≠ 0'],
    },
    {
      slug: 'advaddition-5',
      world: 'advaddition',
      order: 5,
      number: 5,
      theoremName: 'add_right_eq_zero',
      theoremTab: 'Peano',
      goalPreview: 'a b : ℕ\n⊢ a + b = 0 → a = 0',
      statementCode: 'theorem add_right_eq_zero (a b : ℕ) : a + b = 0 → a = 0',
      starterCode: 'theorem add_right_eq_zero (a b : ℕ) : a + b = 0 → a = 0 := by\n  sorry\n',
      solutionCode:
        'theorem add_right_eq_zero (a b : ℕ) : a + b = 0 → a = 0 := by\n  cases b with d\n  intro h\n  rw [add_zero] at h\n  exact h\n  intro h\n  rw [add_succ] at h\n  apply succ_ne_zero at h\n  cases h\n',
      addTactics: ['cases'],
      addLemmas: ['add_right_eq_self'],
      hints: [
        {
          hidden: false,
        },
      ],
      unlocksTactics: [
        {
          id: 'cases',
          code: 'cases',
        },
      ],
      unlocksTheorems: [
        {
          name: 'add_right_eq_zero',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'cases b with d',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom add_right_eq_zero (a b : ℕ) : a + b = 0 → a = 0',
    },
    {
      slug: 'advaddition-6',
      world: 'advaddition',
      order: 6,
      number: 6,
      theoremName: 'add_left_eq_zero',
      theoremTab: '+',
      goalPreview: 'a b : ℕ\n⊢ a + b = 0 → b = 0',
      statementCode: 'theorem add_left_eq_zero (a b : ℕ) : a + b = 0 → b = 0',
      starterCode: 'theorem add_left_eq_zero (a b : ℕ) : a + b = 0 → b = 0 := by\n  sorry\n',
      solutionCode:
        'theorem add_left_eq_zero (a b : ℕ) : a + b = 0 → b = 0 := by\n  rw [add_comm]\n  exact add_right_eq_zero b a\n',
      addLemmas: ['add_right_eq_zero'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'add_left_eq_zero',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'rw [add_comm]',
          kind: 'tactic',
        },
        {
          snippet: 'exact add_right_eq_zero b a',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom add_left_eq_zero (a b : ℕ) : a + b = 0 → b = 0',
    },
  ],
  NNG_IMPLICATION_END,
);
