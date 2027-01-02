// @vitest-environment node
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  isHttps,
  isNonEmptyString,
  isPositiveSafeInteger,
  isSameOriginPath,
  isSha256Hex,
  resolveContainedLocalPath,
  runCli,
  validateExtensionList,
  validateRuntimeManifest,
  validateWasm64Manifest,
  verifyLocalAssets,
} from './verify-manifest.ts';

const VALID_SHA = 'a'.repeat(64);
const VALID_SHA_2 = 'b'.repeat(64);
const VALID_SHA_3 = 'c'.repeat(64);

const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

const createValidRuntimeManifest = (overrides: Record<string, unknown> = {}) => ({
  cacheKey: 'z12345678',
  primary: {
    label: 'Primary CDN',
    baseUrl: '/runtime/',
  },
  fallback: {
    label: 'Fallback R2',
    baseUrl: 'https://assets.example.com/runtime/',
  },
  mirror: {
    label: 'Mirror',
    baseUrl: 'https://mirror.example.com/runtime/',
  },
  assets: [
    {
      name: 'lean-lsp.wasm.zst',
      key: 'wasm-lean4/v1/lean-lsp.wasm.zst',
      contentType: 'application/zstd',
      bytes: 1024,
      sha256: VALID_SHA,
      source: 'https://upstream.example.com/lean-lsp.wasm.zst',
      encoding: 'zstd',
      upstream: 'https://upstream.example.com/lean-lsp.wasm',
      upstreamSha256: VALID_SHA_2,
      upstreamBytes: 4096,
      uncompressedSha256: VALID_SHA_3,
      uncompressedBytes: 4096,
    },
    {
      name: 'runner-worker.js',
      key: 'runner-worker.js',
      contentType: 'application/javascript',
      bytes: 512,
      sha256: VALID_SHA_2,
      local: 'scripts/assets/runner-worker.js',
    },
  ],
  extensions: [
    {
      id: 'std',
      label: 'Std',
      prefix: 'ext/std/',
      mode: 'on-demand',
      requires: [],
      depIndexAsset: {
        name: 'std.dep.json',
        key: 'ext/std/std.dep.json',
        contentType: 'application/json',
        bytes: 128,
        sha256: VALID_SHA,
      },
      assets: [
        {
          name: 'std.index.json',
          key: 'ext/std/std.index.json',
          contentType: 'application/json',
          bytes: 256,
          sha256: VALID_SHA_2,
        },
      ],
    },
  ],
  ...overrides,
});

const createValidWasm64Manifest = (overrides: Record<string, unknown> = {}) => {
  const prefix = 'wasm-lean4/w64-v1';
  return {
    arch: 'wasm64',
    cacheKey: 'w64-12345678',
    leanVersion: '4.18.0',
    runtime: 'emscripten',
    experimental: true,
    primary: {
      label: 'Primary',
      baseUrl: '/wasm64/',
    },
    fallback: {
      label: 'Fallback',
      baseUrl: 'https://assets.example.com/wasm64/',
    },
    mirror: {
      label: 'Mirror',
      baseUrl: 'https://mirror.example.com/wasm64/',
      prefix,
    },
    assets: [
      {
        name: 'lean-lsp-adapted.mjs',
        key: `${prefix}/lean-lsp-adapted.mjs`,
        contentType: 'application/javascript',
        bytes: 100,
        sha256: VALID_SHA,
        source: 'lean-lsp-adapted.mjs',
      },
      {
        name: 'lean-lsp.wasm.zst',
        key: `${prefix}/lean-lsp.wasm.zst`,
        contentType: 'application/zstd',
        bytes: 200,
        sha256: VALID_SHA_2,
        encoding: 'zstd',
        ranged: true,
        uncompressedBytes: 600,
        uncompressedSha256: VALID_SHA_3,
        source: 'lean-lsp.wasm.zst',
      },
      {
        name: 'lean-init-64.index.json',
        key: `${prefix}/lean-init-64.index.json`,
        contentType: 'application/json',
        bytes: 50,
        sha256: VALID_SHA,
        source: 'lean-init-64.index.json',
      },
      {
        name: 'lean-init-64-00.pack.zst.bin',
        key: `${prefix}/lean-init-64-00.pack.zst.bin`,
        contentType: 'application/octet-stream',
        bytes: 300,
        sha256: VALID_SHA_2,
        encoding: 'zstd',
        ranged: true,
        uncompressedBytes: 900,
        uncompressedSha256: VALID_SHA_3,
        source: 'lean-init-64-00.pack.zst.bin',
      },
    ],
    extensions: [
      {
        id: 'mathlib',
        label: 'Mathlib',
        mode: 'on-demand',
        requires: [],
        assets: [
          {
            name: 'mathlib.index.json',
            key: `${prefix}/mathlib.index.json`,
            contentType: 'application/json',
            bytes: 40,
            sha256: VALID_SHA,
          },
        ],
      },
    ],
    ...overrides,
  };
};

describe('verify-manifest predicates', () => {
  it('validates primitive field predicates accurately', () => {
    expect(isNonEmptyString('ok')).toBe(true);
    expect(isNonEmptyString('   ')).toBe(false);
    expect(isNonEmptyString(null)).toBe(false);

    expect(isHttps('https://example.com')).toBe(true);
    expect(isHttps('http://example.com')).toBe(false);
    expect(isHttps('/relative')).toBe(false);

    expect(isSameOriginPath('/runtime/')).toBe(true);
    expect(isSameOriginPath('//cdn.example.com/')).toBe(false);
    expect(isSameOriginPath('https://example.com/')).toBe(false);
    expect(isSameOriginPath('')).toBe(false);

    expect(isSha256Hex(VALID_SHA)).toBe(true);
    expect(isSha256Hex('A'.repeat(64))).toBe(false);
    expect(isSha256Hex('a'.repeat(63))).toBe(false);
    expect(isSha256Hex(undefined)).toBe(false);

    expect(isPositiveSafeInteger(1)).toBe(true);
    expect(isPositiveSafeInteger(0)).toBe(false);
    expect(isPositiveSafeInteger(-5)).toBe(false);
    expect(isPositiveSafeInteger(1.5)).toBe(false);
    expect(isPositiveSafeInteger(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
  });
});

describe('validateRuntimeManifest', () => {
  it('accepts a valid runtime manifest and sums total bytes', () => {
    const result = validateRuntimeManifest(createValidRuntimeManifest());
    expect(result).toEqual({ errors: [], totalBytes: 1536 });
  });

  it('fails closed for non-object manifests', () => {
    expect(validateRuntimeManifest(null).errors).toContain('清单必须是对象');
    expect(validateRuntimeManifest([]).errors).toContain('清单必须是对象');
    expect(validateRuntimeManifest('bad').errors).toContain('清单必须是对象');
  });

  it('rejects missing or invalid top-level fields and source URLs', () => {
    const result = validateRuntimeManifest({
      cacheKey: '   ',
      primary: { label: '', baseUrl: 'https://cross-origin.example.com/' },
      fallback: { label: 'Fallback', baseUrl: 'http://insecure.example.com/' },
      mirror: { label: '', baseUrl: 'http://mirror.example.com/no-slash' },
      assets: [],
    });

    expect(result.errors).toEqual(
      expect.arrayContaining([
        'cacheKey 必须是非空字符串',
        'primary.label 必须是非空字符串',
        'primary.baseUrl 必须是同源相对路径，实际为 https://cross-origin.example.com/',
        'fallback.baseUrl 必须是 https 地址，实际为 http://insecure.example.com/',
        'mirror.label 必须是非空字符串',
        'mirror.baseUrl 必须是 https 地址，实际为 http://mirror.example.com/no-slash',
        'assets 必须是非空数组',
      ]),
    );
  });

  it('rejects missing primary/fallback, non-object mirror, and trailing-slash mirror violation', () => {
    const result = validateRuntimeManifest({
      cacheKey: 'k1',
      mirror: { label: 'Mirror', baseUrl: 'https://mirror.example.com/no-slash' },
      assets: [
        {
          name: 'a.bin',
          key: 'a.bin',
          contentType: 'application/octet-stream',
          bytes: 1,
          sha256: VALID_SHA,
          source: 'a.bin',
        },
      ],
    });

    expect(result.errors).toEqual(
      expect.arrayContaining(['primary 缺失', 'fallback 缺失', 'mirror.baseUrl 必须以 / 结尾']),
    );
  });

  it('rejects corrupt asset metadata, path traversal keys, duplicate keys/sources, and bad zstd metadata', () => {
    const manifest = createValidRuntimeManifest({
      assets: [
        {
          name: '',
          key: '/bad/../path\\file',
          contentType: 'invalid-mime',
          bytes: 0,
          sha256: 'NOT-HEX',
          encoding: 'brotli',
        },
        {
          name: 'zstd-bad',
          key: 'zstd-bad',
          contentType: 'application/zstd',
          bytes: 10,
          sha256: VALID_SHA,
          source: 'dup-source',
          encoding: 'zstd',
          upstream: '',
          upstreamSha256: 'short',
          upstreamBytes: -1,
          uncompressedSha256: 'SHORT',
          uncompressedBytes: 0,
        },
        {
          name: 'dup',
          key: 'zstd-bad',
          contentType: 'application/octet-stream',
          bytes: 20,
          sha256: VALID_SHA,
          source: 'dup-source',
        },
      ],
    });

    const { errors } = validateRuntimeManifest(manifest);
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('name 必须是非空字符串'),
        expect.stringContaining('必须提供 source 或 local'),
        expect.stringContaining('bytes 必须是正整数'),
        expect.stringContaining('sha256 必须是 64 位小写十六进制'),
        expect.stringContaining('contentType 缺少 MIME 主/子类型'),
        expect.stringContaining('encoding 只能是 gzip 或 zstd'),
        expect.stringContaining('key 不能以 / 开头'),
        expect.stringContaining('key 不能包含 ..'),
        expect.stringContaining('key 不能包含反斜杠'),
        expect.stringContaining('upstream 必须是非空字符串'),
        expect.stringContaining('upstreamSha256 必须是 64 位小写十六进制'),
        expect.stringContaining('upstreamBytes 必须是正整数'),
        expect.stringContaining('uncompressedSha256 必须是 64 位小写十六进制'),
        expect.stringContaining('uncompressedBytes 必须是正整数'),
        expect.stringContaining('key 重复'),
        expect.stringContaining('source 与其它资产重复'),
      ]),
    );
  });
});

describe('validateExtensionList', () => {
  it('validates extension schema violations, duplicate ids/keys, missing index, and unknown dependencies', () => {
    const errors: string[] = [];
    validateExtensionList(
      [
        {
          id: 'ext-a',
          label: 'Ext A',
          prefix: '',
          mode: 'invalid',
          requires: ['missing-ext'],
          depIndexAsset: 'not-an-object',
          assets: [
            {
              name: 'ext-a.bin',
              key: 'other/ext-a.bin',
              contentType: 'application/octet-stream',
              bytes: 10,
              sha256: VALID_SHA,
              encoding: 'zstd',
            },
          ],
        },
        {
          id: 'ext-a',
          label: '',
          requires: 'not-array',
          assets: [],
        },
      ],
      ['other/ext-a.bin'],
      (msg: string) => errors.push(msg),
      { requirePrefix: true, prefixMustStartWithWasm: true },
    );

    expect(errors).toEqual(
      expect.arrayContaining([
        'extensions[0].prefix 必须是非空字符串',
        'extensions[0].mode 只能是 eager 或 on-demand',
        'extensions[0].depIndexAsset 必须是对象',
        'extensions[0].assets 缺少 .index.json',
        'extensions[0].assets[0].uncompressedBytes 必须是正整数',
        'extensions[0].assets[0].uncompressedSha256 必须是 64 位小写十六进制',
        'extensions[0].assets[0].key 必须位于 wasm-lean4/ 前缀下: other/ext-a.bin',
        'extensions[0].assets[0].key 重复',
        'extensions[1].id 重复',
        'extensions[1].label 必须是非空字符串',
        'extensions[1].requires 必须是数组',
        'extensions[1].assets 必须是非空数组',
        'ext-a.requires 引用了未知扩展 missing-ext',
      ]),
    );
  });

  it('rejects non-array extensions value', () => {
    const errors: string[] = [];
    validateExtensionList('bad', [], (msg: string) => errors.push(msg));
    expect(errors).toEqual(['extensions 必须是数组']);
  });
});

describe('verifyLocalAssets', () => {
  it('passes when local bytes and sha256 match', async () => {
    const content = Buffer.from('hello-lean');
    const manifest = {
      assets: [
        {
          name: 'worker.js',
          key: 'worker.js',
          local: 'scripts/assets/worker.js',
          bytes: content.length,
          sha256: sha256(content),
        },
      ],
    };

    const errors = await verifyLocalAssets(manifest, '/repo', {
      readFileFn: vi.fn().mockResolvedValue(content),
    });
    expect(errors).toEqual([]);
  });

  it('reports byte-length and sha256 mismatches', async () => {
    const actual = Buffer.from('corrupt');
    const manifest = {
      assets: [
        {
          name: 'len.js',
          key: 'len.js',
          local: 'scripts/assets/len.js',
          bytes: 99,
          sha256: sha256(actual),
        },
        {
          name: 'hash.js',
          key: 'hash.js',
          local: 'scripts/assets/hash.js',
          bytes: actual.length,
          sha256: VALID_SHA,
        },
      ],
    };

    const errors = await verifyLocalAssets(manifest, '/repo', {
      readFileFn: vi.fn().mockResolvedValue(actual),
    });
    expect(errors).toEqual([
      `assets[0] (len.js) 本地文件应为 99 字节，实际 ${actual.length} 字节`,
      `assets[1] (hash.js) 本地文件 SHA-256 与清单不一致，实际 ${sha256(actual)}`,
    ]);
  });

  it('skips missing local files via onSkip callback without failing', async () => {
    const onSkip = vi.fn();
    const manifest = {
      assets: [
        {
          name: 'missing.js',
          key: 'missing.js',
          local: 'scripts/assets/missing.js',
          bytes: 10,
          sha256: VALID_SHA,
        },
      ],
    };

    const errors = await verifyLocalAssets(manifest, '/repo', {
      readFileFn: vi.fn().mockRejectedValue(Object.assign(new Error('ENOENT'), { code: 'ENOENT' })),
      onSkip,
    });
    expect(errors).toEqual([]);
    expect(onSkip).toHaveBeenCalledWith('提示：scripts/assets/missing.js 不存在，跳过本地字节校验');
  });

  it('rejects absolute paths and parent traversal without calling readFileFn', async () => {
    const readFileFn = vi.fn();
    const onSkip = vi.fn();
    const manifest = {
      assets: [
        {
          name: 'abs-posix.js',
          key: 'abs-posix.js',
          local: '/etc/passwd',
          bytes: 10,
          sha256: VALID_SHA,
        },
        {
          name: 'abs-win.js',
          key: 'abs-win.js',
          local: 'C:\\Windows\\System32\\config',
          bytes: 10,
          sha256: VALID_SHA,
        },
        {
          name: 'unc-win.js',
          key: 'unc-win.js',
          local: '\\\\server\\share\\secret.txt',
          bytes: 10,
          sha256: VALID_SHA,
        },
        {
          name: 'traverse-top.js',
          key: 'traverse-top.js',
          local: '../../secret.txt',
          bytes: 10,
          sha256: VALID_SHA,
        },
        {
          name: 'traverse-sub.js',
          key: 'traverse-sub.js',
          local: 'sub/../../escape.txt',
          bytes: 10,
          sha256: VALID_SHA,
        },
        {
          name: 'nul.js',
          key: 'nul.js',
          local: 'scripts/assets/bad\0.js',
          bytes: 10,
          sha256: VALID_SHA,
        },
        {
          name: 'self.js',
          key: 'self.js',
          local: '.',
          bytes: 10,
          sha256: VALID_SHA,
        },
      ],
    };

    const errors = await verifyLocalAssets(manifest, '/repo', { readFileFn, onSkip });
    expect(readFileFn).not.toHaveBeenCalled();
    expect(onSkip).not.toHaveBeenCalled();
    expect(errors).toEqual([
      'assets[0] (abs-posix.js) local 路径必须是相对路径: /etc/passwd',
      'assets[1] (abs-win.js) local 路径不能包含反斜杠: C:\\Windows\\System32\\config',
      'assets[2] (unc-win.js) local 路径不能包含反斜杠: \\\\server\\share\\secret.txt',
      'assets[3] (traverse-top.js) local 路径不能包含 .. 遍历段: ../../secret.txt',
      'assets[4] (traverse-sub.js) local 路径不能包含 .. 遍历段: sub/../../escape.txt',
      'assets[5] (nul.js) local 路径不能包含空字符: scripts/assets/bad\0.js',
      'assets[6] (self.js) local 路径逃逸出根目录: .',
    ]);
  });

  it('resolveContainedLocalPath rejects empty strings and resolves valid relative paths', () => {
    expect(() => resolveContainedLocalPath('/repo', '')).toThrow('local 路径不能为空');
    expect(() => resolveContainedLocalPath('/repo', '   ')).toThrow('local 路径不能为空');
    expect(resolveContainedLocalPath('/repo', 'scripts/assets/worker.js')).toBe(
      resolve('/repo', 'scripts/assets/worker.js'),
    );
  });
});

describe('validateWasm64Manifest', () => {
  it('accepts valid wasm64 manifest and empty assets list', () => {
    expect(validateWasm64Manifest(createValidWasm64Manifest())).toEqual({
      errors: [],
      totalBytes: 650,
    });

    expect(
      validateWasm64Manifest(createValidWasm64Manifest({ assets: [], extensions: undefined })),
    ).toEqual({ errors: [], totalBytes: 0 });
  });

  it('rejects non-object wasm64 manifest and invalid header fields', () => {
    expect(validateWasm64Manifest(null).errors).toEqual(['wasm64 清单必须是对象']);

    const { errors } = validateWasm64Manifest({
      arch: 'wasm32',
      cacheKey: '',
      leanVersion: '',
      runtime: '',
      experimental: 'yes',
      primary: { baseUrl: '//bad' },
      fallback: { label: '', baseUrl: 'http://bad' },
      mirror: { label: '', baseUrl: 'https://mirror.example.com/no-slash', prefix: '' },
      assets: 'not-array',
    });

    expect(errors).toEqual(
      expect.arrayContaining([
        'arch 必须是 wasm64',
        'cacheKey 必须是非空字符串',
        'leanVersion 必须是非空字符串',
        'runtime 必须是非空字符串',
        'experimental 必须是布尔值',
        'primary.baseUrl 必须是同源相对路径',
        'fallback.label 必须是非空字符串',
        'fallback.baseUrl 必须是 https 地址',
        'mirror.label 必须是非空字符串',
        'mirror.baseUrl 必须以 / 结尾',
        'mirror.prefix 必须是非空字符串',
        'assets 必须是数组',
      ]),
    );
  });

  it('rejects ranged non-zstd assets, key/directory/name mismatches, missing required files, and gapped shards', () => {
    const manifest = createValidWasm64Manifest({
      mirror: {
        label: 'Mirror',
        baseUrl: 'https://mirror.example.com/wasm64/',
        prefix: 'wasm-lean4/other',
      },
      assets: [
        {
          name: 'wrong.mjs',
          key: 'other-prefix/mismatch.mjs',
          contentType: 'application/javascript',
          bytes: 10,
          sha256: VALID_SHA,
          ranged: true,
          source: 'dup',
        },
        {
          name: 'wrong.mjs',
          key: 'flat-key.mjs',
          contentType: 'application/javascript',
          bytes: 10,
          sha256: VALID_SHA,
          ranged: 'nope',
          source: 'dup',
        },
        {
          name: 'lean-init-64-01.pack.zst.bin',
          key: 'wasm-lean4/v2/lean-init-64-01.pack.zst.bin',
          contentType: 'application/octet-stream',
          bytes: 20,
          sha256: VALID_SHA,
          encoding: 'zstd',
          uncompressedBytes: 40,
          uncompressedSha256: VALID_SHA_2,
          source: '',
        },
      ],
    });

    const { errors } = validateWasm64Manifest(manifest);
    expect(errors).toEqual(
      expect.arrayContaining([
        'wasm64.assets[0] 标记 ranged 时必须同时声明 encoding: zstd',
        'wasm64.assets[0].key 文件名必须与 name 一致: other-prefix/mismatch.mjs',
        'wasm64.assets[1].name 重复: wrong.mjs',
        'wasm64.assets[1].ranged 必须是布尔值',
        'wasm64.assets[1].key 必须包含目录前缀',
        'wasm64.assets[1].source 与其它资产重复',
        'wasm64.assets[2].key 目录不一致: wasm-lean4/v2 != other-prefix',
        'wasm64.assets[2].source 必须是非空字符串',
        'wasm64 资产 key 必须位于 wasm-lean4/ 前缀下，实际为 other-prefix',
        'mirror.prefix 必须与资产 key 目录一致: wasm-lean4/other != other-prefix',
        'assets 缺少必需资产 lean-lsp-adapted.mjs',
        'assets 缺少必需资产 lean-lsp.wasm.zst',
        'assets 缺少必需资产 lean-init-64.index.json',
        'lean-init-64 分片编号必须从 00 连续，缺少 00',
      ]),
    );
  });
});

describe('runCli and CLI entry guard', () => {
  it('passes when both main and wasm64 manifests are valid', async () => {
    const log = vi.fn();
    const error = vi.fn();
    const runtimeJson = JSON.stringify(createValidRuntimeManifest());
    const wasm64Json = JSON.stringify(createValidWasm64Manifest());

    const readFileFn = vi.fn(async (target: unknown) => {
      const path = String(target);
      if (path.endsWith('config/lean4-runtime.json')) return runtimeJson;
      if (path.endsWith('config/lean4-wasm64-runtime.json')) return wasm64Json;
      throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
    }) as unknown as typeof import('node:fs/promises').readFile;

    const code = await runCli({ rootDir: '/repo', readFileFn, log, error });
    expect(code).toBe(0);
    expect(error).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('资产清单校验通过'));
    expect(log).toHaveBeenCalledWith(expect.stringContaining('wasm64 清单校验通过'));
  });

  it('ignores missing optional wasm64 manifest (ENOENT)', async () => {
    const log = vi.fn();
    const error = vi.fn();
    const runtimeJson = JSON.stringify(createValidRuntimeManifest());

    const readFileFn = vi.fn(async (target: unknown) => {
      const path = String(target);
      if (path.endsWith('config/lean4-runtime.json')) return runtimeJson;
      throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
    }) as unknown as typeof import('node:fs/promises').readFile;

    const code = await runCli({ rootDir: '/repo', readFileFn, log, error });
    expect(code).toBe(0);
    expect(error).not.toHaveBeenCalled();
  });

  it('returns exit code 1 on corrupt JSON or validation failure', async () => {
    const log = vi.fn();
    const error = vi.fn();

    const corruptCode = await runCli({
      rootDir: '/repo',
      readFileFn: vi.fn().mockResolvedValue('{not-json'),
      log,
      error,
    });
    expect(corruptCode).toBe(1);
    expect(error).toHaveBeenCalledWith(expect.stringContaining('无法解析'));

    error.mockClear();
    const invalidWasm64Code = await runCli({
      rootDir: '/repo',
      readFileFn: vi.fn(async (target: unknown) => {
        const path = String(target);
        if (path.endsWith('config/lean4-runtime.json')) {
          return JSON.stringify(createValidRuntimeManifest());
        }
        if (path.endsWith('config/lean4-wasm64-runtime.json')) {
          return JSON.stringify({ arch: 'wasm32' });
        }
        throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      }) as unknown as typeof import('node:fs/promises').readFile,
      log,
      error,
    });
    expect(invalidWasm64Code).toBe(1);
    expect(error).toHaveBeenCalledWith(expect.stringContaining('wasm64 资产清单校验失败'));
  });

  it('rethrows unexpected non-ENOENT wasm64 read errors', async () => {
    const boom = Object.assign(new Error('EACCES'), { code: 'EACCES' });
    const readFileFn = vi.fn(async (target: unknown) => {
      const path = String(target);
      if (path.endsWith('config/lean4-runtime.json')) {
        return JSON.stringify(createValidRuntimeManifest());
      }
      throw boom;
    }) as unknown as typeof import('node:fs/promises').readFile;

    await expect(
      runCli({ rootDir: '/repo', readFileFn, log: vi.fn(), error: vi.fn() }),
    ).rejects.toThrow('EACCES');
  });

  it('runs cleanly as a standalone CLI against the repository manifests', () => {
    const scriptPath = resolve(process.cwd(), 'scripts/verify-manifest.ts');
    const stdout = execFileSync(process.execPath, [scriptPath], { encoding: 'utf8' });
    expect(stdout).toContain('资产清单校验通过');
  });
});
