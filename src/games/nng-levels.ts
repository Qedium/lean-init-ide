/**
 * 自然数游戏（NNG4 1:1 移植版）关卡总装：
 * - 基础前导复刻上游 `Game/MyNat/*`：`MyNat`、加法/乘法/乘方、`pred`、`is_zero`、`succ_inj`、`zero_ne_succ`、`≤`；
 * - 关卡内容按上游九大世界顺序拼接，故事、提示、定理陈述、解锁顺序与参考证明均来自 leanprover-community/NNG4；
 * - 运行时仍固定为纯 Lean 4.36.0 `Init`，后续关卡的隐藏前导只注入此前已完成的具名定理。
 *
 * 改编致谢：The Natural Number Game（Kevin Buzzard 等 / Imperial College London，Apache-2.0）。
 */
import type { Locale } from '../i18n/core';
import { loadGamesContent } from '../i18n/games-content';
import { withDescriptors } from './content-localize';
import { NNG_ADDITION_LEVELS } from './nng-levels-addition';
import { NNG_ADVADDITION_LEVELS } from './nng-levels-advanced-addition';
import { NNG_ADVMULTIPLICATION_LEVELS } from './nng-levels-advanced-multiplication';
import { NNG_ALGORITHM_LEVELS } from './nng-levels-algorithm';
import { NNG_IMPLICATION_LEVELS } from './nng-levels-implication';
import { NNG_LE_LEVELS } from './nng-levels-le';
import { NNG_MULTIPLICATION_LEVELS } from './nng-levels-multiplication';
import { NNG_POWER_LEVELS } from './nng-levels-power';
import { NNG_TUTORIAL_LEVELS } from './nng-levels-tutorial';
import type { NngLevel, NngWorldId } from './nng-level-types';
import { NNG_WORLDS } from './nng-worlds';

export type { NngLevel, NngQuickChip, NngTacticId, NngWorld, NngWorldId } from './nng-level-types';
export { NNG_WORLDS } from './nng-worlds';

if (typeof window === 'undefined') {
  await Promise.all([loadGamesContent('zh'), loadGamesContent('en')]);
}

export const NNG_BASE_PRELUDE = `inductive MyNat where
  | zero : MyNat
  | succ : MyNat → MyNat
  deriving Repr, DecidableEq

notation (name := MyNatNotation) (priority := 1000000) "ℕ" => MyNat

namespace MyNat

instance : Inhabited MyNat := ⟨zero⟩

def ofNat : Nat → MyNat
  | 0 => zero
  | n + 1 => succ (ofNat n)

instance (n : Nat) : OfNat MyNat n where
  ofNat := ofNat n

def toNat : MyNat → Nat
  | zero => 0
  | succ n => Nat.succ (toNat n)

instance : ToString MyNat where
  toString p := toString (toNat p)

theorem zero_eq_0 : MyNat.zero = 0 := rfl
theorem zero_eq : (0 : MyNat) = zero := rfl

def add : MyNat → MyNat → MyNat
  | a, zero => a
  | a, succ b => succ (add a b)

instance : Add MyNat where
  add := add

def mul : MyNat → MyNat → MyNat
  | _, zero => zero
  | a, succ b => mul a b + a

instance : Mul MyNat where
  mul := mul

def pow : MyNat → MyNat → MyNat
  | _, zero => succ zero
  | a, succ b => pow a b * a

@[default_instance]
instance : HPow MyNat MyNat MyNat where
  hPow := pow

theorem one_eq_succ_zero : (1 : MyNat) = succ 0 := rfl
theorem two_eq_succ_one : (2 : MyNat) = succ 1 := rfl
theorem three_eq_succ_two : (3 : MyNat) = succ 2 := rfl
theorem four_eq_succ_three : (4 : MyNat) = succ 3 := rfl

@[simp] theorem add_zero (a : MyNat) : a + 0 = a := rfl
@[simp] theorem add_succ (a d : MyNat) : a + succ d = succ (a + d) := rfl
@[simp] theorem mul_zero (a : MyNat) : a * 0 = 0 := rfl
@[simp] theorem mul_succ (a b : MyNat) : a * succ b = a * b + a := rfl
@[simp] theorem pow_zero (a : MyNat) : a ^ 0 = 1 := rfl
@[simp] theorem pow_succ (a b : MyNat) : a ^ succ b = a ^ b * a := rfl

@[induction_eliminator]
theorem rec' {motive : MyNat → Prop}
    (zero : motive 0)
    (succ : (d : MyNat) → (hd : motive d) → motive (succ d)) : ∀ n, motive n
  | MyNat.zero => zero
  | MyNat.succ d => succ d (rec' zero succ d)

def pred : MyNat → MyNat
  | 0 => 37
  | succ n => n

theorem pred_succ (n : MyNat) : pred (succ n) = n := rfl

def is_zero : MyNat → Prop
  | 0 => True
  | succ _ => False

theorem is_zero_zero : is_zero 0 = True := rfl
theorem is_zero_succ (n : MyNat) : is_zero (succ n) = False := rfl

theorem succ_inj {a b : MyNat} (h : succ a = succ b) : a = b := by
  rw [← pred_succ a, h, pred_succ]

theorem zero_ne_succ {a : MyNat} : (0 : MyNat) ≠ succ a := by
  intro h
  rw [← is_zero_succ a, ← h, is_zero_zero]
  trivial

def le (a b : MyNat) : Prop := ∃ c, b = a + c

instance : LE MyNat := ⟨le⟩

def lt (a b : MyNat) : Prop := a ≤ b ∧ ¬ b ≤ a

instance : LT MyNat := ⟨lt⟩

end MyNat

open MyNat

macro (priority := high) "rw" "[" rs:Lean.Parser.Tactic.rwRule,* "]" : tactic =>
  \`(tactic| rewrite [$rs,*])

macro (priority := high) "rw" "[" rs:Lean.Parser.Tactic.rwRule,* "]" "at" h:Lean.Parser.Tactic.locationHyp : tactic =>
  \`(tactic| rewrite [$rs,*] at $h)

macro (priority := high) "rw" "[" rs:Lean.Parser.Tactic.rwRule,* "]" "at" "*" : tactic =>
  \`(tactic| rewrite [$rs,*] at *)

macro "symm" : tactic =>
  \`(tactic| first | apply Eq.symm | apply Ne.symm | apply Iff.symm)

macro "symm" "at" h:ident : tactic =>
  \`(tactic| first | (have $h := Eq.symm $h) | (have $h := Ne.symm $h) | (have $h := Iff.symm $h))

macro "use" x:term : tactic => \`(tactic| refine ⟨$x, ?_⟩)

macro "nth_rewrite" n:num "[" rs:Lean.Parser.Tactic.rwRule,* "]" : tactic =>
  \`(tactic| rw (occs := .pos [$n]) [$rs,*])

macro "nth_rewrite" n:num "[" rs:Lean.Parser.Tactic.rwRule,* "]" "at" h:Lean.Parser.Tactic.locationHyp : tactic =>
  \`(tactic| rw (occs := .pos [$n]) [$rs,*] at $h)

set_option hygiene false in
macro "simp_add" : tactic =>
  \`(tactic| simp only [add_assoc, add_left_comm, add_comm])

macro "induction" x:Lean.Parser.Tactic.elimTarget "with" d:Lean.binderIdent hd:Lean.binderIdent : tactic =>
  \`(tactic| (induction $x; rotate_left; rename_i $d $hd; rotate_right))

macro "induction" x:Lean.Parser.Tactic.elimTarget "with" d:Lean.binderIdent hd:Lean.binderIdent "generalizing" g:ident : tactic =>
  \`(tactic| (induction $x generalizing $g; rotate_left; rename_i $d $hd; rotate_right))

syntax (name := nngCases1) (priority := high) "cases " Lean.Parser.Tactic.elimTarget " with " Lean.binderIdent : tactic
syntax (name := nngCases2) "cases " ident " with " colGt Lean.binderIdent colGt Lean.binderIdent : tactic

macro_rules (kind := nngCases1)
| \`(tactic| cases $x:elimTarget with $d) =>
  \`(tactic| (cases $x; try rw [zero_eq_0] at *; rotate_left; rename_i $d; rotate_right))

macro_rules (kind := nngCases2)
| \`(tactic| cases $x:ident with $a $b) =>
  \`(tactic| first
    | (have _check : _ ∨ _ := $x; cases _check; rotate_left; rename_i $b; rotate_right; rename_i $a)
    | (have _check : Exists _ := $x; cases _check; rename_i $a $b)
    | (have _check : _ ∧ _ := $x; cases _check; rename_i $a $b))

macro "apply" t:term "at" h:ident : tactic =>
  \`(tactic| first
    | (have $h := $t $h)
    | (have $h := $t _ $h)
    | (have $h := $t _ _ $h)
    | (have $h := $t _ _ _ $h))

macro "by_contra" h:term : tactic =>
  \`(tactic| (refine Classical.byContradiction (fun $h => ?_)))

macro "tauto" : tactic =>
  \`(tactic| first | contradiction | assumption | exact True.intro | (intro _; contradiction))

macro "contrapose" h:ident : tactic =>
  \`(tactic| (revert $h; apply Classical.byContradiction; intro _hcontra; have $h : _ := fun _ha => _hcontra (_ha); revert $h))`;

/** 仅在费马大定理彩蛋关（power-10）注入的 `xyzzy` 魔法策略，避免污染其它关卡前导。 */
const XYZZY_EASTER_EGG_LEVEL_SLUG = 'power-10';
const XYZZY_EASTER_EGG_PRELUDE = `axiom xyzzyAxiom (P : Prop) : P

macro "xyzzy" : tactic => \`(tactic| exact xyzzyAxiom _)`;

const DECLARATION_NAME = /\b(?:theorem|axiom|lemma)\s+([A-Za-z_][A-Za-z0-9_']*)/;
const DECLARATION_NAMES_GLOBAL = /\b(?:theorem|axiom|lemma)\s+([A-Za-z_][A-Za-z0-9_']*)/g;

const declarationName = (code: string): string | undefined => DECLARATION_NAME.exec(code)?.[1];

const RAW_NNG_LEVELS: readonly NngLevel[] = [
  ...NNG_TUTORIAL_LEVELS,
  ...NNG_ADDITION_LEVELS,
  ...NNG_MULTIPLICATION_LEVELS,
  ...NNG_POWER_LEVELS,
  ...NNG_IMPLICATION_LEVELS,
  ...NNG_ADVADDITION_LEVELS,
  ...NNG_LE_LEVELS,
  ...NNG_ADVMULTIPLICATION_LEVELS,
  ...NNG_ALGORITHM_LEVELS,
];

const collectBasePreludeDecls = (): Set<string> => {
  const seen = new Set<string>();
  for (const match of NNG_BASE_PRELUDE.matchAll(DECLARATION_NAMES_GLOBAL)) {
    if (match[1]) seen.add(match[1]);
  }
  return seen;
};

/** 为指定关卡构建纯 Init 隐藏前导代码：严格只注入“该关之前已证明的具名定理”。 */
export const buildLevelPreludeFrom = (levels: readonly NngLevel[], levelSlug: string): string => {
  const targetIndex = levels.findIndex((level) => level.slug === levelSlug);
  const targetName = targetIndex >= 0 ? levels[targetIndex]?.theoremName : undefined;
  const prior = targetIndex > 0 ? levels.slice(0, targetIndex) : [];
  const seen = collectBasePreludeDecls();
  const theoremLines: string[] = [];
  for (const level of prior) {
    const lines = [level.preludeTheorem, ...(level.preludeCorollaries ?? [])].filter(
      (line): line is string => Boolean(line),
    );
    for (const line of lines) {
      const name = declarationName(line);
      if (name && name === targetName) continue;
      if (name && seen.has(name)) continue;
      if (name) seen.add(name);
      theoremLines.push(line);
    }
  }
  const sections: string[] = [NNG_BASE_PRELUDE];
  if (levelSlug === XYZZY_EASTER_EGG_LEVEL_SLUG) {
    sections.push(XYZZY_EASTER_EGG_PRELUDE);
  }
  if (theoremLines.length > 0) {
    sections.push(theoremLines.join('\n'));
  }
  return sections.join('\n\n');
};

/** 按上游 NNG4 世界顺序累计继承此前已解锁的基础公理与已证定理，并按当前关隐藏前导可见性过滤。 */
const hydrateCumulativeUnlockedLemmas = (levels: readonly NngLevel[]): NngLevel[] => {
  const baseDecls = collectBasePreludeDecls();
  const priorDecls = new Set<string>(baseDecls);
  const inherited = new Set<string>();

  return levels.map((level) => {
    for (const lem of level.unlockedLemmas) {
      inherited.add(lem);
    }

    const available = new Set(priorDecls);
    available.delete(level.theoremName);
    const hydratedLemmas = [...inherited].filter((name) => available.has(name));

    for (const line of [level.preludeTheorem, ...(level.preludeCorollaries ?? [])]) {
      if (!line) continue;
      const decl = declarationName(line);
      if (decl) priorDecls.add(decl);
    }
    for (const thm of level.unlocksTheorems) {
      inherited.add(thm.name);
    }

    return withDescriptors(level, { unlockedLemmas: hydratedLemmas });
  });
};

export const NNG_LEVELS: readonly NngLevel[] = hydrateCumulativeUnlockedLemmas(RAW_NNG_LEVELS);

export const nngWorldById = (id?: string) => NNG_WORLDS.find((world) => world.id === id);

export const nngLevelBySlug = (slug?: string): NngLevel | undefined =>
  NNG_LEVELS.find((level) => level.slug === slug);

export const nngLevelsInWorld = (worldId: NngWorldId): NngLevel[] =>
  NNG_LEVELS.filter((level) => level.world === worldId).sort((a, b) => a.order - b.order);

export const nextNngLevel = (slug: string): NngLevel | undefined => {
  const index = NNG_LEVELS.findIndex((level) => level.slug === slug);
  if (index < 0 || index + 1 >= NNG_LEVELS.length) return undefined;
  return NNG_LEVELS[index + 1];
};

export const prevNngLevel = (slug: string): NngLevel | undefined => {
  const index = NNG_LEVELS.findIndex((level) => level.slug === slug);
  if (index <= 0) return undefined;
  return NNG_LEVELS[index - 1];
};

export const gamePath = (locale: Locale): string => `/${locale}/game`;

export const gameLevelPath = (locale: Locale, slug: string): string =>
  `/${locale}/game/${encodeURIComponent(slug)}`;

/** 为指定关卡构建纯 Init 隐藏前导代码：严格只注入“该关之前已证明的具名定理”。 */
export const buildLevelPrelude = (levelSlug: string): string =>
  buildLevelPreludeFrom(NNG_LEVELS, levelSlug);
