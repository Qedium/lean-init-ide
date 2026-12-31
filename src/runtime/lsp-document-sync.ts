/**
 * LSP 文档同步纯逻辑：消息形状、didOpen 文档守卫、增量编辑应用与全量 didChange 合并键。
 */
export type LspMessage = {
  jsonrpc?: string;
  id?: number | string;
  method?: string;
  params?: Record<string, unknown> & {
    textDocument?: { uri?: string; [key: string]: unknown };
    contentChanges?: Array<{
      text: string;
      range?: {
        start: { line: number; character: number };
        end: { line: number; character: number };
      };
    }>;
  };
  result?: { capabilities?: Record<string, unknown>; [key: string]: unknown };
  error?: { code: number; message: string };
};

export type ActiveDocument = {
  uri: string;
  languageId?: string;
  version?: number;
  text: string;
};

export const MAX_DOCUMENT_BYTES = 8 * 1024 ** 2;
const utf8Encoder = new TextEncoder();

export const isActiveDocument = (value: unknown): value is ActiveDocument => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const document = value as Record<string, unknown>;
  return (
    typeof document.uri === 'string' &&
    typeof document.text === 'string' &&
    (document.languageId === undefined || typeof document.languageId === 'string') &&
    (document.version === undefined || Number.isInteger(document.version))
  );
};

export const documentByteLength = (text: string): number => utf8Encoder.encode(text).byteLength;

const isFullTextChange = (change: unknown): boolean => {
  if (typeof change !== 'object' || change === null) return false;
  const entry = change as { range?: unknown; text?: unknown };
  return entry.range === undefined && typeof entry.text === 'string';
};

export const isFullTextDidChange = (message: LspMessage): string | undefined => {
  if (message.method !== 'textDocument/didChange') return undefined;
  const uri = message.params?.textDocument?.uri;
  const changes = message.params?.contentChanges;
  if (
    typeof uri !== 'string' ||
    !Array.isArray(changes) ||
    changes.length === 0 ||
    !changes.every(isFullTextChange)
  ) {
    return undefined;
  }
  return uri.toLowerCase();
};

const offsetOf = (text: string, position: { line: number; character: number }): number => {
  if (!Number.isFinite(position.line)) return position.line > 0 ? text.length : 0;
  let offset = 0;
  const targetLine = Math.max(0, Math.trunc(position.line));
  for (let line = 0; line < targetLine; line += 1) {
    const end = text.indexOf('\n', offset);
    if (end < 0) return text.length;
    offset = end + 1;
  }
  const nextNewline = text.indexOf('\n', offset);
  let lineEnd = nextNewline < 0 ? text.length : nextNewline;
  if (lineEnd > offset && text.charCodeAt(lineEnd - 1) === 13) {
    lineEnd -= 1;
  }
  if (!Number.isFinite(position.character)) return position.character > 0 ? lineEnd : offset;
  const character = Math.max(0, Math.trunc(position.character));
  return Math.min(offset + character, lineEnd);
};

export const applyDocumentChanges = (
  text: string,
  changes: NonNullable<NonNullable<LspMessage['params']>['contentChanges']> | undefined,
): string => {
  let nextText = text;
  for (const change of changes ?? []) {
    if (change.range) {
      const startOffset = offsetOf(nextText, change.range.start);
      const endOffset = Math.max(startOffset, offsetOf(nextText, change.range.end));
      nextText = nextText.slice(0, startOffset) + change.text + nextText.slice(endOffset);
    } else {
      nextText = change.text;
    }
  }
  return nextText;
};
