import { describe, expect, it } from 'vitest';
import { gameLevelBySlug } from './game-registry';
import { nngLevelBySlug } from './nng-levels';
import { suggestStepCompletions } from './nng-step-autocomplete';

describe('NNG 与扩展游戏单步输入框自动补全（nng-step-autocomplete）', () => {
  const add4 = nngLevelBySlug('addition-4')!;
  const stgUnion = gameLevelBySlug('stg-union-comm')!;
  const logicByContra = gameLevelBySlug('logic-by-contra')!;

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

  it('集合论游戏：补全 ext/funext/propext 等战术与 mem_union/mem_inter_iff 等引理，且前缀匹配优先于子串匹配', () => {
    // 行首 `ex`：前缀命中 `exact` / `ext` 排在子串命中 `funext` / `propext` 之前
    const exMatches = suggestStepCompletions('ex', 2, stgUnion, 'zh');
    expect(exMatches.slice(0, 2).map((item) => item.label)).toEqual(['exact', 'ext']);
    expect(exMatches.map((item) => item.label)).toContain('funext');
    expect(exMatches.map((item) => item.label)).toContain('propext');
    const extItem = exMatches.find((item) => item.label === 'ext');
    expect(extItem?.nextValue).toBe('ext x');
    expect(extItem?.detail).toContain('∈');

    // `rw [mem_` 与 `simp [mem_`：前缀命中 `mem_*` 排在子串命中 `stg_mem_*` 之前
    const memMatches = suggestStepCompletions('rw [mem_', 8, stgUnion, 'en');
    expect(memMatches.slice(0, 4).map((item) => item.label)).toEqual([
      'mem_compl_iff',
      'mem_inter_iff',
      'mem_sdiff',
      'mem_union',
    ]);
    expect(memMatches.slice(4).map((item) => item.label)).toEqual([
      'stg_mem_inter',
      'stg_mem_union_left',
    ]);
    expect(memMatches[0]?.nextValue).toBe('rw [mem_compl_iff]');

    // `exact Or.` 与 `apply prop` 补全集合论常用构造子与公理
    const orMatches = suggestStepCompletions('exact Or.', 9, stgUnion, 'en');
    expect(orMatches.map((item) => item.label)).toEqual(['Or.inl', 'Or.inr']);
    expect(orMatches[0]?.nextValue).toBe('exact Or.inl');
    expect(orMatches[0]?.nextCaret).toBe('exact Or.inl'.length);

    const applyProp = suggestStepCompletions('apply prop', 10, stgUnion, 'zh');
    expect(applyProp[0]?.label).toBe('propext');
    expect(applyProp[0]?.nextValue).toBe('apply propext');
  });

  it('逻辑游戏：补全 intro/cases/constructor/left/right/by_contra 及 Classical/Or/And 引理，保持前缀优先排序', () => {
    // `c`：前缀命中 `cases` / `constructor` / `contradiction` 排在子串命中 `by_contra` 之前
    const cMatches = suggestStepCompletions('c', 1, logicByContra, 'en');
    expect(cMatches.slice(0, 3).map((item) => item.label)).toEqual([
      'cases',
      'constructor',
      'contradiction',
    ]);
    expect(cMatches.map((item) => item.label)).toContain('by_contra');

    // 精确/前缀命中 `by_contra`、`left`、`right`、`intro`
    expect(suggestStepCompletions('by_', 3, logicByContra, 'zh')[0]?.label).toBe('by_contra');
    expect(suggestStepCompletions('le', 2, logicByContra, 'en')[0]?.label).toBe('left');
    expect(suggestStepCompletions('ri', 2, logicByContra, 'en')[0]?.label).toBe('right');
    expect(suggestStepCompletions('in', 2, logicByContra, 'zh')[0]?.label).toBe('intro');

    // `exact Classical.` 与 `exact logic_` 参数位补全
    const classicalMatches = suggestStepCompletions('exact Classical.', 16, logicByContra, 'zh');
    expect(classicalMatches.map((item) => item.label)).toEqual([
      'Classical.byContradiction',
      'Classical.em',
    ]);
    expect(classicalMatches[0]?.nextValue).toBe('exact Classical.byContradiction');

    const unlockedMatches = suggestStepCompletions('exact logic_and', 15, logicByContra, 'en');
    expect(unlockedMatches.map((item) => item.label)).toEqual([
      'logic_and_assoc',
      'logic_and_comm',
    ]);
  });

  it('空白或已输入完整非括号指令时返回空列表', () => {
    expect(suggestStepCompletions('', 0, add4, 'zh')).toEqual([]);
    expect(suggestStepCompletions('rfl ', 4, add4, 'zh')).toEqual([]);
    expect(suggestStepCompletions('rw [add_zero]', 13, add4, 'zh')).toEqual([]);
  });
});
