import { describe, expect, it } from 'vitest';
import { printExpr } from './proof-tower-ast';
import { EXTRA_TOWER_FLOORS } from './proof-tower-floors-extra';
import { TOWER_FLOORS, towerFloorById } from './proof-tower-floors';
import type { CardAction, TowerCard, TowerFloor, TowerMonsterId } from './proof-tower-types';

const isNonEmpty = (value: string): boolean => value.trim().length > 0;

const EXPECTED_IDS = [
  'f1',
  'f2',
  'f3',
  'f4',
  'f5',
  'f6',
  'f7',
  'f8',
  'f9',
  'f10',
  'f11',
  'f12',
] as const;

const VALID_MONSTERS: readonly TowerMonsterId[] = [
  'slime',
  'goblin',
  'golem',
  'sentinel',
  'hydra',
  'king',
  'wraith',
  'treant',
  'serpent',
  'oracle',
  'archmage',
  'titan',
];

const VALID_CARD_KINDS: readonly TowerCard['kind'][] = [
  'finish',
  'rewrite',
  'split',
  'logic',
  'auto',
];

const VALID_ACTION_KINDS: readonly CardAction['k'][] = [
  'rfl',
  'intro',
  'exact',
  'exact_lemma',
  'exact_or',
  'apply',
  'rw',
  'constructor',
  'left',
  'right',
  'cases',
  'byCases',
  'induction',
  'unfold',
  'refine',
  'simp',
  'decide',
  'omega',
  'grind',
];

const assertCardActionValid = (action: CardAction, context: string): void => {
  expect(VALID_ACTION_KINDS, `${context} action.k`).toContain(action.k);
  switch (action.k) {
    case 'intro':
      expect(isNonEmpty(action.name), `${context} intro.name`).toBe(true);
      break;
    case 'exact':
    case 'apply':
      expect(isNonEmpty(action.hyp), `${context} ${action.k}.hyp`).toBe(true);
      break;
    case 'exact_lemma':
      expect(action.lemma, `${context} exact_lemma.lemma`).toBe('Nat.sub_add_cancel');
      expect(isNonEmpty(action.arg), `${context} exact_lemma.arg`).toBe(true);
      break;
    case 'exact_or':
      expect(['inl', 'inr'], `${context} exact_or.side`).toContain(action.side);
      expect(isNonEmpty(action.hyp), `${context} exact_or.hyp`).toBe(true);
      break;
    case 'rw':
      expect(action.rules.length, `${context} rw.rules`).toBeGreaterThan(0);
      for (const rule of action.rules) {
        expect(isNonEmpty(rule.name), `${context} rw.rule.name`).toBe(true);
        if (rule.rev !== undefined) {
          expect(typeof rule.rev, `${context} rw.rule.rev`).toBe('boolean');
        }
      }
      break;
    case 'cases':
      expect(isNonEmpty(action.target), `${context} cases.target`).toBe(true);
      break;
    case 'byCases':
      expect(isNonEmpty(action.hyp), `${context} byCases.hyp`).toBe(true);
      expect(action.prop, `${context} byCases.prop`).toBeDefined();
      break;
    case 'induction':
      expect(isNonEmpty(action.target), `${context} induction.target`).toBe(true);
      expect(['nat', 'list'], `${context} induction.kind`).toContain(action.kind);
      break;
    case 'unfold':
      expect(isNonEmpty(action.name), `${context} unfold.name`).toBe(true);
      break;
    case 'refine':
      expect(action.witness, `${context} refine.witness`).toBeDefined();
      break;
    case 'simp':
      expect(action.names.length, `${context} simp.names`).toBeGreaterThan(0);
      for (const name of action.names) {
        expect(isNonEmpty(name), `${context} simp.name`).toBe(true);
      }
      if (action.only !== undefined) {
        expect(typeof action.only, `${context} simp.only`).toBe('boolean');
      }
      break;
    case 'rfl':
    case 'constructor':
    case 'left':
    case 'right':
    case 'decide':
    case 'omega':
    case 'grind':
      break;
  }
};

const isBossFloor = (floor: TowerFloor): boolean =>
  floor.monsterId === 'king' || floor.monsterId === 'titan';

describe('TOWER_FLOORS', () => {
  it('按 1F–6F 核心层与 7F–12F 扩展层顺序拼接为 12 层唯一连续序列', () => {
    expect(TOWER_FLOORS).toHaveLength(12);
    expect(EXTRA_TOWER_FLOORS).toHaveLength(6);

    const coreFloors = TOWER_FLOORS.slice(0, 6);
    const extraSlice = TOWER_FLOORS.slice(6);
    expect(coreFloors.map((floor) => floor.id)).toEqual(['f1', 'f2', 'f3', 'f4', 'f5', 'f6']);
    expect(extraSlice).toHaveLength(EXTRA_TOWER_FLOORS.length);
    for (const [index, extra] of EXTRA_TOWER_FLOORS.entries()) {
      expect(extraSlice[index], extra.id).toBe(extra);
    }

    const ids = TOWER_FLOORS.map((floor) => floor.id);
    const levels = TOWER_FLOORS.map((floor) => floor.level);
    expect(new Set(ids).size).toBe(TOWER_FLOORS.length);
    expect(new Set(levels).size).toBe(TOWER_FLOORS.length);
    expect(ids).toEqual([...EXPECTED_IDS]);
    expect(levels).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

    for (const floor of TOWER_FLOORS) {
      expect(Number.isInteger(floor.level), `${floor.id} integer level`).toBe(true);
      expect(floor.id, `${floor.id} matches level`).toBe(`f${floor.level}`);
    }
  });

  it('每层怪物唯一且 6F/12F Boss 层满足结构定义与证明目标契约', () => {
    const monsterIds = TOWER_FLOORS.map((floor) => floor.monsterId);
    expect(new Set(monsterIds).size).toBe(TOWER_FLOORS.length);
    for (const floor of TOWER_FLOORS) {
      expect(VALID_MONSTERS, `${floor.id} monsterId`).toContain(floor.monsterId);
    }

    const bossFloors = TOWER_FLOORS.filter(isBossFloor);
    expect(bossFloors.map((floor) => ({ id: floor.id, monsterId: floor.monsterId }))).toEqual([
      { id: 'f6', monsterId: 'king' },
      { id: 'f12', monsterId: 'titan' },
    ]);

    const f6 = towerFloorById('f6');
    expect(f6.parSteps).toBe(2);
    expect(f6.defs?.safeWithdraw).toBeDefined();
    expect(f6.defs?.safeWithdraw?.params).toEqual(['balance', 'amount']);
    expect(printExpr(f6.defs!.safeWithdraw!.body)).toBe('balance - amount');
    expect(f6.preambleCode).toContain('def safeWithdraw');
    expect(f6.starterCode.startsWith(f6.preambleCode!)).toBe(true);
    expect(f6.initialHypotheses).toEqual([
      'safeWithdraw := balance - amount',
      'h : amount ≤ balance',
    ]);
    expect(
      f6.deck.some((card) => card.action.k === 'unfold' && card.action.name === 'safeWithdraw'),
    ).toBe(true);
    expect(
      f6.deck.some(
        (card) =>
          card.action.k === 'exact_lemma' &&
          card.action.lemma === 'Nat.sub_add_cancel' &&
          card.action.arg === 'h',
      ),
    ).toBe(true);

    const f12 = towerFloorById('f12');
    expect(f12.parSteps).toBe(4);
    expect(f12.initialGoals[0]!.expr.k).toBe('exists');
    const witnessCard = f12.deck.find((card) => card.id === 'use_boss_witness');
    expect(witnessCard?.action.k).toBe('refine');
    if (witnessCard?.action.k === 'refine') {
      expect(printExpr(witnessCard.action.witness)).toBe('n + 1');
    }
    expect(f12.deck.map((card) => card.id)).toEqual([
      'use_boss_witness',
      'constructor',
      'rfl',
      'omega',
    ]);
  });

  it('每层步数梯度落在合法边界内且不超出卡组规模，extra_ap 门槛清晰划分', () => {
    expect(TOWER_FLOORS[0]!.parSteps).toBe(1);

    for (const floor of TOWER_FLOORS) {
      expect(Number.isInteger(floor.parSteps), `${floor.id} integer parSteps`).toBe(true);
      expect(floor.parSteps, `${floor.id} parSteps >= 1`).toBeGreaterThanOrEqual(1);
      expect(floor.parSteps, `${floor.id} parSteps <= 5`).toBeLessThanOrEqual(5);
      expect(floor.parSteps, `${floor.id} parSteps <= deck.length`).toBeLessThanOrEqual(
        floor.deck.length,
      );
    }

    const extraApEligible = TOWER_FLOORS.filter((floor) => floor.parSteps >= 3).map(
      (floor) => floor.id,
    );
    const standardApOnly = TOWER_FLOORS.filter((floor) => floor.parSteps < 3).map(
      (floor) => floor.id,
    );
    expect(extraApEligible).toEqual(['f4', 'f5', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12']);
    expect(standardApOnly).toEqual(['f1', 'f2', 'f3', 'f6']);
  });

  it('每层代码模板、前提代码、目标 AST 与双语渐进提示完整自洽', () => {
    for (const floor of TOWER_FLOORS) {
      expect(isNonEmpty(floor.headerCode), `${floor.id} headerCode`).toBe(true);
      expect(floor.headerCode, `${floor.id} theorem name`).toContain(`theorem tower_${floor.id}`);
      expect(floor.headerCode.trim().endsWith(':= by'), `${floor.id} header ends with := by`).toBe(
        true,
      );

      expect(isNonEmpty(floor.starterCode), `${floor.id} starterCode`).toBe(true);
      expect(floor.starterCode, `${floor.id} starter contains header`).toContain(floor.headerCode);
      expect(
        floor.starterCode.trim().endsWith('sorry'),
        `${floor.id} starter ends with sorry`,
      ).toBe(true);
      if (floor.preambleCode !== undefined) {
        expect(isNonEmpty(floor.preambleCode), `${floor.id} preambleCode`).toBe(true);
        expect(
          floor.starterCode.startsWith(floor.preambleCode),
          `${floor.id} starter starts with preamble`,
        ).toBe(true);
      } else {
        expect(
          floor.starterCode.startsWith(floor.headerCode),
          `${floor.id} starter starts with header`,
        ).toBe(true);
      }

      expect(isNonEmpty(floor.unlocksCode), `${floor.id} unlocksCode`).toBe(true);
      expect(floor.hints, `${floor.id} 3 progressive hints`).toHaveLength(3);

      expect(floor.initialGoals.length, `${floor.id} initialGoals`).toBeGreaterThan(0);
      const goalIds = floor.initialGoals.map((goal) => goal.id);
      expect(new Set(goalIds).size, `${floor.id} unique goal ids`).toBe(goalIds.length);
      for (const goal of floor.initialGoals) {
        expect(isNonEmpty(goal.id), `${floor.id} goal id`).toBe(true);
        expect(isNonEmpty(goal.target), `${floor.id} goal target`).toBe(true);
        expect(goal.target, `${floor.id} ${goal.id} target matches AST`).toBe(printExpr(goal.expr));
      }

      for (const locale of ['zh', 'en'] as const) {
        const texts = [
          floor.title[locale],
          floor.monsterName[locale],
          floor.premise[locale],
          floor.unlocks[locale],
          ...floor.hints.map((hint) => hint[locale]),
          ...floor.initialGoals.map((goal) => goal.label[locale]),
          ...floor.deck.flatMap((card) => [card.label[locale], card.hint[locale]]),
        ];
        for (const text of texts) {
          expect(isNonEmpty(text), `${floor.id}.${locale}`).toBe(true);
          expect(text, `${floor.id}.${locale} no undefined leak`).not.toContain('undefined');
        }
        expect(floor.title[locale], `${floor.id} title.${locale} level marker`).toContain(
          `${floor.level}F`,
        );
      }
    }
  });

  it('每层初始假设列表与结构化假设数组严格对齐且命名唯一', () => {
    for (const floor of TOWER_FLOORS) {
      expect(floor.initialHypotheses.length, `${floor.id} hyp length`).toBe(
        floor.initialHyps.length,
      );
      const hypNames = floor.initialHyps.map((hyp) => hyp.name);
      expect(new Set(hypNames).size, `${floor.id} unique hyp names`).toBe(hypNames.length);
      for (const rawHyp of floor.initialHypotheses) {
        expect(isNonEmpty(rawHyp), `${floor.id} initialHypotheses item`).toBe(true);
      }
      for (const hyp of floor.initialHyps) {
        expect(isNonEmpty(hyp.name), `${floor.id} hyp.name`).toBe(true);
        expect(hyp.type, `${floor.id} hyp.type`).toBeDefined();
        if (hyp.raw !== undefined) {
          expect(isNonEmpty(hyp.raw), `${floor.id} hyp.raw`).toBe(true);
        }
      }
    }

    expect(towerFloorById('f1').initialHyps).toEqual([]);
    expect(towerFloorById('f7').initialHyps).toEqual([]);
    expect(towerFloorById('f10').initialHyps.some((hyp) => hyp.raw === '[Decidable P]')).toBe(true);
  });

  it('每层卡组非空、卡牌 ID 层内唯一，所有 CardAction 载荷合法且引用有效假设或定义', () => {
    for (const floor of TOWER_FLOORS) {
      expect(floor.deck.length, `${floor.id} deck`).toBeGreaterThan(0);

      const cardIds = floor.deck.map((card) => card.id);
      expect(new Set(cardIds).size, `${floor.id} unique card ids`).toBe(cardIds.length);

      const availableHyps = new Set(floor.initialHyps.map((hyp) => hyp.name));
      for (const card of floor.deck) {
        if (card.action.k === 'intro') availableHyps.add(card.action.name);
        if (card.action.k === 'byCases') availableHyps.add(card.action.hyp);
      }

      for (const card of floor.deck) {
        const ctx = `${floor.id}.${card.id}`;
        expect(isNonEmpty(card.id), `${ctx} id`).toBe(true);
        expect(isNonEmpty(card.code), `${ctx} code`).toBe(true);
        expect(VALID_CARD_KINDS, `${ctx} kind`).toContain(card.kind);
        assertCardActionValid(card.action, ctx);

        if (card.action.k === 'apply' || card.action.k === 'exact') {
          expect(availableHyps, `${ctx} references known hyp`).toContain(card.action.hyp);
        }
        if (card.action.k === 'exact_lemma') {
          expect(availableHyps, `${ctx} exact_lemma arg in hyps`).toContain(card.action.arg);
        }
        if (card.action.k === 'exact_or') {
          expect(availableHyps, `${ctx} exact_or hyp in hyps`).toContain(card.action.hyp);
        }
        if (card.action.k === 'rw') {
          for (const rule of card.action.rules) {
            const isStdOrIh =
              rule.name === 'ih' || rule.name.startsWith('Nat.') || rule.name.startsWith('List.');
            if (!isStdOrIh) {
              expect(availableHyps, `${ctx} rw rule ${rule.name} in hyps`).toContain(rule.name);
            }
          }
        }
        if (card.action.k === 'unfold' && floor.defs) {
          expect(Object.keys(floor.defs), `${ctx} unfold target in defs`).toContain(
            card.action.name,
          );
        }
      }
    }
  });
});

describe('towerFloorById', () => {
  it('对全部 12 个真实楼层 ID 精确返回对应楼层引用', () => {
    for (const floor of TOWER_FLOORS) {
      const found = towerFloorById(floor.id);
      expect(found).toBe(floor);
      expect(found.id).toBe(floor.id);
      expect(found.level).toBe(floor.level);
      expect(found.monsterId).toBe(floor.monsterId);
    }
  });

  it('缺失、空串、越界/负数序号、未注册生成 ID 与原型键均安全回退到首层', () => {
    const fallback = TOWER_FLOORS[0]!;
    const invalidIds: Array<string | undefined> = [
      undefined,
      '',
      '   ',
      'f0',
      'f-1',
      'f-12',
      'f13',
      'f99',
      'f999',
      'f01',
      'f1.5',
      'f1 ',
      ' f1',
      'f1\n',
      'F1',
      'F12',
      '1',
      '1F',
      'tower_f1',
      'gen-',
      'gen-0',
      'gen-42',
      'nonexistent-floor',
      'toString',
      'constructor',
      '__proto__',
      'hasOwnProperty',
      'valueOf',
    ];

    for (const id of invalidIds) {
      const found = towerFloorById(id);
      expect(found, `id=${JSON.stringify(id)}`).toBe(fallback);
      expect(found.id, `id=${JSON.stringify(id)}`).toBe('f1');
      expect(found.level, `id=${JSON.stringify(id)}`).toBe(1);
    }
  });

  it('重复查询与回退查询不修改 TOWER_FLOORS 顺序或长度', () => {
    const snapshot = [...TOWER_FLOORS];

    expect(towerFloorById('f12').level).toBe(12);
    expect(towerFloorById('f-1').level).toBe(1);
    expect(towerFloorById('f13').level).toBe(1);
    expect(towerFloorById(undefined).level).toBe(1);
    expect(towerFloorById('f6').monsterId).toBe('king');

    expect(TOWER_FLOORS).toHaveLength(12);
    for (const [index, floor] of snapshot.entries()) {
      expect(TOWER_FLOORS[index]).toBe(floor);
    }
  });
});
