import { describe, expect, it } from 'vitest';
import { PLAYGROUND_TEMPLATES } from './playground-templates';

const isNonEmpty = (value: string): boolean => value.trim().length > 0;
const PLACEHOLDER_PATTERN = /\bundefined\b|\bTODO\b|\bFIXME\b|\[object Object\]|\{\{|\}\}/;
const DANGEROUS_HTML_PATTERN = /<\s*\/?\s*script\b|javascript:|<iframe\b|onerror\s*=|onload\s*=/i;

const hasBalancedLineQuotes = (code: string): boolean =>
  code.split('\n').every((line) => {
    const withoutEscaped = line.replace(/\\"/g, '');
    return (withoutEscaped.match(/"/g)?.length ?? 0) % 2 === 0;
  });

describe('PLAYGROUND_TEMPLATES', () => {
  it('非空且模板 ID 全局唯一', () => {
    expect(PLAYGROUND_TEMPLATES.length).toBeGreaterThan(0);
    const ids = PLAYGROUND_TEMPLATES.map((template) => template.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('每个模板的中英双语标题、描述与代码均非空且不含意外占位符', () => {
    for (const template of PLAYGROUND_TEMPLATES) {
      expect(isNonEmpty(template.badge), `${template.id} badge`).toBe(true);
      for (const locale of ['zh', 'en'] as const) {
        const title = template.title[locale];
        const summary = template.summary[locale];
        const code = template.code[locale];

        expect(isNonEmpty(title), `${template.id} title.${locale}`).toBe(true);
        expect(isNonEmpty(summary), `${template.id} summary.${locale}`).toBe(true);
        expect(isNonEmpty(code), `${template.id} code.${locale}`).toBe(true);
        expect(title, `${template.id} title.${locale} placeholder`).not.toMatch(
          PLACEHOLDER_PATTERN,
        );
        expect(summary, `${template.id} summary.${locale} placeholder`).not.toMatch(
          PLACEHOLDER_PATTERN,
        );
        expect(code, `${template.id} code.${locale} placeholder`).not.toMatch(PLACEHOLDER_PATTERN);
      }
    }
  });

  it('代码片段不含未闭合字符串字面量', () => {
    for (const template of PLAYGROUND_TEMPLATES) {
      for (const locale of ['zh', 'en'] as const) {
        const code = template.code[locale];
        expect(hasBalancedLineQuotes(code), `${template.id} ${locale} quotes`).toBe(true);
      }
    }
  });

  it('代码片段不含危险的 HTML 注入脚本标记', () => {
    for (const template of PLAYGROUND_TEMPLATES) {
      for (const locale of ['zh', 'en'] as const) {
        const code = template.code[locale];
        expect(code, `${template.id} ${locale} html injection`).not.toMatch(DANGEROUS_HTML_PATTERN);
        expect(code, `${template.id} ${locale} script tags`).not.toContain('<script');
        expect(code, `${template.id} ${locale} iframe tags`).not.toContain('<iframe');
      }
    }
  });
});
