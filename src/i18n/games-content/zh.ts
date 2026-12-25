import { gamesZhLemmaDocs, gamesZhTacticDocs } from './zh/docs';
import { gamesZhLevelsNngAdv } from './zh/levels-nng-adv';
import { gamesZhLevelsNngCore } from './zh/levels-nng-core';
import { gamesZhLevelsNngOrder } from './zh/levels-nng-order';
import { gamesZhLevelsNngPowerImp } from './zh/levels-nng-power-imp';
import { gamesZhLevelsSetLogic } from './zh/levels-set-logic';
import { gamesZhAchievements, gamesZhUi, gamesZhWorlds } from './zh/worlds';

export const gamesZhContent = {
  worlds: gamesZhWorlds,
  levels: {
    ...gamesZhLevelsNngCore,
    ...gamesZhLevelsNngPowerImp,
    ...gamesZhLevelsNngOrder,
    ...gamesZhLevelsNngAdv,
    ...gamesZhLevelsSetLogic,
  },
  lemmaDocs: gamesZhLemmaDocs,
  tacticDocs: gamesZhTacticDocs,
  ui: gamesZhUi,
  achievements: gamesZhAchievements,
};
