import type { LessonMessages } from '../types';

export const lessonEn: LessonMessages = {
  eyebrow: 'Lean 4 basics',
  tocTitle: 'Contents',
  tracks: {
    intro: {
      title: 'Getting started',
      lead: 'From #eval to induction: get comfortable with Lean syntax and the common proof patterns.',
    },
    math: {
      title: 'Math & verification',
      lead: 'From divisibility and parity to sets and algorithm correctness, written as machine-checked code.',
    },
    eng: {
      title: 'Engineering',
      lead: 'For backend, systems and security engineers: use Std and Batteries to verify real data structures, bounds and state invariants.',
    },
  },
  prev: 'Previous',
  next: 'Next',
  runInEditor: 'Run',
  goalLabel: 'Goal changes',
  hintLabel: 'Hint',
  hintStepLabel: (index, total) => `Hint ${index}/${total}`,
  prereqLabel: 'Prerequisites',
  prereqReview: '30s cheat sheet',
  runCrashed: 'Run failed: the Lean process may have crashed. Your code is preserved.',
  runOffline: 'You are offline',
  runOfflineDetail:
    'The network is disconnected, so the Lean runtime cannot load yet. Reconnect and click Retry to continue.',
  runIncompatible: 'This browser cannot run the Lean runtime',
  runIncompatibleDetail:
    'Running lessons needs cross-origin isolation (COOP/COEP) and SharedArrayBuffer. Open the site in a full desktop browser such as Chrome or Edge.',
  retryRun: 'Retry run',
  restartLean: 'Restart Lean',
  restarting: 'Restarting…',
  restartDone: 'Restarted — click Run again',
  restartFailed: 'Restart failed. Reload the page and try again.',
  completedLabel: 'Completed',
  exerciseCompletionHint:
    'Keep the named theorem, remove every sorry and leave no errors; the lesson is then marked as completed automatically.',
  requiresHint: (libraries) =>
    `This lesson needs ${libraries}; Lean loads it automatically on start.`,
  feedbackHint: 'Unclear or spotted a mistake? Feedback includes this lesson automatically.',
  feedbackClarity: 'Something is unclear',
  feedbackBug: 'Report a bug',
  feedbackIssueTitle: (title) => `[Lesson] ${title}`,
  completedCount: (done, total) => `${done} / ${total} completed`,
  running: 'Running…',
  noOutput: 'No errors, no output',
  proofAccepted: 'Proof accepted · Lean has no remaining goals',
  editorHint:
    'The right panel is the real editor. Opening this page starts loading Lean automatically; once it is ready, edits show diagnostics and goals.',
  goalPanelTitle: 'Goal panel',
  goalStepLabel: (current, total) => `Step ${current} / ${total}`,
  goalPrev: 'Prev',
  goalNext: 'Next',
  goalLive: 'Live check',
  goalBackToSteps: 'Back to steps',
  goalOpenPlayground: 'Inspect live Goal in playground',
  goalChecking: 'Running code and checking Goal…',
  goalNoRemaining: '✓ No remaining goals (proof accepted)',
  goalClickHint: 'Click any linked line in a code block to jump here, or Run for live Goal.',
  goalError: 'Compile error',
  goalOutput: 'Output',
  goalLocation: (block, line) => `Block ${block} · Line ${line}`,
};
