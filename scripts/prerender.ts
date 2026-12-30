#!/usr/bin/env node
/**
 * 构建期静态预渲染（SSG）：
 * 为所有已知公开路由生成完整首屏 HTML，消除空白 #app 与串行模块瀑布造成的 LCP 延迟。
 */
import { build } from 'esbuild';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

interface PrerenderRoute {
  page: string;
  locale: string;
  [key: string]: unknown;
}

interface ViteManifestEntry {
  file?: string;
  imports?: string[];
}

type ViteManifest = Record<string, ViteManifestEntry>;

interface PrerenderSsrModule {
  LOCALES: readonly string[];
  loadLocale: (locale: string) => Promise<unknown>;
  loadLessons: (locale: string) => Promise<unknown>;
  allStaticRoutes: (locales: string[]) => PrerenderRoute[];
  injectPrerenderedHtml: (
    templateHtml: string,
    route: PrerenderRoute,
    preloads: string[],
  ) => string;
  inlineStylesheet: (templateHtml: string, cssHref: string, cssText: string) => string;
  outputRelPath: (route: PrerenderRoute) => string;
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const templatePath = resolve(dist, 'index.html');
const manifestPath = resolve(dist, '.vite', 'manifest.json');

const preloadsFor = (manifest: ViteManifest | null, route: PrerenderRoute): string[] => {
  const keys = [`src/i18n/core/${route.locale}.ts`];
  if (route.page === 'home') {
    keys.push(`src/i18n/lessons/${route.locale}.ts`);
  } else if (route.page === 'lesson') {
    keys.push(
      'src/views/lesson.ts',
      `src/i18n/lessons/${route.locale}.ts`,
      `src/i18n/lessons-${route.locale}.ts`,
    );
  } else if (route.page === 'playground') {
    keys.push('src/views/playground.ts');
  } else if (route.page === 'reference') {
    keys.push('src/views/reference.ts');
  } else if (route.page === 'challenges' || route.page === 'challenge') {
    keys.push(
      'src/views/challenge.ts',
      `src/i18n/challenges/${route.locale}.ts`,
      `src/i18n/challenges-content/${route.locale}.ts`,
    );
  } else if (route.page === 'game' || route.page === 'gameLevel') {
    keys.push(
      'src/views/nng.ts',
      `src/i18n/nng/${route.locale}.ts`,
      `src/i18n/games-content/${route.locale}.ts`,
    );
  }

  const files = new Set<string>();
  for (const key of keys) {
    const entry = manifest?.[key];
    if (entry?.file) files.add(`/${entry.file}`);
    for (const imp of entry?.imports ?? []) {
      const imported = manifest?.[imp];
      if (imported?.file) files.add(`/${imported.file}`);
    }
  }
  return [...files];
};

const tempDir = await mkdtemp(join(tmpdir(), 'lean-ssg-'));
try {
  const ssrBundle = join(tempDir, 'prerender.mjs');
  await build({
    stdin: {
      contents: `
        export { loadLessons, loadLocale, LOCALES } from './src/i18n/index.ts';
        export { allStaticRoutes, injectPrerenderedHtml, inlineStylesheet, outputRelPath } from './src/site/prerender.ts';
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

  const ssr = (await import(pathToFileURL(ssrBundle).href)) as PrerenderSsrModule;
  const locales = [...ssr.LOCALES];
  await Promise.all([
    ...locales.map((locale) => ssr.loadLocale(locale)),
    ...locales.map((locale) => ssr.loadLessons(locale)),
  ]);

  let templateHtml = await readFile(templatePath, 'utf8');
  const stylesheetMatch =
    /<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["'](\/assets\/[^"']+\.css)["'][^>]*>/i.exec(
      templateHtml,
    );
  if (stylesheetMatch?.[1]) {
    const cssHref = stylesheetMatch[1];
    const cssText = await readFile(resolve(dist, cssHref.slice(1)), 'utf8');
    templateHtml = ssr.inlineStylesheet(templateHtml, cssHref, cssText);
    await writeFile(templatePath, templateHtml, 'utf8');
  }

  let manifest: ViteManifest | null = null;
  try {
    manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as ViteManifest;
  } catch {
    manifest = null;
  }

  const routes = ssr.allStaticRoutes(locales);
  for (const route of routes) {
    const rel = ssr.outputRelPath(route);
    const outPath = resolve(dist, rel);
    await mkdir(dirname(outPath), { recursive: true });
    const html = ssr.injectPrerenderedHtml(templateHtml, route, preloadsFor(manifest, route));
    await writeFile(outPath, html, 'utf8');
  }

  // 英文首页的 outputRelPath 就是 index.html，循环里已经写入根入口；
  // 不再额外用中文首页覆盖，避免 / 的 canonical 与 hreflang 漂移。

  // 生成 Cloudflare Pages 原生 404.html（返回真实 HTTP 404，消除 Soft-404）。
  const notFoundRoute: PrerenderRoute = { page: 'notFound', locale: 'en' };
  const notFoundHtml = ssr.injectPrerenderedHtml(
    templateHtml,
    notFoundRoute,
    preloadsFor(manifest, notFoundRoute),
  );
  await writeFile(resolve(dist, ssr.outputRelPath(notFoundRoute)), notFoundHtml, 'utf8');

  await rm(resolve(dist, '.vite'), { recursive: true, force: true });
  console.log(`SSG 预渲染完成：生成 ${routes.length} 个静态页面 + 404.html`);
} finally {
  await rm(tempDir, { recursive: true, force: true });
}
