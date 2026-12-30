/**
 * sitemap.xml 根元素声明校验：必须声明标准 sitemap 默认命名空间；
 * 若使用 `<xhtml:link>` alternate，则 xhtml 命名空间必须且只能在 `<urlset>` 上声明一次。
 */
export const SITEMAP_NAMESPACE = 'http://www.sitemaps.org/schemas/sitemap/0.9';
export const XHTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

const ATTRIBUTE_RE = /\s+([^\s=]+)\s*=\s*"([^"]*)"/g;

/**
 * 判断 sitemap.xml 是否带有合法且自洽的 `<urlset>` 根声明。
 */
export const hasValidSitemapUrlsetDeclaration = (xml: string): boolean => {
  const source = String(xml ?? '');
  const rootMatch = /<urlset\b([^>]*)>/.exec(source);
  if (!rootMatch) return false;
  const attrs = rootMatch[1] ?? '';

  const parsed = new Map<string, string>();
  let cursor = 0;
  for (const match of attrs.matchAll(ATTRIBUTE_RE)) {
    const matchIndex = match.index ?? 0;
    if (attrs.slice(cursor, matchIndex).trim() !== '') return false;
    cursor = matchIndex + match[0].length;
    const name = match[1];
    if (name === undefined) return false;
    const value = match[2] ?? '';
    if (parsed.has(name)) return false;
    parsed.set(name, value);
  }
  if (attrs.slice(cursor).trim() !== '') return false;

  if (parsed.get('xmlns') !== SITEMAP_NAMESPACE) return false;
  for (const name of parsed.keys()) {
    if (name !== 'xmlns' && name !== 'xmlns:xhtml') return false;
  }

  const usesXhtmlLinks = /<xhtml:link\b/.test(source);
  const xhtmlDecl = parsed.get('xmlns:xhtml');
  if (xhtmlDecl !== undefined && xhtmlDecl !== XHTML_NAMESPACE) return false;
  if (usesXhtmlLinks) {
    if (xhtmlDecl === undefined) return false;
    if ((source.match(/\bxmlns:xhtml=/g) ?? []).length !== 1) return false;
  }
  return true;
};
