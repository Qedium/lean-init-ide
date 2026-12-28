// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { localizedAt, localizedText, readContent, registerContent } from './content-store';

describe('registerContent 与 readContent 存取隔离', () => {
  it('不同域与语种的文案包互不串扰', () => {
    const domainA = 'test-content-store-domain-a';
    const domainB = 'test-content-store-domain-b';
    const packAZh = { greeting: '你好' };
    const packAEn = { greeting: 'Hello' };
    const packBZh = { greeting: '另一个域' };

    registerContent(domainA, 'zh', packAZh);
    registerContent(domainA, 'en', packAEn);
    registerContent(domainB, 'zh', packBZh);

    expect(readContent(domainA, 'zh')).toBe(packAZh);
    expect(readContent(domainA, 'en')).toBe(packAEn);
    expect(readContent(domainB, 'zh')).toBe(packBZh);
    expect(readContent(domainB, 'en')).toBeUndefined();
  });

  it('未注册的域或语种组合返回 undefined', () => {
    expect(readContent('test-content-store-never-registered', 'zh')).toBeUndefined();
    expect(readContent('test-content-store-never-registered', 'en')).toBeUndefined();
  });

  it('同一域同一语种重复注册时以最新文案包为准', () => {
    const domain = 'test-content-store-overwrite';
    const first = { title: '旧标题' };
    const second = { title: '新标题' };

    registerContent(domain, 'zh', first);
    registerContent(domain, 'zh', second);

    expect(readContent(domain, 'zh')).toBe(second);
    expect(readContent(domain, 'en')).toBeUndefined();
  });
});

describe('localizedText 惰性语种视图', () => {
  it('仅在访问对应语种属性时调用读取函数', () => {
    const read = vi.fn((locale: 'zh' | 'en') => (locale === 'zh' ? '中文文案' : 'English copy'));
    const text = localizedText(read);

    expect(read).not.toHaveBeenCalled();
    expect(Object.keys(text)).toEqual(['zh', 'en']);

    expect(text.zh).toBe('中文文案');
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith('zh');

    expect(text.en).toBe('English copy');
    expect(read).toHaveBeenCalledTimes(2);
    expect(read).toHaveBeenCalledWith('en');
  });

  it('重复访问同一语种时重新求值读取函数', () => {
    let count = 0;
    const text = localizedText(() => {
      count += 1;
      return `第 ${count} 次读取`;
    });

    expect(text.zh).toBe('第 1 次读取');
    expect(text.zh).toBe('第 2 次读取');
  });
});

describe('localizedAt 嵌套路径与缺失边界', () => {
  const domain = 'test-content-store-localized-at';
  const zhPack = {
    simple: '中文简单值',
    nested: {
      a: {
        b: '中文嵌套值',
      },
      nonString: 42,
      nil: null,
    },
  };
  const enPack = {
    simple: 'English simple value',
    nested: {
      a: {
        b: 'English nested value',
      },
    },
  };

  registerContent(domain, 'zh', zhPack);
  registerContent(domain, 'en', enPack);

  it('读取已注册键的顶层字段与嵌套路径', () => {
    const simple = localizedAt(domain, 'simple', '');
    expect(simple.zh).toBe('中文简单值');
    expect(simple.en).toBe('English simple value');

    const nested = localizedAt(domain, 'nested', 'a.b');
    expect(nested.zh).toBe('中文嵌套值');
    expect(nested.en).toBe('English nested value');
  });

  it('缺失键、缺失嵌套路径与未注册域均返回空串', () => {
    const missingKey = localizedAt(domain, 'missing-key', 'a.b');
    expect(missingKey.zh).toBe('');
    expect(missingKey.en).toBe('');

    const missingPath = localizedAt(domain, 'nested', 'a.missing');
    expect(missingPath.zh).toBe('');
    expect(missingPath.en).toBe('');

    const tooDeepPath = localizedAt(domain, 'nested', 'a.b.c');
    expect(tooDeepPath.zh).toBe('');
    expect(tooDeepPath.en).toBe('');

    const missingDomain = localizedAt('test-content-store-missing-domain', 'simple', '');
    expect(missingDomain.zh).toBe('');
    expect(missingDomain.en).toBe('');
  });

  it('未加载语种与非字符串终值回退为空串', () => {
    const partialDomain = 'test-content-store-partial-locale';
    registerContent(partialDomain, 'zh', { title: '仅有中文' });

    const partial = localizedAt(partialDomain, 'title', '');
    expect(partial.zh).toBe('仅有中文');
    expect(partial.en).toBe('');

    const nonString = localizedAt(domain, 'nested', 'nonString');
    expect(nonString.zh).toBe('');
    expect(nonString.en).toBe('');

    const nilValue = localizedAt(domain, 'nested', 'nil');
    expect(nilValue.zh).toBe('');
    expect(nilValue.en).toBe('');
  });
});
