import type { ChallengesMessages } from '../types';

export const challengesEn: ChallengesMessages = {
  eyebrow: 'Challenges · Experimental Archive',
  title: 'Proof Tower & Classic Challenges',
  lead: 'The early Proof Tower prototype and 11 open-editor challenges are preserved here under active redesign. Visit Number Game for the main interactive progression.',
  devBanner: {
    badge: 'Challenges · Experimental Prototype',
    title: 'Moved into the secondary “Challenges” section',
    body: 'This page keeps the early Proof Tower prototype and 11 classic challenges intact during active redesign. Visit the Game Hub for NNG4 (9 worlds, 79 levels), Set Theory & Logic games, or open the Playground to try full Mathlib 4 (10,035 modules, wasm64 on-demand).',
    gameCta: 'Go to Number Game →',
  },
  cardCta: 'Start challenge',
  tower: {
    eyebrow: 'PROOF TOWER · 12-FLOOR CORE LADDER',
    title: 'Play real Lean 4 tactic cards to shatter each Boss shield',
    subtitle: 'No boilerplate, no forms—watch the active ⊢ goal shrink on every move.',
    hintsTitle: 'Three-step progressive hints',
    hintStepLabel: (current, total) => `Hint ${current} / ${total}`,
    floorBadge: (level) => `${level}F`,
    rankPrefix: 'Ladder Rank',
    comboLabel: (combo) => `Combo ×${combo}`,
    spellbookTitle: 'Unlocked Spellbook',
    spellbookEmpty: 'Defeat 1F Mirror Slime to unlock your first spell',
    hypothesesLabel: 'Assumptions (Your Pack)',
    activeGoalLabel: 'Active Goal (Target)',
    queuedGoalLabel: 'Queued Shield',
    shieldsLeft: (count) =>
      count === 0 ? '0 shields left' : `${count} subgoal${count === 1 ? '' : 's'} left`,
    shieldBadge: (count) => `Shields ${count}`,
    ladderRanks: {
      apprentice: '🌱 Apprentice',
      bronze: '🥉 Bronze Tactician',
      silver: '🥈 Silver Knight',
      gold: '🥇 Gold Lord',
      master: '👑 Formal Master',
    },
    unknownCard: '🛡️ This tactic does not apply right now.',
    stepProgress: (remainingSteps) =>
      `1 goal · ${remainingSteps} step${remainingSteps === 1 ? '' : 's'} left`,
    playedLabel: 'Assembled Lean proof steps:',
    undoButton: '↩ Undo step',
    resetButton: '↺ Reset floor',
    idleLog: 'Inspect the Active Goal above and play a tactic card to strike!',
    clearedStamp: 'FLOOR CLEARED',
    clearedTitle: (monster) => `⚔️ Defeated ${monster}!`,
    unlockedDrop: (skill) => `✨ Unlocked skill: ${skill}`,
    nextFloorCta: (level, monster) => `Climb to ${level}F · ${monster} →`,
    allClearedTitle: '🏆 All 12 Proof Tower floors cleared!',
    allClearedBody:
      'From rfl, rw and intro to refine, induction, List.length, by_cases and distributivity, you played the full Lean 4 Init toolkit!',
    allClearedBanner: (cleared, total) =>
      `🏆 All ${cleared}/${total} floors cleared · click any floor above to review or share your card`,
    posterButton: '🖼️ Generate Tower Poster',
    copyTextButton: '📋 Copy Text Summary',
    copyTextDone: 'Text summary copied',
    copyTextFailed: 'Copy failed—please copy manually',
    shareTextSummary: (cleared, total, tier, elapsed) =>
      `I cleared ${cleared}/${total} floors in Lean Proof Tower and reached ${tier} in ${elapsed}! Try it with 0 MB wait 👉`,
    toggleCodeButton: '👁️ Show real Lean 4 code',
    verifyButton: '⚡ Verify with real Lean 4.36.0 (~102 MB first run)',
    verifyNote:
      'Never fetches silently in background—clicking loads the ~102 MB local cache and runs real compilation.',
    verifiedSeal: '✓ Verified with 0 errors by real Lean 4.36.0 kernel',
    verifyingStatus: 'Waking up the Lean 4.36.0 kernel and compiling this floor…',
    verifyErrorStatus:
      'Finish clearing the floor (no remaining goals) before running kernel verification.',
    defeatTitle: '💔 Shield Counterattack · Floor Failed',
    defeatBody: 'Your HP hit 0. Click below to restore 3/3 HP and retry this floor.',
    retryFloorButton: '↺ Retry Floor (Restore 3/3 HP)',
    ghostPreviewLabel: 'Preview',
    ghostPreviewCleared: '✓ Boss defeated · floor cleared',
  },
  archiveTitle: 'Free Challenge Archive (11 full-editor puzzles)',
  archiveLead:
    'Want deeper puzzles after the tower? Enter Truth Court, Contract Hunt, or Open Conjecture Hall with the full Monaco editor.',
  summary: {
    solved: (done, total) => `Solved ${done} / ${total}`,
    badges: (automation, handcrafted, termMode) =>
      `Style badges: ⚡ ${automation} · 🛠️ ${handcrafted} · λ ${termMode}`,
    progressPct: (pct) => `Mastery ${pct}%`,
  },
  modes: {
    classic: '⚡ Free Arena',
    verdict: '⚖️ Truth Court',
    bugfix: '🔧 Contract Hunt',
    bounty: '👑 Open Conjecture Hall',
  },
  modeLeads: {
    classic:
      'Many proofs, one puzzle: mix automation, hand-written rewriting and term-mode construction by playing different cards, and collect all three style badges.',
    verdict:
      'No spoilers: choose “true” or “false” first, then settle it with a proof or a counterexample.',
    bugfix:
      'The checker is already running: patch the function or the premise like a production bug and turn the red theorem green.',
    bounty: 'From a one-minute bronze/silver bounty up to the century-old open conjectures.',
  },
  modeCount: (count) => `${count} ${count === 1 ? 'puzzle' : 'puzzles'}`,
  badgeLabels: {
    automation: '⚡ Overkill',
    handcrafted: '🛠️ Artisan',
    termMode: 'λ Type Theorist',
  },
  cardSolved: '✓ Cleared',
  cardBestChars: (count) => `Best ${count} chars`,
  backup: {
    exportButton: 'Export progress',
    importButton: 'Import progress',
    exported: 'Progress backup exported (JSON)',
    imported: 'Progress imported and refreshed',
    importFailed: 'Import failed: invalid JSON backup',
  },
  playground: {
    verdictHeader:
      '-- Truth Court (Playground): "try to prove it" is active below; if you judge it false, delete that theorem and uncomment the counterexample in /- ... -/.',
    falseBranchLabel: 'False branch (remove /- and -/ to activate):',
  },
  poster: {
    eyebrow: 'LEAN 4.36.0 · PROOF ARCADE CARD',
    stamps: {
      classic: 'Q.E.D. VERIFIED',
      verdict: 'VERDICT SEALED',
      bugfix: 'PATCH VERIFIED',
      bounty: 'BOUNTY CLAIMED',
    },
    metrics: {
      styleLabel: 'PROOF STYLE',
      defaultStyle: 'Custom Proof',
      shortestLabel: 'SHORTEST CODE',
      shortestValue: (count) => `${count} chars`,
      timeLabel: 'CLEAR TIME',
      tiersLabel: 'BOUNTY TIERS',
      rankLabel: 'ARCADE RANK',
      defaultRank: (rank) => `Rank ${rank}`,
    },
    challenger: (name) => `Challenger: ${name}`,
    challengerAnonymous: 'Challenger: Anonymous Prover',
    footerSeal: 'Verified locally by the Lean 4.36.0 WebAssembly kernel · 0 errors',
  },
  editorTitle: 'Proof practice',
  intro: {
    title: 'First time here? 30 seconds to understand this page',
    body: 'Lean is a proof checker: you write a proof in the editor and it checks every step, much like a compiler checks code. It does not try a few examples; it confirms the statement holds in every case. You do not need to know programming—start by reading the comments that begin with "--".',
    steps: [
      {
        title: '1. Read the question',
        text: 'Every challenge explains the result in everyday language first; the question itself contains no Lean code.',
      },
      {
        title: '2. Watch the Goal panel',
        text: 'Whatever follows “⊢” is what Lean still wants you to prove. Move the cursor through the proof and the goal updates.',
      },
      {
        title: '3. Play a card',
        text: 'One click on a play card replaces the sorry in the editor with a complete, compilable proof—no keyboard needed.',
      },
    ],
    codeNote:
      'Gray lines starting with "--" are explanation comments and Lean skips them. "sorry" marks a gap that is still unproved—that is the placeholder you replace.',
  },
  detail: {
    back: '← Back to all challenges',
    modeEyebrow: (modeLabel) => `Proof Arcade · ${modeLabel}`,
    onboardingTitle: '30-second guide (auto-hides once dismissed)',
    onboardingSteps: [
      {
        title: '1. Check the prompt & goal',
        text: 'Focus on what follows “⊢”—that is what Lean asks you to prove.',
      },
      {
        title: '2. Click Start Lean',
        text: 'Downloads ~102 MB on first run (cached locally afterward).',
      },
      {
        title: '3. Use a play card if stuck',
        text: 'Expand the reference play cards anytime to try a full proof.',
      },
    ],
    onboardingDismiss: 'Got it, do not show again',
    goalsRemaining: (count) => `${count} goal${count === 1 ? '' : 's'} left to prove`,
    goalsNone:
      'No goals right now: put the cursor inside the proof and the Goal panel updates live',
    tacticsTitle: 'Play cards: reference proofs & style badges',
    tacticsHint:
      'Try writing a few lines yourself first; reveal or click a play card whenever you want to switch styles or collect all three badges.',
    tacticsDisclosure: '🃏 Stuck or hunting style badges? Reveal reference play cards',
    verdictTacticsDisclosure: 'Stuck? Reveal play cards (contains truth spoiler)',
    runtimeNotice:
      'This puzzle runs the full Lean 4.36.0 compiler in your browser (~102 MB first download, cached locally afterward; never fetches in the background).',
    sfxOn: '🔊 SFX On',
    sfxOff: '🔇 Muted',
    timerLabel: (formatted) => `⏱️ ${formatted}`,
    rankLabel: (rank) => `Rank ${rank}`,
    stampLabels: {
      classic: 'Q.E.D. VERIFIED',
      verdict: 'GUILTY · VERDICT SEALED',
      bugfix: 'PATCHED · BUG ELIMINATED',
      bounty: 'BOUNTY CLAIMED',
    },
    poster: {
      nicknameLabel: 'Challenger name (optional)',
      nicknamePlaceholder: 'Stamp your handle on the card…',
      generateButton: '🖼️ Generate Share Poster',
      downloadButton: '⬇️ Save PNG Poster',
      previewAlt: 'Lean Proof Arcade victory poster preview',
      unavailable: 'Canvas rendering is unavailable in this browser; copy the text card instead.',
      generated: 'Poster ready! Save the PNG to share.',
    },
    verdictTitle: 'Pick a stance first',
    verdictHint:
      'The prompt does not reveal the answer. Load the template for one stance; you can switch back at any time.',
    verdictTrue: '⚖️ I judge it TRUE: try to prove it',
    verdictFalse: '🔨 I judge it FALSE: build a counterexample',
    verdictNoSpoiler: 'Both stances are clickable; Lean’s green light decides the truth.',
    verdictSwitchConfirmMessage:
      'Switching stances will replace your current edited code with the new template. Continue?',
    verdictSwitchConfirmButton: 'Switch & replace',
    verdictSwitchCancelButton: 'Cancel',
    copyLink: 'Copy share link',
    copyLinkDone: 'Link copied',
    copyLinkFailed: 'Copy failed—please copy from the address bar',
    hintLabel: 'Hint',
    solutionTitle: 'Reference solution',
    solutionHint: 'Try it yourself first; expand only when stuck.',
    loadSolution: 'Load reference solution',
    openInPlayground: 'Open in Playground',
    starterNote:
      'Lines starting with "--" are explanation comments that Lean ignores; replace sorry with a real proof to close the goal.',
    prevChallenge: '← Previous',
    nextChallenge: 'Next →',
    nextChallengeCta: (title) => `Next: ${title} →`,
    allClearedCta: 'Back to Proof Arcade',
    existingRecord: (summary) => `Your record: ${summary}`,
    feedbackHint: 'Something wrong with this puzzle? Feedback includes the current challenge.',
    feedbackBug: 'Report a bug',
    feedbackIssueTitle: (title) => `[Challenge] ${title}`,
    solvedTitle: 'Challenge cleared!',
    solvedBadges: (badges) => `Earned this run: ${badges}`,
    solvedTiers: (tiers) => `Bounty progress: ${tiers}`,
    bestChars: (count) => `Best record: ${count} chars`,
    newRecordLabel: '🎉 New personal record!',
    copyCard: 'Copy result card',
    copyCardDone: 'Result card copied',
    copyCardFailed: 'Copy failed—please select the text manually',
    tierLabels: {
      bronze: '🥉 Bronze',
      silver: '🥈 Silver',
      legend: '👑 Legend',
    },
    shareText: (title, badges, chars) =>
      `I cleared "${title}" in the Lean Proof Arcade\nStyle: ${badges}\nBest: ${chars} chars`,
  },
};
