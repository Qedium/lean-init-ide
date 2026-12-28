/**
 * 从源码里定位光标所在的声明，并还原它的签名。
 *
 * Goal 面板要区分两件事：
 *   - 这段代码要证明什么 → 声明签名，稳定，与光标位置无关
 *   - 此刻光标处是什么状态 → LSP 的 $/lean/plainGoal，随光标变化
 *
 * 只做纯文本解析，不依赖 LSP，所以可以脱离编辑器单测。
 */
import { findTopLevelTerminator, maskLeanComments, maskLeanNonCode } from './lean-lexer';

export type Declaration = {
  /** 0-based 行号，声明起始行。 */
  startLine: number;
  /** 压平空白后的签名，已截去顶层 `:=` / `by` / `where` 之后的部分。 */
  signature: string;
};

const KEYWORDS = [
  'theorem',
  'lemma',
  'example',
  'def',
  'abbrev',
  'instance',
  'structure',
  'inductive',
  'class',
  'opaque',
];

const MODIFIER_PREFIX =
  '(?:@\\[[^\\]]*\\]\\s*|(?:private|protected|noncomputable|partial|unsafe|local|scoped)\\s+)*';

const DECLARATION_PATTERN = new RegExp(`^\\s*${MODIFIER_PREFIX}(?:${KEYWORDS.join('|')})\\b`);
const TOP_LEVEL_COMMAND_PATTERN = /^\s*#(?:eval|check|print|reduce)\b/;

/** 签名最多跨这么多行；再长就截断，避免占满面板。 */
const MAX_SIGNATURE_LINES = 6;

type StringScanState = {
  inString: boolean;
  inGuillemet: boolean;
};

/**
 * 扫描 `maskLeanNonCode` 产出的单行文本，更新是否处于未闭合字符串字面量内的状态。
 * 注释、字符字面量与字符串内的转义引号均已被遮罩为空格，因此跳过 `«...»` 后仅需跟踪 `"`。
 */
const advanceStringState = (nonCodeLine: string, state: StringScanState): void => {
  for (let i = 0; i < nonCodeLine.length; i += 1) {
    const ch = nonCodeLine[i];
    if (state.inGuillemet) {
      if (ch === '»') state.inGuillemet = false;
      continue;
    }
    if (!state.inString && ch === '«') {
      state.inGuillemet = true;
      continue;
    }
    if (ch === '"') {
      state.inString = !state.inString;
    }
  }
};

export const findDeclaration = (
  lines: readonly string[],
  cursorLine: number,
): Declaration | null => {
  if (lines.length === 0) return null;

  const rawSource = lines.join('\n');
  const commentLines = maskLeanComments(rawSource).split('\n');
  const nonCodeLines = maskLeanNonCode(rawSource).split('\n');
  const cursor = Math.min(Math.max(cursorLine, 0), lines.length - 1);
  if (TOP_LEVEL_COMMAND_PATTERN.test(nonCodeLines[cursor] ?? '')) return null;

  // 向上找最近的声明起始行；没有就说明光标在文件头的 import / open 区。
  let startLine = -1;
  for (let line = cursor; line >= 0; line -= 1) {
    if (DECLARATION_PATTERN.test(nonCodeLines[line] ?? '')) {
      startLine = line;
      break;
    }
  }
  if (startLine === -1) return null;

  const rawParts: string[] = [];
  const nonCodeParts: string[] = [];
  const last = Math.min(startLine + MAX_SIGNATURE_LINES - 1, lines.length - 1);
  const stringState: StringScanState = { inString: false, inGuillemet: false };

  for (let line = startLine; line <= last; line += 1) {
    const commentLine = commentLines[line] ?? '';
    const nonCodeLine = nonCodeLines[line] ?? '';
    const trimmed = commentLine.trim();
    if (trimmed === '') {
      if (stringState.inString) continue;
      break;
    }

    const lead = commentLine.length - commentLine.trimStart().length;
    const nonCodeText = nonCodeLine.slice(lead, lead + trimmed.length);

    // 模式匹配分支（| 0 => 0）属于定义体，不属于签名。
    if (line > startLine && nonCodeText.startsWith('|')) break;

    rawParts.push(trimmed);
    nonCodeParts.push(nonCodeText);
    const joinedNonCode = nonCodeParts.join(' ');
    const cut = findTopLevelTerminator(joinedNonCode);
    if (cut >= 0) {
      const joinedRaw = rawParts.join(' ');
      const collapsed = joinedRaw.slice(0, cut).replace(/\s+/gu, ' ').trim();
      return {
        startLine,
        signature: collapsed || (commentLines[startLine] ?? '').trim(),
      };
    }

    advanceStringState(nonCodeLine, stringState);
  }

  const collapsed = rawParts.join(' ').replace(/\s+/gu, ' ').trim();

  return {
    startLine,
    signature: collapsed || (commentLines[startLine] ?? '').trim(),
  };
};
