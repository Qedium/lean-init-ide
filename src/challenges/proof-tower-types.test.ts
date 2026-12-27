import { describe, expect, expectTypeOf, it } from 'vitest';
import { readContent, registerContent } from '../i18n/content-store';
import type { LocalizedText } from '../i18n/core/types';
import type { Locale } from '../i18n/locale-meta';
import { eq, n, type Expr } from './proof-tower-ast';
import { TOWER_FLOORS } from './proof-tower-floors';
import {
  localizeTowerFloor,
  type TowerCard,
  type TowerFloor,
  type TowerFloorId,
  type TowerFloorMeta,
  type TowerMonsterId,
  type TowerRelicId,
} from './proof-tower-types';

const LOCALES: readonly Locale[] = ['zh', 'en'];

const deepFreeze = <T>(value: T): T => {
  if (value !== null && typeof value === 'object') {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
};

const registerFloorContent = (id: string, zh: unknown, en: unknown): void => {
  for (const [locale, entry] of [
    ['zh', zh],
    ['en', en],
  ] as const) {
    const existing = (readContent('towerFloors', locale) ?? {}) as Record<string, unknown>;
    registerContent('towerFloors', locale, { ...existing, [id]: entry });
  }
};

const fixtureMeta = (overrides: Partial<TowerFloorMeta> = {}): TowerFloorMeta => ({
  id: 'gen-fixture',
  level: 99,
  monsterId: 'titan',
  headerCode: 'theorem tower_gen : 2 = 2 := by',
  starterCode: 'theorem tower_gen : 2 = 2 := by\n  sorry\n',
  initialHypotheses: [],
  initialHyps: [],
  initialGoals: [{ id: 'main', expr: eq(n(2), n(2)), target: '2 = 2' }],
  hintCount: 0,
  deck: [],
  parSteps: 1,
  unlocksCode: 'rfl',
  ...overrides,
});

describe('TowerFloor 类型契约', () => {
  it('localizeTowerFloor 接收结构元数据并返回完整楼层类型', () => {
    expectTypeOf(localizeTowerFloor).parameters.toEqualTypeOf<[TowerFloorMeta]>();
    expectTypeOf(localizeTowerFloor).returns.toEqualTypeOf<TowerFloor>();
    expectTypeOf<TowerFloor['monsterName']>().toEqualTypeOf<LocalizedText>();
    expectTypeOf<TowerFloor['title']>().toEqualTypeOf<LocalizedText>();
    expectTypeOf<TowerFloor['premise']>().toEqualTypeOf<LocalizedText>();
    expectTypeOf<TowerFloor['unlocks']>().toEqualTypeOf<LocalizedText>();
    expectTypeOf<TowerFloor['hints']>().toMatchTypeOf<readonly LocalizedText[]>();
    expectTypeOf<TowerFloor['deck']>().toMatchTypeOf<readonly TowerCard[]>();
    expectTypeOf<TowerFloorMeta['preambleCode']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<TowerFloorMeta['defs']>().toEqualTypeOf<
      Record<string, { params: string[]; body: Expr }> | undefined
    >();
    expectTypeOf<LocalizedText>().toEqualTypeOf<Readonly<Record<Locale, string>>>();
  });

  it('楼层、怪物与遗物 ID 联合类型覆盖契约取值', () => {
    expectTypeOf<'f1'>().toExtend<TowerFloorId>();
    expectTypeOf<'f12'>().toExtend<TowerFloorId>();
    expectTypeOf<'gen-42'>().toExtend<TowerFloorId>();
    expectTypeOf<'f13'>().not.toExtend<TowerFloorId>();
    expectTypeOf<'slime'>().toExtend<TowerMonsterId>();
    expectTypeOf<'titan'>().toExtend<TowerMonsterId>();
    expectTypeOf<'dragon'>().not.toExtend<TowerMonsterId>();
    expectTypeOf<TowerRelicId>().toEqualTypeOf<'reflex_lens' | 'shield_ward' | 'extra_ap'>();
  });
});

describe('localizeTowerFloor', () => {
  it('展开结构字段并按 id 惰性解析双语展示文案', () => {
    const meta = fixtureMeta({
      id: 'f1',
      level: 1,
      monsterId: 'slime',
      headerCode: 'theorem tower_f1 : 2 + 2 = 4 := by',
      starterCode: 'theorem tower_f1 : 2 + 2 = 4 := by\n  sorry\n',
      hintCount: 3,
      deck: [
        { id: 'rfl', code: 'rfl', action: { k: 'rfl' }, kind: 'finish' },
        { id: 'intro_hp', code: 'intro hp', action: { k: 'intro', name: 'hp' }, kind: 'logic' },
      ],
      parSteps: 1,
      unlocksCode: 'rfl',
    });
    const floor = localizeTowerFloor(meta);

    expect(floor.id).toBe('f1');
    expect(floor.level).toBe(1);
    expect(floor.monsterId).toBe('slime');
    expect(floor.headerCode).toBe(meta.headerCode);
    expect(floor.starterCode).toBe(meta.starterCode);
    expect(floor.initialHypotheses).toEqual([]);
    expect(floor.initialHyps).toEqual([]);
    expect(floor.parSteps).toBe(1);
    expect(floor.unlocksCode).toBe('rfl');
    expect('hintCount' in floor).toBe(false);

    expect(floor.monsterName.zh).toBe('镜像史莱姆');
    expect(floor.monsterName.en).toBe('Mirror Slime');
    expect(floor.title.zh).toContain('1F');
    expect(floor.title.en).toContain('1F');
    expect(floor.title.zh).not.toBe(floor.title.en);
    expect(floor.premise.zh.length).toBeGreaterThan(0);
    expect(floor.premise.en.length).toBeGreaterThan(0);
    expect(floor.premise.zh).not.toBe(floor.premise.en);
    expect(floor.unlocks.zh).not.toBe(floor.unlocks.en);

    expect(floor.initialGoals).toHaveLength(1);
    expect(floor.initialGoals[0]!.id).toBe('main');
    expect(floor.initialGoals[0]!.expr).toEqual(meta.initialGoals[0]!.expr);
    expect(floor.initialGoals[0]!.target).toBe('2 = 2');
    expect(floor.initialGoals[0]!.label.zh).toBe('主目标');
    expect(floor.initialGoals[0]!.label.en).toBe('Main Goal');

    expect(floor.hints).toHaveLength(3);
    for (const hint of floor.hints) {
      expect(hint.zh.length).toBeGreaterThan(0);
      expect(hint.en.length).toBeGreaterThan(0);
    }

    expect(floor.deck).toHaveLength(2);
    expect(floor.deck.map((card) => card.id)).toEqual(['rfl', 'intro_hp']);
    expect(floor.deck.map((card) => card.code)).toEqual(['rfl', 'intro hp']);
    for (const card of floor.deck) {
      expect(card.label.zh.length).toBeGreaterThan(0);
      expect(card.label.en.length).toBeGreaterThan(0);
      expect(card.hint.zh.length).toBeGreaterThan(0);
      expect(card.hint.en.length).toBeGreaterThan(0);
    }
    expect(floor.deck[0]!.action).toEqual({ k: 'rfl' });
    expect(floor.deck[1]!.kind).toBe('logic');
  });

  it('首次访问后才注册的文案包会被惰性读取，缺失路径回退为空串', () => {
    const floor = localizeTowerFloor(
      fixtureMeta({
        id: 'gen-lazy',
        hintCount: 1,
        deck: [{ id: 'rfl', code: 'rfl', action: { k: 'rfl' }, kind: 'finish' }],
      }),
    );

    for (const locale of LOCALES) {
      expect(floor.title[locale]).toBe('');
      expect(floor.monsterName[locale]).toBe('');
      expect(floor.premise[locale]).toBe('');
      expect(floor.unlocks[locale]).toBe('');
      expect(floor.hints[0]![locale]).toBe('');
      expect(floor.deck[0]!.label[locale]).toBe('');
      expect(floor.deck[0]!.hint[locale]).toBe('');
      expect(floor.initialGoals[0]!.label[locale]).toBe('');
    }
    expect(typeof floor.title.zh).toBe('string');

    registerFloorContent(
      'gen-lazy',
      { title: '惰性标题', hints: ['惰性提示'], deck: [{ label: '惰性牌面' }] },
      { title: 'Lazy title', hints: ['Lazy hint'], deck: [{ label: 'Lazy card' }] },
    );

    expect(floor.title.zh).toBe('惰性标题');
    expect(floor.title.en).toBe('Lazy title');
    expect(floor.hints[0]!.zh).toBe('惰性提示');
    expect(floor.hints[0]!.en).toBe('Lazy hint');
    expect(floor.deck[0]!.label.zh).toBe('惰性牌面');
    expect(floor.deck[0]!.label.en).toBe('Lazy card');
    expect(floor.deck[0]!.hint.zh).toBe('');
    expect(floor.premise.zh).toBe('');
    expect(floor.monsterName.en).toBe('');
  });

  it('不修改入参元数据且可安全处理冻结样本', () => {
    const meta = fixtureMeta({
      id: 'gen-immutable',
      monsterId: 'golem',
      preambleCode: 'def helper := 1\n',
      hintCount: 1,
      initialHypotheses: ['h : 2 = 2'],
      initialHyps: [{ name: 'h', type: eq(n(2), n(2)) }],
      initialGoals: [{ id: 'main', expr: n(2), target: '2' }],
      deck: [{ id: 'rfl', code: 'rfl', action: { k: 'rfl' }, kind: 'finish' }],
      defs: { helper: { params: [], body: n(1) } },
    });
    const snapshot = JSON.parse(JSON.stringify(meta));
    deepFreeze(meta);

    const floor = localizeTowerFloor(meta);

    expect(meta).toEqual(snapshot);
    expect('label' in meta.initialGoals[0]!).toBe(false);
    expect('label' in meta.deck[0]!).toBe(false);
    expect('hint' in meta.deck[0]!).toBe(false);
    expect(floor.initialGoals[0]).not.toBe(meta.initialGoals[0]);
    expect(floor.deck[0]).not.toBe(meta.deck[0]);
    expect(floor.initialGoals).not.toBe(meta.initialGoals);
    expect(floor.deck).not.toBe(meta.deck);
    expect(floor.preambleCode).toBe(meta.preambleCode);
    expect(floor.defs).toEqual(meta.defs);
  });

  it('缺省可选字段时不出现 undefined 展示值', () => {
    const meta = fixtureMeta({ id: 'gen-minimal', hintCount: 0, deck: [] });
    const floor = localizeTowerFloor(meta);

    expect('preambleCode' in floor).toBe(false);
    expect('defs' in floor).toBe(false);
    expect(floor.preambleCode).toBeUndefined();
    expect(floor.defs).toBeUndefined();
    expect(floor.hints).toEqual([]);
    expect(floor.deck).toEqual([]);
    for (const value of Object.values(floor)) {
      expect(value).not.toBeUndefined();
    }
    for (const display of [floor.monsterName, floor.title, floor.premise, floor.unlocks]) {
      expect(display.zh).toBe('');
      expect(display.en).toBe('');
    }
  });

  it('多行文本与特殊字符原样保留在双语展示字段中', () => {
    const zhTitle = '边界层\n第二行 <& "引号">';
    const enTitle = 'Edge floor\nLine 2 <& "quotes">';
    const zhPremise = '第一行\n第二行 & <tag> "双引号" \'单引号\' 😀';
    const enPremise = 'Line one\nLine two & <tag> "double" \'single\' 😀';
    registerFloorContent(
      'gen-edge',
      {
        monsterName: '边界怪 <&>',
        title: zhTitle,
        premise: zhPremise,
        initialGoals: ['主目标 <&>'],
        hints: ['提示一\n换行', '提示二 <&>'],
        deck: [
          { label: '牌 <一> & "label"', hint: '多行\n提示 😀' },
          { label: '第二张', hint: '只有提示' },
        ],
        unlocks: '解锁 <&>',
      },
      {
        monsterName: 'Edge monster <&>',
        title: enTitle,
        premise: enPremise,
        initialGoals: ['Main goal <&>'],
        hints: ['Hint one\nnewline', 'Hint two <&>'],
        deck: [
          { label: 'Card <one> & "label"', hint: 'Multiline\nhint 😀' },
          { label: 'Second card', hint: 'Hint only' },
        ],
        unlocks: 'Unlock <&>',
      },
    );

    const floor = localizeTowerFloor(
      fixtureMeta({
        id: 'gen-edge',
        preambleCode: 'def helper := 1\n-- <&> note\n',
        hintCount: 2,
        deck: [
          { id: 'rfl', code: 'rfl', action: { k: 'rfl' }, kind: 'finish' },
          { id: 'omega', code: 'omega', action: { k: 'omega' }, kind: 'auto' },
        ],
      }),
    );

    expect(floor.monsterName.zh).toBe('边界怪 <&>');
    expect(floor.monsterName.en).toBe('Edge monster <&>');
    expect(floor.title.zh).toBe(zhTitle);
    expect(floor.title.en).toBe(enTitle);
    expect(floor.premise.zh).toBe(zhPremise);
    expect(floor.premise.en).toBe(enPremise);
    expect(floor.premise.zh.split('\n')).toHaveLength(2);
    expect(floor.unlocks.zh).toBe('解锁 <&>');
    expect(floor.unlocks.en).toBe('Unlock <&>');
    expect(floor.initialGoals[0]!.label.zh).toBe('主目标 <&>');
    expect(floor.initialGoals[0]!.label.en).toBe('Main goal <&>');
    expect(floor.hints.map((hint) => hint.zh)).toEqual(['提示一\n换行', '提示二 <&>']);
    expect(floor.hints.map((hint) => hint.en)).toEqual(['Hint one\nnewline', 'Hint two <&>']);
    expect(floor.deck.map((card) => card.label.zh)).toEqual(['牌 <一> & "label"', '第二张']);
    expect(floor.deck.map((card) => card.hint.en)).toEqual(['Multiline\nhint 😀', 'Hint only']);
    expect(floor.preambleCode).toBe('def helper := 1\n-- <&> note\n');
  });

  it('真实楼层元数据样本在双语下展示字段完整且无 undefined 泄漏', () => {
    expect(TOWER_FLOORS.length).toBeGreaterThan(0);
    expect(new Set(TOWER_FLOORS.map((floor) => floor.id)).size).toBe(TOWER_FLOORS.length);

    for (const floor of TOWER_FLOORS) {
      expect('hintCount' in floor, floor.id).toBe(false);
      expect(floor.level).toBeGreaterThan(0);
      expect(floor.headerCode.length, floor.id).toBeGreaterThan(0);
      expect(floor.starterCode.length, floor.id).toBeGreaterThan(0);
      expect(floor.parSteps, floor.id).toBeGreaterThan(0);
      expect(floor.unlocksCode.length, floor.id).toBeGreaterThan(0);
      expect(floor.initialGoals.length, floor.id).toBeGreaterThan(0);
      expect(floor.hints.length, floor.id).toBeGreaterThan(0);
      expect(floor.deck.length, floor.id).toBeGreaterThan(0);

      for (const locale of LOCALES) {
        const displayTexts = [
          floor.monsterName[locale],
          floor.title[locale],
          floor.premise[locale],
          floor.unlocks[locale],
          ...floor.hints.map((hint) => hint[locale]),
          ...floor.deck.flatMap((card) => [card.label[locale], card.hint[locale]]),
          ...floor.initialGoals.map((goal) => goal.label[locale]),
        ];
        for (const text of displayTexts) {
          expect(typeof text, `${floor.id}:${locale}`).toBe('string');
          expect(text.trim().length, `${floor.id}:${locale}`).toBeGreaterThan(0);
          expect(text, `${floor.id}:${locale}`).not.toContain('undefined');
        }
        for (const card of floor.deck) {
          expect(card.id.length, `${floor.id}:${locale}`).toBeGreaterThan(0);
          expect(card.code.length, `${floor.id}:${locale}`).toBeGreaterThan(0);
        }
        for (const goal of floor.initialGoals) {
          expect(goal.id.length, `${floor.id}:${locale}`).toBeGreaterThan(0);
          expect(goal.target.length, `${floor.id}:${locale}`).toBeGreaterThan(0);
          expect(goal.expr, `${floor.id}:${locale}`).toBeDefined();
        }
      }
    }
  });
});
