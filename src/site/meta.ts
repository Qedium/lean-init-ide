/**
 * 页面级 SEO/分享元信息：canonical、og:url、og:locale，以及中英文 hreflang。
 *
 * 站点是 SPA，一条 index.html 服务所有路由，所以这些标签在 boot 时按当前路由补齐；
 * 静态文件里只放语言无关的默认值。
 */
export const SITE_ORIGIN = 'https://criticalthinking.de5.net';

type SiteLocale = 'zh' | 'en';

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

/** 把 /zh/... 与 /en/... 互换，用于 hreflang；英文首页的规范路径是根路径。 */
export const swapLocalePath = (pathname: string, locale: 'zh' | 'en'): string => {
  const other = locale === 'zh' ? 'en' : 'zh';
  const rest = pathname.replace(/^\/(?:zh|en)(?=\/|$)/, '');
  if (other === 'en' && (rest === '' || rest === '/')) return '/';
  return `/${other}${rest || '/'}`;
};

export const applyPageMeta = (doc: Document, options: MetaOptions): void => {
  doc.documentElement.lang = options.locale === 'zh' ? 'zh-CN' : 'en';
  const canonical = `${SITE_ORIGIN}${options.pathname}`;
  ensureLink(doc, 'canonical').href = canonical;

  const other = options.locale === 'zh' ? 'en' : 'zh';
  ensureMeta(doc, 'property', 'og:url').content = canonical;
  ensureMeta(doc, 'property', 'og:title').content = options.title;
  ensureMeta(doc, 'property', 'og:locale').content = options.locale === 'zh' ? 'zh_CN' : 'en_US';
  ensureMeta(doc, 'property', 'og:locale:alternate').content = other === 'zh' ? 'zh_CN' : 'en_US';
  ensureMeta(doc, 'property', 'og:image:alt').content = OG_IMAGE_ALT[options.locale];
  ensureMeta(doc, 'name', 'twitter:image:alt').content = TWITTER_IMAGE_ALT[options.locale];
  if (options.description) {
    ensureMeta(doc, 'name', 'description').content = options.description;
    ensureMeta(doc, 'property', 'og:description').content = options.description;
    ensureMeta(doc, 'name', 'twitter:title').content = options.title;
    ensureMeta(doc, 'name', 'twitter:description').content = options.description;
  }

  for (const locale of ['zh', 'en'] as const) {
    const link = ensureLink(doc, 'alternate', locale);
    link.href = `${SITE_ORIGIN}${locale === options.locale ? options.pathname : swapLocalePath(options.pathname, options.locale)}`;
  }
  // x-default 指向英文版本；英文首页本身就是根路径 `/`。
  const xDefault = ensureLink(doc, 'alternate', 'x-default');
  xDefault.href = `${SITE_ORIGIN}${options.locale === 'en' ? options.pathname : swapLocalePath(options.pathname, options.locale)}`;
};
