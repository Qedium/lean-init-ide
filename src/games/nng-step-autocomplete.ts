/**
 * 自然数与多游戏单步输入框轻量自动补全（Autocomplete）引擎：
 * - 在 `rw [...]` / `nth_rewrite k [...]` / `simp [...]` 括号内自动提示本关已解锁定理；
 * - 在行首输入战术前缀时自动提示本关允许战术，补全 `rw` 时自动补齐 `rw []` 并把光标落入括号内；
 * - 纯函数设计，零 DOM 耦合，便于单元测试全覆盖。
 */
import type { Locale } from '../i18n/core';
import { getLemmaDoc } from './nng-lemma-docs';
import type { GameLevelEntry } from './nng-level-types';
import { getTacticInspectorDoc } from './nng-tactic-docs';

export type StepCompletionItem = {
  readonly kind: 'tactic' | 'lemma';
  readonly label: string;
  readonly detail: string;
  readonly nextValue: string;
  readonly nextCaret: number;
};

const BRACKET_CONTEXT_RE = /^(?:(?:repeat\s+)?(?:rw|nth_rewrite\s+\d+|simp)\s*\[)([^\]]*)$/;

const scoreMatch = (candidate: string, query: string): number => {
  if (!query) return 1;
  const lower = candidate.toLowerCase();
  if (lower === query) return 0;
  if (lower.startsWith(query)) return 1;
  if (lower.includes(query)) return 2;
  return 99;
};

/**
 * 根据单步输入框当前内容与光标位置，生成最多 `limit` 条自动补全候选。
 */
export const suggestStepCompletions = (
  inputValue: string,
  caretPos: number,
  level: Pick<GameLevelEntry, 'allowedTactics' | 'unlockedLemmas' | 'quickChips'>,
  locale: Locale,
  limit = 6,
): StepCompletionItem[] => {
  const safeCaret = Math.max(0, Math.min(caretPos, inputValue.length));
  const before = inputValue.slice(0, safeCaret);
  const after = inputValue.slice(safeCaret);

  // 场景 1：光标位于 `rw [...]` / `nth_rewrite 1 [...]` / `simp [...]` 的方括号内部
  const bracketMatch = BRACKET_CONTEXT_RE.exec(before.trimStart());
  if (bracketMatch) {
    const inside = bracketMatch[1] ?? '';
    const lastComma = inside.lastIndexOf(',');
    const activeSegment = lastComma >= 0 ? inside.slice(lastComma + 1) : inside;
    const tokenMatch = /^(\s*(?:←\s*)?)([A-Za-z0-9_']*)$/.exec(activeSegment);
    if (!tokenMatch) return [];

    const leadingPrefix = tokenMatch[1] ?? '';
    const queryRaw = tokenMatch[2] ?? '';
    const query = queryRaw.toLowerCase();
    const prefixBeforeToken = before.slice(0, before.length - queryRaw.length);
    const hasClosingBracket = after.trimStart().startsWith(']');

    const candidates = level.unlockedLemmas
      .map((lemma) => ({ lemma, rank: scoreMatch(lemma, query) }))
      .filter((item) => item.rank < 99)
      .sort((a, b) => a.rank - b.rank || a.lemma.localeCompare(b.lemma))
      .slice(0, limit);

    return candidates.map(({ lemma }) => {
      const doc = getLemmaDoc(lemma);
      const inserted = `${prefixBeforeToken}${lemma}${hasClosingBracket ? '' : ']'}${after}`;
      const nextCaret = hasClosingBracket
        ? prefixBeforeToken.length + lemma.length
        : prefixBeforeToken.length + lemma.length + 1;
      void leadingPrefix;
      return {
        kind: 'lemma',
        label: lemma,
        detail: doc.sig,
        nextValue: inserted,
        nextCaret,
      };
    });
  }

  // 场景 2：光标处于行首第一个战术词元（尚未输入空格或方括号）
  const trimmedBefore = before.trimStart();
  if (!trimmedBefore || /[\s[\]]/.test(trimmedBefore)) return [];
  const query = trimmedBefore.toLowerCase();

  const items: Array<{ item: StepCompletionItem; rank: number }> = [];
  for (const tac of level.allowedTactics) {
    const label = tac === 'rw_rev' ? 'rw [← ...]' : tac;
    const matchTarget = tac === 'rw_rev' ? 'rw_rev' : tac;
    const rank = Math.min(scoreMatch(matchTarget, query), scoreMatch(label, query));
    if (rank >= 99) continue;

    const doc = getTacticInspectorDoc(tac, level);
    const leadingSpaces = before.slice(0, before.length - trimmedBefore.length);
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
  }

  return items
    .sort((a, b) => a.rank - b.rank || a.item.label.localeCompare(b.item.label))
    .slice(0, limit)
    .map((entry) => entry.item);
};
