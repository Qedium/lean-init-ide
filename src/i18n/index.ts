import { primeChallengesMessages } from './challenges';
import { createLocaleLoader, primeCoreMessages } from './core';
import { primeLessonMessages } from './lessons';
import { primeNngMessages } from './nng';
import type { Messages } from './types';

export {
  detectLocale,
  isLocale,
  LOCALES,
  localeLabel,
  otherLocale,
  readLocalePreference,
  rememberLocale,
  shouldLocalizeRoot,
  type Locale,
  type RootLocaleInput,
} from './core';
export { LESSON_CATALOG, lessonsFor, loadLessons, type LessonCatalogEntry } from './lessons';

const localeLoader = createLocaleLoader<Messages>(
  {
    zh: () =>
      import('./zh').then((mod) => {
        primeCoreMessages('zh', mod.zh);
        primeChallengesMessages('zh', mod.zh.challenges);
        primeLessonMessages('zh', mod.zh.lesson);
        primeNngMessages('zh', mod.zh.game);
        return mod.zh;
      }),
    en: () =>
      import('./en').then((mod) => {
        primeCoreMessages('en', mod.en);
        primeChallengesMessages('en', mod.en.challenges);
        primeLessonMessages('en', mod.en.lesson);
        primeNngMessages('en', mod.en.game);
        return mod.en;
      }),
  },
  (locale) => `Locale "${locale}" is not loaded; call await loadLocale("${locale}") first.`,
);

/**
 * 全站兼容聚合入口（仅用于 main / prerender / seo / page-meta 等全局装配层）；
 * 各业务域应按需导入 `i18n/core`、`i18n/nng`、`i18n/challenges` 或 `i18n/lessons`。
 */
export const loadLocale = localeLoader.load;
export const messagesFor = localeLoader.get;
