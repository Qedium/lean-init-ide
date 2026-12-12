/**
 * 隐藏前导代码（Hidden Prelude）辅助工具：
 * 面向自然数游戏等需要隐式前置定义/已解锁引理的关卡场景，
 * 在不改动 Lean WASM 运行时的前提下，将前导代码仅发给 LSP，
 * 并在编辑器行号与诊断/跳转位置之间做双向无感平移。
 */
import type { LspDiagnostic } from '../runtime/lean-session';

export type NormalizedPrefix = {
  readonly text: string;
  readonly lineCount: number;
};

export type LineRangeLike = {
  range: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
};

/** 规范化前导代码：统一换行、补齐唯一末尾换行，并统计占用的物理行数。 */
export const normalizePrefix = (prefix?: string): NormalizedPrefix => {
  if (!prefix) return { text: '', lineCount: 0 };
  const unix = prefix.replace(/\r\n/g, '\n');
  if (unix.trim().length === 0) return { text: '', lineCount: 0 };
  const text = unix.endsWith('\n') ? unix : `${unix}\n`;
  return {
    text,
    lineCount: text.split('\n').length - 1,
  };
};

/** 将前导代码拼到用户可见代码之前，供 Lean LSP 检查与求目标。 */
export const prependHiddenPrefix = (prefix: NormalizedPrefix, userCode: string): string =>
  prefix.lineCount > 0 ? `${prefix.text}${userCode}` : userCode;

/** 将 LSP 返回的诊断位置从完整文档坐标系平移回用户可见编辑器行号。 */
export const shiftDiagnosticFromPrefix = (
  diagnostic: LspDiagnostic,
  lineOffset: number,
): LspDiagnostic => {
  if (lineOffset <= 0) return diagnostic;
  const rawStartLine = diagnostic.range.start.line - lineOffset;
  const rawEndLine = diagnostic.range.end.line - lineOffset;
  const start =
    rawStartLine < 0
      ? { line: 0, character: 0 }
      : { line: rawStartLine, character: diagnostic.range.start.character };
  const end =
    rawEndLine < 0
      ? { line: 0, character: 0 }
      : { line: rawEndLine, character: diagnostic.range.end.character };
  if (end.line < start.line || (end.line === start.line && end.character < start.character)) {
    return { ...diagnostic, range: { start, end: { ...start } } };
  }
  return { ...diagnostic, range: { start, end } };
};

/** 批量将诊断列表从完整文档坐标回映到用户代码坐标系，并过滤仅发生在隐藏前导内的非 Error 警告。 */
export const shiftDiagnosticsFromPrefix = (
  diagnostics: readonly LspDiagnostic[],
  lineOffset: number,
): LspDiagnostic[] =>
  lineOffset <= 0
    ? [...diagnostics]
    : diagnostics
        .filter((diag) => (diag.severity ?? 1) === 1 || diag.range.end.line >= lineOffset)
        .map((diag) => shiftDiagnosticFromPrefix(diag, lineOffset));

/** 将跳转目标位置映射回用户代码坐标系；落在隐藏前导内部的定义返回 null（不跳转暴露前导源码）。 */
export const shiftLocationFromPrefix = <T extends LineRangeLike>(
  location: T,
  lineOffset: number,
): T | null => {
  if (lineOffset <= 0) return location;
  if (location.range.start.line < lineOffset || location.range.end.line < lineOffset) return null;
  return {
    ...location,
    range: {
      start: {
        line: location.range.start.line - lineOffset,
        character: location.range.start.character,
      },
      end: {
        line: location.range.end.line - lineOffset,
        character: location.range.end.character,
      },
    },
  };
};
