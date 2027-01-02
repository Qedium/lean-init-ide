import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildDiagnosticsSnapshot,
  clearDiagnosticLogs,
  detectBrowserFamily,
  downloadDiagnosticsJson,
  getDiagnosticLogs,
  recordDiagnosticLog,
  sanitizeDiagnosticText,
  sanitizePathname,
} from './diagnostics-export';

beforeEach(() => {
  clearDiagnosticLogs();
});

describe('diagnostics-export', () => {
  it('sanitizeDiagnosticText strips emails, tokens, JWTs, cookies, query/hash, and user paths', () => {
    const raw =
      'user alice@example.com failed with Bearer secret_token_123456 token=abc123 cookie: sid=xyz ' +
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature ' +
      'at https://example.com/en/playground?token=foo#code=bar ' +
      'from /Users/alice/dev and C:\\Users\\bob\\repo';
    const clean = sanitizeDiagnosticText(raw);

    expect(clean).not.toContain('alice@example.com');
    expect(clean).not.toContain('secret_token_123456');
    expect(clean).not.toContain('abc123');
    expect(clean).not.toContain('sid=xyz');
    expect(clean).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(clean).not.toContain('?token=foo');
    expect(clean).not.toContain('#code=bar');
    expect(clean).not.toContain('/Users/alice');
    expect(clean).not.toContain('C:\\Users\\bob');
    expect(clean).toContain('[redacted-email]');
    expect(clean).toContain('https://example.com/en/playground');
  });

  it('sanitizePathname drops query and hash segments', () => {
    expect(sanitizePathname('/en/playground?fresh=1#code=abc')).toBe('/en/playground');
    expect(sanitizePathname('zh/game')).toBe('/zh/game');
  });

  it('detectBrowserFamily classifies common browsers accurately', () => {
    expect(detectBrowserFamily('Mozilla/5.0 Chrome/120.0 Edg/120.0')).toBe('Edge');
    expect(detectBrowserFamily('Mozilla/5.0 Chrome/120.0 Safari/537.36')).toBe('Chrome');
    expect(detectBrowserFamily('Mozilla/5.0 Firefox/121.0')).toBe('Firefox');
    expect(detectBrowserFamily('Mozilla/5.0 Version/17.0 Safari/605.1.15')).toBe('Safari');
  });

  it('recordDiagnosticLog keeps a bounded sanitized ring buffer', () => {
    for (let i = 0; i < 120; i += 1) {
      recordDiagnosticLog('info', `msg-${i} user@example.com`, '2026-01-01T00:00:00.000Z');
    }
    const logs = getDiagnosticLogs();
    expect(logs).toHaveLength(100);
    expect(logs[0]?.message).toBe('msg-20 [redacted-email]');
    expect(logs.at(-1)?.message).toBe('msg-119 [redacted-email]');
  });

  it('buildDiagnosticsSnapshot builds PII-free schemaVersion 1 payload', () => {
    recordDiagnosticLog('error', 'crash token=supersecret');
    const snapshot = buildDiagnosticsSnapshot({
      locale: 'en',
      arch: 'wasm32',
      memoryTier: 'standard',
      status: 'Failed',
      activeExtensions: ['std'],
      lastError: 'Error from bob@example.com',
      lastAssetFallback: { name: 'init.pack', message: 'timeout' },
      now: new Date('2026-12-19T12:00:00.000Z'),
    });

    expect(snapshot.schemaVersion).toBe(1);
    expect(snapshot.exportedAt).toBe('2026-12-19T12:00:00.000Z');
    expect(snapshot.app.locale).toBe('en');
    expect(snapshot.runtime.arch).toBe('wasm32');
    expect(snapshot.runtime.activeExtensions).toEqual(['std']);
    expect(snapshot.runtime.lastError).toBe('Error from [redacted-email]');
    expect(snapshot.logs[0]?.message).toBe('crash token=[redacted]');
  });

  it('downloadDiagnosticsJson triggers blob download and revokes object URL', () => {
    const createObjectURL = vi.fn(() => 'blob:mock-diag');
    const revokeObjectURL = vi.fn();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      const snapshot = buildDiagnosticsSnapshot({
        now: new Date('2026-12-19T12:00:00.000Z'),
      });
      const filename = downloadDiagnosticsJson(snapshot);
      expect(filename).toBe('lean-diagnostics-2026-12-19.json');
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-diag');
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      clickSpy.mockRestore();
    }
  });
});

describe('sanitizeDiagnosticText', () => {
  it('redacts secrets straddling the 500-character truncation boundary without leaking prefixes', () => {
    const tail = ' '.repeat(25);
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature1234';
    const jwtInput = `${'a'.repeat(479)} ${jwt}${tail}`;
    const jwtOut = sanitizeDiagnosticText(jwtInput);
    expect(jwtOut).not.toContain('eyJhbGci');
    expect(jwtOut).toContain('[redacted-jwt]');
    expect(jwtOut.endsWith('…')).toBe(true);

    const bearer = 'Bearer super_secret_token_987654321';
    const bearerInput = `${'b'.repeat(479)} ${bearer}${tail}`;
    const bearerOut = sanitizeDiagnosticText(bearerInput);
    expect(bearerOut).not.toContain('super_secret');
    expect(bearerOut).toContain('Bearer [redacted]');
    expect(bearerOut.endsWith('…')).toBe(true);

    const email = 'alice.smith@example.com';
    const emailInput = `${'c'.repeat(483)} ${email}${tail}`;
    const emailOut = sanitizeDiagnosticText(emailInput);
    expect(emailOut).not.toContain('alice.smith');
    expect(emailOut).not.toContain('@example.com');
    expect(emailOut).toContain('[redacted-email]');
    expect(emailOut.endsWith('…')).toBe(true);

    const quotedToken = 'token="top_secret_quoted_value_12345"';
    const quotedInput = `${'d'.repeat(479)} ${quotedToken}${tail}`;
    const quotedOut = sanitizeDiagnosticText(quotedInput);
    expect(quotedOut).not.toContain('top_secret');
    expect(quotedOut).toContain('token=[redacted]');
    expect(quotedOut.endsWith('…')).toBe(true);
  });

  it('truncates long non-sensitive messages to 500 characters plus ellipsis', () => {
    const raw = 'x'.repeat(620);
    const out = sanitizeDiagnosticText(raw);
    expect(out).toBe(`${'x'.repeat(500)}…`);
    expect(out.length).toBe(501);
  });

  it('caps inputs longer than 4096 characters and retains trailing ellipsis', () => {
    const raw = `${'z'.repeat(5000)} alice@example.com`;
    const out = sanitizeDiagnosticText(raw);
    expect(out).toBe(`${'z'.repeat(500)}…`);
    expect(out.length).toBe(501);

    const shortAfterRedaction = `${'Bearer '}${'a'.repeat(4200)}`;
    const redactedCapped = sanitizeDiagnosticText(shortAfterRedaction);
    expect(redactedCapped).toBe('Bearer [redacted]…');
  });

  it('sanitizeDiagnosticText 会剔除相对路径 URL（含百分号编码）上的查询参数与分享代码 hash', () => {
    const raw =
      'Navigation failed: /en/playground#codez=eJz7z8gAAQAA ' +
      'and /zh/playground#code=cHJpdmF0ZSBsZWFu ' +
      'and GET /en/playground%20v2?debug=private-value&lesson=intro';
    const clean = sanitizeDiagnosticText(raw);

    expect(clean).not.toContain('#codez=');
    expect(clean).not.toContain('#code=');
    expect(clean).not.toContain('?debug=private-value');
    expect(clean).toContain('/en/playground');
    expect(clean).toContain('/zh/playground');
    expect(clean).toContain('/en/playground%20v2');
  });

  it('会脱敏 JSON 引号键名、含转义引号的密文以及花括号内无引号键值', () => {
    const jsonPayload = '{"token":"my-secret-value","api_key": "sk-123456"}';
    const jsonOut = sanitizeDiagnosticText(jsonPayload);
    expect(jsonOut).not.toContain('my-secret-value');
    expect(jsonOut).not.toContain('sk-123456');
    expect(jsonOut).toBe('{"token":[redacted],"api_key":[redacted]}');

    const escapedDouble = '{"token":"a\\"b"}';
    const escapedDoubleOut = sanitizeDiagnosticText(escapedDouble);
    expect(escapedDoubleOut).toBe('{"token":[redacted]}');

    const escapedSingle = "{'password': 'a\\'b'}";
    const escapedSingleOut = sanitizeDiagnosticText(escapedSingle);
    expect(escapedSingleOut).toBe("{'password':[redacted]}");

    const unquotedBrace = '{token:abc123}';
    expect(sanitizeDiagnosticText(unquotedBrace)).toBe('{token:[redacted]}');
  });
});
