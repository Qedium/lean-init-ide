/**
 * 统一的浏览器主线程资产下载与校验模块（wasm32 / wasm64 共用）：
 * - CacheStorage 读写与损坏自动清理；
 * - 长度校验、SHA-256 校验、同源 SPA `text/html` 回退拦截与超时中止；
 * - 单源瞬时网络故障（如 `TypeError: Failed to fetch`、断流）及 408/429/5xx 有限次指数退避重试。
 */
import { invalidateCnMirrorUrl, resolveCnMirrorUrl } from '../sw/cn-mirror';
import { sha256Hex } from './asset-loader-core';

export const DEFAULT_ASSET_TIMEOUT_MS = 60 * 60_000;
const DEFAULT_RETRIES = 2;
const DEFAULT_BASE_DELAY_MS = 250;
const MAX_BACKOFF_MS = 5_000;
const CN_MIRROR_MIN_BYTES = 1024 * 1024;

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
  /** 每个候选 URL 遇到瞬时网络故障或 408/429/5xx 时的最大重试次数（默认 2，即最多 3 次尝试）。 */
  readonly retries?: number;
  /** 指数退避基数（毫秒，默认 250）。 */
  readonly baseDelayMs?: number;
  /** 可注入延迟函数，便于单测零延迟验证重试与退避序列。 */
  readonly sleep?: (ms: number) => Promise<void>;
  /** 失败汇总前缀（如 `wasm32` / `wasm64`）。 */
  readonly label?: string;
};

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const isRetryableStatus = (status: number): boolean =>
  status === 408 || status === 429 || status >= 500;

const verifyDelivered = async (asset: VerifiableAsset, bytes: Uint8Array): Promise<boolean> =>
  bytes.byteLength === asset.bytes && (await sha256Hex(bytes as BufferSource)) === asset.sha256;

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
    retries = DEFAULT_RETRIES,
    baseDelayMs = DEFAULT_BASE_DELAY_MS,
    sleep = defaultSleep,
    label,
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

  const expandedEntries: Array<{ url: string; sourceCdnUrl?: string }> = [];
  for (const url of candidateUrls) {
    if (url.startsWith('/cdn/') && asset.bytes >= CN_MIRROR_MIN_BYTES) {
      const mirrorUrl = await resolveCnMirrorUrl(url, { fetchImpl });
      if (mirrorUrl) expandedEntries.push({ url: mirrorUrl, sourceCdnUrl: url });
    }
    expandedEntries.push({ url });
  }

  for (const { url, sourceCdnUrl } of expandedEntries) {
    const sameOrigin = url.startsWith('/');
    const maxAttempts = sameOrigin ? maxRetries : Math.min(1, maxRetries);
    for (let attempt = 0; attempt <= maxAttempts; attempt += 1) {
      let shouldRetry: boolean;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(url, {
          redirect: sameOrigin ? 'error' : 'follow',
          ...(sameOrigin ? {} : { mode: 'cors' as const, credentials: 'omit' as const }),
          signal: controller.signal,
        });
        if (!response.ok) {
          errors.push(`${url}: HTTP ${response.status}`);
          shouldRetry = isRetryableStatus(response.status) && attempt < maxRetries;
          if (!shouldRetry) break;
        } else if (
          sameOrigin &&
          (response.headers.get('content-type') ?? '').includes('text/html')
        ) {
          errors.push(`${url}: SPA HTML fallback`);
          break;
        } else {
          const delivered = new Uint8Array(await response.arrayBuffer());
          if (delivered.byteLength !== asset.bytes) {
            errors.push(`${url}: length ${delivered.byteLength} != ${asset.bytes}`);
            break;
          }
          if ((await sha256Hex(delivered as BufferSource)) !== asset.sha256) {
            errors.push(`${url}: SHA-256 mismatch`);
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
        if (controller.signal.aborted) {
          errors.push(`${url}: timeout after ${timeoutMs}ms`);
          break;
        }
        errors.push(`${url}: ${error instanceof Error ? error.message : String(error)}`);
        shouldRetry = attempt < maxRetries;
        if (!shouldRetry) break;
      } finally {
        clearTimeout(timer);
      }

      if (shouldRetry) {
        await sleep(Math.min(MAX_BACKOFF_MS, baseDelayMs * 2 ** attempt));
      }
    }
    if (sourceCdnUrl) invalidateCnMirrorUrl(sourceCdnUrl);
  }

  const prefix = label ? `${label} 资产 ` : '资产 ';
  throw new Error(`${prefix}${asset.name} 所有源均失败: ${errors.join(' | ')}`);
};
