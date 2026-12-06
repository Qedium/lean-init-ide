/**
 * 自然数与多游戏 Goal 面板「小白直觉模式」纯前端规则翻译器：
 * - 零延迟、零网络请求，把 Lean 4 的对象、已知条件、分支与 ⊢ 目标实时翻成通俗中/英文；
 * - UI 侧在每条直觉说明下方以小号淡字保留原始 Lean 符号，帮助学习者自然过渡到专业记法。
 */
import type { Locale } from './i18n/core';
import type { ParsedSubgoalCard } from './nng-typewriter';

export type GoalDisplayMode = 'plain' | 'lean';

export type PlainGoalItem = {
  readonly plain: string;
  readonly raw: string;
};

export type PlainGoalCard = {
  readonly caseBanner?: PlainGoalItem;
  readonly objects: readonly PlainGoalItem[];
  readonly assumptions: readonly PlainGoalItem[];
  readonly target: PlainGoalItem;
};

const GOAL_MODE_STORAGE_KEY = 'lean-nng-goal-mode';

export const readGoalDisplayMode = (): GoalDisplayMode => {
  try {
    return localStorage.getItem(GOAL_MODE_STORAGE_KEY) === 'lean' ? 'lean' : 'plain';
  } catch {
    return 'plain';
  }
};

export const writeGoalDisplayMode = (mode: GoalDisplayMode): void => {
  try {
    localStorage.setItem(GOAL_MODE_STORAGE_KEY, mode);
  } catch {
    // 无痕/受限存储环境静默降级为会话内状态
  }
};

const splitDecl = (line: string): { names: string; typeExpr: string } | null => {
  const idx = line.indexOf(':');
  if (idx <= 0) return null;
  const names = line.slice(0, idx).trim();
  const typeExpr = line.slice(idx + 1).trim();
  if (!names || !typeExpr) return null;
  return { names, typeExpr };
};

const translateCaseHeading = (caseName: string, locale: Locale): string => {
  const clean = caseName.replace(/^case\s+/i, '').trim();
  if (/^(?:zero|0)\b/i.test(clean)) {
    return locale === 'zh'
      ? '分支一：当数值为 0 时（归纳起点 / 基例）'
      : 'Base case: when the number is 0';
  }
  if (/^succ\b/i.test(clean)) {
    return locale === 'zh'
      ? '分支二：递推步骤（假设前一项成立，推下一项 succ）'
      : 'Inductive step: assuming it holds for d, prove it for succ d';
  }
  if (/^inl\b/i.test(clean)) {
    return locale === 'zh' ? '左分支情况（假设左半边成立）' : 'Left branch case';
  }
  if (/^inr\b/i.test(clean)) {
    return locale === 'zh' ? '右分支情况（假设右半边成立）' : 'Right branch case';
  }
  return locale === 'zh' ? `当前分支：${clean}` : `Current branch: ${clean}`;
};

const translateObjectLine = (raw: string, locale: Locale): string => {
  const parsed = splitDecl(raw);
  if (!parsed) return raw;
  const vars = parsed.names.split(/\s+/).filter(Boolean).join(', ');
  const t = parsed.typeExpr;
  if (/^(?:ℕ|Nat|MyNat)$/.test(t)) {
    return locale === 'zh' ? `已知变量 ${vars} 是自然数` : `Given natural number(s) ${vars}`;
  }
  if (/^Set\b/.test(t)) {
    return locale === 'zh' ? `已知集合 ${vars}` : `Given set(s) ${vars}`;
  }
  if (/^Prop$/.test(t)) {
    return locale === 'zh' ? `已知命题 ${vars}` : `Given proposition(s) ${vars}`;
  }
  if (/^Type\b/.test(t)) {
    return locale === 'zh' ? `已知类型 ${vars}` : `Given type(s) ${vars}`;
  }
  return locale === 'zh' ? `已知变量 ${vars}（类型为 ${t}）` : `Given ${vars} of type ${t}`;
};

const translateAssumptionLine = (raw: string, locale: Locale): string => {
  const parsed = splitDecl(raw);
  if (!parsed) return raw;
  const { names, typeExpr } = parsed;

  if (typeExpr.includes('↔')) {
    return locale === 'zh'
      ? `已知双向等价 ${names}：${typeExpr}`
      : `Known equivalence ${names}: ${typeExpr}`;
  }
  if (typeExpr.includes('→')) {
    const [lhs, rhs] = typeExpr.split('→').map((s) => s.trim());
    if (lhs && rhs) {
      return locale === 'zh'
        ? `已知推导规则 ${names}：只要有 ${lhs}，就能推出 ${rhs}`
        : `Known rule ${names}: if ${lhs}, then ${rhs}`;
    }
  }
  if (typeExpr.startsWith('∀')) {
    return locale === 'zh'
      ? `已知全称事实 ${names}：对任意取值都成立（${typeExpr}）`
      : `Known universal fact ${names}: ${typeExpr}`;
  }
  if (typeExpr.startsWith('∃')) {
    return locale === 'zh'
      ? `已知存在事实 ${names}：存在满足条件的见证（${typeExpr}）`
      : `Known existential fact ${names}: ${typeExpr}`;
  }
  if (typeExpr.includes('∧')) {
    return locale === 'zh'
      ? `已知同时成立 ${names}：${typeExpr}`
      : `Known conjunction ${names}: ${typeExpr}`;
  }
  if (typeExpr.includes('∨')) {
    return locale === 'zh'
      ? `已知二选一成立 ${names}：${typeExpr}`
      : `Known disjunction ${names}: ${typeExpr}`;
  }
  if (typeExpr.includes('≠')) {
    return locale === 'zh'
      ? `已知不等关系 ${names}：${typeExpr}`
      : `Known inequality ${names}: ${typeExpr}`;
  }
  if (typeExpr.includes('≤')) {
    return locale === 'zh'
      ? `已知大小关系 ${names}：${typeExpr}`
      : `Known order relation ${names}: ${typeExpr}`;
  }
  if (typeExpr.startsWith('¬')) {
    return locale === 'zh'
      ? `已知否定条件 ${names}：${typeExpr.slice(1).trim()} 不成立`
      : `Known negation ${names}: ${typeExpr.slice(1).trim()} is false`;
  }
  if (typeExpr.includes('=')) {
    return locale === 'zh'
      ? `手里有已知等式 ${names}：${typeExpr}（可用 rw [${names}] 替换）`
      : `Known equality ${names}: ${typeExpr} (use rw [${names}])`;
  }
  return locale === 'zh'
    ? `已知条件 ${names}：${typeExpr}`
    : `Known assumption ${names}: ${typeExpr}`;
};

const translateTargetExpr = (target: string, locale: Locale): string => {
  const clean = target.trim();
  if (!clean) return '';
  if (clean === 'False') {
    return locale === 'zh' ? '当前需要证明：推导出矛盾（False）' : 'Prove a contradiction (False)';
  }
  if (clean === 'True') {
    return locale === 'zh'
      ? '当前需要证明：恒真命题 True（可直接用 trivial）'
      : 'Prove True (try trivial)';
  }
  if (clean.startsWith('∀')) {
    return locale === 'zh'
      ? `当前需要证明：对所有取值都成立（可先用 intro 引入变量）—— ${clean}`
      : `Prove for all values (try intro): ${clean}`;
  }
  if (clean.startsWith('∃')) {
    return locale === 'zh'
      ? `当前需要证明：找出一个具体例子满足条件（可用 use 提供见证）—— ${clean}`
      : `Prove existence by giving a witness (try use): ${clean}`;
  }
  if (clean.includes('↔')) {
    return locale === 'zh'
      ? `当前需要证明两边互相等价（可用 constructor 拆成两个方向）：${clean}`
      : `Prove bidirectional equivalence (try constructor): ${clean}`;
  }
  if (clean.includes('→')) {
    const idx = clean.indexOf('→');
    const lhs = clean.slice(0, idx).trim();
    const rhs = clean.slice(idx + 1).trim();
    return locale === 'zh'
      ? `当前需要证明：假设 ${lhs}，推出 ${rhs}（可先用 intro 引入前提）`
      : `Prove that ${lhs} implies ${rhs} (try intro)`;
  }
  if (clean.includes('∧')) {
    return locale === 'zh'
      ? `当前需要证明左右两边同时成立（可用 constructor 拆开）：${clean}`
      : `Prove both sides hold (try constructor): ${clean}`;
  }
  if (clean.includes('∨')) {
    return locale === 'zh'
      ? `当前需要证明左右至少一个成立（可用 left / right 选一支）：${clean}`
      : `Prove at least one branch holds (try left / right): ${clean}`;
  }
  if (clean.includes('≠')) {
    const [lhs, rhs] = clean.split('≠').map((s) => s.trim());
    return locale === 'zh'
      ? `当前需要证明：${lhs} 不等于 ${rhs}`
      : `Prove that ${lhs} is not equal to ${rhs}`;
  }
  if (clean.includes('≤')) {
    const [lhs, rhs] = clean.split('≤').map((s) => s.trim());
    return locale === 'zh'
      ? `当前需要证明：${lhs} 小于等于 ${rhs}`
      : `Prove that ${lhs} is less than or equal to ${rhs}`;
  }
  if (clean.includes('=')) {
    const idx = clean.indexOf('=');
    const lhs = clean.slice(0, idx).trim();
    const rhs = clean.slice(idx + 1).trim();
    return locale === 'zh'
      ? `当前需要证明：左边 ${lhs} 等于右边 ${rhs}`
      : `Prove that ${lhs} equals ${rhs}`;
  }
  return locale === 'zh' ? `当前需要证明：${clean}` : `Prove: ${clean}`;
};

/** 将解析后的单个 Goal 卡片翻译为「小白直觉模式」结构化条目（附原始 Lean 符号）。 */
export const translateGoalCardToPlain = (
  card: ParsedSubgoalCard,
  locale: Locale,
): PlainGoalCard => ({
  ...(card.caseName
    ? {
        caseBanner: {
          plain: translateCaseHeading(card.caseName, locale),
          raw: card.caseName,
        },
      }
    : {}),
  objects: card.objects.map((raw) => ({ plain: translateObjectLine(raw, locale), raw })),
  assumptions: card.assumptions.map((raw) => ({
    plain: translateAssumptionLine(raw, locale),
    raw,
  })),
  target: {
    plain: translateTargetExpr(card.target, locale),
    raw: card.target,
  },
});
