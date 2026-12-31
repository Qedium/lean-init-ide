import { describe, expect, it } from 'vitest';
import {
  add,
  all,
  and,
  app,
  cons,
  eq,
  ex,
  exprEq,
  le,
  len,
  mul,
  n,
  nil,
  not,
  or,
  printExpr,
  sub,
  succ,
  v,
  type Expr,
} from './proof-tower-ast';
import {
  INIT_REWRITE_LEMMAS,
  TOWER_RELICS,
  isReflexLensReady,
  stepKernel,
} from './proof-tower-kernel';
import type {
  CardAction,
  TowerFloor,
  TowerGoalNode,
  TowerHyp,
  TowerState,
} from './proof-tower-types';

const goalOf = (expr: Expr, hyps?: TowerHyp[]): TowerGoalNode => ({
  id: 'g1',
  label: { zh: '目标', en: 'Goal' },
  expr,
  target: printExpr(expr),
  ...(hyps ? { hyps } : {}),
});

const stateOf = (
  expr: Expr,
  overrides: Partial<TowerState> = {},
  hyps: TowerHyp[] = [],
): TowerState => ({
  floorId: 'f1',
  hypotheses: hyps.map((h) => `${h.name} : ${printExpr(h.type)}`),
  hyps,
  goals: [goalOf(expr, hyps)],
  played: [],
  script: [],
  cursor: [],
  hp: 3,
  maxHp: 3,
  ap: 2,
  mistakes: 0,
  cleared: false,
  defeated: false,
  relicId: null,
  relicUsed: false,
  lastError: null,
  lastEvent: null,
  ...overrides,
});

const floorOf = (overrides: Partial<TowerFloor> = {}): TowerFloor => ({
  id: 'f1',
  level: 1,
  monsterId: 'slime',
  monsterName: { zh: '史莱姆', en: 'Slime' },
  title: { zh: '标题', en: 'Title' },
  premise: { zh: '前提', en: 'Premise' },
  headerCode: '',
  starterCode: '',
  initialHypotheses: [],
  initialHyps: [],
  initialGoals: [],
  hints: [],
  deck: [],
  parSteps: 1,
  unlocks: { zh: '解锁', en: 'Unlocks' },
  unlocksCode: '',
  ...overrides,
});

const act = (action: CardAction): CardAction => action;

describe('INIT_REWRITE_LEMMAS', () => {
  it('暴露完整且新增的 Init 改写引理集合', () => {
    expect(Object.keys(INIT_REWRITE_LEMMAS).sort()).toEqual(
      [
        'List.length_cons',
        'List.length_nil',
        'Nat.add_comm',
        'Nat.add_mul',
        'Nat.add_succ',
        'Nat.add_zero',
        'Nat.mul_add',
        'Nat.mul_succ',
        'Nat.mul_zero',
        'Nat.succ_add',
        'Nat.zero_add',
      ].sort(),
    );
  });

  it('Nat.zero_add 与 Nat.add_zero 仅正向化简零加减', () => {
    const a = v('a');
    expect(INIT_REWRITE_LEMMAS['Nat.zero_add']!.match(add(n(0), a), false)).toEqual({
      from: add(n(0), a),
      to: a,
    });
    expect(INIT_REWRITE_LEMMAS['Nat.zero_add']!.match(add(n(1), a), false)).toBeNull();
    expect(INIT_REWRITE_LEMMAS['Nat.zero_add']!.match(add(n(0), a), true)).toBeNull();

    expect(INIT_REWRITE_LEMMAS['Nat.add_zero']!.match(add(a, n(0)), false)).toEqual({
      from: add(a, n(0)),
      to: a,
    });
    expect(INIT_REWRITE_LEMMAS['Nat.add_zero']!.match(add(a, n(1)), false)).toBeNull();
    expect(INIT_REWRITE_LEMMAS['Nat.add_zero']!.match(add(a, n(0)), true)).toBeNull();
  });

  it('Nat.succ_add 与 Nat.add_succ 支持正向与反向改写', () => {
    const a = v('a');
    const b = v('b');
    const succAddForward = INIT_REWRITE_LEMMAS['Nat.succ_add']!.match(add(succ(a), b), false);
    expect(exprEq(succAddForward!.to, succ(add(a, b)))).toBe(true);
    const succAddReverse = INIT_REWRITE_LEMMAS['Nat.succ_add']!.match(succ(add(a, b)), true);
    expect(exprEq(succAddReverse!.to, add(succ(a), b))).toBe(true);
    expect(INIT_REWRITE_LEMMAS['Nat.succ_add']!.match(succ(add(a, b)), false)).toBeNull();

    const addSuccForward = INIT_REWRITE_LEMMAS['Nat.add_succ']!.match(add(a, succ(b)), false);
    expect(exprEq(addSuccForward!.to, succ(add(a, b)))).toBe(true);
    const addSuccReverse = INIT_REWRITE_LEMMAS['Nat.add_succ']!.match(succ(add(a, b)), true);
    expect(exprEq(addSuccReverse!.to, add(a, succ(b)))).toBe(true);
  });

  it('Nat.add_comm 交换加法两侧且无匹配时返回 null', () => {
    const a = v('a');
    const b = v('b');
    const hit = INIT_REWRITE_LEMMAS['Nat.add_comm']!.match(eq(add(a, b), b), false);
    expect(hit).toEqual({ from: add(a, b), to: add(b, a) });
    expect(INIT_REWRITE_LEMMAS['Nat.add_comm']!.match(eq(a, b), false)).toBeNull();
  });

  it('Nat.add_mul 与 Nat.mul_add 支持双向分配律改写', () => {
    const a = v('a');
    const b = v('b');
    const c = v('c');

    const addMulForward = INIT_REWRITE_LEMMAS['Nat.add_mul']!.match(mul(add(a, b), c), false);
    expect(exprEq(addMulForward!.to, add(mul(a, c), mul(b, c)))).toBe(true);
    const addMulReverse = INIT_REWRITE_LEMMAS['Nat.add_mul']!.match(
      add(mul(a, c), mul(b, c)),
      true,
    );
    expect(exprEq(addMulReverse!.to, mul(add(a, b), c))).toBe(true);
    expect(
      INIT_REWRITE_LEMMAS['Nat.add_mul']!.match(add(mul(a, c), mul(b, v('d'))), true),
    ).toBeNull();

    const mulAddForward = INIT_REWRITE_LEMMAS['Nat.mul_add']!.match(mul(a, add(b, c)), false);
    expect(exprEq(mulAddForward!.to, add(mul(a, b), mul(a, c)))).toBe(true);
    const mulAddReverse = INIT_REWRITE_LEMMAS['Nat.mul_add']!.match(
      add(mul(a, b), mul(a, c)),
      true,
    );
    expect(exprEq(mulAddReverse!.to, mul(a, add(b, c)))).toBe(true);
    expect(
      INIT_REWRITE_LEMMAS['Nat.mul_add']!.match(add(mul(a, b), mul(v('d'), c)), true),
    ).toBeNull();
  });

  it('Nat.mul_succ 同时识别 succ 与右结合 +1 形式', () => {
    const a = v('a');
    const b = v('b');
    const fromSucc = INIT_REWRITE_LEMMAS['Nat.mul_succ']!.match(mul(a, succ(b)), false);
    expect(exprEq(fromSucc!.to, add(mul(a, b), a))).toBe(true);
    const fromAddOne = INIT_REWRITE_LEMMAS['Nat.mul_succ']!.match(mul(a, add(b, n(1))), false);
    expect(exprEq(fromAddOne!.to, add(mul(a, b), a))).toBe(true);
    expect(INIT_REWRITE_LEMMAS['Nat.mul_succ']!.match(mul(a, add(b, n(2))), false)).toBeNull();
  });

  it('Nat.mul_zero 与 List.length_* 覆盖零乘与列表长度', () => {
    const a = v('a');
    const x = v('x');
    const xs = v('xs');
    expect(INIT_REWRITE_LEMMAS['Nat.mul_zero']!.match(mul(a, n(0)), false)).toEqual({
      from: mul(a, n(0)),
      to: n(0),
    });
    expect(INIT_REWRITE_LEMMAS['Nat.mul_zero']!.match(mul(a, n(2)), false)).toBeNull();

    expect(INIT_REWRITE_LEMMAS['List.length_nil']!.match(len(nil), false)).toEqual({
      from: len(nil),
      to: n(0),
    });
    const consHit = INIT_REWRITE_LEMMAS['List.length_cons']!.match(len(cons(x, xs)), false);
    expect(exprEq(consHit!.to, add(len(xs), n(1)))).toBe(true);
    expect(INIT_REWRITE_LEMMAS['List.length_cons']!.match(len(xs), false)).toBeNull();
  });
});

describe('TOWER_RELICS', () => {
  it('定义三类唯一遗物并提供双语名称与效果文案', () => {
    expect(TOWER_RELICS.map((relic) => relic.id)).toEqual([
      'reflex_lens',
      'shield_ward',
      'extra_ap',
    ]);
    expect(new Set(TOWER_RELICS.map((relic) => relic.id)).size).toBe(TOWER_RELICS.length);
    for (const relic of TOWER_RELICS) {
      for (const field of [relic.name, relic.effect]) {
        expect(field.zh.trim().length).toBeGreaterThan(0);
        expect(field.en.trim().length).toBeGreaterThan(0);
      }
    }
  });
});

describe('isReflexLensReady', () => {
  it('目标已通过 whnf 相等时高亮 rfl', () => {
    expect(isReflexLensReady(stateOf(eq(add(v('a'), n(0)), v('a'))))).toBe(true);
    expect(isReflexLensReady(stateOf(eq(n(2), n(2))))).toBe(true);
  });

  it('towerTriple 0 = 0 基例被视为自反可闭合', () => {
    expect(isReflexLensReady(stateOf(eq(app('towerTriple', n(0)), n(0))))).toBe(true);
    expect(isReflexLensReady(stateOf(eq(app('towerTriple', n(1)), n(0))))).toBe(false);
  });

  it('清关、空目标、非等式目标与不相等等式均不亮起', () => {
    expect(isReflexLensReady(stateOf(eq(n(1), n(1)), { cleared: true }))).toBe(false);
    expect(isReflexLensReady(stateOf(eq(n(1), n(1)), { goals: [] }))).toBe(false);
    expect(isReflexLensReady(stateOf(and(v('P'), v('Q'))))).toBe(false);
    expect(isReflexLensReady(stateOf(eq(v('a'), v('b'))))).toBe(false);
  });

  it('仅检查首个活动目标', () => {
    const first = goalOf(and(v('P'), v('Q')));
    const second = goalOf(eq(n(1), n(1)));
    const state = stateOf(and(v('P'), v('Q')), { goals: [first, second] });
    expect(isReflexLensReady(state)).toBe(false);
  });
});

describe('stepKernel', () => {
  it('清关或目标为空时原样返回状态', () => {
    const cleared = stateOf(eq(n(1), n(1)), { cleared: true });
    expect(stepKernel(cleared, floorOf(), 'rfl', { k: 'rfl' })).toBe(cleared);
    const empty = stateOf(eq(n(1), n(1)), { goals: [] });
    expect(stepKernel(empty, floorOf(), 'rfl', { k: 'rfl' })).toBe(empty);
  });

  it('已战败状态再出牌按 RUN_DEFEATED 计错且 HP 钳制在 0', () => {
    const state = stateOf(eq(n(1), n(2)), {
      defeated: true,
      hp: 0,
      mistakes: 1,
    });
    const next = stepKernel(state, floorOf(), 'rfl', act({ k: 'rfl' }));
    expect(next.lastError?.code).toBe('RUN_DEFEATED');
    expect(next.hp).toBe(0);
    expect(next.defeated).toBe(true);
    expect(next.mistakes).toBe(2);
    expect(next.lastEvent?.ok).toBe(false);
  });

  it('行动力耗尽时拒绝出牌并返回 OUT_OF_AP', () => {
    const state = stateOf(eq(n(1), n(1)), { ap: 0 });
    const next = stepKernel(state, floorOf(), 'rfl', { k: 'rfl' });
    expect(next.lastError?.code).toBe('OUT_OF_AP');
    expect(next.mistakes).toBe(1);
    expect(next.hp).toBe(2);
    expect(next.played).toEqual([]);
  });

  it('成功出牌扣减 AP、记录出牌与脚本，且不修改原状态', () => {
    const state = stateOf(eq(n(1), n(1)));
    const next = stepKernel(state, floorOf(), 'rfl', { k: 'rfl' });
    expect(next.cleared).toBe(true);
    expect(next.goals).toEqual([]);
    expect(next.ap).toBe(1);
    expect(next.played).toEqual(['rfl']);
    expect(next.script).toEqual([{ k: 'rfl' }]);
    expect(next.lastError).toBeNull();
    expect(next.lastEvent?.ok).toBe(true);
    expect(state.cleared).toBe(false);
    expect(state.script).toEqual([]);
  });

  it('refl 目标通过 whnf 与 towerTriple 基例闭合', () => {
    const viaWhnf = stepKernel(stateOf(eq(add(v('a'), n(0)), v('a'))), floorOf(), 'rfl', {
      k: 'rfl',
    });
    expect(viaWhnf.cleared).toBe(true);
    const base = stepKernel(stateOf(eq(app('towerTriple', n(0)), n(0))), floorOf(), 'rfl', {
      k: 'rfl',
    });
    expect(base.cleared).toBe(true);
  });

  it('rfl 对不相等等式或非等式目标返回 RFL_MISMATCH', () => {
    const mismatch = stepKernel(stateOf(eq(n(1), n(2))), floorOf(), 'rfl', { k: 'rfl' });
    expect(mismatch.lastError?.code).toBe('RFL_MISMATCH');
    expect(mismatch.lastError?.expected).toBe('1');
    expect(mismatch.lastError?.actual).toBe('2');
    expect(mismatch.cleared).toBe(false);
    expect(mismatch.ap).toBe(2);

    const nonEq = stepKernel(stateOf(and(v('P'), v('Q'))), floorOf(), 'rfl', { k: 'rfl' });
    expect(nonEq.lastError?.code).toBe('RFL_MISMATCH');
  });

  it('intro 引入蕴含前提与全称变量并处理同名绑定', () => {
    const fromImp = stepKernel(
      stateOf(impExpr(), {}, []),
      floorOf(),
      'intro_h',
      act({ k: 'intro', name: 'h' }),
    );
    expect(fromImp.goals[0]!.target).toBe('Q');
    expect(fromImp.hyps).toEqual([{ name: 'h', type: v('P') }]);
    expect(fromImp.hypotheses).toEqual(['h : P']);
    expect(fromImp.script).toEqual([{ k: 'intro', name: 'h' }]);

    const forall = all('n', 'Nat', eq(v('n'), v('n')));
    const renamed = stepKernel(stateOf(forall), floorOf(), 'intro_m', {
      k: 'intro',
      name: 'm',
    });
    expect(renamed.goals[0]!.target).toBe('m = m');
    expect(renamed.hyps[0]).toEqual({ name: 'm', type: v('Nat') });

    const sameName = stepKernel(stateOf(forall), floorOf(), 'intro_n', {
      k: 'intro',
      name: 'n',
    });
    expect(sameName.goals[0]!.target).toBe('n = n');
  });

  it('intro 对非蕴含/全称目标返回 INTRO_NOT_IMP', () => {
    const next = stepKernel(stateOf(eq(n(1), n(1))), floorOf(), 'intro_x', {
      k: 'intro',
      name: 'x',
    });
    expect(next.lastError?.code).toBe('INTRO_NOT_IMP');
    expect(next.lastError?.expected).toBe('A → B');
  });

  it('exact 仅在假设类型与目标完全相同且假设存在时闭合', () => {
    const hyps: TowerHyp[] = [{ name: 'h', type: v('P') }];
    const ok = stepKernel(stateOf(v('P'), {}, hyps), floorOf(), 'exact_h', {
      k: 'exact',
      hyp: 'h',
    });
    expect(ok.cleared).toBe(true);
    expect(ok.script).toEqual([{ k: 'exact', expr: 'h' }]);

    const mismatch = stepKernel(stateOf(v('Q'), {}, hyps), floorOf(), 'exact_h', {
      k: 'exact',
      hyp: 'h',
    });
    expect(mismatch.lastError?.code).toBe('EXACT_MISMATCH');
    expect(mismatch.lastError?.expected).toBe('Q');
    expect(mismatch.lastError?.actual).toBe('P');

    const missing = stepKernel(stateOf(v('P')), floorOf(), 'exact_h', {
      k: 'exact',
      hyp: 'h',
    });
    expect(missing.lastError?.actual).toBe('missing hypothesis');
  });

  it('exact_lemma 用 Nat.sub_add_cancel 闭合 (b - a) + a = b', () => {
    const a = v('a');
    const b = v('b');
    const hyps: TowerHyp[] = [{ name: 'h', type: le(a, b) }];
    const goal = eq(add(sub(b, a), a), b);
    const ok = stepKernel(stateOf(goal, {}, hyps), floorOf(), 'exact_lemma', {
      k: 'exact_lemma',
      lemma: 'Nat.sub_add_cancel',
      arg: 'h',
    });
    expect(ok.cleared).toBe(true);
    expect(ok.script).toEqual([{ k: 'exact', expr: 'Nat.sub_add_cancel h' }]);

    const badGoal = stepKernel(stateOf(eq(add(sub(b, a), a), a), {}, hyps), floorOf(), 'x', {
      k: 'exact_lemma',
      lemma: 'Nat.sub_add_cancel',
      arg: 'h',
    });
    expect(badGoal.lastError?.code).toBe('EXACT_MISMATCH');
  });

  it('exact_or 分别校验 inl 非否定目标与 inr 否定目标', () => {
    const hyps: TowerHyp[] = [
      { name: 'h', type: v('P') },
      { name: 'nh', type: not(v('P')) },
    ];
    const inl = stepKernel(stateOf(v('P'), {}, hyps), floorOf(), 'or_left', {
      k: 'exact_or',
      side: 'inl',
      hyp: 'h',
    });
    expect(inl.cleared).toBe(true);
    expect(inl.script).toEqual([{ k: 'exact', expr: 'Or.inl h' }]);

    const inr = stepKernel(stateOf(not(v('P')), {}, hyps), floorOf(), 'or_right', {
      k: 'exact_or',
      side: 'inr',
      hyp: 'nh',
    });
    expect(inr.cleared).toBe(true);
    expect(inr.script).toEqual([{ k: 'exact', expr: 'Or.inr nh' }]);

    const inlOnNot = stepKernel(stateOf(not(v('P')), {}, hyps), floorOf(), 'or_left', {
      k: 'exact_or',
      side: 'inl',
      hyp: 'nh',
    });
    expect(inlOnNot.lastError?.code).toBe('EXACT_MISMATCH');

    const inrOnPositive = stepKernel(stateOf(v('P'), {}, hyps), floorOf(), 'or_right', {
      k: 'exact_or',
      side: 'inr',
      hyp: 'h',
    });
    expect(inrOnPositive.lastError?.code).toBe('EXACT_MISMATCH');
  });

  it('apply 将蕴含结论匹配的目标倒推为前提', () => {
    const hyps: TowerHyp[] = [{ name: 'h', type: impExpr() }];
    const ok = stepKernel(stateOf(v('Q'), {}, hyps), floorOf(), 'apply_h', {
      k: 'apply',
      hyp: 'h',
    });
    expect(ok.goals[0]!.target).toBe('P');
    expect(ok.script).toEqual([{ k: 'apply', hyp: 'h' }]);
    expect(ok.ap).toBe(1);

    const fail = stepKernel(stateOf(v('R'), {}, hyps), floorOf(), 'apply_h', {
      k: 'apply',
      hyp: 'h',
    });
    expect(fail.lastError?.code).toBe('APPLY_MISMATCH');
    expect(fail.lastError?.actual).toBe('P → Q');
  });

  it('rw 支持等式假设正反向改写、Init 引理、自动闭合与错误码', () => {
    const a = v('a');
    const b = v('b');
    const c = v('c');
    const hyps: TowerHyp[] = [{ name: 'h', type: eq(a, b) }];

    const forward = stepKernel(stateOf(eq(add(a, c), v('d')), {}, hyps), floorOf(), 'rw_h', {
      k: 'rw',
      rules: [{ name: 'h' }],
    });
    expect(forward.goals[0]!.target).toBe('b + c = d');
    expect(forward.script).toEqual([{ k: 'rw', rules: [{ name: 'h' }] }]);

    const reverse = stepKernel(stateOf(eq(add(b, c), v('d')), {}, hyps), floorOf(), 'rw_rev_h', {
      k: 'rw',
      rules: [{ name: 'h', rev: true }],
    });
    expect(reverse.goals[0]!.target).toBe('a + c = d');

    const autoClose = stepKernel(stateOf(eq(a, b), {}, hyps), floorOf(), 'rw_auto', {
      k: 'rw',
      rules: [{ name: 'h' }],
    });
    expect(autoClose.cleared).toBe(true);
    expect(autoClose.script).toEqual([{ k: 'rw', rules: [{ name: 'h' }] }]);

    const lemmaClose = stepKernel(stateOf(eq(add(n(0), a), a)), floorOf(), 'rw_zero_add', {
      k: 'rw',
      rules: [{ name: 'Nat.zero_add' }],
    });
    expect(lemmaClose.cleared).toBe(true);

    const unknown = stepKernel(stateOf(eq(a, a)), floorOf(), 'rw_unknown', {
      k: 'rw',
      rules: [{ name: 'Nat.nonexistent' }],
    });
    expect(unknown.lastError?.code).toBe('RW_NOT_FOUND');

    const noMatch = stepKernel(stateOf(eq(a, a)), floorOf(), 'rw_nomatch', {
      k: 'rw',
      rules: [{ name: 'Nat.zero_add' }],
    });
    expect(noMatch.lastError?.code).toBe('RW_NO_MATCH');
    expect(noMatch.lastError?.expected).toBe('Nat.zero_add');
  });

  it('constructor 将合取目标劈裂为两枚子目标并维护游标分支', () => {
    const state = stateOf(and(v('P'), v('Q')));
    const split = stepKernel(state, floorOf(), 'constructor', { k: 'constructor' });
    expect(split.goals.map((g) => g.id)).toEqual(['g1.l', 'g1.r']);
    expect(split.goals.map((g) => g.target)).toEqual(['P', 'Q']);
    expect(split.cursor).toEqual([
      [{ stmtIndex: 0, branchIndex: 0 }],
      [{ stmtIndex: 0, branchIndex: 1 }],
    ]);
    expect(split.script).toEqual([{ k: 'constructor', branches: [[], []] }]);
    expect(split.ap).toBe(1);
    expect(state.goals).toHaveLength(1);

    const bad = stepKernel(stateOf(eq(n(1), n(1))), floorOf(), 'constructor', {
      k: 'constructor',
    });
    expect(bad.lastError?.code).toBe('CONSTRUCTOR_NOT_SPLITTABLE');
  });

  it('分支内闭合后按游标写回对应 constructor 分支', () => {
    const hyps: TowerHyp[] = [{ name: 'hp', type: v('P') }];
    let state = stateOf(and(v('P'), v('P')), { ap: 4 }, hyps);
    state = stepKernel(state, floorOf(), 'constructor', { k: 'constructor' });
    state = stepKernel(state, floorOf(), 'exact_hp', { k: 'exact', hyp: 'hp' });
    expect(state.goals).toHaveLength(1);
    expect(state.cursor).toEqual([[{ stmtIndex: 0, branchIndex: 1 }]]);
    state = stepKernel(state, floorOf(), 'exact_hp', { k: 'exact', hyp: 'hp' });
    expect(state.cleared).toBe(true);
    expect(state.cursor).toEqual([]);
    expect(state.script).toEqual([
      {
        k: 'constructor',
        branches: [[{ k: 'exact', expr: 'hp' }], [{ k: 'exact', expr: 'hp' }]],
      },
    ]);
  });

  it('left 与 right 选择析取分支，非析取目标返回 OR_NOT_DISJUNCTION', () => {
    const left = stepKernel(stateOf(or(v('P'), v('Q'))), floorOf(), 'or_left', { k: 'left' });
    expect(left.goals[0]!.target).toBe('P');
    expect(left.script).toEqual([{ k: 'left' }]);

    const right = stepKernel(stateOf(or(v('P'), v('Q'))), floorOf(), 'or_right', {
      k: 'right',
    });
    expect(right.goals[0]!.target).toBe('Q');

    const bad = stepKernel(stateOf(and(v('P'), v('Q'))), floorOf(), 'or_left', { k: 'left' });
    expect(bad.lastError?.code).toBe('OR_NOT_DISJUNCTION');
  });

  it('cases 拆分合取假设为单支双假设，析取假设拆为 inl/inr 双支', () => {
    const andHyps: TowerHyp[] = [{ name: 'h', type: and(v('P'), v('Q')) }];
    const splitAnd = stepKernel(stateOf(v('R'), {}, andHyps), floorOf(), 'cases_h', {
      k: 'cases',
      target: 'h',
    });
    expect(splitAnd.goals).toHaveLength(1);
    expect(splitAnd.goals[0]!.hyps).toEqual([
      ...andHyps,
      { name: 'h_l', type: v('P') },
      { name: 'h_r', type: v('Q') },
    ]);
    expect(splitAnd.script).toEqual([
      { k: 'cases', target: 'h', arms: [{ pat: 'intro h_l h_r', body: [] }] },
    ]);

    const orHyps: TowerHyp[] = [{ name: 'h', type: or(v('P'), v('Q')) }];
    const splitOr = stepKernel(stateOf(v('R'), {}, orHyps), floorOf(), 'cases_h', {
      k: 'cases',
      target: 'h',
    });
    expect(splitOr.goals.map((g) => g.id)).toEqual(['g1.inl', 'g1.inr']);
    expect(splitOr.goals[0]!.hyps?.at(-1)).toEqual({ name: 'h_l', type: v('P') });
    expect(splitOr.goals[1]!.hyps?.at(-1)).toEqual({ name: 'h_r', type: v('Q') });
    expect(splitOr.cursor).toHaveLength(2);
    expect(splitOr.script).toEqual([
      {
        k: 'cases',
        target: 'h',
        arms: [
          { pat: 'inl h_l', body: [] },
          { pat: 'inr h_r', body: [] },
        ],
      },
    ]);
  });

  it('cases 拒绝缺失或不可拆分的假设', () => {
    const missing = stepKernel(stateOf(v('R')), floorOf(), 'cases_x', {
      k: 'cases',
      target: 'h',
    });
    expect(missing.lastError?.code).toBe('CASES_UNSUPPORTED');

    const unsupported = stepKernel(
      stateOf(v('R'), {}, [{ name: 'h', type: v('P') }]),
      floorOf(),
      'cases_h',
      { k: 'cases', target: 'h' },
    );
    expect(unsupported.lastError?.code).toBe('CASES_UNSUPPORTED');
  });

  it('byCases 仅在目标为 P ∨ ¬P 时裂为正反两支', () => {
    const prop = v('P');
    const ok = stepKernel(stateOf(or(prop, not(prop))), floorOf(), 'by_cases_h', {
      k: 'byCases',
      hyp: 'h',
      prop,
    });
    expect(ok.goals.map((g) => g.id)).toEqual(['g1.pos', 'g1.neg']);
    expect(ok.goals[0]!.hyps?.at(-1)).toEqual({ name: 'h', type: prop });
    expect(ok.goals[1]!.hyps?.at(-1)).toEqual({ name: 'h', type: not(prop) });
    expect(ok.script).toEqual([{ k: 'byCases', hyp: 'h', prop: 'P', pos: [], neg: [] }]);

    const bad = stepKernel(stateOf(or(v('Q'), not(v('P')))), floorOf(), 'by_cases_h', {
      k: 'byCases',
      hyp: 'h',
      prop,
    });
    expect(bad.lastError?.code).toBe('BY_CASES_INVALID');
  });

  it('induction 生成 nat 与 list 的基例/归纳步并附加 ih 假设', () => {
    const natGoal = eq(add(v('n'), n(0)), v('n'));
    const natState = stepKernel(stateOf(natGoal), floorOf(), 'induction_n', {
      k: 'induction',
      target: 'n',
      kind: 'nat',
    });
    expect(natState.goals.map((g) => g.id)).toEqual(['g1.zero', 'g1.succ']);
    expect(natState.goals[0]!.target).toBe('0 + 0 = 0');
    expect(natState.goals[1]!.target).toBe('n + 1 + 0 = n + 1');
    expect(natState.goals[1]!.hyps?.at(-1)).toEqual({ name: 'ih', type: natGoal });

    const listGoal = eq(len(v('xs')), len(v('xs')));
    const listState = stepKernel(stateOf(listGoal), floorOf(), 'induction_xs', {
      k: 'induction',
      target: 'xs',
      kind: 'list',
    });
    expect(listState.goals.map((g) => g.id)).toEqual(['g1.nil', 'g1.cons']);
    expect(listState.goals[0]!.target).toBe('[].length = [].length');
    expect(listState.goals[1]!.target).toBe('(x :: xs).length = (x :: xs).length');

    const bad = stepKernel(stateOf(natGoal), floorOf(), 'induction_n', {
      k: 'induction',
      target: 'n',
      kind: 'string' as unknown as 'nat',
    });
    expect(bad.lastError?.code).toBe('INDUCTION_UNSUPPORTED');
  });

  it('unfold 展开自定义定义与递归定义，缺失时返回 UNFOLD_NOT_FOUND', () => {
    const floor = floorOf({
      defs: {
        double: { params: ['x'], body: add(v('x'), v('x')) },
      },
    });
    const custom = stepKernel(stateOf(eq(app('double', v('a')), v('b'))), floor, 'unfold_double', {
      k: 'unfold',
      name: 'double',
    });
    expect(custom.goals[0]!.target).toBe('a + a = b');
    expect(custom.script).toEqual([{ k: 'unfold', name: 'double' }]);

    const tripleZero = stepKernel(
      stateOf(eq(app('towerTriple', n(0)), n(0))),
      floorOf(),
      'unfold_triple',
      { k: 'unfold', name: 'towerTriple' },
    );
    expect(tripleZero.goals[0]!.target).toBe('0 = 0');

    const tripleSucc = stepKernel(
      stateOf(eq(app('towerTriple', succ(v('n'))), n(0))),
      floorOf(),
      'unfold_triple',
      { k: 'unfold', name: 'towerTriple' },
    );
    expect(tripleSucc.goals[0]!.target).toBe('towerTriple n + 3 = 0');

    const mergeNil = stepKernel(
      stateOf(eq(app('towerMerge', nil, v('ys')), v('ys'))),
      floorOf(),
      'unfold_merge',
      { k: 'unfold', name: 'towerMerge' },
    );
    expect(mergeNil.goals[0]!.target).toBe('ys = ys');

    const mergeCons = stepKernel(
      stateOf(eq(app('towerMerge', cons(v('x'), v('xs')), v('ys')), v('ys'))),
      floorOf(),
      'unfold_merge',
      { k: 'unfold', name: 'towerMerge' },
    );
    expect(mergeCons.goals[0]!.target).toBe('x :: towerMerge xs ys = ys');

    const missing = stepKernel(stateOf(eq(v('a'), v('a'))), floorOf(), 'unfold_x', {
      k: 'unfold',
      name: 'double',
    });
    expect(missing.lastError?.code).toBe('UNFOLD_NOT_FOUND');
  });

  it('refine 为存在目标提供见证并替换绑定变量', () => {
    const goal = ex('k', 'Nat', eq(v('k'), n(3)));
    const ok = stepKernel(stateOf(goal), floorOf(), 'use_3', {
      k: 'refine',
      witness: n(3),
    });
    expect(ok.goals[0]!.target).toBe('3 = 3');
    expect(ok.script).toEqual([{ k: 'refine', witness: '3' }]);

    const bad = stepKernel(stateOf(eq(n(1), n(1))), floorOf(), 'use_3', {
      k: 'refine',
      witness: n(3),
    });
    expect(bad.lastError?.code).toBe('REFINE_NOT_EXISTS');
  });

  it('simp 支持默认引理集、only 模式、自定义定义与无进展拒绝', () => {
    const defaultClose = stepKernel(stateOf(eq(len(nil), n(0))), floorOf(), 'simp', {
      k: 'simp',
      names: [],
    });
    expect(defaultClose.cleared).toBe(true);

    const onlyUpdate = stepKernel(stateOf(eq(add(n(0), v('a')), v('b'))), floorOf(), 'simp_only', {
      k: 'simp',
      names: ['Nat.zero_add'],
      only: true,
    });
    expect(onlyUpdate.goals[0]!.target).toBe('a = b');
    expect(onlyUpdate.script).toEqual([{ k: 'simp', names: ['Nat.zero_add'], only: true }]);

    const withDef = stepKernel(
      stateOf(eq(app('double', n(1)), n(2))),
      floorOf({ defs: { double: { params: ['x'], body: add(v('x'), v('x')) } } }),
      'simp_def',
      { k: 'simp', names: ['double'], only: true },
    );
    expect(withDef.cleared).toBe(true);

    const noProgress = stepKernel(stateOf(eq(v('a'), v('b'))), floorOf(), 'simp_stuck', {
      k: 'simp',
      names: ['Nat.zero_add'],
      only: true,
    });
    expect(noProgress.lastError?.code).toBe('SIMP_NO_PROGRESS');
  });

  it('decide 求值可判定真命题并在假/未知时返回 DECIDE_FAILED', () => {
    const truth = stepKernel(stateOf(eq(add(n(1), n(1)), n(2))), floorOf(), 'decide', {
      k: 'decide',
    });
    expect(truth.cleared).toBe(true);

    const falsy = stepKernel(stateOf(eq(n(1), n(2))), floorOf(), 'decide', { k: 'decide' });
    expect(falsy.lastError?.code).toBe('DECIDE_FAILED');

    const unknown = stepKernel(stateOf(eq(v('a'), n(1))), floorOf(), 'decide', {
      k: 'decide',
    });
    expect(unknown.lastError?.code).toBe('DECIDE_FAILED');
  });

  it('omega 闭合线性等式与 (b - a) + a = b 结构，非线性或非等式被拒绝', () => {
    const linear = stepKernel(
      stateOf(eq(add(v('a'), v('b')), add(v('b'), v('a')))),
      floorOf(),
      'omega',
      { k: 'omega' },
    );
    expect(linear.cleared).toBe(true);

    const a = v('a');
    const b = v('b');
    const subGoal = eq(add(sub(b, a), a), b);
    const withHyp = stepKernel(
      stateOf(subGoal, {}, [{ name: 'h', type: le(a, b) }]),
      floorOf(),
      'omega',
      { k: 'omega' },
    );
    expect(withHyp.cleared).toBe(true);

    const nonlinear = stepKernel(stateOf(eq(mul(v('a'), v('b')), v('a'))), floorOf(), 'omega', {
      k: 'omega',
    });
    expect(nonlinear.lastError?.code).toBe('OMEGA_FAILED');

    const nonEq = stepKernel(stateOf(and(v('P'), v('Q'))), floorOf(), 'omega', {
      k: 'omega',
    });
    expect(nonEq.lastError?.code).toBe('OMEGA_FAILED');
  });

  it('grind 闭合多项式恒等式并拒绝非恒等式目标', () => {
    const a = v('a');
    const b = v('b');
    const c = v('c');
    const poly = eq(mul(add(a, b), c), add(mul(a, c), mul(b, c)));
    const ok = stepKernel(stateOf(poly), floorOf(), 'grind', { k: 'grind' });
    expect(ok.cleared).toBe(true);

    const bad = stepKernel(stateOf(eq(mul(a, b), a)), floorOf(), 'grind', { k: 'grind' });
    expect(bad.lastError?.code).toBe('GRIND_FAILED');
  });

  it('shield_ward 仅抵消首次非法出牌的 HP 扣除', () => {
    const state = stateOf(eq(n(1), n(2)), { relicId: 'shield_ward' });
    const absorbed = stepKernel(state, floorOf(), 'rfl', { k: 'rfl' });
    expect(absorbed.hp).toBe(3);
    expect(absorbed.relicUsed).toBe(true);
    expect(absorbed.mistakes).toBe(1);
    expect(absorbed.defeated).toBe(false);

    const second = stepKernel(absorbed, floorOf(), 'rfl', { k: 'rfl' });
    expect(second.hp).toBe(2);
    expect(second.relicUsed).toBe(true);
    expect(second.mistakes).toBe(2);
  });

  it('HP 扣减触底置为 defeated，成功出牌会清空上次错误', () => {
    const state = stateOf(eq(n(1), n(2)), { hp: 1 });
    const down = stepKernel(state, floorOf(), 'rfl', { k: 'rfl' });
    expect(down.hp).toBe(0);
    expect(down.defeated).toBe(true);

    const recovered = stateOf(eq(n(1), n(1)), { hp: 2, mistakes: 1, lastError: down.lastError });
    const fixed = stepKernel(recovered, floorOf(), 'rfl', { k: 'rfl' });
    expect(fixed.lastError).toBeNull();
    expect(fixed.lastEvent?.ok).toBe(true);
    expect(fixed.hp).toBe(2);
  });

  it('rw、unfold 与 simp 拒绝 Object.prototype 键名而非抛出 TypeError', () => {
    const floorWithDefs = floorOf({
      defs: { double: { params: ['x'], body: add(v('x'), v('x')) } },
    });
    const baseState = stateOf(eq(v('a'), v('a')));

    for (const protoKey of ['toString', 'constructor', 'valueOf', 'hasOwnProperty']) {
      const rwRes = stepKernel(baseState, floorWithDefs, 'rw', {
        k: 'rw',
        rules: [{ name: protoKey }],
      });
      expect(rwRes.lastError?.code).toBe('RW_NOT_FOUND');

      const unfoldRes = stepKernel(baseState, floorWithDefs, 'unfold', {
        k: 'unfold',
        name: protoKey,
      });
      expect(unfoldRes.lastError?.code).toBe('UNFOLD_NOT_FOUND');

      const simpOnlyRes = stepKernel(baseState, floorWithDefs, 'simp', {
        k: 'simp',
        names: [protoKey],
        only: true,
      });
      expect(simpOnlyRes.lastError?.code).toBe('SIMP_NO_PROGRESS');
    }

    // simp 携带原型键名与有效重写引理混合时，跳过原型键名并正常推进有效重写。
    const mixedSimp = stepKernel(stateOf(eq(add(n(0), v('a')), v('a'))), floorWithDefs, 'simp', {
      k: 'simp',
      names: ['toString', 'Nat.zero_add'],
      only: true,
    });
    expect(mixedSimp.lastError).toBeNull();
    expect(mixedSimp.lastEvent?.ok).toBe(true);
  });
});

function impExpr(): Expr {
  return { k: 'imp', left: v('P'), right: v('Q') };
}
