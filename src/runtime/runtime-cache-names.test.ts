// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  OPFS_NAMESPACE_LOCK_PREFIX,
  RUNTIME_CACHE_PREFIX,
  buildActiveRuntimeCacheNames,
  opfsNamespaceLockName,
  runtimeCacheName,
  runtimeCacheNameFromLockName,
  selectStaleRuntimeCacheNames,
} from './runtime-cache-names';

describe('runtime cache name prefixes', () => {
  it('exports stable non-empty prefixes for caches and OPFS namespace locks', () => {
    expect(RUNTIME_CACHE_PREFIX).toBe('wasm-idle-assets-v1:');
    expect(OPFS_NAMESPACE_LOCK_PREFIX).toBe('lean-opfs-namespace:');
  });
});

describe('runtimeCacheName', () => {
  it('produces deterministic prefixed names for wasm32 and wasm64', () => {
    expect(runtimeCacheName('wasm32', 'z5ea18057')).toBe('wasm-idle-assets-v1:wasm32:z5ea18057');
    expect(runtimeCacheName('wasm64', 'w64abc123')).toBe('wasm-idle-assets-v1:wasm64:w64abc123');
    expect(runtimeCacheName('wasm32', 'z5ea18057')).toBe(runtimeCacheName('wasm32', 'z5ea18057'));
    expect(runtimeCacheName('wasm32', 'shared-key')).not.toBe(
      runtimeCacheName('wasm64', 'shared-key'),
    );
  });
});

describe('opfsNamespaceLockName', () => {
  it('produces deterministic prefixed lock names for wasm32 and wasm64 namespaces', () => {
    expect(opfsNamespaceLockName('wasm32-z5ea18057')).toBe('lean-opfs-namespace:wasm32-z5ea18057');
    expect(opfsNamespaceLockName('wasm64-w64abc123')).toBe('lean-opfs-namespace:wasm64-w64abc123');
    expect(opfsNamespaceLockName('wasm32-z5ea18057')).toBe(
      opfsNamespaceLockName('wasm32-z5ea18057'),
    );
  });
});

describe('buildActiveRuntimeCacheNames', () => {
  it('ignores missing, null, undefined, and empty cache keys', () => {
    expect(buildActiveRuntimeCacheNames({})).toEqual(new Set());
    expect(buildActiveRuntimeCacheNames({ wasm32: null, wasm64: undefined })).toEqual(new Set());
    expect(buildActiveRuntimeCacheNames({ wasm32: '', wasm64: '' })).toEqual(new Set());
  });

  it('includes only non-empty wasm32 and wasm64 cache keys', () => {
    expect(buildActiveRuntimeCacheNames({ wasm32: 'k32', wasm64: null })).toEqual(
      new Set([runtimeCacheName('wasm32', 'k32')]),
    );
    expect(buildActiveRuntimeCacheNames({ wasm32: '', wasm64: 'k64' })).toEqual(
      new Set([runtimeCacheName('wasm64', 'k64')]),
    );
    expect(buildActiveRuntimeCacheNames({ wasm32: 'k32', wasm64: 'k64' })).toEqual(
      new Set([runtimeCacheName('wasm32', 'k32'), runtimeCacheName('wasm64', 'k64')]),
    );
  });
});

describe('selectStaleRuntimeCacheNames', () => {
  it('returns only stale runtime-prefixed caches and leaves unrelated caches untouched', () => {
    const active = buildActiveRuntimeCacheNames({ wasm32: 'current32', wasm64: 'current64' });
    const existingNames = [
      runtimeCacheName('wasm32', 'current32'),
      runtimeCacheName('wasm64', 'current64'),
      runtimeCacheName('wasm32', 'old32'),
      runtimeCacheName('wasm64', 'old64'),
      `${RUNTIME_CACHE_PREFIX}legacy`,
      'lean-source',
      'other-cache',
      '',
    ];

    expect(selectStaleRuntimeCacheNames(existingNames, active)).toEqual([
      runtimeCacheName('wasm32', 'old32'),
      runtimeCacheName('wasm64', 'old64'),
      `${RUNTIME_CACHE_PREFIX}legacy`,
    ]);
  });

  it('handles empty inputs and treats every runtime cache as stale when no cache is active', () => {
    expect(selectStaleRuntimeCacheNames([], new Set())).toEqual([]);
    expect(selectStaleRuntimeCacheNames(['lean-source', 'other-cache'], new Set())).toEqual([]);
    expect(selectStaleRuntimeCacheNames([runtimeCacheName('wasm32', 'old')], new Set())).toEqual([
      runtimeCacheName('wasm32', 'old'),
    ]);
  });
});

describe('runtimeCacheNameFromLockName', () => {
  it('maps wasm32 and wasm64 lock names back to their runtime cache names', () => {
    expect(runtimeCacheNameFromLockName(opfsNamespaceLockName('wasm32-z5ea18057'))).toBe(
      runtimeCacheName('wasm32', 'z5ea18057'),
    );
    expect(runtimeCacheNameFromLockName(opfsNamespaceLockName('wasm64-w64abc123'))).toBe(
      runtimeCacheName('wasm64', 'w64abc123'),
    );
  });

  it('returns null for nullish, wrong-prefix, unknown-arch, or empty-key lock names', () => {
    expect(runtimeCacheNameFromLockName(null)).toBeNull();
    expect(runtimeCacheNameFromLockName(undefined)).toBeNull();
    expect(runtimeCacheNameFromLockName('')).toBeNull();
    expect(runtimeCacheNameFromLockName('other-prefix:wasm32-k')).toBeNull();
    expect(runtimeCacheNameFromLockName('wasm32-k')).toBeNull();
    expect(runtimeCacheNameFromLockName(`${OPFS_NAMESPACE_LOCK_PREFIX}wasm16-k`)).toBeNull();
    expect(runtimeCacheNameFromLockName(`${OPFS_NAMESPACE_LOCK_PREFIX}z5ea18057`)).toBeNull();
    expect(runtimeCacheNameFromLockName(`${OPFS_NAMESPACE_LOCK_PREFIX}wasm32-`)).toBeNull();
    expect(runtimeCacheNameFromLockName(`${OPFS_NAMESPACE_LOCK_PREFIX}wasm64-`)).toBeNull();
  });
});
