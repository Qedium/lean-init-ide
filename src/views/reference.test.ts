import { describe, expect, it, vi } from 'vitest';
import { messagesFor } from '../i18n';
import { escapeHtml } from './html';
import { mountReference, renderReference } from './reference';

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
      for (const error of t.errors) expect(html).toContain(escapeHtml(error.error));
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

  it('支持实时筛选策略/符号/报错、空结果提示以及 Escape 清空', () => {
    document.body.innerHTML = renderReference('zh');
    mountReference(document.body, 'zh');

    const input = document.body.querySelector<HTMLInputElement>('[data-role="reference-filter"]')!;
    const clearBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-role="reference-filter-clear"]',
    )!;
    const empty = document.body.querySelector<HTMLElement>('[data-role="reference-empty"]')!;

    expect(clearBtn.hidden).toBe(true);
    expect(empty.hidden).toBe(true);

    input.value = 'induction';
    input.dispatchEvent(new Event('input'));
    expect(clearBtn.hidden).toBe(false);
    expect(empty.hidden).toBe(true);
    const visibleItems = [...document.body.querySelectorAll<HTMLElement>('[data-ref-item]')].filter(
      (el) => !el.hidden,
    );
    expect(visibleItems.length).toBeGreaterThan(0);
    expect(visibleItems.every((el) => el.dataset.refSearch?.includes('induction'))).toBe(true);

    input.value = 'zzz-no-such-tactic';
    input.dispatchEvent(new Event('input'));
    expect(empty.hidden).toBe(false);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(input.value).toBe('');
    expect(clearBtn.hidden).toBe(true);
    expect(empty.hidden).toBe(true);
  });

  it('IME 组合输入期间 Escape 不清空搜索框，input 事件不提前筛选', () => {
    document.body.innerHTML = renderReference('zh');
    mountReference(document.body, 'zh');
    const input = document.body.querySelector<HTMLInputElement>('[data-role="reference-filter"]')!;
    const empty = document.body.querySelector<HTMLElement>('[data-role="reference-empty"]')!;

    input.value = 'induction';
    input.dispatchEvent(new Event('input'));
    const composingKey = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    Object.defineProperty(composingKey, 'keyCode', { value: 229 });
    input.dispatchEvent(composingKey);
    expect(input.value).toBe('induction');

    const composingInput = new Event('input', { bubbles: true }) as InputEvent;
    Object.defineProperty(composingInput, 'isComposing', { value: true });
    input.value = 'zzz-no-such-tactic';
    input.dispatchEvent(composingInput);
    expect(empty.hidden).toBe(true);

    // compositionend 确认输入后应立即触发筛选，无需等待下一次按键
    input.dispatchEvent(new Event('compositionend', { bubbles: true }));
    expect(empty.hidden).toBe(false);
  });

  it('点击符号或策略复制按钮后写入剪贴板并给出已复制反馈', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    document.body.innerHTML = renderReference('en');
    mountReference(document.body, 'en');

    const copyBtn = document.body.querySelector<HTMLButtonElement>('[data-ref-copy="→"]')!;
    copyBtn.click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith('→'));
    expect(copyBtn.textContent).toContain(messagesFor('en').reference.copiedLabel);
  });

  it('mountReference 缺少输入框/空复制值/剪贴板抛错时安全降级', async () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <button data-role="reference-filter-clear"></button>
      <p data-role="reference-empty"></p>
      <section data-ref-section><div data-ref-item data-ref-search="abc"></div></section>
      <button data-ref-copy=""></button>
      <button data-ref-copy="x"></button>
    `;
    const clipboard = vi.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: clipboard },
      configurable: true,
    });
    expect(() => mountReference(root, 'en')).not.toThrow();
    root.querySelector<HTMLButtonElement>('[data-role="reference-filter-clear"]')!.click();
    root.querySelector<HTMLButtonElement>('[data-ref-copy=""]')!.click();
    const copyBtn = root.querySelector<HTMLButtonElement>('[data-ref-copy="x"]')!;
    copyBtn.click();
    await vi.waitFor(() => expect(clipboard).toHaveBeenCalledWith('x'));
    expect(copyBtn.textContent).not.toContain('✓');

    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    copyBtn.click();
    await vi.waitFor(() => expect(copyBtn.textContent).toContain('✓'));
  });

  it('长说明标签允许换行，避免在 1024px 横屏视口横向溢出', () => {
    document.body.innerHTML = renderReference('en');
    const longChip = [...document.body.querySelectorAll('code')].find((el) =>
      el.textContent?.includes('import Mathlib (bare full umbrella blocked)'),
    );
    expect(longChip).toBeTruthy();
    expect(longChip?.className).not.toContain('whitespace-nowrap');
    expect(longChip?.className).toContain('break-words');
  });
});
