import { deflateRawSync } from 'node:zlib';
import {
  CompressionStream as NodeCompressionStream,
  DecompressionStream as NodeDecompressionStream,
} from 'node:stream/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_SHARE_CODE_BYTES,
  buildShareUrl,
  clearSharedCodeHash,
  decodeSharedCode,
  encodeSharedCode,
  isSharedCodeHash,
  stripSharedCodeHash,
} from './code-share';

const sample = [
  '-- 中文注释',
  'theorem add_comm_demo (a b : Nat) : a + b = b + a := by',
  '  omega',
  '',
].join('\n');

const toBase64Url = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');

const stubCompression = (): void => {
  vi.stubGlobal('CompressionStream', NodeCompressionStream);
  vi.stubGlobal('DecompressionStream', NodeDecompressionStream);
};

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

describe('encodeSharedCode', () => {
  it('CompressionStream 可用时输出 #codez= 且往返保持 Unicode 与换行无损', async () => {
    stubCompression();

    const hash = await encodeSharedCode(sample);
    expect(hash.startsWith('#codez=')).toBe(true);
    expect(await decodeSharedCode(hash)).toBe(sample);
  });

  it('缺少 CompressionStream 时降级为 #code= 明文 Base64URL', async () => {
    vi.stubGlobal('CompressionStream', undefined);

    const hash = await encodeSharedCode(sample);
    expect(hash.startsWith('#code=')).toBe(true);
    expect(await decodeSharedCode(hash)).toBe(sample);
  });

  it('超过 32 KB 上限时拒绝编码', async () => {
    const huge = 'a'.repeat(MAX_SHARE_CODE_BYTES + 1);
    await expect(encodeSharedCode(huge)).rejects.toThrow(/exceeds/i);
  });
});

describe('decodeSharedCode', () => {
  it('兼容不带 # 前缀的 #code= 输入', async () => {
    const b64 = toBase64Url(new TextEncoder().encode('example : 1 + 1 = 2 := rfl'));
    expect(await decodeSharedCode(`code=${b64}`)).toBe('example : 1 + 1 = 2 := rfl');
  });

  it('空 hash、未知参数与非法 Base64URL 一律返回 null', async () => {
    expect(await decodeSharedCode('')).toBeNull();
    expect(await decodeSharedCode('#')).toBeNull();
    expect(await decodeSharedCode('#other=123')).toBeNull();
    expect(await decodeSharedCode('#code=')).toBeNull();
    expect(await decodeSharedCode('#code=***invalid***')).toBeNull();
    // 字符集合法但长度非法：atob 抛错后走 catch 分支。
    expect(await decodeSharedCode('#code=A')).toBeNull();
  });

  it('#code= 明文载荷超过 32 KB 上限时返回 null', async () => {
    const overB64 = 'QQ'.repeat(MAX_SHARE_CODE_BYTES);
    expect(await decodeSharedCode(`#code=${overB64}`)).toBeNull();
  });

  it('解压合法 #codez= 载荷还原原文', async () => {
    stubCompression();
    const compressed = deflateRawSync(Buffer.from(sample, 'utf8'));
    expect(await decodeSharedCode(`#codez=${toBase64Url(compressed)}`)).toBe(sample);
  });

  it('缺少 DecompressionStream 时拒绝解压 #codez=', async () => {
    vi.stubGlobal('DecompressionStream', undefined);
    const compressed = deflateRawSync(Buffer.from(sample, 'utf8'));
    expect(await decodeSharedCode(`#codez=${toBase64Url(compressed)}`)).toBeNull();
  });

  it('压缩载荷超过 32 KB 上限时直接返回 null', async () => {
    stubCompression();
    const oversized = new Uint8Array(MAX_SHARE_CODE_BYTES + 1024);
    expect(await decodeSharedCode(`#codez=${toBase64Url(oversized)}`)).toBeNull();
  });

  it('解压后超过 32 KB 上限时返回 null', async () => {
    stubCompression();
    const expanded = new Uint8Array(MAX_SHARE_CODE_BYTES + 4096).fill(65);
    const compressed = deflateRawSync(Buffer.from(expanded));
    expect(await decodeSharedCode(`#codez=${toBase64Url(compressed)}`)).toBeNull();
  });

  it('解压后超过 4 倍上限时中止流并返回 null，不触发 unhandledRejection', async () => {
    stubCompression();
    const rejections: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      rejections.push(reason);
    };
    const expanded = new Uint8Array(MAX_SHARE_CODE_BYTES * 5).fill(66);
    const compressed = deflateRawSync(Buffer.from(expanded));
    process.on('unhandledRejection', onUnhandled);
    try {
      expect(await decodeSharedCode(`#codez=${toBase64Url(compressed)}`)).toBeNull();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(rejections).toHaveLength(0);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('损坏的 deflate-raw 载荷返回 null', async () => {
    stubCompression();
    expect(await decodeSharedCode('#codez=invalid_deflate_payload')).toBeNull();
  });

  it('超过 MAX_ENCODED_LEN (43691) 时在调用 atob 前直接返回 null', async () => {
    stubCompression();
    const atobSpy = vi.spyOn(globalThis, 'atob');
    try {
      const tooLong = 'A'.repeat(43692);
      expect(await decodeSharedCode(`#code=${tooLong}`)).toBeNull();
      expect(await decodeSharedCode(`#codez=${tooLong}`)).toBeNull();
      expect(atobSpy).not.toHaveBeenCalled();
    } finally {
      atobSpy.mockRestore();
    }
  });

  it('非法或截断的 UTF-8 字节序列在 #code= 与 #codez= 下均返回 null', async () => {
    stubCompression();
    const invalidUtf8 = new Uint8Array([0xff, 0xfe, 0xc3]);
    expect(await decodeSharedCode(`#code=${toBase64Url(invalidUtf8)}`)).toBeNull();

    const compressedInvalid = deflateRawSync(Buffer.from(invalidUtf8));
    expect(await decodeSharedCode(`#codez=${toBase64Url(compressedInvalid)}`)).toBeNull();
  });
});

describe('buildShareUrl', () => {
  it('清除 lesson/challenge 参数并写入可直接解码的 hash', async () => {
    stubCompression();
    const url = await buildShareUrl(
      '#eval 42',
      'https://criticalthinking.de5.net/zh/playground?lesson=first-proof&challenge=add-comm',
    );
    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://criticalthinking.de5.net');
    expect(parsed.pathname).toBe('/zh/playground');
    expect(parsed.searchParams.has('lesson')).toBe(false);
    expect(parsed.searchParams.has('challenge')).toBe(false);
    expect(await decodeSharedCode(parsed.hash)).toBe('#eval 42');
  });

  it('非法 URL 直接抛错，不静默产出坏链接', async () => {
    await expect(buildShareUrl('#eval 1', 'not a url')).rejects.toThrow(/invalid url/i);
  });
});

describe('isSharedCodeHash / stripSharedCodeHash', () => {
  it('仅匹配 #codez= 与 #code=，不误伤普通 hash', () => {
    expect(isSharedCodeHash('#codez=abc')).toBe(true);
    expect(isSharedCodeHash('codez=abc')).toBe(true);
    expect(isSharedCodeHash('#code=abc')).toBe(true);
    expect(isSharedCodeHash('code=abc')).toBe(true);
    expect(isSharedCodeHash('')).toBe(false);
    expect(isSharedCodeHash('#')).toBe(false);
    expect(isSharedCodeHash('#section-1')).toBe(false);
    expect(isSharedCodeHash('#other=123')).toBe(false);
    expect(isSharedCodeHash('#code_other=1')).toBe(false);
  });

  it('剥离分享 hash 同时保留查询参数，普通 hash 返回 null', () => {
    expect(
      stripSharedCodeHash('https://criticalthinking.de5.net/zh/playground?foo=1#codez=abc'),
    ).toBe('https://criticalthinking.de5.net/zh/playground?foo=1');
    expect(stripSharedCodeHash('https://criticalthinking.de5.net/zh/playground#code=abc')).toBe(
      'https://criticalthinking.de5.net/zh/playground',
    );
    expect(
      stripSharedCodeHash('https://criticalthinking.de5.net/zh/playground#section-1'),
    ).toBeNull();
    expect(stripSharedCodeHash('https://criticalthinking.de5.net/zh/playground')).toBeNull();
  });

  it('非法 URL 直接抛错', () => {
    expect(() => stripSharedCodeHash('not a url')).toThrow(/invalid url/i);
  });
});

describe('clearSharedCodeHash', () => {
  it('通过 history.replaceState 清除分享 hash 并保留普通 hash', () => {
    history.replaceState(null, '', '/zh/playground#codez=abc123');
    expect(clearSharedCodeHash()).toBe(true);
    expect(location.hash).toBe('');
    expect(location.pathname).toBe('/zh/playground');

    history.replaceState(null, '', '/zh/playground#code=abc123');
    expect(clearSharedCodeHash()).toBe(true);
    expect(location.hash).toBe('');
  });

  it('地址栏没有分享 hash 时不做任何历史改写', () => {
    history.replaceState(null, '', '/zh/playground#section-1');
    expect(clearSharedCodeHash()).toBe(false);
    expect(location.hash).toBe('#section-1');
  });

  it('history.replaceState 被禁用时返回 false', () => {
    history.replaceState(null, '', '/zh/playground#codez=abc123');
    const spy = vi.spyOn(history, 'replaceState').mockImplementation(() => {
      throw new Error('locked');
    });
    expect(clearSharedCodeHash()).toBe(false);
    spy.mockRestore();
  });
});
