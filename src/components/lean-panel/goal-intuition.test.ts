import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { coreMessagesFor } from '../../i18n/core';
import { loadLocale } from '../../i18n';
import { loadNngMessages } from '../../i18n/nng';
import { renderGoalWithDiff } from './goal-diff';
import {
  INTRO_GOAL_INTUITION_SLUGS,
  LESSON_GOAL_MODE_STORAGE_KEY,
  mountLessonGoalIntuition,
  parseLeanGoalToSubgoalCard,
  readLessonGoalDisplayMode,
  supportsLessonGoalIntuition,
  writeLessonGoalDisplayMode,
} from './goal-intuition';

const NNG_STORAGE_KEY = 'lean-nng-goal-mode';

const createGoalPanelHost = (): { host: HTMLElement; goalEl: HTMLPreElement } => {
  const host = document.createElement('div');
  host.innerHTML = `
    <section data-panel="goal">
      <h2>Goal</h2>
      <pre data-role="goal">Goal placeholder</pre>
    </section>
  `;
  document.body.append(host);
  return { host, goalEl: host.querySelector<HTMLPreElement>('[data-role="goal"]')! };
};

describe('parseLeanGoalToSubgoalCard', () => {
  it('parses Intro Lessons 1-5 goal shapes into ParsedSubgoalCard', () => {
    expect(parseLeanGoalToSubgoalCard('⊢ 2 + 2 = 4')).toEqual({
      objects: [],
      assumptions: [],
      target: '2 + 2 = 4',
    });

    expect(parseLeanGoalToSubgoalCard('P : Prop, hp : P ⊢ P')).toEqual({
      objects: ['P : Prop'],
      assumptions: ['hp : P'],
      target: 'P',
    });

    expect(parseLeanGoalToSubgoalCard('h1 : P → Q\nh2 : Q → R\nhp : P\n⊢ R')).toEqual({
      objects: [],
      assumptions: ['h1 : P → Q', 'h2 : Q → R', 'hp : P'],
      target: 'R',
    });

    expect(
      parseLeanGoalToSubgoalCard('case succ\na : Nat\nih : 0 + a = a\n⊢ 0 + succ a = succ a'),
    ).toEqual({
      caseName: 'case succ',
      objects: ['a : Nat'],
      assumptions: ['ih : 0 + a = a'],
      target: '0 + succ a = succ a',
    });
  });

  it('merges indented continuation lines and returns null when no turnstile exists', () => {
    expect(parseLeanGoalToSubgoalCard('P : Prop\nh : P →\n  P\n⊢ P\n  → P')).toEqual({
      objects: ['P : Prop'],
      assumptions: ['h : P → P'],
      target: 'P → P',
    });
    expect(parseLeanGoalToSubgoalCard('')).toBeNull();
    expect(parseLeanGoalToSubgoalCard('no goals')).toBeNull();
    expect(parseLeanGoalToSubgoalCard('Move the cursor inside the by block')).toBeNull();
    expect(parseLeanGoalToSubgoalCard('hp : P ⊢')).toBeNull();
  });
});

describe('lesson goal intuition storage isolation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('uses an isolated localStorage key separate from NNG', () => {
    expect(LESSON_GOAL_MODE_STORAGE_KEY).not.toBe(NNG_STORAGE_KEY);
    expect(readLessonGoalDisplayMode()).toBe('lean');

    localStorage.setItem(NNG_STORAGE_KEY, 'plain');
    expect(readLessonGoalDisplayMode()).toBe('lean');

    writeLessonGoalDisplayMode('plain');
    expect(localStorage.getItem(LESSON_GOAL_MODE_STORAGE_KEY)).toBe('plain');
    expect(readLessonGoalDisplayMode()).toBe('plain');

    localStorage.setItem(NNG_STORAGE_KEY, 'lean');
    expect(readLessonGoalDisplayMode()).toBe('plain');
  });

  it('enables intuition toggle only for Intro Lessons 1-5', () => {
    expect([...INTRO_GOAL_INTUITION_SLUGS]).toEqual([
      'what-is-lean',
      'first-proof',
      'implication',
      'connectives',
      'induction',
    ]);
    for (const slug of INTRO_GOAL_INTUITION_SLUGS) {
      expect(supportsLessonGoalIntuition(slug)).toBe(true);
    }
    expect(supportsLessonGoalIntuition('rewrite')).toBe(false);
    expect(supportsLessonGoalIntuition('eng-hashmap')).toBe(false);
    expect(supportsLessonGoalIntuition(undefined)).toBe(false);
  });
});

describe('mountLessonGoalIntuition', () => {
  beforeEach(async () => {
    localStorage.clear();
    document.body.innerHTML = '';
    await Promise.all([
      loadLocale('en'),
      loadLocale('zh'),
      loadNngMessages('en'),
      loadNngMessages('zh'),
    ]);
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('returns null for non-intro lessons and renders no toggle', () => {
    const { host, goalEl } = createGoalPanelHost();
    const ctrl = mountLessonGoalIntuition(
      host,
      goalEl,
      'en',
      coreMessagesFor('en').playground,
      'rewrite',
    );
    expect(ctrl).toBeNull();
    expect(host.querySelector('[data-role="goal-mode-toggle"]')).toBeNull();
  });

  it('toggles between Intuition and Symbol modes while preserving goal-diff highlighting', async () => {
    const { host, goalEl } = createGoalPanelHost();
    const t = coreMessagesFor('en').playground;
    const ctrl = mountLessonGoalIntuition(host, goalEl, 'en', t, 'implication')!;
    expect(ctrl).not.toBeNull();

    const prevGoal = 'P Q : Prop\n⊢ P → Q → P';
    const nextGoal = 'P Q : Prop\nhp : P\n⊢ Q → P';
    renderGoalWithDiff(goalEl, prevGoal, nextGoal, {
      added: t.goalHypAdded,
      changed: t.goalHypChanged,
    });
    ctrl.update(nextGoal);

    // Wait for async loadNngMessages resolution inside mountLessonGoalIntuition
    await new Promise((resolve) => setTimeout(resolve, 0));

    const plainBtn = host.querySelector<HTMLButtonElement>('button[data-goal-mode="plain"]')!;
    const leanBtn = host.querySelector<HTMLButtonElement>('button[data-goal-mode="lean"]')!;
    const intuitionEl = host.querySelector<HTMLElement>('[data-role="goal-intuition"]')!;

    // Default Symbol mode keeps goal-diff highlighting intact
    expect(goalEl.hidden).toBe(false);
    expect(intuitionEl.hidden).toBe(true);
    expect(goalEl.querySelector('[data-goal-diff="added"]')?.textContent).toBe('hp : P');
    expect(leanBtn.getAttribute('aria-pressed')).toBe('true');

    // Switch to Intuition mode
    plainBtn.click();
    expect(goalEl.hidden).toBe(true);
    expect(intuitionEl.hidden).toBe(false);
    expect(plainBtn.getAttribute('aria-pressed')).toBe('true');
    expect(intuitionEl.textContent).toContain(t.goalObjectsLabel);
    expect(intuitionEl.textContent).toContain(t.goalAssumptionsLabel);
    expect(intuitionEl.textContent).toContain(t.goalTargetLabel);
    expect(intuitionEl.textContent).toContain('hp : P');
    expect(localStorage.getItem(LESSON_GOAL_MODE_STORAGE_KEY)).toBe('plain');
    expect(localStorage.getItem(NNG_STORAGE_KEY)).toBeNull();

    // Unparseable goal gracefully falls back to <pre data-role="goal">
    goalEl.textContent = 'no goals';
    ctrl.update('no goals');
    expect(goalEl.hidden).toBe(false);
    expect(intuitionEl.hidden).toBe(true);

    // Re-apply valid diffed goal and switch back to Symbol mode
    renderGoalWithDiff(goalEl, prevGoal, nextGoal, {
      added: t.goalHypAdded,
      changed: t.goalHypChanged,
    });
    ctrl.update(nextGoal);
    expect(goalEl.hidden).toBe(true);
    expect(intuitionEl.hidden).toBe(false);

    leanBtn.click();
    expect(goalEl.hidden).toBe(false);
    expect(intuitionEl.hidden).toBe(true);
    expect(goalEl.querySelector('[data-goal-diff="added"]')?.textContent).toBe('hp : P');
    expect(localStorage.getItem(LESSON_GOAL_MODE_STORAGE_KEY)).toBe('lean');
  });

  it('renders Chinese intuition labels without inline locale ternaries', async () => {
    writeLessonGoalDisplayMode('plain');
    const { host, goalEl } = createGoalPanelHost();
    const t = coreMessagesFor('zh').playground;
    const ctrl = mountLessonGoalIntuition(host, goalEl, 'zh', t, 'induction')!;
    ctrl.update('case succ\na : Nat\nih : 0 + a = a\n⊢ 0 + succ a = succ a');
    await new Promise((resolve) => setTimeout(resolve, 0));

    const intuitionEl = host.querySelector<HTMLElement>('[data-role="goal-intuition"]')!;
    expect(intuitionEl.hidden).toBe(false);
    expect(intuitionEl.textContent).toContain('递推步骤');
    expect(intuitionEl.textContent).toContain(t.goalObjectsLabel);
    expect(intuitionEl.textContent).toContain(t.goalAssumptionsLabel);
    expect(intuitionEl.textContent).toContain(t.goalTargetLabel);
  });

  it('parses single-line goals without splitting commas inside (), [], {}, or ⟨⟩ delimiters', () => {
    const tupleCard = parseLeanGoalToSubgoalCard('a : Nat, h : f (a, b) = c ⊢ P');
    expect(tupleCard).toEqual({
      objects: ['a : Nat'],
      assumptions: ['h : f (a, b) = c'],
      target: 'P',
    });

    const nestedCard = parseLeanGoalToSubgoalCard(
      'h1 : ⟨a, b⟩ = x, h2 : [1, 2].length = 2, h3 : { x // x > 0 } ⊢ True',
    );
    expect(nestedCard?.assumptions).toEqual([
      'h1 : ⟨a, b⟩ = x',
      'h2 : [1, 2].length = 2',
      'h3 : { x // x > 0 }',
    ]);

    // ASCII 比较符 < / > 不应影响括号深度，且多余右括号不致深度为负
    const cmpCard = parseLeanGoalToSubgoalCard('h1 : a < b, h2 : c > d ⊢ True');
    expect(cmpCard?.assumptions).toEqual(['h1 : a < b', 'h2 : c > d']);
  });
});
