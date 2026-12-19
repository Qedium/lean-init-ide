/**
 * 证明爬塔天梯共享类型：抽离后关卡数据、声明式规则与存储互不反向依赖。
 */
import { localizedAt } from '../i18n/content-store';
import type { LocalizedText } from '../i18n/core/types';

export type TowerFloorId =
  'f1' | 'f2' | 'f3' | 'f4' | 'f5' | 'f6' | 'f7' | 'f8' | 'f9' | 'f10' | 'f11' | 'f12';

export type TowerMonsterId =
  | 'slime'
  | 'goblin'
  | 'golem'
  | 'sentinel'
  | 'hydra'
  | 'king'
  | 'wraith'
  | 'treant'
  | 'serpent'
  | 'oracle'
  | 'archmage'
  | 'titan';

export type TowerTacticId =
  | 'rfl'
  | 'rw_hx'
  | 'rw_hy'
  | 'rw_h1'
  | 'rw_h2'
  | 'rw_rev_h1'
  | 'rw_rev_h2'
  | 'exact_h2'
  | 'intro_hp'
  | 'apply_hqr'
  | 'apply_hpq'
  | 'exact_hp'
  | 'constructor'
  | 'exact_hq'
  | 'unfold_withdraw'
  | 'omega'
  | 'exact_sub_add_cancel'
  | 'use_witness'
  | 'decide'
  | 'induction_nat'
  | 'nat_zero'
  | 'nat_succ'
  | 'induction_list'
  | 'list_nil'
  | 'list_cons'
  | 'by_cases_prop'
  | 'or_left'
  | 'or_right'
  | 'rw_add_mul'
  | 'rw_mul_add'
  | 'grind'
  | 'use_boss_witness';

export type TowerCard = {
  id: TowerTacticId;
  code: string;
  label: LocalizedText;
  hint: LocalizedText;
  kind: 'finish' | 'rewrite' | 'split' | 'logic' | 'auto';
};

export type TowerGoalNode = {
  id: string;
  label: LocalizedText;
  target: string;
};

export type TowerState = {
  floorId: TowerFloorId;
  hypotheses: string[];
  goals: TowerGoalNode[];
  played: TowerTacticId[];
  mistakes: number;
  cleared: boolean;
  lastEvent: { ok: boolean; message: LocalizedText } | null;
};

export type TowerFloor = {
  id: TowerFloorId;
  level: number;
  monsterId: TowerMonsterId;
  monsterName: LocalizedText;
  title: LocalizedText;
  premise: LocalizedText;
  preambleCode?: string;
  headerCode: string;
  starterCode: string;
  initialHypotheses: string[];
  initialGoals: TowerGoalNode[];
  /** 三层渐进提示：方向 → 关键战术/引理 → 完整出牌顺序。 */
  hints: readonly LocalizedText[];
  deck: readonly TowerCard[];
  parSteps: number;
  unlocks: LocalizedText;
  unlocksCode: string;
};

/** 关卡结构元数据：不含任何双语文案，文案由按语种懒加载内容包补齐。 */
export type TowerFloorMeta = {
  id: TowerFloorId;
  level: number;
  monsterId: TowerMonsterId;
  preambleCode?: string;
  headerCode: string;
  starterCode: string;
  initialHypotheses: string[];
  initialGoals: Array<Pick<TowerGoalNode, 'id' | 'target'>>;
  hintCount: number;
  deck: Array<Pick<TowerCard, 'id' | 'code' | 'kind'>>;
  parSteps: number;
  unlocksCode: string;
};

export const localizeTowerFloor = (meta: TowerFloorMeta): TowerFloor => {
  const { hintCount, initialGoals, deck, ...rest } = meta;
  const key = meta.id;
  const text = (path: string): LocalizedText => localizedAt('towerFloors', key, path);
  return {
    ...rest,
    get monsterName() {
      return text('monsterName');
    },
    get title() {
      return text('title');
    },
    get premise() {
      return text('premise');
    },
    get initialGoals(): TowerGoalNode[] {
      return initialGoals.map((goal, index) => ({
        ...goal,
        get label() {
          return text(`initialGoals.${index}`);
        },
      }));
    },
    get hints(): LocalizedText[] {
      return Array.from({ length: hintCount }, (_, index) => text(`hints.${index}`));
    },
    get deck(): TowerCard[] {
      return deck.map((card, index) => ({
        ...card,
        get label() {
          return text(`deck.${index}.label`);
        },
        get hint() {
          return text(`deck.${index}.hint`);
        },
      }));
    },
    get unlocks() {
      return text('unlocks');
    },
  } as TowerFloor;
};

export type TowerStepRule = {
  /** 精确目标或匹配模式；缺省表示任意目标都可继续校验状态守卫。 */
  target?: string | RegExp;
  message: LocalizedText;
  mismatchMessage?: LocalizedText;
  mismatchByTarget?: Readonly<Record<string, LocalizedText>>;
  rewrite?: { readonly pattern: RegExp; readonly replacement: string };
  winWhenTarget?: string;
  winMessage?: LocalizedText;
  nextTarget?: string;
  goals?: readonly TowerGoalNode[];
  addHypotheses?: readonly string[];
  requireHypotheses?: readonly string[];
  requirePlayed?: readonly TowerTacticId[];
  forbidPlayed?: readonly TowerTacticId[];
  close?: boolean;
  win?: boolean;
  fail?: boolean;
};
