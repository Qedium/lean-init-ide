import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCALE_CONTENT_REGISTRY } from '../locale-content';
import {
  createLocaleLoader,
  detectLocale,
  localeLoaderFor,
  readLocalePreference,
  rememberLocale,
  shouldLocalizeRoot,
} from './locale';

type StorageStub = {
  getItem: ReturnType<typeof vi.fn>;
  setItem: ReturnType<typeof vi.fn>;
};

const makeStorage = (overrides: Partial<StorageStub> = {}): StorageStub => ({
  getItem: vi.fn(() => null),
  setItem: vi.fn(),
  ...overrides,
});

const stubNavigator = (language: string, languages?: readonly string[]) => {
  vi.stubGlobal('navigator', languages === undefined ? { language } : { language, languages });
};

describe('createLocaleLoader', () => {
  it('同一 locale 首次加载后缓存结果并只调用一次 loader', async () => {
    const data = { label: 'English' };
    const enLoader = vi.fn(async () => data);
    const loader = createLocaleLoader<{ label: string }>(
      { en: enLoader },
      (locale) => `missing locale ${locale}`,
    );

    await expect(loader.load('en')).resolves.toBe(data);
    await expect(loader.load('en')).resolves.toBe(data);
    expect(enLoader).toHaveBeenCalledTimes(1);
    expect(loader.get('en')).toBe(data);
  });

  it('并发调用复用同一个 inflight Promise 并去重 loader 调用', async () => {
    let resolveLoader!: (value: { label: string }) => void;
    const pending = new Promise<{ label: string }>((resolve) => {
      resolveLoader = resolve;
    });
    const enLoader = vi.fn(() => pending);
    const loader = createLocaleLoader<{ label: string }>(
      { en: enLoader },
      (locale) => `missing locale ${locale}`,
    );

    const first = loader.load('en');
    const second = loader.load('en');
    expect(enLoader).toHaveBeenCalledTimes(1);

    const data = { label: 'English' };
    resolveLoader(data);
    const results = await Promise.all([first, second]);
    expect(results).toEqual([data, data]);
    expect(loader.get('en')).toBe(data);
    expect(enLoader).toHaveBeenCalledTimes(1);
  });

  it('未注册 locale 的 load 以 missingError 文案拒绝，get 同步抛错', async () => {
    const loader = createLocaleLoader<{ label: string }>(
      { en: async () => ({ label: 'English' }) },
      (locale) => `missing locale ${locale}`,
    );

    await expect(loader.load('zh')).rejects.toThrow('missing locale zh');
    expect(() => loader.get('zh')).toThrow('missing locale zh');
  });

  it('加载失败后清除 inflight 状态并允许重试成功', async () => {
    let attempt = 0;
    const enLoader = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) throw new Error('network down');
      return { label: 'Recovered' };
    });
    const loader = createLocaleLoader<{ label: string }>(
      { en: enLoader },
      (locale) => `missing locale ${locale}`,
    );

    await expect(loader.load('en')).rejects.toThrow('network down');
    expect(() => loader.get('en')).toThrow('missing locale en');

    await expect(loader.load('en')).resolves.toEqual({ label: 'Recovered' });
    expect(enLoader).toHaveBeenCalledTimes(2);
    expect(loader.get('en')).toEqual({ label: 'Recovered' });
  });
});

describe('localeLoaderFor', () => {
  it('按中央注册表为全部已注册语种派生同一域的懒加载器', () => {
    const loaders = localeLoaderFor('core');

    expect(Object.keys(loaders).sort()).toEqual(['en', 'zh']);
    expect(loaders.zh).toBe(LOCALE_CONTENT_REGISTRY.zh.core);
    expect(loaders.en).toBe(LOCALE_CONTENT_REGISTRY.en.core);
    expect(typeof loaders.zh).toBe('function');
    expect(typeof loaders.en).toBe('function');
  });
});

describe('readLocalePreference / rememberLocale', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', makeStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('读取合法偏好并忽略缺失或非法值', () => {
    const storage = makeStorage({ getItem: vi.fn(() => 'zh') });
    vi.stubGlobal('localStorage', storage);
    expect(readLocalePreference()).toBe('zh');
    expect(storage.getItem).toHaveBeenCalledWith('lean:locale');

    vi.stubGlobal('localStorage', makeStorage({ getItem: vi.fn(() => null) }));
    expect(readLocalePreference()).toBeNull();

    vi.stubGlobal('localStorage', makeStorage({ getItem: vi.fn(() => 'fr') }));
    expect(readLocalePreference()).toBeNull();

    vi.stubGlobal('localStorage', makeStorage({ getItem: vi.fn(() => ' zh ') }));
    expect(readLocalePreference()).toBeNull();
  });

  it('localStorage.getItem 抛异常时静默返回 null', () => {
    vi.stubGlobal(
      'localStorage',
      makeStorage({
        getItem: vi.fn(() => {
          throw new Error('storage blocked');
        }),
      }),
    );

    expect(() => readLocalePreference()).not.toThrow();
    expect(readLocalePreference()).toBeNull();
  });

  it('rememberLocale 写入 lean:locale 键，写入抛异常时静默忽略', () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);

    rememberLocale('en');
    expect(storage.setItem).toHaveBeenCalledWith('lean:locale', 'en');
    rememberLocale('zh');
    expect(storage.setItem).toHaveBeenLastCalledWith('lean:locale', 'zh');

    vi.stubGlobal(
      'localStorage',
      makeStorage({
        setItem: vi.fn(() => {
          throw new Error('quota exceeded');
        }),
      }),
    );
    expect(() => rememberLocale('zh')).not.toThrow();
  });
});

describe('detectLocale', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', makeStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('手动偏好优先于浏览器语言', () => {
    vi.stubGlobal('localStorage', makeStorage({ getItem: vi.fn(() => 'zh') }));
    stubNavigator('en-US', ['en-US']);

    expect(detectLocale()).toBe('zh');
  });

  it('按 LOCALES 顺序匹配浏览器语言列表', () => {
    stubNavigator('en-US', ['fr-FR', 'zh-CN']);
    expect(detectLocale()).toBe('zh');

    stubNavigator('en-US', ['en-GB']);
    expect(detectLocale()).toBe('en');

    stubNavigator('ZH-cn', ['zh-Hans-CN']);
    expect(detectLocale()).toBe('zh');
  });

  it('languages 缺失时回退 language，未匹配时返回默认 en', () => {
    stubNavigator('zh-CN');
    expect(detectLocale()).toBe('zh');

    stubNavigator('fr-FR');
    expect(detectLocale()).toBe('en');

    stubNavigator('de-DE', []);
    expect(detectLocale()).toBe('en');
  });

  it('非法存储偏好回退到浏览器语言检测', () => {
    vi.stubGlobal('localStorage', makeStorage({ getItem: vi.fn(() => 'xx') }));
    stubNavigator('zh-CN', ['zh-CN']);

    expect(detectLocale()).toBe('zh');
  });
});

describe('shouldLocalizeRoot', () => {
  const baseInput = {
    pathname: '/',
    savedLocale: null,
    webdriver: false,
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Firefox/130.0',
    languages: ['en-US'],
  } as const;

  it('无偏好时按浏览器语言决定中文首页跳转', () => {
    expect(shouldLocalizeRoot({ ...baseInput, languages: ['zh-CN', 'en-US'] })).toBe(true);
    expect(shouldLocalizeRoot({ ...baseInput, languages: ['ZH-tw'] })).toBe(true);
    expect(shouldLocalizeRoot({ ...baseInput, languages: ['en-US'] })).toBe(false);
    expect(shouldLocalizeRoot({ ...baseInput, languages: [] })).toBe(false);
    expect(shouldLocalizeRoot({ ...baseInput, languages: ['fr-FR', 'zh-CN'] })).toBe(true);
    expect(shouldLocalizeRoot({ ...baseInput, languages: ['fr-FR'] })).toBe(false);
  });

  it('显式保存 zh 偏好时跳转，显式保存默认 en 偏好时始终不跳转', () => {
    expect(shouldLocalizeRoot({ ...baseInput, savedLocale: 'zh', languages: ['en-US'] })).toBe(
      true,
    );
    expect(shouldLocalizeRoot({ ...baseInput, savedLocale: 'en', languages: ['zh-CN'] })).toBe(
      false,
    );
    expect(shouldLocalizeRoot({ ...baseInput, savedLocale: 'en', languages: [] })).toBe(false);
  });

  it('非根路径、自动化浏览器与爬虫 UA 均不触发跳转', () => {
    expect(shouldLocalizeRoot({ ...baseInput, pathname: '/lessons', languages: ['zh-CN'] })).toBe(
      false,
    );
    expect(shouldLocalizeRoot({ ...baseInput, webdriver: true, savedLocale: 'zh' })).toBe(false);
    expect(
      shouldLocalizeRoot({
        ...baseInput,
        userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        languages: ['zh-CN'],
      }),
    ).toBe(false);
    expect(
      shouldLocalizeRoot({
        ...baseInput,
        userAgent: 'Mozilla/5.0 (compatible; bingbot/2.0)',
        savedLocale: 'zh',
      }),
    ).toBe(false);
  });
});
