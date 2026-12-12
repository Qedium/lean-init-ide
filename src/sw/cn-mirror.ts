/**
 * 中国大陆魔搭（ModelScope）二跳直连解析器（SW 与主线程共用）。
 *
 * 原理：
 * 1. 客户端向同源 `/cdn/<key>?mirror=1` 请求解析；
 * 2. Pages Function 仅在 `request.cf.country === 'CN'` 时在服务端对魔搭一跳发 `HEAD`
 *    （`redirect: 'manual'`），提取带签名的阿里云 CDN 二跳直链（`cdn-lfs-*.modelscope.cn`）；
 * 3. 客户端拿到二跳直链后发无 `Range` 的简单 CORS `GET`（零 `OPTIONS` 预检、兼容 `COEP: require-corp`），
 *    下载完按清单精确字节数与 SHA-256 校验；任何失败均无缝回退到同源 `/cdn/`。
 *
 * 海外用户首次收到 `{ reason: 'non-cn' }` 后在当前会话内熔断，后续不再发起任何解析请求。
 */

export const CN_MIRROR_QUERY_PARAM = 'mirror';
export const CN_MIRROR_QUERY_VALUE = '1';

const ALLOWED_CN_MIRROR_HOST_RE = /^cdn-lfs(?:-[a-z0-9-]+)?\.modelscope\.cn$/i;
const DEFAULT_RESOLVE_TIMEOUT_MS = 3_000;

let cnMirrorDisabledForSession = false;

export const resetCnMirrorSessionState = (): void => {
  cnMirrorDisabledForSession = false;
};

export const isAllowedCnMirrorUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return ALLOWED_CN_MIRROR_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
};

export const buildCnMirrorResolveUrl = (cdnUrl: string, origin?: string): string | null => {
  try {
    const base = origin ?? 'https://origin.invalid';
    const parsed = new URL(cdnUrl, base);
    if (!parsed.pathname.startsWith('/cdn/')) return null;
    if (origin && parsed.origin !== new URL(origin).origin) return null;
    parsed.searchParams.set(CN_MIRROR_QUERY_PARAM, CN_MIRROR_QUERY_VALUE);
    if (cdnUrl.startsWith('/')) {
      return `${parsed.pathname}${parsed.search}`;
    }
    return parsed.toString();
  } catch {
    return null;
  }
};

export type ResolveCnMirrorOptions = {
  readonly fetchImpl?: typeof fetch;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
  readonly origin?: string;
};

export const resolveCnMirrorUrl = async (
  cdnUrl: string,
  options: ResolveCnMirrorOptions = {},
): Promise<string | null> => {
  if (cnMirrorDisabledForSession) return null;

  const { fetchImpl = fetch, signal, timeoutMs = DEFAULT_RESOLVE_TIMEOUT_MS, origin } = options;

  if (signal?.aborted) return null;

  const resolveUrl = buildCnMirrorResolveUrl(cdnUrl, origin);
  if (!resolveUrl) return null;

  const controller = new AbortController();
  const onAbort = () => controller.abort(signal?.reason);
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(resolveUrl, {
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
    if (!contentType.includes('application/json')) return null;

    const payload = (await response.json()) as { url?: unknown; reason?: unknown };
    if (payload.reason === 'non-cn') {
      cnMirrorDisabledForSession = true;
      return null;
    }
    if (typeof payload.url === 'string' && isAllowedCnMirrorUrl(payload.url)) {
      return payload.url;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
};
