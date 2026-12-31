import type { CoreMessages } from '../types';

export const coreZh: CoreMessages = {
  nav: {
    home: '首页',
    game: '自然数游戏',
    lesson: '入门课',
    playground: '编辑器',
    github: 'GitHub',
    reference: '速查表',
    challenges: '拓展挑战',
    skipToContent: '跳到主内容',
  },
  theme: {
    label: '主题',
    light: '亮色',
    dark: '暗色',
    system: '跟随系统',
  },
  language: {
    label: '语言',
  },
  settings: {
    label: '设置',
    title: '偏好设置',
    autoStart: '打开编辑器页时自动下载 Lean',
    autoStartHint:
      '关闭后需要手动点「启动 Lean」。首次会按所选架构下载运行时，只在你的浏览器里缓存。',
    downloadSource: '运行时下载源',
    downloadSourceAuto: '自动（推荐）',
    downloadSourceMirror: '魔搭镜像（国内优先）',
    downloadSourceCdn: '同源 CDN（直连 R2）',
    downloadSourceHint: '切换后立即生效，对下一次分片或运行时下载生效。',
    clearCache: '清理运行时缓存',
    clearCacheHint: '删除已下载的 Lean 运行时，下次启动会重新下载。',
    clearCacheBusy: '清理中…',
    clearCacheDone: '已清理，下次启动会重新下载运行时。',
    clearCacheFailed: '清理失败，请稍后重试。',
  },
  home: {
    eyebrow: '零安装 · 浏览器里的交互式数学证明',
    title: '不用装环境，在浏览器里写出你的第一行数学证明',
    lead: '它不是帮你算答案的计算器，而是像严格的数学助教一样逐行检验每一步推理。完整 Lean 4 证明检查器就在浏览器里运行，零后端、代码不会上传；先看 5 秒示例，随时进入第 1 课。',
    seoDescription:
      '在浏览器里运行 Lean 4.36.0 定理证明器：完整编译器与语言服务器以 WebAssembly 在 Web Worker 中运行，内置 Init、按需加载 Std / Batteries 与 wasm64（64 位）全量 Mathlib 4（10,035 模块），零后端，代码不会上传，同时提供双语课程、交互式证明游戏、速查表与在线编辑器。',
    facts: (lessonCount) =>
      `Qedium · Lean Init IDE · Lean 4.36.0 运行时 · 客户端 Web Worker · 内置 Init（Std / Batteries 与 wasm64 全量 Mathlib 4（10,035 模块）按需加载） · 零后端 · ${lessonCount} 节双语课程 · criticalthinking.de5.net`,
    factsRepo: 'GitHub 仓库',
    heroNote:
      '单元测试只能测出你写到的那几个用例没错；Lean 能用数学逻辑把所有可能输入一次性证死，错一步编译器当场红线拦住。',
    ctaPrimary: '从第 1 课开始',
    ctaPrimarySub: '约 3 分钟 · 系统入门',
    continueCta: (lessonNumber) => `继续第 ${lessonNumber} 课`,
    ctaSecondary: '直接打开编辑器',
    ctaSecondarySub: '老手专用',
    ctaArcade: '自然数游戏',
    ctaArcadeSub: 'NNG4 1:1 复刻 · 九大世界 79 关',
    featuresTitle: '底层架构拆解',
    featuresLead:
      'Lean 4.36.0 · Init + Std + Batteries + Mathlib 4（按需）· 浏览器内 LSP · 客户端零后端',
    features: [
      {
        title: '真编译器，不是模拟',
        body: 'Lean 4.36.0 的编译器和语言服务器编译成 WebAssembly，在 Web Worker 里完成解析、精化与诊断；页面里没有任何靠正则判断“证明对错”的捷径。',
      },
      {
        title: '跨源隔离撑起 wasm 线程',
        body: 'COOP/COEP 与 SharedArrayBuffer 让 Lean 的内存模型原样运行，这也是它和普通在线沙盒最大的区别。',
      },
      {
        title: '102 MB 运行时按 4MB 分片下载',
        body: 'Service Worker 经同源网关从 R2 分片拉取运行时，使用前校验完整字节与 SHA-256，失败自动回退其他源，之后走浏览器持久缓存。',
      },
      {
        title: 'Init + Std + Batteries + Mathlib 4 按需分包',
        body: '默认只下载 Init；wasm32 按需挂载 Std 与 Batteries，wasm64（64 位）支持全量 Mathlib 4（10,035 模块，含 import Mathlib.Tactic）按 import 闭包分片按需加载并配内存护栏。',
      },
    ],
    limitsTitle: '当前边界',
    limitsBody:
      '默认（wasm32）内置 Init，Std 与 Batteries 按需加载；wasm64（64 位）支持全量 Mathlib 4（10,035 模块，含 import Mathlib.Tactic）按 import 闭包分片按需加载（不含本地 Lake 多文件工程；裸全量 import Mathlib 受内存护栏拦截）。需要 cross-origin isolation，Chromium 系浏览器体验最佳。',
    courseTitle: '第一课：会做数学题的编译器',
    courseBody:
      '把 Lean 当成一个能读懂数学句子的类型检查器：先跑通 #eval 和 #check，再写第一个零漏洞证明。',
    courseCta: '开始学习',
    pathsTitle: '三条学习路径',
    pathMeta: (count) => `${count} 节课`,
    pathLessonsToggle: (count) => `查看全部 ${count} 节目录`,
    faqTitle: '常见问题',
    faq: [
      {
        q: 'Lean Init IDE 和普通云端 Lean 在线编译器有什么区别？',
        a: '本站将真实的 Lean 4.36.0 编译器与语言服务器编译为 WebAssembly，直接在你的浏览器 Web Worker 中本地运行，无需排队等待远程服务器、无需登录，且代码不会上传。',
      },
      {
        q: '支持哪个 Lean 4 版本以及哪些标准库和数学库？',
        a: '默认运行 Lean 4.36.0 并内置 Init。默认 wasm32 模式可按需挂载 Std 与 Batteries，wasm64（64 位）模式支持按 import 闭包分片加载全量 Mathlib 4（10,035 个模块，含 import Mathlib.Tactic）。',
      },
      {
        q: '首次加载后可以离线或快速复访吗？',
        a: '可以。首次启动会按 4 MB 分片下载约 102 MB 运行时并校验 SHA-256，随后写入浏览器持久缓存，再次打开无需重复下载。',
      },
      {
        q: '站内提供哪些中文学习内容？对浏览器有什么要求？',
        a: '包含 27 节中英双语互动课程、16 个互动证明游戏世界（含 1:1 复刻自然数游戏 9 世界 79 关、4 个集合论世界与 3 个自然演绎世界）、11 道拓展挑战、策略与符号速查表以及自由编辑器。需要支持跨源隔离与 SharedArrayBuffer 的现代浏览器（Chromium 系体验最佳）。',
      },
    ],
    gameTitle: '自然数游戏（NNG4 1:1 复刻版）',
    gameBody:
      '1:1 复刻 Kevin Buzzard 的经典 Natural Number Game：九大世界 79 关全部跑在本地 Lean 4.36.0 Init 上，从 2 + 2 = 4 一路解锁到费马大定理的 NNG 版本！',
    gameCta: '进入自然数游戏',
    challengesTitle: '拓展挑战 · 实验原型与经典题',
    challengesBody:
      '这里完整保留早期自制「证明爬塔」原型与 11 道经典趣味挑战，处于持续重构迭代中。',
    challengesCta: '进入拓展挑战',
    demo: {
      title: '先看 5 秒：证明就是让目标一行行消失',
      body: '不用下载 102 MB 运行时。下面是一个真实目标，点「下一步」看 Lean 每走一步把 ⊢ 变成什么。',
      steps: [
        {
          goal: '⊢ 2 + 2 = 4',
          note: '裁判给出待证目标：证明 2 + 2 等于 4。',
        },
        {
          goal: '⊢ 4 = 4',
          note: 'Lean 先算值：2 + 2 化简成 4，目标变成「4 等于 4」。',
        },
        {
          goal: '没有剩余目标',
          note: '两边一模一样，rfl 直接盖章；这一行证明就完成了。',
        },
      ],
      stepLabel: (current, total) => `第 ${current} / ${total} 步`,
      next: '下一步',
      reset: '重来',
      wrong: {
        toggle: '试一步错的',
        title: '直觉对，但内核不认这一步',
        code: 'theorem zero_add_wrong (n : Nat) : 0 + n = n := by\n  rfl',
        error: "tactic 'rfl' failed, equality lhs '0 + n' is not definitionally equal to rhs 'n'",
        note: '「零加任何数等于原数」本身没错，但 `0 + n` 不会按定义化成 `n`（`Nat.add` 按第二个参数递归），`rfl` 只认定义相等。改成 `n + 0 = n` 就能过，或者用 `Nat.zero_add n`。',
        cta: '到编辑器亲手改对',
      },
    },
  },
  playground: {
    title: 'Lean 4 在线编辑器',
    hint: '纯浏览器 WebAssembly 本地运行与真实 LSP，零后端免排队（首次按所选架构按需下载运行时并缓存）。',
    editorLoading: '正在加载编辑器…',
    editorLoadingHint: '正在准备代码高亮与交互环境',
    editorLoadFailed: '编辑器主包加载失败，请检查网络后重试。',
    editorAriaLabel: 'Lean 4 代码编辑器。按 Ctrl+M 切换 Tab 键焦点导航。',
    seoDescription:
      '打开 Lean 4 在线 Playground：浏览器内 WebAssembly LSP，内置 Init，按需加载 Std 与 Mathlib 4，零后端。',
    facts: (lessonCount) =>
      `Lean 4.36.0 · WebAssembly 与 Web Worker · 内置 Init，Std / Batteries 与 wasm64 全量 Mathlib 4（10,035 模块）按需加载 · 零后端 · ${lessonCount} 节双语课程 · 开源仓库`,
    factsRepo: 'GitHub 仓库',
    defaultCode: `open Classical

noncomputable section

-- “这很显然。”
example (n : Nat) : n + 0 = n := rfl

-- “留作习题。”
theorem exercise_for_reader (a b : Nat) : a + b = b + a := by
  sorry

-- “由选择公理，挑一个就行。”
example (α : Type) (h : Nonempty α) : α := Classical.choice h

#check Classical.choice

end
`,
    start: '启动 Lean',
    stop: '关闭 Lean',
    goalTitle: 'Goal',
    goalPlaceholder: '移动光标到证明内部查看 Goal',
    goalEmpty: '当前光标没有 Goal',
    goalUnsupported: '该 Lean LSP 不支持 Goal',
    goalHint: '将光标移入 by 块内查看当前证明目标',
    goalSorryHint:
      '当前用 sorry 占位，Lean 会暂时把目标当成已完成。把光标移到 by 内，或删掉 sorry，就能看到待证目标。',
    goalHypAdded: '新增假设',
    goalHypChanged: '假设已变更',
    goalModeToggleLabel: 'Goal 显示模式',
    goalModePlain: '直觉',
    goalModeLean: '符号',
    goalObjectsLabel: '对象',
    goalAssumptionsLabel: '已知条件',
    goalTargetLabel: '当前目标',
    examplesTitle: '示例',
    templatesTitle: '一键示例模板',
    diagnosticsTitle: '诊断',
    diagnosticsPlaceholder: '启动 Lean 后显示诊断',
    runPassed: '运行通过',
    runPassedDetail: (warnings, ms) =>
      warnings > 0 ? `${warnings} 个警告 · ${ms}ms` : `没有错误 · ${ms}ms`,
    severityError: '错误',
    severityWarning: '警告',
    severityInfo: '信息',
    abbreviationDetail: 'Unicode 缩写',
    backToLesson: '回到本课',
    lessonNoticeTitle: '当前课时练习',
    lessonNoticeHint: '查看提示',
    lessonNoticeHintStep: (index, total) => `查看第 ${index}/${total} 层提示`,
    challengeNoticeTitle: '已从趣味挑战进入',
    challengeNoticeBody: '题面就在下方；如果本机已有编辑器草稿，我们不会自动覆盖。',
    challengeNoticeLoad: '载入本题骨架',
    challengeNoticeKeep: '保留我的草稿',
    challengeNoticeKept: '已保留你的草稿，随时可以点「载入本题骨架」。',
    challengeLoaded: '已载入本题骨架代码。',
    resetCode: '重置代码',
    resetConfirmAction: '确认重置？',
    exportCode: '导出 .lean',
    importCode: '导入 .lean',
    shareCode: '分享链接',
    shareCodeCopied: '已复制分享链接',
    shareCodeFailed: '生成或复制分享链接失败',
    shareCodeTooLong: '代码超过 32 KB，请改用「导出 .lean」',
    logShareCopied: '已复制当前代码的分享链接。',
    symbolsTitle: '符号',
    symbolsHint: '点击插入常用 Lean 数学符号（悬停查看 \\缩写）',
    logCodeImported: (name) => `已导入 ${name}。`,
    logImportFailed: (reason) => `导入失败：${reason}`,
    lessonPassed: '本关已通过',
    librariesTitle: '库',
    librariesHint: '勾选的库会在启动 Lean 时自动加载；按钮只加载或释放对应库。',
    librariesScope: '查看 Mathlib 4 按需支持与内存预算',
    libraryBuiltin: '内置',
    libraryDefault: '启动时自动加载',
    libraryLoad: '加载',
    libraryLoading: (ratio) => `下载 ${ratio}`,
    libraryLoaded: '已加载',
    libraryRelease: '释放',
    libraryReleaseAll: '释放全部',
    mountedLibrariesTitle: '已加载扩展库',
    mountedLibrariesEmpty: '仅内置 Init',
    libraryAutoHint: '根据代码顶部的 import 语句自动按需加载依赖。',
    libraryWithDeps: (label, deps) => `${label}（含依赖 ${deps}）`,
    autoFetchingLibs: (labels) => `按需加载 ${labels}`,
    mathlibSwitchBanner: '检测到 Mathlib 导入，当前为 wasm32 模式。',
    mathlibSwitchAction: '切换到 wasm64 并加载 Mathlib',
    switchingRuntime: '切换中…',
    libraryRequiredBy: (dependents) =>
      `${dependents} 依赖该库；请先释放 ${dependents}，或点击下方「释放全部」`,
    libraryRestarting: '正在重启 Lean…',
    libraryError: (message) => `扩展库加载失败：${message}`,
    expand: '展开',
    panelsTitle: '面板显示',
    showPanels: '显示面板',
    resizeHint: '拖动调整编辑器高度',
    splitHint: '拖动调整左右栏宽度',
    selectAll: '全选',
    copySelection: '复制',
    paste: '粘贴',
    copied: '已复制',
    pasted: '已粘贴',
    clipboardFailed: '无法访问剪贴板，请长按编辑区使用系统菜单',
    logCompletion: (line, column, count) => `补全 @${line}:${column} -> ${count} 项`,
    logHover: (line, column, found) => `悬停 ${line}:${column} -> ${found ? '有结果' : 'null'}`,
    logRequestFailed: (method, message) => `${method} 失败：${message}`,
    logGoalFailed: (message) => `$/lean/plainGoal 失败：${message}`,
    logTitle: '日志',
    logCopy: '复制日志',
    logCopied: '已复制',
    logClear: '清空',
    footer:
      '浏览器内真实 Lean LSP · Init 内置，Std / Batteries 与 wasm64 全量 Mathlib 4 按需加载 · Chromium 优先',
    openFull: '打开完整编辑器',
    statusIdle: '未启动',
    statusLowMemory: '低内存设备 · 手动启动',
    lowMemoryHint:
      '检测到可用内存偏小：启动 Lean 需要约 400MB 空闲内存，已关闭自动下载。确认设备有余量后手动点「启动 Lean」。',
    statusLoading: '正在下载/加载 Lean 内核…',
    statusLibraryLoading: (labels) => `正在下载扩展库 ${labels}…`,
    statusLibraryProgress: (label, percent, current, total) =>
      total > 1 ? `下载 ${label} (${current}/${total}) · ${percent}` : `下载 ${label} · ${percent}`,
    statusStarting: '启动 LSP…',
    statusChunks: (loaded, total) => `${loaded} / ${total} MB`,
    statusMathlibChunks: (current, total, percent, source) => {
      const parts = [percent, source].filter(Boolean);
      return parts.length > 0
        ? `下载 Mathlib (${current}/${total}) · ${parts.join(' · ')}`
        : `下载 Mathlib (${current}/${total})…`;
    },
    assetSourceMirror: '魔搭',
    assetSourceCdn: 'R2',
    statusChunkFallback: (name, message) => `分片回退 ${name}：${message}`,
    statusError: (message) => `错误：${message}`,
    statusFailure: (message) => `失败：${message}`,
    statusCrash: 'Lean 进程崩溃了',
    statusCrashStackOverflow: 'Lean 调用栈溢出',
    statusCrashPthreadPool: '工作线程池已耗尽',
    statusRecovering: 'Lean 进程崩溃，正在自动重启…',
    crashAutoTitle: 'Lean 进程崩溃，正在自动重启…',
    crashLoopTitle: 'Lean 进程连续崩溃',
    crashAutoDetail: (message) =>
      `代码已保留。如果再次崩溃，请修改代码后手动重启。错误：${message}`,
    crashLoopDetail: (message) =>
      `可能是当前代码触发了 Lean 内部递归或栈溢出。代码已保留，请修改后手动重启。错误：${message}`,
    crashStackOverflowTitle: 'Lean 触发了调用栈上限',
    crashStackOverflowDetail: (message) =>
      `过深的 simp 或策略递归触发了浏览器 Worker 的调用栈上限。代码已保留——建议调低 maxRecDepth（如 set_option maxRecDepth 256）或拆分过长的 simp 化简链，然后重启 Lean。错误：${message}`,
    crashPthreadPoolTitle: '工作线程池已耗尽',
    crashPthreadPoolDetail: (message) =>
      `频繁重启或并发检查耗尽了浏览器工作线程池。代码已保留——请稍候片刻，点击「重启 Lean」以重建干净的线程池。错误：${message}`,
    crashRestartFailed: '自动重启失败，请检查网络或缓存后手动重试。',
    crashDiagnostics: 'Lean 进程已崩溃，暂未收到诊断',
    restartLean: '重启 Lean',
    crashReleaseLibraries: '释放扩展库并重启',
    copyError: '复制错误',
    copyErrorDone: '已复制',
    clearCacheAction: '清理缓存',
    clearCacheActionDone: '已清理',
    clearCacheActionFailed: '清理失败',
    exportDiagnostics: '导出诊断',
    exportDiagnosticsDone: '已导出',
    memoryLimitTitle: '内存护栏已触发保护性停止',
    memoryLimitDetail: (mb, limitMb) =>
      `当前堆内存达到 ${mb} / ${limitMb} MB，已主动停止引擎以防标签页崩溃。建议减少宽泛 import，或点击「释放扩展库并重启」。`,
    memoryLimitDetailWithImport: (mb, limitMb, culprit) =>
      `当前堆内存达到 ${mb} / ${limitMb} MB，已主动停止引擎以防标签页崩溃。本次可能由重型导入（${culprit}）引起，建议缩小该 import 范围，或点击「释放扩展库并重启」。`,
    mathlibBudgetTitle: 'Mathlib 按需加载已被内存预算拦截',
    mathlibUmbrellaBlocked: (imports) =>
      `已拦截全量伞形导入（${imports}）：一次导入全量 Mathlib 容易导致浏览器 OOM，请改为按具体模块导入（例如 import Mathlib.Tactic.Ring 或 import Mathlib.Data.Set.Defs）。`,
    mathlibClosureTooLarge: (modules, maxModules, mb, limitMb, culprit) =>
      `当前 Mathlib 依赖闭包包含 ${modules} 个模块（约 ${mb} MB），超出当前设备安全预算（上限 ${maxModules} 个模块 / ${limitMb} MB）${culprit ? `，主要来自 ${culprit}` : ''}，请改用更细粒度的子模块（如 Mathlib.Tactic.Ring 或 Mathlib.Tactic.Linarith）。`,
    mathlibStorageLow: (needMb, freeMb) =>
      `浏览器可用存储不足：按需下载本次 Mathlib 分片约需 ${needMb} MB，当前剩余约 ${freeMb} MB。请先清理缓存或改用更精准的子模块（如 Mathlib.Tactic.Ring 或 Mathlib.Tactic.NormNum）。`,
    mathlibOnDemandEntry: 'Mathlib（wasm64 · 按需）',
    mathlibOnDemandSwitchHint:
      '点击后将自动切换至 wasm64（64 位）运行时并启用 Mathlib（不预下载全量包）',
    mathlibQuickFix: '启用 Mathlib（wasm64 · 按需）',
    mathlibQuickFixUnsupported: '当前浏览器不支持 Memory64，无法启用 wasm64 Mathlib 扩展',
    logMathlibOnDemandResolve: (modules, chunks) =>
      `Mathlib 按需解析：命中 ${modules} 个模块，准备加载 ${chunks} 个分片…`,
    logMathlibImportReload: (imports) =>
      `检测到新增 Mathlib 导入（${imports}），正在按需拉取分片并重启引擎…`,
    logMathlibMemfsClean: (removed) =>
      `检测到移除或切换 Mathlib 导入（${removed}），正在重建 Worker 清理旧 MEMFS 挂载（OPFS 缓存保留）…`,
    statusMemoryWarning: (mb, limitMb) => `内存预警 ${mb}/${limitMb} MB`,
    loadFailureTitle: '运行时资产下载失败',
    startFailureTitle: 'Lean 启动失败',
    loadFailureDetail:
      'Lean 运行时没有下载完整。可以点击重试；如果开着 VPN 或网络代理，请先关闭后再试。',
    offlineTitle: '当前处于离线状态',
    offlineDetail: '网络已断开，页面脚本尚未加载完成。请检查网络连接后刷新页面。',
    bootFailureTitle: '页面启动失败',
    bootFailureDetail: '页面资源加载失败，请检查网络或刷新页面后重试。',
    staleChunkTitle: '站点刚发布了新版本',
    staleChunkDetail: '站点刚发布了新版本，当前页面引用的旧脚本分片已过期，请刷新页面后重试。',
    reloadPage: '刷新页面',
    compatibilityTitle: '当前浏览器无法启动 Lean',
    compatibilityDetail:
      '编辑器需要跨源隔离（COOP/COEP）和 SharedArrayBuffer。请使用桌面版 Chrome 或 Edge，或改用系统浏览器打开；应用内浏览器和部分安卓 WebView 暂不支持。',
    compatibilityError:
      'Lean LSP 需要 cross-origin isolation 与 SharedArrayBuffer；当前浏览器未启用。',
    retryLoad: '重试',
    assetFallbackLabel: (name, message) => `最近回退：${name}：${message}`,
    statusLspReady: 'LSP 就绪',
    statusWaitingDiagnostics: '等待诊断…',
    statusChecking: '正在检查文件…',
    statusRunUnconfirmed: '检查尚未确认完成',
    statusReady: (_count, ms) => `运行通过 · ${ms}ms`,
    statusNoDiagnostics: (ms) => `无诊断 · ${ms}ms`,
    diagnosticsUnconfirmed: 'Lean 仍在深度处理中或响应较慢，可继续等待，或点击「关闭 Lean」中断',
    logSwReady: 'Service Worker 就绪，Lean 运行时将按当前源策略分片下发',
    logSwFailed: (message) => `Service Worker 注册失败，回退 Pages：${message}`,
    swVersionMismatchFallback: '运行时资源版本不匹配，请刷新页面完成升级。',
    assetFallbackUnknown: '未知错误',
    logCacheCleared: '已清空 Lean 资产缓存（fresh=1）',
    logDraftRestored: '已恢复上次未提交的本地草稿',
    logRuntimeVersion: (summary) => `运行时版本：${summary}`,
    logRuntimeReady: '运行时资源就绪',
    logRuntimeError: (message) => `运行时错误：${message}`,
    logRuntimeCrash: (message) => `Lean 进程崩溃：${message}`,
    logAutoRestart: '正在自动重启 Lean…',
    logRecovered: 'Lean 已重新启动，编辑器内容已保留',
    logRunBarrierFallback: '无法确认文件处理完成，暂不显示运行通过',
    logProgressHeartbeat: (lineRange, elapsedSec, memoryText) => {
      const parts: string[] = [];
      if (lineRange) {
        parts.push(
          lineRange.startLine === lineRange.endLine
            ? `第 ${lineRange.startLine} 行`
            : `第 ${lineRange.startLine}–${lineRange.endLine} 行`,
        );
      }
      parts.push(`已耗时 ${elapsedSec}s`);
      if (memoryText) parts.push(`内存 ${memoryText}`);
      return `正在计算（${parts.join(' · ')}）`;
    },
    logInitialize: (seconds) => `initialize 完成，总耗时 ${seconds}s`,
    logStartFailed: (message) => `启动失败：${message}`,
    logStopped: '已关闭 Lean 引擎，worker 与内存已释放',
    logLowMemory: '低内存设备：已关闭自动启动，持久缓存上限下调到 128MB',
    statusMemoryLimit: '内存接近上限 · 已保护性停止',
    logMemoryWarning: (mb, limitMb) =>
      `内存进入预警水位（${mb} / ${limitMb} MB），后续将在空闲时自动回收`,
    logMemorySoftRecycle: (mb) => `内存达到 ${mb} MB（软阈值），已在空闲时重建引擎释放堆`,
    logMemoryImportRecycle: (mb) =>
      `检测到 import 变更且当前堆水位达 ${mb} MB，已顺手重建引擎释放内存`,
    logMemoryBackgroundRelease: (mb) => `页面切入后台（峰值 ${mb} MB），已释放 Lean 引擎内存`,
    logMemoryHardLimit: (mb, limitMb) =>
      `内存达到硬上限（${mb} / ${limitMb} MB），已保护性停止引擎以防标签页崩溃`,
    runtimeTitle: '运行时',
    advancedTitle: '高级设置',
    runtimeWasm32: 'wasm32（稳定默认）',
    runtimeWasm64: 'wasm64（64 位）',
    runtimeExperimentalWarning:
      '运行时说明：默认使用轻量的 wasm32（非 iOS 设备最高 4 GiB）。wasm64（64 位）在非 iOS 设备支持最高 16 GiB 线性内存，并可按需加载全量 Mathlib 4（10,035 模块，含 import Mathlib.Tactic）。iOS/iPadOS 采用保守的 Jetsam 安全内存档位。',
    runtimeWasm64NoLibraries: '本课依赖的扩展库还没有 wasm64 版本；需要它时请切回 wasm32。',
    logRuntimeAutoStable: '本课需要扩展库，已自动切回稳定版 wasm32 运行时',
    libraryQuickFix: (library) => `一键启用 ${library} 并切回稳定运行时`,
    libraryQuickFixDone: (library) => `正在准备 ${library}，完成后自动重启…`,
    runtimeWasm64Unsupported: '当前浏览器不支持 Memory64，将继续使用 wasm32 运行时',
    runtimeWasm64AssetNote:
      'wasm64（64 位 Memory64）使用独立 64 位 Lean 4.36.0 运行包，非 iOS 设备支持最高 16 GiB 线性内存（iOS/iPadOS 采用保守 Jetsam 安全档位），根据顶层 import 语句自动按需加载 Std / Lean 核心与全量 Mathlib 4（10,035 模块，含 import Mathlib.Tactic）。',
    runtimeWasm64NotPublished: '当前未配置已发布的 wasm64 运行包，本次将继续使用稳定版 wasm32',
    logWasm64Loading: '正在加载 wasm64 运行包（64 位 Lean 4.36.0 + Init）…',
    logWasm64Stage: (stage) => {
      if (stage === 'cache-hit') return 'wasm64 命中缓存：复用已缓存内核';
      if (stage === 'compile-cached') return '正在加载已缓存的 Lean Wasm64 内核…';
      if (stage === 'compile') return '正在编译 Lean Wasm 内核…';
      return `wasm64 资产：${stage}`;
    },
    statusWasm64Downloading: '正在下载 wasm64 核心运行包…',
    statusWasm64DownloadingProgress: (ratio, source) =>
      source ? `wasm64 核心 · ${ratio} · ${source}` : `wasm64 核心 · ${ratio}`,
    statusWasm64Cached: '命中缓存 · 快速启动 wasm64…',
    statusWasm64Compiling: '正在编译 wasm64 内核…',
    statusWasm64CompilingCached: '正在加载已缓存的 wasm64 内核…',
    logRuntimeArchSelected: (arch) => `已切换运行时偏好：${arch}`,
  },
  reference: {
    eyebrow: 'Lean 4 · 速查',
    title: '策略与符号速查',
    lead: '写证明时最常用的策略、符号和报错，集中在一页。忘了就回来扫一眼，不用翻完整课程。',
    searchPlaceholder: '筛选策略、符号、报错或 Mathlib 模块…',
    searchClear: '清空',
    searchNoMatch: '没有匹配的条目，换个关键词试试。',
    copyLabel: '复制',
    copiedLabel: '已复制',
    tacticsTitle: '常用策略',
    tacticsLead: '按「我想做什么」查，而不是背名字。',
    tactics: [
      {
        name: 'intro h',
        body: '目标形如 P → Q 或 ∀ x, ... 时，把前提或变量引入成假设。',
        example: '⊢ P → Q  →  intro h  →  h : P ⊢ Q',
      },
      {
        name: 'exact h',
        body: '手里有一个和目标类型完全一致的证明，直接交出去。',
        example: 'h : P  →  exact h 关闭 ⊢ P',
      },
      {
        name: 'apply h',
        body: '把目标换成引理 h 的前提，适合「用一条引理」而不是直接交证明。',
        example: 'hf : Injective f，⊢ a = b  →  apply hf  →  ⊢ f a = f b',
      },
      {
        name: 'rcases h with ⟨x, hx⟩',
        body: '拆开存在量词、合取或析取；h 是证明时用它。',
        example: 'h : ∃ k, n = 2 * k  →  rcases h with ⟨k, hk⟩',
      },
      {
        name: 'induction n with',
        body: '对自然数或列表做结构归纳；归纳变量要跟着递归定义走。',
        example: 'induction n with | zero => ... | succ k ih => ...',
      },
      {
        name: 'rw [h]',
        body: '按等式改写目标；方向不对时用 ←。',
        example: 'h : a = b  →  rw [h] 把目标里的 a 换成 b',
      },
      {
        name: 'simp [defs]',
        body: '用定义和 simp 引理化简目标；simp only 可以限制范围。',
        example: 'simp [sum, ih]',
      },
      {
        name: 'grind',
        body: '自动收尾线性算术、等式与命题推理。',
        example: 'rw [hx, hy] 之后  →  grind',
      },
      {
        name: 'by_cases h : P',
        body: '把目标分成 P 与 ¬P 两种情况。',
        example: 'by_cases h : n = 0  →  两个分支各证一次',
      },
      {
        name: 'constructor',
        body: '拆开 ∧、↔ 或 structure 目标，逐个子目标证明。',
        example: '⊢ P ∧ Q  →  constructor',
      },
      {
        name: 'decide',
        body: '具体数值命题（位掩码、小范围枚举）交给编译器穷举，不用手写证明。',
        example: '⊢ (0xF0 : BitVec 8) &&& 0x0F = 0  →  decide',
      },
      {
        name: 'ext i',
        body: '证明两个固定宽度位向量（或函数）相等时，逐位或逐点展开。',
        example: '⊢ x ||| 0#8 = x  →  ext i  →  simp',
      },
      {
        name: 'simp [HashMap.getD_insert]',
        body: '用数据结构的读写引理展开目标；工程课里常配合 h.symm 排除同 key 情况。',
        example: 'simp [transfer, balance, HashMap.getD_insert, h.symm]',
      },
    ],
    symbolsTitle: '常用符号',
    symbolsLead: '输入反斜杠缩写后按空格或 Tab 展开；课程编辑器里也会弹出候选。',
    symbols: [
      { symbol: '→', abbreviation: '\\to', meaning: '蕴含 / 函数类型' },
      { symbol: '←', abbreviation: '\\leftarrow', meaning: '反向 / 赋值（gets）' },
      { symbol: '↔', abbreviation: '\\iff', meaning: '当且仅当' },
      { symbol: '∀', abbreviation: '\\forall', meaning: '全称量词' },
      { symbol: '∃', abbreviation: '\\exists', meaning: '存在量词' },
      { symbol: '∧', abbreviation: '\\and', meaning: '并且' },
      { symbol: '∨', abbreviation: '\\or', meaning: '或者' },
      { symbol: '¬', abbreviation: '\\not', meaning: '否定' },
      { symbol: '∣', abbreviation: '\\mid', meaning: '整除' },
      { symbol: '∈', abbreviation: '\\in', meaning: '属于' },
      { symbol: '⊆', abbreviation: '\\subseteq', meaning: '子集' },
      { symbol: '⟨ ⟩', abbreviation: '\\langle \\rangle', meaning: '构造 / 匿名构造子' },
    ],
    errorsTitle: '常见报错',
    errorsLead: '先看报错指向哪一行，再把光标移到证明里看 Goal。',
    errors: [
      {
        error: 'type mismatch',
        cause: '证明或值的类型和期望不一致。',
        fix: '看报错里的 expected / got，用 #check 确认名字的类型。',
      },
      {
        error: 'unknown identifier',
        cause: '名字拼错、命名空间不对，或没有导入。',
        fix: '用 #check 搜名字；注意 Nat.、List. 这类前缀。',
      },
      {
        error: 'unsolved goals',
        cause: '还有目标没关闭，常见于少写分支或最后一步。',
        fix: '把光标放进证明看 Goal，补 exact、rfl 或 grind。',
      },
      {
        error: "declaration uses 'sorry'",
        cause: '还有 sorry 占位，证明没有真正完成。',
        fix: '逐个关闭 Goal；课程练习要求 sorry 清零。',
      },
      {
        error: 'function expected',
        cause: '把非函数当成函数应用，通常是括号或参数顺序错了。',
        fix: '用 #check 看类型，检查参数顺序与括号。',
      },
    ],
    mathlib: {
      title: 'Mathlib 4 全量按需支持范围（wasm64 64 位运行时）',
      lead: 'wasm64（64 位）运行时已接入全量 Mathlib 4（mathlib-full，10,035 模块、130 分片）：默认关闭且零预下载，启用后仅按代码顶部 import 的传递依赖闭包（含 import Mathlib.Tactic）按需拉取并缓存到 OPFS，同时配设备档位预算与内存护栏保护。非 iOS 设备支持最高 16 GiB 线性内存（wasm32 为 4 GiB）；iOS/iPadOS 采用保守 Jetsam 安全档位。默认 wasm32 运行时不含 Mathlib 扩展。',
      columns: { scope: '范围', included: '已覆盖（按需 import）', missing: '浏览器限制 / 说明' },
      rows: [
        {
          scope: '数学主体库（10,035 模块）',
          included: [
            'Mathlib.Data.*',
            'Mathlib.Algebra.*',
            'Mathlib.Analysis.*',
            'Mathlib.Topology.*',
            'Mathlib.NumberTheory.*',
            'Mathlib.Order.*',
          ],
          missing: ['裸全量 import Mathlib 受内存/存储护栏拦截'],
        },
        {
          scope: '自动化与常用策略',
          included: [
            'import Mathlib.Tactic',
            'ring / ring_nf',
            'linarith / nlinarith',
            'norm_num',
            'positivity',
            'field_simp',
            'aesop',
            'simp_rw / gcongr / congr!',
          ],
          missing: ['polyrith（依赖外部云端 Sage 服务）'],
        },
        {
          scope: '伴生生态库',
          included: [
            'Batteries.*',
            'Aesop.*',
            'Qq.*',
            'Plausible.*',
            'ProofWidgets.*',
            'ImportGraph.*',
          ],
          missing: ['wasm64 无独立 Batteries 按钮（随 Mathlib 按需解析）'],
        },
        {
          scope: '典型闭包开销（按需分片）',
          included: [
            'Set.Defs + SimpRw：131 模块 / 168.5 MiB',
            'Aesop：167 模块 / 47.4 MiB',
            'Ring：761 模块 / 405.6 MiB',
            'Real.Basic：814 模块 / 417.8 MiB',
          ],
          missing: ['首次还需一次性缓存 Std（约 335 MiB）；分片持久化在 OPFS'],
        },
        {
          scope: '装载与内存预算',
          included: [
            'wasm64 + Std + mathlib-full（按需）',
            '非 iOS：wasm32 最高 4 GiB / wasm64 最高 16 GiB',
            'iOS/iPadOS：保守 Jetsam 安全档位',
          ],
          missing: ['wasm32 默认不含 Mathlib', '本地 Lake 多文件项目'],
        },
      ],
      tactics: {
        title: 'wasm64 运行时常用 Mathlib 4 策略入口',
        lead: '下列策略均已随全量 Mathlib 4（mathlib-full）提供，在 wasm64（64 位）下按对应模块 import（或直接 import Mathlib.Tactic）即可按需加载（首次下载后持久化于 OPFS）。',
        availableTitle: '可用（wasm64 启用 Mathlib 后按模块或 Mathlib.Tactic 导入）',
        unavailableTitle: '浏览器拦截 / 不可用',
        available: [
          { name: '全部 Mathlib 策略', module: 'Mathlib.Tactic' },
          { name: 'ring / ring_nf', module: 'Mathlib.Tactic.Ring' },
          { name: 'linarith / nlinarith', module: 'Mathlib.Tactic.Linarith' },
          { name: 'norm_num', module: 'Mathlib.Tactic.NormNum' },
          { name: 'positivity', module: 'Mathlib.Tactic.Positivity' },
          { name: 'field_simp', module: 'Mathlib.Tactic.FieldSimp' },
          { name: 'aesop', module: 'Aesop' },
          { name: 'simp_rw', module: 'Mathlib.Tactic.SimpRw' },
          { name: 'gcongr', module: 'Mathlib.Tactic.GCongr' },
          { name: 'congr!', module: 'Mathlib.Tactic.CongrExclamation' },
          { name: 'convert / convert!', module: 'Mathlib.Tactic.Convert' },
          { name: 'split_ifs', module: 'Mathlib.Tactic.SplitIfs' },
          { name: '@[simps]', module: 'Mathlib.Tactic.Simps' },
          { name: 'Nat.Prime', module: 'Mathlib.Data.Nat.Prime.Basic' },
          { name: 'ℝ（实数）', module: 'Mathlib.Data.Real.Basic' },
        ],
        unavailable: [
          'import Mathlib（裸全量伞形拦截）',
          'polyrith（需外部 Sage 服务）',
          'wasm32 运行时（无 Mathlib 包）',
        ],
        coreNote:
          'omega、grind、simp、decide、rw 来自 Lean 核心 Init，在默认 wasm32 下即可直接使用，不需要加载 Mathlib。',
      },
      note: '全量 Mathlib 4（10,035 模块，含 import Mathlib.Tactic）在 wasm64（64 位）下按 import 闭包分片按需加载；裸全量 import Mathlib 仍受内存/存储护栏拦截。',
      docLabel: '查看 Mathlib 4 闭包开销表与复核命令',
    },
    ctaTitle: '继续动手',
    ctaBody: '速查只能救急，肌肉记忆还是靠写。',
    ctaPlayground: '打开编辑器',
    ctaLesson: '回到第一课',
  },
  privacy: {
    eyebrow: '透明度',
    title: '隐私说明',
    updated: '最后更新：2026-11-19',
    intro:
      '这是一个纯前端教学项目：Lean 运行时在浏览器里执行，你写的代码不会上传。为了定位启动失败和性能问题，我们会收集少量匿名运行指标。',
    sections: [
      {
        heading: '收集什么',
        paragraphs: [
          '页面类型（首页 / 课程 / 编辑器）、界面语言与时间戳。',
          '启动链路：Service Worker 是否注册成功、资产下载的来源与字节数、下载耗时、运行时架构（wasm32 / wasm64）、语言服务器就绪耗时、首帧诊断耗时。',
          '错误摘要：错误名称、截断到 120 字符的说明与调用栈行数；不包含编辑器里的代码。',
          '设备分档：是否属于低内存设备（由 navigator.deviceMemory 推导），不记录具体型号或设备标识。',
        ],
      },
      {
        heading: '不收集什么',
        paragraphs: [
          '站点代码不设置 cookie、不写入用户标识、不做设备指纹，也不接入广告或社交插件。',
          '编辑器内容与练习代码不会上传到服务器。',
        ],
      },
      {
        heading: '第三方统计',
        paragraphs: [
          '站点启用了 Cloudflare Web Analytics：由 Cloudflare 以无 cookie、无指纹的方式收集聚合的页面浏览与 Core Web Vitals，请求直接发往 Cloudflare，不经过本站的 /api/telemetry 接收端。',
          '这部分数据由 Cloudflare 按其隐私政策处理；本站只能看到聚合报表，无法关联到个人。',
        ],
      },
      {
        heading: '怎么使用',
        paragraphs: [
          '指标只用于回答「启动卡在哪一步、哪个源慢、低端设备是否失败」，按 50% 采样发送，错误事件优先。',
          '接收端只做校验并写短期服务日志（Cloudflare Workers Logs，默认数天后过期），不落数据库、不出售或共享。',
          'Cloudflare 作为托管方会在短期日志中处理请求元数据（含 IP），用于安全与排障，保留期由平台决定；本站不主动关联这些记录。',
        ],
      },
      {
        heading: '本地存储',
        paragraphs: [
          '主题、语言、自动启动偏好、课程阅读进度与练习草稿保存在 localStorage；草稿只留在本机，不会上传。',
          'Lean 运行时和诊断用的来源选择保存在 CacheStorage / IndexedDB，用于避免重复下载约 102 MB。',
          '这些数据都可以在浏览器设置里随时清除，清除后站点仍可正常使用。',
        ],
      },
      {
        heading: '如何退出',
        paragraphs: [
          '浏览器开启「请勿跟踪（Do Not Track）」后，本站不再发送任何运行指标。',
          '也可以用内容拦截器屏蔽 /api/telemetry；不影响任何功能。',
        ],
      },
      {
        heading: '联系',
        paragraphs: ['与隐私相关的问题或数据删除请求，请通过仓库的 GitHub Issues 联系。'],
      },
    ],
    note: '本页是项目说明，不构成法律意见。',
    backHome: '回到首页',
  },
  footer: {
    license: 'Apache-2.0 OR MulanPSL-2.0',
    note: '浏览器内真实 Lean LSP · Init + Std + Batteries + Mathlib 4（按需）',
    repo: '源码',
    privacy: '隐私',
  },
  notFound: {
    title: '页面不存在',
    body: '链接可能已经失效，回到首页重新开始吧。',
    cta: '回到首页',
  },
};

export const progressiveHintsLabelZh = (count: number): string => `查看渐进提示 (${count})`;
