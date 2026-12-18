/**
 * 自然数与多游戏 Goal 面板「小白直觉模式」纯前端规则翻译器：
 * - 零延迟、零网络请求，把 Lean 4 的对象、已知条件、分支与 ⊢ 目标实时翻成通俗中/英文；
 * - UI 侧在每条直觉说明下方以小号淡字保留原始 Lean 符号，帮助学习者自然过渡到专业记法。
 */
import type { Locale } from '../i18n/core';
import { isZhLocale } from '../i18n/locale-meta';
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
    return isZhLocale(locale)
      ? '分支一：当数值为 0 时（归纳起点 / 基例）'
      : 'Base case: when the number is 0';
  }
  if (/^succ\b/i.test(clean)) {
    return isZhLocale(locale)
      ? '分支二：递推步骤（假设前一项成立，推下一项 succ）'
      : 'Inductive step: assuming it holds for d, prove it for succ d';
  }
  if (/^inl\b/i.test(clean)) {
    return isZhLocale(locale) ? '左分支情况（假设左半边成立）' : 'Left branch case';
  }
  if (/^inr\b/i.test(clean)) {
    return isZhLocale(locale) ? '右分支情况（假设右半边成立）' : 'Right branch case';
  }
  return isZhLocale(locale) ? `当前分支：${clean}` : `Current branch: ${clean}`;
};

const translateObjectLine = (raw: string, locale: Locale): string => {
  const parsed = splitDecl(raw);
  if (!parsed) return raw;
  const vars = parsed.names.split(/\s+/).filter(Boolean).join(', ');
  const t = parsed.typeExpr;
  if (/^(?:ℕ|Nat|MyNat)$/.test(t)) {
    return isZhLocale(locale) ? `已知变量 ${vars} 是自然数` : `Given natural number(s) ${vars}`;
  }
  if (/^(?:Set|MySet)\b/.test(t)) {
    return isZhLocale(locale) ? `已知集合 ${vars}` : `Given set(s) ${vars}`;
  }
  if (/^Prop$/.test(t)) {
    return isZhLocale(locale) ? `已知命题 ${vars}` : `Given proposition(s) ${vars}`;
  }
  if (/^Type\b/.test(t)) {
    return isZhLocale(locale) ? `已知类型 ${vars}` : `Given type(s) ${vars}`;
  }
  return isZhLocale(locale) ? `已知变量 ${vars}（类型为 ${t}）` : `Given ${vars} of type ${t}`;
};

const openDelimiters = new Map([
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
  ['⟨', '⟩'],
  ['«', '»'],
]);
const closeDelimiters = new Set(openDelimiters.values());

/** Find operator positions outside Lean delimiters, including quoted identifiers and strings. */
const topLevelCharacters = (expr: string): number[] | null => {
  const positions: number[] = [];
  const stack: string[] = [];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr.charAt(i);
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (stack.at(-1) === '»') {
      if (ch === '»') stack.pop();
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    const close = openDelimiters.get(ch);
    if (close) stack.push(close);
    else if (closeDelimiters.has(ch)) {
      if (stack.pop() !== ch) return null;
    } else if (stack.length === 0) positions.push(i);
  }
  return stack.length === 0 && !inString ? positions : null;
};

const splitOperator = (
  expr: string,
  operator: string,
  fromRight = false,
): readonly [string, string] | null => {
  const positions = topLevelCharacters(expr);
  const match = (index: number): boolean => expr.charAt(index) === operator;
  const index = fromRight ? positions?.filter(match).at(-1) : positions?.find(match);
  if (index === undefined) return null;
  const lhs = expr.slice(0, index).trim();
  const rhs = expr.slice(index + 1).trim();
  return lhs && rhs ? [lhs, rhs] : null;
};

const isParenthesized = (expr: string): boolean =>
  expr.startsWith('(') && expr.endsWith(')') && topLevelCharacters(expr.slice(1, -1)) !== null;

const ungroup = (expr: string): string => {
  while (isParenthesized(expr)) expr = expr.slice(1, -1).trim();
  return expr;
};

const splitApplication = (expr: string): string[] => {
  const positions = topLevelCharacters(expr);
  if (!positions) return [];
  const args: string[] = [];
  let start = 0;
  for (const pos of positions) {
    if (!/\s/.test(expr.charAt(pos))) continue;
    if (pos > start) args.push(expr.slice(start, pos));
    start = pos + 1;
  }
  if (start < expr.length) args.push(expr.slice(start));
  return args;
};

const describeBinarySet = (
  operator: '∪' | '∩',
  lhs: string,
  rhs: string,
  locale: Locale,
): string => {
  if (operator === '∪') {
    return isZhLocale(locale) ? `${lhs} 与 ${rhs} 的并集` : `the union of ${lhs} and ${rhs}`;
  }
  return isZhLocale(locale) ? `${lhs} 与 ${rhs} 的交集` : `the intersection of ${lhs} and ${rhs}`;
};

const describeComplement = (base: string, locale: Locale): string =>
  isZhLocale(locale) ? `${base} 的补集` : `the complement of ${base}`;

const describeSet = (expr: string, locale: Locale): string => {
  if (expr === '∅' || expr === 'MySet.empty') return isZhLocale(locale) ? '空集' : 'the empty set';
  if (isParenthesized(expr)) return `(${describeSet(expr.slice(1, -1).trim(), locale)})`;
  for (const operator of ['∪', '∩'] as const) {
    const parts = splitOperator(expr, operator, true);
    if (!parts) continue;
    return describeBinarySet(
      operator,
      describeSet(parts[0], locale),
      describeSet(parts[1], locale),
      locale,
    );
  }
  if (expr.endsWith('ᶜ') && topLevelCharacters(expr)?.includes(expr.length - 1)) {
    const base = describeSet(expr.slice(0, -1).trim(), locale);
    if (base) return describeComplement(base, locale);
  }
  const [head, a, b, ...rest] = splitApplication(expr);
  if (a && b && rest.length === 0 && (head === 'MySet.union' || head === 'MySet.inter')) {
    return describeBinarySet(
      head === 'MySet.union' ? '∪' : '∩',
      describeSet(a, locale),
      describeSet(b, locale),
      locale,
    );
  }
  if (head === 'MySet.compl' && a && !b) return describeComplement(describeSet(a, locale), locale);
  return expr;
};

const describeSetRelation = (
  expr: string,
  locale: Locale,
  setNames: ReadonlySet<string>,
): string | null => {
  if (['↔', '→', '∨', '∧', '≠', '≤'].some((op) => splitOperator(expr, op))) return null;
  const membership = (value: string, set: string): string =>
    isZhLocale(locale) ? `${value} 属于 ${set}` : `${value} is an element of ${set}`;
  const subset = (lhs: string, rhs: string): string =>
    isZhLocale(locale) ? `${lhs} 是 ${rhs} 的子集` : `${lhs} is a subset of ${rhs}`;
  for (const operator of ['∈', '⊆', '=']) {
    const parts = splitOperator(expr, operator);
    if (!parts) continue;
    const [lhs, rhs] = parts;
    const left = operator === '∈' ? lhs : describeSet(lhs, locale);
    const right = describeSet(rhs, locale);
    if (operator === '∈') return membership(left, right);
    if (operator === '⊆') return subset(left, right);
    if (left !== lhs || right !== rhs)
      return isZhLocale(locale) ? `${left} 等于 ${right}` : `${left} equals ${right}`;
    return null;
  }
  // Set Theory Game's Init-only definitions print as MySet applications.
  const [head, a, b, c, ...rest] = splitApplication(expr);
  if (head === 'MySet.subset' && a && b && !c)
    return subset(describeSet(a, locale), describeSet(b, locale));
  if ((head === 'MySet.union' || head === 'MySet.inter') && a && b && c && rest.length === 0) {
    return membership(c, describeSet(`${head} ${a} ${b}`, locale));
  }
  if (head === 'MySet.compl' && a && b && !c) {
    return membership(b, describeComplement(describeSet(a, locale), locale));
  }
  if (head && a && !b && (head === 'MySet.empty' || setNames.has(head))) {
    return membership(a, describeSet(head, locale));
  }
  return null;
};

const translateAssumptionLine = (
  raw: string,
  locale: Locale,
  setNames: ReadonlySet<string>,
): string => {
  const parsed = splitDecl(raw);
  if (!parsed) return raw;
  const { names } = parsed;
  const typeExpr = ungroup(parsed.typeExpr);

  if (typeExpr.startsWith('∀')) {
    return isZhLocale(locale)
      ? `已知全称事实 ${names}：对任意取值都成立（${typeExpr}）`
      : `Known universal fact ${names}: ${typeExpr}`;
  }
  if (typeExpr.startsWith('∃')) {
    return isZhLocale(locale)
      ? `已知存在事实 ${names}：存在满足条件的见证（${typeExpr}）`
      : `Known existential fact ${names}: ${typeExpr}`;
  }
  if (splitOperator(typeExpr, '↔')) {
    return isZhLocale(locale)
      ? `已知双向等价 ${names}：${typeExpr}`
      : `Known equivalence ${names}: ${typeExpr}`;
  }
  const implication = splitOperator(typeExpr, '→');
  if (implication) {
    const [lhs, rhs] = implication;
    if (lhs && rhs) {
      return isZhLocale(locale)
        ? `已知推导规则 ${names}：只要有 ${lhs}，就能推出 ${rhs}`
        : `Known rule ${names}: if ${lhs}, then ${rhs}`;
    }
  }
  if (splitOperator(typeExpr, '∨')) {
    return isZhLocale(locale)
      ? `已知二选一成立 ${names}：${typeExpr}`
      : `Known disjunction ${names}: ${typeExpr}`;
  }

  if (splitOperator(typeExpr, '∧')) {
    return isZhLocale(locale)
      ? `已知同时成立 ${names}：${typeExpr}`
      : `Known conjunction ${names}: ${typeExpr}`;
  }
  if (splitOperator(typeExpr, '≠')) {
    return isZhLocale(locale)
      ? `已知不等关系 ${names}：${typeExpr}`
      : `Known inequality ${names}: ${typeExpr}`;
  }
  if (splitOperator(typeExpr, '≤')) {
    return isZhLocale(locale)
      ? `已知大小关系 ${names}：${typeExpr}`
      : `Known order relation ${names}: ${typeExpr}`;
  }
  if (typeExpr.startsWith('¬')) {
    return isZhLocale(locale)
      ? `已知否定条件 ${names}：${typeExpr.slice(1).trim()} 不成立`
      : `Known negation ${names}: ${typeExpr.slice(1).trim()} is false`;
  }
  const setRelation = describeSetRelation(typeExpr, locale, setNames);
  if (setRelation) {
    return isZhLocale(locale)
      ? `已知集合关系 ${names}：${setRelation}`
      : `Known set relation ${names}: ${setRelation}`;
  }
  if (splitOperator(typeExpr, '=')) {
    return isZhLocale(locale)
      ? `手里有已知等式 ${names}：${typeExpr}（可用 rw [${names}] 替换）`
      : `Known equality ${names}: ${typeExpr} (use rw [${names}])`;
  }
  return isZhLocale(locale)
    ? `已知条件 ${names}：${typeExpr}`
    : `Known assumption ${names}: ${typeExpr}`;
};

const translateTargetExpr = (
  target: string,
  locale: Locale,
  setNames: ReadonlySet<string>,
): string => {
  const clean = ungroup(target.trim());
  if (!clean) return '';
  if (clean === 'False') {
    return isZhLocale(locale)
      ? '当前需要证明：推导出矛盾（False）'
      : 'Prove a contradiction (False)';
  }
  if (clean === 'True') {
    return isZhLocale(locale)
      ? '当前需要证明：恒真命题 True（可直接用 trivial）'
      : 'Prove True (try trivial)';
  }
  if (clean.startsWith('∀')) {
    return isZhLocale(locale)
      ? `当前需要证明：对所有取值都成立（可先用 intro 引入变量）—— ${clean}`
      : `Prove for all values (try intro): ${clean}`;
  }
  if (clean.startsWith('∃')) {
    return isZhLocale(locale)
      ? `当前需要证明：找出一个具体例子满足条件（可用 use 提供见证）—— ${clean}`
      : `Prove existence by giving a witness (try use): ${clean}`;
  }
  if (splitOperator(clean, '↔')) {
    return isZhLocale(locale)
      ? `当前需要证明两边互相等价（可用 constructor 拆成两个方向）：${clean}`
      : `Prove bidirectional equivalence (try constructor): ${clean}`;
  }
  const implication = splitOperator(clean, '→');
  if (implication) {
    const [lhs, rhs] = implication;
    return isZhLocale(locale)
      ? `当前需要证明：假设 ${lhs}，推出 ${rhs}（可先用 intro 引入前提）`
      : `Prove that ${lhs} implies ${rhs} (try intro)`;
  }
  if (splitOperator(clean, '∨')) {
    return isZhLocale(locale)
      ? `当前需要证明左右至少一个成立（可用 left / right 选一支）：${clean}`
      : `Prove at least one branch holds (try left / right): ${clean}`;
  }

  if (splitOperator(clean, '∧')) {
    return isZhLocale(locale)
      ? `当前需要证明左右两边同时成立（可用 constructor 拆开）：${clean}`
      : `Prove both sides hold (try constructor): ${clean}`;
  }
  const inequality = splitOperator(clean, '≠');
  if (inequality) {
    const [lhs, rhs] = inequality;
    return isZhLocale(locale)
      ? `当前需要证明：${lhs} 不等于 ${rhs}`
      : `Prove that ${lhs} is not equal to ${rhs}`;
  }
  const order = splitOperator(clean, '≤');
  if (order) {
    const [lhs, rhs] = order;
    return isZhLocale(locale)
      ? `当前需要证明：${lhs} 小于等于 ${rhs}`
      : `Prove that ${lhs} is less than or equal to ${rhs}`;
  }
  if (clean.startsWith('¬')) {
    const operand = ungroup(clean.slice(1).trim());
    const negated = describeSetRelation(operand, locale, setNames) ?? operand;
    return isZhLocale(locale)
      ? `当前需要证明：${negated} 不成立（可先用 intro）`
      : `Prove that (${negated}) does not hold (try intro)`;
  }
  const setRelation = describeSetRelation(clean, locale, setNames);
  if (setRelation) {
    return isZhLocale(locale) ? `当前需要证明：${setRelation}` : `Prove that ${setRelation}`;
  }
  const equality = splitOperator(clean, '=');
  if (equality) {
    const [lhs, rhs] = equality;
    return isZhLocale(locale)
      ? `当前需要证明：左边 ${lhs} 等于右边 ${rhs}`
      : `Prove that ${lhs} equals ${rhs}`;
  }
  return isZhLocale(locale) ? `当前需要证明：${clean}` : `Prove: ${clean}`;
};

/** 将解析后的单个 Goal 卡片翻译为「小白直觉模式」结构化条目（附原始 Lean 符号）。 */
export const translateGoalCardToPlain = (
  card: ParsedSubgoalCard,
  locale: Locale,
): PlainGoalCard => {
  const setNames = new Set<string>();
  for (const raw of card.objects) {
    const decl = splitDecl(raw);
    if (decl && /^(?:Set|MySet)\b/.test(decl.typeExpr)) {
      for (const name of decl.names.split(/\s+/)) setNames.add(name);
    }
  }
  return {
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
      plain: translateAssumptionLine(raw, locale, setNames),
      raw,
    })),
    target: {
      plain: translateTargetExpr(card.target, locale, setNames),
      raw: card.target,
    },
  };
};
