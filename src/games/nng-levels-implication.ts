/**
 * NNG4 implication 世界关卡结构元数据：故事/提示/图鉴文案由按语种懒加载的 games-content 提供。
 */
import { NNG_POWER_END } from './nng-levels-power';
import { buildNngWorldLevels } from './nng-progression';

export const { levels: NNG_IMPLICATION_LEVELS, next: NNG_IMPLICATION_END } = buildNngWorldLevels(
  [
    {
      slug: 'implication-1',
      world: 'implication',
      order: 1,
      number: 1,
      theoremName: 'implication_1',
      theoremTab: '',
      goalPreview: 'x y z : ℕ\nh1 : x + y = 37\nh2 : 3 * x + z = 42\n⊢ x + y = 37',
      statementCode:
        'theorem implication_1 (x y z : ℕ) (h1 : x + y = 37) (h2 : 3 * x + z = 42) : x + y = 37',
      starterCode:
        'theorem implication_1 (x y z : ℕ) (h1 : x + y = 37) (h2 : 3 * x + z = 42) : x + y = 37 := by\n  sorry\n',
      solutionCode:
        'theorem implication_1 (x y z : ℕ) (h1 : x + y = 37) (h2 : 3 * x + z = 42) : x + y = 37 := by\n  exact h1\n',
      addTactics: ['exact'],
      hints: [
        {
          hidden: false,
        },
      ],
      unlocksTactics: [
        {
          id: 'exact',
          code: 'exact',
        },
      ],
      unlocksTheorems: [],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'exact h1',
          kind: 'tactic',
        },
      ],
    },
    {
      slug: 'implication-2',
      world: 'implication',
      order: 2,
      number: 2,
      theoremName: 'implication_2',
      theoremTab: '',
      goalPreview: 'x y : ℕ\nh : 0 + x = 0 + y + 2\n⊢ x = y + 2',
      statementCode: 'theorem implication_2 (x y : ℕ) (h : 0 + x = 0 + y + 2) : x = y + 2',
      starterCode:
        'theorem implication_2 (x y : ℕ) (h : 0 + x = 0 + y + 2) : x = y + 2 := by\n  sorry\n',
      solutionCode:
        'theorem implication_2 (x y : ℕ) (h : 0 + x = 0 + y + 2) : x = y + 2 := by\n  rw [zero_add] at h\n  rw [zero_add] at h\n  exact h\n',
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
      ],
      unlocksTactics: [],
      unlocksTheorems: [],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'rw [zero_add] at h',
          kind: 'tactic',
        },
        {
          snippet: 'exact h',
          kind: 'tactic',
        },
      ],
    },
    {
      slug: 'implication-3',
      world: 'implication',
      order: 3,
      number: 3,
      theoremName: 'implication_3',
      theoremTab: 'Peano',
      goalPreview: 'x y : ℕ\nh1 : x = 37\nh2 : x = 37 → y = 42\n⊢ y = 42',
      statementCode:
        'theorem implication_3 (x y : ℕ) (h1 : x = 37) (h2 : x = 37 → y = 42) : y = 42',
      starterCode:
        'theorem implication_3 (x y : ℕ) (h1 : x = 37) (h2 : x = 37 → y = 42) : y = 42 := by\n  sorry\n',
      solutionCode:
        'theorem implication_3 (x y : ℕ) (h1 : x = 37) (h2 : x = 37 → y = 42) : y = 42 := by\n  apply h2 at h1\n  exact h1\n',
      addTactics: ['apply'],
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
          id: 'apply',
          code: 'apply',
        },
      ],
      unlocksTheorems: [],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'apply h2 at h1',
          kind: 'tactic',
        },
      ],
    },
    {
      slug: 'implication-4',
      world: 'implication',
      order: 4,
      number: 4,
      theoremName: 'implication_4',
      theoremTab: 'Peano',
      goalPreview: 'x : ℕ\nh : x + 1 = 4\n⊢ x = 3',
      statementCode: 'theorem implication_4 (x : ℕ) (h : x + 1 = 4) : x = 3',
      starterCode: 'theorem implication_4 (x : ℕ) (h : x + 1 = 4) : x = 3 := by\n  sorry\n',
      solutionCode:
        'theorem implication_4 (x : ℕ) (h : x + 1 = 4) : x = 3 := by\n  rw [four_eq_succ_three] at h\n  rw [←succ_eq_add_one] at h\n  apply succ_inj at h\n  exact h\n',
      addLemmas: ['succ_inj'],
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
      unlocksTheorems: [
        {
          name: 'succ_inj',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'rw [succ_inj]',
          kind: 'lemma',
        },
      ],
    },
    {
      slug: 'implication-5',
      world: 'implication',
      order: 5,
      number: 5,
      theoremName: 'implication_5',
      theoremTab: 'Peano',
      goalPreview: 'x : ℕ\nh : x + 1 = 4\n⊢ x = 3',
      statementCode: 'theorem implication_5 (x : ℕ) (h : x + 1 = 4) : x = 3',
      starterCode: 'theorem implication_5 (x : ℕ) (h : x + 1 = 4) : x = 3 := by\n  sorry\n',
      solutionCode:
        'theorem implication_5 (x : ℕ) (h : x + 1 = 4) : x = 3 := by\n  apply succ_inj\n  rw [succ_eq_add_one]\n  rw [← four_eq_succ_three]\n  exact h\n',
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
          hidden: false,
        },
      ],
      unlocksTactics: [],
      unlocksTheorems: [],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'apply succ_inj',
          kind: 'tactic',
        },
        {
          snippet: 'rw [succ_eq_add_one]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [← four_eq_succ_three]',
          kind: 'tactic',
        },
        {
          snippet: 'exact h',
          kind: 'tactic',
        },
      ],
    },
    {
      slug: 'implication-6',
      world: 'implication',
      order: 6,
      number: 6,
      theoremName: 'implication_6',
      theoremTab: '',
      goalPreview: 'x : ℕ\n⊢ x = 37 → x = 37',
      statementCode: 'theorem implication_6 (x : ℕ) : x = 37 → x = 37',
      starterCode: 'theorem implication_6 (x : ℕ) : x = 37 → x = 37 := by\n  sorry\n',
      solutionCode: 'theorem implication_6 (x : ℕ) : x = 37 → x = 37 := by\n  intro h\n  exact h\n',
      addTactics: ['intro'],
      hints: [
        {
          hidden: false,
        },
        {
          hidden: true,
        },
      ],
      unlocksTactics: [
        {
          id: 'intro',
          code: 'intro',
        },
      ],
      unlocksTheorems: [],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'intro h',
          kind: 'tactic',
        },
      ],
    },
    {
      slug: 'implication-7',
      world: 'implication',
      order: 7,
      number: 7,
      theoremName: 'implication_7',
      theoremTab: '',
      goalPreview: 'x y : ℕ\n⊢ x + 1 = y + 1 → x = y',
      statementCode: 'theorem implication_7 (x y : ℕ) : x + 1 = y + 1 → x = y',
      starterCode: 'theorem implication_7 (x y : ℕ) : x + 1 = y + 1 → x = y := by\n  sorry\n',
      solutionCode:
        'theorem implication_7 (x y : ℕ) : x + 1 = y + 1 → x = y := by\n  intro h\n  repeat rw [← succ_eq_add_one] at h\n  apply succ_inj at h\n  exact h\n',
      hints: [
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
      unlocksTheorems: [],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'intro h',
          kind: 'tactic',
        },
        {
          snippet: 'repeat rw [← succ_eq_add_one] at h',
          kind: 'tactic',
        },
        {
          snippet: 'apply succ_inj at h',
          kind: 'tactic',
        },
        {
          snippet: 'exact h',
          kind: 'tactic',
        },
      ],
    },
    {
      slug: 'implication-8',
      world: 'implication',
      order: 8,
      number: 8,
      theoremName: 'implication_8',
      theoremTab: 'Peano',
      goalPreview: 'x y : ℕ\nh1 : x = y\nh2 : x ≠ y\n⊢ False',
      statementCode: 'theorem implication_8 (x y : ℕ) (h1 : x = y) (h2 : x ≠ y) : False',
      starterCode:
        'theorem implication_8 (x y : ℕ) (h1 : x = y) (h2 : x ≠ y) : False := by\n  sorry\n',
      solutionCode:
        'theorem implication_8 (x y : ℕ) (h1 : x = y) (h2 : x ≠ y) : False := by\n  apply h2 at h1\n  exact h1\n',
      hints: [
        {
          hidden: false,
        },
      ],
      unlocksTactics: [],
      unlocksTheorems: [],
      unlocksDefinitions: [
        {
          name: 'Ne',
        },
      ],
      quickChips: [
        {
          snippet: 'apply h2 at h1',
          kind: 'tactic',
        },
        {
          snippet: 'exact h1',
          kind: 'tactic',
        },
      ],
    },
    {
      slug: 'implication-9',
      world: 'implication',
      order: 9,
      number: 9,
      theoremName: 'zero_ne_one',
      theoremTab: 'Peano',
      goalPreview: '⊢ (0 : ℕ) ≠ 1',
      statementCode: 'theorem zero_ne_one : (0 : ℕ) ≠ 1',
      starterCode: 'theorem zero_ne_one : (0 : ℕ) ≠ 1 := by\n  sorry\n',
      solutionCode:
        'theorem zero_ne_one : (0 : ℕ) ≠ 1 := by\n  intro h\n  rw [one_eq_succ_zero] at h  \n  apply zero_ne_succ at h \n  exact h\n',
      addLemmas: ['zero_ne_succ'],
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
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'zero_ne_succ',
        },
        {
          name: 'zero_ne_one',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'rw [zero_ne_succ]',
          kind: 'lemma',
        },
      ],
      preludeTheorem: 'axiom zero_ne_one : (0 : ℕ) ≠ 1',
    },
    {
      slug: 'implication-10',
      world: 'implication',
      order: 10,
      number: 10,
      theoremName: 'one_ne_zero',
      theoremTab: '012',
      goalPreview: '⊢ (1 : ℕ) ≠ 0',
      statementCode: 'theorem one_ne_zero : (1 : ℕ) ≠ 0',
      starterCode: 'theorem one_ne_zero : (1 : ℕ) ≠ 0 := by\n  sorry\n',
      solutionCode: 'theorem one_ne_zero : (1 : ℕ) ≠ 0 := by\n  symm\n  exact zero_ne_one\n',
      addTactics: ['symm'],
      addLemmas: ['zero_ne_one'],
      hints: [],
      unlocksTactics: [
        {
          id: 'symm',
          code: 'symm',
        },
      ],
      unlocksTheorems: [
        {
          name: 'one_ne_zero',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'symm',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom one_ne_zero : (1 : ℕ) ≠ 0',
    },
    {
      slug: 'implication-11',
      world: 'implication',
      order: 11,
      number: 11,
      theoremName: 'implication_11',
      theoremTab: 'Peano',
      goalPreview: '⊢ succ (succ 0) + succ (succ 0) ≠ succ (succ (succ (succ (succ 0))))',
      statementCode:
        'theorem implication_11 : succ (succ 0) + succ (succ 0) ≠ succ (succ (succ (succ (succ 0))))',
      starterCode:
        'theorem implication_11 : succ (succ 0) + succ (succ 0) ≠ succ (succ (succ (succ (succ 0)))) := by\n  sorry\n',
      solutionCode:
        'theorem implication_11 : succ (succ 0) + succ (succ 0) ≠ succ (succ (succ (succ (succ 0)))) := by\n  intro h\n  rw [add_succ, add_succ, add_zero] at h\n  repeat apply succ_inj at h\n  apply zero_ne_succ at h\n  exact h\n',
      addLemmas: ['one_ne_zero'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'intro h',
          kind: 'tactic',
        },
        {
          snippet: 'rw [add_succ, add_succ, add_zero] at h',
          kind: 'tactic',
        },
        {
          snippet: 'repeat apply succ_inj at h',
          kind: 'tactic',
        },
        {
          snippet: 'apply zero_ne_succ at h',
          kind: 'tactic',
        },
      ],
    },
  ],
  NNG_POWER_END,
);
