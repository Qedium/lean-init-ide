/**
 * Lean 4 单遍状态机词法遮罩器：
 * - 正确处理 `--` 行注释、任意深度的嵌套 `/- ... -/` 块注释、`"..."` 字符串、
 *   `<ident>!"..."` 插值字符串（含嵌套 `{...}` 表达式与转义 `\{`）、
 *   `r#*"..."#*` 原始字符串、字符字面量以及 `«...»` 转义标识符；
 * - 输出与原源码等长且保留所有换行符，便于把匹配索引 1:1 映射回原始源码。
 */

const IDENT_CHAR_RE = /[A-Za-z0-9_'\u00C0-\u024F\u0370-\u03FF\u1F00-\u1FFF\u4E00-\u9FFF]/;

const isIdentChar = (ch: string | undefined): boolean => ch !== undefined && IDENT_CHAR_RE.test(ch);

const isInterpolatedStringOpen = (code: string, quoteIdx: number): boolean => {
  if (quoteIdx < 2 || code[quoteIdx - 1] !== '!') return false;
  const prev = code[quoteIdx - 2];
  return isIdentChar(prev) || prev === '»';
};

const maskChar = (ch: string): string => (ch === '\n' ? '\n' : ' ');

const HEX_DIGIT_RE = /[0-9a-fA-F]/;

const isHexCharEscape = (code: string, start: number, digits: number): boolean => {
  if (start + digits >= code.length || code[start + digits] !== "'") return false;
  for (let offset = 0; offset < digits; offset += 1) {
    const digit = code[start + offset];
    if (digit === undefined || !HEX_DIGIT_RE.test(digit)) return false;
  }
  return true;
};

/**
 * 校验变长 Unicode 标量字符转义 `'\u{H...}'`（`start` 指向 `{`）：
 * 要求 1–6 位十六进制数字、码点 `<= 0x10FFFF`、非 UTF-16 代理项（`0xD800..0xDFFF`），
 * 且 `}` 后紧跟闭合单引号 `'`。返回整段字面量长度，非法时返回 0。
 * 注：Lean 4.36.0 自身仅接受 `\xHH` / `\uHHHH`，此处保留为前向兼容与防御性遮罩。
 */
const getUnicodeBraceEscapeLen = (code: string, start: number): number => {
  if (code[start] !== '{') return 0;
  let pos = start + 1;
  let digits = 0;
  while (pos < code.length && code[pos] !== '}') {
    const digit = code[pos];
    if (digit === undefined || !HEX_DIGIT_RE.test(digit)) return 0;
    digits += 1;
    if (digits > 6) return 0;
    pos += 1;
  }
  if (digits === 0 || code[pos] !== '}' || code[pos + 1] !== "'") return 0;
  const codePoint = Number.parseInt(code.slice(start + 1, pos), 16);
  if (codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) return 0;
  return pos - start + 5;
};

export type MaskLeanOptions = {
  /** 是否同时遮罩字符串与字符字面量内部内容（防 `"sorry"` 等误报）。默认 `false`。 */
  readonly maskStrings?: boolean;
};

/**
 * 单遍状态机遮罩 Lean 源码。
 * - 所有 `--` 与嵌套 `/- ... -/` 注释都会替换为空格（保留 `\n`）；
 * - 字符串、原始字符串、字符字面量与 `«...»` 内的 `--`/`/-` 不会误触发注释；
 * - 插值字符串（`s!"..."` / `m!"..."` / `f!"..."` / `<ident>!"..."`）内部 `{...}`
 *   按正常 Lean 代码词法递归处理，防止在插值表达式中夹带作弊关键字或注释；
 * - `maskStrings: true` 时字符串/字符字面量内部字符也会替换为空格。
 */
export const maskLeanSource = (code: string, options: MaskLeanOptions = {}): string => {
  const maskStrings = options.maskStrings ?? false;
  const out: string[] = [];
  let i = 0;
  let blockDepth = 0;
  let inInterpString = false;
  const interpBraceStack: number[] = [];

  while (i < code.length) {
    const ch = code[i]!;

    if (blockDepth > 0) {
      if (ch === '/' && code[i + 1] === '-') {
        blockDepth += 1;
        out.push('  ');
        i += 2;
        continue;
      }
      if (ch === '-' && code[i + 1] === '/') {
        blockDepth -= 1;
        out.push('  ');
        i += 2;
        continue;
      }
      out.push(maskChar(ch));
      i += 1;
      continue;
    }

    if (inInterpString) {
      if (ch === '\\') {
        if (i + 1 < code.length) {
          const escaped = code[i + 1]!;
          out.push(maskStrings ? ` ${maskChar(escaped)}` : `${ch}${escaped}`);
          i += 2;
        } else {
          out.push(maskStrings ? ' ' : ch);
          i += 1;
        }
        continue;
      }
      if (ch === '"') {
        out.push('"');
        i += 1;
        inInterpString = false;
        continue;
      }
      if (ch === '{') {
        out.push('{');
        i += 1;
        interpBraceStack.push(1);
        inInterpString = false;
        continue;
      }
      out.push(maskStrings ? maskChar(ch) : ch);
      i += 1;
      continue;
    }

    // 块注释开始 `/-`
    if (ch === '/' && code[i + 1] === '-') {
      blockDepth = 1;
      out.push('  ');
      i += 2;
      continue;
    }

    // 行注释 `-- ...`
    if (ch === '-' && code[i + 1] === '-') {
      while (i < code.length && code[i] !== '\n') {
        out.push(' ');
        i += 1;
      }
      continue;
    }

    // Guillemet 转义标识符 `«...»`：原样保留，内部不触发注释或字符串
    if (ch === '«') {
      out.push(ch);
      i += 1;
      while (i < code.length) {
        const inner = code[i]!;
        out.push(inner);
        i += 1;
        if (inner === '»') break;
      }
      continue;
    }

    // 原始字符串 `r#*"..."#*`（要求 `r` 前不是标识符字符）
    if (ch === 'r' && !isIdentChar(code[i - 1])) {
      let hashes = 0;
      while (code[i + 1 + hashes] === '#') {
        hashes += 1;
      }
      if (code[i + 1 + hashes] === '"') {
        const openEnd = i + 2 + hashes;
        out.push(code.slice(i, openEnd));
        i = openEnd;
        const closingHashes = '#'.repeat(hashes);
        while (i < code.length) {
          if (code[i] === '"' && (hashes === 0 || code.startsWith(closingHashes, i + 1))) {
            out.push(code.slice(i, i + 1 + hashes));
            i += 1 + hashes;
            break;
          }
          const inner = code[i]!;
          out.push(maskStrings ? maskChar(inner) : inner);
          i += 1;
        }
        continue;
      }
    }

    // 普通字符串 `"..."` 或插值字符串 `<ident>!"..."`
    if (ch === '"') {
      if (isInterpolatedStringOpen(code, i)) {
        out.push('"');
        i += 1;
        inInterpString = true;
        continue;
      }
      out.push('"');
      i += 1;
      while (i < code.length) {
        const inner = code[i]!;
        if (inner === '\\' && i + 1 < code.length) {
          const escaped = code[i + 1]!;
          out.push(maskStrings ? ` ${maskChar(escaped)}` : `${inner}${escaped}`);
          i += 2;
          continue;
        }
        if (inner === '"') {
          out.push('"');
          i += 1;
          break;
        }
        out.push(maskStrings ? maskChar(inner) : inner);
        i += 1;
      }
      continue;
    }

    // 字符字面量 `'a'` / `'\n'` / `'\xHH'` / `'\uHHHH'` / `'\u{H...}'`（排除标识符后缀撇号如 `rec'`、`x'`）
    if (ch === "'" && !isIdentChar(code[i - 1])) {
      if (code[i + 1] === '\\') {
        const kind = code[i + 2];
        const escapeLen =
          kind === 'x' && isHexCharEscape(code, i + 3, 2)
            ? 6
            : kind === 'u' && isHexCharEscape(code, i + 3, 4)
              ? 8
              : kind === 'u' && code[i + 3] === '{'
                ? getUnicodeBraceEscapeLen(code, i + 3)
                : i + 3 < code.length && code[i + 3] === "'"
                  ? 4
                  : 0;
        if (escapeLen > 0) {
          out.push(maskStrings ? `'${' '.repeat(escapeLen - 2)}'` : code.slice(i, i + escapeLen));
          i += escapeLen;
          continue;
        }
      }
      if (
        i + 2 < code.length &&
        code[i + 1] !== "'" &&
        code[i + 1] !== '\\' &&
        code[i + 1] !== '\n' &&
        code[i + 2] === "'"
      ) {
        out.push(maskStrings ? "' '" : code.slice(i, i + 3));
        i += 3;
        continue;
      }
    }

    if (interpBraceStack.length > 0) {
      if (ch === '{') {
        interpBraceStack[interpBraceStack.length - 1]! += 1;
        out.push('{');
        i += 1;
        continue;
      }
      if (ch === '}') {
        const nextDepth = interpBraceStack[interpBraceStack.length - 1]! - 1;
        interpBraceStack[interpBraceStack.length - 1] = nextDepth;
        out.push('}');
        i += 1;
        if (nextDepth === 0) {
          interpBraceStack.pop();
          inInterpString = true;
        }
        continue;
      }
    }

    out.push(ch);
    i += 1;
  }

  return out.join('');
};

/** 仅遮罩注释（保留字符串字面量与 `«...»`），适合提取定理头与统计代码字符数。 */
export const maskLeanComments = (code: string): string =>
  maskLeanSource(code, { maskStrings: false });

/** 遮罩注释与字符串/字符字面量内部，适合检测 `sorry`、作弊关键字与战术调用。 */
export const maskLeanNonCode = (code: string): string =>
  maskLeanSource(code, { maskStrings: true });

const OPEN_BRACKETS = new Set(['(', '[', '{', '⟨']);
const CLOSE_BRACKETS = new Set([')', ']', '}', '⟩']);

/**
 * 在已遮罩源码中，从 `fromIndex` 起查找括号深度为 0 的第一个 `:=` 位置。
 * 可避免把默认参数 `(x : Nat := 0)` 里的 `:=` 误判为定理头结束。
 */
export const findTopLevelAssign = (maskedCode: string, fromIndex = 0): number => {
  let depth = 0;
  let inGuillemet = false;
  for (let i = Math.max(0, fromIndex); i < maskedCode.length; i += 1) {
    const ch = maskedCode[i]!;
    if (inGuillemet) {
      if (ch === '»') inGuillemet = false;
      continue;
    }
    if (ch === '«') {
      inGuillemet = true;
      continue;
    }
    if (OPEN_BRACKETS.has(ch)) {
      depth += 1;
      continue;
    }
    if (CLOSE_BRACKETS.has(ch)) {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth === 0 && ch === ':' && maskedCode[i + 1] === '=') {
      return i;
    }
  }
  return -1;
};

/**
 * 在已遮罩源码中，从 `fromIndex` 起查找括号深度为 0 的声明头终止符（`:=`、`by` 或 `where`）。
 */
export const findTopLevelTerminator = (maskedCode: string, fromIndex = 0): number => {
  let depth = 0;
  let inGuillemet = false;
  for (let i = Math.max(0, fromIndex); i < maskedCode.length; i += 1) {
    const ch = maskedCode[i]!;
    if (inGuillemet) {
      if (ch === '»') inGuillemet = false;
      continue;
    }
    if (ch === '«') {
      inGuillemet = true;
      continue;
    }
    if (OPEN_BRACKETS.has(ch)) {
      depth += 1;
      continue;
    }
    if (CLOSE_BRACKETS.has(ch)) {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth !== 0) continue;
    if (ch === ':' && maskedCode[i + 1] === '=') return i;
    if (!isIdentChar(maskedCode[i - 1])) {
      if (maskedCode.startsWith('by', i) && !isIdentChar(maskedCode[i + 2])) return i;
      if (maskedCode.startsWith('where', i) && !isIdentChar(maskedCode[i + 5])) return i;
    }
  }
  return -1;
};
