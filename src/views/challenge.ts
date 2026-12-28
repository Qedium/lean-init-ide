/**
 * 挑战区薄壳：复用 InteractiveProofShell、challenge-markup 与 challenge-result-controller。
 */
import { applyChallengeTactic } from '../challenges/challenge-action';
import { countGoalTargets } from '../challenges/challenge-goal';
import {
  clearChallengePrediction,
  loadChallengePrediction,
  saveChallengePrediction,
  type PredictionStatus,
} from '../challenges/challenge-prediction';
import { ChallengeProgressStore } from '../challenges/challenge-progress';
import { challengeBySlug, challengePath, CHALLENGES } from '../challenges/challenges';
import {
  bindClipboardButton,
  bindSfxToggle,
  createInteractiveProofShell,
  shouldAutoStartPanel,
} from '../components/interactive-proof-shell';
import { renderLeanMarkup } from '../components/lean-markup';
import { ghostButtonClass } from '../components/ui';
import { challengesMessagesFor } from '../i18n/challenges';
import { coreMessagesFor, type Locale } from '../i18n/core';
import { formatElapsedMs } from '../challenges/proof-tower';
import {
  ACTIVE_PREDICTION_CLASS,
  ACTIVE_VERDICT_CLASS,
  challengeDraftKey,
  DEFAULT_CARD_CLASS,
  SOLVED_CARD_CLASS,
} from './challenge-markup';
import { bindProgressBackup, formatCardBadges } from './challenge-progress-ui';
import { createChallengeResultController } from './challenge-result-controller';
import { mountProofTower } from './proof-tower-ui';

export { challengeDraftKey, renderChallenge, renderChallenges } from './challenge-markup';

const CHALLENGE_ONBOARDED_KEY = 'lean:challenge-onboarded';

const isChallengeOnboarded = (): boolean => {
  try {
    return localStorage.getItem(CHALLENGE_ONBOARDED_KEY) === '1';
  } catch {
    return false;
  }
};

const markChallengeOnboarded = (): void => {
  try {
    localStorage.setItem(CHALLENGE_ONBOARDED_KEY, '1');
  } catch {
    // 隐私模式下忽略写入失败，不影响做题。
  }
};

/** 浏览器挂载列表页：先激活 12 层爬塔天梯，再读取经典挑战战绩与备份绑定。 */
export const mountChallenges = (root: HTMLElement, locale: Locale): void => {
  mountProofTower(root, locale);

  const t = challengesMessagesFor(locale);
  const store = new ChallengeProgressStore();
  const slugs = CHALLENGES.map((challenge) => challenge.slug);

  const refreshProgress = () => {
    const summary = store.summary(slugs);
    const pct = Math.round((summary.solved / Math.max(1, slugs.length)) * 100);
    const solvedEl = root.querySelector<HTMLElement>('[data-role="summary-solved"]');
    if (solvedEl) solvedEl.textContent = t.summary.solved(summary.solved, CHALLENGES.length);
    const badgesEl = root.querySelector<HTMLElement>('[data-role="summary-badges"]');
    if (badgesEl) {
      badgesEl.textContent = t.summary.badges(
        summary.badges.automation,
        summary.badges.handcrafted,
        summary.badges['term-mode'],
      );
    }
    const pctEl = root.querySelector<HTMLElement>('[data-role="summary-pct"]');
    if (pctEl) pctEl.textContent = t.summary.progressPct(pct);
    const barEl = root.querySelector<HTMLElement>('[data-role="summary-progress-bar"]');
    if (barEl) barEl.style.width = `${pct}%`;

    for (const card of root.querySelectorAll<HTMLElement>('[data-challenge-slug]')) {
      const slug = card.dataset.challengeSlug;
      const slot = card.querySelector<HTMLElement>('[data-role="card-badges"]');
      const bestEl = card.querySelector<HTMLElement>('[data-role="card-best"]');
      if (!slug || !slot) continue;
      const record = store.get(slug);
      card.className = record.solved ? SOLVED_CARD_CLASS : DEFAULT_CARD_CLASS;
      slot.textContent = formatCardBadges(t, record);
      if (bestEl) {
        const showBest = record.solved && record.bestChars !== null;
        bestEl.hidden = !showBest;
        bestEl.textContent =
          showBest && record.bestChars !== null ? t.cardBestChars(record.bestChars) : '';
      }
    }
  };

  refreshProgress();
  bindProgressBackup(root, t, store, refreshProgress);
  window.addEventListener('pageshow', refreshProgress);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshProgress();
  });
};

export const mountChallenge = async (
  root: HTMLElement,
  locale: Locale,
  slug: string | undefined,
): Promise<void> => {
  const challenge = challengeBySlug(slug);
  const panelHost = root.querySelector<HTMLElement>('[data-role="challenge-panel"]');
  if (!challenge || !panelHost) return;

  const t = challengesMessagesFor(locale);
  const progressEl = root.querySelector<HTMLElement>('[data-role="goal-progress"]');
  const timerEl = root.querySelector<HTMLElement>('[data-role="challenge-timer"]');
  const sfx = bindSfxToggle(
    root.querySelector<HTMLButtonElement>('[data-role="toggle-sfx"]'),
    { on: t.detail.sfxOn, off: t.detail.sfxOff },
    { playClickOnEnable: true, setAriaPressed: true },
  );

  const onboardingEl = root.querySelector<HTMLElement>('[data-role="challenge-onboarding"]');
  if (onboardingEl) {
    if (isChallengeOnboarded()) {
      onboardingEl.hidden = true;
    } else {
      onboardingEl.hidden = false;
      onboardingEl
        .querySelector<HTMLButtonElement>('[data-role="dismiss-onboarding"]')
        ?.addEventListener('click', () => {
          markChallengeOnboarded();
          onboardingEl.hidden = true;
        });
    }
  }

  const startedAt = Date.now();
  const refreshTimer = () => {
    if (timerEl) {
      timerEl.textContent = t.detail.timerLabel(formatElapsedMs(Date.now() - startedAt));
    }
  };
  refreshTimer();

  const predictionChoices = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-role="prediction-choice"]'),
  );
  const predictionSkipBtn = root.querySelector<HTMLButtonElement>('[data-role="prediction-skip"]');
  const predictionResetBtn = root.querySelector<HTMLButtonElement>(
    '[data-role="prediction-reset"]',
  );
  const predictionStatusEl = root.querySelector<HTMLElement>('[data-role="prediction-status"]');
  const predictionBadgeEl = root.querySelector<HTMLElement>(
    '[data-role="result-prediction-badge"]',
  );

  const syncPredictionUI = (choice: PredictionStatus | null) => {
    for (const button of predictionChoices) {
      const isSelected = choice !== null && button.dataset.prediction === choice;
      button.setAttribute('aria-pressed', String(isSelected));
      button.className = isSelected ? ACTIVE_PREDICTION_CLASS : ghostButtonClass;
    }
    if (predictionSkipBtn) {
      predictionSkipBtn.setAttribute('aria-pressed', String(choice === 'skipped'));
    }
    if (predictionResetBtn) {
      predictionResetBtn.hidden = choice === null;
    }
    if (predictionStatusEl) {
      if (choice === 'true') {
        predictionStatusEl.textContent = t.detail.prediction.selectedTrue;
        predictionStatusEl.hidden = false;
      } else if (choice === 'false') {
        predictionStatusEl.textContent = t.detail.prediction.selectedFalse;
        predictionStatusEl.hidden = false;
      } else if (choice === 'skipped') {
        predictionStatusEl.textContent = t.detail.prediction.skippedStatus;
        predictionStatusEl.hidden = false;
      } else {
        predictionStatusEl.textContent = '';
        predictionStatusEl.hidden = true;
      }
    }
  };

  if (challenge.mode === 'verdict' && predictionChoices.length > 0) {
    const saved = loadChallengePrediction(challenge.slug);
    syncPredictionUI(saved?.choice ?? null);

    for (const button of predictionChoices) {
      const choice: PredictionStatus = button.dataset.prediction === 'false' ? 'false' : 'true';
      button.addEventListener('click', () => {
        saveChallengePrediction(challenge.slug, { choice, outcome: null });
        syncPredictionUI(choice);
      });
    }

    predictionSkipBtn?.addEventListener('click', () => {
      saveChallengePrediction(challenge.slug, { choice: 'skipped', outcome: null });
      syncPredictionUI('skipped');
      if (predictionBadgeEl) {
        predictionBadgeEl.hidden = true;
        predictionBadgeEl.textContent = '';
      }
    });

    predictionResetBtn?.addEventListener('click', () => {
      clearChallengePrediction(challenge.slug);
      syncPredictionUI(null);
      if (predictionBadgeEl) {
        predictionBadgeEl.hidden = true;
        predictionBadgeEl.textContent = '';
      }
    });
  }

  const branchButtons = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-role="verdict-branch"]'),
  );
  const syncVerdictButtons = (active: 'true' | 'false' | null) => {
    for (const button of branchButtons) {
      const pressed = active !== null && button.dataset.branch === active;
      button.setAttribute('aria-pressed', String(pressed));
      button.className = pressed ? ACTIVE_VERDICT_CLASS : ghostButtonClass;
    }
  };

  const paintGoals = (text: string) => {
    const count = countGoalTargets(text);
    if (progressEl) {
      progressEl.textContent = count > 0 ? t.detail.goalsRemaining(count) : t.detail.goalsNone;
    }
  };
  paintGoals('');

  const panelMessages = {
    ...coreMessagesFor(locale).playground,
    title: t.editorTitle,
    hint: t.detail.starterNote,
  };
  let resultController: ReturnType<typeof createChallengeResultController> | null = null;
  let panelBound = false;

  const shell = createInteractiveProofShell({
    host: panelHost,
    locale,
    panelOptions: {
      variant: 'full',
      code: challenge.starter[locale],
      isolateRuntime: true,
      draftKey: challengeDraftKey(challenge.slug),
      hideShare: true,
      autoStart: shouldAutoStartPanel({ respectUserPreference: true }),
      onGoal: paintGoals,
      onDiagnostics: (diagnostics, oracleVerdict) =>
        resultController?.handleDiagnostics(diagnostics, oracleVerdict),
    },
    failureMessages: panelMessages,
    onLoadRetry: () => {
      panelHost.innerHTML = renderLeanMarkup(locale, 'full', panelMessages, undefined, {
        heading: false,
        hideShare: true,
      });
      void mountPanel();
    },
  });

  const mountPanel = async () => {
    const panel = await shell.mount();
    if (!panel || panelBound) return;
    panelBound = true;

    resultController = createChallengeResultController({
      root,
      locale,
      challenge,
      startedAt,
      getCode: panel.getCode,
      isSfxEnabled: sfx.isEnabled,
      onRefreshTimer: refreshTimer,
    });

    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-tactic-index]')) {
      const tactic = challenge.tactics[Number(button.dataset.tacticIndex)];
      if (!tactic) continue;
      button.addEventListener('click', () => {
        refreshTimer();
        panel.setCode(applyChallengeTactic(panel.getCode(), tactic, locale), { focus: true });
        if (panelHost.dataset.mode === 'solution') delete panelHost.dataset.mode;
      });
    }

    const initialCode = panel.getCode();
    if (/\btheorem\s+verdict_true\b/.test(initialCode)) syncVerdictButtons('true');
    else if (/\btheorem\s+verdict_false\b/.test(initialCode)) syncVerdictButtons('false');

    const normalizeCode = (code: string) => code.replace(/\s+/g, '');
    const isUnmodifiedStarter = (code: string) => {
      const normalized = normalizeCode(code);
      const candidates = [
        challenge.starter[locale],
        challenge.verdictBranches?.trueStarter[locale],
        challenge.verdictBranches?.falseStarter[locale],
      ];
      return candidates.some((item) => item !== undefined && normalizeCode(item) === normalized);
    };

    const applyBranch = (branchKey: 'true' | 'false', starterCode: string) => {
      panel.setCode(starterCode, { focus: true });
      panelHost.dataset.mode = 'starter';
      syncVerdictButtons(branchKey);
    };

    let confirmBanner: HTMLElement | null = null;
    let pendingSwitch: { branchKey: 'true' | 'false'; starterCode: string } | null = null;
    const hideConfirmBanner = () => {
      pendingSwitch = null;
      if (confirmBanner) confirmBanner.hidden = true;
    };
    const showConfirmBanner = (branchKey: 'true' | 'false', starterCode: string) => {
      pendingSwitch = { branchKey, starterCode };
      if (!confirmBanner) {
        confirmBanner = document.createElement('div');
        confirmBanner.dataset.role = 'verdict-switch-confirm';
        confirmBanner.setAttribute('role', 'alert');
        confirmBanner.className =
          'mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warn/45 bg-warn/10 px-3 py-2 text-xs text-fg';

        const msg = document.createElement('span');
        msg.textContent = t.detail.verdictSwitchConfirmMessage;

        const actions = document.createElement('div');
        actions.className = 'flex items-center gap-2';

        const yesBtn = document.createElement('button');
        yesBtn.type = 'button';
        yesBtn.dataset.role = 'verdict-switch-yes';
        yesBtn.className =
          'cursor-pointer rounded-md bg-warn px-2.5 py-1 text-xs font-bold text-bg transition hover:opacity-90';
        yesBtn.textContent = t.detail.verdictSwitchConfirmButton;
        yesBtn.addEventListener('click', () => {
          const pending = pendingSwitch;
          hideConfirmBanner();
          if (pending) applyBranch(pending.branchKey, pending.starterCode);
        });

        const noBtn = document.createElement('button');
        noBtn.type = 'button';
        noBtn.dataset.role = 'verdict-switch-no';
        noBtn.className = ghostButtonClass;
        noBtn.textContent = t.detail.verdictSwitchCancelButton;
        noBtn.addEventListener('click', hideConfirmBanner);

        actions.append(yesBtn, noBtn);
        confirmBanner.append(msg, actions);

        const anchor = branchButtons[0]?.parentElement;
        if (anchor?.parentElement) {
          anchor.parentElement.insertBefore(confirmBanner, anchor.nextSibling);
        } else {
          panelHost.parentElement?.insertBefore(confirmBanner, panelHost);
        }
      }
      confirmBanner.hidden = false;
    };

    for (const button of branchButtons) {
      const branchKey = button.dataset.branch === 'false' ? 'false' : 'true';
      const branch = branchKey === 'false' ? 'falseStarter' : 'trueStarter';
      button.addEventListener('click', () => {
        const starter = challenge.verdictBranches?.[branch];
        if (!starter) return;
        const starterCode = starter[locale];
        if (isUnmodifiedStarter(panel.getCode())) {
          hideConfirmBanner();
          applyBranch(branchKey, starterCode);
          return;
        }
        showConfirmBanner(branchKey, starterCode);
      });
    }

    bindClipboardButton(
      root.querySelector<HTMLButtonElement>('[data-role="copy-link"]'),
      root.querySelector<HTMLElement>('[data-role="copy-status"]'),
      () => `${location.origin}${challengePath(locale, challenge.slug)}`,
      { done: t.detail.copyLinkDone, failed: t.detail.copyLinkFailed },
    );

    root
      .querySelector<HTMLButtonElement>('[data-role="load-solution"]')
      ?.addEventListener('click', () => {
        panel.setCode(challenge.solution[locale], { focus: true });
        panelHost.dataset.mode = 'solution';
      });
  };

  await mountPanel();
};
