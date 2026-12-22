// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLspWatchdog, INTERNAL_HEALTH_PREFIX } from './lsp-watchdog';
import type { LspMessage } from './lsp-document-sync';

describe('createLspWatchdog', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const makeHarness = (overrides: { healthTimeoutMs?: number; current?: boolean } = {}) => {
    let current = overrides.current ?? true;
    const send = vi.fn<(message: LspMessage) => void>();
    const onTimeout = vi.fn();
    const watchdog = createLspWatchdog({
      healthTimeoutMs: overrides.healthTimeoutMs ?? 500,
      isCurrent: () => current,
      getActive: () => ({ uri: 'file:///Main.lean', text: 'def x := 1' }),
      getFileProcess: () => ({ send }),
      onTimeout,
    });
    return {
      watchdog,
      send,
      onTimeout,
      setCurrent: (next: boolean) => {
        current = next;
      },
    };
  };

  it('no-ops when delayMs or healthTimeoutMs is non-positive, NaN, or Infinity', () => {
    for (const invalidDelay of [
      0,
      -1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      const { watchdog, send, onTimeout } = makeHarness();
      watchdog.arm(invalidDelay, 1);
      vi.runAllTimers();
      expect(send).not.toHaveBeenCalled();
      expect(onTimeout).not.toHaveBeenCalled();
    }

    for (const invalidTimeout of [
      0,
      -5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      const { watchdog, send, onTimeout } = makeHarness({ healthTimeoutMs: invalidTimeout });
      watchdog.arm(100, 1);
      vi.runAllTimers();
      expect(send).not.toHaveBeenCalled();
      expect(onTimeout).not.toHaveBeenCalled();
    }
  });

  it('calls clear() and onTimeout() once when fileProcess.send() throws synchronously', () => {
    const { watchdog, send, onTimeout } = makeHarness();
    send.mockImplementation(() => {
      throw new Error('worker terminated');
    });

    watchdog.arm(100, 1);
    vi.advanceTimersByTime(100);
    expect(onTimeout).toHaveBeenCalledTimes(1);

    // No probeTimer should remain armed after send() throws.
    vi.advanceTimersByTime(1000);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it('skips onTimeout() if isCurrent flips false before/during throwing send()', () => {
    const { watchdog, send, onTimeout, setCurrent } = makeHarness();
    send.mockImplementation(() => {
      setCurrent(false);
      throw new Error('stale worker');
    });

    watchdog.arm(100, 1);
    vi.advanceTimersByTime(100);
    expect(onTimeout).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it('does not arm probeTimer when handleProbeResponse(probeId) fires synchronously inside send()', () => {
    const { watchdog, send, onTimeout } = makeHarness();
    send.mockImplementation((message) => {
      expect(watchdog.handleProbeResponse(String(message.id))).toBe(true);
    });

    watchdog.arm(100, 1);
    vi.advanceTimersByTime(100);
    vi.advanceTimersByTime(1000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it('does not arm probeTimer when clear() fires synchronously inside send()', () => {
    const { watchdog, send, onTimeout } = makeHarness();
    send.mockImplementation(() => {
      watchdog.clear();
    });

    watchdog.arm(100, 1);
    vi.advanceTimersByTime(100);
    vi.advanceTimersByTime(1000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it('fires onTimeout when probe receives no response within healthTimeoutMs', () => {
    const { watchdog, send, onTimeout } = makeHarness({ healthTimeoutMs: 250 });

    watchdog.arm(100, 1);
    vi.advanceTimersByTime(100);
    expect(send).toHaveBeenCalledTimes(1);
    expect(onTimeout).not.toHaveBeenCalled();

    vi.advanceTimersByTime(249);
    expect(onTimeout).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it('ignores stale or non-health probe responses and clears on matching probeId', () => {
    const { watchdog, send, onTimeout } = makeHarness({ healthTimeoutMs: 250 });

    watchdog.arm(100, 1);
    vi.advanceTimersByTime(100);
    const probeId = String(send.mock.calls[0]?.[0].id);

    expect(watchdog.handleProbeResponse('regular-request-1')).toBe(false);
    expect(watchdog.handleProbeResponse(`${INTERNAL_HEALTH_PREFIX}999`)).toBe(true);

    // Stale probe response did not clear the active probe.
    vi.advanceTimersByTime(250);
    expect(onTimeout).toHaveBeenCalledTimes(1);

    // Matching probe response clears the next active probe.
    watchdog.arm(100, 1);
    vi.advanceTimersByTime(100);
    const nextProbeId = String(send.mock.calls[1]?.[0].id);
    expect(nextProbeId).not.toBe(probeId);
    expect(watchdog.handleProbeResponse(nextProbeId)).toBe(true);

    vi.advanceTimersByTime(1000);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });
});
