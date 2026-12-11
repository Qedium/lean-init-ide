/**
 * 跨游戏成就：把 NNG 九大世界、集合论与逻辑游戏的通关进度汇总为可展示徽章。
 * 纯函数模块，不依赖 DOM / localStorage，便于大厅、单关战报与单测共用。
 */
import type { LocalizedText } from '../challenges/challenges';
import { ALL_GAME_LEVELS, GAME_REGISTRY } from './game-registry';
import type { NngProgressData } from './nng-progress';

export type GameAchievementId = 'nng-all-clear' | 'stg-master' | 'logic-master' | 'all-games';

export type GameAchievement = {
  readonly id: GameAchievementId;
  readonly title: LocalizedText;
  readonly description: LocalizedText;
  readonly cleared: number;
  readonly total: number;
  readonly unlocked: boolean;
};

const levelsFor = (id: 'nng' | 'set-theory' | 'logic') =>
  GAME_REGISTRY.find((game) => game.id === id)?.levels ?? [];

const ACHIEVEMENT_DEFINITIONS: ReadonlyArray<{
  id: GameAchievementId;
  levels: readonly { readonly slug: string }[];
  title: LocalizedText;
  description: LocalizedText;
}> = [
  {
    id: 'nng-all-clear',
    levels: levelsFor('nng'),
    title: { zh: '九大世界全清', en: 'All Nine Worlds Cleared' },
    description: {
      zh: '完整通关自然数游戏的九大世界，从 0 与 succ 一路证到算法世界。',
      en: 'Clear all nine Natural Number Game worlds, from bare 0 and succ to the algorithm world.',
    },
  },
  {
    id: 'stg-master',
    levels: levelsFor('set-theory'),
    title: { zh: 'STG 大师', en: 'STG Master' },
    description: {
      zh: '通关集合论游戏的全部世界：集合、并交补、德摩根律与幂集。',
      en: 'Clear every Set Theory Game world: sets, operations, De Morgan laws and powersets.',
    },
  },
  {
    id: 'logic-master',
    levels: levelsFor('logic'),
    title: { zh: '逻辑大师', en: 'Logic Master' },
    description: {
      zh: '通关逻辑游戏的全部世界：自然演绎、否定反证与量词转换。',
      en: 'Clear every Logic Game world: natural deduction, negation and quantifiers.',
    },
  },
  {
    id: 'all-games',
    levels: ALL_GAME_LEVELS,
    title: { zh: '全游通关', en: 'Completionist' },
    description: {
      zh: '点亮自然数、集合论与逻辑游戏的全部关卡，集齐全游徽章。',
      en: 'Light up every level across the natural number, set theory and logic games.',
    },
  },
];

export const computeGameAchievements = (data: NngProgressData): readonly GameAchievement[] =>
  ACHIEVEMENT_DEFINITIONS.map((definition) => {
    const total = definition.levels.length;
    const cleared = definition.levels.filter((level) => data.levels[level.slug]?.cleared).length;
    return {
      id: definition.id,
      title: definition.title,
      description: definition.description,
      cleared,
      total,
      unlocked: total > 0 && cleared >= total,
    };
  });

export const unlockedGameAchievements = (data: NngProgressData): readonly GameAchievement[] =>
  computeGameAchievements(data).filter((achievement) => achievement.unlocked);

/** 战报海报 / 胜利卡片使用的跨游戏徽章文案。 */
export const unlockedAchievementTitles = (data: NngProgressData, locale: 'zh' | 'en'): string[] =>
  unlockedGameAchievements(data).map((achievement) => achievement.title[locale]);
