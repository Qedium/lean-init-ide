import type { Locale } from '../locale-meta';

/** 多语种文案视图：每个已注册语种一个槽位；未加载语种为空串。 */
export type LocalizedText = Readonly<Record<Locale, string>>;

/** 全局核心与公共页面词典（导航、首页、编辑器、速查表、隐私页等）。 */
export type CoreMessages = {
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
    downloadSource: string;
    downloadSourceAuto: string;
    downloadSourceMirror: string;
    downloadSourceCdn: string;
    downloadSourceHint: string;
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
    /** 学习路径卡片内展开全部课程直达链接的折叠标题。 */
    pathLessonsToggle: (count: number) => string;
    /** 首页常见问题区块标题与问答条目（同时驱动可见 FAQ 与 FAQPage JSON-LD）。 */
    faqTitle: string;
    faq: Array<{ q: string; a: string }>;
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
      /** 零下载“错一步看看”分支：静态展示直觉正确但内核拒绝的策略与直达 Playground 链接。 */
      wrong: {
        toggle: string;
        title: string;
        code: string;
        error: string;
        note: string;
        cta: string;
      };
    };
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
    /** 入门课 Goal 面板「直觉 / 符号」切换按钮与卡片标签。 */
    goalModeToggleLabel: string;
    goalModePlain: string;
    goalModeLean: string;
    goalObjectsLabel: string;
    goalAssumptionsLabel: string;
    goalTargetLabel: string;
    /** Playground 工具栏「示例」下拉菜单标题。 */
    examplesTitle: string;
    /** Playground 一键示例模板栏标题。 */
    templatesTitle: string;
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
    /** 高级设置里的已加载扩展库标题与空状态。 */
    mountedLibrariesTitle: string;
    mountedLibrariesEmpty: string;
    libraryAutoHint: string;
    /** 扩展库标签带依赖说明（如 Mathlib (含依赖 Std)）。 */
    libraryWithDeps: (label: string, deps: string) => string;
    /** 自动按 import 拉取扩展库的提示文案。 */
    autoFetchingLibs: (labels: string) => string;
    /** wasm32 下检测到 Mathlib import 时的内联切换横幅。 */
    mathlibSwitchBanner: string;
    mathlibSwitchAction: string;
    /** 切换 wasm32/wasm64 并重启时的主按钮文案。 */
    switchingRuntime: string;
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
    logCopy: string;
    logCopied: string;
    logClear: string;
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
    statusMathlibChunks: (
      current: number,
      total: number,
      percent?: string,
      source?: string,
    ) => string;
    assetSourceMirror: string;
    assetSourceCdn: string;
    statusChunkFallback: (name: string, message: string) => string;
    statusError: (message: string) => string;
    statusFailure: (message: string) => string;
    /** Lean 进程崩溃后的状态与恢复动作。 */
    statusCrash: string;
    statusCrashStackOverflow: string;
    statusCrashPthreadPool: string;
    statusRecovering: string;
    crashAutoTitle: string;
    crashLoopTitle: string;
    crashAutoDetail: (message: string) => string;
    crashLoopDetail: (message: string) => string;
    crashStackOverflowTitle: string;
    crashStackOverflowDetail: (message: string) => string;
    crashPthreadPoolTitle: string;
    crashPthreadPoolDetail: (message: string) => string;
    crashRestartFailed: string;
    crashDiagnostics: string;
    restartLean: string;
    crashReleaseLibraries: string;
    copyError: string;
    copyErrorDone: string;
    clearCacheAction: string;
    clearCacheActionDone: string;
    clearCacheActionFailed: string;
    exportDiagnostics: string;
    exportDiagnosticsDone: string;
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
    /** Service Worker 版本不匹配消息缺失时的兜底提示。 */
    swVersionMismatchFallback: string;
    /** 资产分片回退消息缺失时的兜底原因。 */
    assetFallbackUnknown: string;
    logCacheCleared: string;
    logDraftRestored: string;
    logRuntimeVersion: (summary: string) => string;
    logRuntimeReady: string;
    logRuntimeError: (message: string) => string;
    logRuntimeCrash: (message: string) => string;
    logAutoRestart: string;
    logRecovered: string;
    /** documentSymbol 屏障不可用时的退化结算。 */
    logRunBarrierFallback: string;
    /** 长计算期间的 5 秒心跳进度日志（行号、已耗时、内存占用）。 */
    logProgressHeartbeat: (
      lineRange: { readonly startLine: number; readonly endLine: number } | null,
      elapsedSec: number,
      memoryText: string | null,
    ) => string;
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
    /** 运行时架构手动切换（默认轻量 wasm32，可选 64 位 wasm64）。 */
    runtimeTitle: string;
    /** 折叠菜单标题：运行时切换、扩展库等高级选项收在这里。 */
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
    statusWasm64Downloading: string;
    statusWasm64DownloadingProgress: (ratio: string, source?: string) => string;
    statusWasm64Cached: string;
    statusWasm64Compiling: string;
    statusWasm64CompilingCached: string;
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
    /** wasm64（64 位）的全量 Mathlib 4 按需支持范围摘要，完整闭包开销见仓库文档。 */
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
};
