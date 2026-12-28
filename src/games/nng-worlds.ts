/**
 * 自然数游戏九大世界结构元数据：标题/副标题/简介由按语种懒加载的 games-content 提供。
 */
import { localizeNngWorld } from './content-localize';
import type { NngWorld } from './nng-level-types';
import { loadGamesContent } from '../i18n/games-content';

if (typeof window === 'undefined') {
  await Promise.all([loadGamesContent('zh'), loadGamesContent('en')]);
}

export const NNG_WORLDS: readonly NngWorld[] = [
  localizeNngWorld({
    id: 'tutorial',
    order: 1,
    badge: 'tutorial',
  }),
  localizeNngWorld({
    id: 'addition',
    order: 2,
    badge: 'addition',
  }),
  localizeNngWorld({
    id: 'multiplication',
    order: 3,
    badge: 'multiplication',
  }),
  localizeNngWorld({
    id: 'power',
    order: 4,
    badge: 'power',
  }),
  localizeNngWorld({
    id: 'implication',
    order: 5,
    badge: 'implication',
  }),
  localizeNngWorld({
    id: 'advaddition',
    order: 6,
    badge: 'advaddition',
  }),
  localizeNngWorld({
    id: 'le',
    order: 7,
    badge: 'le',
  }),
  localizeNngWorld({
    id: 'advmultiplication',
    order: 8,
    badge: 'advmultiplication',
  }),
  localizeNngWorld({
    id: 'algorithm',
    order: 9,
    badge: 'algorithm',
  }),
];
