import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MessageConnection } from 'vscode-jsonrpc/browser';
import {
  anchorImportDiagnostic,
  extractImportLines,
  LeanSession,
  type LeanSessionOptions,
  type LeanSessionServer,
  type LspDiagnostic,
} from './lean-session';

type DiagnosticParams = { uri: string; version?: number; diagnostics: LspDiagnostic[] };

const diagnostic = (message: string): LspDiagnostic => ({
  range: {
    start: { line: 0, character: 0 },
    end: { line: 0, character: 1 },
  },
  message,
});

const makeHarness = (overrides: Partial<LeanSessionOptions> = {}) => {
  let publishDiagnostics: ((params: DiagnosticParams) => void) | undefined;
  let fileProgress: ((params: unknown) => void) | undefined;
  const notifications: Array<{ method: string; params: unknown }> = [];
  const documentSymbolResolvers: Array<() => void> = [];
  const handlers: string[] = [];
  const connection = {
    onNotification: vi.fn((method: string, handler: (params: never) => void) => {
      handlers.push(method);
      if (method === 'textDocument/publishDiagnostics') {
        publishDiagnostics = handler as (params: DiagnosticParams) => void;
      } else if (method === '$/lean/fileProgress') {
        fileProgress = handler as (params: unknown) => void;
      }
      return { dispose: vi.fn() };
    }),
    onRequest: vi.fn((method: string) => {
      handlers.push(method);
      return { dispose: vi.fn() };
    }),
    sendNotification: vi.fn((method: string, params: unknown) => {
      notifications.push({ method, params });
    }),
    sendRequest: vi.fn((method: string) => {
      if (method === 'initialize') return Promise.resolve({});
      if (method === 'textDocument/documentSymbol') {
        return new Promise((resolve) => {
          documentSymbolResolvers.push(() => resolve([]));
        });
      }
      return Promise.resolve(null);
    }),
    listen: vi.fn(),
    dispose: vi.fn(),
  };
  const server: LeanSessionServer = {
    transport: {
      reader: {} as LeanSessionServer['transport']['reader'],
      writer: {} as LeanSessionServer['transport']['writer'],
    },
    dispose: vi.fn(),
  };
  const states: string[] = [];
  const onDiagnostics = vi.fn();
  const createServer = vi.fn(async () => server);
  const session = new LeanSession({
    createServer,
    createConnection: () => connection as unknown as MessageConnection,
    onDiagnostics,
    onLog: vi.fn(),
    onStateChange: (state) => states.push(state),
    readyTimeoutMs: 1000,
    diagnosticTimeoutMs: 1000,
    reopenDelayMs: 300,
    ...overrides,
  });

  return {
    session,
    server,
    createServer,
    connection,
    states,
    handlers,
    onDiagnostics,
    publish: (params: DiagnosticParams) => publishDiagnostics?.(params),
    emitFileProgress: (params: unknown) => fileProgress?.(params),
    completeRun: () => documentSymbolResolvers.shift()?.(),
    sent: (method: string) =>
      connection.sendNotification.mock.calls.filter(([name]) => name === method),
  };
};

describe('LeanSession', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('启动时完成 LSP 握手、注册处理器并打开文档', async () => {
    const h = makeHarness();

    await h.session.start('#check Nat');

    expect(h.states).toEqual(['starting', 'ready']);
    expect(h.session.isReady).toBe(true);
    expect(h.connection.listen).toHaveBeenCalledOnce();
    expect(h.handlers).toEqual(
      expect.arrayContaining([
        'textDocument/publishDiagnostics',
        'window/logMessage',
        'window/workDoneProgress/create',
        'client/registerCapability',
        'workspace/configuration',
        'workspace/workspaceFolders',
      ]),
    );
    expect(h.connection.sendRequest).toHaveBeenCalledWith(
      'initialize',
      expect.objectContaining({ rootUri: 'file:///workspace' }),
    );
    expect(h.sent('initialized')).toHaveLength(1);
    expect(h.sent('textDocument/didOpen')[0]?.[1]).toMatchObject({
      textDocument: { languageId: 'lean4', version: 1, text: '#check Nat' },
    });
  });

  it('并发启动复用同一次初始化，停止时释放连接与 Worker', async () => {
    const h = makeHarness();

    await Promise.all([h.session.start('one'), h.session.start('two')]);
    h.session.stop();

    expect(
      h.connection.sendRequest.mock.calls.filter(([name]) => name === 'initialize'),
    ).toHaveLength(1);
    expect(h.sent('textDocument/didOpen')).toHaveLength(1);
    expect(h.connection.dispose).toHaveBeenCalledOnce();
    expect(h.server.dispose).toHaveBeenCalledOnce();
    expect(h.session.isReady).toBe(false);
    expect(h.states.at(-1)).toBe('idle');
  });

  it('启动途中停止会立即释放晚到的 Worker 并终止握手', async () => {
    const h = makeHarness();
    let finishServer!: () => void;
    h.createServer.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishServer = () => resolve(h.server);
        }),
    );

    const starting = h.session.start('one');
    h.session.stop();
    finishServer();

    await expect(starting).rejects.toThrow('Lean session stopped');
    expect(h.server.dispose).toHaveBeenCalledOnce();
    expect(h.connection.listen).not.toHaveBeenCalled();
    expect(h.states).toEqual(['starting', 'idle']);
  });

  it('启动失败后进入 error 并释放已创建的资源', async () => {
    const h = makeHarness();
    h.connection.sendRequest.mockRejectedValueOnce(new Error('initialize failed'));

    await expect(h.session.start('bad')).rejects.toThrow('initialize failed');

    expect(h.states).toEqual(['starting', 'error']);
    expect(h.connection.dispose).toHaveBeenCalledOnce();
    expect(h.server.dispose).toHaveBeenCalledOnce();
    expect(h.sent('textDocument/didOpen')).toHaveLength(0);
  });

  it('未就绪请求返回 null，就绪后转发 RPC，文档修改递增版本', async () => {
    const h = makeHarness();

    await expect(h.session.request('textDocument/hover', {})).resolves.toBeNull();
    await h.session.start('one');
    h.connection.sendRequest.mockResolvedValueOnce({ contents: 'Nat' });
    await expect(h.session.request('textDocument/hover', {})).resolves.toEqual({
      contents: 'Nat',
    });

    h.session.change('two');
    h.session.change('three');

    expect(h.sent('textDocument/didChange').map(([, params]) => params)).toEqual([
      {
        textDocument: { uri: 'file:///workspace/Main.lean', version: 2 },
        contentChanges: [{ text: 'two' }],
      },
      {
        textDocument: { uri: 'file:///workspace/Main.lean', version: 3 },
        contentChanges: [{ text: 'three' }],
      },
    ]);
  });

  it('whenReady 未启动立即返回 false，启动中等到握手完成', async () => {
    const h = makeHarness();
    await expect(h.session.whenReady()).resolves.toBe(false);

    let finishServer!: () => void;
    h.createServer.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishServer = () => resolve(h.server);
        }),
    );

    const starting = h.session.start('one');
    const waiting = h.session.whenReady();
    let settled = false;
    void waiting.then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);

    finishServer();
    await starting;
    await expect(waiting).resolves.toBe(true);
  });

  it('run 在启动期间等待就绪，复用文档进程并返回匹配版本的诊断', async () => {
    const h = makeHarness();
    const sync = vi.fn();

    const running = h.session.run('#eval 1 + 1', sync);
    await vi.advanceTimersByTimeAsync(100);
    expect(h.sent('textDocument/didClose')).toHaveLength(0);

    await h.session.start('initial');
    await vi.advanceTimersByTimeAsync(0);
    expect(h.sent('textDocument/didClose')).toHaveLength(0);
    expect(sync).toHaveBeenCalledOnce();
    expect(h.sent('textDocument/didChange').at(-1)?.[1]).toMatchObject({
      textDocument: { version: 2 },
      contentChanges: [{ text: '#eval 1 + 1' }],
    });

    const list = [diagnostic('2')];
    h.publish({ uri: 'file:///workspace/Main.lean', version: 2, diagnostics: list });
    h.completeRun();

    await expect(running).resolves.toEqual(list);
  });

  it('documentSymbol 之后等待静默窗口，接住迟到的 #check 诊断', async () => {
    const h = makeHarness({ diagnosticSettleMs: 300 });
    await h.session.start('initial');
    const running = h.session.run('#check Nat.add', vi.fn());
    await vi.advanceTimersByTimeAsync(0);

    h.publish({ uri: 'file:///workspace/Main.lean', version: 2, diagnostics: [] });
    h.completeRun();
    await vi.advanceTimersByTimeAsync(100);
    const list = [diagnostic('Nat.add : Nat → Nat → Nat')];
    h.publish({ uri: 'file:///workspace/Main.lean', version: 2, diagnostics: list });

    await vi.advanceTimersByTimeAsync(400);
    await expect(running).resolves.toEqual(list);
  });

  it('复用文档期间的空诊断和渐进诊断不会提前结束 run', async () => {
    const h = makeHarness();
    await h.session.start('initial');

    const received = vi.fn();
    const running = h.session.run('#check Nat.add\n#eval 2 + 3', vi.fn());
    void running.then(received);
    await vi.advanceTimersByTimeAsync(0);
    h.publish({ uri: 'file:///workspace/Main.lean', version: 2, diagnostics: [] });

    expect(h.sent('textDocument/didOpen')).toHaveLength(1);
    expect(h.sent('textDocument/didChange')).toHaveLength(1);
    const list = [diagnostic('Nat.add : Nat → Nat → Nat'), diagnostic('5')];
    h.publish({ uri: 'file:///workspace/Main.lean', version: 2, diagnostics: [] });
    h.publish({ uri: 'file:///workspace/Main.lean', version: 2, diagnostics: [list[0]!] });
    h.publish({ uri: 'file:///workspace/Main.lean', version: 2, diagnostics: list });
    await vi.advanceTimersByTimeAsync(0);
    expect(received).not.toHaveBeenCalled();

    h.completeRun();
    await expect(running).resolves.toEqual(list);
  });

  it('无诊断代码也等待处理完成屏障，而不是提前或超时返回', async () => {
    const h = makeHarness();
    await h.session.start('initial');

    const received = vi.fn();
    const running = h.session.run('def answer := 42', vi.fn());
    void running.then(received);
    await vi.advanceTimersByTimeAsync(0);
    h.publish({ uri: 'file:///workspace/Main.lean', version: 2, diagnostics: [] });
    await vi.advanceTimersByTimeAsync(0);
    expect(received).not.toHaveBeenCalled();

    h.completeRun();
    await expect(running).resolves.toEqual([]);
  });

  it('run 按调用顺序串行执行，不互相覆盖诊断等待者', async () => {
    const h = makeHarness();
    await h.session.start('initial');
    const firstSync = vi.fn();
    const secondSync = vi.fn();

    const first = h.session.run('first', firstSync);
    const second = h.session.run('second', secondSync);
    await vi.advanceTimersByTimeAsync(0);

    expect(h.sent('textDocument/didClose')).toHaveLength(0);
    expect(firstSync).toHaveBeenCalledOnce();
    h.publish({
      uri: 'file:///workspace/Main.lean',
      version: 2,
      diagnostics: [diagnostic('first result')],
    });
    h.completeRun();
    await expect(first).resolves.toEqual([diagnostic('first result')]);

    await vi.advanceTimersByTimeAsync(0);
    expect(h.sent('textDocument/didClose')).toHaveLength(0);
    expect(secondSync).toHaveBeenCalledOnce();
    expect(h.sent('textDocument/didChange').at(-1)?.[1]).toMatchObject({
      textDocument: { version: 3 },
      contentChanges: [{ text: 'second' }],
    });
    h.publish({
      uri: 'file:///workspace/Main.lean',
      version: 3,
      diagnostics: [diagnostic('second result')],
    });
    h.completeRun();

    await expect(second).resolves.toEqual([diagnostic('second result')]);
  });

  it('同一份代码重复 run 时复用上次诊断缓存，跳过 Lean 请求', async () => {
    const h = makeHarness();
    await h.session.start('initial');
    const first = h.session.run('def answer := 42', vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    h.publish({ uri: 'file:///workspace/Main.lean', version: 2, diagnostics: [] });
    h.completeRun();
    await expect(first).resolves.toEqual([]);

    const sync = vi.fn();
    const second = h.session.run('def answer := 42', sync);
    await expect(second).resolves.toEqual([]);
    expect(sync).toHaveBeenCalledOnce();
    expect(h.sent('textDocument/didChange')).toHaveLength(1);
    expect(
      h.connection.sendRequest.mock.calls.filter(
        ([name]) => name === 'textDocument/documentSymbol',
      ),
    ).toHaveLength(1);
  });

  it('run(A) 后经 change(B) 实时编辑，再 run(A) 不得复用旧缓存以免 LSP 文档停留在 B', async () => {
    const h = makeHarness();
    await h.session.start('initial');

    const first = h.session.run('def answer := 42', vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    h.publish({ uri: 'file:///workspace/Main.lean', version: 2, diagnostics: [] });
    h.completeRun();
    await expect(first).resolves.toEqual([]);

    // 实时编辑为 B，向服务端发送 didChange(B)
    h.session.change('def answer := 99');
    expect(h.sent('textDocument/didChange')).toHaveLength(2);
    expect(h.sent('textDocument/didChange').at(-1)?.[1]).toMatchObject({
      textDocument: { version: 3 },
      contentChanges: [{ text: 'def answer := 99' }],
    });

    // 再次 run(A) 必须重新同步 A 给 Lean，不能命中旧缓存跳过 didChange
    const sync = vi.fn();
    const rerun = h.session.run('def answer := 42', sync);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.sent('textDocument/didChange')).toHaveLength(3);
    expect(h.sent('textDocument/didChange').at(-1)?.[1]).toMatchObject({
      textDocument: { version: 4 },
      contentChanges: [{ text: 'def answer := 42' }],
    });
    h.publish({ uri: 'file:///workspace/Main.lean', version: 4, diagnostics: [] });
    h.completeRun();
    await expect(rerun).resolves.toEqual([]);
    expect(sync).toHaveBeenCalledOnce();
  });

  it('run(A) 进行中发生 change(B)，run(A) 结算时不得回写旧缓存以免后续 run(A) 跳过 didChange', async () => {
    const h = makeHarness();
    await h.session.start('initial');

    const first = h.session.run('def answer := 42', vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    h.publish({ uri: 'file:///workspace/Main.lean', version: 2, diagnostics: [] });

    h.session.change('def answer := 99');
    expect(h.sent('textDocument/didChange')).toHaveLength(2);
    expect(h.sent('textDocument/didChange').at(-1)?.[1]).toMatchObject({
      textDocument: { version: 3 },
      contentChanges: [{ text: 'def answer := 99' }],
    });

    h.completeRun();
    await expect(first).resolves.toEqual([]);

    const sync = vi.fn();
    const rerun = h.session.run('def answer := 42', sync);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.sent('textDocument/didChange')).toHaveLength(3);
    expect(h.sent('textDocument/didChange').at(-1)?.[1]).toMatchObject({
      textDocument: { version: 4 },
      contentChanges: [{ text: 'def answer := 42' }],
    });
    h.publish({ uri: 'file:///workspace/Main.lean', version: 4, diagnostics: [] });
    h.completeRun();
    await expect(rerun).resolves.toEqual([]);
    expect(sync).toHaveBeenCalledOnce();
  });

  it('import 变化时重开文档，让 Lean 重建进程', async () => {
    const h = makeHarness();
    const sync = vi.fn();
    await h.session.start('initial');

    const running = h.session.run('import Init.Data.List\n#check List', sync);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.sent('textDocument/didClose')).toHaveLength(1);
    expect(sync).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(300);
    expect(h.sent('textDocument/didOpen').at(-1)?.[1]).toMatchObject({
      textDocument: { version: 2, text: 'import Init.Data.List\n#check List' },
    });
    expect(sync).toHaveBeenCalledOnce();

    const list = [diagnostic('List : Type u → Type u')];
    h.publish({ uri: 'file:///workspace/Main.lean', version: 2, diagnostics: list });
    h.completeRun();
    await expect(running).resolves.toEqual(list);
  });

  it('忽略旧版本文档的迟到诊断', async () => {
    const h = makeHarness();
    await h.session.start('initial');
    const running = h.session.run('new code', vi.fn());
    await vi.advanceTimersByTimeAsync(0);

    h.publish({
      uri: 'file:///workspace/Main.lean',
      version: 1,
      diagnostics: [diagnostic('stale')],
    });
    h.completeRun();

    await expect(running).resolves.toEqual([]);
  });

  it('非 run 期间也不把旧版本诊断转给 UI', async () => {
    const h = makeHarness();
    await h.session.start('initial');

    h.publish({
      uri: 'file:///workspace/Main.lean',
      version: 1,
      diagnostics: [diagnostic('current')],
    });
    h.publish({
      uri: 'file:///workspace/Main.lean',
      version: 0,
      diagnostics: [diagnostic('stale')],
    });

    expect(h.onDiagnostics).toHaveBeenCalledOnce();
    expect(h.onDiagnostics).toHaveBeenCalledWith({
      uri: 'file:///workspace/Main.lean',
      version: 1,
      diagnostics: [diagnostic('current')],
    });
  });

  it('忽略其他文档的诊断，等待就绪与等待诊断超时都返回空数组', async () => {
    const h = makeHarness();
    const sync = vi.fn();

    const waiting = h.session.run('never ready', sync);
    await vi.advanceTimersByTimeAsync(1001);
    await expect(waiting).resolves.toEqual([]);

    await h.session.start('initial');
    const running = h.session.run('no diagnostics', sync);
    await vi.advanceTimersByTimeAsync(0);
    h.publish({
      uri: 'file:///workspace/Other.lean',
      version: 2,
      diagnostics: [diagnostic('other')],
    });
    await vi.advanceTimersByTimeAsync(1000);

    await expect(running).resolves.toEqual([]);
    expect(sync).toHaveBeenCalledOnce();
  });

  it('reopen 延迟窗口内超时会清理重开定时器，并在下次 run 时补发 didOpen 而非向已关闭文档发 didChange', async () => {
    const h = makeHarness({ diagnosticTimeoutMs: 100, reopenDelayMs: 300 });
    await h.session.start('import Init\n#check 1');

    // import 变化触发 didClose + 300ms 延迟重开，但在 100ms 时即超时结算
    const timedOut = h.session.run('import Std\n#check 1', vi.fn());
    await vi.advanceTimersByTimeAsync(100);
    await expect(timedOut).resolves.toEqual([]);
    expect(h.sent('textDocument/didClose')).toHaveLength(1);
    expect(h.sent('textDocument/didOpen')).toHaveLength(1);

    // 越过原 300ms 重开窗口，定时器已被清理，不应发出孤立 didOpen
    await vi.advanceTimersByTimeAsync(400);
    expect(h.sent('textDocument/didOpen')).toHaveLength(1);

    // 再次以旧 import 运行：由于上次 didClose 未配对 didOpen，必须重开而不是发 didChange
    const recovered = h.session.run('import Init\n#check 2', vi.fn());
    await vi.advanceTimersByTimeAsync(300);
    expect(h.sent('textDocument/didOpen')).toHaveLength(2);
    expect(h.sent('textDocument/didChange')).toHaveLength(0);
    expect(h.sent('textDocument/didClose')).toHaveLength(1);
    await expect(recovered).resolves.toEqual([]);
  });

  it('停止会结束等待中的 run，延迟重开不会写入已停止的连接', async () => {
    const h = makeHarness();
    await h.session.start('initial');

    const running = h.session.run('stop me', vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    h.session.stop();
    await expect(running).resolves.toEqual([]);

    await vi.advanceTimersByTimeAsync(1000);
    expect(h.sent('textDocument/didOpen')).toHaveLength(1);
  });

  it('转发 $/lean/fileProgress 的处理中与空闲计数，并忽略缺少 uri 的通知', async () => {
    const onFileProgress = vi.fn();
    const h = makeHarness({ onFileProgress });
    await h.session.start('initial');

    h.emitFileProgress({ textDocument: { uri: 'file:///workspace/Main.lean' }, processing: [{}] });
    h.emitFileProgress({ textDocument: { uri: 'file:///workspace/Main.lean' }, processing: [] });
    h.emitFileProgress({});

    expect(onFileProgress).toHaveBeenCalledTimes(2);
    expect(onFileProgress).toHaveBeenNthCalledWith(1, {
      uri: 'file:///workspace/Main.lean',
      processingCount: 1,
    });
    expect(onFileProgress).toHaveBeenNthCalledWith(2, {
      uri: 'file:///workspace/Main.lean',
      processingCount: 0,
    });
  });

  it('$/lean/fileProgress 仍报告处理中时，run 不会抢跑返回空诊断', async () => {
    const h = makeHarness({ diagnosticSettleMs: 300, diagnosticTimeoutMs: 5000 });
    await h.session.start('initial');

    const running = h.session.run('theorem t : True := by\n  rw [bad]', vi.fn());
    let settled = false;
    void running.then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(0);

    h.emitFileProgress({
      textDocument: { uri: 'file:///workspace/Main.lean', version: 2 },
      processing: [{ range: {} }],
    });
    h.completeRun();

    // 超过原本的 1000ms 静默上限但仍在处理中，绝不能抢跑返回 []
    await vi.advanceTimersByTimeAsync(1500);
    expect(settled).toBe(false);

    // 处理结束并发布错误诊断后，静默窗口结束正常返回真实诊断
    const errDiag = diagnostic('Tactic `rewrite` failed');
    h.publish({ uri: 'file:///workspace/Main.lean', version: 2, diagnostics: [errDiag] });
    h.emitFileProgress({
      textDocument: { uri: 'file:///workspace/Main.lean', version: 2 },
      processing: [],
    });
    await vi.advanceTimersByTimeAsync(350);

    await expect(running).resolves.toEqual([errDiag]);
  });

  it('whenReady 在就绪后立即返回 true，在启动失败后返回 false', async () => {
    const ok = makeHarness();
    await ok.session.start('initial');
    await expect(ok.session.whenReady()).resolves.toBe(true);

    const fail = makeHarness();
    fail.connection.sendRequest.mockRejectedValueOnce(new Error('init boom'));
    const starting = fail.session.start('bad');
    const waiting = fail.session.whenReady();
    await expect(starting).rejects.toThrow('init boom');
    await expect(waiting).resolves.toBe(false);
    await expect(fail.session.whenReady()).resolves.toBe(false);
  });

  it('未就绪时 change 被忽略，停止后再 request 返回 null', async () => {
    const h = makeHarness();
    h.session.change('ignored while idle');
    expect(h.sent('textDocument/didChange')).toHaveLength(0);

    await h.session.start('ready');
    h.session.stop();
    await expect(h.session.request('textDocument/hover', {})).resolves.toBeNull();
  });

  it('启动只有 import 的文档时主动补一次处理屏障，让缺失 .olean 诊断立即出现', async () => {
    const h = makeHarness();
    await h.session.start('import Mathlib.Data.Set.Basic');
    const symbols = h.connection.sendRequest.mock.calls.filter(
      ([name]) => name === 'textDocument/documentSymbol',
    );
    expect(symbols).toHaveLength(1);
  });

  it('import 集合变化时补 documentSymbol 屏障，普通编辑不重复触发', async () => {
    const h = makeHarness();
    await h.session.start('def a := 1');
    const countSymbols = () =>
      h.connection.sendRequest.mock.calls.filter(([name]) => name === 'textDocument/documentSymbol')
        .length;
    const before = countSymbols();

    h.session.change('import Std\n#check Nat');
    expect(countSymbols()).toBe(before + 1);

    h.session.change('import Std\n#check Int');
    expect(countSymbols()).toBe(before + 1);
  });

  it('正确响应服务端发起的 workspace 与 progress 请求并转发日志', async () => {
    const h = makeHarness();
    await h.session.start('initial');

    const reqCalls = h.connection.onRequest.mock.calls as unknown as Array<
      [string, (params: unknown) => unknown]
    >;
    const notifCalls = h.connection.onNotification.mock.calls as unknown as Array<
      [string, (params: unknown) => void]
    >;
    const reqHandler = (method: string) => reqCalls.find(([name]) => name === method)?.[1];
    const notifHandler = (method: string) => notifCalls.find(([name]) => name === method)?.[1];

    expect(reqHandler('workspace/configuration')?.({ items: [{}, {}] })).toEqual([null, null]);
    expect(reqHandler('workspace/configuration')?.({})).toEqual([]);
    expect(reqHandler('workspace/workspaceFolders')?.(undefined)).toEqual([
      { uri: 'file:///workspace', name: 'workspace' },
    ]);
    expect(reqHandler('window/workDoneProgress/create')?.({})).toBeNull();
    expect(reqHandler('client/registerCapability')?.({})).toBeNull();
    expect(() => notifHandler('window/logMessage')?.({ message: 'lean log' })).not.toThrow();
  });

  it('documentSymbol 屏障失败时记录日志并返回已收到的诊断（不写入缓存）', async () => {
    const onLog = vi.fn();
    const h = makeHarness({ onLog });
    await h.session.start('def a := 1');
    let rejectSymbol!: (err: Error) => void;
    h.connection.sendRequest.mockImplementation(async (method: string) => {
      if (method === 'textDocument/documentSymbol') {
        return new Promise((_resolve, reject) => {
          rejectSymbol = reject;
        });
      }
      return {};
    });

    const runPromise = h.session.run('def b := 2', vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    h.publish({
      uri: 'file:///workspace/Main.lean',
      version: 2,
      diagnostics: [diagnostic('partial')],
    });
    rejectSymbol(new Error('symbol failed'));
    const result = await runPromise;
    expect(result.map((d) => d.message)).toEqual(['partial']);
    expect(
      onLog.mock.calls.flat().some((line) => String(line).includes('documentSymbol failed')),
    ).toBe(true);
  });

  it('import 变更触发重开延迟期间若被停止，定时器回调直接退出', async () => {
    const h = makeHarness();
    await h.session.start('import Init\ndef a := 1');
    const pending = h.session.run('import Std\ndef b := 2', vi.fn());
    await vi.advanceTimersByTimeAsync(10);
    h.session.stop();
    await expect(pending).resolves.toEqual([]);
    await vi.advanceTimersByTimeAsync(100);
    expect(h.sent('textDocument/didOpen')).toHaveLength(1);
  });

  it('$/lean/fileProgress 丢弃旧文档版本或其它 URI 的迟到通知', async () => {
    const onFileProgress = vi.fn();
    const h = makeHarness({ onFileProgress });
    await h.session.start('def a := 1');
    const runPromise = h.session.run('def b := 2', vi.fn());
    await vi.advanceTimersByTimeAsync(0);

    h.emitFileProgress({
      textDocument: { uri: 'file:///workspace/Main.lean', version: 1 },
      processing: [],
    });
    h.emitFileProgress({
      textDocument: { uri: 'file:///workspace/Other.lean', version: 2 },
      processing: [],
    });
    expect(onFileProgress).not.toHaveBeenCalled();

    h.emitFileProgress({
      textDocument: { uri: 'file:///workspace/Main.lean', version: 2 },
      processing: [{}],
    });
    h.emitFileProgress({
      textDocument: { uri: 'file:///workspace/Main.lean' },
      processing: [],
    });
    expect(onFileProgress).toHaveBeenCalledTimes(2);
    expect(onFileProgress).toHaveBeenNthCalledWith(1, {
      uri: 'file:///workspace/Main.lean',
      processingCount: 1,
    });
    expect(onFileProgress).toHaveBeenNthCalledWith(2, {
      uri: 'file:///workspace/Main.lean',
      processingCount: 0,
    });

    h.completeRun();
    await runPromise;
  });

  it('stop() 在 start() 在途期间清理 startPromise，紧接着重建 start() 不会复用已作废的启动', async () => {
    let resolveFirst!: (server: LeanSessionServer) => void;
    let calls = 0;
    const secondServer: LeanSessionServer = {
      transport: {
        reader: {} as LeanSessionServer['transport']['reader'],
        writer: {} as LeanSessionServer['transport']['writer'],
      },
      dispose: vi.fn(),
    };
    const firstServer: LeanSessionServer = {
      transport: {
        reader: {} as LeanSessionServer['transport']['reader'],
        writer: {} as LeanSessionServer['transport']['writer'],
      },
      dispose: vi.fn(),
    };

    const h = makeHarness({
      createServer: vi.fn(() => {
        calls += 1;
        if (calls === 1) {
          return new Promise<LeanSessionServer>((resolve) => {
            resolveFirst = resolve;
          });
        }
        return Promise.resolve(secondServer);
      }),
    });

    const firstStart = h.session.start('import Mathlib.Data.Nat.Basic');
    const firstRejection = firstStart.catch((error: Error) => error);
    h.session.stop();

    const secondStart = h.session.start('#eval 1 + 1');
    await secondStart;
    expect(h.session.isReady).toBe(true);
    expect(calls).toBe(2);

    resolveFirst(firstServer);
    expect(((await firstRejection) as Error).message).toContain('stopped');
    expect(firstServer.dispose).toHaveBeenCalledTimes(1);
    expect(h.session.isReady).toBe(true);
  });

  it('底层连接意外关闭时立即离开 ready 状态并结算在途 run', async () => {
    let onCloseCb: (() => void) | undefined;
    const h = makeHarness();
    (h.connection as unknown as { onClose: (cb: () => void) => void }).onClose = (cb) => {
      onCloseCb = cb;
    };

    await h.session.start('#eval 1 + 1');
    expect(h.session.isReady).toBe(true);

    const runPromise = h.session.run('#eval 2 + 2', () => {});
    await vi.advanceTimersByTimeAsync(0);

    onCloseCb?.();
    expect(h.session.isReady).toBe(false);
    expect(h.session.state).toBe('error');
    expect(await runPromise).toEqual([]);
  });

  it('change() 写入已关闭连接抛错时转入 error 状态而不静默僵死', async () => {
    const h = makeHarness();
    await h.session.start('#eval 1 + 1');
    h.connection.sendNotification.mockImplementationOnce(() =>
      Promise.reject(new Error('Lean LSP is closed.')),
    );

    h.session.change('#eval 2 + 2');
    await Promise.resolve();
    await Promise.resolve();

    expect(h.session.isReady).toBe(false);
    expect(h.session.state).toBe('error');
  });

  it('重开文档窗口期间的 change 缓存到 didOpen 一并发送', async () => {
    const h = makeHarness();
    const sync = vi.fn();
    await h.session.start('initial');

    const running = h.session.run('import Init.Data.List\n#check List', sync);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.sent('textDocument/didClose')).toHaveLength(1);

    h.session.change('import Init.Data.List\n#eval 42');
    expect(h.sent('textDocument/didChange')).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(300);
    expect(h.sent('textDocument/didOpen').at(-1)?.[1]).toMatchObject({
      textDocument: { version: 3, text: 'import Init.Data.List\n#eval 42' },
    });
    expect(sync).toHaveBeenCalledOnce();

    h.publish({
      uri: 'file:///workspace/Main.lean',
      version: 3,
      diagnostics: [diagnostic('ok')],
    });
    h.completeRun();
    await expect(running).resolves.toEqual([diagnostic('ok')]);
  });

  it('request 透传取消令牌并在已取消时短路', async () => {
    const h = makeHarness();
    await h.session.start('initial');
    const token = {
      isCancellationRequested: false,
      onCancellationRequested: () => ({ dispose: () => undefined }),
    };
    h.connection.sendRequest.mockResolvedValueOnce({ contents: 'Nat' });

    await expect(h.session.request('textDocument/hover', {}, token)).resolves.toEqual({
      contents: 'Nat',
    });
    expect(h.connection.sendRequest).toHaveBeenLastCalledWith('textDocument/hover', {}, token);

    const cancelled = {
      isCancellationRequested: true,
      onCancellationRequested: () => ({ dispose: () => undefined }),
    };
    const before = h.connection.sendRequest.mock.calls.length;
    await expect(h.session.request('textDocument/hover', {}, cancelled)).resolves.toBeNull();
    expect(h.connection.sendRequest).toHaveBeenCalledTimes(before);
  });
  it('change 新增 import 仅触发 documentSymbol 屏障，不抑制后续 run 的 didClose/didOpen 重开', async () => {
    const h = makeHarness();
    const sync = vi.fn();
    await h.session.start('def x := 1');

    const docSymbolCalls = () =>
      h.connection.sendRequest.mock.calls.filter(
        ([method]) => method === 'textDocument/documentSymbol',
      ).length;

    expect(docSymbolCalls()).toBe(0);
    h.session.change('import Std\n#check Nat');
    expect(docSymbolCalls()).toBe(1);
    h.completeRun();
    // 同一 import 集合再次编辑不会重复 nudge
    h.session.change('import Std\n#check Nat\ndef y := 2');
    expect(docSymbolCalls()).toBe(1);

    // 紧接着 run 必须仍识别到 import 相对上次 run 发生了变化并触发 didClose -> didOpen
    const running = h.session.run('import Std\n#check Nat', sync);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.sent('textDocument/didClose')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(h.sent('textDocument/didOpen')).toHaveLength(2);
    expect(h.sent('textDocument/didOpen').at(-1)?.[1]).toMatchObject({
      textDocument: { text: 'import Std\n#check Nat' },
    });
    expect(sync).toHaveBeenCalledOnce();

    h.publish({ uri: 'file:///workspace/Main.lean', version: 4, diagnostics: [] });
    h.completeRun();
    await expect(running).resolves.toEqual([]);

    // stop + start 后 lastNudgedImports 复位，再次输入相同 import 会重新 nudge
    h.session.stop();
    await h.session.start('def fresh := 0');
    const beforeAfterRestart = docSymbolCalls();
    h.session.change('import Std\n#check Nat');
    expect(docSymbolCalls()).toBe(beforeAfterRestart + 1);
  });
});

describe('anchorImportDiagnostic', () => {
  const atFileStart = (message: string): LspDiagnostic => ({
    range: {
      start: { line: 0, character: 0 },
      end: { line: 0, character: 0 },
    },
    message,
  });

  it('把文件头的 unknown module 诊断锚定到对应 import 行', () => {
    const code = 'import Std\nimport Batteries\n\ndef x := 1';
    const anchored = anchorImportDiagnostic(atFileStart("unknown module prefix 'Batteries'"), code);
    expect(anchored.range).toEqual({
      start: { line: 1, character: 7 },
      end: { line: 1, character: 16 },
    });
  });

  it('把错误指到上一个 import 行的诊断也校正过来', () => {
    const code = 'import Std\nimport Batteries';
    const wrongLine: LspDiagnostic = {
      range: {
        start: { line: 0, character: 7 },
        end: { line: 0, character: 10 },
      },
      message: "unknown module prefix 'Batteries'",
    };
    expect(anchorImportDiagnostic(wrongLine, code).range.start).toEqual({ line: 1, character: 7 });
  });

  it('已经带具体位置的诊断不移动', () => {
    const code = 'import Std\nimport Batteries';
    const original: LspDiagnostic = {
      range: {
        start: { line: 1, character: 7 },
        end: { line: 1, character: 16 },
      },
      message: "unknown module prefix 'Batteries'",
    };
    expect(anchorImportDiagnostic(original, code)).toBe(original);
  });

  it('找不到对应 import 或消息不匹配时保持原样', () => {
    const code = 'import Std';
    const missing = atFileStart("unknown module prefix 'Batteries'");
    const unrelated = atFileStart('type mismatch');
    expect(anchorImportDiagnostic(missing, code)).toBe(missing);
    expect(anchorImportDiagnostic(unrelated, code)).toBe(unrelated);
  });

  it('extractImportLines 提取规范化的 import 行并忽略普通声明', () => {
    expect(
      extractImportLines(
        '  import Init\nprivate import Foo.Bar\n#eval 1 + 1\n  public meta import Baz  \n',
      ),
    ).toBe('import Init\nprivate import Foo.Bar\npublic meta import Baz');
  });
});
