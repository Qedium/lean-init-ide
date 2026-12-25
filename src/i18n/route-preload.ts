/**
 * 路由级语种内容预加载提示（SSOT）：
 * 将页面类型映射到所需懒加载的 i18n 内容域，供启动加载（main.ts）与导航悬停/聚焦预取（layout.ts）复用。
 * 复用各域 `createLocaleLoader` 的内存缓存与在途去重，不改变 Vite `manualChunks` 或首屏打包体积。
 */
import { loadChallengesMessages } from './challenges';
import { loadChallengesContent } from './challenges-content';
import { loadCoreMessages } from './core';
import type { LocaleContentDomain } from './core/locale';
import { loadGamesContent } from './games-content';
import { loadLessonMessages, loadLessons } from './lessons';
import type { Locale } from './locale-meta';
import { loadNngMessages } from './nng';

export type RoutePreloadOptions = {
  /** playground 带 `?challenge=` 查询串时需额外加载挑战域文案与题库。 */
  readonly hasChallengeQuery?: boolean;
};

const DOMAIN_LOADERS: Readonly<Record<LocaleContentDomain, (locale: Locale) => Promise<unknown>>> =
  {
    core: loadCoreMessages,
    nng: loadNngMessages,
    challenges: loadChallengesMessages,
    lessons: loadLessonMessages,
    lessonsPages: loadLessons,
    gamesContent: loadGamesContent,
    challengesContent: loadChallengesContent,
  };

/** 返回指定页面所需加载的 i18n 内容域列表（始终包含 `core` 且无重复项）。 */
export const routeContentDomains = (
  page: string,
  options: RoutePreloadOptions = {},
): readonly LocaleContentDomain[] => {
  switch (page) {
    case 'home':
      return ['core', 'lessons'];
    case 'lesson':
      return ['core', 'lessons', 'lessonsPages'];
    case 'challenges':
    case 'challenge':
      return ['core', 'challenges', 'challengesContent'];
    case 'game':
    case 'gameLevel':
      return ['core', 'nng', 'gamesContent'];
    case 'playground':
      return options.hasChallengeQuery ? ['core', 'challenges', 'challengesContent'] : ['core'];
    default:
      return ['core'];
  }
};

/** 并行预加载指定语种与页面对应的全部懒加载内容域。 */
export const preloadRouteContent = async (
  locale: Locale,
  page: string,
  options: RoutePreloadOptions = {},
): Promise<void> => {
  const domains = routeContentDomains(page, options);
  await Promise.all(domains.map((domain) => DOMAIN_LOADERS[domain](locale)));
};

/** 尊重用户省流偏好（Network Information API `saveData`），开启时跳过悬停/聚焦投机预取。 */
export const shouldSkipSpeculativePreload = (): boolean => {
  if (typeof navigator === 'undefined') return true;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return connection?.saveData === true;
};
