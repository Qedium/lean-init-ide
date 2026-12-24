/**
 * Proof Tower deterministic procedural floor generator (mulberry32 PRNG)
 * guarded by a hard-capped BFS solver (maxNodes = 256, maxDepth = par + 1).
 */
import { add, eq, n, printExpr, v } from './proof-tower-ast';
import { stepKernel } from './proof-tower-kernel';
import type { TowerCard, TowerFloor, TowerHyp, TowerState } from './proof-tower-types';

/** Fast, deterministic 32-bit PRNG (mulberry32). */
export const mulberry32 = (seed: number): (() => number) => {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export type BfsResult = {
  solvable: boolean;
  solution: string[];
  nodesVisited: number;
};

const hypSig = (h: TowerHyp): string =>
  `${h.name}:${printExpr(h.type)}:${h.raw ?? ''}:${
    h.defBody ? `(${h.defBody.params.join(',')})=>${printExpr(h.defBody.body)}` : ''
  }`;

/** Hard-capped BFS verifier ensuring every generated floor is provably solvable. */
export const solveTowerBfs = (
  floor: TowerFloor,
  initialState: TowerState,
  opts: { maxNodes?: number; maxDepth?: number } = {},
): BfsResult => {
  const maxNodes = opts.maxNodes ?? 256;
  const maxDepth = opts.maxDepth ?? floor.parSteps + 1;

  const queue: Array<{ state: TowerState; path: string[] }> = [{ state: initialState, path: [] }];
  const seen = new Set<string>();
  let visited = 0;

  while (queue.length > 0 && visited < maxNodes) {
    const { state, path } = queue.shift()!;
    visited += 1;

    if (state.cleared) {
      return { solvable: true, solution: path, nodesVisited: visited };
    }
    if (path.length >= maxDepth) continue;

    const sig = state.goals
      .map((g) => `${(g.hyps ?? state.hyps).map(hypSig).sort().join(',')}|-${g.target}`)
      .join(' || ');
    if (seen.has(sig)) continue;
    seen.add(sig);

    for (const card of floor.deck) {
      const next = stepKernel(
        { ...state, hp: 3, defeated: false, ap: 99 },
        floor,
        card.id,
        card.action,
      );
      if (next.lastEvent?.ok) {
        if (next.cleared) {
          return { solvable: true, solution: [...path, card.id], nodesVisited: visited + 1 };
        }
        queue.push({ state: next, path: [...path, card.id] });
      }
    }
  }

  return { solvable: false, solution: [], nodesVisited: visited };
};

const createSeedState = (floor: TowerFloor): TowerState => ({
  floorId: floor.id,
  hypotheses: [...floor.initialHypotheses],
  hyps: [...floor.initialHyps],
  goals: floor.initialGoals.map((g) => ({ ...g })),
  played: [],
  script: [],
  cursor: [],
  hp: 3,
  maxHp: 3,
  ap: floor.parSteps + 1,
  mistakes: 0,
  cleared: false,
  defeated: false,
  relicId: null,
  relicUsed: false,
  lastError: null,
  lastEvent: null,
});

/** Generate a deterministic pure-Init arithmetic equality floor verified by bounded BFS. */
export const generateTowerFloor = (
  seed: number,
  tier = 1,
): { floor: TowerFloor; proof: BfsResult } => {
  const rng = mulberry32(seed);
  const a = 1 + Math.floor(rng() * (4 + tier * 2));
  const b = 1 + Math.floor(rng() * (4 + tier * 2));
  const sum = a + b;
  const xExpr = v('x');
  const yExpr = v('y');
  const goalExpr = eq(add(xExpr, yExpr), n(sum));
  const goalText = printExpr(goalExpr);

  const hyps: TowerHyp[] = [
    { name: 'hx', type: eq(xExpr, n(a)) },
    { name: 'hy', type: eq(yExpr, n(b)) },
  ];

  const headerCode = `theorem tower_gen_${seed >>> 0} (x y : Nat) (hx : x = ${a}) (hy : y = ${b}) : ${goalText} := by`;
  const deck: TowerCard[] = [
    {
      id: 'rw_hx',
      code: 'rw [hx]',
      action: { k: 'rw', rules: [{ name: 'hx' }] },
      kind: 'rewrite',
      label: { zh: `代入 hx (${a})`, en: `Rewrite hx (${a})` },
      hint: { zh: '把 x 改写为常量。', en: 'Replace x with its constant.' },
    },
    {
      id: 'rw_hy',
      code: 'rw [hy]',
      action: { k: 'rw', rules: [{ name: 'hy' }] },
      kind: 'rewrite',
      label: { zh: `代入 hy (${b})`, en: `Rewrite hy (${b})` },
      hint: { zh: '把 y 改写为常量。', en: 'Replace y with its constant.' },
    },
    {
      id: 'rfl',
      code: 'rfl',
      action: { k: 'rfl' },
      kind: 'finish',
      label: { zh: '自反收尾', en: 'Close by rfl' },
      hint: { zh: '左右相等时直接收尾。', en: 'Close when both sides are equal.' },
    },
  ];

  const floor: TowerFloor = {
    id: `gen-${seed >>> 0}`,
    level: 100 + tier,
    monsterId: 'goblin',
    monsterName: { zh: `算术幽灵 #${seed >>> 0}`, en: `Arithmetic Imp #${seed >>> 0}` },
    title: { zh: `随机层 #${seed >>> 0}`, en: `Procedural Floor #${seed >>> 0}` },
    premise: {
      zh: `用 rw 代换 hx 与 hy，证明 ${goalText}。`,
      en: `Rewrite with hx and hy to prove ${goalText}.`,
    },
    headerCode,
    starterCode: `${headerCode}\n  sorry\n`,
    initialHypotheses: [`hx : x = ${a}`, `hy : y = ${b}`],
    initialHyps: hyps,
    initialGoals: [
      { id: 'main', expr: goalExpr, target: goalText, label: { zh: goalText, en: goalText } },
    ],
    hints: [
      { zh: '先代入其中一个等式假设。', en: 'Rewrite with one equality hypothesis first.' },
      { zh: '再代入另一个假设。', en: 'Then rewrite with the remaining hypothesis.' },
      { zh: '出牌顺序：rw [hx] → rw [hy]。', en: 'Play order: rw [hx] → rw [hy].' },
    ],
    deck,
    parSteps: 2,
    unlocks: { zh: '随机挑战星标', en: 'Procedural Floor Star' },
    unlocksCode: 'rw [hx, hy]',
  };

  const proof = solveTowerBfs(floor, createSeedState(floor), {
    maxNodes: 256,
    maxDepth: floor.parSteps + 1,
  });
  return { floor, proof };
};
