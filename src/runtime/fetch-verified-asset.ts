/**
 * 统一的浏览器主线程资产下载与校验模块（wasm32 / wasm64 共用）：
 * - CacheStorage 读写与损坏自动清理；
 * - 长度校验、SHA-256 校验、同源 SPA `text/html` 回退拦截、读流卡死看门狗与超时中止；
 * - 单源瞬时网络故障（如 `TypeError: Failed to fetch`、断流、读流卡死）及 408/429/5xx 有限次指数退避重试。
 */
import {
  CN_MIRROR_TIMEOUT_MS,
  getLocalTimeZone,
  invalidateCnMirrorUrl,
  isCnMirrorFallbackEscalated,
  markCnMirrorFallbackEscalated,
  notifyCnMirrorInvalidation,
  resolveCnMirrorPolicy,
  resolveCnMirrorUrl,
  type CnMirrorArch,
} from '../sw/cn-mirror';
import { sha256Hex } from './asset-loader-core';
import type { SourceMode } from './asset-sources';

export const DEFAULT_ASSET_TIMEOUT_MS = 60 * 60_000;
const DEFAULT_STALL_TIMEOUT_MS = 25_000;
// SW 分片路径需收齐全部区间后再返回响应头，且 SW 内部已有 8s/25s 分片看门狗与源熔断；
// 主线程响应头阶段放宽看门狗，避免 25s 误杀正在下载的 SW 并生出重叠僵尸请求。
const SW_HEADER_STALL_TIMEOUT_MS = 120_000;
const DEFAULT_RETRIES = 2;
const DEFAULT_BASE_DELAY_MS = 250;
const MAX_BACKOFF_MS = 5_000;
const CN_MIRROR_MIN_BYTES = 1024 * 1024;
const PROGRESS_THROTTLE_MS = 120;

export type AssetDownloadSource = 'mirror' | 'cdn' | 'sw' | 'remote';

export type AssetDownloadProgress = {
  readonly loaded: number;
  readonly total: number;
  readonly source: AssetDownloadSource;
};

export type VerifiableAsset = {
  readonly name: string;
  readonly bytes: number;
  readonly sha256: string;
};

export type FetchVerifiedAssetOptions = {
  readonly asset: VerifiableAsset;
  readonly candidateUrls: readonly string[];
  readonly cacheUrl: string;
  readonly cache?: Cache | null;
  readonly skipCachePut?: boolean;
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
  /** 响应头或读流阶段无新字节到达的卡死超时（毫秒，默认 25000；<=0 关闭看门狗）。 */
  readonly stallTimeoutMs?: number;
  /** 透传给国内镜像批量解析（`/cdn/_cn-mirror-batch?arch=...`）。 */
  readonly arch?: CnMirrorArch;
  /** 诊断强制源模式；`'cdn'` 时跳过国内镜像解析。 */
  readonly sourceMode?: SourceMode | null;
  /** 可选 IANA 时区覆盖（缺省读取运行环境时区，供单测确定性验证按需镜像策略）。 */
  readonly timeZone?: string | null;
  /** 每个候选 URL 遇到瞬时网络故障、读流卡死或 408/429/5xx 时的最大重试次数（默认 2，即最多 3 次尝试）。 */
  readonly retries?: number;
  /** 指数退避基数（毫秒，默认 250）。 */
  readonly baseDelayMs?: number;
  /** 可注入延迟函数，便于单测零延迟验证重试与退避序列。 */
  readonly sleep?: (ms: number) => Promise<void>;
  /** 失败汇总前缀（如 `wasm32` / `wasm64`）。 */
  readonly label?: string;
  /** 下载进度回调（覆盖直连/国内镜像绕过 SW 的字节流）。 */
  readonly onProgress?: (progress: AssetDownloadProgress) => void;
};

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export const RUNTIME_VERSION_MISMATCH_MESSAGE =
  'Runtime asset version mismatch; reload to upgrade.';

export class RuntimeVersionMismatchError extends Error {
  readonly status = 409;

  constructor(detail: string) {
    super(detail);
    this.name = 'RuntimeVersionMismatchError';
  }
}

export class AssetLengthExceededError extends Error {
  constructor(receivedBytes: number, maxBytes: number) {
    super(`length ${receivedBytes} exceeds expected ${maxBytes}`);
    this.name = 'AssetLengthExceededError';
  }
}

const isRetryableStatus = (status: number): boolean =>
  status === 408 || status === 429 || status >= 500;

const verifyDelivered = async (asset: VerifiableAsset, bytes: Uint8Array): Promise<boolean> =>
  bytes.byteLength === asset.bytes && (await sha256Hex(bytes as BufferSource)) === asset.sha256;

const readResponseWithWatchdog = async (
  response: Response,
  signal: AbortSignal,
  touch: () => void,
  maxBytes: number,
  onBytes?: (loaded: number) => void,
): Promise<Uint8Array> => {
  const reader = response.body?.getReader();
  if (!reader) {
    let onAbort: (() => void) | undefined;
    const abortPromise = new Promise<never>((_resolve, reject) => {
      onAbort = () => {
        try {
          void response.body?.cancel()?.catch(() => {});
        } catch {
          // ignore cancel errors on abort
        }
        reject(
          signal.reason instanceof Error
            ? signal.reason
            : new Error(typeof signal.reason === 'string' ? signal.reason : 'Download aborted'),
        );
      };
      if (signal.aborted) {
        onAbort();
      } else {
        signal.addEventListener('abort', onAbort, { once: true });
      }
    });
    abortPromise.catch(() => {});

    try {
      const bodyPromise = response.arrayBuffer();
      bodyPromise.catch(() => {});
      const buffer = await Promise.race([bodyPromise, abortPromise]);
      if (signal.aborted) {
        throw signal.reason ?? new Error('Download aborted');
      }
      touch();
      if (buffer.byteLength > maxBytes) {
        throw new AssetLengthExceededError(buffer.byteLength, maxBytes);
      }
      onBytes?.(buffer.byteLength);
      return new Uint8Array(buffer);
    } finally {
      if (onAbort) signal.removeEventListener('abort', onAbort);
    }
  }

  let onAbort: (() => void) | undefined;
  const abortPromise = new Promise<never>((_resolve, reject) => {
    onAbort = () => {
      void reader.cancel().catch(() => {});
      reject(
        signal.reason instanceof Error
          ? signal.reason
          : new Error(typeof signal.reason === 'string' ? signal.reason : 'Download aborted'),
      );
    };
    if (signal.aborted) {
      onAbort();
    } else {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
  abortPromise.catch(() => {});

  const chunks: Uint8Array[] = [];
  let received = 0;
  let lastProgressAt = 0;
  let lastEmitted = 0;
  try {
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), abortPromise]);
      if (signal.aborted) {
        throw signal.reason ?? new Error('Download aborted');
      }
      if (done) break;
      if (value && value.byteLength > 0) {
        const nextReceived = received + value.byteLength;
        if (nextReceived > maxBytes) {
          throw new AssetLengthExceededError(nextReceived, maxBytes);
        }
        touch();
        chunks.push(value);
        received = nextReceived;
        if (onBytes) {
          const now = performance.now();
          if (lastProgressAt === 0 || now - lastProgressAt >= PROGRESS_THROTTLE_MS) {
            lastProgressAt = now;
            lastEmitted = received;
            onBytes(received);
          }
        }
      }
    }
    if (onBytes && received > 0 && received !== lastEmitted) {
      onBytes(received);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    if (onAbort) signal.removeEventListener('abort', onAbort);
  }

  if (chunks.length === 1) return chunks[0]!;
  const combined = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
};

export const fetchVerifiedAsset = async (
  options: FetchVerifiedAssetOptions,
): Promise<Uint8Array> => {
  const {
    asset,
    candidateUrls,
    cacheUrl,
    cache = null,
    skipCachePut = false,
    fetchImpl = fetch,
    timeoutMs = DEFAULT_ASSET_TIMEOUT_MS,
    stallTimeoutMs = DEFAULT_STALL_TIMEOUT_MS,
    arch,
    sourceMode,
    timeZone,
    retries = DEFAULT_RETRIES,
    baseDelayMs = DEFAULT_BASE_DELAY_MS,
    sleep = defaultSleep,
    label,
    onProgress,
  } = options;

  if (cache) {
    try {
      const hit = await cache.match(cacheUrl);
      if (hit) {
        const cached = new Uint8Array(await hit.arrayBuffer());
        if (await verifyDelivered(asset, cached)) return cached;
        await cache.delete(cacheUrl);
      }
    } catch {
      // CacheStorage 异常不阻断网络下载。
    }
  }

  const errors: string[] = [];
  const maxRetries = Math.max(0, retries);
  const cdnFallbackUrl = candidateUrls.find((url) => url.startsWith('/cdn/'));
  const orderedCandidates =
    sourceMode === 'cdn'
      ? [...candidateUrls].sort((left, right) => {
          const leftSameOrigin = left.startsWith('/') && !left.startsWith('//') ? 0 : 1;
          const rightSameOrigin = right.startsWith('/') && !right.startsWith('//') ? 0 : 1;
          return leftSameOrigin - rightSameOrigin;
        })
      : [...candidateUrls];
  const mirrorPolicy = resolveCnMirrorPolicy(
    sourceMode,
    timeZone !== undefined ? timeZone : getLocalTimeZone(),
    isCnMirrorFallbackEscalated(),
  );
  const canUseMirror = Boolean(cdnFallbackUrl && asset.bytes >= CN_MIRROR_MIN_BYTES);
  let mirrorAttempted = false;

  const tryAttemptEntry = async (
    url: string,
    sourceCdnUrl?: string,
  ): Promise<Uint8Array | null> => {
    const sameOrigin = url.startsWith('/') && !url.startsWith('//');
    const isSwRangedUrl = url.startsWith('/wasm-lean4/') || url.startsWith('/wasm-lean4-64/');
    const source: AssetDownloadSource = sourceCdnUrl
      ? 'mirror'
      : isSwRangedUrl
        ? 'sw'
        : url.startsWith('/cdn/')
          ? 'cdn'
          : 'remote';
    const headerStallTimeoutMs =
      stallTimeoutMs <= 0
        ? 0
        : isSwRangedUrl
          ? Math.max(stallTimeoutMs, SW_HEADER_STALL_TIMEOUT_MS)
          : stallTimeoutMs;
    const maxAttempts = sameOrigin ? maxRetries : Math.min(1, maxRetries);
    for (let attempt = 0; attempt <= maxAttempts; attempt += 1) {
      let shouldRetry: boolean;
      let stalled = false;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let stallTimer: ReturnType<typeof setTimeout> | undefined;
      const armStall = (ms = stallTimeoutMs) => {
        if (stallTimer !== undefined) clearTimeout(stallTimer);
        if (ms <= 0 || controller.signal.aborted) return;
        stallTimer = setTimeout(() => {
          stalled = true;
          controller.abort(new Error(`stalled for ${ms}ms`));
        }, ms);
      };
      armStall(headerStallTimeoutMs);
      try {
        const response = await fetchImpl(url, {
          redirect: sameOrigin ? 'error' : 'follow',
          ...(sameOrigin ? {} : { mode: 'cors' as const, credentials: 'omit' as const }),
          signal: controller.signal,
        });
        armStall(stallTimeoutMs);
        if (!response.ok) {
          try {
            await response.body?.cancel();
          } catch {
            // 忽略取消异常
          }
          if (sameOrigin && response.status === 409) {
            throw new RuntimeVersionMismatchError(
              `${url}: HTTP 409 (${RUNTIME_VERSION_MISMATCH_MESSAGE})`,
            );
          }
          errors.push(`${url}: HTTP ${response.status}`);
          shouldRetry = isRetryableStatus(response.status) && attempt < maxAttempts;
          if (!shouldRetry) break;
        } else if (
          sameOrigin &&
          (response.headers.get('content-type') ?? '').toLowerCase().includes('text/html')
        ) {
          try {
            await response.body?.cancel();
          } catch {
            // 忽略取消异常
          }
          errors.push(`${url}: SPA HTML fallback`);
          break;
        } else {
          const delivered = await readResponseWithWatchdog(
            response,
            controller.signal,
            () => armStall(stallTimeoutMs),
            asset.bytes,
            onProgress ? (loaded) => onProgress({ loaded, total: asset.bytes, source }) : undefined,
          );
          if (delivered.byteLength !== asset.bytes) {
            errors.push(`${url}: length ${delivered.byteLength} != ${asset.bytes}`);
            break;
          }
          if ((await sha256Hex(delivered as BufferSource)) !== asset.sha256) {
            errors.push(`${url}: SHA-256 mismatch`);
            if (sourceCdnUrl) notifyCnMirrorInvalidation();
            break;
          }
          if (cache && !skipCachePut) {
            try {
              await cache.put(
                cacheUrl,
                new Response(delivered as unknown as BodyInit, {
                  headers: { 'Content-Type': 'application/octet-stream' },
                }),
              );
            } catch {
              // 配额满或隐私模式写缓存失败时仍正常启动。
            }
          }
          return delivered;
        }
      } catch (error) {
        if (error instanceof RuntimeVersionMismatchError) {
          throw error;
        }
        if (error instanceof AssetLengthExceededError) {
          errors.push(`${url}: ${error.message}`);
          break;
        }
        if (stalled) {
          const reason: unknown = controller.signal.reason;
          const detail =
            reason instanceof Error ? reason.message : `stalled for ${stallTimeoutMs}ms`;
          errors.push(`${url}: ${detail}`);
          shouldRetry = attempt < maxAttempts;
          if (!shouldRetry) break;
        } else if (controller.signal.aborted) {
          errors.push(`${url}: timeout after ${timeoutMs}ms`);
          break;
        } else {
          errors.push(`${url}: ${error instanceof Error ? error.message : String(error)}`);
          shouldRetry = attempt < maxAttempts;
          if (!shouldRetry) break;
        }
      } finally {
        clearTimeout(timer);
        if (stallTimer !== undefined) clearTimeout(stallTimer);
      }

      if (shouldRetry) {
        await sleep(Math.min(MAX_BACKOFF_MS, baseDelayMs * 2 ** attempt));
      }
    }
    if (sourceCdnUrl) invalidateCnMirrorUrl(sourceCdnUrl);
    return null;
  };

  const tryCnMirror = async (): Promise<Uint8Array | null> => {
    if (!canUseMirror || !cdnFallbackUrl || mirrorAttempted) return null;
    mirrorAttempted = true;
    const mirrorUrl = await resolveCnMirrorUrl(cdnFallbackUrl, {
      fetchImpl,
      timeoutMs: CN_MIRROR_TIMEOUT_MS,
      ...(arch ? { arch } : {}),
      ...(sourceMode !== undefined ? { sourceMode } : {}),
    });
    if (!mirrorUrl) return null;
    const bytes = await tryAttemptEntry(mirrorUrl, cdnFallbackUrl);
    if (bytes) markCnMirrorFallbackEscalated();
    return bytes;
  };

  if (mirrorPolicy === 'eager') {
    const mirrorBytes = await tryCnMirror();
    if (mirrorBytes) return mirrorBytes;
  }

  for (const url of orderedCandidates) {
    const bytes = await tryAttemptEntry(url);
    if (bytes) return bytes;
    if (mirrorPolicy === 'on-failure' && !mirrorAttempted) {
      const mirrorBytes = await tryCnMirror();
      if (mirrorBytes) return mirrorBytes;
    }
  }

  const prefix = label ? `${label} asset ` : 'Asset ';
  throw new Error(`${prefix}${asset.name} failed from all sources: ${errors.join(' | ')}`);
};
