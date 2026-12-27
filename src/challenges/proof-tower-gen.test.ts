import { describe, expect, it } from 'vitest';
import { generateTowerFloor, mulberry32, solveTowerBfs } from './proof-tower-gen';
import type { TowerFloor, TowerState } from './proof-tower-types';

const seedState = (floor: TowerFloor): TowerState => ({
  floorId: floor.id,
  hypotheses: [...floor.initialHypotheses],
  hyps: floor.initialHyps.map((h) => ({ ...h })),
  goals: floor.initialGoals.map((g) => ({ ...g })),
  played: [],
  script: [],
  cursor: [],
  hp: 3,
  maxHp: 3,
  ap: floor.parSteps + 1,
  mistakes: 0,
  cleared: false,
  defeated: false,
  relicId: null,
  relicUsed: false,
  lastError: null,
  lastEvent: null,
});

describe('mulberry32', () => {
  it('相同种子产出可复现的确定性序列', () => {
    const left = mulberry32(12345);
    const right = mulberry32(12345);
    const leftValues = Array.from({ length: 32 }, () => left());
    const rightValues = Array.from({ length: 32 }, () => right());
    expect(leftValues).toEqual(rightValues);
  });

  it('输出位于 [0, 1) 区间且不同种子序列不同', () => {
    for (const seed of [0, 1, 42, -1, 2 ** 31 - 1]) {
      const rng = mulberry32(seed);
      for (let i = 0; i < 50; i += 1) {
        const value = rng();
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
      }
    }
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it('与参考序列一致并支持负数种子按 32 位有符号取整', () => {
    expect(mulberry32(0)()).toBeCloseTo(0.26642920868471265, 15);
    expect(mulberry32(42)()).toBeCloseTo(0.6011037519201636, 15);
    expect(mulberry32(-1)()).toBeCloseTo(0.8964226141106337, 15);
    expect(mulberry32(-1)()).toBe(mulberry32(-1)());
  });
});

describe('solveTowerBfs', () => {
  it('对生成层求出最短两步通关路径', () => {
    const { floor } = generateTowerFloor(0, 1);
    const result = solveTowerBfs(floor, seedState(floor));
    expect(result.solvable).toBe(true);
    expect(result.solution).toEqual(['rw_hx', 'rw_hy']);
    expect(result.nodesVisited).toBe(3);
  });

  it('初始状态已通关时返回空路径并只访问一个节点', () => {
    const { floor } = generateTowerFloor(0, 1);
    const result = solveTowerBfs(floor, { ...seedState(floor), goals: [], cleared: true });
    expect(result).toEqual({ solvable: true, solution: [], nodesVisited: 1 });
  });

  it('无可用通关卡牌时返回不可解', () => {
    const { floor } = generateTowerFloor(0, 1);
    const deadFloor: TowerFloor = {
      ...floor,
      deck: floor.deck.filter((card) => card.id === 'rfl'),
    };
    const result = solveTowerBfs(deadFloor, seedState(deadFloor));
    expect(result.solvable).toBe(false);
    expect(result.solution).toEqual([]);
    expect(result.nodesVisited).toBeGreaterThanOrEqual(1);
  });

  it('遵守 maxDepth 深度上限', () => {
    const { floor } = generateTowerFloor(0, 1);
    const result = solveTowerBfs(floor, seedState(floor), { maxDepth: 1 });
    expect(result.solvable).toBe(false);
    expect(result.solution).toEqual([]);
    expect(result.nodesVisited).toBeGreaterThanOrEqual(2);
  });

  it('遵守 maxNodes 搜索节点上限', () => {
    const { floor } = generateTowerFloor(0, 1);
    const result = solveTowerBfs(floor, seedState(floor), { maxNodes: 1 });
    expect(result.solvable).toBe(false);
    expect(result.nodesVisited).toBe(1);
  });
});

describe('generateTowerFloor', () => {
  it('同一 seed 与 tier 生成完全一致的层定义与证明', () => {
    const left = generateTowerFloor(42, 1);
    const right = generateTowerFloor(42, 1);
    expect(left.floor).toEqual(right.floor);
    expect(left.proof).toEqual(right.proof);
  });

  it('不同 seed 生成不同的数值与标题', () => {
    const left = generateTowerFloor(1, 1);
    const right = generateTowerFloor(2, 1);
    expect(left.floor.headerCode).not.toBe(right.floor.headerCode);
    expect(left.floor.id).not.toBe(right.floor.id);
    expect(left.floor.title.zh).not.toBe(right.floor.title.zh);
  });

  it('按确定性序列填充 a/b 与目标等式', () => {
    const { floor, proof } = generateTowerFloor(0, 1);
    expect(floor.id).toBe('gen-0');
    expect(floor.headerCode).toBe(
      'theorem tower_gen_0 (x y : Nat) (hx : x = 2) (hy : y = 1) : x + y = 3 := by',
    );
    expect(floor.initialHypotheses).toEqual(['hx : x = 2', 'hy : y = 1']);
    expect(floor.initialGoals[0]?.target).toBe('x + y = 3');
    expect(proof.solvable).toBe(true);
    expect(proof.solution).toHaveLength(2);
  });

  it('tier 提高会扩大随机数值上限', () => {
    const low = generateTowerFloor(0, 1);
    const high = generateTowerFloor(0, 2);
    expect(low.floor.initialHypotheses).toEqual(['hx : x = 2', 'hy : y = 1']);
    expect(high.floor.initialHypotheses).toEqual(['hx : x = 3', 'hy : y = 1']);
    expect(high.floor.level).toBe(102);
    expect(low.floor.level).toBe(101);
  });

  it('负数种子按无符号 32 位格式化 id 与标题', () => {
    const { floor, proof } = generateTowerFloor(-1, 1);
    expect(floor.id).toBe('gen-4294967295');
    expect(floor.headerCode).toContain('theorem tower_gen_4294967295');
    expect(floor.title.zh).toContain('#4294967295');
    expect(floor.monsterName.en).toContain('#4294967295');
    expect(floor.initialHypotheses).toEqual(['hx : x = 6', 'hy : y = 2']);
    expect(proof.solvable).toBe(true);
  });

  it('生成的层保持牌组、提示、脚本骨架与双语元数据契约', () => {
    for (const seed of [0, 7, 99, -123, 2 ** 32 + 5]) {
      const { floor, proof } = generateTowerFloor(seed, 2);
      expect(floor.parSteps).toBe(2);
      expect(floor.monsterId).toBe('goblin');
      expect(floor.deck.map((card) => card.id)).toEqual(['rw_hx', 'rw_hy', 'rfl']);
      expect(floor.hints).toHaveLength(3);
      expect(floor.starterCode).toBe(`${floor.headerCode}\n  sorry\n`);
      expect(floor.unlocksCode).toBe('rw [hx, hy]');
      expect(floor.title.en).toBe(`Procedural Floor #${seed >>> 0}`);
      expect(floor.monsterName.zh).toBe(`算术幽灵 #${seed >>> 0}`);
      expect(floor.premise.zh).toContain(floor.initialGoals[0]!.target);
      expect(floor.premise.en).toContain(floor.initialGoals[0]!.target);
      expect(proof.solvable).toBe(true);
      expect(proof.solution).toEqual(['rw_hx', 'rw_hy']);
    }
  });
});
