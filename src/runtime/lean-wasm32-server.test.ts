import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createLeanWasm32Server, resetWasm32InitCache } from './lean-wasm32-server';
import type { LoadedWasm32Runtime } from './lean-wasm32-runtime';
import type { LeanProcessFactory, LspMessage } from './lean-wasm64-supervisor';

const makeRuntime = (): LoadedWasm32Runtime & { disposeMock: ReturnType<typeof vi.fn> } => {
  const disposeMock = vi.fn();
  return {
    glueText: '/* glue */',
    wasmModule: {} as WebAssembly.Module,
    library: {},
    dispose: disposeMock,
    disposeMock,
  };
};

describe('createLeanWasm32Server', () => {
  beforeEach(() => {
    resetWasm32InitCache();
  });

  it('同 cacheKey 二次启动复用 initialize 能力并跳过 --server 引导进程，dispose 同步清理 runtime', async () => {
    const spawnedArgs: string[][] = [];
    const makeFactory = (): LeanProcessFactory => (args, callbacks) => {
      spawnedArgs.push([...args]);
      return {
        ready: Promise.resolve(),
        sampleMemoryBytes: async () => 123_456,
        send(message: LspMessage) {
          if (message.method === 'initialize' && message.id !== undefined) {
            callbacks.onMessage({
              jsonrpc: '2.0',
              id: message.id,
              result: { capabilities: { hoverProvider: true } },
            });
          }
        },
        dispose: vi.fn(),
      };
    };

    const rt1 = makeRuntime();
    const server1 = await createLeanWasm32Server({
      loadRuntime: async () => rt1,
      createProcessFactory: () => makeFactory(),
    });
    const received1: unknown[] = [];
    server1.transport.reader.listen((msg) => received1.push(msg));
    await server1.transport.writer.write({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {},
    } as never);
    await vi.waitFor(() => expect(received1.length).toBe(1));
    expect(spawnedArgs).toEqual([['-j2', '--server']]);
    server1.dispose();
    expect(rt1.disposeMock).toHaveBeenCalledTimes(1);

    // 二次启动：直接命中缓存，不再派生 --server 进程。
    const rt2 = makeRuntime();
    const server2 = await createLeanWasm32Server({
      loadRuntime: async () => rt2,
      createProcessFactory: () => makeFactory(),
    });
    const received2: unknown[] = [];
    server2.transport.reader.listen((msg) => received2.push(msg));
    await server2.transport.writer.write({
      jsonrpc: '2.0',
      id: 2,
      method: 'initialize',
      params: {},
    } as never);
    await vi.waitFor(() => expect(received2.length).toBe(1));
    expect(spawnedArgs).toEqual([['-j2', '--server']]);
    server2.dispose();
    expect(rt2.disposeMock).toHaveBeenCalledTimes(1);
  });

  it('引导进程启动失败时释放已加载 runtime 后向上抛出，并透传全部可选回调', async () => {
    const rt = makeRuntime();
    const disposeProcess = vi.fn();
    const onError = vi.fn();

    await expect(
      createLeanWasm32Server({
        loadRuntime: async () => rt,
        createProcessFactory: () => () => ({
          ready: Promise.reject(new Error('bootstrap failed')),
          send: vi.fn(),
          dispose: disposeProcess,
        }),
        maxMemoryBytes: 512 * 1024 * 1024,
        onMemoryBytes: vi.fn(),
        onMaxMemoryBytes: vi.fn(),
        onError,
        startupTimeoutMs: 30_000,
      }),
    ).rejects.toThrow('bootstrap failed');

    expect(rt.disposeMock).toHaveBeenCalledTimes(1);
    expect(disposeProcess).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('空 cacheKey 不写初始化缓存，未派生文件进程时采样为 null，重复 dispose 只清理一次', async () => {
    const spawned: string[][] = [];
    const disposeProcess = vi.fn();
    const makeFactory = (): LeanProcessFactory => (args, callbacks) => {
      spawned.push([...args]);
      const isBootstrap = args.includes('--server');
      return {
        ready: Promise.resolve(),
        send(message: LspMessage) {
          if (isBootstrap && message.method === 'initialize' && message.id !== undefined) {
            callbacks.onMessage({
              jsonrpc: '2.0',
              id: message.id,
              result: { capabilities: { hoverProvider: true } },
            });
          }
        },
        dispose: disposeProcess,
      };
    };

    const rt = makeRuntime();
    const server = await createLeanWasm32Server({
      loadRuntime: async () => rt,
      createProcessFactory: () => makeFactory(),
      manifest: { cacheKey: '', runtime: 'lean.mjs', assets: [] },
    });
    const received: unknown[] = [];
    server.transport.reader.listen((message) => received.push(message));
    await server.transport.writer.write({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {},
    } as never);
    await vi.waitFor(() => expect(received).toHaveLength(1));
    expect(await server.sampleMemoryBytes()).toBeNull();

    await server.transport.writer.write({
      jsonrpc: '2.0',
      method: 'textDocument/didOpen',
      params: {
        textDocument: { uri: 'file:///workspace/Main.lean', languageId: 'lean', text: '#check 1' },
      },
    } as never);
    await vi.waitFor(() => expect(spawned).toHaveLength(2));

    server.dispose();
    server.dispose();
    // 引导进程在 initialize 响应后自行销毁，文件进程由 dispose 回收，第二次 dispose 不重复清理。
    expect(disposeProcess).toHaveBeenCalledTimes(2);
    expect(rt.disposeMock).toHaveBeenCalledTimes(1);

    // 空 cacheKey 没有写入缓存，使用默认清单的第二次启动仍需重新引导。
    const rt2 = makeRuntime();
    const server2 = await createLeanWasm32Server({
      loadRuntime: async () => rt2,
      createProcessFactory: () => makeFactory(),
    });
    server2.dispose();
    expect(spawned.filter((args) => args.includes('--server'))).toHaveLength(2);
    expect(rt2.disposeMock).toHaveBeenCalledTimes(1);
  });

  it('initialize 响应裁剪 watchdog 能力后再回传客户端，didOpen 随后派发文件进程', async () => {
    let respondInitialize: ((message: LspMessage) => void) | undefined;
    const forwarded: Array<{ args: string[]; method?: string }> = [];
    const factory: LeanProcessFactory = (args, callbacks) => ({
      ready: Promise.resolve(),
      send(message) {
        forwarded.push({
          args: [...args],
          ...(message.method !== undefined ? { method: message.method } : {}),
        });
        if (args.includes('--server') && message.method === 'initialize') {
          respondInitialize = (response) => callbacks.onMessage(response);
        }
      },
      dispose: vi.fn(),
    });

    const server = await createLeanWasm32Server({
      loadRuntime: async () => makeRuntime(),
      createProcessFactory: () => factory,
    });
    const received: unknown[] = [];
    server.transport.reader.listen((message) => received.push(message));

    await server.transport.writer.write({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {},
    } as never);
    await vi.waitFor(() => expect(forwarded).toHaveLength(1));
    respondInitialize?.({
      jsonrpc: '2.0',
      id: 1,
      result: {
        capabilities: { hoverProvider: true, workspaceSymbolProvider: true, experimental: {} },
      },
    } as LspMessage);

    await vi.waitFor(() => expect(received).toHaveLength(1));
    expect(received[0]).toEqual({
      jsonrpc: '2.0',
      id: 1,
      result: { capabilities: { hoverProvider: true } },
    });

    await server.transport.writer.write({
      jsonrpc: '2.0',
      method: 'textDocument/didOpen',
      params: {
        textDocument: { uri: 'file:///workspace/Main.lean', languageId: 'lean', text: '#check 1' },
      },
    } as never);
    await vi.waitFor(() =>
      expect(forwarded.map((item) => item.method)).toEqual([
        'initialize',
        'initialize',
        'textDocument/didOpen',
      ]),
    );
    expect(received).toHaveLength(1);
    server.dispose();
  });
});
