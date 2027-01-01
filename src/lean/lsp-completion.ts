import * as monaco from 'monaco-editor/editor/editor.api';

/** LSP 的 CompletionItem 子集，只保留 Lean 服务实际会返回、我们也用得到的字段。 */
export type LspPosition = { line: number; character: number };
export type LspRange = { start: LspPosition; end: LspPosition };
export type LspTextEdit = { range: LspRange; newText: string };
export type LspInsertReplaceEdit = { newText: string; insert: LspRange; replace: LspRange };
export type LspCompletionItem = {
  label: string | { label: string };
  kind?: number;
  detail?: string;
  documentation?: string | { value: string };
  insertText?: string;
  insertTextFormat?: number;
  textEdit?: LspTextEdit | LspInsertReplaceEdit;
  additionalTextEdits?: LspTextEdit[];
  sortText?: string;
  filterText?: string;
  preselect?: boolean;
};
export type LspCompletionResult =
  LspCompletionItem[] | { isIncomplete?: boolean; items?: LspCompletionItem[] } | null;

const KIND: Record<number, monaco.languages.CompletionItemKind> = {
  1: monaco.languages.CompletionItemKind.Text,
  2: monaco.languages.CompletionItemKind.Method,
  3: monaco.languages.CompletionItemKind.Function,
  4: monaco.languages.CompletionItemKind.Constructor,
  5: monaco.languages.CompletionItemKind.Field,
  6: monaco.languages.CompletionItemKind.Variable,
  7: monaco.languages.CompletionItemKind.Class,
  8: monaco.languages.CompletionItemKind.Interface,
  9: monaco.languages.CompletionItemKind.Module,
  10: monaco.languages.CompletionItemKind.Property,
  11: monaco.languages.CompletionItemKind.Unit,
  12: monaco.languages.CompletionItemKind.Value,
  13: monaco.languages.CompletionItemKind.Enum,
  14: monaco.languages.CompletionItemKind.Keyword,
  15: monaco.languages.CompletionItemKind.Snippet,
  16: monaco.languages.CompletionItemKind.Color,
  17: monaco.languages.CompletionItemKind.File,
  18: monaco.languages.CompletionItemKind.Reference,
  19: monaco.languages.CompletionItemKind.Folder,
  20: monaco.languages.CompletionItemKind.EnumMember,
  21: monaco.languages.CompletionItemKind.Constant,
  22: monaco.languages.CompletionItemKind.Struct,
  23: monaco.languages.CompletionItemKind.Event,
  24: monaco.languages.CompletionItemKind.Operator,
  25: monaco.languages.CompletionItemKind.TypeParameter,
};

const kindOf = (kind?: number): monaco.languages.CompletionItemKind =>
  KIND[kind ?? 1] ?? monaco.languages.CompletionItemKind.Text;

const shiftRangeFromPrefix = (range: LspRange, lineOffset: number): LspRange | null => {
  if (lineOffset <= 0) return range;
  if (range.start.line < lineOffset || range.end.line < lineOffset) return null;
  return {
    start: { line: range.start.line - lineOffset, character: range.start.character },
    end: { line: range.end.line - lineOffset, character: range.end.character },
  };
};

const rangeOf = (range: LspRange): monaco.Range =>
  new monaco.Range(
    range.start.line + 1,
    range.start.character + 1,
    range.end.line + 1,
    range.end.character + 1,
  );

const labelOf = (label: LspCompletionItem['label']): string =>
  typeof label === 'string' ? label : label.label;

const isInsertReplaceEdit = (
  edit: LspTextEdit | LspInsertReplaceEdit | undefined,
): edit is LspInsertReplaceEdit => edit !== undefined && 'insert' in edit && 'replace' in edit;

/**
 * 把 LSP CompletionItem 转成 Monaco 的补全项。
 *
 * 优先采用服务端给的 textEdit 范围：字段补全时 Lean 会把 `.` 一起纳入替换范围，
 * 只用当前单词的范围会插出 `Nat.Nat.add` 这类重复前缀；同时支持 LSP 3.16+ InsertReplaceEdit。
 * 当存在隐藏前导行偏移（lineOffset > 0）时，将服务端返回的行号扣回用户坐标系；
 * 若编辑范围落入隐藏前导区内，则同时回退 range 与 insertText。
 */
export const toMonacoCompletion = (
  item: LspCompletionItem,
  fallbackRange: monaco.Range,
  lineOffset = 0,
): monaco.languages.CompletionItem => {
  const edit = item.textEdit;
  const fallbackInsertText = item.insertText ?? labelOf(item.label);
  let insertText = fallbackInsertText;
  let range: monaco.languages.CompletionItem['range'] = fallbackRange;

  if (isInsertReplaceEdit(edit)) {
    const insert = shiftRangeFromPrefix(edit.insert, lineOffset);
    const replace = shiftRangeFromPrefix(edit.replace, lineOffset);
    if (insert && replace) {
      range = { insert: rangeOf(insert), replace: rangeOf(replace) };
      insertText = edit.newText;
    }
  } else if (edit) {
    const shifted = shiftRangeFromPrefix(edit.range, lineOffset);
    if (shifted) {
      range = rangeOf(shifted);
      insertText = edit.newText;
    }
  }

  const shiftedAdditionalTextEdits = (item.additionalTextEdits ?? [])
    .map((additionalEdit) => {
      const shifted = shiftRangeFromPrefix(additionalEdit.range, lineOffset);
      return shifted ? { range: rangeOf(shifted), text: additionalEdit.newText } : null;
    })
    .filter((entry): entry is { range: monaco.Range; text: string } => entry !== null);

  const documentation =
    typeof item.documentation === 'string' ? item.documentation : item.documentation?.value;
  const completion: monaco.languages.CompletionItem = {
    label: labelOf(item.label),
    kind: kindOf(item.kind),
    insertText,
    range,
    ...(item.insertTextFormat === 2
      ? { insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet }
      : {}),
    ...(item.detail !== undefined ? { detail: item.detail } : {}),
    ...(documentation !== undefined ? { documentation } : {}),
    ...(item.sortText !== undefined ? { sortText: item.sortText } : {}),
    ...(item.filterText !== undefined ? { filterText: item.filterText } : {}),
    ...(item.preselect !== undefined ? { preselect: item.preselect } : {}),
  };

  if (shiftedAdditionalTextEdits.length > 0) {
    completion.additionalTextEdits = shiftedAdditionalTextEdits;
  }

  return completion;
};

export const toMonacoCompletions = (
  result: LspCompletionResult,
  fallbackRange: monaco.Range,
  lineOffset = 0,
): { suggestions: monaco.languages.CompletionItem[]; incomplete: boolean } => {
  if (!result) return { suggestions: [], incomplete: false };
  const items = Array.isArray(result) ? result : (result.items ?? []);
  return {
    suggestions: items.map((item) => toMonacoCompletion(item, fallbackRange, lineOffset)),
    incomplete: Array.isArray(result) ? false : (result.isIncomplete ?? false),
  };
};
