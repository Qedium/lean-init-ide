/**
 * 短生命周期预取 Worker：仅承载 wasm64 大资产包的「下载 → 解压 → 校验 → 写 OPFS」。
 * 主线程收到 `done`/`error` 后立即 `terminate()`，解压产生的数十 MiB JS 堆随 Worker 一起释放。
 *
 * 该 Worker 不接触 CacheStorage，也不把字节回传主线程，避免与 OPFS 双重占盘。
 */
import {
  runWasm64Prefetch,
  type PrefetchOutcome,
  type PrefetchPack,
  type PrefetchZstd,
} from './wasm64-prefetch-core';
import type { OpfsStorageLike } from './opfs-pack-store';

export type PrefetchWorkerRequest = {
  readonly type: 'prefetch';
  readonly namespace: string;
  readonly packs: readonly PrefetchPack[];
};

export type PrefetchWorkerDeps = {
  readonly storage?: OpfsStorageLike;
  readonly fetchImpl?: typeof fetch;
  readonly createZstd?: () => Promise<PrefetchZstd>;
  readonly timeoutMs?: number;
  readonly concurrency?: number;
};

const loadZstd = async (): Promise<PrefetchZstd> => {
  const origin = (self as unknown as { location?: { origin?: string } }).location?.origin;
  if (!origin) throw new Error('wasm64 prefetch worker requires a browser origin.');
  const url = new URL('/vendor/zstddec.mjs', origin).href;
  const { ZSTDDecoder } = (await import(/* @vite-ignore */ url)) as {
    ZSTDDecoder: new () => PrefetchZstd & { init(): Promise<void> };
  };
  const decoder = new ZSTDDecoder();
  await decoder.init();
  return decoder;
};

export const runPrefetchRequest = (
  request: PrefetchWorkerRequest,
  deps: PrefetchWorkerDeps = {},
): Promise<PrefetchOutcome> =>
  runWasm64Prefetch(request.packs, {
    namespace: request.namespace,
    createZstd: deps.createZstd ?? loadZstd,
    ...(deps.storage ? { storage: deps.storage } : {}),
    ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
    ...(deps.timeoutMs !== undefined ? { timeoutMs: deps.timeoutMs } : {}),
    ...(deps.concurrency !== undefined ? { concurrency: deps.concurrency } : {}),
  });

type Scope = {
  postMessage: (message: unknown) => void;
  onmessage: ((event: MessageEvent<PrefetchWorkerRequest>) => void) | null;
};

const scope = (typeof self === 'undefined' ? undefined : (self as unknown as Scope)) ?? undefined;

if (scope && typeof scope.postMessage === 'function') {
  scope.onmessage = (event) => {
    const request = event.data;
    if (!request || request.type !== 'prefetch') return;
    void runPrefetchRequest(request)
      .then((outcome) => scope.postMessage({ type: 'done', ...outcome }))
      .catch((error: unknown) =>
        scope.postMessage({
          type: 'error',
          message: error instanceof Error ? error.message : String(error),
        }),
      );
  };
}
