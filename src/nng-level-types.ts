/**
 * 自然数游戏（NNG 改编版）核心类型与双语构造辅助。
 */
import type { LocalizedText } from './challenges';

export type NngWorldId = 'tutorial' | 'addition' | 'multiplication' | 'power';

export type NngTacticId = 'rfl' | 'rw' | 'rw_rev' | 'induction' | 'symm';

export type NngQuickChip = {
  readonly label: LocalizedText;
  readonly snippet: string;
  readonly kind: 'tactic' | 'lemma';
};

export type NngWorld = {
  readonly id: NngWorldId;
  readonly order: number;
  readonly badge: string;
  readonly title: LocalizedText;
  readonly subtitle: LocalizedText;
  readonly summary: LocalizedText;
};

export type NngLevel = {
  readonly slug: string;
  readonly world: NngWorldId;
  readonly order: number;
  readonly theoremName: string;
  readonly title: LocalizedText;
  readonly story: LocalizedText;
  readonly goalPreview: string;
  readonly hints: readonly LocalizedText[];
  readonly starter: LocalizedText;
  readonly solution: LocalizedText;
  readonly allowedTactics: readonly NngTacticId[];
  readonly unlockedLemmas: readonly string[];
  readonly unlocksTactic?: {
    readonly id: NngTacticId;
    readonly code: string;
    readonly name: LocalizedText;
  };
  readonly unlocksLemma?: string;
  /** 本关完成后可追加进后续关卡隐藏前导的辅助推论（如 one_mul、add_mul）。 */
  readonly preludeTheorem: string;
  readonly preludeCorollaries?: readonly string[];
  readonly quickChips: readonly NngQuickChip[];
};

export const nngText = (zh: string, en: string): LocalizedText => ({ zh, en });

export const nngChip = (
  label: LocalizedText,
  snippet: string,
  kind: 'tactic' | 'lemma',
): NngQuickChip => ({
  label,
  snippet,
  kind,
});
