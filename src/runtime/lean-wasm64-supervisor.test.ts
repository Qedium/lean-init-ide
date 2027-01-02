import { describe, expect, it, vi } from 'vitest';
import {
  createWasm64Supervisor,
  type LeanProcess,
  type LeanProcessCallbacks,
  type LspMessage,
  type Wasm64SupervisorOptions,
  DEFAULT_HEALTH_PROBE_TIMEOUT_MS,
  DEFAULT_HEALTH_SILENCE_MS,
  DEFAULT_OPEN_HEALTH_SILENCE_MS,
} from './lean-wasm64-supervisor';

class FakeProcess implements LeanProcess {
  readonly sent: LspMessage[] = [];
  disposed = false;
  readonly ready: Promise<void>;
  readonly args: readonly string[];
  readonly callbacks: LeanProcessCallbacks;
  constructor(
    args: readonly string[],
    callbacks: LeanProcessCallbacks,
    ready: Promise<void> = Promise.resolve(),
  ) {
    this.args = args;
    this.callbacks = callbacks;
    this.ready = ready;
  }
  send(message: LspMessage): void {
    this.sent.push(message);
  }
  dispose(): void {
    this.disposed = true;
  }
}

const harness = (readyFor?: (args: readonly string[]) => Promise<void>) => {
  const processes: FakeProcess[] = [];
  const factory = (args: readonly string[], callbacks: LeanProcessCallbacks): LeanProcess => {
    const process = new FakeProcess(args, callbacks, readyFor?.(args));
    processes.push(process);
    return process;
  };
  return { processes, factory };
};

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

const connect = async (options?: Wasm64SupervisorOptions) => {
  const h = harness();
  const server = await createWasm64Supervisor(h.factory, {
    hardwareConcurrency: 4,
    isIOS: false,
    ...options,
  });
  const received: LspMessage[] = [];
  server.transport.reader.listen((message) => received.push(message as unknown as LspMessage));
  const send = async (message: LspMessage): Promise<void> => {
    await server.transport.writer.write(message as never);
    await flush();
  };
  return { ...h, server, received, send };
};

const URI = 'file:///workspace/Main.lean';
const openMessage = (text = 'example : 1 + 1 = 2 := rfl'): LspMessage => ({
  jsonrpc: '2.0',
  method: 'textDocument/didOpen',
  params: { textDocument: { uri: URI, languageId: 'lean4', version: 1, text } },
});

describe('createWasm64Supervisor', () => {
  describe('bootstrap 握手与初始化', () => {
    it('启动时先起 bootstrap 进程，initialize 响应去掉 watchdog 能力后转交客户端并释放它', async () => {
      const { processes, send, received } = await connect();
      const bootstrap = processes[0]!;
      expect(bootstrap.args).toEqual(['-j2', '--server']);

      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      expect(bootstrap.sent[0]?.method).toBe('initialize');

      bootstrap.callbacks.onMessage({
        jsonrpc: '2.0',
        id: 1,
        result: {
          capabilities: { hoverProvider: true, referencesProvider: true, experimental: {} },
        },
      });
      expect(received[0]?.result?.capabilities).toEqual({ hoverProvider: true });
      expect(bootstrap.disposed).toBe(true);
    });

    it('didOpen 起 --worker 文件进程，先重放 initialize 再 didOpen，之后的请求直接转发', async () => {
      const { processes, send } = await connect();
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });

      await send(openMessage());
      const file = processes[1]!;
      expect(file.args).toEqual(['-j4', '--worker', URI]);
      expect(file.sent.map((m) => m.method)).toEqual(['initialize', 'textDocument/didOpen']);

      await send({
        jsonrpc: '2.0',
        id: 2,
        method: 'textDocument/hover',
        params: { textDocument: { uri: URI.toLowerCase() } },
      });
      expect(file.sent.at(-1)?.method).toBe('textDocument/hover');
    });

    it('按 hardwareConcurrency 与 iOS 标识动态设置 --server / --worker 的 -j 并发参数', async () => {
      const ios = await connect({ hardwareConcurrency: 10, isIOS: true });
      expect(ios.processes[0]?.args).toEqual(['-j1', '--server']);
      await ios.send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      ios.processes[0]!.callbacks.onMessage({
        jsonrpc: '2.0',
        id: 1,
        result: { capabilities: {} },
      });
      await ios.send(openMessage());
      expect(ios.processes[1]?.args).toEqual(['-j2', '--worker', URI]);

      const dualCore = await connect({ hardwareConcurrency: 2, isIOS: false });
      expect(dualCore.processes[0]?.args).toEqual(['-j2', '--server']);
      await dualCore.send({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { rootUri: null },
      });
      dualCore.processes[0]!.callbacks.onMessage({
        jsonrpc: '2.0',
        id: 1,
        result: { capabilities: {} },
      });
      await dualCore.send(openMessage());
      expect(dualCore.processes[1]?.args).toEqual(['-j2', '--worker', URI]);
    });

    it('退出码 2 视为 FileWorker 请求重启：用最新文本重开进程', async () => {
      const { processes, send } = await connect();
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage('import Init'));
      await send({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: {
          textDocument: { uri: URI, version: 2 },
          contentChanges: [{ text: 'import Init\nexample : True := trivial' }],
        },
      });

      processes[1]!.callbacks.onExit(2);
      await flush();

      expect(processes[1]!.disposed).toBe(true);
      const restarted = processes[2]!;
      expect(restarted.args).toEqual(['-j4', '--worker', URI]);
      const didOpen = restarted.sent.find((m) => m.method === 'textDocument/didOpen');
      expect(didOpen?.params?.textDocument).toMatchObject({
        text: 'import Init\nexample : True := trivial',
        version: 2,
      });
    });

    it('文件进程的 initialize 响应只是内部握手，不转发给客户端', async () => {
      const { processes, send, received } = await connect();
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage());

      processes[1]!.callbacks.onMessage({
        jsonrpc: '2.0',
        id: 'lean-browser:init',
        result: { capabilities: { hoverProvider: true } },
      });

      expect(received.some((message) => message.id === 'lean-browser:init')).toBe(false);
    });

    it('文件进程 initialize 失败时上报终态错误，而不是静默丢弃', async () => {
      const onError = vi.fn();
      const { processes, send } = await connect({ onError });
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage());

      processes[1]!.callbacks.onMessage({
        jsonrpc: '2.0',
        id: 'lean-browser:init',
        error: { code: -32603, message: 'bad params' },
      });

      expect(onError).toHaveBeenCalledWith(
        'Lean document process failed to initialize: bad params',
      );
    });

    it('服务端请求 ID 重写后，客户端响应与 $/cancelRequest 都映射回原始 ID', async () => {
      const { processes, send, received } = await connect();
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage());
      const file = processes[1]!;

      file.callbacks.onMessage({
        jsonrpc: '2.0',
        id: 7,
        method: '$/lean/plainGoal',
        params: {},
      });
      const rewritten = received.find((message) => message.method === '$/lean/plainGoal');
      expect(rewritten?.id).toBe('lean-browser:1');

      await send({
        jsonrpc: '2.0',
        method: '$/cancelRequest',
        params: { id: 'lean-browser:1' },
      });
      expect(file.sent.at(-1)).toMatchObject({
        method: '$/cancelRequest',
        params: { id: 7 },
      });

      file.callbacks.onMessage({
        jsonrpc: '2.0',
        id: 8,
        method: '$/lean/plainGoal',
        params: {},
      });
      const second = received.filter((message) => message.method === '$/lean/plainGoal').at(-1);
      await send({ jsonrpc: '2.0', id: second!.id!, result: { goals: [] } });
      expect(file.sent.at(-1)).toMatchObject({ id: 8, result: { goals: [] } });
    });
  });

  describe('重启风暴、大小上限与增量重放', () => {
    it('时间窗内反复以退出码 2 重启会判定为重启风暴并停止重开', async () => {
      const onError = vi.fn();
      const { processes, send } = await connect({
        onError,
        now: () => 0,
        maxRestarts: 2,
        restartWindowMs: 1000,
      });
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage());

      processes[1]!.callbacks.onExit(2);
      await flush();
      expect(processes[2]?.args).toEqual(['-j4', '--worker', URI]);

      processes[2]!.callbacks.onExit(2);
      await flush();
      expect(processes[3]?.args).toEqual(['-j4', '--worker', URI]);

      processes[3]!.callbacks.onExit(2);
      await flush();

      expect(onError).toHaveBeenCalledWith(
        expect.stringContaining('restarted 2 times within 1s; giving up'),
      );
      expect(processes[3]!.disposed).toBe(true);
      expect(processes).toHaveLength(4);
    });

    it('运行足够久的正常重启不计入风暴，只有启动后立即退出才计数', async () => {
      const onError = vi.fn();
      let clock = 0;
      const { processes, send } = await connect({
        onError,
        now: () => clock,
        maxRestarts: 1,
        restartWindowMs: 60_000,
      });
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage());

      // 运行 20s 后改 header：不计数。
      clock = 20_000;
      processes[1]!.callbacks.onExit(2);
      await flush();
      expect(processes[2]?.args).toEqual(['-j4', '--worker', URI]);
      expect(onError).not.toHaveBeenCalled();

      // 新进程立即退出：计数 1。
      processes[2]!.callbacks.onExit(2);
      await flush();
      expect(processes[3]?.args).toEqual(['-j4', '--worker', URI]);
      expect(onError).not.toHaveBeenCalled();

      // 再立即退出：超过 maxRestarts=1。
      processes[3]!.callbacks.onExit(2);
      await flush();
      expect(onError).toHaveBeenCalledWith(
        expect.stringContaining('restarted 1 times within 60s; giving up'),
      );
    });

    it('超过 8 MiB UTF-8 的文档在创建进程前就被拒绝', async () => {
      const onError = vi.fn();
      const { processes, send } = await connect({ onError });
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });

      await send(openMessage('a'.repeat(8 * 1024 ** 2 + 1)));

      expect(onError).toHaveBeenCalledWith(expect.stringContaining('8 MiB (UTF-8)'));
      expect(processes).toHaveLength(1);
    });

    it('didChange 的增量 range 会应用到重启重放缓冲区', async () => {
      const { processes, send } = await connect();
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage('line1\nline2\nline3'));

      await send({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: {
          textDocument: { uri: URI, version: 2 },
          contentChanges: [
            {
              range: { start: { line: 1, character: 0 }, end: { line: 1, character: 5 } },
              text: 'LINE2',
            },
          ],
        },
      });

      processes[1]!.callbacks.onExit(2);
      await flush();

      const replayed = processes[2]!.sent.find(
        (message) => message.method === 'textDocument/didOpen',
      );
      expect(replayed?.params?.textDocument).toMatchObject({
        text: 'line1\nLINE2\nline3',
        version: 2,
      });
    });

    it('didOpen 之前的请求先排队，打开文档后按顺序重放', async () => {
      const { processes, send } = await connect();
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });

      await send({
        jsonrpc: '2.0',
        id: 2,
        method: 'textDocument/hover',
        params: { textDocument: { uri: URI } },
      });
      expect(processes).toHaveLength(1);

      await send(openMessage());
      expect(processes[1]!.sent.map((message) => message.method)).toEqual([
        'initialize',
        'textDocument/didOpen',
        'textDocument/hover',
      ]);
    });

    it('didOpen 之前最多排队 128 个请求，超出即终止', async () => {
      const onError = vi.fn();
      const { send } = await connect({ onError });
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });

      for (let id = 2; id <= 130; id += 1) {
        await send({
          jsonrpc: '2.0',
          id,
          method: 'textDocument/hover',
          params: { textDocument: { uri: URI } },
        });
      }

      expect(onError).toHaveBeenCalledWith('Too many Lean requests before didOpen.');
    });
  });

  describe('请求路由、错误处理与生命周期', () => {
    it('shutdown 返回 null 并取消未完成请求', async () => {
      const { processes, send, received } = await connect();
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage());
      await send({
        jsonrpc: '2.0',
        id: 5,
        method: 'textDocument/hover',
        params: { textDocument: { uri: URI } },
      });

      await send({ jsonrpc: '2.0', id: 6, method: 'shutdown', params: {} });

      expect(processes[1]!.disposed).toBe(true);
      expect(received.find((message) => message.id === 5)?.error?.message).toBe(
        'Lean LSP shut down.',
      );
      expect(received.find((message) => message.id === 6)?.result).toBeNull();
    });

    it('打开文档后，指向其它 URI 的请求直接报错', async () => {
      const { processes, send, received } = await connect();
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage());

      await send({
        jsonrpc: '2.0',
        id: 7,
        method: 'textDocument/hover',
        params: { textDocument: { uri: 'file:///workspace/Other.lean' } },
      });

      expect(received.find((message) => message.id === 7)?.error?.message).toBe(
        'Lean LSP has a different active document.',
      );
    });

    it('非 2 的退出码是致命错误：上报并让未完成请求以错误结算', async () => {
      const onError = vi.fn();
      const { processes, send, received } = await connect({ onError });
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage());
      await send({
        jsonrpc: '2.0',
        id: 7,
        method: 'textDocument/hover',
        params: { textDocument: { uri: URI } },
      });

      processes[1]!.callbacks.onExit(139);

      expect(onError).toHaveBeenCalledWith('Lean document process exited with code 139.');
      const settled = received.find((m) => m.id === 7);
      expect(settled?.error?.code).toBe(-32801);
    });

    it('需要原生 watchdog 的请求直接返回 -32601', async () => {
      const { send, received } = await connect();
      await send({ jsonrpc: '2.0', id: 3, method: 'workspace/symbol', params: {} });
      expect(received.find((m) => m.id === 3)?.error?.code).toBe(-32601);
    });

    it('didClose 释放文件进程并取消未完成请求', async () => {
      const { processes, send, received } = await connect();
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage());
      await send({
        jsonrpc: '2.0',
        id: 5,
        method: 'textDocument/hover',
        params: { textDocument: { uri: URI } },
      });
      await send({
        jsonrpc: '2.0',
        method: 'textDocument/didClose',
        params: { textDocument: { uri: URI } },
      });

      expect(processes[1]!.disposed).toBe(true);
      expect(received.find((m) => m.id === 5)?.error?.message).toBe('Lean document was closed.');
    });

    it('bootstrap 起不来时 create 抛错并释放资源', async () => {
      const h = harness(() => Promise.reject(new Error('boom')));
      await expect(createWasm64Supervisor(h.factory)).rejects.toThrow('boom');
      expect(h.processes[0]?.disposed).toBe(true);
    });

    it('dispose 之后写入被拒绝，close 事件只触发一次', async () => {
      const { server } = await connect();
      const onClose = vi.fn();
      server.transport.reader.onClose(onClose);
      server.dispose();
      server.dispose();
      expect(onClose).toHaveBeenCalledTimes(1);
      await expect(
        server.transport.writer.write({ jsonrpc: '2.0', method: 'x' } as never),
      ).rejects.toThrow('closed');
    });

    it('支持全量 didChange 替换、reader 监听注销与错误态写入返回 -32603', async () => {
      const onError = vi.fn();
      const { processes, send, server } = await connect({ onError });
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage());

      // 全量替换（不带 range）与错误 URI 的 didChange 分支。
      await send({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: {
          textDocument: { uri: URI, version: 2 },
          contentChanges: [{ text: 'def replaced := 42' }],
        },
      });
      await send({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: {
          textDocument: { uri: 'file:///workspace/Other.lean', version: 3 },
          contentChanges: [{ text: 'ignored' }],
        },
      });
      expect(processes[1]!.sent.some((m) => m.method === 'textDocument/didChange')).toBe(true);

      // reader.listen 返回的订阅可单独 dispose，也能通过 reader.dispose 清除。
      const extraListener = vi.fn();
      const sub = server.transport.reader.listen(extraListener);
      sub.dispose();
      server.transport.reader.dispose();
    });

    it('正确处理 initialized/exit 空消息、非法文档 URI、重复 initialize 与早期请求取消', async () => {
      const onError = vi.fn();
      const { processes, send, received } = await connect({ onError });
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send({ jsonrpc: '2.0', method: 'initialized', params: {} });
      await send({ jsonrpc: '2.0', method: 'exit', params: {} });

      // shutdown 会取消尚未开文档时排队的 early 请求。
      await send({
        jsonrpc: '2.0',
        id: 9,
        method: 'textDocument/hover',
        params: { textDocument: { uri: URI } },
      });
      await send({ jsonrpc: '2.0', id: 10, method: 'shutdown', params: {} });
      expect(received.find((m) => m.id === 9)?.error?.code).toBe(-32801);

      // 重复 initialize 触发错误并走 fail() 终止监督器。
      await send({ jsonrpc: '2.0', id: 11, method: 'initialize', params: { rootUri: null } });
      expect(onError).toHaveBeenCalled();
    });

    it('bootstrap 启动过程中意外退出与非法 didOpen 均能报错拒绝', async () => {
      const onError = vi.fn();
      const { processes } = await connect({ onError });
      processes[0]!.callbacks.onExit(9);
      expect(onError).toHaveBeenCalledWith('Lean initialization process exited with code 9.');

      const err2 = vi.fn();
      const h2 = await connect({ onError: err2 });
      await h2.send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      h2.processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await h2.send({
        jsonrpc: '2.0',
        method: 'textDocument/didOpen',
        params: { textDocument: { uri: 'https://example.test/not-local.txt', text: '' } },
      });
      expect(err2).toHaveBeenCalledWith(
        'Lean LSP requires a local .lean document of at most 8 MiB (UTF-8).',
      );

      for (const invalidUri of ['workspace/Main.lean', '', 'file://[::1']) {
        const errInvalid = vi.fn();
        const hInvalid = await connect({ onError: errInvalid });
        await hInvalid.send({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: { rootUri: null },
        });
        hInvalid.processes[0]!.callbacks.onMessage({
          jsonrpc: '2.0',
          id: 1,
          result: { capabilities: {} },
        });
        await hInvalid.send({
          jsonrpc: '2.0',
          method: 'textDocument/didOpen',
          params: { textDocument: { uri: invalidUri, text: '' } },
        });
        expect(errInvalid).toHaveBeenCalledWith(
          'Lean LSP requires a local .lean document of at most 8 MiB (UTF-8).',
        );
        expect(hInvalid.processes).toHaveLength(1);
      }
    });
  });

  describe('初始化缓存、队列合并与健康探测', () => {
    it('冷启通过 onInitializeResult 吐出裁剪能力，热启传入 cachedInitializeResult 直接跳过 bootstrap 进程', async () => {
      const captured: Array<Record<string, unknown>> = [];
      const cold = await connect({
        onInitializeResult: (res) => captured.push(res),
      });
      expect(cold.processes).toHaveLength(1);
      expect(cold.processes[0]!.args).toEqual(['-j2', '--server']);
      await cold.send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      cold.processes[0]!.callbacks.onMessage({
        jsonrpc: '2.0',
        id: 1,
        result: {
          capabilities: { hoverProvider: true, renameProvider: true, experimental: { x: 1 } },
        },
      });
      expect(captured).toEqual([{ capabilities: { hoverProvider: true } }]);
      cold.server.dispose();

      const hot = await connect({ cachedInitializeResult: captured[0]! });
      // 未创建 --server bootstrap 进程，启动后进程列表为空。
      expect(hot.processes).toHaveLength(0);

      await hot.send({ jsonrpc: '2.0', id: 7, method: 'initialize', params: { rootUri: null } });
      expect(hot.received).toEqual([
        { jsonrpc: '2.0', id: 7, result: { capabilities: { hoverProvider: true } } },
      ]);
      expect(hot.processes).toHaveLength(0);

      // didOpen 照常拉起唯一 FileWorker，先发送内部 initialize，再发送 didOpen。
      await hot.send(openMessage());
      expect(hot.processes).toHaveLength(1);
      const file = hot.processes[0]!;
      expect(file.args).toEqual(['-j4', '--worker', URI]);
      expect(file.sent.map((m) => ({ method: m.method, id: m.id }))).toEqual([
        { method: 'initialize', id: 'lean-browser:init' },
        { method: 'textDocument/didOpen', id: undefined },
      ]);
      hot.server.dispose();
    });

    it('bootstrap 收到 initialize JSON-RPC error 响应时也释放 --server 进程', async () => {
      const { processes, send, received } = await connect();
      const bootstrap = processes[0]!;
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });

      bootstrap.callbacks.onMessage({
        jsonrpc: '2.0',
        id: 1,
        error: { code: -32602, message: 'bad init' },
      });

      expect(received[0]?.error).toEqual({ code: -32602, message: 'bad init' });
      expect(bootstrap.disposed).toBe(true);
    });

    it('didChange 超过 8 MiB UTF-8 上限时拒绝且不发送给文件进程', async () => {
      const onError = vi.fn();
      const { processes, send } = await connect({ onError });
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage('def x := 1'));

      const sentBefore = processes[1]!.sent.length;
      await send({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: {
          textDocument: { uri: URI, version: 2 },
          contentChanges: [{ text: 'a'.repeat(8 * 1024 ** 2 + 1) }],
        },
      });

      expect(onError).toHaveBeenCalledWith(expect.stringContaining('8 MiB (UTF-8)'));
      expect(processes[1]!.sent.length).toBe(sentBefore);
    });

    it('队列中积压的全量 didChange 会合并覆盖，只发送最新版本', async () => {
      let releaseReady: () => void = () => {};
      const h = harness((args) =>
        args.includes('--worker')
          ? new Promise<void>((resolve) => {
              releaseReady = resolve;
            })
          : Promise.resolve(),
      );
      const server = await createWasm64Supervisor(h.factory);
      await server.transport.writer.write({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { rootUri: null },
      } as never);
      await flush();
      h.processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });

      // didOpen 阻塞在 ready 期间连续写入 3 条全量 didChange，前 2 条应被第 3 条合并。
      const openDone = server.transport.writer.write(openMessage('v1') as never);
      await Promise.resolve();
      await Promise.resolve();
      void server.transport.writer.write({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: { textDocument: { uri: URI, version: 2 }, contentChanges: [{ text: 'v2' }] },
      } as never);
      void server.transport.writer.write({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: { textDocument: { uri: URI, version: 3 }, contentChanges: [{ text: 'v3' }] },
      } as never);
      void server.transport.writer.write({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: { textDocument: { uri: URI, version: 4 }, contentChanges: [{ text: 'v4' }] },
      } as never);

      releaseReady();
      await openDone;
      await flush();

      const changes = h.processes[1]!.sent.filter((m) => m.method === 'textDocument/didChange');
      expect(changes).toHaveLength(1);
      expect(changes[0]?.params?.contentChanges).toEqual([{ text: 'v4' }]);
      server.dispose();
    });

    it('didClose 与切换文档时清理 early 队列，offsetOf 正确钳位行尾与 CRLF', async () => {
      const { processes, send, received } = await connect();
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
      await send(openMessage('abc\r\ndef\r\nghi'));

      // character 超出行尾时钳位到 \r 之前，保留 \r\n 换行结构。
      await send({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: {
          textDocument: { uri: URI, version: 2 },
          contentChanges: [
            {
              range: { start: { line: 0, character: 1 }, end: { line: 0, character: 99 } },
              text: 'XYZ',
            },
          ],
        },
      });
      processes[1]!.callbacks.onExit(2);
      await flush();
      const replayed = processes[2]!.sent.find((m) => m.method === 'textDocument/didOpen');
      expect(replayed?.params?.textDocument?.text).toBe('aXYZ\r\ndef\r\nghi');

      // 关闭文档后排队 early 请求，再打开其它文档前再次 didClose / 切换文档应清理 early。
      await send({
        jsonrpc: '2.0',
        method: 'textDocument/didClose',
        params: { textDocument: { uri: URI } },
      });
      await send({
        jsonrpc: '2.0',
        id: 41,
        method: 'textDocument/hover',
        params: { textDocument: { uri: URI } },
      });
      // 切换打开新文档 B.lean 时，归属于旧文档的 early 请求在重放时收到错误。
      await send({
        jsonrpc: '2.0',
        method: 'textDocument/didOpen',
        params: {
          textDocument: {
            uri: 'file:///workspace/Other.lean',
            languageId: 'lean4',
            version: 1,
            text: 'def y := 2',
          },
        },
      });
      expect(received.find((m) => m.id === 41)?.error?.code).toBe(-32801);
    });

    it('didChange 后长期无诊断且健康探测超时时，触发 onError 并销毁僵死进程', async () => {
      vi.useFakeTimers();
      try {
        const errors: string[] = [];
        const { processes, send } = await connect({
          cachedInitializeResult: { capabilities: { hoverProvider: true } },
          onError: (msg) => errors.push(msg),
          healthCheckSilenceMs: 100,
          healthCheckTimeoutMs: 100,
        });

        await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
        await send(openMessage('def deepNonTail := 5000'));
        const worker = processes[0]!;
        // 模拟首帧诊断到达后，用户编辑代码触发 didChange，随后 Worker 彻底僵死。
        worker.callbacks.onMessage({
          jsonrpc: '2.0',
          method: 'textDocument/publishDiagnostics',
          params: { uri: URI, version: 1, diagnostics: [] },
        });

        await send({
          jsonrpc: '2.0',
          method: 'textDocument/didChange',
          params: {
            textDocument: { uri: URI, version: 2 },
            contentChanges: [{ text: '#eval 1 + 1' }],
          },
        });

        // 旧版本（version: 1）的迟到诊断不得误解除健康探测。
        worker.callbacks.onMessage({
          jsonrpc: '2.0',
          method: 'textDocument/publishDiagnostics',
          params: { uri: URI, version: 1, diagnostics: [] },
        });

        await vi.advanceTimersByTimeAsync(100);
        const probe = worker.sent.find(
          (m) =>
            m.method === 'textDocument/documentSymbol' &&
            String(m.id).startsWith('lean-browser:health:'),
        );
        expect(probe).toBeDefined();
        expect(errors).toEqual([]);

        await vi.advanceTimersByTimeAsync(100);
        expect(errors).toHaveLength(1);
        expect(errors[0]).toContain('unresponsive');
        expect(worker.disposed).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    it('健康探测收到响应时静默吞掉内部回包并取消超时，不误报崩溃', async () => {
      vi.useFakeTimers();
      try {
        const errors: string[] = [];
        const { processes, send, received } = await connect({
          cachedInitializeResult: { capabilities: { hoverProvider: true } },
          onError: (msg) => errors.push(msg),
          healthCheckSilenceMs: 100,
          healthCheckTimeoutMs: 100,
        });

        await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
        await send(openMessage('#eval 1 + 1'));
        const worker = processes[0]!;
        await send({
          jsonrpc: '2.0',
          method: 'textDocument/didChange',
          params: {
            textDocument: { uri: URI, version: 2 },
            contentChanges: [{ text: '#eval 2 + 2' }],
          },
        });

        await vi.advanceTimersByTimeAsync(100);
        const probe = worker.sent.find(
          (m) =>
            m.method === 'textDocument/documentSymbol' &&
            String(m.id).startsWith('lean-browser:health:'),
        );
        expect(probe).toBeDefined();

        worker.callbacks.onMessage({ jsonrpc: '2.0', id: probe!.id!, result: [] as never });
        await vi.advanceTimersByTimeAsync(500);

        expect(errors).toEqual([]);
        expect(worker.disposed).toBe(false);
        expect(received.some((m) => m.id === probe!.id)).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('队列因果顺序与重启中断', () => {
    it('队尾同 URI 全量 didChange 原地合并，遇到请求立即停止合并', async () => {
      let releaseReady: () => void = () => {};
      const h = harness((args) =>
        args.includes('--worker')
          ? new Promise<void>((resolve) => {
              releaseReady = resolve;
            })
          : Promise.resolve(),
      );
      const server = await createWasm64Supervisor(h.factory, {
        cachedInitializeResult: { capabilities: {} },
      });
      const write = (message: LspMessage) => server.transport.writer.write(message as never);
      await write({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      await flush();

      const openDone = write(openMessage('v1'));
      await Promise.resolve();
      await Promise.resolve();
      await write({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: { textDocument: { uri: URI, version: 2 }, contentChanges: [{ text: 'v2' }] },
      });
      await write({
        jsonrpc: '2.0',
        id: 2,
        method: 'textDocument/hover',
        params: { textDocument: { uri: URI }, position: { line: 0, character: 0 } },
      });
      await write({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: { textDocument: { uri: URI, version: 3 }, contentChanges: [{ text: 'v3' }] },
      });
      await write({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: { textDocument: { uri: URI, version: 4 }, contentChanges: [{ text: 'v4' }] },
      });

      releaseReady();
      await openDone;
      await flush();

      const file = h.processes[0]!;
      expect(file.sent.map((message) => message.method)).toEqual([
        'initialize',
        'textDocument/didOpen',
        'textDocument/didChange',
        'textDocument/hover',
        'textDocument/didChange',
      ]);
      expect(
        file.sent
          .filter((message) => message.method === 'textDocument/didChange')
          .map((message) => message.params?.contentChanges),
      ).toEqual([[{ text: 'v2' }], [{ text: 'v4' }]]);
      server.dispose();
    });

    it('didClose 到达时立即中断等待中的过期重启', async () => {
      const releases: Array<() => void> = [];
      const h = harness((args) =>
        args.includes('--worker')
          ? new Promise<void>((resolve) => {
              releases.push(resolve);
            })
          : Promise.resolve(),
      );
      const server = await createWasm64Supervisor(h.factory, {
        cachedInitializeResult: { capabilities: {} },
      });
      const write = (message: LspMessage) => server.transport.writer.write(message as never);
      await write({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      await flush();
      await write(openMessage('v1'));
      await flush();
      releases[0]!();
      await flush();

      h.processes[0]!.callbacks.onExit(2);
      await flush();
      expect(h.processes).toHaveLength(2);

      await write({
        jsonrpc: '2.0',
        method: 'textDocument/didClose',
        params: { textDocument: { uri: URI } },
      });
      await flush();
      expect(h.processes[1]!.disposed).toBe(true);

      releases[1]!();
      await flush();
      server.dispose();
    });

    it('didClose 中断过期重启时清空队列中先于 didClose 到达的同文档请求与编辑，不泄露到重开文档', async () => {
      const releases: Array<() => void> = [];
      const h = harness((args) =>
        args.includes('--worker')
          ? new Promise<void>((resolve) => {
              releases.push(resolve);
            })
          : Promise.resolve(),
      );
      const server = await createWasm64Supervisor(h.factory, {
        cachedInitializeResult: { capabilities: {} },
      });
      const received: LspMessage[] = [];
      server.transport.reader.listen((message) => {
        received.push(message as unknown as LspMessage);
      });
      const write = (message: LspMessage) => server.transport.writer.write(message as never);
      await write({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      await flush();
      await write(openMessage('v1'));
      await flush();
      releases[0]!();
      await flush();

      // 触发 FileWorker 退出并进入重启等待态
      h.processes[0]!.callbacks.onExit(2);
      await flush();
      expect(h.processes).toHaveLength(2);

      // 重启期间先入队同文档 hover 请求与 didChange，随后 didClose 中断重启
      await write({
        jsonrpc: '2.0',
        id: 10,
        method: 'textDocument/hover',
        params: { textDocument: { uri: URI.toLowerCase() }, position: { line: 0, character: 0 } },
      });
      await write({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: { textDocument: { uri: URI, version: 2 }, contentChanges: [{ text: 'v2' }] },
      });
      await write({
        jsonrpc: '2.0',
        method: 'textDocument/didClose',
        params: { textDocument: { uri: URI } },
      });
      await flush();

      expect(received).toContainEqual({
        jsonrpc: '2.0',
        id: 10,
        error: { code: -32801, message: 'Lean document was closed.' },
      });

      // 重新打开同一文档后，旧 hover 与旧 didChange 绝不会重放到新进程
      await write(openMessage('v3'));
      await flush();
      releases[2]!();
      await flush();

      const reopenedSent = h.processes[2]!.sent;
      expect(reopenedSent.some((m) => m.id === 10)).toBe(false);
      expect(
        reopenedSent.some(
          (m) =>
            m.method === 'textDocument/didChange' &&
            JSON.stringify(m.params?.contentChanges).includes('v2'),
        ),
      ).toBe(false);

      releases[1]!();
      await flush();
      server.dispose();
    });

    it('新 didOpen 到达时立即中断过期重启并拉起新进程', async () => {
      const releases: Array<() => void> = [];
      const h = harness((args) =>
        args.includes('--worker')
          ? new Promise<void>((resolve) => {
              releases.push(resolve);
            })
          : Promise.resolve(),
      );
      const server = await createWasm64Supervisor(h.factory, {
        cachedInitializeResult: { capabilities: {} },
      });
      const write = (message: LspMessage) => server.transport.writer.write(message as never);
      await write({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      await flush();
      await write(openMessage('v1'));
      await flush();
      releases[0]!();
      await flush();

      h.processes[0]!.callbacks.onExit(2);
      await flush();
      expect(h.processes).toHaveLength(2);

      await write({
        jsonrpc: '2.0',
        method: 'textDocument/didOpen',
        params: {
          textDocument: { uri: URI, languageId: 'lean4', version: 5, text: 'fresh' },
        },
      });
      await flush();
      expect(h.processes).toHaveLength(3);
      expect(h.processes[1]!.disposed).toBe(true);

      releases[2]!();
      await flush();
      const didOpen = h.processes[2]!.sent.find(
        (message) => message.method === 'textDocument/didOpen',
      );
      expect(didOpen?.params?.textDocument).toMatchObject({ text: 'fresh', version: 5 });

      releases[1]!();
      await flush();
      server.dispose();
    });

    it('pump 排水期间重入 write 不会让后续 write 死锁', async () => {
      let releaseFirst: () => void = () => {};
      let reentered = false;
      const processes: FakeProcess[] = [];
      const server = await createWasm64Supervisor(
        (args, callbacks) => {
          const ready = args.includes('--worker')
            ? new Promise<void>((resolve) => {
                releaseFirst = resolve;
              })
            : Promise.resolve();
          const proc = new FakeProcess(args, callbacks, ready);
          const originalSend = proc.send.bind(proc);
          proc.send = (message) => {
            originalSend(message);
            if (!reentered && message.method === 'textDocument/didOpen') {
              reentered = true;
              void server.transport.writer.write({
                jsonrpc: '2.0',
                id: 2,
                method: 'textDocument/hover',
                params: { textDocument: { uri: URI }, position: { line: 0, character: 0 } },
              } as never);
            }
          };
          processes.push(proc);
          return proc;
        },
        { cachedInitializeResult: { capabilities: {} } },
      );

      await server.transport.writer.write({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { rootUri: null },
      } as never);
      await flush();

      await server.transport.writer.write(openMessage('v1') as never);
      await Promise.resolve();
      releaseFirst();
      await flush();

      // 再写入后续请求，确认 pump 状态已复位且不会死锁。
      await server.transport.writer.write({
        jsonrpc: '2.0',
        id: 3,
        method: 'textDocument/hover',
        params: { textDocument: { uri: URI }, position: { line: 0, character: 1 } },
      } as never);
      await flush();

      expect(
        processes[0]!.sent.filter((m) => m.method === 'textDocument/hover').map((m) => m.id),
      ).toEqual([2, 3]);
      server.dispose();
    });

    it('clears bootstrap process even when initialize returns a falsy result', async () => {
      const { processes, server, received, send } = await connect();
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      expect(processes).toHaveLength(1);

      processes[0]!.callbacks.onMessage({ jsonrpc: '2.0', id: 1, result: null as never });
      await flush();

      expect(processes[0]!.disposed).toBe(true);
      expect(received.some((m) => m.id === 1 && 'result' in m && m.result === null)).toBe(true);
      server.dispose();
    });

    it('forwards incremental didChange exactly once after exit-code-2 restart', async () => {
      const { processes, server, send } = await connect({
        cachedInitializeResult: { capabilities: {} },
      });
      await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { rootUri: null } });
      await send(openMessage('abc'));
      expect(processes).toHaveLength(1);

      processes[0]!.callbacks.onExit(2);
      await server.transport.writer.write({
        jsonrpc: '2.0',
        method: 'textDocument/didChange',
        params: {
          textDocument: { uri: URI, version: 2 },
          contentChanges: [
            {
              range: { start: { line: 0, character: 1 }, end: { line: 0, character: 2 } },
              text: 'B',
            },
          ],
        },
      } as never);
      await flush();

      const restarted = processes[1]!;
      expect(restarted.sent.filter((m) => m.method === 'textDocument/didOpen')).toHaveLength(1);
      expect(restarted.sent.filter((m) => m.method === 'textDocument/didChange')).toHaveLength(1);
      server.dispose();
    });
  });

  it('默认 LSP 看门狗超时对 Mathlib 长计算留出足够宽限期', () => {
    expect(DEFAULT_HEALTH_SILENCE_MS).toBeGreaterThanOrEqual(30_000);
    expect(DEFAULT_OPEN_HEALTH_SILENCE_MS).toBeGreaterThanOrEqual(120_000);
    expect(DEFAULT_HEALTH_PROBE_TIMEOUT_MS).toBeGreaterThanOrEqual(30_000);
  });
});
