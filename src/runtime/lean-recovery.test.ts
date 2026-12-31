import { describe, expect, it } from 'vitest';
import {
  AUTO_RESTART_COOLDOWN_MS,
  CRASH_DEDUP_MS,
  classifyCrashError,
  computeDiagnosticsLatencyMs,
  decideCrashRecovery,
  isAssetRelatedError,
  isCallStackOverflowError,
  isOutOfMemoryError,
  isPthreadPoolExhaustedError,
  isRuntimeVersionMismatchError,
  isStaleChunkError,
  isStackOverflowError,
  nextAutoRestartDelayMs,
  shouldPreserveDiagnosticsOnCrash,
  shouldShowRunPassed,
  supportsLeanRuntime,
} from './lean-recovery';

describe('isAssetRelatedError', () => {
  it('识别各类运行时资产下载、HTTP、Range、CSP 与 Worker 异常', () => {
    expect(isAssetRelatedError('Failed to load runtime asset lean-init-00.pack.gz.bin')).toBe(true);
    expect(isAssetRelatedError('unexpected HTTP 500')).toBe(true);
    expect(isAssetRelatedError('unexpected HTTP 404')).toBe(true);
    expect(isAssetRelatedError('Response status 502 from upstream')).toBe(true);
    expect(isAssetRelatedError('Range request unsupported (200 OK instead of 206)')).toBe(true);
    expect(isAssetRelatedError('Refused to load script due to Content Security Policy')).toBe(true);
    expect(isAssetRelatedError('CSP blocked worker script')).toBe(true);
    expect(isAssetRelatedError('Worker script failed to load')).toBe(true);
    expect(isAssetRelatedError('WebAssembly.instantiate failed: invalid wasm magic')).toBe(true);
    expect(isAssetRelatedError('Failed to fetch')).toBe(true);
    expect(isAssetRelatedError('Request timeout after 15000ms')).toBe(true);
    expect(isAssetRelatedError('/cdn/a.bin: SHA-256 mismatch')).toBe(true);
    expect(isAssetRelatedError('/cdn/a.bin: SPA HTML fallback')).toBe(true);
  });

  it('不把纯 LSP 或用户代码级错误误判成资产下载失败', () => {
    expect(isAssetRelatedError('Invalid params')).toBe(false);
    expect(isAssetRelatedError('LSP initialize returned null')).toBe(false);
    expect(isAssetRelatedError('Type mismatch')).toBe(false);
  });

  it('识别站点发版导致的过期 chunk 错误', () => {
    expect(
      isStaleChunkError(
        'TypeError: Failed to fetch dynamically imported module: https://site/assets/chunk.js',
      ),
    ).toBe(true);
    expect(isStaleChunkError('ChunkLoadError: Loading chunk 42 failed.')).toBe(true);
    expect(
      isRuntimeVersionMismatchError(
        '/wasm-lean4/chunk.bin?v=old: HTTP 409 (Runtime asset version mismatch; reload to upgrade.)',
      ),
    ).toBe(true);
    expect(isStaleChunkError('HTTP 409')).toBe(true);
    expect(isStaleChunkError('SHA-256 mismatch')).toBe(false);
    expect(isRuntimeVersionMismatchError('SHA-256 mismatch')).toBe(false);
  });
});

describe('supportsLeanRuntime', () => {
  it('要求 crossOriginIsolated 与 SharedArrayBuffer 同时存在', () => {
    expect(supportsLeanRuntime({ crossOriginIsolated: true, SharedArrayBuffer })).toBe(true);
    expect(supportsLeanRuntime({ crossOriginIsolated: false, SharedArrayBuffer })).toBe(false);
    expect(supportsLeanRuntime({ crossOriginIsolated: true })).toBe(false);
    expect(supportsLeanRuntime({ SharedArrayBuffer })).toBe(false);
  });

  it('拒绝非布尔隔离标记与非函数 SharedArrayBuffer', () => {
    expect(
      supportsLeanRuntime({ crossOriginIsolated: 1 as unknown as boolean, SharedArrayBuffer }),
    ).toBe(false);
    expect(
      supportsLeanRuntime({ crossOriginIsolated: 'true' as unknown as boolean, SharedArrayBuffer }),
    ).toBe(false);
    expect(supportsLeanRuntime({ crossOriginIsolated: true, SharedArrayBuffer: {} })).toBe(false);
    expect(supportsLeanRuntime({ crossOriginIsolated: true, SharedArrayBuffer: null })).toBe(false);
    expect(supportsLeanRuntime({})).toBe(false);
  });
});

describe('decideCrashRecovery', () => {
  it('忽略 2 秒内重复上报的同一次崩溃，且对首次崩溃不误拦截', () => {
    expect(decideCrashRecovery({ variant: 'full', now: 1000, lastCrashAt: 0 })).toBe('auto');
    expect(
      decideCrashRecovery({
        variant: 'full',
        now: 1000 + CRASH_DEDUP_MS - 1,
        lastCrashAt: 1000,
      }),
    ).toBe('ignore');
  });

  it('完整面板 60 秒内连续崩溃转手动，超过冷却期再允许自动重启', () => {
    const first = 10_000;
    expect(
      decideCrashRecovery({ variant: 'full', now: first + CRASH_DEDUP_MS + 1, lastCrashAt: first }),
    ).toBe('manual');
    expect(
      decideCrashRecovery({
        variant: 'full',
        now: first + AUTO_RESTART_COOLDOWN_MS,
        lastCrashAt: first,
      }),
    ).toBe('manual');
    expect(
      decideCrashRecovery({
        variant: 'full',
        now: first + AUTO_RESTART_COOLDOWN_MS + 1,
        lastCrashAt: first,
      }),
    ).toBe('auto');
  });

  it('课程页 compact 面板永不自动重启，统一走手动分支', () => {
    expect(decideCrashRecovery({ variant: 'compact', now: 100_000, lastCrashAt: 0 })).toBe(
      'manual',
    );
  });

  it('栈溢出或 WASM unreachable 崩溃与未改动同份代码的重复崩溃均不自动重启', () => {
    expect(
      isStackOverflowError(
        'Lean pthread failed: Uncaught RangeError: Maximum call stack size exceeded',
      ),
    ).toBe(true);
    expect(isStackOverflowError('RuntimeError: unreachable')).toBe(true);
    expect(isStackOverflowError('Lean worker exited unexpectedly (code 1)')).toBe(false);

    expect(
      decideCrashRecovery({
        variant: 'full',
        now: 100_000,
        lastCrashAt: 0,
        message: 'Lean pthread failed: Uncaught RangeError: Maximum call stack size exceeded',
      }),
    ).toBe('manual');

    expect(
      decideCrashRecovery({
        variant: 'full',
        now: 100_000,
        lastCrashAt: 0,
        message: 'RuntimeError: unreachable',
      }),
    ).toBe('manual');

    expect(
      decideCrashRecovery({
        variant: 'full',
        now: 100_000,
        lastCrashAt: 10_000,
        message: 'Lean worker exited unexpectedly (code 1)',
        sameCodeAsLastCrash: true,
      }),
    ).toBe('manual');
  });

  it('OOM 崩溃识别为不可恢复并转交手动重启，防止重启后再次挤爆内存', () => {
    expect(isOutOfMemoryError('RangeError: WebAssembly.Memory(): could not allocate memory')).toBe(
      true,
    );
    expect(isOutOfMemoryError('Cannot enlarge memory arrays')).toBe(true);
    expect(isOutOfMemoryError('Lean out of memory')).toBe(true);
    expect(isOutOfMemoryError('Lean worker exited unexpectedly (code 1)')).toBe(false);

    expect(
      decideCrashRecovery({
        variant: 'full',
        now: 100_000,
        lastCrashAt: 0,
        message: 'RangeError: WebAssembly.Memory(): could not allocate memory',
      }),
    ).toBe('manual');
  });

  it('2 秒内已完成一次自动重启恢复后，新会话崩溃独立触发恢复而不被去重拦截', () => {
    const first = 10_000;
    expect(
      decideCrashRecovery({
        variant: 'full',
        now: first + 1200,
        lastCrashAt: first,
        message: 'Lean pthread failed: Uncaught RangeError: Maximum call stack size exceeded',
        recoveredSinceLastCrash: false,
      }),
    ).toBe('ignore');

    expect(
      decideCrashRecovery({
        variant: 'full',
        now: first + 1200,
        lastCrashAt: first,
        message: 'Lean pthread failed: Uncaught RangeError: Maximum call stack size exceeded',
        recoveredSinceLastCrash: true,
      }),
    ).toBe('manual');
  });

  it('去重窗口边界恰满 2 秒后进入正常判定，compact 上重复上报仍优先忽略', () => {
    const first = 10_000;
    expect(
      decideCrashRecovery({
        variant: 'full',
        now: first + CRASH_DEDUP_MS - 1,
        lastCrashAt: first,
      }),
    ).toBe('ignore');
    expect(
      decideCrashRecovery({
        variant: 'full',
        now: first + CRASH_DEDUP_MS,
        lastCrashAt: first,
      }),
    ).toBe('manual');
    expect(
      decideCrashRecovery({
        variant: 'compact',
        now: first + CRASH_DEDUP_MS - 1,
        lastCrashAt: first,
      }),
    ).toBe('ignore');
    expect(
      decideCrashRecovery({
        variant: 'compact',
        now: first + CRASH_DEDUP_MS,
        lastCrashAt: first,
      }),
    ).toBe('manual');
  });

  it('冷却期外普通错误允许自动重启，恢复标记不绕过同代码/致命错误限制', () => {
    expect(
      decideCrashRecovery({
        variant: 'full',
        now: 100_000,
        lastCrashAt: 10_000,
        message: 'Lean worker exited unexpectedly (code 1)',
      }),
    ).toBe('auto');
    expect(
      decideCrashRecovery({
        variant: 'full',
        now: 100_000,
        lastCrashAt: 10_000,
        message: 'Lean worker exited unexpectedly (code 1)',
        sameCodeAsLastCrash: true,
        recoveredSinceLastCrash: true,
      }),
    ).toBe('manual');
    expect(
      decideCrashRecovery({
        variant: 'compact',
        now: 100_000,
        lastCrashAt: 10_000,
        recoveredSinceLastCrash: true,
      }),
    ).toBe('manual');
  });

  it('缺失或未知错误信息仍按变体与冷却窗口判定', () => {
    expect(decideCrashRecovery({ variant: 'full', now: 1000, lastCrashAt: 0, message: '' })).toBe(
      'auto',
    );
    expect(
      decideCrashRecovery({
        variant: 'full',
        now: 100_000,
        lastCrashAt: 0,
        message: 'totally unknown failure',
      }),
    ).toBe('auto');
  });
});

describe('shouldShowRunPassed', () => {
  it('仅完整面板在屏障通过、文件已空闲且无 Error 时显示运行通过', () => {
    expect(
      shouldShowRunPassed({
        variant: 'full',
        barrierOk: true,
        fileProcessing: false,
        diagnostics: [{ severity: 2 }, { severity: 3 }],
      }),
    ).toBe(true);
    expect(
      shouldShowRunPassed({
        variant: 'full',
        barrierOk: false,
        fileProcessing: false,
        diagnostics: [],
      }),
    ).toBe(false);
    expect(
      shouldShowRunPassed({
        variant: 'full',
        barrierOk: true,
        fileProcessing: true,
        diagnostics: [],
      }),
    ).toBe(false);
    expect(
      shouldShowRunPassed({
        variant: 'compact',
        barrierOk: true,
        fileProcessing: false,
        diagnostics: [],
      }),
    ).toBe(false);
    expect(
      shouldShowRunPassed({
        variant: 'full',
        barrierOk: true,
        fileProcessing: false,
        diagnostics: [{ severity: 1 }],
      }),
    ).toBe(false);
    expect(
      shouldShowRunPassed({
        variant: 'full',
        barrierOk: true,
        fileProcessing: false,
        diagnostics: [{}],
      }),
    ).toBe(false);
  });
});

describe('shouldPreserveDiagnosticsOnCrash', () => {
  it('崩溃前已有诊断时保留，无诊断时才展示空态占位', () => {
    expect(shouldPreserveDiagnosticsOnCrash([{ severity: 1, message: 'err' }])).toBe(true);
    expect(shouldPreserveDiagnosticsOnCrash([])).toBe(false);
  });
});

describe('nextAutoRestartDelayMs', () => {
  it('最多允许两次退避重试，超出后返回 null', () => {
    expect(nextAutoRestartDelayMs(0)).toBe(800);
    expect(nextAutoRestartDelayMs(1)).toBe(1600);
    expect(nextAutoRestartDelayMs(2)).toBeNull();
  });

  it('负数、小数、非有限值与非数值索引均返回 null', () => {
    expect(nextAutoRestartDelayMs(-1)).toBeNull();
    expect(nextAutoRestartDelayMs(1.5)).toBeNull();
    expect(nextAutoRestartDelayMs(Number.NaN)).toBeNull();
    expect(nextAutoRestartDelayMs(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('computeDiagnosticsLatencyMs', () => {
  it('仅基于诊断抵达时刻计算耗时，不把后续屏障等待算入延迟', () => {
    expect(computeDiagnosticsLatencyMs(0, 5000)).toBe(0);
    expect(computeDiagnosticsLatencyMs(1000, 1420.6)).toBe(421);
    expect(computeDiagnosticsLatencyMs(2000, 1900)).toBe(0);
  });

  it('非有限或非法时间戳返回 0 而非 NaN/Infinity', () => {
    expect(computeDiagnosticsLatencyMs(1000, Number.NaN)).toBe(0);
    expect(computeDiagnosticsLatencyMs(1000, Number.POSITIVE_INFINITY)).toBe(0);
    expect(computeDiagnosticsLatencyMs(Number.NaN, 5000)).toBe(0);
    expect(computeDiagnosticsLatencyMs(Number.POSITIVE_INFINITY, 5000)).toBe(0);
    expect(computeDiagnosticsLatencyMs(-100, 5000)).toBe(0);
  });
});

describe('classifyCrashError', () => {
  it('准确识别调用栈溢出与 pthread 线程池耗尽，不误判普通退出或 unreachable', () => {
    expect(isCallStackOverflowError('RangeError: Maximum call stack size exceeded')).toBe(true);
    expect(isCallStackOverflowError('call stack size exceeded')).toBe(true);
    expect(isCallStackOverflowError('RuntimeError: unreachable')).toBe(false);

    expect(isPthreadPoolExhaustedError('Lean worker exhausted its pthread pool (8 workers)')).toBe(
      true,
    );
    expect(isPthreadPoolExhaustedError('pthread pool exhausted')).toBe(true);
    expect(isPthreadPoolExhaustedError('Lean pthread failed')).toBe(false);

    expect(classifyCrashError('RangeError: Maximum call stack size exceeded')).toBe(
      'stack-overflow',
    );
    expect(classifyCrashError('Lean worker exhausted its pthread pool')).toBe(
      'pthread-pool-exhausted',
    );
    expect(classifyCrashError('RangeError: WebAssembly.Memory(): could not allocate memory')).toBe(
      'oom',
    );
    expect(classifyCrashError('RuntimeError: unreachable')).toBe('generic');
    expect(classifyCrashError('Lean worker exited unexpectedly (code 1)')).toBe('generic');

    expect(
      decideCrashRecovery({
        variant: 'full',
        now: 100_000,
        lastCrashAt: 0,
        message: 'Lean worker exhausted its pthread pool',
      }),
    ).toBe('manual');
  });

  it('空字符串与未知文本归为 generic，且各判定函数返回 false', () => {
    expect(isCallStackOverflowError('')).toBe(false);
    expect(isStackOverflowError('')).toBe(false);
    expect(isPthreadPoolExhaustedError('')).toBe(false);
    expect(isOutOfMemoryError('')).toBe(false);
    expect(classifyCrashError('')).toBe('generic');
    expect(classifyCrashError('Lean worker exited unexpectedly (code 1)')).toBe('generic');
  });

  it('pthread 与 OOM 同时命中时优先 pthread，栈溢出优先于 OOM，unreachable 归 generic', () => {
    expect(classifyCrashError('pthread pool exhausted while out of memory')).toBe(
      'pthread-pool-exhausted',
    );
    expect(
      classifyCrashError('Maximum call stack size exceeded after could not allocate memory'),
    ).toBe('stack-overflow');
    expect(classifyCrashError('RuntimeError: unreachable: out of memory')).toBe('oom');
    expect(isStackOverflowError('RuntimeError: unreachable')).toBe(true);
    expect(isCallStackOverflowError('RuntimeError: unreachable')).toBe(false);
    expect(classifyCrashError('RuntimeError: unreachable')).toBe('generic');
  });

  it('分类结果与 decideCrashRecovery 的自动重启限制保持一致', () => {
    const samples: Array<[string, string]> = [
      ['RangeError: Maximum call stack size exceeded', 'stack-overflow'],
      ['Lean worker exhausted its pthread pool', 'pthread-pool-exhausted'],
      ['RangeError: WebAssembly.Memory(): could not allocate memory', 'oom'],
      ['RuntimeError: unreachable', 'generic'],
    ];
    for (const [message, kind] of samples) {
      expect(classifyCrashError(message)).toBe(kind);
      expect(
        decideCrashRecovery({
          variant: 'full',
          now: 100_000,
          lastCrashAt: 0,
          message,
        }),
      ).toBe('manual');
    }
  });
});
