import { describe, expect, it, vi } from 'vitest';
import { WASM32_MEMORY_BYTES } from '../site/device';
import { createLeanRuntime } from './lean-runtime-adapter';
import type { LeanSessionServer } from './lean-session';
import type { Wasm32ServerOptions } from './lean-wasm32-server';

const fakeServer = (): LeanSessionServer =>
  ({
    transport: {} as LeanSessionServer['transport'],
    dispose: vi.fn(),
  }) as unknown as LeanSessionServer;

describe('createLeanRuntime', () => {
  it('wasm32 模式透传 maxMemoryBytes、extensionPacks、内存事件与采样回调', async () => {
    const statuses: Array<{ state: string; message?: string }> = [];
    const memoryEvents: number[] = [];
    const seenOptions: Wasm32ServerOptions[] = [];
    const sab = new SharedArrayBuffer(4);
    const opfsRef = {
      __opfsPack: true as const,
      dir: 'ext-wasm32',
      fileName: 'std.bin',
      bytes: 64,
    };
    const baseServer = {
      ...fakeServer(),
      sampleMemoryBytes: vi.fn(async () => 300_000_000),
    };

    const handle = await createLeanRuntime({
      arch: 'wasm32',
      memoryTier: 'standard',
      extensionPacks: { 'lean-std.index.json': sab, 'lean-std-00.pack': opfsRef },
      activeExtensions: ['std'],
      onStatus: (status) => statuses.push(status),
      onMemoryBytes: (bytes) => memoryEvents.push(bytes),
      createWasm32Server: async (opts) => {
        seenOptions.push(opts);
        opts.onMemoryBytes?.(268_435_456);
        return baseServer;
      },
    });

    expect(handle.arch).toBe('wasm32');
    expect(seenOptions[0]?.maxMemoryBytes).toBe(WASM32_MEMORY_BYTES);
    expect(seenOptions[0]?.extensionPacks?.['lean-std.index.json']).toBe(sab);
    expect(seenOptions[0]?.extensionPacks?.['lean-std-00.pack']).toEqual(opfsRef);
    expect(memoryEvents).toEqual([268_435_456]);
    expect(statuses).toEqual([{ state: 'loading' }, { state: 'ready' }]);
    expect(await handle.sampleMemoryBytes()).toBe(300_000_000);

    handle.server.dispose();
    expect(baseServer.dispose).toHaveBeenCalledTimes(1);
  });

  it('wasm64 模式转发状态/阶段/采样回调，并在运行期报错时转成 error 状态', async () => {
    const statuses: Array<{ state: string; message?: string }> = [];
    const stages: string[] = [];
    const memoryEvents: number[] = [];
    let onWasm64LoadingCalled = false;

    const baseServer = {
      ...fakeServer(),
      sampleMemoryBytes: vi.fn(async () => 512_000_000),
    };

    const handle = await createLeanRuntime({
      arch: 'wasm64',
      memoryTier: 'standard',
      extensionPacks: {},
      activeExtensions: ['mathlib'],
      onStatus: (status) => statuses.push(status),
      onMemoryBytes: (bytes) => memoryEvents.push(bytes),
      onWasm64LoadingLog: () => {
        onWasm64LoadingCalled = true;
      },
      onWasm64Stage: (stage) => stages.push(stage),
      isWasm64Available: () => true,
      createWasm64Server: async (opts) => {
        opts.onStage?.('init');
        opts.onMemoryBytes?.(400_000_000);
        opts.onError?.('late crash');
        return baseServer;
      },
    });

    expect(handle.arch).toBe('wasm64');
    expect(onWasm64LoadingCalled).toBe(true);
    expect(stages).toEqual(['init']);
    expect(memoryEvents).toEqual([400_000_000]);
    expect(statuses).toEqual([
      { state: 'loading' },
      { state: 'error', message: 'late crash' },
      { state: 'ready' },
    ]);
    expect(await handle.sampleMemoryBytes()).toBe(512_000_000);
  });

  it('wasm64 资产未发布时记日志并自动回退 wasm32；wasm32 启动失败传播异常', async () => {
    const fallbackLog = vi.fn();

    const handle = await createLeanRuntime({
      arch: 'wasm64',
      memoryTier: 'low',
      extensionPacks: {},
      activeExtensions: [],
      onStatus: () => {},
      onMemoryBytes: () => {},
      onWasm64FallbackLog: fallbackLog,
      isWasm64Available: () => false,
      createWasm32Server: async () => ({
        ...fakeServer(),
        sampleMemoryBytes: async () => null,
      }),
    });
    expect(fallbackLog).toHaveBeenCalledTimes(1);
    expect(handle.arch).toBe('wasm32');
    handle.server.dispose();

    await expect(
      createLeanRuntime({
        arch: 'wasm32',
        memoryTier: 'standard',
        extensionPacks: {},
        activeExtensions: [],
        onStatus: () => {},
        onMemoryBytes: () => {},
        createWasm32Server: async () => {
          throw new Error('boot failed');
        },
      }),
    ).rejects.toThrow('boot failed');
  });
});
