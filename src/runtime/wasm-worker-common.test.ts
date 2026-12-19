// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import {
  attachStdioStreams,
  createLocateFileGuard,
  createReaderLifecycle,
  createWorkerFailureReporter,
  installGlobalWorkerErrorHandlers,
  prepareLeanFilesystem,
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
});
