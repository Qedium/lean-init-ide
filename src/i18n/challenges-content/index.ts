import { registerContent } from '../content-store';
import { createLocaleLoader } from '../core/locale';
import type { Locale } from '../locale-meta';

type ChallengesContentPack = typeof import('./zh').challengesZhContent;

const registerPack = (locale: Locale, pack: ChallengesContentPack): ChallengesContentPack => {
  registerContent('challenges', locale, pack.challenges);
  registerContent('towerFloors', locale, pack.towerFloors);
  registerContent('towerRules', locale, pack.towerRules);
  return pack;
};

const challengesContentLoader = createLocaleLoader<ChallengesContentPack>(
  {
    zh: () => import('./zh').then((mod) => registerPack('zh', mod.challengesZhContent)),
    en: () => import('./en').then((mod) => registerPack('en', mod.challengesEnContent)),
  },
  (locale) =>
    `Challenges content for "${locale}" is not loaded; call await loadChallengesContent("${locale}") first.`,
);

export const loadChallengesContent = challengesContentLoader.load;
export const challengesContentFor = challengesContentLoader.get;
