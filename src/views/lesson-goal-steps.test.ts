import { describe, expect, it } from 'vitest';

import { lessonsFor, messagesFor } from '../i18n';
import type { LessonPage } from '../i18n/types';
import { bindLessonGoalPanel } from './lesson-goal-controller';
import { extractStructuredGoalSteps, formatGoalStepText } from './lesson-goal-steps';

describe('extractStructuredGoalSteps', () => {
  it('将说明行归入当前步骤的 note 而不拆成伪步骤', () => {
    const page: LessonPage = {
      slug: 'demo',
      navTitle: 'Demo',
      title: 'Demo',
      lead: 'Lead',
      blocks: [
        {
          kind: 'code',
          code: 'theorem imp_id (P : Prop) : P → P := by\n  intro hp\n  exact hp',
        },
        {
          kind: 'goal',
          text: [
            '证明开始：⊢ P → P',
            '说明：此时还没拆开前提，整个蕴含式都在目标里。',
            '执行 intro hp：',
            '  hp : P',
            '  ⊢ P',
            '说明：intro 把左边的 P 收进上下文作为假设 hp。',
            '执行 exact hp：没有剩余目标',
          ].join('\n'),
        },
      ],
    };

    const steps = extractStructuredGoalSteps(page);
    expect(steps).toEqual([
      {
        goal: '证明开始：⊢ P → P',
        note: '此时还没拆开前提，整个蕴含式都在目标里。',
        codeIndex: 0,
        lineIndex: 0,
      },
      {
        goal: '执行 intro hp：\nhp : P\n⊢ P',
        note: 'intro 把左边的 P 收进上下文作为假设 hp。',
        codeIndex: 0,
        lineIndex: 1,
      },
      {
        goal: '执行 exact hp：没有剩余目标',
        codeIndex: 0,
        lineIndex: 2,
      },
    ]);

    expect(formatGoalStepText(steps[0]!)).toBe(
      '证明开始：⊢ P → P\n此时还没拆开前提，整个蕴含式都在目标里。',
    );
  });

  it('当 goal 块直接位于目标代码块之前时，优先绑定到紧随其后的代码块', () => {
    const lessons = lessonsFor('zh');
    const hashmapLesson = lessons.find((lesson) => lesson.slug === 'eng-hashmap');
    expect(hashmapLesson).toBeDefined();

    const steps = extractStructuredGoalSteps(hashmapLesson!);
    const lookupStep = steps.find((step) => step.goal.includes('(m.insert k v)[k]? = some v'));
    const memStep = steps.find((step) => step.goal.includes('k ∈ m.insert k v'));

    expect(lookupStep?.codeIndex).toBe(2);
    expect(memStep?.codeIndex).toBe(3);
  });

  it('空行后的解释性段落自动并入上一步 note，而不会把空行后的新步骤Header吞掉', () => {
    for (const locale of ['zh', 'en'] as const) {
      const lessons = lessonsFor(locale);
      const intro = lessons.find((lesson) => lesson.slug === 'what-is-lean')!;
      const introSteps = extractStructuredGoalSteps(intro);
      expect(introSteps.length, `${locale}:what-is-lean`).toBe(2);
      expect(introSteps[1]?.note).toBeTruthy();

      const induction = lessons.find((lesson) => lesson.slug === 'induction')!;
      const indSteps = extractStructuredGoalSteps(induction);
      expect(indSteps.some((step) => step.goal.includes('0 + 0 = 0'))).toBe(true);
      expect(indSteps.some((step) => step.goal.includes('0 + succ a = succ a'))).toBe(true);
    }
  });

  it('为所有中英文课程提取有效步骤并映射到合法代码行号', () => {
    for (const locale of ['zh', 'en'] as const) {
      for (const lesson of lessonsFor(locale)) {
        const codeBlocks = lesson.blocks.flatMap((block) =>
          block.kind === 'code' ? [block.code] : [],
        );
        const steps = extractStructuredGoalSteps(lesson);
        expect(steps.length, `${locale}:${lesson.slug}`).toBeGreaterThan(0);

        for (const step of steps) {
          expect(step.goal.trim().length, `${locale}:${lesson.slug}`).toBeGreaterThan(0);
          if (step.codeIndex !== null) {
            expect(step.codeIndex).toBeGreaterThanOrEqual(0);
            expect(step.codeIndex).toBeLessThan(codeBlocks.length);
            const lines = codeBlocks[step.codeIndex]!.split('\n');
            if (step.lineIndex !== null) {
              expect(step.lineIndex).toBeGreaterThanOrEqual(0);
              expect(step.lineIndex).toBeLessThan(lines.length);
            }
          }
        }
      }
    }
  });

  it('bindLessonGoalPanel 切换步骤时将反引号渲染为行内 code 并严格转义 XSS', () => {
    const page: LessonPage = {
      slug: 'xss-demo',
      navTitle: 'Demo',
      title: 'Demo',
      lead: 'Lead',
      blocks: [
        {
          kind: 'code',
          code: 'theorem demo (P : Prop) (hp : P) : P := by\n  exact hp',
        },
        {
          kind: 'goal',
          text: [
            '证明开始：hp : P ⊢ P',
            '说明：冒号前声明的 `hp : P` 会出现在 `⊢` 上方。',
            '执行 exact hp：没有剩余目标',
            '说明：`exact hp` 与 `<script>alert(1)</script>` 以及 <img src=x onerror=alert(1)> 均安全转义。',
          ].join('\n'),
        },
      ],
    };

    document.body.innerHTML = `
      <aside data-role="lesson-goal-panel" data-goal-step="0">
        <span data-role="lesson-goal-badge"></span>
        <p data-role="lesson-goal-step-label"></p>
        <pre data-role="lesson-goal-text"></pre>
        <p data-role="lesson-goal-note"></p>
        <button type="button" data-role="lesson-goal-prev"></button>
        <button type="button" data-role="lesson-goal-next"></button>
        <button type="button" data-role="lesson-goal-reset" hidden></button>
      </aside>
    `;

    bindLessonGoalPanel(document.body, page, messagesFor('zh').lesson);
    const nextBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="lesson-goal-next"]',
    )!;
    const prevBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="lesson-goal-prev"]',
    )!;
    const noteEl = document.body.querySelector<HTMLElement>('[data-role="lesson-goal-note"]')!;

    nextBtn.click();
    const step2Codes = Array.from(noteEl.querySelectorAll('code')).map((el) => el.textContent);
    expect(step2Codes).toEqual(['exact hp', '<script>alert(1)</script>']);
    expect(noteEl.querySelector('script')).toBeNull();
    expect(noteEl.querySelector('img')).toBeNull();
    expect(noteEl.textContent).not.toContain('`');
    expect(noteEl.textContent).toContain('<img src=x onerror=alert(1)>');

    prevBtn.click();
    const step1Codes = Array.from(noteEl.querySelectorAll('code')).map((el) => el.textContent);
    expect(step1Codes).toEqual(['hp : P', '⊢']);
    expect(noteEl.textContent).not.toContain('`');
  });

  it('解析前置说明、冒号引导行、无代码块、伪步骤与分支匹配边界', () => {
    const pageWithNoteOnly: LessonPage = {
      slug: 'note-only',
      navTitle: 'Note',
      title: 'Note',
      lead: 'Lead',
      blocks: [
        { kind: 'goal', text: '说明：只有说明没有目标' },
        { kind: 'code', code: 'theorem t : True := by\n  trivial' },
        {
          kind: 'goal',
          text: [
            '目标行：',
            '  ⊢ True',
            '说明：下一行说明',
            '引导：',
            '说明：冒号行后紧跟说明',
            '结束：',
            '  sorry',
            '没有剩余目标',
          ].join('\n'),
        },
        {
          kind: 'goal',
          text: '第 1 个：\n  · 左盾\n第 2 个：\n  · 右盾\n· 左盾\n· 右盾',
        },
        {
          kind: 'goal',
          text: 'case zero：\n⊢ 0 = 0\nzero 分支：\n| zero => rfl',
        },
        {
          kind: 'goal',
          text: 'batch:\n  simp only [add_zero]\n  rw [h]\n  #check foo\n  #eval 1 + 1\n  exact h',
        },
      ],
    };
    const steps = extractStructuredGoalSteps(pageWithNoteOnly);
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.some((step) => step.goal === '只有说明没有目标')).toBe(true);
    expect(steps.some((step) => step.note?.includes('冒号行后紧跟说明'))).toBe(true);
    expect(steps.every((step) => step.goal.trim().length > 0)).toBe(true);

    // goal 块无代码块时绑定为 null
    const noCodePage: LessonPage = {
      slug: 'no-code',
      navTitle: 'No Code',
      title: 'No Code',
      lead: 'Lead',
      blocks: [{ kind: 'goal', text: '说明：无代码\n目标：⊢ P' }],
    };
    const noCodeSteps = extractStructuredGoalSteps(noCodePage);
    expect(noCodeSteps[0]).toMatchObject({ codeIndex: null, lineIndex: null });

    // 多个代码块时，根据分数选择更贴近的代码块并覆盖远距回退
    const multiCodePage: LessonPage = {
      slug: 'multi-code',
      navTitle: 'Multi',
      title: 'Multi',
      lead: 'Lead',
      blocks: [
        { kind: 'code', code: 'theorem a : True := by\n  trivial' },
        { kind: 'para', text: 'spacer' } as never,
        { kind: 'code', code: 'theorem b : True := by\n  exact h' },
        { kind: 'goal', text: '证明开始：⊢ True' },
        { kind: 'goal', text: '第 1 个：\n  · 子目标一' },
        { kind: 'goal', text: '第 2 个：\n  · 子目标二' },
        { kind: 'goal', text: 'case succ：\n⊢ succ 0 = 1\n  succ 分支：\n| succ => rfl' },
        { kind: 'goal', text: 'rw [h]\n#check foo\n#eval 1 + 1' },
        { kind: 'code', code: 'theorem c : True := by\n  exact h' },
      ],
    };
    const multiSteps = extractStructuredGoalSteps(multiCodePage);
    expect(multiSteps.length).toBeGreaterThan(0);
    expect(multiSteps.every((step) => step.goal.trim().length > 0)).toBe(true);
  });

  it('bindLessonGoalPanel 在缺节点、无步骤、无位置与多步索引循环时安全降级', () => {
    // 完全缺少 goal panel
    document.body.innerHTML = '<div></div>';
    const empty = bindLessonGoalPanel(
      document.body,
      { ...minimalLesson(), blocks: [] },
      messagesFor('zh').lesson,
    );
    expect(() => empty.showLiveState({ badge: 'b', text: 't', tone: 'ok' })).not.toThrow();

    // goal panel 缺少可选子节点且无步骤
    document.body.innerHTML = `<aside data-role="lesson-goal-panel"></aside>`;
    const bare = bindLessonGoalPanel(
      document.body,
      { ...minimalLesson(), blocks: [] },
      messagesFor('zh').lesson,
    );
    expect(() => bare.showLiveState({ badge: 'b', text: 't', tone: 'error' })).not.toThrow();

    // 步骤无位置绑定、代码行 stepIndices 非法/多索引循环、实时态点击
    document.body.innerHTML = `
      <aside data-role="lesson-goal-panel">
        <span data-role="lesson-goal-badge"></span>
        <p data-role="lesson-goal-step-label"></p>
        <pre data-role="lesson-goal-text"></pre>
        <p data-role="lesson-goal-note"></p>
        <button type="button" data-role="lesson-goal-prev"></button>
        <button type="button" data-role="lesson-goal-next"></button>
        <button type="button" data-role="lesson-goal-reset" hidden></button>
      </aside>
      <div data-role="code-block" data-code-index="0">
        <span data-code-line="0" data-step-indices="bad"></span>
        <span data-code-line="1" data-step-indices="0,1"></span>
        <span data-code-line="2" data-step-indices="0,1" data-step-index="0"></span>
        <span data-code-line="3"></span>
      </div>
    `;
    const page = minimalLesson();
    const panel = bindLessonGoalPanel(document.body, page, messagesFor('zh').lesson);
    const prev = document.querySelector<HTMLButtonElement>('[data-role="lesson-goal-prev"]')!;
    const next = document.querySelector<HTMLButtonElement>('[data-role="lesson-goal-next"]')!;
    const reset = document.querySelector<HTMLButtonElement>('[data-role="lesson-goal-reset"]')!;
    const label = document.querySelector<HTMLElement>('[data-role="lesson-goal-step-label"]')!;
    const goalPanel = document.querySelector<HTMLElement>('[data-role="lesson-goal-panel"]')!;

    next.click();
    next.click();
    expect(next.disabled).toBe(true);
    prev.click();
    expect(panel).toBeDefined();

    // 多步骤代码行点击在步骤间循环；实时态下回到首个索引
    const multiLine = document.querySelector<HTMLElement>('[data-code-line="1"]')!;
    multiLine.click();
    const stepAfterFirstClick = goalPanel.dataset.goalStep;
    multiLine.click();
    expect(goalPanel.dataset.goalStep).not.toBe(undefined);
    expect(stepAfterFirstClick).toBe('0');

    panel.showLiveState({ badge: 'live', text: '⊢ X', tone: 'live' });
    expect(label.hidden).toBe(true);
    expect(reset.hidden).toBe(false);
    multiLine.click();
    expect(goalPanel.dataset.goalStep).toBe('0');

    // 目标行不存在时高亮安全返回
    const missingTarget = bindLessonGoalPanel(
      document.body,
      {
        ...page,
        blocks: [
          { kind: 'goal', text: '证明开始：⊢ P' },
          { kind: 'code', code: 'theorem x := by\n  sorry' },
        ],
      },
      messagesFor('zh').lesson,
    );
    expect(() =>
      missingTarget.showLiveState({ badge: 'b', text: 't', tone: 'info' }),
    ).not.toThrow();

    // 仅有 next 按钮时缺少所有可选子节点仍可切换步骤与高亮
    document.body.innerHTML = `
      <aside data-role="lesson-goal-panel"><button data-role="lesson-goal-next"></button></aside>
      <div data-role="code-block" data-code-index="0">
        <span data-code-line="0"></span>
        <span data-code-line="1"></span>
      </div>
    `;
    bindLessonGoalPanel(document.body, minimalLesson(), messagesFor('zh').lesson);
    const nextOnly = document.querySelector<HTMLButtonElement>('[data-role="lesson-goal-next"]')!;
    expect(() => nextOnly.click()).not.toThrow();
    expect(() => nextOnly.click()).not.toThrow();
    expect(
      document.querySelector('[data-role="lesson-goal-panel"]')!.getAttribute('data-goal-step'),
    ).toBe('2');
  });

  it('反引号中包含正则元字符或单字符 # 提示时不抛出 SyntaxError', () => {
    const lesson: LessonPage = {
      slug: 'regex-meta',
      navTitle: 'RegexMeta',
      title: 'RegexMeta',
      lead: 'Lead',
      blocks: [
        {
          kind: 'code',
          code: 'theorem demo (xs : List Nat) : xs = xs := by\n  rfl\n  done',
        },
        {
          kind: 'goal',
          text: [
            '证明开始：⊢ xs = xs',
            '执行 `++` 与 `(hp : P)` 及 `[]` 与 `#x`：⊢ xs = xs',
            '执行 `rfl`：没有剩余目标',
          ].join('\n'),
        },
      ],
    };
    const steps = extractStructuredGoalSteps(lesson);
    expect(steps).toHaveLength(3);
    expect(steps[2]?.lineIndex).toBe(1);
  });
});

const minimalLesson = (): LessonPage => ({
  slug: 'demo',
  navTitle: 'Demo',
  title: 'Demo',
  lead: 'Lead',
  blocks: [
    {
      kind: 'code',
      code: 'theorem demo (P : Prop) (hp : P) : P := by\n  intro x\n  exact hp',
    },
    {
      kind: 'goal',
      text: ['证明开始：hp : P ⊢ P', '执行 intro x：⊢ P', '执行 exact hp：没有剩余目标'].join('\n'),
    },
  ],
});
