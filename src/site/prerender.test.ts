import { describe, expect, it } from 'vitest';
import { CHALLENGES } from '../challenges/challenges';
import { ALL_GAME_LEVELS } from '../games/game-registry';
import { LESSON_CATALOG, lessonsFor, messagesFor } from '../i18n';
import {
  allStaticRoutes,
  buildAlternateHeadTags,
  injectPrerenderedHtml,
  inlineStylesheet,
  outputRelPath,
  pageDescription,
  pageTitle,
  renderNotFound,
  renderStaticApp,
  serializeJsonLd,
} from './prerender';

const BASE_TEMPLATE = `<!doctype html>
<html lang="zh-CN" data-theme="dark">
  <head>
    <meta charset="UTF-8" />
    <title>Lean Init IDE</title>
    <meta name="description" content="placeholder" />
    <meta property="og:title" content="placeholder" />
    <meta property="og:description" content="placeholder" />
    <meta property="og:image:alt" content="placeholder" />
    <meta name="twitter:title" content="placeholder" />
    <meta name="twitter:description" content="placeholder" />
    <meta name="twitter:image:alt" content="placeholder" />
  </head>
  <body data-page="content">
    <div id="app"></div>
    <script type="module" crossorigin src="/assets/index-test.js"></script>
  </body>
</html>`;

describe('SSG 预渲染', () => {
  it('覆盖中英文全部公开静态路由并映射正确的输出路径', () => {
    const routes = allStaticRoutes(['zh', 'en']);
    const expectedLessons = LESSON_CATALOG.length;
    expect(routes.length).toBe(
      2 * (6 + expectedLessons + CHALLENGES.length + ALL_GAME_LEVELS.length),
    );
    expect(ALL_GAME_LEVELS).toHaveLength(121);
    expect(outputRelPath({ page: 'home', locale: 'en' })).toBe('index.html');
    expect(outputRelPath({ page: 'home', locale: 'zh' })).toBe('zh/index.html');
    expect(outputRelPath({ page: 'game', locale: 'zh' })).toBe('zh/game.html');
    expect(outputRelPath({ page: 'gameLevel', locale: 'en', slug: 'power-10' })).toBe(
      'en/game/power-10.html',
    );
    expect(outputRelPath({ page: 'gameLevel', locale: 'zh', slug: 'stg-union-comm' })).toBe(
      'zh/game/stg-union-comm.html',
    );
    expect(outputRelPath({ page: 'gameLevel', locale: 'en', slug: 'logic-forall-imp' })).toBe(
      'en/game/logic-forall-imp.html',
    );
    expect(outputRelPath({ page: 'playground', locale: 'en' })).toBe('en/playground.html');
    expect(outputRelPath({ page: 'lesson', locale: 'zh', slug: 'what-is-lean' })).toBe(
      'zh/learn/what-is-lean.html',
    );
    expect(outputRelPath({ page: 'reference', locale: 'en' })).toBe('en/reference.html');
    expect(outputRelPath({ page: 'privacy', locale: 'zh' })).toBe('zh/privacy.html');
    expect(outputRelPath({ page: 'challenges', locale: 'zh' })).toBe('zh/challenges.html');
    expect(outputRelPath({ page: 'challenge', locale: 'en', slug: 'even-plus-even' })).toBe(
      'en/challenges/even-plus-even.html',
    );
    expect(outputRelPath({ page: 'notFound', locale: 'zh' })).toBe('404.html');
  });

  it('注入 SSG DOM、SEO 元信息与 modulepreload，并保留 #app 原样供构建校验', () => {
    const html = injectPrerenderedHtml(
      BASE_TEMPLATE,
      { page: 'lesson', locale: 'en', slug: 'what-is-lean' },
      ['/assets/en-123.js', '/assets/lesson-456.js'],
    );
    expect(html).toContain('<html lang="en"');
    expect(html).toContain('<meta name="lean-ssg" content="/en/learn/what-is-lean" />');
    expect(html).toContain('<link rel="modulepreload" crossorigin href="/assets/en-123.js" />');
    expect(html).toContain('<link rel="modulepreload" crossorigin href="/assets/lesson-456.js" />');
    expect(html).toContain(
      '<link rel="canonical" href="https://criticalthinking.de5.net/en/learn/what-is-lean" />',
    );
    expect(html).toContain(
      '<link rel="alternate" hreflang="zh" href="https://criticalthinking.de5.net/zh/learn/what-is-lean" />',
    );
    expect(html).toMatch(/<div id="app">\s*<header/);
    expect(html).toContain(`>${lessonsFor('en')[0]!.title}</h1>`);
  });

  it('首页预渲染恰好包含一个 H1，且英文首页 canonical 与 hreflang 指向根路径', () => {
    const zhHtml = injectPrerenderedHtml(BASE_TEMPLATE, { page: 'home', locale: 'zh' });
    expect(zhHtml.match(/<h1/g)).toHaveLength(1);
    expect(zhHtml).toContain(`>${messagesFor('zh').home.title}</h1>`);

    const enHtml = injectPrerenderedHtml(BASE_TEMPLATE, { page: 'home', locale: 'en' });
    expect(enHtml).toContain('<link rel="canonical" href="https://criticalthinking.de5.net/" />');
    expect(enHtml).toContain(
      '<link rel="alternate" hreflang="en" href="https://criticalthinking.de5.net/" />',
    );
    expect(enHtml).toContain(
      '<link rel="alternate" hreflang="x-default" href="https://criticalthinking.de5.net/" />',
    );
    expect(enHtml).toContain(
      '<link rel="alternate" hreflang="zh" href="https://criticalthinking.de5.net/zh/" />',
    );
    expect(enHtml).toContain('<script type="application/ld+json">');
    expect(enHtml).toContain('"@type":"SoftwareApplication"');
    expect(enHtml).toContain('"inLanguage":"en"');
    expect(enHtml).toContain('"featureList":["Browser-native Lean 4.36.0 IDE"');

    const zhScript = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(zhHtml)?.[1];
    const zhParsed = JSON.parse(zhScript!) as {
      '@graph': Array<{
        '@type': string;
        name?: string;
        alternateName?: string[];
        inLanguage?: string;
        description?: string;
        featureList?: string[];
        mainEntity?: Array<{ name: string }>;
      }>;
    };
    const zhApp = zhParsed['@graph'].find((node) => node['@type'] === 'SoftwareApplication')!;
    const zhSite = zhParsed['@graph'].find((node) => node['@type'] === 'WebSite')!;
    const zhFaq = zhParsed['@graph'].find((node) => node['@type'] === 'FAQPage')!;
    expect(zhSite.name).toBe('Lean Init IDE');
    expect(zhSite.alternateName).toEqual(['Qedium', 'Lean Init IDE by Qedium']);
    expect(zhSite.inLanguage).toBe('zh-CN');
    expect(zhApp.name).toBe('Lean Init IDE');
    expect(zhApp.alternateName).toEqual(['Lean Init IDE by Qedium', 'Qedium Lean Playground']);
    expect(zhApp.inLanguage).toBe('zh-CN');
    expect(zhApp.description).toBe(pageDescription({ page: 'home', locale: 'zh' }));
    expect(zhApp.featureList?.[0]).toContain('浏览器原生');
    expect(zhFaq.mainEntity?.length).toBeGreaterThanOrEqual(4);
  });

  it('按语种本地化分享图 alt、og:locale:alternate，并替换模板残留的站点级 JSON-LD', () => {
    const template = BASE_TEMPLATE.replace(
      '</head>',
      '    <meta property="og:url" content="https://criticalthinking.de5.net/" />\n' +
        '    <script type="application/ld+json">{"@type":"SoftwareApplication"}</script>\n  </head>',
    );
    const zhHtml = injectPrerenderedHtml(template, { page: 'home', locale: 'zh' });
    expect((zhHtml.match(/application\/ld\+json/g) ?? []).length).toBe(1);
    expect((zhHtml.match(/property="og:url"/g) ?? []).length).toBe(1);
    expect(zhHtml).toContain(
      '<meta property="og:url" content="https://criticalthinking.de5.net/zh/" />',
    );
    expect(zhHtml).toContain('<meta property="og:locale" content="zh_CN" />');
    expect(zhHtml).toContain('<meta property="og:locale:alternate" content="en_US" />');
    expect(zhHtml).toContain(
      '<meta property="og:image:alt" content="Lean Init IDE by Qedium — 浏览器里的 Lean 4.36.0 定理证明器" />',
    );
    expect(zhHtml).toContain(
      '<meta name="twitter:image:alt" content="Lean Init IDE by Qedium — 浏览器里的 Lean 4.36.0 定理证明器" />',
    );
    expect(zhHtml).toContain('"inLanguage":"zh-CN"');

    const enHtml = injectPrerenderedHtml(template, { page: 'playground', locale: 'en' });
    expect(enHtml).toContain('<meta property="og:locale" content="en_US" />');
    expect(enHtml).toContain('<meta property="og:locale:alternate" content="zh_CN" />');
    expect(enHtml).toContain(
      '<meta property="og:image:alt" content="Lean Init IDE by Qedium — browser-native Lean 4.36.0 IDE" />',
    );
    expect(enHtml).toContain(
      '<meta name="twitter:image:alt" content="Lean Init IDE by Qedium — browser-native Lean 4.36.0 IDE" />',
    );
  });

  it('精简模板缺少分享图 alt 时兜底注入本地化标签', () => {
    const minimal = `<!doctype html><html lang="zh-CN"><head><title>t</title></head><body><div id="app"></div></body></html>`;
    const html = injectPrerenderedHtml(minimal, { page: 'home', locale: 'en' });
    expect(html).toContain(
      '<meta property="og:image:alt" content="Lean Init IDE by Qedium — browser-native Lean 4.36.0 IDE" />',
    );
    expect(html).toContain(
      '<meta name="twitter:image:alt" content="Lean Init IDE by Qedium — browser-native Lean 4.36.0 IDE" />',
    );
  });

  it('每个预渲染页面都恰好一个 H1，标题与描述满足 SEO 长度与清洁规范', () => {
    for (const route of allStaticRoutes(['zh', 'en'])) {
      const label = `${route.locale}:${route.page}:${route.slug ?? ''}`;
      const html = renderStaticApp(route);
      expect(html.match(/<h1\b/g) ?? [], label).toHaveLength(1);

      const title = pageTitle(route);
      const description = pageDescription(route);
      expect(title.length, `${label} title`).toBeGreaterThan(0);
      expect(title.length, `${label} title`).toBeLessThanOrEqual(60);
      expect(title, `${label} title backtick`).not.toContain('`');
      expect(description.length, `${label} description`).toBeGreaterThan(0);
      expect(description.length, `${label} description`).toBeLessThanOrEqual(155);
      expect(description, `${label} description backtick`).not.toContain('`');
      if (route.page !== 'gameLevel') {
        if (route.locale === 'zh') {
          expect(description.length, `${label} zh description`).toBeGreaterThanOrEqual(28);
        } else {
          expect(description.length, `${label} en description`).toBeGreaterThanOrEqual(50);
          expect(description, `${label} en description punct`).toMatch(/[.!?]$/);
        }
      }
    }
  });

  it('playground 预渲染设置 body data-page=playground 且不含空壳 h1 缺失问题', () => {
    const html = injectPrerenderedHtml(BASE_TEMPLATE, { page: 'playground', locale: 'zh' });
    expect(html).toContain('<body data-page="playground">');
    expect(html).toContain('data-ssr-markup="full"');
    expect(html).toContain(`>${messagesFor('zh').playground.title}</h1>`);
    expect(html).toContain('100svh');
  });

  it('各页面标题、描述与 404 视图渲染正确且含 $ 字符时不会被替换语法破坏', () => {
    const refTitle = pageTitle({ page: 'reference', locale: 'en' });
    expect(refTitle).toContain('Lean 4 tactics and symbols reference');
    expect(pageDescription({ page: 'privacy', locale: 'zh' })).toBe(
      messagesFor('zh').privacy.intro,
    );
    expect(pageTitle({ page: 'notFound', locale: 'zh' })).toContain(
      messagesFor('zh').notFound.title,
    );
    expect(renderNotFound('en')).toContain(messagesFor('en').notFound.cta);

    // 确认课程页包含 $/lean 或 $ 符号时不会被 String.replace 的 $&/$' 吞改。
    const withDollar = injectPrerenderedHtml(BASE_TEMPLATE, { page: 'reference', locale: 'zh' });
    expect(withDollar).toContain('</html>');
    expect(withDollar).toContain('<script type="module" crossorigin src="/assets/index-test.js">');

    expect(renderStaticApp({ page: 'notFound', locale: 'en' })).toContain('/en/');
    expect(renderStaticApp({ page: 'privacy', locale: 'en' })).toContain('/en/');
  });

  it('模板已含 og:url 时，404 页移除 og:url 且保留 noindex，非 404 页正常改写 og:url', () => {
    const templateWithOgUrl = BASE_TEMPLATE.replace(
      '    <meta property="og:title" content="placeholder" />',
      '    <meta property="og:url" content="https://criticalthinking.de5.net/" />\n    <meta property="og:title" content="placeholder" />',
    );

    const html404 = injectPrerenderedHtml(templateWithOgUrl, { page: 'notFound', locale: 'en' });
    expect(html404).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(html404).not.toContain('property="og:url"');
    expect(html404).not.toContain('rel="canonical"');
    expect(html404).not.toContain('\n\n    <meta property="og:title"');

    const htmlLearn = injectPrerenderedHtml(templateWithOgUrl, { page: 'privacy', locale: 'en' });
    expect(htmlLearn).toContain(
      '<meta property="og:url" content="https://criticalthinking.de5.net/en/privacy" />',
    );
  });

  it('inlineStylesheet 内联主样式表并保留 CSS 中的 $ 字符，找不到匹配链接时原样返回', () => {
    const withCss = `${BASE_TEMPLATE.replace(
      '</head>',
      '    <link rel="stylesheet" crossorigin href="/assets/index-abc.css">\n  </head>',
    )}`;
    const inlined = inlineStylesheet(
      withCss,
      '/assets/index-abc.css',
      'body{content:"$&";color:red}</style>',
    );
    expect(inlined).not.toContain('<link rel="stylesheet"');
    expect(inlined).toContain('<style>body{content:"$&";color:red}<\\/style></style>');

    expect(inlineStylesheet(BASE_TEMPLATE, '/assets/missing.css', 'a{}')).toBe(BASE_TEMPLATE);
  });

  it('buildAlternateHeadTags 支持 3+ / 6 语种输出全部 hreflang 与 og:locale:alternate', () => {
    const extended = ['zh', 'en', 'ja', 'de', 'fr', 'ko'] as const;
    const ogLocaleMap = {
      zh: 'zh_CN',
      en: 'en_US',
      ja: 'ja_JP',
      de: 'de_DE',
      fr: 'fr_FR',
      ko: 'ko_KR',
    };
    const tags = buildAlternateHeadTags({ locale: 'ja' }, '/ja/learn/what-is-lean', {
      locales: extended,
      defaultLocale: 'en',
      ogLocaleMap,
    });
    for (const locale of extended) {
      expect(tags).toContain(
        `<link rel="alternate" hreflang="${locale}" href="https://criticalthinking.de5.net/${locale}/learn/what-is-lean" />`,
      );
    }
    expect(tags).toContain(
      '<link rel="alternate" hreflang="x-default" href="https://criticalthinking.de5.net/en/learn/what-is-lean" />',
    );
    expect(tags).toContain('<meta property="og:locale" content="ja_JP" />');
    for (const alt of ['zh_CN', 'en_US', 'de_DE', 'fr_FR', 'ko_KR']) {
      expect(tags).toContain(`<meta property="og:locale:alternate" content="${alt}" />`);
    }
    expect(tags.filter((tag) => tag.includes('property="og:locale:alternate"'))).toHaveLength(5);

    const homeTags = buildAlternateHeadTags({ locale: 'en' }, '/', {
      locales: extended,
      defaultLocale: 'en',
      ogLocaleMap,
    });
    expect(homeTags).toContain(
      '<link rel="alternate" hreflang="en" href="https://criticalthinking.de5.net/" />',
    );
    expect(homeTags).toContain(
      '<link rel="alternate" hreflang="x-default" href="https://criticalthinking.de5.net/" />',
    );
    expect(homeTags).toContain(
      '<link rel="alternate" hreflang="ja" href="https://criticalthinking.de5.net/ja/" />',
    );
  });

  it('notFound 预渲染输出 noindex 且不注入 canonical 或 hreflang', () => {
    const html = injectPrerenderedHtml(BASE_TEMPLATE, { page: 'notFound', locale: 'en' });
    expect(html).toContain('<meta name="lean-ssg" content="/404" />');
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(html).not.toContain('rel="canonical"');
    expect(html).not.toContain('hreflang=');
    expect(html).not.toContain('application/ld+json');
  });

  it('notFound 与 privacy 路由清理模板中已有的 JSON-LD 块', () => {
    const templateWithJsonLd = BASE_TEMPLATE.replace(
      '</head>',
      '    <script type="application/ld+json">{"@type":"SoftwareApplication"}</script>\n    <script type="application/ld+json">{"@type":"WebSite"}</script>\n  </head>',
    );
    const html404 = injectPrerenderedHtml(templateWithJsonLd, { page: 'notFound', locale: 'en' });
    const htmlPrivacy = injectPrerenderedHtml(templateWithJsonLd, {
      page: 'privacy',
      locale: 'en',
    });
    expect(html404).not.toContain('application/ld+json');
    expect(htmlPrivacy).not.toContain('application/ld+json');
  });

  it('课程页与挑战页注入 LearningResource 与 BreadcrumbList 结构化数据', () => {
    const lessonHtml = injectPrerenderedHtml(BASE_TEMPLATE, {
      page: 'lesson',
      locale: 'en',
      slug: 'what-is-lean',
    });
    const lessonLdRaw = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(
      lessonHtml,
    )?.[1];
    expect(lessonLdRaw).toBeTruthy();
    const lessonLd = JSON.parse(lessonLdRaw!) as {
      '@graph': Array<{ '@type': string; inLanguage?: string; itemListElement?: unknown[] }>;
    };
    expect(lessonLd['@graph'].map((n) => n['@type'])).toEqual([
      'LearningResource',
      'BreadcrumbList',
    ]);
    expect(lessonLd['@graph'][0]?.inLanguage).toBe('en');
    expect(lessonLd['@graph'][1]?.itemListElement).toHaveLength(3);

    const challengeHtml = injectPrerenderedHtml(BASE_TEMPLATE, {
      page: 'challenge',
      locale: 'zh',
      slug: CHALLENGES[0]!.slug,
    });
    const challengeLdRaw = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(
      challengeHtml,
    )?.[1];
    expect(challengeLdRaw).toBeTruthy();
    const challengeLd = JSON.parse(challengeLdRaw!) as {
      '@graph': Array<{ '@type': string; inLanguage?: string; itemListElement?: unknown[] }>;
    };
    expect(challengeLd['@graph'].map((n) => n['@type'])).toEqual([
      'LearningResource',
      'BreadcrumbList',
    ]);
    expect(challengeLd['@graph'][0]?.inLanguage).toBe('zh-CN');
    expect(challengeLd['@graph'][1]?.itemListElement).toHaveLength(3);
  });

  it('playground、reference、game、gameLevel 与 challenges 均注入对应结构化数据与面包屑', () => {
    const cases: Array<{
      route: Parameters<typeof injectPrerenderedHtml>[1];
      expectedType: string;
    }> = [
      { route: { page: 'playground', locale: 'en' }, expectedType: 'SoftwareApplication' },
      { route: { page: 'reference', locale: 'en' }, expectedType: 'TechArticle' },
      { route: { page: 'game', locale: 'zh' }, expectedType: 'LearningResource' },
      {
        route: { page: 'gameLevel', locale: 'en', slug: 'power-10' },
        expectedType: 'LearningResource',
      },
      { route: { page: 'challenges', locale: 'zh' }, expectedType: 'CollectionPage' },
    ];
    for (const { route, expectedType } of cases) {
      const html = injectPrerenderedHtml(BASE_TEMPLATE, route);
      const raw = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1];
      expect(raw, `${route.locale}:${route.page}`).toBeTruthy();
      const parsed = JSON.parse(raw!) as { '@graph': Array<{ '@type': string }> };
      const types = parsed['@graph'].map((node) => node['@type']);
      expect(types, `${route.locale}:${route.page}`).toContain(expectedType);
      expect(types, `${route.locale}:${route.page}`).toContain('BreadcrumbList');
    }
  });

  it('serializeJsonLd 将所有 < 转义为字面量 \\u003c，防止 </script> 闭合注入且保持 JSON 可逆', () => {
    const payload = {
      text: 'a < b </script><script>alert(1)</script>',
      nested: [{ formula: 'x ≤ y && y < z' }],
    };
    const encoded = serializeJsonLd(payload);
    expect(encoded).not.toContain('<');
    expect(encoded).toContain('\\u003c/script>');
    expect(JSON.parse(encoded)).toEqual(payload);
  });

  it('静态预渲染注入的所有 JSON-LD 均不包含原始 < 字符', () => {
    for (const route of allStaticRoutes()) {
      const html = injectPrerenderedHtml(BASE_TEMPLATE, route);
      const raw = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1];
      if (!raw) continue;
      expect(raw, `${route.locale}:${route.page}`).not.toContain('<');
      expect(() => JSON.parse(raw)).not.toThrow();
    }
  });

  it('inlineStylesheet 大小写不敏感地转义 </style> 闭合标签，防止 raw-text 逃逸注入', () => {
    const html =
      '<!doctype html><html><head><link rel="stylesheet" href="/assets/app.css"></head><body></body></html>';
    const css = 'body{content:"</style></STYLE></StYlE><script>alert(1)</script>"}';
    const out = inlineStylesheet(html, '/assets/app.css', css);
    const match = /<style>([\s\S]*)<\/style>/.exec(out);
    expect(match).toBeTruthy();
    const inner = match![1]!;
    expect(inner).not.toMatch(/<\/style/i);
    expect(inner.match(/<\\\/style/gi)).toHaveLength(3);
  });
});
