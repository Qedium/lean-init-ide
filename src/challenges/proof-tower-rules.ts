/**
 * 证明爬塔 12 层声明式出牌规则结构表：文案由按语种懒加载的 challenges-content 提供。
 */
import { localizedAt } from '../i18n/content-store';
import type { LocalizedText } from '../i18n/core/types';
import { loadChallengesContent } from '../i18n/challenges-content';
import type {
  TowerFloorId,
  TowerGoalNode,
  TowerStepRule,
  TowerTacticId,
} from './proof-tower-types';

if (typeof window === 'undefined') {
  await Promise.all([loadChallengesContent('zh'), loadChallengesContent('en')]);
}

type RuleMeta = {
  target?: string | RegExp | { __regex: string; flags: string };
  rewrite?: {
    readonly pattern: RegExp | { __regex: string; flags: string };
    readonly replacement: string;
  };
  winWhenTarget?: string;
  nextTarget?: string;
  goals?: readonly Pick<TowerGoalNode, 'id' | 'target'>[];
  addHypotheses?: readonly string[];
  requireHypotheses?: readonly string[];
  requirePlayed?: readonly TowerTacticId[];
  forbidPlayed?: readonly TowerTacticId[];
  close?: boolean;
  win?: boolean;
  fail?: boolean;
  mismatchKeys?: readonly string[];
  hasMismatchMessage?: boolean;
  hasWinMessage?: boolean;
  hasMismatchByTarget?: boolean;
  hasGoals?: boolean;
};

const toRegExp = (value: unknown): RegExp => {
  const encoded = value as { __regex?: string; flags?: string };
  return new RegExp(encoded.__regex ?? '', encoded.flags ?? '');
};

const defineRule = (key: string, rawMeta: RuleMeta): TowerStepRule => {
  const {
    mismatchKeys,
    hasMismatchMessage,
    hasWinMessage,
    hasMismatchByTarget,
    hasGoals,
    rewrite,
    target,
    goals,
    ...rest
  } = rawMeta;
  const rule: Record<string, unknown> = { ...rest };
  if (target !== undefined) rule.target = typeof target === 'string' ? target : toRegExp(target);
  if (rewrite) {
    rule.rewrite = { pattern: toRegExp(rewrite.pattern), replacement: rewrite.replacement };
  }
  if (goals) {
    rule.goals = goals.map((goal, index) => ({
      ...goal,
      get label(): LocalizedText {
        return localizedAt('towerRules', key, `goals.${index}`);
      },
    }));
  }
  if (mismatchKeys) {
    rule.mismatchByTarget = Object.fromEntries(
      mismatchKeys.map((targetKey, index) => [
        targetKey,
        {
          get zh() {
            return localizedAt('towerRules', key, `mismatchByTarget.${index}`).zh;
          },
          get en() {
            return localizedAt('towerRules', key, `mismatchByTarget.${index}`).en;
          },
        },
      ]),
    );
  }
  const defineText = (field: string, enabled: boolean) => {
    if (!enabled) return;
    Object.defineProperty(rule, field, {
      enumerable: true,
      get: () => localizedAt('towerRules', key, field),
    });
  };
  defineText('message', true);
  defineText('mismatchMessage', Boolean(hasMismatchMessage));
  defineText('winMessage', Boolean(hasWinMessage));
  void hasMismatchByTarget;
  void hasGoals;
  return rule as unknown as TowerStepRule;
};

const RULES: Record<string, Record<string, TowerStepRule>> = (() => {
  const flat: Record<string, TowerStepRule> = {
    'f1.rfl': defineRule('f1.rfl', {
      win: true,
    }),
    'f1.intro_hp': defineRule('f1.intro_hp', {
      fail: true,
    }),
    'f2.rw_hx': defineRule('f2.rw_hx', {
      rewrite: {
        pattern: {
          __regex: '\\bx\\b',
          flags: '',
        },
        replacement: '3',
      },
      winWhenTarget: '3 + 2 = 5',
      hasMismatchMessage: true,
      hasWinMessage: true,
    }),
    'f2.rw_hy': defineRule('f2.rw_hy', {
      rewrite: {
        pattern: {
          __regex: '\\by\\b',
          flags: '',
        },
        replacement: '2',
      },
      winWhenTarget: '3 + 2 = 5',
      hasMismatchMessage: true,
      hasWinMessage: true,
    }),
    'f2.rfl': defineRule('f2.rfl', {
      fail: true,
    }),
    'f3.rw_rev_h1': defineRule('f3.rw_rev_h1', {
      rewrite: {
        pattern: {
          __regex: '\\ba\\b',
          flags: 'g',
        },
        replacement: 'b',
      },
      winWhenTarget: 'b = b',
      hasMismatchMessage: true,
      hasWinMessage: true,
    }),
    'f3.rw_h2': defineRule('f3.rw_h2', {
      rewrite: {
        pattern: {
          __regex: '\\bb\\b',
          flags: 'g',
        },
        replacement: 'c',
      },
      winWhenTarget: 'c = c',
      hasMismatchMessage: true,
      hasWinMessage: true,
    }),
    'f3.rw_rev_h2': defineRule('f3.rw_rev_h2', {
      rewrite: {
        pattern: {
          __regex: '\\bc\\b',
          flags: 'g',
        },
        replacement: 'b',
      },
      winWhenTarget: 'b = b',
      hasMismatchMessage: true,
      hasWinMessage: true,
    }),
    'f3.rw_h1': defineRule('f3.rw_h1', {
      rewrite: {
        pattern: {
          __regex: '\\bb\\b',
          flags: 'g',
        },
        replacement: 'a',
      },
      winWhenTarget: 'a = a',
      hasMismatchMessage: true,
      hasWinMessage: true,
    }),
    'f4.intro_hp': defineRule('f4.intro_hp', {
      target: 'P → R',
      nextTarget: 'R',
      addHypotheses: ['hp : P'],
      hasMismatchMessage: true,
    }),
    'f4.apply_hqr': defineRule('f4.apply_hqr', {
      target: 'R',
      nextTarget: 'Q',
      hasMismatchMessage: true,
    }),
    'f4.apply_hpq': defineRule('f4.apply_hpq', {
      target: 'Q',
      nextTarget: 'P',
      hasMismatchMessage: true,
    }),
    'f4.exact_hp': defineRule('f4.exact_hp', {
      target: 'P',
      requireHypotheses: ['hp : P'],
      win: true,
      hasMismatchMessage: true,
    }),
    'f5.constructor': defineRule('f5.constructor', {
      target: 'Q ∧ P',
      goals: [
        {
          id: 'left',
          target: 'Q',
        },
        {
          id: 'right',
          target: 'P',
        },
      ],
      hasMismatchMessage: true,
      hasGoals: true,
    }),
    'f5.exact_hq': defineRule('f5.exact_hq', {
      target: 'Q',
      close: true,
      hasMismatchMessage: true,
      hasWinMessage: true,
    }),
    'f5.exact_hp': defineRule('f5.exact_hp', {
      target: 'P',
      close: true,
      mismatchKeys: ['Q'],
      hasMismatchMessage: true,
      hasWinMessage: true,
      hasMismatchByTarget: true,
    }),
    'f6.unfold_withdraw': defineRule('f6.unfold_withdraw', {
      forbidPlayed: ['unfold_withdraw'],
      nextTarget: '(balance - amount) + amount = balance',
      hasMismatchMessage: true,
    }),
    'f6.omega': defineRule('f6.omega', {
      requirePlayed: ['unfold_withdraw'],
      win: true,
      hasMismatchMessage: true,
    }),
    'f6.exact_sub_add_cancel': defineRule('f6.exact_sub_add_cancel', {
      requirePlayed: ['unfold_withdraw'],
      win: true,
      hasMismatchMessage: true,
    }),
    'f6.rfl': defineRule('f6.rfl', {
      fail: true,
    }),
    'f7.use_witness': defineRule('f7.use_witness', {
      target: '∃ k : Nat, k + 4 = 7 ∧ ¬ (k = 4)',
      nextTarget: '3 + 4 = 7 ∧ ¬ (3 = 4)',
    }),
    'f7.constructor': defineRule('f7.constructor', {
      target: '3 + 4 = 7 ∧ ¬ (3 = 4)',
      goals: [
        {
          id: 'eq',
          target: '3 + 4 = 7',
        },
        {
          id: 'neq',
          target: '¬ (3 = 4)',
        },
      ],
      hasGoals: true,
    }),
    'f7.rfl': defineRule('f7.rfl', {
      target: '3 + 4 = 7',
      close: true,
    }),
    'f7.decide': defineRule('f7.decide', {
      target: '¬ (3 = 4)',
      win: true,
    }),
    'f8.induction_nat': defineRule('f8.induction_nat', {
      target: 'towerTriple n = 3 * n',
      goals: [
        {
          id: 'zero',
          target: 'towerTriple 0 = 3 * 0',
        },
        {
          id: 'succ',
          target: 'towerTriple (n + 1) = 3 * (n + 1)',
        },
      ],
      hasGoals: true,
    }),
    'f8.nat_zero': defineRule('f8.nat_zero', {
      target: 'towerTriple 0 = 3 * 0',
      close: true,
    }),
    'f8.nat_succ': defineRule('f8.nat_succ', {
      target: 'towerTriple (n + 1) = 3 * (n + 1)',
      win: true,
    }),
    'f9.induction_list': defineRule('f9.induction_list', {
      target: '(towerMerge xs ys).length = xs.length + ys.length',
      goals: [
        {
          id: 'nil',
          target: '(towerMerge [] ys).length = [].length + ys.length',
        },
        {
          id: 'cons',
          target: '(towerMerge (x :: xs) ys).length = (x :: xs).length + ys.length',
        },
      ],
      hasGoals: true,
    }),
    'f9.list_nil': defineRule('f9.list_nil', {
      target: '(towerMerge [] ys).length = [].length + ys.length',
      close: true,
    }),
    'f9.list_cons': defineRule('f9.list_cons', {
      target: '(towerMerge (x :: xs) ys).length = (x :: xs).length + ys.length',
      win: true,
    }),
    'f10.by_cases_prop': defineRule('f10.by_cases_prop', {
      target: 'P ∨ ¬ P',
      goals: [
        {
          id: 'pos',
          target: 'P',
        },
        {
          id: 'neg',
          target: '¬ P',
        },
      ],
      hasGoals: true,
    }),
    'f10.or_left': defineRule('f10.or_left', {
      target: 'P',
      close: true,
    }),
    'f10.or_right': defineRule('f10.or_right', {
      target: '¬ P',
      win: true,
    }),
    'f11.rw_add_mul': defineRule('f11.rw_add_mul', {
      target: '(a + b) * (a + b) = a * a + (a * b + b * a) + b * b',
      nextTarget: 'a * (a + b) + b * (a + b) = a * a + (a * b + b * a) + b * b',
    }),
    'f11.rw_mul_add': defineRule('f11.rw_mul_add', {
      target: 'a * (a + b) + b * (a + b) = a * a + (a * b + b * a) + b * b',
      nextTarget: '(a * a + a * b) + (b * a + b * b) = a * a + (a * b + b * a) + b * b',
    }),
    'f11.grind': defineRule('f11.grind', {
      target: '(a * a + a * b) + (b * a + b * b) = a * a + (a * b + b * a) + b * b',
      win: true,
    }),
    'f12.use_boss_witness': defineRule('f12.use_boss_witness', {
      target: '∃ k : Nat, k = n + 1 ∧ 2 * k = n + n + 2',
      nextTarget: 'n + 1 = n + 1 ∧ 2 * (n + 1) = n + n + 2',
    }),
    'f12.constructor': defineRule('f12.constructor', {
      target: 'n + 1 = n + 1 ∧ 2 * (n + 1) = n + n + 2',
      goals: [
        {
          id: 'eq',
          target: 'n + 1 = n + 1',
        },
        {
          id: 'arith',
          target: '2 * (n + 1) = n + n + 2',
        },
      ],
      hasGoals: true,
    }),
    'f12.rfl': defineRule('f12.rfl', {
      target: 'n + 1 = n + 1',
      close: true,
    }),
    'f12.omega': defineRule('f12.omega', {
      target: '2 * (n + 1) = n + n + 2',
      win: true,
    }),
  };
  const nested: Record<string, Record<string, TowerStepRule>> = {};
  for (const [key, rule] of Object.entries(flat)) {
    const [floorId, cardId] = key.split('.');
    if (!floorId || !cardId) continue;
    (nested[floorId] ??= {})[cardId] = rule;
  }
  return nested;
})();

export const towerStepRule = (
  floorId: TowerFloorId,
  cardId: TowerTacticId,
): TowerStepRule | undefined => RULES[floorId]?.[cardId];
