import { describe, expect, it } from 'vitest';
import {
  applyPageMeta,
  localePathFor,
  ogImageAltFor,
  swapLocalePath,
  twitterImageAltFor,
} from './meta';

describe('swapLocalePath', () => {
  it('互换语言前缀并保留其余路径，英文首页固定回根路径并归一化非首页尾斜杠', () => {
    expect(swapLocalePath('/zh/learn/simp', 'zh')).toBe('/en/learn/simp');
    expect(swapLocalePath('/zh/learn/simp/', 'zh')).toBe('/en/learn/simp');
    expect(swapLocalePath('/en/privacy', 'en')).toBe('/zh/privacy');
    expect(swapLocalePath('/en/privacy///', 'en')).toBe('/zh/privacy');
    expect(swapLocalePath('/zh/', 'zh')).toBe('/');
    expect(swapLocalePath('/zh///', 'zh')).toBe('/');
    expect(swapLocalePath('/', 'en')).toBe('/zh/');
    expect(localePathFor('/zh', 'zh')).toBe('/zh/');
    expect(localePathFor('/zh/playground/', 'en')).toBe('/en/playground');
  });

  it('localePathFor 支持 3+ / 6 语种前缀替换且默认语种首页保持根路径', () => {
    const locales = ['zh', 'en', 'ja', 'de', 'fr', 'ko'] as const;
    expect(localePathFor('/ja/learn/simp', 'de', { locales, defaultLocale: 'en' })).toBe(
      '/de/learn/simp',
    );
    expect(localePathFor('/ja/', 'en', { locales, defaultLocale: 'en' })).toBe('/');
    expect(localePathFor('/', 'ko', { locales, defaultLocale: 'en' })).toBe('/ko/');
    expect(localePathFor('/fr/playground', 'ja', { locales, defaultLocale: 'en' })).toBe(
      '/ja/playground',
    );
    expect(ogImageAltFor('ja')).toBe(ogImageAltFor('en'));
    expect(twitterImageAltFor('de')).toBe(twitterImageAltFor('en'));
  });
});

describe('applyPageMeta', () => {
  it('写入 lang、description、canonical、og 与 hreflang，且重复调用不产生重复标签', () => {
    document.head.innerHTML = '';
    applyPageMeta(document, {
      locale: 'en',
      pathname: '/en/learn/simp',
      title: 'Finishing with simp',
      description: 'Learn how simp rewrites goals.',
    });
    applyPageMeta(document, {
      locale: 'en',
      pathname: '/en/learn/simp',
      title: 'Finishing with simp',
      description: 'Learn how simp rewrites goals.',
    });

    expect(document.documentElement.lang).toBe('en');
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    expect(document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href).toBe(
      'https://criticalthinking.de5.net/en/learn/simp',
    );
    expect(document.head.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content).toBe(
      'https://criticalthinking.de5.net/en/learn/simp',
    );
    expect(document.head.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content).toBe(
      'Finishing with simp',
    );
    expect(document.head.querySelector<HTMLMetaElement>('meta[name="description"]')?.content).toBe(
      'Learn how simp rewrites goals.',
    );
    expect(
      document.head.querySelector<HTMLMetaElement>('meta[property="og:locale"]')?.content,
    ).toBe('en_US');
    expect(
      document.head.querySelector<HTMLMetaElement>('meta[property="og:locale:alternate"]')?.content,
    ).toBe('zh_CN');
    expect(
      document.head.querySelector<HTMLMetaElement>('meta[property="og:image:alt"]')?.content,
    ).toContain('browser-native Lean 4.36.0 IDE');
    expect(
      document.head.querySelector<HTMLMetaElement>('meta[name="twitter:image:alt"]')?.content,
    ).toContain('browser-native Lean 4.36.0 IDE');

    const zh = document.head.querySelector<HTMLLinkElement>('link[rel="alternate"][hreflang="zh"]');
    const en = document.head.querySelector<HTMLLinkElement>('link[rel="alternate"][hreflang="en"]');
    const xDefault = document.head.querySelector<HTMLLinkElement>(
      'link[rel="alternate"][hreflang="x-default"]',
    );
    expect(zh?.href).toBe('https://criticalthinking.de5.net/zh/learn/simp');
    expect(en?.href).toBe('https://criticalthinking.de5.net/en/learn/simp');
    expect(xDefault?.href).toBe('https://criticalthinking.de5.net/en/learn/simp');
  });

  it('英文首页的 canonical、en 与 x-default 都指向根路径', () => {
    document.head.innerHTML = '';
    applyPageMeta(document, {
      locale: 'en',
      pathname: '/',
      title: 'Lean Init IDE · Run Lean 4 in your browser',
      description: 'Run Lean 4 in the browser.',
    });

    expect(document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href).toBe(
      'https://criticalthinking.de5.net/',
    );
    expect(
      document.head.querySelector<HTMLLinkElement>('link[rel="alternate"][hreflang="en"]')?.href,
    ).toBe('https://criticalthinking.de5.net/');
    expect(
      document.head.querySelector<HTMLLinkElement>('link[rel="alternate"][hreflang="zh"]')?.href,
    ).toBe('https://criticalthinking.de5.net/zh/');
    expect(
      document.head.querySelector<HTMLLinkElement>('link[rel="alternate"][hreflang="x-default"]')
        ?.href,
    ).toBe('https://criticalthinking.de5.net/');
  });

  it('中文页面且省略 description 时只写入必要 OG 字段，x-default 指向英文版本', () => {
    document.head.innerHTML = '';
    applyPageMeta(document, {
      locale: 'zh',
      pathname: '/zh/game',
      title: '自然数游戏',
    });
    expect(document.documentElement.lang).toBe('zh-CN');
    expect(document.head.querySelector('meta[name="description"]')).toBeNull();
    expect(
      document.head.querySelector<HTMLMetaElement>('meta[property="og:locale"]')?.content,
    ).toBe('zh_CN');
    expect(
      document.head.querySelector<HTMLMetaElement>('meta[property="og:locale:alternate"]')?.content,
    ).toBe('en_US');
    expect(
      document.head.querySelector<HTMLMetaElement>('meta[property="og:image:alt"]')?.content,
    ).toContain('浏览器里的 Lean 4.36.0 定理证明器');
    expect(
      document.head.querySelector<HTMLLinkElement>('link[rel="alternate"][hreflang="x-default"]')
        ?.href,
    ).toBe('https://criticalthinking.de5.net/en/game');
  });

  it('多语种（6 语种）模式下生成全部 hreflang 与 N-1 个 og:locale:alternate 且幂等', () => {
    const locales = ['zh', 'en', 'ja', 'de', 'fr', 'ko'] as const;
    const ogLocaleMap = {
      zh: 'zh_CN',
      en: 'en_US',
      ja: 'ja_JP',
      de: 'de_DE',
      fr: 'fr_FR',
      ko: 'ko_KR',
    };
    document.head.innerHTML = '';
    const options = {
      locale: 'ja',
      pathname: '/ja/learn/simp',
      title: 'simp で証明を完了する',
      locales,
      defaultLocale: 'en',
      ogLocaleMap,
      htmlLang: 'ja',
    };
    applyPageMeta(document, options);
    applyPageMeta(document, options);

    expect(document.documentElement.lang).toBe('ja');
    expect(
      document.head.querySelector<HTMLMetaElement>('meta[property="og:locale"]')?.content,
    ).toBe('ja_JP');
    const altOg = Array.from(
      document.head.querySelectorAll<HTMLMetaElement>('meta[property="og:locale:alternate"]'),
      (el) => el.content,
    );
    expect(altOg).toEqual(['zh_CN', 'en_US', 'de_DE', 'fr_FR', 'ko_KR']);

    for (const locale of locales) {
      expect(
        document.head.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${locale}"]`)
          ?.href,
      ).toBe(`https://criticalthinking.de5.net/${locale}/learn/simp`);
    }
    expect(
      document.head.querySelector<HTMLLinkElement>('link[rel="alternate"][hreflang="x-default"]')
        ?.href,
    ).toBe('https://criticalthinking.de5.net/en/learn/simp');
    expect(
      document.head.querySelector<HTMLMetaElement>('meta[property="og:image:alt"]')?.content,
    ).toContain('browser-native Lean 4.36.0 IDE');
  });
});
