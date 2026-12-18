/** 兼容聚合入口：业务代码优先从各分域 `src/i18n/<domain>/types.ts` 导入类型。 */
import type { ChallengesMessages } from './challenges/types';
import type { CoreMessages } from './core/types';
import type { LessonMessages } from './lessons/types';
import type { NngMessages } from './nng/types';

export type { LocalizedText, CoreMessages } from './core/types';
export type {
  LessonBlock,
  LessonLibrary,
  LessonMessages,
  LessonPage,
  LessonTrack,
} from './lessons/types';
export type { ChallengesMessages, ProofTowerMessages } from './challenges/types';
export type { NngMessages } from './nng/types';

export type Messages = CoreMessages & {
  challenges: ChallengesMessages;
  lesson: LessonMessages;
  game: NngMessages;
};
