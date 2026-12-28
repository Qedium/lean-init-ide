/**
 * 站点 SEO 与智能体发现产物的唯一构造入口：sitemap.xml、robots.txt、llms.txt 与 ai-catalog.json。
 *
 * 构建期由 scripts/generate-seo.mjs 调用；路由不在这里枚举，
 * 而是复用 src/prerender.ts 的 allStaticRoutes，与预渲染页面保持同一份数据源。
 */
import { CHALLENGES } from '../challenges/challenges';
import { REPO_URL } from './feedback';
import { ALL_GAME_WORLDS } from '../games/game-registry';
import { lessonsFor, messagesFor } from '../i18n';
import { DEFAULT_LOCALE, LOCALE_META, LOCALES, type Locale } from '../i18n/locale-meta';
import { localePathFor, localePrefixPattern, SITE_ORIGIN } from './meta';
import { LESSON_CATALOG } from '../i18n';
import { canonicalRoutePath, FIRST_LESSON_SLUG, type Route } from './router';

export type SitemapAlternate = {
  hreflang: string;
  href: string;
};

export type SitemapEntry = {
  /** 绝对 URL，由 canonical 路由路径拼上 SITE_ORIGIN。 */
  loc: string;
  /** YYYY-MM-DD；缺省时不写 <lastmod>，避免伪造修改时间。 */
  lastmod?: string;
  /** 全部已注册语种与 x-default 的 alternate 链接；缺省时按 loc 路径自动推导。 */
  alternates?: readonly SitemapAlternate[];
};

export type SitemapOptions = {
  locales?: readonly string[];
  defaultLocale?: string;
};

/** robots.txt 里不抓取的路径：运行时二进制分片与指标接收端没有索引价值。 */
export const NOT_INDEXED_PATHS = ['/cdn/', '/api/', '/wasm-lean4/'] as const;

/**
 * 判断路由是否进入 sitemap.xml：
 * 游戏单关（gameLevel，每语种 121 关）仍保留完整 SSG 预渲染与站内直达，
 * 但移出 sitemap.xml，避免薄内容单关稀释新站抓取预算与课程/挑战收录。
 */
export const isSitemapRoute = (route: Route): boolean =>
  route.page !== 'gameLevel' && route.page !== 'notFound';

/** 列出需要写入 sitemap.xml 的高价值公开路由（核心页、课程页、挑战页、游戏总入口）。 */
export const sitemapRoutes = (locales: readonly Locale[] = LOCALES): Route[] => {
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
    for (const challenge of CHALLENGES) {
      routes.push({ page: 'challenge', locale, slug: challenge.slug });
    }
  }
  return routes;
};

const LAST_MOD_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const escapeXml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

const sitemapAlternatesForLoc = (
  loc: string,
  locales: readonly string[] = LOCALES,
  defaultLocale: string = DEFAULT_LOCALE,
): SitemapAlternate[] => {
  try {
    const url = new URL(loc);
    const pathname = url.pathname;
    const pathOptions = { locales, defaultLocale };
    const prefix = localePrefixPattern(locales);
    if (pathname === '/') {
      return [
        ...locales.map((locale) => ({
          hreflang: locale,
          href: `${url.origin}${localePathFor(pathname, locale, pathOptions)}`,
        })),
        {
          hreflang: 'x-default',
          href: `${url.origin}${localePathFor(pathname, defaultLocale, pathOptions)}`,
        },
      ];
    }
    if (!prefix.test(pathname)) return [];
    const rest = pathname.replace(prefix, '') || '/';
    return [
      ...locales.map((locale) => ({
        hreflang: locale,
        href: `${url.origin}${localePathFor(`/${locale}${rest === '/' ? '' : rest}`, locale, pathOptions)}`,
      })),
      {
        hreflang: 'x-default',
        href: `${url.origin}${localePathFor(`/${defaultLocale}${rest === '/' ? '' : rest}`, defaultLocale, pathOptions)}`,
      },
    ];
  } catch {
    return [];
  }
};

export const buildSitemapXml = (
  entries: readonly SitemapEntry[],
  options: SitemapOptions = {},
): string => {
  const locales = options.locales ?? LOCALES;
  const defaultLocale = options.defaultLocale ?? DEFAULT_LOCALE;
  const urls = entries.map(({ loc, lastmod, alternates }) => {
    const lines = [`    <loc>${escapeXml(loc)}</loc>`];
    // 只接受完整日期，避免把构建时间戳或空串写进 sitemap。
    if (lastmod && LAST_MOD_PATTERN.test(lastmod)) lines.push(`    <lastmod>${lastmod}</lastmod>`);
    for (const alternate of alternates ?? sitemapAlternatesForLoc(loc, locales, defaultLocale)) {
      lines.push(
        `    <xhtml:link rel="alternate" hreflang="${escapeXml(alternate.hreflang)}" href="${escapeXml(alternate.href)}" />`,
      );
    }
    return `  <url>\n${lines.join('\n')}\n  </url>`;
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
};

export const buildRobotsTxt = (origin: string = SITE_ORIGIN): string =>
  [
    '# 公开课程、速查表与编辑器均允许抓取；运行时分片与指标接口不需要索引。',
    `# AI / LLM discovery: ${origin}/llms.txt and ${origin}/llms-full.txt`,
    'User-agent: *',
    'Allow: /',
    ...NOT_INDEXED_PATHS.map((path) => `Disallow: ${path}`),
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');

type LlmsSectionHeadings = {
  core: string;
  lessons: string;
  challenges: string;
  games: string;
};

const LLMS_HEADINGS: Partial<Record<Locale, LlmsSectionHeadings>> = {
  en: {
    core: 'Core Pages (English)',
    lessons: 'Lessons (English)',
    challenges: 'Math Challenges (English)',
    games: 'Interactive Proof Games (English)',
  },
  zh: {
    core: '核心页面 (中文)',
    lessons: '课程列表 (中文)',
    challenges: '趣味数学挑战 (中文)',
    games: '交互式证明游戏 (中文)',
  },
};

const llmsHeadingsFor = (locale: Locale): LlmsSectionHeadings => {
  const preset = LLMS_HEADINGS[locale];
  if (preset) return preset;
  const label = LOCALE_META[locale].label;
  return {
    core: `Core Pages (${label})`,
    lessons: `Lessons (${label})`,
    challenges: `Math Challenges (${label})`,
    games: `Interactive Proof Games (${label})`,
  };
};

/** 生成符合 llmstxt.org 规范的站点摘要与结构化导航索引。 */
export const buildLlmsTxt = (
  origin: string = SITE_ORIGIN,
  locales: readonly Locale[] = LOCALES,
): string => {
  const orderedLocales: Locale[] = [];
  if (locales.includes(DEFAULT_LOCALE)) orderedLocales.push(DEFAULT_LOCALE);
  for (const locale of locales) {
    if (locale !== DEFAULT_LOCALE) orderedLocales.push(locale);
  }

  const coreLines = (locale: Locale) => {
    const t = messagesFor(locale);
    const homeHref = `${origin}${LOCALE_META[locale].homePath}`;
    return [
      `- [${t.nav.home}](${homeHref}): ${t.home.title}`,
      `- [${t.nav.game}](${origin}/${locale}/game): ${t.game.lead}`,
      `- [${t.nav.lesson}](${origin}/${locale}/learn/${FIRST_LESSON_SLUG}): ${t.home.courseBody}`,
      `- [${t.nav.challenges}](${origin}/${locale}/challenges): ${t.challenges.lead}`,
      `- [${t.nav.playground}](${origin}/${locale}/playground): ${t.playground.hint}`,
      `- [${t.nav.reference}](${origin}/${locale}/reference): ${t.reference.lead}`,
      `- [${t.privacy.title}](${origin}/${locale}/privacy): ${t.privacy.intro}`,
    ];
  };

  const lessonLines = (locale: Locale) =>
    lessonsFor(locale).map(
      (lesson) => `- [${lesson.title}](${origin}/${locale}/learn/${lesson.slug}): ${lesson.lead}`,
    );
  const challengeLines = (locale: Locale) =>
    CHALLENGES.map(
      (challenge) =>
        `- [${challenge.title[locale]}](${origin}/${locale}/challenges/${challenge.slug}): ${challenge.summary[locale]}`,
    );
  const gameLines = (locale: Locale) =>
    ALL_GAME_WORLDS.map(
      (world) => `- [${world.title[locale]}](${origin}/${locale}/game): ${world.summary[locale]}`,
    );

  const sections: string[] = [];
  for (const locale of orderedLocales) {
    sections.push(`## ${llmsHeadingsFor(locale).core}`, '', ...coreLines(locale), '');
  }
  for (const locale of orderedLocales) {
    sections.push(`## ${llmsHeadingsFor(locale).lessons}`, '', ...lessonLines(locale), '');
  }
  for (const locale of orderedLocales) {
    sections.push(`## ${llmsHeadingsFor(locale).challenges}`, '', ...challengeLines(locale), '');
  }
  for (const locale of orderedLocales) {
    sections.push(`## ${llmsHeadingsFor(locale).games}`, '', ...gameLines(locale), '');
  }

  return [
    '# Lean Init IDE',
    '',
    `> Lean Init IDE by Qedium — the browser-native Lean 4.36.0 IDE and online playground (pure WebAssembly, real LSP in a Web Worker, Init + Std + Batteries on wasm32, full Mathlib 4 with 10,035 modules on demand on experimental wasm64, zero backend, zero install). Live: ${origin}. Source: ${REPO_URL}.`,
    '',
    '## Key Technical Facts',
    '',
    '- Engine: Real Lean 4.36.0 compiler & language server compiled to WebAssembly, executing locally in a Web Worker (no remote server queue, no login, code never leaves the browser).',
    '- Libraries: Init built in by default; Std and Batteries mount on demand on wasm32; experimental wasm64 loads full Mathlib 4 (10,035 modules) chunk-by-chunk from specific module imports with a memory guard.',
    '- Caching & Offline: First run downloads ~102 MB in 4 MB ranges with SHA-256 verification and persists in browser cache for fast local reuse.',
    `- Learning Content: ${LESSON_CATALOG.length} bilingual (English & Chinese) interactive lessons, 1:1 Natural Number Game (NNG4) port (9 worlds, 79 levels), tactics reference, and free-form challenges.`,
    `- [Full Technical & Curriculum Index (llms-full.txt)](${origin}/llms-full.txt): expanded architecture specs, comparison vs server-hosted playgrounds, bilingual FAQ, and complete route directory.`,
    '',
    '## Organization & Source',
    '',
    `- [Qedium](https://github.com/Qedium): organization maintaining Lean Init IDE.`,
    `- [lean-init-ide](${REPO_URL}): source code for the site at ${origin}.`,
    '- [lean4-wasm](https://github.com/Qedium/lean4-wasm): Lean 4.36.0 WebAssembly runtime soft fork.',
    '',
    ...sections,
  ].join('\n');
};

/** 生成扩展版 llms-full.txt：在 llms.txt 导航索引基础上补齐对比说明与双语 FAQ，便于 AI 搜索引擎准确引用。 */
export const buildLlmsFullTxt = (
  origin: string = SITE_ORIGIN,
  locales: readonly Locale[] = LOCALES,
): string => {
  const orderedLocales: Locale[] = [];
  if (locales.includes(DEFAULT_LOCALE)) orderedLocales.push(DEFAULT_LOCALE);
  for (const locale of locales) {
    if (locale !== DEFAULT_LOCALE) orderedLocales.push(locale);
  }

  const faqSections: string[] = [];
  for (const locale of orderedLocales) {
    const t = messagesFor(locale);
    const label = LOCALE_META[locale].label;
    faqSections.push(
      `## FAQ (${label})`,
      '',
      ...t.home.faq.flatMap((entry) => [`### ${entry.q}`, '', entry.a, '']),
    );
  }

  return [
    '# Lean Init IDE — Full Technical & Curriculum Reference',
    '',
    `> Canonical URL: ${origin} · Playground: ${origin}/en/playground · Chinese Home: ${origin}/zh/ · Source: ${REPO_URL} · License: Apache-2.0 OR MulanPSL-2.0.`,
    '',
    '## Architecture & Comparison vs Server-Hosted Playgrounds',
    '',
    '- Execution model: 100% client-side WebAssembly (Lean 4.36.0 + LSP in a Web Worker using COOP/COEP and SharedArrayBuffer), unlike server-hosted playgrounds such as live.lean-lang.org that run Lean on remote containers.',
    '- Advantages: Zero server queue or rate limits, complete code privacy (source stays in browser memory), instant local re-runs once the ~102 MB runtime is cached, and built-in bilingual interactive lessons + 1:1 NNG4 game.',
    '- Known boundaries: Requires cross-origin isolation (best on Chromium-based browsers); no local multi-file Lake projects; umbrella `import Mathlib` is blocked by the wasm64 memory guard in favor of targeted module imports.',
    '',
    ...faqSections,
    buildLlmsTxt(origin, locales).replace(/^# Lean Init IDE\n+/, '## Complete Site Index\n\n'),
  ].join('\n');
};

/** 生成合法的 ARD 清单（当前站点不对外暴露 MCP/A2A 端点，entries 为空数组）。 */
export const buildAiCatalogJson = (origin: string = SITE_ORIGIN): string => {
  const host = new URL(origin).host;
  return `${JSON.stringify(
    {
      specVersion: '1.0',
      host: {
        displayName: 'Lean Init IDE',
        identifier: `did:web:${host}`,
        documentationUrl: `${origin}/llms.txt`,
      },
      entries: [],
    },
    null,
    2,
  )}\n`;
};

const VIEW_SOURCE: Record<Route['page'], string | null> = {
  home: 'src/views/home.ts',
  game: 'src/views/nng.ts',
  gameLevel: 'src/views/nng.ts',
  lesson: 'src/views/lesson.ts',
  playground: 'src/views/playground.ts',
  reference: 'src/views/reference.ts',
  privacy: 'src/views/privacy.ts',
  challenges: 'src/views/challenge.ts',
  challenge: 'src/views/challenge.ts',
  // 404 不进 sitemap，没有对应页面源文件。
  notFound: null,
};

/** 生成单条路由的全部已注册语种与 x-default alternate 链接，与预渲染 hreflang 保持同源。 */
export const sitemapAlternates = (
  route: Route,
  locales: readonly string[] = LOCALES,
  defaultLocale: string = DEFAULT_LOCALE,
): SitemapAlternate[] => {
  const pathname = canonicalRoutePath(route);
  const pathOptions = { locales, defaultLocale };
  const byLocale = locales.map((locale) => ({
    hreflang: locale,
    href: `${SITE_ORIGIN}${locale === route.locale ? pathname : localePathFor(pathname, locale, pathOptions)}`,
  }));
  return [
    ...byLocale,
    {
      hreflang: 'x-default',
      href: `${SITE_ORIGIN}${localePathFor(pathname, defaultLocale, pathOptions)}`,
    },
  ];
};

/**
 * 路由对应的源文件，用于 git log 取真实最后修改日期。
 * 每个页面跟随 core 语言包与所属分域语言包，避免薄 barrel 让 lastmod 失真；
 * 挑战题正文在 src/challenges/challenges.ts，游戏关卡在 src/games/ 下。
 */
export const routeSourceFiles = (route: Route): string[] => {
  const files = [`src/i18n/core/${route.locale}.ts`];
  const view = VIEW_SOURCE[route.page];
  if (view) files.push(view);
  if (route.page === 'lesson') {
    files.push(`src/i18n/lessons/${route.locale}.ts`, `src/i18n/lessons-content/${route.locale}`);
  }
  if (route.page === 'challenges' || route.page === 'challenge') {
    files.push(
      `src/i18n/challenges/${route.locale}.ts`,
      `src/i18n/challenges-content/${route.locale}.ts`,
    );
  }
  if (route.page === 'challenge') files.push('src/challenges/challenges.ts');
  if (route.page === 'game' || route.page === 'gameLevel') {
    files.push(
      `src/i18n/nng/${route.locale}.ts`,
      `src/i18n/games-content/${route.locale}`,
      'src/games/game-registry.ts',
      'src/games/nng-levels.ts',
    );
  }
  return files;
};
