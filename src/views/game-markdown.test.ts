import { describe, expect, it } from 'vitest';
import { renderGameMarkdown, renderInlineCode } from './game-markdown';

describe('renderInlineCode', () => {
  it('转义 HTML 字符并保留普通文本', () => {
    expect(renderInlineCode('plain <script>alert("x")</script> & \'q\'')).toBe(
      'plain &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;q&#39;',
    );
    expect(renderInlineCode('')).toBe('');
  });

  it('渲染多个行内代码片段并保留片段前后的文本', () => {
    const html = renderInlineCode('before `a < b` middle `x` after');
    expect(html).toBe(
      'before <code class="rounded bg-panel-soft px-1 py-0.5 font-mono text-[0.9em] text-accent">a &lt; b</code> middle <code class="rounded bg-panel-soft px-1 py-0.5 font-mono text-[0.9em] text-accent">x</code> after',
    );
  });

  it('行内代码内的美元符号不会被当作 LaTeX 渲染', () => {
    const html = renderInlineCode('`$x^2$` and $y^2$');
    expect(html).toContain('>$x^2$</code>');
    expect(html).toContain('<sup>2</sup>');
    expect(html.match(/<sup>/g)).toHaveLength(1);
  });

  it('转换所有支持的 LaTeX 数学符号与上下标', () => {
    expect(renderInlineCode('$a \\implies b$')).toContain('⇒');
    expect(renderInlineCode('$a \\neq b$')).toContain('≠');
    expect(renderInlineCode('$a \\not= b$')).toContain('≠');
    expect(renderInlineCode('$a \\not  = b$')).toContain('≠');
    expect(renderInlineCode('$a \\leq b$')).toContain('≤');
    expect(renderInlineCode('$a \\le b$')).toContain('≤');
    expect(renderInlineCode('$a \\geq b$')).toContain('≥');
    expect(renderInlineCode('$a \\ge b$')).toContain('≥');
    expect(renderInlineCode('$a \\times b$')).toContain('×');
    expect(renderInlineCode('$a \\cdot b$')).toContain('·');
    expect(renderInlineCode('$x^{12}$')).toContain('<sup>12</sup>');
    expect(renderInlineCode('$x^2$')).toContain('<sup>2</sup>');
  });

  it('包装数学 span 并去除表达式首尾空白', () => {
    const html = renderInlineCode('value $  a = b  $ end');
    expect(html).toContain('<span class="whitespace-nowrap');
    expect(html).toContain('>a = b</span>');
    expect(html).toContain('value ');
    expect(html).toContain(' end');
  });

  it('不匹配空数学表达式、跨行美元符号或未闭合反引号', () => {
    expect(renderInlineCode('$$')).toBe('$$');
    expect(renderInlineCode('$a\nb$')).toBe('$a\nb$');
    expect(renderInlineCode('`unclosed')).toBe('`unclosed');
    expect(renderInlineCode('``')).toBe('``');
  });
});

describe('renderGameMarkdown', () => {
  it('空输入与纯空白输入返回空字符串', () => {
    expect(renderGameMarkdown('')).toBe('');
    expect(renderGameMarkdown('   \n\t\n')).toBe('');
  });

  it('渲染标题并将 H1 提升为 H2 且限制最高到 H4', () => {
    const html = renderGameMarkdown('# One\n\n## Two\n\n### Three\n\n#### Four');
    expect(html).toContain('<h2 class="mt-4 mb-2 text-lg font-bold text-fg first:mt-0">One</h2>');
    expect(html).toContain('<h3 class="mt-4 mb-2 text-base font-bold text-fg first:mt-0">Two</h3>');
    expect(html).toContain(
      '<h4 class="mt-3 mb-1.5 text-sm font-bold text-fg first:mt-0">Three</h4>',
    );
    expect(html).toContain(
      '<h4 class="mt-3 mb-1.5 text-sm font-bold text-fg first:mt-0">Four</h4>',
    );
    expect(html).not.toContain('<h1');
  });

  it('渲染围栏代码块并转义内部 HTML', () => {
    const html = renderGameMarkdown(
      '```lean\ntheorem t : <b>True</b> := trivial\n```\n\n```\nplain & code\n```',
    );
    expect(html).toContain('<pre class="my-3 overflow-auto');
    expect(html).toContain('&lt;b&gt;True&lt;/b&gt;');
    expect(html).toContain('plain &amp; code');
    expect(html).not.toContain('<b>');
  });

  it('未闭合围栏代码一直读取到输入末尾', () => {
    const html = renderGameMarkdown('```\nline one\nline two');
    expect(html).toContain('<pre');
    expect(html).toContain('line one\nline two');
    expect(html).not.toContain('<p class=');
  });

  it('渲染无序列表并合并续行', () => {
    const html = renderGameMarkdown('- first\n  continued\n* second\n- third');
    expect(html).toContain('<ul class="my-2 list-disc');
    expect(html).toContain('<li>first continued</li>');
    expect(html).toContain('<li>second</li>');
    expect(html).toContain('<li>third</li>');
  });

  it('渲染有序列表并合并续行', () => {
    const html = renderGameMarkdown('1. one\n   continued\n2. two');
    expect(html).toContain('<ol class="my-2 list-decimal');
    expect(html).toContain('<li>one continued</li>');
    expect(html).toContain('<li>two</li>');
  });

  it('列表在其他块级语法处终止', () => {
    const html = renderGameMarkdown('- item\n# Heading\n1. ordered\n> quote');
    expect(html).toContain('<li>item</li></ul>');
    expect(html).toContain('<h2');
    expect(html).toContain('<ol');
    expect(html).toContain('<blockquote');
  });

  it('渲染多行引用并去除每行前缀', () => {
    const html = renderGameMarkdown('> first line\n>second line\n> third');
    expect(html).toContain(
      '<blockquote class="my-2 border-l-2 border-accent/50 pl-3 text-sm italic leading-relaxed text-muted">first line second line third</blockquote>',
    );
  });

  it('渲染分隔线', () => {
    expect(renderGameMarkdown('above\n\n---\n\nbelow')).toContain(
      '<hr class="my-4 border-line" />',
    );
  });

  it('渲染段落并合并相邻行', () => {
    const html = renderGameMarkdown('line one\nline two\n\nsecond paragraph');
    expect(html).toContain('<p class="my-2 text-[15px]');
    expect(html).toContain('line one line two</p>');
    expect(html).toContain('second paragraph</p>');
  });

  it('支持粗体、斜体、行内代码与安全链接', () => {
    const html = renderGameMarkdown(
      '**bold** *italic* `code` [docs](https://example.com/a?b=1) [bad](javascript:alert(1))',
    );
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<em>italic</em>');
    expect(html).toContain(
      '<code class="rounded bg-panel-soft px-1 py-0.5 font-mono text-[0.9em] text-accent">code</code>',
    );
    expect(html).toContain(
      '<a class="text-accent underline decoration-accent/40 underline-offset-2" href="https://example.com/a?b=1" target="_blank" rel="noreferrer noopener">docs</a>',
    );
    expect(html).not.toContain('href="javascript:');
  });

  it('整体转义 HTML 防止 XSS 注入', () => {
    const html = renderGameMarkdown(
      '<img src=x onerror="alert(1)">\n\n<script>alert("xss")</script>\n\n**<b>bold</b>**',
    );
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(html).toContain('<strong>&lt;b&gt;bold&lt;/b&gt;</strong>');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
  });

  it('归一化 CRLF 换行并按块级结构输出', () => {
    const html = renderGameMarkdown('# Title\r\n\r\n- a\r\n- b');
    expect(html).toContain('<h2');
    expect(html).toContain('<li>a</li>');
    expect(html).toContain('<li>b</li>');
    expect(html).not.toContain('\r');
  });

  it('行内代码与数学公式中的 *、** 和链接语法不被误解析为强调或超链接', () => {
    const mulDoc = renderGameMarkdown(
      '`mul_le_mul_right a b t` is a proof that `a ≤ b → a * t ≤ b * t`.',
    );
    expect(mulDoc).toContain('>a ≤ b → a * t ≤ b * t</code>');
    expect(mulDoc).not.toContain('<em>');

    const crossSpan = renderGameMarkdown('`x * y` and `z * w` plus `a ** b ** c`');
    expect(crossSpan).toContain('>x * y</code>');
    expect(crossSpan).toContain('>z * w</code>');
    expect(crossSpan).toContain('>a ** b ** c</code>');
    expect(crossSpan).not.toContain('<em>');
    expect(crossSpan).not.toContain('<strong>');

    const codeLink = renderGameMarkdown('`[foo](https://example.com)` and $a * b * c$');
    expect(codeLink).toContain('>[foo](https://example.com)</code>');
    expect(codeLink).toContain('>a * b * c</span>');
    expect(codeLink).not.toContain('<a ');
    expect(codeLink).not.toContain('<em>');

    // 粗体包裹数学公式仍正常渲染，且外层 HTML 转义不退化
    const boldMath = renderGameMarkdown('**value $a * b$ > 0**');
    expect(boldMath).toContain('<strong>value <span');
    expect(boldMath).toContain('>a * b</span> &gt; 0</strong>');
  });

  it('保留链接 URL 中的 $、* 等字符并正常渲染链接文本中的行内公式', () => {
    const plainUrl = renderGameMarkdown('[docs](https://example.com/a$b$c)');
    expect(plainUrl).toContain(
      '<a class="text-accent underline decoration-accent/40 underline-offset-2" href="https://example.com/a$b$c" target="_blank" rel="noreferrer noopener">docs</a>',
    );
    expect(plainUrl).not.toContain('<span');

    const mathLabelAndDollarUrl = renderGameMarkdown(
      '[$x + y$](https://example.com/a$b$c*d*e$$f$&g)',
    );
    expect(mathLabelAndDollarUrl).toContain('href="https://example.com/a$b$c*d*e$$f$&amp;g"');
    expect(mathLabelAndDollarUrl).toContain('<span class="whitespace-nowrap');
    expect(mathLabelAndDollarUrl).toContain('>x + y</span></a>');
    expect(mathLabelAndDollarUrl).not.toContain('<em>');

    const singleDollarLabelAndUrl = renderGameMarkdown('[a$b](https://example.com/c$d$e)');
    expect(singleDollarLabelAndUrl).toContain('href="https://example.com/c$d$e"');
    expect(singleDollarLabelAndUrl).toContain('>a$b</a>');
    expect(singleDollarLabelAndUrl).not.toContain('<span');

    const boldMathLink = renderGameMarkdown('**[$x$](https://example.com/a$b$c)**');
    expect(boldMathLink).toContain('<strong><a ');
    expect(boldMathLink).toContain('href="https://example.com/a$b$c"');
    expect(boldMathLink).toContain('>x</span></a></strong>');

    const mathWrappingLink = renderGameMarkdown('$[foo](https://example.com/a$b$c)$');
    expect(mathWrappingLink).toContain('>[foo](https://example.com/a$b$c)</span>');
    expect(mathWrappingLink).not.toContain('<a ');

    const unsafeWithDollar = renderGameMarkdown(
      '[bad](javascript:alert("$x$")) [ok](https://example.com/a"b$c$d)',
    );
    expect(unsafeWithDollar).not.toContain('href="javascript:');
    expect(unsafeWithDollar).toContain('href="https://example.com/a&quot;b$c$d"');
  });

  it('占位符前缀碰撞时仍保留字面文本并拒绝伪造链接', () => {
    const html = renderGameMarkdown(
      '[fake](\uE000URL0\uE001) [real](https://example.com/a$b$c) \uE000MATH0\uE001 $z$',
    );
    expect(html).toContain('[fake](\uE000URL0\uE001)');
    expect(html).toContain('href="https://example.com/a$b$c"');
    expect(html).toContain('\uE000MATH0\uE001');
    expect(html).toContain('>z</span>');
  });

  it('段落或有序列表后紧跟 ---（无空行）时正确终止块并渲染分隔线', () => {
    const afterPara = renderGameMarkdown('above\n---\nbelow');
    expect(afterPara).toContain('>above</p><hr class="my-4 border-line" /><p ');
    expect(afterPara).toContain('>below</p>');

    const afterOl = renderGameMarkdown('1. item\n---\nbelow');
    expect(afterOl).toContain('<li>item</li></ol><hr class="my-4 border-line" /><p ');
    expect(afterOl).toContain('>below</p>');
  });
});
