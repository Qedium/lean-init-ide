import { describe, expect, it } from 'vitest';
import { mustQuerySelector } from './dom';

describe('components/dom', () => {
  it('命中节点时返回对应元素', () => {
    const root = document.createElement('div');
    root.innerHTML = '<button data-role="start">Run</button>';
    const btn = mustQuerySelector<HTMLButtonElement>(root, '[data-role="start"]');
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.textContent).toBe('Run');
  });

  it('缺失节点时抛出带 selector 与可选上下文的明确错误', () => {
    const root = document.createElement('div');
    expect(() => mustQuerySelector(root, '[data-role="missing"]')).toThrow(
      'Missing required DOM element for selector "[data-role="missing"]"',
    );
    expect(() => mustQuerySelector(root, '[data-role="missing"]', 'lean-panel')).toThrow(
      'Missing required DOM element for selector "[data-role="missing"]" (lean-panel)',
    );
  });
});
