// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import {
  collectProtectedRuntimeCacheNames,
  matchesRuntimeAssetVersion,
  pruneRuntimeCachesWithLocks,
  pruneStaleRuntimeCaches,
  type CacheStorageLike,
  type LockManagerLike,
} from './sw-cache-prune';

const createMockCaches = (initialNames: string[]) => {
  const store = new Set(initialNames);
  const deleted: string[] = [];
  const cacheStorage: CacheStorageLike = {
    keys: vi.fn(async () => [...store]),
    delete: vi.fn(async (name: string) => {
      deleted.push(name);
      return store.delete(name);
    }),
  };
  return { cacheStorage, store, deleted };
};

describe('pruneStaleRuntimeCaches', () => {
  it('保留当前 wasm32/wasm64 活跃缓存与非运行时缓存，删除旧版本和漏前缀脏键', async () => {
    const wasm32Key = 'z5ea18057';
    const wasm64Key = 'w64abc123';
    const { cacheStorage, store, deleted } = createMockCaches([
      `wasm-idle-assets-v1:wasm32:${wasm32Key}`,
      `wasm-idle-assets-v1:wasm64:${wasm64Key}`,
      'lean-source',
      'other-site-cache',
      'wasm-idle-assets-v1:wasm32:old',
      'wasm-idle-assets-v1:wasm64:old',
      `wasm-idle-assets-v1:${wasm32Key}`,
      `wasm-idle-assets-v1:${wasm64Key}`,
    ]);

    const pruned = await pruneStaleRuntimeCaches(cacheStorage, {
      wasm32: wasm32Key,
      wasm64: wasm64Key,
    });

    const expectedDeleted = [
      'wasm-idle-assets-v1:wasm32:old',
      'wasm-idle-assets-v1:wasm64:old',
      `wasm-idle-assets-v1:${wasm32Key}`,
      `wasm-idle-assets-v1:${wasm64Key}`,
    ];
    expect(pruned).toEqual(expectedDeleted);
    expect(deleted).toEqual(expectedDeleted);
    expect([...store]).toEqual([
      `wasm-idle-assets-v1:wasm32:${wasm32Key}`,
      `wasm-idle-assets-v1:wasm64:${wasm64Key}`,
      'lean-source',
      'other-site-cache',
    ]);
  });

  it('仅存在 wasm32 键时仍安全清理过期与脏键，保留非运行时缓存', async () => {
    const { cacheStorage, store } = createMockCaches([
      'wasm-idle-assets-v1:wasm32:cur123',
      'wasm-idle-assets-v1:wasm32:old',
      'wasm-idle-assets-v1:wasm64:old',
      'wasm-idle-assets-v1:cur123',
      'lean-source',
    ]);

    const pruned = await pruneStaleRuntimeCaches(cacheStorage, {
      wasm32: 'cur123',
      wasm64: null,
    });

    expect(pruned).toEqual([
      'wasm-idle-assets-v1:wasm32:old',
      'wasm-idle-assets-v1:wasm64:old',
      'wasm-idle-assets-v1:cur123',
    ]);
    expect([...store]).toEqual(['wasm-idle-assets-v1:wasm32:cur123', 'lean-source']);
  });

  it('CacheStorage 不可用或抛错时静默降级返回空数组，不阻塞 SW 激活', async () => {
    await expect(pruneStaleRuntimeCaches(undefined, { wasm32: 'cur123' })).resolves.toEqual([]);

    const failingCaches: CacheStorageLike = {
      keys: vi.fn(async () => {
        throw new Error('storage unavailable');
      }),
      delete: vi.fn(async () => false),
    };
    await expect(pruneStaleRuntimeCaches(failingCaches, { wasm32: 'cur123' })).resolves.toEqual([]);
  });

  it('跳过仍被活跃标签页持有的受保护缓存，其余过期缓存照常回收', async () => {
    const { cacheStorage, store, deleted } = createMockCaches([
      'wasm-idle-assets-v1:wasm32:cur123',
      'wasm-idle-assets-v1:wasm32:old-held',
      'wasm-idle-assets-v1:wasm32:old-free',
      'lean-source',
    ]);

    const pruned = await pruneStaleRuntimeCaches(
      cacheStorage,
      { wasm32: 'cur123' },
      { protectedNames: new Set(['wasm-idle-assets-v1:wasm32:old-held']) },
    );

    expect(pruned).toEqual(['wasm-idle-assets-v1:wasm32:old-free']);
    expect(deleted).toEqual(['wasm-idle-assets-v1:wasm32:old-free']);
    expect([...store]).toEqual([
      'wasm-idle-assets-v1:wasm32:cur123',
      'wasm-idle-assets-v1:wasm32:old-held',
      'lean-source',
    ]);
  });

  it('部分 delete 抛错或返回 false 时仅返回实际删除成功的缓存名', async () => {
    const cacheStorage: CacheStorageLike = {
      keys: vi.fn(async () => [
        'wasm-idle-assets-v1:wasm32:cur123',
        'wasm-idle-assets-v1:wasm32:old-ok',
        'wasm-idle-assets-v1:wasm32:old-false',
        'wasm-idle-assets-v1:wasm32:old-reject',
      ]),
      delete: vi.fn(async (name: string) => {
        if (name.endsWith('old-reject')) throw new Error('locked');
        return name.endsWith('old-ok');
      }),
    };

    const pruned = await pruneStaleRuntimeCaches(cacheStorage, { wasm32: 'cur123' });
    expect(pruned).toEqual(['wasm-idle-assets-v1:wasm32:old-ok']);
  });
});

describe('matchesRuntimeAssetVersion', () => {
  const sha = 'a'.repeat(64);

  it('缺省版本参数保持兼容，命中返回 true，旧版本 sha 返回 false', () => {
    expect(matchesRuntimeAssetVersion(new URL('https://example.test/wasm-lean4/a'), sha)).toBe(
      true,
    );
    expect(
      matchesRuntimeAssetVersion(new URL(`https://example.test/wasm-lean4/a?v=${sha}`), sha),
    ).toBe(true);
    expect(
      matchesRuntimeAssetVersion(
        new URL(`https://example.test/wasm-lean4/a?v=${'b'.repeat(64)}`),
        sha,
      ),
    ).toBe(false);
  });
});

describe('pruneRuntimeCachesWithLocks', () => {
  it('locks.query 抛错时返回 null，并在存在活跃窗口时 fail-closed 跳过清理', async () => {
    const failingLocks: LockManagerLike = {
      query: vi.fn(async () => {
        throw new Error('SecurityError');
      }),
    };
    await expect(collectProtectedRuntimeCacheNames(failingLocks)).resolves.toBeNull();

    const { cacheStorage, store } = createMockCaches([
      'wasm-idle-assets-v1:wasm32:cur123',
      'wasm-idle-assets-v1:wasm32:old-live',
    ]);

    // activate 阶段（allowWithSingleClient=false）：只要有 >=1 个窗口就跳过
    await expect(
      pruneRuntimeCachesWithLocks({
        cacheStorage,
        activeKeys: { wasm32: 'cur123' },
        locks: failingLocks,
        clientCount: 1,
        allowWithSingleClient: false,
      }),
    ).resolves.toEqual([]);
    expect([...store]).toContain('wasm-idle-assets-v1:wasm32:old-live');

    // message 阶段（allowWithSingleClient=true）：>=2 个窗口时跳过
    await expect(
      pruneRuntimeCachesWithLocks({
        cacheStorage,
        activeKeys: { wasm32: 'cur123' },
        locks: failingLocks,
        clientCount: 2,
        allowWithSingleClient: true,
      }),
    ).resolves.toEqual([]);
    expect([...store]).toContain('wasm-idle-assets-v1:wasm32:old-live');

    // 无活跃窗口时允许回收
    await expect(
      pruneRuntimeCachesWithLocks({
        cacheStorage,
        activeKeys: { wasm32: 'cur123' },
        locks: failingLocks,
        clientCount: 0,
        allowWithSingleClient: false,
      }),
    ).resolves.toEqual(['wasm-idle-assets-v1:wasm32:old-live']);
  });

  it('locks.query 返回 null 快照或有效持锁时正确保护对应缓存', async () => {
    const nullSnapshotLocks: LockManagerLike = {
      query: vi.fn(async () => null),
    };
    await expect(collectProtectedRuntimeCacheNames(nullSnapshotLocks)).resolves.toEqual(new Set());

    const heldLocks: LockManagerLike = {
      query: vi.fn(async () => ({
        held: [{ name: 'lean-opfs-namespace:wasm32-old-held' }],
      })),
    };
    const { cacheStorage, store } = createMockCaches([
      'wasm-idle-assets-v1:wasm32:cur123',
      'wasm-idle-assets-v1:wasm32:old-held',
      'wasm-idle-assets-v1:wasm32:old-free',
    ]);
    await expect(
      pruneRuntimeCachesWithLocks({
        cacheStorage,
        activeKeys: { wasm32: 'cur123' },
        locks: heldLocks,
        clientCount: 2,
        allowWithSingleClient: false,
      }),
    ).resolves.toEqual(['wasm-idle-assets-v1:wasm32:old-free']);
    expect([...store]).toContain('wasm-idle-assets-v1:wasm32:old-held');
  });

  it('同时保护 snapshot.pending 中的等待锁，并兼容 snapshot/pending 缺省', async () => {
    const undefinedSnapshotLocks: LockManagerLike = {
      query: vi.fn(async () => undefined),
    };
    await expect(collectProtectedRuntimeCacheNames(undefinedSnapshotLocks)).resolves.toEqual(
      new Set(),
    );

    const pendingMissingLocks: LockManagerLike = {
      query: vi.fn(async () => ({
        held: [{ name: 'lean-opfs-namespace:wasm32-old-held' }],
      })),
    };
    await expect(collectProtectedRuntimeCacheNames(pendingMissingLocks)).resolves.toEqual(
      new Set(['wasm-idle-assets-v1:wasm32:old-held']),
    );

    const pendingLocks: LockManagerLike = {
      query: vi.fn(async () => ({
        held: [{ name: 'lean-opfs-namespace:wasm32-old-held' }],
        pending: [
          { name: 'lean-opfs-namespace:wasm64-old-pending' },
          { name: null },
          { name: 'unrelated-lock' },
        ],
      })),
    };
    await expect(collectProtectedRuntimeCacheNames(pendingLocks)).resolves.toEqual(
      new Set(['wasm-idle-assets-v1:wasm32:old-held', 'wasm-idle-assets-v1:wasm64:old-pending']),
    );

    const { cacheStorage, store } = createMockCaches([
      'wasm-idle-assets-v1:wasm32:cur123',
      'wasm-idle-assets-v1:wasm32:old-held',
      'wasm-idle-assets-v1:wasm64:old-pending',
      'wasm-idle-assets-v1:wasm32:old-free',
    ]);
    await expect(
      pruneRuntimeCachesWithLocks({
        cacheStorage,
        activeKeys: { wasm32: 'cur123' },
        locks: pendingLocks,
        clientCount: 2,
        allowWithSingleClient: false,
      }),
    ).resolves.toEqual(['wasm-idle-assets-v1:wasm32:old-free']);
    expect([...store]).toContain('wasm-idle-assets-v1:wasm32:old-held');
    expect([...store]).toContain('wasm-idle-assets-v1:wasm64:old-pending');
  });
});
