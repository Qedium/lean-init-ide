import { beforeEach, describe, expect, it, vi } from 'vitest';
import { coreMessagesFor } from '../i18n/core';

const mocks = vi.hoisted(() => ({
  layoutDispose: vi.fn(),
  swDispose: vi.fn(),
  extensionsDispose: vi.fn(),
  editorDispose: vi.fn(),
  diagnosticsDispose: vi.fn(),
  lspDispose: vi.fn(),
  crashDispose: vi.fn(),
  sessionDispose: vi.fn(),
  sessionStart: vi.fn(async () => true),
  sessionStop: vi.fn(),
  sessionRestart: vi.fn(async () => true),
  sessionScheduleAutoStart: vi.fn(),
  sessionCancelAutoStart: vi.fn(),
  sessionPrepareForArchSwitch: vi.fn(),
  sessionCancelArchSwitch: vi.fn(),
  sessionSetArchCeiling: vi.fn(),
  sessionRestartForExtensions: vi.fn(async () => {}),
  sessionActive: false,
  releaseAllExtensions: vi.fn(async () => {}),
  showLoadFailure: vi.fn(),
  hideLoadFailure: vi.fn(),
  sessionSetStarterCode: vi.fn(),
  diagnosticsSetStarterCode: vi.fn(),
  downloadDiagnosticsJson: vi.fn(),
  memoryTier: 'standard' as 'low' | 'standard',
  sessionReady: false,
  shouldResumeRuntime: false,
  crashMessage: '',
  sessionOptions: [] as Record<string, unknown>[],
  extensionsOptions: [] as Record<string, unknown>[],
  crashOptions: [] as Record<string, unknown>[],
  diagnosticsOptions: [] as Record<string, unknown>[],
  swOptions: [] as Record<string, unknown>[],
}));

vi.mock('../site/device', () => ({
  currentMemoryTier: () => mocks.memoryTier,
}));

vi.mock('../site/diagnostics-export', () => ({
  buildDiagnosticsSnapshot: vi.fn((input: unknown) => input),
  downloadDiagnosticsJson: mocks.downloadDiagnosticsJson,
  recordDiagnosticLog: vi.fn(),
}));

vi.mock('./lean-panel/jsonrpc', () => ({ createMessageConnection: vi.fn() }));

vi.mock('./lean-panel/layout-controller', () => ({
  createLayoutController: () => ({ dispose: mocks.layoutDispose }),
}));

vi.mock('./lean-panel/sw-bridge', () => ({
  createSwBridge: (options: Record<string, unknown>) => {
    mocks.swOptions.push(options);
    return {
      onRuntimeFailure: vi.fn(),
      getAssetSource: vi.fn(() => 'auto'),
      setAssetSource: vi.fn(),
      getLastAssetFallback: vi.fn(() => null),
      startSw: vi.fn(async () => true),
      dispose: mocks.swDispose,
    };
  },
}));

vi.mock('./lean-panel/extension-controller', () => ({
  createExtensionController: (options: Record<string, unknown>) => {
    mocks.extensionsOptions.push(options);
    return {
      getEnabledExtensions: vi.fn(() => []),
      getRequiredExtensions: vi.fn(() => []),
      getRuntimeArch: vi.fn(() => 'wasm32'),
      getSelectedArch: vi.fn(() => 'wasm32'),
      getActiveExtensions: vi.fn(() => new Set<string>()),
      getExtensionPacks: vi.fn(() => []),
      isWasm64: vi.fn(() => false),
      shouldResumeRuntime: vi.fn(() => mocks.shouldResumeRuntime),
      wasAutoSwitchedFromWasm64: vi.fn(() => false),
      enableFromQuickFix: vi.fn(),
      handleRunStarted: vi.fn(),
      handleRunEnded: vi.fn(),
      persistSession: vi.fn(),
      restoreSavedExtensions: vi.fn(),
      drainExtensionSelections: vi.fn(),
      syncExtensionsForCode: vi.fn(),
      syncMathlibSwitchBanner: vi.fn(),
      releaseAllExtensions: mocks.releaseAllExtensions,
      clearPackCache: vi.fn(),
      dispose: mocks.extensionsDispose,
    };
  },
}));

vi.mock('./lean-panel/editor-bindings', () => ({
  createEditorBindings: () => ({
    monacoApi: {},
    editor: {},
    model: { setValue: vi.fn() },
    hadRestoredDraft: false,
    setCode: vi.fn(),
    getCode: vi.fn(() => ''),
    focus: vi.fn(),
    insert: vi.fn(),
    setMarkers: vi.fn(),
    setModelMarkers: vi.fn(),
    revealLocation: vi.fn(),
    revealPosition: vi.fn(),
    getCursor: vi.fn(() => ({ line: 0, character: 0 })),
    dispose: mocks.editorDispose,
  }),
}));

vi.mock('./lean-panel/diagnostics-view', () => ({
  createDiagnosticsView: (options: Record<string, unknown>) => {
    mocks.diagnosticsOptions.push(options);
    return {
      renderDiagnostics: vi.fn(),
      showLoadFailure: mocks.showLoadFailure,
      hideLoadFailure: mocks.hideLoadFailure,
      skipRunBarrier: vi.fn(),
      isRunBarrierActive: vi.fn(() => false),
      setStarterCode: mocks.diagnosticsSetStarterCode,
      dispose: mocks.diagnosticsDispose,
    };
  },
}));

vi.mock('./lean-panel/lsp-providers', () => ({
  createLspProvidersController: () => ({
    attachSession: vi.fn(),
    detachSession: vi.fn(),
    refreshGoal: vi.fn(),
    updateStatement: vi.fn(),
    bumpGoalSeq: vi.fn(),
    resetGoalSupport: vi.fn(),
    scheduleGoal: vi.fn(),
    dispose: mocks.lspDispose,
  }),
}));

vi.mock('./lean-panel/crash-recovery', () => ({
  createCrashRecoveryController: (options: Record<string, unknown>) => {
    mocks.crashOptions.push(options);
    return {
      handleCrash: vi.fn(),
      resetCrashCount: vi.fn(),
      getLastCrashMessage: vi.fn(() => mocks.crashMessage),
      dispose: mocks.crashDispose,
    };
  },
}));

vi.mock('./lean-panel/session-controller', () => ({
  createSessionController: (options: Record<string, unknown>) => {
    mocks.sessionOptions.push(options);
    return {
      run: vi.fn(async () => []),
      start: mocks.sessionStart,
      stop: mocks.sessionStop,
      isReady: vi.fn(() => mocks.sessionReady),
      whenReady: vi.fn(async () => false),
      restart: mocks.sessionRestart,
      scheduleAutoStart: mocks.sessionScheduleAutoStart,
      cancelAutoStart: mocks.sessionCancelAutoStart,
      prepareForArchSwitch: mocks.sessionPrepareForArchSwitch,
      cancelArchSwitch: mocks.sessionCancelArchSwitch,
      setArchCeiling: mocks.sessionSetArchCeiling,
      restartForExtensions: mocks.sessionRestartForExtensions,
      isActive: vi.fn(() => mocks.sessionActive),
      reportCoreAssetProgress: vi.fn(),
      setStarterCode: mocks.sessionSetStarterCode,
      getMemorySnapshot: vi.fn(() => null),
      getOracleVerdict: vi.fn(() => null),
      dispose: mocks.sessionDispose,
    };
  },
}));

import { createLeanPanel } from './lean-panel';

const createHost = () => document.createElement('div');

const createPanel = (options: Partial<Parameters<typeof createLeanPanel>[1]> = {}) =>
  createLeanPanel(createHost(), {
    variant: 'compact',
    code: '#check 1',
    locale: 'zh',
    ...options,
  });

describe('createLeanPanel dispose 生命周期', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.memoryTier = 'standard';
    mocks.sessionReady = false;
    mocks.shouldResumeRuntime = false;
    mocks.sessionOptions.length = 0;
    mocks.extensionsOptions.length = 0;
    mocks.crashOptions.length = 0;
    mocks.diagnosticsOptions.length = 0;
    mocks.swOptions.length = 0;
  });

  it('dispose() 幂等释放所有子控制器并移除 pagehide 监听', () => {
    const panel = createPanel();

    panel.dispose();
    panel.dispose();
    window.dispatchEvent(new Event('pagehide'));

    expect(mocks.sessionDispose).toHaveBeenCalledTimes(1);
    expect(mocks.extensionsDispose).toHaveBeenCalledTimes(1);
    expect(mocks.crashDispose).toHaveBeenCalledTimes(1);
    expect(mocks.diagnosticsDispose).toHaveBeenCalledTimes(1);
    expect(mocks.lspDispose).toHaveBeenCalledTimes(1);
    expect(mocks.swDispose).toHaveBeenCalledTimes(1);
    expect(mocks.layoutDispose).toHaveBeenCalledTimes(1);
    expect(mocks.editorDispose).toHaveBeenCalledTimes(1);
  });

  it('pagehide 触发 dispose 且重复 pagehide 不重复释放', () => {
    createPanel();

    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('pagehide'));

    expect(mocks.sessionDispose).toHaveBeenCalledTimes(1);
    expect(mocks.editorDispose).toHaveBeenCalledTimes(1);
  });

  it('多个面板实例各自持有独立释放状态', () => {
    const first = createPanel();
    const second = createPanel();

    first.dispose();
    expect(mocks.sessionDispose).toHaveBeenCalledTimes(1);
    second.dispose();
    expect(mocks.sessionDispose).toHaveBeenCalledTimes(2);
    window.dispatchEvent(new Event('pagehide'));
    expect(mocks.sessionDispose).toHaveBeenCalledTimes(2);
  });
});

describe('createLeanPanel 启动与按钮控制', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.memoryTier = 'standard';
    mocks.sessionReady = false;
    mocks.shouldResumeRuntime = false;
    mocks.sessionOptions.length = 0;
  });

  it('startImmediately 立即启动，autoStart 走延迟启动，默认不自动启动', () => {
    createPanel({ startImmediately: true });
    expect(mocks.sessionStart).toHaveBeenCalledTimes(1);

    vi.clearAllMocks();
    createPanel({ autoStart: true });
    expect(mocks.sessionStart).not.toHaveBeenCalled();
    expect(mocks.sessionScheduleAutoStart).toHaveBeenCalledTimes(1);

    vi.clearAllMocks();
    createPanel();
    expect(mocks.sessionStart).not.toHaveBeenCalled();
    expect(mocks.sessionScheduleAutoStart).not.toHaveBeenCalled();
  });

  it('低内存档位忽略 autoStart 并展示低内存状态提示', () => {
    mocks.memoryTier = 'low';
    const host = createHost();
    const panel = createLeanPanel(host, {
      variant: 'compact',
      code: '#check 1',
      locale: 'zh',
      autoStart: true,
    });
    const t = coreMessagesFor('zh').playground;
    const status = host.querySelector<HTMLElement>('[data-role="status"]')!;
    const start = host.querySelector<HTMLButtonElement>('[data-role="start"]')!;

    expect(mocks.sessionScheduleAutoStart).not.toHaveBeenCalled();
    expect(status.textContent).toBe(t.statusLowMemory);
    expect(start.title).toBe(t.lowMemoryHint);
    panel.dispose();
  });

  it('开始按钮在空闲时启动会话、就绪时停止会话', () => {
    const host = createHost();
    createLeanPanel(host, { variant: 'compact', code: '#check 1', locale: 'zh' });
    const start = host.querySelector<HTMLButtonElement>('[data-role="start"]')!;

    start.click();
    expect(mocks.sessionStart).toHaveBeenCalledTimes(1);
    expect(mocks.sessionStop).not.toHaveBeenCalled();

    mocks.sessionReady = true;
    start.click();
    expect(mocks.sessionStop).toHaveBeenCalledTimes(1);
  });

  it('restart 与 setStarterCode 委托给对应控制器', async () => {
    const panel = createPanel();
    await expect(panel.restart()).resolves.toBe(true);
    expect(mocks.sessionRestart).toHaveBeenCalledTimes(1);

    panel.setStarterCode?.('lemma next : True := trivial');
    expect(mocks.sessionSetStarterCode).toHaveBeenCalledWith('lemma next : True := trivial');
    expect(mocks.diagnosticsSetStarterCode).toHaveBeenCalledWith('lemma next : True := trivial');
  });
});

describe('createLeanPanel 进度与状态同步', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.memoryTier = 'standard';
    mocks.sessionReady = false;
    mocks.shouldResumeRuntime = false;
    mocks.sessionOptions.length = 0;
  });

  it('setProgress 钳位宽度边界并同步 getProgress 与 onProgress', () => {
    const host = createHost();
    const onProgress = vi.fn();
    const panel = createLeanPanel(host, {
      variant: 'compact',
      code: '#check 1',
      locale: 'zh',
      onProgress,
    });
    const bar = host.querySelector<HTMLElement>('[data-role="bar"]')!;
    const options = mocks.sessionOptions[0]!;
    const setProgress = options.setProgress as (ratio: number | null) => void;

    setProgress(1.5);
    expect(bar.style.width).toBe('100%');
    expect(panel.getProgress().ratio).toBe(1.5);
    expect(onProgress).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'idle', ratio: 1.5 }),
    );

    setProgress(-0.5);
    expect(bar.style.width).toBe('0%');
    expect(panel.getProgress().ratio).toBe(-0.5);

    setProgress(null);
    expect(bar.style.width).toBe('0%');
    expect(panel.getProgress().ratio).toBeNull();
  });

  it('setStatus 更新状态文本、状态标记与进度标签', () => {
    const host = createHost();
    const onProgress = vi.fn();
    const panel = createLeanPanel(host, {
      variant: 'compact',
      code: '#check 1',
      locale: 'zh',
      onProgress,
    });
    const status = host.querySelector<HTMLElement>('[data-role="status"]')!;
    const options = mocks.sessionOptions[0]!;
    const setStatus = options.setStatus as (text: string, kind?: 'loading') => void;

    setStatus('加载 1.0 / 2.0 MiB', 'loading');
    expect(status.textContent).toBe('加载 1.0 / 2.0 MiB');
    expect(status.title).toBe('加载 1.0 / 2.0 MiB');
    expect(status.dataset.state).toBe('loading');
    expect(panel.getProgress()).toEqual({
      label: '加载 1.0 / 2.0 MiB',
      kind: 'loading',
      ratio: null,
    });
    expect(onProgress).toHaveBeenLastCalledWith({
      label: '加载 1.0 / 2.0 MiB',
      kind: 'loading',
      ratio: null,
    });
  });
});

describe('createLeanPanel 崩溃恢复接线', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.memoryTier = 'standard';
    mocks.sessionReady = false;
    mocks.sessionActive = false;
    mocks.shouldResumeRuntime = false;
    mocks.crashMessage = '';
    mocks.sessionOptions.length = 0;
    mocks.extensionsOptions.length = 0;
    mocks.crashOptions.length = 0;
    mocks.diagnosticsOptions.length = 0;
    mocks.swOptions.length = 0;
  });

  it('将加载失败与日志回调委托给诊断视图和日志导出', () => {
    createPanel();
    const crash = mocks.crashOptions[0]!;
    const showLoadFailure = crash.showLoadFailure as (message: string) => void;
    const hideLoadFailure = crash.hideLoadFailure as () => void;

    showLoadFailure('加载失败');
    hideLoadFailure();

    expect(mocks.showLoadFailure).toHaveBeenCalledWith('加载失败');
    expect(mocks.hideLoadFailure).toHaveBeenCalledTimes(1);
  });

  it('崩溃恢复的重启动作连接会话启动与扩展释放', async () => {
    const options = mocks.sessionOptions;
    createPanel();
    const crash = mocks.crashOptions[0]!;
    const onStartSession = crash.onStartSession as () => Promise<boolean>;
    const cancelAutoStart = crash.cancelAutoStart as () => void;
    const releaseAndRestart = crash.onReleaseLibrariesAndRestart as () => Promise<void>;

    await onStartSession();
    expect(mocks.sessionStart).toHaveBeenCalledTimes(1);

    cancelAutoStart();
    expect(mocks.sessionCancelAutoStart).toHaveBeenCalledTimes(1);

    await releaseAndRestart();
    expect(mocks.releaseAllExtensions).toHaveBeenCalledTimes(1);
    expect(mocks.sessionStart).toHaveBeenCalledTimes(2);
    expect(options).toHaveLength(1);
  });

  it('导出诊断快照包含当前架构与最近崩溃信息', () => {
    mocks.crashMessage = 'oom after run';
    createPanel();
    const crash = mocks.crashOptions[0]!;
    const onExportDiagnostics = crash.onExportDiagnostics as () => void;

    onExportDiagnostics();

    expect(mocks.downloadDiagnosticsJson).toHaveBeenCalledTimes(1);
    expect(mocks.downloadDiagnosticsJson).toHaveBeenCalledWith(
      expect.objectContaining({
        arch: 'wasm32',
        memoryTier: 'standard',
        lastError: 'oom after run',
        lastAssetFallback: null,
      }),
    );
  });

  it('架构切换与恢复运行时回调保持会话状态同步', () => {
    mocks.shouldResumeRuntime = true;
    createPanel();
    expect(mocks.sessionStart).toHaveBeenCalledTimes(1);

    const extensions = mocks.extensionsOptions[0]!;
    const onArchChanged = extensions.onArchChanged as (arch: string) => void;
    const onExtensionsChanged = extensions.onExtensionsChanged as () => void;
    const onBeforeArchRestart = extensions.onBeforeArchRestart as () => void;
    const onArchRestartCancelled = extensions.onArchRestartCancelled as () => void;
    const restartSession = extensions.restartSession as () => Promise<void>;

    onArchChanged('wasm64');
    expect(mocks.sessionSetArchCeiling).toHaveBeenCalledWith('wasm64');
    onExtensionsChanged();
    expect(mocks.sessionSetArchCeiling).toHaveBeenCalledTimes(2);
    onBeforeArchRestart();
    expect(mocks.sessionPrepareForArchSwitch).toHaveBeenCalledTimes(1);
    onArchRestartCancelled();
    expect(mocks.sessionCancelArchSwitch).toHaveBeenCalledTimes(1);
    void restartSession();
    expect(mocks.sessionRestartForExtensions).toHaveBeenCalledTimes(1);
  });
});
