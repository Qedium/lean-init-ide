/**
 * 站点 SEO 与智能体发现产物的唯一构造入口：sitemap.xml、robots.txt、llms.txt 与 ai-catalog.json。
 *
 * 构建期由 scripts/generate-seo.mjs 调用；路由不在这里枚举，
 * 而是复用 src/prerender.ts 的 allStaticRoutes，与预渲染页面保持同一份数据源。
 */
import { CHALLENGES } from '../challenges/challenges';
import { REPO_URL } from './feedback';
import {
  ALL_GAME_WORLDS,
  gameAnchorId,
  levelsForGame,
  worldsForGame,
} from '../games/game-registry';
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
export const NOT_INDEXED_PATHS = ['/cdn/', '/api/', '/wasm-lean4/', '/sw.js'] as const;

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

const orderLocales = (locales: readonly Locale[]): Locale[] => {
  const ordered: Locale[] = [];
  if (locales.includes(DEFAULT_LOCALE)) ordered.push(DEFAULT_LOCALE);
  for (const locale of locales) {
    if (locale !== DEFAULT_LOCALE) ordered.push(locale);
  }
  return ordered;
};

/** 清洗游戏世界简介里的按钮提示与多行空白，避免污染 llms-full.txt。 */
const sanitizeWorldSummary = (raw: string): string =>
  raw
    .replace(/Click on "Start"[^\n.]*\.?/gi, '')
    .replace(/请点击下面的[“"]开始[”"]按钮[^\n。]*。?/g, '')
    .replace(/点击[“"]开始[”"]继续。?/g, '')
    .replace(/This will prepare us for Divisibility World\./gi, '')
    .replace(/\s+/g, ' ')
    .trim();

const llmsCoreLines = (origin: string, locale: Locale): string[] => {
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

const llmsKeyFacts = (): string[] => {
  const nngWorlds = worldsForGame('nng').length;
  const nngLevels = levelsForGame('nng').length;
  const setWorlds = worldsForGame('set-theory').length;
  const logicWorlds = worldsForGame('logic').length;
  return [
    '- Engine: Real Lean 4.36.0 compiler & language server compiled to WebAssembly, executing locally in a Web Worker (no remote server queue, no login, code never leaves the browser); #codez= share links encode code in the URL hash so it is never sent in HTTP requests; anonymous telemetry never uploads source code, respects Do Not Track, and collects only anonymous startup/performance metrics.',
    '- Libraries: Init built in by default; Std and Batteries mount on demand on wasm32; wasm64 (64-bit) loads full Mathlib 4 (10,035 modules, including import Mathlib.Tactic) chunk-by-chunk from your imports with a memory guard.',
    '- Caching & Performance: First run downloads ~102 MB in 4 MB ranges with SHA-256 verification and persists in browser cache; warm start + first diagnostic is ~4.9 s / ~443 MiB on wasm32 and ~6.0 s / ~1.33 GiB (OPFS cache ~289 MiB) on wasm64; baseline provenance: config/perf-baseline.json (GitHub Actions ubuntu-latest, Chrome).',
    `- Learning Content: ${LESSON_CATALOG.length} bilingual (English & Chinese) interactive lessons, 3 interactive proof games totaling ${ALL_GAME_WORLDS.length} worlds (${nngWorlds} Natural Number Game NNG4 worlds / ${nngLevels} levels, ${setWorlds} Set Theory Game worlds, ${logicWorlds} Natural Deduction Game worlds), ${CHALLENGES.length} math challenges, and a tactics/errors reference.`,
  ];
};

const llmsOrgLines = (origin: string): string[] => [
  '- [Qedium](https://github.com/Qedium): organization maintaining Lean Init IDE.',
  `- [lean-init-ide](${REPO_URL}): source code for the site at ${origin} (Apache-2.0 OR MulanPSL-2.0).`,
  '- [lean4-wasm](https://github.com/Qedium/lean4-wasm): Lean 4.36.0 WebAssembly runtime soft fork.',
  '- [Zenodo DOI](https://doi.org/10.5281/zenodo.25445877): archival citation record for Lean Init IDE.',
  '- [OpenSSF Best Practices](https://www.bestpractices.dev/projects/17023): passing security & engineering badge.',
];

/** 生成符合 llmstxt.org 规范的精简站点摘要与核心导航索引（< 6 KB）。 */
export const buildLlmsTxt = (
  origin: string = SITE_ORIGIN,
  locales: readonly Locale[] = LOCALES,
): string => {
  const orderedLocales = orderLocales(locales);
  const coreSections: string[] = [];
  for (const locale of orderedLocales) {
    coreSections.push(
      `## ${llmsHeadingsFor(locale).core}`,
      '',
      ...llmsCoreLines(origin, locale),
      '',
    );
  }

  return [
    '# Lean Init IDE',
    '',
    `> Lean Init IDE by Qedium — the browser-native Lean 4.36.0 IDE and online playground (pure WebAssembly, real LSP in a Web Worker, Init + Std + Batteries on wasm32, full Mathlib 4 with 10,035 modules on demand on wasm64, zero backend, zero install). Live: ${origin}. Source: ${REPO_URL}.`,
    '',
    '## Key Technical Facts',
    '',
    ...llmsKeyFacts(),
    `- [Full Technical & Curriculum Index (llms-full.txt)](${origin}/llms-full.txt): expanded architecture comparison, bilingual FAQ, and complete per-lesson, per-challenge, and per-world directory.`,
    '',
    '## Organization & Source',
    '',
    ...llmsOrgLines(origin),
    '',
    ...coreSections,
    '## Curriculum & Games Hubs',
    '',
    `- [Interactive Lessons (${LESSON_CATALOG.length} EN/ZH lessons)](${origin}/en/learn/${FIRST_LESSON_SLUG}): guided proofs from basic syntax through quantifiers, induction, and tactics.`,
    `- [Interactive Proof Games (${ALL_GAME_WORLDS.length} worlds)](${origin}/en/game): Natural Number Game (NNG4), Set Theory Game, and Natural Deduction Game.`,
    `- [Math Challenges (${CHALLENGES.length} problems)](${origin}/en/challenges): self-contained Lean 4 proof puzzles verified live in the browser.`,
    `- [Full Directory (llms-full.txt)](${origin}/llms-full.txt): direct links and summaries for all ${LESSON_CATALOG.length} lessons, ${CHALLENGES.length} challenges, and ${ALL_GAME_WORLDS.length} game worlds in EN and ZH.`,
    '',
  ].join('\n');
};

/** 生成完整自包含的 llms-full.txt：包含技术事实、架构对比、双语 FAQ 与全部路由目录（无重复标题与自引用）。 */
export const buildLlmsFullTxt = (
  origin: string = SITE_ORIGIN,
  locales: readonly Locale[] = LOCALES,
): string => {
  const orderedLocales = orderLocales(locales);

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
      (world) =>
        `- [${world.title[locale]}](${origin}/${locale}/game#${gameAnchorId(world.game)}): ${sanitizeWorldSummary(world.summary[locale])}`,
    );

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

  const indexSections: string[] = ['## Complete Site Index', ''];
  for (const locale of orderedLocales) {
    indexSections.push(
      `### ${llmsHeadingsFor(locale).core}`,
      '',
      ...llmsCoreLines(origin, locale),
      '',
    );
  }
  for (const locale of orderedLocales) {
    indexSections.push(`### ${llmsHeadingsFor(locale).lessons}`, '', ...lessonLines(locale), '');
  }
  for (const locale of orderedLocales) {
    indexSections.push(
      `### ${llmsHeadingsFor(locale).challenges}`,
      '',
      ...challengeLines(locale),
      '',
    );
  }
  for (const locale of orderedLocales) {
    indexSections.push(`### ${llmsHeadingsFor(locale).games}`, '', ...gameLines(locale), '');
  }

  return [
    '# Lean Init IDE — Full Technical & Curriculum Reference',
    '',
    `> Canonical URL: ${origin} · Playground: ${origin}/en/playground · Chinese Home: ${origin}/zh/ · Source: ${REPO_URL} · License: Apache-2.0 OR MulanPSL-2.0.`,
    '',
    '## Key Technical Facts',
    '',
    ...llmsKeyFacts(),
    '',
    '## Architecture & Comparison vs Server-Hosted Playgrounds',
    '',
    '- Execution model: 100% client-side WebAssembly (Lean 4.36.0 + LSP in a Web Worker using COOP/COEP and SharedArrayBuffer), unlike server-hosted playgrounds such as live.lean-lang.org that run Lean on remote containers.',
    '- Advantages: Zero server queue or rate limits, complete code privacy (source stays in browser memory), fast local re-runs once the ~102 MB runtime is cached (~4.9 s / ~443 MiB on wasm32; ~6.0 s / ~1.33 GiB with ~289 MiB OPFS cache on wasm64), and built-in bilingual interactive lessons + 16 proof-game worlds.',
    '- Known boundaries: Requires cross-origin isolation (best on Chromium-based browsers); no local multi-file Lake projects; umbrella `import Mathlib` is blocked by the wasm64 memory guard in favor of targeted module imports.',
    '',
    '## Organization & Source',
    '',
    ...llmsOrgLines(origin),
    '',
    ...faqSections,
    ...indexSections,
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

const CORE_I18N_PAGES = new Set<Route['page']>([
  'home',
  'playground',
  'reference',
  'privacy',
  'challenges',
  'notFound',
]);

/**
 * 路由对应的源文件，用于 git log 取真实最后修改日期。
 * 仅核心壳层页面跟随 core 语言包；课程/挑战单题/游戏页面仅追踪各自内容源文件，
 * 避免修改全局 core 文案时把整站 lastmod 刷成同一天。
 */
export const routeSourceFiles = (route: Route): string[] => {
  const files: string[] = [];
  if (CORE_I18N_PAGES.has(route.page)) {
    files.push(`src/i18n/core/${route.locale}.ts`);
  }
  const view = VIEW_SOURCE[route.page];
  if (view) files.push(view);
  if (route.page === 'playground') {
    files.push('src/views/playground-overview.ts');
  }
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
