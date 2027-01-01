import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as monaco from 'monaco-editor/editor/editor.api';
import { zh } from '../../i18n/zh';
import { createLspProvidersController } from './lsp-providers';

const URI = 'file:///workspace/Main.lean';

const setup = (lines: string[]) => {
  const registered: {
    hover?: monaco.languages.HoverProvider;
    completion?: monaco.languages.CompletionItemProvider;
    definition?: monaco.languages.DefinitionProvider;
  } = {};
  const cursorListeners: Array<() => void> = [];
  const disposables = Array.from({ length: 4 }, () => ({ dispose: vi.fn() }));
  let cursor = { lineNumber: 1, column: 3 };
  const text = lines.join('\n');

  const monacoApi = {
    Range: class {
      startLineNumber: number;
      startColumn: number;
      endLineNumber: number;
      endColumn: number;
      constructor(
        startLineNumber: number,
        startColumn: number,
        endLineNumber: number,
        endColumn: number,
      ) {
        this.startLineNumber = startLineNumber;
        this.startColumn = startColumn;
        this.endLineNumber = endLineNumber;
        this.endColumn = endColumn;
      }
    },
    Uri: { parse: (raw: string) => raw },
    languages: {
      registerHoverProvider: (_id: string, provider: monaco.languages.HoverProvider) => {
        registered.hover = provider;
        return disposables[0]!;
      },
      registerCompletionItemProvider: (
        _id: string,
        provider: monaco.languages.CompletionItemProvider,
      ) => {
        registered.completion = provider;
        return disposables[1]!;
      },
      registerDefinitionProvider: (_id: string, provider: monaco.languages.DefinitionProvider) => {
        registered.definition = provider;
        return disposables[2]!;
      },
    },
  } as unknown as typeof monaco;

  const model = {
    getVersionId: () => 1,
    getLinesContent: () => lines,
    getLineContent: (ln: number) => lines[ln - 1] ?? '',
    getValue: () => text,
    getWordUntilPosition: () => ({ startColumn: 1, endColumn: 3 }),
  } as unknown as monaco.editor.ITextModel;

  const editor = {
    getPosition: () => cursor,
    onDidChangeCursorPosition: (cb: () => void) => {
      cursorListeners.push(cb);
      return disposables[3]!;
    },
  } as unknown as monaco.editor.IStandaloneCodeEditor;

  return {
    monacoApi,
    model,
    editor,
    registered,
    disposables,
    setLine: (ln: number) => {
      cursor = { lineNumber: ln, column: 3 };
      for (const cb of cursorListeners) cb();
    },
  };
};

describe('createLspProvidersController', () => {
  const t = zh.playground;

  afterEach(() => {
    vi.useRealTimers();
  });

  it('注册 Hover/Completion/Definition 并转发 LSP，dispose 时全数注销', async () => {
    const statementEl = document.createElement('div');
    const goalTexts: string[] = [];
    const logs: string[] = [];
    const env = setup(['theorem demo : True := by', '  sorry']);
    const sessionRequest = vi.fn(async (method: string) => {
      if (method === 'textDocument/hover') return { contents: { value: 'True : Prop' } };
      if (method === 'textDocument/completion') {
        return { items: [{ label: 'Nat.add_comm', kind: 3 }] };
      }
      if (method === 'textDocument/definition') {
        return [
          { uri: URI, range: { start: { line: 0, character: 0 }, end: { line: 0, character: 7 } } },
          {
            uri: 'file:///other.lean',
            range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
          },
        ];
      }
      return {};
    });

    const controller = createLspProvidersController({
      uri: URI,
      t,
      monacoApi: env.monacoApi,
      model: env.model,
      editor: env.editor,
      statementEl,
      setGoalText: (text) => goalTexts.push(text),
      isSessionReady: () => true,
      whenSessionReady: async () => true,
      flushChange: () => {},
      sessionRequest: sessionRequest as never,
      log: (m) => logs.push(m),
    });

    expect(statementEl.textContent).toContain('theorem demo');

    const hover = await env.registered.hover!.provideHover(
      env.model,
      { lineNumber: 1, column: 1 } as monaco.Position,
      {} as never,
    );
    expect(hover?.contents).toEqual([{ value: 'True : Prop' }]);

    const comp = await env.registered.completion!.provideCompletionItems(
      env.model,
      { lineNumber: 1, column: 3 } as monaco.Position,
      {} as never,
      {} as never,
    );
    expect(comp?.suggestions).toHaveLength(1);

    const defs = (await env.registered.definition!.provideDefinition(
      env.model,
      { lineNumber: 1, column: 3 } as monaco.Position,
      {} as never,
    )) as unknown[];
    expect(defs).toHaveLength(1);

    controller.dispose();
    for (const d of env.disposables) expect(d.dispose).toHaveBeenCalledTimes(1);
  });

  it('正确处理 plainGoal 渲染、sorry 行提示、瞬态重试与 MethodNotFound 禁用', async () => {
    vi.useFakeTimers();
    const statementEl = document.createElement('div');
    const goalTexts: string[] = [];
    const env = setup(['theorem demo : True := by', '  sorry']);
    let mode: 'rendered' | 'empty' | 'transient' | 'not-found' = 'rendered';
    const sessionRequest = vi.fn(async () => {
      if (mode === 'rendered') return { rendered: '```lean\n⊢ True\n```' };
      if (mode === 'empty') return { goals: [] };
      if (mode === 'transient') {
        mode = 'rendered';
        throw new Error('Request cancelled');
      }
      throw { code: -32601, message: 'Method not found' };
    });

    const controller = createLspProvidersController({
      uri: URI,
      t,
      monacoApi: env.monacoApi,
      model: env.model,
      editor: env.editor,
      statementEl,
      setGoalText: (text) => goalTexts.push(text),
      isSessionReady: () => true,
      whenSessionReady: async () => true,
      flushChange: () => {},
      sessionRequest: sessionRequest as never,
      log: () => {},
    });

    await controller.requestGoal();
    expect(goalTexts.at(-1)).toBe('⊢ True');

    // 光标落到 sorry 行且空目标时给出 sorry 专属提示。
    env.setLine(2);
    mode = 'empty';
    await controller.requestGoal();
    expect(goalTexts.at(-1)).toBe(t.goalSorryHint);

    // 瞬态错误在 150ms 后自动重试成功。
    mode = 'transient';
    await controller.requestGoal();
    await vi.advanceTimersByTimeAsync(150);
    await Promise.resolve();
    expect(goalTexts.at(-1)).toBe('⊢ True');

    // MethodNotFound 后永久切换不支持文案并停止发请求。
    mode = 'not-found';
    await controller.requestGoal();
    expect(goalTexts.at(-1)).toBe(t.goalUnsupported);
    const countBefore = sessionRequest.mock.calls.length;
    await controller.requestGoal();
    expect(sessionRequest.mock.calls.length).toBe(countBefore);

    controller.dispose();
  });

  it('带隐藏前导行偏移时，发送请求加偏移并将同文件 Definition 行号扣回用户坐标系', async () => {
    const statementEl = document.createElement('div');
    const env = setup(['theorem demo : True := by', '  trivial']);
    const sessionRequest = vi.fn(async (method: string) => {
      if (method === '$/lean/plainGoal') return { rendered: '```lean\n⊢ True\n```' };
      if (method === 'textDocument/completion') {
        return {
          items: [
            {
              label: 'valid',
              textEdit: {
                range: { start: { line: 11, character: 0 }, end: { line: 11, character: 2 } },
                newText: 'trivial',
              },
            },
            {
              label: 'prefix_edit',
              textEdit: {
                range: { start: { line: 2, character: 0 }, end: { line: 2, character: 4 } },
                newText: 'hidden',
              },
            },
          ],
        };
      }
      if (method === 'textDocument/definition') {
        return [
          // 落在前导内的定义应被过滤，不暴露隐藏前缀
          { uri: URI, range: { start: { line: 2, character: 0 }, end: { line: 2, character: 4 } } },
          // 落在用户代码第 1 行（真实 LSP 第 11 行）的定义应扣回为 Monaco 第 2 行
          {
            uri: URI,
            range: { start: { line: 11, character: 2 }, end: { line: 11, character: 6 } },
          },
        ];
      }
      return null;
    });

    const controller = createLspProvidersController({
      uri: URI,
      t,
      monacoApi: env.monacoApi,
      model: env.model,
      editor: env.editor,
      statementEl,
      setGoalText: () => {},
      isSessionReady: () => true,
      whenSessionReady: async () => true,
      flushChange: () => {},
      sessionRequest: sessionRequest as never,
      log: () => {},
      lineOffset: 10,
    });

    env.setLine(2);
    await controller.requestGoal();
    expect(sessionRequest).toHaveBeenCalledWith('$/lean/plainGoal', {
      textDocument: { uri: URI },
      position: { line: 11, character: 2 },
    });

    const comp = await env.registered.completion?.provideCompletionItems(
      env.model,
      { lineNumber: 2, column: 3 } as never,
      {} as never,
      {} as never,
    );
    expect(comp?.suggestions[0]).toMatchObject({
      label: 'valid',
      insertText: 'trivial',
      range: expect.objectContaining({
        startLineNumber: 2,
        startColumn: 1,
        endLineNumber: 2,
        endColumn: 3,
      }),
    });
    expect(comp?.suggestions[1]).toMatchObject({
      label: 'prefix_edit',
      insertText: 'prefix_edit',
      range: expect.objectContaining({
        startLineNumber: 2,
        startColumn: 1,
        endLineNumber: 2,
        endColumn: 3,
      }),
    });

    const defs = await env.registered.definition?.provideDefinition(
      env.model,
      { lineNumber: 2, column: 3 } as never,
      {} as never,
    );
    expect(defs).toEqual([
      {
        uri: URI,
        range: expect.objectContaining({ startLineNumber: 2, endLineNumber: 2 }),
      },
    ]);

    controller.dispose();
  });

  it('会话未就绪时短路，LSP 请求异常、空结果与各种返回结构均安全降级', async () => {
    const statementEl = document.createElement('div');
    const logs: string[] = [];
    const env = setup(['theorem demo : True := by', '  sorry']);
    let ready = false;
    const flushChange = vi.fn();
    const sessionRequest = vi.fn();
    const controller = createLspProvidersController({
      uri: URI,
      t,
      monacoApi: env.monacoApi,
      model: env.model,
      editor: env.editor,
      statementEl,
      setGoalText: () => {},
      isSessionReady: () => ready,
      whenSessionReady: async () => ready,
      flushChange,
      sessionRequest: sessionRequest as never,
      log: (m) => logs.push(m),
    });

    expect(
      await env.registered.hover!.provideHover(
        env.model,
        { lineNumber: 1, column: 1 } as monaco.Position,
        {} as never,
      ),
    ).toBeNull();
    expect(
      await env.registered.completion!.provideCompletionItems(
        env.model,
        { lineNumber: 1, column: 3 } as monaco.Position,
        {} as never,
        {} as never,
      ),
    ).toEqual({ suggestions: [], incomplete: false });
    expect(
      await env.registered.definition!.provideDefinition(
        env.model,
        { lineNumber: 1, column: 3 } as monaco.Position,
        {} as never,
      ),
    ).toBeNull();
    expect(flushChange).not.toHaveBeenCalled();

    ready = true;
    sessionRequest
      .mockRejectedValueOnce(new Error('hover failed'))
      .mockRejectedValueOnce('completion failed')
      .mockResolvedValueOnce({ contents: ['plain', { value: 'typed' }] })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        uri: URI.toUpperCase(),
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
      });

    expect(
      await env.registered.hover!.provideHover(
        env.model,
        { lineNumber: 1, column: 1 } as monaco.Position,
        {} as never,
      ),
    ).toBeNull();
    expect(logs.some((m) => m.includes('hover failed'))).toBe(true);

    await env.registered.completion!.provideCompletionItems(
      env.model,
      { lineNumber: 1, column: 3 } as monaco.Position,
      {} as never,
      {} as never,
    );
    expect(logs.some((m) => m.includes('completion failed'))).toBe(true);

    const hover = await env.registered.hover!.provideHover(
      env.model,
      { lineNumber: 1, column: 1 } as monaco.Position,
      {} as never,
    );
    expect(hover?.contents).toEqual([{ value: 'plain' }, { value: 'typed' }]);
    expect(
      await env.registered.hover!.provideHover(
        env.model,
        { lineNumber: 1, column: 1 } as monaco.Position,
        {} as never,
      ),
    ).toBeNull();

    await env.registered.completion!.provideCompletionItems(
      env.model,
      { lineNumber: 1, column: 3 } as monaco.Position,
      {} as never,
      {} as never,
    );
    const defs = await env.registered.definition!.provideDefinition(
      env.model,
      { lineNumber: 1, column: 3 } as monaco.Position,
      {} as never,
    );
    expect(defs).toHaveLength(1);

    // definition 结果 URI 不匹配 / 偏移过滤为空时返回空数组
    sessionRequest.mockResolvedValueOnce([
      {
        uri: 'file:///other.lean',
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
      },
    ]);
    expect(
      await env.registered.definition!.provideDefinition(
        env.model,
        { lineNumber: 1, column: 3 } as monaco.Position,
        {} as never,
      ),
    ).toEqual([]);

    // updateStatement：无光标、版本/行号未变、声明为空
    const getPositionSpy = vi.spyOn(env.editor, 'getPosition');
    getPositionSpy.mockReturnValueOnce(null);
    controller.updateStatement();
    vi.spyOn(env.model, 'getVersionId').mockReturnValue(2);
    controller.updateStatement();
    expect(statementEl.textContent).toContain('theorem demo');
    getPositionSpy.mockRestore();

    const emptyStatement = document.createElement('div');
    const commentEnv = setup(['-- comment only']);
    const commentController = createLspProvidersController({
      uri: URI,
      t,
      monacoApi: commentEnv.monacoApi,
      model: commentEnv.model,
      editor: commentEnv.editor,
      statementEl: emptyStatement,
      setGoalText: () => {},
      isSessionReady: () => true,
      whenSessionReady: async () => true,
      flushChange: () => {},
      sessionRequest: (async () => null) as never,
      log: () => {},
    });
    expect(emptyStatement.hidden).toBe(true);
    commentController.dispose();

    controller.dispose();
  });

  it('plainGoal 空结果区分为 goalHint / goalEmpty，覆盖序列失效、非瞬态错误与定时器取消', async () => {
    vi.useFakeTimers();
    const statementEl = document.createElement('div');
    const goalTexts: string[] = [];
    const logs: string[] = [];
    const env = setup(['theorem demo : True := by', '  sorry']);
    let ready = true;
    let requestImpl: () => Promise<unknown> = async () => ({ rendered: '', goals: [] });
    const sessionRequest = vi.fn(() => requestImpl());
    const controller = createLspProvidersController({
      uri: URI,
      t,
      monacoApi: env.monacoApi,
      model: env.model,
      editor: env.editor,
      statementEl,
      setGoalText: (text) => goalTexts.push(text),
      isSessionReady: () => ready,
      whenSessionReady: async () => ready,
      flushChange: () => {},
      sessionRequest: sessionRequest as never,
      log: (m) => logs.push(m),
    });

    ready = false;
    await controller.requestGoal();
    expect(sessionRequest).not.toHaveBeenCalled();
    ready = true;

    const getPositionSpy = vi.spyOn(env.editor, 'getPosition');
    getPositionSpy.mockReturnValueOnce(null);
    await controller.requestGoal();
    expect(sessionRequest).not.toHaveBeenCalled();
    getPositionSpy.mockRestore();

    // goals 数组兜底拼接
    requestImpl = async () => ({ goals: ['g1', 'g2'] });
    await controller.requestGoal();
    expect(goalTexts.at(-1)).toBe('g1\n\ng2');

    // 声明头行且全文含 sorry -> goalHint
    env.setLine(1);
    requestImpl = async () => ({ rendered: '', goals: [] });
    await controller.requestGoal();
    expect(goalTexts.at(-1)).toBe(t.goalHint);

    // 非 sorry 声明头 -> goalEmpty
    const cleanEnv = setup(['theorem demo : True := by', '  trivial']);
    const cleanGoalTexts: string[] = [];
    const cleanController = createLspProvidersController({
      uri: URI,
      t,
      monacoApi: cleanEnv.monacoApi,
      model: cleanEnv.model,
      editor: cleanEnv.editor,
      statementEl: document.createElement('div'),
      setGoalText: (text) => cleanGoalTexts.push(text),
      isSessionReady: () => true,
      whenSessionReady: async () => true,
      flushChange: () => {},
      sessionRequest: (async () => ({ rendered: '', goals: [] })) as never,
      log: () => {},
    });
    cleanEnv.setLine(1);
    await cleanController.requestGoal();
    expect(cleanGoalTexts.at(-1)).toBe(t.goalEmpty);
    cleanController.dispose();

    // 请求在途期间 bumpGoalSeq 使结果失效
    let resolvePending!: (value: unknown) => void;
    requestImpl = () =>
      new Promise((resolve) => {
        resolvePending = resolve;
      });
    const pending = controller.requestGoal();
    controller.bumpGoalSeq();
    resolvePending({ rendered: '```lean\n⊢ X\n```' });
    await pending;
    expect(goalTexts.at(-1)).not.toBe('⊢ X');

    // 非瞬态 Error / string 均只记录日志
    requestImpl = async () => {
      throw new Error('fatal');
    };
    await controller.requestGoal();
    requestImpl = async () => {
      throw 'plain failure';
    };
    await controller.requestGoal();
    expect(logs.some((m) => m.includes('fatal'))).toBe(true);
    expect(logs.some((m) => m.includes('plain failure'))).toBe(true);

    // 瞬态错误已到重试上限不再排定时器
    controller.resetGoalSupport();
    requestImpl = async () => {
      throw new Error('Request cancelled');
    };
    const beforeCalls = sessionRequest.mock.calls.length;
    await controller.requestGoal(2);
    await vi.advanceTimersByTimeAsync(500);
    expect(sessionRequest.mock.calls.length).toBe(beforeCalls + 1);

    // 瞬态重试回调时会话未就绪 / 序列失效则停止
    await controller.requestGoal();
    ready = false;
    await vi.advanceTimersByTimeAsync(150);
    ready = true;
    await controller.requestGoal();
    controller.bumpGoalSeq();
    await vi.advanceTimersByTimeAsync(150);

    // 调度器与 resetGoalSupport
    requestImpl = async () => ({ rendered: '```lean\n⊢ Y\n```' });
    const callsBeforeSchedule = sessionRequest.mock.calls.length;
    controller.scheduleGoal(10);
    await vi.advanceTimersByTimeAsync(10);
    await Promise.resolve();
    expect(sessionRequest.mock.calls.length).toBeGreaterThanOrEqual(callsBeforeSchedule + 1);
    controller.resetGoalSupport();
    env.setLine(2);
    await vi.advanceTimersByTimeAsync(250);
    controller.dispose();
    vi.useRealTimers();
  });

  it('取消令牌在请求前后短路并透传给 sessionRequest', async () => {
    const statementEl = document.createElement('div');
    const env = setup(['theorem demo : True := by', '  sorry']);
    let cancelled = false;
    const listeners: Array<() => void> = [];
    const token = {
      get isCancellationRequested() {
        return cancelled;
      },
      onCancellationRequested: (listener: () => void) => {
        listeners.push(listener);
        return { dispose: vi.fn() };
      },
    };
    const flushChange = vi.fn();
    let resolveRequest: (value: unknown) => void = () => {};
    const sessionRequest = vi.fn((method: string) => {
      if (method === 'textDocument/hover') {
        return new Promise((resolve) => {
          resolveRequest = resolve;
        });
      }
      return Promise.resolve(null);
    });
    const controller = createLspProvidersController({
      uri: URI,
      t,
      monacoApi: env.monacoApi,
      model: env.model,
      editor: env.editor,
      statementEl,
      setGoalText: () => {},
      isSessionReady: () => true,
      whenSessionReady: async () => true,
      flushChange,
      sessionRequest: sessionRequest as never,
      log: () => {},
    });
    const flush = async () => {
      for (let i = 0; i < 5; i += 1) await Promise.resolve();
    };

    const pending = env.registered.hover!.provideHover(
      env.model,
      { lineNumber: 1, column: 1 } as monaco.Position,
      token as never,
    );
    await flush();
    expect(sessionRequest).toHaveBeenCalledWith('textDocument/hover', expect.anything(), token);
    expect(flushChange).toHaveBeenCalledTimes(1);

    cancelled = true;
    for (const listener of listeners) listener();
    resolveRequest({ contents: { value: 'late' } });
    await expect(pending).resolves.toBeNull();

    flushChange.mockClear();
    const before = sessionRequest.mock.calls.length;
    await expect(
      env.registered.hover!.provideHover(
        env.model,
        { lineNumber: 1, column: 1 } as monaco.Position,
        token as never,
      ),
    ).resolves.toBeNull();
    expect(sessionRequest.mock.calls.length).toBe(before);
    expect(flushChange).not.toHaveBeenCalled();
    controller.dispose();
  });

  it('模型版本在请求期间变化时丢弃过期 Hover/Completion/Definition 结果', async () => {
    const statementEl = document.createElement('div');
    const env = setup(['theorem demo : True := by', '  sorry']);
    let version = 1;
    vi.spyOn(env.model, 'getVersionId').mockImplementation(() => version);
    const resolvers: Record<string, (value: unknown) => void> = {};
    const sessionRequest = vi.fn(
      (method: string) =>
        new Promise((resolve) => {
          resolvers[method] = resolve;
        }),
    );
    const controller = createLspProvidersController({
      uri: URI,
      t,
      monacoApi: env.monacoApi,
      model: env.model,
      editor: env.editor,
      statementEl,
      setGoalText: () => {},
      isSessionReady: () => true,
      whenSessionReady: async () => true,
      flushChange: () => {},
      sessionRequest: sessionRequest as never,
      log: () => {},
    });
    const flush = async () => {
      for (let i = 0; i < 5; i += 1) await Promise.resolve();
    };

    const hover = env.registered.hover!.provideHover(
      env.model,
      { lineNumber: 1, column: 1 } as monaco.Position,
      {} as never,
    );
    await flush();
    version = 2;
    resolvers['textDocument/hover']?.({ contents: { value: 'stale' } });
    await expect(hover).resolves.toBeNull();

    const completion = env.registered.completion!.provideCompletionItems(
      env.model,
      { lineNumber: 1, column: 3 } as monaco.Position,
      {} as never,
      {} as never,
    );
    await flush();
    version = 3;
    resolvers['textDocument/completion']?.({ items: [{ label: 'Nat.add_comm', kind: 3 }] });
    await expect(completion).resolves.toEqual({ suggestions: [], incomplete: false });

    const definition = env.registered.definition!.provideDefinition(
      env.model,
      { lineNumber: 1, column: 3 } as monaco.Position,
      {} as never,
    );
    await flush();
    version = 4;
    resolvers['textDocument/definition']?.({
      uri: URI,
      range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
    });
    await expect(definition).resolves.toBeNull();
    controller.dispose();
  });
});
