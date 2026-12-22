import { createLocaleLoader, localeLoaderFor } from '../core/locale';
import type { LessonMessages, LessonPage } from './types';

export { LESSON_CATALOG, type LessonCatalogEntry } from '../lesson-catalog';
export type { LessonBlock, LessonLibrary, LessonMessages, LessonPage, LessonTrack } from './types';

const lessonUiLoader = createLocaleLoader<LessonMessages>(
  localeLoaderFor('lessons'),
  (locale) =>
    `Lesson UI i18n for "${locale}" is not loaded; call await loadLessonMessages("${locale}") or loadLocale("${locale}") first.`,
);

const lessonPagesLoader = createLocaleLoader<readonly LessonPage[]>(
  localeLoaderFor('lessonsPages'),
  (locale) => `Lessons for "${locale}" are not loaded; call await loadLessons("${locale}") first.`,
);

export const loadLessonMessages = lessonUiLoader.load;
export const lessonMessagesFor = lessonUiLoader.get;

/** 仅在课程页或 ?lesson= 练习时按需加载对应语言的全部课程正文。 */
export const loadLessons = lessonPagesLoader.load;
export const lessonsFor = lessonPagesLoader.get;
