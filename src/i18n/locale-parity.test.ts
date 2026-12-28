// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { SLUGS as E2E_LESSON_SLUGS } from '../../scripts/e2e-lessons.mjs';
import { loadChallengesContent } from './challenges-content';
import { loadGamesContent } from './games-content';
import { loadLocale } from './index';
import { LESSON_CATALOG } from './lesson-catalog';
import { loadLessons, type LessonPage } from './lessons';
import { DEFAULT_LOCALE, LOCALES, type Locale } from './locale-meta';
import type { ChallengesContentPack, GamesContentPack } from './locale-content';
import type { Messages } from './types';
import { maskLeanComments } from '../lean/lean-lexer';

type Shape = string | Shape[] | { [key: string]: Shape };

type LocaleBundle = {
  locale: Locale;
  messages: Messages;
  lessons: readonly LessonPage[];
  games: GamesContentPack;
  challenges: ChallengesContentPack;
};

/**
 * 把字典压成「键 + 值类型」的形状。
 * 函数只保留参数个数，这样译文不同也不会误报，但漏翻或改签名会立刻暴露。
 */
const shapeOf = (value: unknown): Shape => {
  if (typeof value === 'function') return `fn/${(value as (...args: unknown[]) => unknown).length}`;
  if (Array.isArray(value)) return value.map(shapeOf);
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, shapeOf(record[key])]),
    );
  }
  return typeof value;
};

const emptyPaths = (value: unknown, path = ''): string[] => {
  if (typeof value === 'string') return value.trim() === '' ? [path] : [];
  if (Array.isArray(value))
    return value.flatMap((item, index) => emptyPaths(item, `${path}[${index}]`));
  if (value !== null && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
      emptyPaths(child, path ? `${path}.${key}` : key),
    );
  }
  return [];
};

const collectStrings = (
  value: unknown,
  path = '',
  out = new Map<string, string>(),
): Map<string, string> => {
  if (typeof value === 'string') {
    out.set(path, value);
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectStrings(item, `${path}[${index}]`, out));
    return out;
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      collectStrings(child, path ? `${path}.${key}` : key, out);
    }
  }
  return out;
};

const placeholderTokens = (text: string): string[] =>
  [...text.matchAll(/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g)].map((match) => match[1]!).sort();

const fencedBlockCount = (text: string): number => (text.match(/```/g) ?? []).length;

/** 复用共享 Lean 词法遮罩器去掉 `--` / `/- ... -/` 注释，保留字符串与 `«...»` 字面量语义。 */
const stripLeanComments = (code: string) =>
  maskLeanComments(code)
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();

const fencedCodeBodies = (text: string): string[] =>
  [...text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((match) => stripLeanComments(match[1]!));

const lessonCodeBlocks = (lesson: LessonPage) =>
  lesson.blocks.flatMap((block) => (block.kind === 'code' ? [block.code] : []));

const challengeCodeFields = (
  pack: ChallengesContentPack,
  slug: string,
): Array<{ path: string; code: string }> => {
  const entry = (pack.challenges as Record<string, unknown>)[slug] as
    | {
        starter?: string;
        solution?: string;
        tactics?: Array<{ insert?: string }>;
        verdictBranches?: { trueStarter?: string; falseStarter?: string };
      }
    | undefined;
  if (!entry) return [];
  const fields: Array<{ path: string; code: string }> = [];
  for (const key of ['starter', 'solution'] as const) {
    const code = entry[key];
    if (typeof code === 'string') fields.push({ path: key, code });
  }
  entry.tactics?.forEach((tactic, index) => {
    if (typeof tactic.insert === 'string') {
      fields.push({ path: `tactics.${index}.insert`, code: tactic.insert });
    }
  });
  for (const key of ['trueStarter', 'falseStarter'] as const) {
    const code = entry.verdictBranches?.[key];
    if (typeof code === 'string') fields.push({ path: `verdictBranches.${key}`, code });
  }
  return fields;
};

/** 判断一段英文文本是否明显属于代码 / 符号 / 专有名词，而非需要翻译的散文。 */
const looksLikeCodeOrSymbol = (text: string): boolean =>
  /[`$\\{}]|--|:=|->|<-|\b(?:theorem|lemma|def|inductive|namespace|import|example|axiom)\b|^\s*\|/u.test(
    text,
  ) || !/[A-Za-z]{2,}\s+[A-Za-z]{2,}/u.test(text);

const loadBundle = async (locale: Locale): Promise<LocaleBundle> => {
  const [messages, lessons, games, challenges] = await Promise.all([
    loadLocale(locale),
    loadLessons(locale),
    loadGamesContent(locale),
    loadChallengesContent(locale),
  ]);
  return { locale, messages, lessons, games, challenges };
};

let bundles: LocaleBundle[] = [];
let baseBundle: LocaleBundle;

beforeAll(async () => {
  bundles = await Promise.all(LOCALES.map((locale) => loadBundle(locale)));
  baseBundle = bundles.find((bundle) => bundle.locale === DEFAULT_LOCALE) ?? bundles[0]!;
});

describe('i18n 字典结构对齐', () => {
  it('所有注册语种的键集合、数组长度与函数签名完全一致', () => {
    for (const bundle of bundles) {
      expect(shapeOf(bundle.messages), bundle.locale).toEqual(shapeOf(baseBundle.messages));
      expect(shapeOf(bundle.lessons), bundle.locale).toEqual(shapeOf(baseBundle.lessons));
      expect(shapeOf(bundle.games), bundle.locale).toEqual(shapeOf(baseBundle.games));
      expect(shapeOf(bundle.challenges), bundle.locale).toEqual(shapeOf(baseBundle.challenges));
    }
  });

  it('所有注册语种都没有新增空文案（空文案路径与基准语种一致）', () => {
    const baseEmpty = {
      messages: emptyPaths(baseBundle.messages).sort(),
      lessons: emptyPaths(baseBundle.lessons).sort(),
      games: emptyPaths(baseBundle.games).sort(),
      challenges: emptyPaths(baseBundle.challenges).sort(),
    };
    for (const bundle of bundles) {
      expect(emptyPaths(bundle.messages).sort(), `${bundle.locale}.messages`).toEqual(
        baseEmpty.messages,
      );
      expect(emptyPaths(bundle.lessons).sort(), `${bundle.locale}.lessons`).toEqual(
        baseEmpty.lessons,
      );
      expect(emptyPaths(bundle.games).sort(), `${bundle.locale}.games`).toEqual(baseEmpty.games);
      expect(emptyPaths(bundle.challenges).sort(), `${bundle.locale}.challenges`).toEqual(
        baseEmpty.challenges,
      );
    }
  });

  it('所有注册语种的占位符变量与代码围栏数量 100% 对齐', () => {
    const baseStrings = collectStrings({
      messages: baseBundle.messages,
      lessons: baseBundle.lessons,
      games: baseBundle.games,
      challenges: baseBundle.challenges,
    });
    for (const bundle of bundles) {
      if (bundle.locale === baseBundle.locale) continue;
      const strings = collectStrings({
        messages: bundle.messages,
        lessons: bundle.lessons,
        games: bundle.games,
        challenges: bundle.challenges,
      });
      expect([...strings.keys()].sort(), bundle.locale).toEqual([...baseStrings.keys()].sort());
      for (const [path, baseText] of baseStrings) {
        const text = strings.get(path)!;
        expect(placeholderTokens(text), `${bundle.locale}:${path} 占位符`).toEqual(
          placeholderTokens(baseText),
        );
        expect(fencedBlockCount(text), `${bundle.locale}:${path} 代码围栏数量`).toBe(
          fencedBlockCount(baseText),
        );
      }
    }
  });

  it('playground 提供成对的导入/导出文案，且函数签名与插值保持一致', () => {
    const zh = bundles.find((bundle) => bundle.locale === 'zh')!.messages;
    const en = bundles.find((bundle) => bundle.locale === 'en')!.messages;
    expect(zh.playground.importCode).toBe('导入 .lean');
    expect(en.playground.importCode).toBe('Import .lean');
    expect(zh.playground.logCodeImported('a.lean')).toBe('已导入 a.lean。');
    expect(en.playground.logCodeImported('a.lean')).toBe('Imported a.lean.');
    expect(zh.playground.logImportFailed('x')).toBe('导入失败：x');
    expect(en.playground.logImportFailed('x')).toBe('Import failed: x');
  });

  it('playground 为 Service Worker 兜底提示提供中英成对文案', () => {
    const zh = bundles.find((bundle) => bundle.locale === 'zh')!.messages;
    const en = bundles.find((bundle) => bundle.locale === 'en')!.messages;
    expect(zh.playground.swVersionMismatchFallback.trim()).not.toBe('');
    expect(en.playground.swVersionMismatchFallback.trim()).not.toBe('');
    expect(zh.playground.assetFallbackUnknown.trim()).not.toBe('');
    expect(en.playground.assetFallbackUnknown.trim()).not.toBe('');
    expect(zh.playground.swVersionMismatchFallback).not.toBe(
      en.playground.swVersionMismatchFallback,
    );
    expect(zh.playground.assetFallbackUnknown).not.toBe(en.playground.assetFallbackUnknown);
  });

  it('每节课都有 slug、标题和内容块', () => {
    for (const bundle of bundles) {
      expect(bundle.lessons.length, bundle.locale).toBeGreaterThan(0);
      for (const lesson of bundle.lessons) {
        expect(lesson.slug.trim(), bundle.locale).not.toBe('');
        expect(lesson.title.trim(), bundle.locale).not.toBe('');
        expect(lesson.blocks.length, bundle.locale).toBeGreaterThan(0);
      }
    }
  });

  it('所有语种的课时 slug 顺序与 LESSON_CATALOG 一致，切换语言不会掉到别的课', () => {
    for (const bundle of bundles) {
      expect(
        bundle.lessons.map((lesson) => lesson.slug),
        bundle.locale,
      ).toEqual(baseBundle.lessons.map((lesson) => lesson.slug));
    }
    expect(LESSON_CATALOG.map(({ slug, track }) => ({ slug, track }))).toEqual(
      baseBundle.lessons.map((lesson) => ({ slug: lesson.slug, track: lesson.track ?? 'intro' })),
    );
  });

  it('slug 全站唯一', () => {
    for (const bundle of bundles) {
      const slugs = bundle.lessons.map((lesson) => lesson.slug);
      expect(new Set(slugs).size, bundle.locale).toBe(slugs.length);
    }
  });

  it('e2e-lessons 脚本包含全部课程 slug', () => {
    const expectedSlugs = baseBundle.lessons.map((lesson) => lesson.slug);
    expect(E2E_LESSON_SLUGS).toEqual(expectedSlugs);
  });

  it('新增语种不出现误拷贝英文原文的漏译', () => {
    const baseStrings = collectStrings({
      messages: baseBundle.messages,
      lessons: baseBundle.lessons,
      games: baseBundle.games,
      challenges: baseBundle.challenges,
    });
    const legacyLocales = new Set<Locale>(['zh', 'en']);
    for (const bundle of bundles) {
      if (legacyLocales.has(bundle.locale)) continue;
      const strings = collectStrings({
        messages: bundle.messages,
        lessons: bundle.lessons,
        games: bundle.games,
        challenges: bundle.challenges,
      });
      const untranslated = [...baseStrings].flatMap(([path, baseText]) => {
        if (baseText.length < 24 || looksLikeCodeOrSymbol(baseText)) return [];
        return strings.get(path) === baseText ? [`${path}: ${baseText.slice(0, 48)}`] : [];
      });
      expect(untranslated, bundle.locale).toEqual([]);
    }
  });
});

describe('Lean 代码体跨语种一致性', () => {
  it('所有语种的课程 Lean 代码块与练习 starter 在剥离注释后完全一致', () => {
    for (const bundle of bundles) {
      expect(
        bundle.lessons.map((lesson) => lesson.slug),
        bundle.locale,
      ).toEqual(baseBundle.lessons.map((lesson) => lesson.slug));
      for (const [index, lesson] of bundle.lessons.entries()) {
        const baseLesson = baseBundle.lessons[index]!;
        expect(
          lessonCodeBlocks(lesson).map(stripLeanComments),
          `${bundle.locale}:${lesson.slug}`,
        ).toEqual(lessonCodeBlocks(baseLesson).map(stripLeanComments));
        if (!lesson.exercise || !baseLesson.exercise) {
          expect(Boolean(lesson.exercise), `${bundle.locale}:${lesson.slug}`).toBe(
            Boolean(baseLesson.exercise),
          );
          continue;
        }
        expect(stripLeanComments(lesson.exercise.starter), `${bundle.locale}:${lesson.slug}`).toBe(
          stripLeanComments(baseLesson.exercise.starter),
        );
      }
    }
  });

  it('所有语种的 games-content 围栏代码块在剥离注释后完全一致', () => {
    // 既有上游 NNG4 中文译注中保留了 `·` 分支聚焦与 `assumption` 写法（英文为无 `·` + `exact h`）；
    // 仅精确豁免该处差异并锁定双侧内容，其余代码块严格要求 1:1 一致，防止新增漂移。
    const knownUpstreamVariants: Record<string, Record<string, string[]>> = {
      'zh:games.levels.nng:advaddition-4.conclusion': {
        en: [
          'rw [add_comm]\nintro h\napply add_left_eq_self at h\nexact h',
          'rw [add_comm]\nexact add_left_eq_self y x',
          'induction x with d hd\nintro h\nrw [zero_add] at h\nexact h\nintro h\nrw [succ_add] at h\napply succ_inj at h\napply hd at h\nexact h',
        ],
        zh: [
          'rw [add_comm]\nintro h\napply add_left_eq_self at h\nexact h',
          'rw [add_comm]\nexact add_left_eq_self y x',
          'induction x with d hd\n  · intro h\n    rw [zero_add] at h\n    assumption\n  · intro h\n    rw [succ_add] at h\n    apply succ_inj at h\n    apply hd at h\n    assumption',
        ],
      },
    };
    const baseStrings = collectStrings(baseBundle.games);
    const diffs: string[] = [];
    for (const bundle of bundles) {
      if (bundle.locale === baseBundle.locale) continue;
      const strings = collectStrings(bundle.games);
      for (const [path, baseText] of baseStrings) {
        const baseBlocks = fencedCodeBodies(baseText);
        if (baseBlocks.length === 0) continue;
        const localizedBlocks = fencedCodeBodies(strings.get(path) ?? '');
        const key = `${bundle.locale}:games.${path}`;
        const known = knownUpstreamVariants[key];
        if (known) {
          expect(baseBlocks, `${key} (en baseline changed)`).toEqual(known[baseBundle.locale]);
          expect(localizedBlocks, `${key} (${bundle.locale} variant changed)`).toEqual(
            known[bundle.locale],
          );
          continue;
        }
        if (JSON.stringify(localizedBlocks) !== JSON.stringify(baseBlocks)) {
          diffs.push(
            `${key}\n  en: ${JSON.stringify(baseBlocks)}\n  ${bundle.locale}: ${JSON.stringify(localizedBlocks)}`,
          );
        }
      }
    }
    expect(diffs).toEqual([]);
  });

  it('所有语种的挑战题 Lean 代码骨架与解法保持 1:1 对齐', () => {
    const slugs = Object.keys(baseBundle.challenges.challenges);
    for (const bundle of bundles) {
      for (const slug of slugs) {
        const baseFields = challengeCodeFields(baseBundle.challenges, slug);
        const fields = challengeCodeFields(bundle.challenges, slug);
        expect(
          fields.map((field) => field.path),
          `${bundle.locale}:${slug}`,
        ).toEqual(baseFields.map((field) => field.path));
        for (const [index, field] of fields.entries()) {
          expect(stripLeanComments(field.code), `${bundle.locale}:${slug}:${field.path}`).toBe(
            stripLeanComments(baseFields[index]!.code),
          );
        }
      }
    }
  });
});
