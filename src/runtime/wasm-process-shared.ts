/**
 * wasm32 / wasm64 进程工厂的共享通信与生命周期原语：
 * 统一 stdin 环形缓冲、全量 didChange 合并键、Worker 错误/超时/销毁状态机、
 * stdout 帧解码、stderr 日志与 start 消息派发。
 */
import {
  FrameDecoder,
  RING_CONTROL_BYTES,
  RingFrameQueue,
  RingWriter,
  encodeFrame,
} from './lean-wasm64-frames';
import type { LeanProcess, LeanProcessCallbacks, LspMessage } from './lean-wasm64-supervisor';
import type { OpfsPackRef } from './opfs-pack-store';
import { formatWorkerError } from './wasm64-error';

/** stdin 容量：单帧上限同时约束 didOpen 的文本大小（上层已限制 8 MiB）。 */
export const PROCESS_STDIN_RING_BYTES = 8 * 1024 * 1024 + 8192;

export const fullTextDidChangeKey = (message: LspMessage): string | undefined => {
  if (message.method !== 'textDocument/didChange') return undefined;
  const uri = message.params?.textDocument?.uri;
  const changes = message.params?.contentChanges;
  if (
    typeof uri !== 'string' ||
    !Array.isArray(changes) ||
    changes.length === 0 ||
    changes.some((change) => change.range !== undefined)
  ) {
    return undefined;
  }
  return `didChange:${uri.toLowerCase()}`;
};

export type CommonProcessEvent = {
  ready?: true;
  stdout?: Uint8Array;
  stderr?: string;
  exit?: number;
  failure?: string;
  memoryBytes?: number | null;
};

export type RingBackedProcessContext = {
  readonly isDisposed: () => boolean;
  readonly clearStartupTimer: () => void;
  readonly resolveReady: () => void;
  readonly fail: (message: string) => void;
  readonly worker: Worker;
};

export type RingBackedProcessConfig<TEvent extends CommonProcessEvent> = {
  readonly label: 'wasm32' | 'wasm64';
  readonly stderrLabel: string;
  readonly worker: Worker;
  readonly glueUrl: string;
  readonly wasmModule: WebAssembly.Module;
  readonly library: Record<string, Uint8Array>;
  readonly opfsPacks?: Record<string, OpfsPackRef>;
  readonly args: readonly string[];
  readonly isServerBootstrap: boolean;
  readonly callbacks: LeanProcessCallbacks;
  readonly startupTimeoutMs: number;
  readonly drainTimeoutMs?: number;
  readonly ignoreZeroExit?: boolean;
  readonly extraStartFields?: Record<string, unknown>;
  readonly onMemoryBytes?: (bytes: number) => void;
  readonly sampleMemoryBytes: () => Promise<number | null>;
  /** 返回 true 表示该消息已完全消费，跳过通用 ready/stdout/stderr/exit/failure 分支。 */
  readonly onWorkerMessage?: (data: TEvent, context: RingBackedProcessContext) => boolean | void;
  readonly onDispose?: () => void;
  readonly onAfterTerminate?: () => void;
};

export const createRingBackedLeanProcess = <TEvent extends CommonProcessEvent>(
  config: RingBackedProcessConfig<TEvent>,
): LeanProcess => {
  const {
    label,
    stderrLabel,
    worker,
    callbacks,
    startupTimeoutMs,
    drainTimeoutMs,
    ignoreZeroExit = false,
  } = config;
  const ringBuffer = new SharedArrayBuffer(RING_CONTROL_BYTES + PROCESS_STDIN_RING_BYTES);
  const ring = new RingWriter(ringBuffer, PROCESS_STDIN_RING_BYTES);
  const decoder = new FrameDecoder();
  let disposed = false;
  let resolveReady: () => void = () => undefined;
  let rejectReady: (reason: Error) => void = () => undefined;
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  const startupTimer = setTimeout(
    () => fail(`Lean ${label} process startup timed out.`),
    startupTimeoutMs,
  );

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    clearTimeout(startupTimer);
    config.onDispose?.();
    rejectReady(new DOMException('Lean process was disposed.', 'AbortError'));
    outbound.dispose();
    ring.close();
    worker.terminate();
    config.onAfterTerminate?.();
  };

  const fail = (message: string): void => {
    if (disposed) return;
    rejectReady(new Error(message));
    // 失败即终止 Worker，避免调用方只上报错误却留下一个仍在跑的 Lean 进程。
    dispose();
    callbacks.onFailure(message);
  };

  const outbound = new RingFrameQueue(ring, {
    ...(drainTimeoutMs !== undefined ? { drainTimeoutMs } : {}),
    onError: (error) => fail(error instanceof Error ? error.message : String(error)),
  });

  const context: RingBackedProcessContext = {
    isDisposed: () => disposed,
    clearStartupTimer: () => clearTimeout(startupTimer),
    resolveReady: () => resolveReady(),
    fail,
    worker,
  };

  worker.onmessage = (event: MessageEvent<TEvent>) => {
    if (disposed) return;
    const data = event.data;
    try {
      if (config.onWorkerMessage?.(data, context) === true) return;
      if (typeof data.memoryBytes === 'number') config.onMemoryBytes?.(data.memoryBytes);
      if (data.stdout) {
        for (const message of decoder.push(data.stdout)) {
          callbacks.onMessage(message as LspMessage);
        }
      }
      if (typeof data.stderr === 'string' && data.stderr) {
        console.warn(stderrLabel, data.stderr.slice(0, 4096));
      }
      if (typeof data.exit === 'number' && (!ignoreZeroExit || data.exit !== 0)) {
        clearTimeout(startupTimer);
        callbacks.onExit(data.exit);
      }
      if (typeof data.failure === 'string') fail(data.failure);
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    }
  };

  worker.onerror = (event: ErrorEvent) => {
    event.preventDefault();
    fail(
      formatWorkerError(
        event.error ?? event,
        event.message || `Lean ${label} process worker failed.`,
      ),
    );
  };

  worker.onmessageerror = () => {
    fail(`Lean ${label} process worker message deserialization failed.`);
  };

  worker.postMessage({
    type: 'start',
    glueUrl: config.glueUrl,
    wasmModule: config.wasmModule,
    ...(config.extraStartFields ?? {}),
    library: config.isServerBootstrap ? {} : config.library,
    ...(config.isServerBootstrap || !config.opfsPacks ? {} : { opfsPacks: config.opfsPacks }),
    stdin: { buffer: ringBuffer, capacity: PROCESS_STDIN_RING_BYTES },
    args: config.args,
  });

  return {
    ready,
    sampleMemoryBytes: config.sampleMemoryBytes,
    send(message) {
      if (disposed) return;
      try {
        outbound.enqueue(encodeFrame(message), fullTextDidChangeKey(message));
      } catch (error) {
        fail(error instanceof Error ? error.message : String(error));
      }
    },
    dispose,
  };
};
