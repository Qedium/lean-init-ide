/**
 * NNG Typewriter 步骤时间线本地持久化：按关卡保存 timelineEntries，
 * 并用当前 starter 代码哈希校验，题目改版后自动丢弃旧存档。
 */
import { hashStarter } from '../site/draft';
import type { TimelineEntry } from './nng-typewriter';

export const NNG_TIMELINE_STORAGE_PREFIX = 'lean-init-ide:nng-timeline:v1:';
export const NNG_TIMELINE_VERSION = 1;
const MAX_TIMELINE_ENTRIES = 128;

type TimelineStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const nngTimelineStorageKey = (slug: string): string =>
  `${NNG_TIMELINE_STORAGE_PREFIX}${slug}`;

const resolveStorage = (storage?: TimelineStorage): TimelineStorage | null => {
  if (storage) return storage;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

const sanitizeEntries = (raw: unknown): TimelineEntry[] | null => {
  if (!Array.isArray(raw)) return null;
  const entries: TimelineEntry[] = [];
  for (const item of raw.slice(0, MAX_TIMELINE_ENTRIES)) {
    if (!item || typeof item !== 'object') return null;
    const candidate = item as { tactic?: unknown; goalAfter?: unknown };
    if (
      typeof candidate.tactic !== 'string' ||
      candidate.tactic.trim().length === 0 ||
      typeof candidate.goalAfter !== 'string'
    ) {
      return null;
    }
    entries.push({ tactic: candidate.tactic, goalAfter: candidate.goalAfter });
  }
  return entries;
};

export const readNngTimeline = (
  slug: string,
  starterCode: string,
  storage?: TimelineStorage,
): TimelineEntry[] => {
  const store = resolveStorage(storage);
  if (!store) return [];
  const key = nngTimelineStorageKey(slug);
  try {
    const raw = store.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as {
      version?: unknown;
      starterHash?: unknown;
      entries?: unknown;
    };
    const entries = sanitizeEntries(parsed?.entries);
    const expectedHash = hashStarter(starterCode);
    if (
      parsed?.version !== NNG_TIMELINE_VERSION ||
      parsed?.starterHash !== expectedHash ||
      entries === null
    ) {
      store.removeItem(key);
      return [];
    }
    return entries;
  } catch {
    try {
      store.removeItem(key);
    } catch {
      // 存储不可用时静默忽略。
    }
    return [];
  }
};

export const saveNngTimeline = (
  slug: string,
  starterCode: string,
  entries: readonly TimelineEntry[],
  storage?: TimelineStorage,
): void => {
  if (entries.length === 0) {
    clearNngTimeline(slug, storage);
    return;
  }
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.setItem(
      nngTimelineStorageKey(slug),
      JSON.stringify({
        version: NNG_TIMELINE_VERSION,
        starterHash: hashStarter(starterCode),
        entries: entries.slice(0, MAX_TIMELINE_ENTRIES),
      }),
    );
  } catch {
    // 隐私模式或配额满时静默忽略。
  }
};

export const clearNngTimeline = (slug: string, storage?: TimelineStorage): void => {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.removeItem(nngTimelineStorageKey(slug));
  } catch {
    // 同上。
  }
};
