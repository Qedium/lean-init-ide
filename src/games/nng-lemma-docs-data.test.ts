import { describe, expect, it } from 'vitest';
import { gamesEnContent } from '../i18n/games-content/en';
import { gamesZhContent } from '../i18n/games-content/zh';
import {
  NNG_GENERATED_LEMMA_DOCS,
  NNG_LEMMA_DOCS_META,
  type NngGeneratedLemmaDoc,
} from './nng-lemma-docs-data';

const isNonEmpty = (value: string): boolean => value.trim().length > 0;

describe('NNG_GENERATED_LEMMA_DOCS', () => {
  it('非空且键名、name 字段与签名均无空白包裹', () => {
    const entries = Object.entries(NNG_GENERATED_LEMMA_DOCS);
    expect(entries.length).toBeGreaterThan(0);

    for (const [key, doc] of entries) {
      expect(key).toBe(key.trim());
      expect(key.length).toBeGreaterThan(0);
      expect(key, `${key} key whitespace`).not.toMatch(/\s/);
      expect(doc.name, `${key} name`).toBe(key);
      expect(doc.name).toBe(doc.name.trim());
      expect(isNonEmpty(doc.sig), `${key} sig`).toBe(true);
      expect(doc.sig).toBe(doc.sig.trim());
      expect(doc.sig, `${key} sig newline`).not.toMatch(/[\r\n]/);
    }
  });

  it('每条记录仅包含完整的 name 与 sig 字段', () => {
    for (const [key, doc] of Object.entries(NNG_GENERATED_LEMMA_DOCS)) {
      const typed: NngGeneratedLemmaDoc = doc;
      expect(Object.keys(typed).sort(), key).toEqual(['name', 'sig']);
      expect(typeof typed.name, key).toBe('string');
      expect(typeof typed.sig, key).toBe('string');
    }
  });

  it('每个条目的中文与英文引理说明均非空', () => {
    const zhDocs: Record<string, string> = gamesZhContent.lemmaDocs;
    const enDocs: Record<string, string> = gamesEnContent.lemmaDocs;

    for (const key of Object.keys(NNG_GENERATED_LEMMA_DOCS)) {
      const zh = zhDocs[key];
      const en = enDocs[key];
      expect(isNonEmpty(zh ?? ''), `${key} zh note`).toBe(true);
      expect(isNonEmpty(en ?? ''), `${key} en note`).toBe(true);
    }
  });
});

describe('NNG_LEMMA_DOCS_META', () => {
  it('非空并与生成数据保持同一份键值与签名', () => {
    const metaEntries = Object.entries(NNG_LEMMA_DOCS_META);
    const generatedEntries = Object.entries(NNG_GENERATED_LEMMA_DOCS);

    expect(metaEntries.length).toBeGreaterThan(0);
    expect(metaEntries).toEqual(generatedEntries);
    expect(NNG_LEMMA_DOCS_META).toBe(NNG_GENERATED_LEMMA_DOCS);
  });

  it('未知键查找返回 undefined', () => {
    expect(NNG_LEMMA_DOCS_META['__missing_lemma__']).toBeUndefined();
    expect(NNG_GENERATED_LEMMA_DOCS['__missing_lemma__']).toBeUndefined();
  });
});
