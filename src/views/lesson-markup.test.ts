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

describe('pickLesson 与 looksLikeProof', () => {
  it('pickLesson 在 slug 缺失或无效时回退到首页课时', () => {
    const page: LessonPage = {
      slug: 'a',
      navTitle: 'A',
      title: 'A',
      lead: 'L',
      blocks: [],
    };
    expect(pickLesson([page], 'missing')).toEqual({ page, index: 0 });
    expect(pickLesson([page], 'a').index).toBe(0);
    expect(pickLesson([page]).index).toBe(0);
  });

  it('looksLikeProof 仅识别顶层 theorem/lemma/example 语句', () => {
    expect(looksLikeProof('lemma foo : True := trivial')).toBe(true);
    expect(looksLikeProof('  theorem t : True := trivial')).toBe(true);
    expect(looksLikeProof('example : True := trivial')).toBe(true);
    expect(looksLikeProof('#eval 1')).toBe(false);
    expect(looksLikeProof('def x := theorem')).toBe(false);
  });
});

describe('dropSpuriousRedeclarations', () => {
  it('仅过滤代码中只出现一次的重复声明诊断', () => {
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
  });

  it('带撇号（primed）标识符边界：真重复保留，单次出现或前缀相似名过滤', () => {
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

  it('空代码、空诊断列表与无匹配文本时保持稳定过滤', () => {
    expect(dropSpuriousRedeclarations([], 'def a := 1')).toEqual([]);
    expect(dropSpuriousRedeclarations([diagnostic('`dup` has already been declared')], '')).toEqual(
      [],
    );
    expect(
      dropSpuriousRedeclarations([diagnostic('`dup` has already been declared')], 'def a := 1'),
    ).toEqual([]);
    expect(
      dropSpuriousRedeclarations([diagnostic('unrelated error `dup`')], 'def dup := 1'),
    ).toHaveLength(1);
  });
});

describe('extractLiveLessonGoal 与 resolveLiveLessonGoalPanelState', () => {
  it('extractLiveLessonGoal 区分完成态、未解决目标与无关诊断', () => {
    expect(
      extractLiveLessonGoal([diagnostic('⊢ P', 2)], 'theorem t : True := trivial', 'Done'),
    ).toBe('Done');
    expect(extractLiveLessonGoal([diagnostic('unsolved goals\n⊢ P', 1)], '#eval 1', 'Done')).toBe(
      'unsolved goals\n⊢ P',
    );
    expect(extractLiveLessonGoal([diagnostic('some error', 1)], '#eval 1', 'Done')).toBeNull();
    expect(extractLiveLessonGoal([], '#eval 1', 'Done')).toBeNull();
  });

  it('resolveLiveLessonGoalPanelState 区分实时/完成/错误/输出态', () => {
    const labels = {
      goalLive: 'Live',
      goalNoRemaining: 'Done',
      goalError: 'Error',
      goalOutput: 'Output',
      noOutput: 'Empty',
    };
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

  it('formatGoalPanelDiagnostics 归一化非法位置并保留原始诊断文本', () => {
    const labels = {
      goalLive: 'Live',
      goalNoRemaining: 'Done',
      goalError: 'Error',
      goalOutput: 'Output',
      noOutput: 'Empty',
    };
    const state = resolveLiveLessonGoalPanelState(
      [
        {
          range: {
            start: { line: -1, character: Number.NaN },
            end: { line: 0, character: 0 },
          },
          severity: 2,
          message: '  <b>warn</b>  ',
        },
        {
          range: {
            start: { line: 2.9, character: 4.2 },
            end: { line: 3, character: 5 },
          },
          severity: 3,
          message: 'info',
        },
      ],
      '#eval 1',
      labels,
    );
    expect(state).toEqual({
      badge: 'Output',
      text: '1:1 <b>warn</b>\n\n3:5 info',
      tone: 'info',
    });
  });
});

describe('codeLineClass / goalTextBoxClass / goalBadgeClass', () => {
  it('按链接、激活状态与语气返回对应样式类', () => {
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
  });
});

describe('formatElapsed', () => {
  it('将毫秒格式化为秒或分秒', () => {
    expect(formatElapsed(30_000)).toBe('30.0s');
    expect(formatElapsed(59_999)).toBe('60.0s');
    expect(formatElapsed(60_000)).toBe('1m 00s');
    expect(formatElapsed(125_000)).toBe('2m 05s');
    expect(formatElapsed(3_600_000)).toBe('60m 00s');
  });

  it('对负值、零与非有限数统一返回 0.0s', () => {
    expect(formatElapsed(0)).toBe('0.0s');
    expect(formatElapsed(-1)).toBe('0.0s');
    expect(formatElapsed(Number.NaN)).toBe('0.0s');
    expect(formatElapsed(Number.POSITIVE_INFINITY)).toBe('0.0s');
    expect(formatElapsed(Number.NEGATIVE_INFINITY)).toBe('0.0s');
  });
});

describe('renderRunProgress', () => {
  it('待定、零比例与 NaN 使用不确定进度条', () => {
    for (const ratio of [null, 0, -0.5, Number.NaN]) {
      const html = renderRunProgress('loading', ratio);
      expect(html).toContain('run-bar-indeterminate');
      expect(html).not.toContain('style="width:');
    }
  });

  it('将比例钳位到 [0, 100%] 并转义标签文本', () => {
    expect(renderRunProgress('loading', 0.25)).toContain('style="width:25.0%"');
    expect(renderRunProgress('loading', 1.5)).toContain('width:100.0%');
    expect(renderRunProgress('loading', Number.POSITIVE_INFINITY)).toContain('width:100.0%');
    expect(renderRunProgress('<b>load</b>', 0.5)).toContain('&lt;b&gt;load&lt;/b&gt;');
  });
});

describe('paintRunBar', () => {
  it('非正数、NaN 与 null 绘制不确定态', () => {
    const bar = document.createElement('div');
    bar.classList.add('bg-accent');
    for (const ratio of [null, 0, -1, Number.NaN]) {
      paintRunBar(bar, ratio);
      expect(bar.classList.contains('run-bar-indeterminate')).toBe(true);
      expect(bar.classList.contains('bg-accent')).toBe(false);
      expect(bar.style.width).toBe('');
    }
  });

  it('正比例绘制确定态并钳位在 100% 以内', () => {
    const bar = document.createElement('div');
    paintRunBar(bar, 0.5);
    expect(bar.classList.contains('run-bar-indeterminate')).toBe(false);
    expect(bar.classList.contains('bg-accent')).toBe(true);
    expect(bar.style.width).toBe('50%');
    paintRunBar(bar, 2);
    expect(bar.style.width).toBe('100%');
    paintRunBar(bar, Number.POSITIVE_INFINITY);
    expect(bar.style.width).toBe('100%');
  });
});

describe('renderOutput', () => {
  it('空列表展示转义后的空态标签', () => {
    const output = document.createElement('div');
    renderOutput(output, [], '<em>empty</em>');
    expect(output.textContent).toBe('<em>empty</em>');
    expect(output.querySelector('em')).toBeNull();
  });

  it('按严重级别渲染诊断并转义消息中的 HTML', () => {
    const output = document.createElement('div');
    renderOutput(
      output,
      [
        diagnostic('<img src=x onerror=alert(1)>', 1),
        diagnostic('warn', 2),
        diagnostic('info', 3),
        diagnostic('unknown'),
      ],
      'empty',
    );
    expect(output.innerHTML).toContain('text-err');
    expect(output.innerHTML).toContain('text-warn');
    expect(output.innerHTML).toContain('text-muted');
    expect(output.querySelectorAll('p')).toHaveLength(4);
    expect(output.querySelector('img')).toBeNull();
    expect(output.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('将负数、NaN 与非有限诊断位置归一化为 1:1', () => {
    const output = document.createElement('div');
    renderOutput(
      output,
      [
        {
          range: {
            start: { line: -2, character: 5 },
            end: { line: 0, character: 0 },
          },
          message: 'negative-line',
        },
        {
          range: {
            start: { line: Number.NaN, character: Number.POSITIVE_INFINITY },
            end: { line: 0, character: 0 },
          },
          message: 'non-finite',
        },
      ],
      'empty',
    );
    const positions = Array.from(output.querySelectorAll('p > span')).map(
      (node) => node.textContent,
    );
    expect(positions).toEqual(['1:6', '1:1']);
  });
});

describe('classifyLessonRunFailure', () => {
  it('区分离线、非隔离兼容态与真实崩溃', () => {
    expect(classifyLessonRunFailure('TypeError: Failed to fetch', { online: false })).toBe(
      'offline',
    );
    expect(classifyLessonRunFailure('Lean LSP requires SharedArrayBuffer')).toBe('compatibility');
    expect(classifyLessonRunFailure('boom', { runtimeSupported: false })).toBe('compatibility');
    expect(classifyLessonRunFailure('boom', { online: true })).toBe('crash');
    expect(classifyLessonRunFailure('request timed out', { online: true })).toBe('offline');
  });
});

describe('renderRunFailure', () => {
  it('区分离线、非隔离兼容态与真实崩溃文案', () => {
    const t = messagesFor('zh').lesson;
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

  it('崩溃消息中的 HTML 字符以纯文本保留', () => {
    const t = messagesFor('zh').lesson;
    const output = document.createElement('div');
    const message = '<img src=x onerror=alert(1)> & <script>bad()</script>';
    renderRunFailure(output, message, null, t, vi.fn(), 'crash');
    expect(output.querySelector('img')).toBeNull();
    expect(output.querySelector('script')).toBeNull();
    expect(output.textContent).toContain(message);
  });

  it('支持无面板时直接重跑以及重启失败/抛错回退', async () => {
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

  it('面板重启成功后回调节点且不显示失败文案', async () => {
    const t = messagesFor('zh').lesson;
    const output = document.createElement('div');
    const onRestarted = vi.fn();
    const okPanel = {
      restart: vi.fn(async () => true),
    } as unknown as LeanPanel;
    renderRunFailure(output, 'boom', okPanel, t, onRestarted);
    output.querySelector<HTMLButtonElement>('[data-role="restart-lean"]')!.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(onRestarted).toHaveBeenCalledTimes(1);
    expect(output.textContent).not.toContain(t.restartFailed);
  });
});

describe('renderLesson', () => {
  it('仅约束正文段落行宽，保留代码块 920px 宽幅', () => {
    const html = renderLesson('zh', 'math-divisibility');
    expect(html).toContain('<p class="mt-0 mb-4 max-w-[660px] text-[16px] leading-[1.8] text-fg">');
    expect(html).toContain('<article class="min-w-0 max-w-[920px]">');
  });

  it('覆盖无练习课时、多种提示形态与依赖扩展提示', () => {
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
});

describe('pickInitialGoalStepIndex 与 resolveInitialGoalAnchor', () => {
  it('将第 1 课初始 Goal 锚定在首屏代码块 1 行 1', () => {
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

  it('空步骤列表与未绑定代码块步骤返回安全默认锚点', () => {
    expect(resolveInitialGoalAnchor([], true)).toEqual({
      stepIndex: 0,
      codeIndex: null,
      lineIndex: null,
      aboveFoldFallback: false,
    });
    expect(
      pickInitialGoalStepIndex([
        { goal: 'only', codeIndex: 2, lineIndex: 0 },
        { goal: 'earliest', codeIndex: 1, lineIndex: 3 },
      ]),
    ).toBe(1);
  });
});
