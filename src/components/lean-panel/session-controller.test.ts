import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LeanRuntimeArch, MemoryTier } from '../../site/device';
import { zh } from '../../i18n/zh';
import { MathlibBudgetExceededError } from '../../runtime/mathlib-on-demand';
import { clearRuntimeCache } from '../../runtime/runtime-cache';
import type { RuntimeExtensionId } from '../../runtime/runtime-extensions';
import type { CrashRecoveryController } from './crash-recovery';
import type { DiagnosticsView } from './diagnostics-view';
import { createSessionController, type SessionControllerOptions } from './session-controller';
import type { SwBridge } from './sw-bridge';

vi.mock('../../runtime/runtime-cache', () => ({ clearRuntimeCache: vi.fn(async () => {}) }));

const flush = async () => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
};

type RuntimeOptions = Parameters<NonNullable<SessionControllerOptions['createRuntime']>>[0];

const createFakeTransport = () => {
  let listener: ((msg: unknown) => void) | undefined;
  const written: unknown[] = [];
  return {
    written,
    server: {
      transport: {
        reader: {
          onClose: () => ({ dispose: () => {} }),
          onError: () => ({ dispose: () => {} }),
          onPartialMessage: () => ({ dispose: () => {} }),
          listen: (cb: (msg: unknown) => void) => {
            listener = cb;
            return { dispose: () => {} };
          },
          dispose: () => {},
        },
        writer: {
          onClose: () => ({ dispose: () => {} }),
          onError: () => ({ dispose: () => {} }),
          write: async (msg: Record<string, unknown>) => {
            written.push(msg);
            if (msg.method === 'initialize') {
              listener?.({ jsonrpc: '2.0', id: msg.id, result: { capabilities: {} } });
            }
          },
          end: () => {},
          dispose: () => {},
        },
      },
      dispose: vi.fn(),
    },
  };
};

const MIB = 1024 * 1024;

describe('createSessionController', () => {
  const t = zh.playground;
  const originalSharedArrayBuffer = globalThis.SharedArrayBuffer;

  afterEach(() => {
    vi.useRealTimers();
    if (originalSharedArrayBuffer) {
      (globalThis as Record<string, unknown>).SharedArrayBuffer = originalSharedArrayBuffer;
    } else {
      delete (globalThis as Record<string, unknown>).SharedArrayBuffer;
    }
    Object.defineProperty(globalThis, 'crossOriginIsolated', { value: false, configurable: true });
    Reflect.deleteProperty(document, 'visibilityState');
    Reflect.deleteProperty(navigator, 'serviceWorker');
    history.replaceState({}, '', '/');
  });

  const makeHarness = (
    crossOriginIsolated = true,
    opts?: {
      deferRestore?: boolean;
      deferRuntime?: boolean;
      drainError?: boolean;
      restoreError?: unknown;
      hiddenPrefix?: string;
      starterCode?: string;
      arch?: LeanRuntimeArch;
      memoryTier?: MemoryTier;
      activeExtensions?: RuntimeExtensionId[];
      initialCode?: string;
      assetProgress?: boolean;
      fileProcessing?: boolean;
      memorySampleError?: boolean;
      runtimeThrow?: unknown;
      runtimeErrorStatus?: string;
      recoveryPending?: boolean;
      crashMessage?: string;
      echoSilentChange?: boolean;
      setExtensionProgress?: (text: string | null) => void;
      syncExtensionsForCode?: (code: string) => Promise<boolean>;
    },
  ) => {
    Object.defineProperty(globalThis, 'crossOriginIsolated', {
      value: crossOriginIsolated,
      configurable: true,
    });
    if (crossOriginIsolated && typeof SharedArrayBuffer === 'undefined') {
      (globalThis as Record<string, unknown>).SharedArrayBuffer = class {};
    }
    const startEl = document.createElement('button');
    const statementEl = document.createElement('div');
    const logs: string[] = [];
    const statuses: string[] = [];
    let code = opts?.initialCode ?? 'example : True := trivial';
    const transport = createFakeTransport();
    let onMemoryBytesCb: ((b: number) => void) | undefined;
    let onStatusCb: ((s: { state: string; message?: string }) => void) | undefined;
    let resolveRuntime: (() => void) | undefined;
    let capturedRuntime: RuntimeOptions | undefined;
    let recoveryPending = opts?.recoveryPending ?? false;
    let crashMessage = opts?.crashMessage ?? '';
    let crashAt = 0;
    const hooks: { onSilentChange?: () => void } = {};

    const crashRecovery = {
      isRecoveryPending: () => recoveryPending,
      getLastCrashAt: () => crashAt,
      getLastCrashMessage: () => crashMessage,
      clearCrashedCode: vi.fn(),
      handleCrash: vi.fn(),
      showMemoryLimitBanner: vi.fn(),
      onStartSucceeded: vi.fn(),
      onStartFailed: vi.fn(),
      cancelAutoRecover: vi.fn(),
      reset: vi.fn(),
      prepareManualRestart: vi.fn(),
      dispose: vi.fn(),
    } as unknown as CrashRecoveryController;

    const diagnosticsView = {
      renderDiagnostics: vi.fn(),
      handleFileProgress: vi.fn(),
      markChecking: vi.fn(),
      setOracleVerdict: vi.fn(),
      setStarterCode: vi.fn(),
      onContentChanged: vi.fn(),
      showLoadFailure: vi.fn(),
      hideLoadFailure: vi.fn(),
      handleCrashDiagnostics: vi.fn(),
      resetRunOk: vi.fn(),
      resetForStart: vi.fn(),
      resetForStop: vi.fn(),
      skipRunBarrier: vi.fn(),
      isFileProcessing: () => opts?.fileProcessing ?? false,
      dispose: vi.fn(),
    } as unknown as DiagnosticsView;

    const swBridge = {
      resetProgressState: vi.fn(),
      hasAssetProgress: () => opts?.assetProgress ?? false,
      getLastAssetFallback: () => null,
      clearLastAssetFallback: vi.fn(),
      dispose: vi.fn(),
    } as unknown as SwBridge;

    const onReleaseMemory = vi.fn();
    const onScheduleGoal = vi.fn();
    const persistSession = vi.fn();
    const events: string[] = [];
    const sentNotifications: Array<{ method: string; params: unknown }> = [];
    const notifyHandlers = new Map<string, (params: unknown) => void>();
    let resolveRestore!: () => void;
    const controller = createSessionController({
      t,
      memoryTier: opts?.memoryTier ?? 'standard',
      startEl,
      statementEl,
      getCode: () => code,
      setCodeSilently: (next) => {
        code = next;
        if (opts?.echoSilentChange) hooks.onSilentChange?.();
      },
      log: (m) => logs.push(m),
      setStatus: (s) => statuses.push(s),
      ...(opts?.setExtensionProgress !== undefined
        ? { setExtensionProgress: opts.setExtensionProgress }
        : {}),
      ...(opts?.syncExtensionsForCode !== undefined
        ? { syncExtensionsForCode: opts.syncExtensionsForCode }
        : {}),
      setProgress: vi.fn(),
      setGoalText: vi.fn(),
      getSelectedArch: () => opts?.arch ?? 'wasm32',
      getActiveExtensions: () => opts?.activeExtensions ?? [],
      getExtensionPacks: () => ({}),
      persistSession,
      restoreSavedExtensions: () => {
        if (opts?.restoreError !== undefined) return Promise.reject(opts.restoreError);
        return opts?.deferRestore
          ? new Promise<void>((resolve) => {
              events.push('restore:start');
              resolveRestore = () => {
                events.push('restore:end');
                resolve();
              };
            })
          : Promise.resolve().then(() => {
              events.push('restore');
            });
      },
      drainExtensionSelections: async () => {
        events.push('drain');
        if (opts?.drainError) throw new Error('storage quota exceeded');
      },
      swBridge,
      diagnosticsView,
      getCrashRecovery: () => crashRecovery,
      onBumpGoalSeq: vi.fn(),
      onResetGoalSupport: vi.fn(),
      onScheduleGoal,
      onUpdateStatement: vi.fn(),
      onReleaseMemory,
      ...(opts?.hiddenPrefix !== undefined ? { hiddenPrefix: opts.hiddenPrefix } : {}),
      ...(opts?.starterCode !== undefined ? { starterCode: opts.starterCode } : {}),
      createConnection: () =>
        ({
          listen: vi.fn(),
          onNotification: (method: string, cb: (params: unknown) => void) => {
            notifyHandlers.set(method, cb);
          },
          onRequest: vi.fn(),
          sendNotification: vi.fn((method: string, params: unknown) => {
            sentNotifications.push({ method, params });
          }),
          sendRequest: vi.fn(async () => ({})),
          dispose: vi.fn(),
        }) as never,
      createRuntime: async (runtimeOptions) => {
        events.push('runtime');
        capturedRuntime = runtimeOptions;
        onMemoryBytesCb = runtimeOptions.onMemoryBytes;
        onStatusCb = runtimeOptions.onStatus;
        runtimeOptions.onStatus({ state: 'loading' });
        if (opts?.runtimeThrow !== undefined) throw opts.runtimeThrow;
        if (opts?.deferRuntime) {
          await new Promise<void>((resolve) => {
            resolveRuntime = resolve;
          });
        }
        if (opts?.runtimeErrorStatus) {
          runtimeOptions.onStatus({ state: 'error', message: opts.runtimeErrorStatus });
        } else {
          runtimeOptions.onStatus({ state: 'ready' });
        }
        return {
          arch: runtimeOptions.arch,
          server: transport.server as never,
          sampleMemoryBytes: async () => {
            if (opts?.memorySampleError) throw new Error('sample failed');
            return 500_000_000;
          },
        };
      },
    });
    hooks.onSilentChange = () => controller.onContentChange();

    return {
      controller,
      crashRecovery,
      diagnosticsView,
      transport,
      sentNotifications,
      emitDiagnostics: (uri: string, diagnostics: unknown[]) =>
        notifyHandlers.get('textDocument/publishDiagnostics')?.({ uri, diagnostics }),
      startEl,
      resolveRestore: () => resolveRestore?.(),
      resolveRuntime: () => resolveRuntime?.(),
      events,
      logs,
      statuses,
      onReleaseMemory,
      onScheduleGoal,
      persistSession,
      setCodeValue: (v: string) => {
        code = v;
      },
      emitMemory: (b: number) => onMemoryBytesCb?.(b),
      emitErrorStatus: (msg: string) => onStatusCb?.({ state: 'error', message: msg }),
      emitMaxMemory: (bytes: number) => capturedRuntime?.onMaxMemoryBytes?.(bytes),
      emitMathlibPlan: (plan: { modules: number; chunks: number; heaviestImport?: string }) =>
        capturedRuntime?.onMathlibPlan?.(plan),
      emitWasm64Fallback: () => capturedRuntime?.onWasm64FallbackLog?.(),
      emitWasm64Loading: () => capturedRuntime?.onWasm64LoadingLog?.(),
      emitWasm64Stage: (stage: string) => capturedRuntime?.onWasm64Stage?.(stage),
      getCapturedRuntime: () => capturedRuntime,
      setRecoveryPending: (value: boolean) => {
        recoveryPending = value;
      },
      setCrashMessage: (value: string) => {
        crashMessage = value;
      },
      setCrashAt: (value: number) => {
        crashAt = value;
      },
    };
  };

  const hideDocument = () => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    document.dispatchEvent(new Event('visibilitychange'));
  };

  const showDocument = () => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    document.dispatchEvent(new Event('visibilitychange'));
  };

  describe('启动与生命周期', () => {
    it('启动时立即禁用启动按钮并在拉起运行时前排空扩展队列，避免刚启动就二次重启', async () => {
      const h = makeHarness(true, { deferRestore: true });
      const startPromise = h.controller.start();
      // 仍在 restoreSavedExtensions 等待阶段，按钮必须已禁用，且 runtime 尚未开始故 isActive() 为 false。
      expect(h.startEl.disabled).toBe(true);
      expect(h.controller.isActive()).toBe(false);
      h.resolveRestore();
      expect(await startPromise).toBe(true);
      expect(h.startEl.disabled).toBe(false);
      expect(h.events).toEqual(['restore:start', 'restore:end', 'drain', 'runtime']);
      h.controller.dispose();
    });

    it('启动中 isReadyOrStarting 为真，启动完成后暴露运行状态与内存快照', async () => {
      const h = makeHarness(true, { deferRuntime: true });
      const startPromise = h.controller.start();
      await flush();
      expect(h.controller.isReadyOrStarting()).toBe(true);
      expect(h.controller.isActive()).toBe(true);

      h.resolveRuntime();
      expect(await startPromise).toBe(true);
      expect(h.controller.isReady()).toBe(true);
      expect(h.controller.isReadyOrStarting()).toBe(true);
      expect(await h.controller.whenReady()).toBe(true);
      expect(h.controller.getRunStartedAt()).toBeGreaterThan(0);
      expect(h.controller.getLastEditAt()).toBeGreaterThan(0);
      expect(h.controller.getMemorySnapshot().maxBytes).toBe(4096 * MIB);

      h.controller.setArchCeiling('wasm64');
      expect(h.controller.getMemorySnapshot().maxBytes).toBe(16384 * MIB);
      h.controller.setProcessing(true);
      expect(h.controller.getMemorySnapshot().processing).toBe(true);
      h.controller.setProcessing(false);

      await expect(h.controller.request('workspace/symbol', { query: '' })).resolves.toEqual({});
      h.controller.dispose();
    });

    it('同一轮并发 start 复用同一个在途启动', async () => {
      const h = makeHarness(true, { deferRestore: true });
      const first = h.controller.start();
      const second = h.controller.start();
      expect(second).toBe(first);
      h.resolveRestore();
      expect(await first).toBe(true);
      h.controller.dispose();
    });

    it('stop() 在启动挂起时也会解除 disabled，避免引擎异常停止后按钮锁死', async () => {
      const h = makeHarness(true, { deferRuntime: true });
      const startPromise = h.controller.start();
      await flush();
      expect(h.startEl.disabled).toBe(true);

      h.controller.stop();
      expect(h.startEl.disabled).toBe(false);
      expect(h.startEl.textContent).toBe(t.start);

      h.resolveRuntime();
      expect(await startPromise).toBe(false);
      h.controller.dispose();
    });

    it('stop 后晚到的 runtime 句柄立即释放且异步回调不再写入状态与内存', async () => {
      const h = makeHarness(true, { deferRuntime: true });
      const startPromise = h.controller.start();
      await flush();

      h.controller.stop();
      const statusesAfterStop = [...h.statuses];
      const logsAfterStop = [...h.logs];

      h.resolveRuntime();
      expect(await startPromise).toBe(false);
      expect(h.transport.server.dispose).toHaveBeenCalledTimes(1);

      h.emitMemory(3900 * MIB);
      h.emitErrorStatus('late error');
      h.emitWasm64Stage('late-stage');
      h.emitMathlibPlan({ modules: 1, chunks: 1, heaviestImport: 'Mathlib' });

      expect(h.controller.getMemorySnapshot().peakBytes).toBe(0);
      expect(h.crashRecovery.handleCrash).not.toHaveBeenCalled();
      expect(h.onReleaseMemory).not.toHaveBeenCalled();
      expect(h.statuses).toEqual(statusesAfterStop);
      expect(h.logs).toEqual(logsAfterStop);
      h.controller.dispose();
    });

    it('stop 发生在 restore 期间时作废本轮启动并取消运行时拉起', async () => {
      const h = makeHarness(true, { deferRestore: true });
      const startPromise = h.controller.start();
      h.controller.stop();
      h.resolveRestore();
      expect(await startPromise).toBe(false);
      expect(h.events).toEqual(['restore:start', 'restore:end', 'drain']);
      h.controller.dispose();
    });

    it('低内存档停止后回到低内存提示文案', async () => {
      const h = makeHarness(true, { memoryTier: 'low' });
      expect(await h.controller.start()).toBe(true);
      h.controller.stop();
      expect(h.statuses.at(-1)).toBe(t.statusLowMemory);
      h.controller.dispose();
    });

    it('扩展热挂载重启跳过 drain 与 restore，避免重复下载/重入把按钮锁死', async () => {
      const h = makeHarness(true);
      expect(await h.controller.start()).toBe(true);
      expect(h.events.filter((event) => event === 'drain')).toHaveLength(1);
      expect(h.events.filter((event) => event === 'restore')).toHaveLength(1);

      await h.controller.restartForExtensions();
      // 扩展重启不应再次进入 drain 或 restore，否则会与调用方形成环、并重复下载大包。
      expect(h.events.filter((event) => event === 'drain')).toHaveLength(1);
      expect(h.events.filter((event) => event === 'restore')).toHaveLength(1);
      expect(h.events.filter((event) => event === 'runtime')).toHaveLength(2);
      expect(h.startEl.disabled).toBe(false);
      h.controller.dispose();
    });

    it('手动 restart 清理崩溃态后重新拉起运行时', async () => {
      const h = makeHarness(true);
      expect(await h.controller.start()).toBe(true);

      await h.controller.restart();
      expect(h.crashRecovery.prepareManualRestart).toHaveBeenCalledTimes(1);
      expect(h.diagnosticsView.resetRunOk).toHaveBeenCalledTimes(1);
      expect(h.events.filter((event) => event === 'runtime')).toHaveLength(2);
      h.controller.dispose();
    });

    it('onCrashTeardown 复位启动按钮、会话与诊断', async () => {
      const h = makeHarness(true);
      expect(await h.controller.start()).toBe(true);

      h.controller.onCrashTeardown();
      expect(h.controller.isReady()).toBe(false);
      expect(h.startEl.textContent).toBe(t.start);
      expect(h.startEl.disabled).toBe(false);
      expect(h.diagnosticsView.handleCrashDiagnostics).toHaveBeenCalledTimes(1);
      h.controller.dispose();
    });

    it('scheduleAutoStart 到点自动启动，cancelAutoStart 可撤销', async () => {
      vi.useFakeTimers();
      const h = makeHarness(true);
      h.controller.scheduleAutoStart();
      await vi.advanceTimersByTimeAsync(400);
      await flush();
      expect(h.events).toContain('runtime');
      h.controller.dispose();

      const second = makeHarness(true);
      second.controller.scheduleAutoStart();
      second.controller.cancelAutoStart();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(second.events).not.toContain('runtime');
      second.controller.dispose();
    });

    it('扩展队列抛错（如存储配额不足）也会复位 Start 按钮并回落失败态', async () => {
      const h = makeHarness(true, { drainError: true });
      expect(await h.controller.start()).toBe(false);
      expect(h.startEl.disabled).toBe(false);
      expect(h.crashRecovery.onStartFailed).toHaveBeenCalled();
      h.controller.dispose();
    });

    it('restore 抛错且期间已 stop 时忽略失败态写入', async () => {
      const h = makeHarness(true, { restoreError: new Error('opfs unavailable') });
      const startPromise = h.controller.start();
      h.controller.stop();
      expect(await startPromise).toBe(false);
      expect(h.crashRecovery.onStartFailed).not.toHaveBeenCalled();
      h.controller.dispose();
    });

    it('restore 抛出非 Error 时也会归属到失败态', async () => {
      const h = makeHarness(true, { restoreError: 'quota exhausted' });
      expect(await h.controller.start()).toBe(false);
      expect(h.crashRecovery.onStartFailed).toHaveBeenCalledTimes(1);
      expect(h.startEl.disabled).toBe(false);
      h.controller.dispose();
    });

    it('不支持跨源隔离时直接展示兼容性错误并拒绝 run', async () => {
      const { controller, diagnosticsView } = makeHarness(false);
      expect(await controller.start()).toBe(false);
      expect(diagnosticsView.showLoadFailure).toHaveBeenCalledWith(t.compatibilityError, true);
      await expect(controller.run('example : True := trivial')).rejects.toThrow(
        t.compatibilityError,
      );
      controller.dispose();
    });

    it('Service Worker 就绪且带 fresh 参数时清理运行时缓存', async () => {
      Object.defineProperty(navigator, 'serviceWorker', {
        configurable: true,
        value: { ready: Promise.resolve() },
      });
      history.replaceState({}, '', '/?fresh=1');
      const h = makeHarness(true);

      expect(await h.controller.start()).toBe(true);
      expect(clearRuntimeCache).toHaveBeenCalledTimes(1);
      expect(h.logs).toContain(t.logCacheCleared);
      h.controller.dispose();
    });
  });

  describe('内存守卫', () => {
    it('启动后响应 L1 内存预警、import 变更触发高水位回收、崩溃与手动重启', async () => {
      const h = makeHarness(true);
      expect(await h.controller.start()).toBe(true);
      expect(h.controller.isReady()).toBe(true);

      // wasm32 桌面档 4 GiB 上限 -> L1 75% (3072 MB) 触发预警日志；L2 85% (3482 MB) 后改 import 触发平滑重建。
      h.emitMemory(3100 * MIB);
      expect(h.logs.some((m) => m.includes('3100 / 4096 MB'))).toBe(true);

      h.setCodeValue('import Std\nexample : True := trivial');
      h.emitMemory(3550 * MIB);
      vi.useFakeTimers();
      h.controller.onContentChange();
      await vi.advanceTimersByTimeAsync(350);
      await flush();
      expect(h.logs.some((m) => m.includes('import'))).toBe(true);
      vi.useRealTimers();

      // 已就绪后再收到 error 状态交由 crashRecovery。
      h.emitErrorStatus('oom');
      expect(h.crashRecovery.handleCrash).toHaveBeenCalledWith('oom');

      // 达到硬阈值（94% ≈ 3850 MB）时立刻释放扩展包缓存。
      h.emitMemory(3900 * MIB);
      expect(h.onReleaseMemory).toHaveBeenCalledTimes(1);

      h.controller.stop();
      expect(h.controller.isReady()).toBe(false);
      h.controller.dispose();
    });

    it('启动途中触发内存硬限会立即复位 Start 按钮并允许重新启动', async () => {
      const h = makeHarness(true, { deferRuntime: true });
      const startPromise = h.controller.start();
      await flush();
      expect(h.startEl.disabled).toBe(true);

      // 热挂载解压峰值误触硬限：stop() 必须立刻把按钮从 disabled 复位。
      h.emitMemory(3900 * MIB);
      expect(h.startEl.disabled).toBe(false);
      expect(h.onReleaseMemory).toHaveBeenCalled();

      h.resolveRuntime();
      expect(await startPromise).toBe(false);
      expect(h.startEl.disabled).toBe(false);
      h.controller.dispose();
    });

    it('wasm64 档位下 1928MB 保持正常，超过 80% 阈值进入 warning', async () => {
      const h = makeHarness(true);
      expect(await h.controller.start()).toBe(true);
      h.controller.setArchCeiling('wasm64');

      h.emitMemory(1928 * MIB);
      expect(h.logs.some((m) => m.includes('预警水位'))).toBe(false);

      h.emitMemory(Math.ceil(16384 * 0.81) * MIB);
      expect(h.logs.some((m) => m.includes('预警水位'))).toBe(true);
      h.controller.dispose();
    });

    it('软限空闲后延迟回收并重建 Worker', async () => {
      const h = makeHarness(true);
      expect(await h.controller.start()).toBe(true);
      vi.useFakeTimers();

      h.controller.setProcessing(true);
      h.emitMemory(3550 * MIB);
      h.controller.setProcessing(false);
      await vi.advanceTimersByTimeAsync(20_000);
      await flush();

      expect(h.logs.some((m) => m.includes('软阈值'))).toBe(true);
      expect(h.events.filter((event) => event === 'runtime')).toHaveLength(2);
      vi.useRealTimers();
      h.controller.dispose();
    });

    it('文件处理中或尚未就绪时软限回收不打断会话', async () => {
      const busy = makeHarness(true, { fileProcessing: true });
      expect(await busy.controller.start()).toBe(true);
      vi.useFakeTimers();
      busy.controller.setProcessing(true);
      busy.emitMemory(3550 * MIB);
      busy.controller.setProcessing(false);
      await vi.advanceTimersByTimeAsync(20_000);
      expect(busy.controller.isReady()).toBe(true);
      vi.useRealTimers();
      busy.controller.dispose();

      const starting = makeHarness(true, { deferRuntime: true });
      const startPromise = starting.controller.start();
      await flush();
      vi.useFakeTimers();
      starting.controller.setProcessing(true);
      starting.emitMemory(3550 * MIB);
      starting.controller.setProcessing(false);
      await vi.advanceTimersByTimeAsync(20_000);
      vi.useRealTimers();
      starting.resolveRuntime();
      expect(await startPromise).toBe(true);
      starting.controller.dispose();
    });

    it('切到后台且峰值超过软限时释放扩展库并停止会话', async () => {
      const h = makeHarness(true);
      expect(await h.controller.start()).toBe(true);

      hideDocument();
      expect(h.onReleaseMemory).not.toHaveBeenCalled();

      h.emitMemory(3550 * MIB);
      hideDocument();
      expect(h.onReleaseMemory).toHaveBeenCalledTimes(1);
      expect(h.controller.isReady()).toBe(false);

      showDocument();
      h.controller.dispose();
    });

    it('启动途中切到后台只释放扩展库，不打断在途启动', async () => {
      const h = makeHarness(true, { deferRuntime: true });
      const startPromise = h.controller.start();
      await flush();

      h.emitMemory(3550 * MIB);
      hideDocument();
      expect(h.onReleaseMemory).toHaveBeenCalledTimes(1);
      expect(h.startEl.disabled).toBe(true);

      h.resolveRuntime();
      expect(await startPromise).toBe(true);
      h.controller.dispose();
    });

    it('轮询采样失败只记日志，不中断内存守卫', async () => {
      const h = makeHarness(true, { memorySampleError: true });
      expect(await h.controller.start()).toBe(true);
      vi.useFakeTimers();
      h.controller.setProcessing(true);
      await vi.advanceTimersByTimeAsync(4_000);
      await flush();

      expect(h.logs.some((m) => m.includes('sample failed'))).toBe(true);
      h.controller.setProcessing(false);
      vi.useRealTimers();
      h.controller.dispose();
    });

    it('未启动时钟轮询回退到浏览器堆采样', async () => {
      const h = makeHarness(true);
      vi.useFakeTimers();
      h.controller.setProcessing(true);
      await vi.advanceTimersByTimeAsync(4_000);
      await flush();
      expect(h.controller.isReady()).toBe(false);

      h.controller.setProcessing(false);
      vi.useRealTimers();
      h.controller.dispose();
    });

    it('资源加载已有进度时不重置进度条', async () => {
      const h = makeHarness(true, { assetProgress: true });
      expect(await h.controller.start()).toBe(true);
      h.controller.dispose();
    });

    it('运行器在就绪前报错时直接落错误状态', async () => {
      const h = makeHarness(true, { runtimeErrorStatus: 'extension mount failed' });
      expect(await h.controller.start()).toBe(true);
      expect(h.statuses.some((s) => s.includes('extension mount failed'))).toBe(true);
      h.controller.dispose();
    });
  });

  describe('Mathlib 预算与按需加载', () => {
    it('wasm32 按需扩展启动时透传 InitReal 与 TeachTactics onDemandImports', async () => {
      const h = makeHarness(true, {
        arch: 'wasm32',
        activeExtensions: ['init-real'],
        initialCode: 'import InitReal\n#check @InitReal',
      });
      expect(await h.controller.start()).toBe(true);
      expect(h.getCapturedRuntime()).toMatchObject({
        arch: 'wasm32',
        activeExtensions: ['init-real'],
        onDemandImports: ['InitReal'],
      });
      h.controller.dispose();
    });

    it('wasm64 挂载 Mathlib 时收紧内存护栏并在硬限时弹出释放扩展库恢复横幅', async () => {
      const h = makeHarness(true, {
        arch: 'wasm64',
        activeExtensions: ['std', 'mathlib'],
        initialCode: 'import Mathlib.Data.Set.Defs\nexample : True := trivial',
      });
      expect(await h.controller.start()).toBe(true);

      // 2769 MB（同时导入多组 Mathlib 战术常见峰值）在桌面 16 GiB 上限下不应触发预警或硬停机
      h.emitMemory(2769 * MIB);
      expect(h.logs.some((m) => m.includes('预警水位'))).toBe(false);
      expect(h.onReleaseMemory).not.toHaveBeenCalled();

      // 76% 超过 Mathlib 75% 预警线（标准 wasm64 为 80%）
      h.emitMemory(Math.ceil(16384 * 0.76) * MIB);
      expect(h.logs.some((m) => m.includes('预警水位'))).toBe(true);
      expect(h.statuses.some((s) => s.includes('内存预警'))).toBe(true);

      // 91% 超过 Mathlib 90% 硬限（标准 wasm64 为 97%），应保护性停止、归因具体重型 import 并展示恢复横幅
      h.emitMemory(Math.ceil(16384 * 0.91) * MIB);
      expect(h.onReleaseMemory).toHaveBeenCalledTimes(1);
      expect(h.crashRecovery.showMemoryLimitBanner).toHaveBeenCalledWith(
        t.memoryLimitTitle,
        expect.stringContaining('Mathlib.Data.Set.Defs'),
        true,
      );
      h.controller.dispose();
    });

    it('硬限归因优先使用运行器上报的最重 Mathlib import', async () => {
      const h = makeHarness(true, {
        arch: 'wasm64',
        activeExtensions: ['std', 'mathlib'],
        initialCode: 'import Mathlib.Data.Set.Defs\nexample : True := trivial',
      });
      expect(await h.controller.start()).toBe(true);
      h.emitMathlibPlan({
        modules: 12,
        chunks: 3,
        heaviestImport: 'Mathlib.Data.Set.Defs',
      });

      h.emitMemory(Math.ceil(16384 * 0.91) * MIB);
      expect(h.crashRecovery.showMemoryLimitBanner).toHaveBeenCalledWith(
        t.memoryLimitTitle,
        expect.stringContaining('Mathlib.Data.Set.Defs'),
        true,
      );
      h.controller.dispose();
    });

    it('wasm64 回调同步内存天花板、Mathlib 计划与阶段日志', async () => {
      const h = makeHarness(true, {
        arch: 'wasm64',
        activeExtensions: ['std', 'mathlib'],
        initialCode: 'import Mathlib.Data.Set.Defs\nexample : True := trivial',
      });
      expect(await h.controller.start()).toBe(true);

      h.emitMaxMemory(1024 * MIB);
      expect(h.controller.getMemorySnapshot().maxBytes).toBe(1024 * MIB);
      h.emitMaxMemory(0);

      h.emitMathlibPlan({ modules: 2, chunks: 1, heaviestImport: 'Mathlib.Data.Set.Defs' });
      h.emitMathlibPlan({ modules: 0, chunks: 0 });
      h.emitWasm64Fallback();
      h.emitWasm64Loading();
      h.emitWasm64Stage('decompress');

      expect(h.logs).toContain(t.runtimeWasm64NotPublished);
      expect(h.logs).toContain(t.logWasm64Loading);
      expect(h.logs).toContain(t.logWasm64Stage('decompress'));
      h.controller.dispose();
    });

    it('wasm64 挂载 Mathlib 时拦截全量伞形 import Mathlib 避免标签页 OOM', async () => {
      const h = makeHarness(true, {
        arch: 'wasm64',
        activeExtensions: ['std', 'mathlib'],
        initialCode: 'import Mathlib\nexample : True := trivial',
      });
      expect(await h.controller.start()).toBe(false);
      expect(h.events).not.toContain('runtime');
      expect(h.crashRecovery.showMemoryLimitBanner).toHaveBeenCalledWith(
        t.mathlibBudgetTitle,
        expect.stringContaining('Mathlib'),
        true,
      );
      h.controller.dispose();
    });

    it('编辑中新增伞形 Mathlib import 时拦截并提示预算错误', async () => {
      const h = makeHarness(true, {
        arch: 'wasm64',
        activeExtensions: ['std', 'mathlib'],
        initialCode: 'import Mathlib.Data.Set.Defs\nexample : True := trivial',
      });
      expect(await h.controller.start()).toBe(true);
      vi.useFakeTimers();

      h.setCodeValue('import Mathlib\nexample : True := trivial');
      h.controller.onContentChange();
      await vi.advanceTimersByTimeAsync(350);

      expect(h.statuses.at(-1)).toBe(t.mathlibBudgetTitle);
      expect(h.crashRecovery.showMemoryLimitBanner).toHaveBeenCalledWith(
        t.mathlibBudgetTitle,
        expect.stringContaining('Mathlib'),
        true,
      );
      vi.useRealTimers();
      h.controller.dispose();
    });

    it('伞形 Mathlib import 被拦截后，二次非 import 编辑仍保持拦截，回退 import 后恢复同步', async () => {
      const h = makeHarness(true, {
        arch: 'wasm64',
        activeExtensions: ['std', 'mathlib'],
        initialCode: 'import Mathlib.Data.Set.Defs\nexample : True := trivial',
      });
      expect(await h.controller.start()).toBe(true);
      vi.useFakeTimers();

      const didChanges = () =>
        h.sentNotifications.filter((n) => n.method === 'textDocument/didChange');

      h.setCodeValue('import Mathlib\nexample : True := trivial');
      h.controller.onContentChange();
      await vi.advanceTimersByTimeAsync(350);
      expect(didChanges()).toHaveLength(0);

      // 二次非 import 编辑不得绕过伞形拦截把 import Mathlib 发往活跃 worker
      h.setCodeValue('import Mathlib\nexample : True := by trivial');
      h.controller.onContentChange();
      await vi.advanceTimersByTimeAsync(350);
      expect(didChanges()).toHaveLength(0);
      expect(h.crashRecovery.showMemoryLimitBanner).toHaveBeenCalledTimes(2);

      // 回退回原先已同步的合法 import 后正常发送 didChange，不触发多余重启
      h.setCodeValue('import Mathlib.Data.Set.Defs\nexample : True := by trivial');
      h.controller.onContentChange();
      await vi.advanceTimersByTimeAsync(350);
      expect(didChanges()).toHaveLength(1);
      expect(didChanges()[0]?.params).toMatchObject({
        contentChanges: [{ text: 'import Mathlib.Data.Set.Defs\nexample : True := by trivial' }],
      });

      vi.useRealTimers();
      h.controller.dispose();
    });

    it('预算超限按原因给出模块数、字节数与存储明细', async () => {
      const moduleHeavy = makeHarness(true, {
        arch: 'wasm64',
        runtimeThrow: new MathlibBudgetExceededError({
          allowed: false,
          reason: 'too-many-modules',
          moduleCount: 12,
          maxModules: 6,
          estimatedBytes: 600 * MIB,
          maxBytes: 512 * MIB,
          heaviestImport: { module: 'Mathlib.Tactic.Ring', modules: 2, estimatedBytes: 200 * MIB },
        }),
      });
      expect(await moduleHeavy.controller.start()).toBe(false);
      expect(moduleHeavy.crashRecovery.showMemoryLimitBanner).toHaveBeenCalledWith(
        t.mathlibBudgetTitle,
        t.mathlibClosureTooLarge(12, 6, '600', '512', 'Mathlib.Tactic.Ring'),
        false,
      );
      moduleHeavy.controller.dispose();

      const rawHeavy = makeHarness(true, {
        arch: 'wasm64',
        runtimeThrow: new MathlibBudgetExceededError({
          allowed: false,
          reason: 'raw-bytes-exceeded',
          moduleCount: 3,
          maxModules: 6,
          estimatedBytes: 900 * MIB,
          maxBytes: 512 * MIB,
        }),
      });
      expect(await rawHeavy.controller.start()).toBe(false);
      expect(rawHeavy.crashRecovery.showMemoryLimitBanner).toHaveBeenCalledWith(
        t.mathlibBudgetTitle,
        t.mathlibClosureTooLarge(3, 6, '900', '512', undefined),
        false,
      );
      rawHeavy.controller.dispose();

      const rawHeavyUnboundedModules = makeHarness(true, {
        arch: 'wasm64',
        runtimeThrow: new MathlibBudgetExceededError({
          allowed: false,
          reason: 'raw-bytes-exceeded',
          moduleCount: 4000,
          maxModules: Number.POSITIVE_INFINITY,
          estimatedBytes: 1300 * MIB,
          maxBytes: 1200 * MIB,
        }),
      });
      expect(await rawHeavyUnboundedModules.controller.start()).toBe(false);
      expect(rawHeavyUnboundedModules.crashRecovery.showMemoryLimitBanner).toHaveBeenCalledWith(
        t.mathlibBudgetTitle,
        t.mathlibClosureTooLarge(4000, 4000, '1300', '1200', undefined),
        false,
      );
      rawHeavyUnboundedModules.controller.dispose();

      const storageLow = makeHarness(true, {
        arch: 'wasm64',
        runtimeThrow: new MathlibBudgetExceededError({
          allowed: false,
          reason: 'insufficient-storage',
          moduleCount: 3,
          maxModules: 6,
          estimatedBytes: 100 * MIB,
          maxBytes: 512 * MIB,
          requiredStorageBytes: 400 * MIB,
          availableStorageBytes: 100 * MIB,
        }),
      });
      expect(await storageLow.controller.start()).toBe(false);
      expect(storageLow.crashRecovery.showMemoryLimitBanner).toHaveBeenCalledWith(
        t.mathlibBudgetTitle,
        t.mathlibStorageLow('400', '100'),
        false,
      );
      storageLow.controller.dispose();

      const storageUnknown = makeHarness(true, {
        arch: 'wasm64',
        runtimeThrow: new MathlibBudgetExceededError({
          allowed: false,
          reason: 'insufficient-storage',
          moduleCount: 3,
          maxModules: 6,
          estimatedBytes: 100 * MIB,
          maxBytes: 512 * MIB,
        }),
      });
      expect(await storageUnknown.controller.start()).toBe(false);
      expect(storageUnknown.crashRecovery.showMemoryLimitBanner).toHaveBeenCalledWith(
        t.mathlibBudgetTitle,
        t.mathlibStorageLow('0', '0'),
        false,
      );
      storageUnknown.controller.dispose();

      const unknownReason = makeHarness(true, {
        arch: 'wasm64',
        runtimeThrow: new MathlibBudgetExceededError({
          allowed: false,
          reason: 'ok',
          moduleCount: 0,
          maxModules: 6,
          estimatedBytes: 0,
          maxBytes: 512 * MIB,
        }),
      });
      expect(await unknownReason.controller.start()).toBe(false);
      expect(unknownReason.crashRecovery.showMemoryLimitBanner).toHaveBeenCalledWith(
        t.mathlibBudgetTitle,
        t.mathlibBudgetTitle,
        false,
      );
      unknownReason.controller.dispose();
    });

    it('运行时抛出非 Error 值时按 Worker 错误格式化', async () => {
      const h = makeHarness(true, { runtimeThrow: 'wasm init aborted' });
      expect(await h.controller.start()).toBe(false);
      expect(h.crashRecovery.onStartFailed).toHaveBeenCalledWith(
        expect.stringContaining('wasm init aborted'),
        'wasm init aborted',
      );
      h.controller.dispose();
    });

    it('运行时抛出 Error 时带上错误名与信息', async () => {
      const h = makeHarness(true, { runtimeThrow: new RangeError('memory page denied') });
      expect(await h.controller.start()).toBe(false);
      expect(h.crashRecovery.onStartFailed).toHaveBeenCalledWith(
        'RangeError: memory page denied',
        expect.any(RangeError),
      );
      h.controller.dispose();
    });
  });

  describe('内容同步', () => {
    it('内容变化并同步到 Lean 后立即通知 diagnosticsView 进入检查态并重新调度 Goal', async () => {
      const h = makeHarness(true);
      expect(await h.controller.start()).toBe(true);
      vi.useFakeTimers();
      h.onScheduleGoal.mockClear();
      h.setCodeValue('theorem demo : True := by\n  trivial');
      h.controller.onContentChange();
      await vi.advanceTimersByTimeAsync(350);
      expect(h.diagnosticsView.markChecking).toHaveBeenCalledTimes(1);
      expect(h.onScheduleGoal).toHaveBeenCalledWith(0);
      vi.useRealTimers();
      h.controller.dispose();
    });

    it('未启动时的内容变化与 flushChange 直接忽略', async () => {
      const h = makeHarness(true);
      vi.useFakeTimers();
      h.controller.onContentChange();
      h.controller.flushChange();
      await vi.advanceTimersByTimeAsync(350);
      expect(h.diagnosticsView.markChecking).not.toHaveBeenCalled();
      vi.useRealTimers();
      h.controller.dispose();
    });

    it('flushChange 立即下发待同步改动，不必等待防抖', async () => {
      const h = makeHarness(true);
      expect(await h.controller.start()).toBe(true);
      h.setCodeValue('theorem fast : True := trivial');

      h.controller.onContentChange();
      h.controller.flushChange();

      expect(h.sentNotifications.some((n) => n.method === 'textDocument/didChange')).toBe(true);
      expect(h.diagnosticsView.markChecking).toHaveBeenCalledTimes(1);
      h.controller.dispose();
    });

    it('普通架构下 import 变化只同步内容，不触发内存回收', async () => {
      const h = makeHarness(true);
      expect(await h.controller.start()).toBe(true);
      vi.useFakeTimers();

      h.setCodeValue('import Std\nexample : True := trivial');
      h.controller.onContentChange();
      await vi.advanceTimersByTimeAsync(350);

      expect(h.events.filter((event) => event === 'runtime')).toHaveLength(1);
      vi.useRealTimers();
      h.controller.dispose();
    });

    it('切换或移除 Mathlib import 时主动重建 Worker 清理旧 MEMFS 挂载（不依赖 Chromium 内存 API）', async () => {
      const h = makeHarness(true, {
        arch: 'wasm64',
        activeExtensions: ['std', 'mathlib'],
        initialCode: 'import Mathlib.Data.Set.Defs\nexample : True := trivial',
      });
      expect(await h.controller.start()).toBe(true);
      expect(h.events.filter((e) => e === 'runtime')).toHaveLength(1);

      h.setCodeValue('import Mathlib.Tactic.SimpRw\nexample : True := trivial');
      vi.useFakeTimers();
      h.controller.onContentChange();
      await vi.advanceTimersByTimeAsync(350);
      await flush();
      expect(h.logs.some((m) => m.includes('MEMFS') && m.includes('Mathlib.Data.Set.Defs'))).toBe(
        true,
      );
      expect(h.events.filter((e) => e === 'runtime')).toHaveLength(2);
      vi.useRealTimers();
      h.controller.dispose();
    });

    it('静默回写源码时不重复触发防抖同步', async () => {
      const h = makeHarness(true, { echoSilentChange: true });
      expect(await h.controller.start()).toBe(true);

      await h.controller.run('theorem silent : True := trivial');
      expect(h.diagnosticsView.onContentChanged).toHaveBeenCalled();
      h.controller.dispose();
    });

    it('启用 hiddenPrefix 时把隐藏前导拼接发给 LSP，回映诊断行号且不污染用户源码', async () => {
      const h = makeHarness(true, {
        hiddenPrefix: 'def hiddenOne : Nat := 1\ndef hiddenTwo : Nat := 2',
      });
      expect(await h.controller.start()).toBe(true);
      const didOpen = h.sentNotifications.find((n) => n.method === 'textDocument/didOpen');
      expect((didOpen?.params as { textDocument: { text: string } }).textDocument.text).toBe(
        'def hiddenOne : Nat := 1\ndef hiddenTwo : Nat := 2\nexample : True := trivial',
      );
      h.emitDiagnostics('file:///workspace/Main.lean', [
        {
          severity: 1,
          message: 'err in user line',
          range: { start: { line: 2, character: 0 }, end: { line: 2, character: 7 } },
        },
      ]);
      expect(h.diagnosticsView.renderDiagnostics).toHaveBeenCalledWith({
        uri: 'file:///workspace/Main.lean',
        diagnostics: [
          expect.objectContaining({
            range: { start: { line: 0, character: 0 }, end: { line: 0, character: 7 } },
          }),
        ],
      });
      await h.controller.run('theorem t : True := trivial');
      h.controller.dispose();
    });
  });

  describe('run 入口守卫', () => {
    it('崩溃恢复中拒绝运行并复用崩溃信息', async () => {
      const h = makeHarness(true, { recoveryPending: true });
      h.setCrashMessage('');
      await expect(h.controller.run('example : True := trivial')).rejects.toThrow(
        'Lean process crashed',
      );

      h.setCrashMessage('worker died');
      await expect(h.controller.run('example : True := trivial')).rejects.toThrow('worker died');
      h.controller.dispose();
    });

    it('启动失败后拒绝运行并复用启动错误', async () => {
      const h = makeHarness(true, { drainError: true });
      expect(await h.controller.start()).toBe(false);
      await expect(h.controller.run('example : True := trivial')).rejects.toThrow(
        'storage quota exceeded',
      );
      h.controller.dispose();
    });

    it('运行期间发生崩溃时作废本次诊断结果', async () => {
      const h = makeHarness(true);
      expect(await h.controller.start()).toBe(true);
      h.setCrashAt(1_000);
      h.setCrashMessage('');

      const pending = h.controller.run('theorem torn : True := trivial');
      h.setCrashAt(2_000);
      await expect(pending).rejects.toThrow('Lean process crashed');

      h.setCrashAt(1_000);
      h.setCrashMessage('worker died');
      const second = h.controller.run('theorem torn2 : True := trivial');
      h.setCrashAt(2_000);
      await expect(second).rejects.toThrow('worker died');
      h.controller.dispose();
    });
  });

  describe('VerificationOracle 防抖竞态与隐藏前导隔离', () => {
    it('实时编辑内容与最近一次提交快照不一致时清空 oracle 裁决，不以旧 suffixStartLine 误判', async () => {
      const starter = 'theorem t : True := by\n  sorry\n';
      const solved = 'theorem t : True := by\n  trivial\n';
      const h = makeHarness(true, { starterCode: starter, initialCode: solved });
      expect(await h.controller.start()).toBe(true);

      // 模拟用户在 350ms 防抖窗口内修改了编辑器代码（尚未 syncEditorChange）
      h.setCodeValue('theorem t : True := by\n  sorry\n');
      h.emitDiagnostics('file:///workspace/Main.lean', [
        {
          severity: 3,
          message: "'t' does not depend on any axioms",
          range: { start: { line: 6, character: 0 }, end: { line: 6, character: 10 } },
        },
      ]);

      expect(h.diagnosticsView.setOracleVerdict).toHaveBeenLastCalledWith(null);
      h.controller.dispose();
    });

    it('hiddenPrefix 含 macro/set_option 时不误伤干净用户代码的指令检查', async () => {
      const starter = 'theorem t : True := by\n  sorry\n';
      const solved = 'theorem t : True := by\n  trivial\n';
      const hiddenPrefix = 'set_option hygiene false in\nmacro "m_nop" : tactic => `(tactic| skip)';
      const h = makeHarness(true, {
        starterCode: starter,
        hiddenPrefix,
        initialCode: solved,
      });
      expect(await h.controller.start()).toBe(true);

      // prefix = 2 lines, solved = 2 lines, suffix starts at line 4, #print axioms at line 8
      h.emitDiagnostics('file:///workspace/Main.lean', [
        {
          severity: 3,
          message: "'t' does not depend on any axioms",
          range: { start: { line: 8, character: 0 }, end: { line: 8, character: 10 } },
        },
      ]);

      expect(h.diagnosticsView.setOracleVerdict).toHaveBeenLastCalledWith(
        expect.objectContaining({ ok: true, reason: 'verified' }),
      );
      h.controller.dispose();
    });
  });

  describe('wasm64 按需 Mathlib 与镜像进度展示', () => {
    it('onMathlibPlan / onWasm64Stage / onAssetProgress 更新顶部状态胶囊与进度条', async () => {
      const h = makeHarness(true, { arch: 'wasm64' });
      expect(await h.controller.start()).toBe(true);
      const captured = h.getCapturedRuntime();
      expect(captured?.onAssetProgress).toBeTypeOf('function');
      h.emitMathlibPlan({ modules: 12, chunks: 4 });
      h.emitWasm64Stage('lean-mathlib-full-64-01.pack.zst.bin');
      captured?.onAssetProgress?.({
        assetName: 'lean-mathlib-full-64-01.pack.zst.bin',
        loaded: 512 * 1024,
        total: 1024 * 1024,
        source: 'mirror',
      });
      expect(h.statuses.some((s) => s.includes('Mathlib (1/4)'))).toBe(true);
      expect(h.statuses.some((s) => s.includes('魔搭'))).toBe(true);
      h.controller.dispose();
    });

    it('区分 wasm64 冷启动核心下载、内核编译与缓存命中快启状态文案', async () => {
      const h = makeHarness(true, { arch: 'wasm64' });
      expect(await h.controller.start()).toBe(true);
      const captured = h.getCapturedRuntime();

      // 冷启动：核心资产阶段 -> 核心下载进度 -> 编译内核
      h.emitWasm64Stage('lean-lsp.wasm.zst');
      expect(h.statuses.at(-1)).toBe(t.statusWasm64Downloading);

      captured?.onAssetProgress?.({
        assetName: 'lean-init-64-00.pack.zst.bin',
        loaded: 2 * 1024 * 1024,
        total: 10 * 1024 * 1024,
        source: 'mirror',
      });
      expect(h.statuses.at(-1)).toBe(
        t.statusWasm64DownloadingProgress(t.statusChunks('2.0', '10.0'), t.assetSourceMirror),
      );

      h.emitWasm64Stage('compile');
      expect(h.statuses.at(-1)).toBe(t.statusWasm64Compiling);

      // 缓存命中快启：cache-hit -> compile 复用缓存文案
      h.emitWasm64Stage('cache-hit');
      expect(h.logs).toContain(t.logWasm64Stage('cache-hit'));
      expect(h.statuses.at(-1)).toBe(t.statusWasm64Cached);

      h.emitWasm64Stage('compile');
      expect(h.statuses.at(-1)).toBe(t.statusWasm64CompilingCached);

      // stop() 后重新启动必须复位 cache-hit 标记，避免下一次冷启动误显示缓存文案
      h.controller.stop();
      expect(await h.controller.start()).toBe(true);
      h.emitWasm64Stage('compile');
      expect(h.statuses.at(-1)).toBe(t.statusWasm64Compiling);

      // 直接收到 compile-cached 也应显示缓存加载文案
      h.emitWasm64Stage('compile-cached');
      expect(h.logs).toContain(t.logWasm64Stage('compile-cached'));
      expect(h.statuses.at(-1)).toBe(t.statusWasm64CompilingCached);

      h.controller.dispose();
    });

    it('stop、启动失败与崩溃回收仅清理由本控制器写入的 Mathlib 扩展进度，不误清外部并发进度', async () => {
      const extSlots: Array<string | null> = [];
      const h = makeHarness(true, {
        arch: 'wasm64',
        setExtensionProgress: (text) => extSlots.push(text),
      });
      // 未写入过 Mathlib 进度时，stop() 不应误发 null 清除 extension-controller 的槽位
      h.controller.stop();
      expect(extSlots).toEqual([]);

      expect(await h.controller.start()).toBe(true);
      h.emitMathlibPlan({ modules: 8, chunks: 2 });
      expect(extSlots.at(-1)).toContain('Mathlib (0/2)');
      h.controller.stop();
      expect(extSlots.at(-1)).toBeNull();

      // 启动完成且未收到 compile 阶段时也会清理本控制器写入的 Mathlib 进度
      extSlots.length = 0;
      const h2 = makeHarness(true, {
        arch: 'wasm64',
        deferRuntime: true,
        setExtensionProgress: (text) => extSlots.push(text),
      });
      const startP = h2.controller.start();
      await vi.waitFor(() => expect(h2.getCapturedRuntime()).toBeDefined());
      h2.emitMathlibPlan({ modules: 4, chunks: 1 });
      expect(extSlots.at(-1)).toContain('Mathlib (0/1)');
      h2.resolveRuntime();
      expect(await startP).toBe(true);
      expect(extSlots.at(-1)).toBeNull();

      // onCrashTeardown 清理 Mathlib 进度并复位 switchingArch，后续 stop() 不回显切换中
      h2.emitMathlibPlan({ modules: 4, chunks: 1 });
      h2.controller.prepareForArchSwitch();
      expect(h2.startEl.disabled).toBe(true);
      expect(h2.startEl.textContent).toBe(t.switchingRuntime);
      h2.controller.onCrashTeardown();
      expect(extSlots.at(-1)).toBeNull();
      expect(h2.startEl.disabled).toBe(false);
      expect(h2.startEl.textContent).toBe(t.start);
      h2.controller.stop();
      expect(h2.startEl.textContent).toBe(t.start);

      h.controller.dispose();
      h2.controller.dispose();
    });

    it('cancelArchSwitch 在架构切换下载失败后恢复按钮可点击态与文案', async () => {
      const h = makeHarness(true, { arch: 'wasm32' });
      expect(await h.controller.start()).toBe(true);
      h.controller.prepareForArchSwitch();
      expect(h.startEl.disabled).toBe(true);
      expect(h.startEl.textContent).toBe(t.switchingRuntime);

      h.controller.cancelArchSwitch();
      expect(h.startEl.disabled).toBe(false);
      expect(h.startEl.textContent).toBe(t.stop);

      h.controller.stop();
      h.controller.prepareForArchSwitch();
      h.controller.cancelArchSwitch();
      expect(h.startEl.disabled).toBe(false);
      expect(h.startEl.textContent).toBe(t.start);
      h.controller.dispose();
    });

    it('syncEditorChange 等待 syncExtensionsForCode 并用 startToken 拦截陈旧重启', async () => {
      let resolveSync: ((mounted: boolean) => void) | undefined;
      const syncSpy = vi.fn(
        () =>
          new Promise<boolean>((resolve) => {
            resolveSync = resolve;
          }),
      );
      const h = makeHarness(true, {
        arch: 'wasm32',
        initialCode: 'example : True := trivial',
        syncExtensionsForCode: syncSpy,
      });
      const startP = h.controller.start();
      await vi.waitFor(() => expect(syncSpy).toHaveBeenCalledTimes(1));
      resolveSync?.(false);
      expect(await startP).toBe(true);

      const didChangeBefore = h.sentNotifications.filter(
        (n) => n.method === 'textDocument/didChange',
      ).length;
      h.setCodeValue('import Std\nexample : True := trivial');
      h.controller.onContentChange();
      h.controller.flushChange();
      expect(syncSpy).toHaveBeenCalledTimes(2);
      expect(h.sentNotifications.filter((n) => n.method === 'textDocument/didChange').length).toBe(
        didChangeBefore,
      );

      const staleResolve = resolveSync;
      h.controller.stop();
      const restartP = h.controller.start();
      await vi.waitFor(() => expect(syncSpy).toHaveBeenCalledTimes(3));
      resolveSync?.(false);
      expect(await restartP).toBe(true);
      const eventsBefore = h.events.length;
      staleResolve?.(true);
      await Promise.resolve();
      await Promise.resolve();
      expect(h.events.length).toBe(eventsBefore);

      h.setCodeValue('import Std\nimport Init.Data.List\nexample : True := trivial');
      h.controller.onContentChange();
      h.controller.flushChange();
      await vi.waitFor(() => expect(syncSpy).toHaveBeenCalledTimes(4));
      const beforeSettle = h.sentNotifications.filter(
        (n) => n.method === 'textDocument/didChange',
      ).length;
      resolveSync?.(false);
      await vi.waitFor(() =>
        expect(
          h.sentNotifications.filter((n) => n.method === 'textDocument/didChange').length,
        ).toBe(beforeSettle + 1),
      );

      h.controller.dispose();
    });

    it('syncExtensionsForCode 返回 false 后应推进 lastSyncedImports 避免后续编辑反复触发，且不吞掉并发新增 import', async () => {
      let resolveSync: (mounted: boolean) => void = () => {};
      const syncSpy = vi.fn(
        () =>
          new Promise<boolean>((resolve) => {
            resolveSync = resolve;
          }),
      );
      const h = makeHarness(true, { syncExtensionsForCode: syncSpy });
      const startP = h.controller.start();
      await vi.waitFor(() => expect(syncSpy).toHaveBeenCalledTimes(1));
      resolveSync?.(false);
      expect(await startP).toBe(true);

      // 首次新增 import，但 syncExtensionsForCode 返回 false（例如无需新挂载或拉取失败）
      h.setCodeValue('import Std\nexample : True := trivial');
      h.controller.onContentChange();
      h.controller.flushChange();
      await vi.waitFor(() => expect(syncSpy).toHaveBeenCalledTimes(2));

      // 仍在同步期间用户改了正文（未改 import），结算后应推进 lastSyncedImports = nextImports
      const beforeSettle = h.sentNotifications.filter(
        (n) => n.method === 'textDocument/didChange',
      ).length;
      resolveSync?.(false);
      await vi.waitFor(() =>
        expect(
          h.sentNotifications.filter((n) => n.method === 'textDocument/didChange').length,
        ).toBe(beforeSettle + 1),
      );

      // 后续仅改证明正文，不应再重复触发 syncExtensionsForCode
      h.setCodeValue('import Std\nexample : True := by trivial');
      h.controller.onContentChange();
      h.controller.flushChange();
      expect(syncSpy).toHaveBeenCalledTimes(2);

      // 再次测试：syncExtensionsForCode 挂起期间用户输入了新的 import，不能被吞掉
      h.setCodeValue('import Std\nimport Batteries\nexample : True := by trivial');
      h.controller.onContentChange();
      h.controller.flushChange();
      await vi.waitFor(() => expect(syncSpy).toHaveBeenCalledTimes(3));
      h.setCodeValue('import Std\nimport Batteries\nimport Aesop\nexample : True := by trivial');
      resolveSync?.(false);
      await vi.waitFor(() =>
        expect(
          h.sentNotifications.filter((n) => n.method === 'textDocument/didChange').length,
        ).toBe(beforeSettle + 3),
      );

      // 下一次编辑仍能检测到并发新增的 import Aesop
      h.setCodeValue('import Std\nimport Batteries\nimport Aesop\nexample : True := trivial');
      h.controller.onContentChange();
      h.controller.flushChange();
      await vi.waitFor(() => expect(syncSpy).toHaveBeenCalledTimes(4));
      resolveSync?.(false);

      h.controller.dispose();
    });

    it('统一聚合魔搭与 R2/CDN 进度并避免小包回退误显示全量总大小，且节流防闪烁', async () => {
      vi.useFakeTimers();
      try {
        const h = makeHarness(true, {
          arch: 'wasm64',
          deferRuntime: true,
        });
        const startP = h.controller.start();
        await vi.waitFor(() => expect(h.getCapturedRuntime()).toBeDefined());
        const captured = h.getCapturedRuntime();

        // 1. 仅单个 9.3 MB 小包走 R2 回退时，分母应为实际 9.3 MB 而非全量 105.5 MB
        const mib = 1024 * 1024;
        h.controller.reportCoreAssetProgress({
          assetName: 'lean-small-fallback.pack',
          loaded: 3 * mib,
          total: 9.3 * mib,
          source: 'r2',
        });
        expect(h.statuses.at(-1)).toBe(
          t.statusWasm64DownloadingProgress(t.statusChunks('3.0', '9.3'), t.assetSourceCdn),
        );

        // 2. 魔搭极速连续推送多个进度块（<150ms 内）会被节流合并，避免 UI 闪烁
        const countBeforeBurst = h.statuses.length;
        captured?.onAssetProgress?.({
          assetName: 'lean-core-mirror.pack',
          loaded: 5 * mib,
          total: 20 * mib,
          source: 'mirror',
        });
        captured?.onAssetProgress?.({
          assetName: 'lean-core-mirror.pack',
          loaded: 12 * mib,
          total: 20 * mib,
          source: 'mirror',
        });
        expect(h.statuses.length).toBe(countBeforeBurst);

        // 150ms 节流窗口到期后，一次性刷出魔搭 + CDN 聚合进度
        vi.advanceTimersByTime(150);
        expect(h.statuses.length).toBe(countBeforeBurst + 1);
        expect(h.statuses.at(-1)).toBe(
          t.statusWasm64DownloadingProgress(
            t.statusChunks('15.0', '29.3'),
            `${t.assetSourceMirror} + ${t.assetSourceCdn}`,
          ),
        );

        // 3. 所有资产下载完成时立即刷新（不等待节流窗口）
        h.controller.reportCoreAssetProgress({
          assetName: 'lean-small-fallback.pack',
          loaded: 9.3 * mib,
          total: 9.3 * mib,
          source: 'r2',
        });
        captured?.onAssetProgress?.({
          assetName: 'lean-core-mirror.pack',
          loaded: 20 * mib,
          total: 20 * mib,
          source: 'mirror',
        });
        expect(h.statuses.at(-1)).toBe(
          t.statusWasm64DownloadingProgress(
            t.statusChunks('29.3', '29.3'),
            `${t.assetSourceMirror} + ${t.assetSourceCdn}`,
          ),
        );

        h.resolveRuntime();
        expect(await startP).toBe(true);
        h.controller.dispose();
      } finally {
        vi.useRealTimers();
      }
    });

    it('onContentChange 不得取消节流窗口内待刷新的核心资产下载进度定时器', async () => {
      vi.useFakeTimers();
      try {
        const h = makeHarness(true, {
          arch: 'wasm64',
          deferRuntime: true,
        });
        const startP = h.controller.start();
        await vi.waitFor(() => expect(h.getCapturedRuntime()).toBeDefined());
        const mib = 1024 * 1024;

        // 首次进度立即渲染
        h.controller.reportCoreAssetProgress({
          assetName: 'lean-core-mirror.pack',
          loaded: 2 * mib,
          total: 20 * mib,
          source: 'mirror',
        });
        const countAfterFirst = h.statuses.length;

        // 节流窗口内到达新进度，排入 150ms 延迟刷新定时器
        vi.advanceTimersByTime(20);
        h.controller.reportCoreAssetProgress({
          assetName: 'lean-core-mirror.pack',
          loaded: 10 * mib,
          total: 20 * mib,
          source: 'mirror',
        });
        expect(h.statuses.length).toBe(countAfterFirst);

        // 节流期内用户编辑代码，不得取消待刷新的下载进度定时器
        h.controller.onContentChange();

        vi.advanceTimersByTime(150);
        expect(h.statuses.length).toBeGreaterThan(countAfterFirst);
        expect(h.statuses.at(-1)).toBe(
          t.statusWasm64DownloadingProgress(t.statusChunks('10.0', '20.0'), t.assetSourceMirror),
        );

        h.resolveRuntime();
        expect(await startP).toBe(true);
        h.controller.dispose();
      } finally {
        vi.useRealTimers();
      }
    });

    it('dispose 作废在途启动、取消待刷新进度定时器并在 stop 前保留 persistSession 顺序', async () => {
      vi.useFakeTimers();
      try {
        const h = makeHarness(true, {
          arch: 'wasm64',
          deferRuntime: true,
        });
        const startP = h.controller.start();
        await vi.waitFor(() => expect(h.getCapturedRuntime()).toBeDefined());
        const mib = 1024 * 1024;

        h.controller.reportCoreAssetProgress({
          assetName: 'lean-core-mirror.pack',
          loaded: 2 * mib,
          total: 20 * mib,
          source: 'mirror',
        });
        vi.advanceTimersByTime(20);
        h.controller.reportCoreAssetProgress({
          assetName: 'lean-core-mirror.pack',
          loaded: 10 * mib,
          total: 20 * mib,
          source: 'mirror',
        });

        const statusCountBeforeDispose = h.statuses.length;
        h.persistSession.mockClear();

        h.controller.dispose();

        // unload 时在 session.stop() 之前保留会话持久化标记
        expect(h.persistSession).toHaveBeenCalledTimes(1);
        expect(h.persistSession).toHaveBeenLastCalledWith(true);

        // 推进节流计时器：dispose 后不得触发陈旧的下载进度状态刷新
        vi.advanceTimersByTime(500);
        expect(h.statuses.length).toBe(statusCountBeforeDispose);

        // 在途 createRuntime 在 dispose 之后才返回：应判定为过期并释放迟到句柄，不得提交会话
        h.resolveRuntime();
        expect(await startP).toBe(false);
        expect(h.transport.server.dispose).toHaveBeenCalledTimes(1);
        expect(h.persistSession).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
