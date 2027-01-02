import * as monaco from 'monaco-editor/editor/editor.api';
import { describe, expect, it } from 'vitest';
import { toMonacoCompletions } from './lsp-completion';

const fallback = new monaco.Range(1, 1, 1, 1);

describe('toMonacoCompletions', () => {
  it('把标签、类型、详情和文档转成 Monaco 结构', () => {
    const { suggestions, incomplete } = toMonacoCompletions(
      {
        isIncomplete: true,
        items: [
          {
            label: 'add',
            kind: 3,
            detail: 'Nat → Nat → Nat',
            documentation: { value: '加法' },
            insertText: 'add',
            sortText: 'a',
            filterText: 'add',
            preselect: true,
          },
        ],
      },
      fallback,
    );

    expect(incomplete).toBe(true);
    expect(suggestions[0]).toMatchObject({
      label: 'add',
      kind: monaco.languages.CompletionItemKind.Function,
      detail: 'Nat → Nat → Nat',
      documentation: '加法',
      insertText: 'add',
      sortText: 'a',
      filterText: 'add',
      preselect: true,
    });
  });

  it('优先使用服务端 textEdit 的范围', () => {
    const { suggestions } = toMonacoCompletions(
      [
        {
          label: 'add',
          textEdit: {
            range: {
              start: { line: 2, character: 3 },
              end: { line: 2, character: 5 },
            },
            newText: 'Nat.add',
          },
        },
      ],
      fallback,
    );

    expect(suggestions[0]?.insertText).toBe('Nat.add');
    expect(suggestions[0]?.range).toEqual(new monaco.Range(3, 4, 3, 6));
  });

  it('兼容 LSP 3.16+ InsertReplaceEdit（newText + insert/replace Range）与 snippet 格式', () => {
    const { suggestions } = toMonacoCompletions(
      [
        {
          label: 'induction',
          insertTextFormat: 2,
          textEdit: {
            newText: 'induction ${1:n}',
            insert: { start: { line: 0, character: 0 }, end: { line: 0, character: 2 } },
            replace: { start: { line: 0, character: 0 }, end: { line: 0, character: 9 } },
          },
        },
      ],
      fallback,
    );

    expect(suggestions[0]?.insertText).toBe('induction ${1:n}');
    expect(suggestions[0]?.insertTextRules).toBe(
      monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    );
    expect(suggestions[0]?.range).toEqual({
      insert: new monaco.Range(1, 1, 1, 3),
      replace: new monaco.Range(1, 1, 1, 10),
    });
  });

  it('空结果返回空列表', () => {
    expect(toMonacoCompletions(null, fallback)).toEqual({ suggestions: [], incomplete: false });
    expect(toMonacoCompletions([], fallback)).toEqual({ suggestions: [], incomplete: false });
    expect(toMonacoCompletions({}, fallback)).toEqual({ suggestions: [], incomplete: false });
  });

  it('兼容对象式 label、纯文本 documentation、缺失字段和未知 kind', () => {
    const { suggestions, incomplete } = toMonacoCompletions(
      {
        items: [
          {
            label: { label: 'Nat.succ' },
            kind: 999,
            documentation: '后继函数',
          },
          {
            label: 'exact',
            kind: 14,
            insertTextRules: undefined,
          } as Parameters<typeof toMonacoCompletions>[0] extends Array<infer T> ? T : never,
        ],
      },
      fallback,
    );

    expect(incomplete).toBe(false);
    expect(suggestions[0]).toMatchObject({
      label: 'Nat.succ',
      kind: monaco.languages.CompletionItemKind.Text,
      insertText: 'Nat.succ',
      range: fallback,
      documentation: '后继函数',
    });
    expect(suggestions[0]?.insertTextRules).toBeUndefined();
    expect('insertTextRules' in suggestions[0]!).toBe(false);
    expect(suggestions[1]).toMatchObject({
      label: 'exact',
      kind: monaco.languages.CompletionItemKind.Keyword,
    });
  });

  it('带 lineOffset 时扣回 TextEdit 行号，越界进入前导区则同时回退 range 与 insertText', () => {
    const { suggestions } = toMonacoCompletions(
      [
        {
          label: 'Nat.add',
          textEdit: {
            range: {
              start: { line: 12, character: 2 },
              end: { line: 12, character: 5 },
            },
            newText: 'Nat.add_comm',
          },
        },
        {
          label: 'prefix_item',
          insertText: 'safeFallback',
          textEdit: {
            range: {
              start: { line: 9, character: 0 },
              end: { line: 10, character: 4 },
            },
            newText: 'shouldNotUse',
          },
        },
        {
          label: 'zero_offset',
          textEdit: {
            range: {
              start: { line: 2, character: 0 },
              end: { line: 2, character: 3 },
            },
            newText: 'kept',
          },
        },
      ],
      fallback,
      10,
    );

    expect(suggestions[0]?.range).toEqual(new monaco.Range(3, 3, 3, 6));
    expect(suggestions[0]?.insertText).toBe('Nat.add_comm');

    expect(suggestions[1]?.range).toBe(fallback);
    expect(suggestions[1]?.insertText).toBe('safeFallback');

    const negativeOffset = toMonacoCompletions(
      [
        {
          label: 'neg',
          textEdit: {
            range: {
              start: { line: 2, character: 1 },
              end: { line: 2, character: 4 },
            },
            newText: 'negEdit',
          },
        },
      ],
      fallback,
      -3,
    );
    expect(negativeOffset.suggestions[0]?.range).toEqual(new monaco.Range(3, 2, 3, 5));
    expect(negativeOffset.suggestions[0]?.insertText).toBe('negEdit');
  });

  it('带 lineOffset 时扣回 InsertReplaceEdit 行号，任一范围越界则同时回退 range 与 insertText', () => {
    const { suggestions } = toMonacoCompletions(
      [
        {
          label: 'valid_ir',
          textEdit: {
            newText: 'replacedText',
            insert: { start: { line: 11, character: 1 }, end: { line: 11, character: 3 } },
            replace: { start: { line: 11, character: 1 }, end: { line: 11, character: 8 } },
          },
        },
        {
          label: 'partial_oob_ir',
          textEdit: {
            newText: 'badText',
            insert: { start: { line: 11, character: 1 }, end: { line: 11, character: 3 } },
            replace: { start: { line: 8, character: 0 }, end: { line: 11, character: 8 } },
          },
        },
      ],
      fallback,
      10,
    );

    expect(suggestions[0]?.insertText).toBe('replacedText');
    expect(suggestions[0]?.range).toEqual({
      insert: new monaco.Range(2, 2, 2, 4),
      replace: new monaco.Range(2, 2, 2, 9),
    });

    expect(suggestions[1]?.range).toBe(fallback);
    expect(suggestions[1]?.insertText).toBe('partial_oob_ir');
  });

  it('带 lineOffset 时偏移并过滤 additionalTextEdits，全被过滤时省略该字段', () => {
    const { suggestions } = toMonacoCompletions(
      [
        {
          label: 'mixed',
          additionalTextEdits: [
            {
              range: { start: { line: 5, character: 0 }, end: { line: 5, character: 4 } },
              newText: 'drop',
            },
            {
              range: { start: { line: 10, character: 2 }, end: { line: 10, character: 6 } },
              newText: 'keep',
            },
          ],
        },
        {
          label: 'all_dropped',
          additionalTextEdits: [
            {
              range: { start: { line: 0, character: 0 }, end: { line: 2, character: 0 } },
              newText: 'drop_all',
            },
          ],
        },
      ],
      fallback,
      10,
    );

    expect(suggestions[0]?.additionalTextEdits).toEqual([
      { range: new monaco.Range(1, 3, 1, 7), text: 'keep' },
    ]);
    expect('additionalTextEdits' in suggestions[1]!).toBe(false);
  });
});
