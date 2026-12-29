// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  computeGameAchievements,
  unlockedAchievementTitles,
  unlockedGameAchievements,
} from './game-achievements';
import { ALL_GAME_LEVELS, levelsForGame } from './game-registry';
import type { NngProgressData } from './nng-progress';

const clearedData = (slugs: readonly string[]): NngProgressData => ({
  version: 1,
  levels: Object.fromEntries(
    slugs.map((slug) => [slug, { cleared: true, bestChars: 1, bestMs: 1, clearedAt: 1 }]),
  ),
});

const EMPTY: NngProgressData = { version: 1, levels: {} };

describe('跨游戏成就统计', () => {
  it('空进度下四枚徽章全部锁定且总数与注册表一致', () => {
    const achievements = computeGameAchievements(EMPTY);
    expect(achievements.map((item) => item.id)).toEqual([
      'nng-all-clear',
      'stg-master',
      'logic-master',
      'all-games',
    ]);
    expect(achievements.map((item) => item.total)).toEqual([
      levelsForGame('nng').length,
      levelsForGame('set-theory').length,
      levelsForGame('logic').length,
      ALL_GAME_LEVELS.length,
    ]);
    expect(achievements.every((item) => !item.unlocked && item.cleared === 0)).toBe(true);
    expect(unlockedGameAchievements(EMPTY)).toEqual([]);
  });

  it('分别通关单一游戏只点亮对应徽章', () => {
    const nng = computeGameAchievements(
      clearedData(levelsForGame('nng').map((level) => level.slug)),
    );
    expect(nng.find((item) => item.id === 'nng-all-clear')?.unlocked).toBe(true);
    expect(nng.find((item) => item.id === 'stg-master')?.unlocked).toBe(false);
    expect(nng.find((item) => item.id === 'logic-master')?.unlocked).toBe(false);
    expect(nng.find((item) => item.id === 'all-games')?.unlocked).toBe(false);

    const stg = computeGameAchievements(
      clearedData(levelsForGame('set-theory').map((level) => level.slug)),
    );
    expect(stg.find((item) => item.id === 'stg-master')?.unlocked).toBe(true);
    expect(stg.find((item) => item.id === 'nng-all-clear')?.unlocked).toBe(false);
  });

  it('全部通关点亮全游徽章，并提供双语战报徽章文案', () => {
    const all = clearedData(ALL_GAME_LEVELS.map((level) => level.slug));
    const achievements = computeGameAchievements(all);
    expect(achievements.every((item) => item.unlocked)).toBe(true);
    expect(unlockedAchievementTitles(all, 'zh')).toEqual([
      '九大世界全清',
      '集合论大师',
      '逻辑大师',
      '全部游戏通关',
    ]);
    expect(unlockedAchievementTitles(all, 'en')).toEqual([
      'All Nine Worlds Cleared',
      'STG Master',
      'Logic Master',
      'Completionist',
    ]);
  });
});
