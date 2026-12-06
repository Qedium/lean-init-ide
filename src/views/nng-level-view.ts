/**
 * 自然数与多游戏单关薄壳：组合 InteractiveProofShell、nng-level-template 与 nng-typewriter-controller。
 */
import { getArcadeNickname } from '../challenge-fx';
import { countGoalTargets } from '../challenge-goal';
import {
  bindProofShortcuts,
  bindSfxToggle,
  bindVictoryPoster,
  celebrateVictory,
  createInteractiveProofShell,
  type InteractiveProofShell,
} from '../components/interactive-proof-shell';
import { draftKeyFor } from '../draft';
import { unlockedAchievementTitles, unlockedGameAchievements } from '../game-achievements';
import { buildGamePreludeForLevel, gameLevelBySlug, gameWorldById } from '../game-registry';
import type { Locale } from '../i18n/core';
import { nngMessagesFor } from '../i18n/nng';
import type { LspDiagnostic } from '../lean-session';
import { gamePath } from '../nng-levels';
import { NngProgressStore, readNngRuntimeAck, setNngRuntimeAck } from '../nng-progress';
import { safeApplyEditorSnippet } from '../nng-typewriter';
import { validateNngProof } from '../nng-validator';
import { escapeHtml } from './html';
import { renderUnlockLines } from './nng-level-markup';
import { CLEARED_STATUS_CLASS, IDLE_STATUS_CLASS } from './nng-level-template';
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
  const statusEl = byRole('nng-goal-status');
  const warningEl = byRole('nng-rule-warning');
  const victoryEl = byRole('nng-victory-card');
  const unlocksEl = byRole('nng-unlocks');
  const achievementBadgesEl = byRole('nng-achievement-badges');
  const editorHost = byRole('nng-editor-host');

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
  });

  const startRuntimeWithAck = () => {
    setNngRuntimeAck('accepted');
    if (promptEl) promptEl.hidden = true;
    if (dismissedBarEl) dismissedBarEl.hidden = true;
    typewriter.clearStepFeedback();
    void shell?.start();
  };
  byRole<HTMLButtonElement>('nng-runtime-start')?.addEventListener('click', startRuntimeWithAck);
  byRole<HTMLButtonElement>('nng-runtime-reopen')?.addEventListener('click', startRuntimeWithAck);
  byRole<HTMLButtonElement>('nng-runtime-dismiss')?.addEventListener('click', () => {
    setNngRuntimeAck('dismissed');
    if (promptEl) promptEl.hidden = true;
    if (dismissedBarEl) dismissedBarEl.hidden = false;
  });

  // 已确认过运行时的老用户不应在 Monaco 加载期间再次看到 102MB 弹窗。
  const initialAck = readNngRuntimeAck();
  if (promptEl) promptEl.hidden = initialAck !== null;
  if (dismissedBarEl) dismissedBarEl.hidden = initialAck !== 'dismissed';

  if (!editorHost) return;

  const evaluateFreeEditorState = (diagnostics: LspDiagnostic[]) => {
    const code = shell?.getCode() ?? level.starter[locale];
    const validation = validateNngProof(level, code, diagnostics, locale);
    if (validation.ok) {
      markCleared(validation.codeChars);
      return;
    }

    if (solvedFired) {
      solvedFired = false;
      typewriter.syncControls();
    }
    if (victoryEl) victoryEl.hidden = true;
    if (validation.reason === 'forbidden-tactic' && validation.token) {
      if (warningEl) {
        warningEl.textContent = g.statusForbidden(validation.token);
        warningEl.hidden = false;
      }
    } else if (validation.reason === 'locked-tactic' && validation.token) {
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

  shell = createInteractiveProofShell({
    host: editorHost,
    locale,
    panelOptions: {
      variant: 'compact',
      code: level.starter[locale],
      autoStart: false,
      startImmediately: false,
      draftKey: draftKeyFor(`nng-${level.slug}`),
      hiddenPrefix: buildGamePreludeForLevel(level.slug),
      hideShare: true,
      onGoal: (text) => {
        latestGoalText = text;
        const remaining = countGoalTargets(text);
        if (statusEl && !solvedFired) {
          statusEl.textContent = remaining > 0 ? g.statusGoalRemaining(remaining) : g.statusWaiting;
        }
      },
      onDiagnostics: (diagnostics) => {
        if (typewriter.isBusy()) return;
        if (typewriter.getActiveMode() === 'typewriter') {
          typewriter.reconcileLateDiagnostics(diagnostics);
          return;
        }
        evaluateFreeEditorState(diagnostics);
      },
    },
    onLoadRetry: () => {
      void mountGameLevel(root, locale, slug);
    },
  });

  const panel = await shell.mount();
  if (!panel) return;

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
        nickname: getArcadeNickname() || 'Learner',
        siteUrl:
          typeof location !== 'undefined' ? location.origin : 'https://criticalthinking.de5.net',
      };
    },
  });

  const ack = readNngRuntimeAck();
  if (ack === 'accepted') {
    if (promptEl) promptEl.hidden = true;
    if (dismissedBarEl) dismissedBarEl.hidden = true;
    void shell.start();
  } else if (ack === 'dismissed') {
    if (promptEl) promptEl.hidden = true;
    if (dismissedBarEl) dismissedBarEl.hidden = false;
  } else {
    if (promptEl) promptEl.hidden = false;
    if (dismissedBarEl) dismissedBarEl.hidden = true;
  }
};
