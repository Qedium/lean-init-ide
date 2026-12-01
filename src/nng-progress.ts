/**
 * 自然数游戏本地进度与首次运行时下载确认存储：
 * - `NngProgressStore`：持久化各关通关状态、最短证明字符数、耗时与已解锁状态；
 * - `readNngRuntimeAck` / `setNngRuntimeAck`：记录用户对约 102 MB 运行时首次下载的确认或忽略选择。
 */
import type { NngLevel, NngWorldId } from './nng-levels';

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

const EMPTY_DATA = (): NngProgressData => ({ version: 1, levels: {} });

const readStorage = (storage?: Pick<Storage, 'getItem'>): Pick<Storage, 'getItem'> | null => {
  if (storage) return storage;
  if (typeof localStorage !== 'undefined') return localStorage;
  return null;
};

const writeStorage = (
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): Pick<Storage, 'getItem' | 'setItem'> | null => {
  if (storage) return storage;
  if (typeof localStorage !== 'undefined') return localStorage;
  return null;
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
  private readonly storage?: Pick<Storage, 'getItem' | 'setItem'>;

  constructor(storage?: Pick<Storage, 'getItem' | 'setItem'>) {
    this.storage = storage;
  }

  read(): NngProgressData {
    const store = readStorage(this.storage);
    if (!store) return EMPTY_DATA();
    try {
      const raw = store.getItem(NNG_PROGRESS_KEY);
      if (!raw) return EMPTY_DATA();
      const parsed = JSON.parse(raw) as Partial<NngProgressData>;
      if (parsed?.version !== 1 || typeof parsed.levels !== 'object' || parsed.levels === null) {
        return EMPTY_DATA();
      }
      return { version: 1, levels: { ...parsed.levels } };
    } catch {
      return EMPTY_DATA();
    }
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
    const data = this.read();
    return (
      data.levels[slug] ?? {
        cleared: false,
        bestChars: null,
        bestMs: null,
        clearedAt: null,
      }
    );
  }

  recordClear(
    slug: string,
    stats: { readonly codeChars: number; readonly elapsedMs?: number | null },
  ): NngProgressData {
    const data = this.read();
    const prev = this.get(slug);
    const nextBestChars =
      prev.bestChars === null ? stats.codeChars : Math.min(prev.bestChars, stats.codeChars);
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
    this.save(updated);
    return updated;
  }

  reset(): void {
    this.save(EMPTY_DATA());
  }

  clearedCount(levels: readonly NngLevel[]): number {
    const data = this.read();
    return levels.filter((level) => data.levels[level.slug]?.cleared).length;
  }

  worldStats(
    levels: readonly NngLevel[],
    worldId: NngWorldId,
  ): { readonly cleared: number; readonly total: number } {
    const subset = levels.filter((level) => level.world === worldId);
    const data = this.read();
    const cleared = subset.filter((level) => data.levels[level.slug]?.cleared).length;
    return { cleared, total: subset.length };
  }

  nextRecommendedSlug(levels: readonly NngLevel[]): string {
    const data = this.read();
    return (
      levels.find((level) => !data.levels[level.slug]?.cleared)?.slug ??
      levels[0]?.slug ??
      'tutorial-1'
    );
  }
}
