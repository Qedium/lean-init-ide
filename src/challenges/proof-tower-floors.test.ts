import { describe, expect, it } from 'vitest';
import { EXTRA_TOWER_FLOORS } from './proof-tower-floors-extra';
import { TOWER_FLOORS, towerFloorById } from './proof-tower-floors';

const isNonEmpty = (value: string): boolean => value.trim().length > 0;

describe('TOWER_FLOORS', () => {
  it('包含全部扩展楼层并保持 12 层唯一顺序', () => {
    expect(TOWER_FLOORS).toHaveLength(12);
    expect(EXTRA_TOWER_FLOORS.length).toBeGreaterThan(0);

    for (const extra of EXTRA_TOWER_FLOORS) {
      expect(TOWER_FLOORS, extra.id).toContain(extra);
    }

    const ids = TOWER_FLOORS.map((floor) => floor.id);
    expect(new Set(ids).size).toBe(TOWER_FLOORS.length);
    expect(ids).toEqual([
      'f1',
      'f2',
      'f3',
      'f4',
      'f5',
      'f6',
      'f7',
      'f8',
      'f9',
      'f10',
      'f11',
      'f12',
    ]);
    expect(TOWER_FLOORS.map((floor) => floor.level)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
  });

  it('每层具备非空代码、目标与双语标题', () => {
    for (const floor of TOWER_FLOORS) {
      expect(isNonEmpty(floor.headerCode), `${floor.id} headerCode`).toBe(true);
      expect(isNonEmpty(floor.starterCode), `${floor.id} starterCode`).toBe(true);
      expect(isNonEmpty(floor.unlocksCode), `${floor.id} unlocksCode`).toBe(true);
      expect(floor.initialGoals.length, `${floor.id} goals`).toBeGreaterThan(0);
      expect(floor.deck.length, `${floor.id} deck`).toBeGreaterThan(0);
      expect(floor.hints.length, `${floor.id} hints`).toBeGreaterThan(0);
      for (const locale of ['zh', 'en'] as const) {
        expect(isNonEmpty(floor.title[locale]), `${floor.id} title.${locale}`).toBe(true);
        expect(isNonEmpty(floor.premise[locale]), `${floor.id} premise.${locale}`).toBe(true);
      }
    }
  });
});

describe('towerFloorById', () => {
  it('对每个真实楼层 ID 精确返回对应楼层', () => {
    for (const floor of TOWER_FLOORS) {
      const found = towerFloorById(floor.id);
      expect(found).toBe(floor);
      expect(found.id).toBe(floor.id);
      expect(found.level).toBe(floor.level);
    }
  });

  it('未知或缺失 ID 回退到首层默认楼层', () => {
    const fallback = TOWER_FLOORS[0];

    expect(towerFloorById(undefined)).toBe(fallback);
    expect(towerFloorById('nonexistent-floor')).toBe(fallback);
    expect(towerFloorById('')).toBe(fallback);
    expect(towerFloorById('F1')).toBe(fallback);
  });
});
