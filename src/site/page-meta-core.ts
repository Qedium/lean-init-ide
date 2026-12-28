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
const ZH_TITLE_MIN = 15;
const ZH_TITLE_MAX = 30;
const EN_DESCRIPTION_MIN = 110;
const EN_DESCRIPTION_MAX = 155;
const ZH_DESCRIPTION_MIN = 55;
const ZH_DESCRIPTION_MAX = 85;

const HAN = /\p{Script=Han}/u;

/** 中文标题按「汉字」计数；英文标题与描述按字符计数，和 Bing 站长工具的口径一致。 */
const hanCount = (value: string): number =>
  Array.from(value).filter((char) => HAN.test(char)).length;

const clean = (value: string): string => value.replace(/\s+/g, ' ').trim();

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

const truncateHan = (value: string, max: number): string => {
  let count = 0;
  let output = '';
  for (const char of value) {
    if (HAN.test(char)) {
      if (count >= max) break;
      count += 1;
    }
    output += char;
  }
  return output.replace(/[\s,;:，；：、·–—-]+$/u, '').trim();
};

/** 英文描述优先在句末截断，避免把句子切在半截。 */
const truncateEnglishDescription = (value: string, max: number): string => {
  const cut = value.slice(0, max);
  const sentenceEnd = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  if (sentenceEnd >= EN_DESCRIPTION_MIN) return cut.slice(0, sentenceEnd + 1).trim();
  return truncateWords(cut, max);
};

const EN_DESCRIPTION_CLAUSES = [
  ' Lean 4.36.0 runs as WebAssembly inside a Web Worker.',
  ' Init is built in, while Std and Batteries load on demand.',
  ' There is no backend, no install, and your code never leaves the browser.',
];

const EN_DESCRIPTION_FILLERS = [
  ' Lean 4 in your browser.',
  ' Runs entirely on the client.',
  ' No backend required.',
];

const ZH_DESCRIPTION_CLAUSES = [
  'Lean 4.36.0 在浏览器内以 WebAssembly 运行，代码不会上传到服务器。',
  'Init 已内置，Std 与 Batteries 可按需加载，无需安装工具链或后端。',
  '站点提供双语课程、速查表与在线编辑器，并在 GitHub 开源。',
];

const fitZhTitle = (base: string): string => {
  let title = clean(base);
  // 短标题补一层中文语义，保证至少 15 个汉字；品牌后缀不计入汉字数。
  if (hanCount(title) < ZH_TITLE_MIN) {
    title = `${title} · Lean 4 浏览器定理证明实践与自然数游戏入门`;
  }
  if (hanCount(title) > ZH_TITLE_MAX) title = truncateHan(title, ZH_TITLE_MAX);
  return title.includes(BRAND) ? title : `${title} · ${BRAND}`;
};

const fitEnTitle = (base: string): string => {
  let title = clean(base);
  if (title.length < EN_TITLE_MIN) {
    title = title.includes(BRAND) ? `${title} · Lean 4` : `${title} · ${BRAND}`;
  }
  if (title.length > EN_TITLE_MAX) title = truncateWords(title, EN_TITLE_MAX);
  if (title.length < EN_TITLE_MIN) title = `${title} · Lean 4`;
  return title;
};

const fitZhDescription = (base: string): string => {
  let description = clean(base);
  for (const clause of ZH_DESCRIPTION_CLAUSES) {
    if (hanCount(description) >= ZH_DESCRIPTION_MIN) break;
    description += clause;
  }
  if (hanCount(description) > ZH_DESCRIPTION_MAX) {
    description = truncateHan(description, ZH_DESCRIPTION_MAX);
  }
  return description;
};

const fitEnDescription = (base: string): string => {
  let description = clean(base);
  if (description.length > EN_DESCRIPTION_MAX) {
    description = truncateEnglishDescription(description, EN_DESCRIPTION_MAX);
  }
  for (const clause of EN_DESCRIPTION_CLAUSES) {
    if (description.length >= EN_DESCRIPTION_MIN) break;
    if (description.length + clause.length <= EN_DESCRIPTION_MAX) description += clause;
  }
  for (const filler of EN_DESCRIPTION_FILLERS) {
    if (description.length >= EN_DESCRIPTION_MIN) break;
    if (description.length + filler.length <= EN_DESCRIPTION_MAX) description += filler;
  }
  return description;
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
    default:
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
