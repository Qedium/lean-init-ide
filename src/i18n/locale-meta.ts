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

export const LOCALE_META: Readonly<Record<Locale, LocaleMeta>> = {
  zh: {
    code: 'zh',
    label: '中文',
    shortLabel: '中',
    htmlLang: 'zh-CN',
    ogLocale: 'zh_CN',
    docSuffix: '',
    homePath: '/zh/',
    matchesLanguage: (language) => language.toLowerCase().startsWith('zh'),
  },
  en: {
    code: 'en',
    label: 'English',
    shortLabel: 'EN',
    htmlLang: 'en',
    ogLocale: 'en_US',
    docSuffix: '.en',
    homePath: '/',
    matchesLanguage: (language) => language.toLowerCase().startsWith('en'),
  },
};

export const LOCALES: readonly Locale[] = ['zh', 'en'];

/** 站点默认语种：英文首页固定在根路径 `/`。 */
export const DEFAULT_LOCALE: Locale = 'en';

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

/** 从多语种字典中取当前语种文案；未登记的语种回退到英文，便于未来平滑扩展。 */
export const pickLocalized = <T>(
  locale: Locale,
  values: Partial<Record<Locale, T>> & { en: T },
): T => values[locale] ?? values.en;

/** 二元文案选择器的统一收口，语义等价于 `locale === 'zh' ? zh : en` 但不再硬编码分支。 */
export const pickText = <T>(locale: Locale, zh: T, en: T): T => pickLocalized(locale, { zh, en });

export const htmlLangFor = (locale: Locale): string => LOCALE_META[locale].htmlLang;

export const ogLocaleFor = (locale: Locale): string => LOCALE_META[locale].ogLocale;

export const docSuffixFor = (locale: Locale): string => LOCALE_META[locale].docSuffix;

/** 集中判定中文语种，供尚未迁入内容包的极少量运行期内联文案复用。 */
export const isZhLocale = (locale: Locale): boolean => locale === 'zh';

export const isEnLocale = (locale: Locale): boolean => locale === DEFAULT_LOCALE;
