/**
 * 自然数游戏前端证明合规校验器：
 * 在真实 Lean WASM 编译零错误、零 sorry 的基础上，进一步校验证明体是否遵守
 * 当前关卡的“战术白名单”与上游 NNG4 明确禁止的跳步自动化。
 */
import { isExerciseSolved, type DiagnosticLike } from '../lean/exercise';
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

const stripLeanComments = (code: string): string =>
  code.replace(/\/-[\s\S]*?-\//g, ' ').replace(/--[^\n]*/g, ' ');

/** NNG4 已经用 `simp` / `decide` / `tauto` 教学；这里只拦截上游不提供的重型自动化。 */
const FORBIDDEN_AUTOMATION_PATTERN =
  /\b(?:simp_all|omega|linarith|nlinarith|norm_num|aesop|grind|native_decide|ring|exact\?|apply\?|rw\?)\b/;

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

const tacticPattern = (tactic: NngTacticId): RegExp =>
  new RegExp(`(?<![A-Za-z0-9_'])${escapeRegExp(tactic)}(?![A-Za-z0-9_'])`);

const extractProofBody = (userCode: string, localeStarter: string): string => {
  const cleanUser = stripLeanComments(userCode);
  const cleanStarter = stripLeanComments(localeStarter);
  const markerIndex = cleanStarter.indexOf(':=');
  if (markerIndex < 0) return cleanUser;
  const header = cleanStarter.slice(0, markerIndex).replace(/\s+/g, ' ').trim();
  const bodyMatch = /:=\s*(?:by\b)?([\s\S]*)$/.exec(cleanUser);
  if (!bodyMatch) return cleanUser;
  // header 完整性已由 isExerciseSolved 保证，这里只取 `:= by` 之后的证明体做策略校验。
  void header;
  return bodyMatch[1] ?? '';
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

  const proofBody = extractProofBody(userCode, starter);
  const forbiddenMatch = FORBIDDEN_AUTOMATION_PATTERN.exec(proofBody);
  if (forbiddenMatch) {
    return { ok: false, reason: 'forbidden-tactic', token: forbiddenMatch[0] };
  }

  const allowed = new Set(level.allowedTactics);
  for (const tactic of KNOWN_TACTICS) {
    if (allowed.has(tactic)) continue;
    if (tacticPattern(tactic).test(proofBody)) {
      return { ok: false, reason: 'locked-tactic', token: tactic };
    }
  }

  return { ok: true, codeChars: countCompactChars(proofBody) };
};
