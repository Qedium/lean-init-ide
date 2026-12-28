import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setArcadeNickname } from '../challenges/challenge-fx';
import { NNG_LEVELS } from '../games/nng-levels';
import { setNngRuntimeAck } from '../games/nng-progress';
import { applyNngChipSnippet } from './nng-level-view';
import { flush, mountNngLevel } from './nng-test-helpers';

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
