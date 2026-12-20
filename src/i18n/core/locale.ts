import { LOCALE_CONTENT_REGISTRY, type LocaleContentModule } from '../locale-content';
import {
  DEFAULT_LOCALE,
  isLocale as isRegisteredLocale,
  LOCALE_META,
  LOCALES,
  type Locale,
} from '../locale-meta';

export { isLocale, LOCALES, localeLabel, otherLocale, type Locale } from '../locale-meta';

const STORAGE_KEY = 'lean:locale';

export type LocaleLoader<T> = () => Promise<T>;

export type LocaleLoaderMap<T> = Partial<Record<Locale, LocaleLoader<T>>>;

export const createLocaleLoader = <T>(
  loaders: LocaleLoaderMap<T>,
  missingError: (locale: Locale) => string,
) => {
  const store: Partial<Record<Locale, T>> = {};
  const inflight: Partial<Record<Locale, Promise<T>>> = {};

  const load = async (locale: Locale): Promise<T> => {
    const cached = store[locale];
    if (cached) return cached;

    const pending = inflight[locale];
    if (pending) return pending;

    const loader = loaders[locale];
    if (!loader) return Promise.reject(new Error(missingError(locale)));

    const promise = loader()
      .then((data) => {
        store[locale] = data;
        return data;
      })
      .finally(() => {
        delete inflight[locale];
      });

    inflight[locale] = promise;
    return promise;
  };

  const get = (locale: Locale): T => {
    const data = store[locale];
    if (!data) throw new Error(missingError(locale));
    return data;
  };

  return { load, get };
};

export type LocaleContentDomain = keyof LocaleContentModule;

/** 从中央语种内容注册表派生某域的完整懒加载映射，避免各域重复写死语种列表。 */
export const localeLoaderFor = <D extends LocaleContentDomain>(
  domain: D,
): Record<Locale, LocaleContentModule[D]> =>
  Object.fromEntries(
    LOCALES.map((locale) => [locale, LOCALE_CONTENT_REGISTRY[locale][domain]]),
  ) as Record<Locale, LocaleContentModule[D]>;

/** 读取用户手动选择过的语言；没有手动选择时返回 null。 */
export const readLocalePreference = (): Locale | null => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return isRegisteredLocale(saved) ? saved : null;
  } catch {
    // 忽略隐私模式下的存储异常。
    return null;
  }
};

export const detectLocale = (): Locale => {
  const saved = readLocalePreference();
  if (saved) return saved;
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const locale of LOCALES) {
    if (languages.some((language) => LOCALE_META[locale].matchesLanguage(language))) {
      return locale;
    }
  }
  return DEFAULT_LOCALE;
};

const CRAWLER_UA =
  /bot|crawler|spider|crawling|googlebot|bingbot|baiduspider|yandex|duckduckbot|slurp|facebookexternalhit|twitterbot|linkedinbot|embedly|pinterest|whatsapp|telegrambot/i;

export type RootLocaleInput = {
  pathname: string;
  /** 用户手动选择过的语言；null 表示从未选择。 */
  savedLocale: Locale | null;
  /** 自动化浏览器（含 Playwright）通常为 true，不应触发语言跳转。 */
  webdriver: boolean;
  userAgent: string;
  languages: readonly string[];
};

/**
 * 根路径是否应该由客户端静默切到中文首页。
 *
 * 静态层始终给爬虫英文首页；这里只服务真实中文用户，
 * 并且尊重用户手动选择过的语言偏好。
 */
export const shouldLocalizeRoot = (input: RootLocaleInput): boolean => {
  if (input.pathname !== '/' || input.savedLocale === DEFAULT_LOCALE) return false;
  if (input.webdriver || CRAWLER_UA.test(input.userAgent)) return false;
  // 手动选过非默认语种的用户回到根路径时直接进对应语言首页。
  if (input.savedLocale) return true;
  const matched = LOCALES.find((locale) =>
    input.languages.some((language) => LOCALE_META[locale].matchesLanguage(language)),
  );
  return matched !== undefined && matched !== DEFAULT_LOCALE;
};

export const rememberLocale = (locale: Locale) => {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // 忽略写入失败。
  }
};
