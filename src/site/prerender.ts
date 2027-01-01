import { challengeBySlug, CHALLENGES } from '../challenges/challenges';
import { REPO_URL } from './feedback';
import { ALL_GAME_LEVELS, ALL_GAME_WORLDS, gameLevelBySlug } from '../games/game-registry';
import { LESSON_CATALOG, lessonsFor, LOCALES, messagesFor, type Locale } from '../i18n';
import { alternateLocales, DEFAULT_LOCALE, isLocale, LOCALE_META } from '../i18n/locale-meta';
import { localePathFor, ogImageAltFor, SITE_ORIGIN, twitterImageAltFor } from './meta';
import { pageDescription, pageTitle, renderNotFound } from './page-meta';
import { canonicalRoutePath, FIRST_LESSON_SLUG, type Route } from './router';
import { renderChallenge, renderChallenges } from '../views/challenge';
import { renderHome } from '../views/home';
import { escapeHtml } from '../views/html';
import { renderLayout } from '../views/layout';
import { renderLesson } from '../views/lesson';
import { renderGameHub, renderGameLevel } from '../views/nng';
import { renderPlayground } from '../views/playground';
import { renderPrivacy } from '../views/privacy';
import { renderReference } from '../views/reference';

export { pageDescription, pageTitle, renderNotFound };

/** 序列化 JSON-LD 并转义 `<` 为字面量 `\u003c`，防止 `</script>` 提前闭合标签。 */
export const serializeJsonLd = (value: unknown): string =>
  JSON.stringify(value).replaceAll('<', '\\u003c');

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const JSON_LD_FEATURES: Readonly<
  Partial<Record<Locale, readonly string[]>> & { en: readonly string[] }
> = {
  en: [
    'Browser-native Lean 4.36.0 IDE',
    'Real Lean language server in a Web Worker (pure WebAssembly, zero backend)',
    'Init, Std, and Batteries on wasm32 plus on-demand Mathlib 4 (10,035 modules) on wasm64 (64-bit)',
    `${LESSON_CATALOG.length} bilingual interactive lessons, ${ALL_GAME_WORLDS.length} proof-game worlds (${ALL_GAME_LEVELS.length} levels), and ${CHALLENGES.length} challenges`,
    'Zero install, code never leaves the browser',
  ],
  zh: [
    '浏览器原生 Lean 4.36.0 IDE',
    'Web Worker 中的真实 Lean 语言服务器（纯 WebAssembly、零后端）',
    'wasm32 按需加载 Init、Std 与 Batteries，wasm64（64 位）按模块加载完整 Mathlib 4（10,035 个模块）',
    `${LESSON_CATALOG.length} 节中英双语交互课程、${ALL_GAME_WORLDS.length} 个证明游戏世界（${ALL_GAME_LEVELS.length} 关）与 ${CHALLENGES.length} 道数学挑战`,
    '零安装，代码不离开浏览器',
  ],
};

const QEDIUM_ORG = {
  '@type': 'Organization',
  '@id': 'https://github.com/Qedium#organization',
  name: 'Qedium',
  url: 'https://github.com/Qedium',
  sameAs: ['https://github.com/Qedium'],
} as const;

const LEAN4_WASM_SOURCE = {
  '@type': 'SoftwareSourceCode',
  name: 'lean4-wasm',
  codeRepository: 'https://github.com/Qedium/lean4-wasm',
  url: 'https://github.com/Qedium/lean4-wasm',
} as const;

const APP_SAME_AS = [
  REPO_URL,
  'https://doi.org/10.5281/zenodo.25445877',
  'https://www.bestpractices.dev/projects/17023',
] as const;

const WEBSITE_ALTERNATE_NAMES = ['Qedium', 'Lean Init IDE by Qedium'] as const;
const APP_ALTERNATE_NAMES = ['Lean Init IDE by Qedium', 'Qedium Lean Playground'] as const;

const DUAL_LICENSES = [
  'https://opensource.org/licenses/Apache-2.0',
  'https://license.coscl.org.cn/MulanPSL2',
] as const;

const breadcrumbList = (items: ReadonlyArray<{ name: string; item: string }>) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map((entry, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: entry.name,
    item: entry.item,
  })),
});

/** 首页与 Playground 的 @graph 结构化数据（WebSite + SoftwareApplication + FAQPage / BreadcrumbList）。 */
const webApplicationJsonLd = (route: Route, canonical: string, description: string): string => {
  const core = messagesFor(route.locale);
  const homeUrl = `${SITE_ORIGIN}${LOCALE_META[route.locale].homePath}`;
  const inLanguage = LOCALE_META[route.locale].htmlLang;
  const appNode = {
    '@type': 'SoftwareApplication',
    '@id': `${SITE_ORIGIN}/#software`,
    name: 'Lean Init IDE',
    alternateName: APP_ALTERNATE_NAMES,
    url: canonical,
    codeRepository: REPO_URL,
    isBasedOn: LEAN4_WASM_SOURCE,
    description,
    applicationCategory: 'EducationalApplication',
    applicationSubCategory: 'DeveloperApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires WebAssembly, Web Workers and cross-origin isolation',
    inLanguage,
    isAccessibleForFree: true,
    license: DUAL_LICENSES,
    softwareVersion: '4.36.0',
    softwareHelp: {
      '@type': 'CreativeWork',
      url: `${SITE_ORIGIN}/${route.locale}/reference`,
    },
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    author: QEDIUM_ORG,
    publisher: QEDIUM_ORG,
    sameAs: APP_SAME_AS,
    featureList: JSON_LD_FEATURES[route.locale] ?? JSON_LD_FEATURES[DEFAULT_LOCALE],
  };

  if (route.page === 'home') {
    const graph = [
      {
        '@type': 'WebSite',
        '@id': `${SITE_ORIGIN}/#website`,
        name: 'Lean Init IDE',
        alternateName: WEBSITE_ALTERNATE_NAMES,
        url: homeUrl,
        inLanguage,
        publisher: QEDIUM_ORG,
        sameAs: APP_SAME_AS,
      },
      appNode,
      {
        '@type': 'FAQPage',
        inLanguage,
        mainEntity: core.home.faq.map((entry) => ({
          '@type': 'Question',
          name: entry.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: entry.a,
          },
        })),
      },
    ];
    return serializeJsonLd({ '@context': 'https://schema.org', '@graph': graph });
  }

  const graph = [
    appNode,
    breadcrumbList([
      { name: core.nav.home, item: homeUrl },
      { name: core.nav.playground, item: canonical },
    ]),
  ];
  return serializeJsonLd({ '@context': 'https://schema.org', '@graph': graph });
};

/** 课程、挑战、速查表与证明游戏页的结构化数据 + 面包屑。 */
const educationalJsonLd = (
  route: Route,
  canonical: string,
  title: string,
  description: string,
): string | null => {
  const nav = messagesFor(route.locale).nav;
  const homeUrl = `${SITE_ORIGIN}${LOCALE_META[route.locale].homePath}`;
  const inLanguage = LOCALE_META[route.locale].htmlLang;

  if (route.page === 'lesson') {
    const lessons = lessonsFor(route.locale);
    const lesson = lessons.find((item) => item.slug === route.slug) ?? lessons[0];
    const leafName = lesson?.title ?? title;
    const sectionUrl = `${SITE_ORIGIN}/${route.locale}/learn/${FIRST_LESSON_SLUG}`;
    return serializeJsonLd({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'LearningResource',
          name: title,
          description,
          url: canonical,
          inLanguage,
          educationalUse: 'self-study',
          learningResourceType: 'interactive tutorial',
          isAccessibleForFree: true,
          author: QEDIUM_ORG,
          publisher: QEDIUM_ORG,
          isPartOf: { '@type': 'Course', name: 'Lean Init IDE', url: homeUrl },
        },
        breadcrumbList([
          { name: nav.home, item: homeUrl },
          { name: nav.lesson, item: sectionUrl },
          { name: leafName, item: canonical },
        ]),
      ],
    });
  }

  if (route.page === 'challenge') {
    const challenge = challengeBySlug(route.slug) ?? CHALLENGES[0]!;
    const leafName = challenge.title[route.locale];
    const sectionUrl = `${SITE_ORIGIN}/${route.locale}/challenges`;
    return serializeJsonLd({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'LearningResource',
          name: title,
          description,
          url: canonical,
          inLanguage,
          educationalUse: 'practice',
          learningResourceType: 'practice problem',
          isAccessibleForFree: true,
          author: QEDIUM_ORG,
          publisher: QEDIUM_ORG,
          isPartOf: { '@type': 'Course', name: 'Lean Init IDE', url: homeUrl },
        },
        breadcrumbList([
          { name: nav.home, item: homeUrl },
          { name: nav.challenges, item: sectionUrl },
          { name: leafName, item: canonical },
        ]),
      ],
    });
  }

  if (route.page === 'challenges') {
    return serializeJsonLd({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          name: title,
          description,
          url: canonical,
          inLanguage,
          isAccessibleForFree: true,
          author: QEDIUM_ORG,
          publisher: QEDIUM_ORG,
        },
        breadcrumbList([
          { name: nav.home, item: homeUrl },
          { name: nav.challenges, item: canonical },
        ]),
      ],
    });
  }

  if (route.page === 'reference') {
    return serializeJsonLd({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'TechArticle',
          headline: title,
          name: title,
          description,
          url: canonical,
          inLanguage,
          isAccessibleForFree: true,
          author: QEDIUM_ORG,
          publisher: QEDIUM_ORG,
        },
        breadcrumbList([
          { name: nav.home, item: homeUrl },
          { name: nav.reference, item: canonical },
        ]),
      ],
    });
  }

  if (route.page === 'game') {
    return serializeJsonLd({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'LearningResource',
          name: title,
          description,
          url: canonical,
          inLanguage,
          educationalUse: 'practice',
          learningResourceType: 'interactive proof game',
          isAccessibleForFree: true,
          author: QEDIUM_ORG,
          publisher: QEDIUM_ORG,
          isPartOf: { '@type': 'Course', name: 'Lean Init IDE', url: homeUrl },
        },
        breadcrumbList([
          { name: nav.home, item: homeUrl },
          { name: nav.game, item: canonical },
        ]),
      ],
    });
  }

  if (route.page === 'gameLevel') {
    const level = gameLevelBySlug(route.slug) ?? ALL_GAME_LEVELS[0]!;
    const leafName = level.title[route.locale];
    const sectionUrl = `${SITE_ORIGIN}/${route.locale}/game`;
    return serializeJsonLd({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'LearningResource',
          name: title,
          description,
          url: canonical,
          inLanguage,
          educationalUse: 'practice',
          learningResourceType: 'interactive proof game level',
          isAccessibleForFree: true,
          author: QEDIUM_ORG,
          publisher: QEDIUM_ORG,
          isPartOf: { '@type': 'Course', name: 'Lean Init IDE', url: homeUrl },
        },
        breadcrumbList([
          { name: nav.home, item: homeUrl },
          { name: nav.game, item: sectionUrl },
          { name: leafName, item: canonical },
        ]),
      ],
    });
  }

  return null;
};

/** 将主样式表内联为 <style>，消除首屏渲染阻塞请求。 */
export const inlineStylesheet = (html: string, cssHref: string, cssText: string): string => {
  const escapedHref = escapeRegExp(cssHref);
  const pattern = new RegExp(
    `<link\\b(?=[^>]*\\brel=["']stylesheet["'])(?=[^>]*\\bhref=["']${escapedHref}["'])[^>]*>`,
    'i',
  );
  if (!pattern.test(html)) return html;
  const safeCss = cssText.replace(/<\/style/gi, '<\\/style');
  return html.replace(pattern, () => `<style>${safeCss}</style>`);
};

export const renderStaticApp = (route: Route): string => {
  const pathname = canonicalRoutePath(route);
  let content: string;
  switch (route.page) {
    case 'lesson':
      content = renderLesson(route.locale, route.slug);
      break;
    case 'playground':
      content = renderPlayground(route.locale);
      break;
    case 'privacy':
      content = renderPrivacy(route.locale);
      break;
    case 'reference':
      content = renderReference(route.locale);
      break;
    case 'challenges':
      content = renderChallenges(route.locale);
      break;
    case 'challenge':
      content = renderChallenge(route.locale, route.slug);
      break;
    case 'game':
      content = renderGameHub(route.locale);
      break;
    case 'gameLevel':
      content = renderGameLevel(route.locale, route.slug);
      break;
    case 'notFound':
      content = renderNotFound(route.locale);
      break;
    case 'home':
      content = renderHome(route.locale);
      break;
  }
  return renderLayout(route.locale, route.page === 'notFound' ? 'home' : route.page, content, {
    pathname,
  });
};

/** 列出需要构建期预渲染的公开路由；按语言 × 页面展平，与站点地图对齐。 */
export const allStaticRoutes = (locales: readonly Locale[] = LOCALES): Route[] => {
  const routes: Route[] = [];
  for (const locale of locales) {
    routes.push({ page: 'home', locale });
    routes.push({ page: 'playground', locale });
    routes.push({ page: 'reference', locale });
    routes.push({ page: 'privacy', locale });
    routes.push({ page: 'challenges', locale });
    routes.push({ page: 'game', locale });
    for (const lesson of LESSON_CATALOG) {
      routes.push({ page: 'lesson', locale, slug: lesson.slug });
    }
    for (const level of ALL_GAME_LEVELS) {
      routes.push({ page: 'gameLevel', locale, slug: level.slug });
    }
    for (const challenge of CHALLENGES) {
      routes.push({ page: 'challenge', locale, slug: challenge.slug });
    }
  }
  return routes;
};

/** 对应 Cloudflare Pages Pretty URLs 约定，非目录页输出 `<path>.html` 避免尾部斜杠 308 跳转。 */
export const outputRelPath = (route: Route): string => {
  switch (route.page) {
    case 'home':
      // 默认语种首页是站点根入口，直接覆盖 dist/index.html；其余语种输出 /<locale>/index.html。
      return route.locale === DEFAULT_LOCALE ? 'index.html' : `${route.locale}/index.html`;
    case 'lesson':
      return `${route.locale}/learn/${route.slug ?? FIRST_LESSON_SLUG}.html`;
    case 'playground':
      return `${route.locale}/playground.html`;
    case 'reference':
      return `${route.locale}/reference.html`;
    case 'privacy':
      return `${route.locale}/privacy.html`;
    case 'challenges':
      return `${route.locale}/challenges.html`;
    case 'challenge':
      return `${route.locale}/challenges/${route.slug ?? CHALLENGES[0]!.slug}.html`;
    case 'game':
      return `${route.locale}/game.html`;
    case 'gameLevel':
      return `${route.locale}/game/${route.slug ?? ALL_GAME_LEVELS[0]!.slug}.html`;
    case 'notFound':
      return '404.html';
    default:
      return 'index.html';
  }
};

export type AlternateHeadTagOptions = {
  locales?: readonly string[];
  defaultLocale?: string;
  ogLocaleMap?: Readonly<Record<string, string>>;
};

const resolveOgLocale = (locale: string, ogLocaleMap?: Readonly<Record<string, string>>): string =>
  ogLocaleMap?.[locale] ?? (isLocale(locale) ? LOCALE_META[locale].ogLocale : locale);

/** 生成 `<link rel="alternate" hreflang="...">`、`x-default` 以及全部 `og:locale:alternate` 标签。 */
export const buildAlternateHeadTags = (
  route: { locale: string },
  ssgPath: string,
  options: AlternateHeadTagOptions = {},
): string[] => {
  const locales = options.locales ?? LOCALES;
  const defaultLocale = options.defaultLocale ?? DEFAULT_LOCALE;
  const pathOptions = { locales, defaultLocale };

  const hreflangTags = locales.map((locale) => {
    const href = `${SITE_ORIGIN}${locale === route.locale ? ssgPath : localePathFor(ssgPath, locale, pathOptions)}`;
    return `<link rel="alternate" hreflang="${escapeHtml(locale)}" href="${escapeHtml(href)}" />`;
  });
  const xDefaultHref = `${SITE_ORIGIN}${route.locale === defaultLocale ? ssgPath : localePathFor(ssgPath, defaultLocale, pathOptions)}`;
  const ogLocale = resolveOgLocale(route.locale, options.ogLocaleMap);
  const ogAltTags = alternateLocales(route.locale, locales).map(
    (altLocale) =>
      `<meta property="og:locale:alternate" content="${escapeHtml(resolveOgLocale(altLocale, options.ogLocaleMap))}" />`,
  );

  return [
    ...hreflangTags,
    // x-default 指向默认语种版本；默认语种（英文）首页就是根路径 `/`。
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(xDefaultHref)}" />`,
    `<meta property="og:locale" content="${escapeHtml(ogLocale)}" />`,
    ...ogAltTags,
  ];
};

export const injectPrerenderedHtml = (
  templateHtml: string,
  route: Route,
  preloads: readonly string[] = [],
  alternateOptions: AlternateHeadTagOptions = {},
): string => {
  const ssgPath = canonicalRoutePath(route);
  const title = pageTitle(route);
  const description = pageDescription(route);
  const canonical = `${SITE_ORIGIN}${ssgPath}`;
  const ogImageAlt = ogImageAltFor(route.locale);
  const twitterImageAlt = twitterImageAltFor(route.locale);
  const htmlLang = LOCALE_META[route.locale].htmlLang;
  const isNotFound = route.page === 'notFound';
  const bodyPage = route.page === 'playground' ? 'playground' : 'content';
  const isAppPage = route.page === 'home' || route.page === 'playground';
  // 模板已带 og:url / 分享图 alt 时走下面的替换；缺失时兜底注入，兼容精简模板。
  const hasOgUrl = /<meta\s+property="og:url"/.test(templateHtml);
  const hasOgImageAlt = /<meta\s+property="og:image:alt"/.test(templateHtml);
  const hasTwitterImageAlt = /<meta\s+name="twitter:image:alt"/.test(templateHtml);
  const siteJsonLd = isAppPage
    ? webApplicationJsonLd(route, canonical, description)
    : educationalJsonLd(route, canonical, title, description);
  const jsonLdOpenTag = '<script type="application/ld+json">';
  const jsonLdCloseTag = '</script>';
  let templateForRoute = templateHtml;
  let injectJsonLd = false;
  if (siteJsonLd) {
    const openIndex = templateForRoute.indexOf(jsonLdOpenTag);
    const closeIndex =
      openIndex >= 0
        ? templateForRoute.indexOf(jsonLdCloseTag, openIndex + jsonLdOpenTag.length)
        : -1;
    if (openIndex >= 0 && closeIndex >= 0) {
      templateForRoute = `${templateForRoute.slice(0, openIndex + jsonLdOpenTag.length)}${siteJsonLd}${templateForRoute.slice(closeIndex)}`;
    } else {
      injectJsonLd = true;
    }
  } else {
    const lowerOpenTag = jsonLdOpenTag.toLowerCase();
    const lowerCloseTag = jsonLdCloseTag.toLowerCase();
    while (true) {
      const lowerHtml = templateForRoute.toLowerCase();
      const openIndex = lowerHtml.indexOf(lowerOpenTag);
      if (openIndex < 0) break;
      const closeIndex = lowerHtml.indexOf(lowerCloseTag, openIndex + lowerOpenTag.length);
      if (closeIndex < 0) break;
      let start = openIndex;
      while (
        start > 0 &&
        (templateForRoute[start - 1] === ' ' || templateForRoute[start - 1] === '\t')
      ) {
        start -= 1;
      }
      let end = closeIndex + lowerCloseTag.length;
      if (templateForRoute[end] === '\r') end += 1;
      if (templateForRoute[end] === '\n') end += 1;
      templateForRoute = `${templateForRoute.slice(0, start)}${templateForRoute.slice(end)}`;
    }
  }

  const headExtra = [
    ...preloads.map(
      (href) => `<link rel="modulepreload" crossorigin href="${escapeHtml(href)}" />`,
    ),
    `<meta name="lean-ssg" content="${escapeHtml(isNotFound ? '/404' : ssgPath)}" />`,
    ...(isNotFound
      ? ['<meta name="robots" content="noindex, nofollow" />']
      : [
          `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
          ...buildAlternateHeadTags(route, ssgPath, alternateOptions),
          ...(hasOgUrl ? [] : [`<meta property="og:url" content="${escapeHtml(canonical)}" />`]),
        ]),
    ...(hasOgImageAlt
      ? []
      : [`<meta property="og:image:alt" content="${escapeHtml(ogImageAlt)}" />`]),
    ...(hasTwitterImageAlt
      ? []
      : [`<meta name="twitter:image:alt" content="${escapeHtml(twitterImageAlt)}" />`]),
    ...(siteJsonLd && injectJsonLd
      ? [`<script type="application/ld+json">${siteJsonLd}</script>`]
      : []),
  ].join('\n    ');

  const appHtml = renderStaticApp(route);

  return templateForRoute
    .replace(/<html\s+lang="[^"]*"/, () => `<html lang="${htmlLang}"`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
      () => `<meta name="description" content="${escapeHtml(description)}" />`,
    )
    .replace(
      isNotFound
        ? /[ \t]*<meta\s+property="og:url"\s+content="[^"]*"\s*\/>\r?\n?/
        : /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
      () => (isNotFound ? '' : `<meta property="og:url" content="${escapeHtml(canonical)}" />`),
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
      () => `<meta property="og:title" content="${escapeHtml(title)}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
      () => `<meta property="og:description" content="${escapeHtml(description)}" />`,
    )
    .replace(
      /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/>/,
      () => `<meta property="og:image:alt" content="${escapeHtml(ogImageAlt)}" />`,
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
      () => `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
      () => `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    )
    .replace(
      /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/>/,
      () => `<meta name="twitter:image:alt" content="${escapeHtml(twitterImageAlt)}" />`,
    )
    .replace('</head>', () => `    ${headExtra}\n  </head>`)
    .replace(/<body\s+data-page="[^"]*">/, () => `<body data-page="${bodyPage}">`)
    .replace('<div id="app"></div>', () => `<div id="app">${appHtml}</div>`);
};
