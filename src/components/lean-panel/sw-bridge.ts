/**
 * Service Worker 资产下载桥接器：
 * 注册 /sw.js，按当前架构过滤分片进度与回退消息，并上报首字节/完成埋点。
 */
import type { LeanRuntimeArch } from '../../site/device';
import type { CoreMessages, Locale } from '../../i18n/core';
import { track } from '../../site/telemetry';

export type SwProgressKind = 'idle' | 'loading' | 'ready' | 'error';

export type AssetFallbackInfo = {
  readonly name: string;
  readonly message: string;
};

type SwMessagePayload = {
  type?: string;
  name?: string;
  loaded?: number;
  total?: number;
  overallLoaded?: number;
  overallTotal?: number;
  message?: string;
  source?: string;
  arch?: string;
};

export type SwBridgeOptions = {
  readonly t: CoreMessages['playground'];
  readonly getSelectedArch: () => LeanRuntimeArch;
  readonly log: (message: string) => void;
  readonly setStatus: (text: string, kind: SwProgressKind) => void;
  readonly setProgress: (ratio: number | null) => void;
  /** 可选统一进度聚合回调：接管单资产进度上报，避免 SW 覆盖主线程魔搭/R2 聚合进度。 */
  readonly onAssetProgress?: (progress: {
    readonly assetName: string;
    readonly loaded: number;
    readonly total: number;
    readonly source?: 'mirror' | 'r2' | 'cdn';
  }) => void;
  readonly onProgressReset?: () => void;
  /** 返回 false 时忽略迟到或后台僵尸请求发来的下载进度，避免覆盖已就绪/未启动状态。 */
  readonly isAcceptingProgress?: () => boolean;
  readonly trackEvent?: typeof track;
  readonly locale?: Locale;
  readonly reloadPage?: () => void;
  readonly serviceWorker?:
    | (Pick<
        ServiceWorkerContainer,
        'register' | 'ready' | 'addEventListener' | 'removeEventListener'
      > & { readonly controller?: ServiceWorker | null })
    | null;
  readonly perfNow?: () => number;
};

const SW_UPDATE_MESSAGES: Record<
  Locale,
  {
    message: string;
    mismatchMessage: string;
    action: string;
    upgradingAction: string;
    forceAction: string;
    dismiss: string;
    timeoutHint: string;
  }
> = {
  zh: {
    message: '发现新版本',
    mismatchMessage: '检测到运行时版本已更新，请刷新页面以继续',
    action: '点击刷新升级',
    upgradingAction: '升级中…',
    forceAction: '强制刷新',
    dismiss: '稍后',
    timeoutHint: '新版本仍在激活中，请稍后手动刷新页面。',
  },
  en: {
    message: 'A new version is available',
    mismatchMessage: 'Runtime version updated; reload to continue',
    action: 'Reload to upgrade',
    upgradingAction: 'Upgrading...',
    forceAction: 'Reload now',
    dismiss: 'Later',
    timeoutHint: 'New version is still activating; please reload the page manually.',
  },
};

export type SwBridge = {
  readonly resetProgressState: () => void;
  readonly hasAssetProgress: () => boolean;
  readonly getLastAssetFallback: () => AssetFallbackInfo | null;
  readonly clearLastAssetFallback: () => void;
  readonly dispose: () => void;
};

const MIB = 1048576;
const CONTROLLER_CHANGE_WAIT_MS = 4000;

export const createSwBridge = (options: SwBridgeOptions): SwBridge => {
  const {
    t,
    getSelectedArch,
    log,
    setStatus,
    setProgress,
    onProgressReset,
    trackEvent = track,
    perfNow = () => performance.now(),
  } = options;
  const sw =
    options.serviceWorker !== undefined
      ? options.serviceWorker
      : typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? navigator.serviceWorker
        : null;

  let assetProgressSeen = false;
  let lastAssetFallback: AssetFallbackInfo | null = null;
  const assetTelemetry = { started: false, completed: false, startedAt: 0 };
  const locale = options.locale ?? 'zh';
  let activeRegistration: ServiceWorkerRegistration | null = null;
  let updateBannerEl: HTMLElement | null = null;
  let reloadRequested = false;
  let forceReloadReady = false;
  let reloadTimer: number | undefined;
  let cleanupRegistration: (() => void) | null = null;
  let disposed = false;

  const triggerReload = () => {
    if (options.reloadPage) options.reloadPage();
    else window.location.reload();
  };

  const removeUpdateBanner = () => {
    updateBannerEl?.remove();
    updateBannerEl = null;
  };

  const detachControllerChange = () => {
    sw?.removeEventListener('controllerchange', onControllerChange as EventListener);
  };

  const onControllerChange = () => {
    if (!reloadRequested) return;
    reloadRequested = false;
    detachControllerChange();
    if (reloadTimer !== undefined) {
      window.clearTimeout(reloadTimer);
      reloadTimer = undefined;
    }
    triggerReload();
  };

  const requestUpgrade = (worker: ServiceWorker | null, actionBtn?: HTMLButtonElement) => {
    if (reloadRequested) return;
    const labels = SW_UPDATE_MESSAGES[locale] ?? SW_UPDATE_MESSAGES.zh;
    // 第一次点击超时后若用户再次点击，直接触发刷新避免重复卡在 SKIP_WAITING。
    if (forceReloadReady) {
      forceReloadReady = false;
      triggerReload();
      return;
    }
    // 动态取最新 waiting worker，避免闭包里持有已失效或已替换的旧引用。
    const targetWorker = activeRegistration?.waiting ?? worker;
    if (
      !targetWorker ||
      targetWorker.state === 'activated' ||
      targetWorker.state === 'redundant' ||
      sw?.controller === targetWorker
    ) {
      triggerReload();
      return;
    }
    reloadRequested = true;
    if (actionBtn) {
      actionBtn.disabled = true;
      actionBtn.textContent = labels.upgradingAction;
    }
    try {
      targetWorker.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      // 极端环境下 postMessage 失败时直接刷新以尝试恢复。
      reloadRequested = false;
      if (actionBtn) {
        actionBtn.disabled = false;
        actionBtn.textContent = labels.action;
      }
      triggerReload();
      return;
    }
    sw?.addEventListener('controllerchange', onControllerChange as EventListener);
    reloadTimer = window.setTimeout(() => {
      reloadTimer = undefined;
      if (!reloadRequested) return;
      // 不在 controllerchange 尚未到达时无条件重刷，避免旧控制器下陷入刷新循环；
      // 但同步更新横幅可见文案并提供“强制刷新”入口，防止移动端静默失败。
      reloadRequested = false;
      forceReloadReady = true;
      detachControllerChange();
      const textEl = updateBannerEl?.querySelector<HTMLElement>('[data-role="sw-update-text"]');
      if (textEl) textEl.textContent = labels.timeoutHint;
      if (actionBtn) {
        actionBtn.disabled = false;
        actionBtn.textContent = labels.forceAction;
      }
      log(labels.timeoutHint);
    }, CONTROLLER_CHANGE_WAIT_MS);
  };

  const showUpdateBanner = (
    worker: ServiceWorker | null,
    bannerOptions?: { versionMismatch?: boolean },
  ) => {
    if (disposed || typeof document === 'undefined') return;
    if (!worker && !bannerOptions?.versionMismatch) return;
    if (updateBannerEl) {
      if (bannerOptions?.versionMismatch) {
        const labels = SW_UPDATE_MESSAGES[locale] ?? SW_UPDATE_MESSAGES.zh;
        const textEl = updateBannerEl.querySelector<HTMLElement>('[data-role="sw-update-text"]');
        if (textEl) textEl.textContent = labels.mismatchMessage;
      }
      return;
    }
    const labels = SW_UPDATE_MESSAGES[locale] ?? SW_UPDATE_MESSAGES.zh;
    const banner = document.createElement('div');
    banner.dataset.role = 'sw-update-banner';
    banner.setAttribute('role', bannerOptions?.versionMismatch ? 'alert' : 'status');
    banner.setAttribute('aria-live', bannerOptions?.versionMismatch ? 'assertive' : 'polite');
    banner.className =
      'fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-accent/45 bg-panel px-4 py-2.5 text-xs text-fg shadow-[var(--shadow)] max-[520px]:w-[calc(100vw-24px)] max-[520px]:justify-between';
    const text = document.createElement('span');
    text.dataset.role = 'sw-update-text';
    text.textContent = bannerOptions?.versionMismatch ? labels.mismatchMessage : labels.message;
    const action = document.createElement('button');
    action.type = 'button';
    action.dataset.role = 'sw-update-reload';
    action.className =
      'cursor-pointer shrink-0 whitespace-nowrap rounded-lg bg-accent px-3 py-1.5 text-xs font-[650] text-accent-contrast disabled:opacity-55 max-[1024px]:min-h-11 touch:min-h-11';
    action.textContent = labels.action;
    action.addEventListener('click', () => requestUpgrade(worker, action));
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.dataset.role = 'sw-update-dismiss';
    dismiss.setAttribute('aria-label', labels.dismiss);
    dismiss.className =
      'cursor-pointer shrink-0 whitespace-nowrap rounded-md border border-line px-2 py-1 text-xs text-muted hover:text-fg max-[1024px]:min-h-11 touch:min-h-11';
    dismiss.textContent = labels.dismiss;
    dismiss.addEventListener('click', () => removeUpdateBanner());
    banner.append(text, action, dismiss);
    document.body.append(banner);
    updateBannerEl = banner;
  };

  const watchRegistration = (registration: ServiceWorkerRegistration | null | undefined) => {
    if (disposed || !registration || typeof registration.addEventListener !== 'function') return;
    activeRegistration = registration;
    const installingCleanups = new Set<() => void>();
    const onUpdateFound = () => {
      if (disposed) return;
      const installing = registration.installing;
      if (!installing) return;
      const detachInstalling = () => {
        installing.removeEventListener?.('statechange', onStateChange);
        installingCleanups.delete(detachInstalling);
      };
      const onStateChange = () => {
        if (disposed) {
          detachInstalling();
          return;
        }
        if (installing.state === 'redundant') {
          detachInstalling();
          return;
        }
        if (installing.state !== 'installed') return;
        detachInstalling();
        const hasExistingController = Boolean(sw?.controller || registration.active);
        if (hasExistingController && installing !== registration.active) {
          showUpdateBanner(registration.waiting ?? installing);
        }
      };
      installingCleanups.add(detachInstalling);
      installing.addEventListener?.('statechange', onStateChange);
      onStateChange();
    };
    registration.addEventListener('updatefound', onUpdateFound);
    cleanupRegistration = () => {
      registration.removeEventListener('updatefound', onUpdateFound);
      for (const cleanup of [...installingCleanups]) cleanup();
      installingCleanups.clear();
    };
    if (registration.waiting) showUpdateBanner(registration.waiting);
  };

  const registerServiceWorker = async () => {
    if (!sw || disposed) return;
    const startedAt = perfNow();
    try {
      const registration = await sw.register('/sw.js', { updateViaCache: 'none' });
      if (disposed) return;
      watchRegistration(registration as ServiceWorkerRegistration);
      await sw.ready;
      if (disposed) return;
      log(t.logSwReady);
      trackEvent('sw', { ok: true, ms: perfNow() - startedAt });
    } catch (error) {
      if (disposed) return;
      const message = error instanceof Error ? error.message : String(error);
      log(t.logSwFailed(message));
      trackEvent('sw', { ok: false, ms: perfNow() - startedAt, message });
    }
  };
  void registerServiceWorker();

  const onMessage = (event: MessageEvent<SwMessagePayload>) => {
    const data = event.data;
    const arch = getSelectedArch();
    // 同源多标签页可能同时使用不同架构；只看当前面板架构的进度与回退。
    if (data?.arch && data.arch !== arch) return;
    if (data?.type === 'lean-runtime-version-mismatch') {
      const detail = data.message ?? t.swVersionMismatchFallback;
      log(detail);
      showUpdateBanner(activeRegistration?.waiting ?? null, { versionMismatch: true });
      return;
    }
    if (data?.type === 'lean-asset-fallback' && data.name) {
      lastAssetFallback = { name: data.name, message: data.message ?? t.assetFallbackUnknown };
      log(t.statusChunkFallback(data.name, lastAssetFallback.message));
      return;
    }
    if (data?.type !== 'lean-asset-progress' || !data.name || !data.loaded || !data.total) return;
    if (options.isAcceptingProgress && !options.isAcceptingProgress()) return;

    const loaded = data.overallLoaded ?? data.loaded;
    const total = data.overallTotal ?? data.total;
    if (total <= 0) return;
    assetProgressSeen = true;
    const downloaded = loaded >= total;

    if (!assetTelemetry.started) {
      assetTelemetry.started = true;
      assetTelemetry.startedAt = perfNow();
      trackEvent('assets', {
        phase: 'first_bytes',
        source: data.source ?? 'unknown',
        arch,
      });
    }
    if (downloaded && !assetTelemetry.completed) {
      assetTelemetry.completed = true;
      trackEvent('assets', {
        phase: 'complete',
        bytes: total,
        ms: perfNow() - assetTelemetry.startedAt,
        arch,
      });
    }
    if (options.onAssetProgress) {
      const normalizedSource =
        data.source === 'mirror' || data.source === 'r2' || data.source === 'cdn'
          ? data.source
          : undefined;
      options.onAssetProgress({
        assetName: data.name,
        loaded: data.loaded,
        total: data.total,
        ...(normalizedSource !== undefined ? { source: normalizedSource } : {}),
      });
      return;
    }
    const sourceLabel =
      data.source === 'mirror'
        ? t.assetSourceMirror
        : data.source === 'r2' || data.source === 'cdn'
          ? t.assetSourceCdn
          : undefined;
    const chunkText = t.statusChunks((loaded / MIB).toFixed(1), (total / MIB).toFixed(1));
    setStatus(
      downloaded
        ? t.statusStarting
        : total < 0.1 * MIB
          ? t.statusLoading
          : sourceLabel
            ? `${chunkText} · ${sourceLabel}`
            : chunkText,
      'loading',
    );
    setProgress(loaded / total);
  };

  sw?.addEventListener('message', onMessage as EventListener);

  return {
    resetProgressState: () => {
      assetProgressSeen = false;
      assetTelemetry.started = false;
      assetTelemetry.completed = false;
      try {
        sw?.controller?.postMessage?.({ type: 'lean-reset-progress', arch: getSelectedArch() });
      } catch {
        // 忽略正在重启或已脱离的 Service Worker
      }
      onProgressReset?.();
    },
    hasAssetProgress: () => assetProgressSeen,
    getLastAssetFallback: () => lastAssetFallback,
    clearLastAssetFallback: () => {
      lastAssetFallback = null;
    },
    dispose: () => {
      disposed = true;
      sw?.removeEventListener('message', onMessage as EventListener);
      detachControllerChange();
      cleanupRegistration?.();
      cleanupRegistration = null;
      if (reloadTimer !== undefined) {
        window.clearTimeout(reloadTimer);
        reloadTimer = undefined;
      }
      reloadRequested = false;
      forceReloadReady = false;
      removeUpdateBanner();
    },
  };
};
