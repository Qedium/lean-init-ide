import type { Locale } from './locale-meta';
import { LOCALES } from './locale-meta';
import type { LocalizedText } from './core/types';

type LocalePack = object;

const store = new Map<string, Partial<Record<Locale, LocalePack>>>();

/** 注册某域某语种的懒加载文案包；同一语种重复注册时覆盖为最新包。 */
export const registerContent = (domain: string, locale: Locale, pack: LocalePack): void => {
  const entry = store.get(domain) ?? {};
  entry[locale] = pack;
  store.set(domain, entry);
};

export const readContent = (domain: string, locale: Locale): LocalePack | undefined =>
  store.get(domain)?.[locale];

const readPath = (value: unknown, path: readonly string[]): string => {
  let current = value;
  for (const segment of path) {
    if (current === null || current === undefined) return '';
    current = (current as Record<string, unknown>)[segment];
  }
  return typeof current === 'string' ? current : '';
};

/**
 * 构造按语种惰性读取的文案视图：只解析被访问的语种，
 * 新增语种时无需改动任何 `{ zh, en }` 映射。
 */
export const localizedText = (read: (locale: Locale) => string): LocalizedText => {
  const result = {} as Record<Locale, string>;
  for (const locale of LOCALES) {
    Object.defineProperty(result, locale, {
      enumerable: true,
      get: () => read(locale),
    });
  }
  return result;
};

/** 读取某域某条目在全部已注册语种中的文案（未加载语种为空串）。 */
export const localizedAt = (domain: string, key: string, path: string): LocalizedText => {
  const segments = path ? path.split('.') : [];
  return localizedText((locale) => {
    const pack = store.get(domain)?.[locale];
    if (!pack) return '';
    const item = (pack as Record<string, unknown>)[key];
    return readPath(item, segments);
  });
};
