/**
 * Service Worker 的资产组装与源回退。
 *
 * 从 sw.ts 抽出来，目的是让「R2 直连主源 → 同源 /cdn/ 回退」（本地/预览仅走 /cdn/）
 * 与响应合成逻辑可以被 Vitest 直接覆盖；sw.ts 只保留 fetch 事件接线。
 */
import type { AssetSource } from '../runtime/asset-sources.mjs';
import { isSourceCircuitTrippedError } from './sw-source-circuit';

export type RangeDownloader = (
  url: string,
  total: number,
  signal: AbortSignal,
  onProgress: (loaded: number, total: number, sourceLabel?: string) => void,
) => Promise<ArrayBuffer[]>;

export type SourceCircuitController = {
  readonly getKey: (source: AssetSource) => string | null;
  readonly isOpen: (key: string) => boolean;
  readonly recordSuccess: (key: string) => void;
  readonly recordFailure: (key: string, error: unknown) => boolean;
  readonly registerInflight: (key: string, controller: AbortController) => () => void;
};

export type AssembleOptions = {
  request: Request;
  name: string;
  bytes: number;
  sources: AssetSource[];
  origin: string;
  download: RangeDownloader;
  sourceCircuit?: SourceCircuitController;
  onProgress?: (loaded: number, total: number, source: AssetSource) => void;
  onFallback: (name: string, message: string) => void;
  fallbackFetch: (request: Request) => Promise<Response>;
};

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const finalizeResponse = (body: BodyInit, size: number): Promise<Response> =>
  Promise.resolve(
    new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(size),
        'Accept-Ranges': 'bytes',
        'Cross-Origin-Resource-Policy': 'same-origin',
      },
    }),
  );

/** 合成响应由 FetchEvent.respondWith 返回给受控页面，天然同源，无需改写 Response 只读槽位。 */
export const assembleResponse = (
  _request: Request,
  body: Blob,
  _fallbackFetch?: (request: Request) => Promise<Response>,
): Promise<Response> => {
  void _fallbackFetch;
  return finalizeResponse(body, body.size);
};

const releaseReader = async (
  reader: ReadableStreamDefaultReader<Uint8Array> | undefined,
  reason: unknown,
): Promise<void> => {
  if (!reader) return;
  try {
    await reader.cancel(reason);
  } catch {
    // 忽略上游流已关闭或已取消时的重复错误
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // 忽略已释放锁的错误
    }
  }
};

/**
 * 分片直接以按需拉取的 `ReadableStream` 交还页面，而不是先拼成一个大 `Blob`
 * 或在 start() 中同步入队全部缓冲区：每拉取一片后即释放数组槽位引用。
 */
export const assemblePartsResponse = (
  _request: Request,
  parts: readonly ArrayBuffer[],
  size: number,
  _fallbackFetch?: (request: Request) => Promise<Response>,
  upstreamReader?: ReadableStreamDefaultReader<Uint8Array>,
): Promise<Response> => {
  void _fallbackFetch;
  const queue: Array<ArrayBuffer | undefined> = [...parts];
  let index = 0;
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (cancelled || index >= queue.length) {
        if (!cancelled) controller.close();
        return;
      }
      const part = queue[index]!;
      queue[index] = undefined;
      index += 1;
      controller.enqueue(new Uint8Array(part));
    },
    async cancel(reason) {
      cancelled = true;
      queue.length = 0;
      index = 0;
      await releaseReader(upstreamReader, reason);
    },
  });
  return finalizeResponse(stream, size);
};

const validateFallbackResponse = (response: Response, expectedBytes: number): Response => {
  if (!response.ok) return response;
  const contentType = response.headers?.get('content-type')?.toLowerCase() ?? '';
  const contentEncoding = response.headers?.get('content-encoding')?.trim().toLowerCase() ?? '';
  const isEncoded = contentEncoding !== '' && contentEncoding !== 'identity';
  const rawContentLength = response.headers?.get('content-length')?.trim() ?? '';
  const parsedLength = rawContentLength !== '' ? Number(rawContentLength) : null;
  const isHtmlFallback = contentType.includes('text/html');
  const isLengthMismatch =
    !isEncoded &&
    parsedLength !== null &&
    Number.isFinite(parsedLength) &&
    parsedLength !== expectedBytes;
  if (isHtmlFallback || isLengthMismatch) {
    if (response.body) void response.body.cancel().catch(() => {});
    return new Response('Invalid fallback asset response', {
      status: 502,
      headers: {
        'Cache-Control': 'no-store',
        'Cross-Origin-Resource-Policy': 'same-origin',
      },
    });
  }
  return response;
};

export const loadRangedAsset = async (options: AssembleOptions): Promise<Response> => {
  let lastError: unknown;
  const sources = options.sources;

  for (let index = 0; index < sources.length; index += 1) {
    const source = sources[index]!;
    const circuitKey = options.sourceCircuit?.getKey(source) ?? null;
    const hasMoreSources = index < sources.length - 1;
    if (circuitKey && hasMoreSources && options.sourceCircuit?.isOpen(circuitKey)) {
      options.onFallback(options.name, `${source.label} skipped: circuit open`);
      continue;
    }

    let attemptController: AbortController | null = null;
    let onRequestAbort: (() => void) | null = null;
    let unregisterInflight: (() => void) | null = null;
    if (circuitKey && options.sourceCircuit) {
      attemptController = new AbortController();
      const parentSignal = options.request.signal;
      onRequestAbort = () => attemptController?.abort(parentSignal.reason);
      if (parentSignal.aborted) {
        onRequestAbort();
      } else {
        parentSignal.addEventListener('abort', onRequestAbort, { once: true });
      }
      unregisterInflight = options.sourceCircuit.registerInflight(circuitKey, attemptController);
    }

    try {
      // 相对路径源（如同源 /cdn/ 回退源或本地 dev 源）显式补上 origin，避免 SW 解析差异；绝对地址（如 R2 直连主源）保持原样。
      const remoteUrl = source.url.startsWith('/')
        ? new URL(source.url, options.origin).href
        : source.url;
      const parts = await options.download(
        remoteUrl,
        options.bytes,
        attemptController ? attemptController.signal : options.request.signal,
        (loaded, total, sourceLabel) =>
          options.onProgress?.(
            loaded,
            total,
            sourceLabel ? { ...source, label: sourceLabel } : source,
          ),
      );
      const assembled = parts.reduce((sum, part) => sum + part.byteLength, 0);
      if (assembled !== options.bytes) {
        throw new Error(`assembled ${assembled} bytes, expected ${options.bytes}`);
      }
      if (circuitKey) {
        options.sourceCircuit?.recordSuccess(circuitKey);
      }
      return await assemblePartsResponse(
        options.request,
        parts,
        options.bytes,
        options.fallbackFetch,
      );
    } catch (error) {
      if (options.request.signal.aborted) throw error;
      const trippedReason =
        attemptController?.signal.aborted &&
        isSourceCircuitTrippedError(attemptController.signal.reason)
          ? attemptController.signal.reason
          : null;
      const effectiveError = trippedReason ?? error;
      if (circuitKey && !trippedReason) {
        options.sourceCircuit?.recordFailure(circuitKey, effectiveError);
      }
      lastError = effectiveError;
      options.onFallback(
        options.name,
        `${source.label} unavailable: ${errorMessage(effectiveError)}`,
      );
    } finally {
      unregisterInflight?.();
      if (onRequestAbort) {
        options.request.signal.removeEventListener('abort', onRequestAbort);
      }
    }
  }

  options.onFallback(
    options.name,
    `all remote sources failed, falling back to origin: ${errorMessage(lastError)}`,
  );
  const fallback = await options.fallbackFetch(options.request);
  return validateFallbackResponse(fallback, options.bytes);
};
