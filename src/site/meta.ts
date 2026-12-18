/**
 * 页面级 SEO/分享元信息：canonical、og:url、og:locale，以及中英文 hreflang。
 *
 * 站点是 SPA，一条 index.html 服务所有路由，所以这些标签在 boot 时按当前路由补齐；
 * 静态文件里只放语言无关的默认值。
 */
import {
  DEFAULT_LOCALE,
  LOCALE_META,
  LOCALES,
  otherLocale,
  type Locale,
} from '../i18n/locale-meta';

export const SITE_ORIGIN = 'https://criticalthinking.de5.net';

type SiteLocale = Locale;

/** 分享图按语种本地化的替代文本，供 SSG 与客户端 meta 同步复用。 */
export const OG_IMAGE_ALT: Record<SiteLocale, string> = {
  zh: 'Lean Init IDE by Qedium — 浏览器里的 Lean 4.36.0 定理证明器',
  en: 'Lean Init IDE by Qedium — browser-native Lean 4.36.0 IDE',
};

export const TWITTER_IMAGE_ALT: Record<SiteLocale, string> = {
  zh: 'Lean Init IDE by Qedium — 浏览器里的 Lean 4.36.0 定理证明器',
  en: 'Lean Init IDE by Qedium — browser-native Lean 4.36.0 IDE',
};

type MetaOptions = {
  locale: SiteLocale;
  /** location.pathname，形如 /zh/learn/first-proof。 */
  pathname: string;
  title: string;
  description?: string;
};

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

const LOCALE_PREFIX = new RegExp(`^/(?:${LOCALES.join('|')})(?=/|$)`);

/** 把当前语种前缀替换为目标语种；默认语种首页的规范路径是根路径。 */
export const localePathFor = (pathname: string, targetLocale: Locale): string => {
  const rest = pathname.replace(LOCALE_PREFIX, '');
  if (LOCALE_META[targetLocale].homePath === '/' && (rest === '' || rest === '/')) return '/';
  return `/${targetLocale}${rest || '/'}`;
};

/** 把当前语种路径切换到另一语种，用于 hreflang 与语言切换链接。 */
export const swapLocalePath = (pathname: string, locale: Locale): string =>
  localePathFor(pathname, otherLocale(locale));

export const applyPageMeta = (doc: Document, options: MetaOptions): void => {
  doc.documentElement.lang = LOCALE_META[options.locale].htmlLang;
  const canonical = `${SITE_ORIGIN}${options.pathname}`;
  ensureLink(doc, 'canonical').href = canonical;

  const other = otherLocale(options.locale);
  ensureMeta(doc, 'property', 'og:url').content = canonical;
  ensureMeta(doc, 'property', 'og:title').content = options.title;
  ensureMeta(doc, 'property', 'og:locale').content = LOCALE_META[options.locale].ogLocale;
  ensureMeta(doc, 'property', 'og:locale:alternate').content = LOCALE_META[other].ogLocale;
  ensureMeta(doc, 'property', 'og:image:alt').content = OG_IMAGE_ALT[options.locale];
  ensureMeta(doc, 'name', 'twitter:image:alt').content = TWITTER_IMAGE_ALT[options.locale];
  if (options.description) {
    ensureMeta(doc, 'name', 'description').content = options.description;
    ensureMeta(doc, 'property', 'og:description').content = options.description;
    ensureMeta(doc, 'name', 'twitter:title').content = options.title;
    ensureMeta(doc, 'name', 'twitter:description').content = options.description;
  }

  for (const locale of LOCALES) {
    const link = ensureLink(doc, 'alternate', locale);
    link.href = `${SITE_ORIGIN}${locale === options.locale ? options.pathname : localePathFor(options.pathname, locale)}`;
  }
  // x-default 指向默认（英文）版本；英文首页本身就是根路径 `/`。
  const xDefault = ensureLink(doc, 'alternate', 'x-default');
  xDefault.href = `${SITE_ORIGIN}${options.locale === DEFAULT_LOCALE ? options.pathname : localePathFor(options.pathname, DEFAULT_LOCALE)}`;
};
