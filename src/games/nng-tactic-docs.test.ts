import { describe, expect, it } from 'vitest';
import { nngLevelBySlug } from './nng-levels';
import {
  getLemmaInspectorDoc,
  getTacticInspectorDoc,
  groupInventoryLemmas,
  NNG_TACTIC_DOCS,
} from './nng-tactic-docs';
import type { NngTacticId } from './nng-level-types';

describe('NNG4 战术/定理极简说明书与分组（nng-tactic-docs）', () => {
  it('覆盖全部 NngTacticId，均提供签名、双语说明与至少 1 条用法示例', () => {
    const ids = Object.keys(NNG_TACTIC_DOCS) as NngTacticId[];
    expect(ids.length).toBeGreaterThanOrEqual(30);
    for (const id of ids) {
      const entry = NNG_TACTIC_DOCS[id];
      expect(entry.signature.trim(), id).not.toBe('');
      expect(entry.summary.zh.trim(), `${id}:zh`).not.toBe('');
      expect(entry.summary.en.trim(), `${id}:en`).not.toBe('');
      expect(entry.examples.length, `${id}:examples`).toBeGreaterThan(0);
    }
  });

  it('rw 说明书按本关解锁进度过滤示例，并把光标定位在 [] 内', () => {
    const lvl2 = nngLevelBySlug('tutorial-2')!;
    const rwDoc = getTacticInspectorDoc('rw', lvl2);
    expect(rwDoc.kind).toBe('tactic');
    expect(rwDoc.insertSnippet).toBe('rw []');
    expect(rwDoc.cursorOffset).toBe(4);
    expect(rwDoc.runSnippet).toBeUndefined();
    expect(rwDoc.examples.map((item) => item.code)).toEqual(['rw [h]', 'rw [← h]']);

    const unlockedDoc = getTacticInspectorDoc('rw', {
      quickChips: lvl2.quickChips,
      allowedTactics: ['rw', 'rw_rev'],
      unlockedLemmas: ['add_comm'],
    });
    expect(unlockedDoc.examples.map((item) => item.code)).toEqual([
      'rw [h]',
      'rw [← h]',
      'rw [add_comm b c]',
    ]);

    const lockedRevDoc = getTacticInspectorDoc('rw', {
      quickChips: lvl2.quickChips,
      allowedTactics: ['rw'],
      unlockedLemmas: [],
    });
    expect(lockedRevDoc.examples.map((item) => item.code)).toEqual(['rw [h]']);

    const rflDoc = getTacticInspectorDoc('rfl', lvl2);
    expect(rflDoc.insertSnippet).toBe('rfl');
    expect(rflDoc.runSnippet).toBe('rfl');

    const rwRevDoc = getTacticInspectorDoc('rw_rev', lvl2);
    expect(rwRevDoc.title).toBe('rw [← ...]');
    expect(rwRevDoc.insertSnippet).toBe('rw [← ]');
    expect(rwRevDoc.cursorOffset).toBe(6);
  });

  it('定理说明书按正/反向开关生成默认指令并自动补充显式传参示例', () => {
    const forward = getLemmaInspectorDoc('add_comm', false, true);
    expect(forward.kind).toBe('lemma');
    expect(forward.signature).toBe('a + b = b + a');
    expect(forward.insertSnippet).toBe('rw [add_comm]');
    expect(forward.runSnippet).toBe('rw [add_comm]');
    expect(forward.examples.map((item) => item.code)).toEqual([
      'rw [add_comm]',
      'rw [← add_comm]',
      'rw [add_comm a b]',
    ]);

    const reversed = getLemmaInspectorDoc('add_comm', true, true);
    expect(reversed.insertSnippet).toBe('rw [← add_comm]');
    expect(reversed.runSnippet).toBe('rw [← add_comm]');

    const noRev = getLemmaInspectorDoc('add_zero', false, false);
    expect(noRev.examples.map((item) => item.code)).toEqual(['rw [add_zero]']);
  });

  it('groupInventoryLemmas 按数学主题分组且不丢失任何定理', () => {
    const input = [
      'zero_eq',
      'add_zero',
      'mul_zero',
      'pow_zero',
      'le_refl',
      'succ_inj',
      'custom_fact',
      'add_comm',
    ];
    const groups = groupInventoryLemmas(input);
    expect(groups.map((g) => g.key)).toEqual([
      'numerals',
      'add',
      'mul',
      'pow',
      'le',
      'succ',
      'other',
    ]);
    expect(groups.find((g) => g.key === 'add')?.lemmas).toEqual(['add_zero', 'add_comm']);
    expect(groups.flatMap((g) => g.lemmas).sort()).toEqual([...input].sort());
  });
});
