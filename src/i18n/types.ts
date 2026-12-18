/** 课程正文的块级元素：段落、可运行代码、目标旁白、折叠提示、提示框。 */
export type LessonBlock =
  | { kind: 'p'; text: string }
  | { kind: 'code'; code: string }
  /** 逐行 Goal 旁白：保留换行，用等宽字体显示 ⊢ 与假设。 */
  | { kind: 'goal'; text: string }
  /** 不直接给答案的折叠提示。 */
  | { kind: 'details'; summary: string; text: string }
  | { kind: 'note'; text: string; tone?: 'info' | 'warn' };

/** 课程路径：入门、数学与工程实战分开组织，但共用同一个路由。 */
export type LessonTrack = 'intro' | 'math' | 'eng';

/** 课程依赖的扩展分包；与 runtimeExtensions 的 id 保持一致。 */
export type LessonLibrary = 'std' | 'batteries';

/** 一节课程。slug 同时是路由片段与目录锚点。 */
export type LessonPage = {
  slug: string;
  /** 缺省视为入门路径，历史课程不必逐条补字段。 */
  track?: LessonTrack;
  /** 目录里显示的短标题，避免长标题撑破侧栏。 */
  navTitle: string;
  title: string;
  lead: string;
  /**
   * 本课代码依赖的扩展库。课程页与 Playground 据此在启动前自动挂载，
   * 避免用户看到 `unknown module prefix 'Std'` 才发现要手动开库。
   */
  requires?: LessonLibrary[];
  /** 前置技能标签，在进阶课顶部提醒需要的先备知识。 */
  prerequisites?: string[];
  blocks: LessonBlock[];
  exercise?: {
    title: string;
    body: string;
    hint?: string;
    /** 渐进式分层提示：按「思路 → 引理 → 完整写法」逐步解锁。 */
    hints?: string[];
    cta: string;
    starter: string;
  };
};

export type Messages = {
  nav: {
    home: string;
    /** 自然数游戏（NNG4 1:1 复刻版）主入口。 */
    game: string;
    lesson: string;
    playground: string;
    github: string;
    /** 策略与符号速查页。 */
    reference: string;
    /** 开发中 / 实验原型与经典挑战存档入口。 */
    challenges: string;
    /** 键盘无障碍：跳过导航直达主内容。 */
    skipToContent: string;
  };
  theme: {
    label: string;
    light: string;
    dark: string;
    system: string;
  };
  language: {
    label: string;
  };
  settings: {
    label: string;
    title: string;
    autoStart: string;
    autoStartHint: string;
    clearCache: string;
    clearCacheHint: string;
    clearCacheBusy: string;
    clearCacheDone: string;
    clearCacheFailed: string;
  };
  home: {
    eyebrow: string;
    title: string;
    lead: string;
    /** 首页 meta description：独立于首屏正文，便于控制检索长度与关键词。 */
    seoDescription: string;
    /** 首屏解释形式化证明价值的补充句。 */
    heroNote: string;
    /** 静态首屏即出现的 GEO 事实清单（版本、架构、库、课程数、开源）。 */
    facts: (lessonCount: number) => string;
    factsRepo: string;
    ctaPrimary: string;
    /** 首屏主按钮副标签。 */
    ctaPrimarySub: string;
    /** 已有进度时的主按钮文案（精确到下一节未完成课号）。 */
    continueCta: (lessonNumber: number) => string;
    ctaSecondary: string;
    ctaSecondarySub: string;
    /** 首屏并列的趣味数学闯关入口。 */
    ctaArcade: string;
    ctaArcadeSub: string;
    featuresTitle: string;
    /** 底层架构区块副标题（技术栈与协议标签收口到这里）。 */
    featuresLead: string;
    features: Array<{ title: string; body: string }>;
    limitsTitle: string;
    limitsBody: string;
    courseTitle: string;
    courseBody: string;
    courseCta: string;
    /** 两条学习路径的标题。 */
    pathsTitle: string;
    pathMeta: (count: number) => string;
    /** 首页并列的自然数游戏主入口卡片。 */
    gameTitle: string;
    gameBody: string;
    gameCta: string;
    /** 首页通往「开发中 / 实验原型」的二级入口文案。 */
    challengesTitle: string;
    challengesBody: string;
    challengesCta: string;
    /** 首屏零下载的证明步骤演示：不启动 Lean 也能看懂 Goal 怎么变短。 */
    demo: {
      title: string;
      body: string;
      steps: Array<{ goal: string; note: string }>;
      stepLabel: (current: number, total: number) => string;
      next: string;
      reset: string;
    };
  };
  challenges: {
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
      verdictTitle: string;
      verdictHint: string;
      verdictTrue: string;
      verdictFalse: string;
      verdictNoSpoiler: string;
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
  lesson: {
    eyebrow: string;
    /** 左侧目录的标题。 */
    tocTitle: string;
    tracks: Record<LessonTrack, { title: string; lead: string }>;
    prev: string;
    next: string;
    /** 代码块上的按钮：就地运行并显示输出。 */
    runInEditor: string;
    /** Goal 旁白块的标题。 */
    goalLabel: string;
    /** 练习折叠提示的标题。 */
    hintLabel: string;
    /** 分层提示标题（例如：提示 1/3）。 */
    hintStepLabel: (index: number, total: number) => string;
    /** 课程顶部前置技能提醒与回顾链接。 */
    prereqLabel: string;
    prereqReview: string;
    /** 课程代码块运行失败时的恢复文案。 */
    runCrashed: string;
    runOffline: string;
    runOfflineDetail: string;
    runIncompatible: string;
    runIncompatibleDetail: string;
    retryRun: string;
    restartLean: string;
    restarting: string;
    restartDone: string;
    restartFailed: string;
    /** 目录里已完成课时的标记说明。 */
    completedLabel: string;
    /** 练习区的完成条件说明。 */
    exerciseCompletionHint: string;
    /** 本课依赖哪些扩展库，以及启动时会自动加载。 */
    requiresHint: (libraries: string) => string;
    /** 课程页底部的反馈入口：自动带上当前课时。 */
    feedbackHint: string;
    feedbackClarity: string;
    feedbackBug: string;
    feedbackIssueTitle: (title: string) => string;
    /** 目录顶部的完成计数。 */
    completedCount: (done: number, total: number) => string;
    /** 运行中的占位文案。 */
    running: string;
    /** 运行后没有任何输出时的提示。 */
    noOutput: string;
    /** 证明类代码没有诊断时的提示：说明目标已关闭，而不是“什么都没发生”。 */
    proofAccepted: string;
    editorHint: string;
    /** 课程页右侧 Goal 面板文案。 */
    goalPanelTitle: string;
    goalStepLabel: (current: number, total: number) => string;
    goalPrev: string;
    goalNext: string;
    goalLive: string;
    goalBackToSteps: string;
    goalOpenPlayground: string;
    goalChecking: string;
    goalNoRemaining: string;
    goalClickHint: string;
    goalError: string;
    goalOutput: string;
    goalLocation: (block: number, line: number) => string;
  };
  playground: {
    title: string;
    hint: string;
    /** 编辑器主包加载前的占位文案。 */
    editorLoading: string;
    editorLoadingHint: string;
    editorLoadFailed: string;
    /** 编辑器无障碍名称与 Ctrl+M Tab 逃逸提示。 */
    editorAriaLabel: string;
    /** Playground 的 meta description：独立控制检索长度与关键词。 */
    seoDescription: string;
    /** 未启动 Lean 前就能被爬虫读到的 GEO 事实清单。 */
    facts: (lessonCount: number) => string;
    factsRepo: string;
    /** playground 的默认示例：同一段 Lean，注释按语言本地化。 */
    defaultCode: string;
    start: string;
    /** 运行时已就绪后，同一个按钮变成释放内存的动作。 */
    stop: string;
    goalTitle: string;
    goalPlaceholder: string;
    goalEmpty: string;
    goalUnsupported: string;
    /** 光标停在声明行、证明体还有 sorry 时的引导。 */
    goalHint: string;
    /** 光标停在 sorry 行、Lean 因此返回 no goals 时的解释。 */
    goalSorryHint: string;
    /** Goal 面板假设 diff 高亮提示：新增假设。 */
    goalHypAdded: string;
    /** Goal 面板假设 diff 高亮提示：假设内容变更。 */
    goalHypChanged: string;
    /** Playground 一键示例模板栏标题。 */
    templatesTitle: string;
    /** Playground 一键示例模板栏说明。 */
    templatesHint: string;
    /** 点击载入模板后的状态反馈。 */
    templateLoaded: (name: string) => string;
    diagnosticsTitle: string;
    diagnosticsPlaceholder: string;
    /** 诊断批次没有错误时，在诊断面板顶部显示的成功提示。 */
    runPassed: string;
    /** 成功提示的细节：警告数量与诊断耗时。 */
    runPassedDetail: (warnings: number, ms: number) => string;
    /** 诊断按 LSP severity 分组，避免把 #eval / #check 的输出当成报错。 */
    severityError: string;
    severityWarning: string;
    severityInfo: string;
    /** 反斜杠缩写候选的说明。 */
    abbreviationDetail: string;
    backToLesson: string;
    /** Playground 通过 ?lesson= 载入课后练习时展示的本课题目与提示。 */
    lessonNoticeTitle: string;
    lessonNoticeHint: string;
    lessonNoticeHintStep: (index: number, total: number) => string;
    /** Playground 通过 ?challenge= 载入挑战题时的题面与草稿提示。 */
    challengeNoticeTitle: string;
    challengeNoticeBody: string;
    challengeNoticeLoad: string;
    challengeNoticeKeep: string;
    challengeNoticeKept: string;
    challengeLoaded: string;
    resetCode: string;
    /** 第一次点击重置后按钮变成的确认态。 */
    resetConfirmAction: string;
    exportCode: string;
    /** 与导出成对的 .lean 导入入口。 */
    importCode: string;
    /** 零后端 URL hash 代码分享按钮与反馈文案。 */
    shareCode: string;
    shareCodeCopied: string;
    shareCodeFailed: string;
    shareCodeTooLong: string;
    logShareCopied: string;
    /** 常用 Unicode 数学符号快捷栏。 */
    symbolsTitle: string;
    symbolsHint: string;
    /** 导入成功后写入日志面板的文案。 */
    logCodeImported: (name: string) => string;
    /** 导入失败（如文件过大或读取失败）时写入日志面板的文案。 */
    logImportFailed: (reason: string) => string;
    lessonPassed: string;
    /** 扩展库菜单：Init 内置，Std / Batteries 按需下载并占用额外内存。 */
    librariesTitle: string;
    librariesHint: string;
    /** 库菜单里指向 Mathlib 子集支持表的入口。 */
    librariesScope: string;
    libraryBuiltin: string;
    /** 库名前的勾选框：勾选后启动 Lean 时自动加载。 */
    libraryDefault: string;
    libraryLoad: string;
    libraryLoading: (ratio: string) => string;
    libraryLoaded: string;
    libraryRelease: string;
    /** 一次释放所有已挂载的扩展库。 */
    libraryReleaseAll: string;
    /** 当前库正被其它已加载库依赖时的提示，禁止悄悄连带全放。 */
    libraryRequiredBy: (dependents: string) => string;
    libraryRestarting: string;
    libraryError: (message: string) => string;
    expand: string;
    panelsTitle: string;
    showPanels: string;
    resizeHint: string;
    /** 左右栏分隔条的拖拽提示。 */
    splitHint: string;
    /** 手机端编辑器工具栏：触屏没有 Ctrl+A/C/V，用按钮补齐。 */
    selectAll: string;
    copySelection: string;
    paste: string;
    copied: string;
    pasted: string;
    clipboardFailed: string;
    logCompletion: (line: number, column: number, count: number) => string;
    logHover: (line: number, column: number, found: boolean) => string;
    logRequestFailed: (method: string, message: string) => string;
    logGoalFailed: (message: string) => string;
    logTitle: string;
    footer: string;
    openFull: string;
    statusIdle: string;
    /** 低内存设备不自动启动时替代 statusIdle 的说明。 */
    statusLowMemory: string;
    /** 低内存设备的额外提示，放在启动按钮的 title 上。 */
    lowMemoryHint: string;
    statusLoading: string;
    /** 课程/带扩展的编辑器在下载 Std / Batteries 等扩展包时的状态，避免误以为在内核下载。 */
    statusLibraryLoading: (labels: string) => string;
    /** 扩展包实时下载进度（顶部状态胶囊）：多库带序号，单库仅显示库名与百分比。 */
    statusLibraryProgress: (
      label: string,
      percent: string,
      current: number,
      total: number,
    ) => string;
    statusStarting: string;
    statusChunks: (loaded: string, total: string) => string;
    statusChunkFallback: (name: string, message: string) => string;
    statusError: (message: string) => string;
    statusFailure: (message: string) => string;
    /** Lean 进程崩溃后的状态与恢复动作。 */
    statusCrash: string;
    statusRecovering: string;
    crashAutoTitle: string;
    crashLoopTitle: string;
    crashAutoDetail: (message: string) => string;
    crashLoopDetail: (message: string) => string;
    crashRestartFailed: string;
    crashDiagnostics: string;
    restartLean: string;
    crashReleaseLibraries: string;
    copyError: string;
    copyErrorDone: string;
    memoryLimitTitle: string;
    memoryLimitDetail: (mb: string, limitMb: string) => string;
    memoryLimitDetailWithImport: (mb: string, limitMb: string, culprit: string) => string;
    mathlibBudgetTitle: string;
    mathlibUmbrellaBlocked: (imports: string) => string;
    mathlibClosureTooLarge: (
      modules: number,
      maxModules: number,
      mb: string,
      limitMb: string,
      culprit?: string,
    ) => string;
    mathlibStorageLow: (needMb: string, freeMb: string) => string;
    mathlibOnDemandEntry: string;
    mathlibOnDemandSwitchHint: string;
    mathlibQuickFix: string;
    mathlibQuickFixUnsupported: string;
    logMathlibOnDemandResolve: (modules: number, chunks: number) => string;
    logMathlibImportReload: (imports: string) => string;
    logMathlibMemfsClean: (removed: string) => string;
    statusMemoryWarning: (mb: string, limitMb: string) => string;
    /** 运行时资产下载失败时的重试提示。 */
    loadFailureTitle: string;
    startFailureTitle: string;
    loadFailureDetail: string;
    /** 页面启动失败（离线 / 通用资源加载失败）兜底文案。 */
    offlineTitle: string;
    offlineDetail: string;
    bootFailureTitle: string;
    bootFailureDetail: string;
    /** 站点发版导致旧分片加载失败时的刷新提示。 */
    staleChunkTitle: string;
    staleChunkDetail: string;
    reloadPage: string;
    /** 浏览器不支持 cross-origin isolation / SharedArrayBuffer 时的说明。 */
    compatibilityTitle: string;
    compatibilityDetail: string;
    compatibilityError: string;
    retryLoad: string;
    assetFallbackLabel: (name: string, message: string) => string;
    statusLspReady: string;
    statusWaitingDiagnostics: string;
    statusChecking: string;
    statusRunUnconfirmed: string;
    statusReady: (count: number, ms: number) => string;
    statusNoDiagnostics: (ms: number) => string;
    diagnosticsUnconfirmed: string;
    logSwReady: string;
    logSwFailed: (message: string) => string;
    logCacheCleared: string;
    logDraftRestored: string;
    logRuntimeReady: string;
    logRuntimeError: (message: string) => string;
    logRuntimeCrash: (message: string) => string;
    logAutoRestart: string;
    logRecovered: string;
    /** documentSymbol 屏障不可用时的退化结算。 */
    logRunBarrierFallback: string;
    logInitialize: (seconds: string) => string;
    logStartFailed: (message: string) => string;
    logStopped: string;
    logLowMemory: string;
    statusMemoryLimit: string;
    logMemoryWarning: (mb: string, limitMb: string) => string;
    logMemorySoftRecycle: (mb: string) => string;
    logMemoryImportRecycle: (mb: string) => string;
    logMemoryBackgroundRelease: (mb: string) => string;
    logMemoryHardLimit: (mb: string, limitMb: string) => string;
    /** 运行时架构手动切换（默认 wasm32，wasm64 仅作实验性试用）。 */
    runtimeTitle: string;
    /** 折叠菜单标题：实验性运行时、扩展库等高级选项收在这里。 */
    advancedTitle: string;
    runtimeWasm32: string;
    runtimeWasm64: string;
    runtimeExperimentalWarning: string;
    /** wasm64 只带 Init，扩展库选项必须置灰。 */
    runtimeWasm64NoLibraries: string;
    /** 课程需要 Std/Batteries 时自动切回稳定版运行时的提示。 */
    logRuntimeAutoStable: string;
    /** 诊断里出现缺库报错时的一键修复按钮。 */
    libraryQuickFix: (library: string) => string;
    libraryQuickFixDone: (library: string) => string;
    runtimeWasm64Unsupported: string;
    runtimeWasm64AssetNote: string;
    runtimeWasm64NotPublished: string;
    logWasm64Loading: string;
    logWasm64Stage: (stage: string) => string;
    logRuntimeArchSelected: (arch: string) => string;
  };
  privacy: {
    eyebrow: string;
    title: string;
    updated: string;
    intro: string;
    sections: Array<{ heading: string; paragraphs: string[] }>;
    note: string;
    backHome: string;
  };
  reference: {
    eyebrow: string;
    title: string;
    lead: string;
    searchPlaceholder: string;
    searchClear: string;
    searchNoMatch: string;
    copyLabel: string;
    copiedLabel: string;
    tacticsTitle: string;
    tacticsLead: string;
    tactics: Array<{ name: string; body: string; example: string }>;
    symbolsTitle: string;
    symbolsLead: string;
    symbols: Array<{ symbol: string; abbreviation: string; meaning: string }>;
    errorsTitle: string;
    errorsLead: string;
    errors: Array<{ error: string; cause: string; fix: string }>;
    /** 实验性 wasm64 的全量 Mathlib 4 按需支持范围摘要，完整闭包开销见仓库文档。 */
    mathlib: {
      title: string;
      lead: string;
      columns: { scope: string; included: string; missing: string };
      rows: Array<{ scope: string; included: string[]; missing: string[] }>;
      tactics: {
        title: string;
        lead: string;
        availableTitle: string;
        unavailableTitle: string;
        available: Array<{ name: string; module: string }>;
        unavailable: string[];
        coreNote: string;
      };
      note: string;
      docLabel: string;
    };
    ctaTitle: string;
    ctaBody: string;
    ctaPlayground: string;
    ctaLesson: string;
  };
  footer: {
    license: string;
    note: string;
    repo: string;
    privacy: string;
  };
  notFound: {
    title: string;
    body: string;
    cta: string;
  };
  game: {
    eyebrow: string;
    title: string;
    lead: string;
    seoTitle: string;
    seoDescription: string;
    totalProgress: (cleared: number, total: number) => string;
    continueLevel: (levelTitle: string) => string;
    startFirstLevel: string;
    resetProgress: string;
    /** 首次点击「重置进度」后的二次确认文案，避免误触清空全部存档。 */
    resetProgressConfirm: string;
    worldProgress: (cleared: number, total: number) => string;
    clearedBadge: string;
    recommendedBadge: string;
    devSectionTitle: string;
    devSectionBody: string;
    devSectionCta: string;
    attribution: string;
    backToMap: string;
    prevLevel: string;
    nextLevel: string;
    sfxOn: string;
    sfxOff: string;
    runtimePrompt: {
      badge: string;
      title: string;
      body: string;
      acceptButton: string;
      dismissButton: string;
      dismissedHint: string;
      reopenButton: string;
    };
    runtimeStatus: {
      loadingBadge: string;
      readyBadge: string;
      slowHint: string;
      retryButton: string;
      startFailedToast: (reason: string) => string;
    };
    storyLabel: string;
    goalPreviewLabel: string;
    lemmasTitle: string;
    tacticsTitle: string;
    newUnlocksTitle: string;
    conclusionTitle: string;
    definitionLabel: string;
    hintsTitle: (count: number) => string;
    nextHint: string;
    hintCountLabel: (shown: number, total: number) => string;
    solutionFallbackTitle: string;
    showSolution: string;
    hideSolution: string;
    editorHeading: string;
    modeTypewriter: string;
    modeEditor: string;
    modeHint: string;
    liveGoalTitle: string;
    subgoalCounter: (current: number, total: number) => string;
    pendingSubgoalsTitle: (count: number) => string;
    stepPlaceholder: string;
    stepSubmit: string;
    stepChecking: string;
    undoButton: string;
    resetButton: string;
    stepsTitle: string;
    stepsEmpty: string;
    stepAccepted: string;
    stepDuplicate: string;
    runtimeNeededToast: string;
    rwDirForward: string;
    rwDirReverse: string;
    inventoryHint: string;
    inventoryDoc: {
      tacticBadge: string;
      lemmaBadge: string;
      signatureLabel: string;
      examplesLabel: string;
      insertButton: string;
      runButton: string;
      closeLabel: string;
      exampleInsertHint: string;
    };
    objectsLabel: string;
    assumptionsLabel: string;
    activeGoalLabel: string;
    initialGoalTitle: string;
    stepGoalTitle: (stepNum: number) => string;
    stepTabStart: string;
    stepHistoryBanner: (label: string) => string;
    stepJumpLatest: string;
    goalModePlain: string;
    goalModeLean: string;
    autocompleteHint: string;
    rewindStep: string;
    replayButton: string;
    tacticsClickHint: string;
    clearedLockedBanner: string;
    statusWaiting: string;
    statusGoalRemaining: (count: number) => string;
    statusCleared: string;
    statusForbidden: (tactic: string) => string;
    statusLocked: (tactic: string) => string;
    /** 多游戏大厅、跨游戏统计与单关辅助的共享文案。 */
    multiGame: {
      tabs: {
        nng: string;
        'set-theory': string;
        logic: string;
      };
      sectionMeta: (worlds: number, levels: number) => string;
      worldDirectoryTitle: string;
      continueWorldLevel: (levelTitle: string) => string;
      allGamesProgress: (cleared: number, total: number) => string;
      prerequisite: (worldTitle: string) => string;
      prerequisiteDone: string;
      achievementsTitle: string;
      achievementsLead: string;
      achievementProgress: (cleared: number, total: number) => string;
      achievementLocked: string;
      exportProgress: string;
      importProgress: string;
      importSucceeded: string;
      importFailed: string;
      inventorySearchPlaceholder: string;
      inventoryTagAll: string;
      inventoryNoMatch: string;
      symbolBarTitle: string;
      shortcutsHint: string;
      attributionByGame: {
        nng: string;
        'set-theory': string;
        logic: string;
      };
    };
    victory: {
      badge: string;
      title: string;
      unlockedTactic: (name: string, code: string) => string;
      unlockedLemma: (name: string) => string;
      unlockedDefinition: (name: string, notation: string) => string;
      nextButton: string;
      allClearCta: string;
      allClearTitle: string;
      allClearBody: string;
      posterButton: string;
      downloadPoster: string;
    };
  };
};

/** 全局核心与公共页面词典（导航、首页、编辑器、速查表、隐私页等）。 */
export type CoreMessages = Omit<Messages, 'challenges' | 'lesson' | 'game'>;
/** 自然数游戏与多游戏玩法词典。 */
export type NngMessages = Messages['game'];
/** 挑战与证明爬塔玩法词典。 */
export type ChallengesMessages = Messages['challenges'];
/** 课程页 UI 词典（不含长课程正文）。 */
export type LessonMessages = Messages['lesson'];
