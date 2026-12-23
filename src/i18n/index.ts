import { loadChallengesMessages } from './challenges';
import { loadChallengesContent } from './challenges-content';
import { loadCoreMessages } from './core';
import { createLocaleLoader } from './core/locale';
import { loadGamesContent } from './games-content';
import { loadLessonMessages } from './lessons';
import { LOCALES, type Locale } from './locale-meta';
import { loadNngMessages } from './nng';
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
export { LOCALE_META, type LocaleMeta } from './locale-meta';
export { LESSON_CATALOG, lessonsFor, loadLessons, type LessonCatalogEntry } from './lessons';

const localeLoader = createLocaleLoader<Messages>(
  Object.fromEntries(
    LOCALES.map((locale) => [
      locale,
      async (): Promise<Messages> => {
        const [core, challenges, lesson, game] = await Promise.all([
          loadCoreMessages(locale),
          loadChallengesMessages(locale),
          loadLessonMessages(locale),
          loadNngMessages(locale),
          loadChallengesContent(locale),
          loadGamesContent(locale),
        ]);
        return { ...core, challenges, lesson, game };
      },
    ]),
  ) as Record<Locale, () => Promise<Messages>>,
  (locale) => `Locale "${locale}" is not loaded; call await loadLocale("${locale}") first.`,
);

/**
 * 全站兼容聚合入口（仅用于 main / prerender / seo / page-meta 等全局装配层）；
 * 各业务域应按需导入 `i18n/core`、`i18n/nng`、`i18n/challenges` 或 `i18n/lessons`。
 */
export const loadLocale = localeLoader.load;
export const messagesFor = localeLoader.get;
