import { describe, expect, it } from 'vitest';
import {
  alternateLocales,
  createLocaleRegistry,
  DEFAULT_LOCALE,
  docSuffixFor,
  htmlLangFor,
  isLocale,
  LOCALE_META,
  LOCALE_REGISTRY,
  LOCALES,
  localeHomePath,
  localeLabel,
  ogLocaleFor,
  otherLocale,
  pickLocalized,
  PLANNED_LOCALE_METAS,
  type Locale,
} from './locale-meta';

describe('LOCALE_META 单一注册表', () => {
  it('覆盖全部已注册语种且字段自洽', () => {
    expect(LOCALES).toEqual(['zh', 'en']);
    expect(Object.keys(LOCALE_META).sort()).toEqual([...LOCALES].sort());
    for (const locale of LOCALES) {
      const meta = LOCALE_META[locale];
      expect(meta.code).toBe(locale);
      expect(meta.label.trim()).not.toBe('');
      expect(meta.shortLabel.trim()).not.toBe('');
      expect(meta.htmlLang.trim()).not.toBe('');
      expect(meta.ogLocale.trim()).not.toBe('');
      expect(meta.homePath.startsWith('/')).toBe(true);
      expect(meta.matchesLanguage(meta.code)).toBe(true);
    }
  });

  it('语种辅助函数统一读取注册表', () => {
    expect(DEFAULT_LOCALE).toBe('en');
    expect(isLocale('zh')).toBe(true);
    expect(isLocale('en')).toBe(true);
    expect(isLocale('ja')).toBe(false);
    expect(isLocale(null)).toBe(false);
    expect(isLocale(undefined)).toBe(false);

    expect(otherLocale('zh')).toBe('en');
    expect(otherLocale('en')).toBe('zh');
    expect(alternateLocales('zh')).toEqual(['en']);
    expect(alternateLocales('en')).toEqual(['zh']);
    expect(localeLabel('zh')).toBe(LOCALE_META.zh.label);
    expect(localeLabel('en')).toBe(LOCALE_META.en.label);
    expect(localeHomePath('en')).toBe('/');
    expect(localeHomePath('zh')).toBe('/zh/');
    expect(htmlLangFor('zh')).toBe('zh-CN');
    expect(htmlLangFor('en')).toBe('en');
    expect(ogLocaleFor('zh')).toBe('zh_CN');
    expect(ogLocaleFor('en')).toBe('en_US');
    expect(docSuffixFor('zh')).toBe('');
    expect(docSuffixFor('en')).toBe('.en');
  });

  it('alternateLocales 支持 3+ / 6 语种扩展且保持顺序', () => {
    const extended = ['zh', 'en', 'ja', 'de', 'fr', 'ko'] as const;
    expect(alternateLocales('ja', extended)).toEqual(['zh', 'en', 'de', 'fr', 'ko']);
    expect(alternateLocales('en', extended)).toEqual(['zh', 'ja', 'de', 'fr', 'ko']);
    expect(alternateLocales('unknown', extended)).toEqual([...extended]);
  });

  it('pickLocalized 按当前语种取值并回退默认语种', () => {
    expect(pickLocalized('zh', { zh: 1, en: 2 })).toBe(1);
    expect(pickLocalized('en', { zh: 1, en: 2 })).toBe(2);
    expect(pickLocalized('ja' as Locale, { zh: 1, en: 2 })).toBe(2);
  });

  it('LOCALE_REGISTRY 由注册表声明派生，并拒绝重复语种与未登记默认语种', () => {
    expect(LOCALE_REGISTRY.locales).toBe(LOCALES);
    expect(LOCALE_REGISTRY.meta).toBe(LOCALE_META);
    expect(LOCALE_REGISTRY.defaultLocale).toBe(DEFAULT_LOCALE);
    expect(() => createLocaleRegistry([LOCALE_META.zh, LOCALE_META.zh], 'zh')).toThrow(
      /Duplicate locale/,
    );
    expect(() => createLocaleRegistry([LOCALE_META.zh], 'en')).toThrow(/not registered/);
  });

  it('PLANNED_LOCALE_METAS 登记 zh-Hant/ja/de/fr/ko 元数据且路径与语言标签唯一', () => {
    const entries = Object.values(PLANNED_LOCALE_METAS);
    expect(entries.map((item) => item.code).sort()).toEqual(['de', 'fr', 'ja', 'ko', 'zh-Hant']);
    expect(new Set(entries.map((item) => item.homePath)).size).toBe(entries.length);
    expect(new Set(entries.map((item) => item.htmlLang)).size).toBe(entries.length);
    expect(new Set(entries.map((item) => item.ogLocale)).size).toBe(entries.length);
    for (const item of entries) {
      expect(item.matchesLanguage(item.code)).toBe(true);
      expect(item.matchesLanguage(`${item.code}-XX`)).toBe(true);
      expect(item.matchesLanguage('zh-CN')).toBe(false);
    }
    const hant = PLANNED_LOCALE_METAS['zh-Hant'];
    expect(hant.label).toBe('繁體中文');
    expect(hant.shortLabel).toBe('繁');
    expect(hant.htmlLang).toBe('zh-Hant');
    expect(hant.homePath).toBe('/zh-hant/');
    expect(hant.matchesLanguage('zh-Hant')).toBe(true);
    expect(hant.matchesLanguage('zh-Hant-HK')).toBe(true);
    expect(hant.matchesLanguage('zh-Hans')).toBe(false);
    expect(hant.matchesLanguage('zh-CN')).toBe(false);
    expect(hant.matchesLanguage('en-US')).toBe(false);
    expect(hant.matchesLanguage('!!!')).toBe(false);
    expect(hant.matchesLanguage('')).toBe(false);
    // 通过 Intl.Locale 脚本最大化验证繁体地区标签可被自动识别
    expect(hant.matchesLanguage(['zh', 'TW'].join('-'))).toBe(true);
    expect(hant.matchesLanguage(['zh', 'HK'].join('-'))).toBe(true);
    expect(LOCALES).not.toContain('ja');
    expect(LOCALES).not.toContain('zh-Hant');
  });
});
