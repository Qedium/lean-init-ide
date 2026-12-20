/**
 * 中央语种内容懒加载注册表：
 * 每个已注册语种只暴露 `import()` 懒加载器，不静态打包任何语种内容；
 * 新增语种时在此登记一条记录即可被全部内容域复用。
 */
import type { ChallengesMessages } from './challenges/types';
import type { CoreMessages } from './core/types';
import type { LessonMessages, LessonPage } from './lessons/types';
import type { Locale } from './locale-meta';
import type { NngMessages } from './nng/types';

export type GamesContentPack = typeof import('./games-content/zh').gamesZhContent;
export type ChallengesContentPack = typeof import('./challenges-content/zh').challengesZhContent;

export type LocaleContentModule = {
  core: () => Promise<CoreMessages>;
  nng: () => Promise<NngMessages>;
  challenges: () => Promise<ChallengesMessages>;
  lessons: () => Promise<LessonMessages>;
  lessonsPages: () => Promise<readonly LessonPage[]>;
  gamesContent: () => Promise<GamesContentPack>;
  challengesContent: () => Promise<ChallengesContentPack>;
};

export const LOCALE_CONTENT_REGISTRY: Readonly<Record<Locale, LocaleContentModule>> = {
  zh: {
    core: () => import('./core/zh').then((mod) => mod.coreZh),
    nng: () => import('./nng/zh').then((mod) => mod.nngZh),
    challenges: () => import('./challenges/zh').then((mod) => mod.challengesZh),
    lessons: () => import('./lessons/zh').then((mod) => mod.lessonZh),
    lessonsPages: () => import('./lessons-zh').then((mod) => mod.lessonsZh),
    gamesContent: () => import('./games-content/zh').then((mod) => mod.gamesZhContent),
    challengesContent: () =>
      import('./challenges-content/zh').then((mod) => mod.challengesZhContent),
  },
  en: {
    core: () => import('./core/en').then((mod) => mod.coreEn),
    nng: () => import('./nng/en').then((mod) => mod.nngEn),
    challenges: () => import('./challenges/en').then((mod) => mod.challengesEn),
    lessons: () => import('./lessons/en').then((mod) => mod.lessonEn),
    lessonsPages: () => import('./lessons-en').then((mod) => mod.lessonsEn),
    gamesContent: () => import('./games-content/en').then((mod) => mod.gamesEnContent),
    challengesContent: () =>
      import('./challenges-content/en').then((mod) => mod.challengesEnContent),
  },
};
