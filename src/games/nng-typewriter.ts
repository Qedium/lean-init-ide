/**
 * 自然数游戏 NNG4 风格「单步护航（Typewriter）」状态机与温和报错翻译器：
 * - 单步提交：只在真实 Lean 4 校验无语法/策略错误（允许纯 `unsolved goals` 推进或通关）时才落盘；
 * - 任何失败自动回滚到上一步有效代码，并把原始报错转成新手可理解的中英引导；
 * - 纯函数设计，零 DOM/编辑器耦合，便于单测覆盖。
 */
import type { DiagnosticLike } from '../lean/exercise';
import { nngMessagesFor } from '../i18n/nng';
import { maskLeanNonCode } from '../lean/lean-lexer';
import type { Locale } from '../i18n/core';
import type { NngLevel, NngTacticId } from './nng-levels';
import { validateNngProof, type ProofLevel } from './nng-validator';

export type TimelineEntry = {
  readonly tactic: string;
  readonly goalAfter: string;
};

export type ParsedGoalCard = {
  readonly objects: string[];
  readonly assumptions: string[];
  readonly target: string;
};

export type ParsedSubgoalCard = ParsedGoalCard & {
  readonly caseName?: string;
};

export type TacticInventoryAction =
  | { readonly mode: 'submit'; readonly value: string }
  | { readonly mode: 'prefill'; readonly value: string }
  | { readonly mode: 'toggle-reverse' };

export type TypewriterOutcome =
  | { readonly kind: 'cleared'; readonly codeChars: number }
  | { readonly kind: 'progressed'; readonly goalText: string | null }
  | {
      readonly kind: 'rejected';
      readonly reason: 'forbidden-tactic' | 'locked-tactic' | 'tactic-error';
      readonly message: string;
    };

const UNSOLVED_GOALS_RE = /^unsolved goals\b\s*\n?([\s\S]*)$/i;
const TACTIC_ERROR_SIGNAL_RE =
  /\b(?:tactic\s+[`'"]?[A-Za-z0-9_]+[`'"]?\s+failed|unknown identifier|unknown constant|unknown tactic|type mismatch|failed to synthesize|expected token|unexpected token|unexpected end of input)\b/i;
const INDENT_STEP_RE = /\n/g;

/** 从关卡 starter 提取定理头（到 `:= by` 为止）。 */
export const extractTheoremHeader = (starterCode: string): string => {
  const idx = starterCode.indexOf(':= by');
  if (idx < 0) return starterCode.trim();
  return starterCode.slice(0, idx + ':= by'.length).trim();
};

const PROP_SYNTAX_RE = /[=≠≤<→↔∀∃∧∨¬]|\b(?:Prop|True|False)\b/;

const classifyContextLines = (
  contextLines: readonly string[],
  extractCaseHeading: boolean,
): { caseName?: string; objects: string[]; assumptions: string[] } => {
  let caseName: string | undefined;
  const objects: string[] = [];
  const assumptions: string[] = [];

  for (const raw of contextLines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^case\s+/.test(line)) {
      if (extractCaseHeading && !caseName) {
        caseName = line;
      } else {
        assumptions.push(line);
      }
      continue;
    }
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0) {
      const rhs = line.slice(colonIdx + 1);
      if (PROP_SYNTAX_RE.test(rhs)) assumptions.push(line);
      else objects.push(line);
      continue;
    }
    assumptions.push(line);
  }

  return caseName ? { caseName, objects, assumptions } : { objects, assumptions };
};

const TURNSTILE_PREFIX_RE = /^(?:⊢|\|-)\s*/;
const isTurnstileLine = (trimmedLine: string): boolean => TURNSTILE_PREFIX_RE.test(trimmedLine);

const parseSingleGoalBlock = (
  blockText: string,
  extractCaseHeading: boolean,
): ParsedSubgoalCard => {
  const trimmed = blockText.trim();
  if (!trimmed) return { objects: [], assumptions: [], target: '' };

  const lines = trimmed.split(/\r?\n/);
  const turnstileIndex = lines.findIndex((line) => isTurnstileLine(line.trimStart()));
  if (turnstileIndex < 0) {
    return { objects: [], assumptions: [], target: trimmed };
  }

  const contextLines = lines.slice(0, turnstileIndex);
  const targetLines = lines.slice(turnstileIndex);
  targetLines[0] = (targetLines[0] ?? '').trimStart().replace(TURNSTILE_PREFIX_RE, '');
  const target = targetLines.join('\n').trim();
  const { caseName, objects, assumptions } = classifyContextLines(contextLines, extractCaseHeading);

  return caseName ? { caseName, objects, assumptions, target } : { objects, assumptions, target };
};

/** 将 Lean Goal 文本（含 `induction`/`cases` 多分支与跨行 `⊢` 输出）拆分为独立的子目标卡片数组。 */
export const parseGoalCards = (goalText: string): ParsedSubgoalCard[] => {
  const trimmed = goalText.trim();
  if (!trimmed) return [];

  const blocks: string[][] = [];
  let current: string[] = [];
  let seenTurnstile = false;
  let seenTargetContent = false;

  for (const rawLine of trimmed.split(/\r?\n/)) {
    const t = rawLine.trim();
    if (!t) {
      // 只有在 `⊢` 后面已经读到非空目标表达式后，空行才代表子目标分隔；
      // 防止 `⊢\n\n<expr>` 被误切成空目标卡（光秃秃 `⊢`）。
      if (seenTurnstile && seenTargetContent && current.length > 0) {
        blocks.push(current);
        current = [];
        seenTurnstile = false;
        seenTargetContent = false;
      }
      continue;
    }

    if (seenTurnstile && seenTargetContent && (/^case\s+/.test(t) || isTurnstileLine(t))) {
      blocks.push(current);
      current = [rawLine];
      seenTurnstile = isTurnstileLine(t);
      seenTargetContent = seenTurnstile && t.replace(TURNSTILE_PREFIX_RE, '').trim().length > 0;
      continue;
    }

    if (isTurnstileLine(t)) {
      seenTurnstile = true;
      if (t.replace(TURNSTILE_PREFIX_RE, '').trim().length > 0) {
        seenTargetContent = true;
      }
    } else if (seenTurnstile) {
      seenTargetContent = true;
    }
    current.push(rawLine);
  }

  if (current.length > 0) blocks.push(current);
  return blocks
    .map((lines) => parseSingleGoalBlock(lines.join('\n'), true))
    .filter((card) => Boolean(card.target || card.objects.length || card.assumptions.length));
};

/** 将 Lean Goal 文本拆分为 NNG4 卡片所需的 Objects / Assumptions / Active Target。 */
export const parseGoalCard = (goalText: string): ParsedGoalCard =>
  parseSingleGoalBlock(goalText, false);

/** 决定右侧 Tactics 图鉴按钮点击后的直接执行、反向切换或预填输入框动作。 */
export const resolveTacticInventoryAction = (
  tactic: NngTacticId,
  level: Pick<NngLevel, 'quickChips'>,
): TacticInventoryAction => {
  if (tactic === 'rw_rev') return { mode: 'toggle-reverse' };
  if (tactic === 'rw') return { mode: 'prefill', value: 'rw []' };
  if (tactic === 'induction' || tactic === 'cases') {
    const chip = level.quickChips.find((item) => item.snippet.trimStart().startsWith(tactic));
    if (chip) return { mode: 'submit', value: chip.snippet };
    return {
      mode: 'prefill',
      value: tactic === 'induction' ? 'induction n with d hd' : 'cases n with d',
    };
  }
  if (
    tactic === 'rfl' ||
    tactic === 'symm' ||
    tactic === 'trivial' ||
    tactic === 'assumption' ||
    tactic === 'contradiction' ||
    tactic === 'exfalso' ||
    tactic === 'decide' ||
    tactic === 'simp' ||
    tactic === 'simp_add' ||
    tactic === 'left' ||
    tactic === 'right' ||
    tactic === 'constructor' ||
    tactic === 'tauto' ||
    tactic === 'xyzzy'
  ) {
    return { mode: 'submit', value: tactic };
  }
  return { mode: 'prefill', value: `${tactic} ` };
};

/** 构造右侧引理卡片对应的正向或反向 `rw` 指令。 */
export const buildLemmaRewrite = (lemmaName: string, reverse: boolean): string =>
  reverse ? `rw [← ${lemmaName}]` : `rw [${lemmaName}]`;

/** 把已落盘的证明步骤重新拼装成干净缩进的 Lean 定理文本；空列表时填回 `sorry`。 */
export const assembleProofFromSteps = (header: string, steps: readonly string[]): string => {
  const cleanHeader = header.trimEnd();
  if (steps.length === 0) return `${cleanHeader}\n  sorry\n`;
  const body = steps
    .map((step) => {
      const trimmed = step.trim();
      const indented = trimmed.replace(INDENT_STEP_RE, '\n  ');
      return `  ${indented}`;
    })
    .join('\n');
  return `${cleanHeader}\n${body}\n`;
};

const findFirstUnmaskedSorry = (code: string): RegExpExecArray | null =>
  /\bsorry\b/.exec(maskLeanNonCode(code));

const replaceUnmaskedSorry = (code: string, replacement: string): string => {
  const masked = maskLeanNonCode(code);
  if (!/\bsorry\b/.test(masked)) return code;
  const re = /\bsorry\b/g;
  let result = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(masked)) !== null) {
    result += code.slice(lastIndex, match.index) + replacement;
    lastIndex = match.index + match[0].length;
  }
  return result + code.slice(lastIndex);
};

/** 将待验证的一步策略尝试并入现有步骤历史（支持填补 `induction` 分支里的 `sorry` 占位与防重复）。 */
export const applyCandidateStep = (
  header: string,
  steps: readonly string[],
  candidate: string,
): { nextSteps: string[]; code: string; duplicate: boolean } => {
  const trimmed = candidate.trim();
  if (!trimmed) {
    return { nextSteps: [...steps], code: assembleProofFromSteps(header, steps), duplicate: true };
  }

  // 如果已有某一步是 `induction ... sorry` 骨架，优先替换其中第一个未屏蔽的 `sorry`。
  const sorryIndex = steps.findIndex((step) => findFirstUnmaskedSorry(step) !== null);
  if (sorryIndex >= 0) {
    const nextSteps = steps.map((step, idx) => {
      if (idx !== sorryIndex) return step;
      const match = findFirstUnmaskedSorry(step);
      if (!match) return step;
      const lineStart = step.lastIndexOf('\n', match.index - 1) + 1;
      const prefix = step.slice(lineStart, match.index);
      const lineIndent = prefix.match(/^[ \t]*/)?.[0] ?? '';
      const contIndent = /=>[ \t]*$/.test(prefix) ? `${lineIndent}  ` : lineIndent;
      const replacement = trimmed
        .split(/\r?\n/)
        .map((line, i) => (i === 0 ? line : `${contIndent}${line}`))
        .join('\n');
      return step.slice(0, match.index) + replacement + step.slice(match.index + match[0].length);
    });
    return {
      nextSteps,
      code: assembleProofFromSteps(header, nextSteps),
      duplicate: false,
    };
  }

  const last = steps.at(-1)?.trim();
  if (last === 'rfl' && trimmed === 'rfl') {
    return { nextSteps: [...steps], code: assembleProofFromSteps(header, steps), duplicate: true };
  }

  const nextSteps = [...steps, trimmed];
  return {
    nextSteps,
    code: assembleProofFromSteps(header, nextSteps),
    duplicate: false,
  };
};

/** 判断一条诊断是否仅仅是 Lean 的「还有剩余目标尚未证完」（且不含策略失败错误）。 */
export const isUnsolvedGoalsDiagnostic = (message?: string): boolean => {
  const trimmed = (message ?? '').trim();
  if (!UNSOLVED_GOALS_RE.test(trimmed)) return false;
  return !TACTIC_ERROR_SIGNAL_RE.test(trimmed);
};

/** 从诊断中抽出剩余待证 Goal 文本（必须至少解析出 1 个非空 `⊢` 目标，绝不返回空目标卡）。 */
export const extractUnsolvedGoal = (diagnostics: readonly DiagnosticLike[]): string | null => {
  for (const diag of diagnostics) {
    if ((diag.severity ?? 1) !== 1) continue;
    const trimmed = (diag.message ?? '').trim();
    if (!isUnsolvedGoalsDiagnostic(trimmed)) continue;
    const match = UNSOLVED_GOALS_RE.exec(trimmed);
    const body = match?.[1]?.trim();
    if (!body) continue;
    const cards = parseGoalCards(body);
    if (cards.some((card) => card.target.trim().length > 0)) {
      return body;
    }
  }
  return null;
};

/** 将单步提交触发的 Lean 报错翻译为通俗、可操作的新手引导文案。 */
export const explainNngStepError = (
  diagnostics: readonly DiagnosticLike[],
  candidate: string,
  locale: Locale = 'zh',
  allowedTactics?: readonly NngTacticId[],
): string => {
  const firstError =
    diagnostics.find((d) => (d.severity ?? 1) === 1 && !isUnsolvedGoalsDiagnostic(d.message))
      ?.message ??
    diagnostics.find((d) => (d.severity ?? 1) === 1)?.message ??
    '';
  const msg = firstError.trim();
  const t = nngMessagesFor(locale).stepError;

  if (
    /tactic\s+[`'"]?rewrite[`'"]?\s+failed|did not find (?:an )?(?:instance|occurrence) of the pattern/i.test(
      msg,
    )
  ) {
    return t.rwNoMatch(candidate);
  }
  if (/tactic\s+[`'"]?rfl[`'"]?\s+failed|not definitionally equal|the left-hand side/i.test(msg)) {
    const canRw = !allowedTactics || allowedTactics.includes('rw');
    return canRw ? t.rflNeedRw : t.rflNotDefEq;
  }
  if (/no goals to be solved/i.test(msg)) return t.noGoals;
  if (/unknown identifier|unknown constant/i.test(msg)) return t.unknownIdentifier;
  if (/expected token|unexpected token|unexpected end of input/i.test(msg)) {
    return t.incompleteSyntax(candidate);
  }

  const singleLine = msg.split(/\r?\n/)[0] ?? '';
  return t.generic(singleLine);
};

const hasForbiddenOrLocked = (
  level: ProofLevel,
  candidateCode: string,
  locale: Locale,
): { reason: 'forbidden-tactic' | 'locked-tactic'; token?: string } | null => {
  // 传入空诊断数组复用 nng-validator 的纯文本白名单检查，不依赖目标是否已经全清。
  const probe = replaceUnmaskedSorry(candidateCode, 'skip');
  const check = validateNngProof(level, probe, [], locale);
  if (!check.ok && (check.reason === 'forbidden-tactic' || check.reason === 'locked-tactic')) {
    return {
      reason: check.reason,
      ...(check.token !== undefined ? { token: check.token } : {}),
    };
  }
  return null;
};

/** 判定一次单步试探结果：通关、推进中（保留步骤）、或温和拒收并回滚。 */
export const evaluateTypewriterStep = (
  level: ProofLevel,
  candidate: string,
  candidateCode: string,
  diagnostics: readonly DiagnosticLike[],
  locale: Locale,
  forbiddenMessage: (token: string) => string,
  lockedMessage: (token: string) => string,
): TypewriterOutcome => {
  const ruleViolation = hasForbiddenOrLocked(level, candidateCode, locale);
  if (ruleViolation?.reason === 'forbidden-tactic') {
    return {
      kind: 'rejected',
      reason: 'forbidden-tactic',
      message: forbiddenMessage(ruleViolation.token ?? ''),
    };
  }
  if (ruleViolation?.reason === 'locked-tactic') {
    return {
      kind: 'rejected',
      reason: 'locked-tactic',
      message: lockedMessage(ruleViolation.token ?? ''),
    };
  }

  const validation = validateNngProof(level, candidateCode, diagnostics, locale);
  if (validation.ok) {
    return { kind: 'cleared', codeChars: validation.codeChars };
  }

  const errors = diagnostics.filter((d) => (d.severity ?? 1) === 1);
  // 任何诊断里只要夹杂了显式策略失败/未知标识符，一律绝不误判为推进或通关。
  const explicitFailure = diagnostics.some((d) => TACTIC_ERROR_SIGNAL_RE.test(d.message ?? ''));
  if (explicitFailure) {
    return {
      kind: 'rejected',
      reason: 'tactic-error',
      message: explainNngStepError(diagnostics, candidate, locale, level.allowedTactics),
    };
  }

  // 若玩家插入了 `induction ... | succ d hd => sorry` 框架，只要零 syntax/type 错误就允许落盘进入分支填充。
  if (/\bsorry\b/.test(maskLeanNonCode(candidate))) {
    if (errors.length === 0) {
      return { kind: 'progressed', goalText: null };
    }
    return {
      kind: 'rejected',
      reason: 'tactic-error',
      message: explainNngStepError(errors, candidate, locale, level.allowedTactics),
    };
  }

  // 非 sorry 步：只有当全部 Error 均仅为纯粹的 `unsolved goals` 才推进。
  if (errors.length > 0 && errors.every((d) => isUnsolvedGoalsDiagnostic(d.message))) {
    return { kind: 'progressed', goalText: extractUnsolvedGoal(errors) };
  }

  return {
    kind: 'rejected',
    reason: 'tactic-error',
    message: explainNngStepError(errors, candidate, locale, level.allowedTactics),
  };
};

/** 自由编辑模式下的防呆片段写入：替换 `sorry` 且拦截连续重复行或 `rfl` 后盲目追加。 */
export const safeApplyEditorSnippet = (
  currentCode: string,
  snippet: string,
): { code: string; changed: boolean } => {
  const indentedSnippet = snippet
    .trim()
    .split('\n')
    .map((line, index) => (index === 0 ? line : `  ${line}`))
    .join('\n');
  if (!indentedSnippet) return { code: currentCode, changed: false };

  const sorryMatch = findFirstUnmaskedSorry(currentCode);
  if (sorryMatch) {
    return {
      code:
        currentCode.slice(0, sorryMatch.index) +
        indentedSnippet +
        currentCode.slice(sorryMatch.index + sorryMatch[0].length),
      changed: true,
    };
  }

  const lines = currentCode.trimEnd().split('\n');
  const lastNonEmpty =
    [...lines]
      .reverse()
      .find((l) => l.trim().length > 0)
      ?.trim() ?? '';
  if (lastNonEmpty === indentedSnippet.trim() && lastNonEmpty === 'rfl') {
    return { code: currentCode, changed: false };
  }
  if (lastNonEmpty === indentedSnippet.trim()) {
    return { code: currentCode, changed: false };
  }

  const base = currentCode.replace(/\s+$/, '');
  return {
    code: `${base}\n  ${indentedSnippet}\n`,
    changed: true,
  };
};
