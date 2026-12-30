// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  hasValidSitemapUrlsetDeclaration,
  SITEMAP_NAMESPACE,
  XHTML_NAMESPACE,
} from './sitemap-xml.ts';

const urlset = (attrs: string, body = ''): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset ${attrs}>${body}</urlset>\n`;

describe('hasValidSitemapUrlsetDeclaration', () => {
  it('接受仅带默认 sitemap 命名空间的 urlset 声明', () => {
    expect(hasValidSitemapUrlsetDeclaration(urlset(`xmlns="${SITEMAP_NAMESPACE}"`))).toBe(true);
  });

  it('接受在 urlset 上提升声明一次 xhtml 命名空间并输出 xhtml:link 的声明', () => {
    const xml = urlset(
      `xmlns="${SITEMAP_NAMESPACE}" xmlns:xhtml="${XHTML_NAMESPACE}"`,
      `<url><xhtml:link rel="alternate" hreflang="en" href="https://example.test/en" /></url>`,
    );
    expect(hasValidSitemapUrlsetDeclaration(xml)).toBe(true);
  });

  it('拒绝缺失或错误的默认命名空间与未知根属性', () => {
    expect(hasValidSitemapUrlsetDeclaration('<urlset></urlset>')).toBe(false);
    expect(hasValidSitemapUrlsetDeclaration(urlset('xmlns="http://example.test"'))).toBe(false);
    expect(hasValidSitemapUrlsetDeclaration(urlset(`xmlns="${SITEMAP_NAMESPACE}" foo="bar"`))).toBe(
      false,
    );
    expect(hasValidSitemapUrlsetDeclaration('<sitemapindex />')).toBe(false);
  });

  it('拒绝 xhtml 命名空间缺失、拼写错误或重复声明', () => {
    const link =
      '<url><xhtml:link rel="alternate" hreflang="en" href="https://example.test/en" /></url>';
    expect(hasValidSitemapUrlsetDeclaration(urlset(`xmlns="${SITEMAP_NAMESPACE}"`, link))).toBe(
      false,
    );
    expect(
      hasValidSitemapUrlsetDeclaration(
        urlset(`xmlns="${SITEMAP_NAMESPACE}" xmlns:xhtml="http://example.test/xhtml"`, link),
      ),
    ).toBe(false);
    expect(
      hasValidSitemapUrlsetDeclaration(
        urlset(
          `xmlns="${SITEMAP_NAMESPACE}" xmlns:xhtml="${XHTML_NAMESPACE}"`,
          `<url><xhtml:link xmlns:xhtml="${XHTML_NAMESPACE}" rel="alternate" hreflang="en" href="https://example.test/en" /></url>`,
        ),
      ),
    ).toBe(false);
    expect(
      hasValidSitemapUrlsetDeclaration(
        urlset(
          `xmlns="${SITEMAP_NAMESPACE}" xmlns:xhtml="${XHTML_NAMESPACE}" xmlns:xhtml="${XHTML_NAMESPACE}"`,
        ),
      ),
    ).toBe(false);
  });
});
