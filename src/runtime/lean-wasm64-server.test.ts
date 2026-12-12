// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createWasm64LanguageServer,
  readCachedInitResult,
  wasm64Available,
  writeCachedInitResult,
} from './lean-wasm64-server';
import type { Wasm64Manifest } from './lean-wasm64-runtime';
import type { LeanProcess, LeanProcessCallbacks } from './lean-wasm64-supervisor';

const sha256Hex = async (bytes: Uint8Array): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((v) => v.toString(16).padStart(2, '0')).join('');
};

const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

type SpawnRecord = {
  args: readonly string[];
  callbacks: LeanProcessCallbacks;
  disposed: boolean;
};

const makeManifest = async (cacheKey: string): Promise<Wasm64Manifest> => {
  const glueBytes = new TextEncoder().encode('export default () => ({});');
  const wasmBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
  const indexBytes = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
  return {
    cacheKey,
    leanVersion: '4.36.0-rc2',
    runtime: 'test',
    assets: [
      {
        name: 'lean-lsp-adapted.mjs',
        key: 'k/lean-lsp-adapted.mjs',
        bytes: glueBytes.byteLength,
        sha256: await sha256Hex(glueBytes),
      },
      {
        name: 'lean-lsp.wasm.zst',
        key: 'k/lean-lsp.wasm.zst',
        bytes: wasmBytes.byteLength,
        sha256: await sha256Hex(wasmBytes),
      },
      {
        name: 'lean-init-64.index.json',
        key: 'k/lean-init-64.index.json',
        bytes: indexBytes.byteLength,
        sha256: await sha256Hex(indexBytes),
      },
    ],
  };
};

const stubAssetFetch = async (manifest: Wasm64Manifest): Promise<void> => {
  const glueBytes = new TextEncoder().encode('export default () => ({});');
  const wasmBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d]);
  const indexBytes = new TextEncoder().encode(JSON.stringify({ chunks: [], files: [] }));
  vi.spyOn(WebAssembly, 'compile').mockResolvedValue({ fake: true } as WebAssembly.Module);
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:https://example.test/srv-glue');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('lean-lsp-adapted.mjs')) return new Response(glueBytes, { status: 200 });
    if (url.includes('lean-lsp.wasm.zst')) return new Response(wasmBytes, { status: 200 });
    if (url.includes('lean-init-64.index.json')) return new Response(indexBytes, { status: 200 });
    return new Response('missing', { status: 404 });
  }) as typeof fetch;
  void manifest;
};

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('wasm64Available', () => {
  it('清单为空时返回 false，有资产即视为已发布', () => {
    expect(wasm64Available({ assets: [] })).toBe(false);
    expect(wasm64Available({ assets: [{}] })).toBe(true);
  });
});

describe('readCachedInitResult', () => {
  it('按 cacheId 隔离读取，缺失存储、结构损坏或 JSON 非法时返回 undefined', () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
    };
    const result = { capabilities: { hoverProvider: true } };
    map.set('lean-lsp-init-caps-v1:wasm64', JSON.stringify({ cacheId: 'ck-a:sha-a', result }));

    expect(readCachedInitResult('ck-a:sha-a', storage)).toEqual(result);
    expect(readCachedInitResult('ck-b:sha-b', storage)).toBeUndefined();
    expect(readCachedInitResult('ck-a:sha-a', null)).toBeUndefined();

    // cacheId 匹配但结果缺少 capabilities、或顶层不是对象时都视为不可用。
    map.set(
      'lean-lsp-init-caps-v1:wasm64',
      JSON.stringify({ cacheId: 'ck-a:sha-a', result: { capabilities: null } }),
    );
    expect(readCachedInitResult('ck-a:sha-a', storage)).toBeUndefined();
    map.set('lean-lsp-init-caps-v1:wasm64', JSON.stringify(['not-an-object']));
    expect(readCachedInitResult('ck-a:sha-a', storage)).toBeUndefined();

    map.set('lean-lsp-init-caps-v1:wasm64', '{bad-json');
    expect(readCachedInitResult('ck-a:sha-a', storage)).toBeUndefined();

    const failingStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readCachedInitResult('ck-a:sha-a', failingStorage)).toBeUndefined();
  });
});

describe('writeCachedInitResult', () => {
  it('只在结果含 capabilities 且存储可用时落盘，写入异常静默忽略', () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
    };
    const result = { capabilities: { hoverProvider: true } };
    writeCachedInitResult('ck-a:sha-a', result, storage);
    expect(readCachedInitResult('ck-a:sha-a', storage)).toEqual(result);

    writeCachedInitResult(
      'ck-a:sha-a',
      { capabilities: null } as unknown as Record<string, unknown>,
      storage,
    );
    expect(map.size).toBe(1);
    writeCachedInitResult('ck-a:sha-a', result, null);
    expect(map.size).toBe(1);

    const failingStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(() => writeCachedInitResult('ck-a:sha-a', result, failingStorage)).not.toThrow();
  });
});

describe('createWasm64LanguageServer', () => {
  it('串联运行时加载与 LSP 监督器，并在 dispose 时一并释放 glue URL', async () => {
    const manifest = await makeManifest('srv-test');
    await stubAssetFetch(manifest);

    const spawned: SpawnRecord[] = [];
    const stages: string[] = [];
    const onMemoryBytes = vi.fn();

    const server = await createWasm64LanguageServer({
      manifest,
      onStage: (stage) => stages.push(stage),
      onMemoryBytes,
      onError: vi.fn(),
      startupTimeoutMs: 5000,
      createFactory:
        () =>
        (args, callbacks): LeanProcess => {
          const record = { args, callbacks, disposed: false };
          spawned.push(record);
          return {
            ready: Promise.resolve(),
            send: () => undefined,
            dispose: () => {
              record.disposed = true;
            },
          };
        },
    });
    expect(stages.length).toBeGreaterThan(0);

    expect(spawned).toHaveLength(1);
    expect(spawned[0]?.args).toEqual(['-j2', '--server']);
    server.dispose();
    expect(spawned[0]?.disposed).toBe(true);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:https://example.test/srv-glue');
  });

  it('监督器启动失败时释放 glue URL 并向上抛错', async () => {
    const manifest = await makeManifest('srv-fail');
    await stubAssetFetch(manifest);

    await expect(
      createWasm64LanguageServer({
        manifest,
        createFactory: () => () => ({
          ready: Promise.reject(new Error('bootstrap boom')),
          send: () => undefined,
          dispose: () => undefined,
        }),
      }),
    ).rejects.toThrow('bootstrap boom');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:https://example.test/srv-glue');
  });

  it('把裁剪后的 initialize 能力写入缓存，供热启动跳过 --server bootstrap', async () => {
    const manifest = await makeManifest('srv-caps');
    await stubAssetFetch(manifest);
    const map = new Map<string, string>();
    const storage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
    };
    const spawned: SpawnRecord[] = [];

    const server = await createWasm64LanguageServer({
      manifest,
      initCapsStorage: storage,
      createFactory:
        () =>
        (args, callbacks): LeanProcess => {
          const record = { args, callbacks, disposed: false };
          spawned.push(record);
          return {
            ready: Promise.resolve(),
            send: () => undefined,
            dispose: () => {
              record.disposed = true;
            },
          };
        },
    });

    expect(spawned[0]?.args).toEqual(['-j2', '--server']);
    await server.transport.writer.write({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { capabilities: {} },
    } as never);
    await flush();
    spawned[0]?.callbacks.onMessage({
      jsonrpc: '2.0',
      id: 1,
      result: { capabilities: { hoverProvider: true, referencesProvider: true } },
    });
    await flush();

    const raw = map.get('lean-lsp-init-caps-v1:wasm64');
    expect(raw).toBeDefined();
    const parsed = JSON.parse(raw!) as {
      cacheId: string;
      result: { capabilities: Record<string, unknown> };
    };
    const wasmAsset = manifest.assets.find((asset) => asset.name === 'lean-lsp.wasm.zst');
    expect(parsed.cacheId).toBe(`srv-caps:${wasmAsset?.sha256}`);
    expect(parsed.result.capabilities.hoverProvider).toBe(true);
    // 原生 watchdog 专属能力被裁剪，热启动不会把 unsupported 命令透给 Lean。
    expect(parsed.result.capabilities.referencesProvider).toBeUndefined();

    server.dispose();
  });

  it('清单为空时在加载运行时前直接拒绝', async () => {
    const emptyManifest: Wasm64Manifest = {
      cacheKey: 'srv-empty',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      assets: [],
    };
    await expect(
      createWasm64LanguageServer({ manifest: emptyManifest, initCapsStorage: null }),
    ).rejects.toThrow('尚未发布');
    await expect(createWasm64LanguageServer({ manifest: emptyManifest })).rejects.toThrow(
      '尚未发布',
    );
  });

  it('热启动命中能力缓存时跳过 --server bootstrap 进程', async () => {
    const manifest = await makeManifest('srv-warm');
    await stubAssetFetch(manifest);
    const wasmAsset = manifest.assets.find((asset) => asset.name === 'lean-lsp.wasm.zst');
    const map = new Map<string, string>();
    map.set(
      'lean-lsp-init-caps-v1:wasm64',
      JSON.stringify({
        cacheId: `srv-warm:${wasmAsset?.sha256}`,
        result: { capabilities: { hoverProvider: true } },
      }),
    );
    const storage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
    };
    const spawn = vi.fn();
    const results: unknown[] = [];

    const server = await createWasm64LanguageServer({
      manifest,
      initCapsStorage: storage,
      createFactory: () => (args, callbacks) => {
        spawn(args);
        void callbacks;
        throw new Error('bootstrap must not spawn on warm start');
      },
    });
    server.transport.reader.listen((message) => results.push(message));

    await server.transport.writer.write({
      jsonrpc: '2.0',
      id: 7,
      method: 'initialize',
      params: { capabilities: {} },
    } as never);
    await flush();

    expect(spawn).not.toHaveBeenCalled();
    expect(results).toEqual([
      { jsonrpc: '2.0', id: 7, result: { capabilities: { hoverProvider: true } } },
    ]);
    server.dispose();
  });

  it('未注入进程工厂时按需加载浏览器 Worker 实现，失败时释放运行时', async () => {
    const manifest = await makeManifest('srv-auto');
    await stubAssetFetch(manifest);

    // Node 环境没有 Worker 全局：动态工厂在实例化时失败，运行时必须被释放而不泄漏 glue URL。
    await expect(createWasm64LanguageServer({ manifest, initCapsStorage: null })).rejects.toThrow();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:https://example.test/srv-glue');
  });

  it('透传扩展、按需 Mathlib、内存档位与阶段回调到运行时加载器', async () => {
    const manifest = await makeManifest('srv-options');
    await stubAssetFetch(manifest);
    const onStage = vi.fn();
    const onMathlibPlan = vi.fn();

    await expect(
      createWasm64LanguageServer({
        manifest,
        extensions: ['mathlib'],
        onDemandImports: ['Mathlib.Tactic.Ring'],
        memoryTier: 'low',
        onMathlibPlan,
        onStage,
        initCapsStorage: null,
      }),
    ).rejects.toThrow();
    expect(onStage).toHaveBeenCalled();
  });

  it('读取全局 localStorage 抛错时静默降级为无能力缓存', async () => {
    const emptyManifest: Wasm64Manifest = {
      cacheKey: 'srv-empty',
      leanVersion: '4.36.0-rc2',
      runtime: 'test',
      assets: [],
    };
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('storage blocked');
      },
    });
    try {
      await expect(createWasm64LanguageServer({ manifest: emptyManifest })).rejects.toThrow(
        '尚未发布',
      );
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });
});
