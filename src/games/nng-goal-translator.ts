/**
 * 自然数与多游戏 Goal 面板「小白直觉模式」纯前端规则翻译器：
 * - 零延迟、零网络请求，把 Lean 4 的对象、已知条件、分支与 ⊢ 目标实时翻成通俗中/英文；
 * - UI 侧在每条直觉说明下方以小号淡字保留原始 Lean 符号，帮助学习者自然过渡到专业记法。
 */
import type { Locale } from '../i18n/core';
import { nngMessagesFor, type GoalPlainMessages } from '../i18n/nng';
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

const translateCaseHeading = (caseName: string, t: GoalPlainMessages): string => {
  const clean = caseName.replace(/^case\s+/i, '').trim();
  if (/^(?:zero|0)\b/i.test(clean)) return t.caseBase;
  if (/^succ\b/i.test(clean)) return t.caseStep;
  if (/^inl\b/i.test(clean)) return t.caseLeft;
  if (/^inr\b/i.test(clean)) return t.caseRight;
  return t.caseCurrent(clean);
};

const translateObjectLine = (raw: string, t: GoalPlainMessages): string => {
  const parsed = splitDecl(raw);
  if (!parsed) return raw;
  const vars = parsed.names.split(/\s+/).filter(Boolean).join(', ');
  const typeExpr = parsed.typeExpr;
  if (/^(?:ℕ|Nat|MyNat)$/.test(typeExpr)) return t.objectNatural(vars);
  if (/^(?:Set|MySet)\b/.test(typeExpr)) return t.objectSet(vars);
  if (/^Prop$/.test(typeExpr)) return t.objectProp(vars);
  if (/^Type\b/.test(typeExpr)) return t.objectType(vars);
  return t.objectOther(vars, typeExpr);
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
  t: GoalPlainMessages,
): string => (operator === '∪' ? t.setUnion(lhs, rhs) : t.setIntersection(lhs, rhs));

const describeComplement = (base: string, t: GoalPlainMessages): string => t.setComplement(base);

const describeSet = (expr: string, t: GoalPlainMessages): string => {
  if (expr === '∅' || expr === 'MySet.empty') return t.setEmpty;
  if (isParenthesized(expr)) return `(${describeSet(expr.slice(1, -1).trim(), t)})`;
  for (const operator of ['∪', '∩'] as const) {
    const parts = splitOperator(expr, operator, true);
    if (!parts) continue;
    return describeBinarySet(operator, describeSet(parts[0], t), describeSet(parts[1], t), t);
  }
  if (expr.endsWith('ᶜ') && topLevelCharacters(expr)?.includes(expr.length - 1)) {
    const base = describeSet(expr.slice(0, -1).trim(), t);
    if (base) return describeComplement(base, t);
  }
  const [head, a, b, ...rest] = splitApplication(expr);
  if (a && b && rest.length === 0 && (head === 'MySet.union' || head === 'MySet.inter')) {
    return describeBinarySet(
      head === 'MySet.union' ? '∪' : '∩',
      describeSet(a, t),
      describeSet(b, t),
      t,
    );
  }
  if (head === 'MySet.compl' && a && !b) return describeComplement(describeSet(a, t), t);
  return expr;
};

const describeSetRelation = (
  expr: string,
  t: GoalPlainMessages,
  setNames: ReadonlySet<string>,
): string | null => {
  if (['↔', '→', '∨', '∧', '≠', '≤'].some((op) => splitOperator(expr, op))) return null;
  const membership = (value: string, set: string): string => t.setMembership(value, set);
  const subset = (lhs: string, rhs: string): string => t.setSubset(lhs, rhs);
  for (const operator of ['∈', '⊆', '=']) {
    const parts = splitOperator(expr, operator);
    if (!parts) continue;
    const [lhs, rhs] = parts;
    const left = operator === '∈' ? lhs : describeSet(lhs, t);
    const right = describeSet(rhs, t);
    if (operator === '∈') return membership(left, right);
    if (operator === '⊆') return subset(left, right);
    if (left !== lhs || right !== rhs) return t.setEqual(left, right);
    return null;
  }
  // Set Theory Game's Init-only definitions print as MySet applications.
  const [head, a, b, c, ...rest] = splitApplication(expr);
  if (head === 'MySet.subset' && a && b && !c) return subset(describeSet(a, t), describeSet(b, t));
  if ((head === 'MySet.union' || head === 'MySet.inter') && a && b && c && rest.length === 0) {
    return membership(c, describeSet(`${head} ${a} ${b}`, t));
  }
  if (head === 'MySet.compl' && a && b && !c) {
    return membership(b, describeComplement(describeSet(a, t), t));
  }
  if (head && a && !b && (head === 'MySet.empty' || setNames.has(head))) {
    return membership(a, describeSet(head, t));
  }
  return null;
};

const translateAssumptionLine = (
  raw: string,
  t: GoalPlainMessages,
  setNames: ReadonlySet<string>,
): string => {
  const parsed = splitDecl(raw);
  if (!parsed) return raw;
  const { names } = parsed;
  const typeExpr = ungroup(parsed.typeExpr);

  if (typeExpr.startsWith('∀')) return t.knownUniversal(names, typeExpr);
  if (typeExpr.startsWith('∃')) return t.knownExistential(names, typeExpr);
  if (splitOperator(typeExpr, '↔')) return t.knownEquivalence(names, typeExpr);
  const implication = splitOperator(typeExpr, '→');
  if (implication) {
    const [lhs, rhs] = implication;
    if (lhs && rhs) return t.knownRule(names, lhs, rhs);
  }
  if (splitOperator(typeExpr, '∨')) return t.knownDisjunction(names, typeExpr);
  if (splitOperator(typeExpr, '∧')) return t.knownConjunction(names, typeExpr);
  if (splitOperator(typeExpr, '≠')) return t.knownInequality(names, typeExpr);
  if (splitOperator(typeExpr, '≤')) return t.knownOrder(names, typeExpr);
  if (typeExpr.startsWith('¬')) return t.knownNegation(names, typeExpr.slice(1).trim());
  const setRelation = describeSetRelation(typeExpr, t, setNames);
  if (setRelation) return t.knownSetRelation(names, setRelation);
  if (splitOperator(typeExpr, '=')) return t.knownEquality(names, typeExpr);
  return t.knownAssumption(names, typeExpr);
};

const translateTargetExpr = (
  target: string,
  t: GoalPlainMessages,
  setNames: ReadonlySet<string>,
): string => {
  const clean = ungroup(target.trim());
  if (!clean) return '';
  if (clean === 'False') return t.targetContradiction;
  if (clean === 'True') return t.targetTrue;
  if (clean.startsWith('∀')) return t.targetForall(clean);
  if (clean.startsWith('∃')) return t.targetExists(clean);
  if (splitOperator(clean, '↔')) return t.targetIff(clean);
  const implication = splitOperator(clean, '→');
  if (implication) {
    const [lhs, rhs] = implication;
    return t.targetImplies(lhs, rhs);
  }
  if (splitOperator(clean, '∨')) return t.targetOr(clean);
  if (splitOperator(clean, '∧')) return t.targetAnd(clean);
  const inequality = splitOperator(clean, '≠');
  if (inequality) {
    const [lhs, rhs] = inequality;
    return t.targetNotEqual(lhs, rhs);
  }
  const order = splitOperator(clean, '≤');
  if (order) {
    const [lhs, rhs] = order;
    return t.targetLe(lhs, rhs);
  }
  if (clean.startsWith('¬')) {
    const operand = ungroup(clean.slice(1).trim());
    const negated = describeSetRelation(operand, t, setNames) ?? operand;
    return t.targetNegation(negated);
  }
  const setRelation = describeSetRelation(clean, t, setNames);
  if (setRelation) return t.targetSetRelation(setRelation);
  const equality = splitOperator(clean, '=');
  if (equality) {
    const [lhs, rhs] = equality;
    return t.targetEquality(lhs, rhs);
  }
  return t.targetGeneric(clean);
};

/** 将解析后的单个 Goal 卡片翻译为「小白直觉模式」结构化条目（附原始 Lean 符号）。 */
export const translateGoalCardToPlain = (
  card: ParsedSubgoalCard,
  locale: Locale,
): PlainGoalCard => {
  const t = nngMessagesFor(locale).goalPlain;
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
            plain: translateCaseHeading(card.caseName, t),
            raw: card.caseName,
          },
        }
      : {}),
    objects: card.objects.map((raw) => ({ plain: translateObjectLine(raw, t), raw })),
    assumptions: card.assumptions.map((raw) => ({
      plain: translateAssumptionLine(raw, t, setNames),
      raw,
    })),
    target: {
      plain: translateTargetExpr(card.target, t, setNames),
      raw: card.target,
    },
  };
};
