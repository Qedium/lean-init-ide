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

  it('集合论游戏：仅补全纯 Init 存在的 funext/propext 与 MySet.* 引理，排除 ext 与 Mathlib 引理', () => {
    // 行首 `ex`：只推荐实际存在的 exact / funext / propext，不推荐不存在的 ext
    const exMatches = suggestStepCompletions('ex', 2, stgUnion, 'zh');
    expect(exMatches.map((item) => item.label)).toEqual(['exact', 'funext', 'propext']);
    expect(exMatches.find((item) => item.label === 'ext')).toBeUndefined();
    const funextItem = exMatches.find((item) => item.label === 'funext');
    expect(funextItem?.nextValue).toBe('funext x');
    const propextItem = exMatches.find((item) => item.label === 'propext');
    expect(propextItem?.nextValue).toBe('apply propext');

    // `rw [MySet.` 补全 SET_THEORY_BASE_PRELUDE 中真实存在的声明，且不含 Mathlib 的 mem_union
    const mySetMatches = suggestStepCompletions('rw [MySet.', 10, stgUnion, 'en', 10);
    expect(mySetMatches.map((item) => item.label)).toContain('MySet.union');
    expect(mySetMatches.map((item) => item.label)).toContain('MySet.inter');

    const memMatches = suggestStepCompletions('rw [mem_', 8, stgUnion, 'en');
    expect(memMatches.map((item) => item.label)).not.toContain('mem_union');
    expect(memMatches.map((item) => item.label)).not.toContain('mem_inter_iff');
    expect(memMatches.map((item) => item.label)).toContain('stg_mem_inter');

    // `exact Or.` 与 `apply prop` 补全集合论常用构造子与公理
    const orMatches = suggestStepCompletions('exact Or.', 9, stgUnion, 'en');
    expect(orMatches.map((item) => item.label)).toEqual(['Or.inl', 'Or.inr']);
    expect(orMatches[0]?.nextValue).toBe('exact Or.inl');
    expect(orMatches[0]?.nextCaret).toBe('exact Or.inl'.length);

    const applyProp = suggestStepCompletions('apply prop', 10, stgUnion, 'zh');
    expect(applyProp[0]?.label).toBe('propext');
    expect(applyProp[0]?.nextValue).toBe('apply propext');
  });

  it('逻辑游戏：按 level.allowedTactics 严格过滤战术补全，不推荐未解锁战术，同时保留 Classical/Or/And 引理', () => {
    // logic-by-contra 的 allowedTactics 不含 contradiction/by_contra/left/right，不应误推
    const cMatches = suggestStepCompletions('c', 1, logicByContra, 'en');
    expect(cMatches.map((item) => item.label)).toEqual(['cases', 'constructor', 'exact']);
    expect(cMatches.map((item) => item.label)).not.toContain('contradiction');
    expect(cMatches.map((item) => item.label)).not.toContain('by_contra');

    expect(suggestStepCompletions('by_', 3, logicByContra, 'zh')).toEqual([]);
    expect(suggestStepCompletions('le', 2, logicByContra, 'en')).toEqual([]);
    expect(suggestStepCompletions('in', 2, logicByContra, 'zh')[0]?.label).toBe('intro');

    // 当关卡显式允许 by_contra / left / right 时正常推荐
    const expandedLogic = {
      ...logicByContra,
      allowedTactics: [...logicByContra.allowedTactics, 'by_contra', 'left', 'right'] as const,
    };
    expect(suggestStepCompletions('by_', 3, expandedLogic, 'zh')[0]?.label).toBe('by_contra');
    expect(suggestStepCompletions('le', 2, expandedLogic, 'en')[0]?.label).toBe('left');
    expect(suggestStepCompletions('ri', 2, expandedLogic, 'en')[0]?.label).toBe('right');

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

  it('去重已解锁与游戏内建引理、拒绝含空格括号参数，并在自定义战术不匹配时返回空', () => {
    const duplicated = { ...add4, unlockedLemmas: ['add_zero', 'add_zero'] };
    const bracket = suggestStepCompletions('rw [', 4, duplicated, 'zh');
    expect(bracket.filter((item) => item.label === 'add_zero')).toHaveLength(1);
    expect(suggestStepCompletions('rw [add zero', 11, add4, 'zh')).toEqual([]);

    const stgWithBuiltIn = { ...stgUnion, unlockedLemmas: ['MySet.mem'] };
    const scoped = suggestStepCompletions('rw [MySet.', 10, stgWithBuiltIn, 'en', 20);
    expect(scoped.filter((item) => item.label === 'MySet.mem')).toHaveLength(1);
    expect(suggestStepCompletions('q', 1, stgUnion, 'en')).toEqual([]);
    const customDisabled = {
      ...stgUnion,
      allowedTactics: stgUnion.allowedTactics.filter((t) => t !== 'funext' && t !== 'propext'),
    };
    expect(suggestStepCompletions('funext', 6, customDisabled, 'en')).toEqual([]);
  });

  it('在多参数括号中补全时不插入多余右括号，且右括号检测限定在当前行', () => {
    const midList = suggestStepCompletions('rw [add, add_succ]', 7, add4, 'zh');
    const addZero = midList.find((item) => item.label === 'add_zero');
    expect(addZero?.nextValue).toBe('rw [add_zero, add_succ]');
    expect(addZero?.nextCaret).toBe('rw [add_zero'.length);

    // 下一行出现的 `]` 不应抑制当前行自动补全右括号
    const nextLineBracket = suggestStepCompletions('rw [add\nrw [add_succ]', 7, add4, 'zh');
    const addZeroNext = nextLineBracket.find((item) => item.label === 'add_zero');
    expect(addZeroNext?.nextValue).toBe('rw [add_zero]\nrw [add_succ]');
    expect(addZeroNext?.nextCaret).toBe('rw [add_zero]'.length);

    // 同行若先遇到新的 `[` 再遇到 `]`，仍需补齐当前参数的 `]`
    const newBracketFirst = suggestStepCompletions('rw [add ; rw [add_succ]', 7, add4, 'zh');
    const addZeroNew = newBracketFirst.find((item) => item.label === 'add_zero');
    expect(addZeroNew?.nextValue).toBe('rw [add_zero] ; rw [add_succ]');
  });
});
