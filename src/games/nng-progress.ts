/**
 * 自然数游戏本地进度与首次运行时下载确认存储：
 * - `NngProgressStore`：持久化各关通关状态、最短证明字符数、耗时与已解锁状态；
 * - `readNngRuntimeAck` / `setNngRuntimeAck`：记录用户对约 102 MB 运行时首次下载的确认或忽略选择。
 */
export const NNG_PROGRESS_KEY = 'lean-init-ide:nng-progress:v1';
export const NNG_RUNTIME_ACK_KEY = 'lean-init-ide:nng-runtime-ack:v1';

export type NngRuntimeAck = 'accepted' | 'dismissed';

export type NngLevelRecord = {
  readonly cleared: boolean;
  readonly bestChars: number | null;
  readonly bestMs: number | null;
  readonly clearedAt: number | null;
};

export type NngProgressData = {
  readonly version: 1;
  readonly levels: Record<string, NngLevelRecord>;
};

/** 进度统计只需要关卡 slug 与世界 id，NNG 与扩展游戏共用同一套存储。 */
export type ProgressLevelRef = {
  readonly slug: string;
  readonly world: string;
};

export type ProgressImportResult =
  | { readonly ok: true; readonly data: NngProgressData }
  | { readonly ok: false; readonly reason: 'invalid-json' | 'invalid-shape' };

const EMPTY_RECORD = (): NngLevelRecord => ({
  cleared: false,
  bestChars: null,
  bestMs: null,
  clearedAt: null,
});

const EMPTY_DATA = (): NngProgressData => ({ version: 1, levels: {} });

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const isSafeKey = (key: string): boolean => key.trim().length > 0 && !FORBIDDEN_KEYS.has(key);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const optionalNumber = (value: unknown): number | null | undefined => {
  if (value === null) return null;
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
  return undefined;
};

const parseLevelRecord = (value: unknown): NngLevelRecord | null => {
  if (!isRecord(value) || typeof value.cleared !== 'boolean') return null;
  const bestChars = optionalNumber(value.bestChars);
  const bestMs = optionalNumber(value.bestMs);
  const clearedAt = optionalNumber(value.clearedAt);
  if (bestChars === undefined || bestMs === undefined || clearedAt === undefined) return null;
  return {
    cleared: value.cleared,
    bestChars: bestChars === null ? null : Math.round(bestChars),
    bestMs: bestMs === null ? null : Math.round(bestMs),
    clearedAt,
  };
};

/** 判断原始存储字符串是否为损坏 JSON、非法结构或非 v1 版本，若是则禁止静默覆写。 */
const isProtectedPayload = (raw: string | null): boolean => {
  if (!raw) return false;
  try {
    const parsed: unknown = JSON.parse(raw);
    return !isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.levels);
  } catch {
    return true;
  }
};

/**
 * 对导入或本地读取的 JSON 做结构清洗：
 * - 拒绝未知版本与原型污染键（`__proto__`/`constructor`/`prototype`）；
 * - 本地读取（默认 `strict: false`）逐条清洗记录而不丢弃其它合法关卡；
 * - 导入校验（`strict: true`）遇到任意非法记录即拒绝整份导入。
 */
export const sanitizeProgressData = (
  input: unknown,
  options: { readonly strict?: boolean } = {},
): NngProgressData | null => {
  const strict = options.strict ?? false;
  if (!isRecord(input) || input.version !== 1 || !isRecord(input.levels)) return null;
  const levels: Record<string, NngLevelRecord> = {};
  for (const [slug, rawRecord] of Object.entries(input.levels)) {
    if (!isSafeKey(slug)) {
      if (strict) return null;
      continue;
    }
    const record = parseLevelRecord(rawRecord);
    if (!record) {
      if (strict) return null;
      continue;
    }
    levels[slug] = record;
  }
  return { version: 1, levels };
};

export const parseNngProgressJson = (raw: string): ProgressImportResult => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'invalid-json' };
  }
  const data = sanitizeProgressData(parsed, { strict: true });
  return data ? { ok: true, data } : { ok: false, reason: 'invalid-shape' };
};

const readStorage = (storage?: Pick<Storage, 'getItem'>): Pick<Storage, 'getItem'> | null => {
  if (storage) return storage;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

const writeStorage = (
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): Pick<Storage, 'getItem' | 'setItem'> | null => {
  if (storage) return storage;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** 读取用户对“首次下载 ~102 MB Lean 运行时”的显性确认状态。 */
export const readNngRuntimeAck = (storage?: Pick<Storage, 'getItem'>): NngRuntimeAck | null => {
  const store = readStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(NNG_RUNTIME_ACK_KEY);
    return raw === 'accepted' || raw === 'dismissed' ? raw : null;
  } catch {
    return null;
  }
};

/** 保存用户对首次下载提示的决定（同意下载 / 忽略先浏览）。 */
export const setNngRuntimeAck = (
  ack: NngRuntimeAck,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): void => {
  const store = writeStorage(storage);
  if (!store) return;
  try {
    store.setItem(NNG_RUNTIME_ACK_KEY, ack);
  } catch {
    // 隐私模式静默忽略写入失败。
  }
};

export class NngProgressStore {
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | undefined;

  constructor(storage?: Pick<Storage, 'getItem' | 'setItem'>) {
    this.storage = storage;
  }

  private readRaw(): string | null {
    const store = readStorage(this.storage);
    if (!store) return null;
    try {
      return store.getItem(NNG_PROGRESS_KEY);
    } catch {
      return null;
    }
  }

  private parseRaw(raw: string | null): NngProgressData {
    if (!raw) return EMPTY_DATA();
    try {
      return sanitizeProgressData(JSON.parse(raw)) ?? EMPTY_DATA();
    } catch {
      return EMPTY_DATA();
    }
  }

  read(): NngProgressData {
    return this.parseRaw(this.readRaw());
  }

  private save(data: NngProgressData): void {
    const store = writeStorage(this.storage);
    if (!store) return;
    try {
      store.setItem(NNG_PROGRESS_KEY, JSON.stringify(data));
    } catch {
      // 忽略本地存储受限异常。
    }
  }

  get(slug: string): NngLevelRecord {
    if (!isSafeKey(slug)) return EMPTY_RECORD();
    const data = this.read();
    return Object.prototype.hasOwnProperty.call(data.levels, slug)
      ? data.levels[slug]!
      : EMPTY_RECORD();
  }

  recordClear(
    slug: string,
    stats: { readonly codeChars: number; readonly elapsedMs?: number | null },
  ): NngProgressData {
    const raw = this.readRaw();
    const data = this.parseRaw(raw);
    if (!isSafeKey(slug)) return data;
    const prev = Object.prototype.hasOwnProperty.call(data.levels, slug)
      ? data.levels[slug]!
      : EMPTY_RECORD();
    const validChars =
      typeof stats.codeChars === 'number' &&
      Number.isFinite(stats.codeChars) &&
      stats.codeChars >= 0
        ? Math.round(stats.codeChars)
        : null;
    const nextBestChars =
      validChars === null
        ? prev.bestChars
        : prev.bestChars === null
          ? validChars
          : Math.min(prev.bestChars, validChars);
    const elapsed =
      typeof stats.elapsedMs === 'number' &&
      Number.isFinite(stats.elapsedMs) &&
      stats.elapsedMs >= 0
        ? Math.round(stats.elapsedMs)
        : null;
    const nextBestMs =
      elapsed === null
        ? prev.bestMs
        : prev.bestMs === null
          ? elapsed
          : Math.min(prev.bestMs, elapsed);
    const updated: NngProgressData = {
      version: 1,
      levels: {
        ...data.levels,
        [slug]: {
          cleared: true,
          bestChars: nextBestChars,
          bestMs: nextBestMs,
          clearedAt: prev.clearedAt ?? Date.now(),
        },
      },
    };
    if (!isProtectedPayload(raw)) {
      this.save(updated);
    }
    return updated;
  }

  reset(): void {
    this.save(EMPTY_DATA());
  }

  /** 导出全游戏进度 JSON（包含版本号，便于跨设备备份与未来迁移）。 */
  exportProgressJson(): string {
    return `${JSON.stringify(this.read(), null, 2)}\n`;
  }

  /** 校验并导入全游戏进度 JSON；只有完整合法的数据才会覆盖本地存档。 */
  importProgressJson(raw: string): ProgressImportResult {
    const result = parseNngProgressJson(raw);
    if (result.ok) this.save(result.data);
    return result;
  }

  clearedCount(levels: readonly ProgressLevelRef[]): number {
    const data = this.read();
    return levels.filter((level) => data.levels[level.slug]?.cleared).length;
  }

  worldStats(
    levels: readonly ProgressLevelRef[],
    worldId: string,
  ): { readonly cleared: number; readonly total: number } {
    const subset = levels.filter((level) => level.world === worldId);
    const data = this.read();
    const cleared = subset.filter((level) => data.levels[level.slug]?.cleared).length;
    return { cleared, total: subset.length };
  }

  nextRecommendedSlug(levels: readonly ProgressLevelRef[]): string {
    const data = this.read();
    return (
      levels.find((level) => !data.levels[level.slug]?.cleared)?.slug ??
      levels[0]?.slug ??
      'tutorial-1'
    );
  }
}
