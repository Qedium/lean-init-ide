// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

describe('首页入口与边缘安全/路由契约', () => {
  it('index.html 不含未使用的 preconnect，且所有内联脚本均匹配 _headers 中的 CSP 哈希', () => {
    const html = readFileSync(resolve(root, 'index.html'), 'utf8');
    const headers = readFileSync(resolve(root, 'public', '_headers'), 'utf8');

    expect(html).not.toContain('rel="preconnect"');

    const scriptSrcMatch = /script-src\s+([^;\r\n]+)/.exec(headers);
    const scriptSrc = scriptSrcMatch?.[1] ?? '';
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).toContain("'wasm-unsafe-eval'");
    expect(scriptSrc).toContain('blob:');
    expect(scriptSrc).toContain('https://static.cloudflareinsights.com');

    const executableTypes = new Set(['', 'module', 'text/javascript', 'application/javascript']);
    // 直接扫描 <script>，避免 jsdom -> html-encoding-sniffer -> @exodus/bytes 的 ESM/CJS 打包问题。
    // 结束标签按 HTML 解析规则允许尾随空白/属性（如 </script foo>），否则 CodeQL 会判定为不安全过滤。
    const inlineScripts = Array.from(
      html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi),
    )
      .filter(([, attrs]) => !/\bsrc\s*=/i.test(attrs ?? ''))
      .map(([, attrs, body]) => {
        const typeMatch = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(attrs ?? '');
        const type = (typeMatch?.slice(1).find(Boolean) ?? '').trim().toLowerCase();
        return { type, body: body ?? '' };
      })
      .filter((script) => executableTypes.has(script.type))
      .map((script) => script.body);
    expect(inlineScripts.length).toBeGreaterThan(0);
    for (const body of inlineScripts) {
      const hash = `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`;
      expect(scriptSrc).toContain(hash);
    }
  });

  it('_headers 包含严格的 HSTS 与智能体文件 Content-Type', () => {
    const headers = readFileSync(resolve(root, 'public', '_headers'), 'utf8');
    expect(headers).toContain('Strict-Transport-Security: max-age=31536000; includeSubDomains');
    expect(headers).toContain('X-Frame-Options: DENY');
    expect(headers).toContain('Cross-Origin-Opener-Policy: same-origin');
    expect(headers).toContain('Cross-Origin-Embedder-Policy: require-corp');
    expect(headers).toContain('/vendor/*\n  Cache-Control: public, max-age=31536000, immutable');
    expect(headers).toContain('/llms.txt');
    expect(headers).toContain('/llms-full.txt');
    expect(headers).toContain('/.well-known/ai-catalog.json');
    expect(headers).toContain('Content-Type: application/json; charset=utf-8');
  });

  it('_redirects 保留 SEO/智能体发现路径直出，且不含 /* SPA 200 回退（避免 Soft-404）', () => {
    const redirects = readFileSync(resolve(root, 'public', '_redirects'), 'utf8');
    expect(redirects).not.toMatch(/^\/\*\s+\/index\.html\s+200$/m);

    for (const path of [
      '/sitemap.xml',
      '/robots.txt',
      '/llms.txt',
      '/llms-full.txt',
      '/.well-known/ai-catalog.json',
      '/ai-catalog.json',
      '/.well-known/ard.json',
    ]) {
      const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = new RegExp(`^${escaped}\\s+\\S+\\s+200$`, 'm').exec(redirects);
      expect(match, path).not.toBeNull();
    }
  });

  it('_redirects 将旧英文首页永久重定向到根路径', () => {
    const redirects = readFileSync(resolve(root, 'public', '_redirects'), 'utf8');

    for (const from of ['/en', '/en/']) {
      const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = new RegExp(`^${escaped}\\s+/\\s+301$`, 'm').exec(redirects);
      expect(match, from).not.toBeNull();
    }
  });

  it('_redirects 为常见猜测路径提供防御性 301 重定向', () => {
    const redirects = readFileSync(resolve(root, 'public', '_redirects'), 'utf8');

    for (const [from, to] of [
      ['/docs', '/en/reference'],
      ['/about', '/'],
      ['/number-game', '/en/game'],
    ] as const) {
      const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const target = to.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = new RegExp(`^${escaped}\\s+${target}\\s+301$`, 'm').exec(redirects);
      expect(match, from).not.toBeNull();
    }
  });
});
