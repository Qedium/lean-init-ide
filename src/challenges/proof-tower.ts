/**
 * 「证明爬塔天梯 · Proof Tower」核心引擎（参考 NNG4 渐进解锁与刷怪爬塔反馈）。
 *
 * - 纯逻辑与类型定义，不访问 DOM（SSG 安全）；
 * - 每一张技能卡 1:1 对应真实可编译的 Lean 4.36 Init 战术；
 * - 0 MB 离线交互推进，同时支持用户显式触发真实 Lean 4.36 内核零错误验证。
 */
import type { LocalizedText } from './challenges';
import { isZhLocale } from '../i18n/locale-meta';
import { towerStepRule } from './proof-tower-rules';
import type { Locale } from '../i18n/core';
import {
  TOWER_FLOORS,
  towerFloorById,
  type TowerCard,
  type TowerFloor,
  type TowerFloorId,
  type TowerGoalNode,
  type TowerMonsterId,
  type TowerState,
  type TowerTacticId,
} from './proof-tower-floors';
import type { TowerStepRule } from './proof-tower-types';
import {
  TOWER_PROGRESS_KEY,
  TowerProgressStore,
  type TowerProgressData,
} from './proof-tower-store';

export {
  TOWER_FLOORS,
  towerFloorById,
  TOWER_PROGRESS_KEY,
  TowerProgressStore,
  type TowerCard,
  type TowerFloor,
  type TowerFloorId,
  type TowerGoalNode,
  type TowerMonsterId,
  type TowerProgressData,
  type TowerState,
  type TowerTacticId,
};

export type ArcadeRank = 'S' | 'A' | 'B';

export const computeChallengeRank = (codeChars: number, solutionChars: number): ArcadeRank => {
  const chars = Math.max(0, Math.floor(codeChars));
  const ref = Math.max(1, Math.floor(solutionChars));
  if (chars <= Math.max(40, Math.ceil(ref * 1.15))) return 'S';
  if (chars <= Math.ceil(ref * 1.65)) return 'A';
  return 'B';
};

export const formatElapsedMs = (ms: number): string => {
  const totalSeconds = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

const t = (zh: string, en: string): LocalizedText => ({ zh, en });

export const createInitialTowerState = (floorId: TowerFloorId): TowerState => {
  const floor = towerFloorById(floorId);
  return {
    floorId: floor.id,
    hypotheses: [...floor.initialHypotheses],
    goals: floor.initialGoals.map((goal) => ({ ...goal })),
    played: [],
    mistakes: 0,
    cleared: false,
    lastEvent: null,
  };
};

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

const GENERAL_MISMATCH = t('🛡️ 这张牌当前不适用。', '🛡️ This tactic does not apply right now.');

const mismatchMessage = (rule: TowerStepRule, target: string): LocalizedText =>
  rule.mismatchByTarget?.[target] ??
  rule.mismatchMessage ??
  t(
    '🛡️ 这张牌还接不上当前目标，按提示顺序再试！',
    '🛡️ This card does not fit the active goal yet—check the hint order!',
  );

const matchesTarget = (target: string, rule: TowerStepRule): boolean => {
  if (rule.target === undefined) return true;
  if (typeof rule.target === 'string') return target === rule.target;
  rule.target.lastIndex = 0;
  return rule.target.test(target);
};

const applyRule = (
  state: TowerState,
  cardId: TowerTacticId,
  active: TowerGoalNode,
  rule: TowerStepRule,
): TowerState => {
  const target = active.target;
  if (rule.fail) return failStep(state, rule.message);
  if (rule.forbidPlayed?.some((id) => state.played.includes(id))) {
    return failStep(state, mismatchMessage(rule, target));
  }
  if (rule.requirePlayed?.some((id) => !state.played.includes(id))) {
    return failStep(state, mismatchMessage(rule, target));
  }
  if (rule.requireHypotheses?.some((item) => !state.hypotheses.includes(item))) {
    return failStep(state, mismatchMessage(rule, target));
  }
  if (!matchesTarget(target, rule)) {
    return failStep(state, mismatchMessage(rule, target));
  }

  if (rule.rewrite) {
    const { pattern, replacement } = rule.rewrite;
    pattern.lastIndex = 0;
    if (!pattern.test(target)) {
      return failStep(state, mismatchMessage(rule, target));
    }
    pattern.lastIndex = 0;
    const nextTarget = target.replace(pattern, replacement);
    if (rule.winWhenTarget !== undefined && nextTarget === rule.winWhenTarget) {
      return winStep(state, cardId, rule.winMessage ?? rule.message);
    }
    return advanceStep(
      state,
      cardId,
      [{ ...active, target: nextTarget }],
      rule.message,
      rule.addHypotheses ? [...state.hypotheses, ...rule.addHypotheses] : state.hypotheses,
    );
  }

  const hypotheses = rule.addHypotheses
    ? [...state.hypotheses, ...rule.addHypotheses]
    : state.hypotheses;
  if (rule.win) return winStep(state, cardId, rule.winMessage ?? rule.message, hypotheses);
  if (rule.close) {
    const rest = state.goals.slice(1);
    return rest.length === 0
      ? winStep(state, cardId, rule.winMessage ?? rule.message, hypotheses)
      : advanceStep(state, cardId, rest, rule.message, hypotheses);
  }
  if (rule.goals) return advanceStep(state, cardId, [...rule.goals], rule.message, hypotheses);
  if (rule.nextTarget !== undefined) {
    return advanceStep(
      state,
      cardId,
      [{ ...active, target: rule.nextTarget }],
      rule.message,
      hypotheses,
    );
  }
  return failStep(state, GENERAL_MISMATCH);
};

export const applyTowerCard = (state: TowerState, cardId: TowerTacticId): TowerState => {
  if (state.cleared || state.goals.length === 0) return state;
  const active = state.goals[0]!;
  const rule = towerStepRule(state.floorId, cardId);
  if (!rule) return failStep(state, GENERAL_MISMATCH);
  return applyRule(state, cardId, active, rule);
};

export const undoTowerStep = (state: TowerState): TowerState => {
  if (state.played.length === 0) return createInitialTowerState(state.floorId);
  let next = createInitialTowerState(state.floorId);
  for (const id of state.played.slice(0, -1)) {
    next = applyTowerCard(next, id);
  }
  return { ...next, mistakes: state.mistakes };
};

export const buildTowerLeanCode = (
  floor: TowerFloor,
  played: readonly TowerTacticId[],
  locale: Locale,
  cleared = false,
): string => {
  const preamble = floor.preambleCode ? `${floor.preambleCode}\n` : '';
  const comment = isZhLocale(locale)
    ? `-- 证明爬塔 ${floor.level}F：${floor.monsterName.zh}`
    : `-- Proof Tower ${floor.level}F: ${floor.monsterName.en}`;

  if (played.length === 0) {
    return `${preamble}${comment}\n${floor.headerCode}\n  sorry\n`;
  }

  const cardById = new Map(floor.deck.map((c) => [c.id, c.code]));
  const lines: string[] = [];

  if (floor.id === 'f5' && played[0] === 'constructor') {
    lines.push('  constructor');
    const subMoves = played.slice(1);
    for (const id of subMoves) {
      const code = cardById.get(id);
      if (code) lines.push(`  · ${code}`);
    }
    if (subMoves.length < 2) {
      lines.push('  · sorry');
      if (subMoves.length === 0) lines.push('  · sorry');
    }
  } else if (floor.id === 'f8' && played.includes('induction_nat')) {
    lines.push('  induction n with');
    const zeroCode = cardById.get('nat_zero');
    const succCode = cardById.get('nat_succ');
    lines.push(played.includes('nat_zero') && zeroCode ? `  ${zeroCode}` : '  | zero => sorry');
    lines.push(
      played.includes('nat_succ') && succCode ? `  ${succCode}` : '  | succ n ih => sorry',
    );
  } else if (floor.id === 'f9' && played.includes('induction_list')) {
    lines.push('  induction xs with');
    const nilCode = cardById.get('list_nil');
    const consCode = cardById.get('list_cons');
    lines.push(played.includes('list_nil') && nilCode ? `  ${nilCode}` : '  | nil => sorry');
    lines.push(
      played.includes('list_cons') && consCode ? `  ${consCode}` : '  | cons x xs ih => sorry',
    );
  } else if (floor.id === 'f10' && played.includes('by_cases_prop')) {
    lines.push('  by_cases h : P');
    const leftCode = cardById.get('or_left');
    const rightCode = cardById.get('or_right');
    lines.push(played.includes('or_left') && leftCode ? `  ${leftCode}` : '  · sorry');
    lines.push(played.includes('or_right') && rightCode ? `  ${rightCode}` : '  · sorry');
  } else {
    for (const id of played) {
      const code = cardById.get(id);
      if (code) lines.push(`  ${code}`);
    }
    if (!cleared) lines.push('  sorry');
  }

  return `${preamble}${comment}\n${floor.headerCode}\n${lines.join('\n')}\n`;
};

export const towerLadderRank = (
  clearedCount: number,
  locale: Locale,
): { tier: string; nextAt: number | null } => {
  if (isZhLocale(locale)) {
    if (clearedCount >= 12) return { tier: '👑 形式化大师', nextAt: null };
    if (clearedCount >= 8) return { tier: '🥇 黄金领主', nextAt: 12 };
    if (clearedCount >= 4) return { tier: '🥈 白银骑士', nextAt: 8 };
    if (clearedCount >= 1) return { tier: '🥉 青铜术士', nextAt: 4 };
    return { tier: '🌱 见习学徒', nextAt: 1 };
  }
  if (clearedCount >= 12) return { tier: '👑 Formal Master', nextAt: null };
  if (clearedCount >= 8) return { tier: '🥇 Gold Lord', nextAt: 12 };
  if (clearedCount >= 4) return { tier: '🥈 Silver Knight', nextAt: 8 };
  if (clearedCount >= 1) return { tier: '🥉 Bronze Tactician', nextAt: 4 };
  return { tier: '🌱 Apprentice', nextAt: 1 };
};
