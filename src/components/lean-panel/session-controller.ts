/**
 * Lean 会话生命周期与混合内存守卫 v2 控制器：
 * 管理 LeanSession 启动/重启/停止、编辑器内容防抖同步、import 变更回收、
 * 以及 wasm32/wasm64 统一运行时接入与 L1/L2/L3 渐进内存保护。
 */
import type { MessageConnection } from 'vscode-jsonrpc/browser';
import {
  resolveRuntimeMemoryProfile,
  type LeanRuntimeArch,
  type MemoryTier,
} from '../../site/device';
import type { CoreMessages } from '../../i18n/core';
import { createLeanMemoryGuard, sampleBrowserMemoryBytes } from '../../runtime/lean-memory-guard';
import { formatRuntimeBuildSummary } from '../../runtime/runtime-version';
import { isExerciseStarter } from '../../lean/exercise';
import {
  normalizePrefix,
  prependHiddenPrefix,
  shiftDiagnosticsFromPrefix,
} from '../../lean/lean-prefix';
import {
  buildKernelVerificationSuffix,
  evaluateKernelVerification,
  splitOracleDiagnostics,
  type VerificationSuffixBundle,
} from '../../lean/verification-oracle';
import { supportsLeanRuntime } from '../../runtime/lean-recovery';
import { createLeanRuntime, type LeanRuntimeHandle } from '../../runtime/lean-runtime-adapter';
import {
  extractImportLines,
  LeanSession,
  type LeanSessionServer,
  type LspCancellationToken,
  type LspDiagnostic,
} from '../../runtime/lean-session';
import {
  isMathlibExtensionId,
  isMathlibImport,
  isOnDemandPackImport,
  isUmbrellaMathlibImport,
  MathlibBudgetExceededError,
  parseLeanImports,
  type MathlibBudgetDecision,
} from '../../runtime/mathlib-on-demand';
import { clearRuntimeCache } from '../../runtime/runtime-cache';
import {
  extensionById,
  type ExtensionPacks,
  type RuntimeExtensionId,
} from '../../runtime/runtime-extensions';
import { reportError, track } from '../../site/telemetry';
import { formatWorkerError } from '../../runtime/wasm64-error';
import type { CrashRecoveryController } from './crash-recovery';
import type { DiagnosticsView } from './diagnostics-view';
import type { SwBridge } from './sw-bridge';

type StatusKind = 'idle' | 'loading' | 'ready' | 'error';

export type SessionControllerOptions = {
  readonly t: CoreMessages['playground'];
  readonly memoryTier: MemoryTier;
  readonly startEl: HTMLButtonElement;
  readonly statementEl: HTMLElement;
  readonly getCode: () => string;
  readonly setCodeSilently: (code: string) => void;
  readonly log: (message: string) => void;
  readonly setStatus: (text: string, kind: StatusKind) => void;
  readonly setCoreProgress?: (text: string | null) => void;
  readonly setExtensionProgress?: (text: string | null) => void;
  readonly setProgress: (ratio: number | null) => void;
  readonly setGoalText: (text: string) => void;
  readonly getSelectedArch: () => LeanRuntimeArch;
  readonly getActiveExtensions: () => RuntimeExtensionId[];
  readonly getExtensionPacks: () => ExtensionPacks;
  readonly persistSession: (active: boolean) => void;
  readonly restoreSavedExtensions: () => Promise<void>;
  readonly drainExtensionSelections: () => Promise<void>;
  readonly syncExtensionsForCode?: (code: string) => Promise<boolean>;
  readonly syncMathlibSwitchBanner?: (code: string) => void;
  readonly swBridge: SwBridge;
  readonly diagnosticsView: DiagnosticsView;
  readonly getCrashRecovery: () => CrashRecoveryController;
  readonly onBumpGoalSeq: () => void;
  readonly onResetGoalSupport: () => void;
  readonly onScheduleGoal: (delayMs?: number) => void;
  readonly onUpdateStatement: () => void;
  readonly onReleaseMemory?: () => void;
  /** 可选隐藏前导代码：只发给 LSP 检查，不显示在编辑器内，并自动对齐诊断行号。 */
  readonly hiddenPrefix?: string;
  /** 可选练习模板代码：启用 Lean 内核验证后缀与 `#print axioms` 权威判题。 */
  readonly starterCode?: string;
  readonly createRuntime?: typeof createLeanRuntime;
  readonly createConnection: (server: LeanSessionServer) => MessageConnection;
};

const formatMb = (bytes: number): string => Math.round(bytes / (1024 * 1024)).toString();

const isCoreWasm64AssetStage = (stage: string): boolean =>
  stage === 'lean-lsp.wasm.zst' ||
  stage === 'lean-lsp-adapted.mjs' ||
  stage.startsWith('lean-init-64') ||
  stage.startsWith('lean-std-64');

export const createSessionController = (options: SessionControllerOptions) => {
  const { t, memoryTier, startEl, statementEl, swBridge, diagnosticsView } = options;
  const setCoreProgress =
    options.setCoreProgress ??
    ((text: string | null) => {
      if (text) options.setStatus(text, 'loading');
    });
  const setExtProgress =
    options.setExtensionProgress ??
    ((text: string | null) => {
      if (text) options.setStatus(text, 'loading');
    });
  /** 仅标记由本控制器（Mathlib 按需下载）写入的扩展进度，避免误清 extension-controller 的并发进度。 */
  let mathlibExtProgressActive = false;
  const updateMathlibExtProgress = (text: string | null) => {
    if (text !== null) {
      mathlibExtProgressActive = true;
      setExtProgress(text);
      return;
    }
    if (mathlibExtProgressActive) {
      mathlibExtProgressActive = false;
      setExtProgress(null);
    }
  };
  const createRuntime = options.createRuntime ?? createLeanRuntime;
  const hiddenPrefix = normalizePrefix(options.hiddenPrefix);
  let verificationStarter =
    options.starterCode && isExerciseStarter(options.starterCode) ? options.starterCode : null;
  let lastVerificationState: { bundle: VerificationSuffixBundle; userCode: string } | null = null;
  const toSessionCode = (userCode: string): string => {
    const withPrefix = prependHiddenPrefix(hiddenPrefix, userCode);
    if (!verificationStarter) {
      lastVerificationState = null;
      return withPrefix;
    }
    const bundle = buildKernelVerificationSuffix(verificationStarter, withPrefix);
    lastVerificationState = bundle.targets.length > 0 ? { bundle, userCode } : null;
    return bundle.code;
  };

  let activeRuntime: LeanRuntimeHandle | null = null;
  let lastEditAt = 0;
  let runStartedAt = 0;
  let changePending = false;
  let debounceTimer: number | undefined;
  let autoStartTimer: number | undefined;
  let startInflight: Promise<boolean> | null = null;
  /** 每次启动/停止递增；用于作废被 stop 打断的在途启动，避免陈旧结果覆盖新状态。 */
  let startToken = 0;
  let startingRuntime = false;
  let switchingArch = false;
  let engineEverReady = false;
  let lastMemoryBytes: number | null = null;
  let suppressSync = false;
  let freshHandled = false;
  let lastStartError: string | null = null;
  let mathlibPlanTotal = 0;
  let mathlibPlanTotalBytes = 0;
  const mathlibSeenAssets = new Set<string>();
  const CORE_PROGRESS_THROTTLE_MS = 150;
  const mathlibAssetBytes = new Map<string, { loaded: number; total: number }>();
  const coreAssetBytes = new Map<string, { loaded: number; total: number }>();
  const coreActiveSources = new Set<'mirror' | 'cdn'>();
  let lastCoreProgressRenderAt = 0;
  let coreProgressFlushTimer: number | undefined;

  const clearCoreProgressTimer = () => {
    if (coreProgressFlushTimer !== undefined) {
      window.clearTimeout(coreProgressFlushTimer);
      coreProgressFlushTimer = undefined;
    }
  };

  const resetCoreProgressState = () => {
    clearCoreProgressTimer();
    coreAssetBytes.clear();
    coreActiveSources.clear();
    lastCoreProgressRenderAt = 0;
    setCoreProgress(null);
  };

  const resolveCoreSourceLabel = (): string | undefined => {
    const hasMirror = coreActiveSources.has('mirror');
    const hasCdn = coreActiveSources.has('cdn');
    if (hasMirror && hasCdn) return `${t.assetSourceMirror} + ${t.assetSourceCdn}`;
    if (hasMirror) return t.assetSourceMirror;
    if (hasCdn) return t.assetSourceCdn;
    return undefined;
  };

  const flushCoreProgress = (arch: LeanRuntimeArch) => {
    clearCoreProgressTimer();
    if (coreAssetBytes.size === 0) return;
    let sumLoaded = 0;
    let sumTotal = 0;
    for (const entry of coreAssetBytes.values()) {
      sumLoaded += entry.loaded;
      sumTotal += entry.total;
    }
    const denom = Math.max(sumTotal, 1);
    const ratio = Math.min(1, sumLoaded / denom);
    const loadedMb = (sumLoaded / (1024 * 1024)).toFixed(1);
    const totalMb = (denom / (1024 * 1024)).toFixed(1);
    const sourceLabel = resolveCoreSourceLabel();
    const text =
      arch === 'wasm64'
        ? t.statusWasm64DownloadingProgress(t.statusChunks(loadedMb, totalMb), sourceLabel)
        : sourceLabel
          ? `${t.statusChunks(loadedMb, totalMb)} · ${sourceLabel}`
          : t.statusChunks(loadedMb, totalMb);
    lastCoreProgressRenderAt = Date.now();
    setCoreProgress(text);
    maxReportedProgress = Math.max(maxReportedProgress, ratio);
    options.setProgress(maxReportedProgress);
  };

  const reportCoreAssetProgress = (progress: {
    readonly assetName: string;
    readonly loaded: number;
    readonly total: number;
    readonly source?: 'mirror' | 'r2' | 'cdn' | 'remote' | 'cache' | 'sw';
  }) => {
    if (progress.total <= 0) return;
    const clampedLoaded = Math.min(progress.total, Math.max(0, progress.loaded));
    const prev = coreAssetBytes.get(progress.assetName);
    coreAssetBytes.set(progress.assetName, {
      loaded: Math.max(prev?.loaded ?? 0, clampedLoaded),
      total: Math.max(prev?.total ?? 0, progress.total),
    });
    if (progress.source === 'mirror') coreActiveSources.add('mirror');
    else if (progress.source === 'r2' || progress.source === 'cdn') coreActiveSources.add('cdn');

    let sumLoaded = 0;
    let sumTotal = 0;
    for (const entry of coreAssetBytes.values()) {
      sumLoaded += entry.loaded;
      sumTotal += entry.total;
    }
    const arch = options.getSelectedArch();
    const now = Date.now();
    const elapsed = now - lastCoreProgressRenderAt;
    const done = sumLoaded >= sumTotal;
    if (lastCoreProgressRenderAt === 0 || done || elapsed >= CORE_PROGRESS_THROTTLE_MS) {
      flushCoreProgress(arch);
    } else if (coreProgressFlushTimer === undefined) {
      coreProgressFlushTimer = window.setTimeout(() => {
        coreProgressFlushTimer = undefined;
        if (coreAssetBytes.size > 0) {
          flushCoreProgress(options.getSelectedArch());
        }
      }, CORE_PROGRESS_THROTTLE_MS - elapsed);
    }
  };
  let maxReportedProgress = 0;
  let wasm64CacheHit = false;
  let lastSyncedImports = extractImportLines(options.getCode());
  let loadedMathlibImports = new Set<string>();
  let lastHeaviestMathlibImport: string | null = null;

  const hasMathlibActive = (
    exts: readonly RuntimeExtensionId[] = options.getActiveExtensions(),
  ): boolean => exts.some((id) => isMathlibExtensionId(id));

  const hasOnDemandExtensionActive = (
    arch: LeanRuntimeArch = options.getSelectedArch(),
    exts: readonly RuntimeExtensionId[] = options.getActiveExtensions(),
  ): boolean =>
    exts.some((id) => {
      const ext = extensionById(id, arch);
      return ext?.mode === 'on-demand' || (arch === 'wasm64' && isMathlibExtensionId(id));
    });

  const refreshMemoryProfile = (
    arch: LeanRuntimeArch = options.getSelectedArch(),
    exts: readonly RuntimeExtensionId[] = options.getActiveExtensions(),
  ) => {
    memoryGuard.setMemoryProfile(
      resolveRuntimeMemoryProfile(arch, memoryTier, {
        mathlibActive: hasMathlibActive(exts),
      }),
    );
  };

  const formatBudgetDecision = (decision: MathlibBudgetDecision): string => {
    switch (decision.reason) {
      case 'umbrella-import':
        return t.mathlibUmbrellaBlocked((decision.umbrellaImports ?? ['Mathlib']).join(', '));
      case 'too-many-modules':
      case 'raw-bytes-exceeded':
        return t.mathlibClosureTooLarge(
          decision.moduleCount,
          Number.isFinite(decision.maxModules) ? decision.maxModules : decision.moduleCount,
          formatMb(decision.estimatedBytes),
          formatMb(decision.maxBytes),
          decision.heaviestImport?.module,
        );
      case 'insufficient-storage':
        return t.mathlibStorageLow(
          formatMb(decision.requiredStorageBytes ?? 0),
          formatMb(decision.availableStorageBytes ?? 0),
        );
      case 'ok':
      case 'peak-memory-exceeded':
        return t.mathlibBudgetTitle;
    }
  };

  const cancelAutoStart = () => {
    window.clearTimeout(autoStartTimer);
    autoStartTimer = undefined;
  };

  const memoryGuard = createLeanMemoryGuard({
    ...resolveRuntimeMemoryProfile(options.getSelectedArch(), memoryTier, {
      mathlibActive: hasMathlibActive(),
    }),
    sampleMemoryBytes: async () =>
      (await activeRuntime?.sampleMemoryBytes()) ?? sampleBrowserMemoryBytes(),
    onPollError: (error) => {
      options.log(t.logRuntimeError(error instanceof Error ? error.message : String(error)));
    },
    onWarning: ({ bytes, maxBytes }) => {
      const mb = formatMb(bytes);
      const limitMb = formatMb(maxBytes);
      options.log(t.logMemoryWarning(mb, limitMb));
      if (hasMathlibActive() && session.isReady && !diagnosticsView.isFileProcessing()) {
        options.setStatus(t.statusMemoryWarning(mb, limitMb), 'loading');
      }
      track('memory_warning', {
        mb: Math.round(bytes / (1024 * 1024)),
        limit_mb: Math.round(maxBytes / (1024 * 1024)),
        arch: options.getSelectedArch(),
      });
    },
    onRecycle: ({ peakBytes, reason }) => {
      const mb = formatMb(peakBytes);
      if (reason === 'background-hidden') {
        options.onReleaseMemory?.();
        if (!session.isReady) return;
        options.log(t.logMemoryBackgroundRelease(mb));
        stop();
        return;
      }
      if (!session.isReady || diagnosticsView.isFileProcessing() || startInflight) return;
      options.log(t.logMemorySoftRecycle(mb));
      stop();
      // 回收发生在空闲态，扩展选择此刻已经提交；跳过 restore/drain 防止重入并避免重复下载。
      void beginStart({ restore: false, drain: false });
    },
    onHardLimit: ({ bytes, maxBytes }) => {
      const mb = formatMb(bytes);
      const limitMb = formatMb(maxBytes);
      const activeExts = options.getActiveExtensions();
      const hadExtensions = activeExts.length > 0;
      const currentMathlibImports = parseLeanImports(toSessionCode(options.getCode())).filter(
        isMathlibImport,
      );
      const culprit =
        lastHeaviestMathlibImport && currentMathlibImports.includes(lastHeaviestMathlibImport)
          ? lastHeaviestMathlibImport
          : currentMathlibImports.length > 0
            ? currentMathlibImports.slice(0, 2).join(', ')
            : null;
      const detail =
        culprit && hasMathlibActive(activeExts)
          ? t.memoryLimitDetailWithImport(mb, limitMb, culprit)
          : t.memoryLimitDetail(mb, limitMb);
      options.log(t.logMemoryHardLimit(mb, limitMb));
      if (culprit && hasMathlibActive(activeExts)) options.log(detail);
      reportError('memory-limit', `${mb}/${limitMb} MB${culprit ? ` (${culprit})` : ''}`);
      options.onReleaseMemory?.();
      stop();
      options.setStatus(t.statusMemoryLimit, 'error');
      options.getCrashRecovery().showMemoryLimitBanner?.(t.memoryLimitTitle, detail, hadExtensions);
    },
  });

  const onVisibilityChange = () => {
    memoryGuard.setVisible(document.visibilityState !== 'hidden');
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const handleEngineStatus = (status: { state: string; message?: string }) => {
    const arch = options.getSelectedArch();
    if (status.state === 'loading') {
      if (!swBridge.hasAssetProgress()) options.setProgress(null);
    } else if (status.state === 'ready') {
      engineEverReady = true;
      options.setProgress(1);
      options.setStatus(t.statusLspReady, 'ready');
      options.log(t.logRuntimeReady);
      track('lsp_ready', { ms: runStartedAt ? performance.now() - runStartedAt : 0, arch });
    } else if (status.state === 'error') {
      const message = status.message ?? 'unknown error';
      options.log(t.logRuntimeError(message));
      reportError('runtime', message, { arch });
      if (engineEverReady) {
        options.getCrashRecovery().handleCrash(message);
      } else {
        options.setStatus(t.statusError(message), 'error');
        // 没有在途启动却收到错误时（例如扩展挂载失败/存储配额异常），
        // 必须确保 Start 按钮不会停留在 disabled。
        if (!startInflight) startEl.disabled = false;
      }
    }
  };

  const session: LeanSession = new LeanSession({
    createServer: async () => {
      const token = startToken;
      const isCurrentStart = () => token === startToken;
      const arch = options.getSelectedArch();
      const activeExtensions = options.getActiveExtensions();
      refreshMemoryProfile(arch, activeExtensions);
      const startImports = parseLeanImports(toSessionCode(options.getCode())).filter(
        isOnDemandPackImport,
      );
      const umbrella = startImports.filter(isUmbrellaMathlibImport);
      if (arch === 'wasm64' && hasMathlibActive(activeExtensions) && umbrella.length > 0) {
        throw new MathlibBudgetExceededError({
          allowed: false,
          reason: 'umbrella-import',
          moduleCount: 0,
          maxModules: 0,
          estimatedBytes: 0,
          maxBytes: 0,
          umbrellaImports: umbrella,
        });
      }
      loadedMathlibImports = new Set(startImports);
      lastHeaviestMathlibImport = null;
      if (isCurrentStart()) {
        options.log(t.logRuntimeVersion(formatRuntimeBuildSummary(arch, activeExtensions)));
      }
      const handle = await createRuntime({
        arch,
        memoryTier,
        extensionPacks: options.getExtensionPacks(),
        activeExtensions,
        ...(startImports.length > 0 ? { onDemandImports: startImports } : {}),
        onStatus: (status) => {
          if (isCurrentStart()) handleEngineStatus(status);
        },
        onMemoryBytes: (bytes) => {
          if (!isCurrentStart()) return;
          lastMemoryBytes = bytes;
          memoryGuard.reportBytes(bytes, 'event');
        },
        onMaxMemoryBytes: (grantedMaxBytes) => {
          if (!isCurrentStart()) return;
          const profile = resolveRuntimeMemoryProfile(arch, memoryTier, {
            mathlibActive: hasMathlibActive(activeExtensions),
          });
          if (grantedMaxBytes > 0 && grantedMaxBytes < profile.maxBytes) {
            memoryGuard.setMemoryProfile({ ...profile, maxBytes: grantedMaxBytes });
          }
        },
        onWasm64FallbackLog: () => {
          if (isCurrentStart()) options.log(t.runtimeWasm64NotPublished);
        },
        onWasm64LoadingLog: () => {
          if (isCurrentStart()) options.log(t.logWasm64Loading);
        },
        onWasm64Stage: (stage) => {
          if (!isCurrentStart()) return;
          options.log(t.logWasm64Stage(stage));
          if (stage === 'cache-hit') {
            wasm64CacheHit = true;
            updateMathlibExtProgress(null);
            clearCoreProgressTimer();
            setCoreProgress(null);
            options.setStatus(t.statusWasm64Cached, 'loading');
            return;
          }
          if (stage === 'compile' || stage === 'compile-cached') {
            const fromCache = stage === 'compile-cached' || wasm64CacheHit;
            updateMathlibExtProgress(null);
            clearCoreProgressTimer();
            setCoreProgress(null);
            options.setStatus(
              fromCache ? t.statusWasm64CompilingCached : t.statusWasm64Compiling,
              'loading',
            );
            return;
          }
          if (stage.startsWith('lean-mathlib-') && mathlibPlanTotal > 0) {
            mathlibSeenAssets.add(stage);
            if (mathlibAssetBytes.size === 0) {
              const current = Math.min(mathlibSeenAssets.size, mathlibPlanTotal);
              updateMathlibExtProgress(t.statusMathlibChunks(current, mathlibPlanTotal));
            }
            return;
          }
          if (isCoreWasm64AssetStage(stage) && coreAssetBytes.size === 0) {
            setCoreProgress(t.statusWasm64Downloading);
          }
        },
        onAssetProgress: ({ assetName, loaded, total, source }) => {
          if (!isCurrentStart() || total <= 0) return;
          const clampedLoaded = Math.min(total, Math.max(0, loaded));
          const sourceLabel =
            source === 'mirror'
              ? t.assetSourceMirror
              : source === 'cdn'
                ? t.assetSourceCdn
                : undefined;
          if (assetName.startsWith('lean-mathlib-') && mathlibPlanTotal > 0) {
            mathlibSeenAssets.add(assetName);
            const prev = mathlibAssetBytes.get(assetName);
            mathlibAssetBytes.set(assetName, {
              loaded: Math.max(prev?.loaded ?? 0, clampedLoaded),
              total: Math.max(prev?.total ?? 0, total),
            });
            let sumLoaded = 0;
            let sumTotal = 0;
            for (const entry of mathlibAssetBytes.values()) {
              sumLoaded += entry.loaded;
              sumTotal += entry.total;
            }
            const denom = Math.max(mathlibPlanTotalBytes, sumTotal, 1);
            const overall = Math.min(1, sumLoaded / denom);
            const current = Math.min(mathlibSeenAssets.size, mathlibPlanTotal);
            const loadedMb = (sumLoaded / (1024 * 1024)).toFixed(1);
            const totalMb = (denom / (1024 * 1024)).toFixed(1);
            updateMathlibExtProgress(
              t.statusMathlibChunks(
                current,
                mathlibPlanTotal,
                t.statusChunks(loadedMb, totalMb),
                sourceLabel,
              ),
            );
            maxReportedProgress = Math.max(maxReportedProgress, overall);
            options.setProgress(maxReportedProgress);
            return;
          }
          reportCoreAssetProgress({ assetName, loaded: clampedLoaded, total, source });
        },
        onMathlibPlan: ({ modules, chunks, totalBytes, heaviestImport }) => {
          if (!isCurrentStart()) return;
          lastHeaviestMathlibImport = heaviestImport ?? null;
          mathlibPlanTotal = chunks;
          mathlibPlanTotalBytes = totalBytes ?? 0;
          mathlibSeenAssets.clear();
          mathlibAssetBytes.clear();
          maxReportedProgress = 0;
          options.log(t.logMathlibOnDemandResolve(modules, chunks));
          if (chunks > 0) {
            updateMathlibExtProgress(t.statusMathlibChunks(0, chunks));
            options.setProgress(0);
          }
        },
      });
      if (!isCurrentStart()) {
        handle.server.dispose();
        throw new Error('Lean runtime start was superseded.');
      }
      activeRuntime = handle;
      return handle.server;
    },
    createConnection: options.createConnection,
    onDiagnostics: (params) => {
      const state = lastVerificationState;
      if (state && verificationStarter) {
        const liveUserCode = options.getCode();
        if (liveUserCode !== state.userCode) {
          diagnosticsView.setOracleVerdict?.(null);
          const { userDiagnostics } = splitOracleDiagnostics(
            params.diagnostics,
            state.bundle.suffixStartLine,
          );
          diagnosticsView.renderDiagnostics({
            uri: params.uri,
            diagnostics: shiftDiagnosticsFromPrefix(userDiagnostics, hiddenPrefix.lineCount),
          });
          return;
        }
        const verdict = evaluateKernelVerification({
          starterCode: verificationStarter,
          userCode: liveUserCode,
          diagnostics: params.diagnostics,
          suffixStartLine: state.bundle.suffixStartLine,
        });
        diagnosticsView.setOracleVerdict?.(verdict);
        const { userDiagnostics } = splitOracleDiagnostics(
          params.diagnostics,
          state.bundle.suffixStartLine,
        );
        diagnosticsView.renderDiagnostics({
          uri: params.uri,
          diagnostics: shiftDiagnosticsFromPrefix(userDiagnostics, hiddenPrefix.lineCount),
        });
        return;
      }
      diagnosticsView.setOracleVerdict?.(null);
      diagnosticsView.renderDiagnostics({
        uri: params.uri,
        diagnostics: shiftDiagnosticsFromPrefix(params.diagnostics, hiddenPrefix.lineCount),
      });
    },
    onFileProgress: (params) => {
      const shiftedRange = params.lineRange
        ? {
            startLine: Math.max(1, params.lineRange.startLine - hiddenPrefix.lineCount),
            endLine: Math.max(1, params.lineRange.endLine - hiddenPrefix.lineCount),
          }
        : undefined;
      diagnosticsView.handleFileProgress({
        uri: params.uri,
        processingCount: params.processingCount,
        ...(shiftedRange ? { lineRange: shiftedRange } : {}),
      });
    },
    onLog: options.log,
    diagnosticSettleMs: 300,
  });

  const syncEditorChange = () => {
    if (!session.isReady) return;
    changePending = false;
    const nextCode = toSessionCode(options.getCode());
    const nextImports = extractImportLines(nextCode);
    if (nextImports !== lastSyncedImports) {
      const arch = options.getSelectedArch();
      const activeExtensions = options.getActiveExtensions();
      if (hasOnDemandExtensionActive(arch, activeExtensions)) {
        const nextOnDemandImports = parseLeanImports(nextCode).filter(isOnDemandPackImport);
        const umbrella =
          arch === 'wasm64' && hasMathlibActive(activeExtensions)
            ? nextOnDemandImports.filter(isUmbrellaMathlibImport)
            : [];
        if (umbrella.length > 0) {
          const detail = t.mathlibUmbrellaBlocked(umbrella.join(', '));
          options.log(detail);
          options.setStatus(t.mathlibBudgetTitle, 'error');
          options
            .getCrashRecovery()
            .showMemoryLimitBanner?.(t.mathlibBudgetTitle, detail, activeExtensions.length > 0);
          return;
        }
        const nextSet = new Set(nextOnDemandImports);
        const newlyAdded = nextOnDemandImports.filter((mod) => !loadedMathlibImports.has(mod));
        const removed = [...loadedMathlibImports].filter((mod) => !nextSet.has(mod));
        const ext = activeExtensions
          .map((id) => extensionById(id, arch))
          .find((item) => item?.mode === 'on-demand');
        // 新增按需扩展 import 或移除/切换了旧按需 import（防 MEMFS 残留堆积，兼顾非 Chromium 浏览器）：
        // 立刻重建 Worker 释放旧 MEMFS 挂载，OPFS 磁盘分片缓存保持不变，实现快速无残留切换。
        if (ext && newlyAdded.length > 0) {
          options.log(t.logMathlibImportReload(newlyAdded.join(', ')));
          stop();
          void beginStart({ restore: false, drain: false });
          return;
        }
        if (removed.length > 0) {
          options.log(t.logMathlibMemfsClean(removed.join(', ')));
          stop();
          void beginStart({ restore: false, drain: false });
          return;
        }
      }
      if (memoryGuard.shouldRecycleOnImportChange()) {
        options.log(t.logMemoryImportRecycle(formatMb(memoryGuard.getSnapshot().peakBytes)));
        stop();
        void start();
        return;
      }
      if (options.syncExtensionsForCode) {
        const token = startToken;
        void options.syncExtensionsForCode(nextCode).then((mountedNew) => {
          if (token !== startToken || !session.isReady) return;
          if (mountedNew) {
            lastSyncedImports = nextImports;
            options.setStatus(t.libraryRestarting, 'loading');
            void restartForExtensions();
            return;
          }
          lastSyncedImports = nextImports;
          const latestCode = toSessionCode(options.getCode());
          lastEditAt = performance.now();
          session.change(latestCode);
          diagnosticsView.markChecking();
          memoryGuard.recordEdit();
          options.onScheduleGoal(0);
        });
        return;
      }
    }
    lastSyncedImports = nextImports;
    lastEditAt = performance.now();
    session.change(nextCode);
    diagnosticsView.markChecking();
    memoryGuard.recordEdit();
    // 内容变化后立即重算 Goal：plainGoal 排在 didChange 之后执行，
    // 避免用户敲完最后一步后 Goal 面板仍停留在旧结论。
    options.onScheduleGoal(0);
  };

  const flushChange = () => {
    if (!session.isReady || !changePending) return;
    window.clearTimeout(debounceTimer);
    syncEditorChange();
  };

  const stop = () => {
    cancelAutoStart();
    // 任何停止/回收都必须让「Start Lean」重新可点：作废在途启动并立即复位按钮，
    // 避免慢启动或异常停止后 startInflight 永久挂起、按钮长期 disabled。
    startToken += 1;
    startInflight = null;
    startingRuntime = false;
    startEl.disabled = false;
    options.getCrashRecovery().reset();
    memoryGuard.reset();
    window.clearTimeout(debounceTimer);
    activeRuntime = null;
    lastMemoryBytes = null;
    session.stop();
    engineEverReady = false;
    lastStartError = null;
    options.onResetGoalSupport();
    diagnosticsView.resetForStop();
    updateMathlibExtProgress(null);
    mathlibAssetBytes.clear();
    resetCoreProgressState();
    wasm64CacheHit = false;
    swBridge.resetProgressState();
    swBridge.clearLastAssetFallback();
    runStartedAt = 0;
    options.setStatus(memoryTier === 'low' ? t.statusLowMemory : t.statusIdle, 'idle');
    options.setProgress(0);
    options.setGoalText(t.goalPlaceholder);
    statementEl.hidden = true;
    startEl.textContent = switchingArch ? t.switchingRuntime : t.start;
    options.persistSession(false);
    options.log(t.logStopped);
  };

  const runStart = async (token: number): Promise<boolean> => {
    startingRuntime = true;
    lastStartError = null;
    mathlibPlanTotal = 0;
    mathlibPlanTotalBytes = 0;
    mathlibSeenAssets.clear();
    mathlibAssetBytes.clear();
    coreAssetBytes.clear();
    maxReportedProgress = 0;
    wasm64CacheHit = false;
    updateMathlibExtProgress(null);
    setCoreProgress(null);
    swBridge.clearLastAssetFallback();
    swBridge.resetProgressState();
    diagnosticsView.resetForStart();
    void navigator.storage?.persist?.().catch(() => {});
    options.setStatus(t.statusLoading, 'loading');
    options.setProgress(0);
    options.onBumpGoalSeq();
    const startedAt = performance.now();
    runStartedAt = startedAt;
    try {
      if ('serviceWorker' in navigator) {
        await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<void>((resolve) => window.setTimeout(resolve, 2000)),
        ]);
      }
      if (!freshHandled && new URLSearchParams(location.search).has('fresh')) {
        freshHandled = true;
        await clearRuntimeCache();
        options.log(t.logCacheCleared);
      }
      if (token !== startToken) return false;
      const startCode = toSessionCode(options.getCode());
      if (options.syncExtensionsForCode) {
        await options.syncExtensionsForCode(startCode);
        if (token !== startToken) return false;
      }
      lastSyncedImports = extractImportLines(startCode);
      await session.start(startCode);
      // 启动期间可能被 stop()/内存回收打断；陈旧的启动结果不得再改 UI。
      if (token !== startToken) return false;
      flushChange();
      switchingArch = false;
      startEl.textContent = t.stop;
      engineEverReady = true;
      diagnosticsView.hideLoadFailure();
      lastEditAt = performance.now();
      updateMathlibExtProgress(null);
      options.setStatus(t.statusWaitingDiagnostics, 'ready');
      options.persistSession(true);
      options.log(t.logInitialize(((performance.now() - startedAt) / 1000).toFixed(2)));
      options.getCrashRecovery().onStartSucceeded();
      options.onScheduleGoal(800);
      return true;
    } catch (error) {
      if (token !== startToken) return false;
      updateMathlibExtProgress(null);
      mathlibAssetBytes.clear();
      resetCoreProgressState();
      if (error instanceof MathlibBudgetExceededError) {
        const detail = formatBudgetDecision(error.decision);
        lastStartError = detail;
        options.persistSession(false);
        options.log(detail);
        options.setStatus(t.mathlibBudgetTitle, 'error');
        options
          .getCrashRecovery()
          .showMemoryLimitBanner?.(
            t.mathlibBudgetTitle,
            detail,
            options.getActiveExtensions().length > 0,
          );
        return false;
      }
      const message =
        error instanceof Error ? `${error.name}: ${error.message}` : formatWorkerError(error);
      lastStartError = message;
      options.persistSession(false);
      options.getCrashRecovery().onStartFailed(message, error);
      return false;
    } finally {
      if (token === startToken) startingRuntime = false;
    }
  };

  type StartSteps = {
    /** 是否在启动前恢复持久化的扩展选择；热挂载/回收重启时应跳过，避免重复下载。 */
    readonly restore?: boolean;
    /** 是否等待扩展选择队列；从 drain 内部触发的重启必须跳过，否则形成环。 */
    readonly drain?: boolean;
  };

  const beginStart = (steps: StartSteps = {}): Promise<boolean> => {
    options.getCrashRecovery().cancelAutoRecover();
    if (startInflight) return startInflight;
    if (!supportsLeanRuntime()) {
      const message = t.compatibilityError;
      lastStartError = message;
      options.setStatus(t.statusFailure(message), 'error');
      diagnosticsView.showLoadFailure(message, true);
      return Promise.resolve(false);
    }
    // 刚点下启动就立刻禁用按钮；同一轮启动前排空排队中的扩展变更，避免首启后二次重启。
    startEl.disabled = true;
    const token = ++startToken;
    const task = (async () => {
      try {
        if (steps.restore !== false) await options.restoreSavedExtensions();
        if (steps.drain !== false) await options.drainExtensionSelections();
        if (token !== startToken) return false;
        return await runStart(token);
      } catch (error) {
        // restore/drain 自身抛错时也要落回失败态，避免按钮停在 disabled。
        if (token !== startToken) return false;
        const message =
          error instanceof Error ? `${error.name}: ${error.message}` : formatWorkerError(error);
        lastStartError = message;
        options.persistSession(false);
        options.getCrashRecovery().onStartFailed(message, error);
        return false;
      } finally {
        if (token === startToken) {
          startInflight = null;
          startEl.disabled = false;
          if (!session.isReady) {
            switchingArch = false;
            startEl.textContent = t.start;
          }
        }
      }
    })();
    startInflight = task;
    return task;
  };

  const start = (): Promise<boolean> => beginStart();

  /**
   * 扩展库热挂载触发的重启：调用方本身就在 drainExtensionSelections 内，
   * 若再次 await drain 会与当前 drain 形成环；同时跳过 restore，避免把已提交的
   * 扩展重新下载一遍（存储配额紧张时会直接卡死按钮）。
   */
  const restartForExtensions = async (): Promise<void> => {
    stop();
    await beginStart({ restore: false, drain: false });
  };

  const run = (nextCode: string): Promise<LspDiagnostic[]> => {
    const recovery = options.getCrashRecovery();
    if (recovery.isRecoveryPending()) {
      return Promise.reject(new Error(recovery.getLastCrashMessage() || 'Lean process crashed'));
    }
    if (lastStartError) return Promise.reject(new Error(lastStartError));
    const crashAt = recovery.getLastCrashAt();
    const sessionCode = toSessionCode(nextCode);
    return session
      .run(sessionCode, () => {
        if (runStartedAt === 0) runStartedAt = performance.now();
        suppressSync = true;
        options.setCodeSilently(nextCode);
        suppressSync = false;
        lastSyncedImports = extractImportLines(sessionCode);
      })
      .then((list) => {
        if (recovery.getLastCrashAt() !== crashAt) {
          throw new Error(recovery.getLastCrashMessage() || 'Lean process crashed');
        }
        const state = lastVerificationState;
        if (state && verificationStarter) {
          const verdict = evaluateKernelVerification({
            starterCode: verificationStarter,
            userCode: nextCode,
            diagnostics: list,
            suffixStartLine: state.bundle.suffixStartLine,
          });
          diagnosticsView.setOracleVerdict?.(verdict);
          const { userDiagnostics } = splitOracleDiagnostics(list, state.bundle.suffixStartLine);
          return shiftDiagnosticsFromPrefix(userDiagnostics, hiddenPrefix.lineCount);
        }
        return shiftDiagnosticsFromPrefix(list, hiddenPrefix.lineCount);
      });
  };

  return {
    getLastEditAt: () => lastEditAt,
    getRunStartedAt: () => runStartedAt,
    getLastMemoryBytes: () => lastMemoryBytes,
    isReady: () => session.isReady,
    isActive: () => session.isReady || startingRuntime,
    isReadyOrStarting: () => session.isReady || session.state === 'starting',
    whenReady: () => session.whenReady(),
    getMemorySnapshot: () => memoryGuard.getSnapshot(),
    request: <T>(method: string, params: unknown, token?: LspCancellationToken) =>
      session.request<T>(method, params, token),
    setProcessing: (active: boolean) => memoryGuard.setProcessing(active),
    getOracleVerdict: () => diagnosticsView.getOracleVerdict?.() ?? null,
    setStarterCode: (nextStarterCode: string) => {
      verificationStarter =
        nextStarterCode && isExerciseStarter(nextStarterCode) ? nextStarterCode : null;
      lastVerificationState = null;
      diagnosticsView.setOracleVerdict?.(null);
    },
    setArchCeiling: (arch: LeanRuntimeArch) => refreshMemoryProfile(arch),
    scheduleAutoStart: () => {
      autoStartTimer = window.setTimeout(() => {
        autoStartTimer = undefined;
        void start();
      }, 400);
    },
    cancelAutoStart,
    flushChange,
    onContentChange: () => {
      options.getCrashRecovery().clearCrashedCode();
      options.onUpdateStatement();
      const liveCode = options.getCode();
      options.syncMathlibSwitchBanner?.(liveCode);
      diagnosticsView.onContentChanged(liveCode);
      if (suppressSync) return;
      changePending = true;
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(syncEditorChange, 350);
    },
    prepareForArchSwitch: () => {
      switchingArch = true;
      diagnosticsView.clearDiagnostics?.();
      startEl.textContent = t.switchingRuntime;
      startEl.disabled = true;
    },
    cancelArchSwitch: () => {
      if (!switchingArch) return;
      switchingArch = false;
      startEl.disabled = false;
      startEl.textContent = session.isReady ? t.stop : t.start;
    },
    onCrashTeardown: () => {
      // 崩溃同样要作废在途启动并复位按钮，否则自动恢复会复用挂起的 startInflight。
      startToken += 1;
      startInflight = null;
      startingRuntime = false;
      switchingArch = false;
      updateMathlibExtProgress(null);
      mathlibAssetBytes.clear();
      resetCoreProgressState();
      startEl.disabled = false;
      options.onBumpGoalSeq();
      memoryGuard.reset();
      activeRuntime = null;
      session.stop();
      engineEverReady = false;
      lastStartError = null;
      runStartedAt = 0;
      startEl.textContent = t.start;
      options.setGoalText(t.goalPlaceholder);
      statementEl.hidden = true;
      diagnosticsView.handleCrashDiagnostics();
    },
    reportCoreAssetProgress,
    start,
    stop,
    restartForExtensions,
    run,
    restart: async () => {
      cancelAutoStart();
      options.getCrashRecovery().prepareManualRestart();
      diagnosticsView.resetRunOk();
      startToken += 1;
      startInflight = null;
      startingRuntime = false;
      startEl.disabled = false;
      activeRuntime = null;
      session.stop();
      engineEverReady = false;
      return start();
    },
    dispose: () => {
      cancelAutoStart();
      window.clearTimeout(debounceTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      options.persistSession(session.isReady || session.state === 'starting');
      startToken += 1;
      startInflight = null;
      startingRuntime = false;
      resetCoreProgressState();
      activeRuntime = null;
      session.stop();
      memoryGuard.dispose();
    },
  };
};
