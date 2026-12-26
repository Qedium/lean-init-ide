/**
 * 运行指标接收端：POST /api/telemetry
 *
 * 只接收结构化的启动链路打点与错误摘要，不落库、不回显原文。
 * 配了 Analytics Engine binding（env.TELEMETRY）时写数据点；没有 binding 时打一行
 * JSON 到 Workers Logs（`wrangler pages deployment tail` 可见）。
 *
 * 校验刻意与服务端前端各写一份：跨端共享会让前端包多一套解析逻辑，
 * 而这里只有几十行，重复成本远低于共享模块的耦合。
 */
import { createRateLimiter } from './rate-limit';

const MAX_BODY_BYTES = 8192;
const MAX_EVENTS = 16;
const MAX_FIELDS = 12;
const MAX_STRING = 120;
const MAX_CLOCK_SKEW_MS = 24 * 60 * 60 * 1000;
const decoder = new TextDecoder();
const encoder = new TextEncoder();

// Cloudflare 免费计划的 WAF 自定义/限流规则额度有限，端点自己兜一层：
// 单 IP 每分钟 30 次、单 isolate 每分钟 600 次。跨 isolate 不共享，属于尽力而为。
const limiter = createRateLimiter({
  perKeyLimit: 30,
  globalLimit: 600,
  windowMs: 60_000,
  maxKeys: 2048,
});

const EVENT_NAMES = new Set([
  'boot',
  'sw',
  'assets',
  'lsp_ready',
  'first_diagnostics',
  'memory_warning',
  'runtime_error',
]);

const FIELD_KEY = /^[a-z][a-z0-9_]{0,23}$/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;

const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Cache-Control': 'no-store',
};

const withHeaders = (extra?: Record<string, string>): Headers =>
  new Headers({ ...SECURITY_HEADERS, ...extra });

type TelemetryFields = Record<string, string | number | boolean>;
type TelemetryEvent = { name: string; ts: number; fields?: TelemetryFields };

type AnalyticsEngineDataset = {
  writeDataPoint(point: { indexes?: string[]; blobs?: string[]; doubles?: number[] }): void;
};

type Env = { TELEMETRY?: AnalyticsEngineDataset };
type Context = { request: Request; env: Env };

const normalizeFields = (value: unknown): TelemetryFields | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;

  const fields: TelemetryFields = {};
  let count = 0;
  for (const [key, field] of Object.entries(value as Record<string, unknown>)) {
    if (count >= MAX_FIELDS) break;
    if (!FIELD_KEY.test(key)) continue;
    if (typeof field === 'number') {
      if (!Number.isFinite(field)) continue;
      fields[key] = Math.round(field);
    } else if (typeof field === 'boolean') {
      fields[key] = field;
    } else if (typeof field === 'string') {
      fields[key] = field.slice(0, MAX_STRING).replace(CONTROL_CHARS, ' ');
    } else {
      continue;
    }
    count += 1;
  }

  return count > 0 ? fields : undefined;
};

const normalizeEvents = (value: unknown): TelemetryEvent[] => {
  if (!Array.isArray(value)) return [];

  const now = Date.now();
  const events: TelemetryEvent[] = [];
  for (const item of value.slice(0, MAX_EVENTS)) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as { name?: unknown; ts?: unknown; fields?: unknown };
    if (typeof candidate.name !== 'string' || !EVENT_NAMES.has(candidate.name)) continue;

    const rawTs =
      typeof candidate.ts === 'number' && Number.isFinite(candidate.ts)
        ? Math.round(candidate.ts)
        : now;
    const ts = Math.abs(rawTs - now) <= MAX_CLOCK_SKEW_MS ? rawTs : now;
    const event: TelemetryEvent = { name: candidate.name, ts };
    const fields = normalizeFields(candidate.fields);
    if (fields) event.fields = fields;
    events.push(event);
  }
  return events;
};

const record = (env: Env, event: TelemetryEvent): void => {
  const dataset = env?.TELEMETRY;
  if (dataset && typeof dataset.writeDataPoint === 'function') {
    dataset.writeDataPoint({
      indexes: [event.name],
      blobs: [event.name, JSON.stringify(event.fields ?? {})],
      doubles: [event.ts],
    });
    return;
  }
  // 没配 Analytics Engine 时也能排障：日志按行 JSON，直接 grep 事件名即可。
  console.log(JSON.stringify({ telemetry: event }));
};

const badRequest = (message: string): Response =>
  new Response(message, { status: 400, headers: withHeaders() });

const isCrossOriginRequest = (request: Request): boolean => {
  const fetchSite = request.headers.get('Sec-Fetch-Site')?.trim().toLowerCase();
  const origin = request.headers.get('Origin')?.trim();

  if (!fetchSite && !origin) {
    return true;
  }

  if (fetchSite && fetchSite !== 'same-origin') {
    return true;
  }

  if (origin) {
    try {
      const requestOrigin = new URL(request.url).origin;
      if (origin !== requestOrigin) return true;
    } catch {
      return true;
    }
  }

  return false;
};

const readBodyWithLimit = async (
  request: Request,
  limitBytes: number,
): Promise<{ ok: true; text: string } | { ok: false; status: 400 | 413; message: string }> => {
  if (!request.body) {
    try {
      const text = await request.text();
      if (encoder.encode(text).byteLength > limitBytes) {
        return { ok: false, status: 413, message: 'Payload too large' };
      }
      return { ok: true, text };
    } catch {
      return { ok: false, status: 400, message: 'Unreadable body' };
    }
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limitBytes) {
        try {
          await reader.cancel();
        } catch {
          // ignore cancel errors
        }
        return { ok: false, status: 413, message: 'Payload too large' };
      }
      chunks.push(value);
    }
  } catch {
    try {
      await reader.cancel();
    } catch {
      // ignore cancel errors
    }
    return { ok: false, status: 400, message: 'Unreadable body' };
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: decoder.decode(merged) };
};

export const onRequest = async ({ request, env }: Context): Promise<Response> => {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', {
      status: 405,
      headers: withHeaders({ Allow: 'POST' }),
    });
  }

  if (isCrossOriginRequest(request)) {
    return new Response('Forbidden', { status: 403, headers: withHeaders() });
  }

  if (!limiter.allow(request.headers.get('CF-Connecting-IP'))) {
    return new Response('Too many requests', {
      status: 429,
      headers: withHeaders({ 'Retry-After': '60' }),
    });
  }

  const contentType = request.headers.get('Content-Type') ?? '';
  const mediaType = contentType.split(';', 1)[0]?.trim().toLowerCase() ?? '';
  if (mediaType !== 'application/json') {
    return new Response('Unsupported media type', { status: 415, headers: withHeaders() });
  }

  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return new Response('Payload too large', { status: 413, headers: withHeaders() });
  }

  const bodyResult = await readBodyWithLimit(request, MAX_BODY_BYTES);
  if (!bodyResult.ok) {
    return new Response(bodyResult.message, {
      status: bodyResult.status,
      headers: withHeaders(),
    });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(bodyResult.text);
  } catch {
    return badRequest('Invalid JSON');
  }

  const events = normalizeEvents((payload as { events?: unknown } | null)?.events);
  if (events.length === 0) return badRequest('No valid events');

  for (const event of events) record(env, event);

  return new Response(null, { status: 204, headers: withHeaders() });
};
