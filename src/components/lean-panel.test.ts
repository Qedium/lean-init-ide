import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  layoutDispose: vi.fn(),
  swDispose: vi.fn(),
  extensionsDispose: vi.fn(),
  editorDispose: vi.fn(),
  diagnosticsDispose: vi.fn(),
  lspDispose: vi.fn(),
  crashDispose: vi.fn(),
  sessionDispose: vi.fn(),
}));

vi.mock('./lean-panel/jsonrpc', () => ({ createMessageConnection: vi.fn() }));

vi.mock('./lean-panel/layout-controller', () => ({
  createLayoutController: () => ({ dispose: mocks.layoutDispose }),
}));

vi.mock('./lean-panel/sw-bridge', () => ({
  createSwBridge: () => ({
    onRuntimeFailure: vi.fn(),
    getAssetSource: vi.fn(() => 'auto'),
    setAssetSource: vi.fn(),
    startSw: vi.fn(async () => true),
    dispose: mocks.swDispose,
  }),
}));

vi.mock('./lean-panel/extension-controller', () => ({
  createExtensionController: () => ({
    getEnabledExtensions: vi.fn(() => []),
    getRequiredExtensions: vi.fn(() => []),
    getRuntimeArch: vi.fn(() => 'wasm32'),
    getSelectedArch: vi.fn(() => 'wasm32'),
    isWasm64: vi.fn(() => false),
    shouldResumeRuntime: vi.fn(() => false),
    wasAutoSwitchedFromWasm64: vi.fn(() => false),
    enableFromQuickFix: vi.fn(),
    handleRunStarted: vi.fn(),
    handleRunEnded: vi.fn(),
    dispose: mocks.extensionsDispose,
  }),
}));

vi.mock('./lean-panel/editor-bindings', () => ({
  createEditorBindings: () => ({
    monacoApi: {},
    editor: {},
    model: {},
    setCode: vi.fn(),
    getCode: vi.fn(() => ''),
    focus: vi.fn(),
    insert: vi.fn(),
    setMarkers: vi.fn(),
    getCursor: vi.fn(() => ({ line: 0, character: 0 })),
    revealPosition: vi.fn(),
    dispose: mocks.editorDispose,
  }),
}));

vi.mock('./lean-panel/diagnostics-view', () => ({
  createDiagnosticsView: () => ({
    renderDiagnostics: vi.fn(),
    showLoadFailure: vi.fn(),
    hideLoadFailure: vi.fn(),
    skipRunBarrier: vi.fn(),
    isRunBarrierActive: vi.fn(() => false),
    dispose: mocks.diagnosticsDispose,
  }),
}));

vi.mock('./lean-panel/lsp-providers', () => ({
  createLspProvidersController: () => ({
    attachSession: vi.fn(),
    detachSession: vi.fn(),
    refreshGoal: vi.fn(),
    dispose: mocks.lspDispose,
  }),
}));

vi.mock('./lean-panel/crash-recovery', () => ({
  createCrashRecoveryController: () => ({
    handleCrash: vi.fn(),
    resetCrashCount: vi.fn(),
    dispose: mocks.crashDispose,
  }),
}));

vi.mock('./lean-panel/session-controller', () => ({
  createSessionController: () => ({
    run: vi.fn(async () => []),
    start: vi.fn(async () => true),
    isReady: vi.fn(() => false),
    whenReady: vi.fn(async () => false),
    restart: vi.fn(async () => true),
    scheduleAutoStart: vi.fn(),
    getMemorySnapshot: vi.fn(() => null),
    dispose: mocks.sessionDispose,
  }),
}));

import { createLeanPanel } from './lean-panel';

describe('createLeanPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('dispose() 幂等释放所有子控制器并移除 pagehide 监听', () => {
    const host = document.createElement('div');
    const panel = createLeanPanel(host, {
      variant: 'compact',
      code: '#check 1',
      locale: 'zh',
    });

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
});
