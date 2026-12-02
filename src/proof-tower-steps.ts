/**
 * 证明爬塔第 7–12 层出牌状态机：
 * 存在量词、反证、结构归纳、列表长度、可判定性与塔顶总 Boss。
 *
 * 与前半段 1–6 层保持同样的纯函数风格：不访问 DOM，只返回新的 TowerState。
 * 未命中扩展层时返回 null，由 proof-tower.ts 继续走统一兜底。
 */
import type { LocalizedText } from './challenges';
import type { TowerGoalNode, TowerState, TowerTacticId } from './proof-tower-floors';

const t = (zh: string, en: string): LocalizedText => ({ zh, en });

const failStep = (state: TowerState, message: LocalizedText): TowerState => ({
  ...state,
  mistakes: state.mistakes + 1,
  lastEvent: { ok: false, message },
});

const winStep = (
  state: TowerState,
  cardId: TowerTacticId,
  message: LocalizedText,
  hypotheses = state.hypotheses,
): TowerState => ({
  ...state,
  hypotheses,
  goals: [],
  played: [...state.played, cardId],
  cleared: true,
  lastEvent: { ok: true, message },
});

const advanceStep = (
  state: TowerState,
  cardId: TowerTacticId,
  goals: TowerGoalNode[],
  message: LocalizedText,
  hypotheses = state.hypotheses,
): TowerState => ({
  ...state,
  hypotheses,
  goals,
  played: [...state.played, cardId],
  cleared: goals.length === 0,
  lastEvent: { ok: true, message },
});

export const applyExtendedTowerCard = (
  state: TowerState,
  cardId: TowerTacticId,
): TowerState | null => {
  const active = state.goals[0]!;
  const target = active.target;

  if (state.floorId === 'f7') {
    if (cardId === 'refine_three') {
      if (target !== '∃ n : Nat, n + n = 6') {
        return failStep(
          state,
          t(
            '🛡️ 见证者已经交出，接下来该证明剩下的等式！',
            '🛡️ The witness is already out—prove the remaining equation!',
          ),
        );
      }
      return advanceStep(
        state,
        cardId,
        [{ ...active, target: '3 + 3 = 6' }],
        t(
          '⚔️ 见证者 n = 3 已现身，目标缩成 3 + 3 = 6！',
          '⚔️ Witness n = 3 summoned; the goal shrinks to 3 + 3 = 6!',
        ),
        [...state.hypotheses, 'n = 3'],
      );
    }
    if (cardId === 'rfl') {
      if (target === '3 + 3 = 6') {
        return winStep(
          state,
          cardId,
          t(
            '💥 存在幽灵被见证者击中，3 + 3 = 6 一击闭合！',
            '💥 The Wraith is struck: 3 + 3 = 6 closes!',
          ),
        );
      }
      return failStep(
        state,
        t(
          '🛡️ 目标还是存在命题，先用 refine 交出见证者！',
          '🛡️ The goal is still existential—hand over a witness with refine first!',
        ),
      );
    }
    if (cardId === 'exact_two') {
      return failStep(
        state,
        t(
          '🛡️ 2 + 2 = 4，不等于 6；换一个 witness 再试！',
          '🛡️ 2 + 2 = 4, not 6—try another witness!',
        ),
      );
    }
  }

  if (state.floorId === 'f8') {
    if (cardId === 'intro_hp') {
      if (target !== 'P → ¬ P → False') {
        return failStep(
          state,
          t(
            '🛡️ P 已经收进背包，继续拆下一层箭头！',
            '🛡️ P is already in the pack—peel the next arrow!',
          ),
        );
      }
      return advanceStep(
        state,
        cardId,
        [{ ...active, target: '¬ P → False' }],
        t(
          '⚔️ 收下 hp : P，目标缩成 ¬ P → False！',
          '⚔️ Gained hp : P; the goal becomes ¬ P → False!',
        ),
        [...state.hypotheses, 'hp : P'],
      );
    }
    if (cardId === 'intro_hnp') {
      if (target !== '¬ P → False') {
        return failStep(
          state,
          t('🛡️ 先把 P 收进来，再拆 ¬ P 这一层！', '🛡️ Take P into the pack before peeling ¬ P!'),
        );
      }
      return advanceStep(
        state,
        cardId,
        [{ ...active, target: 'False' }],
        t('⚔️ 收下 hnp : ¬ P，目标只剩 False！', '⚔️ Gained hnp : ¬ P; only False remains!'),
        [...state.hypotheses, 'hnp : ¬ P'],
      );
    }
    if (cardId === 'exact_hnp_hp') {
      if (
        target === 'False' &&
        state.hypotheses.includes('hnp : ¬ P') &&
        state.hypotheses.includes('hp : P')
      ) {
        return winStep(
          state,
          cardId,
          t(
            '💥 两条假设相撞，斯芬克斯被反证合围击破！',
            '💥 The assumptions collide—the Sphinx falls!',
          ),
        );
      }
      return failStep(
        state,
        t('🛡️ 还没有同时拿到 hp : P 与 hnp : ¬ P！', '🛡️ Both hp : P and hnp : ¬ P are required!'),
      );
    }
    if (cardId === 'exact_hp') {
      return failStep(
        state,
        t(
          '🛡️ 目标不是 P，hp 单独无法闭合 False！',
          '🛡️ The goal is not P—hp alone cannot close False!',
        ),
      );
    }
  }

  if (state.floorId === 'f9') {
    if (cardId === 'induction_t') {
      if (target !== 't.mirror.size = t.size') {
        return failStep(
          state,
          t(
            '🛡️ 已经做过结构归纳，继续处理当前 case！',
            '🛡️ Induction is already applied—finish the active case!',
          ),
        );
      }
      return advanceStep(
        state,
        cardId,
        [
          {
            id: 'leaf',
            label: t('① leaf 分支', '1. leaf case'),
            target: 'TowerTree.leaf.mirror.size = TowerTree.leaf.size',
          },
          {
            id: 'node',
            label: t('② node 分支', '2. node case'),
            target: '(TowerTree.node l r).mirror.size = (TowerTree.node l r).size',
          },
        ],
        t(
          '⚔️ 树精分裂成 leaf 与 node 两个 case，先打 leaf！',
          '⚔️ The Treant splits into leaf and node—clear leaf first!',
        ),
        [
          ...state.hypotheses,
          'l r : TowerTree',
          'ihl : l.mirror.size = l.size',
          'ihr : r.mirror.size = r.size',
        ],
      );
    }
    if (cardId === 'rfl_leaf') {
      if (active.id === 'leaf') {
        const rest = state.goals.slice(1);
        return rest.length === 0
          ? winStep(state, cardId, t('💥 结构归纳通关！', '💥 Structural induction complete!'))
          : advanceStep(
              state,
              cardId,
              rest,
              t('⚔️ leaf 关闭，锁定 node 分支！', '⚔️ leaf closed—lock onto node!'),
            );
      }
      return failStep(
        state,
        t('🛡️ 当前不是 leaf 分支，rfl 找不到入口！', '🛡️ The active case is not leaf!'),
      );
    }
    if (cardId === 'simp_node') {
      if (active.id === 'node') {
        return winStep(
          state,
          cardId,
          t('💥 node 分支合并成功，镜像树精碎裂！', '💥 node merged—the Mirror Treant shatters!'),
        );
      }
      return failStep(
        state,
        t('🛡️ 先处理 leaf 分支，再用 simp 合并 node！', '🛡️ Clear leaf before merging node!'),
      );
    }
  }

  if (state.floorId === 'f10') {
    if (cardId === 'induction_xs') {
      if (target !== '(xs ++ ys).length = xs.length + ys.length') {
        return failStep(
          state,
          t(
            '🛡️ 已经对 xs 归纳过，继续处理当前 case！',
            '🛡️ xs is already inducted—finish the active case!',
          ),
        );
      }
      return advanceStep(
        state,
        cardId,
        [
          {
            id: 'nil',
            label: t('① nil 分支', '1. nil case'),
            target: '([] ++ ys).length = [].length + ys.length',
          },
          {
            id: 'cons',
            label: t('② cons 分支', '2. cons case'),
            target: '((x :: xs) ++ ys).length = (x :: xs).length + ys.length',
          },
        ],
        t(
          '⚔️ 列表分裂成 nil 与 cons，先清空表！',
          '⚔️ The list splits into nil and cons—clear nil first!',
        ),
        [
          ...state.hypotheses,
          'x : Nat',
          'xs ys : List Nat',
          'ih : (xs ++ ys).length = xs.length + ys.length',
        ],
      );
    }
    if (cardId === 'simp_nil') {
      if (active.id === 'nil') {
        const rest = state.goals.slice(1);
        return rest.length === 0
          ? winStep(state, cardId, t('💥 列表长度归并通关！', '💥 List length merge complete!'))
          : advanceStep(
              state,
              cardId,
              rest,
              t('⚔️ nil 关闭，锁定 cons！', '⚔️ nil closed—lock onto cons!'),
            );
      }
      return failStep(state, t('🛡️ 当前不是 nil 分支！', '🛡️ The active case is not nil!'));
    }
    if (cardId === 'simp_cons') {
      if (active.id === 'cons') {
        return winStep(
          state,
          cardId,
          t(
            '💥 cons 用归纳假设合并成功，奇美拉倒下！',
            '💥 cons merged with the IH—the Chimera falls!',
          ),
        );
      }
      return failStep(state, t('🛡️ 先清 nil 分支，再处理 cons！', '🛡️ Clear nil before cons!'));
    }
    if (cardId === 'rfl') {
      return failStep(
        state,
        t(
          '🛡️ 未知列表下两边不是定义相等，先归纳！',
          '🛡️ Not definitionally equal for unknown lists—induct first!',
        ),
      );
    }
  }

  if (state.floorId === 'f11') {
    if (cardId === 'by_cases_p') {
      if (target !== 'P ∨ ¬ P' || state.played.includes('by_cases_p')) {
        return failStep(
          state,
          t(
            '🛡️ 已经分过世界线，继续打倒当前子目标！',
            '🛡️ Worlds are already split—finish the active subgoal!',
          ),
        );
      }
      return advanceStep(
        state,
        cardId,
        [
          { id: 'pos', label: t('① P 成立的世界', '1. World where P holds'), target: 'P ∨ ¬ P' },
          { id: 'neg', label: t('② P 不成立的世界', '2. World where P fails'), target: 'P ∨ ¬ P' },
        ],
        t(
          '⚔️ 先知劈开两条世界线，先处理 h : P！',
          '⚔️ The Oracle splits two worlds—handle h : P first!',
        ),
      );
    }
    if (cardId === 'or_inl_h') {
      if (active.id === 'pos') {
        const rest = state.goals.slice(1);
        return rest.length === 0
          ? winStep(state, cardId, t('💥 可判定性通关！', '💥 Decidability complete!'))
          : advanceStep(
              state,
              cardId,
              rest,
              t(
                '⚔️ P 世界选左边完成，锁定 ¬ P 世界！',
                '⚔️ Left side done—lock onto the ¬ P world!',
              ),
            );
      }
      return failStep(
        state,
        t('🛡️ 当前世界没有 h : P，不能用 Or.inl！', '🛡️ This world has no h : P for Or.inl!'),
      );
    }
    if (cardId === 'or_inr_h') {
      if (active.id === 'neg') {
        return winStep(
          state,
          cardId,
          t(
            '💥 ¬ P 世界选右边，可判定先知被击破！',
            '💥 The ¬ P world takes the right—the Oracle falls!',
          ),
        );
      }
      return failStep(
        state,
        t('🛡️ 当前世界没有 h : ¬ P，不能用 Or.inr！', '🛡️ This world has no h : ¬ P for Or.inr!'),
      );
    }
    if (cardId === 'exact_h') {
      return failStep(
        state,
        t(
          '🛡️ h 的类型是 P 或 ¬ P，不是析取命题本身！',
          '🛡️ h has type P or ¬ P, not the disjunction itself!',
        ),
      );
    }
  }

  if (state.floorId === 'f12') {
    if (cardId === 'omega_boss' || cardId === 'simp_boss') {
      return winStep(
        state,
        cardId,
        t(
          '💥 塔顶泰坦倒下！经典代数顺序已被彻底驯服！',
          '💥 The Apex Titan falls! Classical algebra is tamed!',
        ),
      );
    }
    if (cardId === 'rfl') {
      return failStep(
        state,
        t(
          '🛡️ 加法顺序不同，rfl 破不了塔顶护甲，用 omega 或 simp！',
          '🛡️ The addition order differs—use omega or simp!',
        ),
      );
    }
  }

  return null;
};
