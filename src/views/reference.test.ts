import { describe, expect, it } from 'vitest';
import { messagesFor } from '../i18n';
import { renderReference } from './reference';

describe('速查表页面', () => {
  it('渲染策略、符号和报错三块内容', () => {
    for (const locale of ['zh', 'en'] as const) {
      const html = renderReference(locale);
      const t = messagesFor(locale).reference;

      expect(html).toContain(t.title);
      expect(html).toContain(t.tacticsTitle);
      expect(html).toContain(t.symbolsTitle);
      expect(html).toContain(t.errorsTitle);
      expect(html).toContain(t.mathlib.title);
      for (const row of t.mathlib.rows) expect(html).toContain(row.scope);
      expect(html).toContain(t.mathlib.tactics.title);
      for (const item of t.mathlib.tactics.available) {
        expect(html).toContain(item.name);
        expect(html).toContain(item.module);
      }
      for (const item of t.mathlib.tactics.unavailable) expect(html).toContain(item);
      for (const tactic of t.tactics) expect(html).toContain(tactic.name);
      for (const symbol of t.symbols) expect(html).toContain(symbol.abbreviation);
      for (const error of t.errors) expect(html).toContain(error.error);
    }
  });

  it('Mathlib 支持表链接指向对应语言的仓库文档', () => {
    expect(renderReference('zh')).toContain('/blob/main/docs/MATHLIB-SUBSET.md');
    expect(renderReference('en')).toContain('/blob/main/docs/MATHLIB-SUBSET.en.md');
  });

  it('按钮指向 playground 与第一课', () => {
    expect(renderReference('zh')).toContain('href="/zh/playground"');
    expect(renderReference('en')).toContain('href="/en/learn/what-is-lean"');
  });

  it('长缩写与释义分列，释义不会被挤成窄列', () => {
    document.body.innerHTML = renderReference('zh');
    const code = [...document.body.querySelectorAll('code')].find(
      (item) => item.textContent === '\\langle \\rangle',
    );
    expect(code).not.toBeNull();

    const column = code!.parentElement!;
    expect(column.className).toContain('min-w-0');
    expect(column.className).toContain('flex-1');
    const meaning = column.querySelector('p');
    expect(meaning?.textContent).toBe('构造 / 匿名构造子');
    expect(meaning?.className).toContain('break-words');
  });
});
