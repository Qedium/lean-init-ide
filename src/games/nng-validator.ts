/**
 * 自然数游戏前端证明合规校验器：
 * 在真实 Lean WASM 编译零错误、零 sorry 的基础上，进一步校验证明体是否遵守
 * 当前关卡的“战术白名单”与上游 NNG4 明确禁止的跳步自动化。
 */
import { isExerciseSolved, type DiagnosticLike } from '../lean/exercise';
import { findTopLevelAssign, maskLeanComments, maskLeanNonCode } from '../lean/lean-lexer';
import type { NngLevel, NngTacticId } from './nng-levels';

/** 校验器只依赖 starter 与战术白名单，便于 NNG 与扩展游戏共用同一套规则。 */
export type ProofLevel = Pick<NngLevel, 'starter' | 'allowedTactics'>;

export type NngValidationResult =
  | { readonly ok: true; readonly codeChars: number }
  | {
      readonly ok: false;
      readonly reason: 'not-solved' | 'forbidden-tactic' | 'locked-tactic';
      readonly token?: string;
    };

/** NNG4 已经用 `simp` / `decide` / `tauto` 教学；这里只拦截上游不提供的重型自动化与作弊公理。 */
const FORBIDDEN_AUTOMATION_PATTERN =
  /(?<![A-Za-z0-9_'])(?:simp_all|omega|linarith|nlinarith|norm_num|aesop|grind|native_decide|bv_decide|ring|exact\?|apply\?|rw\?|xyzzyAxiom)(?![A-Za-z0-9_'])/;

const KNOWN_TACTICS: readonly NngTacticId[] = [
  'rfl',
  'rw',
  'repeat',
  'nth_rewrite',
  'induction',
  'exact',
  'apply',
  'intro',
  'symm',
  'cases',
  'use',
  'left',
  'right',
  'constructor',
  'have',
  'simp',
  'simp_add',
  'decide',
  'trivial',
  'contrapose',
  'tauto',
  'change',
  'revert',
  'exfalso',
  'assumption',
  'contradiction',
  'by_contra',
  'rcases',
  'ring',
  'xyzzy',
];

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * 仅在战术头部位置检测锁定战术，避免把局部变量名（如 `intro left`、`exact right`、`rw [use]`）误报为战术调用。
 */
const tacticHeadPattern = (tactic: NngTacticId): RegExp =>
  new RegExp(
    `(?:(?:^|[;·{|]|(?<!\\.)\\.(?=\\s)|=>|<;>|<\\|>|(?<![A-Za-z0-9_'])(?:by|repeat|try|all_goals|any_goals|focus)(?![A-Za-z0-9_']))(?:[ \\t]*\\()*|\\n)[ \\t]*${escapeRegExp(tactic)}(?![A-Za-z0-9_'])`,
  );

const extractProofBody = (
  userCode: string,
  localeStarter: string,
): { readonly scanBody: string; readonly countBody: string } => {
  const nonCodeUser = maskLeanNonCode(userCode);
  const commentsUser = maskLeanComments(userCode);
  const nonCodeStarter = maskLeanNonCode(localeStarter);
  if (findTopLevelAssign(nonCodeStarter) < 0) {
    return { scanBody: nonCodeUser, countBody: commentsUser };
  }
  const assignIdx = findTopLevelAssign(nonCodeUser);
  if (assignIdx < 0) {
    return { scanBody: nonCodeUser, countBody: commentsUser };
  }
  const afterAssign = nonCodeUser.slice(assignIdx + 2);
  // 仅在 `by` 后紧跟空白、结尾或战术分隔符时剥离，避免误伤 `by_cases` / `byte` / `by'` / `byα` 等标识符。
  const byMatch = /^\s*(?:by(?=\s|$|[;·({|])\s*)?/.exec(afterAssign);
  const offset = assignIdx + 2 + (byMatch?.[0].length ?? 0);
  return {
    scanBody: nonCodeUser.slice(offset),
    countBody: commentsUser.slice(offset),
  };
};

const countCompactChars = (proofBody: string): number => proofBody.replace(/\s+/g, '').length;

/** 对用户提交到编辑器里的自然数游戏证明做白名单与禁用策略校验。 */
export const validateNngProof = (
  level: ProofLevel,
  userCode: string,
  diagnostics: readonly DiagnosticLike[],
  locale: 'zh' | 'en' = 'zh',
): NngValidationResult => {
  const starter = level.starter[locale];
  if (!isExerciseSolved(starter, userCode, diagnostics)) {
    return { ok: false, reason: 'not-solved' };
  }

  const { scanBody, countBody } = extractProofBody(userCode, starter);
  const forbiddenMatch = FORBIDDEN_AUTOMATION_PATTERN.exec(scanBody);
  if (forbiddenMatch) {
    return { ok: false, reason: 'forbidden-tactic', token: forbiddenMatch[0] };
  }

  const allowed = new Set(level.allowedTactics);
  for (const tactic of KNOWN_TACTICS) {
    if (allowed.has(tactic)) continue;
    if (tacticHeadPattern(tactic).test(scanBody)) {
      return { ok: false, reason: 'locked-tactic', token: tactic };
    }
  }

  return { ok: true, codeChars: countCompactChars(countBody) };
};
