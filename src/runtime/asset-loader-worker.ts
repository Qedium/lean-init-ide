/**
 * Asset Loader Worker：接收已下载的 zstd 压缩分片，在 Worker 内完成解压、SHA-256
 * 校验与 OPFS 落盘，避免主线程被数百 MB 的同步解压阻塞。
 *
 * 协议：主线程 postMessage `{ id, type: 'decode', compressed, ... }`（转移 ArrayBuffer），
 * Worker 回复 `{ id, ok: true, pack?, raw?, writeError? }`；raw 仅在未落盘时转移回主线程。
 */
import {
  copyDecodedBytes,
  createZstdDecoder,
  decodeCompressedAsset,
  type ZstdDecoder,
} from './asset-loader-core';
import {
  openOpfsPackStore,
  type OpfsPackRef,
  type OpfsPackStore,
  type OpfsStorageLike,
} from './opfs-pack-store';

type DecodeJob = {
  readonly id: number;
  readonly type: 'decode';
  readonly compressed: ArrayBuffer;
  readonly expectedBytes: number;
  readonly expectedSha256: string;
  readonly logicalName: string;
  readonly opfsNamespace: string | null;
};

type DecodeReply = {
  readonly id: number;
  readonly ok: boolean;
  readonly pack?: OpfsPackRef;
  readonly raw?: ArrayBuffer;
  readonly writeError?: string;
  readonly error?: string;
};

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<DecodeJob>) => void | Promise<void>) | null;
  postMessage: (message: DecodeReply, transfer?: Transferable[]) => void;
};

let decoderPromise: Promise<ZstdDecoder> | null = null;

const getDecoder = (): Promise<ZstdDecoder> => {
  if (!decoderPromise) {
    const pending = createZstdDecoder().catch((error: unknown) => {
      if (decoderPromise === pending) decoderPromise = null;
      throw error;
    });
    decoderPromise = pending;
  }
  return decoderPromise;
};

const stores = new Map<string, Promise<OpfsPackStore | null>>();

const getStore = (namespace: string): Promise<OpfsPackStore | null> => {
  const cached = stores.get(namespace);
  if (cached) return cached;
  const pending = openOpfsPackStore(
    namespace,
    (navigator as unknown as { storage?: OpfsStorageLike }).storage,
  ).catch((error: unknown) => {
    if (stores.get(namespace) === pending) stores.delete(namespace);
    throw error;
  });
  stores.set(namespace, pending);
  return pending;
};

scope.onmessage = async (event) => {
  const job = event.data;
  if (!job || job.type !== 'decode') return;
  try {
    const decoder = await getDecoder();
    const store = job.opfsNamespace ? await getStore(job.opfsNamespace) : null;
    const result = await decodeCompressedAsset(
      {
        compressed: new Uint8Array(job.compressed),
        expectedBytes: job.expectedBytes,
        expectedSha256: job.expectedSha256,
        logicalName: job.logicalName,
        store,
      },
      decoder,
    );

    if (result.pack) {
      scope.postMessage({ id: job.id, ok: true, pack: result.pack });
      return;
    }
    if (!result.raw) {
      scope.postMessage({
        id: job.id,
        ok: true,
        ...(result.writeError !== undefined ? { writeError: result.writeError } : {}),
      });
      return;
    }
    // zstddec 的返回值可能是内部 Wasm 堆视图；转移前必须复制成独立 ArrayBuffer。
    const owned = copyDecodedBytes(result.raw);
    scope.postMessage(
      {
        id: job.id,
        ok: true,
        raw: owned.buffer as ArrayBuffer,
        ...(result.writeError !== undefined ? { writeError: result.writeError } : {}),
      },
      [owned.buffer],
    );
  } catch (error) {
    scope.postMessage({
      id: job.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
