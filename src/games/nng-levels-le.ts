/**
 * NNG4 le 世界关卡结构元数据：故事/提示/图鉴文案由按语种懒加载的 games-content 提供。
 */
import { NNG_ADVADDITION_END } from './nng-levels-advanced-addition';
import { buildNngWorldLevels } from './nng-progression';

export const { levels: NNG_LE_LEVELS, next: NNG_LE_END } = buildNngWorldLevels(
  [
    {
      slug: 'le-1',
      world: 'le',
      order: 1,
      number: 1,
      theoremName: 'le_refl',
      theoremTab: '≤',
      goalPreview: 'x : ℕ\n⊢ x ≤ x',
      statementCode: 'theorem le_refl (x : ℕ) : x ≤ x',
      starterCode: 'theorem le_refl (x : ℕ) : x ≤ x := by\n  sorry\n',
      solutionCode: 'theorem le_refl (x : ℕ) : x ≤ x := by\n  use 0\n  rw [add_zero]\n  rfl\n',
      addTactics: ['use'],
      addLemmas: ['add_left_eq_zero'],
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
          id: 'use',
          code: 'use',
        },
      ],
      unlocksTheorems: [
        {
          name: 'le_refl',
        },
      ],
      unlocksDefinitions: [
        {
          name: 'LE',
        },
      ],
      quickChips: [
        {
          snippet: 'use 0',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom le_refl (x : ℕ) : x ≤ x',
    },
    {
      slug: 'le-2',
      world: 'le',
      order: 2,
      number: 2,
      theoremName: 'zero_le',
      theoremTab: '≤',
      goalPreview: 'x : ℕ\n⊢ 0 ≤ x',
      statementCode: 'theorem zero_le (x : ℕ) : 0 ≤ x',
      starterCode: 'theorem zero_le (x : ℕ) : 0 ≤ x := by\n  sorry\n',
      solutionCode: 'theorem zero_le (x : ℕ) : 0 ≤ x := by\n  use x\n  rw [zero_add]\n  rfl\n',
      addLemmas: ['le_refl'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'zero_le',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'use x',
          kind: 'tactic',
        },
        {
          snippet: 'rw [zero_add]',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom zero_le (x : ℕ) : 0 ≤ x',
    },
    {
      slug: 'le-3',
      world: 'le',
      order: 3,
      number: 3,
      theoremName: 'le_succ_self',
      theoremTab: '+',
      goalPreview: 'x : ℕ\n⊢ x ≤ succ x',
      statementCode: 'theorem le_succ_self (x : ℕ) : x ≤ succ x',
      starterCode: 'theorem le_succ_self (x : ℕ) : x ≤ succ x := by\n  sorry\n',
      solutionCode:
        'theorem le_succ_self (x : ℕ) : x ≤ succ x := by\n  use 1\n  rw [succ_eq_add_one]\n  rfl\n',
      addLemmas: ['zero_le'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'le_succ_self',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'use 1',
          kind: 'tactic',
        },
        {
          snippet: 'rw [succ_eq_add_one]',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom le_succ_self (x : ℕ) : x ≤ succ x',
    },
    {
      slug: 'le-4',
      world: 'le',
      order: 4,
      number: 4,
      theoremName: 'le_trans',
      theoremTab: '≤',
      goalPreview: 'x y z : ℕ\nhxy : x ≤ y\nhyz : y ≤ z\n⊢ x ≤ z',
      statementCode: 'theorem le_trans (x y z : ℕ) (hxy : x ≤ y) (hyz : y ≤ z) : x ≤ z',
      starterCode:
        'theorem le_trans (x y z : ℕ) (hxy : x ≤ y) (hyz : y ≤ z) : x ≤ z := by\n  sorry\n',
      solutionCode:
        'theorem le_trans (x y z : ℕ) (hxy : x ≤ y) (hyz : y ≤ z) : x ≤ z := by\n  cases hxy with a ha\n  cases hyz with b hb\n  use a + b\n  rw [hb, ha]\n  exact add_assoc x a b\n',
      addLemmas: ['le_succ_self'],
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
          name: 'le_trans',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'cases hxy with a ha',
          kind: 'tactic',
        },
        {
          snippet: 'cases hyz with b hb',
          kind: 'tactic',
        },
        {
          snippet: 'use a + b',
          kind: 'tactic',
        },
        {
          snippet: 'rw [hb, ha]',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom le_trans (x y z : ℕ) (hxy : x ≤ y) (hyz : y ≤ z) : x ≤ z',
    },
    {
      slug: 'le-5',
      world: 'le',
      order: 5,
      number: 5,
      theoremName: 'le_zero',
      theoremTab: '+',
      goalPreview: 'x : ℕ\nhx : x ≤ 0\n⊢ x = 0',
      statementCode: 'theorem le_zero (x : ℕ) (hx : x ≤ 0) : x = 0',
      starterCode: 'theorem le_zero (x : ℕ) (hx : x ≤ 0) : x = 0 := by\n  sorry\n',
      solutionCode:
        'theorem le_zero (x : ℕ) (hx : x ≤ 0) : x = 0 := by\n  cases hx with y hy\n  symm at hy\n  apply add_right_eq_zero at hy\n  exact hy\n',
      addLemmas: ['le_trans'],
      hints: [
        {
          hidden: true,
        },
      ],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'le_zero',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'cases hx with y hy',
          kind: 'tactic',
        },
        {
          snippet: 'symm at hy',
          kind: 'tactic',
        },
        {
          snippet: 'apply add_right_eq_zero at hy',
          kind: 'tactic',
        },
        {
          snippet: 'exact hy',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom le_zero (x : ℕ) (hx : x ≤ 0) : x = 0',
    },
    {
      slug: 'le-6',
      world: 'le',
      order: 6,
      number: 6,
      theoremName: 'le_antisymm',
      theoremTab: '≤',
      goalPreview: 'x y : ℕ\nhxy : x ≤ y\nhyx : y ≤ x\n⊢ x = y',
      statementCode: 'theorem le_antisymm (x y : ℕ) (hxy : x ≤ y) (hyx : y ≤ x) : x = y',
      starterCode:
        'theorem le_antisymm (x y : ℕ) (hxy : x ≤ y) (hyx : y ≤ x) : x = y := by\n  sorry\n',
      solutionCode:
        'theorem le_antisymm (x y : ℕ) (hxy : x ≤ y) (hyx : y ≤ x) : x = y := by\n  cases hxy with a ha\n  cases hyx with b hb\n  rw [ha]\n  rw [ha, add_assoc] at hb\n  symm at hb\n  apply add_right_eq_self at hb\n  apply add_right_eq_zero at hb\n  rw [hb, add_zero]\n  rfl\n',
      addLemmas: ['le_zero'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'le_antisymm',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'cases hxy with a ha',
          kind: 'tactic',
        },
        {
          snippet: 'cases hyx with b hb',
          kind: 'tactic',
        },
        {
          snippet: 'rw [ha]',
          kind: 'tactic',
        },
        {
          snippet: 'rw [ha, add_assoc] at hb',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom le_antisymm (x y : ℕ) (hxy : x ≤ y) (hyx : y ≤ x) : x = y',
    },
    {
      slug: 'le-7',
      world: 'le',
      order: 7,
      number: 7,
      theoremName: 'le_7',
      theoremTab: '≤',
      goalPreview: 'x y : ℕ\nh : x = 37 ∨ y = 42\n⊢ y = 42 ∨ x = 37',
      statementCode: 'theorem le_7 (x y : ℕ) (h : x = 37 ∨ y = 42) : y = 42 ∨ x = 37',
      starterCode:
        'theorem le_7 (x y : ℕ) (h : x = 37 ∨ y = 42) : y = 42 ∨ x = 37 := by\n  sorry\n',
      solutionCode:
        'theorem le_7 (x y : ℕ) (h : x = 37 ∨ y = 42) : y = 42 ∨ x = 37 := by\n  cases h with hx hy\n  right\n  exact hx\n  left\n  exact hy\n',
      addTactics: ['left', 'right'],
      addLemmas: ['le_antisymm'],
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
          id: 'left',
          code: 'left',
        },
        {
          id: 'right',
          code: 'right',
        },
      ],
      unlocksTheorems: [],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'left',
          kind: 'tactic',
        },
        {
          snippet: 'right',
          kind: 'tactic',
        },
      ],
    },
    {
      slug: 'le-8',
      world: 'le',
      order: 8,
      number: 8,
      theoremName: 'le_total',
      theoremTab: '≤',
      goalPreview: 'x y : ℕ\n⊢ x ≤ y ∨ y ≤ x',
      statementCode: 'theorem le_total (x y : ℕ) : x ≤ y ∨ y ≤ x',
      starterCode: 'theorem le_total (x y : ℕ) : x ≤ y ∨ y ≤ x := by\n  sorry\n',
      solutionCode:
        'theorem le_total (x y : ℕ) : x ≤ y ∨ y ≤ x := by\n  induction y with d hd\n  right\n  exact zero_le x\n  cases hd with h1 h2\n  left\n  cases h1 with e h1\n  rw [h1]\n  use e + 1\n  rw [succ_eq_add_one, add_assoc]\n  rfl\n  cases h2 with e he\n  cases e with a\n  rw [he]\n  left\n  rw [add_zero]\n  use 1\n  exact succ_eq_add_one d\n  right\n  use a\n  rw [add_succ] at he\n  rw [succ_add]\n  exact he\n',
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
      unlocksTheorems: [
        {
          name: 'le_total',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'induction y with d hd',
          kind: 'tactic',
        },
        {
          snippet: 'right',
          kind: 'tactic',
        },
        {
          snippet: 'exact zero_le x',
          kind: 'tactic',
        },
        {
          snippet: 'cases hd with h1 h2',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom le_total (x y : ℕ) : x ≤ y ∨ y ≤ x',
    },
    {
      slug: 'le-9',
      world: 'le',
      order: 9,
      number: 9,
      theoremName: 'le_of_succ_le_succ',
      theoremTab: '≤',
      goalPreview: 'x y : ℕ\nhx : succ x ≤ succ y\n⊢ x ≤ y',
      statementCode: 'theorem le_of_succ_le_succ (x y : ℕ) (hx : succ x ≤ succ y) : x ≤ y',
      starterCode:
        'theorem le_of_succ_le_succ (x y : ℕ) (hx : succ x ≤ succ y) : x ≤ y := by\n  sorry\n',
      solutionCode:
        'theorem le_of_succ_le_succ (x y : ℕ) (hx : succ x ≤ succ y) : x ≤ y := by\n  cases hx with d hd\n  use d\n  rw [succ_add] at hd\n  apply succ_inj at hd\n  exact hd\n',
      addLemmas: ['le_total'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'le_of_succ_le_succ',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'cases hx with d hd',
          kind: 'tactic',
        },
        {
          snippet: 'use d',
          kind: 'tactic',
        },
        {
          snippet: 'rw [succ_add] at hd',
          kind: 'tactic',
        },
        {
          snippet: 'apply succ_inj at hd',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom le_of_succ_le_succ (x y : ℕ) (hx : succ x ≤ succ y) : x ≤ y',
    },
    {
      slug: 'le-10',
      world: 'le',
      order: 10,
      number: 10,
      theoremName: 'le_one',
      theoremTab: '≤',
      goalPreview: 'x : ℕ\nhx : x ≤ 1\n⊢ x = 0 ∨ x = 1',
      statementCode: 'theorem le_one (x : ℕ) (hx : x ≤ 1) : x = 0 ∨ x = 1',
      starterCode: 'theorem le_one (x : ℕ) (hx : x ≤ 1) : x = 0 ∨ x = 1 := by\n  sorry\n',
      solutionCode:
        'theorem le_one (x : ℕ) (hx : x ≤ 1) : x = 0 ∨ x = 1 := by\n  cases x with y\n  left\n  rfl\n  rw [one_eq_succ_zero] at hx ⊢\n  apply le_of_succ_le_succ at hx\n  apply le_zero at hx\n  rw [hx]\n  right\n  rfl\n',
      addLemmas: ['le_of_succ_le_succ'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'le_one',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'cases x with y',
          kind: 'tactic',
        },
        {
          snippet: 'left',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
        {
          snippet: 'rw [one_eq_succ_zero] at hx ⊢',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom le_one (x : ℕ) (hx : x ≤ 1) : x = 0 ∨ x = 1',
    },
    {
      slug: 'le-11',
      world: 'le',
      order: 11,
      number: 11,
      theoremName: 'le_two',
      theoremTab: '012',
      goalPreview: 'x : ℕ\nhx : x ≤ 2\n⊢ x = 0 ∨ x = 1 ∨ x = 2',
      statementCode: 'theorem le_two (x : ℕ) (hx : x ≤ 2) : x = 0 ∨ x = 1 ∨ x = 2',
      starterCode: 'theorem le_two (x : ℕ) (hx : x ≤ 2) : x = 0 ∨ x = 1 ∨ x = 2 := by\n  sorry\n',
      solutionCode:
        'theorem le_two (x : ℕ) (hx : x ≤ 2) : x = 0 ∨ x = 1 ∨ x = 2 := by\n  cases x with y\n  left\n  rfl\n  cases y with z\n  right\n  left\n  rw [one_eq_succ_zero]\n  rfl\n  rw [two_eq_succ_one, one_eq_succ_zero] at hx ⊢\n  apply le_of_succ_le_succ at hx\n  apply le_of_succ_le_succ at hx\n  apply le_zero at hx\n  rw [hx]\n  right\n  right\n  rfl\n',
      addLemmas: ['le_one'],
      hints: [],
      unlocksTactics: [],
      unlocksTheorems: [
        {
          name: 'le_two',
        },
      ],
      unlocksDefinitions: [],
      quickChips: [
        {
          snippet: 'cases x with y',
          kind: 'tactic',
        },
        {
          snippet: 'left',
          kind: 'tactic',
        },
        {
          snippet: 'rfl',
          kind: 'tactic',
        },
        {
          snippet: 'cases y with z',
          kind: 'tactic',
        },
      ],
      preludeTheorem: 'axiom le_two (x : ℕ) (hx : x ≤ 2) : x = 0 ∨ x = 1 ∨ x = 2',
    },
  ],
  NNG_ADVADDITION_END,
);
