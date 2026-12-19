/**
 * Proof Tower shared types: pure-Init AST goals, composable tactic actions,
 * roguelite state (Integrity HP, AP, Relics, unlocked lemmas), and localized floor metadata.
 */
import { localizedAt } from '../i18n/content-store';
import type { LocalizedText } from '../i18n/core/types';
import type { Expr, TacticStmt } from './proof-tower-ast';

export type TowerFloorId =
  | 'f1'
  | 'f2'
  | 'f3'
  | 'f4'
  | 'f5'
  | 'f6'
  | 'f7'
  | 'f8'
  | 'f9'
  | 'f10'
  | 'f11'
  | 'f12'
  | `gen-${string}`;

export type TowerMonsterId =
  | 'slime'
  | 'goblin'
  | 'golem'
  | 'sentinel'
  | 'hydra'
  | 'king'
  | 'wraith'
  | 'treant'
  | 'serpent'
  | 'oracle'
  | 'archmage'
  | 'titan';

/** Parameterized generic Lean 4.36 Init tactic actions (zero floor-scoped macros). */
export type CardAction =
  | { k: 'rfl' }
  | { k: 'intro'; name: string }
  | { k: 'exact'; hyp: string }
  | { k: 'exact_lemma'; lemma: 'Nat.sub_add_cancel'; arg: string }
  | { k: 'exact_or'; side: 'inl' | 'inr'; hyp: string }
  | { k: 'apply'; hyp: string }
  | { k: 'rw'; rules: Array<{ name: string; rev?: boolean }> }
  | { k: 'constructor' }
  | { k: 'left' }
  | { k: 'right' }
  | { k: 'cases'; target: string }
  | { k: 'byCases'; hyp: string; prop: Expr }
  | { k: 'induction'; target: string; kind: 'nat' | 'list' }
  | { k: 'unfold'; name: string }
  | { k: 'refine'; witness: Expr }
  | { k: 'simp'; names: string[]; only?: boolean }
  | { k: 'decide' }
  | { k: 'omega' }
  | { k: 'grind' };

/** Card ID string scoped to a floor deck (e.g. 'rfl', 'rw:hx', 'unfold:safeWithdraw'). */
export type TowerTacticId = string;

export type TowerCard = {
  id: TowerTacticId;
  code: string;
  action: CardAction;
  label: LocalizedText;
  hint: LocalizedText;
  kind: 'finish' | 'rewrite' | 'split' | 'logic' | 'auto';
};

export type TowerHyp = {
  name: string;
  type: Expr;
  /** Optional raw display override (e.g. typeclass `[Decidable P]`). */
  raw?: string;
  /** Optional definition body for `unfold`. */
  defBody?: { params: string[]; body: Expr };
};

export type TowerGoalNode = {
  id: string;
  label: LocalizedText;
  /** Exact Lean 4.36 goal expression AST. */
  expr: Expr;
  /** Cached pretty-printed goal target string (`printExpr(expr)`). */
  target: string;
  /** Goal-local hypotheses (supports branch-local `ih`, `h : P`, `h : ¬ P`). */
  hyps?: TowerHyp[];
};

export type KernelErrorCode =
  | 'RFL_MISMATCH'
  | 'INTRO_NOT_IMP'
  | 'EXACT_MISMATCH'
  | 'APPLY_MISMATCH'
  | 'RW_NOT_FOUND'
  | 'RW_NO_MATCH'
  | 'CONSTRUCTOR_NOT_SPLITTABLE'
  | 'OR_NOT_DISJUNCTION'
  | 'CASES_UNSUPPORTED'
  | 'BY_CASES_INVALID'
  | 'INDUCTION_UNSUPPORTED'
  | 'UNFOLD_NOT_FOUND'
  | 'REFINE_NOT_EXISTS'
  | 'SIMP_NO_PROGRESS'
  | 'DECIDE_FAILED'
  | 'OMEGA_FAILED'
  | 'GRIND_FAILED'
  | 'OUT_OF_AP'
  | 'RUN_DEFEATED'
  | 'UNKNOWN_CARD';

export type KernelError = {
  code: KernelErrorCode;
  message: LocalizedText;
  expected?: string;
  actual?: string;
};

/** Path pointing to the active branch `TacticStmt[]` inside `TowerState.script`. */
export type BranchSlot = {
  /** Index into the parent array where the splitting stmt lives. */
  stmtIndex: number;
  /** Which branch array on that stmt (`0`, `1`, ...). */
  branchIndex: number;
};

export type TowerRelicId = 'reflex_lens' | 'shield_ward' | 'extra_ap';

export type TowerState = {
  floorId: TowerFloorId;
  hypotheses: string[];
  hyps: TowerHyp[];
  goals: TowerGoalNode[];
  played: TowerTacticId[];
  /** 1:1 composable tactic AST script built as moves succeed. */
  script: TacticStmt[];
  /** Stack of branch slots tracking where the next tactic inserts. */
  cursor: BranchSlot[][];
  /** Persistent run integrity (starts at 3; illegal move = -1 hp). */
  hp: number;
  maxHp: number;
  /** Floor action points (`parSteps + 1`, optionally +1 with `extra_ap` relic). */
  ap: number;
  mistakes: number;
  cleared: boolean;
  defeated: boolean;
  relicId: TowerRelicId | null;
  relicUsed: boolean;
  lastError: KernelError | null;
  lastEvent: { ok: boolean; message: LocalizedText; error?: KernelError } | null;
};

export type TowerFloor = {
  id: TowerFloorId;
  level: number;
  monsterId: TowerMonsterId;
  monsterName: LocalizedText;
  title: LocalizedText;
  premise: LocalizedText;
  preambleCode?: string;
  headerCode: string;
  starterCode: string;
  initialHypotheses: string[];
  initialHyps: TowerHyp[];
  initialGoals: TowerGoalNode[];
  /** Three-layer progressive hints. */
  hints: readonly LocalizedText[];
  deck: readonly TowerCard[];
  parSteps: number;
  unlocks: LocalizedText;
  unlocksCode: string;
  /** Optional definitions available for `unfold` / `simp` on this floor. */
  defs?: Record<string, { params: string[]; body: Expr }>;
};

/** Structural floor metadata (no inline bilingual strings; loaded via i18n content pack). */
export type TowerFloorMeta = {
  id: TowerFloorId;
  level: number;
  monsterId: TowerMonsterId;
  preambleCode?: string;
  headerCode: string;
  starterCode: string;
  initialHypotheses: string[];
  initialHyps: TowerHyp[];
  initialGoals: Array<{ id: string; expr: Expr; target: string }>;
  hintCount: number;
  deck: Array<Pick<TowerCard, 'id' | 'code' | 'action' | 'kind'>>;
  parSteps: number;
  unlocksCode: string;
  defs?: Record<string, { params: string[]; body: Expr }>;
};

export const localizeTowerFloor = (meta: TowerFloorMeta): TowerFloor => {
  const { hintCount, initialGoals, deck, ...rest } = meta;
  const key = meta.id;
  const text = (path: string): LocalizedText => localizedAt('towerFloors', key, path);
  return {
    ...rest,
    get monsterName() {
      return text('monsterName');
    },
    get title() {
      return text('title');
    },
    get premise() {
      return text('premise');
    },
    get initialGoals(): TowerGoalNode[] {
      return initialGoals.map((goal, index) => ({
        ...goal,
        get label() {
          return text(`initialGoals.${index}`);
        },
      }));
    },
    get hints(): LocalizedText[] {
      return Array.from({ length: hintCount }, (_, index) => text(`hints.${index}`));
    },
    get deck(): TowerCard[] {
      return deck.map((card, index) => ({
        ...card,
        get label() {
          return text(`deck.${index}.label`);
        },
        get hint() {
          return text(`deck.${index}.hint`);
        },
      }));
    },
    get unlocks() {
      return text('unlocks');
    },
  } as TowerFloor;
};
