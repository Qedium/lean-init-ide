import { describe, expect, it } from 'vitest';
import { nngLevelBySlug } from './nng-levels';
import { suggestStepCompletions } from './nng-step-autocomplete';

describe('NNG 单步输入框自动补全（nng-step-autocomplete）', () => {
  const add4 = nngLevelBySlug('addition-4')!;

  it('在 rw [ 括号内提示本关已解锁定理，支持前缀过滤与自动闭合 ]', () => {
    const allInBracket = suggestStepCompletions('rw [', 4, add4, 'zh');
    expect(allInBracket.length).toBeGreaterThan(0);
    expect(allInBracket.every((item) => item.kind === 'lemma')).toBe(true);

    const addMatches = suggestStepCompletions('rw [add', 7, add4, 'zh');
    expect(addMatches.slice(0, 3).map((item) => item.label)).toEqual([
      'add_comm',
      'add_succ',
      'add_zero',
    ]);
    expect(addMatches.map((item) => item.label)).toContain('zero_add');
    expect(addMatches[0]?.nextValue).toBe('rw [add_comm]');
    expect(addMatches[0]?.nextCaret).toBe('rw [add_comm]'.length);

    // 括号内已有闭合 `]` 且带反向 `←` 时不重复追加 `]`
    const revExisting = suggestStepCompletions('rw [← z]', 7, add4, 'zh');
    expect(revExisting[0]?.label).toBe('zero_add');
    expect(revExisting[0]?.nextValue).toBe('rw [← zero_add]');
    expect(revExisting[0]?.nextCaret).toBe('rw [← zero_add'.length);

    // 逗号后续引理也能补全
    const secondArg = suggestStepCompletions('rw [add_zero, s', 15, add4, 'en');
    expect(secondArg.some((item) => item.label === 'succ_add')).toBe(true);
  });

  it('在行首输入战术前缀时提示本关允许战术，补全 rw 后光标落入 [] 内', () => {
    const rMatches = suggestStepCompletions('r', 1, add4, 'zh');
    const rwItem = rMatches.find((item) => item.label === 'rw');
    expect(rwItem).toBeDefined();
    expect(rwItem?.nextValue).toBe('rw []');
    expect(rwItem?.nextCaret).toBe(4);

    const indMatches = suggestStepCompletions('ind', 3, add4, 'en');
    expect(indMatches[0]?.label).toBe('induction');
    expect(indMatches[0]?.nextValue).toMatch(/^induction\b/);
  });

  it('空白或已输入完整非括号指令时返回空列表', () => {
    expect(suggestStepCompletions('', 0, add4, 'zh')).toEqual([]);
    expect(suggestStepCompletions('rfl ', 4, add4, 'zh')).toEqual([]);
    expect(suggestStepCompletions('rw [add_zero]', 13, add4, 'zh')).toEqual([]);
  });
});
