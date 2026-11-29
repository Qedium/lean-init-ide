// @vitest-environment node
/// <reference types="node" />
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { en } from './en';
import { lessonsEn } from './lessons-en';
import { lessonsZh } from './lessons-zh';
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
});
