/**
 * 页面级 SEO/分享元信息：canonical、og:url、og:locale，以及中英文 hreflang。
 *
 * 站点是 SPA，一条 index.html 服务所有路由，所以这些标签在 boot 时按当前路由补齐；
 * 静态文件里只放语言无关的默认值。
 */
import {
  alternateLocales,
  DEFAULT_LOCALE,
  isLocale,
  LOCALE_META,
  LOCALES,
  otherLocale,
  type Locale,
} from '../i18n/locale-meta';

export const SITE_ORIGIN = 'https://criticalthinking.de5.net';

type SiteLocale = Locale;

/** 分享图按语种本地化的替代文本，供 SSG 与客户端 meta 同步复用。 */
export const OG_IMAGE_ALT: Readonly<Partial<Record<SiteLocale, string>> & { en: string }> = {
  zh: 'Lean Init IDE by Qedium — 浏览器里的 Lean 4.36.0 定理证明器',
  en: 'Lean Init IDE by Qedium — browser-native Lean 4.36.0 IDE',
};

export const TWITTER_IMAGE_ALT: Readonly<Partial<Record<SiteLocale, string>> & { en: string }> = {
  zh: 'Lean Init IDE by Qedium — 浏览器里的 Lean 4.36.0 定理证明器',
  en: 'Lean Init IDE by Qedium — browser-native Lean 4.36.0 IDE',
};

export const ogImageAltFor = (locale: string): string =>
  (isLocale(locale) ? OG_IMAGE_ALT[locale] : undefined) ??
  OG_IMAGE_ALT[DEFAULT_LOCALE] ??
  OG_IMAGE_ALT.en;

export const twitterImageAltFor = (locale: string): string =>
  (isLocale(locale) ? TWITTER_IMAGE_ALT[locale] : undefined) ??
  TWITTER_IMAGE_ALT[DEFAULT_LOCALE] ??
  TWITTER_IMAGE_ALT.en;

export type LocalePathOptions = {
  locales?: readonly string[];
  defaultLocale?: string;
  defaultHomeIsRoot?: boolean;
};

type MetaOptions = {
  locale: string;
  /** location.pathname，形如 /zh/learn/first-proof。 */
  pathname: string;
  title: string;
  description?: string;
  /** 可选语种列表覆盖（默认使用 LOCALES），供多语种扩展与测试复用。 */
  locales?: readonly string[];
  /** 可选默认语种覆盖（默认使用 DEFAULT_LOCALE）。 */
  defaultLocale?: string;
  /** 可选 og:locale 映射覆盖，便于验证尚未正式发布的未来语种。 */
  ogLocaleMap?: Readonly<Record<string, string>>;
  /** 可选 `<html lang>` 覆盖。 */
  htmlLang?: string;
};

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const localePrefixPattern = (locales: readonly string[] = LOCALES): RegExp =>
  new RegExp(`^/(?:${locales.map(escapeRegExp).join('|')})(?=/|$)`);

const ensureLink = (doc: Document, rel: string, hreflang?: string): HTMLLinkElement => {
  const selector = hreflang ? `link[rel="${rel}"][hreflang="${hreflang}"]` : `link[rel="${rel}"]`;
  const existing = doc.head.querySelector<HTMLLinkElement>(selector);
  if (existing) return existing;
  const link = doc.createElement('link');
  link.rel = rel;
  if (hreflang) link.hreflang = hreflang;
  doc.head.append(link);
  return link;
};

const ensureMeta = (
  doc: Document,
  attribute: 'property' | 'name',
  key: string,
): HTMLMetaElement => {
  const selector = `meta[${attribute}="${key}"]`;
  const existing = doc.head.querySelector<HTMLMetaElement>(selector);
  if (existing) return existing;
  const meta = doc.createElement('meta');
  meta.setAttribute(attribute, key);
  doc.head.append(meta);
  return meta;
};

const LOCALE_PREFIX = localePrefixPattern(LOCALES);

/** 把当前语种前缀替换为目标语种；默认语种首页的规范路径是根路径。 */
export const localePathFor = (
  pathname: string,
  targetLocale: string,
  options: LocalePathOptions = {},
): string => {
  const locales = options.locales ?? LOCALES;
  const defaultLocale = options.defaultLocale ?? DEFAULT_LOCALE;
  const prefix = locales === LOCALES ? LOCALE_PREFIX : localePrefixPattern(locales);
  const rawRest = pathname.replace(prefix, '');
  const normalizedRest =
    rawRest === '' || /^\/+$/.test(rawRest) ? '/' : rawRest.replace(/\/+$/, '');
  const isDefaultRoot =
    options.defaultHomeIsRoot ??
    (isLocale(targetLocale)
      ? LOCALE_META[targetLocale].homePath === '/'
      : targetLocale === defaultLocale);
  if (isDefaultRoot && normalizedRest === '/') return '/';
  return `/${targetLocale}${normalizedRest}`;
};

/** 把当前语种路径切换到另一语种，用于 hreflang 与语言切换链接。 */
export const swapLocalePath = (pathname: string, locale: Locale): string =>
  localePathFor(pathname, otherLocale(locale));

const resolveOgLocale = (locale: string, ogLocaleMap?: Readonly<Record<string, string>>): string =>
  ogLocaleMap?.[locale] ?? (isLocale(locale) ? LOCALE_META[locale].ogLocale : locale);

export const applyPageMeta = (doc: Document, options: MetaOptions): void => {
  const locales = options.locales ?? LOCALES;
  const defaultLocale = options.defaultLocale ?? DEFAULT_LOCALE;
  const pathOptions: LocalePathOptions = { locales, defaultLocale };

  doc.documentElement.lang =
    options.htmlLang ??
    (isLocale(options.locale) ? LOCALE_META[options.locale].htmlLang : options.locale);
  const canonical = `${SITE_ORIGIN}${options.pathname}`;
  ensureLink(doc, 'canonical').href = canonical;

  ensureMeta(doc, 'property', 'og:url').content = canonical;
  ensureMeta(doc, 'property', 'og:title').content = options.title;
  ensureMeta(doc, 'property', 'og:locale').content = resolveOgLocale(
    options.locale,
    options.ogLocaleMap,
  );

  // 多语种模式下允许多个 og:locale:alternate；先清理旧标签再按注册表重建，避免重复或残留。
  for (const stale of doc.head.querySelectorAll('meta[property="og:locale:alternate"]')) {
    stale.remove();
  }
  for (const altLocale of alternateLocales(options.locale, locales)) {
    const meta = doc.createElement('meta');
    meta.setAttribute('property', 'og:locale:alternate');
    meta.content = resolveOgLocale(altLocale, options.ogLocaleMap);
    doc.head.append(meta);
  }

  ensureMeta(doc, 'property', 'og:image:alt').content = ogImageAltFor(options.locale);
  ensureMeta(doc, 'name', 'twitter:image:alt').content = twitterImageAltFor(options.locale);
  if (options.description) {
    ensureMeta(doc, 'name', 'description').content = options.description;
    ensureMeta(doc, 'property', 'og:description').content = options.description;
    ensureMeta(doc, 'name', 'twitter:title').content = options.title;
    ensureMeta(doc, 'name', 'twitter:description').content = options.description;
  }

  for (const locale of locales) {
    const link = ensureLink(doc, 'alternate', locale);
    link.href = `${SITE_ORIGIN}${locale === options.locale ? options.pathname : localePathFor(options.pathname, locale, pathOptions)}`;
  }
  // x-default 指向默认（英文）版本；英文首页本身就是根路径 `/`。
  const xDefault = ensureLink(doc, 'alternate', 'x-default');
  xDefault.href = `${SITE_ORIGIN}${options.locale === defaultLocale ? options.pathname : localePathFor(options.pathname, defaultLocale, pathOptions)}`;
};
