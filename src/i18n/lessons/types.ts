/** 课程路径、课程正文块与课程页 UI 词典类型。 */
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

/** 课程页 UI 词典（不含长课程正文）。 */
export type LessonMessages = {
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
