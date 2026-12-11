import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoadedWasm32Runtime } from './lean-wasm32-runtime';
import type { LspMessage } from './lean-wasm64-supervisor';
import { encodeFrame } from './lean-wasm64-frames';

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

  constructor(
    public readonly url: string,
    public readonly opts?: WorkerOptions,
  ) {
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
});
