// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { LOGIC_WORLDS } from './games-logic';
import { SET_THEORY_WORLDS } from './games-set-theory';
import {
  ALL_GAME_LEVELS,
  ALL_GAME_WORLDS,
  GAME_REGISTRY,
  buildGamePreludeForLevel,
  gameById,
  gameDefinitionForLevel,
  gameLevelBySlug,
  gameLevelsInWorld,
  gameWorldById,
  levelsForGame,
  nextGameLevel,
  prevGameLevel,
  worldsForGame,
} from './game-registry';
import type { GameId } from './nng-level-types';
import { NNG_BASE_PRELUDE, NNG_LEVELS, NNG_WORLDS } from './nng-levels';
import { LOGIC_BASE_PRELUDE, SET_THEORY_BASE_PRELUDE } from './nng-prelude-extended';

describe('GameRegistry 多游戏统一注册表', () => {
  it('聚合自然数、集合论与逻辑游戏，世界观与关卡数保持一致', () => {
    expect(GAME_REGISTRY.map((game) => game.id)).toEqual(['nng', 'set-theory', 'logic']);
    expect(NNG_WORLDS).toHaveLength(9);
    expect(NNG_LEVELS).toHaveLength(79);
    expect(SET_THEORY_WORLDS).toHaveLength(4);
    expect(LOGIC_WORLDS).toHaveLength(3);

    expect(ALL_GAME_WORLDS).toHaveLength(16);
    expect(ALL_GAME_LEVELS).toHaveLength(121);
    expect(levelsForGame('nng')).toHaveLength(79);
    expect(levelsForGame('set-theory')).toHaveLength(24);
    expect(levelsForGame('logic')).toHaveLength(18);
    expect(worldsForGame('nng')).toHaveLength(9);
    expect(worldsForGame('set-theory')).toHaveLength(4);
    expect(worldsForGame('logic')).toHaveLength(3);

    expect(gameById('set-theory')?.id).toBe('set-theory');
    expect(gameById('nng')).toBeDefined();
  });

  it('全局 slug 唯一且关卡能反查所属游戏与世界', () => {
    const slugs = ALL_GAME_LEVELS.map((level) => level.slug);
    expect(new Set(slugs).size).toBe(slugs.length);

    const stg = gameLevelBySlug('stg-union-comm');
    expect(stg?.game).toBe('set-theory');
    expect(stg?.world).toBe('stg-operations');
    expect(gameWorldById(stg?.world)?.game).toBe('set-theory');

    const logic = gameLevelBySlug('logic-forall-imp');
    expect(logic?.game).toBe('logic');
    expect(logic?.world).toBe('logic-quantifiers');

    expect(gameLevelBySlug('tutorial-1')?.game).toBe('nng');
    expect(gameLevelBySlug('missing-level')).toBeUndefined();
  });

  it('世界内关卡按 order 排序，前置与下一关导航不跨游戏', () => {
    expect(gameLevelsInWorld('stg-basics').map((level) => level.order)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(gameLevelsInWorld('logic-quantifiers')).toHaveLength(6);
    expect(gameLevelsInWorld('tutorial').map((level) => level.slug)[0]).toBe('tutorial-1');

    expect(nextGameLevel('tutorial-8')?.slug).toBe('addition-1');
    expect(prevGameLevel('addition-1')?.slug).toBe('tutorial-8');
    expect(nextGameLevel('algorithm-9')).toBeUndefined();
    expect(prevGameLevel('tutorial-1')).toBeUndefined();
    expect(nextGameLevel('stg-powerset-inter')).toBeUndefined();
    expect(prevGameLevel('stg-empty-subset')).toBeUndefined();
    expect(nextGameLevel('logic-forall-imp')).toBeUndefined();
    expect(nextGameLevel('stg-empty-subset')?.slug).toBe('stg-subset-refl');
  });

  it('隐藏前导按关卡所属游戏自动分派，不互相污染', () => {
    expect(buildGamePreludeForLevel('tutorial-1')).toBe(NNG_BASE_PRELUDE);
    expect(buildGamePreludeForLevel('stg-empty-subset')).toBe(SET_THEORY_BASE_PRELUDE);
    expect(buildGamePreludeForLevel('logic-and-comm')).toBe(LOGIC_BASE_PRELUDE);

    expect(buildGamePreludeForLevel('stg-subset-refl')).toContain('axiom stg_empty_subset');
    expect(buildGamePreludeForLevel('logic-and-assoc')).toContain('axiom logic_and_comm');
    expect(buildGamePreludeForLevel('addition-2')).toContain('axiom zero_add');
    expect(buildGamePreludeForLevel('missing-level')).toBe('');
  });

  it('未知游戏/世界/关卡与空 slug 查询均安全返回空值', () => {
    expect(gameById('missing' as GameId)).toBeUndefined();
    expect(levelsForGame('missing' as GameId)).toEqual([]);
    expect(worldsForGame('missing' as GameId)).toEqual([]);
    expect(gameLevelBySlug()).toBeUndefined();
    expect(gameWorldById()).toBeUndefined();
    expect(gameLevelsInWorld('missing' as never)).toEqual([]);
    expect(nextGameLevel('missing-level')).toBeUndefined();
    expect(prevGameLevel('missing-level')).toBeUndefined();
    const fallback = gameDefinitionForLevel({
      ...NNG_LEVELS[0]!,
      game: 'nng',
      slug: 'x',
      world: 'tutorial',
    } as never);
    expect(fallback.id).toBe('nng');
    const unknownGame = gameDefinitionForLevel({
      ...ALL_GAME_LEVELS[0]!,
      game: 'missing' as GameId,
    });
    expect(unknownGame.id).toBe('nng');
  });
});
