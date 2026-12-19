/**
 * Proof Tower 7F–12F structural metadata with typed pure-Init Expr AST goals.
 * Macro cards (f8.nat_succ, f9.list_cons) are replaced by atomic composable tactics.
 */
import { loadChallengesContent } from '../i18n/challenges-content';
import { add, and, app, eq, ex, len, mul, n, not, or, printExpr, v } from './proof-tower-ast';
import { localizeTowerFloor } from './proof-tower-types';
import type { TowerFloor } from './proof-tower-types';

if (typeof window === 'undefined') {
  await Promise.all([loadChallengesContent('zh'), loadChallengesContent('en')]);
}

const f7Goal = ex('k', 'Nat', and(eq(add(v('k'), n(4)), n(7)), not(eq(v('k'), n(4)))));
const f8Goal = eq(app('towerTriple', v('n')), mul(n(3), v('n')));
const f9Goal = eq(len(app('towerMerge', v('xs'), v('ys'))), add(len(v('xs')), len(v('ys'))));
const f10Goal = or(v('P'), not(v('P')));
const f11Goal = eq(
  mul(add(v('a'), v('b')), add(v('a'), v('b'))),
  add(add(mul(v('a'), v('a')), add(mul(v('a'), v('b')), mul(v('b'), v('a')))), mul(v('b'), v('b'))),
);
const f12Goal = ex(
  'k',
  'Nat',
  and(eq(v('k'), add(v('n'), n(1))), eq(mul(n(2), v('k')), add(add(v('n'), v('n')), n(2)))),
);

export const EXTRA_TOWER_FLOORS: readonly TowerFloor[] = [
  localizeTowerFloor({
    id: 'f7',
    level: 7,
    monsterId: 'wraith',
    headerCode: 'theorem tower_f7 : ∃ k : Nat, k + 4 = 7 ∧ ¬ (k = 4) := by',
    starterCode: 'theorem tower_f7 : ∃ k : Nat, k + 4 = 7 ∧ ¬ (k = 4) := by\n  sorry\n',
    initialHypotheses: [],
    initialHyps: [],
    initialGoals: [{ id: 'main', expr: f7Goal, target: printExpr(f7Goal) }],
    hintCount: 3,
    deck: [
      {
        id: 'use_witness',
        code: 'refine ⟨3, ?_⟩',
        action: { k: 'refine', witness: n(3) },
        kind: 'finish',
      },
      { id: 'constructor', code: 'constructor', action: { k: 'constructor' }, kind: 'split' },
      { id: 'rfl', code: 'rfl', action: { k: 'rfl' }, kind: 'finish' },
      { id: 'decide', code: 'decide', action: { k: 'decide' }, kind: 'auto' },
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
    initialHyps: [{ name: 'n', type: v('Nat') }],
    initialGoals: [{ id: 'main', expr: f8Goal, target: printExpr(f8Goal) }],
    hintCount: 3,
    deck: [
      {
        id: 'induction_nat',
        code: 'induction n with',
        action: { k: 'induction', target: 'n', kind: 'nat' },
        kind: 'split',
      },
      { id: 'rfl', code: 'rfl', action: { k: 'rfl' }, kind: 'finish' },
      {
        id: 'unfold_triple',
        code: 'unfold towerTriple',
        action: { k: 'unfold', name: 'towerTriple' },
        kind: 'rewrite',
      },
      {
        id: 'rw_ih',
        code: 'rw [ih]',
        action: { k: 'rw', rules: [{ name: 'ih' }] },
        kind: 'rewrite',
      },
      {
        id: 'rw_mul_succ',
        code: 'rw [Nat.mul_succ]',
        action: { k: 'rw', rules: [{ name: 'Nat.mul_succ' }] },
        kind: 'rewrite',
      },
    ],
    parSteps: 5,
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
    initialHyps: [
      { name: 'xs', type: v('List Nat') },
      { name: 'ys', type: v('List Nat') },
    ],
    initialGoals: [{ id: 'main', expr: f9Goal, target: printExpr(f9Goal) }],
    hintCount: 3,
    deck: [
      {
        id: 'induction_list',
        code: 'induction xs with',
        action: { k: 'induction', target: 'xs', kind: 'list' },
        kind: 'split',
      },
      {
        id: 'simp_merge',
        code: 'simp [towerMerge]',
        action: { k: 'simp', names: ['towerMerge'] },
        kind: 'finish',
      },
      {
        id: 'simp_cons',
        code: 'simp only [towerMerge, List.length_cons]',
        action: { k: 'simp', names: ['towerMerge', 'List.length_cons'], only: true },
        kind: 'rewrite',
      },
      {
        id: 'rw_ih',
        code: 'rw [ih]',
        action: { k: 'rw', rules: [{ name: 'ih' }] },
        kind: 'rewrite',
      },
      { id: 'omega', code: 'omega', action: { k: 'omega' }, kind: 'auto' },
    ],
    parSteps: 5,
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
    initialHyps: [
      { name: 'P', type: v('Prop') },
      { name: '_inst', type: v('Prop'), raw: '[Decidable P]' },
    ],
    initialGoals: [{ id: 'main', expr: f10Goal, target: printExpr(f10Goal) }],
    hintCount: 3,
    deck: [
      {
        id: 'by_cases_prop',
        code: 'by_cases h : P',
        action: { k: 'byCases', hyp: 'h', prop: v('P') },
        kind: 'split',
      },
      {
        id: 'or_left',
        code: '· exact Or.inl h',
        action: { k: 'exact_or', side: 'inl', hyp: 'h' },
        kind: 'finish',
      },
      {
        id: 'or_right',
        code: '· exact Or.inr h',
        action: { k: 'exact_or', side: 'inr', hyp: 'h' },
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
    initialHyps: [
      { name: 'a', type: v('Nat') },
      { name: 'b', type: v('Nat') },
    ],
    initialGoals: [{ id: 'main', expr: f11Goal, target: printExpr(f11Goal) }],
    hintCount: 3,
    deck: [
      {
        id: 'rw_add_mul',
        code: 'rw [Nat.add_mul]',
        action: { k: 'rw', rules: [{ name: 'Nat.add_mul' }] },
        kind: 'rewrite',
      },
      {
        id: 'rw_mul_add',
        code: 'rw [Nat.mul_add, Nat.mul_add]',
        action: { k: 'rw', rules: [{ name: 'Nat.mul_add' }, { name: 'Nat.mul_add' }] },
        kind: 'rewrite',
      },
      { id: 'grind', code: 'grind', action: { k: 'grind' }, kind: 'auto' },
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
    initialHyps: [{ name: 'n', type: v('Nat') }],
    initialGoals: [{ id: 'main', expr: f12Goal, target: printExpr(f12Goal) }],
    hintCount: 3,
    deck: [
      {
        id: 'use_boss_witness',
        code: 'refine ⟨n + 1, ?_⟩',
        action: { k: 'refine', witness: add(v('n'), n(1)) },
        kind: 'finish',
      },
      { id: 'constructor', code: 'constructor', action: { k: 'constructor' }, kind: 'split' },
      { id: 'rfl', code: 'rfl', action: { k: 'rfl' }, kind: 'finish' },
      { id: 'omega', code: 'omega', action: { k: 'omega' }, kind: 'auto' },
    ],
    parSteps: 4,
    unlocksCode: 'refine / omega / decide',
  }),
];
