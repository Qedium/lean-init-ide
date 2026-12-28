/** 挑战区与证明爬塔玩法词典类型。 */
export type ChallengesMessages = {
  eyebrow: string;
  title: string;
  lead: string;
  devBanner: {
    badge: string;
    title: string;
    body: string;
    gameCta: string;
  };
  cardCta: string;
  /** 证明爬塔天梯（12 层递进核心游乐场）。 */
  tower: {
    eyebrow: string;
    title: string;
    subtitle: string;
    hintsTitle: string;
    hintStepLabel: (current: number, total: number) => string;
    floorBadge: (level: number) => string;
    rankPrefix: string;
    comboLabel: (combo: number) => string;
    spellbookTitle: string;
    spellbookEmpty: string;
    hypothesesLabel: string;
    activeGoalLabel: string;
    queuedGoalLabel: string;
    shieldsLeft: (count: number) => string;
    shieldBadge: (count: number) => string;
    ladderRanks: {
      apprentice: string;
      bronze: string;
      silver: string;
      gold: string;
      master: string;
    };
    unknownCard: string;
    /** 单目标关卡的剩余步数提示，避免“破半盾但目标数仍是 1”的割裂。 */
    stepProgress: (remainingSteps: number) => string;
    playedLabel: string;
    undoButton: string;
    resetButton: string;
    idleLog: string;
    clearedStamp: string;
    clearedTitle: (monster: string) => string;
    unlockedDrop: (skill: string) => string;
    nextFloorCta: (level: number, monster: string) => string;
    allClearedTitle: string;
    allClearedBody: string;
    allClearedBanner: (cleared: number, total: number) => string;
    posterButton: string;
    copyTextButton: string;
    copyTextDone: string;
    copyTextFailed: string;
    shareTextSummary: (cleared: number, total: number, tier: string, elapsed: string) => string;
    toggleCodeButton: string;
    verifyButton: string;
    verifyNote: string;
    verifiedSeal: string;
    verifyingStatus: string;
    verifyErrorStatus: string;
    defeatTitle: string;
    defeatBody: string;
    retryFloorButton: string;
    ghostPreviewLabel: string;
    ghostPreviewCleared: string;
    hpAriaLabel: string;
    hpCarryoverTitle: string;
    hpCarryoverTag: string;
    apAriaLabel: string;
    apTitle: string;
    verifiedFloorMark: string;
    qedNoGoals: string;
    touchConfirmHint: string;
    resumedFloorNote: (level: number, cleared: number, total: number) => string;
  };
  archiveTitle: string;
  archiveLead: string;
  /** 列表页顶部的通关与流派勋章统计。 */
  summary: {
    solved: (done: number, total: number) => string;
    badges: (automation: number, handcrafted: number, termMode: number) => string;
    progressPct: (pct: number) => string;
  };
  /** 四大主题区的模式标签。 */
  modes: {
    classic: string;
    verdict: string;
    bugfix: string;
    bounty: string;
  };
  /** 四大主题区各自的一句话玩法说明。 */
  modeLeads: {
    classic: string;
    verdict: string;
    bugfix: string;
    bounty: string;
  };
  /** 每个展区右上角的题量徽章。 */
  modeCount: (count: number) => string;
  /** 三类流派勋章的显示名。 */
  badgeLabels: {
    automation: string;
    handcrafted: string;
    termMode: string;
  };
  cardSolved: string;
  cardBestChars: (count: number) => string;
  backup: {
    exportButton: string;
    importButton: string;
    exported: string;
    imported: string;
    importFailed: string;
  };
  /** Playground 真假审判庭初始模板的说明文案。 */
  playground: {
    verdictHeader: string;
    falseBranchLabel: string;
  };
  /** 通关战报 PNG 海报文案。 */
  poster: {
    eyebrow: string;
    stamps: {
      classic: string;
      verdict: string;
      bugfix: string;
      bounty: string;
    };
    metrics: {
      styleLabel: string;
      defaultStyle: string;
      shortestLabel: string;
      shortestValue: (count: number) => string;
      timeLabel: string;
      tiersLabel: string;
      rankLabel: string;
      defaultRank: (rank: 'S' | 'A' | 'B') => string;
    };
    challenger: (name: string) => string;
    challengerAnonymous: string;
    footerSeal: string;
  };
  /** 详情页里包裹 Lean 编辑器的标题，避免与题目本身重复。 */
  editorTitle: string;
  /** 第一次进入挑战区的零基础导览：Lean 是什么、页面怎么玩。 */
  intro: {
    title: string;
    body: string;
    steps: Array<{ title: string; text: string }>;
    codeNote: string;
  };
  detail: {
    back: string;
    /** 挑战详情页顶部按所属模式动态展示眉标。 */
    modeEyebrow: (modeLabel: string) => string;
    /** 首次进入自由挑战页的可关闭 3 步速览横幅。 */
    onboardingTitle: string;
    onboardingSteps: Array<{ title: string; text: string }>;
    onboardingDismiss: string;
    /** Goal 面板旁的通俗进度：还剩几个待证目标。 */
    goalsRemaining: (count: number) => string;
    goalsNone: string;
    tacticsTitle: string;
    tacticsHint: string;
    tacticsDisclosure: string;
    verdictTacticsDisclosure: string;
    runtimeNotice: string;
    sfxOn: string;
    sfxOff: string;
    timerLabel: (formatted: string) => string;
    rankLabel: (rank: 'S' | 'A' | 'B') => string;
    stampLabels: {
      classic: string;
      verdict: string;
      bugfix: string;
      bounty: string;
    };
    poster: {
      nicknameLabel: string;
      nicknamePlaceholder: string;
      generateButton: string;
      downloadButton: string;
      previewAlt: string;
      unavailable: string;
      generated: string;
    };
    /** 真假审判庭：先选立场的开关。 */
    verdictStepLabel: string;
    verdictTitle: string;
    verdictHint: string;
    verdictTrue: string;
    verdictFalse: string;
    verdictNoSpoiler: string;
    verdictSwitchConfirmMessage: string;
    verdictSwitchConfirmButton: string;
    verdictSwitchCancelButton: string;
    /** 真理法庭：先猜真假再证明的可跳过预测条。 */
    prediction: {
      stepLabel: string;
      title: string;
      hint: string;
      guessTrue: string;
      guessFalse: string;
      skip: string;
      reset: string;
      selectedTrue: string;
      selectedFalse: string;
      skippedStatus: string;
      outcomeMatched: string;
      outcomeTwist: string;
    };
    copyLink: string;
    copyLinkDone: string;
    copyLinkFailed: string;
    hintLabel: string;
    solutionTitle: string;
    solutionHint: string;
    loadSolution: string;
    openInPlayground: string;
    starterNote: string;
    prevChallenge: string;
    nextChallenge: string;
    nextChallengeCta: (title: string) => string;
    allClearedCta: string;
    existingRecord: (summary: string) => string;
    /** 挑战详情页底部的反馈入口：自动带上当前挑战。 */
    feedbackHint: string;
    feedbackBug: string;
    feedbackIssueTitle: (title: string) => string;
    /** 通关横幅与战绩卡片。 */
    solvedTitle: string;
    solvedBadges: (badges: string) => string;
    solvedTiers: (tiers: string) => string;
    bestChars: (count: number) => string;
    newRecordLabel: string;
    copyCard: string;
    copyCardDone: string;
    copyCardFailed: string;
    tierLabels: {
      bronze: string;
      silver: string;
      legend: string;
    };
    shareText: (title: string, badges: string, chars: number) => string;
  };
};

/** 证明爬塔天梯文案。 */
export type ProofTowerMessages = ChallengesMessages['tower'];
