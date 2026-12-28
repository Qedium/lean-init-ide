/**
 * 自然数与多游戏单关薄壳：组合 InteractiveProofShell、nng-level-template 与 nng-typewriter-controller。
 */
import { getArcadeNickname } from '../challenges/challenge-fx';
import { countGoalTargets } from '../challenges/challenge-goal';
import {
  bindProofShortcuts,
  bindSfxToggle,
  bindVictoryPoster,
  celebrateVictory,
  createInteractiveProofShell,
  type InteractiveProofShell,
} from '../components/interactive-proof-shell';
import { renderLeanMarkup } from '../components/lean-markup';
import type { LeanPanelProgress } from '../components/lean-panel';
import { currentMemoryTier } from '../site/device';
import { buildDiagnosticsSnapshot, downloadDiagnosticsJson } from '../site/diagnostics-export';
import { draftKeyFor } from '../site/draft';
import { unlockedAchievementTitles, unlockedGameAchievements } from '../games/game-achievements';
import { buildGamePreludeForLevel, gameLevelBySlug, gameWorldById } from '../games/game-registry';
import { coreMessagesFor, type Locale } from '../i18n/core';
import { nngMessagesFor } from '../i18n/nng';
import type { LspDiagnostic } from '../runtime/lean-session';
import { clearRuntimeCache } from '../runtime/runtime-cache';
import { gamePath } from '../games/nng-levels';
import { NngProgressStore, readNngRuntimeAck, setNngRuntimeAck } from '../games/nng-progress';
import { safeApplyEditorSnippet } from '../games/nng-typewriter';
import { validateNngProof } from '../games/nng-validator';
import { extractVerificationTargets, type VerificationVerdict } from '../lean/verification-oracle';
import { escapeHtml } from './html';
import { renderUnlockLines } from './nng-level-markup';
import {
  CLEARED_STATUS_CLASS,
  ERROR_STATUS_CLASS,
  IDLE_STATUS_CLASS,
  LOADING_STATUS_CLASS,
} from './nng-level-template';
import { createNngTypewriterController } from './nng-typewriter-controller';

export { renderGameLevel } from './nng-level-template';

/** 自由编辑模式下的防呆片段写入（单步模式会走真实校验护航流程）。 */
export const applyNngChipSnippet = (currentCode: string, snippet: string): string =>
  safeApplyEditorSnippet(currentCode, snippet).code;

export const mountGameLevel = async (
  root: HTMLElement,
  locale: Locale,
  slug?: string,
): Promise<void> => {
  const level = gameLevelBySlug(slug);
  if (!level) return;

  const g = nngMessagesFor(locale);
  const store = new NngProgressStore();
  const startedAt = Date.now();
  let solvedFired = false;
  let latestGoalText = '';
  let shell: InteractiveProofShell | null = null;

  const byRole = <T extends HTMLElement>(role: string) =>
    root.querySelector<T>(`[data-role="${role}"]`);

  const promptEl = byRole('nng-runtime-prompt');
  const dismissedBarEl = byRole('nng-dismissed-bar');
  const runtimeStatusEl = byRole('nng-runtime-status');
  const runtimeLabelEl = byRole('nng-runtime-status-label');
  const runtimeMetaEl = byRole('nng-runtime-status-meta');
  const runtimeBarEl = byRole('nng-runtime-bar');
  const runtimeActionsEl = byRole('nng-runtime-actions');
  const retryRuntimeBtn = byRole<HTMLButtonElement>('nng-runtime-retry');
  const clearCacheRuntimeBtn = byRole<HTMLButtonElement>('nng-runtime-clear-cache');
  const exportDiagRuntimeBtn = byRole<HTMLButtonElement>('nng-runtime-export-diagnostics');
  const releaseLibsRuntimeBtn = byRole<HTMLButtonElement>('nng-runtime-release-libs');
  const statusEl = byRole('nng-goal-status');
  const warningEl = byRole('nng-rule-warning');
  const victoryEl = byRole('nng-victory-card');
  const unlocksEl = byRole('nng-unlocks');
  const achievementBadgesEl = byRole('nng-achievement-badges');
  const editorHost = byRole('nng-editor-host');

  const SLOW_START_HINT_MS = 12_000;
  let bestDownloadRatio: number | null = null;
  let slowStartTimer: number | undefined;
  let runtimeStartedRequested = false;
  let runtimeReadySeen = false;

  const clearSlowStartTimer = () => {
    if (slowStartTimer !== undefined) {
      window.clearTimeout(slowStartTimer);
      slowStartTimer = undefined;
    }
  };
  window.addEventListener('pagehide', clearSlowStartTimer);

  const armSlowStartTimer = () => {
    clearSlowStartTimer();
    slowStartTimer = window.setTimeout(() => {
      slowStartTimer = undefined;
      if (runtimeStatusEl && runtimeStatusEl.dataset.state === 'loading' && runtimeActionsEl) {
        runtimeActionsEl.hidden = false;
      }
    }, SLOW_START_HINT_MS);
  };

  const syncRuntimeProgress = (progress: LeanPanelProgress) => {
    if (progress.kind === 'ready') {
      runtimeReadySeen = true;
      clearSlowStartTimer();
      bestDownloadRatio = 1;
      if (promptEl) promptEl.hidden = true;
      if (dismissedBarEl) dismissedBarEl.hidden = true;
      if (runtimeStatusEl) {
        runtimeStatusEl.dataset.state = 'ready';
        runtimeStatusEl.hidden = true;
      }
      if (runtimeActionsEl) runtimeActionsEl.hidden = true;
      if (runtimeBarEl) runtimeBarEl.style.width = '100%';
      if (runtimeMetaEl) runtimeMetaEl.textContent = '100%';
      if (runtimeLabelEl) runtimeLabelEl.textContent = g.runtimeStatus.readyBadge;
      if (statusEl && !solvedFired) {
        const remaining = countGoalTargets(latestGoalText);
        statusEl.textContent = remaining > 0 ? g.statusGoalRemaining(remaining) : g.statusWaiting;
        statusEl.className = IDLE_STATUS_CLASS;
      }
      return;
    }

    if (!runtimeStatusEl) return;
    if (progress.kind === 'idle' && !runtimeStartedRequested) {
      runtimeStatusEl.hidden = true;
      runtimeStatusEl.dataset.state = 'idle';
      clearSlowStartTimer();
      return;
    }

    if (progress.kind === 'loading') {
      runtimeStatusEl.hidden = false;
      runtimeStatusEl.dataset.state = 'loading';
      runtimeStatusEl.className =
        'mb-4 rounded-xl border border-warn/45 bg-panel px-4 py-3 text-xs';
      if (runtimeLabelEl)
        runtimeLabelEl.textContent = progress.label || g.runtimeStatus.loadingBadge;
      if (progress.ratio !== null) {
        bestDownloadRatio = Math.max(
          bestDownloadRatio ?? 0,
          Math.min(1, Math.max(0, progress.ratio)),
        );
      }
      if (runtimeBarEl) {
        if (bestDownloadRatio !== null && bestDownloadRatio > 0) {
          runtimeBarEl.style.width = `${(bestDownloadRatio * 100).toFixed(1)}%`;
          runtimeBarEl.className = 'h-full rounded-full bg-accent transition-[width] duration-200';
        } else {
          runtimeBarEl.style.width = '28%';
          runtimeBarEl.className = 'h-full animate-pulse rounded-full bg-accent/70';
        }
      }
      if (runtimeMetaEl) {
        runtimeMetaEl.textContent =
          bestDownloadRatio !== null ? `${Math.round(bestDownloadRatio * 100)}%` : '…';
      }
      if (statusEl && !solvedFired) {
        statusEl.textContent = progress.label || g.runtimeStatus.loadingBadge;
        statusEl.className = LOADING_STATUS_CLASS;
      }
      if (slowStartTimer === undefined && runtimeActionsEl?.hidden) {
        armSlowStartTimer();
      }
      return;
    }

    if (progress.kind === 'error') {
      clearSlowStartTimer();
      runtimeStatusEl.hidden = false;
      runtimeStatusEl.dataset.state = 'error';
      runtimeStatusEl.className =
        'mb-4 rounded-xl border border-err/55 bg-err/10 px-4 py-3 text-xs';
      if (runtimeLabelEl) runtimeLabelEl.textContent = progress.label;
      if (runtimeMetaEl) runtimeMetaEl.textContent = '!';
      if (runtimeBarEl) {
        runtimeBarEl.style.width = '100%';
        runtimeBarEl.className = 'h-full rounded-full bg-err/70';
      }
      if (runtimeActionsEl) runtimeActionsEl.hidden = false;
      if (statusEl && !solvedFired) {
        statusEl.textContent = progress.label;
        statusEl.className = ERROR_STATUS_CLASS;
      }
    }
  };

  bindSfxToggle(byRole<HTMLButtonElement>('nng-sfx-toggle'), { on: g.sfxOn, off: g.sfxOff });

  const markCleared = (codeChars: number) => {
    if (warningEl) {
      warningEl.hidden = true;
      warningEl.textContent = '';
    }
    if (statusEl) {
      statusEl.textContent = g.statusCleared;
      statusEl.className = CLEARED_STATUS_CLASS;
    }
    const newlySolved = !solvedFired;
    solvedFired = true;
    if (newlySolved) {
      store.recordClear(level.slug, { codeChars, elapsedMs: Date.now() - startedAt });
      const achievements = unlockedGameAchievements(store.read());
      if (achievementBadgesEl) {
        achievementBadgesEl.innerHTML = achievements
          .map(
            (achievement) =>
              `<span class="rounded-full border border-ok/45 bg-ok/10 px-2 py-0.5 font-mono text-[10px] font-bold text-ok">${escapeHtml(
                achievement.title[locale],
              )}</span>`,
          )
          .join('');
        achievementBadgesEl.hidden = achievements.length === 0;
      }
      celebrateVictory(victoryEl ?? root);
    }
    if (unlocksEl) unlocksEl.innerHTML = renderUnlockLines(locale, level);
    if (victoryEl) victoryEl.hidden = false;
    typewriter.syncControls();
  };

  if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 1023px)').matches) {
    for (const role of ['nng-story-drawer', 'nng-tactics-drawer', 'nng-lemmas-drawer']) {
      const drawer = byRole<HTMLDetailsElement>(role);
      if (drawer) drawer.open = false;
    }
  }

  const typewriter = createNngTypewriterController({
    root,
    locale,
    level,
    getShell: () => shell,
    onCleared: markCleared,
    onResetState: () => {
      solvedFired = false;
    },
    isSolved: () => solvedFired,
    onRequestRuntimeStart: () => startRuntimeWithAck(),
  });

  const startRuntimeWithAck = () => {
    setNngRuntimeAck('accepted');
    runtimeStartedRequested = true;
    bestDownloadRatio = null;
    if (promptEl) promptEl.hidden = true;
    if (dismissedBarEl) dismissedBarEl.hidden = true;
    if (runtimeActionsEl) runtimeActionsEl.hidden = true;
    typewriter.clearStepFeedback();
    syncRuntimeProgress({
      label: g.runtimeStatus.loadingBadge,
      kind: 'loading',
      ratio: null,
    });
    armSlowStartTimer();
    void shell?.start();
  };
  byRole<HTMLButtonElement>('nng-runtime-start')?.addEventListener('click', startRuntimeWithAck);
  byRole<HTMLButtonElement>('nng-runtime-reopen')?.addEventListener('click', startRuntimeWithAck);
  retryRuntimeBtn?.addEventListener('click', () => {
    runtimeStartedRequested = true;
    bestDownloadRatio = null;
    if (runtimeActionsEl) runtimeActionsEl.hidden = true;
    typewriter.clearStepFeedback();
    syncRuntimeProgress({
      label: g.runtimeStatus.loadingBadge,
      kind: 'loading',
      ratio: null,
    });
    armSlowStartTimer();
    void shell?.restart();
  });
  clearCacheRuntimeBtn?.addEventListener('click', () => {
    clearCacheRuntimeBtn.disabled = true;
    const tPlay = coreMessagesFor(locale).playground;
    void clearRuntimeCache()
      .then(() => {
        clearCacheRuntimeBtn.textContent = tPlay.clearCacheActionDone;
      })
      .catch(() => {
        clearCacheRuntimeBtn.textContent = tPlay.clearCacheActionFailed;
      })
      .finally(() => {
        clearCacheRuntimeBtn.disabled = false;
      });
  });
  exportDiagRuntimeBtn?.addEventListener('click', () => {
    const tPlay = coreMessagesFor(locale).playground;
    downloadDiagnosticsJson(
      buildDiagnosticsSnapshot({
        locale,
        memoryTier: currentMemoryTier(),
        status: runtimeLabelEl?.textContent || g.runtimeStatus.loadingBadge,
      }),
    );
    exportDiagRuntimeBtn.textContent = tPlay.exportDiagnosticsDone;
  });
  releaseLibsRuntimeBtn?.addEventListener('click', () => {
    const releaseBtn = root.querySelector<HTMLButtonElement>(
      '[data-role="release-all-libraries"], [data-role="crash-release-libs"]',
    );
    releaseBtn?.click();
    releaseLibsRuntimeBtn.hidden = true;
  });
  byRole<HTMLButtonElement>('nng-runtime-dismiss')?.addEventListener('click', () => {
    setNngRuntimeAck('dismissed');
    if (promptEl) promptEl.hidden = true;
    if (dismissedBarEl) dismissedBarEl.hidden = false;
  });

  // 已确认过运行时的老用户不应在 Monaco 加载期间再次看到 102MB 弹窗，同时立刻给出可见加载进度条。
  const initialAck = readNngRuntimeAck();
  if (promptEl) promptEl.hidden = initialAck !== null;
  if (dismissedBarEl) dismissedBarEl.hidden = initialAck !== 'dismissed';
  if (initialAck === 'accepted') {
    runtimeStartedRequested = true;
    syncRuntimeProgress({
      label: g.runtimeStatus.loadingBadge,
      kind: 'loading',
      ratio: null,
    });
    armSlowStartTimer();
  }

  if (!editorHost) return;

  const hasOracleTargets = extractVerificationTargets(level.starter[locale]).length > 0;
  const evaluateFreeEditorState = (
    diagnostics: LspDiagnostic[],
    oracleVerdict?: VerificationVerdict | null,
  ) => {
    const code = shell?.getCode() ?? level.starter[locale];
    const validation = validateNngProof(level, code, diagnostics, locale);
    if (validation.ok && (!hasOracleTargets || oracleVerdict?.ok === true)) {
      markCleared(validation.codeChars);
      return;
    }

    if (solvedFired) {
      solvedFired = false;
      typewriter.syncControls();
    }
    if (victoryEl) victoryEl.hidden = true;
    if (!validation.ok && validation.reason === 'forbidden-tactic' && validation.token) {
      if (warningEl) {
        warningEl.textContent = g.statusForbidden(validation.token);
        warningEl.hidden = false;
      }
    } else if (!validation.ok && validation.reason === 'locked-tactic' && validation.token) {
      if (warningEl) {
        warningEl.textContent = g.statusLocked(validation.token);
        warningEl.hidden = false;
      }
    } else if (warningEl) {
      warningEl.hidden = true;
      warningEl.textContent = '';
    }

    const remaining = countGoalTargets(latestGoalText);
    if (statusEl) {
      statusEl.textContent = remaining > 0 ? g.statusGoalRemaining(remaining) : g.statusWaiting;
      statusEl.className = IDLE_STATUS_CLASS;
    }
  };

  let panelBound = false;

  const alertSlotEl = byRole('nng-alert-slot');

  shell = createInteractiveProofShell({
    host: editorHost,
    locale,
    panelOptions: {
      variant: 'compact',
      code: level.starter[locale],
      isolateRuntime: true,
      autoStart: false,
      startImmediately: false,
      draftKey: draftKeyFor(`nng-${level.slug}`),
      hiddenPrefix: buildGamePreludeForLevel(level.slug),
      hideShare: true,
      omitAlertSlot: true,
      alertHost: alertSlotEl,
      onProgress: (progress) => syncRuntimeProgress(progress),
      onGoal: (text) => {
        latestGoalText = text;
        const remaining = countGoalTargets(text);
        if (statusEl && !solvedFired) {
          statusEl.textContent = remaining > 0 ? g.statusGoalRemaining(remaining) : g.statusWaiting;
        }
      },
      onDiagnostics: (diagnostics, oracleVerdict) => {
        if (typewriter.isBusy()) return;
        if (typewriter.getActiveMode() === 'typewriter') {
          typewriter.reconcileLateDiagnostics(diagnostics, oracleVerdict);
          return;
        }
        evaluateFreeEditorState(diagnostics, oracleVerdict);
      },
    },
    onLoadRetry: () => {
      editorHost.innerHTML = renderLeanMarkup(
        locale,
        'compact',
        coreMessagesFor(locale).playground,
        undefined,
        { hideShare: true, omitAlertSlot: true },
      );
      void mountPanel();
    },
  });
  const adoptAlertNodes = () => {
    if (!alertSlotEl || !editorHost) return;
    for (const role of ['load-failure', 'crash']) {
      const node = editorHost.querySelector<HTMLElement>(`[data-role="${role}"]`);
      if (node && node.parentElement !== alertSlotEl) alertSlotEl.append(node);
    }
  };

  const mountPanel = async () => {
    const activeShell = shell;
    if (!activeShell) return;
    const panel = await activeShell.mount();
    if (!panel) return;
    adoptAlertNodes();
    if (panelBound) return;
    panelBound = true;

    typewriter.attachPanelInteractions();
    bindProofShortcuts(root, {
      onBack: () => {
        window.location.href = gamePath(locale);
      },
      onRun: typewriter.runShortcutAction,
      onUndo: typewriter.undoShortcutAction,
    });

    bindVictoryPoster({
      button: byRole<HTMLButtonElement>('nng-poster-btn'),
      image: byRole<HTMLImageElement>('nng-poster-img'),
      downloadLink: byRole<HTMLAnchorElement>('nng-poster-dl'),
      buildInput: () => {
        const rec = store.get(level.slug);
        const achievementBadges = unlockedAchievementTitles(store.read(), locale);
        return {
          locale,
          mode: 'classic',
          title: level.title[locale],
          rank: 'S',
          badgesText:
            achievementBadges.length > 0
              ? achievementBadges.join(' · ')
              : (level.unlocksTheorems[0]?.name ??
                level.unlocksDefinitions[0]?.name ??
                level.theoremName),
          tiersText: gameWorldById(level.world)?.title[locale] ?? level.world,
          bestChars: rec.bestChars ?? 0,
          elapsedLabel: `${Math.max(1, Math.round((Date.now() - startedAt) / 1000))}s`,
          nickname: getArcadeNickname() || g.victory.defaultNickname,
          siteUrl:
            typeof location !== 'undefined' ? location.origin : 'https://criticalthinking.de5.net',
        };
      },
    });

    const ack = readNngRuntimeAck();
    if (activeShell.isReady() || runtimeReadySeen) {
      runtimeStartedRequested = true;
      syncRuntimeProgress({ label: g.runtimeStatus.readyBadge, kind: 'ready', ratio: 1 });
    } else if (ack === 'accepted') {
      runtimeStartedRequested = true;
      if (promptEl) promptEl.hidden = true;
      if (dismissedBarEl) dismissedBarEl.hidden = true;
      syncRuntimeProgress(activeShell.getProgress());
      void activeShell.start();
    } else if (ack === 'dismissed') {
      if (promptEl) promptEl.hidden = true;
      if (dismissedBarEl) dismissedBarEl.hidden = false;
    } else {
      if (promptEl) promptEl.hidden = false;
      if (dismissedBarEl) dismissedBarEl.hidden = true;
    }
  };

  await mountPanel();
};
