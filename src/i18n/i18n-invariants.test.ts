// @vitest-environment node
/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { challengesEn } from './challenges/en';
import { challengesZh } from './challenges/zh';
import { coreEn } from './core/en';
import { coreZh } from './core/zh';
import { en } from './en';
import { lessonEn } from './lessons/en';
import { lessonZh } from './lessons/zh';
import { lessonsEn } from './lessons-en';
import { lessonsZh } from './lessons-zh';
import { nngEn } from './nng/en';
import { nngZh } from './nng/zh';
import type { LessonBlock, LessonPage } from './types';
import { zh } from './zh';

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

/** 去掉 Lean 注释后再比较代码骨架；允许翻译 `--` / `/- -/` 里的自然语言说明。 */
const stripLeanComments = (code: string) =>
  code
    .replace(/\/-[\s\S]*?-\//g, '')
    .split('\n')
    .map((line) => line.replace(/--.*$/, '').trimEnd())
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

describe('i18n 不变量', () => {
  it('zh 与 en 的字典键集合、数组长度与函数签名完全一致', () => {
    expect(shapeOf(en)).toEqual(shapeOf(zh));
  });

  it('课程正文里的 Markdown 链接均可解析', () => {
    for (const [locale, lessons] of [
      ['zh', lessonsZh],
      ['en', lessonsEn],
    ] as const) {
      for (const lesson of lessons) {
        for (const text of textBlocks(lesson)) {
          for (const target of markdownLinks(text)) {
            expect(isResolvableLocalLink(target), `${locale}:${lesson.slug}: ${target}`).toBe(true);
          }
        }
      }
    }
  });

  it('Lean 代码块未被翻译，starter 仅允许注释差异', () => {
    expect(lessonsZh.map((lesson) => lesson.slug)).toEqual(lessonsEn.map((lesson) => lesson.slug));

    for (const [index, zhLesson] of lessonsZh.entries()) {
      const enLesson = lessonsEn[index]!;
      expect(codeBlocks(enLesson), zhLesson.slug).toEqual(codeBlocks(zhLesson));

      if (!zhLesson.exercise || !enLesson.exercise) {
        expect(Boolean(enLesson.exercise), zhLesson.slug).toBe(Boolean(zhLesson.exercise));
        continue;
      }
      expect(stripLeanComments(enLesson.exercise.starter), zhLesson.slug).toBe(
        stripLeanComments(zhLesson.exercise.starter),
      );
    }
  });

  it('四个分域词典（core / nng / challenges / lessons）各自中英文结构完全一致', () => {
    expect(shapeOf(coreEn)).toEqual(shapeOf(coreZh));
    expect(shapeOf(nngEn)).toEqual(shapeOf(nngZh));
    expect(shapeOf(challengesEn)).toEqual(shapeOf(challengesZh));
    expect(shapeOf(lessonEn)).toEqual(shapeOf(lessonZh));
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

  it('英文词典无英式拼写漂移、无中文残留，中文核心速查与 NNG 统一使用「策略」', () => {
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

    for (const [bundleName, bundle] of [
      ['coreEn', coreEn],
      ['nngEn', nngEn],
      ['challengesEn', challengesEn],
      ['lessonEn', lessonEn],
    ] as const) {
      for (const { path, text } of collectStrings(bundle)) {
        expect(text, `${bundleName}.${path} 出现英式拼写漂移`).not.toMatch(britishSpellingRe);
        expect(text, `${bundleName}.${path} 出现中文字符泄漏`).not.toMatch(cjkRe);
      }
    }

    for (const { path, text } of collectStrings(nngZh)) {
      expect(text, `nngZh.${path} 应统一使用「策略」而非「战术」`).not.toContain('战术');
    }
    for (const { path, text } of collectStrings(coreZh.reference)) {
      expect(text, `coreZh.reference.${path} 应统一使用「策略」而非「战术」`).not.toContain('战术');
    }
  });
});
