import { createLocaleLoader, localeLoaderFor } from '../core/locale';
import type { ChallengesMessages } from './types';

export type { ChallengesMessages } from './types';

const challengesLoader = createLocaleLoader<ChallengesMessages>(
  localeLoaderFor('challenges'),
  (locale) =>
    `Challenges i18n for "${locale}" is not loaded; call await loadChallengesMessages("${locale}") or loadLocale("${locale}") first.`,
);

export const loadChallengesMessages = challengesLoader.load;
export const challengesMessagesFor = challengesLoader.get;
