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
});
