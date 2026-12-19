/**
 * 趣味数学挑战的结构元数据与路由辅助。
 *
 * 题目 slug、模式、判题契约与出招卡动作留在本文件；双语标题、题干、骨架/解法与出招卡文案
 * 已迁移到 `src/i18n/challenges-content/{zh,en}.ts`，按当前语种懒加载。
 * 骨架与解法中的证明代码在中英文之间保持一致，只有「--」注释按语言翻译。
 *
 * 约束：所有代码只使用 Lean 4.36.0 `Init`，不得引入 Mathlib / Lake / Std。
 */
import type { ChallengeMode } from '../lean/exercise';
import { localizedAt } from '../i18n/content-store';
import { isZhLocale } from '../i18n/locale-meta';
import type { Locale } from '../i18n/core';
import type { LocalizedText } from '../i18n/core/types';
import { loadChallengesContent } from '../i18n/challenges-content';

export type { LocalizedText } from '../i18n/core/types';

if (typeof window === 'undefined') {
  await Promise.all([loadChallengesContent('zh'), loadChallengesContent('en')]);
}

export type ChallengeTactic = {
  /** 出招卡上显示的文案（中英文随界面切换）。 */
  label: LocalizedText;
  /** 点击后写入编辑器的完整 Lean 代码（双语注释随语言切换）。 */
  insert: LocalizedText;
  /**
   * 出招方式：
   * - `set-code`：整段替换编辑器代码（本数据源默认使用，保证一次点击就能独立编译）；
   * - `replace-sorry`：只把第一个未注释的 `sorry` 换成 `insert`，
   *   若已经没有 sorry，则替换最后一条定理的证明部分。
   */
  action?: 'replace-sorry' | 'set-code';
  /** 给零基础用户的一句话解释：这张卡在做什么。 */
  description: LocalizedText;
};

export type ChallengeBountySlots = {
  bronze: string;
  silver: string;
  legend: string;
};

/** 真假审判庭的两套独立立场模板，避免把两个带 sorry 的候选塞进同一块编辑器。 */
export type ChallengeVerdictBranches = {
  /** 「我判它为真」：尝试证明的模板。 */
  trueStarter: LocalizedText;
  /** 「我判它为假」：构造反例的模板。 */
  falseStarter: LocalizedText;
};

export type Challenge = {
  /** URL 片段，同时用于草稿 key，必须为小写 ASCII 短横线组合。 */
  slug: string;
  /** 四大主题区对应四种判题模式。 */
  mode: ChallengeMode;
  title: LocalizedText;
  /** 卡片与 meta description 用的一句话说明。 */
  summary: LocalizedText;
  /** 面向非程序员的通俗题干背景；真假审判庭的题干严禁剧透真假。 */
  body: LocalizedText;
  hint: LocalizedText;
  /** 预填到编辑器里的骨架代码，带逐步讲解注释。 */
  starter: LocalizedText;
  /** 标准参考解法，必须能在 Init 环境下零错误通过。 */
  solution: LocalizedText;
  /** 出招卡：每张都是完整可编译代码或可智能替换的证明片段。 */
  tactics: readonly ChallengeTactic[];
  /** 真假审判庭：正确候选与错误候选的定理名。 */
  verdict?: { correct: string; wrong: string };
  /** 真假审判庭：两个独立立场模板。 */
  verdictBranches?: ChallengeVerdictBranches;
  /** 契约漏洞猎人：必须原样保留的核心结论片段。 */
  requiredConclusion?: string;
  /** 悬赏厅：三层槽位的定理名。 */
  bounty?: ChallengeBountySlots;
};

type ChallengeMeta = Omit<
  Challenge,
  'title' | 'summary' | 'body' | 'hint' | 'starter' | 'solution' | 'tactics' | 'verdictBranches'
> & {
  hasVerdictBranches?: boolean;
  tacticActions: readonly ('replace-sorry' | 'set-code')[];
};

const localizeChallenge = (meta: ChallengeMeta): Challenge => {
  const { tacticActions, hasVerdictBranches, ...rest } = meta;
  const key = meta.slug;
  const text = (path: string): LocalizedText => localizedAt('challenges', key, path);
  return {
    ...rest,
    get title() {
      return text('title');
    },
    get summary() {
      return text('summary');
    },
    get body() {
      return text('body');
    },
    get hint() {
      return text('hint');
    },
    get starter() {
      return text('starter');
    },
    get solution() {
      return text('solution');
    },
    get tactics(): ChallengeTactic[] {
      return tacticActions.map((action, index) => ({
        action,
        get label() {
          return text(`tactics.${index}.label`);
        },
        get insert() {
          return text(`tactics.${index}.insert`);
        },
        get description() {
          return text(`tactics.${index}.description`);
        },
      }));
    },
    get verdictBranches(): ChallengeVerdictBranches | undefined {
      if (!hasVerdictBranches) return undefined;
      return {
        get trueStarter() {
          return text('verdictBranches.trueStarter');
        },
        get falseStarter() {
          return text('verdictBranches.falseStarter');
        },
      };
    },
  } as Challenge;
};

export const CHALLENGES: readonly Challenge[] = [
  localizeChallenge({
    slug: 'even-plus-even',
    mode: 'classic',
    tacticActions: ['set-code', 'set-code', 'set-code'],
  }),
  localizeChallenge({
    slug: 'add-comm',
    mode: 'classic',
    tacticActions: ['set-code', 'set-code', 'set-code'],
  }),
  localizeChallenge({
    slug: 'not-even-and-odd',
    mode: 'classic',
    tacticActions: ['set-code', 'set-code', 'set-code'],
  }),
  localizeChallenge({
    slug: 'double-induction',
    mode: 'classic',
    tacticActions: ['set-code', 'set-code', 'set-code'],
  }),
  localizeChallenge({
    slug: 'nat-sub-trap',
    mode: 'verdict',
    verdict: {
      correct: 'verdict_false',
      wrong: 'verdict_true',
    },
    hasVerdictBranches: true,
    requiredConclusion: '(counter_a - counter_b) + counter_b ≠ counter_a',
    tacticActions: ['set-code', 'set-code', 'set-code'],
  }),
  localizeChallenge({
    slug: 'even-sum-split',
    mode: 'verdict',
    verdict: {
      correct: 'verdict_false',
      wrong: 'verdict_true',
    },
    hasVerdictBranches: true,
    requiredConclusion:
      'isEven (counter_a + counter_b) = true ∧ (isEven counter_a = false ∨ isEven counter_b = false)',
    tacticActions: ['set-code', 'set-code', 'set-code'],
  }),
  localizeChallenge({
    slug: 'double-negation',
    mode: 'verdict',
    verdict: {
      correct: 'verdict_true',
      wrong: 'verdict_false',
    },
    hasVerdictBranches: true,
    requiredConclusion: '(P : Prop) (h : P) : ¬¬P',
    tacticActions: ['set-code', 'set-code', 'set-code'],
  }),
  localizeChallenge({
    slug: 'clamp-contract',
    mode: 'bugfix',
    requiredConclusion: 'lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi',
    tacticActions: ['set-code', 'set-code', 'set-code'],
  }),
  localizeChallenge({
    slug: 'budget-withdraw',
    mode: 'bugfix',
    requiredConclusion: 'withdraw balance amount + amount = balance',
    tacticActions: ['set-code', 'set-code', 'set-code'],
  }),
  localizeChallenge({
    slug: 'collatz-bounty',
    mode: 'bounty',
    bounty: {
      bronze: 'tier_bronze',
      silver: 'tier_silver',
      legend: 'tier_legend',
    },
    tacticActions: ['set-code', 'set-code', 'set-code'],
  }),
  localizeChallenge({
    slug: 'goldbach-bounty',
    mode: 'bounty',
    bounty: {
      bronze: 'tier_bronze',
      silver: 'tier_silver',
      legend: 'tier_legend',
    },
    tacticActions: ['set-code', 'set-code', 'set-code'],
  }),
];

const CHALLENGE_BY_SLUG = new Map(CHALLENGES.map((challenge) => [challenge.slug, challenge]));

export const challengeBySlug = (slug: string | undefined): Challenge | undefined =>
  slug === undefined ? undefined : CHALLENGE_BY_SLUG.get(slug);

/** 挑战列表页路径。 */
export const challengesPath = (locale: Locale): string => `/${locale}/challenges`;

/** 单个挑战的分享直达路径。 */
export const challengePath = (locale: Locale, slug: string): string =>
  `/${locale}/challenges/${encodeURIComponent(slug)}`;

/** Playground 的 `?challenge=` 参数解析；未知或缺失都返回 undefined。 */
export const resolveChallengeParam = (search: string): Challenge | undefined => {
  const slug = new URLSearchParams(search).get('challenge');
  return challengeBySlug(slug ?? undefined);
};

/**
 * 为 Playground 提供立即可编译的初始代码：
 * 真假审判庭的详情页 starter 会引导点「上方立场按钮」，但在 Playground 里没有这组按钮，
 * 改为直接提供激活的「判真」模板 + 折叠注释的「判假」模板（不剧透）。
 */
export const playgroundStarter = (challenge: Challenge, locale: Locale): string => {
  if (challenge.mode !== 'verdict' || !challenge.verdictBranches) {
    return challenge.starter[locale];
  }
  const header = isZhLocale(locale)
    ? '-- 真假审判庭（Playground 自由探索）：默认载入「尝试证明」分支；若判断为假，删去上方定理并取消下方反例的 /- ... -/ 注释即可。'
    : '-- Truth Court (Playground): "try to prove it" is active below; if you judge it false, delete that theorem and uncomment the counterexample in /- ... -/.';
  const falseLabel = isZhLocale(locale)
    ? '判假分支（取消整块注释即可启用）：'
    : 'False branch (remove /- and -/ to activate):';
  return `${header}\n\n${challenge.verdictBranches.trueStarter[locale].trimEnd()}\n\n/-\n${falseLabel}\n${challenge.verdictBranches.falseStarter[locale].trimEnd()}\n-/\n`;
};
