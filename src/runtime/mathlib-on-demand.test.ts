import { describe, expect, it, vi } from 'vitest';
import {
  buildFilteredPackIndex,
  createMathlibOnDemandLoader,
  evaluateMathlibMemoryBudget,
  isMathlibExtensionId,
  isMathlibImport,
  isUmbrellaMathlibImport,
  MATHLIB_BUDGET_LIMITS,
  MathlibBudgetExceededError,
  parseLeanImports,
  planMathlibModules,
  selectPackChunksForModules,
  type MathlibDepIndex,
  type PackIndexLike,
} from './mathlib-on-demand';

const SAMPLE_DEP_INDEX: MathlibDepIndex = {
  schema: 1,
  modules: {
    'Mathlib.Init': { chunk: 'chunk-0', imports: [], bytes: 100_000, depth: 0 },
    'Mathlib.Data.Set.Defs': {
      chunk: 'chunk-0',
      imports: ['Mathlib.Init'],
      bytes: 200_000,
      depth: 1,
    },
    'Mathlib.Tactic.SimpRw': {
      chunk: 'chunk-1',
      imports: ['Mathlib.Init'],
      bytes: 300_000,
      depth: 1,
    },
    'Mathlib.Tactic.Ring': {
      chunk: 'chunk-2',
      imports: ['Mathlib.Data.Set.Defs', 'Mathlib.Tactic.SimpRw'],
      bytes: 500_000,
      depth: 2,
    },
  },
  chunks: [
    {
      id: 'chunk-0',
      modules: ['Mathlib.Init', 'Mathlib.Data.Set.Defs'],
      bytes: 300_000,
      dependsOn: [],
    },
    {
      id: 'chunk-1',
      modules: ['Mathlib.Tactic.SimpRw'],
      bytes: 300_000,
      dependsOn: ['chunk-0'],
    },
    {
      id: 'chunk-2',
      modules: ['Mathlib.Tactic.Ring'],
      bytes: 500_000,
      dependsOn: ['chunk-0', 'chunk-1'],
    },
  ],
};

describe('parseLeanImports', () => {
  it('parses top-level imports while ignoring line and nested block comments', () => {
    const code = `
-- top comment
/- outer /- nested comment
import Mathlib.Fake
-/ still comment -/
prelude
import Mathlib.Data.Set.Defs
public import Mathlib.Tactic.Ring
private import Aesop -- trailing comment
import all Qq.Typ
import Mathlib.Data.Set.Defs

theorem foo : True := trivial
import Mathlib.AfterDecl
`;
    expect(parseLeanImports(code)).toEqual([
      'Mathlib.Data.Set.Defs',
      'Mathlib.Tactic.Ring',
      'Aesop',
      'Qq.Typ',
    ]);
  });

  it('returns empty array when file has no import preamble', () => {
    expect(parseLeanImports('theorem x : 1 = 1 := rfl')).toEqual([]);
  });
});

describe('Mathlib import and extension predicates', () => {
  it('identifies Mathlib ecosystem imports and umbrella imports', () => {
    expect(isMathlibImport('Mathlib')).toBe(true);
    expect(isMathlibImport('Mathlib.Tactic.Ring')).toBe(true);
    expect(isMathlibImport('Aesop.Main')).toBe(true);
    expect(isMathlibImport('Qq')).toBe(true);
    expect(isMathlibImport('Std.Data.HashMap')).toBe(false);
    expect(isMathlibImport('Init')).toBe(false);

    expect(isUmbrellaMathlibImport('Mathlib')).toBe(true);
    expect(isUmbrellaMathlibImport('Mathlib.Tactic')).toBe(true);
    expect(isUmbrellaMathlibImport('Mathlib.Tactic.Ring')).toBe(false);

    expect(isMathlibExtensionId('mathlib')).toBe(true);
    expect(isMathlibExtensionId('mathlib-core-tactics')).toBe(true);
    expect(isMathlibExtensionId('mathlib-full')).toBe(true);
    expect(isMathlibExtensionId('std')).toBe(false);
  });
});

describe('planMathlibModules', () => {
  it('computes transitive closure, sorted chunk ids, missing modules, and estimated bytes', () => {
    const plan = planMathlibModules(SAMPLE_DEP_INDEX, [
      'Mathlib.Tactic.Ring',
      'Mathlib.Unknown.Mod',
    ]);
    expect(plan.modules).toEqual([
      'Mathlib.Data.Set.Defs',
      'Mathlib.Init',
      'Mathlib.Tactic.Ring',
      'Mathlib.Tactic.SimpRw',
    ]);
    expect(plan.chunkIds).toEqual(['chunk-0', 'chunk-1', 'chunk-2']);
    expect(plan.missing).toEqual(['Mathlib.Unknown.Mod']);
    expect(plan.estimatedBytes).toBe(1_100_000);
    expect(plan.heaviestImport).toEqual({
      module: 'Mathlib.Tactic.Ring',
      modules: 4,
      estimatedBytes: 1_100_000,
    });
  });
});

describe('selectPackChunksForModules & buildFilteredPackIndex', () => {
  const packIndex: PackIndexLike = {
    chunks: [
      { path: 'lean-mathlib-full-64-00.pack.zst.bin', offset: 0, uncompressedBytes: 100 },
      { path: 'lean-mathlib-full-64-01.pack.zst.bin', offset: 100, uncompressedBytes: 100 },
      { path: 'lean-mathlib-full-64-02.pack.zst.bin', offset: 200, uncompressedBytes: 100 },
    ],
    files: [
      { path: 'Mathlib/Init.olean', offset: 0, bytes: 40 },
      { path: 'Mathlib/Init.ilean', offset: 40, bytes: 20 },
      // Cross-chunk file spanning chunk 00 and chunk 01
      { path: 'Mathlib/Data/Set/Defs.olean', offset: 80, bytes: 50 },
      { path: 'Mathlib/Tactic/Ring.olean', offset: 210, bytes: 60 },
    ],
  };

  it('selects all overlapping chunks including cross-chunk files', () => {
    expect(selectPackChunksForModules(packIndex, ['Mathlib.Init'])).toEqual([
      'lean-mathlib-full-64-00.pack.zst.bin',
    ]);
    expect(selectPackChunksForModules(packIndex, ['Mathlib.Data.Set.Defs'])).toEqual([
      'lean-mathlib-full-64-00.pack.zst.bin',
      'lean-mathlib-full-64-01.pack.zst.bin',
    ]);
    expect(selectPackChunksForModules(packIndex, ['Mathlib.Tactic.Ring'])).toEqual([
      'lean-mathlib-full-64-02.pack.zst.bin',
    ]);
  });

  it('filters PackIndex to only completely covered files so mountLibraries never truncates', () => {
    const filtered0 = buildFilteredPackIndex(packIndex, new Set(['lean-mathlib-full-64-00.pack']));
    expect(filtered0.chunks.map((c) => c.path)).toEqual(['lean-mathlib-full-64-00.pack.zst.bin']);
    // Cross-chunk Defs.olean is excluded when chunk-01 is missing
    expect(filtered0.files.map((f) => f.path)).toEqual([
      'Mathlib/Init.olean',
      'Mathlib/Init.ilean',
    ]);

    const filtered01 = buildFilteredPackIndex(
      packIndex,
      new Set(['lean-mathlib-full-64-00.pack', 'lean-mathlib-full-64-01.pack']),
    );
    expect(filtered01.files.map((f) => f.path)).toEqual([
      'Mathlib/Init.olean',
      'Mathlib/Init.ilean',
      'Mathlib/Data/Set/Defs.olean',
    ]);
  });
});

describe('evaluateMathlibMemoryBudget', () => {
  it('blocks umbrella imports immediately', () => {
    const decision = evaluateMathlibMemoryBudget({
      imports: ['Mathlib'],
      plan: { modules: ['Mathlib'], chunkIds: ['chunk-0'], missing: [], estimatedBytes: 1000 },
      tier: 'standard',
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe('umbrella-import');
    expect(decision.umbrellaImports).toEqual(['Mathlib']);
    expect(new MathlibBudgetExceededError(decision).message).toContain('Mathlib');
  });

  it('blocks closures exceeding tier module or raw byte limits', () => {
    const tooMany = evaluateMathlibMemoryBudget({
      imports: ['Mathlib.Analysis.Calculus'],
      plan: {
        modules: Array.from(
          { length: MATHLIB_BUDGET_LIMITS.low.maxModules + 1 },
          (_, i) => `M${i}`,
        ),
        chunkIds: ['chunk-0'],
        missing: [],
        estimatedBytes: 100_000,
      },
      tier: 'low',
    });
    expect(tooMany.allowed).toBe(false);
    expect(tooMany.reason).toBe('too-many-modules');

    expect(MATHLIB_BUDGET_LIMITS.low.maxRawBytes).toBe(300 * 1024 * 1024);
    expect(MATHLIB_BUDGET_LIMITS.standard.maxRawBytes).toBe(1200 * 1024 * 1024);

    const tooLarge = evaluateMathlibMemoryBudget({
      imports: ['Mathlib.Analysis.Calculus'],
      plan: {
        modules: ['Mathlib.Analysis.Calculus'],
        chunkIds: ['chunk-0'],
        missing: [],
        estimatedBytes: MATHLIB_BUDGET_LIMITS.standard.maxRawBytes + 1,
        heaviestImport: {
          module: 'Mathlib.Analysis.Calculus',
          modules: 1,
          estimatedBytes: MATHLIB_BUDGET_LIMITS.standard.maxRawBytes + 1,
        },
      },
      tier: 'standard',
    });
    expect(tooLarge.allowed).toBe(false);
    expect(tooLarge.reason).toBe('raw-bytes-exceeded');
    expect(tooLarge.heaviestImport?.module).toBe('Mathlib.Analysis.Calculus');
  });

  it('blocks when free browser storage lacks headroom', () => {
    const decision = evaluateMathlibMemoryBudget({
      imports: ['Mathlib.Tactic.Ring'],
      plan: {
        modules: ['Mathlib.Tactic.Ring'],
        chunkIds: ['chunk-0'],
        missing: [],
        estimatedBytes: 20 * 1024 * 1024,
      },
      tier: 'standard',
      requiredDownloadRawBytes: 100 * 1024 * 1024,
      storageFreeBytes: 200 * 1024 * 1024, // needs 100 + 150 = 250 MiB
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe('insufficient-storage');
  });

  it('allows well-scoped imports within budget', () => {
    const decision = evaluateMathlibMemoryBudget({
      imports: ['Mathlib.Data.Set.Defs'],
      plan: planMathlibModules(SAMPLE_DEP_INDEX, ['Mathlib.Data.Set.Defs']),
      tier: 'standard',
      requiredDownloadRawBytes: 50 * 1024 * 1024,
      storageFreeBytes: 1024 * 1024 * 1024,
    });
    expect(decision.allowed).toBe(true);
    expect(decision.reason).toBe('ok');
  });
});

describe('createMathlibOnDemandLoader', () => {
  it('loads chunks in dependency order, deduplicates in-flight fetches, and tracks stats', async () => {
    const fetched: string[] = [];
    const mounted: string[] = [];
    const fetchChunk = vi.fn(async (chunk: { id: string }) => {
      fetched.push(chunk.id);
      return new Uint8Array([1, 2, 3]);
    });
    const onChunk = vi.fn(async (chunk: { id: string }) => {
      mounted.push(chunk.id);
    });
    const loader = createMathlibOnDemandLoader(SAMPLE_DEP_INDEX, { fetchChunk, onChunk });

    const [r1, r2] = await Promise.all([
      loader.ensure(['Mathlib.Tactic.Ring']),
      loader.prefetch(['Mathlib.Tactic.Ring']),
    ]);

    expect(fetched).toEqual(['chunk-0', 'chunk-1', 'chunk-2']);
    expect(mounted).toEqual(['chunk-0', 'chunk-1', 'chunk-2']);
    expect(r1.loadedChunks.length + r2.loadedChunks.length).toBe(3);
    expect(loader.stats().loadedChunks).toEqual(['chunk-0', 'chunk-1', 'chunk-2']);
  });

  it('aborts cleanly when signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const loader = createMathlibOnDemandLoader(SAMPLE_DEP_INDEX, {
      fetchChunk: async () => new Uint8Array(),
    });
    await expect(loader.ensure(['Mathlib.Init'], { signal: controller.signal })).rejects.toThrow(
      /aborted/i,
    );
  });
});
