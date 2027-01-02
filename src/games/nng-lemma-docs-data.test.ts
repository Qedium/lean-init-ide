// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gamesEnContent } from '../i18n/games-content/en';
import { gamesZhContent } from '../i18n/games-content/zh';
import { LOGIC_LEVELS, LOGIC_WORLDS } from './games-logic';
import { SET_THEORY_LEVELS, SET_THEORY_WORLDS } from './games-set-theory';
import {
  NNG_GENERATED_LEMMA_DOCS,
  NNG_LEMMA_DOCS_META,
  type NngGeneratedLemmaDoc,
} from './nng-lemma-docs-data';
import { NNG_BASE_PRELUDE, NNG_LEVELS, NNG_WORLDS } from './nng-levels';

const isNonEmpty = (value: string): boolean => value.trim().length > 0;

const HAS_CJK_CHAR = /[\u4e00-\u9fff]/;
const VALID_LEMMA_ID = /^[a-z][a-z0-9_]*$/;
const PLACEHOLDER_PATTERN =
  /\b(?:undefined|null|TODO|FIXME|TBD|PLACEHOLDER|Lorem ipsum|sorry|admit)\b|\[object Object\]/i;
const TEMPLATE_PLACEHOLDER_PATTERN = /\{(?:name|TODO|FIXME|TBD|placeholder)\}/i;
const LEAN_SIG_OPERATOR = /[=≠≤→↔∨∧¬∃∀:]/;

const extractSourceKeys = (): string[] => {
  const sourcePath = resolve(process.cwd(), 'src/games/nng-lemma-docs-data.ts');
  const source = readFileSync(sourcePath, 'utf8');
  const startMarker =
    'export const NNG_GENERATED_LEMMA_DOCS: Readonly<Record<string, NngGeneratedLemmaDoc>> = {';
  const startIndex = source.indexOf(startMarker);
  expect(startIndex, 'missing NNG_GENERATED_LEMMA_DOCS declaration').toBeGreaterThanOrEqual(0);
  const bodyStart = startIndex + startMarker.length;
  const endIndex = source.indexOf('\n};', bodyStart);
  expect(endIndex, 'missing NNG_GENERATED_LEMMA_DOCS closing brace').toBeGreaterThan(bodyStart);

  const body = source.slice(bodyStart, endIndex);
  return [...body.matchAll(/^ {2}([A-Za-z_][A-Za-z0-9_']*):\s*\{/gm)].map((match) => match[1]!);
};

const hasBalancedDelimiters = (value: string): boolean => {
  const pairs: readonly (readonly [string, string])[] = [
    ['(', ')'],
    ['{', '}'],
    ['[', ']'],
  ];
  return pairs.every(([open, close]) => {
    let depth = 0;
    for (const ch of value) {
      if (ch === open) depth += 1;
      else if (ch === close) {
        depth -= 1;
        if (depth < 0) return false;
      }
    }
    return depth === 0;
  });
};

const collectBasePreludeDecls = (): Set<string> => {
  const decls = new Set<string>();
  for (const match of NNG_BASE_PRELUDE.matchAll(
    /\b(?:theorem|axiom|lemma)\s+([A-Za-z_][A-Za-z0-9_']*)/g,
  )) {
    if (match[1]) decls.add(match[1]);
  }
  return decls;
};

describe('NNG_GENERATED_LEMMA_DOCS', () => {
  it('源码对象字面量中的引理 ID 全部唯一且符合标识符规范，无重复键覆盖', () => {
    const sourceKeys = extractSourceKeys();
    const runtimeKeys = Object.keys(NNG_GENERATED_LEMMA_DOCS);

    expect(sourceKeys.length).toBeGreaterThan(0);
    expect(new Set(sourceKeys).size, 'duplicate lemma keys in source literal').toBe(
      sourceKeys.length,
    );
    expect(sourceKeys).toEqual(runtimeKeys);

    for (const key of runtimeKeys) {
      expect(key).toBe(key.trim());
      expect(key, `${key} key whitespace`).not.toMatch(/\s/);
      expect(key, `${key} identifier format`).toMatch(VALID_LEMMA_ID);
    }
  });

  it('每条记录仅包含完整的 name 与 sig 字符串字段，且无空白包裹', () => {
    const entries = Object.entries(NNG_GENERATED_LEMMA_DOCS);
    expect(entries.length).toBeGreaterThan(0);

    for (const [key, doc] of entries) {
      const typed: NngGeneratedLemmaDoc = doc;
      expect(Object.keys(typed).sort(), key).toEqual(['name', 'sig']);
      expect(typeof typed.name, key).toBe('string');
      expect(typeof typed.sig, key).toBe('string');
      expect(typed.name, `${key} name`).toBe(key);
      expect(typed.name).toBe(typed.name.trim());
      expect(isNonEmpty(typed.sig), `${key} sig`).toBe(true);
      expect(typed.sig).toBe(typed.sig.trim());
      expect(typed.sig, `${key} sig newline`).not.toMatch(/[\r\n]/);
    }
  });

  it('每条引理签名符合单行 Lean 类型表达式基本格式且无占位符或括号失衡', () => {
    for (const [key, doc] of Object.entries(NNG_GENERATED_LEMMA_DOCS)) {
      const { sig } = doc;
      expect(sig, `${key} sig placeholder`).not.toMatch(PLACEHOLDER_PATTERN);
      expect(sig, `${key} sig declaration prefix`).not.toMatch(/^(?:theorem|lemma|axiom)\s/);
      expect(sig, `${key} sig definition body`).not.toContain(':=');
      expect(sig, `${key} sig double whitespace`).not.toMatch(/\s{2,}/);
      expect(hasBalancedDelimiters(sig), `${key} sig unbalanced delimiters: ${sig}`).toBe(true);
      expect(sig, `${key} sig missing Lean operator: ${sig}`).toMatch(LEAN_SIG_OPERATOR);
    }
  });

  it('每个条目的中文与英文引理说明完整、键集合严格 1:1 对齐且无占位符', () => {
    const docKeys = Object.keys(NNG_GENERATED_LEMMA_DOCS).sort();
    const zhDocs: Record<string, string> = gamesZhContent.lemmaDocs;
    const enDocs: Record<string, string> = gamesEnContent.lemmaDocs;

    expect(Object.keys(zhDocs).sort(), 'zh lemmaDocs keys mismatch').toEqual(docKeys);
    expect(Object.keys(enDocs).sort(), 'en lemmaDocs keys mismatch').toEqual(docKeys);

    for (const key of docKeys) {
      const zh = zhDocs[key] ?? '';
      const en = enDocs[key] ?? '';

      expect(typeof zh, `${key} zh type`).toBe('string');
      expect(typeof en, `${key} en type`).toBe('string');
      expect(isNonEmpty(zh), `${key} zh note`).toBe(true);
      expect(isNonEmpty(en), `${key} en note`).toBe(true);
      expect(zh, `${key} zh trimmed`).toBe(zh.trim());
      expect(en, `${key} en trimmed`).toBe(en.trim());
      expect(zh, `${key} zh newline`).not.toMatch(/[\r\n]/);
      expect(en, `${key} en newline`).not.toMatch(/[\r\n]/);
      expect(zh, `${key} zh missing CJK`).toMatch(HAS_CJK_CHAR);
      expect(zh.trim(), `${key} zh equals en`).not.toBe(en.trim());
      expect(zh, `${key} zh placeholder`).not.toMatch(PLACEHOLDER_PATTERN);
      expect(en, `${key} en placeholder`).not.toMatch(PLACEHOLDER_PATTERN);
      expect(zh, `${key} zh template placeholder`).not.toMatch(TEMPLATE_PLACEHOLDER_PATTERN);
      expect(en, `${key} en template placeholder`).not.toMatch(TEMPLATE_PLACEHOLDER_PATTERN);
      expect((zh.match(/`/g) ?? []).length % 2, `${key} zh unclosed backtick`).toBe(0);
      expect((en.match(/`/g) ?? []).length % 2, `${key} en unclosed backtick`).toBe(0);
    }
  });

  it('与 NNG 九大世界及关卡的 unlockedLemmas/unlocksTheorems 引用严格一致', () => {
    const worldIds = new Set(NNG_WORLDS.map((world) => world.id));
    const baseDecls = collectBasePreludeDecls();
    const referencedByNng = new Set<string>();

    for (const level of NNG_LEVELS) {
      expect(worldIds.has(level.world), `${level.slug} unknown world ${level.world}`).toBe(true);
      referencedByNng.add(level.theoremName);

      for (const lemma of level.unlockedLemmas) {
        expect(
          Object.hasOwn(NNG_GENERATED_LEMMA_DOCS, lemma),
          `${level.slug} unlockedLemma ${lemma} missing doc`,
        ).toBe(true);
        referencedByNng.add(lemma);
      }

      for (const unlocked of level.unlocksTheorems) {
        expect(
          Object.hasOwn(NNG_GENERATED_LEMMA_DOCS, unlocked.name),
          `${level.slug} unlocksTheorem ${unlocked.name} missing doc`,
        ).toBe(true);
        referencedByNng.add(unlocked.name);
      }
    }

    const nngDocKeys = Object.keys(NNG_GENERATED_LEMMA_DOCS).filter(
      (key) => !key.startsWith('stg_') && !key.startsWith('logic_'),
    );
    expect(nngDocKeys.length).toBeGreaterThan(0);

    for (const key of nngDocKeys) {
      const isKnownSpecial = key === 'h' || baseDecls.has(key);
      expect(referencedByNng.has(key) || isKnownSpecial, `orphan NNG lemma doc key: ${key}`).toBe(
        true,
      );
    }
  });

  it('集合论与逻辑游戏的引理词条、签名及世界/关卡引用严格 1:1 对齐', () => {
    const checkExtended = (
      label: string,
      prefix: string,
      worldIds: Set<string>,
      levels: readonly {
        readonly slug: string;
        readonly world: string;
        readonly theoremName: string;
        readonly statement: { readonly en: string };
      }[],
    ): void => {
      const docKeys = Object.keys(NNG_GENERATED_LEMMA_DOCS)
        .filter((key) => key.startsWith(prefix))
        .sort();
      const levelTheoremNames = levels.map((level) => level.theoremName).sort();

      expect(docKeys, `${label} theoremName keys mismatch`).toEqual(levelTheoremNames);

      for (const level of levels) {
        expect(worldIds.has(level.world), `${level.slug} unknown world ${level.world}`).toBe(true);
        const doc = NNG_GENERATED_LEMMA_DOCS[level.theoremName];
        expect(doc, `${level.slug} missing doc`).toBeDefined();
        const expectedSig = level.statement.en.replace(
          new RegExp(`^theorem\\s+${level.theoremName}\\s+`),
          '',
        );
        expect(doc?.sig, `${level.slug} sig mismatch`).toBe(expectedSig);
      }
    };

    checkExtended(
      'set-theory',
      'stg_',
      new Set(SET_THEORY_WORLDS.map((world) => world.id)),
      SET_THEORY_LEVELS,
    );
    checkExtended('logic', 'logic_', new Set(LOGIC_WORLDS.map((world) => world.id)), LOGIC_LEVELS);
  });
});

describe('NNG_LEMMA_DOCS_META', () => {
  it('非空并与 NNG_GENERATED_LEMMA_DOCS 保持同一引用、键值集合与签名', () => {
    const metaEntries = Object.entries(NNG_LEMMA_DOCS_META);
    const generatedEntries = Object.entries(NNG_GENERATED_LEMMA_DOCS);

    expect(metaEntries.length).toBeGreaterThan(0);
    expect(metaEntries).toEqual(generatedEntries);
    expect(NNG_LEMMA_DOCS_META).toBe(NNG_GENERATED_LEMMA_DOCS);

    for (const [key, doc] of generatedEntries) {
      expect(NNG_LEMMA_DOCS_META[key], key).toBe(doc);
    }
  });

  it('未知键、空键与原型链内置键不返回伪造文档记录', () => {
    expect(NNG_LEMMA_DOCS_META['__missing_lemma__']).toBeUndefined();
    expect(NNG_GENERATED_LEMMA_DOCS['__missing_lemma__']).toBeUndefined();
    expect(NNG_LEMMA_DOCS_META['']).toBeUndefined();
    expect(NNG_GENERATED_LEMMA_DOCS['']).toBeUndefined();

    for (const protoKey of ['toString', 'constructor', 'hasOwnProperty', '__proto__']) {
      expect(Object.hasOwn(NNG_LEMMA_DOCS_META, protoKey), protoKey).toBe(false);
      expect(Object.hasOwn(NNG_GENERATED_LEMMA_DOCS, protoKey), protoKey).toBe(false);
    }
  });
});
