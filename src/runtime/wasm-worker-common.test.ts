// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_MAX_LEAN_NUM_THREADS,
  IOS_MAX_LEAN_NUM_THREADS,
  applyLeanWorkerEnv,
  attachStdioStreams,
  createLocateFileGuard,
  createReaderLifecycle,
  createWorkerFailureReporter,
  installGlobalWorkerErrorHandlers,
  prepareLeanFilesystem,
  resolveLeanNumThreads,
  SERVER_PTHREAD_POOL_FLOOR,
  WASM64_WORKER_PTHREAD_POOL_SIZE,
  WORKER_PTHREAD_POOL_FLOOR,
  resolveWasmPthreadPoolSize,
  runCallMain,
  type PostScope,
  type WorkerFsApi,
} from './wasm-worker-common';

describe('wasm-worker-common', () => {
  it('createReaderLifecycle closes readers once and ignores close errors', () => {
    const closeOk = vi.fn();
    const closeThrow = vi.fn(() => {
      throw new Error('already closed');
    });
    const lifecycle = createReaderLifecycle();
    lifecycle.setReaders([{ close: closeThrow } as never, { close: closeOk } as never]);

    lifecycle.closeReaders();
    expect(closeThrow).toHaveBeenCalledTimes(1);
    expect(closeOk).toHaveBeenCalledTimes(1);

    lifecycle.closeReaders();
    expect(closeOk).toHaveBeenCalledTimes(1);
  });

  it('createWorkerFailureReporter posts failure only once and closes readers', () => {
    const postMessage = vi.fn();
    const closeReaders = vi.fn();
    const reporter = createWorkerFailureReporter({ postMessage });
    reporter.setCloseReaders(closeReaders);

    reporter.report(new Error('boom'));
    reporter.report(new Error('second'));
    expect(closeReaders).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage.mock.calls[0]?.[0]?.failure).toContain('boom');

    reporter.reset();
    reporter.report('after reset');
    expect(postMessage).toHaveBeenCalledTimes(2);
  });

  it('installGlobalWorkerErrorHandlers wires error, unhandledrejection, and messageerror', () => {
    const handlers = new Map<string, (e: unknown) => void>();
    const postMessage = vi.fn();
    const reporter = createWorkerFailureReporter({ postMessage });
    installGlobalWorkerErrorHandlers(
      {
        addEventListener: (type: string, fn: (e: unknown) => void) => {
          handlers.set(type, fn);
        },
      } as Parameters<typeof installGlobalWorkerErrorHandlers>[0],
      'Test worker',
      reporter,
    );

    const preventDefault = vi.fn();
    handlers.get('error')?.({ preventDefault, message: 'err msg' });
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage.mock.calls[0]?.[0]?.failure).toContain('err msg');
  });

  it('prepareLeanFilesystem creates required dirs and UTC localtime', () => {
    const mkdirTree = vi.fn();
    const writeFile = vi.fn();
    prepareLeanFilesystem({ mkdirTree, writeFile } as unknown as WorkerFsApi);
    expect(mkdirTree).toHaveBeenCalledWith('/lean/bin');
    expect(mkdirTree).toHaveBeenCalledWith('/workspace');
    expect(mkdirTree).toHaveBeenCalledWith('/etc');
    expect(writeFile).toHaveBeenCalledWith('/etc/localtime', expect.any(Uint8Array));
  });

  it('attachStdioStreams transfers stdout buffer and decodes stderr', () => {
    const streams: Record<number, { stream_ops: Record<string, unknown> }> = {
      1: { stream_ops: {} },
      2: { stream_ops: {} },
    };
    const fs = { getStream: (fd: number) => streams[fd]! } as unknown as WorkerFsApi;
    const postMessage = vi.fn();
    const onWrite = vi.fn();
    attachStdioStreams(fs, { postMessage } as PostScope, onWrite);

    const stdoutWrite = streams[1]!.stream_ops.write as (
      s: unknown,
      buf: Uint8Array,
      off: number,
      len: number,
    ) => number;
    const stderrWrite = streams[2]!.stream_ops.write as (
      s: unknown,
      buf: Uint8Array,
      off: number,
      len: number,
    ) => number;

    const bytes = new TextEncoder().encode('hi');
    expect(stdoutWrite({}, bytes, 0, 2)).toBe(2);
    expect(stderrWrite({}, bytes, 0, 2)).toBe(2);
    expect(onWrite).toHaveBeenCalledTimes(2);
    expect(postMessage).toHaveBeenCalledWith({ stdout: expect.any(Uint8Array) }, [
      expect.any(ArrayBuffer),
    ]);
    expect(postMessage).toHaveBeenCalledWith({ stderr: 'hi' });
  });

  it('createLocateFileGuard always throws', () => {
    const locate = createLocateFileGuard();
    expect(() => locate('foo.wasm')).toThrow(/Unexpected unverified Lean file: foo\.wasm/);
  });

  it('runCallMain maps ExitStatus to status code and rethrows other errors', () => {
    expect(runCallMain({ callMain: () => 0 }, ['--server'])).toBe(0);
    expect(
      runCallMain(
        {
          callMain: () => {
            const err = new Error('exit') as Error & { name: string; status: number };
            err.name = 'ExitStatus';
            err.status = 42;
            throw err;
          },
        },
        [],
      ),
    ).toBe(42);
    expect(() =>
      runCallMain(
        {
          callMain: () => {
            throw new Error('real crash');
          },
        },
        [],
      ),
    ).toThrow('real crash');
  });

  it('resolveLeanNumThreads bounds low-core, high-core, invalid inputs, and maxThreads', () => {
    expect(DEFAULT_MAX_LEAN_NUM_THREADS).toBe(4);
    expect(resolveLeanNumThreads(1)).toBe(1);
    expect(resolveLeanNumThreads(2)).toBe(2);
    expect(resolveLeanNumThreads(3)).toBe(3);
    expect(resolveLeanNumThreads(4)).toBe(4);
    expect(resolveLeanNumThreads(16)).toBe(4);
    expect(resolveLeanNumThreads(32)).toBe(4);
    expect(resolveLeanNumThreads(3.9)).toBe(3);

    // Missing / invalid hardwareConcurrency falls back safely to 2 (clamped by maxThreads).
    expect(resolveLeanNumThreads(undefined)).toBe(2);
    expect(resolveLeanNumThreads(Number.NaN)).toBe(2);
    expect(resolveLeanNumThreads(Number.POSITIVE_INFINITY)).toBe(2);
    expect(resolveLeanNumThreads(0)).toBe(2);
    expect(resolveLeanNumThreads(-4)).toBe(2);

    // Pool cap clamping.
    expect(resolveLeanNumThreads(16, 2)).toBe(2);
    expect(resolveLeanNumThreads(16, 1)).toBe(1);
    expect(resolveLeanNumThreads(undefined, 1)).toBe(1);
    expect(resolveLeanNumThreads(16, 8)).toBe(8);
    expect(resolveLeanNumThreads(32, 16)).toBe(8);
    expect(resolveLeanNumThreads(16, 0)).toBe(4);
    expect(resolveLeanNumThreads(16, Number.NaN)).toBe(4);
  });

  it('applyLeanWorkerEnv sets ENV.LEAN_NUM_THREADS only when unset and skips missing ENV', () => {
    const env: Record<string, string> = {};
    expect(applyLeanWorkerEnv({ ENV: env }, { hardwareConcurrency: 16 })).toBe(4);
    expect(env.LEAN_NUM_THREADS).toBe('4');

    // Preserves pre-existing ENV.LEAN_NUM_THREADS.
    const preset: Record<string, string> = { LEAN_NUM_THREADS: '1' };
    expect(applyLeanWorkerEnv({ ENV: preset }, { hardwareConcurrency: 32, maxThreads: 4 })).toBe(4);
    expect(preset.LEAN_NUM_THREADS).toBe('1');

    // Clamps by maxThreads / poolSize.
    const clamped: Record<string, string> = {};
    expect(applyLeanWorkerEnv({ ENV: clamped }, { hardwareConcurrency: 16, maxThreads: 2 })).toBe(
      2,
    );
    expect(clamped.LEAN_NUM_THREADS).toBe('2');

    // Backwards-compatible when module does not export ENV.
    expect(applyLeanWorkerEnv({}, { hardwareConcurrency: 8 })).toBe(4);

    // iOS clamps ENV.LEAN_NUM_THREADS to <= 2.
    const iosEnv: Record<string, string> = {};
    expect(
      applyLeanWorkerEnv({ ENV: iosEnv }, { hardwareConcurrency: 10, maxThreads: 8, isIOS: true }),
    ).toBe(IOS_MAX_LEAN_NUM_THREADS);
    expect(iosEnv.LEAN_NUM_THREADS).toBe('2');
  });

  it('resolveWasmPthreadPoolSize keeps safe 8/16 pools across all platforms including iOS', () => {
    // Non-iOS --server stays at 8 (matches historical safe headroom for Lean --server).
    expect(
      resolveWasmPthreadPoolSize({ isServerBootstrap: true, hardwareConcurrency: 2, isIOS: false }),
    ).toBe(8);
    expect(
      resolveWasmPthreadPoolSize({
        isServerBootstrap: true,
        hardwareConcurrency: 32,
        isIOS: false,
      }),
    ).toBe(8);

    // Non-iOS --worker stays at 16 for both wasm32 and wasm64 so FileWorker dedicated threads never starve.
    expect(
      resolveWasmPthreadPoolSize({
        isServerBootstrap: false,
        hardwareConcurrency: 2,
        isIOS: false,
      }),
    ).toBe(16);
    expect(
      resolveWasmPthreadPoolSize({
        isServerBootstrap: false,
        hardwareConcurrency: 16,
        isIOS: false,
      }),
    ).toBe(16);
    expect(
      resolveWasmPthreadPoolSize({
        isServerBootstrap: false,
        isIOS: false,
      }),
    ).toBe(16);
    // Non-iOS Wasm64 --worker (maxWorkerThreads > 4) expands to 32 pthreads for concurrent Mathlib elaboration.
    expect(
      resolveWasmPthreadPoolSize({
        isServerBootstrap: false,
        hardwareConcurrency: 8,
        maxWorkerThreads: 8,
        isIOS: false,
      }),
    ).toBe(WASM64_WORKER_PTHREAD_POOL_SIZE);
    expect(
      resolveWasmPthreadPoolSize({
        isServerBootstrap: false,
        hardwareConcurrency: 32,
        maxWorkerThreads: 8,
        isIOS: false,
      }),
    ).toBe(WASM64_WORKER_PTHREAD_POOL_SIZE);

    // iOS/iPadOS also keeps 8/16 pthread pools to avoid FileWorker deadlock while clamping compute threads to 2.
    expect(
      resolveWasmPthreadPoolSize({ isServerBootstrap: true, hardwareConcurrency: 10, isIOS: true }),
    ).toBe(8);
    expect(
      resolveWasmPthreadPoolSize({
        isServerBootstrap: false,
        hardwareConcurrency: 10,
        maxWorkerThreads: 8,
        isIOS: true,
      }),
    ).toBe(16);
    expect(resolveLeanNumThreads(10, 8, true)).toBe(2);
  });

  it('enforces fail-closed 8/16 pthread pool floor across full matrix (#614)', () => {
    expect(SERVER_PTHREAD_POOL_FLOOR).toBe(8);
    expect(WORKER_PTHREAD_POOL_FLOOR).toBe(16);

    const concurrencies: (number | undefined)[] = [
      undefined,
      ...Array.from({ length: 32 }, (_, idx) => idx + 1),
    ];
    const maxWorkerCandidates: (number | undefined)[] = [undefined, 1, 2, 4, 8, 16];

    for (const isIOS of [false, true]) {
      for (const hardwareConcurrency of concurrencies) {
        for (const maxWorkerThreads of maxWorkerCandidates) {
          const serverPool = resolveWasmPthreadPoolSize({
            isServerBootstrap: true,
            isIOS,
            ...(hardwareConcurrency !== undefined ? { hardwareConcurrency } : {}),
            ...(maxWorkerThreads !== undefined ? { maxWorkerThreads } : {}),
          });
          expect(serverPool).toBeGreaterThanOrEqual(SERVER_PTHREAD_POOL_FLOOR);
          expect(serverPool).toBe(8);

          const workerPool = resolveWasmPthreadPoolSize({
            isServerBootstrap: false,
            isIOS,
            ...(hardwareConcurrency !== undefined ? { hardwareConcurrency } : {}),
            ...(maxWorkerThreads !== undefined ? { maxWorkerThreads } : {}),
          });
          expect(workerPool).toBeGreaterThanOrEqual(WORKER_PTHREAD_POOL_FLOOR);
          const expectedWorkerPool =
            !isIOS && typeof maxWorkerThreads === 'number' && maxWorkerThreads > 4
              ? WASM64_WORKER_PTHREAD_POOL_SIZE
              : WORKER_PTHREAD_POOL_FLOOR;
          expect(workerPool).toBe(expectedWorkerPool);
        }
      }
    }
  });
});
