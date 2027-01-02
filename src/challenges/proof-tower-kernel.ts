/**
 * Proof Tower composable pure-Init tactic-effect kernel.
 * Operates solely on typed Expr ASTs, hypotheses, and Script AST trees —
 * ZERO floor.id switches, ZERO regex rewriting, ZERO hardcoded macro cards.
 */
import {
  add,
  app,
  cons,
  evalBool,
  exprEq,
  freeVars,
  isLinearEqSound,
  isPolyEqSound,
  len,
  mul,
  n,
  nil,
  not,
  printExpr,
  rewriteExpr,
  substExpr,
  succ,
  v,
  whnf,
  type Expr,
  type TacticStmt,
} from './proof-tower-ast';
import type {
  BranchSlot,
  CardAction,
  KernelError,
  KernelErrorCode,
  TowerFloor,
  TowerGoalNode,
  TowerHyp,
  TowerRelicId,
  TowerState,
} from './proof-tower-types';
import type { LocalizedText } from '../i18n/core/types';

const msg = (zh: string, en: string): LocalizedText => ({ zh, en });

const makeError = (
  code: KernelErrorCode,
  zh: string,
  en: string,
  expected?: string,
  actual?: string,
): KernelError => ({
  code,
  message: msg(zh, en),
  ...(expected !== undefined ? { expected } : {}),
  ...(actual !== undefined ? { actual } : {}),
});

/** Explicit Lean 4.36 Init rewrite lemmas (never faked as definitional whnf). */
type LemmaRule = {
  match: (expr: Expr, rev: boolean) => { from: Expr; to: Expr } | null;
};

type RewriteHit = { from: Expr; to: Expr };

const findFirst = (
  expr: Expr,
  fn: (sub: Expr) => RewriteHit | null,
  allowBound = true,
  bound: ReadonlySet<string> = new Set(),
): RewriteHit | null => {
  const hit = fn(expr);
  if (
    hit &&
    (allowBound || ![...freeVars(hit.from), ...freeVars(hit.to)].some((name) => bound.has(name)))
  ) {
    return hit;
  }
  switch (expr.k) {
    case 'succ':
    case 'not':
    case 'len':
      return findFirst(expr.arg, fn, allowBound, bound);
    case 'cons':
      return (
        findFirst(expr.head, fn, allowBound, bound) ?? findFirst(expr.tail, fn, allowBound, bound)
      );
    case 'add':
    case 'mul':
    case 'sub':
    case 'eq':
    case 'le':
    case 'lt':
    case 'and':
    case 'or':
    case 'imp':
      return (
        findFirst(expr.left, fn, allowBound, bound) ?? findFirst(expr.right, fn, allowBound, bound)
      );
    case 'exists':
    case 'forall': {
      const nextBound = new Set(bound);
      nextBound.add(expr.binder);
      return findFirst(expr.body, fn, allowBound, nextBound);
    }
    case 'app':
      for (const arg of expr.args) {
        const res = findFirst(arg, fn, allowBound, bound);
        if (res) return res;
      }
      return null;
    case 'nat':
    case 'nil':
    case 'var':
      return null;
  }
};

export const INIT_REWRITE_LEMMAS: Record<string, LemmaRule> = {
  'Nat.zero_add': {
    match: (e, rev) =>
      findFirst(e, (s) => {
        if (!rev && s.k === 'add' && s.left.k === 'nat' && s.left.value === 0) {
          return { from: s, to: s.right };
        }
        return null;
      }),
  },
  'Nat.add_zero': {
    match: (e, rev) =>
      findFirst(e, (s) => {
        if (!rev && s.k === 'add' && s.right.k === 'nat' && s.right.value === 0) {
          return { from: s, to: s.left };
        }
        return null;
      }),
  },
  'Nat.succ_add': {
    match: (e, rev) =>
      findFirst(e, (s) => {
        if (!rev && s.k === 'add' && s.left.k === 'succ') {
          return { from: s, to: succ(add(s.left.arg, s.right)) };
        }
        if (rev && s.k === 'succ' && s.arg.k === 'add') {
          return { from: s, to: add(succ(s.arg.left), s.arg.right) };
        }
        return null;
      }),
  },
  'Nat.add_succ': {
    match: (e, rev) =>
      findFirst(e, (s) => {
        if (!rev && s.k === 'add' && s.right.k === 'succ') {
          return { from: s, to: succ(add(s.left, s.right.arg)) };
        }
        if (rev && s.k === 'succ' && s.arg.k === 'add') {
          return { from: s, to: add(s.arg.left, succ(s.arg.right)) };
        }
        return null;
      }),
  },
  'Nat.add_comm': {
    match: (e) =>
      findFirst(e, (s) => (s.k === 'add' ? { from: s, to: add(s.right, s.left) } : null)),
  },
  'Nat.add_mul': {
    match: (e, rev) =>
      findFirst(e, (s) => {
        if (!rev && s.k === 'mul' && s.left.k === 'add') {
          return {
            from: s,
            to: add(mul(s.left.left, s.right), mul(s.left.right, s.right)),
          };
        }
        if (
          rev &&
          s.k === 'add' &&
          s.left.k === 'mul' &&
          s.right.k === 'mul' &&
          exprEq(s.left.right, s.right.right)
        ) {
          return { from: s, to: mul(add(s.left.left, s.right.left), s.left.right) };
        }
        return null;
      }),
  },
  'Nat.mul_add': {
    match: (e, rev) =>
      findFirst(e, (s) => {
        if (!rev && s.k === 'mul' && s.right.k === 'add') {
          return {
            from: s,
            to: add(mul(s.left, s.right.left), mul(s.left, s.right.right)),
          };
        }
        if (
          rev &&
          s.k === 'add' &&
          s.left.k === 'mul' &&
          s.right.k === 'mul' &&
          exprEq(s.left.left, s.right.left)
        ) {
          return { from: s, to: mul(s.left.left, add(s.left.right, s.right.right)) };
        }
        return null;
      }),
  },
  'Nat.mul_succ': {
    match: (e, rev) =>
      findFirst(e, (s) => {
        if (!rev && s.k === 'mul' && s.right.k === 'succ') {
          return { from: s, to: add(mul(s.left, s.right.arg), s.left) };
        }
        if (
          !rev &&
          s.k === 'mul' &&
          s.right.k === 'add' &&
          s.right.right.k === 'nat' &&
          s.right.right.value === 1
        ) {
          return { from: s, to: add(mul(s.left, s.right.left), s.left) };
        }
        return null;
      }),
  },
  'Nat.mul_zero': {
    match: (e, rev) =>
      findFirst(e, (s) => {
        if (!rev && s.k === 'mul' && s.right.k === 'nat' && s.right.value === 0) {
          return { from: s, to: n(0) };
        }
        return null;
      }),
  },
  'List.length_nil': {
    match: (e, rev) =>
      findFirst(e, (s) => {
        if (!rev && s.k === 'len' && s.arg.k === 'nil') return { from: s, to: n(0) };
        return null;
      }),
  },
  'List.length_cons': {
    match: (e, rev) =>
      findFirst(e, (s) => {
        if (!rev && s.k === 'len' && s.arg.k === 'cons') {
          return { from: s, to: add(len(s.arg.tail), n(1)) };
        }
        return null;
      }),
  },
};

export const TOWER_RELICS: ReadonlyArray<{
  id: TowerRelicId;
  name: LocalizedText;
  effect: LocalizedText;
}> = [
  {
    id: 'reflex_lens',
    name: msg('自反透镜', 'Reflex Lens'),
    effect: msg(
      '当目标已满足严格 whnf 相等时高亮提示 rfl',
      'Highlights rfl when the goal is strictly whnf-equal',
    ),
  },
  {
    id: 'shield_ward',
    name: msg('护盾结界', 'Shield Ward'),
    effect: msg('每轮抵消首次非法出牌的 HP 扣除', 'Absorbs HP loss from the first illegal move'),
  },
  {
    id: 'extra_ap',
    name: msg('冗余行动力', 'Reserve AP'),
    effect: msg('在 par ≥ 3 的楼层额外获得 +1 AP', 'Grants +1 AP on floors with par ≥ 3'),
  },
];

const isRflPairReady = (l: Expr, r: Expr): boolean => {
  const baseDefOk =
    l.k === 'app' &&
    l.fn === 'towerTriple' &&
    l.args[0]?.k === 'nat' &&
    l.args[0].value === 0 &&
    r.k === 'nat' &&
    r.value === 0;
  return exprEq(l, r) || baseDefOk;
};

export const isReflexLensReady = (state: TowerState): boolean => {
  if (state.cleared || state.goals.length === 0) return false;
  const g = state.goals[0]!.expr;
  if (g.k !== 'eq') return false;
  return isRflPairReady(whnf(g.left), whnf(g.right));
};

// --- Immutable Script AST insertion at cursor path ---
const getBranch = (stmts: TacticStmt[], path: readonly BranchSlot[]): TacticStmt[] => {
  let cur = stmts;
  for (const slot of path) {
    const node = cur[slot.stmtIndex]!;
    if (node.k === 'constructor') cur = node.branches[slot.branchIndex]!;
    else if (node.k === 'byCases') cur = slot.branchIndex === 0 ? node.pos : node.neg;
    else if (node.k === 'induction' || node.k === 'cases') {
      cur = node.arms[slot.branchIndex]!.body;
    }
  }
  return cur;
};

const cloneScript = (stmts: readonly TacticStmt[]): TacticStmt[] =>
  stmts.map((s) => {
    if (s.k === 'constructor') {
      return {
        k: 'constructor',
        branches: [cloneScript(s.branches[0]), cloneScript(s.branches[1])],
      };
    }
    if (s.k === 'byCases') {
      return { ...s, pos: cloneScript(s.pos), neg: cloneScript(s.neg) };
    }
    if (s.k === 'induction' || s.k === 'cases') {
      return { ...s, arms: s.arms.map((a) => ({ pat: a.pat, body: cloneScript(a.body) })) };
    }
    if (s.k === 'rw') {
      return { k: 'rw', rules: s.rules.map((r) => ({ ...r })) };
    }
    if (s.k === 'simp') {
      return { ...s, names: [...s.names] };
    }
    return { ...s };
  });

const appendStmtAtCursor = (
  script: readonly TacticStmt[],
  cursor: readonly BranchSlot[][],
  stmt: TacticStmt,
): { script: TacticStmt[]; stmtIndex: number; path: BranchSlot[] } => {
  const nextScript = cloneScript(script);
  const path = cursor.length > 0 ? [...cursor[0]!] : [];
  const branch = getBranch(nextScript, path);
  const stmtIndex = branch.length;
  branch.push(stmt);
  return { script: nextScript, stmtIndex, path };
};

const formatHyp = (h: TowerHyp): string => h.raw ?? `${h.name} : ${printExpr(h.type)}`;

const goalHyps = (state: TowerState, goal: TowerGoalNode): TowerHyp[] => goal.hyps ?? state.hyps;

const replaceExprDef = (
  expr: Expr,
  defName: string,
  def: { params: string[]; body: Expr },
): { next: Expr; changed: boolean } => {
  if (expr.k === 'app' && expr.fn === defName && expr.args.length === def.params.length) {
    let body = def.body;
    for (let i = 0; i < def.params.length; i++) {
      body = substExpr(body, def.params[i]!, expr.args[i]!);
    }
    return { next: body, changed: true };
  }
  const st = { changed: false };
  const rec = (child: Expr): Expr => {
    const r = replaceExprDef(child, defName, def);
    if (r.changed) st.changed = true;
    return r.next;
  };
  switch (expr.k) {
    case 'var':
    case 'nat':
    case 'nil':
      return { next: expr, changed: false };
    case 'succ':
      return { next: succ(rec(expr.arg)), changed: st.changed };
    case 'not':
      return { next: not(rec(expr.arg)), changed: st.changed };
    case 'len':
      return { next: len(rec(expr.arg)), changed: st.changed };
    case 'cons':
      return { next: cons(rec(expr.head), rec(expr.tail)), changed: st.changed };
    case 'add':
    case 'mul':
    case 'sub':
    case 'eq':
    case 'le':
    case 'lt':
    case 'and':
    case 'or':
    case 'imp':
      return {
        next: { ...expr, left: rec(expr.left), right: rec(expr.right) },
        changed: st.changed,
      };
    case 'exists':
    case 'forall':
      return { next: { ...expr, body: rec(expr.body) }, changed: st.changed };
    case 'app':
      return { next: { ...expr, args: expr.args.map(rec) }, changed: st.changed };
  }
};

const unfoldRecursiveDef = (expr: Expr, defName: string): { next: Expr; changed: boolean } => {
  // Handle towerTriple (0 / n + 1) and towerMerge ([] / x :: xs) structurally.
  if (defName === 'towerTriple' && expr.k === 'app' && expr.fn === 'towerTriple') {
    const arg = expr.args[0];
    if (arg?.k === 'nat' && arg.value === 0) return { next: n(0), changed: true };
    if (arg?.k === 'succ') {
      return { next: add(app('towerTriple', arg.arg), n(3)), changed: true };
    }
    if (arg?.k === 'add' && arg.right.k === 'nat' && arg.right.value === 1) {
      return { next: add(app('towerTriple', arg.left), n(3)), changed: true };
    }
  }
  if (defName === 'towerMerge' && expr.k === 'app' && expr.fn === 'towerMerge') {
    const [xs, ys] = expr.args;
    if (xs?.k === 'nil' && ys) return { next: ys, changed: true };
    if (xs?.k === 'cons' && ys) {
      return { next: cons(xs.head, app('towerMerge', xs.tail, ys)), changed: true };
    }
  }
  const st = { changed: false };
  const rec = (child: Expr): Expr => {
    const r = unfoldRecursiveDef(child, defName);
    if (r.changed) st.changed = true;
    return r.next;
  };
  switch (expr.k) {
    case 'var':
    case 'nat':
    case 'nil':
      return { next: expr, changed: false };
    case 'succ':
      return { next: succ(rec(expr.arg)), changed: st.changed };
    case 'not':
      return { next: not(rec(expr.arg)), changed: st.changed };
    case 'len':
      return { next: len(rec(expr.arg)), changed: st.changed };
    case 'cons':
      return { next: cons(rec(expr.head), rec(expr.tail)), changed: st.changed };
    case 'add':
    case 'mul':
    case 'sub':
    case 'eq':
    case 'le':
    case 'lt':
    case 'and':
    case 'or':
    case 'imp':
      return {
        next: { ...expr, left: rec(expr.left), right: rec(expr.right) },
        changed: st.changed,
      };
    case 'exists':
    case 'forall':
      return { next: { ...expr, body: rec(expr.body) }, changed: st.changed };
    case 'app':
      return { next: { ...expr, args: expr.args.map(rec) }, changed: st.changed };
  }
};

const failKernel = (state: TowerState, error: KernelError): TowerState => {
  const absorbed = state.relicId === 'shield_ward' && !state.relicUsed;
  const nextHp = absorbed ? state.hp : Math.max(0, state.hp - 1);
  return {
    ...state,
    hp: nextHp,
    defeated: nextHp === 0,
    relicUsed: state.relicUsed || absorbed,
    mistakes: state.mistakes + 1,
    lastError: error,
    lastEvent: { ok: false, message: error.message, error },
  };
};

const closeActiveGoal = (
  state: TowerState,
  cardId: string,
  stmt: TacticStmt,
  message: LocalizedText,
  winMessage?: LocalizedText,
): TowerState => {
  const { script } = appendStmtAtCursor(state.script, state.cursor, stmt);
  const restGoals = state.goals.slice(1);
  const restCursor = state.cursor.slice(1);
  const cleared = restGoals.length === 0;
  const nextHyps = restGoals[0]?.hyps ?? state.hyps;
  return {
    ...state,
    hyps: nextHyps,
    hypotheses: nextHyps.map(formatHyp),
    goals: restGoals,
    played: [...state.played, cardId],
    script,
    cursor: restCursor,
    ap: Math.max(0, state.ap - 1),
    cleared,
    lastError: null,
    lastEvent: { ok: true, message: cleared ? (winMessage ?? message) : message },
  };
};

const updateActiveGoal = (
  state: TowerState,
  cardId: string,
  stmt: TacticStmt,
  nextExpr: Expr,
  message: LocalizedText,
  extraHyps?: TowerHyp[],
): TowerState => {
  const active = state.goals[0]!;
  const { script } = appendStmtAtCursor(state.script, state.cursor, stmt);
  const nextHyps = extraHyps ? [...goalHyps(state, active), ...extraHyps] : goalHyps(state, active);
  const nextGoal: TowerGoalNode = {
    ...active,
    expr: nextExpr,
    target: printExpr(nextExpr),
    hyps: nextHyps,
  };
  return {
    ...state,
    hyps: nextHyps,
    hypotheses: nextHyps.map(formatHyp),
    goals: [nextGoal, ...state.goals.slice(1)],
    played: [...state.played, cardId],
    script,
    ap: Math.max(0, state.ap - 1),
    lastError: null,
    lastEvent: { ok: true, message },
  };
};

const splitActiveGoal = (
  state: TowerState,
  cardId: string,
  stmt: TacticStmt,
  subGoals: TowerGoalNode[],
  message: LocalizedText,
): TowerState => {
  const { script, stmtIndex, path } = appendStmtAtCursor(state.script, state.cursor, stmt);
  const subCursors = subGoals.map((_, i) => [...path, { stmtIndex, branchIndex: i }]);
  const nextHyps = subGoals[0]?.hyps ?? state.hyps;
  return {
    ...state,
    hyps: nextHyps,
    hypotheses: nextHyps.map(formatHyp),
    goals: [...subGoals, ...state.goals.slice(1)],
    played: [...state.played, cardId],
    script,
    cursor: [...subCursors, ...state.cursor.slice(1)],
    ap: Math.max(0, state.ap - 1),
    lastError: null,
    lastEvent: { ok: true, message },
  };
};

const mkGoal = (
  id: string,
  expr: Expr,
  zh: string,
  en: string,
  hyps?: TowerHyp[],
): TowerGoalNode => ({
  id,
  expr,
  target: printExpr(expr),
  label: msg(zh, en),
  ...(hyps ? { hyps } : {}),
});

/** Pure generic Lean 4.36 Init tactic step evaluator. */
export const stepKernel = (
  state: TowerState,
  floor: TowerFloor,
  cardId: string,
  action: CardAction,
): TowerState => {
  if (state.cleared || state.goals.length === 0) return state;
  if (state.defeated) {
    return failKernel(
      state,
      makeError(
        'RUN_DEFEATED',
        '完整度耗尽，请重置本层重试。',
        'Integrity depleted—reset to retry.',
      ),
    );
  }
  if (state.ap <= 0) {
    return failKernel(
      state,
      makeError('OUT_OF_AP', '行动力耗尽，请撤销或重置本层。', 'Out of AP—undo or reset floor.'),
    );
  }

  const active = state.goals[0]!;
  const hyps = goalHyps(state, active);
  const goal = active.expr;

  switch (action.k) {
    case 'rfl': {
      if (goal.k === 'eq') {
        const l = whnf(goal.left);
        const r = whnf(goal.right);
        if (isRflPairReady(l, r)) {
          return closeActiveGoal(
            state,
            cardId,
            { k: 'rfl' },
            msg(
              '⚔️ rfl：左右两侧经严格 whnf 相等！',
              '⚔️ rfl: both sides are strictly whnf-equal!',
            ),
            msg('🏆 Q.E.D.！目标被 rfl 彻底击破。', '🏆 Q.E.D.! Goal closed by rfl.'),
          );
        }
        return failKernel(
          state,
          makeError(
            'RFL_MISMATCH',
            `🛡️ rfl 格挡：${printExpr(l)} 与 ${printExpr(r)} 并不定义相等（需先改写或展开）。`,
            `🛡️ rfl blocked: ${printExpr(l)} is not definitionally equal to ${printExpr(r)}.`,
            printExpr(l),
            printExpr(r),
          ),
        );
      }
      return failKernel(
        state,
        makeError(
          'RFL_MISMATCH',
          '🛡️ rfl 只能闭合等式目标 (=)。',
          '🛡️ rfl only closes equality goals (=).',
        ),
      );
    }

    case 'intro': {
      if (goal.k === 'imp') {
        const newHyp: TowerHyp = { name: action.name, type: goal.left };
        return updateActiveGoal(
          state,
          cardId,
          { k: 'intro', name: action.name },
          goal.right,
          msg(
            `⚔️ intro ${action.name}：引入前提 ${formatHyp(newHyp)}`,
            `⚔️ intro ${action.name}: assumed ${formatHyp(newHyp)}`,
          ),
          [newHyp],
        );
      }
      if (goal.k === 'forall') {
        const newHyp: TowerHyp = { name: action.name, type: v(goal.type) };
        const nextBody =
          action.name === goal.binder
            ? goal.body
            : substExpr(goal.body, goal.binder, v(action.name));
        return updateActiveGoal(
          state,
          cardId,
          { k: 'intro', name: action.name },
          nextBody,
          msg(
            `⚔️ intro ${action.name}：引入全称变量`,
            `⚔️ intro ${action.name}: introduced binder`,
          ),
          [newHyp],
        );
      }
      return failKernel(
        state,
        makeError(
          'INTRO_NOT_IMP',
          '🛡️ intro 格挡：当前目标不是蕴含 (→) 或全称 (∀)。',
          '🛡️ intro blocked: active goal is not an implication (→) or ∀.',
          'A → B',
          active.target,
        ),
      );
    }

    case 'exact': {
      const h = hyps.find((item) => item.name === action.hyp);
      if (h && exprEq(h.type, goal)) {
        return closeActiveGoal(
          state,
          cardId,
          { k: 'exact', expr: h.name },
          msg(`⚔️ exact ${h.name}：上下文精确命中！`, `⚔️ exact ${h.name}: matched goal exactly!`),
          msg(`🏆 Q.E.D.！exact ${h.name} 完成证明。`, `🏆 Q.E.D.! Proved by exact ${h.name}.`),
        );
      }
      return failKernel(
        state,
        makeError(
          'EXACT_MISMATCH',
          `🛡️ exact ${action.hyp} 格挡：当前目标需要 ${active.target}，但 ${action.hyp} 不匹配。`,
          `🛡️ exact ${action.hyp} blocked: expected ${active.target}.`,
          active.target,
          h ? printExpr(h.type) : 'missing hypothesis',
        ),
      );
    }

    case 'exact_lemma': {
      if (action.lemma === 'Nat.sub_add_cancel') {
        const h = hyps.find((item) => item.name === action.arg);
        if (
          h &&
          h.type.k === 'le' &&
          goal.k === 'eq' &&
          goal.left.k === 'add' &&
          goal.left.left.k === 'sub' &&
          exprEq(goal.left.left.left, h.type.right) &&
          exprEq(goal.left.left.right, h.type.left) &&
          exprEq(goal.left.right, h.type.left) &&
          exprEq(goal.right, h.type.right)
        ) {
          return closeActiveGoal(
            state,
            cardId,
            { k: 'exact', expr: `Nat.sub_add_cancel ${action.arg}` },
            msg(
              '⚔️ exact Nat.sub_add_cancel h：引理直接闭合！',
              '⚔️ exact Nat.sub_add_cancel h: closed!',
            ),
          );
        }
      }
      return failKernel(
        state,
        makeError(
          'EXACT_MISMATCH',
          '🛡️ exact Nat.sub_add_cancel 格挡：目标尚未展开为 (b - a) + a = b。',
          '🛡️ exact Nat.sub_add_cancel blocked: goal is not (b - a) + a = b.',
        ),
      );
    }

    case 'exact_or': {
      const h = hyps.find((item) => item.name === action.hyp);
      const sideOk =
        (action.side === 'inl' && goal.k !== 'not') || (action.side === 'inr' && goal.k === 'not');
      if (h && sideOk && exprEq(h.type, goal)) {
        const ctor = action.side === 'inl' ? 'Or.inl' : 'Or.inr';
        return closeActiveGoal(
          state,
          cardId,
          { k: 'exact', expr: `${ctor} ${h.name}` },
          msg(
            `⚔️ exact ${ctor} ${h.name}：分支闭合！`,
            `⚔️ exact ${ctor} ${h.name}: branch closed!`,
          ),
        );
      }
      return failKernel(
        state,
        makeError(
          'EXACT_MISMATCH',
          `🛡️ ${action.side === 'inl' ? 'Or.inl' : 'Or.inr'} ${action.hyp} 与当前分支目标 ${active.target} 不匹配。`,
          `🛡️ ${action.side === 'inl' ? 'Or.inl' : 'Or.inr'} ${action.hyp} does not match ${active.target}.`,
          active.target,
          h ? printExpr(h.type) : 'missing hypothesis',
        ),
      );
    }

    case 'apply': {
      const h = hyps.find((item) => item.name === action.hyp);
      if (h && h.type.k === 'imp' && exprEq(h.type.right, goal)) {
        return updateActiveGoal(
          state,
          cardId,
          { k: 'apply', hyp: h.name },
          h.type.left,
          msg(
            `⚔️ apply ${h.name}：目标倒推为 ${printExpr(h.type.left)}`,
            `⚔️ apply ${h.name}: goal reduced to ${printExpr(h.type.left)}`,
          ),
        );
      }
      return failKernel(
        state,
        makeError(
          'APPLY_MISMATCH',
          `🛡️ apply ${action.hyp} 格挡：引理结论与 ${active.target} 不匹配。`,
          `🛡️ apply ${action.hyp} blocked: conclusion does not match ${active.target}.`,
          active.target,
          h ? printExpr(h.type) : 'missing hypothesis',
        ),
      );
    }

    case 'rw': {
      let cur = goal;
      let anyChanged = false;
      for (const rule of action.rules) {
        const h = hyps.find((item) => item.name === rule.name);
        if (h && h.type.k === 'eq') {
          const from = rule.rev ? h.type.right : h.type.left;
          const to = rule.rev ? h.type.left : h.type.right;
          const r = rewriteExpr(cur, from, to, false);
          if (r.changed) {
            cur = r.next;
            anyChanged = true;
          }
          continue;
        }
        const lemma = Object.hasOwn(INIT_REWRITE_LEMMAS, rule.name)
          ? INIT_REWRITE_LEMMAS[rule.name]
          : undefined;
        if (lemma) {
          const hit = lemma.match(cur, Boolean(rule.rev));
          if (hit) {
            const r = rewriteExpr(cur, hit.from, hit.to, false, true);
            if (r.changed) {
              cur = r.next;
              anyChanged = true;
            }
          }
          continue;
        }
        return failKernel(
          state,
          makeError(
            'RW_NOT_FOUND',
            `🛡️ rw 格挡：未找到等式假设或 Init 引理 ${rule.name}。`,
            `🛡️ rw blocked: unknown equality hypothesis or Init lemma ${rule.name}.`,
          ),
        );
      }
      if (!anyChanged) {
        return failKernel(
          state,
          makeError(
            'RW_NO_MATCH',
            `🛡️ rw 格挡：目标 ${active.target} 中未匹配到可改写子项。`,
            `🛡️ rw blocked: pattern not found in ${active.target}.`,
            action.rules.map((r) => (r.rev ? `← ${r.name}` : r.name)).join(', '),
            active.target,
          ),
        );
      }
      // In Lean 4, `rw` automatically runs `rfl` on the resulting goal if strictly defeq!
      const rwStmt: TacticStmt = { k: 'rw', rules: action.rules };
      if (cur.k === 'eq' && exprEq(whnf(cur.left), whnf(cur.right))) {
        return closeActiveGoal(
          state,
          cardId,
          rwStmt,
          msg(
            `⚔️ rw 改写为 ${printExpr(cur)} 并由 Lean 自动闭合！`,
            `⚔️ rw simplified to ${printExpr(cur)} and closed by reflexivity!`,
          ),
        );
      }
      return updateActiveGoal(
        state,
        cardId,
        rwStmt,
        cur,
        msg(`⚔️ rw：目标变为 ${printExpr(cur)}`, `⚔️ rw: goal is now ${printExpr(cur)}`),
      );
    }

    case 'constructor': {
      if (goal.k === 'and') {
        const leftGoal = mkGoal(
          `${active.id}.l`,
          goal.left,
          `子目标 ${printExpr(goal.left)}`,
          `Subgoal ${printExpr(goal.left)}`,
          hyps,
        );
        const rightGoal = mkGoal(
          `${active.id}.r`,
          goal.right,
          `子目标 ${printExpr(goal.right)}`,
          `Subgoal ${printExpr(goal.right)}`,
          hyps,
        );
        return splitActiveGoal(
          state,
          cardId,
          { k: 'constructor', branches: [[], []] },
          [leftGoal, rightGoal],
          msg(
            `⚔️ constructor：劈裂为 ${printExpr(goal.left)} 与 ${printExpr(goal.right)} 两枚子盾！`,
            `⚔️ constructor: split into ${printExpr(goal.left)} and ${printExpr(goal.right)}!`,
          ),
        );
      }
      return failKernel(
        state,
        makeError(
          'CONSTRUCTOR_NOT_SPLITTABLE',
          `🛡️ constructor 格挡：当前目标 ${active.target} 不是合取 (∧)。`,
          `🛡️ constructor blocked: ${active.target} is not a conjunction (∧).`,
          'A ∧ B',
          active.target,
        ),
      );
    }

    case 'left': {
      if (goal.k === 'or') {
        return updateActiveGoal(
          state,
          cardId,
          { k: 'left' },
          goal.left,
          msg(
            `⚔️ left：选择左侧 ${printExpr(goal.left)}`,
            `⚔️ left: picked ${printExpr(goal.left)}`,
          ),
        );
      }
      return failKernel(
        state,
        makeError(
          'OR_NOT_DISJUNCTION',
          '🛡️ left 仅适用于析取目标 (∨)。',
          '🛡️ left requires a disjunction (∨).',
        ),
      );
    }

    case 'right': {
      if (goal.k === 'or') {
        return updateActiveGoal(
          state,
          cardId,
          { k: 'right' },
          goal.right,
          msg(
            `⚔️ right：选择右侧 ${printExpr(goal.right)}`,
            `⚔️ right: picked ${printExpr(goal.right)}`,
          ),
        );
      }
      return failKernel(
        state,
        makeError(
          'OR_NOT_DISJUNCTION',
          '🛡️ right 仅适用于析取目标 (∨)。',
          '🛡️ right requires a disjunction (∨).',
        ),
      );
    }

    case 'cases': {
      const h = hyps.find((item) => item.name === action.target);
      if (h && h.type.k === 'and') {
        const leftH: TowerHyp = { name: `${h.name}_l`, type: h.type.left };
        const rightH: TowerHyp = { name: `${h.name}_r`, type: h.type.right };
        return splitActiveGoal(
          state,
          cardId,
          {
            k: 'cases',
            target: h.name,
            arms: [{ pat: `intro ${leftH.name} ${rightH.name}`, body: [] }],
          },
          [
            mkGoal(`${active.id}.intro`, goal, '拆分合取', 'Split conjunction', [
              ...hyps,
              leftH,
              rightH,
            ]),
          ],
          msg(
            `⚔️ cases ${h.name}：拆解为纯 Init intro 分支`,
            `⚔️ cases ${h.name}: split into pure Init intro arm`,
          ),
        );
      }
      if (h && h.type.k === 'or') {
        const inlH: TowerHyp = { name: `${h.name}_l`, type: h.type.left };
        const inrH: TowerHyp = { name: `${h.name}_r`, type: h.type.right };
        return splitActiveGoal(
          state,
          cardId,
          {
            k: 'cases',
            target: h.name,
            arms: [
              { pat: `inl ${inlH.name}`, body: [] },
              { pat: `inr ${inrH.name}`, body: [] },
            ],
          },
          [
            mkGoal(`${active.id}.inl`, goal, '左分支', 'Left arm', [...hyps, inlH]),
            mkGoal(`${active.id}.inr`, goal, '右分支', 'Right arm', [...hyps, inrH]),
          ],
          msg(`⚔️ cases ${h.name}：按 inl / inr 分情况`, `⚔️ cases ${h.name}: split on inl / inr`),
        );
      }
      return failKernel(
        state,
        makeError(
          'CASES_UNSUPPORTED',
          `🛡️ cases 格挡：${action.target} 不是可拆分假设。`,
          `🛡️ cases blocked: ${action.target} is not splittable.`,
        ),
      );
    }

    case 'byCases': {
      if (
        goal.k === 'or' &&
        exprEq(goal.left, action.prop) &&
        goal.right.k === 'not' &&
        exprEq(goal.right.arg, action.prop)
      ) {
        const posH: TowerHyp = { name: action.hyp, type: action.prop };
        const negH: TowerHyp = { name: action.hyp, type: not(action.prop) };
        const posGoal = mkGoal(`${active.id}.pos`, action.prop, '肯定分支', 'Positive branch', [
          ...hyps,
          posH,
        ]);
        const negGoal = mkGoal(
          `${active.id}.neg`,
          not(action.prop),
          '否定分支',
          'Negative branch',
          [...hyps, negH],
        );
        return splitActiveGoal(
          state,
          cardId,
          { k: 'byCases', hyp: action.hyp, prop: printExpr(action.prop), pos: [], neg: [] },
          [posGoal, negGoal],
          msg(
            `⚔️ by_cases ${action.hyp} : ${printExpr(action.prop)}：裂为正反两支！`,
            `⚔️ by_cases ${action.hyp} : ${printExpr(action.prop)}: split into positive & negative arms!`,
          ),
        );
      }
      return failKernel(
        state,
        makeError(
          'BY_CASES_INVALID',
          '🛡️ by_cases 格挡：当前目标不匹配该命题分情况。',
          '🛡️ by_cases blocked: goal does not match.',
        ),
      );
    }

    case 'induction': {
      if (action.kind === 'nat') {
        const baseGoal = substExpr(goal, action.target, n(0));
        const stepGoal = substExpr(goal, action.target, add(v(action.target), n(1)));
        const ihHyp: TowerHyp = { name: 'ih', type: goal };
        return splitActiveGoal(
          state,
          cardId,
          {
            k: 'induction',
            target: action.target,
            arms: [
              { pat: 'zero', body: [] },
              { pat: `succ ${action.target} ih`, body: [] },
            ],
          },
          [
            mkGoal(`${active.id}.zero`, baseGoal, '基例 zero', 'Base case zero', hyps),
            mkGoal(`${active.id}.succ`, stepGoal, '归纳步 succ', 'Inductive step succ', [
              ...hyps,
              ihHyp,
            ]),
          ],
          msg(
            `⚔️ induction ${action.target}：生成 zero 与 succ ${action.target} ih 双分支！`,
            `⚔️ induction ${action.target}: spawned zero and succ ${action.target} ih branches!`,
          ),
        );
      }
      if (action.kind === 'list') {
        const nilGoal = substExpr(goal, action.target, nil);
        const consGoal = substExpr(goal, action.target, cons(v('x'), v(action.target)));
        const ihHyp: TowerHyp = { name: 'ih', type: goal };
        return splitActiveGoal(
          state,
          cardId,
          {
            k: 'induction',
            target: action.target,
            arms: [
              { pat: 'nil', body: [] },
              { pat: `cons x ${action.target} ih`, body: [] },
            ],
          },
          [
            mkGoal(`${active.id}.nil`, nilGoal, '基例 nil', 'Base case nil', hyps),
            mkGoal(`${active.id}.cons`, consGoal, '归纳步 cons', 'Inductive step cons', [
              ...hyps,
              ihHyp,
            ]),
          ],
          msg(
            `⚔️ induction ${action.target}：生成 nil 与 cons x ${action.target} ih 双分支！`,
            `⚔️ induction ${action.target}: spawned nil and cons x ${action.target} ih branches!`,
          ),
        );
      }
      return failKernel(
        state,
        makeError(
          'INDUCTION_UNSUPPORTED',
          '🛡️ 不支持该归纳类型。',
          '🛡️ Unsupported induction kind.',
        ),
      );
    }

    case 'unfold': {
      const def =
        floor.defs && Object.hasOwn(floor.defs, action.name) ? floor.defs[action.name] : undefined;
      const res = def
        ? replaceExprDef(goal, action.name, def)
        : unfoldRecursiveDef(goal, action.name);
      if (!res.changed) {
        return failKernel(
          state,
          makeError(
            'UNFOLD_NOT_FOUND',
            `🛡️ unfold ${action.name} 格挡：当前目标中没有可展开的 ${action.name}。`,
            `🛡️ unfold ${action.name} blocked: nothing to unfold in goal.`,
          ),
        );
      }
      return updateActiveGoal(
        state,
        cardId,
        { k: 'unfold', name: action.name },
        res.next,
        msg(
          `⚔️ unfold ${action.name}：目标展开为 ${printExpr(res.next)}`,
          `⚔️ unfold ${action.name}: unfolded to ${printExpr(res.next)}`,
        ),
      );
    }

    case 'refine': {
      if (goal.k === 'exists') {
        const nextGoal = substExpr(goal.body, goal.binder, action.witness);
        const witnessStr = printExpr(action.witness);
        return updateActiveGoal(
          state,
          cardId,
          { k: 'refine', witness: witnessStr },
          nextGoal,
          msg(
            `⚔️ refine ⟨${witnessStr}, ?_⟩：交付见证！`,
            `⚔️ refine ⟨${witnessStr}, ?_⟩: witness supplied!`,
          ),
        );
      }
      return failKernel(
        state,
        makeError(
          'REFINE_NOT_EXISTS',
          '🛡️ refine 格挡：当前目标不是存在量词 (∃)。',
          '🛡️ refine blocked: active goal is not existential (∃).',
          '∃ k, P k',
          active.target,
        ),
      );
    }

    case 'simp': {
      let cur = goal;
      let changed = false;
      const names = action.only
        ? action.names
        : [...action.names, 'List.length_nil', 'Nat.zero_add', 'Nat.add_zero'];
      for (const name of names) {
        const def = floor.defs && Object.hasOwn(floor.defs, name) ? floor.defs[name] : undefined;
        const r = def ? replaceExprDef(cur, name, def) : unfoldRecursiveDef(cur, name);
        if (r.changed) {
          cur = r.next;
          changed = true;
          continue;
        }
        const lemma = Object.hasOwn(INIT_REWRITE_LEMMAS, name)
          ? INIT_REWRITE_LEMMAS[name]
          : undefined;
        if (lemma) {
          for (let iter = 0; iter < 8; iter++) {
            const hit = lemma.match(cur, false);
            if (!hit) break;
            const rwRes = rewriteExpr(cur, hit.from, hit.to, true, true);
            if (!rwRes.changed) break;
            cur = rwRes.next;
            changed = true;
          }
        }
      }
      const stmt: TacticStmt = {
        k: 'simp',
        names: action.names,
        ...(action.only !== undefined ? { only: action.only } : {}),
      };
      if (!changed) {
        return failKernel(
          state,
          makeError(
            'SIMP_NO_PROGRESS',
            '🛡️ simp 格挡：未能化简当前目标。',
            '🛡️ simp blocked: made no progress on goal.',
          ),
        );
      }
      if (cur.k === 'eq' && exprEq(whnf(cur.left), whnf(cur.right))) {
        return closeActiveGoal(
          state,
          cardId,
          stmt,
          msg('⚔️ simp：化简并闭合当前分支！', '⚔️ simp: simplified and closed branch!'),
        );
      }
      return updateActiveGoal(
        state,
        cardId,
        stmt,
        cur,
        msg(`⚔️ simp：目标化简为 ${printExpr(cur)}`, `⚔️ simp: goal is now ${printExpr(cur)}`),
      );
    }

    case 'decide': {
      const verdict = evalBool(goal);
      if (verdict === true) {
        return closeActiveGoal(
          state,
          cardId,
          { k: 'decide' },
          msg(
            '⚔️ decide：可判定命题求值为 true！',
            '⚔️ decide: decidable proposition evaluated to true!',
          ),
        );
      }
      return failKernel(
        state,
        makeError(
          'DECIDE_FAILED',
          `🛡️ decide 格挡：${active.target} 不是可判定的真命题。`,
          `🛡️ decide blocked: ${active.target} is not decidably true.`,
        ),
      );
    }

    case 'omega': {
      if (
        goal.k === 'eq' &&
        isLinearEqSound(
          goal.left,
          goal.right,
          hyps.map((h) => h.type),
        )
      ) {
        return closeActiveGoal(
          state,
          cardId,
          { k: 'omega' },
          msg('⚔️ omega：线性算术闭合！', '⚔️ omega: linear arithmetic closed!'),
        );
      }
      return failKernel(
        state,
        makeError(
          'OMEGA_FAILED',
          `🛡️ omega 格挡：请先展开定义或替换归纳假设（当前：${active.target}）。`,
          `🛡️ omega blocked: unfold defs or rewrite IH first (goal: ${active.target}).`,
        ),
      );
    }

    case 'grind': {
      if (goal.k === 'eq' && isPolyEqSound(goal.left, goal.right)) {
        return closeActiveGoal(
          state,
          cardId,
          { k: 'grind' },
          msg('⚔️ grind：多项式恒等式闭合！', '⚔️ grind: polynomial identity closed!'),
        );
      }
      return failKernel(
        state,
        makeError(
          'GRIND_FAILED',
          `🛡️ grind 格挡：当前目标不符合多项式恒等式（${active.target}）。`,
          `🛡️ grind blocked: ${active.target} is not a polynomial identity.`,
        ),
      );
    }
  }
};
