import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  challengePredictionKey,
  clearChallengePrediction,
  evaluateChallengePrediction,
  loadChallengePrediction,
  resolveVerdictTruth,
  saveChallengePrediction,
} from './challenge-prediction';
import { CHALLENGES } from './challenges';

describe('challenge-prediction', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('builds a stable, unique sessionStorage key per challenge slug', () => {
    expect(challengePredictionKey('nat-sub-trap')).toBe('lean:challenge-prediction:nat-sub-trap');
    const verdictSlugs = CHALLENGES.filter((c) => c.mode === 'verdict').map((c) => c.slug);
    const keys = new Set(verdictSlugs.map(challengePredictionKey));
    expect(keys.size).toBe(verdictSlugs.length);
  });

  it('persists, reloads, and clears prediction records in sessionStorage', () => {
    expect(loadChallengePrediction('nat-sub-trap')).toBeNull();

    saveChallengePrediction('nat-sub-trap', { choice: 'true', outcome: null });
    expect(loadChallengePrediction('nat-sub-trap')).toEqual({ choice: 'true', outcome: null });

    saveChallengePrediction('nat-sub-trap', { choice: 'true', outcome: 'twist' });
    expect(loadChallengePrediction('nat-sub-trap')).toEqual({ choice: 'true', outcome: 'twist' });

    saveChallengePrediction('double-negation', { choice: 'skipped', outcome: null });
    expect(loadChallengePrediction('double-negation')).toEqual({
      choice: 'skipped',
      outcome: null,
    });

    clearChallengePrediction('nat-sub-trap');
    expect(loadChallengePrediction('nat-sub-trap')).toBeNull();
    expect(loadChallengePrediction('double-negation')).toEqual({
      choice: 'skipped',
      outcome: null,
    });
  });

  it('gracefully returns null and ignores malformed JSON or invalid values', () => {
    sessionStorage.setItem(challengePredictionKey('nat-sub-trap'), '{bad json');
    expect(loadChallengePrediction('nat-sub-trap')).toBeNull();

    sessionStorage.setItem(
      challengePredictionKey('nat-sub-trap'),
      JSON.stringify({ choice: 'maybe', outcome: 'matched' }),
    );
    expect(loadChallengePrediction('nat-sub-trap')).toBeNull();

    sessionStorage.setItem(
      challengePredictionKey('nat-sub-trap'),
      JSON.stringify({ choice: 'false', outcome: 'unknown' }),
    );
    expect(loadChallengePrediction('nat-sub-trap')).toEqual({ choice: 'false', outcome: null });
  });

  it('fails closed when sessionStorage throws in restricted contexts', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(() =>
      saveChallengePrediction('nat-sub-trap', { choice: 'true', outcome: null }),
    ).not.toThrow();
    expect(loadChallengePrediction('nat-sub-trap')).toBeNull();
    expect(() => clearChallengePrediction('nat-sub-trap')).not.toThrow();
  });

  it('resolves truth value only for Truth Court verdict challenges', () => {
    const trap = CHALLENGES.find((c) => c.slug === 'nat-sub-trap')!;
    const doubleNeg = CHALLENGES.find((c) => c.slug === 'double-negation')!;
    const classic = CHALLENGES.find((c) => c.slug === 'even-plus-even')!;

    expect(resolveVerdictTruth(trap)).toBe('false');
    expect(resolveVerdictTruth(doubleNeg)).toBe('true');
    expect(resolveVerdictTruth(classic)).toBeNull();
  });

  it('evaluates prediction matched, twist, and skipped outcomes', () => {
    expect(evaluateChallengePrediction('false', 'false')).toBe('matched');
    expect(evaluateChallengePrediction('true', 'true')).toBe('matched');
    expect(evaluateChallengePrediction('true', 'false')).toBe('twist');
    expect(evaluateChallengePrediction('false', 'true')).toBe('twist');
    expect(evaluateChallengePrediction('skipped', 'false')).toBeNull();
    expect(evaluateChallengePrediction(null, 'true')).toBeNull();
    expect(evaluateChallengePrediction('true', null)).toBeNull();
  });
});
