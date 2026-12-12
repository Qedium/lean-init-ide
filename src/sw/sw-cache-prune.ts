/**
 * Service Worker 过期运行时缓存清理逻辑。
 *
 * 独立于 ServiceWorkerGlobalScope，通过注入 CacheStorage 替身实现 100% 单元测试覆盖，
 * 并统一复用 runtime-cache-names.ts 的活跃缓存白名单，防止命名空间前缀漂移。
 */
import {
  buildActiveRuntimeCacheNames,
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

export const pruneStaleRuntimeCaches = async (
  cacheStorage: CacheStorageLike | undefined,
  activeKeys: ActiveRuntimeCacheKeys,
): Promise<string[]> => {
  if (!cacheStorage) return [];
  try {
    const activeNames = buildActiveRuntimeCacheNames(activeKeys);
    const existingNames = await cacheStorage.keys();
    const staleNames = selectStaleRuntimeCacheNames(existingNames, activeNames);
    await Promise.all(staleNames.map((name) => cacheStorage.delete(name)));
    return staleNames;
  } catch {
    // 缓存清理失败不阻塞 SW 激活。
    return [];
  }
};
