export const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const inlineCodeClass =
  'rounded bg-panel-soft px-1 py-0.5 font-mono text-[0.92em] leading-normal text-fg';

export interface InlineCodeOptions {
  /** Custom Tailwind/CSS class list for generated `<code>` tags. */
  codeClass?: string;
  /** Optional transformer applied to escaped text segments outside backtick spans. */
  transformText?: (escapedSegment: string) => string;
}

/**
 * 课程与挑战正文用反引号标注行内代码。先转义再只配对成对的反引号：
 * 未闭合的反引号按普通文本输出，避免把作者笔误放大成半截 HTML。
 * 反引号片段按分段切分保护，避免调用方的 transformText（如 LaTeX）误改代码示例。
 */
export const renderInlineCode = (value: string, options?: InlineCodeOptions): string => {
  const escaped = escapeHtml(value);
  const codeClass = options?.codeClass ?? inlineCodeClass;
  const transformText = options?.transformText;
  const out: string[] = [];
  let cursor = 0;
  for (const match of escaped.matchAll(/`([^`\n]+)`/g)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      const segment = escaped.slice(cursor, start);
      out.push(transformText ? transformText(segment) : segment);
    }
    out.push(`<code class="${codeClass}">${match[1] ?? ''}</code>`);
    cursor = start + match[0].length;
  }
  if (cursor < escaped.length) {
    const segment = escaped.slice(cursor);
    out.push(transformText ? transformText(segment) : segment);
  }
  return out.join('');
};
