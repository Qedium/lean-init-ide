import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoadedWasm32Runtime } from './lean-wasm32-runtime';
import type { LspMessage } from './lean-wasm64-supervisor';
import { encodeFrame } from './lean-wasm64-frames';
import { WASM32_SERVER_MAX_MEMORY_BYTES } from './wasm32-memory';
import type { Wasm32ProcessHooks } from './wasm32-process';

const MINIMAL_UPSTREAM_GLUE = [
  'var pthreadPoolSize=4;',
  'function boot(){worker.postMessage({cmd:1,urlOrBlob:1});}',
  'function handleMessage(e){var msgData=e.data;var cmd=msgData.cmd;if(cmd==1){initPthread();}}',
  'var proxiedFunctionTable=[fn0,fn1];',
  'function __emscripten_thread_cleanup(thread){thread>>>=0;if(!ENVIRONMENT_IS_PTHREAD)cleanupThread(thread);else postMessage({cmd:6,thread})}',
  'function _proc_exit(code){exitJS(code);}',
  'var PThread={getNewWorker(){if(PThread.unusedWorkers.length==0){allocate();}}};',
  'function _fd_read(fd,iov,iovcnt,pnum){return 8;}',
].join('\n');

class FakeProcessWorker {
  static instances: FakeProcessWorker[] = [];
  readonly posted: unknown[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  terminated = false;

  constructor() {
    FakeProcessWorker.instances.push(this);
  }

  postMessage(message: unknown): void {
    this.posted.push(message);
  }

  terminate(): void {
    this.terminated = true;
  }

  emit(data: unknown): void {
    this.onmessage?.({ data } as MessageEvent);
  }
}

class FakePthreadWorker {
  static instances: FakePthreadWorker[] = [];
  readonly posted: unknown[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  terminated = false;

  readonly url: string;
  readonly opts: WorkerOptions | undefined;

  constructor(url: string, opts?: WorkerOptions) {
    this.url = url;
    this.opts = opts;
    FakePthreadWorker.instances.push(this);
  }

  postMessage(message: unknown): void {
    this.posted.push(message);
  }

  terminate(): void {
    this.terminated = true;
  }
}

vi.mock('./wasm32-process-worker.ts?worker', () => ({
  default: FakeProcessWorker,
}));

const { createWasm32ProcessFactory } = await import('./wasm32-process');

describe('createWasm32ProcessFactory', () => {
  const originalWorker = globalThis.Worker;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    FakeProcessWorker.instances = [];
    FakePthreadWorker.instances = [];
    (globalThis as unknown as { Worker: unknown }).Worker = FakePthreadWorker;
    URL.createObjectURL = vi.fn(() => 'blob:wasm32-glue-test');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    (globalThis as unknown as { Worker: unknown }).Worker = originalWorker;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  const makeRuntime = (): LoadedWasm32Runtime => ({
    glueText: MINIMAL_UPSTREAM_GLUE,
    wasmModule: {} as WebAssembly.Module,
    library: { 'lean-init.index.json': new Uint8Array([1, 2, 3]) },
    opfsPacks: {
      'lean-init-00.pack': { __opfsPack: true, dir: 'wasm32-z1', fileName: 'p.bin', bytes: 8 },
    },
    dispose: vi.fn(),
  });

  const createHarness = (
    options: { args?: string[]; hooks?: Partial<Wasm32ProcessHooks> } = {},
  ) => {
    const messages: LspMessage[] = [];
    const exits: number[] = [];
    const failures: string[] = [];
    const memoryEvents: number[] = [];
    const granted: number[] = [];
    const factory = createWasm32ProcessFactory(makeRuntime(), {
      startupTimeoutMs: 5000,
      onMemoryBytes: (bytes) => memoryEvents.push(bytes),
      onMaxMemoryBytes: (bytes) => granted.push(bytes),
      ...options.hooks,
    });
    const proc = factory(options.args ?? ['--worker', 'file:///workspace/Main.lean'], {
      onMessage: (message) => messages.push(message),
      onExit: (code) => exits.push(code),
      onFailure: (failure) => failures.push(failure),
    });
    // 失败路径会 reject ready；提前挂接避免测试进程收到 unhandledRejection。
    void proc.ready.catch(() => undefined);
    return {
      proc,
      messages,
      exits,
      failures,
      memoryEvents,
      granted,
      host: FakeProcessWorker.instances.at(-1)!,
    };
  };

  it('代理 pthread 创建/消息/终止，支持零延迟内存采样、LSP 帧转发与完整 dispose', async () => {
    const memoryEvents: number[] = [];
    const factory = createWasm32ProcessFactory(makeRuntime(), {
      startupTimeoutMs: 5000,
      onMemoryBytes: (bytes) => memoryEvents.push(bytes),
    });

    const messages: LspMessage[] = [];
    const exits: number[] = [];
    const failures: string[] = [];
    const proc = factory(['-j4', '--worker', 'file:///workspace/Main.lean'], {
      onMessage: (m) => messages.push(m),
      onExit: (c) => exits.push(c),
      onFailure: (f) => failures.push(f),
    });

    const host = FakeProcessWorker.instances[0]!;
    // 1. 代理创建 pthread 并透传双向消息
    host.emit({ thread: { type: 'create', id: 1, url: 'blob:wasm32-glue-test' } });
    expect(FakePthreadWorker.instances).toHaveLength(1);
    const pthread = FakePthreadWorker.instances[0]!;
    expect(pthread.opts?.type).toBe('module');
    expect(pthread.opts?.name).toBe('em-pthread');

    host.emit({ thread: { type: 'post', id: 1, data: { cmd: 1 } } });
    expect(pthread.posted).toEqual([{ cmd: 1 }]);

    pthread.onmessage?.({ data: { cmd: 'pong' } } as MessageEvent);
    expect(host.posted.at(-1)).toEqual({ threadEvent: { id: 1, data: { cmd: 'pong' } } });

    // 2. ready 回传 wasmMemory 后可直接采样字节数，不再阻塞发消息
    const fakeMem = { buffer: new ArrayBuffer(512 * 1024) } as unknown as WebAssembly.Memory;
    host.emit({ ready: true, memoryBytes: 512 * 1024, wasmMemory: fakeMem });
    await proc.ready;
    expect(memoryEvents).toEqual([512 * 1024]);
    expect(await proc.sampleMemoryBytes?.()).toBe(512 * 1024);

    // 3. stdout LSP 帧解码 + exit 码（含 0 / 2）原样转发
    host.emit({ stdout: encodeFrame({ jsonrpc: '2.0', id: 1, result: { ok: true } }) });
    expect(messages).toEqual([{ jsonrpc: '2.0', id: 1, result: { ok: true } }]);

    host.emit({ exit: 2 });
    expect(exits).toEqual([2]);
    expect(failures).toEqual([]);

    // 4. dispose 终止宿主与所有物理 pthread，并释放 Blob URL
    proc.dispose();
    expect(host.terminated).toBe(true);
    expect(pthread.terminated).toBe(true);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:wasm32-glue-test');
    expect(await proc.sampleMemoryBytes?.()).toBeNull();
  });

  it('--server 引导进程限制在 512 MiB 且不上报 worker 降级；--worker 透传 4 GiB 与获批上限', async () => {
    const granted: number[] = [];
    const fourGib = 4096 * 1024 * 1024;
    const factory = createWasm32ProcessFactory(makeRuntime(), {
      startupTimeoutMs: 5000,
      maxMemoryBytes: fourGib,
      onMaxMemoryBytes: (bytes) => granted.push(bytes),
    });

    const serverProc = factory(['--server'], {
      onMessage: () => {},
      onExit: () => {},
      onFailure: () => {},
    });
    const serverHost = FakeProcessWorker.instances[0]!;
    expect((serverHost.posted[0] as { maxMemoryBytes: number }).maxMemoryBytes).toBe(
      WASM32_SERVER_MAX_MEMORY_BYTES,
    );
    expect(serverHost.posted[0]).toMatchObject({ library: {} });
    expect('opfsPacks' in (serverHost.posted[0] as Record<string, unknown>)).toBe(false);
    serverHost.emit({ ready: true, maxMemoryBytes: WASM32_SERVER_MAX_MEMORY_BYTES });
    await serverProc.ready;
    expect(granted).toEqual([]);
    serverProc.dispose();

    const workerProc = factory(['-j4', '--worker', 'file:///workspace/Main.lean'], {
      onMessage: () => {},
      onExit: () => {},
      onFailure: () => {},
    });
    const workerHost = FakeProcessWorker.instances[1]!;
    expect((workerHost.posted[0] as { maxMemoryBytes: number }).maxMemoryBytes).toBe(fourGib);
    workerHost.emit({ ready: true, maxMemoryBytes: 2048 * 1024 * 1024 });
    await workerProc.ready;
    expect(granted).toEqual([2048 * 1024 * 1024]);
    workerProc.dispose();
  });

  it('未提供可选内存钩子时 ready 仍解析，内存采样在 ready 前返回 null', async () => {
    const factory = createWasm32ProcessFactory(makeRuntime(), { startupTimeoutMs: 1000 });
    const proc = factory(['--worker'], {
      onMessage: () => {},
      onExit: () => {},
      onFailure: () => {},
    });
    const host = FakeProcessWorker.instances.at(-1)!;
    expect(await proc.sampleMemoryBytes?.()).toBeNull();
    host.emit({ ready: true, maxMemoryBytes: 1024 });
    await proc.ready;
    expect(await proc.sampleMemoryBytes?.()).toBeNull();
    proc.dispose();
    proc.dispose();
  });

  it('dispose 立即拒绝未就绪的 ready，并清理宿主 Worker', async () => {
    const { proc, host } = createHarness();
    proc.dispose();
    await expect(proc.ready).rejects.toThrow(/disposed/);
    expect(host.terminated).toBe(true);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:wasm32-glue-test');
  });

  it('启动超时后拒绝 ready、上报失败并清理宿主 Worker', async () => {
    const { proc, failures, host } = createHarness({ hooks: { startupTimeoutMs: 5 } });
    await expect(proc.ready).rejects.toThrow(/startup timed out/);
    expect(failures).toEqual(['Lean wasm32 process startup timed out.']);
    expect(host.terminated).toBe(true);
    // 超时清理后迟到的 ready 消息被忽略。
    host.emit({ ready: true });
    expect(await proc.sampleMemoryBytes?.()).toBeNull();
  });

  it('拒绝错误 URL、重复 id 与超出 pthread 池上限的分配请求', () => {
    const wrongUrl = createHarness();
    wrongUrl.host.emit({ thread: { type: 'create', id: 1, url: 'blob:other-glue' } });
    expect(wrongUrl.failures).toEqual(['Unexpected Lean pthread allocation.']);

    const duplicate = createHarness();
    duplicate.host.emit({ thread: { type: 'create', id: 1, url: 'blob:wasm32-glue-test' } });
    duplicate.host.emit({ thread: { type: 'create', id: 1, url: 'blob:wasm32-glue-test' } });
    expect(duplicate.failures).toEqual(['Unexpected Lean pthread allocation.']);

    const overflow = createHarness({
      hooks: { startupTimeoutMs: 60_000, hardwareConcurrency: 16, isIOS: false },
    });
    for (let id = 1; id <= 16; id += 1) {
      overflow.host.emit({ thread: { type: 'create', id, url: 'blob:wasm32-glue-test' } });
    }
    expect(overflow.failures).toEqual([]);
    overflow.host.emit({ thread: { type: 'create', id: 17, url: 'blob:wasm32-glue-test' } });
    expect(overflow.failures).toEqual(['Unexpected Lean pthread allocation.']);
    expect(FakePthreadWorker.instances.every((worker) => worker.terminated)).toBe(true);

    const iosWorkerPool = createHarness({
      hooks: { startupTimeoutMs: 60_000, hardwareConcurrency: 10, isIOS: true },
    });
    for (let id = 1; id <= 16; id += 1) {
      iosWorkerPool.host.emit({ thread: { type: 'create', id, url: 'blob:wasm32-glue-test' } });
    }
    expect(iosWorkerPool.failures).toEqual([]);
    iosWorkerPool.host.emit({ thread: { type: 'create', id: 17, url: 'blob:wasm32-glue-test' } });
    expect(iosWorkerPool.failures).toEqual(['Unexpected Lean pthread allocation.']);
  });

  it('代理 pthread 消息与终止，崩溃时展开堆栈并清理，dispose 后停止转发', () => {
    const first = createHarness();
    first.host.emit({ thread: { type: 'create', id: 7, url: 'blob:wasm32-glue-test' } });
    const pthread = FakePthreadWorker.instances[0]!;

    first.host.emit({ thread: { type: 'post', id: 99, data: { cmd: 1 } } });
    expect(pthread.posted).toEqual([]);
    first.host.emit({ thread: { type: 'post', id: 7, data: { cmd: 2 } } });
    expect(pthread.posted).toEqual([{ cmd: 2 }]);

    pthread.onmessage?.({ data: { cmd: 3 } } as MessageEvent);
    expect(first.host.posted.at(-1)).toEqual({ threadEvent: { id: 7, data: { cmd: 3 } } });

    first.host.emit({ thread: { type: 'terminate', id: 8 } });
    expect(pthread.terminated).toBe(false);
    first.host.emit({ thread: { type: 'terminate', id: 7 } });
    expect(pthread.terminated).toBe(true);

    first.proc.dispose();
    const postedBefore = first.host.posted.length;
    pthread.onmessage?.({ data: { late: true } } as MessageEvent);
    expect(first.host.posted).toHaveLength(postedBefore);

    const second = createHarness();
    second.host.emit({ thread: { type: 'create', id: 1, url: 'blob:wasm32-glue-test' } });
    const crashing = FakePthreadWorker.instances.at(-1)!;
    const preventDefault = vi.fn();
    crashing.onerror?.({
      error: new Error('pthread boom'),
      message: '',
      preventDefault,
    } as unknown as ErrorEvent);
    expect(preventDefault).toHaveBeenCalled();
    expect(second.failures[0]).toMatch(/pthread boom/);
    expect(second.host.terminated).toBe(true);
  });

  it('转发 stderr、分片 stdout、内存采样、退出码与 failure，空 stderr 不刷日志', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { proc, host, messages, exits, failures, memoryEvents } = createHarness();

    host.emit({});
    host.emit({ stderr: '' });
    expect(warn).not.toHaveBeenCalled();
    host.emit({ stderr: 'disk warning' });
    expect(warn).toHaveBeenCalledWith('Lean 4:', 'disk warning');

    const frame = encodeFrame({ jsonrpc: '2.0', id: 9, result: { ok: true } });
    host.emit({ stdout: frame.subarray(0, 5) });
    expect(messages).toEqual([]);
    host.emit({ stdout: frame.subarray(5) });
    expect(messages).toEqual([{ jsonrpc: '2.0', id: 9, result: { ok: true } }]);

    host.emit({ memoryBytes: 2048 });
    expect(memoryEvents).toEqual([2048]);
    host.emit({ exit: 0 });
    expect(exits).toEqual([0]);

    const ready = proc.ready;
    host.emit({ failure: 'boot failure' });
    await expect(ready).rejects.toThrow('boot failure');
    expect(failures).toEqual(['boot failure']);
    expect(host.terminated).toBe(true);

    warn.mockRestore();
  });

  it('send 覆盖 didChange 合并键分支，dispose 后静默，超大帧失败并清理', () => {
    const first = createHarness();
    first.proc.send({ jsonrpc: '2.0', method: 'textDocument/didOpen', params: {} });
    first.proc.send({
      jsonrpc: '2.0',
      method: 'textDocument/didChange',
      params: { textDocument: { uri: 'file:///A.lean' }, contentChanges: [{ text: 'x' }] },
    });
    first.proc.send({
      jsonrpc: '2.0',
      method: 'textDocument/didChange',
      params: {
        textDocument: { uri: 'file:///A.lean' },
        contentChanges: [{ text: 'y', range: { start: 1, end: 2 } as never }],
      },
    });
    first.proc.send({
      jsonrpc: '2.0',
      method: 'textDocument/didChange',
      params: { textDocument: {}, contentChanges: [{ text: 'z' }] },
    });
    first.proc.send({
      jsonrpc: '2.0',
      method: 'textDocument/didChange',
      params: { textDocument: { uri: 'file:///A.lean' }, contentChanges: 'nope' as never },
    });
    first.proc.send({
      jsonrpc: '2.0',
      method: 'textDocument/didChange',
      params: { textDocument: { uri: 'file:///A.lean' }, contentChanges: [] },
    });
    expect(first.failures).toEqual([]);

    first.proc.dispose();
    expect(() => first.proc.send({ jsonrpc: '2.0', method: 'after-dispose' })).not.toThrow();
    expect(first.failures).toEqual([]);

    const second = createHarness();
    second.proc.send({
      jsonrpc: '2.0',
      method: 'textDocument/didChange',
      params: {
        textDocument: { uri: 'file:///B.lean' },
        contentChanges: [{ text: 'a'.repeat(9 * 1024 * 1024) }],
      },
    });
    expect(second.failures).toHaveLength(1);
    expect(second.failures[0]).toMatch(/超过缓冲区/);
    expect(second.host.terminated).toBe(true);
  });

  it('宿主 Worker onerror 展开错误并阻止默认处理，dispose 后静默忽略', () => {
    const first = createHarness();
    const firstPrevent = vi.fn();
    first.host.onerror?.({
      error: undefined,
      message: '',
      preventDefault: firstPrevent,
    } as unknown as ErrorEvent);
    expect(firstPrevent).toHaveBeenCalled();
    expect(first.failures).toEqual(['Lean wasm32 process worker failed.']);
    expect(first.host.terminated).toBe(true);

    const second = createHarness();
    const crash = new RangeError('Maximum call stack size exceeded');
    second.host.onerror?.({
      error: crash,
      message: '',
      preventDefault: vi.fn(),
    } as unknown as ErrorEvent);
    expect(second.failures[0]).toMatch(/Maximum call stack size exceeded/);
    const count = second.failures.length;
    second.host.onerror?.({ error: crash, message: '', preventDefault: vi.fn() } as never);
    expect(second.failures).toHaveLength(count);

    const deserialization = createHarness();
    deserialization.host.onmessageerror?.({} as MessageEvent);
    expect(deserialization.failures).toEqual([
      'Lean wasm32 process worker message deserialization failed.',
    ]);
    expect(deserialization.host.terminated).toBe(true);
  });
});
