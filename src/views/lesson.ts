/**
 * 课程页薄壳：装配目录进度、Goal 演练控制器与公共 InteractiveProofShell 运行底座。
 */
import {
  createInteractiveProofShell,
  scheduleAfterPageLoad,
  shouldAutoStartPanel,
} from '../components/interactive-proof-shell';
import type { LeanPanelProgress } from '../components/lean-panel';
import type { Locale } from '../i18n/core';
import {
  lessonMessagesFor,
  lessonsFor,
  type LessonLibrary,
  type LessonPage,
} from '../i18n/lessons';
import { anchorImportDiagnostics } from '../runtime/lean-session';
import { mustQuerySelector } from '../components/dom';
import { markLessonVisited, readCompleted } from '../site/progress';
import { bindLessonGoalPanel } from './lesson-goal-controller';
import {
  classifyLessonRunFailure,
  dropSpuriousRedeclarations,
  formatElapsed,
  looksLikeProof,
  paintRunBar,
  pickLesson,
  renderOutput,
  renderRunFailure,
  renderRunProgress,
  resolveLiveLessonGoalPanelState,
} from './lesson-markup';

export {
  dropSpuriousRedeclarations,
  extractLessonGoalSteps,
  extractLiveLessonGoal,
  renderLesson,
  resolveLiveLessonGoalPanelState,
  type LiveGoalPanelState,
} from './lesson-markup';

/** 课程代码是否真的依赖扩展分包；只有命中的课才值得预加载 Std / Batteries。 */
const needsExtensionPacks = (page: LessonPage): boolean =>
  (page.requires?.length ?? 0) > 0 ||
  page.blocks.some(
    (block) => block.kind === 'code' && /import\s+(?:Std|Batteries)\./.test(block.code),
  ) ||
  /import\s+(?:Std|Batteries)\./.test(page.exercise?.starter ?? '');

export const bindLesson = (root: HTMLElement, locale: Locale, slug?: string) => {
  const t = lessonMessagesFor(locale);
  const lessons = lessonsFor(locale);
  const { page } = pickLesson(lessons, slug);

  // 进度只存在浏览器里：进入课程即记为已读；练习通过后目录里打勾。
  const completed = readCompleted();
  markLessonVisited(page.slug);
  for (const link of root.querySelectorAll<HTMLAnchorElement>('[data-lesson-slug]')) {
    if (!completed.has(link.dataset.lessonSlug ?? '')) continue;
    const mark = document.createElement('span');
    mark.className = 'ml-auto pl-2 text-accent';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = '✓';
    mark.title = t.completedLabel;
    link.append(mark);
  }

  const counter = t.completedCount(completed.size, lessons.length);
  for (const el of root.querySelectorAll<HTMLElement>('[data-role="toc-progress"]')) {
    el.textContent = counter;
  }
  const exerciseStatus = root.querySelector<HTMLElement>('[data-role="exercise-status"]');
  if (exerciseStatus) {
    const done = completed.has(page.slug);
    exerciseStatus.hidden = false;
    exerciseStatus.textContent = done ? `✓ ${t.completedLabel}` : t.exerciseCompletionHint;
    exerciseStatus.className = done
      ? 'inline-flex items-center rounded-full border border-ok/45 bg-ok/10 px-2.5 py-0.5 text-xs font-[650] text-ok'
      : 'w-full text-xs leading-normal text-muted';
  }

  const goalPanel = bindLessonGoalPanel(root, page, t);
  const codes = page.blocks.flatMap((block) => (block.kind === 'code' ? [block.code] : []));
  const runnerHost = root.querySelector<HTMLElement>('[data-role="runner"]');
  if (!runnerHost || codes[0] === undefined) return;

  const autoStart = shouldAutoStartPanel({ respectUserPreference: true });
  const requiredExtensions: LessonLibrary[] =
    page.requires ?? (needsExtensionPacks(page) ? ['std', 'batteries'] : []);
  let reportProgress: ((progress: LeanPanelProgress) => void) | null = null;

  const shell = createInteractiveProofShell({
    host: runnerHost,
    locale,
    panelOptions: {
      variant: 'compact',
      code: '',
      isolateRuntime: true,
      ...(requiredExtensions.length ? { requiredExtensions } : {}),
      autoStart,
      onProgress: (progress) => reportProgress?.(progress),
    },
  });

  if (autoStart) {
    scheduleAfterPageLoad(() => {
      if (!runnerHost.isConnected) return;
      void shell.ensureMounted().catch(() => {});
    });
  }

  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-run-index]'));

  const runCode = (code: string, output: HTMLElement) => {
    const initial = shell.getProgress();
    output.hidden = false;
    output.innerHTML = renderRunProgress(initial.label, initial.ratio);
    for (const other of buttons) other.disabled = true;
    goalPanel.showLiveState({ badge: t.goalLive, text: t.goalChecking, tone: 'live' });

    const labelEl = mustQuerySelector<HTMLElement>(output, '[data-role="run-label"]', 'lesson-run');
    const timeEl = mustQuerySelector<HTMLElement>(output, '[data-role="run-time"]', 'lesson-run');
    const barEl = mustQuerySelector<HTMLElement>(output, '[data-role="run-bar"]', 'lesson-run');
    const startedAt = performance.now();
    const tick = () => {
      timeEl.textContent = formatElapsed(performance.now() - startedAt);
    };
    tick();
    const timer = window.setInterval(tick, 100);

    let bestRatio = initial.ratio;
    reportProgress = (progress) => {
      labelEl.textContent = progress.kind === 'ready' ? t.running : progress.label;
      if (progress.ratio !== null) bestRatio = Math.max(bestRatio ?? 0, progress.ratio);
      paintRunBar(barEl, bestRatio);
    };

    void shell
      .run(code, { autoStartIfNeeded: true })
      .then((list) => {
        const filtered = anchorImportDiagnostics(dropSpuriousRedeclarations(list, code), code);
        renderOutput(output, filtered, looksLikeProof(code) ? t.proofAccepted : t.noOutput);
        goalPanel.showLiveState(resolveLiveLessonGoalPanelState(filtered, code, t));
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        const kind = classifyLessonRunFailure(message);
        renderRunFailure(output, message, shell.getPanel(), t, () => runCode(code, output), kind);
        goalPanel.showLiveState({
          badge: t.goalError,
          text:
            kind === 'offline'
              ? t.runOffline
              : kind === 'compatibility'
                ? t.runIncompatible
                : message,
          tone: 'error',
        });
      })
      .finally(() => {
        window.clearInterval(timer);
        reportProgress = null;
        for (const other of buttons) other.disabled = false;
      });
  };

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const index = Number(button.dataset.runIndex);
      const code = codes[index];
      const output = root.querySelector<HTMLElement>(`[data-output="${index}"]`);
      if (code === undefined || !output) return;
      runCode(code, output);
    });
  }
};
