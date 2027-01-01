import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHALLENGES } from '../challenges/challenges';
import { lessonsFor } from '../i18n';
import { SITE_ORIGIN } from './meta';
import { allStaticRoutes } from './prerender';
import { canonicalRoutePath } from './router';
import {
  buildAiCatalogJson,
  buildLlmsFullTxt,
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemapXml,
  escapeXml,
  isSitemapRoute,
  NOT_INDEXED_PATHS,
  routeSourceFiles,
  sitemapAlternates,
  sitemapRoutes,
  type SitemapEntry,
} from './seo';

const entriesForSitemapRoutes = (): SitemapEntry[] =>
  sitemapRoutes(['zh', 'en']).map((route) => ({
    loc: `${SITE_ORIGIN}${canonicalRoutePath(route)}`,
    lastmod: '2025-01-02',
  }));

describe('SEO 产物生成', () => {
  it('sitemap 覆盖全部高价值公开路由（排除游戏单关），课程 URL 数量与课程数据源一致', () => {
    const routes = sitemapRoutes(['zh', 'en']);
    const xml = buildSitemapXml(entriesForSitemapRoutes());
    expect(routes.every(isSitemapRoute)).toBe(true);
    expect(routes.some((route) => route.page === 'gameLevel')).toBe(false);
    expect(isSitemapRoute({ page: 'gameLevel', locale: 'en', slug: 'tutorial-1' })).toBe(false);
    expect(isSitemapRoute({ page: 'notFound', locale: 'en' })).toBe(false);
    expect(isSitemapRoute({ page: 'game', locale: 'en' })).toBe(true);

    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain(
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    );
    expect(xml.match(/xmlns:xhtml=/g)).toHaveLength(1);
    expect(xml.endsWith('</urlset>\n')).toBe(true);

    const locs = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), (match) => match[1]!);
    expect(locs).toHaveLength(routes.length);
    expect(new Set(locs).size).toBe(locs.length);

    let lessonCount = 0;
    expect(locs).toContain(`${SITE_ORIGIN}/`);
    expect(locs).toContain(`${SITE_ORIGIN}/zh/`);
    // 英文首页只保留根路径，/en/ 不再是独立索引的规范页。
    expect(locs).not.toContain(`${SITE_ORIGIN}/en/`);
    for (const locale of ['zh', 'en'] as const) {
      const lessons = lessonsFor(locale);
      for (const page of ['playground', 'reference', 'privacy', 'challenges']) {
        expect(locs).toContain(`${SITE_ORIGIN}/${locale}/${page}`);
      }
      for (const lesson of lessons) {
        expect(locs).toContain(`${SITE_ORIGIN}/${locale}/learn/${lesson.slug}`);
      }
      for (const challenge of CHALLENGES) {
        expect(locs).toContain(`${SITE_ORIGIN}/${locale}/challenges/${challenge.slug}`);
      }
      lessonCount += lessons.length;
    }
    // 每条路由都有唯一的 lastmod，且不是用构建时间批量刷新出来的时间戳。
    expect(xml.match(/<lastmod>2025-01-02<\/lastmod>/g)).toHaveLength(routes.length);
    expect(locs.filter((loc) => loc.includes('/learn/'))).toHaveLength(lessonCount);

    // 每条 URL 都带 zh / en / x-default 的 xhtml:link alternate。
    expect(xml.match(/<xhtml:link[^>]*rel="alternate" hreflang="zh"/g)).toHaveLength(routes.length);
    expect(xml.match(/<xhtml:link[^>]*rel="alternate" hreflang="en"/g)).toHaveLength(routes.length);
    expect(xml.match(/<xhtml:link[^>]*rel="alternate" hreflang="x-default"/g)).toHaveLength(
      routes.length,
    );
    expect(xml).toContain(
      `<xhtml:link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/en/learn/what-is-lean" />`,
    );
  });

  it('sitemapAlternates 为首页与双语路由生成一致的 zh/en/x-default 链接', () => {
    expect(sitemapAlternates({ page: 'home', locale: 'en' })).toEqual([
      { hreflang: 'zh', href: `${SITE_ORIGIN}/zh/` },
      { hreflang: 'en', href: `${SITE_ORIGIN}/` },
      { hreflang: 'x-default', href: `${SITE_ORIGIN}/` },
    ]);
    expect(sitemapAlternates({ page: 'lesson', locale: 'zh', slug: 'what-is-lean' })).toEqual([
      { hreflang: 'zh', href: `${SITE_ORIGIN}/zh/learn/what-is-lean` },
      { hreflang: 'en', href: `${SITE_ORIGIN}/en/learn/what-is-lean` },
      { hreflang: 'x-default', href: `${SITE_ORIGIN}/en/learn/what-is-lean` },
    ]);
  });

  it('sitemap 与 sitemapAlternates 动态支持 3+ / 6 语种扩展及 x-default 回退', () => {
    const extended = ['zh', 'en', 'ja', 'de', 'fr', 'ko'] as const;
    const alts = sitemapAlternates(
      { page: 'lesson', locale: 'en', slug: 'what-is-lean' },
      extended,
      'en',
    );
    expect(alts).toEqual([
      ...extended.map((locale) => ({
        hreflang: locale,
        href: `${SITE_ORIGIN}/${locale}/learn/what-is-lean`,
      })),
      { hreflang: 'x-default', href: `${SITE_ORIGIN}/en/learn/what-is-lean` },
    ]);

    const homeAlts = sitemapAlternates({ page: 'home', locale: 'en' }, extended, 'en');
    expect(homeAlts.find((item) => item.hreflang === 'en')?.href).toBe(`${SITE_ORIGIN}/`);
    expect(homeAlts.find((item) => item.hreflang === 'ja')?.href).toBe(`${SITE_ORIGIN}/ja/`);
    expect(homeAlts.find((item) => item.hreflang === 'x-default')?.href).toBe(`${SITE_ORIGIN}/`);

    const xml = buildSitemapXml([{ loc: `${SITE_ORIGIN}/ja/learn/what-is-lean` }], {
      locales: extended,
      defaultLocale: 'en',
    });
    for (const locale of extended) {
      expect(xml).toContain(
        `rel="alternate" hreflang="${locale}" href="${SITE_ORIGIN}/${locale}/learn/what-is-lean"`,
      );
    }
    expect(xml).toContain(
      `rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/en/learn/what-is-lean"`,
    );
  });

  it('缺少或非法 lastmod 时不写该标签，归一化非首页尾斜杠 alternate，并转义特殊字符', () => {
    const xml = buildSitemapXml([
      { loc: `${SITE_ORIGIN}/zh/` },
      { loc: `${SITE_ORIGIN}/en/playground/` },
      { loc: `${SITE_ORIGIN}/zh/?a=1&b=2`, lastmod: 'not-a-date' },
    ]);
    expect(xml.match(/<lastmod>/g)).toBeNull();
    expect(xml).toContain(
      `<xhtml:link rel="alternate" hreflang="zh" href="${SITE_ORIGIN}/zh/playground" />`,
    );
    expect(xml).toContain(
      `<xhtml:link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/en/playground" />`,
    );
    expect(xml).toContain(
      `<xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/en/playground" />`,
    );
    expect(xml).toContain('a=1&amp;b=2');
    expect(escapeXml(`<&>"'`)).toBe('&lt;&amp;&gt;&quot;&apos;');
  });

  it('robots.txt 允许公开页面抓取、排除内部路径并声明 sitemap', () => {
    const robots = buildRobotsTxt();
    expect(robots).toContain('User-agent: *');
    expect(robots).toContain('Allow: /');
    for (const path of NOT_INDEXED_PATHS) expect(robots).toContain(`Disallow: ${path}`);
    expect(robots).toContain('Disallow: /sw.js');
    expect(robots).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`);
    expect(robots.endsWith('\n')).toBe(true);
  });

  it('lastmod 来源指向对应语言与页面源文件（内容页与全局 core 解耦）', () => {
    expect(routeSourceFiles({ page: 'lesson', locale: 'zh', slug: 'first-proof' })).toEqual([
      'src/views/lesson.ts',
      'src/i18n/lessons/zh.ts',
      'src/i18n/lessons-content/zh',
    ]);
    expect(routeSourceFiles({ page: 'playground', locale: 'en' })).toEqual([
      'src/i18n/core/en.ts',
      'src/views/playground.ts',
    ]);
    expect(routeSourceFiles({ page: 'challenge', locale: 'zh', slug: 'add-comm' })).toEqual([
      'src/views/challenge.ts',
      'src/i18n/challenges/zh.ts',
      'src/i18n/challenges-content/zh.ts',
      'src/challenges/challenges.ts',
    ]);
    expect(routeSourceFiles({ page: 'game', locale: 'en' })).toEqual([
      'src/views/nng.ts',
      'src/i18n/nng/en.ts',
      'src/i18n/games-content/en',
      'src/games/game-registry.ts',
      'src/games/nng-levels.ts',
    ]);
    expect(routeSourceFiles({ page: 'notFound', locale: 'zh' })).toEqual(['src/i18n/core/zh.ts']);
  });

  it('所有路由返回的源文件路径都真实存在', () => {
    for (const route of allStaticRoutes(['zh', 'en'])) {
      const files = routeSourceFiles(route);
      expect(files.length, `${route.locale}:${route.page}`).toBeGreaterThan(0);
      for (const file of files) {
        expect(existsSync(resolve(process.cwd(), file)), `${route.page}: ${file}`).toBe(true);
      }
    }
  });

  it('llms.txt 保持精简核心导航索引（< 6 KB）并指向 llms-full.txt', () => {
    const llms = buildLlmsTxt();
    expect(llms.startsWith('# Lean Init IDE\n')).toBe(true);
    expect(llms).toContain('\n> ');
    expect(Buffer.byteLength(llms, 'utf8')).toBeLessThan(6144);
    const links = Array.from(llms.matchAll(/^- \[[^\]]+\]\((https:\/\/[^)]+)\): /gm), (m) => m[1]!);
    expect(links).toContain(`${SITE_ORIGIN}/`);
    expect(links).toContain(`${SITE_ORIGIN}/zh/`);
    expect(links).not.toContain(`${SITE_ORIGIN}/en/`);
    expect(links).toContain(`${SITE_ORIGIN}/en/playground`);
    expect(links).toContain(`${SITE_ORIGIN}/en/game`);
    expect(links.some((link) => /\/(?:en|zh)\/game\/.+/.test(link))).toBe(false);
    expect(llms).toContain('## Key Technical Facts');
    expect(llms.match(/\/llms-full\.txt\)/g)).toHaveLength(1);
    expect(Buffer.byteLength(llms, 'utf8')).toBeLessThan(6000);
    expect(llms.endsWith('\n')).toBe(true);
    // 4 项 GEO 关键事实：share link、游戏世界总数、匿名遥测边界与性能基线出处。
    expect(llms).toContain('#codez=');
    expect(llms).toContain('URL hash');
    expect(llms).toContain('never sent in HTTP requests');
    expect(llms).toContain('3 interactive proof games totaling 16 worlds');
    expect(llms).toContain('Natural Number Game');
    expect(llms).toContain('Set Theory Game');
    expect(llms).toContain('Natural Deduction Game');
    expect(llms).toContain('anonymous telemetry never uploads source code');
    expect(llms).toContain('Do Not Track');
    expect(llms).toContain('config/perf-baseline.json');
    expect(llms).toContain('GitHub Actions ubuntu-latest');
    expect(llms).toContain('Chrome');
  });

  it('llms-full.txt 自包含、无自引用、清洗游戏按钮提示并含完整双语索引', () => {
    const full = buildLlmsFullTxt();
    expect(full.startsWith('# Lean Init IDE')).toBe(true);
    expect(full).not.toContain('/llms-full.txt');
    expect(full).not.toContain('Click on "Start"');
    expect(full).not.toContain('请点击下面的“开始”按钮');
    expect(full).toContain('## Architecture & Comparison vs Server-Hosted Playgrounds');
    expect(full).toMatch(/baseline measured \d{4}-\d{2}-\d{2}/);
    expect(full).toContain('## FAQ (English)');
    expect(full).toContain('## FAQ (中文)');
    expect(full).toContain(`${SITE_ORIGIN}/en/playground`);
    expect(full).toContain(`${SITE_ORIGIN}/zh/learn/what-is-lean`);
    expect(full).toContain(`${SITE_ORIGIN}/zh/challenges/${CHALLENGES[0]!.slug}`);
    expect(full).toContain(`${SITE_ORIGIN}/en/game#game-nng`);
    expect(full).toContain(`${SITE_ORIGIN}/en/game#game-set-theory`);
    expect(full).toContain(`${SITE_ORIGIN}/en/game#game-logic`);
    expect(full.endsWith('\n')).toBe(true);
  });

  it('ai-catalog.json 输出合法的 ARD 清单 JSON', () => {
    const raw = buildAiCatalogJson();
    const parsed = JSON.parse(raw) as {
      specVersion: string;
      host: { displayName: string; identifier: string; documentationUrl: string };
      entries: unknown[];
    };
    expect(parsed.specVersion).toBe('1.0');
    expect(parsed.host.identifier).toBe('did:web:criticalthinking.de5.net');
    expect(parsed.host.documentationUrl).toBe(`${SITE_ORIGIN}/llms.txt`);
    expect(parsed.entries).toEqual([]);
  });
});
