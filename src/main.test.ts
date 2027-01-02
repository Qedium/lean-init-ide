import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CoreMessages, Locale } from './i18n/core';
import type { Route } from './site/router';

type MainTestWindow = Window & {
  __fetchVerifiedAsset?: unknown;
};

const mocks = vi.hoisted(() => ({
  coreMessagesError: null as Error | null,
  corePlaygroundMessages: {
    zh: { bootFailureTitle: '页面启动失败', reloadPage: '刷新页面' },
    en: { bootFailureTitle: 'Page failed to start', reloadPage: 'Refresh page' },
  } as Record<Locale, Partial<CoreMessages['playground']>>,
  applySourcePreference: vi.fn(),
  fetchVerifiedAsset: vi.fn(),
  preloadRouteContent: vi.fn(async () => undefined),
  showBootFallback: vi.fn(),
  applyPageMeta: vi.fn(),
  resolvePageMeta: vi.fn(async (route: Route) => ({
    title: `Title:${route.locale}:${route.page}:${route.slug ?? ''}`,
    description: `Desc:${route.locale}:${route.page}`,
  })),
  renderNotFound: vi.fn(
    (locale: Locale) => `<div data-view="notFound" data-locale="${locale}">404</div>`,
  ),
  readProgress: vi.fn(() => new Set<string>(['what-is-lean'])),
  readCompleted: vi.fn(() => new Set<string>(['first-proof'])),
  initTelemetry: vi.fn(),
  track: vi.fn(),
  renderLayout: vi.fn(
    (locale: Locale, page: string, content: string) =>
      `<div data-layout="${page}" data-locale="${locale}">${content}</div>`,
  ),
  bindLayout: vi.fn(),
  resolveSwitchHref: vi.fn(
    (loc: Location, locale: Locale) =>
      `/${locale === 'zh' ? 'en' : 'zh'}/switched${loc.search}${loc.hash}`,
  ),
  renderHome: vi.fn((locale: Locale) => `<div data-view="home" data-locale="${locale}"></div>`),
  hydrateHome: vi.fn(),
  renderPrivacy: vi.fn(
    (locale: Locale) => `<div data-view="privacy" data-locale="${locale}"></div>`,
  ),
  renderLesson: vi.fn(
    (locale: Locale, slug?: string) =>
      `<div data-view="lesson" data-locale="${locale}" data-slug="${slug ?? ''}"></div>`,
  ),
  bindLesson: vi.fn(),
  renderPlayground: vi.fn(
    (locale: Locale) => `<div data-view="playground" data-locale="${locale}"></div>`,
  ),
  mountPlayground: vi.fn(async () => undefined),
  renderChallenges: vi.fn(
    (locale: Locale) => `<div data-view="challenges" data-locale="${locale}"></div>`,
  ),
  mountChallenges: vi.fn(),
  renderChallenge: vi.fn(
    (locale: Locale, slug?: string) =>
      `<div data-view="challenge" data-locale="${locale}" data-slug="${slug ?? ''}"></div>`,
  ),
  mountChallenge: vi.fn(async () => undefined),
  renderGameHub: vi.fn((locale: Locale) => `<div data-view="game" data-locale="${locale}"></div>`),
  mountGameHub: vi.fn(),
  renderGameLevel: vi.fn(
    (locale: Locale, slug?: string) =>
      `<div data-view="gameLevel" data-locale="${locale}" data-slug="${slug ?? ''}"></div>`,
  ),
  mountGameLevel: vi.fn(async () => undefined),
  renderReference: vi.fn(
    (locale: Locale) => `<div data-view="reference" data-locale="${locale}"></div>`,
  ),
  mountReference: vi.fn(),
}));

vi.mock('./index.css', () => ({}));
vi.mock('./runtime/asset-source', () => ({
  applySourcePreference: mocks.applySourcePreference,
}));
vi.mock('./runtime/fetch-verified-asset', () => ({
  fetchVerifiedAsset: mocks.fetchVerifiedAsset,
}));
vi.mock('./i18n/route-preload', () => ({
  preloadRouteContent: mocks.preloadRouteContent,
}));
vi.mock('./i18n/core', async () => {
  const actual = await vi.importActual<typeof import('./i18n/core')>('./i18n/core');
  return {
    ...actual,
    coreMessagesFor: (locale: Locale): CoreMessages => {
      if (mocks.coreMessagesError) throw mocks.coreMessagesError;
      return { playground: mocks.corePlaygroundMessages[locale] } as CoreMessages;
    },
  };
});
vi.mock('./site/boot-fallback', () => ({
  showBootFallback: mocks.showBootFallback,
}));
vi.mock('./site/meta', () => ({
  applyPageMeta: mocks.applyPageMeta,
}));
vi.mock('./site/page-meta-core', () => ({
  renderNotFound: mocks.renderNotFound,
  resolvePageMeta: mocks.resolvePageMeta,
}));
vi.mock('./site/progress', () => ({
  readProgress: mocks.readProgress,
  readCompleted: mocks.readCompleted,
}));
vi.mock('./site/telemetry', () => ({
  initTelemetry: mocks.initTelemetry,
  track: mocks.track,
}));
vi.mock('./views/layout', () => ({
  bindLayout: mocks.bindLayout,
  renderLayout: mocks.renderLayout,
  resolveSwitchHref: mocks.resolveSwitchHref,
}));
vi.mock('./views/home', () => ({
  hydrateHome: mocks.hydrateHome,
  renderHome: mocks.renderHome,
}));
vi.mock('./views/privacy', () => ({
  renderPrivacy: mocks.renderPrivacy,
}));
vi.mock('./views/lesson', () => ({
  renderLesson: mocks.renderLesson,
  bindLesson: mocks.bindLesson,
}));
vi.mock('./views/playground', () => ({
  renderPlayground: mocks.renderPlayground,
  mountPlayground: mocks.mountPlayground,
}));
vi.mock('./views/challenge', () => ({
  renderChallenges: mocks.renderChallenges,
  mountChallenges: mocks.mountChallenges,
  renderChallenge: mocks.renderChallenge,
  mountChallenge: mocks.mountChallenge,
}));
vi.mock('./views/nng', () => ({
  renderGameHub: mocks.renderGameHub,
  mountGameHub: mocks.mountGameHub,
  renderGameLevel: mocks.renderGameLevel,
  mountGameLevel: mocks.mountGameLevel,
}));
vi.mock('./views/reference', () => ({
  renderReference: mocks.renderReference,
  mountReference: mocks.mountReference,
}));

const originalLanguagesDescriptor = Object.getOwnPropertyDescriptor(navigator, 'languages');
const originalLanguageDescriptor = Object.getOwnPropertyDescriptor(navigator, 'language');
const originalUserAgentDescriptor = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
const originalWebdriverDescriptor = Object.getOwnPropertyDescriptor(navigator, 'webdriver');

const restoreDescriptor = (key: keyof Navigator, descriptor: PropertyDescriptor | undefined) => {
  if (descriptor) {
    Object.defineProperty(navigator, key, descriptor);
  } else {
    delete (navigator as unknown as Record<string, unknown>)[key];
  }
};

const stubNavigator = (options: {
  languages?: readonly string[];
  language?: string;
  userAgent?: string;
  webdriver?: boolean;
}) => {
  if ('languages' in options) {
    Object.defineProperty(navigator, 'languages', {
      configurable: true,
      value: options.languages,
    });
  }
  if ('language' in options) {
    Object.defineProperty(navigator, 'language', {
      configurable: true,
      value: options.language,
    });
  }
  if ('userAgent' in options) {
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: options.userAgent,
    });
  }
  if ('webdriver' in options) {
    Object.defineProperty(navigator, 'webdriver', {
      configurable: true,
      value: options.webdriver,
    });
  }
};

const flushBoot = async () => {
  await Promise.resolve();
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
};

const loadMain = async (
  url: string,
  options: { mountRoot?: boolean; ssgPath?: string; initialHtml?: string } = {},
) => {
  const { mountRoot = true, ssgPath, initialHtml = '' } = options;
  history.replaceState(null, '', url);
  document.head.innerHTML = ssgPath ? `<meta name="lean-ssg" content="${ssgPath}">` : '';
  document.body.innerHTML = mountRoot ? `<div id="app">${initialHtml}</div>` : '';
  delete document.body.dataset.page;
  delete document.documentElement.dataset.embed;
  delete (window as MainTestWindow).__fetchVerifiedAsset;

  vi.resetModules();
  await import('./main');
  await flushBoot();
  return document.querySelector<HTMLElement>('#app');
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.coreMessagesError = null;
  mocks.preloadRouteContent.mockResolvedValue(undefined);
  mocks.resolvePageMeta.mockImplementation(async (route: Route) => ({
    title: `Title:${route.locale}:${route.page}:${route.slug ?? ''}`,
    description: `Desc:${route.locale}:${route.page}`,
  }));
  mocks.mountPlayground.mockResolvedValue(undefined);
  mocks.mountChallenge.mockResolvedValue(undefined);
  mocks.mountGameLevel.mockResolvedValue(undefined);
  stubNavigator({
    languages: ['en-US', 'en'],
    language: 'en-US',
    userAgent: 'Mozilla/5.0 TestBrowser',
    webdriver: false,
  });
});

afterEach(() => {
  restoreDescriptor('languages', originalLanguagesDescriptor);
  restoreDescriptor('language', originalLanguageDescriptor);
  restoreDescriptor('userAgent', originalUserAgentDescriptor);
  restoreDescriptor('webdriver', originalWebdriverDescriptor);
  delete document.documentElement.dataset.embed;
  delete document.body.dataset.page;
  delete (window as MainTestWindow).__fetchVerifiedAsset;
});

describe('startup side effects', () => {
  it('initializes telemetry and applies asset source preference from search params', async () => {
    await loadMain('/en/playground?source=mirror');

    expect(mocks.initTelemetry).toHaveBeenCalledTimes(1);
    expect(mocks.applySourcePreference).toHaveBeenCalledWith('?source=mirror');
  });

  it('exposes __fetchVerifiedAsset only when the debug query flag is present', async () => {
    await loadMain('/zh/');
    expect((window as MainTestWindow).__fetchVerifiedAsset).toBeUndefined();

    await loadMain('/zh/?debug=1');
    expect((window as MainTestWindow).__fetchVerifiedAsset).toBe(mocks.fetchVerifiedAsset);
  });

  it('enables embed mode and inserts noindex meta for embed requests', async () => {
    await loadMain('/en/playground?embed=1');

    expect(document.documentElement.dataset.embed).toBe('true');
    const robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    expect(robots?.content).toBe('noindex, nofollow');
  });

  it('leaves embed attributes unset for normal page loads', async () => {
    await loadMain('/en/playground');

    expect(document.documentElement.dataset.embed).toBeUndefined();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });

  it('skips booting when the #app root element is absent', async () => {
    await loadMain('/zh/', { mountRoot: false });

    expect(mocks.preloadRouteContent).not.toHaveBeenCalled();
    expect(mocks.renderLayout).not.toHaveBeenCalled();
    expect(mocks.showBootFallback).not.toHaveBeenCalled();
  });
});

describe('route normalization and locale fallback', () => {
  it('redirects bare paths using detected browser language and preserves query and hash', async () => {
    stubNavigator({ languages: ['zh-CN', 'en-US'], language: 'zh-CN' });

    await loadMain('/learn/first-proof?tab=goal#step-2');

    expect(location.pathname).toBe('/zh/learn/first-proof');
    expect(location.search).toBe('?tab=goal');
    expect(location.hash).toBe('#step-2');
    expect(mocks.bindLesson).toHaveBeenCalledWith(expect.any(HTMLElement), 'zh', 'first-proof');
  });

  it('falls back to navigator.language when navigator.languages is empty', async () => {
    stubNavigator({ languages: [], language: 'zh-TW' });

    await loadMain('/reference');

    expect(location.pathname).toBe('/zh/reference');
    expect(mocks.mountReference).toHaveBeenCalledWith(expect.any(HTMLElement), 'zh');
  });

  it('prefers saved locale preference over browser languages when redirecting bare paths', async () => {
    localStorage.setItem('lean:locale', 'en');
    stubNavigator({ languages: ['zh-CN'], language: 'zh-CN' });

    await loadMain('/playground?challenge=add-comm');

    expect(location.pathname).toBe('/en/playground');
    expect(location.search).toBe('?challenge=add-comm');
    expect(mocks.preloadRouteContent).toHaveBeenCalledWith('en', 'playground', {
      hasChallengeQuery: true,
    });
  });

  it('normalizes legacy /en/ home and bare /zh/learn routes without dropping search or hash', async () => {
    await loadMain('/en/?ref=nav#top');
    expect(location.pathname).toBe('/');
    expect(location.search).toBe('?ref=nav');
    expect(location.hash).toBe('#top');
    expect(mocks.renderHome).toHaveBeenCalledWith('en', expect.any(Set), expect.any(Set));

    await loadMain('/zh/learn?from=menu#intro');
    expect(location.pathname).toBe('/zh/learn/what-is-lean');
    expect(location.search).toBe('?from=menu');
    expect(location.hash).toBe('#intro');
    expect(mocks.renderLesson).toHaveBeenCalledWith('zh', 'what-is-lean');
  });

  it('silently localizes root path to /zh/ for human Chinese-language visitors without saved preference', async () => {
    stubNavigator({
      languages: ['zh-CN'],
      language: 'zh-CN',
      userAgent: 'Mozilla/5.0 Chrome/130.0',
      webdriver: false,
    });

    await loadMain('/?utm=test#hero');

    expect(location.pathname).toBe('/zh/');
    expect(location.search).toBe('?utm=test');
    expect(location.hash).toBe('#hero');
    expect(mocks.renderHome).toHaveBeenCalledWith('zh', expect.any(Set), expect.any(Set));
  });

  it('keeps root path on English when user chose English, runs under webdriver, or uses a crawler UA', async () => {
    localStorage.setItem('lean:locale', 'en');
    stubNavigator({ languages: ['zh-CN'], language: 'zh-CN' });
    await loadMain('/');
    expect(location.pathname).toBe('/');
    expect(mocks.renderHome).toHaveBeenLastCalledWith('en', expect.any(Set), expect.any(Set));

    localStorage.clear();
    stubNavigator({ languages: ['zh-CN'], language: 'zh-CN', webdriver: true });
    await loadMain('/');
    expect(location.pathname).toBe('/');
    expect(mocks.renderHome).toHaveBeenLastCalledWith('en', expect.any(Set), expect.any(Set));

    stubNavigator({
      languages: ['zh-CN'],
      language: 'zh-CN',
      webdriver: false,
      userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1)',
    });
    await loadMain('/');
    expect(location.pathname).toBe('/');
    expect(mocks.renderHome).toHaveBeenLastCalledWith('en', expect.any(Set), expect.any(Set));
  });

  it('keeps root path on English when browser languages are non-Chinese', async () => {
    stubNavigator({ languages: [], language: 'en-GB' });

    await loadMain('/');

    expect(location.pathname).toBe('/');
    expect(mocks.renderHome).toHaveBeenCalledWith('en', expect.any(Set), expect.any(Set));
  });
});

describe('client view rendering and metadata', () => {
  it('renders and hydrates the home view with progress state and page metadata', async () => {
    const app = await loadMain('/');

    expect(mocks.preloadRouteContent).toHaveBeenCalledWith('en', 'home', {
      hasChallengeQuery: false,
    });
    expect(mocks.applyPageMeta).toHaveBeenCalledWith(document, {
      locale: 'en',
      pathname: '/',
      title: 'Title:en:home:',
      description: 'Desc:en:home',
    });
    expect(document.title).toBe('Title:en:home:');
    expect(document.body.dataset.page).toBe('content');
    expect(mocks.track).toHaveBeenCalledWith('boot', { page: 'home', locale: 'en' });
    expect(mocks.renderLayout).toHaveBeenCalledWith(
      'en',
      'home',
      '<div data-view="home" data-locale="en"></div>',
    );
    expect(mocks.bindLayout).toHaveBeenCalledWith(app, 'en');
    expect(mocks.hydrateHome).toHaveBeenCalledWith(
      app,
      'en',
      new Set(['what-is-lean']),
      new Set(['first-proof']),
    );
  });

  it('renders and mounts lesson, playground, reference, and privacy routes', async () => {
    let app = await loadMain('/zh/learn/induction');
    expect(mocks.renderLesson).toHaveBeenCalledWith('zh', 'induction');
    expect(mocks.bindLesson).toHaveBeenCalledWith(app, 'zh', 'induction');
    expect(document.body.dataset.page).toBe('content');

    app = await loadMain('/en/playground');
    expect(mocks.renderPlayground).toHaveBeenCalledWith('en');
    expect(mocks.mountPlayground).toHaveBeenCalledWith(app, 'en');
    expect(document.body.dataset.page).toBe('playground');

    app = await loadMain('/zh/reference');
    expect(mocks.renderReference).toHaveBeenCalledWith('zh');
    expect(mocks.mountReference).toHaveBeenCalledWith(app, 'zh');

    await loadMain('/en/privacy');
    expect(mocks.renderPrivacy).toHaveBeenCalledWith('en');
    expect(mocks.renderLayout).toHaveBeenLastCalledWith(
      'en',
      'privacy',
      '<div data-view="privacy" data-locale="en"></div>',
    );
  });

  it('renders and mounts challenges index, challenge detail, game hub, and game level routes', async () => {
    let app = await loadMain('/zh/challenges');
    expect(mocks.renderChallenges).toHaveBeenCalledWith('zh');
    expect(mocks.mountChallenges).toHaveBeenCalledWith(app, 'zh');

    app = await loadMain('/en/challenges/even-plus-even');
    expect(mocks.renderChallenge).toHaveBeenCalledWith('en', 'even-plus-even');
    expect(mocks.mountChallenge).toHaveBeenCalledWith(app, 'en', 'even-plus-even');

    app = await loadMain('/zh/game');
    expect(mocks.renderGameHub).toHaveBeenCalledWith('zh');
    expect(mocks.mountGameHub).toHaveBeenCalledWith(app, 'zh');

    app = await loadMain('/en/game/tutorial-1');
    expect(mocks.renderGameLevel).toHaveBeenCalledWith('en', 'tutorial-1');
    expect(mocks.mountGameLevel).toHaveBeenCalledWith(app, 'en', 'tutorial-1');
  });

  it('renders notFound view for unknown localized paths while preserving the requested pathname in metadata', async () => {
    await loadMain('/zh/does-not-exist');

    expect(mocks.applyPageMeta).toHaveBeenCalledWith(document, {
      locale: 'zh',
      pathname: '/zh/does-not-exist',
      title: 'Title:zh:notFound:',
      description: 'Desc:zh:notFound',
    });
    expect(mocks.renderNotFound).toHaveBeenCalledWith('zh');
    expect(mocks.renderLayout).toHaveBeenCalledWith(
      'zh',
      'home',
      '<div data-view="notFound" data-locale="zh">404</div>',
    );
  });
});

describe('SSG hydration', () => {
  it('hydrates matching SSG markup in place without replacing #app and refreshes #lang-switch when search or hash is present', async () => {
    const app = await loadMain('/zh/playground?source=mirror#editor', {
      ssgPath: '/zh/playground',
      initialHtml: '<a id="lang-switch" href="/en/playground">EN</a><main data-ssg="true"></main>',
    });

    expect(mocks.renderLayout).not.toHaveBeenCalled();
    expect(mocks.renderPlayground).not.toHaveBeenCalled();
    expect(app?.querySelector('main[data-ssg="true"]')).not.toBeNull();
    expect(mocks.resolveSwitchHref).toHaveBeenCalledWith(location, 'zh');
    expect(app?.querySelector<HTMLAnchorElement>('#lang-switch')?.getAttribute('href')).toBe(
      '/en/switched?source=mirror#editor',
    );
    expect(mocks.bindLayout).toHaveBeenCalledWith(app, 'zh');
    expect(mocks.mountPlayground).toHaveBeenCalledWith(app, 'zh');
  });

  it('skips rewriting #lang-switch when there is no search or hash, or when the link is missing', async () => {
    await loadMain('/en/', {
      ssgPath: '/',
      initialHtml: '<a id="lang-switch" href="/zh/">ZH</a>',
    });
    expect(mocks.resolveSwitchHref).not.toHaveBeenCalled();
    expect(mocks.hydrateHome).toHaveBeenCalledTimes(1);

    await loadMain('/en/?foo=bar', {
      ssgPath: '/',
      initialHtml: '<main>no switch</main>',
    });
    expect(mocks.resolveSwitchHref).not.toHaveBeenCalled();
    expect(mocks.hydrateHome).toHaveBeenCalledTimes(2);
  });

  it('binds interactive handlers for each hydrated route type', async () => {
    await loadMain('/zh/learn/induction', { ssgPath: '/zh/learn/induction' });
    expect(mocks.bindLesson).toHaveBeenCalledWith(expect.any(HTMLElement), 'zh', 'induction');

    await loadMain('/en/challenges/even-plus-even', { ssgPath: '/en/challenges/even-plus-even' });
    expect(mocks.mountChallenge).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      'en',
      'even-plus-even',
    );

    await loadMain('/zh/challenges', { ssgPath: '/zh/challenges' });
    expect(mocks.mountChallenges).toHaveBeenCalledWith(expect.any(HTMLElement), 'zh');

    await loadMain('/en/game', { ssgPath: '/en/game' });
    expect(mocks.mountGameHub).toHaveBeenCalledWith(expect.any(HTMLElement), 'en');

    await loadMain('/zh/game/tutorial-1', { ssgPath: '/zh/game/tutorial-1' });
    expect(mocks.mountGameLevel).toHaveBeenCalledWith(expect.any(HTMLElement), 'zh', 'tutorial-1');

    await loadMain('/en/reference', { ssgPath: '/en/reference' });
    expect(mocks.mountReference).toHaveBeenCalledWith(expect.any(HTMLElement), 'en');

    await loadMain('/zh/privacy', { ssgPath: '/zh/privacy' });
    expect(mocks.renderLayout).not.toHaveBeenCalled();
    expect(mocks.bindLayout).toHaveBeenLastCalledWith(expect.any(HTMLElement), 'zh');
  });

  it('falls back to client rendering when lean-ssg meta does not match or route is notFound', async () => {
    await loadMain('/en/reference', { ssgPath: '/en/playground' });
    expect(mocks.renderLayout).toHaveBeenCalledTimes(1);
    expect(mocks.renderReference).toHaveBeenCalledWith('en');

    await loadMain('/en/unknown-route', { ssgPath: '/' });
    expect(mocks.renderLayout).toHaveBeenCalledTimes(2);
    expect(mocks.renderNotFound).toHaveBeenCalledWith('en');
  });
});

describe('boot error resilience', () => {
  it('shows localized boot fallback when route preload fails', async () => {
    const failure = new Error('chunk load failed');
    mocks.preloadRouteContent.mockRejectedValueOnce(failure);

    const app = await loadMain('/zh/playground');

    expect(mocks.showBootFallback).toHaveBeenCalledWith(app, 'zh', failure, {
      messages: mocks.corePlaygroundMessages.zh,
    });
  });

  it('shows localized boot fallback when view mount rejects', async () => {
    const failure = new Error('mount exploded');
    mocks.mountPlayground.mockRejectedValueOnce(failure);

    const app = await loadMain('/en/playground');

    expect(mocks.showBootFallback).toHaveBeenCalledWith(app, 'en', failure, {
      messages: mocks.corePlaygroundMessages.en,
    });
  });

  it('shows boot fallback with empty options when coreMessagesFor throws', async () => {
    const failure = new Error('meta failed');
    mocks.resolvePageMeta.mockRejectedValueOnce(failure);
    mocks.coreMessagesError = new Error('i18n not loaded');

    const app = await loadMain('/en/reference');

    expect(mocks.showBootFallback).toHaveBeenCalledWith(app, 'en', failure, {});
  });
});
