// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { NngTacticId } from './nng-level-types';
import {
  buildNngWorldLevels,
  type NngLevelStep,
  type NngProgressionState,
} from './nng-progression';

const makeStep = (slug: string, overrides: Partial<NngLevelStep> = {}): NngLevelStep => ({
  slug,
  world: 'addition',
  order: 1,
  number: 1,
  theoremName: 'zero_add',
  theoremTab: '+',
  goalPreview: 'n : ℕ\n⊢ 0 + n = n',
  statementCode: 'theorem zero_add (n : ℕ) : 0 + n = n',
  starterCode: 'theorem zero_add (n : ℕ) : 0 + n = n := by\n  sorry\n',
  solutionCode: 'theorem zero_add (n : ℕ) : 0 + n = n := by\n  rfl\n',
  hints: [],
  unlocksTactics: [],
  unlocksTheorems: [],
  unlocksDefinitions: [],
  quickChips: [],
  ...overrides,
});

describe('buildNngWorldLevels', () => {
  it('accumulates addTactics and addLemmas across steps from an empty initial state', () => {
    const steps: NngLevelStep[] = [
      makeStep('addition-1', { addTactics: ['rfl', 'rw'], addLemmas: ['add_zero'] }),
      makeStep('addition-2', {
        order: 2,
        number: 2,
        addTactics: ['induction'],
        addLemmas: ['succ_add'],
      }),
    ];

    const { levels, next } = buildNngWorldLevels(steps);

    expect(levels).toHaveLength(2);
    expect(levels[0]?.slug).toBe('addition-1');
    expect(levels[0]?.allowedTactics).toEqual(['rfl', 'rw']);
    expect(levels[0]?.unlockedLemmas).toEqual(['add_zero']);
    expect(levels[1]?.allowedTactics).toEqual(['rfl', 'rw', 'induction']);
    expect(levels[1]?.unlockedLemmas).toEqual(['add_zero', 'succ_add']);
    expect(next).toEqual({
      tactics: ['rfl', 'rw', 'induction'],
      lemmas: ['add_zero', 'succ_add'],
    });
    expect(levels[0]).not.toHaveProperty('addTactics');
    expect(levels[0]).not.toHaveProperty('addLemmas');
    expect(levels[0]?.title.zh.length).toBeGreaterThan(0);
    expect(levels[0]?.title.en.length).toBeGreaterThan(0);
  });

  it('continues accumulating from a pre-seeded initial progression state', () => {
    const initial: NngProgressionState = { tactics: ['exact'], lemmas: ['add_succ'] };
    const steps: NngLevelStep[] = [
      makeStep('addition-1', { addTactics: ['simp'], addLemmas: ['mul_comm'] }),
      makeStep('addition-2', { addTactics: ['intro'] }),
    ];

    const { levels, next } = buildNngWorldLevels(steps, initial);

    expect(levels[0]?.allowedTactics).toEqual(['exact', 'simp']);
    expect(levels[0]?.unlockedLemmas).toEqual(['add_succ', 'mul_comm']);
    expect(levels[1]?.allowedTactics).toEqual(['exact', 'simp', 'intro']);
    expect(levels[1]?.unlockedLemmas).toEqual(['add_succ', 'mul_comm']);
    expect(next).toEqual({
      tactics: ['exact', 'simp', 'intro'],
      lemmas: ['add_succ', 'mul_comm'],
    });
    expect(initial).toEqual({ tactics: ['exact'], lemmas: ['add_succ'] });
  });

  it('removes only requested tactics and treats absent ids as an idempotent no-op', () => {
    const initial: NngProgressionState = {
      tactics: ['rfl', 'rw', 'exact', 'simp'],
      lemmas: ['add_zero'],
    };
    const { levels, next } = buildNngWorldLevels(
      [
        makeStep('addition-1', { removeTactics: ['rw'] }),
        makeStep('addition-2', { removeTactics: ['tauto', 'rw'] }),
        makeStep('addition-3', { addTactics: ['induction'], removeTactics: ['tauto'] }),
      ],
      initial,
    );

    expect(levels[0]?.allowedTactics).toEqual(['rfl', 'exact', 'simp']);
    expect(levels[1]?.allowedTactics).toEqual(['rfl', 'exact', 'simp']);
    expect(levels[2]?.allowedTactics).toEqual(['rfl', 'exact', 'simp', 'induction']);
    expect(levels[0]?.unlockedLemmas).toEqual(['add_zero']);
    expect(next).toEqual({
      tactics: ['rfl', 'exact', 'simp', 'induction'],
      lemmas: ['add_zero'],
    });
    expect(initial.tactics).toEqual(['rfl', 'rw', 'exact', 'simp']);
  });

  it('returns empty levels for empty steps and never mutates the inputs', () => {
    const initial: NngProgressionState = { tactics: ['rfl'], lemmas: ['add_zero'] };
    const empty = buildNngWorldLevels([], initial);

    expect(empty.levels).toEqual([]);
    expect(empty.next).toEqual({ tactics: ['rfl'], lemmas: ['add_zero'] });
    expect(buildNngWorldLevels([])).toEqual({
      levels: [],
      next: { tactics: [], lemmas: [] },
    });
    expect(initial).toEqual({ tactics: ['rfl'], lemmas: ['add_zero'] });

    const addTactics: NngTacticId[] = ['rw'];
    const addLemmas = ['succ_add'];
    const step = makeStep('addition-1', { addTactics, addLemmas, removeTactics: [] });
    const stepSnapshot = structuredClone(step);
    const initialSnapshot = structuredClone(initial);

    const { levels, next } = buildNngWorldLevels([step], initial);

    expect(levels).toHaveLength(1);
    expect(next).toEqual({ tactics: ['rfl', 'rw'], lemmas: ['add_zero', 'succ_add'] });
    expect(step).toEqual(stepSnapshot);
    expect(initial).toEqual(initialSnapshot);
    expect(step.addTactics).toBe(addTactics);
    expect(step.addLemmas).toBe(addLemmas);
  });

  it('keeps per-level allowedTactics and unlockedLemmas snapshots isolated from later steps', () => {
    const initial: NngProgressionState = { tactics: ['rfl'], lemmas: ['base'] };
    const laterTactics: NngTacticId[] = ['induction'];
    const { levels } = buildNngWorldLevels(
      [
        makeStep('addition-1', { addTactics: ['rw'], addLemmas: ['add_zero'] }),
        makeStep('addition-2', { addTactics: laterTactics, addLemmas: ['succ_add'] }),
        makeStep('addition-3', { removeTactics: ['rfl', 'rw'], addLemmas: ['mul_comm'] }),
      ],
      initial,
    );

    expect(levels[0]?.allowedTactics).toEqual(['rfl', 'rw']);
    expect(levels[0]?.unlockedLemmas).toEqual(['base', 'add_zero']);
    expect(levels[1]?.allowedTactics).toEqual(['rfl', 'rw', 'induction']);
    expect(levels[1]?.unlockedLemmas).toEqual(['base', 'add_zero', 'succ_add']);
    expect(levels[2]?.allowedTactics).toEqual(['induction']);
    expect(levels[2]?.unlockedLemmas).toEqual(['base', 'add_zero', 'succ_add', 'mul_comm']);

    laterTactics.push('simp');
    expect(levels[1]?.allowedTactics).toEqual(['rfl', 'rw', 'induction']);
    expect(levels[0]?.allowedTactics).toEqual(['rfl', 'rw']);
  });
});
