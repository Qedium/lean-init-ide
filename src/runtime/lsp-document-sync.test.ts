// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  applyDocumentChanges,
  documentByteLength,
  isActiveDocument,
  isFullTextDidChange,
} from './lsp-document-sync';

describe('isActiveDocument', () => {
  it('accepts valid active documents with optional metadata', () => {
    expect(isActiveDocument({ uri: 'file:///Main.lean', text: 'def x := 1' })).toBe(true);
    expect(
      isActiveDocument({
        uri: 'file:///Main.lean',
        text: '',
        languageId: 'lean4',
        version: 1,
      }),
    ).toBe(true);
  });

  it('rejects null, arrays, primitives, and malformed fields', () => {
    expect(isActiveDocument(null)).toBe(false);
    expect(isActiveDocument(undefined)).toBe(false);
    expect(isActiveDocument([])).toBe(false);
    expect(isActiveDocument('text')).toBe(false);
    expect(isActiveDocument({ uri: 123, text: 'a' })).toBe(false);
    expect(isActiveDocument({ uri: 'file:///a.lean', text: 123 })).toBe(false);
    expect(isActiveDocument({ uri: 'file:///a.lean', text: 'a', languageId: 1 })).toBe(false);
    expect(isActiveDocument({ uri: 'file:///a.lean', text: 'a', version: '1' })).toBe(false);
  });

  it('rejects non-integer version numbers', () => {
    for (const version of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      1.5,
      -0.5,
    ]) {
      expect(isActiveDocument({ uri: 'file:///a.lean', text: 'a', version })).toBe(false);
    }
  });
});

describe('documentByteLength', () => {
  it('returns UTF-8 byte length including multibyte characters', () => {
    expect(documentByteLength('')).toBe(0);
    expect(documentByteLength('abc')).toBe(3);
    expect(documentByteLength('你好')).toBe(6);
    expect(documentByteLength('∀ x, x = x')).toBe(12);
  });
});

describe('isFullTextDidChange', () => {
  it('returns lowercased URI for full-text didChange messages', () => {
    expect(
      isFullTextDidChange({
        method: 'textDocument/didChange',
        params: {
          textDocument: { uri: 'File:///Main.LEAN' },
          contentChanges: [{ text: 'new text' }],
        },
      }),
    ).toBe('file:///main.lean');
  });

  it('returns undefined for non-didChange, missing fields, empty or ranged changes', () => {
    expect(isFullTextDidChange({ method: 'textDocument/didOpen' })).toBeUndefined();
    expect(
      isFullTextDidChange({
        method: 'textDocument/didChange',
        params: { textDocument: {}, contentChanges: [{ text: 'x' }] },
      }),
    ).toBeUndefined();
    expect(
      isFullTextDidChange({
        method: 'textDocument/didChange',
        params: { textDocument: { uri: 'file:///a.lean' }, contentChanges: [] },
      }),
    ).toBeUndefined();
    expect(
      isFullTextDidChange({
        method: 'textDocument/didChange',
        params: {
          textDocument: { uri: 'file:///a.lean' },
          contentChanges: [
            {
              range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
              text: 'y',
            },
          ],
        },
      }),
    ).toBeUndefined();
  });

  it('returns undefined for malformed contentChanges entries', () => {
    const malformedChanges: unknown[] = [
      null,
      undefined,
      'text',
      [],
      {},
      { text: 123 },
      { text: null },
      { range: undefined },
      [{ text: 'valid' }, null],
      [{ text: 'valid' }, { text: 42 }],
      [{ text: 'valid' }, { range: undefined }],
    ];

    for (const contentChanges of malformedChanges) {
      expect(
        isFullTextDidChange({
          method: 'textDocument/didChange',
          params: {
            textDocument: { uri: 'file:///a.lean' },
            contentChanges: contentChanges as never,
          },
        }),
      ).toBeUndefined();
    }
  });
});

describe('applyDocumentChanges', () => {
  it('returns original text when changes are undefined or empty', () => {
    expect(applyDocumentChanges('hello', undefined)).toBe('hello');
    expect(applyDocumentChanges('hello', [])).toBe('hello');
  });

  it('replaces entire document for full-text change', () => {
    expect(applyDocumentChanges('old', [{ text: 'new' }])).toBe('new');
  });

  it('applies sequential incremental edits', () => {
    const result = applyDocumentChanges('alpha\nbeta\ngamma', [
      {
        range: { start: { line: 1, character: 0 }, end: { line: 1, character: 4 } },
        text: 'BETA',
      },
      {
        range: { start: { line: 2, character: 5 }, end: { line: 2, character: 5 } },
        text: '!',
      },
    ]);
    expect(result).toBe('alpha\nBETA\ngamma!');
  });

  it('handles CRLF line endings without corrupting line boundaries', () => {
    const result = applyDocumentChanges('abc\r\ndef\r\nghi', [
      {
        range: { start: { line: 0, character: 3 }, end: { line: 0, character: 99 } },
        text: '!',
      },
    ]);
    expect(result).toBe('abc!\r\ndef\r\nghi');
  });

  it('clamps past-EOF, negative, and fractional positions safely', () => {
    expect(
      applyDocumentChanges('one\ntwo', [
        {
          range: { start: { line: 99, character: 0 }, end: { line: 100, character: 5 } },
          text: '\nthree',
        },
      ]),
    ).toBe('one\ntwo\nthree');

    expect(
      applyDocumentChanges('abc\ndef', [
        {
          range: { start: { line: -2, character: -5 }, end: { line: 0.9, character: 1.9 } },
          text: 'X',
        },
      ]),
    ).toBe('Xbc\ndef');
  });

  it('handles NaN, +Infinity, and -Infinity positions safely', () => {
    expect(
      applyDocumentChanges('ab\ncd', [
        {
          range: {
            start: { line: Number.NaN, character: Number.NaN },
            end: { line: 0, character: 1 },
          },
          text: 'Z',
        },
      ]),
    ).toBe('Zb\ncd');

    expect(
      applyDocumentChanges('ab\ncd', [
        {
          range: {
            start: { line: Number.POSITIVE_INFINITY, character: 0 },
            end: { line: Number.POSITIVE_INFINITY, character: 0 },
          },
          text: '!',
        },
      ]),
    ).toBe('ab\ncd!');

    expect(
      applyDocumentChanges('ab\ncd', [
        {
          range: {
            start: { line: Number.NEGATIVE_INFINITY, character: 0 },
            end: { line: 0, character: Number.POSITIVE_INFINITY },
          },
          text: 'XY',
        },
      ]),
    ).toBe('XY\ncd');

    expect(
      applyDocumentChanges('ab\ncd', [
        {
          range: {
            start: { line: 1, character: Number.NEGATIVE_INFINITY },
            end: { line: 1, character: 1 },
          },
          text: 'Q',
        },
      ]),
    ).toBe('ab\nQd');
  });

  it('clamps inverted range (start > end) without duplicating or deleting text', () => {
    expect(
      applyDocumentChanges('abcdef', [
        {
          range: { start: { line: 0, character: 4 }, end: { line: 0, character: 2 } },
          text: '',
        },
      ]),
    ).toBe('abcdef');

    expect(
      applyDocumentChanges('abcdef', [
        {
          range: { start: { line: 0, character: 4 }, end: { line: 0, character: 2 } },
          text: 'X',
        },
      ]),
    ).toBe('abcdXef');
  });
});
