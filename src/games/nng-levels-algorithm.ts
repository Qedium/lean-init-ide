/**
 * NNG4 algorithm 世界关卡结构元数据：故事/提示/图鉴文案由按语种懒加载的 games-content 提供。
 */
import { NNG_ADVMULTIPLICATION_END } from './nng-levels-advanced-multiplication';
import { buildNngWorldLevels } from './nng-progression';

export const { levels: NNG_ALGORITHM_LEVELS, next: NNG_ALGORITHM_END } = buildNngWorldLevels(
  [
    {
      slug: 'algorithm-1',
      world: 'algorithm',
      order: 1,
      number: 1,
      theoremName: 'add_left_comm',
      theoremTab: '+',
      goalPreview: 'a b c : ℕ\n⊢ a + (b + c) = b + (a + c)',
      statementCode: 'theorem add_left_comm (a b c : ℕ) : a + (b + c) = b + (a + c)',
      starterCode: 'theorem add_left_comm (a b c : ℕ) : a + (b + c) = b + (a + c) := by\n  sorry\n',
      solutionCode:
        'theorem add_left_comm (a b c : ℕ) : a + (b + c) = b + (a + c) := by\n  rw [← add_assoc]\n  rw [add_comm a b]\n  rw [add_assoc]\n  rfl\n',
      addLemmas: ['mul_right_eq_self'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'add_left_comm',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'rw [← add_assoc]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [add_comm a b]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [add_assoc]',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom add_left_comm (a b c : ℕ) : a + (b + c) = b + (a + c)',
    },
    {
      slug: 'algorithm-2',
      world: 'algorithm',
      order: 2,
      number: 2,
      theoremName: 'algorithm_2',
      theoremTab: '+',
      goalPreview: 'a b c d : ℕ\n⊢ a + b + (c + d) = a + c + d + b',
      statementCode: 'theorem algorithm_2 (a b c d : ℕ) : a + b + (c + d) = a + c + d + b',
      starterCode:
        'theorem algorithm_2 (a b c d : ℕ) : a + b + (c + d) = a + c + d + b := by\n  sorry\n',
      solutionCode:
        'theorem algorithm_2 (a b c d : ℕ) : a + b + (c + d) = a + c + d + b := by\n  repeat rw [add_assoc]\n  rw [add_left_comm b c]\n  rw [add_comm b d]\n  rfl\n',
      addLemmas: ['add_left_comm'],
      hints: [
        {
          hidden: false,
        },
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
          snippet: 'repeat rw [add_assoc]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [add_left_comm b c]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [add_comm b d]',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
      ],
    },
    {
      slug: 'algorithm-3',
      world: 'algorithm',
      order: 3,
      number: 3,
      theoremName: 'algorithm_3',
      theoremTab: '+',
      goalPreview:
        'a b c d e f g h : ℕ\n⊢ (d + f) + (h + (a + c)) + (g + e + b) = a + b + c + d + e + f + g + h',
      statementCode:
        'theorem algorithm_3 (a b c d e f g h : ℕ) : (d + f) + (h + (a + c)) + (g + e + b) = a + b + c + d + e + f + g + h',
      starterCode:
        'theorem algorithm_3 (a b c d e f g h : ℕ) : (d + f) + (h + (a + c)) + (g + e + b) = a + b + c + d + e + f + g + h := by\n  sorry\n',
      solutionCode:
        'theorem algorithm_3 (a b c d e f g h : ℕ) : (d + f) + (h + (a + c)) + (g + e + b) = a + b + c + d + e + f + g + h := by\n  simp [add_left_comm, add_comm]\n',
      addTactics: ['simp'],
      hints: [
        {
          hidden: false,
        },
      ],
      unlocksTactics: [
        {
          id: 'simp',
          code: 'simp',
        },
      ],
      unlocksTheorems: [],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'simp [add_left_comm, add_comm]',
          kind: 'tactic',
        },
      ],
    },
    {
      slug: 'algorithm-4',
      world: 'algorithm',
      order: 4,
      number: 4,
      theoremName: 'algorithm_4',
      theoremTab: '+',
      goalPreview:
        'a b c d e f g h : ℕ\n⊢ (d + f) + (h + (a + c)) + (g + e + b) = a + b + c + d + e + f + g + h',
      statementCode:
        'theorem algorithm_4 (a b c d e f g h : ℕ) : (d + f) + (h + (a + c)) + (g + e + b) = a + b + c + d + e + f + g + h',
      starterCode:
        'theorem algorithm_4 (a b c d e f g h : ℕ) : (d + f) + (h + (a + c)) + (g + e + b) = a + b + c + d + e + f + g + h := by\n  sorry\n',
      solutionCode:
        'theorem algorithm_4 (a b c d e f g h : ℕ) : (d + f) + (h + (a + c)) + (g + e + b) = a + b + c + d + e + f + g + h := by\n  simp_add\n',
      addTactics: ['simp_add'],
      hints: [],
      unlocksTactics: [
        {
          id: 'simp_add',
          code: 'simp_add',
        },
      ],
      unlocksTheorems: [],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'simp_add',
          kind: 'tactic',
        },
      ],
    },
    {
      slug: 'algorithm-5',
      world: 'algorithm',
      order: 5,
      number: 5,
      theoremName: 'algorithm_5',
      theoremTab: 'Peano',
      goalPreview: 'a b : ℕ\nh : succ a = succ b\n⊢ a = b',
      statementCode: 'theorem algorithm_5 (a b : ℕ) (h : succ a = succ b) : a = b',
      starterCode: 'theorem algorithm_5 (a b : ℕ) (h : succ a = succ b) : a = b := by\n  sorry\n',
      solutionCode:
        'theorem algorithm_5 (a b : ℕ) (h : succ a = succ b) : a = b := by\n  rw [← pred_succ a]\n  rw [h]\n  rw [pred_succ]\n  rfl\n',
      addLemmas: ['pred_succ'],
      hints: [
        {
          hidden: false,
        },
      ],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'pred_succ',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'rw [pred_succ]',
          kind: 'lemma',
        },
      ],
    },
    {
      slug: 'algorithm-6',
      world: 'algorithm',
      order: 6,
      number: 6,
      theoremName: 'succ_ne_zero',
      theoremTab: 'Peano',
      goalPreview: 'a : ℕ\n⊢ succ a ≠ 0',
      statementCode: 'theorem succ_ne_zero (a : ℕ) : succ a ≠ 0',
      starterCode: 'theorem succ_ne_zero (a : ℕ) : succ a ≠ 0 := by\n  sorry\n',
      solutionCode:
        'theorem succ_ne_zero (a : ℕ) : succ a ≠ 0 := by\n  intro h\n  rw [← is_zero_succ a]\n  rw [h]\n  rw [is_zero_zero]\n  trivial\n',
      addTactics: ['trivial'],
      addLemmas: ['is_zero_zero', 'is_zero_succ'],
      hints: [
        {
          hidden: false,
        },
        {
          hidden: false,
        },
        {
          hidden: false,
        },
      ],
      unlocksTactics: [
        {
          id: 'trivial',
          code: 'trivial',
        },
      ],
      unlocksTheorems: [
        {
          name: 'is_zero_zero',
        },
        {
          name: 'is_zero_succ',
        },
        {
          name: 'succ_ne_zero',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'trivial',
          kind: 'tactic',
        },
        {
          snippet: 'rw [is_zero_zero]',
          kind: 'lemma',
        },
        {
          snippet: 'rw [is_zero_succ]',
          kind: 'lemma',
        },
      ],
      preludeTheorem: 'axiom succ_ne_zero (a : ℕ) : succ a ≠ 0',
    },
    {
      slug: 'algorithm-7',
      world: 'algorithm',
      order: 7,
      number: 7,
      theoremName: 'succ_ne_succ',
      theoremTab: 'Peano',
      goalPreview: 'm n : ℕ\nh : m ≠ n\n⊢ succ m ≠ succ n',
      statementCode: 'theorem succ_ne_succ (m n : ℕ) (h : m ≠ n) : succ m ≠ succ n',
      starterCode: 'theorem succ_ne_succ (m n : ℕ) (h : m ≠ n) : succ m ≠ succ n := by\n  sorry\n',
      solutionCode:
        'theorem succ_ne_succ (m n : ℕ) (h : m ≠ n) : succ m ≠ succ n := by\n  intro hsucc\n  apply h\n  exact succ_inj hsucc\n',
      addTactics: ['contrapose'],
      addLemmas: ['succ_ne_zero'],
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
          id: 'contrapose',
          code: 'contrapose',
          hidden: true,
        },
        {
          id: 'contrapose',
          code: 'contrapose',
          hidden: true,
        },
      ],
      unlocksTheorems: [
        {
          name: 'succ_ne_succ',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'intro hsucc',
          kind: 'tactic',
        },
        {
          snippet: 'apply h',
          kind: 'tactic',
        },
        {
          snippet: 'exact succ_inj hsucc',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom succ_ne_succ (m n : ℕ) (h : m ≠ n) : succ m ≠ succ n',
    },
    {
      slug: 'algorithm-8',
      world: 'algorithm',
      order: 8,
      number: 8,
      theoremName: 'algorithm_8',
      theoremTab: 'Peano',
      goalPreview: '⊢ (20 : ℕ) + 20 = 40',
      statementCode: 'theorem algorithm_8 : (20 : ℕ) + 20 = 40',
      starterCode: 'theorem algorithm_8 : (20 : ℕ) + 20 = 40 := by\n  sorry\n',
      solutionCode: 'theorem algorithm_8 : (20 : ℕ) + 20 = 40 := by\n  decide\n',
      addTactics: ['decide'],
      addLemmas: ['succ_ne_succ'],
      hints: [],
      unlocksTactics: [
        {
          id: 'decide',
          code: 'decide',
        },
      ],
      unlocksTheorems: [],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'decide',
          kind: 'tactic',
        },
      ],
    },
    {
      slug: 'algorithm-9',
      world: 'algorithm',
      order: 9,
      number: 9,
      theoremName: 'algorithm_9',
      theoremTab: 'Peano',
      goalPreview: '⊢ (2 : ℕ) + 2 ≠ 5',
      statementCode: 'theorem algorithm_9 : (2 : ℕ) + 2 ≠ 5',
      starterCode: 'theorem algorithm_9 : (2 : ℕ) + 2 ≠ 5 := by\n  sorry\n',
      solutionCode: 'theorem algorithm_9 : (2 : ℕ) + 2 ≠ 5 := by\n  decide\n',
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'decide',
          kind: 'tactic',
        },
      ],
    },
  ],
  NNG_ADVMULTIPLICATION_END,
);
