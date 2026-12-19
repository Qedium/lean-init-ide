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
