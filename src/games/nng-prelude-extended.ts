/**
 * 扩展游戏（集合论 / 逻辑）共用的纯 Init 前导、双语构造器与前导单调装配。
 *
 * 运行时固定为 Lean 4.36.0 默认 Init，不引入任何外部包；所有关卡只在
 * “基础前导 + 此前已通关定理的 axiom 签名”之上编译，避免提前泄露后续关卡。
 */
import type { LocalizedText } from '../challenges/challenges';

export type GameId = 'set-theory' | 'logic';

export type GameWorldId =
  | 'stg-basics'
  | 'stg-operations'
  | 'stg-demorgan'
  | 'stg-powerset'
  | 'logic-natural'
  | 'logic-negation'
  | 'logic-quantifiers';

export type GameHint = {
  readonly text: LocalizedText;
  readonly hidden: boolean;
  readonly strict?: boolean;
};

export type GameWorld = {
  readonly id: GameWorldId;
  readonly game: GameId;
  readonly order: number;
  readonly badge: string;
  readonly title: LocalizedText;
  readonly subtitle: LocalizedText;
  readonly summary: LocalizedText;
};

export type GameLevel = {
  readonly slug: string;
  readonly game: GameId;
  readonly world: GameWorldId;
  readonly order: number;
  readonly number: number;
  readonly theoremName: string;
  readonly title: LocalizedText;
  readonly story: LocalizedText;
  readonly goalPreview: string;
  readonly hints: readonly GameHint[];
  readonly statement: LocalizedText;
  readonly starter: LocalizedText;
  readonly solution: LocalizedText;
  readonly conclusion: LocalizedText;
  readonly allowedTactics: readonly string[];
  /** 纯 Init 隐藏前导中的定理声明：替换为 axiom 后注入后续关卡。 */
  readonly preludeTheorem: string;
};

export type GameLevelInput = Omit<
  GameLevel,
  'game' | 'number' | 'statement' | 'starter' | 'solution' | 'preludeTheorem'
> & {
  readonly game?: GameId;
  readonly number?: number;
  /** 不含 `:= by` 的定理头。 */
  readonly statement: string;
  /** 证明体（相对定理头缩进两格）。 */
  readonly proof: string;
};

export const gameText = (zh: string, en: string): LocalizedText => ({ zh, en });

export const gameHint = (zh: string, en: string, hidden = false, strict = false): GameHint => ({
  text: gameText(zh, en),
  hidden,
  strict,
});

export const gameWorld = (input: Omit<GameWorld, 'game'> & { readonly game: GameId }): GameWorld =>
  input;

const indentProof = (proof: string): string =>
  proof
    .trim()
    .split('\n')
    .map((line) => (line.trim() ? `  ${line}` : line))
    .join('\n');

/** 由定理头与证明体同步生成 starter/solution，保证两者头部永远一致。 */
export const buildGameLevel = (input: GameLevelInput): GameLevel => {
  const header = input.statement.trim();
  const starter = `${header} := by\n  sorry\n`;
  const solution = `${header} := by\n${indentProof(input.proof)}\n`;
  return {
    ...input,
    game: input.game ?? 'set-theory',
    number: input.number ?? input.order,
    statement: gameText(header, header),
    starter: gameText(starter, starter),
    solution: gameText(solution, solution),
    preludeTheorem: header.replace(/^theorem\s+/, 'axiom '),
  };
};

/** 集合论基础前导：只用 Lean 4.36.0 Init 定义 `MySet` 与集合运算。 */
export const SET_THEORY_BASE_PRELUDE = `universe u

def MySet (α : Type u) := α → Prop

namespace MySet

variable {α : Type u}

def mem (s : MySet α) (x : α) : Prop := s x

def empty : MySet α := fun _ => False

def univ : MySet α := fun _ => True

def subset (s t : MySet α) : Prop := ∀ x, s x → t x

def union (s t : MySet α) : MySet α := fun x => s x ∨ t x

def inter (s t : MySet α) : MySet α := fun x => s x ∧ t x

def compl (s : MySet α) : MySet α := fun x => ¬ s x

def sdiff (s t : MySet α) : MySet α := fun x => s x ∧ ¬ t x

def powerset (s : MySet α) : MySet α → Prop := fun t => subset t s

end MySet`;

/** 逻辑游戏基础前导：命题与谓词逻辑直接使用 Lean 4.36.0 Init。 */
export const LOGIC_BASE_PRELUDE = `-- Logic Game prelude: Lean 4.36.0 Init only.`;

/** 为指定关卡构建隐藏前导：基础前导 + 之前每一关的 axiom 签名。 */
export const buildGamePrelude = (
  basePrelude: string,
  levels: readonly GameLevel[],
  levelSlug: string,
): string => {
  const targetIndex = levels.findIndex((level) => level.slug === levelSlug);
  const prior = targetIndex > 0 ? levels.slice(0, targetIndex) : [];
  if (prior.length === 0) return basePrelude;
  return `${basePrelude}\n\n${prior.map((level) => level.preludeTheorem).join('\n')}`;
};
