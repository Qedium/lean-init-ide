#!/usr/bin/env node
/**
 * 构建期生成 dist/sitemap.xml 与 dist/robots.txt。
 *
 * 路由从课程数据源经 allStaticRoutes 枚举，不在仓库里维护课程清单；
 * lastmod 取对应源文件的最后一次 git 提交日期；浅克隆或无完整 git 历史时省略 <lastmod>，避免伪造修改日期。
 * 输出只写 dist/，仓库工作区不会因此变脏。
 */
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

interface SeoRoute {
  page: string;
  locale: string;
  [key: string]: unknown;
}

interface SitemapEntry {
  loc: string;
  lastmod?: string;
  alternates: unknown;
}

interface SeoSsrModule {
  LOCALES: readonly string[];
  SITE_ORIGIN: string;
  loadLocale: (locale: string) => Promise<unknown>;
  loadLessons: (locale: string) => Promise<unknown>;
  sitemapRoutes: (locales: string[]) => SeoRoute[];
  canonicalRoutePath: (route: SeoRoute) => string;
  routeSourceFiles: (route: SeoRoute) => string[];
  sitemapAlternates: (route: SeoRoute, locales: string[]) => unknown;
  buildSitemapXml: (entries: SitemapEntry[], options: { locales: string[] }) => string;
  buildRobotsTxt: () => string;
  buildLlmsTxt: (origin: string, locales: string[]) => string;
  buildLlmsFullTxt: (origin: string, locales: string[]) => string;
  buildAiCatalogJson: () => string;
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');

const detectShallowRepository = (): boolean => {
  try {
    const out = execFileSync('git', ['rev-parse', '--is-shallow-repository'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return out !== 'false';
  } catch {
    return true;
  }
};

const isShallowRepo = detectShallowRepository();
if (isShallowRepo) {
  console.warn(
    '[generate-seo] 检测到浅克隆或无完整 git 历史：将省略 sitemap.xml 的 <lastmod>，避免把全部 URL 标成构建当天。',
  );
}

const gitLastModifiedCache = new Map<string, string | null>();

/** 最近一次改动这些文件的提交日期；路径不存在或没有历史时返回 null。按路径组合缓存，避免重复 fork git。 */
const gitLastModified = (paths: string[]): string | null => {
  if (isShallowRepo || paths.length === 0) return null;
  const key = paths.join('\0');
  if (gitLastModifiedCache.has(key)) return gitLastModifiedCache.get(key) ?? null;
  let result: string | null;
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', ...paths], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    result = /^\d{4}-\d{2}-\d{2}$/.test(out) ? out : null;
  } catch {
    result = null;
  }
  gitLastModifiedCache.set(key, result);
  return result;
};

const lastModifiedFor = (
  route: SeoRoute,
  routeSourceFiles: (route: SeoRoute) => string[],
): string | undefined => {
  const paths = routeSourceFiles(route);
  return gitLastModified(paths) ?? undefined;
};

const tempDir = await mkdtemp(join(tmpdir(), 'lean-seo-'));
try {
  const ssrBundle = join(tempDir, 'seo.mjs');
  await build({
    stdin: {
      contents: `
        export { loadLessons, loadLocale, LOCALES } from './src/i18n/index.ts';
        export { buildAiCatalogJson, buildLlmsFullTxt, buildLlmsTxt, buildRobotsTxt, buildSitemapXml, routeSourceFiles, sitemapAlternates, sitemapRoutes } from './src/site/seo.ts';
        export { canonicalRoutePath } from './src/site/router.ts';
        export { SITE_ORIGIN } from './src/site/meta.ts';
      `,
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: ssrBundle,
    logLevel: 'silent',
    plugins: [
      {
        // 与 prerender.ts 一样跳过 Monaco 装配层，SEO 生成不需要浏览器环境。
        name: 'stub-client-only',
        setup(pluginBuild) {
          pluginBuild.onResolve({ filter: /(?:components\/|\.\/)lean-panel$/ }, () => ({
            path: 'lean-panel-stub',
            namespace: 'stub',
          }));
          pluginBuild.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents: 'export const createLeanPanel = () => {};',
            loader: 'js',
          }));
        },
      },
    ],
  });

  const ssr = (await import(pathToFileURL(ssrBundle).href)) as SeoSsrModule;
  const locales = [...ssr.LOCALES];
  await Promise.all([
    ...locales.map((locale) => ssr.loadLocale(locale)),
    ...locales.map((locale) => ssr.loadLessons(locale)),
  ]);

  const routes = ssr.sitemapRoutes(locales);
  const entries: SitemapEntry[] = routes.map((route) => {
    const lastmod = lastModifiedFor(route, ssr.routeSourceFiles);
    return {
      loc: `${ssr.SITE_ORIGIN}${ssr.canonicalRoutePath(route)}`,
      ...(lastmod !== undefined ? { lastmod } : {}),
      alternates: ssr.sitemapAlternates(route, locales),
    };
  });

  await mkdir(dist, { recursive: true });
  const wellKnownDir = resolve(dist, '.well-known');
  await mkdir(wellKnownDir, { recursive: true });
  const sitemapPath = resolve(dist, 'sitemap.xml');
  const robotsPath = resolve(dist, 'robots.txt');
  const llmsPath = resolve(dist, 'llms.txt');
  const llmsFullPath = resolve(dist, 'llms-full.txt');
  const aiCatalogPath = resolve(wellKnownDir, 'ai-catalog.json');
  await Promise.all([
    writeFile(sitemapPath, ssr.buildSitemapXml(entries, { locales }), 'utf8'),
    writeFile(robotsPath, ssr.buildRobotsTxt(), 'utf8'),
    writeFile(llmsPath, ssr.buildLlmsTxt(ssr.SITE_ORIGIN, locales), 'utf8'),
    writeFile(llmsFullPath, ssr.buildLlmsFullTxt(ssr.SITE_ORIGIN, locales), 'utf8'),
    writeFile(aiCatalogPath, ssr.buildAiCatalogJson(), 'utf8'),
  ]);

  // 构建日志里带上数量，便于发现课程数据源与产物不一致。
  const lessons = routes.filter((route) => route.page === 'lesson').length;
  console.log(
    `SEO 生成完成：${entries.length} 条 URL（覆盖 ${locales.length} 种语种：${locales.join(', ')}，含 ${lessons} 个课程页面）`,
  );
  console.log(`  - ${sitemapPath}`);
  console.log(`  - ${robotsPath}`);
  console.log(`  - ${llmsPath}`);
  console.log(`  - ${llmsFullPath}`);
  console.log(`  - ${aiCatalogPath}`);
  if (!(await readFile(sitemapPath, 'utf8')).includes('<urlset')) {
    throw new Error('sitemap.xml 写入后校验失败');
  }
  if (!(await readFile(llmsPath, 'utf8')).startsWith('# ')) {
    throw new Error('llms.txt 写入后校验失败');
  }
  if (!(await readFile(llmsFullPath, 'utf8')).startsWith('# ')) {
    throw new Error('llms-full.txt 写入后校验失败');
  }
  JSON.parse(await readFile(aiCatalogPath, 'utf8'));
} finally {
  await rm(tempDir, { recursive: true, force: true });
}
