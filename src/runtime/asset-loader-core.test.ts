// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import {
  copyDecodedBytes,
  decodeCompressedAsset,
  sha256Hex,
  type ZstdDecoder,
} from './asset-loader-core';
import type { OpfsPackStore } from './opfs-pack-store';

const raw = new Uint8Array([1, 2, 3, 4]);
const expectedSha256 = async () => sha256Hex(raw);

const decoder = (output: Uint8Array = raw): ZstdDecoder => ({
  init: vi.fn(async () => undefined),
  decode: vi.fn(() => output),
});

const store = (overrides: Partial<OpfsPackStore> = {}): OpfsPackStore => ({
  dir: 'ext-wasm32',
  has: vi.fn(async () => null),
  write: vi.fn(async (logicalName, sha256, bytes) => ({
    __opfsPack: true as const,
    dir: 'ext-wasm32',
    fileName: `${logicalName}.${sha256.slice(0, 16)}.bin`,
    bytes: bytes.byteLength,
  })),
  prune: vi.fn(async () => undefined),
  ...overrides,
});

const input = async () => ({
  compressed: new Uint8Array([9, 9]),
  expectedBytes: raw.byteLength,
  expectedSha256: await expectedSha256(),
  logicalName: 'lean-init-00.pack',
});

describe('sha256Hex', () => {
  it('输出小写十六进制摘要', async () => {
    await expect(sha256Hex(raw)).resolves.toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('copyDecodedBytes', () => {
  it('复制出独立缓冲，不把解码器内部堆视图传走', () => {
    const copied = copyDecodedBytes(raw);
    expect(copied).toEqual(raw);
    expect(copied).not.toBe(raw);
    expect(copied.buffer).not.toBe(raw.buffer);
  });
});

describe('decodeCompressedAsset', () => {
  it('解压后校验长度与 SHA-256，并在 OPFS 可用时只返回轻量 pack 引用', async () => {
    const opfs = store();
    const result = await decodeCompressedAsset({ ...(await input()), store: opfs }, decoder());

    expect(result.pack).toEqual({
      __opfsPack: true,
      dir: 'ext-wasm32',
      fileName: `lean-init-00.pack.${(await expectedSha256()).slice(0, 16)}.bin`,
      bytes: 4,
    });
    expect(result.raw).toBeUndefined();
    expect(opfs.write).toHaveBeenCalledOnce();
  });

  it('解码器返回底层缓冲的 subarray 时按视图切片校验哈希', async () => {
    const backing = new Uint8Array([0xff, 0xff, ...raw]);
    const view = backing.subarray(2);
    const opfs = store();

    const result = await decodeCompressedAsset({ ...(await input()), store: opfs }, decoder(view));

    expect(result.pack).toBeDefined();
    expect(opfs.write).toHaveBeenCalledOnce();
  });

  it('无 OPFS 时返回解压视图；落盘失败时同时返回视图与原因', async () => {
    const decoded = decoder();
    const noOpfs = await decodeCompressedAsset({ ...(await input()), store: null }, decoded);
    expect(noOpfs.pack).toBeUndefined();
    expect(noOpfs.raw).toBe(raw);

    const failing = store({
      write: vi.fn(async () => {
        throw new Error('QuotaExceededError');
      }),
    });
    const failed = await decodeCompressedAsset({ ...(await input()), store: failing }, decoder());
    expect(failed.raw).toBe(raw);
    expect(failed.writeError).toBe('QuotaExceededError');
  });

  it('落盘抛出非 Error 值时把原始值转成字符串原因', async () => {
    const failing = store({
      write: vi.fn(async () => {
        throw 'quota exceeded';
      }),
    });
    const result = await decodeCompressedAsset({ ...(await input()), store: failing }, decoder());
    expect(result.raw).toBe(raw);
    expect(result.writeError).toBe('quota exceeded');
  });

  it('长度或 SHA-256 不一致时直接抛错，不写 OPFS', async () => {
    const opfs = store();
    await expect(
      decodeCompressedAsset(
        { ...(await input()), store: opfs },
        decoder(new Uint8Array([1, 2, 3])),
      ),
    ).rejects.toThrow('解压后 3 字节，期望 4');

    await expect(
      decodeCompressedAsset(
        { ...(await input()), expectedSha256: 'f'.repeat(64), store: opfs },
        decoder(),
      ),
    ).rejects.toThrow('SHA-256 不一致');
    expect(opfs.write).not.toHaveBeenCalled();
  });
});
