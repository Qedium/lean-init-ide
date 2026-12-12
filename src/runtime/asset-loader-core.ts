/**
 * 扩展包解压、校验与落盘的共享核心。
 *
 * 同一段纯逻辑同时用于：
 * - 主线程回退路径（Node / 无 Worker / 注入测试解码器时）；
 * - Asset Loader Worker（浏览器默认，把 zstd 解压与 SHA-256 从主线程移走）。
 *
 * 解码器与 OPFS store 由调用方注入，便于单测覆盖校验失败、配额不足与无 OPFS 分支。
 */
import type { OpfsPackRef, OpfsPackStore } from './opfs-pack-store';

export type ZstdDecoder = {
  init: () => Promise<void>;
  decode: (data: Uint8Array, size: number) => Uint8Array;
};

export type DecodeAssetInput = {
  readonly compressed: Uint8Array;
  readonly expectedBytes: number;
  readonly expectedSha256: string;
  readonly logicalName: string;
  readonly store?: OpfsPackStore | null;
};

export type DecodeAssetResult = {
  /** OPFS 落盘成功时返回轻量引用，调用方不再保留解压后的数百 MB 缓冲。 */
  readonly pack?: OpfsPackRef;
  /** 未落盘或落盘失败时返回解压视图；由调用方决定转 SAB 还是直接挂载。 */
  readonly raw?: Uint8Array;
  /** 落盘失败原因；调用方据此决定是否停止 wasm64 预加载。 */
  readonly writeError?: string;
};

/**
 * 每次加载独立创建 zstddec：解压时内部 Wasm 线性内存会撑到几十 MB，
 * 解压结束即可随引用消失被 GC 回收，不再作为模块级单例永久驻留。
 */
export const createZstdDecoder = async (): Promise<ZstdDecoder> => {
  const url = new URL('/vendor/zstddec.mjs', self.location.origin).href;
  const { ZSTDDecoder } = (await import(/* @vite-ignore */ url)) as {
    ZSTDDecoder: new () => ZstdDecoder;
  };
  const decoder = new ZSTDDecoder();
  await decoder.init();
  return decoder;
};

export const sha256Hex = async (bytes: BufferSource): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
};

/** 只在需要对外转移时复制 zstddec 返回的视图，避免把解码器内部 Wasm 堆传走。 */
export const copyDecodedBytes = (raw: Uint8Array): Uint8Array => new Uint8Array(raw);

export const decodeCompressedAsset = async (
  input: DecodeAssetInput,
  decoder: ZstdDecoder,
): Promise<DecodeAssetResult> => {
  const raw = decoder.decode(input.compressed, input.expectedBytes);
  if (raw.byteLength !== input.expectedBytes) {
    throw new Error(
      `${input.logicalName} 解压后 ${raw.byteLength} 字节，期望 ${input.expectedBytes}`,
    );
  }
  // 只对视图切片做 SHA-256，防止 zstddec 返回内部堆 subarray 时 hash 到整块底层 buffer。
  const hashInput =
    raw.byteOffset === 0 && raw.byteLength === raw.buffer.byteLength ? raw : new Uint8Array(raw);
  if ((await sha256Hex(hashInput as BufferSource)) !== input.expectedSha256) {
    throw new Error(`${input.logicalName} 解压后 SHA-256 不一致`);
  }

  if (!input.store) return { raw };
  try {
    return { pack: await input.store.write(input.logicalName, input.expectedSha256, raw) };
  } catch (error) {
    return { raw, writeError: error instanceof Error ? error.message : String(error) };
  }
};
