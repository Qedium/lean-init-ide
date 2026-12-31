/**
 * 清理 Lean 运行时资产缓存。
 *
 * 运行时字节由自研运行时加载器放在 CacheStorage 的
 * `wasm-idle-assets-v1:<namespace>` 里，解压后的分片也保存在 OPFS 的
 * `lean-packs-v1` 目录；这里一并删掉，避免把站点自己的 `lean-source`
 * 等偏好设置一起清掉。
 */
import { clearOpfsPackRoot } from './opfs-pack-store';
import { RUNTIME_CACHE_PREFIX } from './runtime-cache-names';

export const clearRuntimeCache = async (): Promise<void> => {
  await clearOpfsPackRoot().catch(() => undefined);
  if (typeof caches === 'undefined') return;
  let names: string[];
  try {
    names = await caches.keys();
  } catch {
    return;
  }
  await Promise.allSettled(
    names
      .filter((name) => name.startsWith(RUNTIME_CACHE_PREFIX))
      .map((name) => caches.delete(name)),
  );
};
