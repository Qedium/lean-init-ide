import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LeanRuntimeArch } from '../../site/device';
import { zh } from '../../i18n/zh';
import type { RuntimeExtensionId } from '../../runtime/runtime-extensions';
import type { CrashRecoveryController } from './crash-recovery';
import type { DiagnosticsView } from './diagnostics-view';
import { createSessionController } from './session-controller';
import type { SwBridge } from './sw-bridge';

const flush = async () => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
};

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
  });

  const makeHarness = (
    crossOriginIsolated = true,
    opts?: {
      deferRestore?: boolean;
      deferRuntime?: boolean;
      drainError?: boolean;
      hiddenPrefix?: string;
      arch?: LeanRuntimeArch;
      activeExtensions?: RuntimeExtensionId[];
      initialCode?: string;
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

    const crashRecovery = {
      isRecoveryPending: () => false,
      getLastCrashAt: () => 0,
      getLastCrashMessage: () => '',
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
      onContentChanged: vi.fn(),
      showLoadFailure: vi.fn(),
      hideLoadFailure: vi.fn(),
      handleCrashDiagnostics: vi.fn(),
      resetRunOk: vi.fn(),
      resetForStart: vi.fn(),
      resetForStop: vi.fn(),
      skipRunBarrier: vi.fn(),
      isFileProcessing: () => false,
      dispose: vi.fn(),
    } as unknown as DiagnosticsView;

    const swBridge = {
      resetProgressState: vi.fn(),
      hasAssetProgress: () => false,
      getLastAssetFallback: () => null,
      clearLastAssetFallback: vi.fn(),
      dispose: vi.fn(),
    } as unknown as SwBridge;

    const onReleaseMemory = vi.fn();
    const onScheduleGoal = vi.fn();
    const events: string[] = [];
    const sentNotifications: Array<{ method: string; params: unknown }> = [];
    const notifyHandlers = new Map<string, (params: unknown) => void>();
    let resolveRestore!: () => void;
    const controller = createSessionController({
      t,
      memoryTier: 'standard',
      startEl,
      statementEl,
      getCode: () => code,
      setCodeSilently: (next) => {
        code = next;
      },
      log: (m) => logs.push(m),
      setStatus: (s) => statuses.push(s),
      setProgress: vi.fn(),
      setGoalText: vi.fn(),
      getSelectedArch: () => opts?.arch ?? 'wasm32',
      getActiveExtensions: () => opts?.activeExtensions ?? [],
      getExtensionPacks: () => ({}),
      persistSession: vi.fn(),
      restoreSavedExtensions: () =>
        opts?.deferRestore
          ? new Promise<void>((resolve) => {
              events.push('restore:start');
              resolveRestore = () => {
                events.push('restore:end');
                resolve();
              };
            })
          : Promise.resolve().then(() => {
              events.push('restore');
            }),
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
      hiddenPrefix: opts?.hiddenPrefix,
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
        onMemoryBytesCb = runtimeOptions.onMemoryBytes;
        onStatusCb = runtimeOptions.onStatus;
        runtimeOptions.onStatus({ state: 'loading' });
        if (opts?.deferRuntime) {
          await new Promise<void>((resolve) => {
            resolveRuntime = resolve;
          });
        }
        runtimeOptions.onStatus({ state: 'ready' });
        return {
          arch: runtimeOptions.arch,
          server: transport.server as never,
          sampleMemoryBytes: async () => 500_000_000,
        };
      },
    });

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
      setCodeValue: (v: string) => {
        code = v;
      },
      emitMemory: (b: number) => onMemoryBytesCb?.(b),
      emitErrorStatus: (msg: string) => onStatusCb?.({ state: 'error', message: msg }),
    };
  };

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

  it('不支持跨源隔离时直接展示兼容性错误并拒绝 run', async () => {
    const { controller, diagnosticsView } = makeHarness(false);
    expect(await controller.start()).toBe(false);
    expect(diagnosticsView.showLoadFailure).toHaveBeenCalledWith(t.compatibilityError, true);
    await expect(controller.run('example : True := trivial')).rejects.toThrow(t.compatibilityError);
    controller.dispose();
  });

  it('启动后响应 L1 内存预警、import 变更触发高水位回收、崩溃与手动重启', async () => {
    const h = makeHarness(true);
    expect(await h.controller.start()).toBe(true);
    expect(h.controller.isReady()).toBe(true);

    // wasm32 桌面档 4 GiB 上限 -> L1 75% (3072 MB) 触发预警日志；L2 85% (3482 MB) 后改 import 触发平滑重建。
    h.emitMemory(3100 * 1024 * 1024);
    expect(h.logs.some((m) => m.includes('3100 / 4096 MB'))).toBe(true);

    h.setCodeValue('import Std\nexample : True := trivial');
    h.emitMemory(3550 * 1024 * 1024);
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
    h.emitMemory(3900 * 1024 * 1024);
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
    h.emitMemory(3900 * 1024 * 1024);
    expect(h.startEl.disabled).toBe(false);
    expect(h.onReleaseMemory).toHaveBeenCalled();

    h.resolveRuntime();
    expect(await startPromise).toBe(false);
    expect(h.startEl.disabled).toBe(false);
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

  it('扩展队列抛错（如存储配额不足）也会复位 Start 按钮并回落失败态', async () => {
    const h = makeHarness(true, { drainError: true });
    expect(await h.controller.start()).toBe(false);
    expect(h.startEl.disabled).toBe(false);
    expect(h.crashRecovery.onStartFailed).toHaveBeenCalled();
    h.controller.dispose();
  });

  it('wasm64 档位下 1928MB 不再触发预警，超过 80% 才进入 warning', async () => {
    const h = makeHarness(true);
    expect(await h.controller.start()).toBe(true);
    h.controller.setArchCeiling('wasm64');

    h.emitMemory(1928 * 1024 * 1024);
    expect(h.logs.some((m) => m.includes('预警水位'))).toBe(false);

    h.emitMemory(Math.ceil(8192 * 0.81) * 1024 * 1024);
    expect(h.logs.some((m) => m.includes('预警水位'))).toBe(true);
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

  it('wasm64 挂载 Mathlib 时收紧内存护栏并在硬限时弹出释放扩展库恢复横幅', async () => {
    const h = makeHarness(true, {
      arch: 'wasm64',
      activeExtensions: ['std', 'mathlib'],
      initialCode: 'import Mathlib.Data.Set.Defs\nexample : True := trivial',
    });
    expect(await h.controller.start()).toBe(true);

    // 2769 MB（同时导入多组 Mathlib 战术常见峰值）在桌面 8 GiB 上限下不应触发预警或硬停机
    h.emitMemory(2769 * 1024 * 1024);
    expect(h.logs.some((m) => m.includes('预警水位'))).toBe(false);
    expect(h.onReleaseMemory).not.toHaveBeenCalled();

    // 76% 超过 Mathlib 75% 预警线（标准 wasm64 为 80%）
    h.emitMemory(Math.ceil(8192 * 0.76) * 1024 * 1024);
    expect(h.logs.some((m) => m.includes('预警水位'))).toBe(true);
    expect(h.statuses.some((s) => s.includes('内存预警'))).toBe(true);

    // 91% 超过 Mathlib 90% 硬限（标准 wasm64 为 97%），应保护性停止、归因具体重型 import 并展示恢复横幅
    h.emitMemory(Math.ceil(8192 * 0.91) * 1024 * 1024);
    expect(h.onReleaseMemory).toHaveBeenCalledTimes(1);
    expect(h.crashRecovery.showMemoryLimitBanner).toHaveBeenCalledWith(
      t.memoryLimitTitle,
      expect.stringContaining('Mathlib.Data.Set.Defs'),
      true,
    );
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
});
