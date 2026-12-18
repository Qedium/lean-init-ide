import { beforeEach, describe, expect, it, vi } from 'vitest';
import { classifyBootFailure, showBootFallback } from './boot-fallback';

beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
});

describe('classifyBootFailure', () => {
  it('离线优先于动态 import 失败，并区分过期 chunk 与未知启动错误', () => {
    const stale = new TypeError(
      'Failed to fetch dynamically imported module: https://site/assets/lesson-abc.js',
    );
    expect(classifyBootFailure(stale, { online: false })).toBe('offline');
    expect(classifyBootFailure(stale, { online: true })).toBe('stale-chunk');
    expect(classifyBootFailure(new TypeError('Failed to fetch'), { online: true })).toBe('offline');
    expect(classifyBootFailure(new Error('unexpected render failure'), { online: true })).toBe(
      'unknown',
    );
  });
});

describe('showBootFallback', () => {
  it('离线与过期 chunk 分别渲染本地化标题、说明与一键刷新按钮', () => {
    const root = document.querySelector<HTMLElement>('#app')!;
    const onReload = vi.fn();
    const offlineKind = showBootFallback(root, 'zh', new Error('Failed to fetch'), {
      online: false,
      onReload,
    });
    expect(offlineKind).toBe('offline');
    const offlineCard = root.querySelector<HTMLElement>('[data-role="boot-fallback"]')!;
    expect(offlineCard.dataset.kind).toBe('offline');
    expect(offlineCard.querySelector('h1')?.textContent).toBe('当前处于离线状态');
    expect(offlineCard.textContent).toContain('检查网络连接');
    root.querySelector<HTMLButtonElement>('[data-role="boot-reload"]')!.click();
    expect(onReload).toHaveBeenCalledTimes(1);

    const staleKind = showBootFallback(
      root,
      'en',
      new TypeError('Failed to fetch dynamically imported module: https://site/assets/a.js'),
      { online: true },
    );
    expect(staleKind).toBe('stale-chunk');
    const staleCard = root.querySelector<HTMLElement>('[data-role="boot-fallback"]')!;
    expect(staleCard.dataset.kind).toBe('stale-chunk');
    expect(staleCard.querySelector('h1')?.textContent).toBe('Site updated to a new version');
    expect(staleCard.querySelector('[data-role="boot-reload"]')?.textContent).toBe('Refresh page');
  });

  it('未知错误使用通用启动失败文案，并允许覆盖词典文案', () => {
    const root = document.querySelector<HTMLElement>('#app')!;
    const kind = showBootFallback(root, 'en', new Error('render exploded'), {
      online: true,
      messages: { bootFailureTitle: 'Custom boot failure' },
    });
    expect(kind).toBe('unknown');
    expect(root.querySelector('h1')?.textContent).toBe('Custom boot failure');
    expect(root.textContent).toContain('render exploded');
  });
});
