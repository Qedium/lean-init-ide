import { buttonClass } from '../components/ui';
import { challengesMessagesFor } from '../i18n/challenges';
import { coreMessagesFor, type Locale } from '../i18n/core';
import { DEFAULT_LOCALE, pickLocalized } from '../i18n/locale-meta';
import { lessonMessagesFor, lessonsFor } from '../i18n/lessons';
import { nngMessagesFor } from '../i18n/nng';
import { localeHomePath, type Route } from './router';

export const BRAND = 'Lean Init IDE';
const EN_TITLE_MIN = 30;
const EN_TITLE_MAX = 60;
const ZH_TITLE_MAX = 60;
const EN_DESCRIPTION_SENTENCE_FLOOR = 50;
const EN_DESCRIPTION_MAX = 155;
const ZH_DESCRIPTION_MAX = 155;

/** 规范化空白并剥离行内/三连/未配对 Markdown 反引号，避免代码符号泄漏到搜索摘要与 JSON-LD。 */
const clean = (value: string): string => value.replace(/`+/g, '').replace(/\s+/g, ' ').trim();

/** 截断后去掉悬挂的冠词/介词，避免标题以 “the” 或 “in” 之类收尾。 */
const TRAILING_STOPWORD =
  /\s+(?:a|an|the|and|or|of|to|in|on|at|by|for|from|with|why|how|is|are|does|do|as|into|than|then|that|this|your)$/i;

const truncateWords = (value: string, max: number): string => {
  const cut = value.slice(0, max);
  const wordEnd = cut.lastIndexOf(' ');
  let result = (wordEnd > 0 ? cut.slice(0, wordEnd) : cut).replace(/[\s,;:·–—-]+$/u, '').trim();
  while (TRAILING_STOPWORD.test(result)) result = result.replace(TRAILING_STOPWORD, '').trim();
  return result;
};

/** 中文按总字符数（含英文术语与标点）在句读/分隔边界截断，避免半词截断。 */
const truncateZh = (value: string, max: number): string => {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const sentenceEnd = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('！'), cut.lastIndexOf('？'));
  if (sentenceEnd >= Math.floor(max * 0.5)) return cut.slice(0, sentenceEnd + 1).trim();
  const clauseEnd = Math.max(
    cut.lastIndexOf('；'),
    cut.lastIndexOf('，'),
    cut.lastIndexOf('：'),
    cut.lastIndexOf('·'),
    cut.lastIndexOf('、'),
    cut.lastIndexOf(' '),
  );
  const sliced = clauseEnd >= Math.floor(max * 0.5) ? cut.slice(0, clauseEnd) : cut;
  return sliced.replace(/[\s,;:，；：、·–—-]+$/u, '').trim();
};

/** 英文描述优先在句末截断，避免把句子切在半截。 */
const truncateEnglishDescription = (value: string, max: number): string => {
  const cut = value.slice(0, max);
  const sentenceEnd = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  if (sentenceEnd >= EN_DESCRIPTION_SENTENCE_FLOOR) return cut.slice(0, sentenceEnd + 1).trim();
  return truncateWords(cut, max);
};

const fitZhTitle = (base: string): string => {
  let title = clean(base);
  const suffix = ` · ${BRAND}`;
  if (!title.includes(BRAND) && title.length + suffix.length <= ZH_TITLE_MAX) {
    title = `${title}${suffix}`;
  }
  if (title.length > ZH_TITLE_MAX) title = truncateZh(title, ZH_TITLE_MAX);
  return title;
};

const fitEnTitle = (base: string): string => {
  let title = clean(base);
  const suffix = ` · ${BRAND}`;
  if (
    title.length < EN_TITLE_MIN &&
    !title.includes(BRAND) &&
    title.length + suffix.length <= EN_TITLE_MAX
  ) {
    title = `${title}${suffix}`;
  }
  if (title.length > EN_TITLE_MAX) title = truncateWords(title, EN_TITLE_MAX);
  return title;
};

const fitZhDescription = (base: string): string => {
  const description = clean(base);
  return description.length > ZH_DESCRIPTION_MAX
    ? truncateZh(description, ZH_DESCRIPTION_MAX)
    : description;
};

const fitEnDescription = (base: string): string => {
  const description = clean(base);
  return description.length > EN_DESCRIPTION_MAX
    ? truncateEnglishDescription(description, EN_DESCRIPTION_MAX)
    : description;
};

const TITLE_FITTERS: Partial<Record<Locale, (base: string) => string>> &
  Record<typeof DEFAULT_LOCALE, (base: string) => string> = {
  zh: fitZhTitle,
  en: fitEnTitle,
};

const DESCRIPTION_FITTERS: Partial<Record<Locale, (base: string) => string>> &
  Record<typeof DEFAULT_LOCALE, (base: string) => string> = {
  zh: fitZhDescription,
  en: fitEnDescription,
};

export const fitPageTitle = (locale: Locale, base: string): string =>
  pickLocalized(locale, TITLE_FITTERS)(base);

export const fitPageDescription = (locale: Locale, base: string): string =>
  pickLocalized(locale, DESCRIPTION_FITTERS)(base);

type StaticCorePage = Exclude<Route['page'], 'lesson' | 'game' | 'gameLevel' | 'notFound'>;

const CORE_BASE_TITLES: Partial<Record<Locale, Record<StaticCorePage, () => string>>> &
  Record<typeof DEFAULT_LOCALE, Record<StaticCorePage, () => string>> = {
  zh: {
    home: () => 'Lean 4 在线编译器与中文互动教程：纯 WebAssembly 零后端',
    playground: () => 'Lean 4 在线 Playground 编辑器：浏览器本地运行无需服务器',
    reference: () => 'Lean 4 策略与符号速查表：证明常用命令一览',
    privacy: () => '隐私说明：Lean 4 在线环境收集哪些匿名数据',
    challenges: () => 'Lean 4 趣味挑战：在证明游乐场里亲手通关经典数学题与未解猜想',
    challenge: () => 'Lean 4 趣味挑战：在证明游乐场里亲手通关经典数学题与未解猜想',
  },
  en: {
    home: () => `Lean 4.36 Online Compiler & Lessons | ${BRAND}`,
    playground: () => 'Lean 4 Playground Online · Zero-Backend WebAssembly IDE',
    reference: () => `Lean 4 tactics and symbols reference · ${BRAND}`,
    privacy: () => `Privacy notice · ${BRAND}`,
    challenges: () => `Lean 4 math challenges for beginners · ${BRAND}`,
    challenge: () => `Lean 4 math challenges for beginners · ${BRAND}`,
  },
};

/** 游戏关卡页标题的语种策略：默认语种附带品牌后缀，其余语种交给标题适配器补全。 */
const GAME_LEVEL_TITLE_TEMPLATES: Partial<Record<Locale, (base: string) => string>> &
  Record<typeof DEFAULT_LOCALE, (base: string) => string> = {
  zh: (base) => base,
  en: (base) => `${base} · ${BRAND}`,
};

export const gameLevelBaseTitle = (locale: Locale, title: string, tab: string): string =>
  pickLocalized(locale, GAME_LEVEL_TITLE_TEMPLATES)(`${title} · ${tab}`);

export const coreBaseTitle = (route: Route): string => {
  if (route.page === 'lesson') {
    const lessons = lessonsFor(route.locale);
    const title =
      (lessons.find((item) => item.slug === route.slug) ?? lessons[0])?.title ??
      lessonMessagesFor(route.locale).tocTitle;
    if (
      route.locale === DEFAULT_LOCALE &&
      !/\blean\b/i.test(title) &&
      title.length >= EN_TITLE_MIN
    ) {
      if (title.length + ' · Lean 4'.length <= EN_TITLE_MAX) return `${title} · Lean 4`;
      if (title.length + ' · Lean'.length <= EN_TITLE_MAX) return `${title} · Lean`;
    }
    return title;
  }
  if (route.page === 'game' || route.page === 'gameLevel') {
    return nngMessagesFor(route.locale).seoTitle;
  }
  if (route.page === 'notFound') {
    return coreMessagesFor(route.locale).notFound.title;
  }
  return pickLocalized(route.locale, CORE_BASE_TITLES)[route.page]();
};

export const coreBaseDescription = (route: Route): string => {
  const core = coreMessagesFor(route.locale);
  switch (route.page) {
    case 'home':
      return core.home.seoDescription;
    case 'game':
      return nngMessagesFor(route.locale).seoDescription;
    case 'playground':
      return core.playground.seoDescription;
    case 'lesson': {
      const lessons = lessonsFor(route.locale);
      const lesson = lessons.find((item) => item.slug === route.slug) ?? lessons[0];
      return lesson?.lead ?? core.home.lead;
    }
    case 'privacy':
      return core.privacy.intro;
    case 'reference':
      return core.reference.lead;
    case 'challenges':
      return challengesMessagesFor(route.locale).lead;
    case 'challenge':
    case 'gameLevel':
    case 'notFound':
      return core.home.lead;
  }
};

export const renderNotFound = (locale: Locale): string => {
  const t = coreMessagesFor(locale).notFound;
  return `
    <section class="max-w-[560px] py-12">
      <h1 class="mt-0 mb-3">${t.title}</h1>
      <p class="mt-0 mb-5 text-muted">${t.body}</p>
      <a class="${buttonClass}" href="${localeHomePath(locale)}">${t.cta}</a>
    </section>
  `;
};

/**
 * 浏览器运行时异步解析页面标题与描述：
 * 仅在访问 challenge / gameLevel 路由时动态导入完整题库与关卡表，避免把 400+ KB 数据打入主入口包。
 */
export const resolvePageMeta = async (
  route: Route,
): Promise<{ title: string; description: string }> => {
  if (route.page === 'challenge') {
    const { challengeBySlug, CHALLENGES } = await import('../challenges/challenges');
    const challenge = challengeBySlug(route.slug) ?? CHALLENGES[0]!;
    return {
      title: fitPageTitle(route.locale, challenge.title[route.locale]),
      description: fitPageDescription(route.locale, challenge.summary[route.locale]),
    };
  }
  if (route.page === 'gameLevel') {
    const { ALL_GAME_LEVELS, gameLevelBySlug } = await import('../games/game-registry');
    const level = gameLevelBySlug(route.slug) ?? ALL_GAME_LEVELS[0]!;
    const tabs = nngMessagesFor(route.locale).multiGame.tabs;
    const rawTitle = gameLevelBaseTitle(route.locale, level.title[route.locale], tabs[level.game]);
    return {
      title: fitPageTitle(route.locale, rawTitle),
      description: fitPageDescription(route.locale, level.story[route.locale]),
    };
  }
  return {
    title: fitPageTitle(route.locale, coreBaseTitle(route)),
    description: fitPageDescription(route.locale, coreBaseDescription(route)),
  };
};
