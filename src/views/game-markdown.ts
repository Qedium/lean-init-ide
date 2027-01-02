/**
 * NNG4 关卡故事/结论使用的轻量 Markdown 与行内代码/LaTeX 渲染器（零 XSS）。
 */
import { escapeHtml, renderInlineCode as renderBaseInlineCode } from './html';

const GAME_INLINE_CODE_CLASS =
  'rounded bg-panel-soft px-1 py-0.5 font-mono text-[0.9em] text-accent';

const formatInlineLatex = (escapedMath: string): string =>
  escapedMath
    .replace(/\\implies\b/g, '⇒')
    .replace(/\\neq\b|\\not\s*=/g, '≠')
    .replace(/\\leq\b|\\le\b/g, '≤')
    .replace(/\\geq\b|\\ge\b/g, '≥')
    .replace(/\\times\b/g, '×')
    .replace(/\\cdot\b/g, '·')
    .replace(/\^{([^}]+)}/g, '<sup>$1</sup>')
    .replace(/\^([A-Za-z0-9])/g, '<sup>$1</sup>')
    .trim();

const renderMathSpans = (escapedSegment: string): string =>
  escapedSegment.replace(
    /\$([^$\n]+)\$/g,
    (_m, expr: string) =>
      `<span class="whitespace-nowrap rounded bg-panel-soft px-1 py-0.5 font-serif italic text-[0.96em] text-fg">${formatInlineLatex(
        expr,
      )}</span>`,
  );

/**
 * 先转义 HTML，再安全渲染行内反引号 `` `...` `` 与行内 LaTeX `$...$`，零 XSS。
 * 复用 html.ts 的分段切分逻辑，避免代码示例中的 `$` 被误当成数学公式。
 */
export const renderInlineCode = (text: string): string =>
  renderBaseInlineCode(text, {
    codeClass: GAME_INLINE_CODE_CLASS,
    transformText: renderMathSpans,
  });

const makeTokenPrefix = (text: string, label: string): string => {
  let prefix = `\uE000${label}`;
  while (text.includes(prefix)) {
    prefix += '_';
  }
  return prefix;
};

const renderInlineMarkdownSegment = (escapedSegment: string): string => {
  // 先抽出 Markdown 链接的 URL 为碰撞安全占位符，避免 URL 中的 `$...$` / `*` / `**`
  // 被后续行内公式或强调正则破坏 href，同时保留链接文本里的 `$x$` 与 http(s) 协议白名单。
  const urlPrefix = makeTokenPrefix(escapedSegment, 'URL');
  const urlTokens: string[] = [];
  const urlProtected = escapedSegment.replace(
    /(\[[^\]\n]+\]\()(https?:\/\/[^\s)]+)(\))/g,
    (_m, open: string, url: string, close: string) => {
      const idx = urlTokens.length;
      urlTokens.push(url);
      return `${open}${urlPrefix}${idx}\uE001${close}`;
    },
  );

  // 再抽出 `$...$` 行内公式为碰撞安全占位符，避免公式中的 `*` / `**` / 链接语法被误替换，
  // 同时仍允许 `**粗体含 $x$ 公式**` 这类跨数学片段的强调正常生效。
  const mathPrefix = makeTokenPrefix(urlProtected, 'MATH');
  const mathTokens: string[] = [];
  const protectedText = urlProtected.replace(/\$([^$\n]+)\$/g, (_m, expr: string) => {
    const idx = mathTokens.length;
    mathTokens.push(
      `<span class="whitespace-nowrap rounded bg-panel-soft px-1 py-0.5 font-serif italic text-[0.96em] text-fg">${formatInlineLatex(
        expr,
      )}</span>`,
    );
    return `${mathPrefix}${idx}\uE001`;
  });

  let formatted = protectedText
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');

  if (urlTokens.length > 0) {
    formatted = formatted.replace(
      new RegExp(`\\[([^\\]\\n]+)\\]\\((${urlPrefix}\\d+\uE001)\\)`, 'g'),
      (_m, label: string, urlToken: string) =>
        `<a class="text-accent underline decoration-accent/40 underline-offset-2" href="${urlToken}" target="_blank" rel="noreferrer noopener">${label}</a>`,
    );
  }

  // 先还原公式再还原 URL（公式片段内可能包裹了已占位的链接 URL），并使用函数替换保留字面 `$`。
  if (mathTokens.length > 0) {
    formatted = formatted.replace(
      new RegExp(`${mathPrefix}(\\d+)\uE001`, 'g'),
      (_m, rawIndex: string) => mathTokens[Number(rawIndex)] ?? '',
    );
  }
  if (urlTokens.length > 0) {
    formatted = formatted.replace(
      new RegExp(`${urlPrefix}(\\d+)\uE001`, 'g'),
      (_m, rawIndex: string) => urlTokens[Number(rawIndex)] ?? '',
    );
  }
  return formatted;
};

const inlineMarkdown = (text: string): string =>
  renderBaseInlineCode(text, {
    codeClass: GAME_INLINE_CODE_CLASS,
    transformText: renderInlineMarkdownSegment,
  });

const headingClass = (level: number): string => {
  if (level <= 1) return 'mt-4 mb-2 text-lg font-bold text-fg first:mt-0';
  if (level === 2) return 'mt-4 mb-2 text-base font-bold text-fg first:mt-0';
  return 'mt-3 mb-1.5 text-sm font-bold text-fg first:mt-0';
};

/**
 * NNG4 关卡故事/结论使用的轻量 Markdown 渲染器：
 * 支持标题、段落、围栏代码、无序/有序列表、引用、分隔线与行内代码/粗斜体/链接。
 * 输入先整体 HTML 转义，再只放行本函数生成的标签，保持零 XSS。
 */
export const renderGameMarkdown = (text: string): string => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = (lines[i] ?? '').trim();
    if (!line) {
      i += 1;
      continue;
    }
    const fence = /^```([^\n]*)$/.exec(line);
    if (fence) {
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test((lines[i] ?? '').trim())) {
        code.push(lines[i] ?? '');
        i += 1;
      }
      i += 1;
      blocks.push(
        `<pre class="my-3 overflow-auto rounded-xl border border-line bg-panel-soft p-3 font-mono text-[13.5px] leading-relaxed text-fg"><code>${escapeHtml(
          code.join('\n'),
        )}</code></pre>`,
      );
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const sourceLevel = heading[1]!.length;
      const level = Math.min(4, sourceLevel + 1);
      blocks.push(
        `<h${level} class="${headingClass(sourceLevel)}">${inlineMarkdown(heading[2] ?? '')}</h${level}>`,
      );
      i += 1;
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const current = (lines[i] ?? '').trim();
        const item = /^[-*]\s+(.*)$/.exec(current);
        if (item) {
          items.push(item[1] ?? '');
          i += 1;
        } else if (current && !/^#{1,4}\s|^```|^\d+\.\s|^>/.test(current)) {
          items[items.length - 1] = `${items[items.length - 1] ?? ''} ${current}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push(
        `<ul class="my-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-fg">${items
          .map((item) => `<li>${inlineMarkdown(item)}</li>`)
          .join('')}</ul>`,
      );
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const current = (lines[i] ?? '').trim();
        const item = /^\d+\.\s+(.*)$/.exec(current);
        if (item) {
          items.push(item[1] ?? '');
          i += 1;
        } else if (current && !/^#{1,4}\s|^```|^[-*]\s|^>|^---+$/.test(current)) {
          items[items.length - 1] = `${items[items.length - 1] ?? ''} ${current}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push(
        `<ol class="my-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-fg">${items
          .map((item) => `<li>${inlineMarkdown(item)}</li>`)
          .join('')}</ol>`,
      );
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^>\s?/.test((lines[i] ?? '').trim())) {
        quote.push((lines[i] ?? '').trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        `<blockquote class="my-2 border-l-2 border-accent/50 pl-3 text-sm italic leading-relaxed text-muted">${inlineMarkdown(
          quote.join(' '),
        )}</blockquote>`,
      );
      continue;
    }
    if (/^---+$/.test(line)) {
      blocks.push('<hr class="my-4 border-line" />');
      i += 1;
      continue;
    }
    const paragraph: string[] = [];
    while (i < lines.length) {
      const current = (lines[i] ?? '').trim();
      if (!current) break;
      if (/^#{1,4}\s|^```|^[-*]\s|^\d+\.\s|^>|^---+$/.test(current)) break;
      paragraph.push(current);
      i += 1;
    }
    blocks.push(
      `<p class="my-2 text-[15px] leading-relaxed text-fg first:mt-0">${inlineMarkdown(
        paragraph.join(' '),
      )}</p>`,
    );
  }
  return blocks.join('');
};
