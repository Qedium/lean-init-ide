import { describe, expect, it } from 'vitest';
import { nngChip, nngText } from './nng-level-types';

describe('nngText', () => {
  it('精确返回 { zh, en } 并保留空字符串', () => {
    expect(nngText('加法', 'Addition')).toEqual({ zh: '加法', en: 'Addition' });
    expect(nngText('', '')).toEqual({ zh: '', en: '' });
    expect(nngText('', 'En only')).toEqual({ zh: '', en: 'En only' });
    expect(nngText('仅中文', '')).toEqual({ zh: '仅中文', en: '' });
  });

  it('保留 Unicode 数学符号与原始空白', () => {
    const zh = '∀ ε > 0，∃ N，使得 n ≥ N ⇒ |aₙ − L| < ε';
    const en = '∀ ε > 0, ∃ N with n ≥ N → aₙ ≤ L ∧ x ≠ y';
    const text = nngText(zh, en);

    expect(text).toEqual({ zh, en });
    expect(text.zh).toBe(zh);
    expect(text.en).toBe(en);
    expect(Object.keys(text)).toEqual(['zh', 'en']);
  });

  it('每次调用返回新的独立对象', () => {
    const first = nngText('等价', 'equiv');
    const second = nngText('等价', 'equiv');

    expect(first).not.toBe(second);
    expect(first).toEqual(second);
  });
});

describe('nngChip', () => {
  it('按源码签名顺序映射 label、snippet 与 kind 字段', () => {
    const label = nngText('反身性', 'Reflexivity');
    const chip = nngChip(label, 'rfl', 'tactic');

    expect(chip).toEqual({ label, snippet: 'rfl', kind: 'tactic' });
    expect(chip.label).toBe(label);
    expect(chip.snippet).toBe('rfl');
    expect(chip.kind).toBe('tactic');
    expect(Object.keys(chip)).toEqual(['label', 'snippet', 'kind']);
  });

  it('支持 tactic 与 lemma 两种显式 kind', () => {
    const tactic = nngChip(nngText('化简', 'Simplify'), 'simp', 'tactic');
    const lemma = nngChip(nngText('零加', 'add_zero'), 'Nat.add_zero', 'lemma');

    expect(tactic.kind).toBe('tactic');
    expect(tactic.snippet).toBe('simp');
    expect(lemma.kind).toBe('lemma');
    expect(lemma.snippet).toBe('Nat.add_zero');
    expect(lemma.label).toEqual({ zh: '零加', en: 'add_zero' });
  });

  it('保留空 snippet 与 Unicode 标签内容', () => {
    const label = nngText('∀ ∀ ∃ ≤', '∀ ∃ ≤');
    const chip = nngChip(label, '', 'tactic');

    expect(chip).toEqual({ label, snippet: '', kind: 'tactic' });
  });
});
