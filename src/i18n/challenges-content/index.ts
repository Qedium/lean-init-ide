import { registerContent } from '../content-store';
import { createLocaleLoader, localeLoaderFor } from '../core/locale';
import type { ChallengesContentPack } from '../locale-content';
import { LOCALES, type Locale } from '../locale-meta';

const registerPack = (locale: Locale, pack: ChallengesContentPack): ChallengesContentPack => {
  registerContent('challenges', locale, pack.challenges);
  registerContent('towerFloors', locale, pack.towerFloors);
  return pack;
};

const baseLoaders = localeLoaderFor('challengesContent');

const challengesContentLoader = createLocaleLoader<ChallengesContentPack>(
  Object.fromEntries(
    LOCALES.map((locale) => [
      locale,
      () => baseLoaders[locale]().then((pack) => registerPack(locale, pack)),
    ]),
  ),
  (locale) =>
    `Challenges content for "${locale}" is not loaded; call await loadChallengesContent("${locale}") first.`,
);

export const loadChallengesContent = challengesContentLoader.load;
export const challengesContentFor = challengesContentLoader.get;
