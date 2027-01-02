/**
 * Service Worker 过期运行时缓存清理逻辑。
 *
 * 独立于 ServiceWorkerGlobalScope，通过注入 CacheStorage 替身实现 100% 单元测试覆盖，
 * 并统一复用 runtime-cache-names.ts 的活跃缓存白名单，防止命名空间前缀漂移。
 */
import {
  buildActiveRuntimeCacheNames,
  runtimeCacheNameFromLockName,
  selectStaleRuntimeCacheNames,
} from '../runtime/runtime-cache-names';

export type CacheStorageLike = {
  keys(): Promise<string[]>;
  delete(cacheName: string): Promise<boolean>;
};

export type ActiveRuntimeCacheKeys = {
  readonly wasm32?: string | null;
  readonly wasm64?: string | null;
};

export type PruneStaleRuntimeCachesOptions = {
  /** 仍被活跃标签页持有的缓存名：本次跳过删除，等旧标签页退出后再回收。 */
  readonly protectedNames?: ReadonlySet<string>;
};

export const RUNTIME_ASSET_VERSION_PARAM = 'v';

/** 校验 `/wasm-lean4/*?v=<sha256>` 版本参数；未携带版本参数时保持兼容。 */
export const matchesRuntimeAssetVersion = (url: URL, expectedSha256: string): boolean => {
  const version = url.searchParams.get(RUNTIME_ASSET_VERSION_PARAM);
  return version === null || version === expectedSha256;
};

export const pruneStaleRuntimeCaches = async (
  cacheStorage: CacheStorageLike | undefined,
  activeKeys: ActiveRuntimeCacheKeys,
  options: PruneStaleRuntimeCachesOptions = {},
): Promise<string[]> => {
  if (!cacheStorage) return [];
  try {
    const activeNames = buildActiveRuntimeCacheNames(activeKeys);
    const existingNames = await cacheStorage.keys();
    const staleNames = selectStaleRuntimeCacheNames(existingNames, activeNames).filter(
      (name) => !options.protectedNames?.has(name),
    );
    const results = await Promise.allSettled(staleNames.map((name) => cacheStorage.delete(name)));
    return staleNames.filter((_name, index) => {
      const result = results[index];
      return result?.status === 'fulfilled' && result.value === true;
    });
  } catch {
    // 缓存清理失败不阻塞 SW 激活。
    return [];
  }
};

export type LockManagerLike = {
  query?: () => Promise<
    | {
        readonly held?: ReadonlyArray<{ readonly name?: string | null }>;
        readonly pending?: ReadonlyArray<{ readonly name?: string | null }>;
      }
    | null
    | undefined
  >;
};

/**
 * 查询活跃标签页持有或等待中的运行时缓存锁。
 * 当 navigator.locks.query 不可用或抛错时返回 null，交由调用方按 fail-closed 策略处理。
 */
export const collectProtectedRuntimeCacheNames = async (
  locks: LockManagerLike | undefined,
): Promise<Set<string> | null> => {
  if (typeof locks?.query !== 'function') return null;
  try {
    const snapshot = await locks.query();
    const protectedNames = new Set<string>();
    for (const lock of [...(snapshot?.held ?? []), ...(snapshot?.pending ?? [])]) {
      const cacheName = runtimeCacheNameFromLockName(lock?.name);
      if (cacheName) protectedNames.add(cacheName);
    }
    return protectedNames;
  } catch {
    return null;
  }
};

export const pruneRuntimeCachesWithLocks = async (options: {
  readonly cacheStorage: CacheStorageLike | undefined;
  readonly activeKeys: ActiveRuntimeCacheKeys;
  readonly locks: LockManagerLike | undefined;
  readonly clientCount: number;
  readonly allowWithSingleClient: boolean;
}): Promise<string[]> => {
  const protectedNames = await collectProtectedRuntimeCacheNames(options.locks);
  // 无法查询活跃锁（不支持或查询异常）时无法区分新旧标签页：有活跃窗口即延迟清理，避免误删。
  if (protectedNames === null && options.clientCount > (options.allowWithSingleClient ? 1 : 0)) {
    return [];
  }
  return pruneStaleRuntimeCaches(options.cacheStorage, options.activeKeys, {
    protectedNames: protectedNames ?? new Set(),
  });
};
