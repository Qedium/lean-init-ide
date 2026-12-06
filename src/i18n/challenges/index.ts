import { createLocaleLoader } from '../core/locale';
import type { ChallengesMessages } from '../types';

export type { ChallengesMessages } from '../types';

const challengesLoader = createLocaleLoader<ChallengesMessages>(
  {
    zh: () => import('./zh').then((mod) => mod.challengesZh),
    en: () => import('./en').then((mod) => mod.challengesEn),
  },
  (locale) =>
    `Challenges i18n for "${locale}" is not loaded; call await loadChallengesMessages("${locale}") or loadLocale("${locale}") first.`,
);

export const loadChallengesMessages = challengesLoader.load;
export const challengesMessagesFor = challengesLoader.get;
export const primeChallengesMessages = challengesLoader.prime;
