/**
 * Mathlib 按需加载与内存预算门卫（兼容 Qedium/lean4-wasm `mathlib-loader.mjs` schema = 1）：
 *
 * 职责：
 * 1. 解析用户 Lean 代码顶部的 `import` 列表（忽略单行/嵌套块注释）；
 * 2. 基于 `mathlib-ondemand-index.json`（schema = 1）计算最小传递依赖闭包；
 * 3. 在拉取分片前做设备档位与 OPFS 剩余空间预算拦截（阻断全量伞形 `import Mathlib`）；
 * 4. 仅挑选覆盖所需模块（含跨分片 `.olean/.ilean/.ir` 文件）的 pack 分片，并裁剪出合法的
 *    `PackIndex`，让 `wasm64-process-worker.ts` 零改动完成 OPFS 0 字节懒挂载。
 */
import type { MemoryTier } from '../site/device';

const MIB = 1024 * 1024;

export type MathlibDepModuleEntry = {
  readonly chunk: string;
  readonly imports: readonly string[];
  readonly bytes: number;
  readonly depth: number;
};

export type MathlibDepChunkEntry = {
  readonly id: string;
  readonly modules: readonly string[];
  readonly bytes: number;
  readonly dependsOn: readonly string[];
};

export type MathlibDepIndex = {
  readonly schema: 1;
  readonly generatedAt?: string;
  readonly modules: Readonly<Record<string, MathlibDepModuleEntry>>;
  readonly chunks: readonly MathlibDepChunkEntry[];
};

export type MathlibHeavyImport = {
  readonly module: string;
  readonly modules: number;
  readonly estimatedBytes: number;
};

export type MathlibModulePlan = {
  readonly modules: readonly string[];
  readonly chunkIds: readonly string[];
  readonly missing: readonly string[];
  readonly estimatedBytes: number;
  /** 贡献最大传递闭包的单个用户 import（用于预算拦截与硬限归因提示）。 */
  readonly heaviestImport?: MathlibHeavyImport;
};

export type PackIndexChunk = {
  readonly path: string;
  readonly offset: number;
  readonly uncompressedBytes: number;
  readonly uncompressedSha256?: string;
};

export type PackIndexFile = {
  readonly path: string;
  readonly offset: number;
  readonly bytes: number;
};

export type PackIndexLike = {
  readonly chunks: readonly PackIndexChunk[];
  readonly files: readonly PackIndexFile[];
};

export type MathlibBudgetReason =
  'ok' | 'umbrella-import' | 'too-many-modules' | 'raw-bytes-exceeded' | 'insufficient-storage';

export type MathlibBudgetDecision = {
  readonly allowed: boolean;
  readonly reason: MathlibBudgetReason;
  readonly moduleCount: number;
  readonly maxModules: number;
  readonly estimatedBytes: number;
  readonly maxBytes: number;
  readonly umbrellaImports?: readonly string[];
  readonly heaviestImport?: MathlibHeavyImport;
  readonly requiredStorageBytes?: number;
  readonly availableStorageBytes?: number;
};

export type MathlibOnDemandProgress = {
  readonly chunk: string;
  readonly loaded: number;
  readonly total: number;
  readonly modules: number;
};

export const MATHLIB_BUDGET_LIMITS: Readonly<
  Record<
    MemoryTier,
    {
      readonly maxModules: number;
      readonly maxRawBytes: number;
      readonly storageHeadroomBytes: number;
    }
  >
> = {
  low: {
    maxModules: 1200,
    maxRawBytes: 300 * MIB,
    storageHeadroomBytes: 150 * MIB,
  },
  standard: {
    maxModules: 3500,
    maxRawBytes: 1200 * MIB,
    storageHeadroomBytes: 150 * MIB,
  },
};

const MATHLIB_PREFIXES = ['Mathlib', 'Aesop', 'Qq', 'ProofWidgets', 'Plausible'] as const;
const UMBRELLA_IMPORTS = new Set(['Mathlib', 'Mathlib.Tactic']);
const ARTIFACT_SUFFIXES = [
  '.olean',
  '.olean.server',
  '.olean.private',
  '.ilean',
  '.ir',
  '.ir.sig',
] as const;

export const MATHLIB_EXTENSION_IDS = new Set(['mathlib', 'mathlib-core-tactics', 'mathlib-full']);

export const isMathlibExtensionId = (id: string): boolean => MATHLIB_EXTENSION_IDS.has(id);

export const isMathlibImport = (moduleName: string): boolean =>
  MATHLIB_PREFIXES.some((prefix) => moduleName === prefix || moduleName.startsWith(`${prefix}.`));

export const isUmbrellaMathlibImport = (moduleName: string): boolean =>
  UMBRELLA_IMPORTS.has(moduleName);

export const normalizePackLogicalName = (chunkPath: string): string =>
  chunkPath.replace(/\.(gz|zst)(\.bin)?$/, '');

export class MathlibBudgetExceededError extends Error {
  readonly decision: MathlibBudgetDecision;

  constructor(decision: MathlibBudgetDecision, message?: string) {
    super(message ?? formatBudgetErrorFallback(decision));
    this.name = 'MathlibBudgetExceededError';
    this.decision = decision;
  }
}

const formatBudgetErrorFallback = (decision: MathlibBudgetDecision): string => {
  switch (decision.reason) {
    case 'umbrella-import':
      return `Umbrella import blocked (${(decision.umbrellaImports ?? []).join(', ')}); import specific modules such as Mathlib.Tactic.Ring or Mathlib.Data.Set.Defs instead.`;
    case 'too-many-modules':
      return `Mathlib import closure (${decision.moduleCount} modules) exceeds browser safety limit (${decision.maxModules} modules).`;
    case 'raw-bytes-exceeded':
      return `Mathlib import closure (~${Math.round(decision.estimatedBytes / MIB)} MiB) exceeds browser memory budget (${Math.round(decision.maxBytes / MIB)} MiB).`;
    case 'insufficient-storage':
      return `Insufficient browser storage for Mathlib chunks (need ~${Math.round((decision.requiredStorageBytes ?? 0) / MIB)} MiB, free ~${Math.round((decision.availableStorageBytes ?? 0) / MIB)} MiB).`;
    default:
      return 'Mathlib budget check failed.';
  }
};

/** 剥离 Lean 单行注释 `--` 与嵌套块注释 `/- ... -/`（保留换行符以维持按行解析）。 */
const stripLeanComments = (code: string): string => {
  let out = '';
  let i = 0;
  let blockDepth = 0;
  while (i < code.length) {
    const ch = code[i]!;
    const next = code[i + 1];
    if (blockDepth > 0) {
      if (ch === '/' && next === '-') {
        blockDepth += 1;
        i += 2;
        continue;
      }
      if (ch === '-' && next === '/') {
        blockDepth -= 1;
        i += 2;
        continue;
      }
      if (ch === '\n') out += '\n';
      i += 1;
      continue;
    }
    if (ch === '/' && next === '-') {
      blockDepth = 1;
      i += 2;
      continue;
    }
    if (ch === '-' && next === '-') {
      while (i < code.length && code[i] !== '\n') i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
};

const IMPORT_LINE_RE =
  /^(?:(?:public|private|meta)\s+)*import\s+(?:all\s+)?([A-Za-z_][A-Za-z0-9_']*(?:\.[A-Za-z_][A-Za-z0-9_']*)*)$/;

/**
 * 提取 Lean 源文件头部 `import` 模块列表（在首个非 import/prelude/module 语句处停止）。
 */
export const parseLeanImports = (code: string): string[] => {
  const cleaned = stripLeanComments(code);
  const imports: string[] = [];
  const seen = new Set<string>();
  for (const rawLine of cleaned.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '') continue;
    if (line === 'prelude' || line === 'module') continue;
    const match = IMPORT_LINE_RE.exec(line);
    if (!match) break;
    const moduleName = match[1]!;
    if (!seen.has(moduleName)) {
      seen.add(moduleName);
      imports.push(moduleName);
    }
  }
  return imports;
};

const chunkOrderIndex = (id: string): number => {
  const match = /^chunk-(\d+)$/.exec(id);
  return match === null ? Number.MAX_SAFE_INTEGER : Number(match[1]);
};

export const isMathlibDepIndex = (value: unknown): value is MathlibDepIndex => {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<MathlibDepIndex>;
  return (
    candidate.schema === 1 &&
    typeof candidate.modules === 'object' &&
    candidate.modules !== null &&
    Array.isArray(candidate.chunks)
  );
};

const computeClosureStats = (
  index: MathlibDepIndex,
  roots: readonly string[],
): { selected: Set<string>; missing: Set<string>; estimatedBytes: number } => {
  const selected = new Set<string>();
  const missing = new Set<string>();
  const stack = [...roots];
  while (stack.length > 0) {
    const moduleName = stack.pop()!;
    if (selected.has(moduleName)) continue;
    const entry = index.modules[moduleName];
    if (entry === undefined) {
      missing.add(moduleName);
      continue;
    }
    selected.add(moduleName);
    for (const imported of entry.imports) {
      if (!selected.has(imported)) stack.push(imported);
    }
  }
  let estimatedBytes = 0;
  for (const moduleName of selected) {
    estimatedBytes += index.modules[moduleName]!.bytes;
  }
  return { selected, missing, estimatedBytes };
};

/** 找出贡献最大传递闭包字节数的单个 Mathlib import，供事前拦截与硬限归因提示。 */
export const findHeaviestMathlibImport = (
  index: MathlibDepIndex,
  imports: readonly string[],
): MathlibHeavyImport | undefined => {
  let heaviest: MathlibHeavyImport | undefined;
  for (const moduleName of imports) {
    if (index.modules[moduleName] === undefined) continue;
    const stats = computeClosureStats(index, [moduleName]);
    if (
      !heaviest ||
      stats.estimatedBytes > heaviest.estimatedBytes ||
      (stats.estimatedBytes === heaviest.estimatedBytes && stats.selected.size > heaviest.modules)
    ) {
      heaviest = {
        module: moduleName,
        modules: stats.selected.size,
        estimatedBytes: stats.estimatedBytes,
      };
    }
  }
  return heaviest;
};

/**
 * 基于 `mathlib-ondemand-index.json`（schema = 1）计算传递依赖闭包与按拓扑顺序排列的 chunk id。
 */
export const planMathlibModules = (
  index: MathlibDepIndex,
  imports: readonly string[],
): MathlibModulePlan => {
  const { selected, missing, estimatedBytes } = computeClosureStats(index, imports);
  const chunkIdSet = new Set<string>();
  for (const moduleName of selected) {
    chunkIdSet.add(index.modules[moduleName]!.chunk);
  }
  const chunkIds = [...chunkIdSet].sort((a, b) => chunkOrderIndex(a) - chunkOrderIndex(b));
  const heaviestImport = findHeaviestMathlibImport(index, imports);
  return {
    modules: [...selected].sort(),
    chunkIds,
    missing: [...missing].sort(),
    estimatedBytes,
    ...(heaviestImport ? { heaviestImport } : {}),
  };
};

export const moduleArtifactPaths = (moduleName: string): string[] => {
  const stem = moduleName.replace(/\./g, '/');
  return ARTIFACT_SUFFIXES.map((suffix) => `${stem}${suffix}`);
};

/**
 * 计算挂载 `modules` 所需下载的所有 pack 分片路径（包含跨分片文件的全部重叠分片）。
 */
export const selectPackChunksForModules = (
  packIndex: PackIndexLike,
  modules: readonly string[],
): string[] => {
  if (modules.length === 0 || packIndex.chunks.length === 0 || packIndex.files.length === 0) {
    return [];
  }
  const targetPaths = new Set<string>();
  for (const moduleName of modules) {
    for (const artifactPath of moduleArtifactPaths(moduleName)) {
      targetPaths.add(artifactPath);
    }
  }

  const orderedChunks = [...packIndex.chunks].sort((a, b) => a.offset - b.offset);
  const selectedChunkPaths = new Set<string>();

  for (const file of packIndex.files) {
    if (!targetPaths.has(file.path)) continue;
    const fileEnd = file.offset + file.bytes;
    for (const chunk of orderedChunks) {
      const chunkEnd = chunk.offset + chunk.uncompressedBytes;
      if (chunkEnd <= file.offset) continue;
      if (chunk.offset >= fileEnd) break;
      selectedChunkPaths.add(chunk.path);
    }
  }

  return orderedChunks
    .filter((chunk) => selectedChunkPaths.has(chunk.path))
    .map((chunk) => chunk.path);
};

/**
 * 裁剪 `PackIndex`：仅保留已落盘分片以及被这些分片 100% 完整覆盖的文件条目，
 * 确保 `wasm64-process-worker.ts` 的 `mountLibraries` 可直接挂载而不触发截断报错。
 */
export const buildFilteredPackIndex = (
  packIndex: PackIndexLike,
  availableChunkLogicalNames: ReadonlySet<string>,
): PackIndexLike => {
  const chunks = packIndex.chunks
    .filter((chunk) => availableChunkLogicalNames.has(normalizePackLogicalName(chunk.path)))
    .sort((a, b) => a.offset - b.offset);

  if (chunks.length === 0) {
    return { chunks: [], files: [] };
  }

  let orderedFiles = packIndex.files;
  for (let cursor = 1; cursor < orderedFiles.length; cursor += 1) {
    if (orderedFiles[cursor - 1]!.offset > orderedFiles[cursor]!.offset) {
      orderedFiles = [...orderedFiles].sort((a, b) => a.offset - b.offset);
      break;
    }
  }

  const files: PackIndexFile[] = [];
  let chunkCursor = 0;
  for (const file of orderedFiles) {
    const fileEnd = file.offset + file.bytes;
    while (
      chunkCursor < chunks.length &&
      chunks[chunkCursor]!.offset + chunks[chunkCursor]!.uncompressedBytes <= file.offset
    ) {
      chunkCursor += 1;
    }
    let covered = 0;
    for (let cursor = chunkCursor; cursor < chunks.length; cursor += 1) {
      const chunk = chunks[cursor]!;
      if (chunk.offset >= fileEnd) break;
      const start = Math.max(file.offset, chunk.offset);
      const end = Math.min(fileEnd, chunk.offset + chunk.uncompressedBytes);
      if (start < end) covered += end - start;
    }
    if (covered === file.bytes) {
      files.push(file);
    }
  }

  return { chunks, files };
};

export type EvaluateMathlibBudgetInput = {
  readonly imports: readonly string[];
  readonly plan: MathlibModulePlan;
  readonly tier: MemoryTier;
  readonly requiredDownloadRawBytes?: number;
  readonly storageFreeBytes?: number | null;
};

/**
 * 按需加载前内存与磁盘配额门卫：
 * 1. 拦截 `import Mathlib` / `import Mathlib.Tactic` 伞形导入；
 * 2. 拦截超出当前设备档位模块数 / 字节数上限的超大依赖闭包；
 * 3. 在已知浏览器剩余存储空间时，预留安全余量以防 OPFS 写爆标签页。
 */
export const evaluateMathlibMemoryBudget = (
  input: EvaluateMathlibBudgetInput,
): MathlibBudgetDecision => {
  const limits = MATHLIB_BUDGET_LIMITS[input.tier];
  const umbrellaImports = input.imports.filter(isUmbrellaMathlibImport);
  if (umbrellaImports.length > 0) {
    return {
      allowed: false,
      reason: 'umbrella-import',
      moduleCount: input.plan.modules.length,
      maxModules: limits.maxModules,
      estimatedBytes: input.plan.estimatedBytes,
      maxBytes: limits.maxRawBytes,
      umbrellaImports,
    };
  }

  const heaviest = input.plan.heaviestImport;
  if (input.plan.modules.length > limits.maxModules) {
    return {
      allowed: false,
      reason: 'too-many-modules',
      moduleCount: input.plan.modules.length,
      maxModules: limits.maxModules,
      estimatedBytes: input.plan.estimatedBytes,
      maxBytes: limits.maxRawBytes,
      ...(heaviest ? { heaviestImport: heaviest } : {}),
    };
  }

  if (input.plan.estimatedBytes > limits.maxRawBytes) {
    return {
      allowed: false,
      reason: 'raw-bytes-exceeded',
      moduleCount: input.plan.modules.length,
      maxModules: limits.maxModules,
      estimatedBytes: input.plan.estimatedBytes,
      maxBytes: limits.maxRawBytes,
      ...(heaviest ? { heaviestImport: heaviest } : {}),
    };
  }

  const requiredDownloadRawBytes = input.requiredDownloadRawBytes ?? 0;
  if (
    typeof input.storageFreeBytes === 'number' &&
    Number.isFinite(input.storageFreeBytes) &&
    requiredDownloadRawBytes > 0
  ) {
    const requiredStorageBytes = requiredDownloadRawBytes + limits.storageHeadroomBytes;
    if (input.storageFreeBytes < requiredStorageBytes) {
      return {
        allowed: false,
        reason: 'insufficient-storage',
        moduleCount: input.plan.modules.length,
        maxModules: limits.maxModules,
        estimatedBytes: input.plan.estimatedBytes,
        maxBytes: limits.maxRawBytes,
        requiredStorageBytes,
        availableStorageBytes: input.storageFreeBytes,
      };
    }
  }

  return {
    allowed: true,
    reason: 'ok',
    moduleCount: input.plan.modules.length,
    maxModules: limits.maxModules,
    estimatedBytes: input.plan.estimatedBytes,
    maxBytes: limits.maxRawBytes,
  };
};

export type MathlibOnDemandLoaderOptions<TChunkData = Uint8Array> = {
  readonly fetchChunk: (chunk: MathlibDepChunkEntry) => Promise<TChunkData>;
  readonly onChunk?: (chunk: MathlibDepChunkEntry, data: TChunkData) => Promise<void> | void;
  readonly onProgress?: (progress: MathlibOnDemandProgress) => void;
};

export type MathlibEnsureResult = MathlibModulePlan & {
  readonly loadedChunks: readonly string[];
  readonly reusedChunks: number;
};

/**
 * 强类型按需加载调度器（与 `Qedium/lean4-wasm` `mathlib-loader.mjs` 协议 100% 对齐）：
 * 支持并发去重（in-flight dedup）、依赖顺序加载、AbortSignal 取消与已加载分块统计。
 */
export const createMathlibOnDemandLoader = <TChunkData = Uint8Array>(
  index: MathlibDepIndex,
  options: MathlibOnDemandLoaderOptions<TChunkData>,
) => {
  if (!isMathlibDepIndex(index)) {
    throw new Error('Unsupported Mathlib on-demand index schema (expected schema = 1)');
  }
  const chunks = new Map(index.chunks.map((chunk) => [chunk.id, chunk]));
  const loaded = new Set<string>();
  const inflight = new Map<string, Promise<void>>();

  const chunkById = (id: string): MathlibDepChunkEntry => {
    const chunk = chunks.get(id);
    if (chunk === undefined) throw new Error(`Mathlib on-demand index missing chunk ${id}`);
    return chunk;
  };

  const loadChunk = async (id: string): Promise<{ id: string; reused: boolean }> => {
    if (loaded.has(id)) return { id, reused: true };
    const pending = inflight.get(id);
    if (pending !== undefined) {
      await pending;
      return { id, reused: true };
    }
    const chunk = chunkById(id);
    const promise = (async () => {
      const data = await options.fetchChunk(chunk);
      if (options.onChunk) await options.onChunk(chunk, data);
      loaded.add(id);
    })();
    inflight.set(id, promise);
    try {
      await promise;
    } finally {
      inflight.delete(id);
    }
    return { id, reused: false };
  };

  const ensure = async (
    imports: readonly string[],
    ensureOptions: { readonly signal?: AbortSignal } = {},
  ): Promise<MathlibEnsureResult> => {
    const plan = planMathlibModules(index, imports);
    const loadedNow: string[] = [];
    for (const id of plan.chunkIds) {
      if (ensureOptions.signal?.aborted) {
        throw new Error('Mathlib on-demand loading aborted');
      }
      const result = await loadChunk(id);
      if (!result.reused) loadedNow.push(id);
      options.onProgress?.({
        chunk: id,
        loaded: loadedNow.length,
        total: plan.chunkIds.length,
        modules: plan.modules.length,
      });
    }
    return {
      ...plan,
      loadedChunks: loadedNow,
      reusedChunks: plan.chunkIds.length - loadedNow.length,
    };
  };

  const prefetch = (imports: readonly string[]) => ensure(imports);

  const stats = () => ({
    loadedChunks: [...loaded].sort((a, b) => chunkOrderIndex(a) - chunkOrderIndex(b)),
  });

  return {
    ensure,
    prefetch,
    plan: (imports: readonly string[]) => planMathlibModules(index, imports),
    stats,
  };
};
