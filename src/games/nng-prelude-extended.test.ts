import { describe, expect, it } from 'vitest';
import {
  buildGameLevel,
  buildGamePrelude,
  gameHint,
  gameText,
  gameWorld,
  LOGIC_BASE_PRELUDE,
  SET_THEORY_BASE_PRELUDE,
  type GameLevel,
  type GameLevelInput,
  type GameWorld,
} from './nng-prelude-extended';

const makeLevelInput = (overrides: Partial<GameLevelInput> = {}): GameLevelInput => ({
  slug: 'sample-level',
  world: 'stg-basics',
  order: 1,
  theoremName: 'sample_theorem',
  title: gameText('示例', 'Sample'),
  story: gameText('故事', 'Story'),
  goalPreview: 'goal',
  hints: [gameHint('提示', 'Hint')],
  statement: 'theorem sample_theorem : True',
  proof: '  trivial',
  conclusion: gameText('完成', 'Done'),
  allowedTactics: ['rfl', 'trivial'],
  ...overrides,
});

describe('gameText', () => {
  it('精确返回中英双语对象并保留空值与 Unicode', () => {
    expect(gameText('集合', 'Set')).toEqual({ zh: '集合', en: 'Set' });
    expect(gameText('', '')).toEqual({ zh: '', en: '' });
    expect(gameText('∀ x ∈ ∅, x = x', '∀ x ≤ y')).toEqual({
      zh: '∀ x ∈ ∅, x = x',
      en: '∀ x ≤ y',
    });
  });
});

describe('gameHint', () => {
  it('默认 hidden 与 strict 均为 false', () => {
    const hint = gameHint('提示', 'Hint');

    expect(hint).toEqual({
      text: { zh: '提示', en: 'Hint' },
      hidden: false,
      strict: false,
    });
    expect(Object.keys(hint)).toEqual(['text', 'hidden', 'strict']);
  });

  it('支持显式 hidden 与 strict 组合', () => {
    expect(gameHint('隐藏', 'Hidden', true)).toEqual({
      text: { zh: '隐藏', en: 'Hidden' },
      hidden: true,
      strict: false,
    });
    expect(gameHint('严格', 'Strict', false, true)).toEqual({
      text: { zh: '严格', en: 'Strict' },
      hidden: false,
      strict: true,
    });
    expect(gameHint('双重', 'Both', true, true)).toEqual({
      text: { zh: '双重', en: 'Both' },
      hidden: true,
      strict: true,
    });
  });
});

describe('gameWorld', () => {
  it('原样保留所有世界字段与双语元数据', () => {
    const input: Omit<GameWorld, 'game'> & { readonly game: GameWorld['game'] } = {
      id: 'stg-basics',
      game: 'set-theory',
      order: 1,
      badge: '01',
      title: gameText('集合基础', 'Set Basics'),
      subtitle: gameText('从零开始', 'From Scratch'),
      summary: gameText('摘要', 'Summary'),
    };
    const world = gameWorld(input);

    expect(world).toEqual(input);
    expect(world).toBe(input);
    expect(Object.keys(world)).toEqual([
      'id',
      'game',
      'order',
      'badge',
      'title',
      'subtitle',
      'summary',
    ]);
  });
});

describe('buildGameLevel', () => {
  it('按源码契约补齐 game、number、statement、starter、solution 与 preludeTheorem', () => {
    const level = buildGameLevel(makeLevelInput());

    expect(level.game).toBe('set-theory');
    expect(level.number).toBe(1);
    expect(level.slug).toBe('sample-level');
    expect(level.world).toBe('stg-basics');
    expect(level.order).toBe(1);
    expect(level.theoremName).toBe('sample_theorem');
    expect(level.title).toEqual({ zh: '示例', en: 'Sample' });
    expect(level.story).toEqual({ zh: '故事', en: 'Story' });
    expect(level.goalPreview).toBe('goal');
    expect(level.hints).toHaveLength(1);
    expect(level.conclusion).toEqual({ zh: '完成', en: 'Done' });
    expect(level.allowedTactics).toEqual(['rfl', 'trivial']);
    expect(level.statement).toEqual({
      zh: 'theorem sample_theorem : True',
      en: 'theorem sample_theorem : True',
    });
    expect(level.starter).toEqual({
      zh: 'theorem sample_theorem : True := by\n  sorry\n',
      en: 'theorem sample_theorem : True := by\n  sorry\n',
    });
    expect(level.solution).toEqual({
      zh: 'theorem sample_theorem : True := by\n  trivial\n',
      en: 'theorem sample_theorem : True := by\n  trivial\n',
    });
    expect(level.preludeTheorem).toBe('axiom sample_theorem : True');
  });

  it('支持显式 game、number 覆盖并对多行证明缩进两格', () => {
    const level = buildGameLevel(
      makeLevelInput({
        game: 'logic',
        world: 'logic-natural',
        order: 4,
        number: 9,
        statement: '  theorem multi_line : True ∧ True  ',
        proof: 'constructor\n\n  · trivial\n  · trivial',
      }),
    );

    expect(level.game).toBe('logic');
    expect(level.number).toBe(9);
    expect(level.statement.zh).toBe('theorem multi_line : True ∧ True');
    expect(level.starter.zh).toBe('theorem multi_line : True ∧ True := by\n  sorry\n');
    expect(level.solution.zh).toBe(
      'theorem multi_line : True ∧ True := by\n  constructor\n\n    · trivial\n    · trivial\n',
    );
    expect(level.preludeTheorem).toBe('axiom multi_line : True ∧ True');
  });
});

describe('基础前导常量', () => {
  it('集合论与逻辑基础前导非空且包含纯 Init 关键定义', () => {
    expect(SET_THEORY_BASE_PRELUDE.trim().length).toBeGreaterThan(0);
    expect(LOGIC_BASE_PRELUDE.trim().length).toBeGreaterThan(0);

    for (const symbol of [
      'def MySet',
      'def mem',
      'def empty',
      'def univ',
      'def subset',
      'def union',
      'def inter',
      'def compl',
      'def sdiff',
      'def powerset',
    ]) {
      expect(SET_THEORY_BASE_PRELUDE).toContain(symbol);
    }
    expect(SET_THEORY_BASE_PRELUDE).toContain('namespace MySet');
    expect(SET_THEORY_BASE_PRELUDE).toContain('end MySet');
    expect(SET_THEORY_BASE_PRELUDE).not.toContain('Mathlib');
    expect(SET_THEORY_BASE_PRELUDE).not.toContain('import ');
    expect(LOGIC_BASE_PRELUDE).toContain('Lean 4.36.0');
    expect(LOGIC_BASE_PRELUDE).toContain('Init only');
    expect(LOGIC_BASE_PRELUDE).not.toContain('Mathlib');
  });
});

describe('buildGamePrelude', () => {
  const levelA = buildGameLevel(
    makeLevelInput({ slug: 'a', order: 1, statement: 'theorem a : True' }),
  );
  const levelB = buildGameLevel(
    makeLevelInput({ slug: 'b', order: 2, statement: 'theorem b : True' }),
  );
  const levelC = buildGameLevel(
    makeLevelInput({ slug: 'c', order: 3, statement: 'theorem c : True' }),
  );
  const levels: readonly GameLevel[] = [levelA, levelB, levelC];

  it('set-theory 与 logic 游戏中首个关卡均精确返回各自基础前导', () => {
    expect(buildGamePrelude(SET_THEORY_BASE_PRELUDE, levels, 'a')).toBe(SET_THEORY_BASE_PRELUDE);
    expect(buildGamePrelude(LOGIC_BASE_PRELUDE, levels, 'a')).toBe(LOGIC_BASE_PRELUDE);
  });

  it('按基础前导 + 空行 + 此前关卡 axiom 段拼接且不泄露当前及后续关卡', () => {
    const preludeB = buildGamePrelude(SET_THEORY_BASE_PRELUDE, levels, 'b');
    expect(preludeB).toBe(`${SET_THEORY_BASE_PRELUDE}\n\n${levelA.preludeTheorem}`);
    expect(preludeB).not.toContain(levelB.preludeTheorem);
    expect(preludeB).not.toContain(levelC.preludeTheorem);

    const preludeC = buildGamePrelude(LOGIC_BASE_PRELUDE, levels, 'c');
    expect(preludeC).toBe(
      `${LOGIC_BASE_PRELUDE}\n\n${levelA.preludeTheorem}\n${levelB.preludeTheorem}`,
    );
    expect(preludeC).not.toContain(levelC.preludeTheorem);
  });

  it('未知或空 slug 直接回退为基础前导', () => {
    expect(buildGamePrelude(SET_THEORY_BASE_PRELUDE, levels, 'missing')).toBe(
      SET_THEORY_BASE_PRELUDE,
    );
    expect(buildGamePrelude(LOGIC_BASE_PRELUDE, levels, '')).toBe(LOGIC_BASE_PRELUDE);
    expect(buildGamePrelude(SET_THEORY_BASE_PRELUDE, [], 'a')).toBe(SET_THEORY_BASE_PRELUDE);
  });
});
