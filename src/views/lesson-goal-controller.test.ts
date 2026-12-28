import { describe, expect, it, vi } from 'vitest';
import { messagesFor } from '../i18n';
import type { LessonPage } from '../i18n/types';
import { bindLessonGoalPanel } from './lesson-goal-controller';
import { codeLineClass, goalBadgeClass, goalTextBoxClass } from './lesson-markup';

const makeLesson = (): LessonPage => ({
  slug: 'demo',
  navTitle: 'Demo',
  title: 'Demo',
  lead: 'Lead',
  blocks: [
    {
      kind: 'code',
      code: ['theorem demo (P : Prop) (hp : P) : P := by', '  exact hp', '  -- done'].join('\n'),
    },
    {
      kind: 'goal',
      text: [
        '证明开始：hp : P ⊢ P',
        '说明：先把目标看清楚。',
        '执行 exact hp：没有剩余目标',
        '说明：证明关闭。',
      ].join('\n'),
    },
  ],
});

const mountDom = (withPanelNodes = true): void => {
  document.body.innerHTML = `
    <aside data-role="lesson-goal-panel" data-goal-step="0">
      ${
        withPanelNodes
          ? `
        <span data-role="lesson-goal-badge"></span>
        <p data-role="lesson-goal-step-label"></p>
        <pre data-role="lesson-goal-text"></pre>
        <p data-role="lesson-goal-note"></p>
        <button type="button" data-role="lesson-goal-prev"></button>
        <button type="button" data-role="lesson-goal-next"></button>
        <button type="button" data-role="lesson-goal-reset" hidden></button>
      `
          : ''
      }
    </aside>
    <div data-role="code-block" data-code-index="0">
      <span data-code-line="0" data-step-index="0" data-step-indices="0"></span>
      <span data-code-line="1" data-step-index="1" data-step-indices="1"></span>
      <span data-code-line="2"></span>
    </div>
  `;
};

const query = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;

const makeNoteFreeLesson = (): LessonPage => ({
  slug: 'demo-no-note',
  navTitle: 'Demo',
  title: 'Demo',
  lead: 'Lead',
  blocks: [
    {
      kind: 'code',
      code: ['theorem demo (P : Prop) (hp : P) : P := by', '  exact hp'].join('\n'),
    },
    {
      kind: 'goal',
      text: ['证明开始：hp : P ⊢ P', '执行 exact hp：没有剩余目标'].join('\n'),
    },
  ],
});

const makeGoalOnlyLesson = (): LessonPage => ({
  slug: 'demo-goal-only',
  navTitle: 'Demo',
  title: 'Demo',
  lead: 'Lead',
  blocks: [{ kind: 'goal', text: ['证明开始：⊢ P', '执行 intro：⊢ P'].join('\n') }],
});

describe('bindLessonGoalPanel step controls', () => {
  it('renders the initial goal step, labels, note markup, and button states', () => {
    mountDom();
    const t = messagesFor('zh').lesson;
    const page = makeLesson();

    const controller = bindLessonGoalPanel(document.body, page, t);
    const panel = query('[data-role="lesson-goal-panel"]');
    const badge = query('[data-role="lesson-goal-badge"]');
    const label = query('[data-role="lesson-goal-step-label"]');
    const text = query('[data-role="lesson-goal-text"]');
    const note = query('[data-role="lesson-goal-note"]');
    const prev = query<HTMLButtonElement>('[data-role="lesson-goal-prev"]');
    const next = query<HTMLButtonElement>('[data-role="lesson-goal-next"]');
    const reset = query<HTMLButtonElement>('[data-role="lesson-goal-reset"]');

    expect(typeof controller.showLiveState).toBe('function');

    prev.click();
    expect(panel.dataset.goalStep).toBe('0');
    expect(badge.textContent).toBe(t.goalStepLabel(1, 2));
    expect(badge.className).toBe(goalBadgeClass());
    expect(label.hidden).toBe(false);
    expect(label.textContent).toBe(t.goalLocation(1, 1));
    expect(text.textContent).toBe('证明开始：hp : P ⊢ P');
    expect(text.className).toBe(goalTextBoxClass());
    expect(note.hidden).toBe(false);
    expect(note.innerHTML).toBe('先把目标看清楚。');
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    expect(reset.hidden).toBe(true);

    const firstLine = query('[data-code-line="0"]');
    const secondLine = query('[data-code-line="1"]');
    expect(firstLine.dataset.activeLine).toBe('true');
    expect(firstLine.className).toBe(codeLineClass(true, true));
    expect(secondLine.dataset.activeLine).toBeUndefined();
    expect(secondLine.className).toBe(codeLineClass(true, false));
  });

  it('moves between steps, clamps at boundaries, and scrolls the linked line into view', () => {
    mountDom();
    const t = messagesFor('zh').lesson;
    bindLessonGoalPanel(document.body, makeLesson(), t);
    const panel = query('[data-role="lesson-goal-panel"]');
    const badge = query('[data-role="lesson-goal-badge"]');
    const label = query('[data-role="lesson-goal-step-label"]');
    const text = query('[data-role="lesson-goal-text"]');
    const note = query('[data-role="lesson-goal-note"]');
    const prev = query<HTMLButtonElement>('[data-role="lesson-goal-prev"]');
    const next = query<HTMLButtonElement>('[data-role="lesson-goal-next"]');
    const secondLine = query('[data-code-line="1"]');
    const scrollSpy = vi.fn();
    secondLine.scrollIntoView = scrollSpy;

    prev.click();
    expect(panel.dataset.goalStep).toBe('0');
    expect(prev.disabled).toBe(true);

    next.click();
    expect(panel.dataset.goalStep).toBe('1');
    expect(badge.textContent).toBe(t.goalStepLabel(2, 2));
    expect(label.textContent).toBe(t.goalLocation(1, 2));
    expect(text.textContent).toBe('执行 exact hp：没有剩余目标');
    expect(note.innerHTML).toBe('证明关闭。');
    expect(prev.disabled).toBe(false);
    expect(next.disabled).toBe(true);
    expect(secondLine.dataset.activeLine).toBe('true');
    expect(secondLine.className).toBe(codeLineClass(true, true));
    expect(query('[data-code-line="0"]').dataset.activeLine).toBeUndefined();
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest' });

    next.click();
    expect(panel.dataset.goalStep).toBe('1');
    expect(scrollSpy).toHaveBeenCalledTimes(1);

    prev.click();
    expect(panel.dataset.goalStep).toBe('0');
    expect(note.innerHTML).toBe('先把目标看清楚。');
  });

  it('hides the note on steps without narration and hides the location label for unbound steps', () => {
    mountDom();
    const t = messagesFor('zh').lesson;
    bindLessonGoalPanel(document.body, makeNoteFreeLesson(), t);
    const label = query('[data-role="lesson-goal-step-label"]');
    const note = query('[data-role="lesson-goal-note"]');
    const prev = query<HTMLButtonElement>('[data-role="lesson-goal-prev"]');
    const next = query<HTMLButtonElement>('[data-role="lesson-goal-next"]');

    prev.click();
    expect(label.hidden).toBe(false);
    expect(label.textContent).toBe(t.goalLocation(1, 1));
    expect(note.hidden).toBe(true);
    expect(note.innerHTML).toBe('');

    next.click();
    expect(label.textContent).toBe(t.goalLocation(1, 2));
    expect(note.hidden).toBe(true);
    expect(note.innerHTML).toBe('');

    mountDom();
    bindLessonGoalPanel(document.body, makeGoalOnlyLesson(), t);
    const unboundLabel = query('[data-role="lesson-goal-step-label"]');
    const unboundPrev = query<HTMLButtonElement>('[data-role="lesson-goal-prev"]');
    unboundLabel.hidden = false;
    unboundLabel.textContent = 'stale';
    unboundPrev.click();

    expect(unboundLabel.hidden).toBe(true);
    expect(unboundLabel.textContent).toBe('');
    expect(query('[data-code-line="0"]').dataset.activeLine).toBeUndefined();
    expect(query('[data-code-line="1"]').dataset.activeLine).toBeUndefined();
  });
});

describe('bindLessonGoalPanel live state', () => {
  it('renders live text with tone-specific classes while clearing step decorations', () => {
    mountDom();
    const t = messagesFor('zh').lesson;
    const controller = bindLessonGoalPanel(document.body, makeLesson(), t);
    const panel = query('[data-role="lesson-goal-panel"]');
    const label = query('[data-role="lesson-goal-step-label"]');
    const text = query('[data-role="lesson-goal-text"]');
    const note = query('[data-role="lesson-goal-note"]');
    const badge = query('[data-role="lesson-goal-badge"]');
    const reset = query<HTMLButtonElement>('[data-role="lesson-goal-reset"]');
    const prev = query<HTMLButtonElement>('[data-role="lesson-goal-prev"]');

    prev.click();
    expect(query('[data-code-line="0"]').dataset.activeLine).toBe('true');

    const states = [
      { badge: 'Live', text: '⊢ P', tone: 'live' as const },
      { badge: 'Error', text: 'type mismatch', tone: 'error' as const },
      { badge: 'Done', text: t.goalNoRemaining, tone: 'ok' as const },
      { badge: 'Output', text: 'info output', tone: 'info' as const },
    ];
    for (const state of states) {
      controller.showLiveState(state);
      expect(panel.dataset.goalStep).toBe('0');
      expect(label.hidden).toBe(true);
      expect(label.textContent).toBe('');
      expect(text.textContent).toBe(state.text);
      expect(text.className).toBe(goalTextBoxClass(state.tone));
      expect(note.hidden).toBe(true);
      expect(note.textContent).toBe('');
      expect(badge.textContent).toBe(state.badge);
      expect(badge.className).toBe(goalBadgeClass(state.tone));
      expect(reset.hidden).toBe(false);
      for (const line of Array.from(document.querySelectorAll<HTMLElement>('[data-code-line]'))) {
        expect(line.dataset.activeLine).toBeUndefined();
        expect(line.className).toBe(codeLineClass(Boolean(line.dataset.stepIndex), false));
      }
    }
  });

  it('keeps only the latest live state across consecutive updates', () => {
    mountDom();
    const t = messagesFor('zh').lesson;
    const controller = bindLessonGoalPanel(document.body, makeLesson(), t);
    const text = query('[data-role="lesson-goal-text"]');
    const badge = query('[data-role="lesson-goal-badge"]');
    const reset = query<HTMLButtonElement>('[data-role="lesson-goal-reset"]');

    controller.showLiveState({ badge: 'Error', text: 'unknown identifier', tone: 'error' });
    controller.showLiveState({ badge: 'Done', text: t.goalNoRemaining, tone: 'ok' });

    expect(text.textContent).toBe(t.goalNoRemaining);
    expect(text.textContent).not.toContain('unknown identifier');
    expect(text.className).toBe(goalTextBoxClass('ok'));
    expect(badge.textContent).toBe('Done');
    expect(badge.className).toBe(goalBadgeClass('ok'));
    expect(reset.hidden).toBe(false);
  });

  it('restores step narration at the active step on reset and on step navigation', () => {
    mountDom();
    const t = messagesFor('zh').lesson;
    const controller = bindLessonGoalPanel(document.body, makeLesson(), t);
    const panel = query('[data-role="lesson-goal-panel"]');
    const text = query('[data-role="lesson-goal-text"]');
    const badge = query('[data-role="lesson-goal-badge"]');
    const label = query('[data-role="lesson-goal-step-label"]');
    const note = query('[data-role="lesson-goal-note"]');
    const prev = query<HTMLButtonElement>('[data-role="lesson-goal-prev"]');
    const next = query<HTMLButtonElement>('[data-role="lesson-goal-next"]');
    const reset = query<HTMLButtonElement>('[data-role="lesson-goal-reset"]');

    prev.click();
    next.click();
    expect(panel.dataset.goalStep).toBe('1');

    controller.showLiveState({ badge: 'Error', text: 'boom', tone: 'error' });
    reset.click();

    expect(panel.dataset.goalStep).toBe('1');
    expect(text.textContent).toBe('执行 exact hp：没有剩余目标');
    expect(text.className).toBe(goalTextBoxClass());
    expect(badge.textContent).toBe(t.goalStepLabel(2, 2));
    expect(badge.className).toBe(goalBadgeClass());
    expect(label.hidden).toBe(false);
    expect(label.textContent).toBe(t.goalLocation(1, 2));
    expect(note.hidden).toBe(false);
    expect(note.innerHTML).toBe('证明关闭。');
    expect(reset.hidden).toBe(true);
    expect(query('[data-code-line="1"]').dataset.activeLine).toBe('true');

    controller.showLiveState({ badge: 'Live', text: '⊢ P', tone: 'live' });
    prev.click();

    expect(panel.dataset.goalStep).toBe('0');
    expect(text.textContent).toBe('证明开始：hp : P ⊢ P');
    expect(text.className).toBe(goalTextBoxClass());
    expect(badge.className).toBe(goalBadgeClass());
    expect(label.textContent).toBe(t.goalLocation(1, 1));
    expect(note.innerHTML).toBe('先把目标看清楚。');
    expect(reset.hidden).toBe(true);
    expect(query('[data-code-line="0"]').dataset.activeLine).toBe('true');
    expect(query('[data-code-line="1"]').dataset.activeLine).toBeUndefined();
  });
});

describe('bindLessonGoalPanel code line linkage', () => {
  it('jumps to the bound step on code line click without scrolling', () => {
    mountDom();
    const t = messagesFor('zh').lesson;
    bindLessonGoalPanel(document.body, makeLesson(), t);
    const panel = query('[data-role="lesson-goal-panel"]');
    const label = query('[data-role="lesson-goal-step-label"]');
    const text = query('[data-role="lesson-goal-text"]');
    const secondLine = query('[data-code-line="1"]');
    const thirdLine = query('[data-code-line="2"]');
    const scrollSpy = vi.fn();
    secondLine.scrollIntoView = scrollSpy;

    secondLine.click();
    expect(panel.dataset.goalStep).toBe('1');
    expect(label.textContent).toBe(t.goalLocation(1, 2));
    expect(text.textContent).toBe('执行 exact hp：没有剩余目标');
    expect(secondLine.dataset.activeLine).toBe('true');
    expect(query('[data-code-line="0"]').dataset.activeLine).toBeUndefined();
    expect(scrollSpy).not.toHaveBeenCalled();

    thirdLine.click();
    expect(panel.dataset.goalStep).toBe('1');
  });
});

describe('bindLessonGoalPanel partial markup', () => {
  it('updates available live nodes and reset controls when optional elements are absent', () => {
    document.body.innerHTML = `
      <aside data-role="lesson-goal-panel">
        <span data-role="lesson-goal-badge"></span>
        <pre data-role="lesson-goal-text"></pre>
        <p data-role="lesson-goal-note"></p>
        <button type="button" data-role="lesson-goal-reset" hidden></button>
      </aside>
      <div data-role="code-block" data-code-index="0">
        <span data-code-line="0" data-step-index="0" data-step-indices="0"></span>
        <span data-code-line="1" data-step-index="1" data-step-indices="1"></span>
      </div>
    `;
    const t = messagesFor('zh').lesson;
    const controller = bindLessonGoalPanel(document.body, makeLesson(), t);
    const text = query('[data-role="lesson-goal-text"]');
    const badge = query('[data-role="lesson-goal-badge"]');
    const note = query('[data-role="lesson-goal-note"]');
    const reset = query<HTMLButtonElement>('[data-role="lesson-goal-reset"]');

    controller.showLiveState({ badge: 'Done', text: t.goalNoRemaining, tone: 'ok' });
    expect(text.textContent).toBe(t.goalNoRemaining);
    expect(text.className).toBe(goalTextBoxClass('ok'));
    expect(badge.textContent).toBe('Done');
    expect(badge.className).toBe(goalBadgeClass('ok'));
    expect(note.hidden).toBe(true);
    expect(reset.hidden).toBe(false);

    reset.click();
    expect(text.textContent).toBe('证明开始：hp : P ⊢ P');
    expect(text.className).toBe(goalTextBoxClass());
    expect(badge.textContent).toBe(t.goalStepLabel(1, 2));
    expect(badge.className).toBe(goalBadgeClass());
    expect(note.hidden).toBe(false);
    expect(note.innerHTML).toBe('先把目标看清楚。');
    expect(reset.hidden).toBe(true);
  });

  it('keeps the reset control hidden for pages without goal steps', () => {
    document.body.innerHTML = `
      <aside data-role="lesson-goal-panel">
        <span data-role="lesson-goal-badge"></span>
        <pre data-role="lesson-goal-text"></pre>
        <button type="button" data-role="lesson-goal-reset" hidden></button>
      </aside>
    `;
    const controller = bindLessonGoalPanel(
      document.body,
      { ...makeGoalOnlyLesson(), blocks: [] },
      messagesFor('zh').lesson,
    );
    const text = query('[data-role="lesson-goal-text"]');
    const reset = query<HTMLButtonElement>('[data-role="lesson-goal-reset"]');

    controller.showLiveState({ badge: 'Output', text: 'no output', tone: 'info' });
    expect(text.textContent).toBe('no output');
    expect(text.className).toBe(goalTextBoxClass('info'));
    expect(reset.hidden).toBe(true);

    reset.click();
    expect(text.textContent).toBe('no output');
  });

  it('anchors initial controller step to the earliest code block step when step 0 targets a deeper block', () => {
    const page: LessonPage = {
      slug: 'multi-block-order',
      navTitle: 'Multi',
      title: 'Multi',
      lead: 'Lead',
      blocks: [
        { kind: 'code', code: 'example first_block : True := trivial' },
        { kind: 'code', code: 'theorem second_block : True := by\n  trivial' },
        { kind: 'goal', text: '证明开始：⊢ second_block' },
        { kind: 'goal', text: '证明开始：⊢ first_block' },
      ],
    };
    mountDom();
    const t = messagesFor('zh').lesson;
    bindLessonGoalPanel(document.body, page, t);
    const panel = query('[data-role="lesson-goal-panel"]');
    const badge = query('[data-role="lesson-goal-badge"]');
    const prev = query<HTMLButtonElement>('[data-role="lesson-goal-prev"]');
    const next = query<HTMLButtonElement>('[data-role="lesson-goal-next"]');

    prev.click();
    expect(panel.dataset.goalStep).toBe('0');
    expect(badge.textContent).toBe(t.goalStepLabel(1, 2));
    expect(next.disabled).toBe(false);
  });
});
