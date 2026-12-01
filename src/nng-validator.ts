/**
 * 自然数游戏前端证明合规校验器：
 * 在真实 Lean WASM 编译零错误、零 sorry 的基础上，进一步校验证明体是否遵守
 * 当前关卡的“战术白名单”与“禁止自动化/作弊战术”规则。
 */
import { isExerciseSolved, type DiagnosticLike } from './exercise';
import type { NngLevel } from './nng-levels';

export type NngValidationResult =
  | { readonly ok: true; readonly codeChars: number }
  | {
      readonly ok: false;
      readonly reason: 'not-solved' | 'forbidden-tactic' | 'locked-tactic';
      readonly token?: string;
    };

const stripLeanComments = (code: string): string =>
  code.replace(/\/-[\s\S]*?-\//g, ' ').replace(/--[^\n]*/g, ' ');

/** 本游戏旨在亲手构造自然数算术，禁用一键跳步自动化或作弊指令。 */
const FORBIDDEN_AUTOMATION_PATTERN =
  /\b(?:simp_all|simp|omega|decide|native_decide|grind|aesop|tauto|ring|linarith|nlinarith|norm_num)\b|\b(?:exact\?|apply\?|rw\?)/;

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
  level: NngLevel,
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
  if (/\binduction\b/.test(proofBody) && !allowed.has('induction')) {
    return { ok: false, reason: 'locked-tactic', token: 'induction' };
  }
  if (/\b(?:rw|rewrite)\b/.test(proofBody) && !allowed.has('rw')) {
    return { ok: false, reason: 'locked-tactic', token: 'rw' };
  }
  if (/\bsymm\b/.test(proofBody) && !allowed.has('symm')) {
    return { ok: false, reason: 'locked-tactic', token: 'symm' };
  }

  return { ok: true, codeChars: countCompactChars(proofBody) };
};
