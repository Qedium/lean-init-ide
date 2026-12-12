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
});
