import { afterEach, describe, expect, it, vi } from 'vitest';
import { RING_CONTROL_BYTES, encodeFrame } from './lean-wasm64-frames';
import type { LspMessage } from './lean-wasm64-supervisor';
import type { OpfsPackRef } from './opfs-pack-store';
import {
  PROCESS_STDIN_RING_BYTES,
  createRingBackedLeanProcess,
  fullTextDidChangeKey,
  type CommonProcessEvent,
  type RingBackedProcessConfig,
} from './wasm-process-shared';

class FakeWorker {
  readonly posted: unknown[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  terminated = 0;

  postMessage(message: unknown): void {
    this.posted.push(message);
  }

  terminate(): void {
    this.terminated += 1;
  }

  emit(data: unknown): void {
    this.onmessage?.({ data } as MessageEvent);
  }
}

type TestEvent = CommonProcessEvent & { custom?: boolean };

const createHarness = (overrides: Partial<RingBackedProcessConfig<TestEvent>> = {}) => {
  const worker = new FakeWorker();
  const messages: LspMessage[] = [];
  const exits: number[] = [];
  const failures: string[] = [];
  const memoryBytes: number[] = [];
  const onDispose = vi.fn();
  const onAfterTerminate = vi.fn();
  const proc = createRingBackedLeanProcess<TestEvent>({
    label: 'wasm32',
    stderrLabel: 'Lean 4 (wasm32):',
    worker: worker as unknown as Worker,
    glueUrl: 'blob:glue',
    wasmModule: {} as WebAssembly.Module,
    library: { 'lean-init.index.json': new Uint8Array([1, 2, 3]) },
    args: ['--worker'],
    isServerBootstrap: false,
    callbacks: {
      onMessage: (message) => messages.push(message),
      onExit: (code) => exits.push(code),
      onFailure: (failure) => failures.push(failure),
    },
    startupTimeoutMs: 60_000,
    sampleMemoryBytes: async () => 123,
    onMemoryBytes: (bytes) => memoryBytes.push(bytes),
    onDispose,
    onAfterTerminate,
    ...overrides,
  });
  void proc.ready.catch(() => undefined);
  return { proc, worker, messages, exits, failures, memoryBytes, onDispose, onAfterTerminate };
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('PROCESS_STDIN_RING_BYTES', () => {
  it('为 8 MiB 文档上限预留额外帧头空间', () => {
    expect(PROCESS_STDIN_RING_BYTES).toBe(8 * 1024 * 1024 + 8192);
  });
});

describe('fullTextDidChangeKey', () => {
  it('仅为非空且无 range 的全量 didChange 生成小写 URI 键', () => {
    const message: LspMessage = {
      jsonrpc: '2.0',
      method: 'textDocument/didChange',
      params: {
        textDocument: { uri: 'File:///Workspace/Main.Lean' },
        contentChanges: [{ text: 'theorem t : True := trivial' }],
      },
    };
    expect(fullTextDidChangeKey(message)).toBe('didChange:file:///workspace/main.lean');
  });

  it('忽略其他方法、缺失 URI、空变更与增量 range 变更', () => {
    expect(
      fullTextDidChangeKey({
        method: 'textDocument/didOpen',
        params: { textDocument: { uri: 'file:///a.lean' }, contentChanges: [{ text: 'x' }] },
      }),
    ).toBeUndefined();
    expect(fullTextDidChangeKey({})).toBeUndefined();
    expect(
      fullTextDidChangeKey({
        method: 'textDocument/didChange',
        params: { contentChanges: [{ text: 'x' }] },
      }),
    ).toBeUndefined();
    expect(
      fullTextDidChangeKey({
        method: 'textDocument/didChange',
        params: { textDocument: { uri: 'file:///a.lean' }, contentChanges: [] },
      }),
    ).toBeUndefined();
    expect(
      fullTextDidChangeKey({
        method: 'textDocument/didChange',
        params: {
          textDocument: { uri: 'file:///a.lean' },
          contentChanges: [
            {
              text: 'x',
              range: {
                start: { line: 0, character: 0 },
                end: { line: 0, character: 1 },
              },
            },
          ],
        },
      }),
    ).toBeUndefined();
    expect(
      fullTextDidChangeKey({
        method: 'textDocument/didChange',
        params: { textDocument: { uri: 'file:///a.lean' }, contentChanges: [{ text: '' }] },
      }),
    ).toBe('didChange:file:///a.lean');
  });
});

describe('createRingBackedLeanProcess', () => {
  it('向 Worker 派发 start 消息并携带环形 stdin 配置', async () => {
    const opfsPacks: Record<string, OpfsPackRef> = {
      'lean-init-00.pack': { __opfsPack: true, dir: 'wasm64-z1', fileName: 'p.bin', bytes: 8 },
    };
    const { proc, worker } = createHarness({
      opfsPacks,
      extraStartFields: { protocol: 2 },
    });
    expect(worker.posted).toHaveLength(1);
    const start = worker.posted[0] as {
      type: string;
      glueUrl: string;
      library: Record<string, Uint8Array>;
      opfsPacks?: Record<string, OpfsPackRef>;
      stdin: { buffer: SharedArrayBuffer; capacity: number };
      args: string[];
      protocol?: number;
    };
    expect(start.type).toBe('start');
    expect(start.glueUrl).toBe('blob:glue');
    expect(start.protocol).toBe(2);
    expect(start.library).toHaveProperty('lean-init.index.json');
    expect(start.opfsPacks).toEqual(opfsPacks);
    expect(start.stdin.buffer).toBeInstanceOf(SharedArrayBuffer);
    expect(start.stdin.capacity).toBe(PROCESS_STDIN_RING_BYTES);
    expect(start.args).toEqual(['--worker']);
    expect(await proc.sampleMemoryBytes?.()).toBe(123);
    proc.dispose();
  });

  it('bootstrap 进程隐藏库与 opfsPacks 且无 extension 时不发送 opfsPacks', () => {
    const { proc, worker } = createHarness({ isServerBootstrap: true });
    const start = worker.posted[0] as {
      library: Record<string, Uint8Array>;
      opfsPacks?: unknown;
    };
    expect(start.library).toEqual({});
    expect(start.opfsPacks).toBeUndefined();
    proc.dispose();
  });

  it('onWorkerMessage 返回 true 时跳过通用消息处理', () => {
    const { proc, worker, messages, exits, failures, memoryBytes } = createHarness({
      onWorkerMessage: (data) => data.custom === true,
    });
    const custom = { custom: true, stdout: encodeFrame({ id: 1 }), exit: 1, failure: 'ignored' };
    worker.emit(custom);
    expect(messages).toEqual([]);
    expect(exits).toEqual([]);
    expect(failures).toEqual([]);
    expect(memoryBytes).toEqual([]);
    proc.dispose();
  });

  it('解码 stdout 帧、采样内存、上报退出码并记录 stderr', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { proc, worker, messages, exits, memoryBytes } = createHarness();
    const frame = encodeFrame({ jsonrpc: '2.0', id: 7, result: {} });
    worker.emit({ memoryBytes: 4096, stdout: frame.subarray(0, 5) });
    worker.emit({ stdout: frame.subarray(5), stderr: 'warn <x>' });
    worker.emit({ exit: 3 });
    expect(memoryBytes).toEqual([4096]);
    expect(messages).toEqual([{ jsonrpc: '2.0', id: 7, result: {} }]);
    expect(warn).toHaveBeenCalledWith('Lean 4 (wasm32):', 'warn <x>');
    expect(exits).toEqual([3]);
    proc.dispose();
  });

  it('stderr 截断到 4096 字符且忽略空字符串', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { proc, worker } = createHarness();
    worker.emit({ stderr: 'x'.repeat(5000) });
    worker.emit({ stderr: '' });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[1]).toHaveLength(4096);
    proc.dispose();
  });

  it('ignoreZeroExit 时忽略退出码 0 但仍上报非零退出码', () => {
    const { proc, worker, exits } = createHarness({ ignoreZeroExit: true });
    worker.emit({ exit: 0 });
    worker.emit({ exit: 2 });
    expect(exits).toEqual([2]);
    proc.dispose();
  });

  it('ready 可通过 onWorkerMessage 上下文解析，dispose 后拒绝并只执行一次清理', async () => {
    const { proc, worker, onDispose, onAfterTerminate } = createHarness({
      onWorkerMessage: (data, context) => {
        if (data.ready) context.resolveReady();
        return false;
      },
    });
    worker.emit({ ready: true });
    await expect(proc.ready).resolves.toBeUndefined();

    proc.dispose();
    await expect(proc.ready).resolves.toBeUndefined();
    proc.dispose();
    expect(worker.terminated).toBe(1);
    expect(onDispose).toHaveBeenCalledTimes(1);
    expect(onAfterTerminate).toHaveBeenCalledTimes(1);
  });

  it('dispose 会拒绝尚未 ready 的 Promise 并终止 Worker', async () => {
    const { proc, worker, onDispose, onAfterTerminate } = createHarness();
    const ready = proc.ready;
    proc.dispose();
    await expect(ready).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminated).toBe(1);
    expect(onDispose).toHaveBeenCalledTimes(1);
    expect(onAfterTerminate).toHaveBeenCalledTimes(1);
  });

  it('failure 事件上报失败、终止 Worker 并忽略后续消息', async () => {
    const { proc, worker, failures, messages, onAfterTerminate } = createHarness();
    const ready = proc.ready;
    worker.emit({ failure: 'native crash' });
    await expect(ready).rejects.toThrow('native crash');
    expect(failures).toEqual(['native crash']);
    expect(worker.terminated).toBe(1);
    expect(onAfterTerminate).toHaveBeenCalledTimes(1);

    worker.emit({ stdout: encodeFrame({ id: 1 }) });
    worker.emit({ failure: 'second' });
    expect(messages).toEqual([]);
    expect(failures).toEqual(['native crash']);
  });

  it('onWorkerMessage 或 stdout 解码抛错时转成失败上报', async () => {
    const throwing = createHarness({
      onWorkerMessage: () => {
        throw new Error('hook boom');
      },
    });
    const hookReady = throwing.proc.ready;
    throwing.worker.emit({ stdout: new Uint8Array(0) });
    await expect(hookReady).rejects.toThrow('hook boom');
    expect(throwing.failures).toEqual(['hook boom']);
    expect(throwing.worker.terminated).toBe(1);

    const decoder = createHarness();
    const decodeReady = decoder.proc.ready;
    decoder.worker.emit({ stdout: new TextEncoder().encode('Content-Length: 1\r\n\r\n!') });
    await expect(decodeReady).rejects.toThrow(/无法解析的 LSP 帧|Unexpected/);
    expect(decoder.failures).toHaveLength(1);
  });

  it('worker.onerror 展开错误信息并阻止默认事件', async () => {
    const { proc, worker, failures } = createHarness();
    const ready = proc.ready;
    const preventDefault = vi.fn();
    worker.onerror?.({
      preventDefault,
      error: new Error('worker exploded'),
      message: 'worker exploded',
    } as unknown as ErrorEvent);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(failures[0]).toContain('worker exploded');
    await expect(ready).rejects.toThrow();
  });

  it('worker.onerror 在缺少错误对象时回退到 label 默认文案', async () => {
    const { proc, worker, failures } = createHarness({ label: 'wasm64' });
    const ready = proc.ready;
    worker.onerror?.({
      preventDefault: vi.fn(),
      error: undefined,
      message: '',
    } as unknown as ErrorEvent);
    expect(failures).toEqual(['Lean wasm64 process worker failed.']);
    await expect(ready).rejects.toThrow('Lean wasm64 process worker failed.');
  });

  it('worker.onmessageerror 上报反序列化失败', async () => {
    const { proc, worker, failures } = createHarness();
    const ready = proc.ready;
    worker.onmessageerror?.();
    expect(failures).toEqual(['Lean wasm32 process worker message deserialization failed.']);
    await expect(ready).rejects.toThrow('message deserialization failed');
  });

  it('启动超时后上报失败并终止 Worker', async () => {
    vi.useFakeTimers();
    const { proc, worker, failures } = createHarness({ startupTimeoutMs: 1000 });
    const ready = proc.ready;
    vi.advanceTimersByTime(1000);
    expect(failures).toEqual(['Lean wasm32 process startup timed out.']);
    expect(worker.terminated).toBe(1);
    await expect(ready).rejects.toThrow('startup timed out');
  });

  it('send 将 LSP 帧写入共享环形缓冲并在 dispose 后停止写入', () => {
    const { proc, worker } = createHarness();
    const start = worker.posted[0] as { stdin: { buffer: SharedArrayBuffer } };
    const control = new Int32Array(start.stdin.buffer, 0, 4);
    const message: LspMessage = { jsonrpc: '2.0', id: 1, method: 'initialize' };
    const expected = encodeFrame(message);
    proc.send(message);
    const write = Atomics.load(control, 0);
    expect(write).toBe(expected.length);
    const payload = new Uint8Array(start.stdin.buffer, RING_CONTROL_BYTES, expected.length);
    expect([...payload]).toEqual([...expected]);

    proc.dispose();
    proc.send({ jsonrpc: '2.0', id: 2, method: 'shutdown' });
    expect(Atomics.load(control, 0)).toBe(write);
  });

  it('send 序列化失败时走失败上报并终止 Worker', async () => {
    const { proc, failures, worker } = createHarness();
    const ready = proc.ready;
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    proc.send(circular as unknown as LspMessage);
    expect(failures).toHaveLength(1);
    expect(worker.terminated).toBe(1);
    await expect(ready).rejects.toThrow();
  });
});
