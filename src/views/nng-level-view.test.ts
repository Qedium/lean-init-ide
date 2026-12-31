import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setArcadeNickname } from '../challenges/challenge-fx';
import { nextGameLevel, prevGameLevel } from '../games/game-registry';
import { NNG_LEVELS, gameLevelPath } from '../games/nng-levels';
import { NngProgressStore, setNngRuntimeAck } from '../games/nng-progress';
import { nngTimelineStorageKey } from '../games/nng-typewriter-progress';
import { nngMessagesFor } from '../i18n/nng';
import { applyNngChipSnippet } from './nng-level-view';
import { flush, mountNngLevel, submitStep } from './nng-test-helpers';

const { createLeanPanel, renderVictoryPosterDataUrl } = vi.hoisted(() => ({
  createLeanPanel: vi.fn(),
  renderVictoryPosterDataUrl: vi.fn<
    (input: { nickname: string; locale: string; badgesText: string }) => string
  >(() => 'data:image/png;base64,fake'),
}));

vi.mock('../components/lean-panel', () => ({ createLeanPanel }));
vi.mock('../challenges/challenge-poster', () => ({ renderVictoryPosterDataUrl }));

const mountLevel = (slug: string, opts?: Parameters<typeof mountNngLevel>[2]) =>
  mountNngLevel(createLeanPanel, slug, opts);

beforeEach(() => {
  localStorage.clear();
  createLeanPanel.mockReset();
  renderVictoryPosterDataUrl.mockClear();
  history.replaceState({}, '', '/');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('applyNngChipSnippet', () => {
  it('replaces the first unmasked sorry placeholder with the snippet', () => {
    const code = 'example (x : Nat) : x = x := by\n  sorry\n';
    expect(applyNngChipSnippet(code, 'rfl')).toBe('example (x : Nat) : x = x := by\n  rfl\n');
  });

  it('indents subsequent lines when inserting a multi-line snippet', () => {
    const code = 'example (P : Prop) (hp : P) : P := by\n  sorry\n';
    expect(applyNngChipSnippet(code, 'have h := hp\nexact h')).toBe(
      'example (P : Prop) (hp : P) : P := by\n  have h := hp\n  exact h\n',
    );
  });

  it('ignores blank snippets and blocks duplicate trailing tactics', () => {
    const code = 'example (x : Nat) : x = x := by\n  rfl\n';
    expect(applyNngChipSnippet(code, '   ')).toBe(code);
    expect(applyNngChipSnippet(code, 'rfl')).toBe(code);
  });

  it('appends a new tactic line when no sorry placeholder remains', () => {
    const code = 'example (x : Nat) : x = x := by\n  rw [Nat.add_zero]';
    expect(applyNngChipSnippet(code, 'rfl')).toBe(
      'example (x : Nat) : x = x := by\n  rw [Nat.add_zero]\n  rfl\n',
    );
  });
});

describe('mountGameLevel slow-start timer', () => {
  it('arms on loading and reveals runtime actions after 12s', async () => {
    vi.useFakeTimers();
    const { emitProgress } = await mountLevel(NNG_LEVELS[0]!.slug, { ack: null, ready: false });
    const actions = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-actions"]')!;
    const status = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-status"]')!;

    emitProgress({ kind: 'loading', label: 'Downloading...', ratio: 0.2 });
    expect(status.dataset.state).toBe('loading');
    expect(actions.hidden).toBe(true);

    vi.advanceTimersByTime(11_999);
    expect(actions.hidden).toBe(true);

    vi.advanceTimersByTime(1);
    expect(actions.hidden).toBe(false);
  });

  it('clears the timer when runtime reaches ready before 12s', async () => {
    vi.useFakeTimers();
    const { emitProgress } = await mountLevel(NNG_LEVELS[0]!.slug, { ack: null, ready: false });
    const actions = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-actions"]')!;

    emitProgress({ kind: 'loading', label: 'Loading...', ratio: 0.4 });
    emitProgress({ kind: 'ready', label: 'Ready', ratio: 1 });

    vi.advanceTimersByTime(15_000);
    expect(actions.hidden).toBe(true);
  });

  it('clears the timer and immediately reveals actions on error', async () => {
    vi.useFakeTimers();
    const { emitProgress } = await mountLevel(NNG_LEVELS[0]!.slug, { ack: null, ready: false });
    const actions = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-actions"]')!;

    emitProgress({ kind: 'loading', label: 'Loading...', ratio: 0.1 });
    emitProgress({ kind: 'error', label: 'Network error', ratio: null });
    expect(actions.hidden).toBe(false);
  });

  it('clears the slow-start timer on pagehide', async () => {
    vi.useFakeTimers();
    const { emitProgress } = await mountLevel(NNG_LEVELS[0]!.slug, { ack: null, ready: false });
    const actions = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-actions"]')!;

    emitProgress({ kind: 'loading', label: 'Loading...', ratio: 0.3 });
    window.dispatchEvent(new Event('pagehide'));

    vi.advanceTimersByTime(20_000);
    expect(actions.hidden).toBe(true);
  });

  it('arms the slow-start timer immediately when runtime ack was previously accepted', async () => {
    vi.useFakeTimers();
    setNngRuntimeAck('accepted');
    const { emitProgress } = await mountLevel(NNG_LEVELS[0]!.slug, {
      ack: 'accepted',
      ready: false,
    });
    const actions = document.body.querySelector<HTMLElement>('[data-role="nng-runtime-actions"]')!;

    emitProgress({ kind: 'loading', label: 'Loading...', ratio: null });
    expect(actions.hidden).toBe(true);
    vi.advanceTimersByTime(12_000);
    expect(actions.hidden).toBe(false);
  });
});

describe('mountGameLevel victory poster nickname fallback', () => {
  it('uses the stored arcade nickname when present', async () => {
    setArcadeNickname('Gauss');
    await mountLevel('tutorial-1', { locale: 'en', ready: true });
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-poster-btn"]')?.click();
    await flush();

    expect(renderVictoryPosterDataUrl).toHaveBeenCalledTimes(1);
    const input = renderVictoryPosterDataUrl.mock.calls[0]?.[0];
    expect(input?.nickname).toBe('Gauss');
    expect(input?.locale).toBe('en');
  });

  it('falls back to 学习者 in zh locale when no nickname is stored', async () => {
    await mountLevel('tutorial-1', { locale: 'zh', ready: true });
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-poster-btn"]')?.click();
    await flush();

    expect(renderVictoryPosterDataUrl).toHaveBeenCalledTimes(1);
    const input = renderVictoryPosterDataUrl.mock.calls[0]?.[0];
    expect(input?.nickname).toBe('学习者');
    expect(input?.badgesText).toBeTruthy();
  });

  it('falls back to Learner in en locale when no nickname is stored', async () => {
    await mountLevel('tutorial-1', { locale: 'en', ready: true });
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-poster-btn"]')?.click();
    await flush();

    expect(renderVictoryPosterDataUrl).toHaveBeenCalledTimes(1);
    const input = renderVictoryPosterDataUrl.mock.calls[0]?.[0];
    expect(input?.nickname).toBe('Learner');
    expect(input?.badgesText).toBeTruthy();
  });
});

const hintItems = () =>
  Array.from(document.body.querySelectorAll<HTMLElement>('[data-nng-hint-item]'));

const navigationAnchor = (label: string) =>
  Array.from(document.body.querySelectorAll<HTMLAnchorElement>('a')).find(
    (anchor) => anchor.textContent?.trim() === label,
  );

describe('mountGameLevel level navigation boundaries', () => {
  it('hides the previous link on the first level and targets the next level', async () => {
    const g = nngMessagesFor('zh');
    const first = NNG_LEVELS[0]!;
    const second = nextGameLevel(first.slug)!;
    await mountLevel(first.slug);

    expect(navigationAnchor(g.prevLevel)).toBeUndefined();
    expect(navigationAnchor(g.nextLevel)?.getAttribute('href')).toBe(
      gameLevelPath('zh', second.slug),
    );

    const victoryCard = document.body.querySelector<HTMLElement>('[data-role="nng-victory-card"]')!;
    expect(
      victoryCard
        .querySelector<HTMLAnchorElement>('[data-role="nng-next-cta"]')
        ?.getAttribute('href'),
    ).toBe(gameLevelPath('zh', second.slug));
    expect(victoryCard.querySelector('[data-role="nng-map-cta"]')).toBeNull();
  });

  it('hides the next link on the final NNG level and routes the victory CTA to the map', async () => {
    const g = nngMessagesFor('zh');
    const last = NNG_LEVELS.at(-1)!;
    const previous = prevGameLevel(last.slug)!;
    await mountLevel(last.slug);

    expect(navigationAnchor(g.nextLevel)).toBeUndefined();
    expect(navigationAnchor(g.prevLevel)?.getAttribute('href')).toBe(
      gameLevelPath('zh', previous.slug),
    );
    expect(nextGameLevel(last.slug)).toBeUndefined();

    const victoryCard = document.body.querySelector<HTMLElement>('[data-role="nng-victory-card"]')!;
    expect(victoryCard.querySelector('[data-role="nng-next-cta"]')).toBeNull();
    expect(
      victoryCard
        .querySelector<HTMLAnchorElement>('[data-role="nng-map-cta"]')
        ?.getAttribute('href'),
    ).toBe('/zh/game#game-nng');
  });

  it('renders both navigation links on an intermediate level', async () => {
    const g = nngMessagesFor('zh');
    const middle = NNG_LEVELS[1]!;
    const previous = prevGameLevel(middle.slug)!;
    const next = nextGameLevel(middle.slug)!;
    await mountLevel(middle.slug);

    expect(navigationAnchor(g.prevLevel)?.getAttribute('href')).toBe(
      gameLevelPath('zh', previous.slug),
    );
    expect(navigationAnchor(g.nextLevel)?.getAttribute('href')).toBe(
      gameLevelPath('zh', next.slug),
    );
  });
});

describe('mountGameLevel progressive hints and solution toggle', () => {
  it('reveals hidden hints one at a time and hides the reveal button after the last one', async () => {
    const { level } = await mountLevel('tutorial-3');
    const nextHintBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="nng-next-hint"]',
    )!;
    const counter = document.body.querySelector<HTMLElement>('[data-role="nng-hint-counter"]')!;

    expect(level.hints).toHaveLength(4);
    expect(hintItems().map((item) => item.hidden)).toEqual([false, false, true, true]);
    expect(counter.textContent).toContain('2 / 4');
    expect(nextHintBtn.hidden).toBe(false);

    nextHintBtn.click();
    expect(hintItems().map((item) => item.hidden)).toEqual([false, false, false, true]);
    expect(counter.textContent).toContain('3 / 4');
    expect(nextHintBtn.hidden).toBe(false);

    nextHintBtn.click();
    expect(hintItems().map((item) => item.hidden)).toEqual([false, false, false, false]);
    expect(counter.textContent).toContain('4 / 4');
    expect(nextHintBtn.hidden).toBe(true);

    nextHintBtn.click();
    expect(hintItems().map((item) => item.hidden)).toEqual([false, false, false, false]);
    expect(counter.textContent).toContain('4 / 4');
    expect(nextHintBtn.hidden).toBe(true);
  });

  it('omits the reveal control on single-hint levels while keeping the solution toggle', async () => {
    await mountLevel('tutorial-1');

    expect(document.body.querySelector('[data-role="nng-next-hint"]')).toBeNull();
    expect(
      document.body.querySelector<HTMLElement>('[data-role="nng-hint-counter"]')?.textContent,
    ).toContain('1 / 1');
    expect(document.body.querySelector('[data-role="nng-toggle-solution"]')).not.toBeNull();
    expect(
      document.body.querySelector<HTMLElement>('[data-role="nng-solution-code"]')?.hidden,
    ).toBe(true);
  });

  it('shows the reference solution without a toggle on hintless levels', async () => {
    const { level } = await mountLevel('power-1');

    expect(level.hints).toHaveLength(0);
    expect(document.body.querySelector('[data-role="nng-hints-box"]')).toBeNull();
    expect(document.body.querySelector('[data-role="nng-next-hint"]')).toBeNull();
    expect(document.body.querySelector('[data-role="nng-toggle-solution"]')).toBeNull();
    expect(
      document.body.querySelector<HTMLElement>('[data-role="nng-solution-code"]')?.hidden,
    ).toBe(false);
  });

  it('toggles the reference solution visibility and button label', async () => {
    const g = nngMessagesFor('zh');
    await mountLevel('tutorial-2');
    const toggle = document.body.querySelector<HTMLButtonElement>(
      '[data-role="nng-toggle-solution"]',
    )!;
    const solution = document.body.querySelector<HTMLElement>('[data-role="nng-solution-code"]')!;

    expect(solution.hidden).toBe(true);
    expect(toggle.textContent).toBe(g.showSolution);

    toggle.click();
    expect(solution.hidden).toBe(false);
    expect(toggle.textContent).toBe(g.hideSolution);

    toggle.click();
    expect(solution.hidden).toBe(true);
    expect(toggle.textContent).toBe(g.showSolution);
  });
});

describe('mountGameLevel reset and undo progress retention', () => {
  it('reset restores starter code, clears timeline storage, and keeps the cleared record', async () => {
    const { level, panel } = await mountLevel('tutorial-1');
    await submitStep('rfl');

    expect(document.body.querySelector('[data-role="nng-timeline-cleared"]')).not.toBeNull();
    expect(localStorage.getItem(nngTimelineStorageKey(level.slug))).not.toBeNull();
    const solvedRecord = new NngProgressStore().get(level.slug);
    expect(solvedRecord.cleared).toBe(true);

    document.body.querySelector<HTMLButtonElement>('[data-role="nng-reset"]')?.click();
    await flush();

    expect(panel.setCode).toHaveBeenLastCalledWith(level.starter.zh);
    expect(panel.run).toHaveBeenLastCalledWith(level.starter.zh);
    expect(localStorage.getItem(nngTimelineStorageKey(level.slug))).toBeNull();
    expect(document.body.querySelector('[data-role="nng-timeline-cleared"]')).toBeNull();
    expect(document.body.querySelector<HTMLElement>('[data-role="nng-victory-card"]')?.hidden).toBe(
      true,
    );
    expect(document.body.querySelector<HTMLElement>('[data-role="nng-step-form"]')?.hidden).toBe(
      false,
    );
    expect(
      document.body.querySelector<HTMLButtonElement>('[data-role="nng-reset"]')?.disabled,
    ).toBe(true);
    expect(document.body.querySelector<HTMLButtonElement>('[data-role="nng-undo"]')?.disabled).toBe(
      true,
    );

    const retainedRecord = new NngProgressStore().get(level.slug);
    expect(retainedRecord.cleared).toBe(true);
    expect(retainedRecord.bestChars).toBe(solvedRecord.bestChars);
    expect(retainedRecord.clearedAt).toBe(solvedRecord.clearedAt);
  });

  it('undo rewinds the last step to a sorry scaffold while keeping cleared progress', async () => {
    const { level, panel } = await mountLevel('tutorial-1');
    await submitStep('rfl');
    expect(document.body.querySelectorAll('[data-nng-step-tab]')).toHaveLength(2);
    expect(new NngProgressStore().get(level.slug).cleared).toBe(true);

    document.body.querySelector<HTMLButtonElement>('[data-role="nng-undo"]')?.click();
    await flush();

    expect(document.body.querySelectorAll('[data-nng-step-tab]')).toHaveLength(1);
    expect(panel.run).toHaveBeenLastCalledWith(expect.stringContaining('sorry'));
    expect(panel.run).toHaveBeenLastCalledWith(expect.not.stringContaining('rfl'));
    expect(localStorage.getItem(nngTimelineStorageKey(level.slug))).toBeNull();
    expect(document.body.querySelector('[data-role="nng-timeline-cleared"]')).toBeNull();
    expect(document.body.querySelector<HTMLElement>('[data-role="nng-victory-card"]')?.hidden).toBe(
      true,
    );
    expect(document.body.querySelector<HTMLButtonElement>('[data-role="nng-undo"]')?.disabled).toBe(
      true,
    );
    expect(
      document.body.querySelector<HTMLButtonElement>('[data-role="nng-reset"]')?.disabled,
    ).toBe(true);
    expect(new NngProgressStore().get(level.slug).cleared).toBe(true);
  });
});

describe('mountGameLevel inventory drawers and lemma filtering', () => {
  it('keeps story, tactics and lemma drawers open on a wide viewport', async () => {
    await mountLevel('tutorial-2');
    for (const role of ['nng-story-drawer', 'nng-tactics-drawer', 'nng-lemmas-drawer']) {
      expect(document.body.querySelector<HTMLDetailsElement>(`[data-role="${role}"]`)?.open).toBe(
        true,
      );
    }
  });

  it('collapses all three drawers on a narrow viewport while keeping the lemma filter visible', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query.includes('max-width: 1023px'),
          media: query,
          onchange: null,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          addListener: vi.fn(),
          removeListener: vi.fn(),
          dispatchEvent: vi.fn(() => false),
        }) as unknown as MediaQueryList,
    );
    await mountLevel('addition-4');

    for (const role of ['nng-story-drawer', 'nng-tactics-drawer', 'nng-lemmas-drawer']) {
      expect(document.body.querySelector<HTMLDetailsElement>(`[data-role="${role}"]`)?.open).toBe(
        false,
      );
    }
    expect(document.body.querySelector('[data-role="nng-lemma-search"]')).not.toBeNull();
    expect(document.body.querySelectorAll('[data-nng-lemma-card]').length).toBeGreaterThan(0);
  });

  it('filters lemma cards by trimmed case-insensitive search and shows the empty state', async () => {
    const { level } = await mountLevel('addition-4');
    const cards = Array.from(document.body.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'));
    const groups = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-nng-lemma-group]'),
    );
    const search = document.body.querySelector<HTMLInputElement>('[data-role="nng-lemma-search"]')!;
    const empty = document.body.querySelector<HTMLElement>('[data-role="nng-lemma-empty"]')!;

    expect(cards).toHaveLength(level.unlockedLemmas.length);
    expect(empty.hidden).toBe(true);

    search.value = '  NO_SUCH_LEMMA  ';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    expect(cards.every((card) => card.hidden)).toBe(true);
    expect(groups.every((group) => group.hidden)).toBe(true);
    expect(empty.hidden).toBe(false);

    search.value = '  ZERO_ADD ';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    const matchedNames = cards.filter((card) => !card.hidden).map((card) => card.dataset.nngLemma);
    expect(matchedNames).toEqual(['zero_add']);
    expect(empty.hidden).toBe(true);

    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    expect(cards.every((card) => !card.hidden)).toBe(true);
    expect(groups.every((group) => !group.hidden)).toBe(true);
    expect(empty.hidden).toBe(true);
  });

  it('filters lemma cards by tag and restores all cards when switching back to all', async () => {
    await mountLevel('addition-4');
    const cards = Array.from(document.body.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'));
    const tagButtons = Array.from(
      document.body.querySelectorAll<HTMLButtonElement>('[data-nng-lemma-tag]'),
    );
    const allButton = tagButtons.find((btn) => btn.dataset.nngLemmaTag === 'all')!;
    const tagButton = tagButtons.find((btn) => btn.dataset.nngLemmaTag !== 'all')!;
    const tag = tagButton.dataset.nngLemmaTag!;
    const empty = document.body.querySelector<HTMLElement>('[data-role="nng-lemma-empty"]')!;

    expect(allButton.getAttribute('aria-pressed')).toBe('true');
    tagButton.click();
    expect(tagButton.getAttribute('aria-pressed')).toBe('true');
    expect(allButton.getAttribute('aria-pressed')).toBe('false');
    const expectedNames = cards
      .filter((card) => (card.dataset.nngLemmaTags ?? '').split(' ').includes(tag))
      .map((card) => card.dataset.nngLemma)
      .sort();
    const visibleNames = cards
      .filter((card) => !card.hidden)
      .map((card) => card.dataset.nngLemma)
      .sort();
    expect(visibleNames).toEqual(expectedNames);
    expect(empty.hidden).toBe(true);

    allButton.click();
    expect(allButton.getAttribute('aria-pressed')).toBe('true');
    expect(tagButton.getAttribute('aria-pressed')).toBe('false');
    expect(cards.every((card) => !card.hidden)).toBe(true);
  });

  it('toggles the inventory doc panel through tactic and lemma pills', async () => {
    await mountLevel('addition-4');
    const doc = document.body.querySelector<HTMLElement>('[data-role="nng-inventory-doc"]')!;
    const tacticPill = document.body.querySelector<HTMLButtonElement>('[data-nng-tactic]')!;
    const lemmaPill = document.body.querySelector<HTMLButtonElement>('[data-nng-lemma]')!;

    expect(doc.hidden).toBe(true);

    tacticPill.click();
    expect(doc.hidden).toBe(false);
    expect(doc.innerHTML).not.toBe('');
    expect(tacticPill.getAttribute('aria-pressed')).toBe('true');

    tacticPill.click();
    expect(doc.hidden).toBe(true);
    expect(tacticPill.getAttribute('aria-pressed')).toBe('false');

    lemmaPill.click();
    expect(doc.hidden).toBe(false);
    expect(lemmaPill.getAttribute('aria-pressed')).toBe('true');
    expect(tacticPill.getAttribute('aria-pressed')).toBe('false');
  });
});
