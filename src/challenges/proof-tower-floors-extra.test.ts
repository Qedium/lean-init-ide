import { describe, expect, it } from 'vitest';
import { printExpr } from './proof-tower-ast';
import { EXTRA_TOWER_FLOORS } from './proof-tower-floors-extra';
import type { TowerMonsterId } from './proof-tower-types';

const isNonEmpty = (value: string): boolean => value.trim().length > 0;
const VALID_MONSTERS: readonly TowerMonsterId[] = [
  'slime',
  'goblin',
  'golem',
  'sentinel',
  'hydra',
  'king',
  'wraith',
  'treant',
  'serpent',
  'oracle',
  'archmage',
  'titan',
];
const VALID_CARD_KINDS = ['finish', 'rewrite', 'split', 'logic', 'auto'] as const;

describe('EXTRA_TOWER_FLOORS', () => {
  it('非空且楼层 ID、关卡序号与怪物配置唯一合法', () => {
    expect(EXTRA_TOWER_FLOORS.length).toBeGreaterThan(0);

    const ids = EXTRA_TOWER_FLOORS.map((floor) => floor.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(['f7', 'f8', 'f9', 'f10', 'f11', 'f12']);

    const levels = EXTRA_TOWER_FLOORS.map((floor) => floor.level);
    expect(new Set(levels).size).toBe(levels.length);

    for (const floor of EXTRA_TOWER_FLOORS) {
      expect(floor.level).toBeGreaterThanOrEqual(7);
      expect(floor.level).toBeLessThanOrEqual(12);
      expect(VALID_MONSTERS, `${floor.id} monster`).toContain(floor.monsterId);
      expect(floor.parSteps).toBeGreaterThan(0);
      expect(floor.parSteps).toBeLessThanOrEqual(10);
    }
  });

  it('每个楼层拥有非空代码字段与完整双语标题、前提、解锁与提示', () => {
    for (const floor of EXTRA_TOWER_FLOORS) {
      expect(isNonEmpty(floor.headerCode), `${floor.id} headerCode`).toBe(true);
      expect(isNonEmpty(floor.starterCode), `${floor.id} starterCode`).toBe(true);
      expect(floor.starterCode, `${floor.id} starter`).toContain('sorry');
      expect(isNonEmpty(floor.unlocksCode), `${floor.id} unlocksCode`).toBe(true);
      expect(floor.hints.length, `${floor.id} hints`).toBeGreaterThan(0);

      for (const locale of ['zh', 'en'] as const) {
        expect(isNonEmpty(floor.title[locale]), `${floor.id} title.${locale}`).toBe(true);
        expect(isNonEmpty(floor.monsterName[locale]), `${floor.id} monster.${locale}`).toBe(true);
        expect(isNonEmpty(floor.premise[locale]), `${floor.id} premise.${locale}`).toBe(true);
        expect(isNonEmpty(floor.unlocks[locale]), `${floor.id} unlocks.${locale}`).toBe(true);
        for (const [index, hint] of floor.hints.entries()) {
          expect(isNonEmpty(hint[locale]), `${floor.id} hint ${index}.${locale}`).toBe(true);
        }
      }
    }
  });

  it('初始假设与目标节点结构合法且目标文本与 AST 一致', () => {
    for (const floor of EXTRA_TOWER_FLOORS) {
      expect(floor.initialHypotheses.length, `${floor.id} initialHypotheses`).toBe(
        floor.initialHyps.length,
      );
      for (const hyp of floor.initialHypotheses) {
        expect(isNonEmpty(hyp), `${floor.id} hypothesis string`).toBe(true);
      }
      for (const hyp of floor.initialHyps) {
        expect(isNonEmpty(hyp.name), `${floor.id} hyp name`).toBe(true);
        expect(hyp.type).toBeDefined();
        if (hyp.raw !== undefined) {
          expect(isNonEmpty(hyp.raw), `${floor.id} hyp raw`).toBe(true);
        }
      }

      expect(floor.initialGoals.length, `${floor.id} initialGoals`).toBeGreaterThan(0);
      for (const goal of floor.initialGoals) {
        expect(isNonEmpty(goal.id), `${floor.id} goal id`).toBe(true);
        expect(isNonEmpty(goal.target), `${floor.id} goal target`).toBe(true);
        expect(goal.target, `${floor.id} ${goal.id} target/expr`).toBe(printExpr(goal.expr));
        for (const locale of ['zh', 'en'] as const) {
          expect(isNonEmpty(goal.label[locale]), `${floor.id} ${goal.id} label.${locale}`).toBe(
            true,
          );
        }
      }
    }
  });

  it('每层卡组非空、卡牌 ID 层内唯一且动作/文案结构合法', () => {
    for (const floor of EXTRA_TOWER_FLOORS) {
      expect(floor.deck.length, `${floor.id} deck`).toBeGreaterThan(0);

      const cardIds = floor.deck.map((card) => card.id);
      expect(new Set(cardIds).size, `${floor.id} card ids`).toBe(cardIds.length);

      for (const card of floor.deck) {
        expect(isNonEmpty(card.id), `${floor.id} card id`).toBe(true);
        expect(isNonEmpty(card.code), `${floor.id} ${card.id} code`).toBe(true);
        expect(VALID_CARD_KINDS, `${floor.id} ${card.id} kind`).toContain(card.kind);
        expect(isNonEmpty(card.action.k), `${floor.id} ${card.id} action`).toBe(true);
        for (const locale of ['zh', 'en'] as const) {
          expect(isNonEmpty(card.label[locale]), `${floor.id} ${card.id} label.${locale}`).toBe(
            true,
          );
          expect(isNonEmpty(card.hint[locale]), `${floor.id} ${card.id} hint.${locale}`).toBe(true);
        }
      }
    }
  });
});
