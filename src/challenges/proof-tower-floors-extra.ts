/**
 * 证明爬塔天梯 7F–12F 结构元数据：文案由按语种懒加载的 challenges-content 提供。
 */
import { loadChallengesContent } from '../i18n/challenges-content';
import { localizeTowerFloor } from './proof-tower-types';
import type { TowerFloor } from './proof-tower-types';

if (typeof window === 'undefined') {
  await Promise.all([loadChallengesContent('zh'), loadChallengesContent('en')]);
}

export const EXTRA_TOWER_FLOORS: readonly TowerFloor[] = [
  localizeTowerFloor({
    id: 'f7',
    level: 7,
    monsterId: 'wraith',
    headerCode: 'theorem tower_f7 : ∃ k : Nat, k + 4 = 7 ∧ ¬ (k = 4) := by',
    starterCode: 'theorem tower_f7 : ∃ k : Nat, k + 4 = 7 ∧ ¬ (k = 4) := by\n  sorry\n',
    initialHypotheses: [],
    initialGoals: [
      {
        id: 'main',
        target: '∃ k : Nat, k + 4 = 7 ∧ ¬ (k = 4)',
      },
    ],
    hintCount: 3,
    deck: [
      {
        id: 'use_witness',
        code: 'refine ⟨3, ?_⟩',
        kind: 'finish',
      },
      {
        id: 'constructor',
        code: 'constructor',
        kind: 'split',
      },
      {
        id: 'rfl',
        code: 'rfl',
        kind: 'finish',
      },
      {
        id: 'decide',
        code: 'decide',
        kind: 'auto',
      },
    ],
    parSteps: 4,
    unlocksCode: 'refine / decide',
  }),
  localizeTowerFloor({
    id: 'f8',
    level: 8,
    monsterId: 'treant',
    headerCode: 'theorem tower_f8 (n : Nat) : towerTriple n = 3 * n := by',
    starterCode:
      'def towerTriple : Nat → Nat\n  | 0 => 0\n  | n + 1 => towerTriple n + 3\n\ntheorem tower_f8 (n : Nat) : towerTriple n = 3 * n := by\n  sorry\n',
    initialHypotheses: ['n : Nat'],
    initialGoals: [
      {
        id: 'main',
        target: 'towerTriple n = 3 * n',
      },
    ],
    hintCount: 3,
    deck: [
      {
        id: 'induction_nat',
        code: 'induction n with',
        kind: 'split',
      },
      {
        id: 'nat_zero',
        code: '| zero => rfl',
        kind: 'finish',
      },
      {
        id: 'nat_succ',
        code: '| succ n ih =>\n    have h : towerTriple (n + 1) = towerTriple n + 3 := rfl\n    rw [h, ih, Nat.mul_succ]',
        kind: 'rewrite',
      },
    ],
    parSteps: 3,
    unlocksCode: 'induction',
    preambleCode: 'def towerTriple : Nat → Nat\n  | 0 => 0\n  | n + 1 => towerTriple n + 3\n',
  }),
  localizeTowerFloor({
    id: 'f9',
    level: 9,
    monsterId: 'serpent',
    headerCode:
      'theorem tower_f9 (xs ys : List Nat) :\n    (towerMerge xs ys).length = xs.length + ys.length := by',
    starterCode:
      'def towerMerge : List Nat → List Nat → List Nat\n  | [], ys => ys\n  | x :: xs, ys => x :: towerMerge xs ys\n\ntheorem tower_f9 (xs ys : List Nat) :\n    (towerMerge xs ys).length = xs.length + ys.length := by\n  sorry\n',
    initialHypotheses: ['xs : List Nat', 'ys : List Nat'],
    initialGoals: [
      {
        id: 'main',
        target: '(towerMerge xs ys).length = xs.length + ys.length',
      },
    ],
    hintCount: 3,
    deck: [
      {
        id: 'induction_list',
        code: 'induction xs with',
        kind: 'split',
      },
      {
        id: 'list_nil',
        code: '| nil => simp [towerMerge]',
        kind: 'finish',
      },
      {
        id: 'list_cons',
        code: '| cons x xs ih =>\n    simp only [towerMerge, List.length_cons]\n    rw [ih]\n    omega',
        kind: 'rewrite',
      },
    ],
    parSteps: 3,
    unlocksCode: 'induction / List.length',
    preambleCode:
      'def towerMerge : List Nat → List Nat → List Nat\n  | [], ys => ys\n  | x :: xs, ys => x :: towerMerge xs ys\n',
  }),
  localizeTowerFloor({
    id: 'f10',
    level: 10,
    monsterId: 'oracle',
    headerCode: 'theorem tower_f10 (P : Prop) [Decidable P] : P ∨ ¬ P := by',
    starterCode: 'theorem tower_f10 (P : Prop) [Decidable P] : P ∨ ¬ P := by\n  sorry\n',
    initialHypotheses: ['P : Prop', '[Decidable P]'],
    initialGoals: [
      {
        id: 'main',
        target: 'P ∨ ¬ P',
      },
    ],
    hintCount: 3,
    deck: [
      {
        id: 'by_cases_prop',
        code: 'by_cases h : P',
        kind: 'split',
      },
      {
        id: 'or_left',
        code: '· exact Or.inl h',
        kind: 'finish',
      },
      {
        id: 'or_right',
        code: '· exact Or.inr h',
        kind: 'finish',
      },
    ],
    parSteps: 3,
    unlocksCode: 'by_cases / Or',
  }),
  localizeTowerFloor({
    id: 'f11',
    level: 11,
    monsterId: 'archmage',
    headerCode:
      'theorem tower_f11 (a b : Nat) :\n    (a + b) * (a + b) = a * a + (a * b + b * a) + b * b := by',
    starterCode:
      'theorem tower_f11 (a b : Nat) :\n    (a + b) * (a + b) = a * a + (a * b + b * a) + b * b := by\n  sorry\n',
    initialHypotheses: ['a : Nat', 'b : Nat'],
    initialGoals: [
      {
        id: 'main',
        target: '(a + b) * (a + b) = a * a + (a * b + b * a) + b * b',
      },
    ],
    hintCount: 3,
    deck: [
      {
        id: 'rw_add_mul',
        code: 'rw [Nat.add_mul]',
        kind: 'rewrite',
      },
      {
        id: 'rw_mul_add',
        code: 'rw [Nat.mul_add, Nat.mul_add]',
        kind: 'rewrite',
      },
      {
        id: 'grind',
        code: 'grind',
        kind: 'auto',
      },
    ],
    parSteps: 3,
    unlocksCode: 'Nat.add_mul / Nat.mul_add',
  }),
  localizeTowerFloor({
    id: 'f12',
    level: 12,
    monsterId: 'titan',
    headerCode: 'theorem tower_f12 (n : Nat) :\n    ∃ k : Nat, k = n + 1 ∧ 2 * k = n + n + 2 := by',
    starterCode:
      'theorem tower_f12 (n : Nat) :\n    ∃ k : Nat, k = n + 1 ∧ 2 * k = n + n + 2 := by\n  sorry\n',
    initialHypotheses: ['n : Nat'],
    initialGoals: [
      {
        id: 'main',
        target: '∃ k : Nat, k = n + 1 ∧ 2 * k = n + n + 2',
      },
    ],
    hintCount: 3,
    deck: [
      {
        id: 'use_boss_witness',
        code: 'refine ⟨n + 1, ?_⟩',
        kind: 'finish',
      },
      {
        id: 'constructor',
        code: 'constructor',
        kind: 'split',
      },
      {
        id: 'rfl',
        code: 'rfl',
        kind: 'finish',
      },
      {
        id: 'omega',
        code: 'omega',
        kind: 'auto',
      },
    ],
    parSteps: 4,
    unlocksCode: 'refine / omega / decide',
  }),
];
