import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPFS_PACK_ROOT } from './opfs-pack-store';
import { clearRuntimeCache } from './runtime-cache';
import {
  buildActiveRuntimeCacheNames,
  runtimeCacheName,
  selectStaleRuntimeCacheNames,
} from './runtime-cache-names';

describe('clearRuntimeCache', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('只删除 wasm-idle 运行时命名空间与 OPFS 分片根目录，保留站点偏好缓存', async () => {
    const deleted: string[] = [];
    const opfsRemoved: Array<{ name: string; opts?: unknown }> = [];
    vi.stubGlobal('navigator', {
      storage: {
        getDirectory: async () => ({
          removeEntry: async (name: string, opts?: unknown) => {
            opfsRemoved.push({ name, opts });
          },
        }),
      },
    });
    vi.stubGlobal('caches', {
      keys: async () => ['wasm-idle-assets-v1:wasm-idle', 'lean-source', 'other'],
      delete: async (name: string) => {
        deleted.push(name);
        return true;
      },
    });

    await clearRuntimeCache();

    expect(deleted).toEqual(['wasm-idle-assets-v1:wasm-idle']);
    expect(opfsRemoved).toEqual([{ name: OPFS_PACK_ROOT, opts: { recursive: true } }]);
  });

  it('没有 CacheStorage 时静默返回', async () => {
    vi.stubGlobal('caches', undefined);
    await expect(clearRuntimeCache()).resolves.toBeUndefined();
  });
});

describe('runtimeCacheName / selectStaleRuntimeCacheNames', () => {
  it('保留当前 wasm32 与 wasm64 有效缓存，只清理过期版本并忽略非运行时缓存', () => {
    const active = buildActiveRuntimeCacheNames({ wasm32: 'z5ea18057', wasm64: 'w64abc123' });
    expect(active.has(runtimeCacheName('wasm32', 'z5ea18057'))).toBe(true);
    expect(active.has(runtimeCacheName('wasm64', 'w64abc123'))).toBe(true);

    const stale = selectStaleRuntimeCacheNames(
      [
        'wasm-idle-assets-v1:wasm32:z5ea18057',
        'wasm-idle-assets-v1:wasm64:w64abc123',
        'wasm-idle-assets-v1:wasm32:old000000',
        'wasm-idle-assets-v1:z5ea18057',
        'lean-source',
        'other',
      ],
      active,
    );
    expect(stale).toEqual([
      'wasm-idle-assets-v1:wasm32:old000000',
      'wasm-idle-assets-v1:z5ea18057',
    ]);
  });
});
