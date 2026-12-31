import { describe, expect, it, vi } from 'vitest';
import {
  buildFilteredPackIndex,
  createMathlibOnDemandLoader,
  evaluateMathlibMemoryBudget,
  evaluateOnDemandMemoryBudget,
  findHeaviestMathlibImport,
  getOnDemandBudgetLimits,
  isLightweightOnDemandExtensionId,
  isMathlibDepIndex,
  isMathlibExtensionId,
  isMathlibImport,
  isOnDemandPackImport,
  isUmbrellaMathlibImport,
  MATHLIB_BUDGET_LIMITS,
  MathlibBudgetExceededError,
  ON_DEMAND_BUDGET_LIMITS,
  OnDemandBudgetExceededError,
  moduleArtifactPaths,
  normalizePackLogicalName,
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

  it('处理 CRLF、行尾注释与未闭合块注释', () => {
    expect(parseLeanImports('import A\r\nimport B -- tail\r\n')).toEqual(['A', 'B']);
    expect(parseLeanImports('import A\n/- never closed\nimport B')).toEqual(['A']);
    expect(parseLeanImports('module\nimport Std.Data.HashMap')).toEqual(['Std.Data.HashMap']);
  });
});

describe('isMathlibImport', () => {
  it('识别 Mathlib 生态前缀但不误判 Std/Init', () => {
    expect(isMathlibImport('Mathlib')).toBe(true);
    expect(isMathlibImport('Mathlib.Tactic.Ring')).toBe(true);
    expect(isMathlibImport('Aesop.Main')).toBe(true);
    expect(isMathlibImport('Qq')).toBe(true);
    expect(isMathlibImport('ProofWidgets.Decide')).toBe(true);
    expect(isMathlibImport('MathlibExtra')).toBe(false);
    expect(isMathlibImport('Std.Data.HashMap')).toBe(false);
    expect(isMathlibImport('Init')).toBe(false);
    expect(isMathlibImport('InitReal')).toBe(false);
    expect(isMathlibImport('TeachTactics')).toBe(false);
  });
});

describe('isOnDemandPackImport', () => {
  it('recognizes Mathlib and lightweight wasm32 on-demand pack prefixes', () => {
    expect(isOnDemandPackImport('Mathlib.Tactic.Ring')).toBe(true);
    expect(isOnDemandPackImport('Aesop')).toBe(true);
    expect(isOnDemandPackImport('Plausible.Testable')).toBe(true);
    expect(isOnDemandPackImport('InitReal')).toBe(true);
    expect(isOnDemandPackImport('InitReal.Defs')).toBe(true);
    expect(isOnDemandPackImport('TeachTactics')).toBe(true);
    expect(isOnDemandPackImport('TeachTactics.Ring')).toBe(true);
    expect(isOnDemandPackImport('InitRealExtra')).toBe(false);
    expect(isOnDemandPackImport('TeachTacticsExtra')).toBe(false);
    expect(isOnDemandPackImport('Std.Data.HashMap')).toBe(false);
    expect(isOnDemandPackImport('Init')).toBe(false);
  });
});

describe('isUmbrellaMathlibImport', () => {
  it('仅拦截全量 Mathlib 伞形导入，放行 Mathlib.Tactic', () => {
    expect(isUmbrellaMathlibImport('Mathlib')).toBe(true);
    expect(isUmbrellaMathlibImport('Mathlib.Tactic')).toBe(false);
    expect(isUmbrellaMathlibImport('Mathlib.Tactic.Ring')).toBe(false);
  });
});

describe('isMathlibExtensionId', () => {
  it('只把三个 Mathlib 扩展 id 视为按需加载目标', () => {
    expect(isMathlibExtensionId('mathlib')).toBe(true);
    expect(isMathlibExtensionId('mathlib-core-tactics')).toBe(true);
    expect(isMathlibExtensionId('mathlib-full')).toBe(true);
    expect(isMathlibExtensionId('std')).toBe(false);
  });
});

describe('isMathlibDepIndex', () => {
  it('拒绝非对象、缺字段或 schema 不匹配的索引', () => {
    expect(isMathlibDepIndex(SAMPLE_DEP_INDEX)).toBe(true);
    expect(isMathlibDepIndex(null)).toBe(false);
    expect(isMathlibDepIndex('index')).toBe(false);
    expect(isMathlibDepIndex([])).toBe(false);
    expect(isMathlibDepIndex({ schema: 2, modules: {}, chunks: [] })).toBe(false);
    expect(isMathlibDepIndex({ schema: 1, modules: null, chunks: [] })).toBe(false);
    expect(isMathlibDepIndex({ schema: 1, modules: {}, chunks: {} })).toBe(false);
  });
});

describe('normalizePackLogicalName', () => {
  it('剥离压缩后缀得到逻辑分片名', () => {
    expect(normalizePackLogicalName('lean-mathlib-64-00.pack.zst.bin')).toBe(
      'lean-mathlib-64-00.pack',
    );
    expect(normalizePackLogicalName('lean-mathlib-64-00.pack.gz')).toBe('lean-mathlib-64-00.pack');
    expect(normalizePackLogicalName('lean-mathlib-64-00.pack')).toBe('lean-mathlib-64-00.pack');
  });
});

describe('findHeaviestMathlibImport', () => {
  it('跳过未知模块，并在字节数相同时按闭包模块数取更重者', () => {
    const tieIndex: MathlibDepIndex = {
      schema: 1,
      modules: {
        P: { chunk: 'chunk-0', imports: [], bytes: 10, depth: 0 },
        Q: { chunk: 'chunk-0', imports: ['R'], bytes: 10, depth: 0 },
        R: { chunk: 'chunk-0', imports: [], bytes: 0, depth: 1 },
      },
      chunks: [{ id: 'chunk-0', modules: ['P', 'Q', 'R'], bytes: 20, dependsOn: [] }],
    };

    expect(findHeaviestMathlibImport(tieIndex, ['Unknown.Mod', 'P', 'Q'])).toEqual({
      module: 'Q',
      modules: 2,
      estimatedBytes: 10,
    });
    expect(findHeaviestMathlibImport(tieIndex, ['Unknown.Mod'])).toBeUndefined();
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

  it('重复的根 import 只计一次，未命中任何模块时不给 heaviestImport', () => {
    const duplicated = planMathlibModules(SAMPLE_DEP_INDEX, ['Mathlib.Init', 'Mathlib.Init']);
    expect(duplicated.modules).toEqual(['Mathlib.Init']);
    expect(duplicated.estimatedBytes).toBe(100_000);

    const missingOnly = planMathlibModules(SAMPLE_DEP_INDEX, ['Mathlib.Unknown.Mod']);
    expect(missingOnly.modules).toEqual([]);
    expect(missingOnly.chunkIds).toEqual([]);
    expect(missingOnly.heaviestImport).toBeUndefined();
  });

  it('chunk id 按数字序排序，非 chunk-<n> 的 id 排在最后', () => {
    const index: MathlibDepIndex = {
      schema: 1,
      modules: {
        A: { chunk: 'legacy-pack', imports: [], bytes: 1, depth: 0 },
        B: { chunk: 'chunk-10', imports: [], bytes: 1, depth: 0 },
        C: { chunk: 'chunk-2', imports: [], bytes: 1, depth: 0 },
      },
      chunks: [],
    };
    expect(planMathlibModules(index, ['A', 'B', 'C']).chunkIds).toEqual([
      'chunk-2',
      'chunk-10',
      'legacy-pack',
    ]);
  });
});

describe('moduleArtifactPaths', () => {
  it('把点分模块展开成全部 Lean 产物相对路径', () => {
    expect(moduleArtifactPaths('Mathlib.Tactic.Ring')).toEqual([
      'Mathlib/Tactic/Ring.olean',
      'Mathlib/Tactic/Ring.olean.server',
      'Mathlib/Tactic/Ring.olean.private',
      'Mathlib/Tactic/Ring.ilean',
      'Mathlib/Tactic/Ring.ir',
      'Mathlib/Tactic/Ring.ir.sig',
    ]);
  });
});

describe('selectPackChunksForModules', () => {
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

  it('空模块、空分片表或空文件表直接返回空数组', () => {
    expect(selectPackChunksForModules(packIndex, [])).toEqual([]);
    expect(
      selectPackChunksForModules({ chunks: [], files: packIndex.files }, ['Mathlib.Init']),
    ).toEqual([]);
    expect(
      selectPackChunksForModules({ chunks: packIndex.chunks, files: [] }, ['Mathlib.Init']),
    ).toEqual([]);
    expect(selectPackChunksForModules(packIndex, ['Mathlib.Unknown'])).toEqual([]);
  });
});

describe('buildFilteredPackIndex', () => {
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

  it('没有任何已落盘分片时返回空索引', () => {
    expect(buildFilteredPackIndex(packIndex, new Set())).toEqual({ chunks: [], files: [] });
  });

  it('merges overlapping chunk intervals without double-counting covered bytes', () => {
    const overlapping: PackIndexLike = {
      chunks: [
        { path: 'chunk-a.pack.zst.bin', offset: 0, uncompressedBytes: 60 },
        { path: 'chunk-b.pack.zst.bin', offset: 20, uncompressedBytes: 80 },
      ],
      files: [
        { path: 'Mathlib/Full.olean', offset: 0, bytes: 100 },
        // Spans [0, 120): chunks only cover [0, 100), so naive double-counting (60 + 80 = 140) must not misclassify.
        { path: 'Mathlib/Partial.olean', offset: 0, bytes: 120 },
      ],
    };
    const filtered = buildFilteredPackIndex(overlapping, new Set(['chunk-a.pack', 'chunk-b.pack']));
    expect(filtered.files.map((f) => f.path)).toEqual(['Mathlib/Full.olean']);

    // Gap case: [0, 50) + [0, 50) covers only 50 bytes, not 100 bytes.
    const dupChunkGap: PackIndexLike = {
      chunks: [
        { path: 'chunk-a.pack.zst.bin', offset: 0, uncompressedBytes: 50 },
        { path: 'chunk-b.pack.zst.bin', offset: 0, uncompressedBytes: 50 },
      ],
      files: [{ path: 'Mathlib/Gap.olean', offset: 0, bytes: 100 }],
    };
    expect(
      buildFilteredPackIndex(dupChunkGap, new Set(['chunk-a.pack', 'chunk-b.pack'])).files,
    ).toEqual([]);
  });

  it('文件表乱序时先按偏移排序再判定完整覆盖', () => {
    const unsorted: PackIndexLike = {
      chunks: [{ path: 'p0.pack.zst.bin', offset: 0, uncompressedBytes: 100 }],
      files: [
        { path: 'later.olean', offset: 60, bytes: 20 },
        { path: 'earlier.olean', offset: 10, bytes: 20 },
      ],
    };
    const filtered = buildFilteredPackIndex(unsorted, new Set(['p0.pack']));
    expect(filtered.files.map((file) => file.path)).toEqual(['earlier.olean', 'later.olean']);
  });
});

describe('MathlibBudgetExceededError', () => {
  it('按拦截原因生成可读提示，并允许调用方覆盖文案', () => {
    const base = {
      allowed: false,
      moduleCount: 4000,
      maxModules: 3500,
      estimatedBytes: 12 * 1024 * 1024,
      maxBytes: 1024 * 1024,
    };
    expect(
      new MathlibBudgetExceededError({ ...base, reason: 'too-many-modules' }).message,
    ).toContain('exceeds browser safety limit');
    expect(
      new MathlibBudgetExceededError({ ...base, reason: 'raw-bytes-exceeded' }).message,
    ).toContain('exceeds browser memory budget');
    expect(
      new MathlibBudgetExceededError({
        ...base,
        reason: 'insufficient-storage',
        requiredStorageBytes: 200 * 1024 * 1024,
        availableStorageBytes: 10 * 1024 * 1024,
      }).message,
    ).toContain('Insufficient browser storage');
    expect(new MathlibBudgetExceededError({ ...base, reason: 'ok' }).message).toBe(
      'Mathlib budget check failed.',
    );
    const custom = new MathlibBudgetExceededError({ ...base, reason: 'ok' }, 'custom limit');
    expect(custom.message).toBe('custom limit');
    expect(custom.name).toBe('MathlibBudgetExceededError');
  });

  it('为四种预算超限原因补充精准子模块导入建议', () => {
    const base = {
      allowed: false,
      moduleCount: 4000,
      maxModules: 3500,
      estimatedBytes: 12 * 1024 * 1024,
      maxBytes: 1024 * 1024,
      estimatedPeakMemoryBytes: 2048 * 1024 * 1024,
      maxPeakMemoryBytes: 1024 * 1024 * 1024,
      requiredStorageBytes: 200 * 1024 * 1024,
      availableStorageBytes: 10 * 1024 * 1024,
    };
    const reasons = [
      'too-many-modules',
      'raw-bytes-exceeded',
      'peak-memory-exceeded',
      'insufficient-storage',
    ] as const;
    for (const reason of reasons) {
      const message = new MathlibBudgetExceededError({ ...base, reason }).message;
      expect(message).toContain('Import specific submodules');
      expect(message).toContain('Mathlib.Tactic.Ring');
      expect(message).toContain('Mathlib.Tactic.Linarith');
      expect(message).toContain('Mathlib.Tactic.NormNum');
    }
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

  it('lifts artificial module count and raw byte caps on both low and standard tiers while allowing Mathlib.Tactic', () => {
    expect(MATHLIB_BUDGET_LIMITS.low.maxModules).toBe(Number.POSITIVE_INFINITY);
    expect(MATHLIB_BUDGET_LIMITS.standard.maxModules).toBe(Number.POSITIVE_INFINITY);
    expect(MATHLIB_BUDGET_LIMITS.low.maxRawBytes).toBe(Number.POSITIVE_INFINITY);
    expect(MATHLIB_BUDGET_LIMITS.standard.maxRawBytes).toBe(Number.POSITIVE_INFINITY);
    expect(ON_DEMAND_BUDGET_LIMITS.wasm32.low.maxModules).toBe(Number.POSITIVE_INFINITY);
    expect(ON_DEMAND_BUDGET_LIMITS.wasm32.standard.maxModules).toBe(Number.POSITIVE_INFINITY);
    expect(ON_DEMAND_BUDGET_LIMITS.wasm32.low.maxRawBytes).toBe(Number.POSITIVE_INFINITY);
    expect(ON_DEMAND_BUDGET_LIMITS.wasm32.standard.maxRawBytes).toBe(Number.POSITIVE_INFINITY);

    const tacticAllowed = evaluateMathlibMemoryBudget({
      imports: ['Mathlib.Tactic'],
      plan: {
        modules: Array.from({ length: 4000 }, (_, i) => `M${i}`),
        chunkIds: ['chunk-0'],
        missing: [],
        estimatedBytes: 2500 * 1024 * 1024,
      },
      tier: 'standard',
    });
    expect(tacticAllowed.allowed).toBe(true);
    expect(tacticAllowed.reason).toBe('ok');
    expect(tacticAllowed.maxModules).toBe(Number.POSITIVE_INFINITY);
    expect(tacticAllowed.maxBytes).toBe(Number.POSITIVE_INFINITY);

    const lowTierLargeClosure = evaluateMathlibMemoryBudget({
      imports: ['Mathlib.Tactic'],
      plan: {
        modules: Array.from({ length: 1500 }, (_, i) => `M${i}`),
        chunkIds: ['chunk-0'],
        missing: [],
        estimatedBytes: 600 * 1024 * 1024,
      },
      tier: 'low',
    });
    expect(lowTierLargeClosure.allowed).toBe(true);
    expect(lowTierLargeClosure.reason).toBe('ok');
    expect(lowTierLargeClosure.maxBytes).toBe(Number.POSITIVE_INFINITY);
  });

  it('显式指定有限 maxModules 或 maxRawBytes 覆写时拦截超限并归因最重 import', () => {
    const heaviestImport = { module: 'Mathlib.Tactic.Big', modules: 4200, estimatedBytes: 1 };
    const decision = evaluateMathlibMemoryBudget({
      imports: ['Mathlib.Tactic.Big'],
      maxModules: 3500,
      plan: {
        modules: Array.from({ length: 4000 }, (_, i) => `M${i}`),
        chunkIds: ['chunk-0'],
        missing: [],
        estimatedBytes: 1,
        heaviestImport,
      },
      tier: 'standard',
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe('too-many-modules');
    expect(decision.maxModules).toBe(3500);
    expect(decision.heaviestImport).toEqual(heaviestImport);

    const tooLarge = evaluateMathlibMemoryBudget({
      imports: ['Mathlib.Analysis.Calculus'],
      maxRawBytes: 1200 * 1024 * 1024,
      plan: {
        modules: ['Mathlib.Analysis.Calculus'],
        chunkIds: ['chunk-0'],
        missing: [],
        estimatedBytes: 1200 * 1024 * 1024 + 1,
        heaviestImport: {
          module: 'Mathlib.Analysis.Calculus',
          modules: 1,
          estimatedBytes: 1200 * 1024 * 1024 + 1,
        },
      },
      tier: 'standard',
    });
    expect(tooLarge.allowed).toBe(false);
    expect(tooLarge.reason).toBe('raw-bytes-exceeded');
    expect(tooLarge.maxBytes).toBe(1200 * 1024 * 1024);
    expect(tooLarge.heaviestImport?.module).toBe('Mathlib.Analysis.Calculus');

    const bytesOnly = evaluateMathlibMemoryBudget({
      imports: ['Mathlib.Tactic.Big'],
      maxRawBytes: 300 * 1024 * 1024,
      plan: {
        modules: ['Mathlib.Tactic.Big'],
        chunkIds: ['chunk-0'],
        missing: [],
        estimatedBytes: 300 * 1024 * 1024 + 1,
      },
      tier: 'low',
    });
    expect(bytesOnly.reason).toBe('raw-bytes-exceeded');
    expect(bytesOnly.heaviestImport).toBeUndefined();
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
    expect(decision.requiredStorageBytes).toBe(250 * 1024 * 1024);
    expect(decision.availableStorageBytes).toBe(200 * 1024 * 1024);
  });

  it('允许预算内导入，且存储未知或无需下载时跳过磁盘拦截', () => {
    const decision = evaluateMathlibMemoryBudget({
      imports: ['Mathlib.Data.Set.Defs'],
      plan: planMathlibModules(SAMPLE_DEP_INDEX, ['Mathlib.Data.Set.Defs']),
      tier: 'standard',
      requiredDownloadRawBytes: 50 * 1024 * 1024,
      storageFreeBytes: 1024 * 1024 * 1024,
    });
    expect(decision.allowed).toBe(true);
    expect(decision.reason).toBe('ok');

    const unknownStorage = evaluateMathlibMemoryBudget({
      imports: ['Mathlib.Data.Set.Defs'],
      plan: planMathlibModules(SAMPLE_DEP_INDEX, ['Mathlib.Data.Set.Defs']),
      tier: 'low',
      storageFreeBytes: null,
    });
    expect(unknownStorage.allowed).toBe(true);

    const nothingToDownload = evaluateMathlibMemoryBudget({
      imports: ['Mathlib.Data.Set.Defs'],
      plan: planMathlibModules(SAMPLE_DEP_INDEX, ['Mathlib.Data.Set.Defs']),
      tier: 'low',
      requiredDownloadRawBytes: 0,
      storageFreeBytes: 1,
    });
    expect(nothingToDownload.allowed).toBe(true);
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

  it('重复 ensure 直接复用已加载分片并汇报全程进度', async () => {
    const fetchChunk = vi.fn(async () => new Uint8Array([0]));
    const progress: Array<{ chunk: string; loaded: number; total: number; modules: number }> = [];
    const loader = createMathlibOnDemandLoader(SAMPLE_DEP_INDEX, {
      fetchChunk,
      onProgress: (entry) => progress.push(entry),
    });

    const first = await loader.ensure(['Mathlib.Data.Set.Defs']);
    expect(first.loadedChunks).toEqual(['chunk-0']);
    expect(first.reusedChunks).toBe(0);

    const second = await loader.ensure(['Mathlib.Data.Set.Defs']);
    expect(second.loadedChunks).toEqual([]);
    expect(second.reusedChunks).toBe(1);
    expect(fetchChunk).toHaveBeenCalledTimes(1);
    expect(progress.map((entry) => entry.loaded)).toEqual([1, 0]);
    expect(progress[0]).toMatchObject({ chunk: 'chunk-0', total: 1, modules: 2 });

    // plan() 暴露与 ensure 相同的闭包计算，不改动已加载状态。
    expect(loader.plan(['Mathlib.Data.Set.Defs']).chunkIds).toEqual(['chunk-0']);
    expect(loader.stats().loadedChunks).toEqual(['chunk-0']);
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

  it('aborts immediately without invoking onProgress when signal aborts during chunk load', async () => {
    const controller = new AbortController();
    const onProgress = vi.fn();
    const loader = createMathlibOnDemandLoader(SAMPLE_DEP_INDEX, {
      fetchChunk: async () => {
        controller.abort();
        return new Uint8Array([1, 2, 3]);
      },
      onProgress,
    });
    await expect(loader.ensure(['Mathlib.Init'], { signal: controller.signal })).rejects.toThrow(
      /aborted/i,
    );
    expect(onProgress).not.toHaveBeenCalled();
  });

  it('索引 schema 不匹配或缺少分片条目时立即抛错', async () => {
    expect(() =>
      createMathlibOnDemandLoader(
        { schema: 2, modules: {}, chunks: [] } as unknown as MathlibDepIndex,
        {
          fetchChunk: async () => new Uint8Array(),
        },
      ),
    ).toThrow(/Unsupported Mathlib on-demand index schema/);

    const brokenIndex: MathlibDepIndex = {
      schema: 1,
      modules: { 'Mathlib.Missing': { chunk: 'chunk-9', imports: [], bytes: 1, depth: 0 } },
      chunks: [],
    };
    const loader = createMathlibOnDemandLoader(brokenIndex, {
      fetchChunk: async () => new Uint8Array(),
    });
    await expect(loader.ensure(['Mathlib.Missing'])).rejects.toThrow(/missing chunk chunk-9/);
  });

  it('fetch 或挂载失败时不标记已加载，后续 ensure 会重新拉取', async () => {
    const fetchChunk = vi
      .fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValue(new Uint8Array([1]));
    const loader = createMathlibOnDemandLoader(SAMPLE_DEP_INDEX, { fetchChunk });

    await expect(loader.ensure(['Mathlib.Init'])).rejects.toThrow('network down');
    expect(loader.stats().loadedChunks).toEqual([]);

    const retry = await loader.ensure(['Mathlib.Init']);
    expect(retry.loadedChunks).toEqual(['chunk-0']);
    expect(fetchChunk).toHaveBeenCalledTimes(2);
  });
});

describe('wasm32 on-demand protocol & peak-memory guardrails', () => {
  const MIB = 1024 * 1024;

  it('exposes arch-aware limits with <= 800 MiB peak on wasm32 low and <= 4 GiB on standard', () => {
    expect(isLightweightOnDemandExtensionId('aesop')).toBe(true);
    expect(isLightweightOnDemandExtensionId('plausible')).toBe(true);
    expect(isLightweightOnDemandExtensionId('teaching-tactics')).toBe(true);
    expect(isLightweightOnDemandExtensionId('init-real')).toBe(true);
    expect(isLightweightOnDemandExtensionId('mathlib')).toBe(false);

    expect(ON_DEMAND_BUDGET_LIMITS.wasm32.low.maxPeakMemoryBytes).toBe(800 * MIB);
    expect(ON_DEMAND_BUDGET_LIMITS.wasm32.standard.maxPeakMemoryBytes).toBe(4096 * MIB);
    expect(getOnDemandBudgetLimits('low', 'wasm32').maxPeakMemoryBytes).toBe(800 * MIB);
    expect(getOnDemandBudgetLimits('low', 'wasm64').maxPeakMemoryBytes).toBeUndefined();
  });

  it('rejects wasm32 low 1 GiB tier when baseline + closure exceeds 800 MiB peak budget', () => {
    const decision = evaluateOnDemandMemoryBudget({
      arch: 'wasm32',
      tier: 'low',
      imports: ['Aesop.Main'],
      plan: {
        modules: ['Aesop.Main', 'Aesop.Tree'],
        chunkIds: ['chunk-0'],
        missing: [],
        estimatedBytes: 260 * MIB,
        heaviestImport: { module: 'Aesop.Main', modules: 2, estimatedBytes: 260 * MIB },
      },
      baselineMemoryBytes: 560 * MIB, // 560 + 260 = 820 MiB > 800 MiB
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe('peak-memory-exceeded');
    expect(decision.arch).toBe('wasm32');
    expect(decision.tier).toBe('low');
    expect(decision.estimatedPeakMemoryBytes).toBe(820 * MIB);
    expect(decision.maxPeakMemoryBytes).toBe(800 * MIB);
    expect(decision.heaviestImport?.module).toBe('Aesop.Main');

    const error = new OnDemandBudgetExceededError(decision);
    expect(error.message).toMatch(/820 MiB/);
    expect(error.message).toMatch(/800 MiB/);
    expect(error.message).toMatch(/wasm32 low/);
  });

  it('allows lightweight Aesop/Plausible closure on wasm32 low tier within 800 MiB peak budget', () => {
    const decision = evaluateOnDemandMemoryBudget({
      arch: 'wasm32',
      tier: 'low',
      imports: ['Aesop', 'Plausible'],
      plan: {
        modules: ['Aesop', 'Plausible'],
        chunkIds: ['chunk-0'],
        missing: [],
        estimatedBytes: 40 * MIB,
      },
      baselineMemoryBytes: 256 * MIB, // 256 + 40 = 296 MiB <= 800 MiB
    });

    expect(decision.allowed).toBe(true);
    expect(decision.reason).toBe('ok');
    expect(decision.estimatedPeakMemoryBytes).toBe(296 * MIB);
    expect(decision.maxPeakMemoryBytes).toBe(800 * MIB);
  });

  it('respects host-downgraded maxMemoryBytes override on wasm32 standard tier', () => {
    const decision = evaluateOnDemandMemoryBudget({
      arch: 'wasm32',
      tier: 'standard',
      imports: ['Mathlib.Tactic.Ring'],
      plan: {
        modules: ['Mathlib.Tactic.Ring'],
        chunkIds: ['chunk-0'],
        missing: [],
        estimatedBytes: 300 * MIB,
      },
      baselineMemoryBytes: 512 * MIB,
      maxPeakMemoryBytes: 768 * MIB,
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe('peak-memory-exceeded');
    expect(decision.maxPeakMemoryBytes).toBe(768 * MIB);
  });

  it('遇到 Object.prototype 键名（如 constructor/toString）时不抛异常并计入 missing', () => {
    const index = {
      schema: 1 as const,
      extension: 'mathlib',
      chunks: [],
      modules: {},
    };
    const plan = planMathlibModules(index, ['constructor', 'toString', 'hasOwnProperty']);
    expect(plan.modules).toEqual([]);
    expect(plan.missing).toEqual(['constructor', 'hasOwnProperty', 'toString']);
    expect(plan.heaviestImport).toBeUndefined();
  });
});
