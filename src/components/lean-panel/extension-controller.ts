/**
 * 运行时架构（wasm32 / wasm64）与扩展库按需加载控制器：
 * 负责扩展依赖展开、按架构隔离的默认勾选偏好、队列防重入、
 * sessionStorage/localStorage 持久化、缓存释放生命周期以及架构切换同步。
 */
import {
  DEFAULT_RUNTIME_ARCH,
  probeMemory64Support,
  type LeanRuntimeArch,
} from '../../site/device';
import type { CoreMessages } from '../../i18n/core';
import { wasm64Available } from '../../runtime/lean-wasm64-available';
import { getRuntimeVersionInfo } from '../../runtime/runtime-version';
import { isMathlibExtensionId } from '../../runtime/mathlib-on-demand';
import {
  attachOpfsNamespaceLease,
  releaseAttachedOpfsNamespaceLease,
  takeAttachedOpfsNamespaceLease,
} from '../../runtime/opfs-pack-store';
import {
  codeImportsMathlib,
  extensionById,
  inferExtensionsFromImports,
  loadExtensionPacks,
  preferredMathlibExtensionId,
  resolveExtensionIds,
  runtimeExtensions,
  runtimeExtensionsFor,
  type ExtensionPacks,
  type RuntimeArch,
  type RuntimeExtensionId,
} from '../../runtime/runtime-extensions';
import {
  getDefaultExtensions,
  getRuntimeArch,
  readRuntimeSession,
  setDefaultExtensions,
  setRuntimeArch,
  writeRuntimeSession,
} from '../../site/settings';

type StatusKind = 'idle' | 'loading' | 'ready' | 'error';

export type ExtensionControllerOptions = {
  readonly host: HTMLElement;
  readonly t: CoreMessages['playground'];
  readonly requiredExtensions: readonly RuntimeExtensionId[];
  /** 为 true 时隔离全局架构/扩展库会话（如自然数游戏、课程、挑战），不继承编辑器的 wasm64 与 Mathlib。 */
  readonly isolateRuntime?: boolean;
  readonly getCode?: () => string;
  readonly log: (message: string) => void;
  readonly setStatus: (text: string, kind: StatusKind) => void;
  /** 可选独立扩展下载进度槽位，避免与 SW 内核下载进度抢占同一状态胶囊。 */
  readonly setExtensionProgress?: (text: string | null) => void;
  readonly closeMenus: () => void;
  readonly isSessionActive: () => boolean;
  readonly onBeforeArchRestart?: () => void;
  readonly onArchRestartCancelled?: () => void;
  readonly restartSession: () => Promise<void>;
  readonly onArchChanged?: (arch: LeanRuntimeArch) => void;
  readonly onExtensionsChanged?: (extensions: readonly RuntimeExtensionId[]) => void;
  readonly hasExtensionOnArch?: (arch: RuntimeArch, id: RuntimeExtensionId) => boolean;
  readonly resolveIds?: typeof resolveExtensionIds;
  readonly loadPacks?: typeof loadExtensionPacks;
  readonly probeMemory64?: typeof probeMemory64Support;
  readonly isWasm64Published?: typeof wasm64Available;
};

const isRuntimeExtensionId = (id: string): id is RuntimeExtensionId =>
  runtimeExtensions.some((extension) => extension.id === id);

const encodeDefaultExtensions = (
  byArch: Readonly<Record<RuntimeArch, ReadonlySet<RuntimeExtensionId>>>,
): string[] => [
  ...[...byArch.wasm32].map((id) => `wasm32:${id}`),
  ...[...byArch.wasm64].map((id) => `wasm64:${id}`),
];

export const createExtensionController = (options: ExtensionControllerOptions) => {
  const {
    host,
    t,
    requiredExtensions,
    isolateRuntime = false,
    log,
    setStatus,
    setExtensionProgress,
    closeMenus,
    isSessionActive,
    restartSession,
  } = options;
  const loadPacks = options.loadPacks ?? loadExtensionPacks;
  const memory64Supported = options.probeMemory64
    ? options.probeMemory64()
    : probeMemory64Support();
  const wasm64Published = options.isWasm64Published
    ? options.isWasm64Published()
    : wasm64Available();
  let selectedArch: LeanRuntimeArch =
    !isolateRuntime && getRuntimeArch() === 'wasm64' && memory64Supported && wasm64Published
      ? 'wasm64'
      : DEFAULT_RUNTIME_ARCH;

  // 课程声明 requires 但 wasm64 尚未发布对应扩展时，先把 wasm64 退回稳定版 wasm32。
  const resolveForArch = options.resolveIds ?? resolveExtensionIds;
  const extensionAvailableOn =
    options.hasExtensionOnArch ??
    ((arch: RuntimeArch, id: RuntimeExtensionId) => extensionById(id, arch)?.arch === arch);
  const wasm64BlockedByExtensions = requiredExtensions.some(
    (id) => !extensionAvailableOn('wasm64', id),
  );
  const autoStableFromWasm64 = wasm64BlockedByExtensions && selectedArch === 'wasm64';
  if (autoStableFromWasm64) {
    selectedArch = DEFAULT_RUNTIME_ARCH;
    if (!isolateRuntime) setRuntimeArch(selectedArch);
  }

  const savedSession = isolateRuntime ? null : readRuntimeSession();
  const sessionExtensionIds = (savedSession?.extensions ?? []).filter(isRuntimeExtensionId);

  // 按架构隔离默认勾选偏好（例如 wasm32 勾 Std 不应隐式触发 wasm64 280MB Std 默认下载）；
  // 旧版未带前缀的纯 id 兼容视为 wasm32 偏好。
  const defaultExtensionsByArch: Record<RuntimeArch, Set<RuntimeExtensionId>> = {
    wasm32: new Set<RuntimeExtensionId>(),
    wasm64: new Set<RuntimeExtensionId>(),
  };
  if (!isolateRuntime) {
    for (const raw of getDefaultExtensions()) {
      if (raw.startsWith('wasm32:')) {
        const id = raw.slice('wasm32:'.length);
        if (isRuntimeExtensionId(id) && extensionAvailableOn('wasm32', id)) {
          defaultExtensionsByArch.wasm32.add(id);
        }
      } else if (raw.startsWith('wasm64:')) {
        const id = raw.slice('wasm64:'.length);
        if (isRuntimeExtensionId(id) && extensionAvailableOn('wasm64', id)) {
          defaultExtensionsByArch.wasm64.add(id);
        }
      } else if (isRuntimeExtensionId(raw) && extensionAvailableOn('wasm32', raw)) {
        defaultExtensionsByArch.wasm32.add(raw);
      }
    }
  }

  const navEntry = performance?.getEntriesByType?.('navigation')[0] as
    PerformanceNavigationTiming | undefined;
  const resumeRuntime =
    !isolateRuntime && savedSession?.active === true && navEntry?.type !== 'reload';

  const extensionPackCache = new Map<string, ExtensionPacks>();
  const packCacheKey = (arch: RuntimeArch, id: RuntimeExtensionId): string => `${arch}:${id}`;
  const activeExtensions = new Set<RuntimeExtensionId>();
  let extensionPacks: ExtensionPacks = {};
  let desiredExtensions = new Set<RuntimeExtensionId>();
  let pendingSelection: Set<RuntimeExtensionId> | null = null;
  let restorePromise: Promise<void> | null = null;
  let activeDrainPromise: Promise<void> | null = null;
  /** 架构切换代际：在途扩展加载若发现代际变化必须放弃写入缓存与提交选择。 */
  let archEpoch = 0;
  let selectionEpoch = 0;

  const libraryButtons = [...host.querySelectorAll<HTMLButtonElement>('[data-library]')];
  const defaultCheckboxes = [...host.querySelectorAll<HTMLInputElement>('[data-library-default]')];
  const mathlibOnDemandRowEl = host.querySelector<HTMLElement>(
    '[data-role="mathlib-ondemand-row"]',
  );
  const mathlibOnDemandBtnEl = host.querySelector<HTMLButtonElement>(
    '[data-role="mathlib-ondemand-enable"]',
  );
  const mountedLibrariesEl = host.querySelector<HTMLElement>('[data-role="mounted-libraries"]');
  const mathlibSwitchBannerEl = host.querySelector<HTMLElement>(
    '[data-role="mathlib-switch-banner"]',
  );
  const mathlibSwitchBtnEl = host.querySelector<HTMLButtonElement>(
    '[data-role="mathlib-switch-btn"]',
  );
  const releaseAllEl = host.querySelector<HTMLButtonElement>('[data-role="release-all-libraries"]');
  const runtimeArchLabelEl = host.querySelector<HTMLElement>('[data-role="runtime-arch-label"]');
  const runtimeVersionBadgeEl = host.querySelector<HTMLElement>(
    '[data-role="runtime-version-badge"]',
  );
  const runtimeArchNoteEl = host.querySelector<HTMLElement>('[data-role="runtime-arch-note"]');
  const runtimeArchButtons = [...host.querySelectorAll<HTMLButtonElement>('[data-runtime-arch]')];

  const librariesUnavailable = () =>
    selectedArch === 'wasm64' && runtimeExtensionsFor('wasm64').length === 0;
  const archOfElement = (element: HTMLElement): RuntimeArch =>
    (element.dataset.extensionArch as RuntimeArch | undefined) ?? 'wasm32';
  const extensionAvailable = (id: RuntimeExtensionId) => extensionAvailableOn(selectedArch, id);
  const persistSession = (active: boolean) => {
    if (isolateRuntime) return;
    writeRuntimeSession({ active, extensions: [...activeExtensions] });
  };

  const activeDependentsOf = (
    id: RuntimeExtensionId,
    set: ReadonlySet<RuntimeExtensionId> = activeExtensions,
  ) =>
    runtimeExtensionsFor(selectedArch).filter(
      (extension) =>
        extension.id !== id && set.has(extension.id) && extension.requires.includes(id),
    );

  const resolveWasm64MathlibId = (): RuntimeExtensionId | undefined => {
    const preferred = preferredMathlibExtensionId('wasm64');
    if (preferred && extensionAvailableOn('wasm64', preferred)) return preferred;
    for (const candidate of ['mathlib-full', 'mathlib-core-tactics', 'mathlib'] as const) {
      if (extensionAvailableOn('wasm64', candidate)) return candidate;
    }
    return undefined;
  };

  const syncLibraryButtons = () => {
    for (const button of libraryButtons) {
      const id = button.dataset.library as RuntimeExtensionId;
      const visible = archOfElement(button) === selectedArch;
      const row = button.closest<HTMLElement>('[data-extension-row]');
      if (row) row.hidden = !visible;
      button.hidden = !visible;
      const active = visible && extensionAvailable(id) && activeExtensions.has(id);
      const dependents = active ? activeDependentsOf(id) : [];
      button.textContent = active ? t.libraryRelease : t.libraryLoad;
      button.dataset.state = active ? 'loaded' : 'idle';
      if (dependents.length > 0) {
        button.title = t.libraryRequiredBy(dependents.map((item) => item.label).join(' / '));
      } else {
        button.removeAttribute('title');
      }
      button.disabled =
        librariesUnavailable() || !visible || !extensionAvailable(id) || dependents.length > 0;
    }
    if (mathlibOnDemandRowEl && mathlibOnDemandBtnEl) {
      const mathlibId = resolveWasm64MathlibId();
      const showCrossArch = selectedArch === 'wasm32' && mathlibId !== undefined;
      mathlibOnDemandRowEl.hidden = !showCrossArch;
      const blockedReason = wasm64Note();
      mathlibOnDemandBtnEl.disabled = !showCrossArch || blockedReason !== '';
      mathlibOnDemandBtnEl.title = blockedReason || t.mathlibOnDemandSwitchHint;
    }
    if (mountedLibrariesEl) {
      if (activeExtensions.size === 0) {
        mountedLibrariesEl.textContent = t.mountedLibrariesEmpty;
      } else {
        const labels = [...activeExtensions].map(
          (id) => extensionById(id, selectedArch)?.label ?? id,
        );
        mountedLibrariesEl.textContent = labels.join(' · ');
      }
    }
    if (releaseAllEl) releaseAllEl.disabled = activeExtensions.size === 0;
  };

  const formatExtensionLabelWithDeps = (id: RuntimeExtensionId, arch: RuntimeArch): string => {
    const ext = extensionById(id, arch);
    const label = ext?.label ?? id;
    if (!ext || ext.requires.length === 0) return label;
    const deps = ext.requires.map((depId) => extensionById(depId, arch)?.label ?? depId).join(', ');
    return t.libraryWithDeps(label, deps);
  };

  const syncMathlibSwitchBanner = (code: string) => {
    if (!mathlibSwitchBannerEl) return;
    const mathlibId = resolveWasm64MathlibId();
    const shouldShow =
      selectedArch === 'wasm32' &&
      mathlibId !== undefined &&
      wasm64Note() === '' &&
      codeImportsMathlib(code);
    mathlibSwitchBannerEl.hidden = !shouldShow;
  };

  const syncDefaultCheckboxes = () => {
    const defaultsForArch = defaultExtensionsByArch[selectedArch];
    for (const input of defaultCheckboxes) {
      const id = input.dataset.libraryDefault as RuntimeExtensionId;
      const visible = archOfElement(input) === selectedArch;
      input.hidden = !visible;
      input.checked = visible && extensionAvailable(id) && defaultsForArch.has(id);
      input.disabled = librariesUnavailable() || !visible || !extensionAvailable(id);
    }
  };

  for (const input of defaultCheckboxes) {
    input.addEventListener('change', () => {
      if (librariesUnavailable() || archOfElement(input) !== selectedArch) return;
      const id = input.dataset.libraryDefault as RuntimeExtensionId;
      const defaultsForArch = defaultExtensionsByArch[selectedArch];
      if (input.checked) {
        for (const dependency of resolveForArch([id], selectedArch)) {
          defaultsForArch.add(dependency);
        }
      } else {
        defaultsForArch.delete(id);
        for (const extension of runtimeExtensionsFor(selectedArch)) {
          if (extension.requires.includes(id)) defaultsForArch.delete(extension.id);
        }
      }
      setDefaultExtensions(encodeDefaultExtensions(defaultExtensionsByArch));
      syncDefaultCheckboxes();
    });
  }
  syncDefaultCheckboxes();

  const wasm64Note = () =>
    !memory64Supported
      ? t.runtimeWasm64Unsupported
      : !wasm64Published
        ? t.runtimeWasm64NotPublished
        : wasm64BlockedByExtensions
          ? t.runtimeWasm64NoLibraries
          : '';

  const syncRuntimeArchUi = () => {
    const versionInfo = getRuntimeVersionInfo(selectedArch);
    if (runtimeArchLabelEl) {
      runtimeArchLabelEl.textContent = `${t.runtimeTitle}: ${selectedArch === 'wasm64' ? t.runtimeWasm64 : 'wasm32'} · ${versionInfo.cacheKey}`;
    }
    if (runtimeVersionBadgeEl) {
      runtimeVersionBadgeEl.textContent = versionInfo.badge;
    }
    const wasm64Unavailable = wasm64Note() !== '';
    for (const button of runtimeArchButtons) {
      const arch = button.dataset.runtimeArch as LeanRuntimeArch;
      const active = arch === selectedArch;
      button.dataset.active = String(active);
      button.setAttribute('aria-checked', String(active));
      if (arch === 'wasm64' && wasm64Unavailable) button.disabled = true;
    }
    if (runtimeArchNoteEl) {
      runtimeArchNoteEl.textContent =
        wasm64Note() || (selectedArch === 'wasm64' ? t.runtimeWasm64AssetNote : '');
    }
    syncDefaultCheckboxes();
    syncLibraryButtons();
  };

  const commitExtensionSet = (
    ids: Iterable<RuntimeExtensionId>,
    arch: RuntimeArch,
    buildPacks = true,
  ) => {
    const list = [...ids];
    const merged: ExtensionPacks = {};
    if (buildPacks) {
      for (const id of list) {
        const pack = extensionPackCache.get(packCacheKey(arch, id));
        if (pack) Object.assign(merged, pack);
      }
    }
    extensionPacks = merged;
    activeExtensions.clear();
    for (const id of list) activeExtensions.add(id);
    desiredExtensions = new Set(activeExtensions);
    options.onExtensionsChanged?.(list);
  };

  const prunePackCache = (keep: ReadonlySet<RuntimeExtensionId>, arch: RuntimeArch) => {
    const prefix = `${arch}:`;
    for (const key of [...extensionPackCache.keys()]) {
      if (!key.startsWith(prefix)) continue;
      const id = key.slice(prefix.length) as RuntimeExtensionId;
      if (!keep.has(id)) {
        const packs = extensionPackCache.get(key);
        if (packs) void releaseAttachedOpfsNamespaceLease(packs);
        extensionPackCache.delete(key);
      }
    }
  };

  /** 清空主线程持有的扩展包缓存并重置加载标志，供退出/退后台/硬限时立即释放内存。 */
  const clearPackCache = () => {
    archEpoch += 1;
    for (const packs of extensionPackCache.values()) {
      void releaseAttachedOpfsNamespaceLease(packs);
    }
    extensionPackCache.clear();
    extensionPacks = {};
    restorePromise = null;
  };

  const loadMissingPacks = async (
    ids: readonly RuntimeExtensionId[],
    arch: RuntimeArch = selectedArch,
  ): Promise<boolean> => {
    const epoch = archEpoch;
    const missing = ids.filter((id) => !extensionPackCache.has(packCacheKey(arch, id)));
    if (missing.length === 0) return false;
    const total = missing.length;
    try {
      for (let index = 0; index < total; index += 1) {
        const id = missing[index]!;
        const step = index + 1;
        const fallbackLabel = formatExtensionLabelWithDeps(id, arch);
        const updateProgress = (ratio: number, progressLabel?: string) => {
          if (epoch !== archEpoch) return;
          const clamped = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
          const percent = `${Math.round(clamped * 100)}%`;
          const label = progressLabel ? formatExtensionLabelWithDeps(id, arch) : fallbackLabel;
          const progressText = t.statusLibraryProgress(label, percent, step, total);
          if (setExtensionProgress) setExtensionProgress(progressText);
          else setStatus(progressText, 'loading');
          const button = libraryButtons.find(
            (item) => item.dataset.library === id && archOfElement(item) === arch,
          );
          if (button) button.textContent = t.libraryLoading(percent);
        };
        updateProgress(0);
        const packs = await loadPacks(
          [id],
          (ratio, progressLabel) => updateProgress(ratio, progressLabel),
          arch,
          arch === 'wasm64' ? { retainInMemory: false } : undefined,
        );
        if (epoch !== archEpoch) {
          void releaseAttachedOpfsNamespaceLease(packs);
          return false;
        }
        // wasm64 扩展包已由 OPFS 持久化，由 loadWasm64Runtime 按 id 挂载，无需在主线程保留 packs。
        const cached = arch === 'wasm64' ? {} : packs;
        if (arch === 'wasm64') {
          attachOpfsNamespaceLease(cached, takeAttachedOpfsNamespaceLease(packs));
        }
        extensionPackCache.set(packCacheKey(arch, id), cached);
      }
      return true;
    } finally {
      if (epoch === archEpoch) setExtensionProgress?.(null);
    }
  };

  const applyExtensionSelection = async (next: Set<RuntimeExtensionId>) => {
    const epoch = archEpoch;
    const arch = selectedArch;
    const previous = new Set(activeExtensions);
    const resolved = resolveForArch(next, arch);
    const wasActive = isSessionActive();
    try {
      const downloaded = await loadMissingPacks(resolved, arch);
      if (epoch !== archEpoch) return;
      prunePackCache(new Set(resolved), arch);
      commitExtensionSet(resolved, arch, arch !== 'wasm64');
      syncLibraryButtons();
      if (wasActive) {
        setStatus(t.libraryRestarting, 'loading');
        await restartSession();
      } else {
        if (downloaded && !isSessionActive()) setStatus(t.statusIdle, 'idle');
        options.onArchRestartCancelled?.();
      }
    } catch (error) {
      if (epoch !== archEpoch) return;
      const message = error instanceof Error ? error.message : String(error);
      log(t.libraryError(message));
      setStatus(t.libraryError(message), 'error');
      prunePackCache(previous, arch);
      commitExtensionSet(previous, arch, arch !== 'wasm64');
      syncLibraryButtons();
      options.onArchRestartCancelled?.();
    }
    if (epoch === archEpoch) persistSession(isSessionActive());
  };

  const drainExtensionSelections = (): Promise<void> => {
    if (activeDrainPromise) return activeDrainPromise;
    if (!pendingSelection) return restorePromise ?? Promise.resolve();
    activeDrainPromise = (async () => {
      if (restorePromise) await restorePromise;
      syncLibraryButtons();
      try {
        while (pendingSelection) {
          const next = pendingSelection;
          pendingSelection = null;
          await applyExtensionSelection(next);
        }
      } finally {
        activeDrainPromise = null;
        syncLibraryButtons();
      }
    })();
    return activeDrainPromise;
  };

  const enqueueExtensionSelection = (next: Set<RuntimeExtensionId>) => {
    selectionEpoch += 1;
    desiredExtensions = new Set(next);
    pendingSelection = new Set(next);
    restorePromise ??= Promise.resolve();
    void drainExtensionSelections();
  };

  const selectRuntimeArch = (button: HTMLButtonElement) => {
    const nextArch = button.dataset.runtimeArch as LeanRuntimeArch;
    const blockedReason = nextArch === 'wasm64' ? wasm64Note() : '';
    if (blockedReason) {
      log(blockedReason);
      syncRuntimeArchUi();
      return;
    }
    if (nextArch === selectedArch) return;

    // 切换架构后必须先清空旧架构的 pack 与「已加载」UI 假状态；
    // 对新架构依然支持的保留扩展（如 wasm64 <-> wasm32 的 std），重新下载/OPFS 恢复并重启会话。
    const retained = resolveForArch(activeExtensions, nextArch);
    archEpoch += 1;
    selectedArch = nextArch;
    setRuntimeArch(nextArch);
    clearPackCache();
    pendingSelection = null;
    activeExtensions.clear();
    desiredExtensions = new Set(retained);
    options.onArchChanged?.(nextArch);
    syncRuntimeArchUi();
    if (options.getCode) syncMathlibSwitchBanner(options.getCode());
    log(t.logRuntimeArchSelected(nextArch === 'wasm64' ? t.runtimeWasm64 : t.runtimeWasm32));
    if (nextArch === 'wasm64') log(t.runtimeWasm64AssetNote);
    closeMenus();
    // 切换架构时立即清空旧架构诊断并锁定主按钮；若无需重启/拉库则同步恢复按钮。
    options.onBeforeArchRestart?.();
    if (retained.length > 0) {
      enqueueExtensionSelection(new Set(retained));
    } else if (isSessionActive()) {
      void restartSession();
    } else {
      options.onArchRestartCancelled?.();
    }
  };

  for (const button of runtimeArchButtons) {
    button.addEventListener('click', () => selectRuntimeArch(button));
    button.addEventListener('keydown', (event) => {
      if (event.isComposing || event.keyCode === 229 || event.key === 'Process') return;
      if (
        event.key !== 'ArrowUp' &&
        event.key !== 'ArrowDown' &&
        event.key !== 'ArrowLeft' &&
        event.key !== 'ArrowRight'
      ) {
        return;
      }
      const enabledButtons = runtimeArchButtons.filter((item) => !item.disabled);
      if (enabledButtons.length === 0) return;
      event.preventDefault();
      const currentIndex = enabledButtons.indexOf(button);
      const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1;
      const baseIndex = currentIndex < 0 ? 0 : currentIndex;
      const nextButton =
        enabledButtons[(baseIndex + step + enabledButtons.length) % enabledButtons.length]!;
      nextButton.focus();
      selectRuntimeArch(nextButton);
    });
  }
  syncRuntimeArchUi();

  const restoreSavedExtensions = (): Promise<void> => {
    if (restorePromise) return restorePromise;
    const arch = selectedArch;
    const epoch = archEpoch;
    const ids = resolveForArch(
      [...sessionExtensionIds, ...defaultExtensionsByArch[arch], ...requiredExtensions],
      arch,
    );
    if (ids.length === 0) {
      restorePromise = Promise.resolve();
      return restorePromise;
    }
    restorePromise = (async () => {
      syncLibraryButtons();
      for (const button of libraryButtons) button.disabled = true;
      const labels = ids.map((id) => extensionById(id, arch)?.label ?? id).join(' / ');
      setStatus(
        isSessionActive() ? t.libraryRestarting : t.statusLibraryLoading(labels),
        'loading',
      );
      try {
        await loadMissingPacks(ids, arch);
        if (epoch !== archEpoch) return;
        commitExtensionSet(ids, arch, arch !== 'wasm64');
        if (!isSessionActive()) setStatus(t.statusIdle, 'idle');
      } catch (error) {
        if (epoch !== archEpoch) return;
        const message = error instanceof Error ? error.message : String(error);
        log(t.libraryError(message));
        if (!isolateRuntime) writeRuntimeSession({ active: false, extensions: [] });
        if (!isSessionActive()) setStatus(t.libraryError(message), 'error');
      } finally {
        if (epoch === archEpoch) syncLibraryButtons();
      }
    })();
    return restorePromise;
  };

  for (const button of libraryButtons) {
    button.addEventListener('click', () => {
      if (librariesUnavailable() || archOfElement(button) !== selectedArch) return;
      const id = button.dataset.library as RuntimeExtensionId;
      const next = new Set(desiredExtensions);
      if (next.has(id)) {
        const dependents = activeDependentsOf(id, next);
        if (dependents.length > 0) {
          log(t.libraryRequiredBy(dependents.map((item) => item.label).join(' / ')));
          syncLibraryButtons();
          return;
        }
        next.delete(id);
      } else {
        next.add(id);
      }
      enqueueExtensionSelection(next);
    });
  }

  const activateWasm64Mathlib = (requestedId?: RuntimeExtensionId) => {
    const blockedReason = wasm64Note();
    const targetId =
      requestedId && extensionAvailableOn('wasm64', requestedId)
        ? requestedId
        : resolveWasm64MathlibId();
    if (blockedReason || !targetId) {
      log(blockedReason || t.mathlibQuickFixUnsupported);
      syncRuntimeArchUi();
      return;
    }
    if (selectedArch !== 'wasm64') {
      archEpoch += 1;
      selectedArch = 'wasm64';
      setRuntimeArch('wasm64');
      clearPackCache();
      pendingSelection = null;
      activeExtensions.clear();
      desiredExtensions = new Set();
      options.onArchChanged?.('wasm64');
      syncRuntimeArchUi();
      if (mathlibSwitchBannerEl) mathlibSwitchBannerEl.hidden = true;
      if (isSessionActive()) options.onBeforeArchRestart?.();
      log(t.logRuntimeArchSelected(t.runtimeWasm64));
      log(t.runtimeWasm64AssetNote);
    }
    closeMenus();
    enqueueExtensionSelection(new Set([...desiredExtensions, targetId]));
  };

  mathlibOnDemandBtnEl?.addEventListener('click', () => {
    activateWasm64Mathlib();
  });
  mathlibSwitchBtnEl?.addEventListener('click', () => {
    activateWasm64Mathlib();
  });
  if (options.getCode) syncMathlibSwitchBanner(options.getCode());

  releaseAllEl?.addEventListener('click', () => {
    if (librariesUnavailable()) return;
    enqueueExtensionSelection(new Set());
  });
  syncLibraryButtons();

  const releaseAllExtensions = async (): Promise<void> => {
    clearPackCache();
    enqueueExtensionSelection(new Set());
    await drainExtensionSelections();
  };

  /**
   * 按编辑器顶层 `import` 语句自动解析并挂载当前架构所需的全部传递依赖扩展。
   * 仅在用户启动/运行 Lean 或会话已就绪且新增 import 时调用（绝不在未启动时偷跑下载）。
   * 返回 true 表示本次确实新挂载了至少一个扩展（调用方若在运行态需重启会话以生效）。
   */
  const syncExtensionsForCode = async (code: string): Promise<boolean> => {
    const arch = selectedArch;
    const epoch = archEpoch;
    const selEpoch = selectionEpoch;
    const inferred = resolveForArch(inferExtensionsFromImports(code, arch), arch);
    const missing = inferred.filter((id) => !activeExtensions.has(id));
    if (missing.length === 0) return false;
    const merged = resolveForArch([...activeExtensions, ...missing], arch);
    const labels = missing.map((id) => formatExtensionLabelWithDeps(id, arch)).join(' · ');
    log(t.autoFetchingLibs(labels));
    setStatus(t.autoFetchingLibs(labels), 'loading');
    try {
      await loadMissingPacks(merged, arch);
      if (epoch !== archEpoch || selEpoch !== selectionEpoch) return false;
      commitExtensionSet(merged, arch, arch !== 'wasm64');
      syncLibraryButtons();
      persistSession(isSessionActive());
      return true;
    } catch (error) {
      if (epoch !== archEpoch || selEpoch !== selectionEpoch) return false;
      const message = error instanceof Error ? error.message : String(error);
      log(t.libraryError(message));
      setStatus(t.libraryError(message), 'error');
      return false;
    }
  };

  return {
    getSelectedArch: () => selectedArch,
    getActiveExtensions: () => [...activeExtensions],
    getExtensionPacks: () => extensionPacks,
    shouldResumeRuntime: () => resumeRuntime,
    wasAutoSwitchedFromWasm64: () => autoStableFromWasm64,
    restoreSavedExtensions,
    drainExtensionSelections,
    syncExtensionsForCode,
    syncMathlibSwitchBanner,
    releaseAllExtensions,
    clearPackCache,
    dispose: () => {
      pendingSelection = null;
      clearPackCache();
    },
    enableFromQuickFix: (id: RuntimeExtensionId) => {
      if (isMathlibExtensionId(id)) {
        activateWasm64Mathlib(id);
        return;
      }
      if (selectedArch === 'wasm64' && !extensionAvailableOn('wasm64', id)) {
        const retained = resolveForArch(
          [...activeExtensions].filter((extId) =>
            extensionAvailableOn(DEFAULT_RUNTIME_ARCH, extId),
          ),
          DEFAULT_RUNTIME_ARCH,
        );
        archEpoch += 1;
        selectedArch = DEFAULT_RUNTIME_ARCH;
        setRuntimeArch(selectedArch);
        clearPackCache();
        pendingSelection = null;
        activeExtensions.clear();
        desiredExtensions = new Set(retained);
        options.onArchChanged?.(selectedArch);
        syncRuntimeArchUi();
      }
      enqueueExtensionSelection(new Set([...desiredExtensions, id]));
    },
    persistSession,
  };
};

export type ExtensionController = ReturnType<typeof createExtensionController>;
