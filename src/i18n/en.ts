import { challengesEn } from './challenges/en';
import { coreEn } from './core/en';
import { lessonEn } from './lessons/en';
import { nngEn } from './nng/en';
import type { Messages } from './types';

export const en: Messages = {
  ...coreEn,
  challenges: challengesEn,
  lesson: lessonEn,
  game: nngEn,
};
