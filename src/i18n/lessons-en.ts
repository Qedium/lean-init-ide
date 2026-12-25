import type { LessonPage } from './types';
import { lessonsEnIntro1 } from './lessons-content/en/intro-1';
import { lessonsEnIntro2 } from './lessons-content/en/intro-2';
import { lessonsEnMath1 } from './lessons-content/en/math-1';
import { lessonsEnMath2 } from './lessons-content/en/math-2';
import { lessonsEnMath3 } from './lessons-content/en/math-3';
import { lessonsEnEng } from './lessons-content/en/eng';

export const lessonsEn: LessonPage[] = [
  ...lessonsEnIntro1,
  ...lessonsEnIntro2,
  ...lessonsEnMath1,
  ...lessonsEnMath2,
  ...lessonsEnMath3,
  ...lessonsEnEng,
];
