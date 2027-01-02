/**
 * Lean 在线编辑器面板主装配入口：
 * 将布局、SW 资产通道、扩展架构、诊断渲染、LSP/Goal、崩溃恢复与会话生命周期控制器拼装成 LeanPanel。
 */
import { createMessageConnection } from './lean-panel/jsonrpc';
import { DEFAULT_WORKSPACE_DOC_URI, type DocUri, type DraftKey } from '../site/brands';
import { currentMemoryTier } from '../site/device';
import {
  buildDiagnosticsSnapshot,
  downloadDiagnosticsJson,
  recordDiagnosticLog,
} from '../site/diagnostics-export';
import { coreMessagesFor, type Locale } from '../i18n/core';
import { normalizePrefix } from '../lean/lean-prefix';
import type { VerificationVerdict } from '../lean/verification-oracle';
import type { LspDiagnostic } from '../runtime/lean-session';
import type { RuntimeExtensionId } from '../runtime/runtime-extensions';
import { mustQuerySelector } from './dom';
import { renderLeanMarkup, type LeanPanelVariant } from './lean-markup';
import {
  createCrashRecoveryController,
  type CrashRecoveryController,
} from './lean-panel/crash-recovery';
import { createDiagnosticsView } from './lean-panel/diagnostics-view';
import { createEditorBindings } from './lean-panel/editor-bindings';
import { createExtensionController } from './lean-panel/extension-controller';
import { hasProofGoal, renderGoalWithDiff } from './lean-panel/goal-diff';
import { mountLessonGoalIntuition } from './lean-panel/goal-intuition';
import { createLayoutController } from './lean-panel/layout-controller';
import { createLogPanelController } from './lean-panel/log-panel';
import { createLspProvidersController } from './lean-panel/lsp-providers';
import { createSessionController } from './lean-panel/session-controller';
import { createStatusCoordinator } from './lean-panel/status-coordinator';
import { createSwBridge } from './lean-panel/sw-bridge';

export type { LeanPanelVariant, LspDiagnostic };

export type LeanPanelProgressKind = 'idle' | 'loading' | 'ready' | 'error';

export type LeanPanelProgress = {
  label: string;
  kind: LeanPanelProgressKind;
  ratio: number | null;
};

export type LeanPanelOptions = {
  variant: LeanPanelVariant;
  code: string;
  /** 可选验证模板代码：默认回退为 code；Proof Tower 等用已解题代码初始化时应显式传入 starterCode。 */
  starterCode?: string;
  locale: Locale;
  autoStart?: boolean;
  startImmediately?: boolean;
  lessonSlug?: string;
  draftKey?: DraftKey;
  ignoreDraft?: boolean;
  hideShare?: boolean;
  onProgress?: (progress: LeanPanelProgress) => void;
  onGoal?: (goalText: string) => void;
  onDiagnostics?: (
    diagnostics: LspDiagnostic[],
    oracleVerdict?: VerificationVerdict | null,
    meta?: { isProcessing: boolean },
  ) => void;
  onReset?: () => void;
  requiredExtensions?: RuntimeExtensionId[];
  /** 为 true 时隔离全局架构与扩展库会话，仅按需加载 requiredExtensions（默认 wasm32 + Init）。 */
  isolateRuntime?: boolean;
  hiddenPrefix?: string;
  /** 可选：将故障告警节点挂载到编辑器面板之外的顶层容器（例如单步模式）。 */
  alertHost?: HTMLElement | null;
  /** 为 true 时不在编辑器面板内部重复渲染 alert-slot。 */
  omitAlertSlot?: boolean;
  /** 为 true 时在工具栏渲染紧凑的「示例 ▾」下拉菜单。 */
  showExamples?: boolean;
};

export type LeanPanel = {
  setCode: (code: string, options?: { focus?: boolean }) => void;
  setStarterCode?: (starterCode: string) => void;
  getCode: () => string;
  focus: () => void;
  insert: (text: string) => void;
  run: (code: string) => Promise<LspDiagnostic[]>;
  getOracleVerdict?: () => VerificationVerdict | null;
  start: () => Promise<boolean>;
  isReady: () => boolean;
  whenReady: () => Promise<boolean>;
  getProgress: () => LeanPanelProgress;
  restart: () => Promise<boolean>;
  enableExtension?: (id: RuntimeExtensionId) => void;
  syncMathlibSwitchBanner?: (code: string) => void;
  dispose: () => void;
};

const WORKSPACE_URI: DocUri = DEFAULT_WORKSPACE_DOC_URI;

export const createLeanPanel = (host: HTMLElement, options: LeanPanelOptions): LeanPanel => {
  const {
    variant,
    code,
    starterCode = code,
    locale,
    autoStart = false,
    startImmediately = false,
    lessonSlug,
    draftKey,
    ignoreDraft = false,
    hideShare = false,
    onProgress,
    onGoal,
    onDiagnostics,
    onReset,
    requiredExtensions = [],
    isolateRuntime = false,
    hiddenPrefix,
    alertHost = null,
    omitAlertSlot = false,
    showExamples = false,
  } = options;
  const hiddenLineOffset = normalizePrefix(hiddenPrefix).lineCount;

  const t = coreMessagesFor(locale).playground;
  const memoryTier = currentMemoryTier();
  const hasPrerendered =
    !lessonSlug &&
    host.querySelector<HTMLElement>('[data-ssr-markup]')?.dataset.ssrMarkup === variant;
  if (!hasPrerendered) {
    host.innerHTML = renderLeanMarkup(locale, variant, t, lessonSlug, {
      hideShare,
      omitAlertSlot,
      showExamples,
    });
  }

  const statusEl = mustQuerySelector<HTMLElement>(host, '[data-role="status"]', 'lean-panel');
  const startEl = mustQuerySelector<HTMLButtonElement>(host, '[data-role="start"]', 'lean-panel');
  startEl.disabled = false;
  const barEl = mustQuerySelector<HTMLElement>(host, '[data-role="bar"]', 'lean-panel');
  const progressStripEl = host.querySelector<HTMLElement>('[data-role="progress-strip"]');
  const progressArchEl = host.querySelector<HTMLElement>('[data-role="progress-arch"]');
  const progressLabelEl = host.querySelector<HTMLElement>('[data-role="progress-label"]');
  const progressBytesEl = host.querySelector<HTMLElement>('[data-role="progress-bytes"]');
  const goalEl = mustQuerySelector<HTMLPreElement>(host, '[data-role="goal"]', 'lean-panel');
  const statementEl = mustQuerySelector<HTMLElement>(
    host,
    '[data-role="goal-statement"]',
    'lean-panel',
  );

  const logPanel = createLogPanelController({
    host,
    t,
    onAppend: (message) => recordDiagnosticLog('info', message),
  });
  const log = (message: string) => logPanel.append(message);
  const goalIntuition = mountLessonGoalIntuition(host, goalEl, locale, t, lessonSlug);
  let lastGoalText: string | null = null;
  const setGoalText = (text: string) => {
    renderGoalWithDiff(goalEl, lastGoalText, text, {
      added: t.goalHypAdded,
      changed: t.goalHypChanged,
    });
    goalIntuition?.update(text);
    lastGoalText = hasProofGoal(text) ? text : null;
    onGoal?.(text);
  };

  let progressLabel = t.statusIdle;
  let progressKind: LeanPanelProgressKind = 'idle';
  let progressRatio: number | null = null;
  let currentArchLabel = 'wasm32';
  const emitProgress = () =>
    onProgress?.({ label: progressLabel, kind: progressKind, ratio: progressRatio });
  const syncProgressStrip = (text: string, kind: LeanPanelProgressKind) => {
    if (!progressStripEl) return;
    const show = kind === 'loading';
    progressStripEl.hidden = !show;
    if (!show) return;
    if (progressArchEl) progressArchEl.textContent = currentArchLabel;
    const bytesMatch = text.match(/(\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?\s*(?:MiB|MB))/i);
    if (progressBytesEl) progressBytesEl.textContent = bytesMatch ? bytesMatch[1]! : '';
    if (progressLabelEl) progressLabelEl.textContent = text;
  };
  const applyStatus = (text: string, kind: LeanPanelProgressKind = 'idle') => {
    statusEl.textContent = text;
    statusEl.title = text;
    statusEl.dataset.state = kind;
    progressLabel = text;
    progressKind = kind;
    syncProgressStrip(text, kind);
    emitProgress();
  };
  const statusCoordinator = createStatusCoordinator(applyStatus, t.statusIdle);
  const setStatus = statusCoordinator.setBaseStatus;
  const setProgress = (ratio: number | null) => {
    barEl.style.width =
      ratio === null ? '0%' : `${Math.min(100, Math.max(0, ratio * 100)).toFixed(1)}%`;
    progressRatio = ratio;
    emitProgress();
  };

  const layout = createLayoutController(host, variant);

  let onModelContentChange = () => {};
  const editorBindings = createEditorBindings({
    host,
    uri: WORKSPACE_URI,
    starterCode: code,
    ...(lessonSlug !== undefined ? { lessonSlug } : {}),
    ...(draftKey !== undefined ? { draftKey } : {}),
    ignoreDraft,
    t,
    log,
    onContentChange: () => onModelContentChange(),
    ...(onReset !== undefined ? { onReset } : {}),
  });
  if (editorBindings.hadRestoredDraft) log(t.logDraftRestored);

  const extensions = createExtensionController({
    host,
    t,
    requiredExtensions,
    isolateRuntime,
    getCode: editorBindings.getCode,
    log,
    setStatus,
    setExtensionProgress: statusCoordinator.setExtensionDownloadStatus,
    closeMenus: layout.closeMenus,
    isSessionActive: () => sessionCtrl.isActive(),
    onBeforeArchRestart: () => {
      sessionCtrl.prepareForArchSwitch();
    },
    onArchRestartCancelled: () => {
      sessionCtrl.cancelArchSwitch();
    },
    restartSession: async () => {
      await sessionCtrl.restartForExtensions();
    },
    onArchChanged: (arch) => {
      currentArchLabel = arch;
      if (progressArchEl) progressArchEl.textContent = arch;
      sessionCtrl.setArchCeiling(arch);
    },
    onExtensionsChanged: () => sessionCtrl.setArchCeiling(extensions.getSelectedArch()),
  });
  currentArchLabel = extensions.getSelectedArch();
  if (progressArchEl) progressArchEl.textContent = currentArchLabel;
  if (extensions.wasAutoSwitchedFromWasm64()) log(t.logRuntimeAutoStable);

  const swBridge = createSwBridge({
    t,
    locale,
    getSelectedArch: extensions.getSelectedArch,
    log,
    setStatus: (text) => statusCoordinator.setCoreDownloadStatus(text),
    setProgress,
    onAssetProgress: (progress) => sessionCtrl.reportCoreAssetProgress(progress),
    onProgressReset: () => statusCoordinator.setCoreDownloadStatus(null),
    isAcceptingProgress: () => sessionCtrl.isActive() && !sessionCtrl.isReady(),
  });

  const diagnosticsView = createDiagnosticsView({
    host,
    uri: WORKSPACE_URI,
    variant,
    locale,
    starterCode,
    ...(lessonSlug !== undefined ? { lessonSlug } : {}),
    t,
    getCode: editorBindings.getCode,
    setModelMarkers: editorBindings.setModelMarkers,
    revealLocation: editorBindings.revealLocation,
    isSessionReady: () => sessionCtrl.isReady(),
    requestDocumentSymbol: () =>
      sessionCtrl.request('textDocument/documentSymbol', { textDocument: { uri: WORKSPACE_URI } }),
    getSelectedArch: extensions.getSelectedArch,
    getRunStartedAt: () => sessionCtrl.getRunStartedAt(),
    getLastEditAt: () => sessionCtrl.getLastEditAt(),
    getMemoryBytes: () => sessionCtrl.getLastMemoryBytes(),
    log,
    setStatus,
    onProcessingChange: (active) => sessionCtrl.setProcessing(active),
    onRunPassed: () => crashRecovery.clearCrashedCode(),
    onQuickFixLibrary: extensions.enableFromQuickFix,
    getLastAssetFallback: swBridge.getLastAssetFallback,
    ...(onDiagnostics !== undefined ? { onDiagnostics } : {}),
    alertHost,
  });

  const crashRecoveryRef: { current?: CrashRecoveryController } = {};
  const sessionCtrl = createSessionController({
    t,
    memoryTier,
    startEl,
    statementEl,
    getCode: editorBindings.getCode,
    setCodeSilently: (nextCode) => editorBindings.model.setValue(nextCode),
    log,
    setStatus,
    setCoreProgress: statusCoordinator.setCoreDownloadStatus,
    setExtensionProgress: statusCoordinator.setExtensionDownloadStatus,
    setProgress,
    setGoalText,
    getSelectedArch: extensions.getSelectedArch,
    getActiveExtensions: extensions.getActiveExtensions,
    getExtensionPacks: extensions.getExtensionPacks,
    persistSession: (active) => extensions.persistSession(active),
    restoreSavedExtensions: extensions.restoreSavedExtensions,
    drainExtensionSelections: extensions.drainExtensionSelections,
    syncExtensionsForCode: extensions.syncExtensionsForCode,
    syncMathlibSwitchBanner: extensions.syncMathlibSwitchBanner,
    swBridge,
    diagnosticsView,
    getCrashRecovery: () => crashRecoveryRef.current!,
    onBumpGoalSeq: () => lspProviders.bumpGoalSeq(),
    onResetGoalSupport: () => lspProviders.resetGoalSupport(),
    onScheduleGoal: (delayMs) => lspProviders.scheduleGoal(delayMs),
    onUpdateStatement: () => lspProviders.updateStatement(),
    onReleaseMemory: extensions.clearPackCache,
    ...(hiddenPrefix !== undefined ? { hiddenPrefix } : {}),
    starterCode,
    createConnection: (server) =>
      createMessageConnection(server.transport.reader, server.transport.writer),
  });

  const lspProviders = createLspProvidersController({
    uri: WORKSPACE_URI,
    t,
    monacoApi: editorBindings.monacoApi,
    model: editorBindings.model,
    editor: editorBindings.editor,
    statementEl,
    setGoalText,
    isSessionReady: sessionCtrl.isReady,
    whenSessionReady: sessionCtrl.whenReady,
    flushChange: sessionCtrl.flushChange,
    sessionRequest: sessionCtrl.request,
    log,
    lineOffset: hiddenLineOffset,
  });
  onModelContentChange = sessionCtrl.onContentChange;

  const crashRecovery = createCrashRecoveryController({
    host,
    alertHost,
    t,
    variant,
    getCode: editorBindings.getCode,
    log,
    setStatus,
    setProgress,
    onCrashTeardown: sessionCtrl.onCrashTeardown,
    onStartSession: sessionCtrl.start,
    cancelAutoStart: sessionCtrl.cancelAutoStart,
    showLoadFailure: (msg) => diagnosticsView.showLoadFailure(msg),
    hideLoadFailure: diagnosticsView.hideLoadFailure,
    onReleaseLibrariesAndRestart: async () => {
      await extensions.releaseAllExtensions();
      if (!sessionCtrl.isActive()) await sessionCtrl.start();
    },
    onExportDiagnostics: () => {
      downloadDiagnosticsJson(
        buildDiagnosticsSnapshot({
          locale,
          arch: extensions.getSelectedArch(),
          memoryTier,
          status: progressLabel,
          activeExtensions: [...extensions.getActiveExtensions()],
          lastError: crashRecoveryRef.current?.getLastCrashMessage() || null,
          lastAssetFallback: swBridge.getLastAssetFallback(),
        }),
      );
    },
  });
  crashRecoveryRef.current = crashRecovery;

  if (memoryTier === 'low') {
    setStatus(t.statusLowMemory, 'idle');
    startEl.title = t.lowMemoryHint;
    log(t.logLowMemory);
  }
  startEl.addEventListener('click', () => {
    if (sessionCtrl.isReady()) sessionCtrl.stop();
    else void sessionCtrl.start();
  });

  if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) {
    Object.assign(window as unknown as Record<string, unknown>, {
      __monaco: editorBindings.monacoApi,
      __editor: editorBindings.editor,
      __leanMemorySnapshot: sessionCtrl.getMemorySnapshot,
      __leanCrash: crashRecovery.handleCrash,
      __renderDiagnostics: diagnosticsView.renderDiagnostics,
      __showLoadFailure: diagnosticsView.showLoadFailure,
      __hideLoadFailure: diagnosticsView.hideLoadFailure,
      __skipRunBarrier: diagnosticsView.skipRunBarrier,
    });
  }

  if (startImmediately || extensions.shouldResumeRuntime()) {
    void sessionCtrl.start();
  } else if (autoStart && memoryTier !== 'low') {
    sessionCtrl.scheduleAutoStart();
  }

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('pagehide', dispose);
    sessionCtrl.dispose();
    extensions.dispose();
    crashRecovery.dispose();
    diagnosticsView.dispose();
    lspProviders.dispose();
    swBridge.dispose();
    layout.dispose();
    logPanel.dispose();
    editorBindings.dispose();
  };
  window.addEventListener('pagehide', dispose);

  return {
    setCode: editorBindings.setCode,
    setStarterCode: (nextStarterCode: string) => {
      diagnosticsView.setStarterCode?.(nextStarterCode);
      sessionCtrl.setStarterCode?.(nextStarterCode);
    },
    getCode: editorBindings.getCode,
    focus: editorBindings.focus,
    insert: editorBindings.insert,
    run: sessionCtrl.run,
    getOracleVerdict: sessionCtrl.getOracleVerdict,
    start: sessionCtrl.start,
    isReady: sessionCtrl.isReady,
    whenReady: sessionCtrl.whenReady,
    getProgress: () => ({ label: progressLabel, kind: progressKind, ratio: progressRatio }),
    restart: sessionCtrl.restart,
    enableExtension: extensions.enableFromQuickFix,
    syncMathlibSwitchBanner: extensions.syncMathlibSwitchBanner,
    dispose,
  };
};
