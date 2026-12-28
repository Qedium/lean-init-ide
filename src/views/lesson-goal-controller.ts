import type { LessonMessages, LessonPage } from '../i18n/lessons';
import { renderInlineCode } from './html';
import { extractStructuredGoalSteps, type LessonGoalStep } from './lesson-goal-steps';
import {
  codeLineClass,
  goalBadgeClass,
  goalTextBoxClass,
  pickInitialGoalStepIndex,
  type LiveGoalPanelState,
} from './lesson-markup';

export type LessonGoalPanelController = {
  showLiveState: (state: LiveGoalPanelState) => void;
};

/** 绑定课程页右侧 Goal 演练步骤面板与正文代码行双向高亮。 */
export const bindLessonGoalPanel = (
  root: HTMLElement,
  page: LessonPage,
  t: LessonMessages,
): LessonGoalPanelController => {
  const goalPanel = root.querySelector<HTMLElement>('[data-role="lesson-goal-panel"]');
  const goalSteps = extractStructuredGoalSteps(page);
  const goalStepLabelEl = goalPanel?.querySelector<HTMLElement>(
    '[data-role="lesson-goal-step-label"]',
  );
  const goalTextEl = goalPanel?.querySelector<HTMLElement>('[data-role="lesson-goal-text"]');
  const goalNoteEl = goalPanel?.querySelector<HTMLElement>('[data-role="lesson-goal-note"]');
  const goalBadgeEl = goalPanel?.querySelector<HTMLElement>('[data-role="lesson-goal-badge"]');
  const goalPrevEl = goalPanel?.querySelector<HTMLButtonElement>('[data-role="lesson-goal-prev"]');
  const goalNextEl = goalPanel?.querySelector<HTMLButtonElement>('[data-role="lesson-goal-next"]');
  const goalResetEl = goalPanel?.querySelector<HTMLButtonElement>(
    '[data-role="lesson-goal-reset"]',
  );
  const codeLines = Array.from(
    root.querySelectorAll<HTMLElement>('[data-role="code-block"] [data-code-line]'),
  );
  let goalStep = pickInitialGoalStepIndex(goalSteps);
  let inLiveMode = false;

  const highlightStepLine = (step: LessonGoalStep | undefined, scrollIntoView: boolean) => {
    for (const lineEl of codeLines) {
      delete lineEl.dataset.activeLine;
      lineEl.className = codeLineClass(Boolean(lineEl.dataset.stepIndex), false);
    }
    if (!step || step.codeIndex === null || step.lineIndex === null) return;
    const targetLine = root.querySelector<HTMLElement>(
      `[data-role="code-block"][data-code-index="${step.codeIndex}"] [data-code-line="${step.lineIndex}"]`,
    );
    if (!targetLine) return;
    targetLine.dataset.activeLine = 'true';
    targetLine.className = codeLineClass(Boolean(targetLine.dataset.stepIndex), true);
    if (scrollIntoView && typeof targetLine.scrollIntoView === 'function') {
      targetLine.scrollIntoView({ block: 'nearest' });
    }
  };

  const paintGoalSteps = (scrollIntoView = false) => {
    if (!goalPanel || goalSteps.length === 0) return;
    inLiveMode = false;
    const step = goalSteps[goalStep];
    goalPanel.dataset.goalStep = String(goalStep);
    if (goalStepLabelEl) {
      const locationText =
        step && step.codeIndex !== null && step.lineIndex !== null
          ? t.goalLocation(step.codeIndex + 1, step.lineIndex + 1)
          : '';
      goalStepLabelEl.hidden = !locationText;
      goalStepLabelEl.textContent = locationText;
    }
    if (goalTextEl) {
      goalTextEl.textContent = step?.goal ?? '';
      goalTextEl.className = goalTextBoxClass();
    }
    if (goalNoteEl) {
      goalNoteEl.hidden = !step?.note;
      goalNoteEl.innerHTML = step?.note ? renderInlineCode(step.note) : '';
    }
    if (goalBadgeEl) {
      goalBadgeEl.textContent = t.goalStepLabel(goalStep + 1, goalSteps.length);
      goalBadgeEl.className = goalBadgeClass();
    }
    if (goalPrevEl) goalPrevEl.disabled = goalStep <= 0;
    if (goalNextEl) goalNextEl.disabled = goalStep >= goalSteps.length - 1;
    if (goalResetEl) goalResetEl.hidden = true;
    highlightStepLine(step, scrollIntoView);
  };

  const showLiveState = (state: LiveGoalPanelState) => {
    if (!goalPanel) return;
    inLiveMode = true;
    if (goalStepLabelEl) {
      goalStepLabelEl.hidden = true;
      goalStepLabelEl.textContent = '';
    }
    if (goalTextEl) {
      goalTextEl.textContent = state.text;
      goalTextEl.className = goalTextBoxClass(state.tone);
    }
    if (goalNoteEl) {
      goalNoteEl.hidden = true;
      goalNoteEl.textContent = '';
    }
    if (goalBadgeEl) {
      goalBadgeEl.textContent = state.badge;
      goalBadgeEl.className = goalBadgeClass(state.tone);
    }
    if (goalResetEl) goalResetEl.hidden = goalSteps.length === 0;
    highlightStepLine(undefined, false);
  };

  goalPrevEl?.addEventListener('click', () => {
    goalStep = Math.max(0, goalStep - 1);
    paintGoalSteps(true);
  });
  goalNextEl?.addEventListener('click', () => {
    goalStep = Math.min(goalSteps.length - 1, goalStep + 1);
    paintGoalSteps(true);
  });
  goalResetEl?.addEventListener('click', () => paintGoalSteps(true));

  for (const lineEl of codeLines) {
    const rawIndices = lineEl.dataset.stepIndices;
    if (!rawIndices) continue;
    const indices = rawIndices
      .split(',')
      .map(Number)
      .filter((value) => Number.isInteger(value) && value >= 0 && value < goalSteps.length);
    if (indices.length === 0) continue;

    lineEl.addEventListener('click', () => {
      const currentPos = indices.indexOf(goalStep);
      const nextStep =
        !inLiveMode && currentPos >= 0 && indices.length > 1
          ? indices[(currentPos + 1) % indices.length]!
          : indices[0]!;
      goalStep = nextStep;
      paintGoalSteps(false);
    });
  }

  return { showLiveState };
};
