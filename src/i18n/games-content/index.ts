import { registerContent } from '../content-store';
import { createLocaleLoader } from '../core/locale';
import type { Locale } from '../locale-meta';

type GamesContentPack = typeof import('./zh').gamesZhContent;

const registerPack = (locale: Locale, pack: GamesContentPack): GamesContentPack => {
  registerContent('gameWorlds', locale, pack.worlds);
  registerContent('gameLevels', locale, pack.levels);
  registerContent('lemmaDocs', locale, pack.lemmaDocs);
  registerContent('tacticDocs', locale, pack.tacticDocs);
  registerContent('gamesUi', locale, pack.ui);
  registerContent('achievements', locale, pack.achievements);
  return pack;
};

const gamesContentLoader = createLocaleLoader<GamesContentPack>(
  {
    zh: () => import('./zh').then((mod) => registerPack('zh', mod.gamesZhContent)),
    en: () => import('./en').then((mod) => registerPack('en', mod.gamesEnContent)),
  },
  (locale) =>
    `Games content for "${locale}" is not loaded; call await loadGamesContent("${locale}") first.`,
);

export const loadGamesContent = gamesContentLoader.load;
export const gamesContentFor = gamesContentLoader.get;
