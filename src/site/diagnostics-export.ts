/**
 * 一键导出脱敏（无 PII）JSON 诊断报告：
 * 采集浏览器环境能力快照、当前运行时架构/扩展/SW 状态及最近脱敏日志，
 * 严格剔除邮箱、Token/Cookie/密钥、URL 查询参数/Hash（含代码分享）与本机用户路径。
 */
import type { LeanRuntimeArch, MemoryTier } from './device';
import type { Locale } from '../i18n/core';

export type DiagnosticLogLevel = 'info' | 'warn' | 'error';

export type DiagnosticLogEntry = {
  readonly ts: string;
  readonly level: DiagnosticLogLevel;
  readonly message: string;
};

export type DiagnosticsSnapshot = {
  readonly schemaVersion: 1;
  readonly exportedAt: string;
  readonly app: {
    readonly name: 'lean-init-ide';
    readonly path: string;
    readonly locale: Locale | 'unknown';
  };
  readonly environment: {
    readonly browserFamily: string;
    readonly platform: string;
    readonly crossOriginIsolated: boolean;
    readonly sharedArrayBuffer: boolean;
    readonly deviceMemoryGb: number | null;
    readonly hardwareConcurrency: number | null;
    readonly memoryTier: MemoryTier | 'unknown';
    readonly language: string;
    readonly online: boolean;
  };
  readonly runtime: {
    readonly arch: LeanRuntimeArch | 'unknown';
    readonly status: string;
    readonly activeExtensions: readonly string[];
    readonly swControlled: boolean;
    readonly lastError: string | null;
    readonly lastAssetFallback: { readonly name: string; readonly message: string } | null;
  };
  readonly logs: readonly DiagnosticLogEntry[];
};

const MAX_LOG_ENTRIES = 100;
const MAX_MESSAGE_LENGTH = 500;
const MAX_SANITIZE_INPUT_LENGTH = 4096;
const logRingBuffer: DiagnosticLogEntry[] = [];

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const BEARER_RE = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b/g;
const SECRET_KV_RE =
  /(["']?)\b(token|access_token|id_token|refresh_token|api[_-]?key|secret|password|passwd|cookie|set-cookie|authorization|session[_-]?id)\1\s*([:=])\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s,;&}]+)/gi;
const URL_WITH_QUERY_OR_HASH_RE = /(https?:\/\/[^\s"'?#<>]+)[?#][^\s"'<>]*/gi;
const RELATIVE_URL_WITH_QUERY_OR_HASH_RE =
  /(^|[\s"'(=])(\/[A-Za-z0-9._~:/@%[\]-]*)[?#][^\s"'<>)]*/g;
const UNIX_HOME_RE = /(\/(?:Users|home)\/)([^/\s"'<>]+)/g;
const WIN_HOME_RE = /([A-Za-z]:\\Users\\)([^\\\s"'<>]+)/g;

export const sanitizeDiagnosticText = (raw: string): string => {
  const wasInputCapped = raw.length > MAX_SANITIZE_INPUT_LENGTH;
  const bounded = wasInputCapped ? raw.slice(0, MAX_SANITIZE_INPUT_LENGTH) : raw;
  const sanitized = bounded
    .replace(JWT_RE, '[redacted-jwt]')
    .replace(BEARER_RE, '$1 [redacted]')
    .replace(SECRET_KV_RE, '$1$2$1$3[redacted]')
    .replace(EMAIL_RE, '[redacted-email]')
    .replace(URL_WITH_QUERY_OR_HASH_RE, '$1')
    .replace(RELATIVE_URL_WITH_QUERY_OR_HASH_RE, '$1$2')
    .replace(UNIX_HOME_RE, '$1[redacted]')
    .replace(WIN_HOME_RE, '$1[redacted]');
  return sanitized.length > MAX_MESSAGE_LENGTH || wasInputCapped
    ? `${sanitized.slice(0, MAX_MESSAGE_LENGTH)}…`
    : sanitized;
};

export const sanitizePathname = (pathname: string): string => {
  const noQuery = pathname.split(/[?#]/, 1)[0] ?? '/';
  return noQuery.startsWith('/') ? noQuery : `/${noQuery}`;
};

export const detectBrowserFamily = (userAgent: string): string => {
  if (/Edg\//i.test(userAgent)) return 'Edge';
  if (/OPR\//i.test(userAgent) || /Opera/i.test(userAgent)) return 'Opera';
  if (/Firefox\//i.test(userAgent)) return 'Firefox';
  if (/Chrome\//i.test(userAgent) && !/Edg\//i.test(userAgent)) return 'Chrome';
  if (/Safari\//i.test(userAgent) && !/Chrome\//i.test(userAgent)) return 'Safari';
  return 'Other';
};

export const recordDiagnosticLog = (
  level: DiagnosticLogLevel,
  message: string,
  ts: string = new Date().toISOString(),
): void => {
  logRingBuffer.push({
    ts,
    level,
    message: sanitizeDiagnosticText(message),
  });
  if (logRingBuffer.length > MAX_LOG_ENTRIES) {
    logRingBuffer.splice(0, logRingBuffer.length - MAX_LOG_ENTRIES);
  }
};

export const getDiagnosticLogs = (): DiagnosticLogEntry[] => [...logRingBuffer];

export const clearDiagnosticLogs = (): void => {
  logRingBuffer.length = 0;
};

export type BuildDiagnosticsOptions = {
  readonly locale?: Locale;
  readonly arch?: LeanRuntimeArch;
  readonly memoryTier?: MemoryTier;
  readonly status?: string;
  readonly activeExtensions?: readonly string[];
  readonly lastError?: string | null;
  readonly lastAssetFallback?: { readonly name: string; readonly message: string } | null;
  readonly extraLogs?: readonly string[];
  readonly now?: Date;
};

export const buildDiagnosticsSnapshot = (
  options: BuildDiagnosticsOptions = {},
): DiagnosticsSnapshot => {
  const now = options.now ?? new Date();
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const loc = typeof location !== 'undefined' ? location : undefined;
  const sw = nav && 'serviceWorker' in nav ? nav.serviceWorker : undefined;
  const rawMemory = nav ? (nav as Navigator & { deviceMemory?: number }).deviceMemory : undefined;
  const deviceMemoryGb =
    typeof rawMemory === 'number' && Number.isFinite(rawMemory) ? rawMemory : null;
  const hardwareConcurrency =
    typeof nav?.hardwareConcurrency === 'number' && Number.isFinite(nav.hardwareConcurrency)
      ? nav.hardwareConcurrency
      : null;

  const extraEntries: DiagnosticLogEntry[] = (options.extraLogs ?? [])
    .slice(-MAX_LOG_ENTRIES)
    .map((line) => ({
      ts: now.toISOString(),
      level: 'info' as const,
      message: sanitizeDiagnosticText(line),
    }));

  const combinedLogs = [...logRingBuffer, ...extraEntries].slice(-MAX_LOG_ENTRIES);

  return {
    schemaVersion: 1,
    exportedAt: now.toISOString(),
    app: {
      name: 'lean-init-ide',
      path: sanitizePathname(loc?.pathname ?? '/'),
      locale: options.locale ?? 'unknown',
    },
    environment: {
      browserFamily: detectBrowserFamily(nav?.userAgent ?? ''),
      platform: nav?.platform || 'unknown',
      crossOriginIsolated: typeof crossOriginIsolated === 'boolean' ? crossOriginIsolated : false,
      sharedArrayBuffer: typeof SharedArrayBuffer === 'function',
      deviceMemoryGb,
      hardwareConcurrency,
      memoryTier: options.memoryTier ?? 'unknown',
      language: nav?.language || 'unknown',
      online: typeof nav?.onLine === 'boolean' ? nav.onLine : true,
    },
    runtime: {
      arch: options.arch ?? 'unknown',
      status: sanitizeDiagnosticText(options.status ?? 'unknown'),
      activeExtensions: [...(options.activeExtensions ?? [])],
      swControlled: Boolean(sw?.controller),
      lastError: options.lastError ? sanitizeDiagnosticText(options.lastError) : null,
      lastAssetFallback: options.lastAssetFallback
        ? {
            name: sanitizeDiagnosticText(options.lastAssetFallback.name),
            message: sanitizeDiagnosticText(options.lastAssetFallback.message),
          }
        : null,
    },
    logs: combinedLogs,
  };
};

export const downloadDiagnosticsJson = (
  snapshot: DiagnosticsSnapshot,
  filename?: string,
): string => {
  const datePart = snapshot.exportedAt.slice(0, 10);
  const name = filename ?? `lean-diagnostics-${datePart}.json`;
  const payload = JSON.stringify(snapshot, null, 2);
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return name;
  }
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.style.display = 'none';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
  return name;
};
