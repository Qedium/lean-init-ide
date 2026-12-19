/**
 * NNG4 advmultiplication 世界关卡结构元数据：故事/提示/图鉴文案由按语种懒加载的 games-content 提供。
 */
import { NNG_LE_END } from './nng-levels-le';
import { buildNngWorldLevels } from './nng-progression';

export const { levels: NNG_ADVMULTIPLICATION_LEVELS, next: NNG_ADVMULTIPLICATION_END } =
  buildNngWorldLevels(
    [
      {
        slug: 'advmultiplication-1',
        world: 'advmultiplication',
        order: 1,
        number: 1,
        theoremName: 'mul_le_mul_right',
        theoremTab: '*',
        goalPreview: 'a b t : ℕ\nh : a ≤ b\n⊢ a * t ≤ b * t',
        statementCode: 'theorem mul_le_mul_right (a b t : ℕ) (h : a ≤ b) : a * t ≤ b * t',
        starterCode:
          'theorem mul_le_mul_right (a b t : ℕ) (h : a ≤ b) : a * t ≤ b * t := by\n  sorry\n',
        solutionCode:
          'theorem mul_le_mul_right (a b t : ℕ) (h : a ≤ b) : a * t ≤ b * t := by\n  cases h with d hd\n  use d * t\n  rw [hd, add_mul]\n  rfl\n',
        addLemmas: ['le_two'],
        hints: [],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'mul_le_mul_right',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'cases h with d hd',
            kind: 'tactic',
          },
          {
            snippet: 'use d * t',
            kind: 'tactic',
          },
          {
            snippet: 'rw [hd, add_mul]',
            kind: 'tactic',
          },
          {
            snippet: 'rfl',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom mul_le_mul_right (a b t : ℕ) (h : a ≤ b) : a * t ≤ b * t',
      },
      {
        slug: 'advmultiplication-2',
        world: 'advmultiplication',
        order: 2,
        number: 2,
        theoremName: 'mul_left_ne_zero',
        theoremTab: '*',
        goalPreview: 'a b : ℕ\nh : a * b ≠ 0\n⊢ b ≠ 0',
        statementCode: 'theorem mul_left_ne_zero (a b : ℕ) (h : a * b ≠ 0) : b ≠ 0',
        starterCode: 'theorem mul_left_ne_zero (a b : ℕ) (h : a * b ≠ 0) : b ≠ 0 := by\n  sorry\n',
        solutionCode:
          'theorem mul_left_ne_zero (a b : ℕ) (h : a * b ≠ 0) : b ≠ 0 := by\n  intro hb\n  apply h\n  rw [hb, mul_zero]\n  rfl\n',
        addLemmas: ['mul_le_mul_right'],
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
        ],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'mul_left_ne_zero',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'intro hb',
            kind: 'tactic',
          },
          {
            snippet: 'apply h',
            kind: 'tactic',
          },
          {
            snippet: 'rw [hb, mul_zero]',
            kind: 'tactic',
          },
          {
            snippet: 'rfl',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom mul_left_ne_zero (a b : ℕ) (h : a * b ≠ 0) : b ≠ 0',
      },
      {
        slug: 'advmultiplication-3',
        world: 'advmultiplication',
        order: 3,
        number: 3,
        theoremName: 'eq_succ_of_ne_zero',
        theoremTab: '≤',
        goalPreview: 'a : ℕ\nha : a ≠ 0\n⊢ ∃ n, a = succ n',
        statementCode: 'theorem eq_succ_of_ne_zero (a : ℕ) (ha : a ≠ 0) : ∃ n, a = succ n',
        starterCode:
          'theorem eq_succ_of_ne_zero (a : ℕ) (ha : a ≠ 0) : ∃ n, a = succ n := by\n  sorry\n',
        solutionCode:
          'theorem eq_succ_of_ne_zero (a : ℕ) (ha : a ≠ 0) : ∃ n, a = succ n := by\n  cases a with d\n  · exact absurd rfl ha\n  · use d\n    rfl\n',
        addTactics: ['tauto'],
        addLemmas: ['mul_left_ne_zero'],
        hints: [
          {
            hidden: false,
          },
          {
            hidden: false,
          },
        ],
        unlocksTactics: [
          {
            id: 'tauto',
            code: 'tauto',
          },
        ],
        unlocksTheorems: [
          {
            name: 'eq_succ_of_ne_zero',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'tauto',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom eq_succ_of_ne_zero (a : ℕ) (ha : a ≠ 0) : ∃ n, a = succ n',
      },
      {
        slug: 'advmultiplication-4',
        world: 'advmultiplication',
        order: 4,
        number: 4,
        theoremName: 'one_le_of_ne_zero',
        theoremTab: '≤',
        goalPreview: 'a : ℕ\nha : a ≠ 0\n⊢ 1 ≤ a',
        statementCode: 'theorem one_le_of_ne_zero (a : ℕ) (ha : a ≠ 0) : 1 ≤ a',
        starterCode: 'theorem one_le_of_ne_zero (a : ℕ) (ha : a ≠ 0) : 1 ≤ a := by\n  sorry\n',
        solutionCode:
          'theorem one_le_of_ne_zero (a : ℕ) (ha : a ≠ 0) : 1 ≤ a := by\n  apply eq_succ_of_ne_zero at ha\n  cases ha with n hn\n  use n\n  rw [hn, succ_eq_add_one, add_comm]\n  rfl\n',
        addLemmas: ['eq_succ_of_ne_zero'],
        hints: [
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
            name: 'one_le_of_ne_zero',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'apply eq_succ_of_ne_zero at ha',
            kind: 'tactic',
          },
          {
            snippet: 'cases ha with n hn',
            kind: 'tactic',
          },
          {
            snippet: 'use n',
            kind: 'tactic',
          },
          {
            snippet: 'rw [hn, succ_eq_add_one, add_comm]',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom one_le_of_ne_zero (a : ℕ) (ha : a ≠ 0) : 1 ≤ a',
      },
      {
        slug: 'advmultiplication-5',
        world: 'advmultiplication',
        order: 5,
        number: 5,
        theoremName: 'le_mul_right',
        theoremTab: '≤',
        goalPreview: 'a b : ℕ\nh : a * b ≠ 0\n⊢ a ≤ a * b',
        statementCode: 'theorem le_mul_right (a b : ℕ) (h : a * b ≠ 0) : a ≤ a * b',
        starterCode: 'theorem le_mul_right (a b : ℕ) (h : a * b ≠ 0) : a ≤ a * b := by\n  sorry\n',
        solutionCode:
          'theorem le_mul_right (a b : ℕ) (h : a * b ≠ 0) : a ≤ a * b := by\n  apply mul_left_ne_zero at h\n  apply one_le_of_ne_zero at h\n  apply mul_le_mul_right 1 b a at h\n  rw [one_mul, mul_comm] at h\n  exact h\n',
        addLemmas: ['one_le_of_ne_zero'],
        hints: [],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'le_mul_right',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'apply mul_left_ne_zero at h',
            kind: 'tactic',
          },
          {
            snippet: 'apply one_le_of_ne_zero at h',
            kind: 'tactic',
          },
          {
            snippet: 'apply mul_le_mul_right 1 b a at h',
            kind: 'tactic',
          },
          {
            snippet: 'rw [one_mul, mul_comm] at h',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom le_mul_right (a b : ℕ) (h : a * b ≠ 0) : a ≤ a * b',
      },
      {
        slug: 'advmultiplication-6',
        world: 'advmultiplication',
        order: 6,
        number: 6,
        theoremName: 'mul_right_eq_one',
        theoremTab: '*',
        goalPreview: 'x y : ℕ\nh : x * y = 1\n⊢ x = 1',
        statementCode: 'theorem mul_right_eq_one (x y : ℕ) (h : x * y = 1) : x = 1',
        starterCode: 'theorem mul_right_eq_one (x y : ℕ) (h : x * y = 1) : x = 1 := by\n  sorry\n',
        solutionCode:
          'theorem mul_right_eq_one (x y : ℕ) (h : x * y = 1) : x = 1 := by\n  have h2 : x * y ≠ 0 := by\n    rw [h]\n    exact one_ne_zero\n  have h3 := le_mul_right x y h2\n  rw [h] at h3\n  have h4 := le_one x h3\n  cases h4 with h0 h1\n  · rw [h0] at h ⊢\n    rw [zero_mul] at h\n    exact h\n  · exact h1\n',
        addTactics: ['have'],
        addLemmas: ['le_mul_right'],
        hints: [
          {
            hidden: false,
            strict: true,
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
        unlocksTactics: [
          {
            id: 'have',
            code: 'have',
          },
        ],
        unlocksTheorems: [
          {
            name: 'mul_right_eq_one',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'have h2 : x * y ≠ 0',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom mul_right_eq_one (x y : ℕ) (h : x * y = 1) : x = 1',
      },
      {
        slug: 'advmultiplication-7',
        world: 'advmultiplication',
        order: 7,
        number: 7,
        theoremName: 'mul_ne_zero',
        theoremTab: '*',
        goalPreview: 'a b : ℕ\nha : a ≠ 0\nhb : b ≠ 0\n⊢ a * b ≠ 0',
        statementCode: 'theorem mul_ne_zero (a b : ℕ) (ha : a ≠ 0) (hb : b ≠ 0) : a * b ≠ 0',
        starterCode:
          'theorem mul_ne_zero (a b : ℕ) (ha : a ≠ 0) (hb : b ≠ 0) : a * b ≠ 0 := by\n  sorry\n',
        solutionCode:
          'theorem mul_ne_zero (a b : ℕ) (ha : a ≠ 0) (hb : b ≠ 0) : a * b ≠ 0 := by\n  apply eq_succ_of_ne_zero at ha\n  apply eq_succ_of_ne_zero at hb\n  cases ha with c hc\n  cases hb with d hd\n  rw [hc, hd]\n  rw [mul_succ, add_succ]\n  symm\n  apply zero_ne_succ\n',
        addLemmas: ['mul_right_eq_one'],
        hints: [
          {
            hidden: true,
          },
        ],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'mul_ne_zero',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'apply eq_succ_of_ne_zero at ha',
            kind: 'tactic',
          },
          {
            snippet: 'apply eq_succ_of_ne_zero at hb',
            kind: 'tactic',
          },
          {
            snippet: 'cases ha with c hc',
            kind: 'tactic',
          },
          {
            snippet: 'cases hb with d hd',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom mul_ne_zero (a b : ℕ) (ha : a ≠ 0) (hb : b ≠ 0) : a * b ≠ 0',
      },
      {
        slug: 'advmultiplication-8',
        world: 'advmultiplication',
        order: 8,
        number: 8,
        theoremName: 'mul_eq_zero',
        theoremTab: '*',
        goalPreview: 'a b : ℕ\nh : a * b = 0\n⊢ a = 0 ∨ b = 0',
        statementCode: 'theorem mul_eq_zero (a b : ℕ) (h : a * b = 0) : a = 0 ∨ b = 0',
        starterCode:
          'theorem mul_eq_zero (a b : ℕ) (h : a * b = 0) : a = 0 ∨ b = 0 := by\n  sorry\n',
        solutionCode:
          'theorem mul_eq_zero (a b : ℕ) (h : a * b = 0) : a = 0 ∨ b = 0 := by\n  have h2 := mul_ne_zero a b\n  by_cases ha : a = 0\n  · exact Or.inl ha\n  · right\n    by_contra hb\n    exact h2 ha hb h\n',
        addTactics: ['by_contra'],
        addLemmas: ['mul_ne_zero'],
        hints: [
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
            name: 'mul_eq_zero',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'have h2 := mul_ne_zero a b',
            kind: 'tactic',
          },
          {
            snippet: 'by_cases ha : a = 0',
            kind: 'tactic',
          },
          {
            snippet: '· exact Or.inl ha',
            kind: 'tactic',
          },
          {
            snippet: '· right',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom mul_eq_zero (a b : ℕ) (h : a * b = 0) : a = 0 ∨ b = 0',
      },
      {
        slug: 'advmultiplication-9',
        world: 'advmultiplication',
        order: 9,
        number: 9,
        theoremName: 'mul_left_cancel',
        theoremTab: '*',
        goalPreview: 'a b c : ℕ\nha : a ≠ 0\nh : a * b = a * c\n⊢ b = c',
        statementCode:
          'theorem mul_left_cancel (a b c : ℕ) (ha : a ≠ 0) (h : a * b = a * c) : b = c',
        starterCode:
          'theorem mul_left_cancel (a b c : ℕ) (ha : a ≠ 0) (h : a * b = a * c) : b = c := by\n  sorry\n',
        solutionCode:
          'theorem mul_left_cancel (a b c : ℕ) (ha : a ≠ 0) (h : a * b = a * c) : b = c := by\n  induction b with d hd generalizing c\n  · rw [mul_zero] at h\n    symm at h\n    have h1 := mul_eq_zero a c h\n    cases h1 with h1a h1b\n    · exact absurd h1a ha\n    · rw [h1b]\n      rfl\n  · cases c with e\n    · rw [mul_succ, mul_zero] at h\n      have h2 := add_left_eq_zero (a * d) a h\n      exact absurd h2 ha\n    · rw [mul_succ, mul_succ] at h\n      have h2 := add_right_cancel (a * d) (a * e) a h\n      have h3 := hd e h2\n      rw [h3]\n      rfl\n',
        removeTactics: ['by_contra'],
        addLemmas: ['mul_eq_zero'],
        hints: [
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
        ],
        unlocksTactics: [],
        unlocksTheorems: [
          {
            name: 'mul_left_cancel',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'induction b with d hd generalizing c',
            kind: 'tactic',
          },
          {
            snippet: '· rw [mul_zero] at h',
            kind: 'tactic',
          },
          {
            snippet: 'symm at h',
            kind: 'tactic',
          },
          {
            snippet: 'have h1 := mul_eq_zero a c h',
            kind: 'tactic',
          },
        ],
        preludeTheorem:
          'axiom mul_left_cancel (a b c : ℕ) (ha : a ≠ 0) (h : a * b = a * c) : b = c',
      },
      {
        slug: 'advmultiplication-10',
        world: 'advmultiplication',
        order: 10,
        number: 10,
        theoremName: 'mul_right_eq_self',
        theoremTab: '*',
        goalPreview: 'a b : ℕ\nha : a ≠ 0\nh : a * b = a\n⊢ b = 1',
        statementCode: 'theorem mul_right_eq_self (a b : ℕ) (ha : a ≠ 0) (h : a * b = a) : b = 1',
        starterCode:
          'theorem mul_right_eq_self (a b : ℕ) (ha : a ≠ 0) (h : a * b = a) : b = 1 := by\n  sorry\n',
        solutionCode:
          'theorem mul_right_eq_self (a b : ℕ) (ha : a ≠ 0) (h : a * b = a) : b = 1 := by\n  apply mul_left_cancel a b 1 ha\n  rw [mul_one]\n  exact h\n',
        addLemmas: ['mul_left_cancel'],
        hints: [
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
            name: 'mul_right_eq_self',
          },
        ],
        unlocksDefinitions: [],
        quickChips: [
          {
            snippet: 'apply mul_left_cancel a b 1 ha',
            kind: 'tactic',
          },
          {
            snippet: 'rw [mul_one]',
            kind: 'tactic',
          },
          {
            snippet: 'exact h',
            kind: 'tactic',
          },
        ],
        preludeTheorem: 'axiom mul_right_eq_self (a b : ℕ) (ha : a ≠ 0) (h : a * b = a) : b = 1',
      },
    ],
    NNG_LE_END,
  );
