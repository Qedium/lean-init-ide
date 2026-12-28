/**
 * 语种单一注册表：所有语言标签、HTML lang、OG locale、文档后缀与首页路径统一从这里读取，
 * 避免在业务代码中散落 `locale === 'zh' | 'en'` 的二元分支。
 */
export type Locale = 'zh' | 'en';

export type LocaleMeta = {
  /** 语种代码，同时作为路由前缀与 i18n 内容包文件名。 */
  code: Locale;
  /** 语言切换器显示的完整母语名称。 */
  label: string;
  /** 窄屏切换器显示的紧凑标签。 */
  shortLabel: string;
  /** `<html lang>` 与 `hreflang` 使用的语言标签。 */
  htmlLang: string;
  /** Open Graph `og:locale` 使用的语言标签。 */
  ogLocale: string;
  /** 仓库文档英文版后缀（中文为空串，英文为 `.en`）。 */
  docSuffix: string;
  /** 该语种首页的规范路径。 */
  homePath: string;
  /** 浏览器语言列表是否命中该语种。 */
  matchesLanguage: (language: string) => boolean;
};

/** 语种注册表：按声明顺序保存全部已注册语种，其余派生查询都从这里读取。 */
export type LocaleRegistry = {
  readonly locales: readonly Locale[];
  readonly meta: Readonly<Record<Locale, LocaleMeta>>;
  readonly defaultLocale: Locale;
};

/** 构建不可变语种注册表；重复语种或未登记的默认语种会在启动期立即失败。 */
export const createLocaleRegistry = (
  entries: readonly LocaleMeta[],
  defaultLocale: Locale,
): LocaleRegistry => {
  const meta = {} as Record<Locale, LocaleMeta>;
  const locales: Locale[] = [];
  for (const entry of entries) {
    if (Object.prototype.hasOwnProperty.call(meta, entry.code)) {
      throw new Error(`Duplicate locale "${entry.code}" in locale registry`);
    }
    meta[entry.code] = Object.freeze({ ...entry });
    locales.push(entry.code);
  }
  if (!Object.prototype.hasOwnProperty.call(meta, defaultLocale)) {
    throw new Error(`Default locale "${defaultLocale}" is not registered`);
  }
  return {
    locales: Object.freeze(locales),
    meta: Object.freeze(meta),
    defaultLocale,
  };
};

/** 站点默认语种：英文首页固定在根路径 `/`。 */
export const DEFAULT_LOCALE = 'en' satisfies Locale;

export const LOCALE_REGISTRY = createLocaleRegistry(
  [
    {
      code: 'zh',
      label: '中文',
      shortLabel: '中',
      htmlLang: 'zh-CN',
      ogLocale: 'zh_CN',
      docSuffix: '',
      homePath: '/zh/',
      matchesLanguage: (language) => language.toLowerCase().startsWith('zh'),
    },
    {
      code: 'en',
      label: 'English',
      shortLabel: 'EN',
      htmlLang: 'en',
      ogLocale: 'en_US',
      docSuffix: '.en',
      homePath: '/',
      matchesLanguage: (language) => language.toLowerCase().startsWith('en'),
    },
  ],
  DEFAULT_LOCALE,
);

export const LOCALE_META = LOCALE_REGISTRY.meta;

export const LOCALES = LOCALE_REGISTRY.locales;

export const isLocale = (value: string | null | undefined): value is Locale =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(LOCALE_META, value);

export const otherLocale = (locale: Locale): Locale =>
  LOCALES.find((candidate) => candidate !== locale) ?? locale;

/** 返回除当前语种外的全部已注册语种，供 `og:locale:alternate` 等多语种标签复用。 */
export const alternateLocales = <L extends string = Locale>(
  locale: L,
  locales: readonly L[] = LOCALES as unknown as readonly L[],
): L[] => locales.filter((candidate) => candidate !== locale);

export const localeLabel = (locale: Locale): string => LOCALE_META[locale].label;

export const localeHomePath = (locale: Locale): string => LOCALE_META[locale].homePath;

/** 从多语种字典中取当前语种文案；未登记的语种回退到默认语种，便于未来平滑扩展。 */
export const pickLocalized = <T>(
  locale: Locale,
  values: Partial<Record<Locale, T>> & Record<typeof DEFAULT_LOCALE, T>,
): T => values[locale] ?? values[DEFAULT_LOCALE];

export const htmlLangFor = (locale: Locale): string => LOCALE_META[locale].htmlLang;

export const ogLocaleFor = (locale: Locale): string => LOCALE_META[locale].ogLocale;

export const docSuffixFor = (locale: Locale): string => LOCALE_META[locale].docSuffix;

/** 使用 BCP 47 文字脚本标签 zh-Hant 检测繁体中文，避免硬编码特定地区码。 */
const isTraditionalChineseTag = (language: string): boolean => {
  const normalized = language.trim();
  if (!normalized) return false;
  if (normalized.toLowerCase().startsWith('zh-hant')) return true;
  if (typeof Intl !== 'undefined' && typeof Intl.Locale === 'function') {
    try {
      const maximized = new Intl.Locale(normalized).maximize();
      return maximized.language === 'zh' && maximized.script === 'Hant';
    } catch {
      return false;
    }
  }
  return false;
};

/** 下一阶段按纯数据驱动接入的候选语种（#127；暂不激活进 LOCALES，繁体中文使用 BCP 47 脚本标签 zh-Hant）。 */
export type PlannedLocale = 'zh-Hant' | 'ja' | 'de' | 'fr' | 'ko';

export type PlannedLocaleMeta = Omit<LocaleMeta, 'code'> & {
  code: PlannedLocale;
};

export const PLANNED_LOCALE_METAS: Readonly<Record<PlannedLocale, PlannedLocaleMeta>> =
  Object.freeze({
    'zh-Hant': Object.freeze({
      code: 'zh-Hant',
      label: '繁體中文',
      shortLabel: '繁',
      htmlLang: 'zh-Hant',
      ogLocale: 'zh_Hant',
      docSuffix: '.zh-Hant',
      homePath: '/zh-hant/',
      matchesLanguage: isTraditionalChineseTag,
    }),
    ja: Object.freeze({
      code: 'ja',
      label: '日本語',
      shortLabel: 'JA',
      htmlLang: 'ja',
      ogLocale: 'ja_JP',
      docSuffix: '.ja',
      homePath: '/ja/',
      matchesLanguage: (language: string) => language.toLowerCase().startsWith('ja'),
    }),
    de: Object.freeze({
      code: 'de',
      label: 'Deutsch',
      shortLabel: 'DE',
      htmlLang: 'de',
      ogLocale: 'de_DE',
      docSuffix: '.de',
      homePath: '/de/',
      matchesLanguage: (language: string) => language.toLowerCase().startsWith('de'),
    }),
    fr: Object.freeze({
      code: 'fr',
      label: 'Français',
      shortLabel: 'FR',
      htmlLang: 'fr',
      ogLocale: 'fr_FR',
      docSuffix: '.fr',
      homePath: '/fr/',
      matchesLanguage: (language: string) => language.toLowerCase().startsWith('fr'),
    }),
    ko: Object.freeze({
      code: 'ko',
      label: '한국어',
      shortLabel: 'KO',
      htmlLang: 'ko',
      ogLocale: 'ko_KR',
      docSuffix: '.ko',
      homePath: '/ko/',
      matchesLanguage: (language: string) => language.toLowerCase().startsWith('ko'),
    }),
  });
