import './index.css';
import { applySourcePreference } from './runtime/asset-source';
import { isEmbedRequest } from './site/embed';
import { loadChallengesMessages } from './i18n/challenges';
import { loadChallengesContent } from './i18n/challenges-content';
import { loadGamesContent } from './i18n/games-content';
import {
  coreMessagesFor,
  detectLocale,
  loadCoreMessages,
  readLocalePreference,
  shouldLocalizeRoot,
} from './i18n/core';
import { loadLessonMessages, loadLessons } from './i18n/lessons';
import { loadNngMessages } from './i18n/nng';
import { showBootFallback } from './site/boot-fallback';
import { applyPageMeta } from './site/meta';
import { renderNotFound, resolvePageMeta } from './site/page-meta-core';
import { readCompleted, readProgress } from './site/progress';
import { canonicalRoutePath, resolveRoute, type Route } from './site/router';
import { initTelemetry, track } from './site/telemetry';
import { bindLayout, renderLayout, resolveSwitchHref } from './views/layout';
import { hydrateHome, renderHome } from './views/home';
import { renderPrivacy } from './views/privacy';

const app = document.querySelector<HTMLElement>('#app');

initTelemetry();
void applySourcePreference(location.search);

// 仅调试查询串暴露轻量资产校验函数，供无需 102MB 运行时的故障注入 E2E 使用。
if (new URLSearchParams(location.search).has('debug')) {
  void import('./runtime/fetch-verified-asset').then(({ fetchVerifiedAsset }) => {
    (
      window as unknown as { __fetchVerifiedAsset?: typeof fetchVerifiedAsset }
    ).__fetchVerifiedAsset = fetchVerifiedAsset;
  });
}

// 极简嵌入模式：只改展示层，不改变路由与数据加载；同时避免被搜索引擎当作独立页面收录。
if (isEmbedRequest(location.search)) {
  document.documentElement.dataset.embed = 'true';
  const robots = document.createElement('meta');
  robots.name = 'robots';
  robots.content = 'noindex, nofollow';
  document.head.append(robots);
}

const loadRouteMessages = (route: Route): Promise<unknown> => {
  const tasks: Promise<unknown>[] = [loadCoreMessages(route.locale)];
  switch (route.page) {
    case 'home':
      tasks.push(loadLessonMessages(route.locale));
      break;
    case 'lesson':
      tasks.push(loadLessonMessages(route.locale), loadLessons(route.locale));
      break;
    case 'challenges':
    case 'challenge':
      tasks.push(loadChallengesMessages(route.locale), loadChallengesContent(route.locale));
      break;
    case 'game':
    case 'gameLevel':
      tasks.push(loadNngMessages(route.locale), loadGamesContent(route.locale));
      break;
    case 'playground':
      if (new URLSearchParams(location.search).has('challenge')) {
        tasks.push(loadChallengesMessages(route.locale), loadChallengesContent(route.locale));
      }
      break;
    default:
      break;
  }
  return Promise.all(tasks);
};

const boot = async (route: Route, root: HTMLElement) => {
  await loadRouteMessages(route);
  const meta = await resolvePageMeta(route);
  document.title = meta.title;
  applyPageMeta(document, {
    locale: route.locale,
    // 404 保留真实地址；其余路由使用规范路径（英文首页固定为 `/`）。
    pathname: route.page === 'notFound' ? location.pathname : canonicalRoutePath(route),
    title: meta.title,
    description: meta.description,
  });
  document.body.dataset.page = route.page === 'playground' ? 'playground' : 'content';
  track('boot', { page: route.page, locale: route.locale });

  const ssgPath = document.head.querySelector<HTMLMetaElement>('meta[name="lean-ssg"]')?.content;
  const canHydrate = Boolean(
    route.page !== 'notFound' && ssgPath && ssgPath === canonicalRoutePath(route),
  );

  if (canHydrate) {
    // SSG 已预先渲染首屏 DOM，这里只原地补充交互状态，避免替换 #app 导致 LCP 延后或布局抖动。
    if (location.search || location.hash) {
      const langSwitch = root.querySelector<HTMLAnchorElement>('#lang-switch');
      if (langSwitch) {
        langSwitch.href = resolveSwitchHref(location, route.locale);
      }
    }
    bindLayout(root, route.locale);
    switch (route.page) {
      case 'home':
        hydrateHome(root, route.locale, readProgress(), readCompleted());
        break;
      case 'lesson': {
        const { bindLesson } = await import('./views/lesson');
        bindLesson(root, route.locale, route.slug);
        break;
      }
      case 'playground': {
        const { mountPlayground } = await import('./views/playground');
        await mountPlayground(root, route.locale);
        break;
      }
      case 'challenge': {
        const { mountChallenge } = await import('./views/challenge');
        await mountChallenge(root, route.locale, route.slug);
        break;
      }
      case 'challenges': {
        const { mountChallenges } = await import('./views/challenge');
        mountChallenges(root, route.locale);
        break;
      }
      case 'game': {
        const { mountGameHub } = await import('./views/nng');
        mountGameHub(root, route.locale);
        break;
      }
      case 'gameLevel': {
        const { mountGameLevel } = await import('./views/nng');
        await mountGameLevel(root, route.locale, route.slug);
        break;
      }
      case 'reference': {
        const { mountReference } = await import('./views/reference');
        mountReference(root, route.locale);
        break;
      }
      default:
        break;
    }
    return;
  }

  let content: string;
  let mount: (() => void | Promise<void>) | undefined;

  switch (route.page) {
    case 'lesson': {
      const { renderLesson, bindLesson } = await import('./views/lesson');
      content = renderLesson(route.locale, route.slug);
      mount = () => bindLesson(root, route.locale, route.slug);
      break;
    }
    case 'playground': {
      const { renderPlayground, mountPlayground } = await import('./views/playground');
      content = renderPlayground(route.locale);
      mount = () => mountPlayground(root, route.locale);
      break;
    }
    case 'privacy':
      content = renderPrivacy(route.locale);
      break;
    case 'reference': {
      const { renderReference, mountReference } = await import('./views/reference');
      content = renderReference(route.locale);
      mount = () => mountReference(root, route.locale);
      break;
    }
    case 'challenges': {
      const { renderChallenges, mountChallenges } = await import('./views/challenge');
      content = renderChallenges(route.locale);
      mount = () => mountChallenges(root, route.locale);
      break;
    }
    case 'challenge': {
      const { renderChallenge, mountChallenge } = await import('./views/challenge');
      content = renderChallenge(route.locale, route.slug);
      mount = () => mountChallenge(root, route.locale, route.slug);
      break;
    }
    case 'game': {
      const { renderGameHub, mountGameHub } = await import('./views/nng');
      content = renderGameHub(route.locale);
      mount = () => mountGameHub(root, route.locale);
      break;
    }
    case 'gameLevel': {
      const { renderGameLevel, mountGameLevel } = await import('./views/nng');
      content = renderGameLevel(route.locale, route.slug);
      mount = () => mountGameLevel(root, route.locale, route.slug);
      break;
    }
    case 'notFound':
      content = renderNotFound(route.locale);
      break;
    default: {
      const visited = readProgress();
      const completed = readCompleted();
      content = renderHome(route.locale, visited, completed);
      mount = () => hydrateHome(root, route.locale, visited, completed);
    }
  }

  root.innerHTML = renderLayout(
    route.locale,
    route.page === 'notFound' ? 'home' : route.page,
    content,
  );
  bindLayout(root, route.locale);
  await mount?.();
};

const fallbackLocale = detectLocale();
let resolution = resolveRoute(location.pathname, fallbackLocale);

// 用 history.replaceState 原地规范化 URL，避免再发一次整页 HTML 请求增加 TTFB。
if (resolution.kind === 'redirect') {
  history.replaceState(null, '', `${resolution.path}${location.search}${location.hash}`);
  resolution = resolveRoute(location.pathname, fallbackLocale);
}

// 静态层始终输出英文首页给爬虫；真实中文用户且未手动选过语言时，
// 在客户端静默切到 /zh/，保留地址里的查询串与锚点。
if (
  shouldLocalizeRoot({
    pathname: location.pathname,
    savedLocale: readLocalePreference(),
    webdriver: navigator.webdriver === true,
    userAgent: navigator.userAgent,
    languages: navigator.languages?.length ? navigator.languages : [navigator.language],
  })
) {
  history.replaceState(null, '', `/zh/${location.search}${location.hash}`);
  resolution = resolveRoute(location.pathname, fallbackLocale);
}

if (resolution.kind === 'route' && app) {
  const route = resolution.route;
  void boot(route, app).catch((error: unknown) => {
    let messages: ReturnType<typeof coreMessagesFor>['playground'] | undefined;
    try {
      messages = coreMessagesFor(route.locale).playground;
    } catch {
      messages = undefined;
    }
    showBootFallback(app, route.locale, error, messages ? { messages } : {});
  });
}
