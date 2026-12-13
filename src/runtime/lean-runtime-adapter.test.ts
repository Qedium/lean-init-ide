import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WASM32_MEMORY_BUDGET_BYTES } from '../site/device';
import { createLeanRuntime } from './lean-runtime-adapter';
import type { LeanSessionServer } from './lean-session';
import { createLeanWasm32Server } from './lean-wasm32-server';
import type { Wasm32ServerOptions } from './lean-wasm32-server';
import { createWasm64LanguageServer } from './lean-wasm64-server';
import type { Wasm64SessionServer } from './lean-wasm64-supervisor';

vi.mock('./lean-wasm32-server', () => ({ createLeanWasm32Server: vi.fn() }));
vi.mock('./lean-wasm64-server', () => ({ createWasm64LanguageServer: vi.fn() }));

const fakeServer = (): LeanSessionServer =>
  ({
    transport: {} as LeanSessionServer['transport'],
    dispose: vi.fn(),
  }) as unknown as LeanSessionServer;

describe('createLeanRuntime', () => {
  beforeEach(() => {
    vi.mocked(createLeanWasm32Server).mockReset();
    vi.mocked(createWasm64LanguageServer).mockReset();
  });

  it('wasm32 模式按设备档位透传 maxMemoryBytes、extensionPacks、内存事件与降级回调', async () => {
    const statuses: Array<{ state: string; message?: string }> = [];
    const memoryEvents: number[] = [];
    const maxMemoryEvents: number[] = [];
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
      onMaxMemoryBytes: (bytes) => maxMemoryEvents.push(bytes),
      createWasm32Server: async (opts) => {
        seenOptions.push(opts);
        opts.onMemoryBytes?.(268_435_456);
        opts.onMaxMemoryBytes?.(2048 * 1024 * 1024);
        return baseServer;
      },
    });

    expect(handle.arch).toBe('wasm32');
    expect(seenOptions[0]?.maxMemoryBytes).toBe(WASM32_MEMORY_BUDGET_BYTES.standard);
    expect(seenOptions[0]?.extensionPacks?.['lean-std.index.json']).toBe(sab);
    expect(seenOptions[0]?.extensionPacks?.['lean-std-00.pack']).toEqual(opfsRef);
    expect(memoryEvents).toEqual([268_435_456]);
    expect(maxMemoryEvents).toEqual([2048 * 1024 * 1024]);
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

  it('wasm64 资产未发布时记日志并自动回退 wasm32（低档 1 GiB）；wasm32 启动失败传播异常', async () => {
    const fallbackLog = vi.fn();
    const seenLowOptions: Wasm32ServerOptions[] = [];

    const handle = await createLeanRuntime({
      arch: 'wasm64',
      memoryTier: 'low',
      extensionPacks: {},
      activeExtensions: [],
      onStatus: () => {},
      onMemoryBytes: () => {},
      onWasm64FallbackLog: fallbackLog,
      isWasm64Available: () => false,
      createWasm32Server: async (opts) => {
        seenLowOptions.push(opts);
        return {
          ...fakeServer(),
          sampleMemoryBytes: async () => null,
        };
      },
    });
    expect(fallbackLog).toHaveBeenCalledTimes(1);
    expect(handle.arch).toBe('wasm32');
    expect(seenLowOptions[0]?.maxMemoryBytes).toBe(WASM32_MEMORY_BUDGET_BYTES.low);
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

  it('未注入探测函数时按清单判定 wasm64 可用，并透传按需导入与 Mathlib 计划回调', async () => {
    const statuses: Array<{ state: string; message?: string }> = [];
    const onMathlibPlan = vi.fn();
    const baseServer = fakeServer() as unknown as Wasm64SessionServer;
    vi.mocked(createWasm64LanguageServer).mockResolvedValue(baseServer);

    const handle = await createLeanRuntime({
      arch: 'wasm64',
      memoryTier: 'standard',
      extensionPacks: {},
      activeExtensions: ['mathlib'],
      onDemandImports: ['Mathlib.Order.Basic'],
      onStatus: (status) => statuses.push(status),
      onMemoryBytes: () => {},
      onMathlibPlan,
    });

    const options = vi.mocked(createWasm64LanguageServer).mock.calls[0]![0]!;
    expect(options.onDemandImports).toEqual(['Mathlib.Order.Basic']);
    expect(options.onMathlibPlan).toBe(onMathlibPlan);
    // 未提供 onWasm64Stage 时不应向服务端塞入空回调。
    expect('onStage' in options).toBe(false);
    expect(handle.arch).toBe('wasm64');
    expect(await handle.sampleMemoryBytes()).toBeNull();

    options.onError?.('adapter late crash');
    expect(statuses).toEqual([
      { state: 'loading' },
      { state: 'ready' },
      { state: 'error', message: 'adapter late crash' },
    ]);
  });

  it('wasm32 未注入工厂时使用默认服务端，onError 转成 error 状态且内存事件透传', async () => {
    const statuses: Array<{ state: string; message?: string }> = [];
    const memoryEvents: number[] = [];
    const baseServer = {
      ...fakeServer(),
      sampleMemoryBytes: vi.fn(async () => 321),
    };
    vi.mocked(createLeanWasm32Server).mockImplementation(async (options) => {
      options?.onError?.('default factory crash');
      options?.onMemoryBytes?.(1024);
      return baseServer;
    });

    const handle = await createLeanRuntime({
      arch: 'wasm32',
      memoryTier: 'low',
      extensionPacks: {},
      activeExtensions: [],
      onStatus: (status) => statuses.push(status),
      onMemoryBytes: (bytes) => memoryEvents.push(bytes),
    });

    const options = vi.mocked(createLeanWasm32Server).mock.calls[0]![0]!;
    expect(options.maxMemoryBytes).toBe(WASM32_MEMORY_BUDGET_BYTES.low);
    expect('onMaxMemoryBytes' in options).toBe(false);
    expect(memoryEvents).toEqual([1024]);
    expect(statuses).toEqual([
      { state: 'loading' },
      { state: 'error', message: 'default factory crash' },
      { state: 'ready' },
    ]);
    expect(await handle.sampleMemoryBytes()).toBe(321);
  });
});
