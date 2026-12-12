/**
 * Lean 运行时 CacheStorage 缓存键单一事实来源。
 *
 * 运行时加载器（wasm32 / wasm64）与 Service Worker 旧缓存清理共用本模块，
 * 避免命名空间前缀漂移导致 SW 激活时误删当前有效缓存。
 */
export const RUNTIME_CACHE_PREFIX = 'wasm-idle-assets-v1:';

export type RuntimeCacheArch = 'wasm32' | 'wasm64';

export const runtimeCacheName = (arch: RuntimeCacheArch, cacheKey: string): string =>
  `${RUNTIME_CACHE_PREFIX}${arch}:${cacheKey}`;

export const buildActiveRuntimeCacheNames = (keys: {
  readonly wasm32?: string | null;
  readonly wasm64?: string | null;
}): Set<string> => {
  const active = new Set<string>();
  if (typeof keys.wasm32 === 'string' && keys.wasm32.length > 0) {
    active.add(runtimeCacheName('wasm32', keys.wasm32));
  }
  if (typeof keys.wasm64 === 'string' && keys.wasm64.length > 0) {
    active.add(runtimeCacheName('wasm64', keys.wasm64));
  }
  return active;
};

export const selectStaleRuntimeCacheNames = (
  existingNames: readonly string[],
  activeNames: ReadonlySet<string>,
): string[] =>
  existingNames.filter((name) => name.startsWith(RUNTIME_CACHE_PREFIX) && !activeNames.has(name));
