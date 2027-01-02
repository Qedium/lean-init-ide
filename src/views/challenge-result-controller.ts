/**
 * 挑战详情页通关结算、战绩存档、分享卡片与海报生成控制器。
 */
import {
  evaluateChallengePrediction,
  loadChallengePrediction,
  resolveVerdictTruth,
  saveChallengePrediction,
} from '../challenges/challenge-prediction';
import { getArcadeNickname, playArcadeSound, setArcadeNickname } from '../challenges/challenge-fx';
import { ChallengeProgressStore, type ChallengeRecord } from '../challenges/challenge-progress';
import { challengePath, type Challenge } from '../challenges/challenges';
import {
  bindClipboardButton,
  bindVictoryPoster,
  celebrateVictory,
} from '../components/interactive-proof-shell';
import {
  analyzeProofStyle,
  isChallengeSolved,
  solvedChallengeTiers,
  type ChallengeSpec,
} from '../lean/exercise';
import { extractVerificationTargets, type VerificationVerdict } from '../lean/verification-oracle';
import { challengesMessagesFor } from '../i18n/challenges';
import type { Locale } from '../i18n/core';
import { computeChallengeRank, formatElapsedMs } from '../challenges/proof-tower';
import { PREDICTION_MATCHED_BADGE_CLASS, PREDICTION_TWIST_BADGE_CLASS } from './challenge-markup';
import { badgeLabel, formatRecordSummary } from './challenge-progress-ui';

const challengeSpec = (challenge: Challenge, locale: Locale): ChallengeSpec => ({
  mode: challenge.mode,
  starter: challenge.starter[locale],
  ...(challenge.verdict !== undefined ? { verdict: challenge.verdict } : {}),
  ...(challenge.requiredConclusion !== undefined
    ? { requiredConclusion: challenge.requiredConclusion }
    : {}),
  ...(challenge.bounty !== undefined ? { bounty: challenge.bounty } : {}),
});

export type ChallengeResultControllerOptions = {
  root: HTMLElement;
  locale: Locale;
  challenge: Challenge;
  startedAt: number;
  getCode: () => string;
  isSfxEnabled: () => boolean;
  onRefreshTimer: () => void;
};

export const createChallengeResultController = (options: ChallengeResultControllerOptions) => {
  const { root, locale, challenge, startedAt, getCode, isSfxEnabled, onRefreshTimer } = options;
  const t = challengesMessagesFor(locale);
  const store = new ChallengeProgressStore();
  const spec = challengeSpec(challenge, locale);
  const solutionChars = analyzeProofStyle(challenge.solution[locale]).codeChars;

  const existingRecordEl = root.querySelector<HTMLElement>('[data-role="challenge-record"]');
  const resultEl = root.querySelector<HTMLElement>('[data-role="challenge-result"]');
  const resultTitleEl = root.querySelector<HTMLElement>('[data-role="result-title"]');
  const resultBadgesEl = root.querySelector<HTMLElement>('[data-role="result-badges"]');
  const resultTiersEl = root.querySelector<HTMLElement>('[data-role="result-tiers"]');
  const resultCharsEl = root.querySelector<HTMLElement>('[data-role="result-chars"]');
  const resultNewRecordEl = root.querySelector<HTMLElement>('[data-role="result-new-record"]');
  const resultRankEl = root.querySelector<HTMLElement>('[data-role="result-rank"]');
  const resultPredictionBadgeEl = root.querySelector<HTMLElement>(
    '[data-role="result-prediction-badge"]',
  );
  const nicknameInput = root.querySelector<HTMLInputElement>('[data-role="poster-nickname"]');

  if (nicknameInput) {
    nicknameInput.value = getArcadeNickname();
    nicknameInput.addEventListener('input', () => setArcadeNickname(nicknameInput.value));
  }

  let solvedOnce = false;
  let shareText = '';
  let latestBadgesText = '';
  let latestTiersText = '';
  let latestBestChars = 0;
  let latestRank = computeChallengeRank(solutionChars, solutionChars);
  let latestElapsed = '00:00';

  const paintExistingRecord = (record: ChallengeRecord) => {
    if (!existingRecordEl) return;
    const summary = formatRecordSummary(t, record);
    existingRecordEl.hidden = !summary;
    existingRecordEl.textContent = summary ? t.detail.existingRecord(summary) : '';
  };

  paintExistingRecord(store.get(challenge.slug));

  const syncPredictionBadge = () => {
    if (!resultPredictionBadgeEl) return;
    const truth = resolveVerdictTruth(challenge);
    const saved = truth ? loadChallengePrediction(challenge.slug) : null;
    const outcome = evaluateChallengePrediction(saved?.choice, truth);
    if (!outcome || !saved) {
      resultPredictionBadgeEl.hidden = true;
      resultPredictionBadgeEl.textContent = '';
      return;
    }
    if (saved.outcome !== outcome) {
      saveChallengePrediction(challenge.slug, { choice: saved.choice, outcome });
    }
    resultPredictionBadgeEl.className =
      outcome === 'matched' ? PREDICTION_MATCHED_BADGE_CLASS : PREDICTION_TWIST_BADGE_CLASS;
    resultPredictionBadgeEl.textContent =
      outcome === 'matched' ? t.detail.prediction.outcomeMatched : t.detail.prediction.outcomeTwist;
    resultPredictionBadgeEl.hidden = false;
  };

  bindVictoryPoster({
    button: root.querySelector<HTMLButtonElement>('[data-role="generate-poster"]'),
    image: root.querySelector<HTMLImageElement>('[data-role="poster-image"]'),
    downloadLink: root.querySelector<HTMLAnchorElement>('[data-role="download-poster"]'),
    statusEl: root.querySelector<HTMLElement>('[data-role="poster-status"]'),
    previewEl: root.querySelector<HTMLElement>('[data-role="poster-preview"]'),
    downloadName: `lean-${challenge.slug}.png`,
    playClick: () => playArcadeSound('click', isSfxEnabled()),
    labels: {
      generated: t.detail.poster.generated,
      unavailable: t.detail.poster.unavailable,
    },
    buildInput: () => ({
      locale,
      mode: challenge.mode,
      title: challenge.title[locale],
      rank: latestRank,
      badgesText: latestBadgesText,
      tiersText: latestTiersText,
      bestChars: latestBestChars,
      elapsedLabel: latestElapsed,
      nickname: nicknameInput?.value ?? getArcadeNickname(),
      siteUrl: `${location.origin}${challengePath(locale, challenge.slug)}`,
    }),
  });

  bindClipboardButton(
    root.querySelector<HTMLButtonElement>('[data-role="copy-card"]'),
    root.querySelector<HTMLElement>('[data-role="result-copy-status"]'),
    () => `${shareText}\n${location.origin}${challengePath(locale, challenge.slug)}`,
    { done: t.detail.copyCardDone, failed: t.detail.copyCardFailed },
  );

  const hasOracleTargets = extractVerificationTargets(spec.starter).length > 0;
  const handleDiagnostics = (
    diagnostics: Parameters<typeof isChallengeSolved>[2],
    oracleVerdict?: VerificationVerdict | null,
  ) => {
    if (!resultEl) return;
    const code = getCode();
    if (
      (hasOracleTargets && oracleVerdict?.ok !== true) ||
      !isChallengeSolved(spec, code, diagnostics)
    ) {
      resultEl.hidden = true;
      if (resultPredictionBadgeEl) {
        resultPredictionBadgeEl.hidden = true;
        resultPredictionBadgeEl.textContent = '';
      }
      shareText = '';
      return;
    }

    const wasHidden = resultEl.hidden;
    const style = analyzeProofStyle(code);
    const previousBest = store.get(challenge.slug).bestChars;
    const isNewRecord = previousBest === null || style.codeChars < previousBest;
    const tiers = challenge.mode === 'bounty' ? solvedChallengeTiers(spec, code, diagnostics) : [];
    const record = store.recordRun(challenge.slug, {
      badges: style.badges,
      tiers,
      codeChars: style.codeChars,
    });
    paintExistingRecord(record);
    const labels = style.badges.map((badge) => badgeLabel(t, badge));
    const badgeText = labels.length > 0 ? labels.join(' · ') : '—';
    const tierText = record.tiers.map((tier) => t.detail.tierLabels[tier]).join(' · ');
    const best = record.bestChars ?? style.codeChars;
    const rank = computeChallengeRank(style.codeChars, solutionChars);
    latestElapsed = formatElapsedMs(Date.now() - startedAt);
    latestBadgesText = badgeText;
    latestTiersText = tierText;
    latestBestChars = best;
    latestRank = rank;
    onRefreshTimer();

    if (resultTitleEl) resultTitleEl.textContent = t.detail.solvedTitle;
    if (resultBadgesEl) resultBadgesEl.textContent = t.detail.solvedBadges(badgeText);
    if (resultTiersEl) {
      resultTiersEl.hidden = tierText.length === 0;
      resultTiersEl.textContent = tierText.length > 0 ? t.detail.solvedTiers(tierText) : '';
    }
    if (resultCharsEl) resultCharsEl.textContent = t.detail.bestChars(best);
    if (resultNewRecordEl) resultNewRecordEl.hidden = !isNewRecord;
    if (resultRankEl) resultRankEl.textContent = t.detail.rankLabel(rank);
    syncPredictionBadge();
    shareText = t.detail.shareText(challenge.title[locale], badgeText, best);
    resultEl.hidden = false;

    if (wasHidden && !solvedOnce) {
      solvedOnce = true;
      celebrateVictory(resultEl, isSfxEnabled());
    }
  };

  return { handleDiagnostics };
};
