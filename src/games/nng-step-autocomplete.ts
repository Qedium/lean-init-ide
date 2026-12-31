/**
 * 自然数与多游戏单步输入框轻量自动补全（Autocomplete）引擎：
 * - 在 `rw [...]` / `nth_rewrite k [...]` / `simp [...]` 括号内自动提示本关已解锁定理及集合论/逻辑常用引理；
 * - 在 `exact ...` / `apply ...` 参数位自动提示本关已解锁定理与集合论/逻辑核心构造子/公理；
 * - 在行首输入战术前缀时自动提示本关允许战术（含集合论 `funext`/`propext`、逻辑允许战术等），补全 `rw` 时自动补齐 `rw []` 并把光标落入括号内；
 * - 纯函数设计，零 DOM 耦合，便于单元测试全覆盖。
 */
import type { LocalizedText } from '../i18n/core/types';
import type { Locale } from '../i18n/core';
import { getLemmaDoc } from './nng-lemma-docs';
import type { GameId, GameLevelEntry, NngTacticId } from './nng-level-types';
import { getTacticInspectorDoc } from './nng-tactic-docs';

export type StepCompletionItem = {
  readonly kind: 'tactic' | 'lemma';
  readonly label: string;
  readonly detail: string;
  readonly nextValue: string;
  readonly nextCaret: number;
};

type ExtraTacticCompletion = {
  readonly id: NngTacticId;
  readonly label: string;
  readonly insertSnippet: string;
  readonly cursorOffset?: number;
  readonly summary: LocalizedText;
};

type ScopedLemmaEntry = {
  readonly name: string;
  readonly sig: string;
};

const BRACKET_CONTEXT_RE = /^(?:(?:repeat\s+)?(?:rw|nth_rewrite\s+\d+|simp)\s*\[)([^\]]*)$/;
const TERM_ARG_CONTEXT_RE = /^(?:exact|apply)\s+([A-Za-z0-9_.']*)$/;

/** 逻辑游戏在 allowedTactics 内允许时的补充候选（按 level.allowedTactics 严格过滤）。 */
const GAME_EXTRA_TACTIC_IDS: Readonly<Partial<Record<GameId, readonly NngTacticId[]>>> = {
  logic: ['left', 'right', 'by_contra', 'exfalso', 'assumption', 'contradiction', 'tauto'],
};

/** 集合论游戏在纯 Init 下实际存在的外延性起手（替换不存在的 Mathlib `ext x`）。 */
const GAME_CUSTOM_TACTICS: Readonly<Partial<Record<GameId, readonly ExtraTacticCompletion[]>>> = {
  'set-theory': [
    {
      id: 'funext',
      label: 'funext',
      insertSnippet: 'funext x',
      cursorOffset: 8,
      summary: {
        zh: '函数外延性：把函数/集合等式 f = g 归约到对任意元素 x 证明 f x = g x。',
        en: 'Function extensionality: reduce f = g to proving f x = g x for arbitrary x.',
      },
    },
    {
      id: 'propext',
      label: 'propext',
      insertSnippet: 'apply propext',
      cursorOffset: 13,
      summary: {
        zh: '命题外延性：把命题等式 P = Q 归约到双向等价 P ↔ Q。',
        en: 'Propositional extensionality: reduce P = Q to proving P ↔ Q.',
      },
    },
  ],
};

/** 集合论 / 逻辑游戏常用的核心引理与构造子（严格限定于 SET_THEORY_BASE_PRELUDE 与 Lean 4 Init 实际存在的声明）。 */
const GAME_SCOPED_LEMMAS: Readonly<Partial<Record<GameId, readonly ScopedLemmaEntry[]>>> = {
  'set-theory': [
    { name: 'MySet.mem', sig: 's x' },
    { name: 'MySet.empty', sig: 'fun _ => False' },
    { name: 'MySet.univ', sig: 'fun _ => True' },
    { name: 'MySet.subset', sig: '∀ x, s x → t x' },
    { name: 'MySet.union', sig: 'fun x => s x ∨ t x' },
    { name: 'MySet.inter', sig: 'fun x => s x ∧ t x' },
    { name: 'MySet.compl', sig: 'fun x => ¬ s x' },
    { name: 'MySet.sdiff', sig: 'fun x => s x ∧ ¬ t x' },
    { name: 'MySet.powerset', sig: 'fun t => MySet.subset t s' },
    { name: 'And.intro', sig: 'P → Q → P ∧ Q' },
    { name: 'Or.inl', sig: 'P → P ∨ Q' },
    { name: 'Or.inr', sig: 'Q → P ∨ Q' },
    { name: 'Iff.intro', sig: '(P → Q) → (Q → P) → (P ↔ Q)' },
    { name: 'Iff.rfl', sig: 'P ↔ P' },
    { name: 'False.elim', sig: 'False → P' },
    { name: 'Classical.em', sig: 'P ∨ ¬ P' },
    { name: 'Classical.byContradiction', sig: '(¬ P → False) → P' },
    { name: 'funext', sig: '(∀ x, f x = g x) → f = g' },
    { name: 'propext', sig: '(P ↔ Q) → P = Q' },
  ],
  logic: [
    { name: 'And.intro', sig: 'P → Q → P ∧ Q' },
    { name: 'Or.inl', sig: 'P → P ∨ Q' },
    { name: 'Or.inr', sig: 'Q → P ∨ Q' },
    { name: 'Iff.intro', sig: '(P → Q) → (Q → P) → (P ↔ Q)' },
    { name: 'Iff.rfl', sig: 'P ↔ P' },
    { name: 'False.elim', sig: 'False → P' },
    { name: 'absurd', sig: 'P → ¬ P → Q' },
    { name: 'Classical.em', sig: 'P ∨ ¬ P' },
    { name: 'Classical.byContradiction', sig: '(¬ P → False) → P' },
    { name: 'Exists.intro', sig: '∀ w, P w → ∃ x, P x' },
  ],
};

const scoreMatch = (candidate: string, query: string): number => {
  if (!query) return 1;
  const lower = candidate.toLowerCase();
  if (lower === query) return 0;
  if (lower.startsWith(query)) return 1;
  if (lower.includes(query)) return 2;
  return 99;
};

const collectLemmaCandidates = (
  level: Pick<GameLevelEntry, 'unlockedLemmas'> & Partial<Pick<GameLevelEntry, 'game'>>,
): Array<{ name: string; detail: string }> => {
  const seen = new Set<string>();
  const result: Array<{ name: string; detail: string }> = [];

  for (const lemma of level.unlockedLemmas) {
    if (seen.has(lemma)) continue;
    seen.add(lemma);
    result.push({ name: lemma, detail: getLemmaDoc(lemma).sig });
  }

  const scoped = level.game ? (GAME_SCOPED_LEMMAS[level.game] ?? []) : [];
  for (const entry of scoped) {
    if (seen.has(entry.name)) continue;
    seen.add(entry.name);
    result.push({ name: entry.name, detail: entry.sig });
  }

  return result;
};

/**
 * 根据单步输入框当前内容与光标位置，生成最多 `limit` 条自动补全候选。
 */
export const suggestStepCompletions = (
  inputValue: string,
  caretPos: number,
  level: Pick<GameLevelEntry, 'allowedTactics' | 'unlockedLemmas' | 'quickChips'> &
    Partial<Pick<GameLevelEntry, 'game'>>,
  locale: Locale,
  limit = 6,
): StepCompletionItem[] => {
  const safeCaret = Math.max(0, Math.min(caretPos, inputValue.length));
  const before = inputValue.slice(0, safeCaret);
  const after = inputValue.slice(safeCaret);
  const trimmedBefore = before.trimStart();

  // 场景 1：光标位于 `rw [...]` / `nth_rewrite 1 [...]` / `simp [...]` 的方括号内部
  const bracketMatch = BRACKET_CONTEXT_RE.exec(trimmedBefore);
  if (bracketMatch) {
    const inside = bracketMatch[1] ?? '';
    const lastComma = inside.lastIndexOf(',');
    const activeSegment = lastComma >= 0 ? inside.slice(lastComma + 1) : inside;
    const tokenMatch = /^(\s*(?:←\s*)?)([A-Za-z0-9_.']*)$/.exec(activeSegment);
    if (!tokenMatch) return [];

    const leadingPrefix = tokenMatch[1] ?? '';
    const queryRaw = tokenMatch[2] ?? '';
    const query = queryRaw.toLowerCase();
    const prefixBeforeToken = before.slice(0, before.length - queryRaw.length);
    const afterLine = after.split(/\r?\n/, 1)[0] ?? '';
    const closeIdx = afterLine.indexOf(']');
    const openIdx = afterLine.indexOf('[');
    const hasClosingBracket = closeIdx >= 0 && (openIdx < 0 || closeIdx < openIdx);

    const candidates = collectLemmaCandidates(level)
      .map((entry) => ({ ...entry, rank: scoreMatch(entry.name, query) }))
      .filter((item) => item.rank < 99)
      .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
      .slice(0, limit);

    return candidates.map(({ name, detail }) => {
      const inserted = `${prefixBeforeToken}${name}${hasClosingBracket ? '' : ']'}${after}`;
      const nextCaret = hasClosingBracket
        ? prefixBeforeToken.length + name.length
        : prefixBeforeToken.length + name.length + 1;
      void leadingPrefix;
      return {
        kind: 'lemma',
        label: name,
        detail,
        nextValue: inserted,
        nextCaret,
      };
    });
  }

  // 场景 2：光标位于 `exact ...` / `apply ...` 的引理或构造子参数位置
  const termArgMatch = TERM_ARG_CONTEXT_RE.exec(trimmedBefore);
  if (termArgMatch) {
    const queryRaw = termArgMatch[1] ?? '';
    const query = queryRaw.toLowerCase();
    const prefixBeforeToken = before.slice(0, before.length - queryRaw.length);

    const candidates = collectLemmaCandidates(level)
      .map((entry) => ({ ...entry, rank: scoreMatch(entry.name, query) }))
      .filter((item) => item.rank < 99)
      .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
      .slice(0, limit);

    return candidates.map(({ name, detail }) => ({
      kind: 'lemma',
      label: name,
      detail,
      nextValue: `${prefixBeforeToken}${name}${after}`,
      nextCaret: prefixBeforeToken.length + name.length,
    }));
  }

  // 场景 3：光标处于行首第一个战术词元（尚未输入空格或方括号）
  if (!trimmedBefore || /[\s[\]]/.test(trimmedBefore)) return [];
  const query = trimmedBefore.toLowerCase();
  const leadingSpaces = before.slice(0, before.length - trimmedBefore.length);

  const items: Array<{ item: StepCompletionItem; rank: number }> = [];
  const seenLabels = new Set<string>();
  const allowedSet = new Set(level.allowedTactics);

  const pushTacticId = (tac: NngTacticId) => {
    const label = tac === 'rw_rev' ? 'rw [← ...]' : tac;
    if (seenLabels.has(label)) return;
    seenLabels.add(label);

    const matchTarget = tac === 'rw_rev' ? 'rw_rev' : tac;
    const rank = Math.min(scoreMatch(matchTarget, query), scoreMatch(label, query));
    if (rank >= 99) return;

    const doc = getTacticInspectorDoc(tac, level);
    const nextValue = `${leadingSpaces}${doc.insertSnippet}${after}`;
    const nextCaret = leadingSpaces.length + (doc.cursorOffset ?? doc.insertSnippet.length);

    items.push({
      rank,
      item: {
        kind: 'tactic',
        label,
        detail: doc.summary[locale],
        nextValue,
        nextCaret,
      },
    });
  };

  if (level.game) {
    for (const custom of GAME_CUSTOM_TACTICS[level.game] ?? []) {
      if (!allowedSet.has(custom.id) || seenLabels.has(custom.label)) continue;
      seenLabels.add(custom.label);
      const rank = scoreMatch(custom.label, query);
      if (rank >= 99) continue;
      const nextValue = `${leadingSpaces}${custom.insertSnippet}${after}`;
      const nextCaret = leadingSpaces.length + (custom.cursorOffset ?? custom.insertSnippet.length);
      items.push({
        rank,
        item: {
          kind: 'tactic',
          label: custom.label,
          detail: custom.summary[locale],
          nextValue,
          nextCaret,
        },
      });
    }
  }

  for (const tac of level.allowedTactics) {
    pushTacticId(tac);
  }

  if (level.game) {
    for (const extraId of GAME_EXTRA_TACTIC_IDS[level.game] ?? []) {
      if (!allowedSet.has(extraId)) continue;
      pushTacticId(extraId);
    }
  }

  return items
    .sort((a, b) => a.rank - b.rank || a.item.label.localeCompare(b.item.label))
    .slice(0, limit)
    .map((entry) => entry.item);
};
