#!/usr/bin/env node
/**
 * 校验 dist/ 的构建产物是否具备上线条件。
 *
 * 这些约束一旦破了，表现形式都是「线上打不开」或者「wasm 加载链路断掉」，
 * 而在本地 dev 里完全看不出来，所以必须在构建后立刻检查。
 */
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { dirname, extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync } from 'node:zlib';
import { hasValidSitemapUrlsetDeclaration } from './lib/sitemap-xml.ts';

interface JsdomConstructor {
  new (html: string): { window: { document: Document } };
}

const jsdomModule = 'jsdom';
const { JSDOM } = (await import(jsdomModule)) as { JSDOM: JsdomConstructor };

interface WalkFile {
  path: string;
  size: number;
}

interface RoutesConfig {
  include?: string[];
  exclude?: string[];
}

interface RuntimeManifest {
  assets: Array<{ name: string; bytes: number }>;
}

interface AiCatalog {
  specVersion?: unknown;
  entries?: unknown;
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');

const errors: string[] = [];
const fail = (message: string): void => {
  errors.push(message);
};

const exists = async (path: string): Promise<boolean> => {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
};

const walk = async (dir: string): Promise<WalkFile[]> => {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: WalkFile[] = [];
  for (const entry of entries) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(full)));
    } else {
      const info = await stat(full);
      files.push({ path: full, size: info.size });
    }
  }
  return files;
};

if (!(await exists(dist))) {
  console.error('dist/ 不存在，请先运行 pnpm run build:web');
  process.exit(1);
}

// 1. 应用入口与预渲染静态页
const BASIC_HTML_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
};
const decodeBasicEntities = (value: string): string =>
  value.replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => BASIC_HTML_ENTITIES[entity] ?? entity);

const checkSeoLengths = (rel: string, html: string): void => {
  const title = decodeBasicEntities(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '');
  const description = decodeBasicEntities(
    /<meta\s+name="description"\s+content="([^"]*)"\s*\/>/.exec(html)?.[1] ?? '',
  );
  const zhPage = rel.startsWith('zh/');
  if (!/<link rel="canonical" href="https:\/\/criticalthinking\.de5\.net\//.test(html)) {
    fail(`dist/${rel} 缺少 canonical`);
  }
  if (!html.includes('hreflang="x-default"')) fail(`dist/${rel} 缺少 x-default hreflang`);
  if ((html.match(/<h1\b/g) ?? []).length !== 1) {
    fail(`dist/${rel} 的 <h1> 数量不是恰好 1 个`);
  }
  if (title.includes('`') || description.includes('`')) {
    fail(`dist/${rel} 的标题或描述泄漏了 Markdown 反引号`);
  }
  if (title.length === 0 || title.length > 60) {
    fail(`dist/${rel} 的标题总字符数 ${title.length} 不在 1–60`);
  }
  if (zhPage) {
    if (description.length < 28 || description.length > 155) {
      fail(`dist/${rel} 的中文描述总字符数 ${description.length} 不在 28–155`);
    }
  } else {
    if (description.length < 50 || description.length > 155) {
      fail(`dist/${rel} 的英文描述总字符数 ${description.length} 不在 50–155`);
    }
    if (!/[.!?]$/.test(description)) {
      fail(`dist/${rel} 的英文描述疑似半句截断，缺少句末标点：${description.slice(-30)}`);
    }
  }
};

const indexPath = resolve(dist, 'index.html');
let indexHtml = '';
if (!(await exists(indexPath))) {
  fail('缺少 dist/index.html');
} else {
  indexHtml = await readFile(indexPath, 'utf8');
  if (!indexHtml.includes('<div id="app">')) fail('index.html 缺少 #app 挂载点');
  if (!/<script[^>]+src="\/assets\//.test(indexHtml)) fail('index.html 没有引用打包后的入口脚本');
  if (/<link\b[^>]*rel=["']stylesheet["']/i.test(indexHtml)) {
    fail('index.html 仍存在阻塞首屏的外部 stylesheet 链接，未内联 CSS');
  }
  if (!/<style>[\s\S]+<\/style>/.test(indexHtml)) {
    fail('index.html 缺少内联 <style> 样式');
  }
  // 根路径由 `_redirects` 回落到 index.html，必须和预渲染页一样带有可抓取的标题。
  if (!indexHtml.includes('<meta name="lean-ssg"')) fail('index.html 缺少 lean-ssg 标记');
  if (!/<h1[^>]*>[^<]+<\/h1>/.test(indexHtml)) fail('index.html 没有预渲染主标题 <h1>');
  // 英文首页是唯一主入口：canonical 与 x-default 都指向 `/`。
  if (!indexHtml.includes('<link rel="canonical" href="https://criticalthinking.de5.net/" />')) {
    fail('dist/index.html 的 canonical 不是 https://criticalthinking.de5.net/');
  }
  if (
    !indexHtml.includes(
      '<link rel="alternate" hreflang="x-default" href="https://criticalthinking.de5.net/" />',
    )
  ) {
    fail('dist/index.html 的 x-default 不是 https://criticalthinking.de5.net/');
  }
  checkSeoLengths('index.html', indexHtml);
}
if (await exists(resolve(dist, 'en/index.html'))) {
  fail('dist/en/index.html 不应存在：英文首页规范入口是根路径 /');
}
for (const rel of [
  'zh/index.html',
  'zh/playground.html',
  'en/playground.html',
  'zh/learn/what-is-lean.html',
  'en/learn/what-is-lean.html',
]) {
  const file = resolve(dist, rel);
  if (!(await exists(file))) {
    fail(`缺少预渲染页面 dist/${rel}`);
    continue;
  }
  const html = await readFile(file, 'utf8');
  if (!html.includes('<div id="app">')) fail(`dist/${rel} 缺少 #app 挂载点`);
  if (!html.includes('<meta name="lean-ssg"')) fail(`dist/${rel} 缺少 lean-ssg 标记`);
  if (!/<h1[^>]*>[^<]+<\/h1>/.test(html)) fail(`dist/${rel} 没有预渲染主标题 <h1>`);
  checkSeoLengths(rel, html);
}
const notFoundPath = resolve(dist, '404.html');
if (!(await exists(notFoundPath))) {
  fail('缺少 dist/404.html，未知路径无法返回真实 HTTP 404');
} else {
  const notFoundHtml = await readFile(notFoundPath, 'utf8');
  if (!notFoundHtml.includes('<meta name="robots" content="noindex, nofollow" />')) {
    fail('dist/404.html 缺少 noindex, nofollow 标记');
  }
  if (!notFoundHtml.includes('<div id="app">')) {
    fail('dist/404.html 缺少 #app 挂载点');
  }
}
for (const rel of ['zh/learn/what-is-lean.html', 'en/learn/what-is-lean.html']) {
  const file = resolve(dist, rel);
  if (await exists(file)) {
    const html = await readFile(file, 'utf8');
    if (
      !html.includes('"@type":"LearningResource"') ||
      !html.includes('"@type":"BreadcrumbList"')
    ) {
      fail(`dist/${rel} 缺少 LearningResource 或 BreadcrumbList JSON-LD`);
    }
  }
}
for (const homeRel of ['index.html', 'zh/index.html'] as const) {
  const homePath = resolve(dist, homeRel);
  if (await exists(homePath)) {
    const html = await readFile(homePath, 'utf8');
    if (!html.includes('"@type":"WebSite"') || !html.includes('"@type":"FAQPage"')) {
      fail(`dist/${homeRel} 缺少 WebSite 或 FAQPage JSON-LD`);
    }
  }
}
for (const [rel, expectedType] of [
  ['en/playground.html', 'SoftwareApplication'],
  ['zh/playground.html', 'SoftwareApplication'],
  ['en/reference.html', 'TechArticle'],
  ['zh/reference.html', 'TechArticle'],
  ['en/game.html', 'LearningResource'],
  ['zh/game.html', 'LearningResource'],
  ['en/challenges.html', 'CollectionPage'],
  ['zh/challenges.html', 'CollectionPage'],
] as const) {
  const file = resolve(dist, rel);
  if (await exists(file)) {
    const html = await readFile(file, 'utf8');
    if (!html.includes(`"@type":"${expectedType}"`) || !html.includes('"@type":"BreadcrumbList"')) {
      fail(`dist/${rel} 缺少 ${expectedType} 或 BreadcrumbList JSON-LD`);
    }
  }
}
if (await exists(resolve(dist, '.vite'))) {
  fail('dist/.vite 清单目录未在构建后清理');
}

// 2. Service Worker
const swPath = resolve(dist, 'sw.js');
if (!(await exists(swPath))) {
  fail('缺少 dist/sw.js');
} else {
  const sw = await readFile(swPath, 'utf8');
  const size = (await stat(swPath)).size;
  if (size < 1024) fail(`sw.js 只有 ${size} 字节，疑似构建失败`);
  if (!sw.includes('addEventListener')) fail('sw.js 里没有事件监听，疑似被清空');
}

// 3. Functions 路由范围：只允许精确路径，静态资源不能进 Functions
const routesPath = resolve(dist, '_routes.json');
if (!(await exists(routesPath))) {
  fail('缺少 dist/_routes.json，Pages Functions 会被全站拦截');
} else {
  const routes = JSON.parse(await readFile(routesPath, 'utf8')) as RoutesConfig;
  const include = JSON.stringify(routes.include ?? []);
  // /api/telemetry 是运行指标接收端；扩成通配符会让静态资源也进 Functions，首屏变慢。
  const expected = JSON.stringify(['/cdn/*', '/api/telemetry']);
  if (include !== expected) {
    fail(`_routes.json 的 include 必须恰好是 ${expected}，实际为 ${include}`);
  }
  if ((routes.exclude ?? []).length > 0) {
    fail('_routes.json 的 exclude 应为空，避免与 include 语义冲突');
  }
}

// 4. 跨源隔离头：wasm 线程模型依赖这两个头
const headersPath = resolve(dist, '_headers');
if (!(await exists(headersPath))) {
  fail('缺少 dist/_headers，COOP/COEP 不会生效');
} else {
  const headers = await readFile(headersPath, 'utf8');
  for (const requirement of [
    'Cross-Origin-Opener-Policy: same-origin',
    'Cross-Origin-Embedder-Policy: require-corp',
    "connect-src 'self' data:",
    // SEO 与智能体文件类型必须显式声明，避免边缘按默认类型返回。
    'Content-Type: application/xml; charset=utf-8',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Type: application/json; charset=utf-8',
    'Strict-Transport-Security: max-age=31536000; includeSubDomains',
  ]) {
    if (!headers.includes(requirement)) fail(`_headers 缺少 "${requirement}"`);
  }

  const scriptSrcMatch = /script-src\s+([^;\r\n]+)/.exec(headers);
  const scriptSrc = scriptSrcMatch?.[1] ?? '';
  if (scriptSrc.includes("'unsafe-inline'")) {
    fail("_headers 的 script-src 不应保留 'unsafe-inline'");
  }
  const EXECUTABLE_SCRIPT_TYPES = new Set([
    '',
    'module',
    'text/javascript',
    'application/javascript',
  ]);
  const indexDoc = new JSDOM(indexHtml).window.document;
  for (const script of indexDoc.querySelectorAll('script')) {
    if (script.hasAttribute('src')) continue;
    const type = (script.getAttribute('type') ?? '').trim().toLowerCase();
    if (!EXECUTABLE_SCRIPT_TYPES.has(type)) continue;
    const hash = `'sha256-${createHash('sha256')
      .update(script.textContent ?? '', 'utf8')
      .digest('base64')}'`;
    if (!scriptSrc.includes(hash)) {
      fail(`_headers 的 script-src 缺少内联脚本哈希 ${hash}`);
    }
  }
}

// 4b. zstd 解码器：资产是 zstd，worker 启动时必须能加载同源解码器
const zstdPath = resolve(dist, 'vendor/zstddec.mjs');
if (!(await exists(zstdPath))) {
  fail('缺少 dist/vendor/zstddec.mjs，zstd 资产无法解码');
} else if (!(await readFile(zstdPath, 'utf8')).includes('ZSTDDecoder')) {
  fail('dist/vendor/zstddec.mjs 不是有效的 zstd 解码器');
}

// 5. 静态资源与体积预算
const assetsDir = resolve(dist, 'assets');
if (!(await exists(assetsDir))) {
  fail('缺少 dist/assets/');
} else {
  const files = await walk(assetsDir);
  const jsFiles = files.filter((file) => extname(file.path) === '.js');
  const cssFiles = files.filter((file) => extname(file.path) === '.css');

  if (jsFiles.length === 0) fail('dist/assets 里没有 JS 产物');
  if (cssFiles.length === 0) fail('dist/assets 里没有 CSS 产物');

  const jsBytes = jsFiles.reduce((sum, file) => sum + file.size, 0);
  const budget = 6 * 1024 * 1024;
  if (jsBytes > budget) {
    fail(`JS 产物 ${(jsBytes / 1024 / 1024).toFixed(2)} MiB 超过预算 ${budget / 1024 / 1024} MiB`);
  }

  const maps = files.filter((file) => file.path.endsWith('.map'));
  if (maps.length > 0) fail(`dist/assets 里混入了 ${maps.length} 个 sourcemap`);

  const jsTexts = await Promise.all(jsFiles.map((file) => readFile(file.path, 'utf8')));
  if (!jsTexts.some((text) => text.includes('zstddec.mjs'))) {
    fail('worker 产物没有引用 zstddec.mjs，zstd 资产会在启动时失败');
  }

  // 首屏 JS 预算：index.html 直接加载的入口脚本与 modulepreload 预加载脚本（Brotli 传输体积）。
  const initialJsPaths = new Set<string>();
  const assetDoc = new JSDOM(indexHtml).window.document;
  for (const script of assetDoc.querySelectorAll('script[src]')) {
    const src = script.getAttribute('src') ?? '';
    if (src.startsWith('/assets/') && src.endsWith('.js')) initialJsPaths.add(src);
  }
  for (const link of assetDoc.querySelectorAll('link[rel="modulepreload"][href]')) {
    const href = link.getAttribute('href') ?? '';
    if (href.startsWith('/assets/') && href.endsWith('.js')) initialJsPaths.add(href);
  }
  if (initialJsPaths.size === 0) {
    fail('dist/index.html 未引用首屏入口 JS 脚本，无法校验首屏体积预算');
  } else {
    let initialJsBrotliBytes = 0;
    for (const rel of initialJsPaths) {
      const file = resolve(dist, rel.slice(1));
      if (!(await exists(file))) {
        fail(`dist/index.html 引用的首屏脚本不存在：${rel}`);
        continue;
      }
      initialJsBrotliBytes += brotliCompressSync(await readFile(file)).length;
    }
    const initialBudget = 64 * 1024;
    if (initialJsBrotliBytes > initialBudget) {
      fail(
        `首屏 JS 的 Brotli 体积 ${(initialJsBrotliBytes / 1024).toFixed(1)} KiB 超过预算 ${initialBudget / 1024} KiB`,
      );
    }
    console.log(
      `首屏 JS：${initialJsPaths.size} 个脚本 / ${(initialJsBrotliBytes / 1024).toFixed(1)} KiB br（预算 ${initialBudget / 1024} KiB）`,
    );
  }

  console.log(
    `静态资源：${jsFiles.length} 个 JS / ${(jsBytes / 1024 / 1024).toFixed(2)} MiB，${cssFiles.length} 个 CSS`,
  );
}

// 6. 同源兜底副本：存在时必须与 zstd 清单的字节数一致（防止旧 gzip 资产混入）
const wasmDir = resolve(dist, 'wasm-lean4');
if (!(await exists(wasmDir))) {
  console.log('提示：dist/wasm-lean4 不存在（CI 构建跳过资产下载，属预期）');
} else {
  const manifest = JSON.parse(
    await readFile(resolve(root, 'config/lean4-runtime.json'), 'utf8'),
  ) as RuntimeManifest;
  for (const asset of manifest.assets) {
    const file = resolve(wasmDir, asset.name);
    if (!(await exists(file))) {
      fail(`dist/wasm-lean4 缺少 ${asset.name}`);
      continue;
    }
    const size = (await stat(file)).size;
    if (size !== asset.bytes) {
      fail(`dist/wasm-lean4/${asset.name} 为 ${size} 字节，清单要求 ${asset.bytes}`);
    }
  }
}

// 7. SEO 产物：必须真实存在，课程 URL 数量与构建出的课程页一一对应
const sitemapPath = resolve(dist, 'sitemap.xml');
const robotsPath = resolve(dist, 'robots.txt');

if (!(await exists(sitemapPath))) {
  fail('缺少 dist/sitemap.xml，构建时 generate-seo.ts 未执行');
}
if (!(await exists(robotsPath))) {
  fail('缺少 dist/robots.txt，构建时 generate-seo.ts 未执行');
}

if (await exists(sitemapPath)) {
  const xml = await readFile(sitemapPath, 'utf8');
  if (!hasValidSitemapUrlsetDeclaration(xml)) {
    fail('sitemap.xml 缺少合法的 urlset 声明');
  }

  const locs = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), (match) => match[1] ?? '');
  const locSet = new Set(locs);
  if (locs.length === 0) fail('sitemap.xml 没有任何 <loc>');
  if (locSet.size !== locs.length) fail('sitemap.xml 存在重复 URL');
  for (const loc of locs) {
    try {
      if (new URL(loc).origin !== 'https://criticalthinking.de5.net') {
        fail(`sitemap.xml 含非本站 URL：${loc}`);
      }
    } catch {
      fail(`sitemap.xml 含非法 URL：${loc}`);
    }
  }
  if (!locSet.has('https://criticalthinking.de5.net/')) {
    fail('sitemap.xml 缺少英文首页规范 URL https://criticalthinking.de5.net/');
  }
  if (locSet.has('https://criticalthinking.de5.net/en/')) {
    fail('sitemap.xml 不应包含重复的英文首页 https://criticalthinking.de5.net/en/');
  }
  for (const match of xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) {
    const value = match[1] ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(`sitemap.xml 的 lastmod 非法：${value}`);
  }

  for (const locale of ['zh', 'en']) {
    const learnDir = resolve(dist, locale, 'learn');
    if (!(await exists(learnDir))) {
      fail(`缺少 dist/${locale}/learn/，无法核对 sitemap 课程数量`);
      continue;
    }
    const pages = (await readdir(learnDir)).filter((name) => name.endsWith('.html'));
    const lessonLocs = locs.filter((loc) => loc.includes(`/${locale}/learn/`));
    if (lessonLocs.length !== pages.length) {
      fail(
        `sitemap.xml 的 ${locale} 课程 URL 有 ${lessonLocs.length} 条，` +
          `构建出的课程页有 ${pages.length} 个，两者不一致`,
      );
    }
    for (const page of pages) {
      const slug = page.slice(0, -'.html'.length);
      if (!locSet.has(`https://criticalthinking.de5.net/${locale}/learn/${slug}`)) {
        fail(`sitemap.xml 缺少课程 URL /${locale}/learn/${slug}`);
      }
    }
  }

  // 全站预渲染 HTML 与 sitemap.xml（排除游戏单关）闭环 + 双向 hreflang (zh / en / x-default) 对称校验
  const SITE_ORIGIN = 'https://criticalthinking.de5.net';
  const isGameLevelPath = (routePath: string): boolean => /^\/(?:zh|en)\/game\/.+/.test(routePath);
  const htmlFiles = (await walk(dist)).filter((entry) => extname(entry.path) === '.html');
  const allPrerenderedLocs = new Set<string>();
  const expectedSitemapLocs = new Set<string>();
  const hreflangByLoc = new Map<string, Map<string, string>>();
  for (const entry of htmlFiles) {
    const rel = relative(dist, entry.path).split('\\').join('/');
    if (rel === '404.html') continue;
    let routePath: string;
    if (rel === 'index.html') routePath = '/';
    else if (rel.endsWith('/index.html')) routePath = `/${rel.slice(0, -'index.html'.length)}`;
    else routePath = `/${rel.slice(0, -'.html'.length)}`;
    const expectedLoc = `${SITE_ORIGIN}${routePath}`;
    allPrerenderedLocs.add(expectedLoc);
    if (isGameLevelPath(routePath)) {
      if (locSet.has(expectedLoc)) {
        fail(`sitemap.xml 不应包含游戏单关 URL ${expectedLoc} (dist/${rel})`);
      }
    } else {
      expectedSitemapLocs.add(expectedLoc);
      if (!locSet.has(expectedLoc)) {
        fail(`sitemap.xml 缺少高价值预渲染页面 URL ${expectedLoc} (dist/${rel})`);
      }
    }
    const html = await readFile(entry.path, 'utf8');
    if (!isGameLevelPath(routePath)) {
      checkSeoLengths(rel, html);
    }
    const canonical = /<link\s+rel="canonical"\s+href="([^"]+)"/.exec(html)?.[1] ?? '';
    if (canonical !== expectedLoc) {
      fail(`dist/${rel} canonical 期望 ${expectedLoc}，实际为 "${canonical}"`);
    }
    if ((html.match(/<h1\b/g) ?? []).length !== 1) {
      fail(`dist/${rel} 的 <h1> 数量不是恰好 1 个`);
    }
    const alternates = new Map<string, string>();
    for (const match of html.matchAll(
      /<link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"/g,
    )) {
      if (match[1] !== undefined && match[2] !== undefined) {
        alternates.set(match[1], match[2]);
      }
    }
    hreflangByLoc.set(expectedLoc, alternates);
  }
  for (const [loc, alternates] of hreflangByLoc) {
    for (const lang of ['zh', 'en', 'x-default']) {
      const href = alternates.get(lang);
      if (!href) {
        fail(`${loc} 缺少 hreflang="${lang}" 声明`);
      } else if (!allPrerenderedLocs.has(href)) {
        fail(`${loc} 的 hreflang="${lang}" 指向不存在预渲染 HTML 的 URL: ${href}`);
      }
    }
    if (
      alternates.get('x-default') &&
      alternates.get('en') &&
      alternates.get('x-default') !== alternates.get('en')
    ) {
      fail(
        `${loc} 的 x-default (${alternates.get('x-default')}) 与 en (${alternates.get('en')}) 不一致`,
      );
    }
    const zhTarget = alternates.get('zh');
    const enTarget = alternates.get('en');
    if (zhTarget && enTarget) {
      const zhBack = hreflangByLoc.get(zhTarget);
      const enBack = hreflangByLoc.get(enTarget);
      if (zhBack && zhBack.get('en') !== enTarget) {
        fail(`hreflang 非对称：${loc} 指向 zh=${zhTarget}，但后者回指 en=${zhBack.get('en')}`);
      }
      if (enBack && enBack.get('zh') !== zhTarget) {
        fail(`hreflang 非对称：${loc} 指向 en=${enTarget}，但后者回指 zh=${enBack.get('zh')}`);
      }
    }
  }
  for (const loc of locSet) {
    if (!expectedSitemapLocs.has(loc)) {
      fail(`sitemap.xml 存在预期之外的 URL：${loc}`);
    }
  }
  console.log(
    `全站 SEO / hreflang 闭环校验：${allPrerenderedLocs.size} 个预渲染页面完整，sitemap.xml 收录 ${expectedSitemapLocs.size} 条高价值 URL`,
  );
}

if (await exists(robotsPath)) {
  const robots = await readFile(robotsPath, 'utf8');
  if (!robots.includes('User-agent: *')) fail('robots.txt 缺少 User-agent');
  if (!robots.includes('Sitemap: https://criticalthinking.de5.net/sitemap.xml')) {
    fail('robots.txt 未声明 sitemap 地址');
  }
}

// 7b. 智能体发现文件：llms.txt 与 /.well-known/ai-catalog.json
const llmsPath = resolve(dist, 'llms.txt');
if (!(await exists(llmsPath))) {
  fail('缺少 dist/llms.txt，构建时 generate-seo.ts 未执行');
} else {
  const llms = await readFile(llmsPath, 'utf8');
  if (!llms.startsWith('# ')) fail('llms.txt 缺少必需的 H1 标题');
  if (!/\[[^\]]+\]\(https:\/\/criticalthinking\.de5\.net\/[^)]+\)/.test(llms)) {
    fail('llms.txt 缺少站内 Markdown 链接');
  }
}

const llmsFullPath = resolve(dist, 'llms-full.txt');
if (!(await exists(llmsFullPath))) {
  fail('缺少 dist/llms-full.txt，构建时 generate-seo.ts 未执行');
} else {
  const llmsFull = await readFile(llmsFullPath, 'utf8');
  if (!llmsFull.startsWith('# ')) fail('llms-full.txt 缺少必需的 H1 标题');
  if (!llmsFull.includes('## FAQ')) fail('llms-full.txt 缺少 FAQ 区块');
}

const aiCatalogPath = resolve(dist, '.well-known', 'ai-catalog.json');
if (!(await exists(aiCatalogPath))) {
  fail('缺少 dist/.well-known/ai-catalog.json，构建时 generate-seo.ts 未执行');
} else {
  try {
    const catalog = JSON.parse(await readFile(aiCatalogPath, 'utf8')) as AiCatalog;
    if (typeof catalog.specVersion !== 'string' || !Array.isArray(catalog.entries)) {
      fail('ai-catalog.json 缺少 specVersion 或 entries 数组');
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    fail(`ai-catalog.json 不是合法 JSON：${message}`);
  }
}

// 8. Pages 的 _redirects：禁止 /* /index.html 200（消除 Soft-404），保留 SEO/智能体直出与旧首页 301
const redirectsPath = resolve(dist, '_redirects');
if (!(await exists(redirectsPath))) {
  fail('缺少 dist/_redirects');
} else {
  const redirects = await readFile(redirectsPath, 'utf8');
  if (/^\/\*\s+\/index\.html\s+200$/m.test(redirects)) {
    fail(
      '_redirects 不应保留 /* /index.html 200（会导致未知路径返回 Soft-404，应由 dist/404.html 处理）',
    );
  }
  for (const [from, to] of [
    ['/sitemap.xml', '/sitemap.xml'],
    ['/robots.txt', '/robots.txt'],
    ['/llms.txt', '/llms.txt'],
    ['/llms-full.txt', '/llms-full.txt'],
    ['/.well-known/ai-catalog.json', '/.well-known/ai-catalog.json'],
    ['/ai-catalog.json', '/.well-known/ai-catalog.json'],
    ['/.well-known/ard.json', '/.well-known/ai-catalog.json'],
  ] as const) {
    const rule = new RegExp(
      `^${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+${to.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+200$`,
      'm',
    );
    if (!rule.test(redirects)) {
      fail(`_redirects 缺少 ${from} -> ${to} 的 200 直出规则`);
    }
  }

  // 旧英文首页必须永久重定向到根路径。
  for (const from of ['/en', '/en/']) {
    const rule = new RegExp(`^${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+/\\s+301$`, 'm');
    if (!rule.test(redirects)) {
      fail(`_redirects 缺少 ${from} -> / 的 301 重定向`);
    }
  }
}

if (errors.length > 0) {
  console.error(`构建产物校验失败（${errors.length} 项）：`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log('构建产物校验通过');
