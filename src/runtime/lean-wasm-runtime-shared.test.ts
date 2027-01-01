import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearRecord,
  computeRequiredDownloadRawBytes,
  createRuntimePipelineSession,
  formatRuntimeCdnUrl,
  partitionAndValidateExtensions,
  pruneRuntimeOpfsPacks,
  selectOnDemandChunkAssets,
  writeFilteredPackIndex,
  type RuntimeAssetLike,
  type RuntimeExtensionLike,
  type RuntimeManifestLike,
} from './lean-wasm-runtime-shared';
import {
  opfsPackFileName,
  type OpfsPackRef,
  type OpfsPackStore,
  type OpfsStorageLike,
} from './opfs-pack-store';
import type { PackIndexLike } from './mathlib-on-demand';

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

const makeAsset = (name: string, overrides: Partial<RuntimeAssetLike> = {}): RuntimeAssetLike =>
  ({
    name,
    key: `cdn/${name}`,
    bytes: 128,
    sha256: 'a'.repeat(64),
    ...overrides,
  }) as RuntimeAssetLike;

const makeExtension = (
  id: string,
  assets: RuntimeAssetLike[],
  overrides: Partial<RuntimeExtensionLike> = {},
): RuntimeExtensionLike => ({ id, assets, ...overrides });

const makeManifest = (
  assets: RuntimeAssetLike[],
  extensions: RuntimeExtensionLike[],
): RuntimeManifestLike => ({
  runtime: 'Lean 4.36.0 Init (wasm32)',
  cacheKey: 'w32-test1234',
  primary: { label: 'R2', baseUrl: '/cdn/' },
  fallback: { label: 'GH', baseUrl: 'https://example.com/' },
  assets,
  extensions,
});

const indexAsset = (name = 'Mathlib.index.json') => makeAsset(name);
const packAsset = (name: string, overrides: Partial<RuntimeAssetLike> = {}) =>
  makeAsset(name, overrides);

const packIndex: PackIndexLike = {
  chunks: [
    { path: 'Mathlib/A.olean.pack', offset: 0, uncompressedBytes: 10 },
    { path: 'Mathlib/B.olean.pack', offset: 10, uncompressedBytes: 10 },
  ],
  files: [
    { path: 'Mathlib/A.olean', offset: 0, bytes: 10 },
    { path: 'Mathlib/B.olean', offset: 10, bytes: 10 },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('formatRuntimeCdnUrl', () => {
  it('uses cacheKey as revision and first 12 chars of sha256 as hash', () => {
    const url = formatRuntimeCdnUrl(
      { cacheKey: 'w64-abc' },
      { key: 'assets/init.pack', sha256: '0123456789abcdef0123' },
    );
    expect(url).toBe('/cdn/assets/init.pack?r=w64-abc&h=0123456789ab');
  });
});

describe('partitionAndValidateExtensions', () => {
  it('splits eager and on-demand extensions while keeping manifest order', () => {
    const eager = makeExtension('eager', [indexAsset('Eager.index.json'), packAsset('Eager.pack')]);
    const onDemand = makeExtension(
      'mathlib',
      [indexAsset('Mathlib.index.json'), packAsset('Mathlib.pack')],
      { mode: 'on-demand' },
    );
    const manifest = makeManifest([makeAsset('init.pack')], [eager, onDemand]);
    const partition = partitionAndValidateExtensions('wasm32', manifest, [onDemand, eager]);
    expect(partition.onDemandExtensions).toEqual([onDemand]);
    expect(partition.eagerAssets.map((asset) => asset.name)).toEqual([
      'init.pack',
      'Eager.index.json',
      'Eager.pack',
    ]);
  });

  it('rejects extensions without an index asset', () => {
    const broken = makeExtension('broken', [packAsset('broken.pack')]);
    const manifest = makeManifest([], [broken]);
    expect(() => partitionAndValidateExtensions('wasm32', manifest, [broken])).toThrow(
      /缺少索引资产/,
    );
  });

  it('rejects extension asset names colliding with manifest assets or each other', () => {
    const baseCollision = makeExtension('e', [indexAsset('e.index.json'), packAsset('init.pack')]);
    const manifest = makeManifest([makeAsset('init.pack')], [baseCollision]);
    expect(() => partitionAndValidateExtensions('wasm32', manifest, [baseCollision])).toThrow(
      /重名/,
    );

    const extA = makeExtension('a', [indexAsset('a.index.json'), packAsset('shared.pack')]);
    const extB = makeExtension('b', [indexAsset('b.index.json'), packAsset('shared.pack')]);
    const twoExtensions = makeManifest([], [extA, extB]);
    expect(() => partitionAndValidateExtensions('wasm32', twoExtensions, [extA, extB])).toThrow(
      /重名/,
    );
  });

  it('rejects duplicate selected extension ids', () => {
    const extension = makeExtension('dup', [indexAsset('dup.index.json')]);
    const manifest = makeManifest([], [extension]);
    expect(() =>
      partitionAndValidateExtensions('wasm32', manifest, [extension, extension]),
    ).toThrow(/扩展重复/);
  });

  it('rejects selected extensions absent from the manifest extension registry', () => {
    const manifest = makeManifest([], [makeExtension('known', [indexAsset('known.index.json')])]);
    const unknown = makeExtension('unknown', [indexAsset('unknown.index.json')]);
    expect(() => partitionAndValidateExtensions('wasm32', manifest, [unknown])).toThrow(/未知扩展/);
  });

  it('validates depIndexAsset names and allows extensions when manifest has no registry', () => {
    const withDep = makeExtension('e', [indexAsset('e.index.json')], {
      depIndexAsset: makeAsset('init.pack'),
    });
    expect(() =>
      partitionAndValidateExtensions('wasm32', makeManifest([makeAsset('init.pack')], [withDep]), [
        withDep,
      ]),
    ).toThrow(/重名/);

    const noRegistry = makeManifest([], []);
    delete (noRegistry as { extensions?: RemoteExtension[] }).extensions;
    const extension = makeExtension('free', [indexAsset('free.index.json')]);
    const partition = partitionAndValidateExtensions('wasm32', noRegistry, [extension]);
    expect(partition.onDemandExtensions).toEqual([]);
    expect(partition.eagerAssets.map((asset) => asset.name)).toEqual(['free.index.json']);
  });
});

describe('selectOnDemandChunkAssets', () => {
  it('matches chunk assets with or without .bin suffix and deduplicates by offset order', () => {
    const extension = makeExtension('mathlib', [
      indexAsset(),
      packAsset('Mathlib/A.olean.pack'),
      packAsset('Mathlib/B.olean.pack.bin'),
    ]);
    expect(
      selectOnDemandChunkAssets('wasm32', extension, packIndex, ['Mathlib.A', 'Mathlib.B']).map(
        (asset) => asset.name,
      ),
    ).toEqual(['Mathlib/A.olean.pack', 'Mathlib/B.olean.pack.bin']);
    expect(selectOnDemandChunkAssets('wasm32', extension, packIndex, [])).toEqual([]);
  });

  it('throws when a selected chunk asset is missing from the extension', () => {
    const extension = makeExtension('mathlib', [indexAsset(), packAsset('Mathlib/A.olean.pack')]);
    expect(() =>
      selectOnDemandChunkAssets('wasm32', extension, packIndex, ['Mathlib.A', 'Mathlib.B']),
    ).toThrow(/缺少分片/);
  });

  it('rejects matched assets with incomplete or invalid metadata', () => {
    const cases: Partial<RuntimeAssetLike>[] = [
      { sha256: '' },
      { sha256: '   ' },
      { bytes: -1 },
      { bytes: Number.NaN },
      { uncompressedBytes: -5 },
      { uncompressedBytes: Number.POSITIVE_INFINITY },
    ];
    for (const overrides of cases) {
      const extension = makeExtension('mathlib', [
        indexAsset(),
        packAsset('Mathlib/A.olean.pack', overrides),
      ]);
      expect(() =>
        selectOnDemandChunkAssets('wasm32', extension, packIndex, ['Mathlib.A']),
      ).toThrow();
    }
  });
});

describe('computeRequiredDownloadRawBytes', () => {
  it('sums uncompressedBytes when present, otherwise compressed bytes', async () => {
    const assets = [
      packAsset('Mathlib/A.olean.pack.zst.bin', {
        bytes: 50,
        uncompressedBytes: 200,
        uncompressedSha256: 'b'.repeat(64),
      }),
      packAsset('Mathlib/B.olean.pack', { bytes: 70 }),
    ];
    await expect(computeRequiredDownloadRawBytes(assets, null)).resolves.toBe(270);
    await expect(computeRequiredDownloadRawBytes([], null)).resolves.toBe(0);
  });

  it('skips assets already present in OPFS with matching receipt', async () => {
    const cached = packAsset('Mathlib/A.olean.pack.zst.bin', {
      bytes: 50,
      uncompressedBytes: 200,
      uncompressedSha256: 'c'.repeat(64),
    });
    const fresh = packAsset('Mathlib/B.olean.pack', {
      bytes: 70,
      uncompressedBytes: 90,
      uncompressedSha256: 'd'.repeat(64),
    });
    const has = vi.fn(async (logicalName: string, sha256: string, expectedBytes: number) =>
      logicalName === 'Mathlib/A.olean.pack' && sha256 === 'c'.repeat(64) && expectedBytes === 200
        ? { __opfsPack: true, dir: 'd', fileName: 'f', bytes: 200 }
        : null,
    );
    const store = {
      dir: 'd',
      has,
      write: vi.fn(),
      prune: vi.fn(),
    } as unknown as OpfsPackStore;

    await expect(computeRequiredDownloadRawBytes([cached, fresh], store)).resolves.toBe(90);
    expect(has).toHaveBeenCalledTimes(2);
    expect(has).toHaveBeenNthCalledWith(1, 'Mathlib/A.olean.pack', 'c'.repeat(64), 200);
  });

  it('does not query OPFS when receipt is incomplete', async () => {
    const partial = packAsset('Mathlib/A.olean.pack', {
      bytes: 50,
      uncompressedBytes: 80,
    });
    const has = vi.fn();
    const store = {
      dir: 'd',
      has,
      write: vi.fn(),
      prune: vi.fn(),
    } as unknown as OpfsPackStore;
    await expect(computeRequiredDownloadRawBytes([partial], store)).resolves.toBe(80);
    expect(has).not.toHaveBeenCalled();
  });

  it('rejects assets with invalid byte counts', async () => {
    const invalid = [
      packAsset('a', { bytes: -1 }),
      packAsset('b', { bytes: Number.NaN }),
      packAsset('c', { bytes: 10, uncompressedBytes: -1 }),
    ];
    for (const asset of invalid) {
      await expect(computeRequiredDownloadRawBytes([asset], null)).rejects.toThrow(/字节数非法/);
    }
  });
});

describe('writeFilteredPackIndex', () => {
  it('writes a filtered index containing only mounted chunks and fully covered files', () => {
    const library: Record<string, Uint8Array> = {
      'Mathlib/A.olean.pack': new Uint8Array([1]),
    };
    const opfsPacks: Record<string, OpfsPackRef> = {};
    const selected = [packAsset('Mathlib/A.olean.pack'), packAsset('Mathlib/B.olean.pack')];

    const written = writeFilteredPackIndex(
      packIndex,
      'Mathlib.index.json',
      selected,
      library,
      opfsPacks,
    );

    expect(written).toBe(true);
    const parsed = JSON.parse(
      new TextDecoder().decode(library['Mathlib.index.json']),
    ) as PackIndexLike;
    expect(parsed.chunks.map((chunk) => chunk.path)).toEqual(['Mathlib/A.olean.pack']);
    expect(parsed.files.map((file) => file.path)).toEqual(['Mathlib/A.olean']);
  });

  it('recognizes mounted chunks from opfsPacks refs', () => {
    const library: Record<string, Uint8Array> = {};
    const opfsPacks: Record<string, OpfsPackRef> = {
      'Mathlib/B.olean.pack': {
        __opfsPack: true,
        dir: 'wasm32-x',
        fileName: 'f',
        bytes: 10,
      },
    };
    const written = writeFilteredPackIndex(
      packIndex,
      'Mathlib.index.json',
      [packAsset('Mathlib/B.olean.pack.zst.bin')],
      library,
      opfsPacks,
    );
    expect(written).toBe(true);
    const parsed = JSON.parse(
      new TextDecoder().decode(library['Mathlib.index.json']),
    ) as PackIndexLike;
    expect(parsed.chunks.map((chunk) => chunk.path)).toEqual(['Mathlib/B.olean.pack']);
  });

  it('returns false and leaves library untouched when nothing is mounted', () => {
    const library: Record<string, Uint8Array> = {};
    const written = writeFilteredPackIndex(
      packIndex,
      'Mathlib.index.json',
      [packAsset('Mathlib/A.olean.pack')],
      library,
      {},
    );
    expect(written).toBe(false);
    expect(library).toEqual({});
  });

  it('rejects empty index asset names', () => {
    expect(() => writeFilteredPackIndex(packIndex, '   ', [], {}, {})).toThrow(/索引资产名/);
  });

  it('ignores inherited Object.prototype property names when checking mounted packs', () => {
    const protoIndex: PackIndexLike = {
      chunks: [{ path: 'toString.zst', offset: 0, uncompressedBytes: 4 }],
      files: [{ path: 'Init/Proto.olean', offset: 0, bytes: 4 }],
    };
    const library: Record<string, Uint8Array> = {};
    const written = writeFilteredPackIndex(
      protoIndex,
      'Proto.index.json',
      [packAsset('toString.zst.bin'), packAsset('constructor.zst.bin')],
      library,
      {},
    );
    expect(written).toBe(false);
    expect(library).toEqual({});
  });
});

describe('pruneRuntimeOpfsPacks', () => {
  it('keeps manifest, extension and live opfsPack ref files only', async () => {
    const prunedSets: ReadonlySet<string>[] = [];
    const prune = vi.fn(async (keep: ReadonlySet<string>) => {
      prunedSets.push(keep);
    });
    const store = { dir: 'd', has: vi.fn(), write: vi.fn(), prune } as unknown as OpfsPackStore;
    const manifest = makeManifest(
      [packAsset('Init.pack.zst.bin', { uncompressedSha256: '1'.repeat(64) })],
      [
        makeExtension('mathlib', [
          packAsset('Mathlib/Z.olean.pack', { uncompressedSha256: '2'.repeat(64) }),
          packAsset('Ignored.index.json', { uncompressedSha256: '3'.repeat(64) }),
          packAsset('NoSha.pack', { uncompressedSha256: undefined }),
        ]),
      ],
    );
    const ref: OpfsPackRef = {
      __opfsPack: true,
      dir: 'd',
      fileName: 'live.bin',
      bytes: 1,
    };

    await pruneRuntimeOpfsPacks(
      store,
      manifest,
      { live: ref },
      (name) => name.includes('.pack'),
      (name) => name.replace(/\.zst\.bin$/, ''),
    );

    expect(prune).toHaveBeenCalledTimes(1);
    const keep = prunedSets[0]!;
    expect(keep).toEqual(
      new Set([
        opfsPackFileName('Init.pack', '1'.repeat(64)),
        opfsPackFileName('Mathlib/Z.olean.pack', '2'.repeat(64)),
        'live.bin',
      ]),
    );
  });

  it('isolates async and synchronous prune failures', async () => {
    const manifest = makeManifest([], []);
    const rejecting = {
      dir: 'd',
      has: vi.fn(),
      write: vi.fn(),
      prune: vi.fn(async () => {
        throw new Error('prune failed');
      }),
    } as unknown as OpfsPackStore;
    await expect(
      pruneRuntimeOpfsPacks(
        rejecting,
        manifest,
        {},
        () => false,
        (name) => name,
      ),
    ).resolves.toBeUndefined();

    const throwing = {
      dir: 'd',
      has: vi.fn(),
      write: vi.fn(),
      prune: vi.fn(() => {
        throw new Error('sync prune failed');
      }),
    } as unknown as OpfsPackStore;
    await expect(
      pruneRuntimeOpfsPacks(
        throwing,
        manifest,
        {},
        () => false,
        (name) => name,
      ),
    ).resolves.toBeUndefined();
  });
});

describe('clearRecord', () => {
  it('removes every own key in place', () => {
    const nested = { value: 1 };
    const record: Record<string, unknown> = { a: 1, b: nested, c: [1, 2] };
    expect(clearRecord(record)).toBeUndefined();
    expect(record).toEqual({});
    expect(nested).toEqual({ value: 1 });
    expect(() => clearRecord({})).not.toThrow();
  });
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

// 仅用于类型层面校验 manifest registry 删除场景。
type RemoteExtension = RuntimeExtensionLike;
