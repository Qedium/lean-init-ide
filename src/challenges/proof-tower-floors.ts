/**
 * Proof Tower 12-floor structural metadata (1F–6F core + 7F–12F extra).
 * Every goal is a typed pure-Init Expr AST; every card carries a generic CardAction.
 */
import { loadChallengesContent } from '../i18n/challenges-content';
import { add, and, app, eq, imp, le, n, printExpr, sub, v } from './proof-tower-ast';
import { EXTRA_TOWER_FLOORS } from './proof-tower-floors-extra';
import { localizeTowerFloor } from './proof-tower-types';
import type { TowerFloor, TowerFloorId } from './proof-tower-types';

export type {
  CardAction,
  KernelError,
  KernelErrorCode,
  TowerCard,
  TowerFloor,
  TowerFloorId,
  TowerGoalNode,
  TowerHyp,
  TowerMonsterId,
  TowerRelicId,
  TowerState,
  TowerTacticId,
} from './proof-tower-types';

if (typeof window === 'undefined') {
  await Promise.all([loadChallengesContent('zh'), loadChallengesContent('en')]);
}

const f1Goal = eq(add(n(2), n(2)), n(4));
const f2Goal = eq(add(v('x'), v('y')), n(5));
const f3Goal = eq(v('a'), v('c'));
const f4Goal = imp(v('P'), v('R'));
const f5Goal = and(v('Q'), v('P'));
const f6Goal = eq(add(app('safeWithdraw', v('balance'), v('amount')), v('amount')), v('balance'));

const CORE_TOWER_FLOORS: readonly TowerFloor[] = [
  localizeTowerFloor({
    id: 'f1',
    level: 1,
    monsterId: 'slime',
    headerCode: 'theorem tower_f1 : 2 + 2 = 4 := by',
    starterCode: 'theorem tower_f1 : 2 + 2 = 4 := by\n  sorry\n',
    initialHypotheses: [],
    initialHyps: [],
    initialGoals: [{ id: 'main', expr: f1Goal, target: printExpr(f1Goal) }],
    hintCount: 3,
    deck: [
      { id: 'rfl', code: 'rfl', action: { k: 'rfl' }, kind: 'finish' },
      { id: 'intro_hp', code: 'intro hp', action: { k: 'intro', name: 'hp' }, kind: 'logic' },
    ],
    parSteps: 1,
    unlocksCode: 'rfl',
  }),
  localizeTowerFloor({
    id: 'f2',
    level: 2,
    monsterId: 'goblin',
    headerCode: 'theorem tower_f2 (x y : Nat) (hx : x = 3) (hy : y = 2) : x + y = 5 := by',
    starterCode:
      'theorem tower_f2 (x y : Nat) (hx : x = 3) (hy : y = 2) : x + y = 5 := by\n  sorry\n',
    initialHypotheses: ['hx : x = 3', 'hy : y = 2'],
    initialHyps: [
      { name: 'hx', type: eq(v('x'), n(3)) },
      { name: 'hy', type: eq(v('y'), n(2)) },
    ],
    initialGoals: [{ id: 'main', expr: f2Goal, target: printExpr(f2Goal) }],
    hintCount: 3,
    deck: [
      {
        id: 'rw_hx',
        code: 'rw [hx]',
        action: { k: 'rw', rules: [{ name: 'hx' }] },
        kind: 'rewrite',
      },
      {
        id: 'rw_hy',
        code: 'rw [hy]',
        action: { k: 'rw', rules: [{ name: 'hy' }] },
        kind: 'rewrite',
      },
      { id: 'rfl', code: 'rfl', action: { k: 'rfl' }, kind: 'finish' },
    ],
    parSteps: 2,
    unlocksCode: 'rw [h]',
  }),
  localizeTowerFloor({
    id: 'f3',
    level: 3,
    monsterId: 'golem',
    headerCode: 'theorem tower_f3 (a b c : Nat) (h1 : b = a) (h2 : b = c) : a = c := by',
    starterCode:
      'theorem tower_f3 (a b c : Nat) (h1 : b = a) (h2 : b = c) : a = c := by\n  sorry\n',
    initialHypotheses: ['h1 : b = a', 'h2 : b = c'],
    initialHyps: [
      { name: 'h1', type: eq(v('b'), v('a')) },
      { name: 'h2', type: eq(v('b'), v('c')) },
    ],
    initialGoals: [{ id: 'main', expr: f3Goal, target: printExpr(f3Goal) }],
    hintCount: 3,
    deck: [
      {
        id: 'rw_rev_h1',
        code: 'rw [← h1]',
        action: { k: 'rw', rules: [{ name: 'h1', rev: true }] },
        kind: 'rewrite',
      },
      {
        id: 'rw_h2',
        code: 'rw [h2]',
        action: { k: 'rw', rules: [{ name: 'h2' }] },
        kind: 'rewrite',
      },
      {
        id: 'rw_rev_h2',
        code: 'rw [← h2]',
        action: { k: 'rw', rules: [{ name: 'h2', rev: true }] },
        kind: 'rewrite',
      },
      {
        id: 'rw_h1',
        code: 'rw [h1]',
        action: { k: 'rw', rules: [{ name: 'h1' }] },
        kind: 'rewrite',
      },
    ],
    parSteps: 2,
    unlocksCode: 'rw [← h]',
  }),
  localizeTowerFloor({
    id: 'f4',
    level: 4,
    monsterId: 'sentinel',
    headerCode: 'theorem tower_f4 (P Q R : Prop) (hpq : P → Q) (hqr : Q → R) : P → R := by',
    starterCode:
      'theorem tower_f4 (P Q R : Prop) (hpq : P → Q) (hqr : Q → R) : P → R := by\n  sorry\n',
    initialHypotheses: ['hpq : P → Q', 'hqr : Q → R'],
    initialHyps: [
      { name: 'hpq', type: imp(v('P'), v('Q')) },
      { name: 'hqr', type: imp(v('Q'), v('R')) },
    ],
    initialGoals: [{ id: 'main', expr: f4Goal, target: printExpr(f4Goal) }],
    hintCount: 3,
    deck: [
      { id: 'intro_hp', code: 'intro hp', action: { k: 'intro', name: 'hp' }, kind: 'logic' },
      { id: 'apply_hqr', code: 'apply hqr', action: { k: 'apply', hyp: 'hqr' }, kind: 'logic' },
      { id: 'apply_hpq', code: 'apply hpq', action: { k: 'apply', hyp: 'hpq' }, kind: 'logic' },
      { id: 'exact_hp', code: 'exact hp', action: { k: 'exact', hyp: 'hp' }, kind: 'finish' },
    ],
    parSteps: 4,
    unlocksCode: 'intro / apply',
  }),
  localizeTowerFloor({
    id: 'f5',
    level: 5,
    monsterId: 'hydra',
    headerCode: 'theorem tower_f5 (P Q : Prop) (hp : P) (hq : Q) : Q ∧ P := by',
    starterCode: 'theorem tower_f5 (P Q : Prop) (hp : P) (hq : Q) : Q ∧ P := by\n  sorry\n',
    initialHypotheses: ['hp : P', 'hq : Q'],
    initialHyps: [
      { name: 'hp', type: v('P') },
      { name: 'hq', type: v('Q') },
    ],
    initialGoals: [{ id: 'main', expr: f5Goal, target: printExpr(f5Goal) }],
    hintCount: 3,
    deck: [
      { id: 'constructor', code: 'constructor', action: { k: 'constructor' }, kind: 'split' },
      { id: 'exact_hq', code: 'exact hq', action: { k: 'exact', hyp: 'hq' }, kind: 'finish' },
      { id: 'exact_hp', code: 'exact hp', action: { k: 'exact', hyp: 'hp' }, kind: 'finish' },
    ],
    parSteps: 3,
    unlocksCode: 'constructor',
  }),
  localizeTowerFloor({
    id: 'f6',
    level: 6,
    monsterId: 'king',
    headerCode:
      'theorem tower_f6 (balance amount : Nat) (h : amount ≤ balance) :\n    safeWithdraw balance amount + amount = balance := by',
    starterCode:
      'def safeWithdraw (balance amount : Nat) : Nat :=\n  balance - amount\n\ntheorem tower_f6 (balance amount : Nat) (h : amount ≤ balance) :\n    safeWithdraw balance amount + amount = balance := by\n  sorry\n',
    initialHypotheses: ['safeWithdraw := balance - amount', 'h : amount ≤ balance'],
    initialHyps: [
      { name: 'safeWithdraw', type: v('Nat'), raw: 'safeWithdraw := balance - amount' },
      { name: 'h', type: le(v('amount'), v('balance')) },
    ],
    initialGoals: [{ id: 'main', expr: f6Goal, target: printExpr(f6Goal) }],
    hintCount: 3,
    defs: {
      safeWithdraw: { params: ['balance', 'amount'], body: sub(v('balance'), v('amount')) },
    },
    deck: [
      {
        id: 'unfold_withdraw',
        code: 'unfold safeWithdraw',
        action: { k: 'unfold', name: 'safeWithdraw' },
        kind: 'rewrite',
      },
      { id: 'omega', code: 'omega', action: { k: 'omega' }, kind: 'auto' },
      {
        id: 'exact_sub_add_cancel',
        code: 'exact Nat.sub_add_cancel h',
        action: { k: 'exact_lemma', lemma: 'Nat.sub_add_cancel', arg: 'h' },
        kind: 'finish',
      },
      { id: 'rfl', code: 'rfl', action: { k: 'rfl' }, kind: 'finish' },
    ],
    parSteps: 2,
    unlocksCode: 'unfold / omega',
    preambleCode: 'def safeWithdraw (balance amount : Nat) : Nat :=\n  balance - amount\n',
  }),
];

export const TOWER_FLOORS: readonly TowerFloor[] = [...CORE_TOWER_FLOORS, ...EXTRA_TOWER_FLOORS];

export const towerFloorById = (id: TowerFloorId | string | undefined): TowerFloor =>
  TOWER_FLOORS.find((floor) => floor.id === id) ?? TOWER_FLOORS[0]!;
