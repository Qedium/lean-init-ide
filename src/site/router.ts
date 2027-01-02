import { isLocale, type Locale } from '../i18n/core';
import { DEFAULT_LOCALE, localeHomePath as metaHomePath } from '../i18n/locale-meta';

export type Page =
  | 'home'
  | 'game'
  | 'gameLevel'
  | 'lesson'
  | 'playground'
  | 'privacy'
  | 'reference'
  | 'challenges'
  | 'challenge'
  | 'notFound';

export type Route = {
  page: Page;
  locale: Locale;
  /** 课时 slug，仅 lesson 页有值；无效 slug 由视图层回退到第一节。 */
  slug?: string;
};

export type RouteResolution = { kind: 'route'; route: Route } | { kind: 'redirect'; path: string };

/** 课程入口默认跳到的第一节课。新增课时时同步这里。 */
export const FIRST_LESSON_SLUG = 'what-is-lean';

/** 挑战区默认回退的首题 slug，避免路由层静态拉入完整 CHALLENGES 数据。 */
export const FIRST_CHALLENGE_SLUG = 'even-plus-even';

/** 证明游戏默认回退的首关 slug，避免路由层静态拉入完整 ALL_GAME_LEVELS 数据。 */
export const FIRST_GAME_LEVEL_SLUG = 'tutorial-1';

/** 各语言首页的规范路径：英文首页固定为根路径，与 Search Console 选定的规范网址一致。 */
export const localeHomePath = (locale: Locale): string => metaHomePath(locale);

/**
 * 路由约定：英文首页 `/`、/{locale}/learn/what-is-lean、/{locale}/playground。
 * 没有语言前缀时返回重定向目标，由调用方写入 location。
 */
export const resolveRoute = (pathname: string, fallbackLocale: Locale): RouteResolution => {
  const segments = pathname.split('/').filter(Boolean);

  // 根路径是唯一默认语种主入口，不再按浏览器语言跳到其他语种前缀。
  if (segments.length === 0)
    return { kind: 'route', route: { page: 'home', locale: DEFAULT_LOCALE } };

  const first = segments[0];

  if (!isLocale(first)) {
    const rest = `/${segments.join('/')}`;
    return { kind: 'redirect', path: `/${fallbackLocale}${rest}` };
  }

  const rest = segments.slice(1);

  // 默认语种（英文）的带前缀首页不再是可索引的独立首页；Cloudflare Pages 会先做 301，
  // 这里保留同样的跳转，避免直接以 SPA 形式落到旧地址。
  if (first === DEFAULT_LOCALE && rest.length === 0) return { kind: 'redirect', path: '/' };

  if (rest.length === 0) return { kind: 'route', route: { page: 'home', locale: first } };
  if (rest[0] === 'playground')
    return { kind: 'route', route: { page: 'playground', locale: first } };
  if (rest[0] === 'reference')
    return { kind: 'route', route: { page: 'reference', locale: first } };
  if (rest[0] === 'privacy') return { kind: 'route', route: { page: 'privacy', locale: first } };
  if (rest[0] === 'game') {
    if (!rest[1]) return { kind: 'route', route: { page: 'game', locale: first } };
    return { kind: 'route', route: { page: 'gameLevel', locale: first, slug: rest[1] } };
  }
  if (rest[0] === 'challenges') {
    // 挑战区是课程之外的第二条入口，索引页与单题页共用 /challenges 前缀。
    if (!rest[1]) return { kind: 'route', route: { page: 'challenges', locale: first } };
    return { kind: 'route', route: { page: 'challenge', locale: first, slug: rest[1] } };
  }
  if (rest[0] === 'learn') {
    // 目录页没有独立形态，直接落到第一节。
    if (!rest[1]) return { kind: 'redirect', path: `/${first}/learn/${FIRST_LESSON_SLUG}` };
    return { kind: 'route', route: { page: 'lesson', locale: first, slug: rest[1] } };
  }
  return { kind: 'route', route: { page: 'notFound', locale: first } };
};

export const canonicalRoutePath = (route: Route): string => {
  switch (route.page) {
    case 'lesson':
      return `/${route.locale}/learn/${route.slug ?? FIRST_LESSON_SLUG}`;
    case 'playground':
      return `/${route.locale}/playground`;
    case 'reference':
      return `/${route.locale}/reference`;
    case 'privacy':
      return `/${route.locale}/privacy`;
    case 'game':
      return `/${route.locale}/game`;
    case 'gameLevel':
      return `/${route.locale}/game/${route.slug ?? FIRST_GAME_LEVEL_SLUG}`;
    case 'challenges':
      return `/${route.locale}/challenges`;
    case 'challenge':
      return `/${route.locale}/challenges/${route.slug ?? FIRST_CHALLENGE_SLUG}`;
    case 'home':
    case 'notFound':
      return localeHomePath(route.locale);
  }
};
