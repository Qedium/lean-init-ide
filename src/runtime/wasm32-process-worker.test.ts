import { afterEach, describe, expect, it, vi } from 'vitest';

const MIB = 1024 * 1024;
const INITIAL_MEMORY_BYTES = 4096 * 65536;

type Posted = { message: Record<string, unknown>; transfer?: Transferable[] };

type FakeScope = {
  postMessage: ReturnType<typeof vi.fn>;
  addEventListener: (type: string, handler: (event: unknown) => void) => void;
  onmessage: ((event: MessageEvent) => void) | null;
};

const encodeIndex = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

const postedValues = (posted: Posted[], key: string): unknown[] =>
  posted.filter((item) => key in item.message).map((item) => item.message[key]);

const failures = (posted: Posted[]): string[] =>
  postedValues(posted, 'failure').map((value) => String(value));

const loadWorker = async (glueSource: string) => {
  vi.resetModules();
  const listeners = new Map<string, (event: unknown) => void>();
  const posted: Posted[] = [];
  const fakeSelf: FakeScope = {
    postMessage: vi.fn((message: Record<string, unknown>, transfer?: Transferable[]) => {
      posted.push(transfer ? { message, transfer } : { message });
    }),
    addEventListener: (type, handler) => {
      listeners.set(type, handler);
    },
    onmessage: null,
  };
  vi.stubGlobal('self', fakeSelf);
  await import('./wasm32-process-worker');
  const glueUrl = `data:text/javascript;charset=utf-8,${encodeURIComponent(glueSource)}`;
  return { posted, listeners, fakeSelf, glueUrl };
};

const startMessage = (
  glueUrl: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> => ({
  type: 'start',
  glueUrl,
  wasmModule: {} as WebAssembly.Module,
  maxMemoryBytes: 1024 * MIB,
  library: {},
  stdin: { buffer: new SharedArrayBuffer(64), capacity: 32 },
  args: ['-j2', '--server'],
  ...overrides,
});

describe('wasm32-process-worker 进程启动与管道', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('启动后挂载 FS、重定向 stdout/stderr、上报内存增长并在 ExitStatus 结算时只退出一次', async () => {
    const glueSource = `
      export default async function createLean(opts) {
        const out = { stream_ops: {} };
        const err = { stream_ops: {} };
        globalThis.__dirs = [];
        globalThis.__writes = [];
        await new Promise((resolve) => { opts.instantiateWasm({}, (instance) => resolve(instance)); });
        opts.print('hello-out');
        opts.printErr('hello-err');
        return {
          FS: {
            mkdirTree: (path) => globalThis.__dirs.push(path),
            writeFile: (path) => globalThis.__writes.push(path),
            chdir: () => {},
            getStream: (fd) => (fd === 1 ? out : err),
          },
          callMain: () => {
            err.stream_ops.write(null, new Uint8Array(0), 0, 0);
            out.stream_ops.write(null, new Uint8Array([65, 66]), 0, 2);
            err.stream_ops.write(null, new TextEncoder().encode('warn'), 0, 4);
            opts.wasmMemory.grow(1);
            out.stream_ops.write(null, new Uint8Array([67]), 0, 1);
            opts.lspProcessExit(0);
            opts.lspProcessExit(0);
            return 0;
          },
        };
      }
    `;
    const instantiate = vi
      .spyOn(WebAssembly, 'instantiate')
      .mockResolvedValue({ exports: {} } as unknown as WebAssembly.Instance);

    const { posted, fakeSelf, glueUrl } = await loadWorker(glueSource);
    const start = startMessage(glueUrl, {
      maxMemoryBytes: 4096 * MIB,
      library: { 'lean-init-32.index.json': encodeIndex({ chunks: [], files: [] }) },
    });
    fakeSelf.onmessage?.({ data: start } as MessageEvent);

    await vi.waitFor(() => expect(postedValues(posted, 'exit')).toEqual([0]));

    expect(instantiate).toHaveBeenCalledTimes(1);
    expect(postedValues(posted, 'stderr')).toEqual(['hello-out\n', 'hello-err\n', 'warn']);
    const stdout = posted.filter((item) => 'stdout' in item.message);
    expect(stdout.map((item) => [...(item.message.stdout as Uint8Array)])).toEqual([
      [65, 66],
      [67],
    ]);
    expect(stdout.every((item) => item.transfer?.length === 1)).toBe(true);
    // 共享内存 grow(1) 后下一次写入立即上报实际字节数（ready 自身的 memoryBytes 不计入增量）。
    const memoryReports = posted
      .filter((item) => item.message.ready !== true && 'memoryBytes' in item.message)
      .map((item) => item.message.memoryBytes);
    expect(memoryReports).toEqual([INITIAL_MEMORY_BYTES + 65536]);

    const ready = posted.find((item) => item.message.ready === true)?.message;
    expect(ready).toMatchObject({
      ready: true,
      memoryBytes: INITIAL_MEMORY_BYTES,
      maxMemoryBytes: 4096 * MIB,
    });
    expect(ready?.wasmMemory).toBeInstanceOf(WebAssembly.Memory);

    // --server 引导进程跳过库挂载，但仍在挂载阶段结束后断开包引用。
    expect((globalThis as Record<string, unknown>).__dirs).toEqual([
      '/lean/bin',
      '/lean/lib/lean',
      '/workspace',
      '/etc',
    ]);
    expect((globalThis as Record<string, unknown>).__writes).toEqual(['/etc/localtime']);
    expect(start.library).toBeNull();
    expect(failures(posted)).toEqual([]);
  });

  it('--worker 通过 mountLibraries 流式挂载 olean，并把 _free 指针交给懒挂载层', async () => {
    const glueSource = `
      export default async function createLean() {
        globalThis.__libWrites = [];
        globalThis.__freed = [];
        return {
          FS: {
            mkdirTree: () => {},
            writeFile: (path, data, options) => globalThis.__libWrites.push({ path, bytes: [...data], options }),
            chdir: () => {},
            getStream: () => ({ stream_ops: {} }),
          },
          _free: (ptr) => globalThis.__freed.push(ptr),
          callMain: () => 0,
        };
      }
    `;
    const index = {
      chunks: [{ path: 'c.zst', offset: 0, uncompressedBytes: 2 }],
      files: [{ path: 'Init/A.olean', offset: 0, bytes: 2 }],
    };
    const { posted, fakeSelf, glueUrl } = await loadWorker(glueSource);
    fakeSelf.onmessage?.({
      data: startMessage(glueUrl, {
        library: { 'lean-init-32.index.json': encodeIndex(index), c: new Uint8Array([1, 2]) },
        args: ['-j4', '--worker', 'file:///workspace/Main.lean'],
      }),
    } as MessageEvent);

    await vi.waitFor(() => expect(postedValues(posted, 'exit')).toEqual([0]));
    const writes = (globalThis as Record<string, unknown>).__libWrites as Array<{
      path: string;
      bytes: number[];
      options?: unknown;
    }>;
    expect(writes.find((item) => item.path === '/etc/localtime')).toBeDefined();
    expect(writes.find((item) => item.path === '/lean/lib/lean/Init/A.olean')).toEqual({
      path: '/lean/lib/lean/Init/A.olean',
      bytes: [1, 2],
      options: { canOwn: true },
    });
    expect(posted.find((item) => item.message.ready === true)?.message.maxMemoryBytes).toBe(
      1024 * MIB,
    );
    expect(failures(posted)).toEqual([]);
  });

  it('OPFS 懒挂载零字节节点按需读取，退出时关闭句柄且吞掉已释放句柄异常', async () => {
    const opfsBytes = new Uint8Array([42, 43, 44]);
    const readerClosed = vi.fn(() => {
      throw new Error('The access handle was already closed');
    });
    vi.stubGlobal('navigator', {
      storage: {
        getDirectory: vi.fn(async () => ({
          getDirectoryHandle: vi.fn(async () => ({
            getDirectoryHandle: vi.fn(async () => ({
              getFileHandle: vi.fn(async () => ({
                createSyncAccessHandle: vi.fn(async () => ({
                  read: (buf: Uint8Array, opts?: { at?: number }) => {
                    const at = opts?.at ?? 0;
                    const n = Math.min(buf.byteLength, Math.max(0, opfsBytes.byteLength - at));
                    if (n > 0) buf.set(opfsBytes.subarray(at, at + n), 0);
                    return n;
                  },
                  close: readerClosed,
                })),
              })),
            })),
          })),
        })),
      },
    });

    const glueSource = `
      export default async function createLean() {
        const nodes = new Map();
        globalThis.__readLazy = () => {
          const node = nodes.get('/lean/lib/lean/Init/Opfs.olean');
          const out = new Uint8Array(3);
          const n = node.stream_ops.read({ node }, out, 0, 3, 0);
          return { n, bytes: [...out] };
        };
        return {
          FS: {
            mkdirTree: () => {},
            writeFile: (path, data) => {
              nodes.set(path, {
                usedBytes: data.byteLength,
                contents: data,
                stream_ops: { read: () => 0, mmap: () => ({ ptr: 0, allocated: true }) },
              });
            },
            lookupPath: (path) => ({ node: nodes.get(path) }),
            chdir: () => {},
            getStream: () => ({ stream_ops: {} }),
          },
          callMain: () => 0,
        };
      }
    `;
    const index = {
      chunks: [{ path: 'c0.zst', offset: 0, uncompressedBytes: 3 }],
      files: [{ path: 'Init/Opfs.olean', offset: 0, bytes: 3 }],
    };
    const { posted, fakeSelf, glueUrl } = await loadWorker(glueSource);
    fakeSelf.onmessage?.({
      data: startMessage(glueUrl, {
        library: { 'lean-init-32.index.json': encodeIndex(index) },
        opfsPacks: {
          c0: { __opfsPack: true, dir: 'wasm32-test', fileName: 'c0.bin', bytes: 3 },
        },
        args: ['-j4', '--worker', 'file:///workspace/Main.lean'],
      }),
    } as MessageEvent);

    await vi.waitFor(() => expect(postedValues(posted, 'exit')).toEqual([0]));
    const readLazy = (globalThis as Record<string, unknown>).__readLazy as () => {
      n: number;
      bytes: number[];
    };
    expect(readLazy()).toEqual({ n: 3, bytes: [42, 43, 44] });
    expect(readerClosed).toHaveBeenCalledTimes(1);
    expect(failures(posted)).toEqual([]);
  });

  it('库挂载失败、callMain 普通异常与 ExitStatus 非法状态都冒泡为 failure', async () => {
    const crashGlue = `
      export default async function createLean() {
        return {
          FS: {
            mkdirTree: () => {},
            writeFile: () => {},
            chdir: () => {},
            getStream: () => ({ stream_ops: {} }),
          },
          callMain: () => { throw new Error('unexpected callMain crash'); },
        };
      }
    `;
    const badStatusGlue = `
      export default async function createLean() {
        return {
          FS: {
            mkdirTree: () => {},
            writeFile: () => {},
            chdir: () => {},
            getStream: () => ({ stream_ops: {} }),
          },
          callMain: () => {
            const exit = new Error('exit status without a number');
            exit.name = 'ExitStatus';
            exit.status = 'oops';
            throw exit;
          },
        };
      }
    `;
    const okGlue = `
      export default async function createLean() {
        return {
          FS: {
            mkdirTree: () => {},
            writeFile: () => {},
            lookupPath: () => ({ node: { stream_ops: { read: () => 0 } } }),
            chdir: () => {},
            getStream: () => ({ stream_ops: {} }),
          },
          callMain: () => 0,
        };
      }
    `;

    const crash = await loadWorker(crashGlue);
    crash.fakeSelf.onmessage?.({ data: startMessage(crash.glueUrl) } as MessageEvent);
    await vi.waitFor(() =>
      expect(
        failures(crash.posted).some((text) => text.includes('unexpected callMain crash')),
      ).toBe(true),
    );

    const badStatus = await loadWorker(badStatusGlue);
    badStatus.fakeSelf.onmessage?.({ data: startMessage(badStatus.glueUrl) } as MessageEvent);
    await vi.waitFor(() =>
      expect(
        failures(badStatus.posted).some((text) => text.includes('exit status without a number')),
      ).toBe(true),
    );

    // 结构与校验失败发生在挂载阶段：已打开的 OPFS 句柄必须由 mountLibraries 关闭后再上报。
    const badLibraryGlue = await loadWorker(okGlue);
    const badIndex = {
      chunks: [{ path: 'c0.zst', offset: 0, uncompressedBytes: 2 }],
      files: [{ path: '../etc/passwd', offset: 0, bytes: 2 }],
    };
    const opfsReader = { read: () => 0, close: vi.fn() };
    vi.stubGlobal('navigator', {
      storage: {
        getDirectory: vi.fn(async () => ({
          getDirectoryHandle: vi.fn(async () => ({
            getDirectoryHandle: vi.fn(async () => ({
              getFileHandle: vi.fn(async () => ({
                createSyncAccessHandle: vi.fn(async () => opfsReader),
              })),
            })),
          })),
        })),
      },
    });
    badLibraryGlue.fakeSelf.onmessage?.({
      data: startMessage(badLibraryGlue.glueUrl, {
        library: { 'lean-init-32.index.json': encodeIndex(badIndex) },
        opfsPacks: {
          c0: { __opfsPack: true, dir: 'wasm32-test', fileName: 'c0.bin', bytes: 2 },
        },
        args: ['-j4', '--worker', 'file:///workspace/Main.lean'],
      }),
    } as MessageEvent);
    await vi.waitFor(() =>
      expect(failures(badLibraryGlue.posted).some((text) => text.includes('非法'))).toBe(true),
    );
    expect(opfsReader.close).toHaveBeenCalledTimes(1);
  });

  it('callMain 返回非零码与 ExitStatus 数字状态都以 exit 结算而不误报 failure', async () => {
    const returnGlue = `
      export default async function createLean() {
        return {
          FS: {
            mkdirTree: () => {},
            writeFile: () => {},
            chdir: () => {},
            getStream: () => ({ stream_ops: {} }),
          },
          callMain: () => 7,
        };
      }
    `;
    const exitGlue = `
      export default async function createLean() {
        return {
          FS: {
            mkdirTree: () => {},
            writeFile: () => {},
            chdir: () => {},
            getStream: () => ({ stream_ops: {} }),
          },
          callMain: () => {
            const exit = new Error('exit');
            exit.name = 'ExitStatus';
            exit.status = 2;
            throw exit;
          },
        };
      }
    `;

    const returned = await loadWorker(returnGlue);
    returned.fakeSelf.onmessage?.({ data: startMessage(returned.glueUrl) } as MessageEvent);
    await vi.waitFor(() => expect(postedValues(returned.posted, 'exit')).toEqual([7]));

    const exited = await loadWorker(exitGlue);
    exited.fakeSelf.onmessage?.({ data: startMessage(exited.glueUrl) } as MessageEvent);
    await vi.waitFor(() => expect(postedValues(exited.posted, 'exit')).toEqual([2]));

    expect(failures(returned.posted)).toEqual([]);
    expect(failures(exited.posted)).toEqual([]);
  });

  it('instantiateWasm 拒绝、locateFile 抛错与全局 error/unhandledrejection 都转成 failure 且只上报一次', async () => {
    vi.spyOn(WebAssembly, 'instantiate').mockRejectedValue(new Error('wasm instantiate boom'));
    const glueSource = `
      export default async function createLean(opts) {
        opts.instantiateWasm({}, () => {});
        let locateError = '';
        try { opts.locateFile('unverified.data'); } catch (error) { locateError = error.message; }
        opts.printErr(locateError);
        return {
          FS: {
            mkdirTree: () => {},
            writeFile: () => {},
            chdir: () => {},
            getStream: () => ({ stream_ops: {} }),
          },
          callMain: () => 0,
        };
      }
    `;
    const { posted, fakeSelf, glueUrl } = await loadWorker(glueSource);
    fakeSelf.onmessage?.({ data: startMessage(glueUrl) } as MessageEvent);
    await vi.waitFor(() =>
      expect(failures(posted).some((text) => text.includes('wasm instantiate boom'))).toBe(true),
    );

    expect(postedValues(posted, 'stderr')).toContain(
      'Unexpected unverified Lean file: unverified.data\n',
    );
    expect(postedValues(posted, 'exit')).toEqual([0]);
    expect(failures(posted)).toHaveLength(1);

    const fallback = await loadWorker(glueSource);
    const errorPrevent = vi.fn();
    fallback.listeners.get('error')?.({
      preventDefault: errorPrevent,
      error: new Error('worker crash'),
      message: 'worker crash',
    });
    expect(errorPrevent).toHaveBeenCalled();
    fallback.listeners.get('error')?.({ preventDefault: vi.fn(), message: 'plain worker failure' });
    const rejectionPrevent = vi.fn();
    fallback.listeners.get('unhandledrejection')?.({
      preventDefault: rejectionPrevent,
      reason: 'unhandled boom',
    });
    expect(rejectionPrevent).toHaveBeenCalled();
    fallback.listeners.get('messageerror')?.({});
    expect(failures(fallback.posted)).toEqual([expect.stringContaining('worker crash')]);

    const messageFailure = await loadWorker(glueSource);
    messageFailure.listeners.get('messageerror')?.({});
    expect(failures(messageFailure.posted)).toEqual([
      'Lean wasm32 worker message deserialization failed.',
    ]);

    const plainFailure = await loadWorker(glueSource);
    plainFailure.listeners.get('error')?.({ preventDefault: vi.fn(), message: '' });
    expect(failures(plainFailure.posted)).toEqual(['Lean wasm32 worker failed.']);

    const rejected = await loadWorker(glueSource);
    rejected.listeners.get('unhandledrejection')?.({ preventDefault: vi.fn() });
    expect(failures(rejected.posted)).toEqual(['Lean wasm32 worker unhandled rejection.']);
  });
});

describe('wasm32-process-worker pthread 代理', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  type ProxyThread = {
    readonly id: number;
    onmessage: ((event: { data: unknown }) => void) | null;
    onerror: ((event: { message: string }) => void) | null;
    postMessage: (data: unknown) => void;
    terminate: () => void;
  };

  it('代理 Worker 的创建/消息/终止，并把 threadEvent 分发给对应 pthread', async () => {
    const { posted, fakeSelf } = await loadWorker('export default async () => ({});');
    const VirtualWorker = (
      globalThis as unknown as {
        Worker: new (url: string) => ProxyThread;
      }
    ).Worker;

    const first = new VirtualWorker('blob:lean-pthread');
    expect(postedValues(posted, 'thread')).toEqual([
      { type: 'create', id: first.id, url: 'blob:lean-pthread' },
    ]);

    const messages: unknown[] = [];
    const errors: string[] = [];
    first.onmessage = (event) => messages.push(event.data);
    first.onerror = (event) => errors.push(event.message);

    first.postMessage({ cmd: 2, payload: 'shared' });
    expect(postedValues(posted, 'thread').at(-1)).toEqual({
      type: 'post',
      id: first.id,
      data: { cmd: 2, payload: 'shared' },
    });

    fakeSelf.onmessage?.({
      data: { threadEvent: { id: first.id, data: { cmd: 3 } } },
    } as MessageEvent);
    expect(messages).toEqual([{ cmd: 3 }]);

    fakeSelf.onmessage?.({
      data: { threadEvent: { id: first.id, error: 'pthread boom' } },
    } as MessageEvent);
    expect(errors).toEqual(['pthread boom']);

    // 已销毁/未知 id 的迟到消息必须静默丢弃，不能让 Worker 抛错。
    fakeSelf.onmessage?.({
      data: { threadEvent: { id: 9999, data: { cmd: 4 } } },
    } as MessageEvent);
    expect(messages).toHaveLength(1);

    const second = new VirtualWorker('blob:lean-pthread');
    expect(second.id).toBeGreaterThan(first.id);
    second.onmessage = (event) => messages.push(event.data);
    second.terminate();
    expect(postedValues(posted, 'thread').at(-1)).toEqual({
      type: 'terminate',
      id: second.id,
    });

    fakeSelf.onmessage?.({
      data: { threadEvent: { id: second.id, data: { cmd: 5 } } },
    } as MessageEvent);
    expect(messages).toHaveLength(1);
  });

  it('在 callMain 前设置受限于核心数与 pthreadPoolSize 的 ENV.LEAN_NUM_THREADS', async () => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 32 });
    const glueSource = `
      export default async function createLean(opts) {
        await new Promise((resolve) => { opts.instantiateWasm({}, (instance) => resolve(instance)); });
        const env = {};
        return {
          ENV: env,
          FS: {
            mkdirTree: () => {},
            writeFile: () => {},
            chdir: () => {},
            getStream: () => ({ stream_ops: {} }),
          },
          callMain: () => {
            globalThis.__wasm32ObservedThreads = env.LEAN_NUM_THREADS;
            return 0;
          },
        };
      }
    `;
    vi.spyOn(WebAssembly, 'instantiate').mockResolvedValue({
      exports: {},
    } as unknown as WebAssembly.Instance);

    const { posted, fakeSelf, glueUrl } = await loadWorker(glueSource);
    fakeSelf.onmessage?.({
      data: startMessage(glueUrl, { pthreadPoolSize: 16 }),
    } as MessageEvent);

    await vi.waitFor(() => expect(postedValues(posted, 'exit')).toEqual([0]));
    expect((globalThis as Record<string, unknown>).__wasm32ObservedThreads).toBe('4');

    const { posted: clampedPosted, fakeSelf: clampedSelf } = await loadWorker(glueSource);
    clampedSelf.onmessage?.({
      data: startMessage(glueUrl, { pthreadPoolSize: 2 }),
    } as MessageEvent);

    await vi.waitFor(() => expect(postedValues(clampedPosted, 'exit')).toEqual([0]));
    expect((globalThis as Record<string, unknown>).__wasm32ObservedThreads).toBe('2');
  });

  it('保留预置的 ENV.LEAN_NUM_THREADS', async () => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 16 });
    const glueSource = `
      export default async function createLean(opts) {
        await new Promise((resolve) => { opts.instantiateWasm({}, (instance) => resolve(instance)); });
        const env = { LEAN_NUM_THREADS: '1' };
        return {
          ENV: env,
          FS: {
            mkdirTree: () => {},
            writeFile: () => {},
            chdir: () => {},
            getStream: () => ({ stream_ops: {} }),
          },
          callMain: () => {
            globalThis.__wasm32PresetThreads = env.LEAN_NUM_THREADS;
            return 0;
          },
        };
      }
    `;
    vi.spyOn(WebAssembly, 'instantiate').mockResolvedValue({
      exports: {},
    } as unknown as WebAssembly.Instance);

    const { posted, fakeSelf, glueUrl } = await loadWorker(glueSource);
    fakeSelf.onmessage?.({ data: startMessage(glueUrl) } as MessageEvent);

    await vi.waitFor(() => expect(postedValues(posted, 'exit')).toEqual([0]));
    expect((globalThis as Record<string, unknown>).__wasm32PresetThreads).toBe('1');
  });
});
