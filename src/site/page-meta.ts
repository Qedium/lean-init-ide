import { challengeBySlug, CHALLENGES } from '../challenges/challenges';
import { ALL_GAME_LEVELS, gameLevelBySlug } from '../games/game-registry';
import { pickText } from '../i18n/locale-meta';
import { nngMessagesFor } from '../i18n/nng';
import {
  BRAND,
  coreBaseDescription,
  coreBaseTitle,
  fitPageDescription,
  fitPageTitle,
  renderNotFound,
} from './page-meta-core';
import type { Route } from './router';

export { renderNotFound };

const baseTitle = (route: Route): string => {
  if (route.page === 'gameLevel') {
    const level = gameLevelBySlug(route.slug) ?? ALL_GAME_LEVELS[0]!;
    const tabs = nngMessagesFor(route.locale).multiGame.tabs;
    return pickText(
      route.locale,
      `${level.title[route.locale]} · ${tabs[level.game]}`,
      `${level.title[route.locale]} · ${tabs[level.game]} · ${BRAND}`,
    );
  }
  if (route.page === 'challenge') {
    const challenge = challengeBySlug(route.slug) ?? CHALLENGES[0]!;
    return challenge.title[route.locale];
  }
  return coreBaseTitle(route);
};

const baseDescription = (route: Route): string => {
  if (route.page === 'gameLevel') {
    const level = gameLevelBySlug(route.slug) ?? ALL_GAME_LEVELS[0]!;
    return level.story[route.locale];
  }
  if (route.page === 'challenge') {
    const challenge = challengeBySlug(route.slug) ?? CHALLENGES[0]!;
    return challenge.summary[route.locale];
  }
  return coreBaseDescription(route);
};

export const pageTitle = (route: Route): string => fitPageTitle(route.locale, baseTitle(route));

export const pageDescription = (route: Route): string =>
  fitPageDescription(route.locale, baseDescription(route));
