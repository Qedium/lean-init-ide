import { gamesEnLemmaDocs, gamesEnTacticDocs } from './en/docs';
import { gamesEnLevelsNngAdv } from './en/levels-nng-adv';
import { gamesEnLevelsNngCore } from './en/levels-nng-core';
import { gamesEnLevelsNngOrder } from './en/levels-nng-order';
import { gamesEnLevelsNngPowerImp } from './en/levels-nng-power-imp';
import { gamesEnLevelsSetLogic } from './en/levels-set-logic';
import { gamesEnAchievements, gamesEnUi, gamesEnWorlds } from './en/worlds';

export const gamesEnContent = {
  worlds: gamesEnWorlds,
  levels: {
    ...gamesEnLevelsNngCore,
    ...gamesEnLevelsNngPowerImp,
    ...gamesEnLevelsNngOrder,
    ...gamesEnLevelsNngAdv,
    ...gamesEnLevelsSetLogic,
  },
  lemmaDocs: gamesEnLemmaDocs,
  tacticDocs: gamesEnTacticDocs,
  ui: gamesEnUi,
  achievements: gamesEnAchievements,
};
