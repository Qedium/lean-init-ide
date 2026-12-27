// @vitest-environment node
/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { challengesMessagesFor } from './challenges';
import { coreMessagesFor } from './core';
import { loadLocale } from './index';
import { LESSON_CATALOG } from './lesson-catalog';
import { lessonMessagesFor, loadLessons } from './lessons';
import { DEFAULT_LOCALE, LOCALES, type Locale } from './locale-meta';
import { nngMessagesFor } from './nng';
import type { LessonBlock, LessonPage } from './types';
import { maskLeanComments } from '../lean/lean-lexer';

const I18N_DIR = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(I18N_DIR, '../..');

type Shape = string | Shape[] | { [key: string]: Shape };

/** 把字典压成「键 + 值类型」的形状，译文不同不会误报，漏翻或改签名会立刻暴露。 */
const shapeOf = (value: unknown): Shape => {
  if (typeof value === 'function') return `fn/${(value as (...args: unknown[]) => unknown).length}`;
  if (Array.isArray(value)) return value.map(shapeOf);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((key) => [key, shapeOf((value as Record<string, unknown>)[key])]),
    );
  }
  return typeof value;
};

/** 复用共享 Lean 词法遮罩器剥离注释后再比较代码骨架；允许翻译 `--` / `/- -/` 里的自然语言说明。 */
const stripLeanComments = (code: string) =>
  maskLeanComments(code)
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();

const codeBlocks = (lesson: LessonPage) =>
  lesson.blocks.flatMap((block: LessonBlock) => (block.kind === 'code' ? [block.code] : []));

const textBlocks = (lesson: LessonPage) =>
  lesson.blocks.flatMap((block) => {
    if (block.kind === 'details') return [block.summary, block.text];
    if (block.kind === 'code') return [];
    return [block.text];
  });

const markdownLinks = (markdown: string) =>
  [...markdown.matchAll(/(?<!!)\[[^\]\n]+\]\(([^)\s]+)\)/g)].map((match) => match[1]!);

const isResolvableLocalLink = (target: string) => {
  if (/^(?:https?:\/\/|mailto:|#|\/)/.test(target)) return true;
  const [path] = target.split('#');
  if (!path) return true;
  return existsSync(resolve(REPO_ROOT, path)) || existsSync(resolve(I18N_DIR, path));
};

type LoadedLocale = {
  locale: Locale;
  lessons: readonly LessonPage[];
  core: ReturnType<typeof coreMessagesFor>;
  nng: ReturnType<typeof nngMessagesFor>;
  challenges: ReturnType<typeof challengesMessagesFor>;
  lesson: ReturnType<typeof lessonMessagesFor>;
};

let loaded: LoadedLocale[] = [];
let baseLocale: LoadedLocale;

beforeAll(async () => {
  loaded = await Promise.all(
    LOCALES.map(async (locale) => {
      const [, lessons] = await Promise.all([loadLocale(locale), loadLessons(locale)]);
      return {
        locale,
        lessons,
        core: coreMessagesFor(locale),
        nng: nngMessagesFor(locale),
        challenges: challengesMessagesFor(locale),
        lesson: lessonMessagesFor(locale),
      };
    }),
  );
  baseLocale = loaded.find((entry) => entry.locale === DEFAULT_LOCALE) ?? loaded[0]!;
});

describe('i18n 不变量', () => {
  it('所有注册语种的字典键集合、数组长度与函数签名完全一致', () => {
    for (const entry of loaded) {
      expect(shapeOf(entry.core), entry.locale).toEqual(shapeOf(baseLocale.core));
      expect(shapeOf(entry.nng), entry.locale).toEqual(shapeOf(baseLocale.nng));
      expect(shapeOf(entry.challenges), entry.locale).toEqual(shapeOf(baseLocale.challenges));
      expect(shapeOf(entry.lesson), entry.locale).toEqual(shapeOf(baseLocale.lesson));
    }
  });

  it('课程正文里的 Markdown 链接均可解析', () => {
    for (const entry of loaded) {
      for (const lesson of entry.lessons) {
        for (const text of textBlocks(lesson)) {
          for (const target of markdownLinks(text)) {
            expect(isResolvableLocalLink(target), `${entry.locale}:${lesson.slug}: ${target}`).toBe(
              true,
            );
          }
        }
      }
    }
  });

  it('Lean 代码块未被翻译，starter 仅允许注释差异', () => {
    for (const entry of loaded) {
      expect(
        entry.lessons.map((lesson) => lesson.slug),
        entry.locale,
      ).toEqual(baseLocale.lessons.map((lesson) => lesson.slug));
      for (const [index, lesson] of entry.lessons.entries()) {
        const baseLesson = baseLocale.lessons[index]!;
        expect(codeBlocks(lesson), `${entry.locale}:${lesson.slug}`).toEqual(
          codeBlocks(baseLesson),
        );
        if (!lesson.exercise || !baseLesson.exercise) {
          expect(Boolean(lesson.exercise), `${entry.locale}:${lesson.slug}`).toBe(
            Boolean(baseLesson.exercise),
          );
          continue;
        }
        expect(stripLeanComments(lesson.exercise.starter), `${entry.locale}:${lesson.slug}`).toBe(
          stripLeanComments(baseLesson.exercise.starter),
        );
      }
    }
  });

  it('四个分域词典（core / nng / challenges / lessons）各语种结构完全一致', () => {
    for (const entry of loaded) {
      expect(shapeOf(entry.core), entry.locale).toEqual(shapeOf(baseLocale.core));
      expect(shapeOf(entry.nng), entry.locale).toEqual(shapeOf(baseLocale.nng));
      expect(shapeOf(entry.challenges), entry.locale).toEqual(shapeOf(baseLocale.challenges));
      expect(shapeOf(entry.lesson), entry.locale).toEqual(shapeOf(baseLocale.lesson));
    }
  });

  it('课程目录与所有语种的课程 slug 顺序一致', () => {
    expect(LESSON_CATALOG).toEqual(
      baseLocale.lessons.map((lesson) => ({ slug: lesson.slug, track: lesson.track ?? 'intro' })),
    );
    for (const entry of loaded) {
      expect(
        entry.lessons.map((lesson) => lesson.slug),
        entry.locale,
      ).toEqual(baseLocale.lessons.map((lesson) => lesson.slug));
    }
  });

  it('各玩法视图只依赖自身分域词典与 i18n/core，根聚合 src/i18n 仅限全站装配入口', () => {
    const srcRoot = resolve(REPO_ROOT, 'src');
    const walkTs = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = resolve(dir, entry.name);
        if (entry.isDirectory()) {
          if (full === I18N_DIR) continue;
          out.push(...walkTs(full));
        } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
          out.push(full);
        }
      }
      return out;
    };

    const allowedRootImporters = new Set([
      'src/main.ts',
      'src/site/page-meta.ts',
      'src/site/prerender.ts',
      'src/site/seo.ts',
      'src/test-setup.ts',
      'src/views/layout.ts',
    ]);
    const rootBarrelRe = /from\s+['"](?:\.{1,2}\/)+i18n(?:\/index)?['"]/;
    const rawTypesRe = /from\s+['"](?:\.{1,2}\/)+i18n\/types['"]/;

    const actualRootImporters: string[] = [];
    for (const file of walkTs(srcRoot)) {
      const rel = relative(REPO_ROOT, file).replace(/\\/g, '/');
      const content = readFileSync(file, 'utf8');
      if (rootBarrelRe.test(content)) actualRootImporters.push(rel);
      expect(content, `${rel} 应从分域入口导入类型而非直连 i18n/types`).not.toMatch(rawTypesRe);

      if (/^src\/views\/nng/.test(rel)) {
        expect(content, `${rel} 不得跨域引用 challenges/lessons`).not.toMatch(
          /i18n\/(?:challenges|lessons)/,
        );
      } else if (/^src\/views\/(?:challenge|proof-tower)/.test(rel)) {
        expect(content, `${rel} 不得跨域引用 nng/lessons`).not.toMatch(/i18n\/(?:nng|lessons)/);
      } else if (/^src\/views\/lesson/.test(rel)) {
        expect(content, `${rel} 不得跨域引用 nng/challenges`).not.toMatch(
          /i18n\/(?:nng|challenges)/,
        );
      }
    }

    for (const importer of actualRootImporters) {
      expect(
        allowedRootImporters.has(importer),
        `${importer} 不应直接导入聚合根 src/i18n，请改用 i18n/{core,nng,challenges,lessons}`,
      ).toBe(true);
    }
    expect(actualRootImporters.length).toBeLessThanOrEqual(allowedRootImporters.size);
  });

  it('高阶课程的试改提示统一引导至可编辑 Playground 且不再要求直接改只读代码块', () => {
    for (const entry of loaded) {
      const isZh = entry.locale === 'zh';
      for (const lesson of entry.lessons) {
        if (!lesson.track || lesson.track === 'intro') continue;
        const notes = lesson.blocks
          .filter((block): block is Extract<LessonBlock, { kind: 'note' }> => block.kind === 'note')
          .map((block) => block.text);
        expect(
          notes.filter((text) => /动手跑一次|^Run it once|^Try it once/.test(text)),
          `${entry.locale}:${lesson.slug}`,
        ).toEqual([]);
        for (const text of notes.filter((note) =>
          isZh ? note.includes('在编辑器中试改') : note.includes('Try it in the editor'),
        )) {
          expect(text, `${entry.locale}:${lesson.slug}`).toContain(
            isZh ? '点击「在编辑器中动手」' : 'click “Try it in the editor”',
          );
          if (isZh) expect(text, `${entry.locale}:${lesson.slug}`).toContain('上方代码块只读');
        }
      }
    }
  });

  it('英文词典无英式拼写漂移，非 CJK 语种无中文残留，中文核心速查与 NNG 统一使用「策略」', () => {
    const collectStrings = (value: unknown, path = ''): Array<{ path: string; text: string }> => {
      if (typeof value === 'string') return [{ path, text: value }];
      if (Array.isArray(value)) {
        return value.flatMap((item, idx) => collectStrings(item, `${path}[${idx}]`));
      }
      if (value !== null && typeof value === 'object') {
        return Object.entries(value as Record<string, unknown>).flatMap(([key, val]) =>
          collectStrings(val, path ? `${path}.${key}` : key),
        );
      }
      return [];
    };

    const britishSpellingRe =
      /\b(?:memorising|practising|grey|colour|favour|behaviour|normalise|normalised|optimise|optimised|standardise|initialise|customise)\b/i;
    const cjkRe = /[\u4e00-\u9fff]/;
    const cjkAllowed = new Set<string>(['zh', 'ja']);

    for (const entry of loaded) {
      const bundles = [
        ['core', entry.core],
        ['nng', entry.nng],
        ['challenges', entry.challenges],
        ['lesson', entry.lesson],
      ] as const;
      for (const [bundleName, bundle] of bundles) {
        for (const { path, text } of collectStrings(bundle)) {
          if (entry.locale === 'en') {
            expect(text, `${entry.locale}.${bundleName}.${path} 出现英式拼写漂移`).not.toMatch(
              britishSpellingRe,
            );
          }
          if (!cjkAllowed.has(entry.locale)) {
            expect(text, `${entry.locale}.${bundleName}.${path} 出现中文字符泄漏`).not.toMatch(
              cjkRe,
            );
          }
        }
      }
    }

    const zh = loaded.find((entry) => entry.locale === 'zh');
    if (zh) {
      for (const { path, text } of collectStrings(zh.nng)) {
        expect(text, `nngZh.${path} 应统一使用「策略」而非「战术」`).not.toContain('战术');
      }
      for (const { path, text } of collectStrings(zh.core.reference)) {
        expect(text, `coreZh.reference.${path} 应统一使用「策略」而非「战术」`).not.toContain(
          '战术',
        );
      }
    }
  });
});
