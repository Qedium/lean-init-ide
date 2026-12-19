/**
 * Proof Tower core facade: pure-Init AST + composable tactic-effect kernel.
 * Zero DOM access (SSG safe), zero floor.id switches, zero regex rule tables.
 */
import { isZhLocale } from '../i18n/locale-meta';
import type { Locale } from '../i18n/core';
import { emitScript } from './proof-tower-ast';
import { isReflexLensReady, stepKernel, TOWER_RELICS } from './proof-tower-kernel';
import { generateTowerFloor, mulberry32, solveTowerBfs } from './proof-tower-gen';
import {
  TOWER_FLOORS,
  towerFloorById,
  type CardAction,
  type KernelError,
  type KernelErrorCode,
  type TowerCard,
  type TowerFloor,
  type TowerFloorId,
  type TowerGoalNode,
  type TowerHyp,
  type TowerMonsterId,
  type TowerRelicId,
  type TowerState,
  type TowerTacticId,
} from './proof-tower-floors';
import {
  TOWER_PROGRESS_KEY,
  TowerProgressStore,
  type TowerProgressData,
} from './proof-tower-store';

export {
  TOWER_FLOORS,
  TOWER_PROGRESS_KEY,
  TOWER_RELICS,
  TowerProgressStore,
  generateTowerFloor,
  isReflexLensReady,
  mulberry32,
  solveTowerBfs,
  towerFloorById,
  type CardAction,
  type KernelError,
  type KernelErrorCode,
  type TowerCard,
  type TowerFloor,
  type TowerFloorId,
  type TowerGoalNode,
  type TowerHyp,
  type TowerMonsterId,
  type TowerProgressData,
  type TowerRelicId,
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

export const createInitialTowerState = (
  floorId: TowerFloorId,
  opts?: {
    hp?: number;
    relicId?: TowerRelicId | null;
    relicUsed?: boolean;
    floorOverride?: TowerFloor;
  },
): TowerState => {
  const floor = opts?.floorOverride ?? towerFloorById(floorId);
  const hp = opts?.hp ?? 3;
  const relicId = opts?.relicId ?? null;
  const bonusAp = relicId === 'extra_ap' && floor.parSteps >= 3 ? 1 : 0;
  return {
    floorId: floor.id,
    hypotheses: [...floor.initialHypotheses],
    hyps: floor.initialHyps.map((h) => ({ ...h })),
    goals: floor.initialGoals.map((goal) => ({
      ...goal,
      hyps: floor.initialHyps.map((h) => ({ ...h })),
    })),
    played: [],
    script: [],
    cursor: [],
    hp,
    maxHp: 3,
    ap: floor.parSteps + 1 + bonusAp,
    mistakes: 0,
    cleared: false,
    defeated: hp <= 0,
    relicId,
    relicUsed: opts?.relicUsed ?? false,
    lastError: null,
    lastEvent: null,
  };
};

export const applyTowerCard = (
  state: TowerState,
  cardId: TowerTacticId,
  floorOverride?: TowerFloor,
): TowerState => {
  if (state.cleared || state.goals.length === 0) return state;
  const floor = floorOverride ?? towerFloorById(state.floorId);
  const card = floor.deck.find((c) => c.id === cardId);
  if (!card) {
    const error: KernelError = {
      code: 'UNKNOWN_CARD',
      message: {
        zh: '🛡️ 这张牌当前不适用。',
        en: '🛡️ This tactic does not apply right now.',
      },
    };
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
  }
  return stepKernel(state, floor, card.id, card.action);
};

export const undoTowerStep = (state: TowerState, floorOverride?: TowerFloor): TowerState => {
  const floor = floorOverride ?? towerFloorById(state.floorId);
  const preserved = {
    hp: state.hp,
    relicId: state.relicId,
    relicUsed: state.relicUsed,
    floorOverride: floor,
  };
  if (state.played.length === 0) return createInitialTowerState(state.floorId, preserved);
  let next = createInitialTowerState(state.floorId, preserved);
  for (const id of state.played.slice(0, -1)) {
    next = applyTowerCard(next, id, floor);
  }
  return {
    ...next,
    hp: state.hp,
    defeated: state.defeated,
    mistakes: state.mistakes,
    relicUsed: state.relicUsed,
  };
};

/** Pure 1:1 Lean 4.36 Script AST serializer with zero floor.id branches. */
export const emitTowerLeanCode = (
  floor: TowerFloor,
  state: Pick<TowerState, 'script' | 'cleared'>,
  locale: Locale,
): string => {
  const preamble = floor.preambleCode ? `${floor.preambleCode}\n` : '';
  const comment = isZhLocale(locale)
    ? `-- 证明爬塔 ${floor.level}F：${floor.monsterName.zh}`
    : `-- Proof Tower ${floor.level}F: ${floor.monsterName.en}`;
  const body = emitScript(state.script, state.cleared);
  return `${preamble}${comment}\n${floor.headerCode}\n${body}\n`;
};

export const buildTowerLeanCode = (
  floor: TowerFloor,
  played: readonly TowerTacticId[],
  locale: Locale,
  cleared = false,
): string => {
  let state = createInitialTowerState(floor.id, { hp: 99, floorOverride: floor });
  state = { ...state, ap: Math.max(99, played.length + 1) };
  for (const id of played) {
    const next = applyTowerCard(state, id, floor);
    if (next.lastEvent?.ok) state = next;
  }
  return emitTowerLeanCode(
    floor,
    { script: state.script, cleared: cleared || state.cleared },
    locale,
  );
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
