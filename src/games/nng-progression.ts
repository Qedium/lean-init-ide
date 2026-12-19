/**
 * NNG4 关卡累计解锁（allowedTactics / unlockedLemmas）增量构建器。
 * 各世界仅声明相对上一关的新增或移除项，运行期展开为完整只读数组，避免跨关卡重复拷贝。
 */
import { localizeNngLevel, type NngLevelMeta } from './content-localize';
import type { NngLevel, NngTacticId } from './nng-level-types';

export type NngLevelStep = Omit<NngLevelMeta, 'allowedTactics' | 'unlockedLemmas'> & {
  readonly addTactics?: readonly NngTacticId[];
  readonly removeTactics?: readonly NngTacticId[];
  readonly addLemmas?: readonly string[];
};

export interface NngProgressionState {
  readonly tactics: readonly NngTacticId[];
  readonly lemmas: readonly string[];
}

export const buildNngWorldLevels = (
  steps: readonly NngLevelStep[],
  initial: NngProgressionState = { tactics: [], lemmas: [] },
): {
  readonly levels: readonly NngLevel[];
  readonly next: NngProgressionState;
} => {
  let tactics: readonly NngTacticId[] = initial.tactics;
  let lemmas: readonly string[] = initial.lemmas;
  const levels = steps.map((step) => {
    const { addTactics, removeTactics, addLemmas, ...rest } = step;
    if (addTactics?.length) {
      tactics = [...tactics, ...addTactics];
    }
    if (removeTactics?.length) {
      tactics = tactics.filter((id) => !removeTactics.includes(id));
    }
    if (addLemmas?.length) {
      lemmas = [...lemmas, ...addLemmas];
    }
    return localizeNngLevel({
      ...rest,
      allowedTactics: tactics,
      unlockedLemmas: lemmas,
    });
  });
  return { levels, next: { tactics, lemmas } };
};
