import { describe, expect, it } from 'vitest';
import {
  parsePackIndex,
  parsePackIndexJson,
  parseRuntimeExtensionsManifest,
  parseRuntimeManifest,
  parseWasm64AvailabilityManifest,
  parseWasm64Manifest,
  parseWasm32Manifest,
} from './manifest-schema';

const asset = (overrides: Record<string, unknown> = {}) => ({
  name: 'lean.mjs',
  key: 'wasm-lean4/lean.mjs',
  bytes: 12,
  sha256: 'a'.repeat(64),
  contentType: 'text/javascript',
  ...overrides,
});

describe('parseRuntimeManifest', () => {
  it('补齐可选字段并校验基础资产结构', () => {
    const parsed = parseRuntimeManifest({
      cacheKey: 'k1',
      runtime: 'Lean',
      assets: [asset({ source: 'lean.mjs', encoding: 'zstd', uncompressedBytes: 4 })],
    });
    expect(parsed.revision).toBe('k1');
    expect(parsed.bucket).toBe('');
    expect(parsed.primary).toEqual({ label: 'Pages Functions (R2)', baseUrl: '/cdn/' });
    expect(parsed.fallback).toEqual({ label: 'GitHub release', baseUrl: '' });
    expect(parsed.assets[0]).toMatchObject({
      name: 'lean.mjs',
      encoding: 'zstd',
      uncompressedBytes: 4,
    });
  });

  it('拒绝缺失字段、非法编码与非数组资产', () => {
    expect(() => parseRuntimeManifest(null)).toThrow(/格式非法/);
    expect(() => parseRuntimeManifest({ cacheKey: 'k', runtime: 'Lean', assets: {} })).toThrow(
      /assets 必须为数组/,
    );
    expect(() =>
      parseRuntimeManifest({
        cacheKey: 'k',
        runtime: 'Lean',
        assets: [asset({ encoding: 'brotli' })],
      }),
    ).toThrow(/encoding 非法/);
    expect(() =>
      parseRuntimeManifest({
        cacheKey: 'k',
        runtime: 'Lean',
        assets: [asset({ bytes: -1 })],
      }),
    ).toThrow(/非负有限数/);
  });
});

describe('parseRuntimeExtensionsManifest', () => {
  it('校验扩展 id、依赖与资产并保留扩展条目', () => {
    const parsed = parseRuntimeExtensionsManifest({
      cacheKey: 'k1',
      runtime: 'Lean',
      assets: [],
      extensions: [
        {
          id: 'batteries',
          label: 'Batteries',
          requires: ['std'],
          assets: [asset()],
        },
      ],
    });
    expect(parsed.extensions?.[0]).toMatchObject({
      id: 'batteries',
      requires: ['std'],
    });
    expect(parsed.extensions?.[0]?.assets[0]?.contentType).toBe('text/javascript');
  });

  it('拒绝未知扩展、非法依赖与非法模式', () => {
    const base = { cacheKey: 'k', runtime: 'Lean', assets: [] };
    expect(() =>
      parseRuntimeExtensionsManifest({
        ...base,
        extensions: [{ id: 'unknown', label: 'x', assets: [] }],
      }),
    ).toThrow(/未知扩展 id/);
    expect(() =>
      parseRuntimeExtensionsManifest({
        ...base,
        extensions: [{ id: 'std', label: 'Std', requires: ['unknown'], assets: [] }],
      }),
    ).toThrow(/未知依赖 id/);
    expect(() =>
      parseRuntimeExtensionsManifest({
        ...base,
        extensions: [{ id: 'std', label: 'Std', mode: 'lazy', assets: [] }],
      }),
    ).toThrow(/mode 非法/);
    expect(() => parseRuntimeExtensionsManifest({ ...base, extensions: {} })).toThrow(
      /extensions 必须为数组/,
    );
  });
});

describe('wasm32/wasm64 manifest parsers', () => {
  it('解析 wasm32 清单并保留可选端点和镜像', () => {
    const parsed = parseWasm32Manifest({
      revision: 'r1',
      cacheKey: 'k1',
      runtime: 'Lean',
      bucket: 'b',
      primary: { label: 'R2', baseUrl: '/cdn/' },
      fallback: { label: 'GH', baseUrl: 'https://example.test/' },
      mirror: { label: 'Mirror', baseUrl: 'https://mirror.test/', prefix: 'p' },
      assets: [asset({ ranged: true, encoding: 'zstd', uncompressedBytes: 4 })],
      extensions: [],
    });
    expect(parsed.revision).toBe('r1');
    expect(parsed.bucket).toBe('b');
    expect(parsed.mirror).toEqual({
      label: 'Mirror',
      baseUrl: 'https://mirror.test/',
      prefix: 'p',
    });
    expect(parsed.assets[0]?.ranged).toBe(true);
    expect(() =>
      parseWasm32Manifest({
        cacheKey: 'k',
        runtime: 'Lean',
        assets: [asset({ encoding: 'gzip' })],
      }),
    ).toThrow(/wasm32 encoding 非法/);
  });

  it('解析 wasm32 on-demand 扩展与轻量 tactic 包 id，并拒绝非法 mode', () => {
    const parsed = parseWasm32Manifest({
      cacheKey: 'w32',
      runtime: 'Lean wasm32',
      assets: [],
      extensions: [
        {
          id: 'aesop',
          label: 'Aesop',
          mode: 'on-demand',
          requires: ['std'],
          depIndexAsset: asset({ name: 'aesop-ondemand-index.json' }),
          assets: [asset({ name: 'aesop.index.json' })],
        },
      ],
    });
    expect(parsed.extensions?.[0]).toMatchObject({
      id: 'aesop',
      mode: 'on-demand',
      requires: ['std'],
    });
    expect(parsed.extensions?.[0]?.depIndexAsset?.name).toBe('aesop-ondemand-index.json');

    expect(() =>
      parseWasm32Manifest({
        cacheKey: 'w32',
        runtime: 'Lean',
        assets: [],
        extensions: [{ id: 'plausible', label: 'Plausible', mode: 'lazy', assets: [] }],
      }),
    ).toThrow(/mode 非法/);

    const runtimeExt = parseRuntimeExtensionsManifest({
      cacheKey: 'w32',
      runtime: 'Lean',
      assets: [],
      extensions: [
        { id: 'aesop', label: 'Aesop', mode: 'on-demand', assets: [] },
        { id: 'plausible', label: 'Plausible', mode: 'on-demand', assets: [] },
        { id: 'teaching-tactics', label: 'Teaching Tactics', mode: 'on-demand', assets: [] },
        { id: 'init-real', label: 'Init Real', mode: 'on-demand', assets: [] },
      ],
    });
    expect(runtimeExt.extensions?.map((ext) => ext.id)).toEqual([
      'aesop',
      'plausible',
      'teaching-tactics',
      'init-real',
    ]);
  });

  it('解析 wasm64 清单与扩展依赖并拒绝非法结构', () => {
    const parsed = parseWasm64Manifest({
      cacheKey: 'w64',
      leanVersion: '4.36.0',
      runtime: 'Lean wasm64',
      assets: [
        asset({ encoding: 'zstd', uncompressedBytes: 10, uncompressedSha256: 'b'.repeat(64) }),
      ],
      extensions: [
        {
          id: 'std',
          label: 'Std',
          mode: 'on-demand',
          requires: ['core'],
          depIndexAsset: asset({ name: 'dep.json' }),
          assets: [asset()],
        },
      ],
    });
    expect(parsed.extensions?.[0]).toMatchObject({ id: 'std', requires: ['core'] });
    expect(parsed.extensions?.[0]?.depIndexAsset?.name).toBe('dep.json');
    expect(() =>
      parseWasm64Manifest({ cacheKey: 'w64', leanVersion: '4.36.0', runtime: 'x', assets: 'no' }),
    ).toThrow(/assets 必须为数组/);
    expect(() =>
      parseWasm64Manifest({
        cacheKey: 'w64',
        leanVersion: '4.36.0',
        runtime: 'x',
        assets: [],
        extensions: [{ id: 'std', label: 'Std', requires: [1], assets: [] }],
      }),
    ).toThrow(/必须为字符串/);
  });

  it('拒绝运行时与扩展资产中的非整数或超安全整数 bytes', () => {
    expect(() =>
      parseRuntimeManifest({
        cacheKey: 'k1',
        runtime: 'Lean',
        assets: [asset({ bytes: 12.5 })],
      }),
    ).toThrow(/安全整数/);
    expect(() =>
      parseWasm64Manifest({
        cacheKey: 'w64',
        leanVersion: '4.36.0',
        runtime: 'Lean wasm64',
        assets: [asset({ bytes: Number.MAX_SAFE_INTEGER + 2 })],
      }),
    ).toThrow(/安全整数/);
    expect(() =>
      parseRuntimeExtensionsManifest({
        cacheKey: 'w32',
        runtime: 'Lean',
        assets: [],
        extensions: [
          {
            id: 'std',
            label: 'Std',
            mode: 'on-demand',
            assets: [asset({ bytes: 3.14 })],
          },
        ],
      }),
    ).toThrow(/安全整数/);
  });

  it('wasm64 可用性清单只校验资产数组', () => {
    expect(parseWasm64AvailabilityManifest({ assets: [] })).toEqual({ assets: [] });
    expect(() => parseWasm64AvailabilityManifest({ assets: null })).toThrow(/assets 必须为数组/);
  });
});

describe('parsePackIndex', () => {
  it('校验分片与文件偏移字段', () => {
    const index = parsePackIndex({
      chunks: [{ path: 'p0.pack.zst', offset: 0, uncompressedBytes: 4, uncompressedSha256: 'c' }],
      files: [{ path: 'Init/A.olean', offset: 0, bytes: 4 }],
    });
    expect(index.chunks[0]).toMatchObject({ path: 'p0.pack.zst', offset: 0 });
    expect(index.files[0]).toMatchObject({ path: 'Init/A.olean', bytes: 4 });
  });

  it('拒绝非法结构、非整数偏移与损坏 JSON', () => {
    expect(() => parsePackIndex(null)).toThrow(/格式非法/);
    expect(() => parsePackIndex({ chunks: {}, files: [] })).toThrow(/chunks 必须为数组/);
    expect(() => parsePackIndex({ chunks: [], files: {} })).toThrow(/files 必须为数组/);
    expect(() =>
      parsePackIndex({
        chunks: [{ path: 'p', offset: 1.5, uncompressedBytes: 2 }],
        files: [],
      }),
    ).toThrow(/安全整数/);
    expect(() =>
      parsePackIndex({
        chunks: [],
        files: [{ path: 'a.olean', offset: 0, bytes: -1 }],
      }),
    ).toThrow(/非负有限数/);
    expect(() => parsePackIndexJson('{bad json')).toThrow(/JSON 非法/);
    expect(parsePackIndexJson('{"chunks":[],"files":[]}')).toEqual({ chunks: [], files: [] });
  });
});
