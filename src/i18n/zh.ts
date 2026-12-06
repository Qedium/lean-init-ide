import { challengesZh } from './challenges/zh';
import { coreZh } from './core/zh';
import { lessonZh } from './lessons/zh';
import { nngZh } from './nng/zh';
import type { Messages } from './types';

export const zh: Messages = {
  ...coreZh,
  challenges: challengesZh,
  lesson: lessonZh,
  game: nngZh,
};
