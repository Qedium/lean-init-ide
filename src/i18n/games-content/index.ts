import { registerContent } from '../content-store';
import { createLocaleLoader, localeLoaderFor } from '../core/locale';
import type { GamesContentPack } from '../locale-content';
import { LOCALES, type Locale } from '../locale-meta';

const registerPack = (locale: Locale, pack: GamesContentPack): GamesContentPack => {
  registerContent('gameWorlds', locale, pack.worlds);
  registerContent('gameLevels', locale, pack.levels);
  registerContent('lemmaDocs', locale, pack.lemmaDocs);
  registerContent('tacticDocs', locale, pack.tacticDocs);
  registerContent('gamesUi', locale, pack.ui);
  registerContent('achievements', locale, pack.achievements);
  return pack;
};

const baseLoaders = localeLoaderFor('gamesContent');

const gamesContentLoader = createLocaleLoader<GamesContentPack>(
  Object.fromEntries(
    LOCALES.map((locale) => [
      locale,
      () => baseLoaders[locale]().then((pack) => registerPack(locale, pack)),
    ]),
  ),
  (locale) =>
    `Games content for "${locale}" is not loaded; call await loadGamesContent("${locale}") first.`,
);

export const loadGamesContent = gamesContentLoader.load;
export const gamesContentFor = gamesContentLoader.get;
