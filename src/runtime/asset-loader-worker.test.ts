// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ZstdDecoder } from './asset-loader-core';
import type { OpfsPackRef, OpfsPackStore } from './opfs-pack-store';

vi.mock('./asset-loader-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./asset-loader-core')>();
  return { ...actual, createZstdDecoder: vi.fn() };
});

vi.mock('./opfs-pack-store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./opfs-pack-store')>();
  return { ...actual, openOpfsPackStore: vi.fn() };
});

const packRef = (logicalName: string, bytes: number): OpfsPackRef => ({
  __opfsPack: true,
  dir: 'ext-wasm32',
  fileName: `${logicalName}.bin`,
  bytes,
});

const fakeStore = (overrides: Partial<OpfsPackStore> = {}): OpfsPackStore => ({
  dir: 'ext-wasm32',
  has: vi.fn(async () => null),
  write: vi.fn(async (logicalName, _sha256, bytes) => packRef(logicalName, bytes.byteLength)),
  prune: vi.fn(async () => undefined),
  ...overrides,
});

const decoder = (output: Uint8Array = new Uint8Array([1, 2, 3])): ZstdDecoder => ({
  init: vi.fn(async () => undefined),
  decode: vi.fn(() => output),
});

type Posted = { message: Record<string, unknown>; transfer?: Transferable[] };

const loadWorker = async () => {
  vi.resetModules();
  const posted: Posted[] = [];
  const fakeSelf = {
    onmessage: null as ((event: MessageEvent) => Promise<void>) | null,
    postMessage: vi.fn((message: Record<string, unknown>, transfer?: Transferable[]) => {
      posted.push(transfer ? { message, transfer } : { message });
    }),
  };
  vi.stubGlobal('self', fakeSelf);
  await import('./asset-loader-worker');
  const core = await import('./asset-loader-core');
  const opfs = await import('./opfs-pack-store');
  // 模块级 mock 在同一测试文件内复用，每个用例先清空上一次的返回值队列。
  vi.mocked(core.createZstdDecoder).mockReset();
  vi.mocked(opfs.openOpfsPackStore).mockReset();
  return { posted, fakeSelf, core, opfs };
};

const makeJob = async (
  core: typeof import('./asset-loader-core'),
  overrides: Record<string, unknown> = {},
): Promise<Record<string, unknown>> => ({
  id: 1,
  type: 'decode',
  compressed: new Uint8Array([9, 9]).buffer,
  expectedBytes: 3,
  expectedSha256: await core.sha256Hex(new Uint8Array([1, 2, 3])),
  logicalName: 'lean-std-00.pack',
  opfsNamespace: null,
  ...overrides,
});

const lastPost = (posted: Posted[]): Record<string, unknown> => posted.at(-1)!.message;

describe('asset-loader-worker 解码协议', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('忽略非 decode 消息，未落盘时把解压视图复制成独立 ArrayBuffer 并转移回主线程', async () => {
    const { posted, fakeSelf, core } = await loadWorker();
    vi.mocked(core.createZstdDecoder).mockResolvedValue(decoder());
    fakeSelf.onmessage?.({ data: undefined } as MessageEvent);
    fakeSelf.onmessage?.({ data: { id: 1, type: 'other' } } as MessageEvent);
    expect(posted).toEqual([]);

    await fakeSelf.onmessage?.({ data: await makeJob(core) } as MessageEvent);

    const message = lastPost(posted);
    expect(message).toMatchObject({ id: 1, ok: true });
    const raw = message.raw as ArrayBuffer;
    expect([...new Uint8Array(raw)]).toEqual([1, 2, 3]);
    expect(posted.at(-1)?.transfer).toEqual([raw]);
  });

  it('落盘成功只回传轻量 pack 引用，并缓存 decoder 与同命名空间 store', async () => {
    const { posted, fakeSelf, core, opfs } = await loadWorker();
    vi.mocked(core.createZstdDecoder).mockResolvedValue(decoder());
    const store = fakeStore();
    vi.mocked(opfs.openOpfsPackStore).mockResolvedValue(store);

    await fakeSelf.onmessage?.({
      data: await makeJob(core, { opfsNamespace: 'ext-wasm32' }),
    } as MessageEvent);
    expect(lastPost(posted)).toEqual({
      id: 1,
      ok: true,
      pack: packRef('lean-std-00.pack', 3),
    });

    await fakeSelf.onmessage?.({
      data: await makeJob(core, { id: 2, opfsNamespace: 'ext-wasm32' }),
    } as MessageEvent);
    expect(lastPost(posted)).toMatchObject({ id: 2, ok: true, pack: expect.any(Object) });
    expect(opfs.openOpfsPackStore).toHaveBeenCalledTimes(1);
    expect(core.createZstdDecoder).toHaveBeenCalledTimes(1);
    expect(store.write).toHaveBeenCalledTimes(2);
  });

  it('落盘失败回传解压视图与 writeError，store.write 返回空引用时只回传 writeError', async () => {
    const { posted, fakeSelf, core, opfs } = await loadWorker();
    vi.mocked(core.createZstdDecoder).mockResolvedValue(decoder());
    vi.mocked(opfs.openOpfsPackStore).mockResolvedValue(
      fakeStore({
        write: vi.fn(async () => {
          throw new Error('QuotaExceededError');
        }),
      }),
    );

    await fakeSelf.onmessage?.({
      data: await makeJob(core, { opfsNamespace: 'ext-wasm32' }),
    } as MessageEvent);
    const failed = lastPost(posted);
    expect(failed).toMatchObject({ ok: true, writeError: 'QuotaExceededError' });
    expect([...new Uint8Array(failed.raw as ArrayBuffer)]).toEqual([1, 2, 3]);

    vi.mocked(opfs.openOpfsPackStore).mockResolvedValue(
      fakeStore({ write: vi.fn(async () => undefined as unknown as OpfsPackRef) }),
    );
    await fakeSelf.onmessage?.({
      data: await makeJob(core, { id: 3, opfsNamespace: 'ext-wasm32-empty' }),
    } as MessageEvent);
    expect(lastPost(posted)).toEqual({ id: 3, ok: true, writeError: undefined });
  });
});

describe('asset-loader-worker 校验与错误回传', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('解压长度不符时回传 ok:false 与期望/实际字节数', async () => {
    const { posted, fakeSelf, core } = await loadWorker();
    vi.mocked(core.createZstdDecoder).mockResolvedValue(decoder(new Uint8Array([1])));

    await fakeSelf.onmessage?.({
      data: await makeJob(core, { id: 11 }),
    } as MessageEvent);
    expect(lastPost(posted)).toEqual({
      id: 11,
      ok: false,
      error: 'lean-std-00.pack 解压后 1 字节，期望 3',
    });
  });

  it('SHA-256 不一致时拒绝回传解压结果', async () => {
    const { posted, fakeSelf, core } = await loadWorker();
    vi.mocked(core.createZstdDecoder).mockResolvedValue(decoder(new Uint8Array([4, 5, 6])));

    await fakeSelf.onmessage?.({
      data: await makeJob(core, { id: 12 }),
    } as MessageEvent);
    expect(lastPost(posted)).toEqual({
      id: 12,
      ok: false,
      error: 'lean-std-00.pack 解压后 SHA-256 不一致',
    });
  });

  it('非 Error 异常按字符串回传', async () => {
    const { posted, fakeSelf, core } = await loadWorker();
    const throwing = decoder();
    vi.mocked(throwing.decode).mockImplementation(() => {
      throw 'decode boom';
    });
    vi.mocked(core.createZstdDecoder).mockResolvedValue(throwing);

    await fakeSelf.onmessage?.({
      data: await makeJob(core, { id: 21 }),
    } as MessageEvent);
    expect(lastPost(posted)).toEqual({ id: 21, ok: false, error: 'decode boom' });
  });

  it('decoder 初始化失败后清空缓存，下一次任务重新创建并正常解码', async () => {
    const { posted, fakeSelf, core } = await loadWorker();
    vi.mocked(core.createZstdDecoder)
      .mockRejectedValueOnce(new Error('zstd init failed'))
      .mockResolvedValue(decoder());

    await fakeSelf.onmessage?.({
      data: await makeJob(core, { id: 22 }),
    } as MessageEvent);
    expect(lastPost(posted)).toEqual({ id: 22, ok: false, error: 'zstd init failed' });

    await fakeSelf.onmessage?.({
      data: await makeJob(core, { id: 23 }),
    } as MessageEvent);
    expect(lastPost(posted)).toMatchObject({ id: 23, ok: true });
    expect(core.createZstdDecoder).toHaveBeenCalledTimes(2);
  });

  it('store 打开失败后移除缓存，同一命名空间的下一次任务重新尝试并成功落盘', async () => {
    const { posted, fakeSelf, core, opfs } = await loadWorker();
    vi.mocked(core.createZstdDecoder).mockResolvedValue(decoder());
    vi.mocked(opfs.openOpfsPackStore)
      .mockRejectedValueOnce(new Error('opfs open failed'))
      .mockResolvedValue(fakeStore());

    await fakeSelf.onmessage?.({
      data: await makeJob(core, { id: 31, opfsNamespace: 'ext-wasm32' }),
    } as MessageEvent);
    expect(lastPost(posted)).toEqual({ id: 31, ok: false, error: 'opfs open failed' });

    await fakeSelf.onmessage?.({
      data: await makeJob(core, { id: 32, opfsNamespace: 'ext-wasm32' }),
    } as MessageEvent);
    expect(lastPost(posted)).toMatchObject({ id: 32, ok: true });
    expect(opfs.openOpfsPackStore).toHaveBeenCalledTimes(2);
  });
});
