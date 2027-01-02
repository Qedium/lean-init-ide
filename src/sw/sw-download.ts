/**
 * Service Worker 的分片下载器。
 *
 * 目标是「大分片保持吞吐，单分片变慢时不拖垮整个资产」：
 * - 每个分片共享一份时间预算（timeoutMs），预算内自动重试；
 * - 预算耗尽仍失败时，把分片二分后重新下载，最多拆 maxSplitDepth 层；
 * - 已下载完成的分片始终保留，不会因为一个慢片重下整个文件。
 * - 遇到 429/503（限流）时按 Retry-After 或指数退避 + 抖动等待，且禁止二分拆分：
 *   限流窗口内拆分会把一次失败放大成数十次请求，直接把压力交给上层换源。
 * - 所有资产的 Range 请求共享同一个全局并发池，多个资产同时预取时不会叠加尖峰。
 *
 * 抽成纯模块便于单测（注入 fetch），SW 只负责重试上游源与组装响应。
 */
import { buildRanges, type ByteRange } from './sw-ranges';

export type DownloadProgress = {
  loaded: number;
  total: number;
};

/** 429/503 等 HTTP 错误：保留状态码与 Retry-After，供上层快速换源而不是继续轰炸。 */
class DownloadHttpError extends Error {
  readonly status: number;
  /** Retry-After 解析出的毫秒数；响应头缺失或非法时为 null。 */
  readonly retryAfterMs: number | null;

  constructor(status: number, retryAfterMs: number | null) {
    super(`unexpected HTTP ${status}`);
    this.name = 'DownloadHttpError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

/** 长时间无首字节或读流零进度卡死错误：提示上层尽快切换备用源，避免被慢/坏镜像拖死。 */
export class DownloadStallError extends Error {
  readonly stallTimeoutMs: number;

  constructor(label: string, stallTimeoutMs: number) {
    super(`${label} stalled for ${stallTimeoutMs}ms`);
    this.name = 'DownloadStallError';
    this.stallTimeoutMs = stallTimeoutMs;
  }
}

export const isStallError = (error: unknown): error is DownloadStallError =>
  error instanceof DownloadStallError;

/** 校验/一致性错误（如 Content-Range 不匹配或强 ETag 变更）：重试或二分无意义，应立即失败。 */
export class DownloadIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DownloadIntegrityError';
  }
}

export const isIntegrityError = (error: unknown): error is DownloadIntegrityError =>
  error instanceof DownloadIntegrityError;

/** 限流类状态码：Retry-After 优先，且重试耗尽后禁止二分拆分。 */
const RATE_LIMIT_STATUSES = new Set([429, 503]);

const isRateLimitError = (error: unknown): error is DownloadHttpError =>
  error instanceof DownloadHttpError && RATE_LIMIT_STATUSES.has(error.status);

const isNonRetryableHttpError = (error: unknown): error is DownloadHttpError =>
  error instanceof DownloadHttpError &&
  error.status >= 400 &&
  error.status < 500 &&
  error.status !== 408 &&
  error.status !== 429;

const isNonRetryableError = (error: unknown): boolean =>
  isIntegrityError(error) || isNonRetryableHttpError(error);

const MAX_RETRY_AFTER_MS = 60_000;

/** 解析 Retry-After（秒数或 HTTP 日期），上限 60s，避免被异常响应头拖死。 */
export const parseRetryAfter = (value: string | null, now: number): number | null => {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.round(seconds * 1000));
  }
  const at = Date.parse(trimmed);
  if (Number.isFinite(at)) return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, at - now));
  return null;
};

const httpErrorOf = (response: Response, now: number): DownloadHttpError =>
  new DownloadHttpError(
    response.status,
    parseRetryAfter(response.headers?.get('retry-after') ?? null, now),
  );

const cancelBodyQuietly = (response: Response): void => {
  if (response.body) {
    void response.body.cancel().catch(() => {});
  }
};

const BASE_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30_000;

/** 限流时优先遵守 Retry-After，否则指数退避并对半抖动；其余错误保持短退避。 */
const retryDelay = (error: Error, attempt: number, random: () => number): number => {
  if (!isRateLimitError(error)) return 300 * (attempt + 1);
  if (error.retryAfterMs !== null) return error.retryAfterMs;
  const exponential = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** attempt);
  return Math.round(exponential * (0.5 + random() * 0.5));
};

export type ReleaseSlot = () => void;

/** 轻量信号量：限流的是在途请求数，而不是下载任务数。 */
export type DownloadLimiter = {
  acquire(signal: AbortSignal): Promise<ReleaseSlot>;
};

export const createDownloadLimiter = (limit: number): DownloadLimiter => {
  if (!Number.isSafeInteger(limit) || limit <= 0) {
    throw new Error('limiter limit must be a positive safe integer');
  }
  let active = 0;
  type Waiter = {
    signal: AbortSignal;
    settle: (release: ReleaseSlot) => void;
    fail: (error: unknown) => void;
    onAbort: () => void;
  };
  const waiters: Waiter[] = [];

  const createOneShotRelease = (): ReleaseSlot => {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      active = Math.max(0, active - 1);
      while (waiters.length > 0) {
        const next = waiters.shift()!;
        next.signal.removeEventListener('abort', next.onAbort);
        if (next.signal.aborted) {
          next.fail(next.signal.reason ?? new Error('Download aborted.'));
          continue;
        }
        active += 1;
        next.settle(createOneShotRelease());
        return;
      }
    };
  };

  return {
    acquire: (signal) => {
      if (signal.aborted) {
        return Promise.reject(errorOf(signal.reason ?? new Error('Download aborted.')));
      }
      if (active < limit) {
        active += 1;
        return Promise.resolve(createOneShotRelease());
      }
      return new Promise<ReleaseSlot>((settle, fail) => {
        const onAbort = () => {
          const index = waiters.findIndex((waiter) => waiter.onAbort === onAbort);
          if (index >= 0) waiters.splice(index, 1);
          fail(errorOf(signal.reason ?? new Error('Download aborted.')));
        };
        signal.addEventListener('abort', onAbort, { once: true });
        waiters.push({ signal, settle, fail, onAbort });
      });
    },
  };
};

/**
 * 跨资产共享的同源在途请求上限。单个资产仍可按 4 片并发下载，
 * 但多个 `.pack.gz.bin` 同时预取时全局最多 6 条 Range 请求，避免瞬时尖峰触发平台限流。
 */
const GLOBAL_DOWNLOAD_CONCURRENCY = 6;
const sharedDownloadLimiter = createDownloadLimiter(GLOBAL_DOWNLOAD_CONCURRENCY);

export type DownloadOptions = {
  url: string;
  /** 跨源匿名 CORS 模式（mode: 'cors', credentials: 'omit'），兼容 COEP: require-corp。 */
  anonymousCors?: boolean;
  total: number;
  chunkBytes: number;
  parallel: number;
  /** 单个分片的总时间预算（含重试）。 */
  timeoutMs: number;
  /** 等待响应头/首字节的超时（毫秒）；未设置时复用 stallTimeoutMs。 */
  ttfbTimeoutMs?: number;
  /** 无新字节到达的卡死超时（毫秒）；触发后立刻中止并跳过二分，尽快回退备用源。 */
  stallTimeoutMs?: number;
  retries: number;
  /** 拆分下限：小于该字节数不再拆分，直接失败。 */
  minSplitBytes: number;
  maxSplitDepth: number;
  signal: AbortSignal;
  onProgress?: (progress: DownloadProgress) => void;
  fetchImpl?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** 在途请求信号量；默认使用跨资产共享的全局池。 */
  limiter?: DownloadLimiter;
  /** 退避抖动来源；测试可注入确定值。 */
  random?: () => number;
};

export type StreamDownloadOptions = {
  url: string;
  /** 跨源匿名 CORS 模式（mode: 'cors', credentials: 'omit'），兼容 COEP: require-corp。 */
  anonymousCors?: boolean;
  total: number;
  /** 整文件流式下载的时间预算（含重试）。 */
  timeoutMs: number;
  /** 等待响应头/首字节的超时（毫秒）；未设置时复用 stallTimeoutMs。 */
  ttfbTimeoutMs?: number;
  /** 无新字节到达的卡死超时（毫秒）；触发后立刻中止，尽快回退备用源。 */
  stallTimeoutMs?: number;
  retries: number;
  signal: AbortSignal;
  onProgress?: (progress: DownloadProgress) => void;
  fetchImpl?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** 在途请求信号量；默认使用跨资产共享的全局池。 */
  limiter?: DownloadLimiter;
  random?: () => number;
};

const defaultSleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(errorOf(signal.reason ?? new Error('Download aborted.')));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(errorOf(signal?.reason ?? new Error('Download aborted.')));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });

const errorOf = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error));

type StallWatchdog = {
  readonly signal: AbortSignal;
  readonly touch: () => void;
  readonly stop: () => void;
  readonly getStallError: () => DownloadStallError | null;
};

/** 监控响应头（TTFB）与读流阶段的无进展卡死：首字节前后可使用独立阈值，只要有新字节到达就顺延，超时立即中止本次请求。 */
const createStallWatchdog = (
  parentSignal: AbortSignal,
  budgetMs: number,
  stallTimeoutMs: number | undefined,
  label: string,
  ttfbTimeoutMs?: number,
): StallWatchdog => {
  const controller = new AbortController();
  let stallError: DownloadStallError | null = null;
  let stallTimer: ReturnType<typeof setTimeout> | undefined;
  const budgetTimer = setTimeout(
    () => {
      controller.abort(new Error(`${label} timed out after ${budgetMs}ms`));
    },
    Math.max(1, budgetMs),
  );

  const onParentAbort = () => {
    controller.abort(parentSignal.reason ?? new Error('Download aborted.'));
  };
  if (parentSignal.aborted) {
    onParentAbort();
  } else {
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }

  const armStall = (phaseTimeoutMs: number | undefined) => {
    if (stallTimer !== undefined) clearTimeout(stallTimer);
    if (!phaseTimeoutMs || phaseTimeoutMs <= 0 || controller.signal.aborted) return;
    stallTimer = setTimeout(() => {
      stallError = new DownloadStallError(label, phaseTimeoutMs);
      controller.abort(stallError);
    }, phaseTimeoutMs);
  };
  armStall(ttfbTimeoutMs ?? stallTimeoutMs);

  return {
    signal: controller.signal,
    touch: () => armStall(stallTimeoutMs),
    stop: () => {
      clearTimeout(budgetTimer);
      if (stallTimer !== undefined) clearTimeout(stallTimer);
      parentSignal.removeEventListener('abort', onParentAbort);
    },
    getStallError: () => stallError,
  };
};

const readExactResponseBytes = async (
  response: Response,
  expected: number,
  label: string,
  onChunk: (received: number) => void,
  onAbort: () => void,
  onActivity?: () => void,
): Promise<ArrayBuffer> => {
  const reader = response.body?.getReader();
  if (!reader) {
    let bytes: ArrayBuffer;
    try {
      bytes = await response.arrayBuffer();
    } catch (error) {
      onAbort();
      throw error;
    }
    onActivity?.();
    if (bytes.byteLength !== expected) {
      onAbort();
      throw new Error(`${label} returned ${bytes.byteLength} bytes`);
    }
    return bytes;
  }

  const bytes = new Uint8Array(expected);
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      onActivity?.();
      if (received + value.byteLength > expected) {
        throw new Error(`${label} returned more than ${expected} bytes`);
      }
      bytes.set(value, received);
      received += value.byteLength;
      onChunk(received);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    onAbort();
    throw error;
  }
  if (received !== expected) {
    onAbort();
    throw new Error(`${label} returned ${received} bytes`);
  }
  return bytes.buffer;
};

export const downloadRanges = async (options: DownloadOptions): Promise<ArrayBuffer[]> => {
  const {
    url,
    total,
    chunkBytes,
    parallel,
    timeoutMs,
    ttfbTimeoutMs,
    stallTimeoutMs,
    retries,
    minSplitBytes,
    maxSplitDepth,
    signal,
    onProgress,
    fetchImpl = fetch,
    now = Date.now,
    sleep = defaultSleep,
    limiter = sharedDownloadLimiter,
    random = Math.random,
    anonymousCors = false,
  } = options;

  if (signal.aborted) throw signal.reason ?? new Error('Download aborted.');
  if (!Number.isSafeInteger(chunkBytes) || chunkBytes <= 0) {
    throw new Error('chunkBytes must be a positive safe integer');
  }

  // 单次 downloadRanges 持有局部 AbortController：任一分片致命失败立即取消同组兄弟请求，
  // 防止旧源继续占着 sharedDownloadLimiter 槽位轰炸或回吐过期进度。
  const runController = new AbortController();
  const runSignal = runController.signal;
  const onParentAbort = () => {
    runController.abort(signal.reason ?? new Error('Download aborted.'));
  };
  signal.addEventListener('abort', onParentAbort, { once: true });

  const ranges = buildRanges(total, chunkBytes);
  const parts = new Array<ArrayBuffer>(ranges.length);
  let committed = 0;
  let maxReported = 0;
  let next = 0;
  let pinnedEtag: string | null = null;
  // 正在下载的分片按 key 记录已收到的字节：4MB 分片在慢网络下要几十秒，
  // 只在分片完成时汇报会让进度条长时间停在原地，看起来像“没了”。
  const inflight = new Map<number, number>();
  let nextKey = 0;
  let lastReportAt = 0;

  const report = (force = false) => {
    if (!onProgress || runSignal.aborted) return;
    const at = now();
    if (!force && at - lastReportAt < 120) return;
    lastReportAt = at;
    let partial = 0;
    for (const bytes of inflight.values()) partial += bytes;
    // 分片完成时先将字节并入 committed 再删除 inflight，并用单调上界兜底：
    // 即便遇到瞬时分片重试清零 inflight，进度条也不会回退。
    maxReported = Math.max(maxReported, Math.min(total, committed + partial));
    onProgress({ loaded: maxReported, total });
  };

  const fetchOnce = async (start: number, end: number, budgetMs: number): Promise<ArrayBuffer> => {
    const key = nextKey++;
    // 全局信号量只限制在途请求（含读流阶段），下载任务本身仍可排队等待。
    const release = await limiter.acquire(runSignal);
    const label = `range ${start}-${end}`;
    const watchdog = createStallWatchdog(runSignal, budgetMs, stallTimeoutMs, label, ttfbTimeoutMs);
    try {
      const response = await fetchImpl(url, {
        headers: { Range: `bytes=${start}-${end}` },
        signal: watchdog.signal,
        cache: 'no-store',
        ...(anonymousCors ? { mode: 'cors' as const, credentials: 'omit' as const } : {}),
      });
      watchdog.touch();
      if (response.status !== 206) {
        cancelBodyQuietly(response);
        throw httpErrorOf(response, now());
      }
      const contentRange = response.headers?.get('content-range')?.trim();
      const expectedRange = `bytes ${start}-${end}/${total}`;
      if (contentRange && contentRange !== expectedRange) {
        cancelBodyQuietly(response);
        throw new DownloadIntegrityError(`${label} mismatched Content-Range: ${contentRange}`);
      }
      const etag = response.headers?.get('etag')?.trim();
      if (etag && !etag.startsWith('W/')) {
        if (pinnedEtag === null) {
          pinnedEtag = etag;
        } else if (pinnedEtag !== etag) {
          cancelBodyQuietly(response);
          throw new DownloadIntegrityError(
            `${label} ETag changed mid-download (${pinnedEtag} -> ${etag})`,
          );
        }
      }
      const expected = end - start + 1;
      const buffer = await readExactResponseBytes(
        response,
        expected,
        label,
        (received) => {
          inflight.set(key, received);
          report();
        },
        () => {
          inflight.delete(key);
          report(true);
        },
        watchdog.touch,
      );
      committed += expected;
      inflight.delete(key);
      report(true);
      return buffer;
    } catch (error) {
      const stallError = watchdog.getStallError();
      if (stallError && !runSignal.aborted) throw stallError;
      throw error;
    } finally {
      watchdog.stop();
      release();
    }
  };

  const fetchRange = async (start: number, end: number, depth: number): Promise<ArrayBuffer> => {
    const deadline = now() + timeoutMs;
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= retries; attempt += 1) {
      if (runSignal.aborted) throw runSignal.reason ?? new Error('Download aborted.');
      const remaining = deadline - now();
      if (remaining <= 0) break;
      try {
        return await fetchOnce(start, end, remaining);
      } catch (error) {
        lastError = errorOf(error);
        if (runSignal.aborted || isStallError(lastError) || isNonRetryableError(lastError))
          throw lastError;
        if (attempt < retries) {
          const delay = retryDelay(lastError, attempt, random);
          // 等待时间超出预算时直接失败并交给上层换源，不把线程拖到超时。
          if (delay >= deadline - now()) break;
          await sleep(delay, runSignal);
        }
      }
    }

    // 429/503 限流或长时间无进展卡死：再二分只会放大等待，直接失败让上层切到备用源。
    if (isRateLimitError(lastError) || isStallError(lastError)) throw lastError;

    const length = end - start + 1;
    if (depth < maxSplitDepth && length > minSplitBytes) {
      const middle = start + Math.floor(length / 2);
      const [left, right] = await Promise.all([
        fetchRange(start, middle - 1, depth + 1),
        fetchRange(middle, end, depth + 1),
      ]);
      const combined = new Uint8Array(length);
      combined.set(new Uint8Array(left), 0);
      combined.set(new Uint8Array(right), left.byteLength);
      return combined.buffer;
    }

    throw lastError ?? new Error(`range ${start}-${end} failed`);
  };

  const worker = async () => {
    for (;;) {
      if (runSignal.aborted) return;
      const index = next;
      next += 1;
      if (index >= ranges.length) return;
      const [start, end] = ranges[index]! satisfies ByteRange;
      try {
        parts[index] = await fetchRange(start, end, 0);
      } catch (error) {
        if (!runController.signal.aborted) {
          runController.abort(error);
        }
        throw error;
      }
    }
  };

  try {
    await Promise.all(
      Array.from({ length: Math.min(Math.max(1, parallel), ranges.length) }, () => worker()),
    );
    return parts;
  } finally {
    signal.removeEventListener('abort', onParentAbort);
  }
};

export type RangeProbeOptions = {
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};

/**
 * 探测跨域源是否支持带 Range 的并发分片下载。
 *
 * 先发一个 `bytes=0-0` 的 1 字节 Range 请求：浏览器会先走 CORS 预检，只有
 * 预检与 206 都成功才返回 true。魔搭 LFS 当前返回 `Access-Control-Allow-Origin: *`
 * 且允许 `Range` 预检；探测失败时静默回退到单流 `downloadStream`，不影响旧行为。
 */
export const probeRangeSupport = async (
  url: string,
  options: RangeProbeOptions = {},
): Promise<boolean> => {
  const { signal, timeoutMs = 8_000, fetchImpl = fetch } = options;
  const timeout = AbortSignal.timeout(Math.max(1, timeoutMs));
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    const response = await fetchImpl(url, {
      headers: { Range: 'bytes=0-0' },
      signal: combined,
      cache: 'no-store',
    });
    const ok = response.status === 206 && Boolean(response.headers.get('content-range')?.trim());
    if (response.body) await response.body.cancel().catch(() => {});
    return ok;
  } catch {
    return false;
  }
};

/**
 * 跨域简单 GET 流式下载：不附带 Range 等非简单请求头，作为跨源 Range 探测
 * 失败时的兼容回退；单流吞吐低于并发分片，但能保证旧环境可用。
 */
export const downloadStream = async (options: StreamDownloadOptions): Promise<ArrayBuffer[]> => {
  const {
    url,
    total,
    timeoutMs,
    ttfbTimeoutMs,
    stallTimeoutMs,
    retries,
    signal,
    onProgress,
    fetchImpl = fetch,
    now = Date.now,
    sleep = defaultSleep,
    limiter = sharedDownloadLimiter,
    random = Math.random,
    anonymousCors = false,
  } = options;

  if (signal.aborted) throw signal.reason ?? new Error('Download aborted.');
  let maxReported = 0;
  let lastReportAt = 0;
  const emit = (loaded: number, force = false) => {
    if (!onProgress) return;
    const at = now();
    if (!force && at - lastReportAt < 120) return;
    const next = Math.max(maxReported, Math.min(total, loaded));
    if (next === maxReported && maxReported > 0) return;
    lastReportAt = at;
    maxReported = next;
    onProgress({ loaded: maxReported, total });
  };

  let lastError: Error | undefined;
  const deadline = now() + timeoutMs;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (signal.aborted) throw signal.reason ?? new Error('Download aborted.');
    const remaining = deadline - now();
    if (remaining <= 0) break;
    const label = `stream ${url}`;
    const release = await limiter.acquire(signal);
    const watchdog = createStallWatchdog(signal, remaining, stallTimeoutMs, label, ttfbTimeoutMs);
    try {
      const response = await fetchImpl(url, {
        signal: watchdog.signal,
        cache: 'no-store',
        ...(anonymousCors ? { mode: 'cors' as const, credentials: 'omit' as const } : {}),
      });
      watchdog.touch();
      if (!response.ok) {
        cancelBodyQuietly(response);
        throw httpErrorOf(response, now());
      }
      const buffer = await readExactResponseBytes(
        response,
        total,
        label,
        (received) => emit(received),
        () => emit(maxReported, true),
        watchdog.touch,
      );
      emit(total, true);
      return [buffer];
    } catch (error) {
      const stallError = watchdog.getStallError();
      lastError = stallError && !signal.aborted ? stallError : errorOf(error);
      if (signal.aborted) throw lastError;
      if (isStallError(lastError) || isNonRetryableError(lastError)) break;
      if (attempt < retries) {
        const delay = retryDelay(lastError, attempt, random);
        if (delay >= deadline - now()) break;
        await sleep(delay, signal);
      }
    } finally {
      watchdog.stop();
      release();
    }
  }

  throw lastError ?? new Error(`stream ${url} failed`);
};
