import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRuntimePipelineSession, type RuntimeAssetLike } from './lean-wasm-runtime-shared';
import type { OpfsStorageLike } from './opfs-pack-store';

const createMockLocks = (events: string[]) => {
  let held = 0;
  const locks = {
    request: vi.fn(
      async (
        name: string,
        _options: { mode?: 'shared' | 'exclusive'; ifAvailable?: boolean },
        callback: (lock: { name: string } | null) => Promise<unknown>,
      ) => {
        events.push(`lock:acquire:${name}`);
        held += 1;
        try {
          return await callback({ name });
        } finally {
          held -= 1;
          events.push(`lock:release:${name}`);
        }
      },
    ),
  };
  return { locks, getHeld: () => held };
};

const createFakeOpfsRoot = (events: string[]): OpfsStorageLike => ({
  getDirectory: vi.fn(async () => {
    events.push('opfs:getDirectory');
    const dir = {
      getDirectoryHandle: vi.fn(async (name: string) => {
        events.push(`opfs:openDir:${name}`);
        return dir;
      }),
      getFileHandle: vi.fn(),
      removeEntry: vi.fn(),
      entries: async function* () {},
    };
    return dir as unknown as FileSystemDirectoryHandle;
  }),
});

const baseOptions = {
  arch: 'wasm64' as const,
  manifest: {
    runtime: 'Lean 4.36.0 Init (wasm64)',
    cacheKey: 'w64-test1234',
    primary: { label: 'R2', baseUrl: '/cdn/' },
    fallback: { label: 'GH', baseUrl: 'https://example.com/' },
    assets: [] as RuntimeAssetLike[],
  },
  sourceMode: null,
  createZstd: async () => ({ decode: (bytes: Uint8Array) => bytes }),
  candidateUrls: () => ['https://example.com/a.bin'],
  cacheUrl: (asset: { name: string }) => `/cache/${asset.name}`,
  rawWasmCacheUrl: (sha256: string) => `/cache/raw/${sha256}`,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createRuntimePipelineSession', () => {
  it('acquires the shared OPFS namespace lock before opening the OPFS directory', async () => {
    const events: string[] = [];
    const { locks, getHeld } = createMockLocks(events);
    vi.stubGlobal('navigator', { locks });

    const session = await createRuntimePipelineSession({
      ...baseOptions,
      opfsStorage: createFakeOpfsRoot(events),
    });

    expect(session.opfsStore).not.toBeNull();
    expect(session.namespaceLease).not.toBeNull();
    expect(getHeld()).toBe(1);
    const acquireIdx = events.findIndex((entry) => entry.startsWith('lock:acquire:'));
    const openDirIdx = events.indexOf('opfs:getDirectory');
    expect(acquireIdx).toBeGreaterThanOrEqual(0);
    expect(openDirIdx).toBeGreaterThan(acquireIdx);

    await session.namespaceLease?.release();
    expect(getHeld()).toBe(0);
  });

  it('releases the shared OPFS namespace lock when OPFS is unavailable', async () => {
    const events: string[] = [];
    const { locks, getHeld } = createMockLocks(events);
    vi.stubGlobal('navigator', { locks });

    const session = await createRuntimePipelineSession({
      ...baseOptions,
      opfsStorage: {
        getDirectory: vi.fn(async () => {
          throw new Error('OPFS disabled');
        }),
      },
    });

    expect(session.opfsStore).toBeNull();
    expect(session.namespaceLease).toBeNull();
    expect(getHeld()).toBe(0);
  });
});
