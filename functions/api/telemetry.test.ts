import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from './telemetry';

type Context = Parameters<typeof onRequest>[0];

const post = (body: string, headers: Record<string, string> = {}) =>
  new Request('https://example.test/api/telemetry', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://example.test',
      ...headers,
    },
    body,
  });

const call = (request: Request, env: Context['env'] = {}): Promise<Response> =>
  onRequest({ request, env });

const withEvents = (events: unknown) => JSON.stringify({ v: 1, events });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/telemetry', () => {
  it('拒绝非 POST 方法并给出 Allow', async () => {
    const response = await call(
      new Request('https://example.test/api/telemetry', { method: 'GET' }),
    );
    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('POST');
    expect(response.headers.get('Content-Security-Policy')).toBe(
      "default-src 'none'; frame-ancestors 'none'",
    );
  });

  it('同一 IP 超过每分钟额度时返回 429', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const headers = { 'CF-Connecting-IP': '203.0.113.9' };

    for (let index = 0; index < 30; index += 1) {
      const response = await call(post(withEvents([{ name: 'boot' }]), headers));
      expect(response.status).toBe(204);
    }

    const blocked = await call(post(withEvents([{ name: 'boot' }]), headers));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('Retry-After')).toBe('60');
  });

  it('拒绝非 JSON 的 Content-Type', async () => {
    const response = await call(post('{"events":[]}', { 'Content-Type': 'text/plain' }));
    expect(response.status).toBe(415);
  });

  it('Content-Length 超限时直接 413', async () => {
    const response = await call(post('{}', { 'Content-Length': '9000' }));
    expect(response.status).toBe(413);
  });

  it('实际 body 超限时同样 413（没有 Content-Length 时）', async () => {
    const longBody = {
      method: 'POST',
      url: 'https://example.test/api/telemetry',
      headers: new Headers({
        'Content-Type': 'application/json',
        Origin: 'https://example.test',
      }),
      text: () => Promise.resolve('x'.repeat(9000)),
    } as unknown as Request;
    const response = await call(longBody);
    expect(response.status).toBe(413);
  });

  it('多字节 UTF-8 body 按实际字节数限制 413', async () => {
    // 4000 个汉字字符数 < 8192，但 UTF-8 占 12000 字节。
    const utf8Body = {
      method: 'POST',
      url: 'https://example.test/api/telemetry',
      headers: new Headers({
        'Content-Type': 'application/json',
        Origin: 'https://example.test',
      }),
      text: () => Promise.resolve('测'.repeat(4000)),
    } as unknown as Request;
    const response = await call(utf8Body);
    expect(response.status).toBe(413);
  });

  it('Content-Length 不是数字时按实际 body 判断', async () => {
    const response = await call(post(withEvents([]), { 'Content-Length': 'abc' }));
    expect(response.status).toBe(400);
    expect(await response.text()).toBe('No valid events');
  });

  it('body 读不出来时 400', async () => {
    const broken = {
      method: 'POST',
      url: 'https://example.test/api/telemetry',
      headers: new Headers({
        'Content-Type': 'application/json',
        Origin: 'https://example.test',
      }),
      text: () => Promise.reject(new Error('stream broke')),
    } as unknown as Request;
    const response = await call(broken);
    expect(response.status).toBe(400);
    expect(await response.text()).toBe('Unreadable body');
  });

  it('JSON 不合法时 400', async () => {
    const response = await call(post('not json'));
    expect(response.status).toBe(400);
    expect(await response.text()).toBe('Invalid JSON');
  });

  it('没有合法事件时 400', async () => {
    for (const body of [
      '{}',
      'null',
      '[]',
      withEvents([]),
      withEvents([null, 'boot', { name: 'unknown_event' }, { ts: 1 }]),
    ]) {
      const response = await call(post(body));
      expect(response.status).toBe(400);
      expect(await response.text()).toBe('No valid events');
    }
  });

  it('合法事件返回 204 并关闭缓存', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const nowTs = Date.now();
    const response = await call(
      post(withEvents([{ name: 'boot', ts: nowTs, fields: { page: 'home' } }])),
    );

    expect(response.status).toBe(204);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(log).toHaveBeenCalledTimes(1);
    const line = JSON.parse(String(log.mock.calls[0]?.[0])) as {
      telemetry: { name: string; ts: number; fields: Record<string, unknown> };
    };
    expect(line.telemetry.name).toBe('boot');
    expect(line.telemetry.ts).toBe(nowTs);
    expect(line.telemetry.fields.page).toBe('home');
  });

  it('清洗字段：截断字符串、丢弃非法键与非法数值', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const response = await call(
      post(
        withEvents([
          {
            name: 'assets',
            ts: 1,
            fields: {
              note: `${'x'.repeat(200)}\n`,
              'bad key': 'drop',
              infinite: Number.POSITIVE_INFINITY,
              ratio: 0.456,
              cached: true,
              nested: { a: 1 },
            },
          },
        ]),
      ),
    );

    expect(response.status).toBe(204);
    const line = JSON.parse(String(log.mock.calls[0]?.[0])) as {
      telemetry: { fields: Record<string, unknown> };
    };
    const fields = line.telemetry.fields;
    expect(String(fields.note)).toHaveLength(120);
    expect(fields.note).not.toContain('\n');
    expect(fields).not.toHaveProperty('bad key');
    expect(fields).not.toHaveProperty('infinite');
    expect(fields).not.toHaveProperty('nested');
    expect(fields.ratio).toBe(0);
    expect(fields.cached).toBe(true);
  });

  it('没有可用字段时也记录事件，时间戳缺省为当前时间', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const before = Date.now();
    const response = await call(post(withEvents([{ name: 'sw', fields: { 'Bad-Key': 1 } }])));

    expect(response.status).toBe(204);
    const line = JSON.parse(String(log.mock.calls[0]?.[0])) as {
      telemetry: { ts: number; fields?: unknown };
    };
    expect(line.telemetry.fields).toBeUndefined();
    expect(line.telemetry.ts).toBeGreaterThanOrEqual(before);
  });

  it('一次最多处理 16 个事件', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const events = Array.from({ length: 20 }, (_, index) => ({ name: 'assets', ts: index }));
    const response = await call(post(withEvents(events)));

    expect(response.status).toBe(204);
    expect(log).toHaveBeenCalledTimes(16);
  });

  it('binding 存在但没有 writeDataPoint 时退回日志', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const response = await call(post(withEvents([{ name: 'boot', ts: 7 }])), {
      TELEMETRY: {} as unknown as NonNullable<Context['env']['TELEMETRY']>,
    });

    expect(response.status).toBe(204);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('配置了 Analytics Engine 时写数据点而不是打日志', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const writeDataPoint = vi.fn();
    const nowTs = Date.now();
    const response = await call(
      post(withEvents([{ name: 'lsp_ready', ts: nowTs, fields: { ms: 8500 } }])),
      {
        TELEMETRY: { writeDataPoint },
      },
    );

    expect(response.status).toBe(204);
    expect(log).not.toHaveBeenCalled();
    expect(writeDataPoint).toHaveBeenCalledWith({
      indexes: ['lsp_ready'],
      blobs: ['lsp_ready', JSON.stringify({ ms: 8500 })],
      doubles: [nowTs],
    });
  });

  it('缺少 Content-Type 时返回 415，超量字段截断为 12 个并跳过非有限数值', async () => {
    const writeDataPoint = vi.fn();
    const noCt = await call(
      new Request('https://example.com/api/telemetry', {
        method: 'POST',
        headers: { Origin: 'https://example.com' },
        body: '{}',
      }),
    );
    expect(noCt.status).toBe(415);

    const manyFields: Record<string, unknown> = { bad_num: Number.POSITIVE_INFINITY };
    for (let i = 0; i < 15; i += 1) manyFields[`f${i}`] = i;

    const nowTs = Date.now();
    const ok = await call(
      post(
        withEvents([
          { name: 'boot', ts: nowTs },
          { name: 'sw', ts: nowTs + 1, fields: manyFields },
        ]),
      ),
      { TELEMETRY: { writeDataPoint } },
    );
    expect(ok.status).toBe(204);
    expect(writeDataPoint).toHaveBeenNthCalledWith(1, {
      indexes: ['boot'],
      blobs: ['boot', '{}'],
      doubles: [nowTs],
    });
    const secondBlobs = (writeDataPoint.mock.calls[1]?.[0] as { blobs: string[] }).blobs;
    expect(Object.keys(JSON.parse(secondBlobs[1]!))).toHaveLength(12);
  });

  it('拒绝伪装 Content-Type（CORS 简单请求绕过）与跨站请求', async () => {
    const spoofedCt = await call(
      new Request('https://example.com/api/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain; x=application/json',
          Origin: 'https://example.com',
        },
        body: withEvents([{ name: 'boot' }]),
      }),
    );
    expect(spoofedCt.status).toBe(415);

    const crossSite = await call(
      new Request('https://example.com/api/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Sec-Fetch-Site': 'cross-site',
        },
        body: withEvents([{ name: 'boot' }]),
      }),
    );
    expect(crossSite.status).toBe(403);
    expect(crossSite.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(crossSite.headers.get('Cache-Control')).toBe('no-store');
  });

  it('严格执行同源策略：允许同源 Origin 或 Sec-Fetch-Site，拒绝缺失、不匹配、null 或非 same-origin 请求', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const body = withEvents([{ name: 'boot' }]);

    const sameOriginHeader = await call(
      new Request('https://example.test/api/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://example.test',
        },
        body,
      }),
    );
    expect(sameOriginHeader.status).toBe(204);

    const sameOriginFetchSite = await call(
      new Request('https://example.test/api/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Sec-Fetch-Site': 'same-origin',
        },
        body,
      }),
    );
    expect(sameOriginFetchSite.status).toBe(204);

    const bothSameOrigin = await call(
      new Request('https://example.test/api/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://example.test',
          'Sec-Fetch-Site': 'same-origin',
        },
        body,
      }),
    );
    expect(bothSameOrigin.status).toBe(204);

    const rejectedCases: Record<string, string>[] = [
      { Origin: 'https://evil.test' },
      { Origin: 'null' },
      { 'Sec-Fetch-Site': 'cross-site' },
      { 'Sec-Fetch-Site': 'same-site' },
      { 'Sec-Fetch-Site': 'none' },
      {},
      { Origin: 'https://evil.test', 'Sec-Fetch-Site': 'same-origin' },
      { Origin: 'https://example.test', 'Sec-Fetch-Site': 'cross-site' },
    ];

    for (const extraHeaders of rejectedCases) {
      const response = await call(
        new Request('https://example.test/api/telemetry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...extraHeaders },
          body,
        }),
      );
      expect(response.status).toBe(403);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    }
  });

  it('钳位异常时钟偏移时间戳并清除 Unicode 行分隔符与 bidi 控制字符', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const before = Date.now();
    const response = await call(
      post(withEvents([{ name: 'boot', ts: 1000, fields: { msg: 'a\u2028b\u202ec' } }])),
    );
    expect(response.status).toBe(204);
    const line = JSON.parse(String(log.mock.calls[0]?.[0])) as {
      telemetry: { ts: number; fields: { msg: string } };
    };
    expect(line.telemetry.ts).toBeGreaterThanOrEqual(before);
    expect(line.telemetry.fields.msg).toBe('a b c');
  });

  it('拒绝无 Content-Length 但流式读取超过 8 KiB 的请求体并返回 413', async () => {
    const chunks = [new Uint8Array(5000).fill(97), new Uint8Array(5000).fill(98)];
    let idx = 0;
    let cancelled = false;
    const req = {
      method: 'POST',
      url: 'https://lean.example/api/telemetry',
      headers: new Headers({
        'Content-Type': 'application/json',
        Origin: 'https://lean.example',
        'CF-Connecting-IP': '10.0.0.88',
      }),
      body: {
        getReader: () => ({
          read: async () =>
            idx < chunks.length
              ? { done: false, value: chunks[idx++] }
              : { done: true, value: undefined },
          cancel: async () => {
            cancelled = true;
          },
        }),
      },
    } as unknown as Request;
    const res = await onRequest({ request: req, env: {} });
    expect(res.status).toBe(413);
    expect(cancelled).toBe(true);
  });

  it('流式读取异常时安全取消并返回 400', async () => {
    const req = {
      method: 'POST',
      url: 'https://lean.example/api/telemetry',
      headers: new Headers({
        'Content-Type': 'application/json',
        Origin: 'https://lean.example',
        'CF-Connecting-IP': '10.0.0.89',
      }),
      body: {
        getReader: () => ({
          read: async () => {
            throw new Error('stream broken');
          },
          cancel: async () => {
            throw new Error('cancel failed');
          },
        }),
      },
    } as unknown as Request;
    const res = await onRequest({ request: req, env: {} });
    expect(res.status).toBe(400);
  });
});
