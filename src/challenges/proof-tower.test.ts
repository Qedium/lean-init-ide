import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isExerciseSolved } from '../lean/exercise';
import {
  add,
  all,
  allVars,
  and,
  eq,
  ex,
  exprEq,
  freeVars,
  isLinearEqSound,
  le,
  n,
  not,
  or,
  printExpr,
  rewriteExpr,
  sub,
  substExpr,
  succ,
  v,
  whnf,
} from './proof-tower-ast';
import { INIT_REWRITE_LEMMAS, stepKernel } from './proof-tower-kernel';
import {
  applyTowerCard,
  buildTowerLeanCode,
  computeChallengeRank,
  createInitialTowerState,
  emitTowerLeanCode,
  formatElapsedMs,
  generateTowerFloor,
  isReflexLensReady,
  mulberry32,
  solveTowerBfs,
  TOWER_FLOORS,
  TOWER_PROGRESS_KEY,
  towerFloorById,
  towerLadderRank,
  TowerProgressStore,
  undoTowerStep,
  type TowerFloorId,
  type TowerTacticId,
} from './proof-tower';

const playSequence = (floorId: TowerFloorId, cards: readonly TowerTacticId[]) => {
  let state = createInitialTowerState(floorId);
  for (const card of cards) {
    state = applyTowerCard(state, card);
  }
  return state;
};

describe('证明爬塔天梯核心逻辑（Pure-Init AST & Composable Tactic Kernel）', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('12 层核心塔覆盖完整 NNG4 递进路径，且每层通关代码严格通过 isExerciseSolved', () => {
    const winningRuns: Record<TowerFloorId, TowerTacticId[]> = {
      f1: ['rfl'],
      f2: ['rw_hx', 'rw_hy'],
      f3: ['rw_rev_h1', 'rw_h2'],
      f4: ['intro_hp', 'apply_hqr', 'apply_hpq', 'exact_hp'],
      f5: ['constructor', 'exact_hq', 'exact_hp'],
      f6: ['unfold_withdraw', 'omega'],
      f7: ['use_witness', 'constructor', 'rfl', 'decide'],
      f8: ['induction_nat', 'rfl', 'unfold_triple', 'rw_ih', 'rw_mul_succ'],
      f9: ['induction_list', 'simp_merge', 'simp_cons', 'rw_ih', 'omega'],
      f10: ['by_cases_prop', 'or_left', 'or_right'],
      f11: ['rw_add_mul', 'rw_mul_add', 'grind'],
      f12: ['use_boss_witness', 'constructor', 'rfl', 'omega'],
    };

    for (const floor of TOWER_FLOORS) {
      const result = playSequence(floor.id, winningRuns[floor.id]!);
      expect(result.cleared, floor.id).toBe(true);
      expect(result.goals, floor.id).toHaveLength(0);
      expect(result.mistakes, floor.id).toBe(0);
      expect(result.hp, floor.id).toBe(3);

      for (const locale of ['zh', 'en'] as const) {
        const leanCode = emitTowerLeanCode(floor, result, locale);
        expect(leanCode, `${floor.id}:${locale}`).not.toMatch(/\bsorry\b/);
        expect(isExerciseSolved(floor.starterCode, leanCode, []), `${floor.id}:${locale}`).toBe(
          true,
        );
      }
      expect(buildTowerLeanCode(floor, result.played, 'en', true)).not.toMatch(/[\u4e00-\u9fff]/);
    }
  });

  it('严格遵守 Lean 4.36 Init whnf（Nat.add 仅对第二参数递归）', () => {
    const a = v('a');
    const b = v('b');

    // Right-argument recursion IS definitional:
    expect(exprEq(whnf(add(a, n(0))), a)).toBe(true);
    expect(exprEq(whnf(add(a, succ(b))), succ(add(a, b)))).toBe(true);

    // Left-argument recursion is NOT definitional (stuck!):
    const leftSucc = whnf(add(succ(a), b));
    expect(leftSucc.k).toBe('add');
    expect(exprEq(leftSucc, succ(add(a, b)))).toBe(false);

    // Explicit Init lemma Nat.succ_add rewrites it:
    const hit = INIT_REWRITE_LEMMAS['Nat.succ_add']!.match(add(succ(a), b), false);
    expect(hit).not.toBeNull();
    expect(printExpr(hit!.to)).toBe(printExpr(succ(add(a, b))));
  });

  it('支持多条合法出牌顺序（2F 交换代换、3F 右侧逆推、6F 标准库引理）', () => {
    expect(playSequence('f2', ['rw_hy', 'rw_hx']).cleared).toBe(true);
    expect(playSequence('f3', ['rw_rev_h2', 'rw_rev_h1']).cleared).toBe(true);
    const f3RwH1 = playSequence('f3', ['rw_rev_h2', 'rw_h1']);
    expect(f3RwH1.cleared).toBe(true);
    expect(f3RwH1.mistakes).toBe(0);

    const f6Alt = playSequence('f6', ['unfold_withdraw', 'exact_sub_add_cancel']);
    expect(f6Alt.cleared).toBe(true);
    expect(
      isExerciseSolved(
        towerFloorById('f6').starterCode,
        emitTowerLeanCode(towerFloorById('f6'), f6Alt, 'en'),
        [],
      ),
    ).toBe(true);
  });

  it('错误出牌会被精准格挡并扣减 Integrity HP，撤销无损回退', () => {
    // 1F 错误出 intro
    const s1 = applyTowerCard(createInitialTowerState('f1'), 'intro_hp');
    expect(s1.cleared).toBe(false);
    expect(s1.mistakes).toBe(1);
    expect(s1.hp).toBe(2);
    expect(s1.lastError?.code).toBe('INTRO_NOT_IMP');

    // 3F 正向代换打空，反向后再撤销保留失误计数
    let s3 = applyTowerCard(createInitialTowerState('f3'), 'rw_h1');
    expect(s3.mistakes).toBe(1);
    s3 = applyTowerCard(s3, 'rw_rev_h1');
    expect(s3.goals[0]!.target).toBe('b = c');
    s3 = undoTowerStep(s3);
    expect(s3.goals[0]!.target).toBe('a = c');
    expect(s3.mistakes).toBe(1);

    // 5F 劈裂前出 exact_hp 被挡，劈裂后先出 exact_hp 同样被挡
    let s5 = applyTowerCard(createInitialTowerState('f5'), 'exact_hp');
    expect(s5.mistakes).toBe(1);
    s5 = applyTowerCard(s5, 'constructor');
    expect(s5.goals.map((g) => g.target)).toEqual(['Q', 'P']);
    expect(emitTowerLeanCode(towerFloorById('f5'), s5, 'zh')).toContain('· sorry');
    s5 = applyTowerCard(s5, 'exact_hp');
    expect(s5.mistakes).toBe(2);
    expect(s5.lastEvent?.message.zh).toContain('Q');

    // 6F 未展开就打 omega 被挡
    const s6 = applyTowerCard(createInitialTowerState('f6'), 'omega');
    expect(s6.mistakes).toBe(1);
    expect(s6.lastError?.code).toBe('OMEGA_FAILED');

    // 8F 未归纳前 unfold_triple 被挡，归纳后按 zero -> succ 推进
    expect(applyTowerCard(createInitialTowerState('f8'), 'unfold_triple').mistakes).toBe(1);
    let s8 = applyTowerCard(createInitialTowerState('f8'), 'induction_nat');
    expect(applyTowerCard(s8, 'rw_ih').mistakes).toBe(1);
    s8 = applyTowerCard(s8, 'rfl');
    expect(s8.goals).toHaveLength(1);
    s8 = applyTowerCard(s8, 'unfold_triple');
    s8 = applyTowerCard(s8, 'rw_ih');
    expect(applyTowerCard(s8, 'rw_mul_succ').cleared).toBe(true);

    // 10F 未分情况前析取项被挡
    let s10 = applyTowerCard(createInitialTowerState('f10'), 'or_left');
    expect(s10.mistakes).toBe(1);
    s10 = applyTowerCard(s10, 'by_cases_prop');
    expect(applyTowerCard(s10, 'or_right').mistakes).toBe(2);

    // 11F 真实 AST 内核支持两种分配律顺序（先 mul_add 或先 add_mul）
    const s11Alt = applyTowerCard(createInitialTowerState('f11'), 'rw_mul_add');
    expect(s11Alt.lastEvent?.ok).toBe(true);
    expect(s11Alt.goals[0]!.target).toContain('(a + b) * a + (a + b) * b');
    let s11 = applyTowerCard(createInitialTowerState('f11'), 'rw_add_mul');
    s11 = applyTowerCard(s11, 'rw_mul_add');
    expect(applyTowerCard(s11, 'grind').cleared).toBe(true);

    // 12F 塔顶 Boss
    let s12 = applyTowerCard(createInitialTowerState('f12'), 'constructor');
    expect(s12.mistakes).toBe(1);
    s12 = applyTowerCard(s12, 'use_boss_witness');
    expect(applyTowerCard(s12, 'omega').mistakes).toBe(2);
    const afterRfl = applyTowerCard(applyTowerCard(s12, 'constructor'), 'rfl');
    expect(applyTowerCard(afterRfl, 'omega').cleared).toBe(true);
  });

  it('Roguelite 机制：HP 归零失败、遗物 hook（shield_ward / extra_ap / reflex_lens）', () => {
    // 3 次非法出牌触发 defeat
    let st = createInitialTowerState('f1');
    st = applyTowerCard(st, 'intro_hp');
    st = applyTowerCard(st, 'intro_hp');
    st = applyTowerCard(st, 'intro_hp');
    expect(st.hp).toBe(0);
    expect(st.defeated).toBe(true);

    // shield_ward 抵消首次 HP 损失
    let warded = createInitialTowerState('f1', { relicId: 'shield_ward' });
    warded = applyTowerCard(warded, 'intro_hp');
    expect(warded.hp).toBe(3);
    expect(warded.relicUsed).toBe(true);
    warded = applyTowerCard(warded, 'intro_hp');
    expect(warded.hp).toBe(2);

    // extra_ap 在 par >= 3 楼层额外 +1 AP
    const f4Normal = createInitialTowerState('f4');
    const f4Relic = createInitialTowerState('f4', { relicId: 'extra_ap' });
    expect(f4Relic.ap).toBe(f4Normal.ap + 1);

    // reflex_lens 在 f1 初始态（2 + 2 = 4）判定为就绪
    expect(isReflexLensReady(createInitialTowerState('f1'))).toBe(true);
    expect(isReflexLensReady(createInitialTowerState('f2'))).toBe(false);
  });

  it('cases 严格发射纯 Init `cases h with | intro ... =>` 语法', () => {
    const f5 = towerFloorById('f5');
    const st = createInitialTowerState('f5');
    const withAnd = {
      ...st,
      hyps: [{ name: 'h', type: and(v('P'), v('Q')) }],
      goals: [
        {
          ...st.goals[0]!,
          expr: v('P'),
          target: 'P',
          hyps: [{ name: 'h', type: and(v('P'), v('Q')) }],
        },
      ],
    };
    const next = stepKernel(withAnd, f5, 'cases_h', { k: 'cases', target: 'h' });
    expect(next.lastEvent?.ok).toBe(true);
    expect(emitTowerLeanCode(f5, next, 'en')).toContain('cases h with');
    expect(emitTowerLeanCode(f5, next, 'en')).toContain('| intro h_l h_r =>');

    const withOr = {
      ...st,
      hyps: [{ name: 'h', type: or(v('P'), v('Q')) }],
      goals: [
        {
          ...st.goals[0]!,
          expr: v('P'),
          target: 'P',
          hyps: [{ name: 'h', type: or(v('P'), v('Q')) }],
        },
      ],
    };
    const nextOr = stepKernel(withOr, f5, 'cases_h', { k: 'cases', target: 'h' });
    expect(emitTowerLeanCode(f5, nextOr, 'en')).toContain('| inl h_l =>');
    expect(emitTowerLeanCode(f5, nextOr, 'en')).toContain('| inr h_r =>');
  });

  it('mulberry32 确定性 PRNG 与硬上限 BFS 守卫程序化楼层生成', () => {
    const r1 = mulberry32(42);
    const r2 = mulberry32(42);
    expect(r1()).toBe(r2());
    expect(r1()).toBe(r2());

    for (const seed of [1, 7, 42, 1337, 9999]) {
      const { floor, proof } = generateTowerFloor(seed, 2);
      expect(proof.solvable, `seed=${seed}`).toBe(true);
      expect(proof.nodesVisited, `seed=${seed}`).toBeLessThanOrEqual(256);
      expect(proof.solution.length, `seed=${seed}`).toBeLessThanOrEqual(floor.parSteps + 1);

      const code = buildTowerLeanCode(floor, proof.solution, 'en', true);
      expect(code).not.toMatch(/\bsorry\b/);
      expect(isExerciseSolved(floor.starterCode, code, [])).toBe(true);
    }

    // Hard cap check: BFS stops when maxNodes = 0
    const { floor } = generateTowerFloor(7, 1);
    const capped = solveTowerBfs(
      floor,
      createInitialTowerState(floor.id, { floorOverride: floor }),
      {
        maxNodes: 0,
      },
    );
    expect(capped.solvable).toBe(false);
    expect(capped.nodesVisited).toBe(0);
  });

  it('未通关前生成的 Lean 代码保留 sorry 占位，保证语法合法', () => {
    const f4 = towerFloorById('f4');
    expect(buildTowerLeanCode(f4, [], 'en', false)).toContain('sorry');
    expect(buildTowerLeanCode(f4, ['intro_hp'], 'zh', false)).toContain('intro hp\n  sorry');
    expect(buildTowerLeanCode(towerFloorById('f7'), ['use_witness'], 'en', false)).toContain(
      'refine ⟨3, ?_⟩',
    );

    const f8Partial = buildTowerLeanCode(towerFloorById('f8'), ['induction_nat'], 'en', false);
    expect(f8Partial).toContain('induction n with');
    expect(f8Partial).toContain('| zero => sorry');
    expect(f8Partial).toContain('| succ n ih => sorry');
    const f9Partial = buildTowerLeanCode(towerFloorById('f9'), ['induction_list'], 'en', false);
    expect(f9Partial).toContain('| nil => sorry');
    expect(f9Partial).toContain('| cons x xs ih => sorry');
    const f10Partial = buildTowerLeanCode(towerFloorById('f10'), ['by_cases_prop'], 'en', false);
    expect(f10Partial).toContain('by_cases h : P');
    expect(f10Partial.match(/· sorry/g)).toHaveLength(2);
  });

  it('天梯段位、战绩持久化与评分计时工具稳定工作', () => {
    expect(computeChallengeRank(50, 50)).toBe('S');
    expect(computeChallengeRank(130, 100)).toBe('A');
    expect(computeChallengeRank(220, 100)).toBe('B');
    expect(formatElapsedMs(-100)).toBe('00:00');
    expect(formatElapsedMs(65_000)).toBe('01:05');

    for (const [count, zhTier, enTier] of [
      [0, '见习学徒', 'Apprentice'],
      [1, '青铜术士', 'Bronze Tactician'],
      [4, '白银骑士', 'Silver Knight'],
      [8, '黄金领主', 'Gold Lord'],
      [12, '形式化大师', 'Formal Master'],
    ] as const) {
      expect(towerLadderRank(count, 'zh').tier).toContain(zhTier);
      expect(towerLadderRank(count, 'en').tier).toContain(enTier);
    }

    const store = new TowerProgressStore();
    expect(store.firstPendingFloor()).toBe('f1');
    store.markCleared('f1', 1);
    store.markVerified('f1');
    store.markCleared('f2', 3);
    store.markCleared('f2', 2);
    expect(store.firstPendingFloor()).toBe('f3');
    expect(store.unlockedCodes()).toEqual(['rfl', 'rw [h]']);
    expect(store.snapshot().bestSteps.f2).toBe(2);
    expect(store.snapshot().verified).toEqual(['f1']);

    localStorage.setItem(TOWER_PROGRESS_KEY, 'not-json');
    expect(store.snapshot().cleared).toEqual([]);

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => store.markCleared('f1', 1)).not.toThrow();
    vi.restoreAllMocks();

    localStorage.setItem(TOWER_PROGRESS_KEY, 'not-json');
    store.markCleared('f1', 1);
    expect(localStorage.getItem(TOWER_PROGRESS_KEY)).toBe('not-json');

    const futureTower = JSON.stringify({
      version: 2,
      cleared: ['f1'],
      verified: [],
      bestSteps: {},
    });
    localStorage.setItem(TOWER_PROGRESS_KEY, futureTower);
    expect(store.snapshot().cleared).toEqual([]);
    store.markVerified('f1');
    expect(localStorage.getItem(TOWER_PROGRESS_KEY)).toBe(futureTower);

    // Unknown card falls back to UNKNOWN_CARD error
    const unk = applyTowerCard(createInitialTowerState('f1'), 'nonexistent');
    expect(unk.lastError?.code).toBe('UNKNOWN_CARD');
    expect(undoTowerStep(createInitialTowerState('f1')).cleared).toBe(false);
  });

  it('isLinearEqSound 对无前提的自然数截断减法 (a - b) + b = a fail-closed', () => {
    const a = v('a');
    const b = v('b');
    expect(isLinearEqSound(add(sub(a, b), b), a, [])).toBe(false);
    expect(isLinearEqSound(add(sub(a, b), b), a, [le(b, a)])).toBe(true);
  });
});

describe('substExpr', () => {
  it('freeVars 与 allVars 正确区分自由变量与约束变量', () => {
    const expr = all('k', 'Nat', ex('k_1', 'Nat', eq(add(v('k'), v('m')), v('k_1'))));
    expect([...freeVars(expr)]).toEqual(['m']);
    expect([...allVars(expr)].sort()).toEqual(['k', 'k_1', 'm']);
  });

  it('在存在量词与嵌套 ∀ k, ∃ k_1 下避免变量捕获且不与已有约束变量冲突', () => {
    const simple = ex('k', 'Nat', eq(add(v('k'), v('m')), n(7)));
    const replaced = substExpr(simple, 'm', v('k'));
    expect(replaced.k).toBe('exists');
    if (replaced.k === 'exists') {
      expect(replaced.binder).toBe('k_1');
      expect(printExpr(replaced)).toBe('∃ k_1 : Nat, k_1 + k = 7');
    }

    const nested = all('k', 'Nat', ex('k_1', 'Nat', eq(add(v('k'), v('m')), v('k_1'))));
    const nestedReplaced = substExpr(nested, 'm', v('k'));
    expect(nestedReplaced.k).toBe('forall');
    if (nestedReplaced.k === 'forall') {
      expect(nestedReplaced.binder).toBe('k_2');
      expect(printExpr(nestedReplaced)).toBe('∀ k_2 : Nat, ∃ k_1 : Nat, k_2 + k = k_1');
    }

    // Shadowed target variable is untouched
    const shadowed = ex('m', 'Nat', eq(v('m'), n(1)));
    expect(exprEq(substExpr(shadowed, 'm', v('k')), shadowed)).toBe(true);

    // Unused target variable does not unnecessarily alpha-rename
    const unused = ex('k', 'Nat', eq(v('k'), n(1)));
    expect(exprEq(substExpr(unused, 'm', v('k')), unused)).toBe(true);
  });
});

describe('rewriteExpr', () => {
  it('默认 (allowBound=false) 阻止假设改写穿透约束变量，allowBound=true 允许闭引理在 ∃/∀ 下改写', () => {
    const goal = ex('k', 'Nat', and(eq(add(v('k'), n(4)), n(7)), not(eq(v('k'), n(4)))));

    // Hypothesis rewrite mentioning bound variable k must be blocked
    const hypBlocked = rewriteExpr(goal, v('k'), v('y'));
    expect(hypBlocked.changed).toBe(false);
    expect(exprEq(hypBlocked.next, goal)).toBe(true);

    // Hypothesis rewrite whose replacement captures bound variable k must be blocked
    const captureGoal = ex('k', 'Nat', eq(v('y'), n(4)));
    const captureBlocked = rewriteExpr(captureGoal, v('y'), v('k'));
    expect(captureBlocked.changed).toBe(false);

    // Closed Init lemma (Nat.add_comm) under quantifier succeeds with allowBound=true
    const lemmaHit = INIT_REWRITE_LEMMAS['Nat.add_comm']!.match(goal, false);
    expect(lemmaHit).not.toBeNull();
    const lemmaRewritten = rewriteExpr(goal, lemmaHit!.from, lemmaHit!.to, false, true);
    expect(lemmaRewritten.changed).toBe(true);
    expect(printExpr(lemmaRewritten.next)).toBe('∃ k : Nat, 4 + k = 7 ∧ ¬ (k = 4)');
  });
});

describe('proof-tower rfl/BFS guards', () => {
  it('isReflexLensReady 在 towerTriple 0 = 0 上返回 true，与 stepKernel rfl 一致', () => {
    const f8 = towerFloorById('f8');
    const goalExpr = eq({ k: 'app', fn: 'towerTriple', args: [n(0)] }, n(0));
    const baseState = {
      ...createInitialTowerState('f8'),
      goals: [
        {
          id: 'zero',
          expr: goalExpr,
          target: printExpr(goalExpr),
          label: { zh: 'zero', en: 'zero' },
        },
      ],
    };
    expect(isReflexLensReady(baseState)).toBe(true);
    const next = stepKernel(baseState, f8, 'rfl', { k: 'rfl' });
    expect(next.lastEvent?.ok).toBe(true);
    expect(next.cleared).toBe(true);
  });

  it('solveTowerBfs 区分目标文本相同但假设不同的状态（cases 后目标仍为 P）', () => {
    const baseFloor = towerFloorById('f5');
    const goalExpr = v('P');
    const startHyps = [{ name: 'h', type: and(v('P'), v('Q')) }];
    const casesFloor = {
      ...baseFloor,
      parSteps: 3,
      initialHypotheses: ['h : P ∧ Q'],
      initialHyps: startHyps,
      initialGoals: [
        {
          id: 'g0',
          expr: goalExpr,
          target: printExpr(goalExpr),
          label: { zh: 'P', en: 'P' },
          hyps: startHyps,
        },
      ],
      deck: [
        {
          id: 'cases_h',
          code: 'cases h',
          action: { k: 'cases' as const, target: 'h' },
          kind: 'split' as const,
          label: { zh: 'cases h', en: 'cases h' },
          hint: { zh: '', en: '' },
        },
        {
          id: 'exact_hl',
          code: 'exact h_l',
          action: { k: 'exact' as const, hyp: 'h_l' },
          kind: 'finish' as const,
          label: { zh: 'exact h_l', en: 'exact h_l' },
          hint: { zh: '', en: '' },
        },
      ],
    };
    const startState = createInitialTowerState(casesFloor.id, { floorOverride: casesFloor });
    const afterCases = stepKernel(startState, casesFloor, 'cases_h', { k: 'cases', target: 'h' });
    // Target text is unchanged ("P"), only goal hypotheses changed
    expect(afterCases.goals[0]!.target).toBe(startState.goals[0]!.target);
    expect(afterCases.goals[0]!.hyps?.map((h) => h.name)).toEqual(['h', 'h_l', 'h_r']);

    const res = solveTowerBfs(casesFloor, startState, { maxNodes: 16, maxDepth: 3 });
    expect(res.solvable).toBe(true);
    expect(res.solution).toEqual(['cases_h', 'exact_hl']);
  });

  it('stepKernel intro 对 forall 改名时执行防捕获变量替换', () => {
    const baseFloor = towerFloorById('f5');
    // 1. 基础改名：∀ x : Nat, x = x 经 intro n 后变为 n = n
    const renameGoal = all('x', 'Nat', eq(v('x'), v('x')));
    const renameFloor = {
      ...baseFloor,
      initialHypotheses: [],
      initialHyps: [],
      initialGoals: [
        {
          id: 'g0',
          expr: renameGoal,
          target: printExpr(renameGoal),
          label: { zh: '∀ x, x = x', en: '∀ x, x = x' },
          hyps: [],
        },
      ],
    };
    const s0 = createInitialTowerState(renameFloor.id, { floorOverride: renameFloor });
    const s1 = stepKernel(s0, renameFloor, 'intro_n', { k: 'intro', name: 'n' });
    expect(s1.lastError).toBeNull();
    expect(s1.goals[0]!.expr).toEqual(eq(v('n'), v('n')));
    expect(s1.goals[0]!.hyps).toEqual([{ name: 'n', type: v('Nat') }]);

    // 2. 防捕获：∀ x : Nat, ∀ y : Nat, x = y 经 intro y 后内层 y 必须 alpha 重命名避免捕获
    const captureGoal = all('x', 'Nat', all('y', 'Nat', eq(v('x'), v('y'))));
    const captureFloor = {
      ...renameFloor,
      initialGoals: [
        {
          id: 'g0',
          expr: captureGoal,
          target: printExpr(captureGoal),
          label: { zh: '∀ x y, x = y', en: '∀ x y, x = y' },
          hyps: [],
        },
      ],
    };
    const c0 = createInitialTowerState(captureFloor.id, { floorOverride: captureFloor });
    const c1 = stepKernel(c0, captureFloor, 'intro_y', { k: 'intro', name: 'y' });
    expect(c1.lastError).toBeNull();
    const inner = c1.goals[0]!.expr;
    expect(inner.k).toBe('forall');
    if (inner.k === 'forall') {
      expect(inner.binder).not.toBe('y');
      expect(inner.body).toEqual(eq(v('y'), v(inner.binder)));
    }
  });
});
