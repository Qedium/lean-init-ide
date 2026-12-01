// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildLevelPrelude,
  gameLevelPath,
  gamePath,
  NNG_BASE_PRELUDE,
  NNG_LEVELS,
  NNG_WORLDS,
  nextNngLevel,
  nngLevelBySlug,
  nngLevelsInWorld,
  nngWorldById,
  prevNngLevel,
} from './nng-levels';
import { validateNngProof } from './nng-validator';

const FORBIDDEN_MATHLIB = /\b(?:Mathlib|ring|linarith|nlinarith|norm_num|omega|simp)\b/;

describe('NNG 关卡数据与纯 Init 前导不变量', () => {
  it('包含 4 大经典世界与 23 个关卡，slug 与定理名全部唯一', () => {
    expect(NNG_WORLDS).toHaveLength(4);
    expect(NNG_LEVELS).toHaveLength(23);
    expect(new Set(NNG_WORLDS.map((w) => w.id)).size).toBe(4);
    expect(new Set(NNG_LEVELS.map((l) => l.slug)).size).toBe(23);
    expect(new Set(NNG_LEVELS.map((l) => l.theoremName)).size).toBe(23);
  });

  it('基础前导与全部关卡骨架/参考解均不引入 Mathlib 或自动化幽灵战术', () => {
    expect(NNG_BASE_PRELUDE).toContain('inductive MyNat');
    expect(NNG_BASE_PRELUDE).not.toMatch(/\bimport\s+Mathlib\b/);
    for (const level of NNG_LEVELS) {
      expect(level.starter.zh).not.toMatch(FORBIDDEN_MATHLIB);
      expect(level.starter.en).not.toMatch(FORBIDDEN_MATHLIB);
      expect(level.solution.zh).not.toMatch(FORBIDDEN_MATHLIB);
      expect(level.solution.en).not.toMatch(FORBIDDEN_MATHLIB);
      expect(level.starter.zh).toContain('sorry');
      expect(level.solution.zh).not.toContain('sorry');
      expect(validateNngProof(level, level.solution.zh, [], 'zh')).toEqual({
        ok: true,
        codeChars: expect.any(Number),
      });
      expect(validateNngProof(level, level.solution.en, [], 'en')).toEqual({
        ok: true,
        codeChars: expect.any(Number),
      });
    }
  });

  it('隐藏前导随关卡递进单调解锁，且不提前泄露本关或后续关的定理名', () => {
    const firstPrelude = buildLevelPrelude('tutorial-1');
    expect(firstPrelude).toBe(NNG_BASE_PRELUDE);
    expect(firstPrelude).not.toContain('theorem zero_add');

    const mulCommPrelude = buildLevelPrelude('mul-3');
    expect(mulCommPrelude).toContain('theorem add_comm');
    expect(mulCommPrelude).toContain('theorem succ_mul');
    expect(mulCommPrelude).not.toContain('theorem mul_comm');

    const bossPrelude = buildLevelPrelude('pow-5');
    expect(bossPrelude).toContain('theorem one_mul');
    expect(bossPrelude).toContain('theorem add_mul');
    expect(bossPrelude).toContain('theorem pow_two');
    expect(bossPrelude).not.toContain('theorem add_sq');
  });

  it('世界、关卡索引与邻接导航辅助函数正确', () => {
    expect(nngWorldById('power')?.order).toBe(4);
    expect(nngLevelBySlug('add-3')?.theoremName).toBe('add_comm');
    expect(nngLevelsInWorld('addition')).toHaveLength(5);
    expect(nextNngLevel('tutorial-6')?.slug).toBe('add-1');
    expect(nextNngLevel('pow-5')).toBeUndefined();
    expect(prevNngLevel('tutorial-1')).toBeUndefined();
    expect(prevNngLevel('add-1')?.slug).toBe('tutorial-6');
    expect(gamePath('zh')).toBe('/zh/game');
    expect(gameLevelPath('en', 'pow-5')).toBe('/en/game/pow-5');
  });
});
