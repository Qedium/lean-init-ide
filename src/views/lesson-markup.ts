import type { LeanPanel, LspDiagnostic } from '../components/lean-panel';
import { buttonClass, ghostButtonClass } from '../components/ui';
import { isStaleChunkError } from '../runtime/lean-recovery';
import { issueUrl } from '../site/feedback';
import type { Locale } from '../i18n/core';
import {
  lessonMessagesFor,
  lessonsFor,
  type LessonMessages,
  type LessonPage,
  type LessonTrack,
} from '../i18n/lessons';
import { escapeHtml, renderInlineCode } from './html';
import {
  extractStructuredGoalSteps,
  formatGoalStepText,
  type LessonGoalStep,
} from './lesson-goal-steps';

const codeBlockOpen = 'overflow-hidden rounded-xl border border-line bg-panel-soft';
const codeBlockHead =
  'flex items-center justify-between gap-3 border-b border-line py-1.5 pl-3.5 pr-2 text-[13px] uppercase tracking-[0.06em] text-muted';

const tocLink = (active: boolean) =>
  active
    ? 'flex min-h-10 max-[1024px]:min-h-11 touch:min-h-11 items-center rounded-lg bg-accent-soft px-3 py-2 text-[14px] leading-snug text-fg no-underline'
    : 'flex min-h-10 max-[1024px]:min-h-11 touch:min-h-11 items-center rounded-lg px-3 py-2 text-[14px] leading-snug text-muted no-underline hover:bg-panel-soft hover:text-fg';

const noteClass = (tone: 'info' | 'warn' | undefined) =>
  tone === 'warn'
    ? 'my-5 rounded-lg border border-warn/45 bg-warn/10 px-4 py-3 text-[14.5px] leading-relaxed text-fg'
    : 'my-5 rounded-lg border border-line bg-panel-soft px-4 py-3 text-[14.5px] leading-relaxed text-muted';

/** 定位当前课时；slug 无效时回退到第一节，避免出现空白页。 */
export const pickLesson = (
  lessons: readonly LessonPage[],
  slug?: string,
): { page: LessonPage; index: number } => {
  const found = lessons.findIndex((lesson) => lesson.slug === slug);
  const index = found === -1 ? 0 : found;
  return { page: lessons[index]!, index };
};

/** 证明类代码没有诊断就代表目标已关闭；换一句文案，避免新手以为「什么都没发生」。 */
export const looksLikeProof = (code: string) => /^\s*(theorem|lemma|example)\b/m.test(code);

const ALREADY_DECLARED = /`([A-Za-z_][A-Za-z0-9_']*)` has already been declared/;

/**
 * Lean FileWorker 偶发把同一份文档精化两次，只声明一次的名字会被报
 * 「already declared」。这里只过滤「代码里确实只出现一次」的重复声明；真重复仍然展示。
 */
export const dropSpuriousRedeclarations = (list: LspDiagnostic[], code: string): LspDiagnostic[] =>
  list.filter((item) => {
    const name = ALREADY_DECLARED.exec(item.message)?.[1];
    if (!name) return true;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const occurrences =
      code.match(new RegExp(`(?<![A-Za-z0-9_'])${escaped}(?![A-Za-z0-9_'])`, 'g'))?.length ?? 0;
    return occurrences > 1;
  });

export type LiveGoalPanelTone = 'live' | 'ok' | 'error' | 'info';

export type LiveGoalPanelState = {
  badge: string;
  text: string;
  tone: LiveGoalPanelTone;
};

/** 从本课 Goal 旁白块提取可逐步切换的 Goal 演练步骤（向后兼容旧版字符串格式）。 */
export const extractLessonGoalSteps = (page: LessonPage): string[] =>
  extractStructuredGoalSteps(page).map(formatGoalStepText);

/** 从课程代码块的运行诊断中提取实时 Goal 状态（未解决目标或证明完成）。 */
export const extractLiveLessonGoal = (
  diagnostics: readonly LspDiagnostic[],
  code: string,
  proofNoGoalLabel: string,
): string | null => {
  const withGoal = diagnostics.find(
    (item) =>
      item.severity === 1 && (item.message.includes('⊢') || /unsolved goals/i.test(item.message)),
  );
  if (withGoal) return withGoal.message.trim();
  const hasError = diagnostics.some((item) => item.severity === 1);
  if (!hasError && looksLikeProof(code)) return proofNoGoalLabel;
  return null;
};

const formatGoalPanelDiagnostics = (diagnostics: readonly LspDiagnostic[]): string =>
  diagnostics
    .map((item) => {
      const at = formatDiagnosticPosition(item);
      return `${at} ${item.message.trim()}`;
    })
    .join('\n\n');

/** 将单次代码块运行的诊断整理为右侧 Goal 面板展示状态。 */
export const resolveLiveLessonGoalPanelState = (
  diagnostics: readonly LspDiagnostic[],
  code: string,
  labels: Pick<
    LessonMessages,
    'goalLive' | 'goalNoRemaining' | 'goalError' | 'goalOutput' | 'noOutput'
  >,
): LiveGoalPanelState => {
  const liveGoal = extractLiveLessonGoal(diagnostics, code, labels.goalNoRemaining);
  if (liveGoal) {
    return {
      badge: labels.goalLive,
      text: liveGoal,
      tone: liveGoal === labels.goalNoRemaining ? 'ok' : 'live',
    };
  }
  const errors = diagnostics.filter((item) => item.severity === 1);
  if (errors.length > 0) {
    return {
      badge: labels.goalError,
      text: formatGoalPanelDiagnostics(errors),
      tone: 'error',
    };
  }
  if (diagnostics.length > 0) {
    return {
      badge: labels.goalOutput,
      text: formatGoalPanelDiagnostics(diagnostics),
      tone: 'info',
    };
  }
  return {
    badge: labels.goalOutput,
    text: labels.noOutput,
    tone: 'info',
  };
};

export const codeLineClass = (linked: boolean, active: boolean): string => {
  const base = 'block min-h-[1.65em] border-l-2 px-4 transition-colors';
  if (active) {
    return `${base} border-accent bg-accent-soft text-fg${linked ? ' cursor-pointer' : ''}`;
  }
  if (linked) {
    return `${base} cursor-pointer border-accent/30 hover:bg-accent-soft/50`;
  }
  return `${base} border-transparent`;
};

export const goalTextBoxClass = (tone?: LiveGoalPanelTone): string => {
  const base =
    'm-0 max-h-[280px] overflow-auto whitespace-pre-wrap break-words rounded-lg border px-3.5 py-2.5 font-mono text-[14.5px] leading-[1.65]';
  if (tone === 'ok') return `${base} border-ok/45 bg-ok/10 text-fg`;
  if (tone === 'error') return `${base} border-err/45 bg-err/10 text-err`;
  if (tone === 'live') return `${base} border-accent/40 bg-panel-soft text-fg`;
  return `${base} border-line bg-panel-soft text-fg`;
};

export const goalBadgeClass = (tone?: LiveGoalPanelTone): string => {
  const base = 'font-mono text-[13px] tabular-nums';
  if (tone === 'ok') return `${base} text-ok`;
  if (tone === 'error') return `${base} text-err`;
  if (tone === 'info') return `${base} text-muted`;
  return `${base} text-accent`;
};

/**
 * 选择课程 Goal 面板初始锚定的步骤索引：
 * 优先选择指向首个代码块（codeIndex === 0，通常位于首屏上方）的步骤；
 * 若没有绑定到首个代码块的步骤，则选择绑定代码块序号最小的最早步骤。
 */
export const pickInitialGoalStepIndex = (goalSteps: readonly LessonGoalStep[]): number => {
  if (goalSteps.length === 0) return 0;
  const firstStep = goalSteps[0];
  if (!firstStep || firstStep.codeIndex === null || firstStep.codeIndex === 0) {
    return 0;
  }
  const firstBlockIndex = goalSteps.findIndex(
    (step) => step.codeIndex === 0 && step.lineIndex !== null,
  );
  if (firstBlockIndex >= 0) return firstBlockIndex;

  let earliestIndex = 0;
  let earliestCodeIndex = firstStep.codeIndex;
  for (let i = 1; i < goalSteps.length; i += 1) {
    const candidate = goalSteps[i]!;
    if (candidate.codeIndex !== null && candidate.codeIndex < earliestCodeIndex) {
      earliestCodeIndex = candidate.codeIndex;
      earliestIndex = i;
    }
  }
  return earliestIndex;
};

/**
 * 解析初始渲染时 Goal 面板的位置标记与正文高亮行：
 * 当所有 Goal 步骤都落在首屏下方代码块（如第 1 课的第 3 块）且页面存在首屏代码块时，
 * 初始锚点回退对齐到首个可见示例（codeIndex 0, lineIndex 0），避免首屏状态与正文脱节。
 */
export const resolveInitialGoalAnchor = (
  goalSteps: readonly LessonGoalStep[],
  hasFirstCodeBlock: boolean,
): {
  stepIndex: number;
  codeIndex: number | null;
  lineIndex: number | null;
  aboveFoldFallback: boolean;
} => {
  const stepIndex = pickInitialGoalStepIndex(goalSteps);
  const step = goalSteps[stepIndex];
  if (!step) {
    return { stepIndex: 0, codeIndex: null, lineIndex: null, aboveFoldFallback: false };
  }
  if (
    hasFirstCodeBlock &&
    step.codeIndex !== null &&
    step.codeIndex > 0 &&
    !goalSteps.some((candidate) => candidate.codeIndex === 0)
  ) {
    return { stepIndex, codeIndex: 0, lineIndex: 0, aboveFoldFallback: true };
  }
  return {
    stepIndex,
    codeIndex: step.codeIndex,
    lineIndex: step.lineIndex,
    aboveFoldFallback: false,
  };
};

const renderBlocks = (
  page: LessonPage,
  runLabel: string,
  goalLabel: string,
  goalSteps: readonly LessonGoalStep[],
  initialAnchor: ReturnType<typeof resolveInitialGoalAnchor>,
): { html: string; codeCount: number } => {
  const stepIndicesByCodeLine = new Map<string, number[]>();
  goalSteps.forEach((step, stepIndex) => {
    if (step.codeIndex === null || step.lineIndex === null) return;
    const key = `${step.codeIndex}:${step.lineIndex}`;
    const bucket = stepIndicesByCodeLine.get(key) ?? [];
    bucket.push(stepIndex);
    stepIndicesByCodeLine.set(key, bucket);
  });

  let codeIndex = 0;

  const html = page.blocks
    .map((block) => {
      if (block.kind === 'p') {
        return `<p class="mt-0 mb-4 max-w-[660px] text-[16px] leading-[1.8] text-fg">${renderInlineCode(block.text)}</p>`;
      }

      if (block.kind === 'goal') {
        return `
          <div class="my-5 rounded-r-lg border-l-2 border-accent/45 bg-panel-soft/60 px-4 py-3">
            <p class="m-0 mb-1.5 text-[12.5px] font-[650] tracking-[0.02em] text-muted">${escapeHtml(goalLabel)}</p>
            <pre class="m-0 overflow-auto whitespace-pre-wrap font-mono text-[14px] leading-[1.65] text-fg"><code>${escapeHtml(block.text)}</code></pre>
          </div>`;
      }

      if (block.kind === 'details') {
        return `
          <details class="my-4 rounded-lg border border-line bg-panel-soft px-4 py-3">
            <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-[14.5px] font-semibold text-fg">${renderInlineCode(block.summary)}</summary>
            <p class="mb-0 mt-2 text-[14.5px] leading-relaxed text-muted">${renderInlineCode(block.text)}</p>
          </details>`;
      }

      if (block.kind === 'note') {
        return `<div class="${noteClass(block.tone)}">${renderInlineCode(block.text)}</div>`;
      }

      const index = codeIndex;
      codeIndex += 1;
      const linesHtml = block.code
        .split('\n')
        .map((line, lineIdx) => {
          const boundSteps = stepIndicesByCodeLine.get(`${index}:${lineIdx}`);
          const isInitialActive =
            initialAnchor.codeIndex !== null &&
            initialAnchor.lineIndex !== null &&
            initialAnchor.codeIndex === index &&
            initialAnchor.lineIndex === lineIdx;
          const stepAttr = boundSteps
            ? ` data-step-index="${boundSteps[0]}" data-step-indices="${boundSteps.join(',')}"`
            : '';
          const activeAttr = isInitialActive ? ' data-active-line="true"' : '';
          return `<span data-code-line="${lineIdx}"${stepAttr}${activeAttr} class="${codeLineClass(
            Boolean(boundSteps),
            isInitialActive,
          )}">${line.length > 0 ? escapeHtml(line) : ' '}</span>`;
        })
        .join('');
      return `
        <div data-role="code-block" data-code-index="${index}" class="my-5 ${codeBlockOpen}">
          <div class="${codeBlockHead}">
            <span>Lean 4</span>
            <button class="${ghostButtonClass}" type="button" data-run-index="${index}">${escapeHtml(runLabel)}</button>
          </div>
          <pre class="m-0 overflow-auto py-3.5 font-mono text-[14.5px] leading-[1.7]"><code class="block">${linesHtml}</code></pre>
          <div
            data-output="${index}"
            hidden
            class="border-t border-line bg-panel px-4 py-2.5 font-mono text-[13.5px] leading-[1.6] empty:hidden"
          ></div>
        </div>`;
    })
    .join('');

  return { html, codeCount: codeIndex };
};

export const renderLesson = (locale: Locale, slug?: string): string => {
  const t = lessonMessagesFor(locale);
  const lessons = lessonsFor(locale);
  const { page, index } = pickLesson(lessons, slug);
  const prev = lessons[index - 1];
  const next = lessons[index + 1];
  const goalSteps = extractStructuredGoalSteps(page);
  const hasFirstCodeBlock = page.blocks.some((block) => block.kind === 'code');
  const initialAnchor = resolveInitialGoalAnchor(goalSteps, hasFirstCodeBlock);
  const body = renderBlocks(page, t.runInEditor, t.goalLabel, goalSteps, initialAnchor);

  const trackOf = (lesson: LessonPage): LessonTrack => lesson.track ?? 'intro';
  const toc = (['intro', 'math', 'eng'] as const)
    .map((track) => {
      const entries = lessons
        .map((lesson, i) => ({ lesson, i }))
        .filter(({ lesson }) => trackOf(lesson) === track);
      if (entries.length === 0) return '';
      const heading = `<li class="mt-2 px-2.5 pb-1 pt-2 text-xs font-[650] uppercase tracking-[0.08em] text-muted first:mt-0 first:pt-0">${escapeHtml(t.tracks[track].title)}</li>`;
      return (
        heading +
        entries
          .map(
            ({ lesson, i }) => `
      <li>
        <a class="${tocLink(i === index)}" data-lesson-slug="${lesson.slug}" href="/${locale}/learn/${lesson.slug}"${
          i === index ? ' aria-current="page"' : ''
        }>${escapeHtml(lesson.navTitle)}</a>
      </li>`,
          )
          .join('')
      );
    })
    .join('');

  const mobileToc = `
    <details data-embed-hide class="group mb-6 rounded-xl border border-line bg-panel px-3 py-2 min-[1041px]:hidden">
      <summary class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-1 text-sm text-fg [&::-webkit-details-marker]:hidden">
        <span>${escapeHtml(t.tocTitle)}</span>
        <span class="flex items-center gap-2 font-mono text-xs text-muted">${String(
          index + 1,
        ).padStart(2, '0')} / ${String(lessons.length).padStart(2, '0')}
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="transition-transform group-open:rotate-180"><path d="m3.5 5.5 3.5 3 3.5-3"/></svg>
        </span>
      </summary>
      <ol class="mb-1 mt-2 list-none space-y-0.5 p-0">${toc}</ol>
    </details>`;

  const pager = `
    <nav class="mt-12 flex items-start justify-between gap-4 border-t border-line pt-6">
      ${
        prev
          ? `<a class="group min-w-0 flex-1 rounded-lg py-1.5 no-underline" href="/${locale}/learn/${prev.slug}">
               <span class="block text-xs text-muted">← ${escapeHtml(t.prev)}</span>
               <span class="mt-1 block text-sm text-fg group-hover:text-accent">${escapeHtml(prev.navTitle)}</span>
             </a>`
          : '<span class="flex-1"></span>'
      }
      ${
        next
          ? `<a class="group block min-w-0 flex-1 rounded-lg py-1.5 text-right no-underline" href="/${locale}/learn/${next.slug}">
               <span class="block text-xs text-muted">${escapeHtml(t.next)} →</span>
               <span class="mt-1 block text-sm text-fg group-hover:text-accent">${escapeHtml(next.navTitle)}</span>
             </a>`
          : '<span class="flex-1"></span>'
      }
    </nav>`;

  const renderHints = () => {
    if (!page.exercise) return '';
    const list = page.exercise.hints?.length
      ? page.exercise.hints
      : page.exercise.hint
        ? [page.exercise.hint]
        : [];
    if (list.length === 0) return '';
    if (list.length === 1) {
      return `<details class="mb-4 rounded-lg border border-line bg-panel px-4 py-3">
        <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-[13px] font-semibold text-fg">${escapeHtml(t.hintLabel)}</summary>
        <p class="mb-0 mt-2 text-[13.5px] leading-relaxed text-muted">${renderInlineCode(list[0]!)}</p>
      </details>`;
    }
    return `<div class="mb-4 flex flex-col gap-2" data-role="progressive-hints">
      ${list
        .map(
          (item, idx) => `
          <details class="rounded-lg border border-line bg-panel px-4 py-2.5">
            <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-[13px] font-semibold text-fg">${escapeHtml(t.hintStepLabel(idx + 1, list.length))}</summary>
            <p class="mb-0 mt-2 text-[13.5px] leading-relaxed text-muted">${renderInlineCode(item)}</p>
          </details>`,
        )
        .join('')}
    </div>`;
  };

  const exercise = page.exercise
    ? `
      <section class="mt-8 rounded-2xl border border-accent bg-accent-soft p-6">
        <div class="mb-2.5 flex flex-wrap items-center gap-2">
          <h2 class="m-0 text-lg font-bold">${escapeHtml(page.exercise.title)}</h2>
          <span data-role="exercise-status" hidden></span>
        </div>
        <p class="mt-0 mb-4 text-muted">${renderInlineCode(page.exercise.body)}</p>
        ${
          page.requires?.length
            ? `<p class="mt-0 mb-4 font-mono text-xs text-accent">${escapeHtml(
                t.requiresHint(
                  page.requires.map((id) => (id === 'std' ? 'Std' : 'Batteries')).join(' / '),
                ),
              )}</p>`
            : ''
        }
        ${renderHints()}
        <a class="${buttonClass} max-[520px]:w-full" href="/${locale}/playground?lesson=${page.slug}">${escapeHtml(page.exercise.cta)}</a>
      </section>`
    : '';

  const feedbackBody = `Lesson: ${page.slug}\nPath: /${locale}/learn/${page.slug}\n\n`;
  const feedbackTitle = t.feedbackIssueTitle(page.title);
  const feedback = `
    <div class="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
      <span class="mr-1 text-xs text-muted">${escapeHtml(t.feedbackHint)}</span>
      <a class="${ghostButtonClass}" target="_blank" rel="noopener noreferrer" href="${escapeHtml(
        issueUrl('clarity-gap.yml', { title: feedbackTitle, body: feedbackBody }),
      )}">${escapeHtml(t.feedbackClarity)}</a>
      <a class="${ghostButtonClass}" target="_blank" rel="noopener noreferrer" href="${escapeHtml(
        issueUrl('lesson-bug.yml', { title: feedbackTitle, body: feedbackBody }),
      )}">${escapeHtml(t.feedbackBug)}</a>
    </div>`;

  const initialStep = goalSteps[initialAnchor.stepIndex];
  const initialLocation =
    initialAnchor.codeIndex !== null && initialAnchor.lineIndex !== null
      ? t.goalLocation(initialAnchor.codeIndex + 1, initialAnchor.lineIndex + 1)
      : '';
  const hasLinkedLines = goalSteps.some((step) => step.lineIndex !== null);
  const goalPanel = `
      <aside
        data-role="lesson-goal-panel"
        data-panel="goal"
        data-goal-steps="${escapeHtml(JSON.stringify(goalSteps))}"
        data-goal-step="${initialAnchor.stepIndex}"${
          initialAnchor.aboveFoldFallback ? ' data-goal-anchor="above-fold"' : ''
        }
        class="sticky top-[84px] overflow-hidden rounded-xl border border-line bg-panel max-[1040px]:static"
      >
        <div class="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 class="m-0 text-[13.5px] font-[650] tracking-[0.02em] text-muted">${escapeHtml(t.goalPanelTitle)}</h2>
          <span data-role="lesson-goal-badge" class="${goalBadgeClass()}">${
            goalSteps.length > 0
              ? escapeHtml(t.goalStepLabel(initialAnchor.stepIndex + 1, goalSteps.length))
              : ''
          }</span>
        </div>
        <div class="p-4">
          <p
            data-role="lesson-goal-step-label"
            ${initialLocation ? '' : 'hidden'}
            class="mt-0 mb-2 font-mono text-[13px] text-muted"
          >${escapeHtml(initialLocation)}</p>
          <pre
            data-role="lesson-goal-text"
            class="${goalTextBoxClass()}"
          >${escapeHtml(initialStep?.goal ?? t.goalNoRemaining)}</pre>
          <p
            data-role="lesson-goal-note"
            ${initialStep?.note ? '' : 'hidden'}
            class="mt-2.5 mb-0 rounded-lg border border-line bg-panel-soft px-3 py-2 text-[13.5px] leading-relaxed text-muted"
          >${renderInlineCode(initialStep?.note ?? '')}</p>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            ${
              goalSteps.length > 1
                ? `<button type="button" data-role="lesson-goal-prev" class="${ghostButtonClass} px-3 py-1.5 text-[13.5px]"${
                    initialAnchor.stepIndex <= 0 ? ' disabled' : ''
                  }>${escapeHtml(t.goalPrev)}</button>
                   <button type="button" data-role="lesson-goal-next" class="${ghostButtonClass} px-3 py-1.5 text-[13.5px]"${
                     initialAnchor.stepIndex >= goalSteps.length - 1 ? ' disabled' : ''
                   }>${escapeHtml(t.goalNext)}</button>`
                : ''
            }
            <button type="button" data-role="lesson-goal-reset" hidden class="${ghostButtonClass} px-3 py-1.5 text-[13.5px]">${escapeHtml(t.goalBackToSteps)}</button>
          </div>
          ${
            hasLinkedLines
              ? `<p data-role="lesson-goal-hint" class="mt-2.5 mb-0 text-[13.5px] leading-relaxed text-muted">${escapeHtml(t.goalClickHint)}</p>`
              : ''
          }
          ${
            page.exercise
              ? `<a class="mt-3 inline-flex min-h-10 max-[1024px]:min-h-11 touch:min-h-11 w-full items-center justify-center rounded-lg border border-accent/40 bg-accent-soft px-3 py-2 text-[14px] font-[650] text-accent no-underline transition hover:bg-accent hover:text-accent-contrast" href="/${locale}/playground?lesson=${page.slug}">${escapeHtml(t.goalOpenPlayground)} →</a>`
              : ''
          }
        </div>
      </aside>`;

  return `
    <div data-role="lesson-grid" class="grid grid-cols-[220px_minmax(0,1fr)_340px] items-start gap-8 xl:grid-cols-[240px_minmax(0,1fr)_380px] max-[1040px]:grid-cols-1">
      <nav data-embed-hide class="sticky top-[84px] max-h-[calc(100vh-100px)] overflow-auto pr-2 max-[1040px]:hidden" aria-label="${escapeHtml(t.tocTitle)}">
        <div class="mb-3 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 border-b border-line/60 px-3 pb-2.5">
          <p class="m-0 text-[13.5px] uppercase tracking-[0.08em] text-muted">${escapeHtml(t.tocTitle)}</p>
          <span data-role="toc-progress" class="font-mono text-[12.5px] tabular-nums text-muted"></span>
        </div>
        <ol class="m-0 list-none space-y-0.5 p-0">${toc}</ol>
      </nav>

      <article class="min-w-0 max-w-[920px]">
        ${mobileToc}
        <header>
          <p class="mt-0 mb-2 text-[13.5px] uppercase tracking-[0.12em] text-accent">${escapeHtml(t.tracks[trackOf(page)].title)}</p>
          <h1 class="mt-0 mb-3 text-[clamp(28px,3.8vw,42px)] tracking-[-0.015em]">${renderInlineCode(page.title)}</h1>
          <p class="mt-0 mb-4 text-[17px] leading-relaxed text-muted">${renderInlineCode(page.lead)}</p>
          ${
            page.prerequisites?.length
              ? `<div data-role="lesson-prerequisites" class="mb-7 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel-soft px-3.5 py-2 text-xs">
                   <span class="font-[650] text-muted">${escapeHtml(t.prereqLabel)}：</span>
                   ${page.prerequisites
                     .map(
                       (item) =>
                         `<code class="rounded border border-line bg-panel px-1.5 py-0.5 font-mono text-[11.5px] text-fg">${escapeHtml(item)}</code>`,
                     )
                     .join('')}
                   <a class="ml-auto font-[650] text-accent no-underline hover:underline" href="/${locale}/reference">${escapeHtml(t.prereqReview)} →</a>
                 </div>`
              : '<div class="mb-4"></div>'
          }
        </header>
        ${body.html}
        ${exercise}
        ${pager}
        ${feedback}
      </article>
      ${goalPanel}
    </div>
    <div data-role="runner" class="sr-only" aria-hidden="true" inert></div>
  `;
};

const sevClass = (severity?: number) =>
  severity === 1 ? 'text-err' : severity === 2 ? 'text-warn' : 'text-muted';

export const formatElapsed = (ms: number) => {
  if (!Number.isFinite(ms) || ms <= 0) return '0.0s';
  return ms < 60_000
    ? `${(ms / 1000).toFixed(1)}s`
    : `${Math.floor(ms / 60_000)}m ${String(Math.floor((ms % 60_000) / 1000)).padStart(2, '0')}s`;
};

const normalizeRunRatio = (ratio: number | null): number | null => {
  if (ratio === null || Number.isNaN(ratio) || ratio <= 0) return null;
  return Math.min(1, ratio);
};

export const renderRunProgress = (label: string, ratio: number | null) => {
  const normalized = normalizeRunRatio(ratio);
  const pending = normalized === null;
  const width = pending ? '' : `width:${Math.min(100, normalized * 100).toFixed(1)}%`;
  return `
    <div data-role="run-progress" class="flex flex-col gap-1.5 py-0.5">
      <div class="flex items-baseline justify-between gap-3 text-xs text-muted">
        <span data-role="run-label">${escapeHtml(label)}</span>
        <span data-role="run-time" class="font-mono tabular-nums">0.0s</span>
      </div>
      <div class="h-1.5 overflow-hidden rounded-full bg-line/70">
        <div
          data-role="run-bar"
          class="h-full rounded-full transition-[width] duration-200 ${
            pending ? 'run-bar-indeterminate' : 'bg-accent'
          }"
          ${width ? `style="${width}"` : ''}
        ></div>
      </div>
    </div>`;
};

export const paintRunBar = (bar: HTMLElement, ratio: number | null) => {
  const normalized = normalizeRunRatio(ratio);
  if (normalized === null) {
    bar.classList.add('run-bar-indeterminate');
    bar.classList.remove('bg-accent');
    bar.style.width = '';
    return;
  }
  bar.classList.remove('run-bar-indeterminate');
  bar.classList.add('bg-accent');
  bar.style.width = `${Math.min(100, normalized * 100).toFixed(1)}%`;
};

const formatDiagnosticPosition = (item: LspDiagnostic): string => {
  const format = (value: number | undefined) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) + 1 : 1;
  return `${format(item.range?.start?.line)}:${format(item.range?.start?.character)}`;
};

export const renderOutput = (output: HTMLElement, list: LspDiagnostic[], emptyLabel: string) => {
  if (list.length === 0) {
    output.innerHTML = `<p class="m-0 text-muted">${escapeHtml(emptyLabel)}</p>`;
    return;
  }

  output.innerHTML = list
    .map((item) => {
      const at = formatDiagnosticPosition(item);
      return `<p class="m-0 mb-1 last:mb-0 ${sevClass(item.severity)}"><span class="mr-2 opacity-55">${at}</span>${escapeHtml(item.message)}</p>`;
    })
    .join('');
};

export type LessonRunFailureKind = 'offline' | 'compatibility' | 'crash';

const LESSON_OFFLINE_RE = /failed to fetch|network|offline|timed out|timeout/i;
const LESSON_COMPATIBILITY_RE = /cross-origin isolation|sharedarraybuffer|coop\/coep/i;

/** 区分课程运行的离线、非隔离兼容态与真实崩溃，避免把断网或浏览器限制误报成 Lean 崩溃。 */
export const classifyLessonRunFailure = (
  message: string,
  options: { readonly online?: boolean; readonly runtimeSupported?: boolean } = {},
): LessonRunFailureKind => {
  const runtimeSupported = options.runtimeSupported ?? true;
  if (!runtimeSupported || LESSON_COMPATIBILITY_RE.test(message)) return 'compatibility';
  const online = options.online ?? (typeof navigator === 'undefined' ? true : navigator.onLine);
  if (!online) return 'offline';
  if (isStaleChunkError(message)) return 'crash';
  if (LESSON_OFFLINE_RE.test(message)) return 'offline';
  return 'crash';
};

/** 课程代码块运行失败或分片加载失败：给出统一错误卡片和就地重试/重启按钮，不要求刷新整页。 */
export const renderRunFailure = (
  output: HTMLElement,
  message: string,
  panel: LeanPanel | null,
  t: LessonMessages,
  onRestarted: () => void,
  kind: LessonRunFailureKind = classifyLessonRunFailure(message),
) => {
  output.hidden = false;
  output.replaceChildren();

  const card = document.createElement('div');
  card.className = 'rounded-lg border border-err/45 bg-err/10 px-3 py-2.5';

  const title = document.createElement('p');
  title.className = 'm-0 text-sm font-[650] text-err';
  title.textContent =
    kind === 'offline' ? t.runOffline : kind === 'compatibility' ? t.runIncompatible : t.runCrashed;

  const detail = document.createElement('p');
  detail.className = 'mb-2 mt-1 break-words font-mono text-xs leading-normal text-muted';
  detail.textContent =
    kind === 'offline'
      ? t.runOfflineDetail
      : kind === 'compatibility'
        ? t.runIncompatibleDetail
        : message;

  if (detail.textContent !== message) {
    const raw = document.createElement('p');
    raw.className = 'mb-2 mt-0 break-words font-mono text-[11px] leading-normal text-muted/80';
    raw.textContent = message;
    card.append(title, detail, raw);
  } else {
    card.append(title, detail);
  }
  if (kind === 'compatibility') {
    output.append(card);
    return;
  }

  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.role = kind === 'offline' ? 'retry-run' : 'restart-lean';
  button.className =
    'inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg border border-line bg-panel px-3 py-1.5 text-xs text-fg transition hover:border-line-strong disabled:cursor-progress disabled:opacity-55';
  button.textContent = kind === 'offline' ? t.retryRun : t.restartLean;
  if (kind === 'offline') {
    button.addEventListener('click', () => onRestarted());
    card.append(button);
    output.append(card);
    return;
  }

  const markRestartFailed = () => {
    button.disabled = false;
    button.textContent = t.restartLean;
    detail.textContent = t.restartFailed;
  };
  button.addEventListener('click', () => {
    if (!panel) {
      onRestarted();
      return;
    }
    button.disabled = true;
    button.textContent = t.restarting;
    void panel
      .restart()
      .then((ok) => {
        if (ok) {
          onRestarted();
          return;
        }
        markRestartFailed();
      })
      .catch(markRestartFailed);
  });

  card.append(button);
  output.append(card);
};
