import type { LessonPage } from './types';
import { lessonsZhIntro1 } from './lessons-content/zh/intro-1';
import { lessonsZhIntro2 } from './lessons-content/zh/intro-2';
import { lessonsZhMath1 } from './lessons-content/zh/math-1';
import { lessonsZhMath2 } from './lessons-content/zh/math-2';
import { lessonsZhMath3 } from './lessons-content/zh/math-3';
import { lessonsZhEng } from './lessons-content/zh/eng';

export const lessonsZh: LessonPage[] = [
  ...lessonsZhIntro1,
  ...lessonsZhIntro2,
  ...lessonsZhMath1,
  ...lessonsZhMath2,
  ...lessonsZhMath3,
  ...lessonsZhEng,
];
