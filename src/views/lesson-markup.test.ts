import { describe, expect, it, vi } from 'vitest';
import type { LspDiagnostic } from '../components/lean-panel';
import { lessonsFor, messagesFor } from '../i18n';
import type { LessonPage } from '../i18n/types';
import type { LeanPanel } from '../components/lean-panel';
import {
  classifyLessonRunFailure,
  codeLineClass,
  dropSpuriousRedeclarations,
  extractLessonGoalSteps,
  extractLiveLessonGoal,
  formatElapsed,
  goalBadgeClass,
  goalTextBoxClass,
  looksLikeProof,
  paintRunBar,
  pickInitialGoalStepIndex,
  pickLesson,
  renderLesson,
  renderOutput,
  renderRunFailure,
  renderRunProgress,
  resolveInitialGoalAnchor,
  resolveLiveLessonGoalPanelState,
} from './lesson-markup';

const diagnostic = (message: string, severity?: number): LspDiagnostic => ({
  range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
  ...(severity === undefined ? {} : { severity }),
  message,
});

describe('lesson-markup 辅助函数', () => {
  it('pickLesson / looksLikeProof / dropSpuriousRedeclarations 覆盖缺失与声明过滤边界', () => {
    const page: LessonPage = {
      slug: 'a',
      navTitle: 'A',
      title: 'A',
      lead: 'L',
      blocks: [],
    };
    expect(pickLesson([page], 'missing')).toEqual({ page, index: 0 });
    expect(pickLesson([page], 'a').index).toBe(0);
    expect(looksLikeProof('lemma foo : True := trivial')).toBe(true);
    expect(looksLikeProof('example : True := trivial')).toBe(true);
    expect(looksLikeProof('#eval 1')).toBe(false);

    expect(
      dropSpuriousRedeclarations(
        [
          diagnostic('plain error'),
          diagnostic('`missingName` has already been declared'),
          diagnostic('`dup` has already been declared'),
        ],
        'def dup := 1\ndef dup := 2',
      ),
    ).toHaveLength(2);

    // 带撇号（primed）标识符边界：真重复保留，单次出现或前缀相似名（foo'a）过滤
    expect(
      dropSpuriousRedeclarations(
        [diagnostic("`foo'` has already been declared")],
        "def foo' := 1\ndef foo' := 2",
      ),
    ).toHaveLength(1);
    expect(
      dropSpuriousRedeclarations([diagnostic("`foo'` has already been declared")], "def foo' := 1"),
    ).toHaveLength(0);
    expect(
      dropSpuriousRedeclarations(
        [diagnostic("`foo'` has already been declared")],
        "def foo'a := 1\ndef foo' := 2",
      ),
    ).toHaveLength(0);
  });

  it('extractLiveLessonGoal 与 resolveLiveLessonGoalPanelState 区分实时/完成/错误/输出态', () => {
    const labels = {
      goalLive: 'Live',
      goalNoRemaining: 'Done',
      goalError: 'Error',
      goalOutput: 'Output',
      noOutput: 'Empty',
    };
    expect(
      extractLiveLessonGoal([diagnostic('⊢ P', 2)], 'theorem t : True := trivial', 'Done'),
    ).toBe('Done');
    expect(extractLiveLessonGoal([diagnostic('unsolved goals\n⊢ P', 1)], '#eval 1', 'Done')).toBe(
      'unsolved goals\n⊢ P',
    );
    expect(resolveLiveLessonGoalPanelState([], 'theorem t : True := trivial', labels)).toEqual({
      badge: 'Live',
      text: 'Done',
      tone: 'ok',
    });
    expect(
      resolveLiveLessonGoalPanelState(
        [diagnostic('⊢ P', 1)],
        'theorem t : True := trivial',
        labels,
      ),
    ).toEqual({ badge: 'Live', text: '⊢ P', tone: 'live' });
    expect(
      resolveLiveLessonGoalPanelState([diagnostic('bad', 1)], 'theorem t := 1', labels),
    ).toMatchObject({ badge: 'Error', tone: 'error' });
    expect(
      resolveLiveLessonGoalPanelState([diagnostic('warn', 2)], '#eval 1', labels),
    ).toMatchObject({ badge: 'Output', tone: 'info' });
    expect(resolveLiveLessonGoalPanelState([], '#eval 1', labels)).toEqual({
      badge: 'Output',
      text: 'Empty',
      tone: 'info',
    });
  });

  it('样式辅助、耗时格式化、进度条与输出渲染覆盖全部分支', () => {
    expect(codeLineClass(true, true)).toContain('cursor-pointer');
    expect(codeLineClass(false, true)).not.toContain('cursor-pointer');
    expect(codeLineClass(true, false)).toContain('border-accent/30');
    expect(codeLineClass(false, false)).toContain('border-transparent');

    expect(goalTextBoxClass('ok')).toContain('border-ok');
    expect(goalTextBoxClass('error')).toContain('border-err');
    expect(goalTextBoxClass('live')).toContain('border-accent');
    expect(goalTextBoxClass('info')).toContain('border-line');
    expect(goalTextBoxClass()).toContain('border-line');

    expect(goalBadgeClass('ok')).toContain('text-ok');
    expect(goalBadgeClass('error')).toContain('text-err');
    expect(goalBadgeClass('info')).toContain('text-muted');
    expect(goalBadgeClass()).toContain('text-accent');
    expect(goalBadgeClass('live')).toContain('text-accent');

    expect(formatElapsed(30_000)).toBe('30.0s');
    expect(formatElapsed(125_000)).toBe('2m 05s');

    expect(renderRunProgress('loading', null)).toContain('run-bar-indeterminate');
    expect(renderRunProgress('loading', 0)).toContain('run-bar-indeterminate');
    expect(renderRunProgress('loading', 1.5)).toContain('width:100.0%');

    const bar = document.createElement('div');
    bar.classList.add('bg-accent');
    paintRunBar(bar, null);
    expect(bar.classList.contains('run-bar-indeterminate')).toBe(true);
    expect(bar.style.width).toBe('');
    paintRunBar(bar, 0);
    expect(bar.style.width).toBe('');
    paintRunBar(bar, 0.5);
    expect(bar.classList.contains('bg-accent')).toBe(true);
    expect(bar.style.width).toBe('50%');
    paintRunBar(bar, 2);
    expect(bar.style.width).toBe('100%');

    const output = document.createElement('div');
    renderOutput(output, [], 'empty');
    expect(output.textContent).toBe('empty');
    renderOutput(
      output,
      [diagnostic('err', 1), diagnostic('warn', 2), diagnostic('info', 3), diagnostic('unknown')],
      'empty',
    );
    expect(output.innerHTML).toContain('text-err');
    expect(output.innerHTML).toContain('text-warn');
    expect(output.innerHTML).toContain('text-muted');
    expect(output.querySelectorAll('p')).toHaveLength(4);
  });

  it('课程运行失败区分离线、非隔离兼容态与真实崩溃文案', () => {
    const t = messagesFor('zh').lesson;
    expect(classifyLessonRunFailure('TypeError: Failed to fetch', { online: false })).toBe(
      'offline',
    );
    expect(classifyLessonRunFailure('Lean LSP requires SharedArrayBuffer')).toBe('compatibility');
    expect(classifyLessonRunFailure('boom', { runtimeSupported: false })).toBe('compatibility');
    expect(classifyLessonRunFailure('boom', { online: true })).toBe('crash');

    const offlineOutput = document.createElement('div');
    const onRetry = vi.fn();
    renderRunFailure(offlineOutput, 'Failed to fetch', null, t, onRetry, 'offline');
    expect(offlineOutput.textContent).toContain(t.runOffline);
    expect(offlineOutput.textContent).toContain(t.runOfflineDetail);
    offlineOutput.querySelector<HTMLButtonElement>('[data-role="retry-run"]')!.click();
    expect(onRetry).toHaveBeenCalledTimes(1);

    const compatOutput = document.createElement('div');
    renderRunFailure(compatOutput, 'SharedArrayBuffer missing', null, t, vi.fn(), 'compatibility');
    expect(compatOutput.textContent).toContain(t.runIncompatible);
    expect(compatOutput.textContent).toContain(t.runIncompatibleDetail);
    expect(compatOutput.querySelector('button')).toBeNull();

    const crashOutput = document.createElement('div');
    renderRunFailure(crashOutput, 'boom-unique-msg', null, t, vi.fn(), 'crash');
    const matches = (crashOutput.textContent ?? '').match(/boom-unique-msg/g) ?? [];
    expect(matches).toHaveLength(1);
  });

  it('renderRunFailure 支持无面板时直接重跑以及重启失败/抛错回退', async () => {
    const t = messagesFor('zh').lesson;
    const output = document.createElement('div');
    const onRestarted = vi.fn();
    renderRunFailure(output, 'boom', null, t, onRestarted);
    output.querySelector<HTMLButtonElement>('[data-role="restart-lean"]')!.click();
    expect(onRestarted).toHaveBeenCalledTimes(1);

    const falsePanel = {
      restart: vi.fn(async () => false),
    } as unknown as LeanPanel;
    renderRunFailure(output, 'boom', falsePanel, t, onRestarted);
    const btnFalse = output.querySelector<HTMLButtonElement>('[data-role="restart-lean"]')!;
    btnFalse.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(btnFalse.disabled).toBe(false);
    expect(output.textContent).toContain(t.restartFailed);

    const throwPanel = {
      restart: vi.fn(async () => {
        throw new Error('nope');
      }),
    } as unknown as LeanPanel;
    renderRunFailure(output, 'boom', throwPanel, t, onRestarted);
    output.querySelector<HTMLButtonElement>('[data-role="restart-lean"]')!.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(onRestarted).toHaveBeenCalledTimes(1);
  });

  it('renderLesson 仅约束正文段落行宽，保留代码块 920px 宽幅', () => {
    const html = renderLesson('zh', 'math-divisibility');
    expect(html).toContain('<p class="mt-0 mb-4 max-w-[660px] text-[16px] leading-[1.8] text-fg">');
    expect(html).toContain('<article class="min-w-0 max-w-[920px]">');
  });

  it('renderLesson 覆盖无练习课时、多种提示形态与依赖扩展提示', () => {
    for (const locale of ['zh', 'en'] as const) {
      const lessons = lessonsFor(locale);
      for (const lesson of lessons) {
        const html = renderLesson(locale, lesson.slug);
        expect(html).toContain('data-role="lesson-grid"');
        expect(html).toContain(`/learn/${lesson.slug}`);
      }
      const noExercise = lessons.find((lesson) => !lesson.exercise);
      if (noExercise) {
        const html = renderLesson(locale, noExercise.slug);
        expect(html).not.toContain('data-role="exercise-status"');
      }
      const withRequires = lessons.find((lesson) => (lesson.requires?.length ?? 0) > 0);
      if (withRequires) {
        expect(renderLesson(locale, withRequires.slug)).toContain('Std');
      }
      const withHints = lessons.find((lesson) => (lesson.exercise?.hints?.length ?? 0) > 1);
      if (withHints) {
        expect(renderLesson(locale, withHints.slug)).toContain('data-role="progressive-hints"');
      }
    }
    expect(extractLessonGoalSteps(lessonsFor('zh')[0]!).length).toBeGreaterThan(0);
  });

  it('pickInitialGoalStepIndex 与 resolveInitialGoalAnchor 将第 1 课初始 Goal 锚定在首屏代码块 1 行 1', () => {
    expect(pickInitialGoalStepIndex([])).toBe(0);
    expect(
      pickInitialGoalStepIndex([
        { goal: 'later', codeIndex: 2, lineIndex: 0 },
        { goal: 'first', codeIndex: 0, lineIndex: 1 },
      ]),
    ).toBe(1);
    expect(resolveInitialGoalAnchor([{ goal: 'deep', codeIndex: 2, lineIndex: 0 }], true)).toEqual({
      stepIndex: 0,
      codeIndex: 0,
      lineIndex: 0,
      aboveFoldFallback: true,
    });
    expect(resolveInitialGoalAnchor([{ goal: 'deep', codeIndex: 2, lineIndex: 0 }], false)).toEqual(
      {
        stepIndex: 0,
        codeIndex: 2,
        lineIndex: 0,
        aboveFoldFallback: false,
      },
    );

    for (const locale of ['zh', 'en'] as const) {
      const t = messagesFor(locale).lesson;
      document.body.innerHTML = renderLesson(locale, 'what-is-lean');
      const panel = document.body.querySelector<HTMLElement>('[data-role="lesson-goal-panel"]')!;
      const label = document.body.querySelector<HTMLElement>(
        '[data-role="lesson-goal-step-label"]',
      )!;
      const activeLine = document.body.querySelector<HTMLElement>(
        '[data-role="code-block"] [data-active-line="true"]',
      )!;
      const activeBlock = activeLine.closest<HTMLElement>('[data-role="code-block"]')!;

      expect(panel.dataset.goalAnchor).toBe('above-fold');
      expect(label.textContent).toBe(t.goalLocation(1, 1));
      expect(activeBlock.dataset.codeIndex).toBe('0');
      expect(activeLine.dataset.codeLine).toBe('0');
    }
  });
});
