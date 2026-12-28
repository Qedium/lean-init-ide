// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getLemmaDoc, NNG_LEMMA_DOCS } from './nng-lemma-docs';

describe('NNG_LEMMA_DOCS 引理图鉴元数据', () => {
  it('图鉴非空且每个条目包含非空名称、签名与双语说明', () => {
    const entries = Object.entries(NNG_LEMMA_DOCS);
    expect(entries.length).toBeGreaterThan(0);

    for (const [key, doc] of entries) {
      expect(doc.name, key).toBe(key);
      expect(doc.sig.trim().length, key).toBeGreaterThan(0);
      expect(doc.note.zh.trim().length, key).toBeGreaterThan(0);
      expect(doc.note.en.trim().length, key).toBeGreaterThan(0);
    }
  });
});

describe('getLemmaDoc 引理查询与兜底', () => {
  it('已注册引理可通过名称取回对应文档对象', () => {
    for (const [name, doc] of Object.entries(NNG_LEMMA_DOCS)) {
      const resolved = getLemmaDoc(name);
      expect(resolved, name).toBe(doc);
      expect(resolved.name, name).toBe(name);
      expect(resolved.sig, name).toBe(doc.sig);
    }
  });

  it('未知引理名返回兜底文档且不污染图鉴', () => {
    const knownCount = Object.keys(NNG_LEMMA_DOCS).length;
    const fallback = getLemmaDoc('unknown_lemma_name');

    expect(fallback.name).toBe('unknown_lemma_name');
    expect(fallback.sig).toBe('unknown_lemma_name');
    expect(fallback.note.zh.trim().length).toBeGreaterThan(0);
    expect(fallback.note.en.trim().length).toBeGreaterThan(0);
    expect(fallback.note.zh).toContain('[unknown_lemma_name]');
    expect(fallback.note.en).toContain('[unknown_lemma_name]');
    expect(fallback.note.zh).not.toContain('{name}');
    expect(fallback.note.en).not.toContain('{name}');
    expect(Object.keys(NNG_LEMMA_DOCS)).not.toContain('unknown_lemma_name');
    expect(Object.keys(NNG_LEMMA_DOCS)).toHaveLength(knownCount);
  });

  it('空引理名同样返回兜底文档而不抛出异常', () => {
    let fallback: ReturnType<typeof getLemmaDoc> | undefined;
    expect(() => {
      fallback = getLemmaDoc('');
    }).not.toThrow();

    expect(fallback?.name).toBe('');
    expect(fallback?.sig).toBe('');
    expect(fallback?.note.zh.trim().length).toBeGreaterThan(0);
    expect(fallback?.note.en.trim().length).toBeGreaterThan(0);
    expect(fallback?.note.zh).not.toContain('{name}');
    expect(fallback?.note.en).not.toContain('{name}');
  });
});
