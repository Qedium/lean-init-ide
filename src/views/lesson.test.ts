import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createLeanPanel } = vi.hoisted(() => ({ createLeanPanel: vi.fn() }));

vi.mock('../components/lean-panel', () => ({ createLeanPanel }));

import type { LspDiagnostic } from '../components/lean-panel';
import { lessonsFor, messagesFor } from '../i18n';
import {
  markLessonCompleted,
  markLessonVisited,
  readCompleted,
  readProgress,
} from '../site/progress';
import { setAutoStart } from '../site/settings';
import { escapeHtml } from './html';
import {
  bindLesson,
  dropSpuriousRedeclarations,
  extractLessonGoalSteps,
  extractLiveLessonGoal,
  renderLesson,
} from './lesson';

const makePanel = () => ({
  setCode: vi.fn(),
  getCode: vi.fn(() => ''),
  focus: vi.fn(),
  isReady: vi.fn(() => true),
  start: vi.fn(async () => true),
  run: vi.fn(async (): Promise<LspDiagnostic[]> => []),
  getProgress: vi.fn(() => ({ label: '加载运行时…', kind: 'loading' as const, ratio: null })),
  restart: vi.fn(async () => true),
});

const lessonsOf = (locale: 'zh' | 'en') => lessonsFor(locale);

const diagnostic = (message: string, severity: 1 | 2 | 3 | 4 = 1): LspDiagnostic => ({
  range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
  severity,
  message,
});

const flushTick = () => new Promise((resolve) => setTimeout(resolve, 0));

const mountLesson = (slug = 'first-proof', locale: 'zh' | 'en' = 'zh', panel = makePanel()) => {
  createLeanPanel.mockReturnValue(panel);
  document.body.innerHTML = renderLesson(locale, slug);
  bindLesson(document.body, locale, slug);
  return panel;
};

const runButtonAt = (index = 0) =>
  document.body.querySelector<HTMLButtonElement>(`button[data-run-index="${index}"]`)!;

const outputAt = (index = 0) =>
  document.body.querySelector<HTMLElement>(`[data-output="${index}"]`)!;

beforeEach(() => {
  localStorage.clear();
});

describe('dropSpuriousRedeclarations', () => {
  it('过滤仅声明一次却被报重复声明的假阳性诊断', () => {
    const code =
      'theorem and_self (P Q : Prop) : P → Q → P ∧ Q := by\n  intro hp hq\n  exact ⟨hp, hq⟩';
    const kept = dropSpuriousRedeclarations(
      [diagnostic('`and_self` has already been declared')],
      code,
    );
    expect(kept).toHaveLength(0);
  });

  it('保留代码中实际重复声明的诊断', () => {
    const code = 'def answer := 1\ndef answer := 2';
    const kept = dropSpuriousRedeclarations(
      [diagnostic('`answer` has already been declared')],
      code,
    );
    expect(kept).toHaveLength(1);
  });

  it('保留其他非重复声明诊断', () => {
    const list = [diagnostic('类型不匹配'), diagnostic('`x` has already been declared')];
    expect(dropSpuriousRedeclarations(list, 'def x := 1')).toHaveLength(1);
  });
});

describe('extractLessonGoalSteps', () => {
  it('合并缩进续行、冒号引导行与目标行', () => {
    const steps = extractLessonGoalSteps({
      slug: 'demo',
      navTitle: 'Demo',
      title: 'Demo',
      lead: 'Lead',
      blocks: [
        {
          kind: 'goal',
          text: '0 + a = a：\nzero 分支：⊢ 0 + 0 = 0\nsucc 分支：ih : 0 + a = a\n目标：⊢ 0 + succ a = succ a\n        = succ (0 + a)',
        },
      ],
    });
    expect(steps).toEqual([
      '0 + a = a：\nzero 分支：⊢ 0 + 0 = 0',
      'succ 分支：ih : 0 + a = a\n目标：⊢ 0 + succ a = succ a\n= succ (0 + a)',
    ]);
  });
});

describe('extractLiveLessonGoal', () => {
  it('仅在存在未解决目标或证明通过时返回实时 Goal', () => {
    expect(
      extractLiveLessonGoal(
        [diagnostic('unsolved goals\nh : P\n⊢ Q')],
        'theorem t : Q := by sorry',
        'done',
      ),
    ).toBe('unsolved goals\nh : P\n⊢ Q');
    expect(extractLiveLessonGoal([], 'theorem t : True := trivial', 'done')).toBe('done');
    expect(extractLiveLessonGoal([], '#eval 1 + 1', 'done')).toBeNull();
    expect(
      extractLiveLessonGoal([diagnostic('type mismatch')], 'theorem t : True := 1', 'done'),
    ).toBeNull();
  });
});

describe('renderLesson', () => {
  it('目录列出全部课时并标记当前页面', () => {
    const lessons = lessonsOf('zh');
    const html = renderLesson('zh', lessons[1]!.slug);

    for (const lesson of lessons) {
      expect(html).toContain(`href="/zh/learn/${lesson.slug}"`);
    }
    expect(html).toContain('aria-current="page"');
  });

  it('只渲染当前课时的代码块并为每块配对输出容器', () => {
    for (const lesson of lessonsOf('zh')) {
      const expected = lesson.blocks.filter((block) => block.kind === 'code').length;
      const html = renderLesson('zh', lesson.slug);

      expect((html.match(/data-role="code-block"/g) ?? []).length, lesson.slug).toBe(expected);
      expect((html.match(/data-output="/g) ?? []).length, lesson.slug).toBe(expected);
    }
  });

  it('渲染 Goal 旁白与练习折叠提示', () => {
    const html = renderLesson('zh', 'induction');
    const t = messagesFor('zh').lesson;

    expect(html).toContain(t.goalLabel);
    expect(html).toContain('⊢ a + b = b + a');
    expect(html).toContain('为什么 0 + a = a 不能 rfl？');
    expect(html).toContain(t.hintLabel);
  });

  it('将正文段落中的反引号渲染为行内 code 标签', () => {
    const lesson = lessonsOf('zh').find((item) => item.slug === 'what-is-lean')!;
    const paragraph = lesson.blocks.find(
      (block): block is { kind: 'p'; text: string } =>
        block.kind === 'p' && /`[^`\n]+`/.test(block.text),
    );
    expect(paragraph).toBeDefined();
    const token = /`([^`\n]+)`/.exec(paragraph!.text)![1]!;
    const html = renderLesson('zh', lesson.slug);

    expect(html).toContain(
      'class="rounded bg-panel-soft px-1 py-0.5 font-mono text-[0.92em] leading-normal text-fg"',
    );
    expect(html).toContain(`>${escapeHtml(token)}</code>`);
    expect(html).not.toContain(`\`${token}\``);
  });

  it('将练习说明中的反引号渲染为行内 code 标签', () => {
    const lesson = lessonsOf('zh').find((item) => item.exercise?.body.includes('`'));
    expect(lesson).toBeDefined();

    const html = renderLesson('zh', lesson!.slug);
    expect(html).not.toContain('`sorry`');
    expect(html).toContain('>sorry</code>');
  });

  it('窄屏目录将全部课时折叠进可展开的 details', () => {
    const lessons = lessonsOf('zh');
    const html = renderLesson('zh', lessons[1]!.slug);

    expect(html).toContain('<details');
    expect(html).toContain('group-open:rotate-180');
    for (const lesson of lessons) {
      expect(html).toContain(`href="/zh/learn/${lesson.slug}"`);
    }
  });

  it('无效 slug 回退到第一节课时', () => {
    const first = lessonsOf('zh')[0]!;
    const html = renderLesson('zh', 'no-such-lesson');

    expect(html).toContain(first.title);
    expect(html).toContain(first.lead);
  });

  it('按路径分组目录并渲染数学与工程课的标题代码、前置知识与渐进提示', () => {
    const html = renderLesson('zh', 'math-divisibility');
    expect(html).toContain(messagesFor('zh').lesson.tracks.math.title);
    expect(html).toContain('href="/zh/learn/math-sets"');
    expect(html).toContain('href="/zh/learn/math-mathlib"');
    expect(html).toContain('<code class=');
    expect(html).not.toContain('`2 ∣ 6`');

    const boundsHtml = renderLesson('zh', 'eng-array-bounds');
    expect(boundsHtml).not.toContain('`i &lt; arr.size`');
    expect(boundsHtml).toContain('i &lt; arr.size</code>');
    expect(boundsHtml).toContain('data-role="lesson-prerequisites"');
    expect(boundsHtml).toContain('href="/zh/reference"');
    expect(boundsHtml).toContain('data-role="progressive-hints"');
  });

  it('首节省略上一篇链接，末节省略下一篇链接', () => {
    const lessonMsgs = messagesFor('zh').lesson;
    const lessons = lessonsOf('zh');

    const first = renderLesson('zh', lessons[0]!.slug);
    expect(first).toContain(lessonMsgs.next);
    expect(first).not.toContain(lessonMsgs.prev);

    const last = renderLesson('zh', lessons.at(-1)!.slug);
    expect(last).toContain(lessonMsgs.prev);
    expect(last).not.toContain(lessonMsgs.next);
  });

  it('练习区渲染携带课时 slug 的 Playground 跳转链接', () => {
    const lesson = lessonsOf('zh').find((item) => item.exercise);
    expect(lesson).toBeDefined();

    const html = renderLesson('zh', lesson!.slug);
    expect(html).toContain(`href="/zh/playground?lesson=${lesson!.slug}"`);
  });

  it('底部反馈入口携带当前课时上下文并指向对应 Issue 模板', () => {
    const html = renderLesson('zh', 'connectives');
    const body = encodeURIComponent('Lesson: connectives\nPath: /zh/learn/connectives\n\n');

    expect(html).toContain('issues/new?template=clarity-gap.yml');
    expect(html).toContain('issues/new?template=lesson-bug.yml');
    expect(html).toContain(body);
    expect(html).toContain(messagesFor('zh').lesson.feedbackClarity);
    expect(html).toContain(messagesFor('zh').lesson.feedbackBug);
  });

  it('所有中英文课时均渲染轻量 Goal 面板与隐藏 runner，而不渲染内嵌编辑器栏', () => {
    for (const locale of ['zh', 'en'] as const) {
      for (const lesson of lessonsOf(locale)) {
        const html = renderLesson(locale, lesson.slug);
        expect(html, `${locale}:${lesson.slug}`).not.toContain('data-role="lean-panel"');
        expect(html, `${locale}:${lesson.slug}`).toContain('data-role="runner"');
        expect(html, `${locale}:${lesson.slug}`).toContain('data-role="lesson-goal-panel"');
        expect(html, `${locale}:${lesson.slug}`).toContain('data-role="lesson-goal-text"');
      }
    }
  });

  it('隐藏的 runner 容器标记 aria-hidden 与 inert 以避免键盘焦点误入', () => {
    document.body.innerHTML = renderLesson('en', 'what-is-lean');
    const runner = document.body.querySelector<HTMLElement>('[data-role="runner"]')!;
    expect(runner.getAttribute('aria-hidden')).toBe('true');
    expect(runner.hasAttribute('inert')).toBe(true);
  });
});

describe('bindLesson', () => {
  beforeEach(() => {
    createLeanPanel.mockReset();
    createLeanPanel.mockReturnValue(makePanel());
  });

  describe('进度与目录状态', () => {
    it('进入课程记录已读进度，但未完成时目录不显示完成标记', () => {
      markLessonVisited('first-proof');
      mountLesson('implication');

      const seen = document.body.querySelector<HTMLAnchorElement>(
        '[data-lesson-slug="first-proof"]',
      );
      expect(seen?.textContent).not.toContain('○');
      expect(seen?.querySelector('span')).toBeNull();
      expect(readProgress().has('implication')).toBe(true);
    });

    it('已完成课时在目录中展示实心勾并更新顶部进度计数', () => {
      markLessonCompleted('first-proof');
      mountLesson('implication');

      const t = messagesFor('zh').lesson;
      const done = document.body.querySelector<HTMLAnchorElement>(
        '[data-lesson-slug="first-proof"]',
      );
      expect(done?.textContent).toContain('✓');
      expect(done?.querySelector('span')?.title).toBe(t.completedLabel);
      expect(readCompleted().has('first-proof')).toBe(true);
      expect(document.body.querySelector('[data-role="toc-progress"]')?.textContent).toBe(
        t.completedCount(1, lessonsOf('zh').length),
      );
    });

    it('练习区状态在未完成时展示提示文案，完成后切换为已完成徽章', () => {
      mountLesson('first-proof');

      const t = messagesFor('zh').lesson;
      const status = document.body.querySelector<HTMLElement>('[data-role="exercise-status"]');
      expect(status?.textContent).toBe(t.exerciseCompletionHint);

      markLessonCompleted('first-proof');
      mountLesson('first-proof');

      const done = document.body.querySelector<HTMLElement>('[data-role="exercise-status"]');
      expect(done?.textContent).toContain('✓');
      expect(done?.textContent).toContain(t.completedLabel);
    });
  });

  describe('runner 挂载策略', () => {
    it('开启自动启动偏好时以紧凑变体与空初始代码挂载隐藏 runner', async () => {
      setAutoStart(true);
      try {
        mountLesson('first-proof');
        await flushTick();

        expect(createLeanPanel).toHaveBeenCalledTimes(1);
        const [, options] = createLeanPanel.mock.calls[0] as [
          HTMLElement,
          { variant: string; code: string; locale: string },
        ];
        expect(options.variant).toBe('compact');
        expect(options.locale).toBe('zh');
        // 预置代码会被语言服务器先声明一次，用户点同一块时就变成重复声明。
        expect(options.code).toBe('');
      } finally {
        setAutoStart(false);
      }
    });

    it('默认未开启自动启动偏好时不主动挂载隐藏 runner', async () => {
      setAutoStart(false);
      mountLesson('first-proof');
      await flushTick();

      expect(createLeanPanel).not.toHaveBeenCalled();
    });

    it('低内存设备上延迟挂载 runner，直到首次点击运行才按需启动并复用实例', async () => {
      Object.defineProperty(navigator, 'deviceMemory', { value: 2, configurable: true });
      try {
        const panel = makePanel();
        panel.isReady.mockReturnValue(false);
        panel.run.mockResolvedValue([]);
        mountLesson('first-proof', 'zh', panel);

        await flushTick();
        expect(createLeanPanel).not.toHaveBeenCalled();

        const first = runButtonAt(0);
        first.click();
        const output = outputAt(0);
        expect(output.hidden).toBe(false);
        expect(output.textContent).toContain(messagesFor('zh').playground.statusLoading);
        expect(first.disabled).toBe(true);

        await flushTick();
        expect(createLeanPanel).toHaveBeenCalledTimes(1);
        expect(panel.start).toHaveBeenCalledTimes(1);
        expect(panel.run).toHaveBeenCalledTimes(1);
        expect(first.disabled).toBe(false);

        runButtonAt(1).click();
        await flushTick();
        expect(createLeanPanel).toHaveBeenCalledTimes(1);
        expect(panel.run).toHaveBeenCalledTimes(2);
      } finally {
        delete (navigator as { deviceMemory?: number }).deviceMemory;
      }
    });

    it('缺少 runner 挂载点时安全退出', () => {
      document.body.innerHTML = '<div></div>';

      bindLesson(document.body, 'zh');

      expect(createLeanPanel).not.toHaveBeenCalled();
    });
  });

  describe('代码块执行与异常恢复', () => {
    it('点击运行提交对应代码块并将诊断渲染到输出区', async () => {
      const panel = makePanel();
      panel.run.mockResolvedValue([
        {
          range: { start: { line: 0, character: 2 }, end: { line: 0, character: 6 } },
          severity: 1,
          message: '类型不匹配',
        },
      ]);
      mountLesson('first-proof', 'zh', panel);

      const button = runButtonAt(0);
      expect(button).not.toBeNull();
      button.click();
      await flushTick();

      expect(panel.start).not.toHaveBeenCalled();
      expect(panel.run).toHaveBeenCalledTimes(1);
      const output = outputAt(0);
      expect(output.hidden).toBe(false);
      expect(output.innerHTML).toContain('类型不匹配');
    });

    it('普通代码块无诊断输出时展示无输出提示', async () => {
      const panel = makePanel();
      panel.run.mockResolvedValue([]);
      mountLesson('first-proof', 'zh', panel);

      runButtonAt(0).click();
      await flushTick();

      expect(outputAt(0).textContent).toContain(messagesFor('zh').lesson.noOutput);
    });

    it('证明类代码块无报错时展示「证明通过」而非空输出', async () => {
      const panel = makePanel();
      panel.run.mockResolvedValue([]);
      mountLesson('implication', 'zh', panel);

      runButtonAt(0).click();
      await flushTick();

      const output = outputAt(0);
      expect(output.textContent).toContain(messagesFor('zh').lesson.proofAccepted);
      expect(output.textContent).not.toContain(messagesFor('zh').lesson.noOutput);
    });

    it('运行期间展示进度条与耗时并禁用全部运行按钮，完成后恢复', async () => {
      const panel = makePanel();
      let finish!: (list: LspDiagnostic[]) => void;
      panel.run.mockReturnValue(
        new Promise<LspDiagnostic[]>((resolve) => {
          finish = resolve;
        }),
      );
      mountLesson('first-proof', 'zh', panel);

      const button = runButtonAt(0);
      button.click();

      const output = outputAt(0);
      expect(output.querySelector('[data-role="run-progress"]')).not.toBeNull();
      expect(output.textContent).toContain(messagesFor('zh').playground.statusLoading);
      expect(output.textContent).toContain('0.0s');
      expect(button.disabled).toBe(true);
      expect(runButtonAt(1).disabled).toBe(true);

      await flushTick();
      const options = createLeanPanel.mock.calls[0]?.[1] as {
        onProgress?: (progress: { label: string; kind: string; ratio: number | null }) => void;
      };
      options.onProgress?.({ label: '12.3 / 136.4 MB', kind: 'loading', ratio: 0.5 });
      expect(output.textContent).toContain('12.3 / 136.4 MB');
      expect(output.querySelector<HTMLElement>('[data-role="run-bar"]')!.style.width).toBe('50%');

      finish([]);
      await flushTick();

      expect(output.querySelector('[data-role="run-progress"]')).toBeNull();
      expect(output.textContent).toContain(messagesFor('zh').lesson.noOutput);
      expect(button.disabled).toBe(false);
    });

    it('运行失败时渲染重启按钮，重启成功后自动重跑当前代码块', async () => {
      const panel = makePanel();
      panel.run.mockRejectedValueOnce(new Error('Lean pthread failed')).mockResolvedValueOnce([]);
      panel.restart.mockResolvedValueOnce(true);
      mountLesson('first-proof', 'zh', panel);

      runButtonAt(0).click();
      await flushTick();

      const output = outputAt(0);
      expect(output.textContent).toContain(messagesFor('zh').lesson.runCrashed);
      const restart = output.querySelector<HTMLButtonElement>('[data-role="restart-lean"]');
      expect(restart).not.toBeNull();

      restart!.click();
      await flushTick();
      await flushTick();
      expect(panel.restart).toHaveBeenCalledTimes(1);
      expect(panel.run).toHaveBeenCalledTimes(2);
      expect(output.textContent).toContain(messagesFor('zh').lesson.noOutput);
    });

    it('重启返回 false 或抛错时恢复按钮并提示重启失败', async () => {
      const panel = makePanel();
      panel.run.mockRejectedValue(new Error('Lean worker crashed'));
      panel.restart.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('boom'));
      mountLesson('first-proof', 'zh', panel);

      runButtonAt(0).click();
      await flushTick();

      const output = outputAt(0);
      const restart = output.querySelector<HTMLButtonElement>('[data-role="restart-lean"]')!;
      restart.click();
      await flushTick();
      expect(restart.disabled).toBe(false);
      expect(output.textContent).toContain(messagesFor('zh').lesson.restartFailed);

      restart.click();
      await flushTick();
      expect(restart.disabled).toBe(false);
      expect(output.textContent).toContain(messagesFor('zh').lesson.restartFailed);
    });

    it('编辑器分片加载失败时渲染错误卡片并支持就地重试', async () => {
      const panel = makePanel();
      panel.run.mockResolvedValueOnce([]);
      createLeanPanel
        .mockImplementationOnce(() => {
          throw new Error('Failed to fetch dynamically imported module');
        })
        .mockReturnValueOnce(panel);
      document.body.innerHTML = renderLesson('zh', 'first-proof');
      bindLesson(document.body, 'zh', 'first-proof');

      runButtonAt(0).click();
      await flushTick();

      const output = outputAt(0);
      expect(output.textContent).toContain(messagesFor('zh').lesson.runCrashed);
      expect(output.textContent).toContain('Failed to fetch dynamically imported module');
      const retry = output.querySelector<HTMLButtonElement>('[data-role="restart-lean"]')!;
      retry.click();
      await flushTick();
      expect(panel.run).toHaveBeenCalledTimes(1);
      expect(output.textContent).toContain(messagesFor('zh').lesson.noOutput);
    });
  });

  describe('Goal 面板演练与实时同步', () => {
    it('支持步骤前后演练、运行后切换实时 Goal 并可重置回步骤演示', async () => {
      const panel = makePanel();
      panel.run
        .mockResolvedValueOnce([diagnostic('unsolved goals\nh : P\n⊢ P')])
        .mockResolvedValueOnce([]);
      mountLesson('implication', 'zh', panel);

      const t = messagesFor('zh').lesson;
      const textEl = document.body.querySelector<HTMLElement>('[data-role="lesson-goal-text"]')!;
      const badgeEl = document.body.querySelector<HTMLElement>('[data-role="lesson-goal-badge"]')!;
      const prevBtn = document.body.querySelector<HTMLButtonElement>(
        '[data-role="lesson-goal-prev"]',
      )!;
      const nextBtn = document.body.querySelector<HTMLButtonElement>(
        '[data-role="lesson-goal-next"]',
      )!;
      const resetBtn = document.body.querySelector<HTMLButtonElement>(
        '[data-role="lesson-goal-reset"]',
      )!;

      const firstStep = textEl.textContent;
      expect(prevBtn.disabled).toBe(true);
      expect(nextBtn.disabled).toBe(false);

      nextBtn.click();
      expect(textEl.textContent).not.toBe(firstStep);
      expect(prevBtn.disabled).toBe(false);

      prevBtn.click();
      expect(textEl.textContent).toBe(firstStep);

      runButtonAt(0).click();
      await flushTick();
      expect(badgeEl.textContent).toBe(t.goalLive);
      expect(textEl.textContent).toContain('⊢ P');
      expect(resetBtn.hidden).toBe(false);

      resetBtn.click();
      expect(textEl.textContent).toBe(firstStep);
      expect(resetBtn.hidden).toBe(true);

      runButtonAt(0).click();
      await flushTick();
      expect(badgeEl.textContent).toBe(t.goalLive);
      expect(textEl.textContent).toBe(t.goalNoRemaining);
    });

    it('Goal 步骤切换高亮左侧代码行，点击关联代码行同步跳回对应步骤', () => {
      mountLesson('implication');

      const goalPanel = document.body.querySelector<HTMLElement>(
        '[data-role="lesson-goal-panel"]',
      )!;
      const locEl = document.body.querySelector<HTMLElement>(
        '[data-role="lesson-goal-step-label"]',
      )!;
      const nextBtn = document.body.querySelector<HTMLButtonElement>(
        '[data-role="lesson-goal-next"]',
      )!;

      const initialActive = document.body.querySelector<HTMLElement>(
        '[data-role="code-block"] [data-active-line="true"]',
      );
      expect(initialActive).not.toBeNull();
      expect(locEl.hidden).toBe(false);

      nextBtn.click();
      expect(goalPanel.dataset.goalStep).toBe('1');
      const secondActive = document.body.querySelector<HTMLElement>(
        '[data-role="code-block"] [data-active-line="true"]',
      );
      expect(secondActive).not.toBe(initialActive);

      const linkedLines = Array.from(
        document.body.querySelectorAll<HTMLElement>('[data-role="code-block"] [data-step-index]'),
      );
      expect(linkedLines.length).toBeGreaterThan(1);
      const firstLinked = linkedLines[0]!;
      firstLinked.click();
      expect(goalPanel.dataset.goalStep).toBe(firstLinked.dataset.stepIndex);
      expect(firstLinked.dataset.activeLine).toBe('true');
    });

    it('Goal 面板步骤说明在初始渲染与步进切换时均将反引号渲染为行内 code', () => {
      mountLesson('first-proof');

      const noteEl = document.body.querySelector<HTMLElement>('[data-role="lesson-goal-note"]')!;
      const nextBtn = document.body.querySelector<HTMLButtonElement>(
        '[data-role="lesson-goal-next"]',
      )!;

      expect(noteEl.hidden).toBe(false);
      expect(Array.from(noteEl.querySelectorAll('code')).map((el) => el.textContent)).toEqual([
        'hp : P',
        '⊢',
      ]);
      expect(noteEl.textContent).not.toContain('`');

      nextBtn.click();
      expect(Array.from(noteEl.querySelectorAll('code')).map((el) => el.textContent)).toEqual([
        'exact hp',
      ]);
      expect(noteEl.textContent).not.toContain('`');
    });

    it('运行期间显示 Checking 状态，完成后按诊断分别展示输出与错误态', async () => {
      let finish!: (list: LspDiagnostic[]) => void;
      const panel = makePanel();
      panel.run
        .mockImplementationOnce(
          () =>
            new Promise<LspDiagnostic[]>((resolve) => {
              finish = resolve;
            }),
        )
        .mockResolvedValueOnce([diagnostic('type mismatch')])
        .mockResolvedValueOnce([diagnostic('2', 3)]);
      mountLesson('first-proof', 'zh', panel);

      const t = messagesFor('zh').lesson;
      const badgeEl = document.body.querySelector<HTMLElement>('[data-role="lesson-goal-badge"]')!;
      const textEl = document.body.querySelector<HTMLElement>('[data-role="lesson-goal-text"]')!;
      const runBtn = runButtonAt(0);

      runBtn.click();
      expect(badgeEl.textContent).toBe(t.goalLive);
      expect(textEl.textContent).toBe(t.goalChecking);
      await flushTick();

      finish([]);
      await flushTick();
      expect(badgeEl.textContent).toBe(t.goalOutput);

      runBtn.click();
      await flushTick();
      expect(badgeEl.textContent).toBe(t.goalError);
      expect(textEl.textContent).toContain('type mismatch');

      runBtn.click();
      await flushTick();
      expect(badgeEl.textContent).toBe(t.goalOutput);
      expect(textEl.textContent).toContain('2');
    });
  });
});
