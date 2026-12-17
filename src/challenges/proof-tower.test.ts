import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isExerciseSolved } from '../lean/exercise';
import {
  applyTowerCard,
  buildTowerLeanCode,
  computeChallengeRank,
  createInitialTowerState,
  formatElapsedMs,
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

describe('证明爬塔天梯核心逻辑', () => {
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
      f8: ['induction_nat', 'nat_zero', 'nat_succ'],
      f9: ['induction_list', 'list_nil', 'list_cons'],
      f10: ['by_cases_prop', 'or_left', 'or_right'],
      f11: ['rw_add_mul', 'rw_mul_add', 'grind'],
      f12: ['use_boss_witness', 'constructor', 'rfl', 'omega'],
    };

    for (const floor of TOWER_FLOORS) {
      const result = playSequence(floor.id, winningRuns[floor.id]);
      expect(result.cleared, floor.id).toBe(true);
      expect(result.goals, floor.id).toHaveLength(0);
      expect(result.mistakes, floor.id).toBe(0);

      for (const locale of ['zh', 'en'] as const) {
        const leanCode = buildTowerLeanCode(floor, result.played, locale, true);
        expect(leanCode, `${floor.id}:${locale}`).not.toMatch(/\bsorry\b/);
        expect(isExerciseSolved(floor.starterCode, leanCode, []), `${floor.id}:${locale}`).toBe(
          true,
        );
      }
      expect(buildTowerLeanCode(floor, result.played, 'en', true)).not.toMatch(/[\u4e00-\u9fff]/);
    }
  });

  it('支持多条合法出牌顺序（2F 交换代换、3F 右侧逆推、6F 标准库引理）', () => {
    const f2Alt = playSequence('f2', ['rw_hy', 'rw_hx']);
    expect(f2Alt.cleared).toBe(true);

    const f3Alt = playSequence('f3', ['rw_rev_h2', 'rw_rev_h1']);
    expect(f3Alt.cleared).toBe(true);

    // 3F 合法两步解：rw [← h2] 把 a = c 变为 a = b，再用 rw [h1] 变为 a = a 直接通关不软锁
    const f3RwH1 = playSequence('f3', ['rw_rev_h2', 'rw_h1']);
    expect(f3RwH1.cleared).toBe(true);
    expect(f3RwH1.goals).toHaveLength(0);
    expect(f3RwH1.mistakes).toBe(0);

    const f6Alt = playSequence('f6', ['unfold_withdraw', 'exact_sub_add_cancel']);
    expect(f6Alt.cleared).toBe(true);
    expect(
      isExerciseSolved(
        towerFloorById('f6').starterCode,
        buildTowerLeanCode(towerFloorById('f6'), f6Alt.played, 'en', true),
        [],
      ),
    ).toBe(true);
  });

  it('错误出牌会被精准格挡并累计失误，撤销可无损回到上一步', () => {
    // 1F 错误出 intro
    const s1 = applyTowerCard(createInitialTowerState('f1'), 'intro_hp');
    expect(s1.cleared).toBe(false);
    expect(s1.mistakes).toBe(1);
    expect(s1.lastEvent?.ok).toBe(false);

    // 3F 正向代换打空，反向后再撤销保留失误计数
    let s3 = applyTowerCard(createInitialTowerState('f3'), 'rw_h1');
    expect(s3.mistakes).toBe(1);
    s3 = applyTowerCard(s3, 'rw_rev_h1');
    expect(s3.goals[0]!.target).toBe('b = c');
    s3 = undoTowerStep(s3);
    expect(s3.goals[0]!.target).toBe('a = c');
    expect(s3.mistakes).toBe(1);

    // 5F 劈裂前出 exact_hp 被挡，劈裂后先出 exact_hp 同样被挡（先破 Q 再破 P）
    let s5 = applyTowerCard(createInitialTowerState('f5'), 'exact_hp');
    expect(s5.mistakes).toBe(1);
    s5 = applyTowerCard(s5, 'constructor');
    expect(s5.goals.map((g) => g.target)).toEqual(['Q', 'P']);
    const partialCode = buildTowerLeanCode(towerFloorById('f5'), s5.played, 'zh', false);
    expect(partialCode).toContain('· sorry');
    s5 = applyTowerCard(s5, 'exact_hp');
    expect(s5.mistakes).toBe(2);
    expect(s5.lastEvent?.message.zh).toContain('Q');

    // 6F 未展开就打 omega 被挡
    const s6 = applyTowerCard(createInitialTowerState('f6'), 'omega');
    expect(s6.mistakes).toBe(1);
    expect(s6.cleared).toBe(false);

    // 7F 先劈合取无效，见证后才能 constructor
    let s7 = applyTowerCard(createInitialTowerState('f7'), 'constructor');
    expect(s7.mistakes).toBe(1);
    s7 = applyTowerCard(s7, 'use_witness');
    expect(s7.goals.map((g) => g.target)).toEqual(['3 + 4 = 7 ∧ ¬ (3 = 4)']);
    s7 = applyTowerCard(s7, 'decide');
    expect(s7.mistakes).toBe(2);

    // 8F/9F 未归纳前分支牌被挡，归纳后必须按零/空表先处理
    expect(applyTowerCard(createInitialTowerState('f8'), 'nat_zero').mistakes).toBe(1);
    let s8 = applyTowerCard(createInitialTowerState('f8'), 'induction_nat');
    expect(applyTowerCard(s8, 'nat_succ').mistakes).toBe(1);
    s8 = applyTowerCard(s8, 'nat_zero');
    expect(s8.goals).toHaveLength(1);
    expect(applyTowerCard(s8, 'nat_zero').mistakes).toBe(1);

    expect(applyTowerCard(createInitialTowerState('f9'), 'list_nil').mistakes).toBe(1);
    let s9 = applyTowerCard(createInitialTowerState('f9'), 'induction_list');
    expect(applyTowerCard(s9, 'list_cons').mistakes).toBe(1);
    s9 = applyTowerCard(s9, 'list_nil');
    expect(applyTowerCard(s9, 'list_nil').mistakes).toBe(1);

    // 10F 未分情况前析取项被挡
    let s10 = applyTowerCard(createInitialTowerState('f10'), 'or_left');
    expect(s10.mistakes).toBe(1);
    s10 = applyTowerCard(s10, 'by_cases_prop');
    expect(applyTowerCard(s10, 'or_right').mistakes).toBe(2);

    // 11F 顺序敏感：必须先 add_mul，再两次 mul_add，最后 grind
    let s11 = applyTowerCard(createInitialTowerState('f11'), 'rw_mul_add');
    expect(s11.mistakes).toBe(1);
    s11 = applyTowerCard(createInitialTowerState('f11'), 'grind');
    expect(s11.mistakes).toBe(1);
    s11 = applyTowerCard(createInitialTowerState('f11'), 'rw_add_mul');
    expect(applyTowerCard(s11, 'rw_add_mul').mistakes).toBe(1);
    s11 = applyTowerCard(s11, 'rw_mul_add');
    expect(applyTowerCard(s11, 'rw_add_mul').mistakes).toBe(1);
    expect(applyTowerCard(s11, 'grind').cleared).toBe(true);

    // 12F 塔顶 Boss：未交见证先 constructor 被挡，见证后先 omega 被挡
    let s12 = applyTowerCard(createInitialTowerState('f12'), 'constructor');
    expect(s12.mistakes).toBe(1);
    s12 = applyTowerCard(s12, 'use_boss_witness');
    expect(applyTowerCard(s12, 'omega').mistakes).toBe(2);
    const afterRfl = applyTowerCard(applyTowerCard(s12, 'constructor'), 'rfl');
    expect(afterRfl.goals).toHaveLength(1);
    expect(afterRfl.cleared).toBe(false);
    expect(applyTowerCard(afterRfl, 'omega').cleared).toBe(true);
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

    expect(towerLadderRank(0, 'zh').nextAt).toBe(1);
    expect(towerLadderRank(4, 'zh')).toEqual({ tier: '🥈 白银骑士', nextAt: 8 });
    expect(towerLadderRank(12, 'en')).toEqual({ tier: '👑 Formal Master', nextAt: null });
    expect(towerLadderRank(8, 'en')).toEqual({ tier: '🥇 Gold Lord', nextAt: 12 });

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

    // 损坏 JSON 与 version > 1 存档禁止静默覆写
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
  });

  it('各层错误出牌都被格挡、空撤销回到初始态，且守卫失败分支可覆盖', () => {
    const failCases: Array<[TowerFloorId, TowerTacticId]> = [
      ['f1', 'intro_hp'],
      ['f2', 'rfl'],
      ['f3', 'rw_h1'],
      ['f4', 'apply_hqr'],
      ['f5', 'exact_hp'],
      ['f6', 'rfl'],
    ];
    for (const [floorId, card] of failCases) {
      const next = applyTowerCard(createInitialTowerState(floorId), card);
      expect(next.mistakes, `${floorId}:${card}`).toBe(1);
      expect(next.cleared, `${floorId}:${card}`).toBe(false);
      expect(next.lastEvent?.ok).toBe(false);
    }

    // f2: 重复替换已不存在的变量与合法中间推进
    let f2 = applyTowerCard(createInitialTowerState('f2'), 'rw_hx');
    expect(f2.goals[0]!.target).toBe('3 + y = 5');
    f2 = applyTowerCard(f2, 'rw_hx');
    expect(f2.mistakes).toBe(1);
    f2 = applyTowerCard(f2, 'rw_hy');
    expect(f2.cleared).toBe(true);

    // f2: 另一顺序的先推进分支
    let f2y = applyTowerCard(createInitialTowerState('f2'), 'rw_hy');
    expect(f2y.goals[0]!.target).toBe('x + 2 = 5');
    f2y = applyTowerCard(f2y, 'rw_hy');
    expect(f2y.mistakes).toBe(1);

    // f3: 各类打空与推进分支
    let f3 = applyTowerCard(createInitialTowerState('f3'), 'rw_rev_h2');
    expect(f3.goals[0]!.target).toBe('a = b');
    f3 = applyTowerCard(f3, 'rw_rev_h2');
    expect(f3.mistakes).toBe(1);
    let f3c = applyTowerCard(createInitialTowerState('f3'), 'rw_h2');
    expect(f3c.mistakes).toBe(1);
    f3c = applyTowerCard(createInitialTowerState('f3'), 'rw_rev_h1');
    expect(f3c.goals[0]!.target).toBe('b = c');
    f3c = applyTowerCard(f3c, 'rw_rev_h1');
    expect(f3c.mistakes).toBe(1);
    let f3b = applyTowerCard(createInitialTowerState('f3'), 'rw_rev_h2');
    expect(f3b.goals[0]!.target).toBe('a = b');
    f3b = applyTowerCard(f3b, 'rw_rev_h2');
    expect(f3b.mistakes).toBe(1);
    f3b = applyTowerCard(f3b, 'rw_rev_h1');
    expect(f3b.cleared).toBe(true);

    // f3: 正向 h2 中间推进 -> h1 未命中 -> h1 通关分支
    let f3h2 = applyTowerCard(createInitialTowerState('f3'), 'rw_rev_h1');
    f3h2 = applyTowerCard(f3h2, 'rw_h2');
    expect(f3h2.cleared).toBe(true);
    let f3forward = createInitialTowerState('f3');
    f3forward = { ...f3forward, goals: [{ ...f3forward.goals[0]!, target: 'b = c' }] };
    expect(applyTowerCard(f3forward, 'rw_h2').cleared).toBe(true);
    const f3bOnly = {
      ...createInitialTowerState('f3'),
      goals: [{ ...f3forward.goals[0]!, target: 'b = d' }],
    };
    expect(applyTowerCard(f3bOnly, 'rw_h2').goals[0]!.target).toBe('c = d');
    expect(applyTowerCard(f3bOnly, 'rw_h1').goals[0]!.target).toBe('a = d');

    // f4: intro 重复、apply 顺序错位、exact 未满足上下文
    let f4 = applyTowerCard(createInitialTowerState('f4'), 'intro_hp');
    expect(f4.goals[0]!.target).toBe('R');
    f4 = applyTowerCard(f4, 'intro_hp');
    expect(f4.mistakes).toBe(1);
    f4 = applyTowerCard(f4, 'apply_hpq');
    expect(f4.mistakes).toBe(2);
    f4 = applyTowerCard(f4, 'apply_hqr');
    f4 = applyTowerCard(f4, 'apply_hqr');
    expect(f4.mistakes).toBe(3);
    f4 = applyTowerCard(f4, 'apply_hpq');
    const noHp = { ...f4, hypotheses: [], mistakes: 0 };
    expect(applyTowerCard(noHp, 'exact_hp').mistakes).toBe(1);

    // f5: 重复 constructor、子盾失败与顺序错误
    const f5 = playSequence('f5', ['constructor', 'exact_hq']);
    expect(f5.goals.map((g) => g.target)).toEqual(['P']);
    expect(applyTowerCard(f5, 'constructor').mistakes).toBe(1);
    expect(applyTowerCard(f5, 'exact_hq').mistakes).toBe(1);

    // f6: 重复 unfold、无展开的 exact_sub_add_cancel、展开后其他牌兜底
    let f6 = applyTowerCard(createInitialTowerState('f6'), 'unfold_withdraw');
    f6 = applyTowerCard(f6, 'unfold_withdraw');
    expect(f6.mistakes).toBe(1);
    expect(applyTowerCard(createInitialTowerState('f6'), 'exact_sub_add_cancel').mistakes).toBe(1);
    expect(applyTowerCard(createInitialTowerState('f6'), 'rw_hx').mistakes).toBe(1);
    expect(applyTowerCard(createInitialTowerState('f6'), 'rfl').mistakes).toBe(1);

    // 已通关状态再次出牌直接返回自身
    const cleared = playSequence('f1', ['rfl']);
    expect(applyTowerCard(cleared, 'rfl')).toBe(cleared);

    expect(undoTowerStep(createInitialTowerState('f1')).cleared).toBe(false);
    expect(undoTowerStep(cleared).goals[0]!.target).toBe('2 + 2 = 4');
  });

  it('天梯段位覆盖中英文全部档位、Lean 代码拼接所有分支与存储清洗边界', () => {
    for (const [count, zhTier, enTier] of [
      [0, '见习学徒', 'Apprentice'],
      [1, '青铜术士', 'Bronze Tactician'],
      [3, '青铜术士', 'Bronze Tactician'],
      [4, '白银骑士', 'Silver Knight'],
      [7, '白银骑士', 'Silver Knight'],
      [8, '黄金领主', 'Gold Lord'],
      [11, '黄金领主', 'Gold Lord'],
      [12, '形式化大师', 'Formal Master'],
    ] as const) {
      expect(towerLadderRank(count, 'zh').tier).toContain(zhTier);
      expect(towerLadderRank(count, 'en').tier).toContain(enTier);
    }
    expect(towerLadderRank(0, 'zh').nextAt).toBe(1);
    expect(towerLadderRank(2, 'zh').nextAt).toBe(4);
    expect(towerLadderRank(2, 'en').nextAt).toBe(4);
    expect(towerLadderRank(4, 'zh').nextAt).toBe(8);
    expect(towerLadderRank(4, 'en').nextAt).toBe(8);
    expect(towerLadderRank(8, 'zh').nextAt).toBe(12);
    expect(towerLadderRank(12, 'zh').nextAt).toBeNull();

    const f5 = towerFloorById('f5');
    expect(buildTowerLeanCode(f5, ['intro_hp'], 'zh', false)).toContain('sorry');
    expect(buildTowerLeanCode(f5, ['constructor'], 'en', false)).toContain('  · sorry');
    expect(buildTowerLeanCode(f5, ['constructor', 'exact_hq'], 'en', false)).toContain('  · sorry');
    expect(
      buildTowerLeanCode(f5, ['constructor', 'exact_hq', 'exact_hp'], 'en', true),
    ).not.toContain('sorry');

    localStorage.setItem(TOWER_PROGRESS_KEY, '[]');
    const store = new TowerProgressStore();
    expect(store.snapshot().cleared).toEqual([]);
    localStorage.setItem(
      TOWER_PROGRESS_KEY,
      JSON.stringify({
        version: 1,
        cleared: ['f1', 'bad-id', 'f1'],
        verified: ['bad-id'],
        bestSteps: { f1: 2.9, f2: 0, bad: 3, f3: 'x' },
      }),
    );
    const snapshot = store.snapshot();
    expect(snapshot.cleared).toEqual(['f1']);
    expect(snapshot.verified).toEqual([]);
    expect(snapshot.bestSteps).toEqual({ f1: 2 });
    localStorage.setItem(
      TOWER_PROGRESS_KEY,
      JSON.stringify({ version: 1, cleared: [], verified: [], bestSteps: [] }),
    );
    expect(store.snapshot().bestSteps).toEqual({});
    expect(store.markCleared('f1', Number.NaN).bestSteps).toEqual({});
    expect(store.markCleared('f1', 3.7).bestSteps).toEqual({ f1: 3 });
    expect(store.markCleared('f1', 1.2).bestSteps).toEqual({ f1: 1 });
    expect(store.markVerified('f1').verified).toEqual(['f1']);
    expect(store.firstPendingFloor()).toBe('f2');
  });
});
