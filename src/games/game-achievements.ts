/**
 * 跨游戏成就：把 NNG 九大世界、集合论与逻辑游戏的通关进度汇总为可展示徽章。
 * 纯函数模块，不依赖 DOM / localStorage，便于大厅、单关战报与单测共用。
 */
import { localizedAt } from '../i18n/content-store';
import type { LocalizedText } from '../i18n/core/types';
import { loadGamesContent } from '../i18n/games-content';
import { ALL_GAME_LEVELS, GAME_REGISTRY } from './game-registry';
import type { NngProgressData } from './nng-progress';

if (typeof window === 'undefined') {
  await Promise.all([loadGamesContent('zh'), loadGamesContent('en')]);
}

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
}> = [
  { id: 'nng-all-clear', levels: levelsFor('nng') },
  { id: 'stg-master', levels: levelsFor('set-theory') },
  { id: 'logic-master', levels: levelsFor('logic') },
  { id: 'all-games', levels: ALL_GAME_LEVELS },
];

export const computeGameAchievements = (data: NngProgressData): readonly GameAchievement[] =>
  ACHIEVEMENT_DEFINITIONS.map((definition) => {
    const total = definition.levels.length;
    const cleared = definition.levels.filter((level) => data.levels[level.slug]?.cleared).length;
    return {
      id: definition.id,
      get title(): LocalizedText {
        return localizedAt('achievements', definition.id, 'title');
      },
      get description(): LocalizedText {
        return localizedAt('achievements', definition.id, 'description');
      },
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
