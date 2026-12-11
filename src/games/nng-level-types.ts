/**
 * 自然数游戏（NNG4 1:1 移植版）核心类型与双语构造辅助。
 */
import type { LocalizedText } from '../challenges/challenges';

export type NngWorldId =
  | 'tutorial'
  | 'addition'
  | 'multiplication'
  | 'power'
  | 'implication'
  | 'advaddition'
  | 'le'
  | 'advmultiplication'
  | 'algorithm';

/** 上游 NNG4 在各关解锁的战术集合；`rw_rev` 是本站双向前缀的 UI 扩展。 */
export type NngTacticId =
  | 'rfl'
  | 'rw'
  | 'rw_rev'
  | 'repeat'
  | 'nth_rewrite'
  | 'induction'
  | 'exact'
  | 'apply'
  | 'intro'
  | 'symm'
  | 'cases'
  | 'use'
  | 'left'
  | 'right'
  | 'constructor'
  | 'have'
  | 'simp'
  | 'simp_add'
  | 'decide'
  | 'trivial'
  | 'contrapose'
  | 'tauto'
  | 'change'
  | 'revert'
  | 'exfalso'
  | 'assumption'
  | 'contradiction'
  | 'by_contra'
  | 'rcases'
  | 'ring'
  | 'xyzzy'
  | 'funext'
  | 'propext';

export type NngQuickChip = {
  readonly label: LocalizedText;
  readonly snippet: string;
  readonly kind: 'tactic' | 'lemma';
};

export type NngHint = {
  readonly text: LocalizedText;
  /** 上游 `Hint (hidden := true)`：默认折叠，点击「显示更多帮助」后才展示。 */
  readonly hidden: boolean;
  /** 上游 `Hint (strict := true)`：提示中直接给出关键一步。 */
  readonly strict?: boolean;
};

export type NngTacticUnlock = {
  readonly id: NngTacticId;
  readonly code: string;
  readonly name: LocalizedText;
  readonly doc: LocalizedText;
  /** 上游 `NewHiddenTactic`：已解锁但默认不在图鉴中高亮。 */
  readonly hidden?: boolean;
};

export type NngTheoremUnlock = {
  readonly name: string;
  readonly doc: LocalizedText;
};

export type NngDefinitionUnlock = {
  readonly name: string;
  readonly notation: LocalizedText;
  readonly doc: LocalizedText;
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
  readonly number: number;
  readonly theoremName: string;
  /** 上游 TheoremTab：右侧定理按 `012` / `+` / `*` / `≤` / `Peano` 分栏。 */
  readonly theoremTab: string;
  readonly title: LocalizedText;
  readonly story: LocalizedText;
  readonly goalPreview: string;
  readonly hints: readonly NngHint[];
  /** 显示给玩家的定理头（不含 `:= by`）。 */
  readonly statement: LocalizedText;
  readonly starter: LocalizedText;
  readonly solution: LocalizedText;
  readonly conclusion: LocalizedText;
  readonly allowedTactics: readonly NngTacticId[];
  readonly unlockedLemmas: readonly string[];
  readonly unlocksTactics: readonly NngTacticUnlock[];
  readonly unlocksTheorems: readonly NngTheoremUnlock[];
  readonly unlocksDefinitions: readonly NngDefinitionUnlock[];
  /** 纯 Init 隐藏前导中的定理声明（上游未命名关卡为空）。 */
  readonly preludeTheorem?: string;
  /** 本关完成后可追加进后续关卡隐藏前导的辅助推论。 */
  readonly preludeCorollaries?: readonly string[];
  readonly quickChips: readonly NngQuickChip[];
};

/** 站内统一游戏标识：自然数游戏 + 集合论游戏 + 逻辑游戏。 */
export type GameId = 'nng' | 'set-theory' | 'logic';

/** 集合论 / 逻辑游戏的扩展世界 id（与 `nng-prelude-extended.ts` 保持一致）。 */
export type ExtendedWorldId =
  | 'stg-basics'
  | 'stg-operations'
  | 'stg-demorgan'
  | 'stg-powerset'
  | 'logic-natural'
  | 'logic-negation'
  | 'logic-quantifiers';

export type GameWorldId = NngWorldId | ExtendedWorldId;

/** 统一注册表内的世界条目：NNG 世界补上 `game: 'nng'` 后即可与扩展游戏并排。 */
export type GameWorldEntry = Omit<NngWorld, 'id'> & {
  readonly id: GameWorldId;
  readonly game: GameId;
};

/** 统一注册表内的关卡条目：字段与 NngLevel 完全兼容，仅放宽世界 id 并补上 game。 */
export type GameLevelEntry = Omit<NngLevel, 'world' | 'allowedTactics'> & {
  readonly game: GameId;
  readonly world: GameWorldId;
  readonly allowedTactics: readonly NngTacticId[];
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
