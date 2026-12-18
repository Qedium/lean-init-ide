/**
 * 证明爬塔天梯 12 层核心关卡结构元数据与关卡牌组。
 */
import { loadChallengesContent } from '../i18n/challenges-content';
import { EXTRA_TOWER_FLOORS } from './proof-tower-floors-extra';
import { localizeTowerFloor } from './proof-tower-types';
import type { TowerFloor, TowerFloorId } from './proof-tower-types';

export type {
  TowerCard,
  TowerFloor,
  TowerFloorId,
  TowerGoalNode,
  TowerMonsterId,
  TowerState,
  TowerTacticId,
} from './proof-tower-types';

if (typeof window === 'undefined') {
  await Promise.all([loadChallengesContent('zh'), loadChallengesContent('en')]);
}

const CORE_TOWER_FLOORS: readonly TowerFloor[] = [
  localizeTowerFloor({
    id: 'f1',
    level: 1,
    monsterId: 'slime',
    headerCode: 'theorem tower_f1 : 2 + 2 = 4 := by',
    starterCode: 'theorem tower_f1 : 2 + 2 = 4 := by\n  sorry\n',
    initialHypotheses: [],
    initialGoals: [
      {
        id: 'main',
        target: '2 + 2 = 4',
      },
    ],
    hintCount: 3,
    deck: [
      {
        id: 'rfl',
        code: 'rfl',
        kind: 'finish',
      },
      {
        id: 'intro_hp',
        code: 'intro hp',
        kind: 'logic',
      },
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
    initialGoals: [
      {
        id: 'main',
        target: 'x + y = 5',
      },
    ],
    hintCount: 3,
    deck: [
      {
        id: 'rw_hx',
        code: 'rw [hx]',
        kind: 'rewrite',
      },
      {
        id: 'rw_hy',
        code: 'rw [hy]',
        kind: 'rewrite',
      },
      {
        id: 'rfl',
        code: 'rfl',
        kind: 'finish',
      },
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
    initialGoals: [
      {
        id: 'main',
        target: 'a = c',
      },
    ],
    hintCount: 3,
    deck: [
      {
        id: 'rw_rev_h1',
        code: 'rw [← h1]',
        kind: 'rewrite',
      },
      {
        id: 'rw_h2',
        code: 'rw [h2]',
        kind: 'rewrite',
      },
      {
        id: 'rw_rev_h2',
        code: 'rw [← h2]',
        kind: 'rewrite',
      },
      {
        id: 'rw_h1',
        code: 'rw [h1]',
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
    initialGoals: [
      {
        id: 'main',
        target: 'P → R',
      },
    ],
    hintCount: 3,
    deck: [
      {
        id: 'intro_hp',
        code: 'intro hp',
        kind: 'logic',
      },
      {
        id: 'apply_hqr',
        code: 'apply hqr',
        kind: 'logic',
      },
      {
        id: 'apply_hpq',
        code: 'apply hpq',
        kind: 'logic',
      },
      {
        id: 'exact_hp',
        code: 'exact hp',
        kind: 'finish',
      },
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
    initialGoals: [
      {
        id: 'main',
        target: 'Q ∧ P',
      },
    ],
    hintCount: 3,
    deck: [
      {
        id: 'constructor',
        code: 'constructor',
        kind: 'split',
      },
      {
        id: 'exact_hq',
        code: 'exact hq',
        kind: 'finish',
      },
      {
        id: 'exact_hp',
        code: 'exact hp',
        kind: 'finish',
      },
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
    initialGoals: [
      {
        id: 'main',
        target: 'safeWithdraw balance amount + amount = balance',
      },
    ],
    hintCount: 3,
    deck: [
      {
        id: 'unfold_withdraw',
        code: 'unfold safeWithdraw',
        kind: 'rewrite',
      },
      {
        id: 'omega',
        code: 'omega',
        kind: 'auto',
      },
      {
        id: 'exact_sub_add_cancel',
        code: 'exact Nat.sub_add_cancel h',
        kind: 'finish',
      },
      {
        id: 'rfl',
        code: 'rfl',
        kind: 'finish',
      },
    ],
    parSteps: 2,
    unlocksCode: 'unfold / omega',
    preambleCode: 'def safeWithdraw (balance amount : Nat) : Nat :=\n  balance - amount\n',
  }),
];

export const TOWER_FLOORS: readonly TowerFloor[] = [...CORE_TOWER_FLOORS, ...EXTRA_TOWER_FLOORS];

export const towerFloorById = (id: TowerFloorId | string | undefined): TowerFloor =>
  TOWER_FLOORS.find((floor) => floor.id === id) ?? TOWER_FLOORS[0]!;
