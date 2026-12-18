/**
 * 证明爬塔 12 层声明式出牌规则表：f1–f6 与 f7–f12 共用同一套判定引擎。
 */
import type { LocalizedText } from './challenges';
import type {
  TowerFloorId,
  TowerGoalNode,
  TowerStepRule,
  TowerTacticId,
} from './proof-tower-types';

const t = (zh: string, en: string): LocalizedText => ({ zh, en });

const goal = (id: string, zh: string, en: string, target: string): TowerGoalNode => ({
  id,
  label: t(zh, en),
  target,
});

const RULES: Record<string, Record<string, TowerStepRule>> = {
  f1: {
    rfl: {
      win: true,
      message: t(
        '💥 暴击！2 + 2 化简为 4，两边相等一击秒杀！',
        '💥 Direct hit! 2 + 2 simplifies to 4 — KO!',
      ),
    },
    intro_hp: {
      fail: true,
      message: t(
        '🛡️ 格挡：目标 2 + 2 = 4 不是「→」蕴含式，intro 没地方拆！',
        '🛡️ Blocked: 2 + 2 = 4 has no → for intro!',
      ),
    },
  },
  f2: {
    rw_hx: {
      rewrite: { pattern: /\bx\b/, replacement: '3' },
      winWhenTarget: '3 + 2 = 5',
      winMessage: t(
        '💥 连击终结！3 + 2 = 5 由 rw 自动合拢，哥布林倒下！',
        '💥 Combo KO! 3 + 2 = 5 closes automatically!',
      ),
      message: t(
        '⚔️ 命中！x 已被替换为 3，哥布林破去半盾！',
        '⚔️ Hit! Replaced x with 3 — one variable left!',
      ),
      mismatchMessage: t(
        '🛡️ 打空：目标里已经没有 x 了，试试还没用上的 hy！',
        '🛡️ Missed: x is already replaced — try hy!',
      ),
    },
    rw_hy: {
      rewrite: { pattern: /\by\b/, replacement: '2' },
      winWhenTarget: '3 + 2 = 5',
      winMessage: t(
        '💥 连击终结！3 + 2 = 5 由 rw 自动合拢，哥布林倒下！',
        '💥 Combo KO! 3 + 2 = 5 closes automatically!',
      ),
      message: t(
        '⚔️ 命中！y 已被替换为 2，哥布林破去半盾！',
        '⚔️ Hit! Replaced y with 2 — one variable left!',
      ),
      mismatchMessage: t(
        '🛡️ 打空：目标里已经没有 y 了，试试还没用上的 hx！',
        '🛡️ Missed: y is already replaced — try hx!',
      ),
    },
    rfl: {
      fail: true,
      message: t(
        '🛡️ 格挡：目标里还留着未知数，先用 rw 把 hx / hy 代进去！',
        '🛡️ Blocked: unknown variables remain — rewrite them first!',
      ),
    },
  },
  f3: {
    rw_rev_h1: {
      rewrite: { pattern: /\ba\b/g, replacement: 'b' },
      winWhenTarget: 'b = b',
      winMessage: t(
        '💥 破盾秒杀！反向代换直接凑出 b = b！',
        '💥 Shield shattered! Reverse rewrite yields b = b!',
      ),
      message: t(
        '⚔️ 反向命中！a 变成 b，目标变为 b = c，马上用 h2 收尾！',
        '⚔️ Reverse hit! a turned into b — finish with rw [h2]!',
      ),
      mismatchMessage: t(
        '🛡️ 打空：当前目标里已经没有 a！',
        '🛡️ Missed: a is no longer in the goal!',
      ),
    },
    rw_rev_h2: {
      rewrite: { pattern: /\bc\b/g, replacement: 'b' },
      winWhenTarget: 'b = b',
      winMessage: t(
        '💥 破盾秒杀！反向代换凑出 b = b！',
        '💥 Shield shattered! Reverse rewrite yields b = b!',
      ),
      message: t(
        '⚔️ 反向命中！c 变成 b，再用 ← h1 把 a 也变成 b！',
        '⚔️ Reverse hit! c turned into b — finish with rw [← h1]!',
      ),
      mismatchMessage: t(
        '🛡️ 打空：当前目标里已经没有 c！',
        '🛡️ Missed: c is no longer in the goal!',
      ),
    },
    rw_h2: {
      rewrite: { pattern: /\bb\b/g, replacement: 'c' },
      winWhenTarget: 'c = c',
      winMessage: t(
        '💥 完美桥接！b 换成 c 后左右相等，魔像碎裂！',
        '💥 Bridge complete! c = c closes automatically!',
      ),
      message: t('⚔️ 命中：b 替换为 c。', '⚔️ Hit: replaced b with c.'),
      mismatchMessage: t(
        '🛡️ 格挡！目标 a = c 里没有 b，正向 rw [h2] 找不到入口，试试 ← 反向代换！',
        '🛡️ Missed! No b in a = c for forward rw [h2] — try reverse ←!',
      ),
    },
    rw_h1: {
      rewrite: { pattern: /\bb\b/g, replacement: 'a' },
      winWhenTarget: 'a = a',
      winMessage: t(
        '💥 完美桥接！b 换成 a 后左右相等，魔像碎裂！',
        '💥 Bridge complete! a = a closes automatically!',
      ),
      message: t('⚔️ 命中：b 替换为 a。', '⚔️ Hit: replaced b with a.'),
      mismatchMessage: t(
        '🛡️ 格挡！目标 a = c 里没有 b，正向 rw [h1] 打空了！',
        '🛡️ Missed! No b in a = c for forward rw [h1]!',
      ),
    },
  },
  f4: {
    intro_hp: {
      target: 'P → R',
      nextTarget: 'R',
      addHypotheses: ['hp : P'],
      message: t(
        '⚔️ 收入囊中！假设 hp : P 已进背包，目标缩成 R！',
        '⚔️ Gained hp : P! Goal shrinks to R.',
      ),
      mismatchMessage: t(
        '🛡️ 已经剥开过前提 P 了，接下来该用 apply 倒推！',
        '🛡️ P is already in your pack—use apply to backchain!',
      ),
    },
    apply_hqr: {
      target: 'R',
      nextTarget: 'Q',
      message: t('⚔️ 倒推成功！要证 R 先证 Q！', '⚔️ Backchained hqr! Now prove Q.'),
      mismatchMessage: t(
        '🛡️ hqr 的结论是 R，当前目标不是 R（先把外层 P → 拿进来或检查当前目标）！',
        '🛡️ hqr proves R, which does not match the current goal!',
      ),
    },
    apply_hpq: {
      target: 'Q',
      nextTarget: 'P',
      message: t(
        '⚔️ 逼近终局！目标已经缩成 P，亮出背包里的 hp！',
        '⚔️ One hit left! Goal is P — finish with exact hp!',
      ),
      mismatchMessage: t(
        '🛡️ hpq 的结论是 Q，当前还够不到 Q（先用 apply hqr 把 R 变成 Q）！',
        '🛡️ hpq targets Q—backchain from R using hqr first!',
      ),
    },
    exact_hp: {
      target: 'P',
      requireHypotheses: ['hp : P'],
      win: true,
      message: t(
        '💥 推理链闭合！hp 精准穿透契约守卫！',
        '💥 Chain closed! exact hp defeats the Sentinel!',
      ),
      mismatchMessage: t(
        '🛡️ 目标还不是 P（或背包还没拿到 hp : P），先完成前面步骤！',
        '🛡️ Goal is not P yet (or hp is not in context)!',
      ),
    },
  },
  f5: {
    constructor: {
      target: 'Q ∧ P',
      goals: [
        goal('left', '① 左护盾（先破）', '1. Left Shield (active)', 'Q'),
        goal('right', '② 右护盾（待机）', '2. Right Shield (queued)', 'P'),
      ],
      message: t(
        '⚔️ 双盾劈裂！Hydra 分裂成左盾 Q 与右盾 P，先击破左盾 Q！',
        '⚔️ Split! Two subgoals spawned — clear Q first!',
      ),
      mismatchMessage: t(
        '🛡️ 护盾已经劈开啦，直接击破剩余小盾牌！',
        '🛡️ Already split — strike the active subgoal!',
      ),
    },
    exact_hq: {
      target: 'Q',
      close: true,
      message: t(
        '⚔️ 左盾 Q 击碎！自动锁定最后一面右盾 P！',
        '⚔️ Shield Q shattered! Switching lock to P!',
      ),
      winMessage: t('💥 全部护盾清零！', '💥 All shields shattered!'),
      mismatchMessage: t(
        '🛡️ 格挡！先用 constructor 劈裂双盾（或当前锁定的不是 Q）！',
        '🛡️ Blocked! Split Q ∧ P first or match the active target!',
      ),
    },
    exact_hp: {
      target: 'P',
      close: true,
      message: t('⚔️ P 击破！', '⚔️ P cleared!'),
      winMessage: t(
        '💥 右盾 P 碎裂！双盾分裂怪彻底通关！',
        '💥 Shield P shattered! Twin-Shield Hydra defeated!',
      ),
      mismatchByTarget: {
        Q: t(
          '🛡️ 打歪了！当前锁定的是左盾 Q，hp 只能破 P！',
          '🛡️ Wrong shield! Active goal is Q, not P!',
        ),
      },
      mismatchMessage: t(
        '🛡️ 先用 constructor 把 Q ∧ P 劈成两个子目标！',
        '🛡️ Split Q ∧ P with constructor first!',
      ),
    },
  },
  f6: {
    unfold_withdraw: {
      forbidPlayed: ['unfold_withdraw'],
      nextTarget: '(balance - amount) + amount = balance',
      message: t(
        '⚔️ 剥开外壳！露出 (balance - amount) + amount = balance，快上核弹 omega！',
        '⚔️ Unfolded! Launch omega or Nat.sub_add_cancel h!',
      ),
      mismatchMessage: t(
        '🛡️ 已经展开过 safeWithdraw 啦，直接上算术终结技！',
        '🛡️ Already unfolded — finish with omega!',
      ),
    },
    omega: {
      requirePlayed: ['unfold_withdraw'],
      win: true,
      message: t(
        '💥 终极 Boss 击破！钱包余额守恒已在数学上永久证死！',
        '💥 Final Boss KO! Wallet conservation is mathematically proved!',
      ),
      mismatchMessage: t(
        '🛡️ 被函数外壳挡住了！omega 看不穿 safeWithdraw 的定义，先出 unfold safeWithdraw！',
        '🛡️ Blocked by wrapper! Unfold safeWithdraw before finishing!',
      ),
    },
    exact_sub_add_cancel: {
      requirePlayed: ['unfold_withdraw'],
      win: true,
      message: t(
        '💥 终极 Boss 击破！钱包余额守恒已在数学上永久证死！',
        '💥 Final Boss KO! Wallet conservation is mathematically proved!',
      ),
      mismatchMessage: t(
        '🛡️ 被函数外壳挡住了！omega 看不穿 safeWithdraw 的定义，先出 unfold safeWithdraw！',
        '🛡️ Blocked by wrapper! Unfold safeWithdraw before finishing!',
      ),
    },
    rfl: {
      fail: true,
      message: t(
        '🛡️ rfl 破不了带条件 h 的减法消去，展开后用 omega 或 Nat.sub_add_cancel h！',
        '🛡️ rfl cannot use hypothesis h — unfold and use omega!',
      ),
    },
  },
  f7: {
    use_witness: {
      target: '∃ k : Nat, k + 4 = 7 ∧ ¬ (k = 4)',
      nextTarget: '3 + 4 = 7 ∧ ¬ (3 = 4)',
      message: t('⚔️ 见证已就位，劈开合取！', '⚔️ Witness placed—split the conjunction!'),
    },
    constructor: {
      target: '3 + 4 = 7 ∧ ¬ (3 = 4)',
      goals: [
        goal('eq', '① 加法等式', '1. Addition equation', '3 + 4 = 7'),
        goal('neq', '② 不等式', '2. Inequality', '¬ (3 = 4)'),
      ],
      message: t('⚔️ 合取劈开！', '⚔️ Conjunction split!'),
    },
    rfl: {
      target: '3 + 4 = 7',
      close: true,
      message: t('⚔️ 等式闭合！', '⚔️ Equation closed!'),
    },
    decide: {
      target: '¬ (3 = 4)',
      win: true,
      message: t('💥 存在幽灵破盾！', '💥 Witness Wraith defeated!'),
    },
  },
  f8: {
    induction_nat: {
      target: 'towerTriple n = 3 * n',
      goals: [
        goal('zero', '① 零起点', '1. Base', 'towerTriple 0 = 3 * 0'),
        goal('succ', '② 后继步', '2. Successor', 'towerTriple (n + 1) = 3 * (n + 1)'),
      ],
      message: t('⚔️ 归纳展开！', '⚔️ Induction opened!'),
    },
    nat_zero: {
      target: 'towerTriple 0 = 3 * 0',
      close: true,
      message: t('⚔️ 零起点闭合！', '⚔️ Base closed!'),
    },
    nat_succ: {
      target: 'towerTriple (n + 1) = 3 * (n + 1)',
      win: true,
      message: t('💥 归纳树妖倒下！', '💥 Induction Treant falls!'),
    },
  },
  f9: {
    induction_list: {
      target: '(towerMerge xs ys).length = xs.length + ys.length',
      goals: [
        goal(
          'nil',
          '① 空表分支',
          '1. Nil branch',
          '(towerMerge [] ys).length = [].length + ys.length',
        ),
        goal(
          'cons',
          '② 非空分支',
          '2. Cons branch',
          '(towerMerge (x :: xs) ys).length = (x :: xs).length + ys.length',
        ),
      ],
      message: t('⚔️ 列表归纳展开！', '⚔️ List induction opened!'),
    },
    list_nil: {
      target: '(towerMerge [] ys).length = [].length + ys.length',
      close: true,
      message: t('⚔️ 空表闭合！', '⚔️ Nil branch closed!'),
    },
    list_cons: {
      target: '(towerMerge (x :: xs) ys).length = (x :: xs).length + ys.length',
      win: true,
      message: t('💥 归并链蛇解开！', '💥 Merge Serpent unwinds!'),
    },
  },
  f10: {
    by_cases_prop: {
      target: 'P ∨ ¬ P',
      goals: [
        goal('pos', '① 假设 P 成立', '1. Assume P', 'P'),
        goal('neg', '② 假设 ¬ P 成立', '2. Assume ¬ P', '¬ P'),
      ],
      message: t('⚔️ 按 P 分情况！', '⚔️ Case-split on P!'),
    },
    or_left: {
      target: 'P',
      close: true,
      message: t('⚔️ 左支闭合！', '⚔️ Left branch closed!'),
    },
    or_right: {
      target: '¬ P',
      win: true,
      message: t('💥 排中律证毕！', '💥 Excluded middle proved!'),
    },
  },
  f11: {
    rw_add_mul: {
      target: '(a + b) * (a + b) = a * a + (a * b + b * a) + b * b',
      nextTarget: 'a * (a + b) + b * (a + b) = a * a + (a * b + b * a) + b * b',
      message: t('⚔️ 外层加法拆开！', '⚔️ Outer addition split!'),
    },
    rw_mul_add: {
      target: 'a * (a + b) + b * (a + b) = a * a + (a * b + b * a) + b * b',
      nextTarget: '(a * a + a * b) + (b * a + b * b) = a * a + (a * b + b * a) + b * b',
      message: t('⚔️ 乘法展开完毕！', '⚔️ Products expanded!'),
    },
    grind: {
      target: '(a * a + a * b) + (b * a + b * b) = a * a + (a * b + b * a) + b * b',
      win: true,
      message: t('💥 代数大法师倒下！', '💥 Algebra Archmage falls!'),
    },
  },
  f12: {
    use_boss_witness: {
      target: '∃ k : Nat, k = n + 1 ∧ 2 * k = n + n + 2',
      nextTarget: 'n + 1 = n + 1 ∧ 2 * (n + 1) = n + n + 2',
      message: t('⚔️ 见证 n + 1 已交出！', '⚔️ Witness n + 1 handed over!'),
    },
    constructor: {
      target: 'n + 1 = n + 1 ∧ 2 * (n + 1) = n + n + 2',
      goals: [
        goal('eq', '① 自反等式', '1. Reflexive equality', 'n + 1 = n + 1'),
        goal('arith', '② 线性算术', '2. Linear arithmetic', '2 * (n + 1) = n + n + 2'),
      ],
      message: t('⚔️ 合取劈开！', '⚔️ Conjunction split!'),
    },
    rfl: {
      target: 'n + 1 = n + 1',
      close: true,
      message: t('⚔️ 自反等式闭合！', '⚔️ Reflexive equality closed!'),
    },
    omega: {
      target: '2 * (n + 1) = n + n + 2',
      win: true,
      message: t('💥 塔顶泰坦倒下！', '💥 Tower Titan falls!'),
    },
  },
};

export const towerStepRule = (
  floorId: TowerFloorId,
  cardId: TowerTacticId,
): TowerStepRule | undefined => RULES[floorId]?.[cardId];
