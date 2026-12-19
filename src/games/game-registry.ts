/**
 * 多游戏统一注册表（GameRegistry）：
 * 把 NNG4 九大世界、集合论游戏与逻辑游戏收敛为同一份「游戏 → 世界 → 关卡」索引，
 * 让大厅、SEO、SSG 与单关引擎不再各自硬编码单一游戏的数据源。
 */
import { LOGIC_LEVELS, LOGIC_WORLDS, buildLogicLevelPrelude } from './games-logic';
import {
  SET_THEORY_LEVELS,
  SET_THEORY_WORLDS,
  buildSetTheoryLevelPrelude,
} from './games-set-theory';
import { NNG_LEVELS, NNG_WORLDS, buildLevelPrelude } from './nng-levels';
import { withDescriptors } from './content-localize';
import type {
  GameId,
  GameLevelEntry,
  GameWorldEntry,
  GameWorldId,
  NngTacticId,
  NngWorld,
} from './nng-level-types';
import type { GameLevel as ExtendedGameLevel } from './nng-prelude-extended';
import type { GameWorld as ExtendedGameWorld } from './nng-prelude-extended';

export type GameDefinition = {
  readonly id: GameId;
  readonly worlds: readonly GameWorldEntry[];
  readonly levels: readonly GameLevelEntry[];
  readonly buildPrelude: (levelSlug: string) => string;
};

const normalizeNngWorld = (world: NngWorld): GameWorldEntry =>
  withDescriptors(world, { game: 'nng' }) as GameWorldEntry;

const normalizeNngLevel = (level: (typeof NNG_LEVELS)[number]): GameLevelEntry =>
  withDescriptors(level, { game: 'nng' }) as GameLevelEntry;

const normalizeExtendedWorld = (world: ExtendedGameWorld): GameWorldEntry =>
  withDescriptors(world, { id: world.id as GameWorldId }) as GameWorldEntry;

const normalizeExtendedLevel = (
  level: ExtendedGameLevel,
  index: number,
  allLevels: readonly ExtendedGameLevel[],
): GameLevelEntry =>
  withDescriptors(level, {
    world: level.world as GameWorldId,
    allowedTactics: level.allowedTactics as readonly NngTacticId[],
    theoremTab: level.game === 'set-theory' ? 'STG' : 'LOGIC',
    unlockedLemmas: allLevels.slice(0, index).map((prev) => prev.theoremName),
    unlocksTactics: [],
    unlocksTheorems: [],
    unlocksDefinitions: [],
    quickChips: [],
  }) as unknown as GameLevelEntry;

const NNG_DEFINITION: GameDefinition = {
  id: 'nng',
  worlds: NNG_WORLDS.map(normalizeNngWorld),
  levels: NNG_LEVELS.map(normalizeNngLevel),
  buildPrelude: buildLevelPrelude,
};

const SET_THEORY_DEFINITION: GameDefinition = {
  id: 'set-theory',
  worlds: SET_THEORY_WORLDS.map(normalizeExtendedWorld),
  levels: SET_THEORY_LEVELS.map(normalizeExtendedLevel),
  buildPrelude: buildSetTheoryLevelPrelude,
};

const LOGIC_DEFINITION: GameDefinition = {
  id: 'logic',
  worlds: LOGIC_WORLDS.map(normalizeExtendedWorld),
  levels: LOGIC_LEVELS.map(normalizeExtendedLevel),
  buildPrelude: buildLogicLevelPrelude,
};

/** 大厅 Tab 顺序：自然数游戏 → 集合论游戏 → 逻辑游戏。 */
export const GAME_REGISTRY: readonly GameDefinition[] = [
  NNG_DEFINITION,
  SET_THEORY_DEFINITION,
  LOGIC_DEFINITION,
];

export const ALL_GAME_LEVELS: readonly GameLevelEntry[] = GAME_REGISTRY.flatMap(
  (game) => game.levels,
);

export const ALL_GAME_WORLDS: readonly GameWorldEntry[] = GAME_REGISTRY.flatMap(
  (game) => game.worlds,
);

const LEVEL_INDEX = new Map(ALL_GAME_LEVELS.map((level) => [level.slug, level]));
const WORLD_INDEX = new Map(ALL_GAME_WORLDS.map((world) => [world.id, world]));

export const gameById = (id: GameId): GameDefinition | undefined =>
  GAME_REGISTRY.find((game) => game.id === id);

export const gameLevelBySlug = (slug?: string): GameLevelEntry | undefined =>
  slug ? LEVEL_INDEX.get(slug) : undefined;

export const gameWorldById = (id?: GameWorldId): GameWorldEntry | undefined =>
  id ? WORLD_INDEX.get(id) : undefined;

export const gameDefinitionForLevel = (level: GameLevelEntry): GameDefinition =>
  gameById(level.game) ?? NNG_DEFINITION;

export const levelsForGame = (id: GameId): readonly GameLevelEntry[] => gameById(id)?.levels ?? [];

export const worldsForGame = (id: GameId): readonly GameWorldEntry[] => gameById(id)?.worlds ?? [];

export const gameLevelsInWorld = (worldId: GameWorldId): GameLevelEntry[] =>
  ALL_GAME_LEVELS.filter((level) => level.world === worldId).sort((a, b) => a.order - b.order);

export const nextGameLevel = (slug: string): GameLevelEntry | undefined => {
  const level = gameLevelBySlug(slug);
  if (!level) return undefined;
  const levels = levelsForGame(level.game);
  const index = levels.findIndex((entry) => entry.slug === slug);
  if (index < 0 || index + 1 >= levels.length) return undefined;
  return levels[index + 1];
};

export const prevGameLevel = (slug: string): GameLevelEntry | undefined => {
  const level = gameLevelBySlug(slug);
  if (!level) return undefined;
  const levels = levelsForGame(level.game);
  const index = levels.findIndex((entry) => entry.slug === slug);
  if (index <= 0) return undefined;
  return levels[index - 1];
};

/** 按关卡所属游戏分派隐藏前导装配，避免单关引擎关心具体游戏实现。 */
export const buildGamePreludeForLevel = (levelSlug: string): string => {
  const level = gameLevelBySlug(levelSlug);
  if (!level) return '';
  return gameDefinitionForLevel(level).buildPrelude(levelSlug);
};

/** 世界锚点用于大厅 Tab / 返回地图时精确定位到对应游戏区块。 */
export const gameAnchorId = (id: GameId): string => `game-${id}`;
