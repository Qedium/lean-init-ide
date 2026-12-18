/**
 * Lean 运行时 CacheStorage 缓存键单一事实来源。
 *
 * 运行时加载器（wasm32 / wasm64）与 Service Worker 旧缓存清理共用本模块，
 * 避免命名空间前缀漂移导致 SW 激活时误删当前有效缓存。
 */
export const RUNTIME_CACHE_PREFIX = 'wasm-idle-assets-v1:';
export const OPFS_NAMESPACE_LOCK_PREFIX = 'lean-opfs-namespace:';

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

/** 为 OPFS 命名空间生成跨标签页 Web Lock 名称。 */
export const opfsNamespaceLockName = (namespace: string): string =>
  `${OPFS_NAMESPACE_LOCK_PREFIX}${namespace}`;

/** 把持有中的 OPFS 命名空间锁映射回对应的运行时 CacheStorage 缓存名。 */
export const runtimeCacheNameFromLockName = (
  lockName: string | null | undefined,
): string | null => {
  if (typeof lockName !== 'string' || !lockName.startsWith(OPFS_NAMESPACE_LOCK_PREFIX)) {
    return null;
  }
  const namespace = lockName.slice(OPFS_NAMESPACE_LOCK_PREFIX.length);
  for (const arch of ['wasm32', 'wasm64'] as const) {
    const prefix = `${arch}-`;
    if (namespace.startsWith(prefix) && namespace.length > prefix.length) {
      return runtimeCacheName(arch, namespace.slice(prefix.length));
    }
  }
  return null;
};
