/**
 * 命题与谓词逻辑游戏（Logic Game，纯 Lean 4.36.0 Init）。
 * 世界与关卡结构元数据保留在代码中，双语正文由按语种懒加载的 games-content 提供。
 */
import { localizeGameLevel, localizeGameWorld } from './content-localize';
import {
  buildGamePrelude,
  LOGIC_BASE_PRELUDE,
  type GameLevel,
  type GameWorld,
} from './nng-prelude-extended';
import { loadGamesContent } from '../i18n/games-content';

if (typeof window === 'undefined') {
  await Promise.all([loadGamesContent('zh'), loadGamesContent('en')]);
}

export const LOGIC_WORLDS: readonly GameWorld[] = [
  localizeGameWorld({
    id: 'logic-natural',
    game: 'logic',
    order: 1,
    badge: 'LOGIC 01 · NATURAL',
  }),
  localizeGameWorld({
    id: 'logic-negation',
    game: 'logic',
    order: 2,
    badge: 'LOGIC 02 · NEGATION',
  }),
  localizeGameWorld({
    id: 'logic-quantifiers',
    game: 'logic',
    order: 3,
    badge: 'LOGIC 03 · QUANTIFIERS',
  }),
];

export const LOGIC_LEVELS: readonly GameLevel[] = [
  localizeGameLevel({
    slug: 'logic-and-comm',
    game: 'logic',
    world: 'logic-natural',
    order: 1,
    number: 1,
    theoremName: 'logic_and_comm',
    goalPreview: 'h : p ∧ q\n⊢ q ∧ p',
    statementCode: 'theorem logic_and_comm (p q : Prop) : p ∧ q → q ∧ p',
    starterCode: 'theorem logic_and_comm (p q : Prop) : p ∧ q → q ∧ p := by\n  sorry\n',
    solutionCode:
      'theorem logic_and_comm (p q : Prop) : p ∧ q → q ∧ p := by\n  intro h\n  exact ⟨h.2, h.1⟩\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem: 'axiom logic_and_comm (p q : Prop) : p ∧ q → q ∧ p',
  }),
  localizeGameLevel({
    slug: 'logic-and-assoc',
    game: 'logic',
    world: 'logic-natural',
    order: 2,
    number: 2,
    theoremName: 'logic_and_assoc',
    goalPreview: 'h : (p ∧ q) ∧ r\n⊢ p ∧ q ∧ r',
    statementCode: 'theorem logic_and_assoc (p q r : Prop) : (p ∧ q) ∧ r → p ∧ q ∧ r',
    starterCode:
      'theorem logic_and_assoc (p q r : Prop) : (p ∧ q) ∧ r → p ∧ q ∧ r := by\n  sorry\n',
    solutionCode:
      'theorem logic_and_assoc (p q r : Prop) : (p ∧ q) ∧ r → p ∧ q ∧ r := by\n  intro h\n  exact ⟨h.1.1, h.1.2, h.2⟩\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem: 'axiom logic_and_assoc (p q r : Prop) : (p ∧ q) ∧ r → p ∧ q ∧ r',
  }),
  localizeGameLevel({
    slug: 'logic-or-comm',
    game: 'logic',
    world: 'logic-natural',
    order: 3,
    number: 3,
    theoremName: 'logic_or_comm',
    goalPreview: 'h : p ∨ q\n⊢ q ∨ p',
    statementCode: 'theorem logic_or_comm (p q : Prop) : p ∨ q → q ∨ p',
    starterCode: 'theorem logic_or_comm (p q : Prop) : p ∨ q → q ∨ p := by\n  sorry\n',
    solutionCode:
      'theorem logic_or_comm (p q : Prop) : p ∨ q → q ∨ p := by\n  intro h\n  cases h with\n  | inl hp => exact Or.inr hp\n  | inr hq => exact Or.inl hq\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem: 'axiom logic_or_comm (p q : Prop) : p ∨ q → q ∨ p',
  }),
  localizeGameLevel({
    slug: 'logic-imp-apply',
    game: 'logic',
    world: 'logic-natural',
    order: 4,
    number: 4,
    theoremName: 'logic_imp_apply',
    goalPreview: 'h : p → q\nhp : p\n⊢ q',
    statementCode: 'theorem logic_imp_apply (p q : Prop) (h : p → q) (hp : p) : q',
    starterCode: 'theorem logic_imp_apply (p q : Prop) (h : p → q) (hp : p) : q := by\n  sorry\n',
    solutionCode:
      'theorem logic_imp_apply (p q : Prop) (h : p → q) (hp : p) : q := by\n  exact h hp\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem: 'axiom logic_imp_apply (p q : Prop) (h : p → q) (hp : p) : q',
  }),
  localizeGameLevel({
    slug: 'logic-imp-trans',
    game: 'logic',
    world: 'logic-natural',
    order: 5,
    number: 5,
    theoremName: 'logic_imp_trans',
    goalPreview: 'h1 : q → r\nh2 : p → q\n⊢ p → r',
    statementCode: 'theorem logic_imp_trans (p q r : Prop) (h1 : q → r) (h2 : p → q) : p → r',
    starterCode:
      'theorem logic_imp_trans (p q r : Prop) (h1 : q → r) (h2 : p → q) : p → r := by\n  sorry\n',
    solutionCode:
      'theorem logic_imp_trans (p q r : Prop) (h1 : q → r) (h2 : p → q) : p → r := by\n  intro hp\n  exact h1 (h2 hp)\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem: 'axiom logic_imp_trans (p q r : Prop) (h1 : q → r) (h2 : p → q) : p → r',
  }),
  localizeGameLevel({
    slug: 'logic-curry',
    game: 'logic',
    world: 'logic-natural',
    order: 6,
    number: 6,
    theoremName: 'logic_curry',
    goalPreview: 'h : p ∧ q → r\n⊢ p → q → r',
    statementCode: 'theorem logic_curry (p q r : Prop) : (p ∧ q → r) → p → q → r',
    starterCode: 'theorem logic_curry (p q r : Prop) : (p ∧ q → r) → p → q → r := by\n  sorry\n',
    solutionCode:
      'theorem logic_curry (p q r : Prop) : (p ∧ q → r) → p → q → r := by\n  intro h hp hq\n  exact h ⟨hp, hq⟩\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem: 'axiom logic_curry (p q r : Prop) : (p ∧ q → r) → p → q → r',
  }),
  localizeGameLevel({
    slug: 'logic-modus-tollens',
    game: 'logic',
    world: 'logic-negation',
    order: 1,
    number: 1,
    theoremName: 'logic_modus_tollens',
    goalPreview: 'h1 : p → q\nh2 : ¬ q\n⊢ ¬ p',
    statementCode: 'theorem logic_modus_tollens (p q : Prop) (h1 : p → q) (h2 : ¬ q) : ¬ p',
    starterCode:
      'theorem logic_modus_tollens (p q : Prop) (h1 : p → q) (h2 : ¬ q) : ¬ p := by\n  sorry\n',
    solutionCode:
      'theorem logic_modus_tollens (p q : Prop) (h1 : p → q) (h2 : ¬ q) : ¬ p := by\n  intro hp\n  exact h2 (h1 hp)\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem: 'axiom logic_modus_tollens (p q : Prop) (h1 : p → q) (h2 : ¬ q) : ¬ p',
  }),
  localizeGameLevel({
    slug: 'logic-double-neg-intro',
    game: 'logic',
    world: 'logic-negation',
    order: 2,
    number: 2,
    theoremName: 'logic_double_neg_intro',
    goalPreview: 'hp : p\n⊢ ¬ ¬ p',
    statementCode: 'theorem logic_double_neg_intro (p : Prop) (hp : p) : ¬ ¬ p',
    starterCode: 'theorem logic_double_neg_intro (p : Prop) (hp : p) : ¬ ¬ p := by\n  sorry\n',
    solutionCode:
      'theorem logic_double_neg_intro (p : Prop) (hp : p) : ¬ ¬ p := by\n  intro hnp\n  exact hnp hp\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem: 'axiom logic_double_neg_intro (p : Prop) (hp : p) : ¬ ¬ p',
  }),
  localizeGameLevel({
    slug: 'logic-absurd',
    game: 'logic',
    world: 'logic-negation',
    order: 3,
    number: 3,
    theoremName: 'logic_absurd',
    goalPreview: 'hp : p\nhnp : ¬ p\n⊢ q',
    statementCode: 'theorem logic_absurd (p q : Prop) (hp : p) (hnp : ¬ p) : q',
    starterCode: 'theorem logic_absurd (p q : Prop) (hp : p) (hnp : ¬ p) : q := by\n  sorry\n',
    solutionCode:
      'theorem logic_absurd (p q : Prop) (hp : p) (hnp : ¬ p) : q := by\n  exact absurd hp hnp\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem: 'axiom logic_absurd (p q : Prop) (hp : p) (hnp : ¬ p) : q',
  }),
  localizeGameLevel({
    slug: 'logic-excluded-middle',
    game: 'logic',
    world: 'logic-negation',
    order: 4,
    number: 4,
    theoremName: 'logic_excluded_middle',
    goalPreview: '⊢ p ∨ ¬ p',
    statementCode: 'theorem logic_excluded_middle (p : Prop) : p ∨ ¬ p',
    starterCode: 'theorem logic_excluded_middle (p : Prop) : p ∨ ¬ p := by\n  sorry\n',
    solutionCode:
      'theorem logic_excluded_middle (p : Prop) : p ∨ ¬ p := by\n  exact Classical.em p\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem: 'axiom logic_excluded_middle (p : Prop) : p ∨ ¬ p',
  }),
  localizeGameLevel({
    slug: 'logic-by-contra',
    game: 'logic',
    world: 'logic-negation',
    order: 5,
    number: 5,
    theoremName: 'logic_by_contra',
    goalPreview: 'h : ¬ p → False\n⊢ p',
    statementCode: 'theorem logic_by_contra (p : Prop) (h : ¬ p → False) : p',
    starterCode: 'theorem logic_by_contra (p : Prop) (h : ¬ p → False) : p := by\n  sorry\n',
    solutionCode:
      'theorem logic_by_contra (p : Prop) (h : ¬ p → False) : p := by\n  exact Classical.byContradiction h\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem: 'axiom logic_by_contra (p : Prop) (h : ¬ p → False) : p',
  }),
  localizeGameLevel({
    slug: 'logic-not-or',
    game: 'logic',
    world: 'logic-negation',
    order: 6,
    number: 6,
    theoremName: 'logic_not_or',
    goalPreview: 'h : ¬ (p ∨ q)\n⊢ ¬ p ∧ ¬ q',
    statementCode: 'theorem logic_not_or (p q : Prop) : ¬ (p ∨ q) → ¬ p ∧ ¬ q',
    starterCode: 'theorem logic_not_or (p q : Prop) : ¬ (p ∨ q) → ¬ p ∧ ¬ q := by\n  sorry\n',
    solutionCode:
      'theorem logic_not_or (p q : Prop) : ¬ (p ∨ q) → ¬ p ∧ ¬ q := by\n  intro h\n  exact ⟨fun hp => h (Or.inl hp), fun hq => h (Or.inr hq)⟩\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem: 'axiom logic_not_or (p q : Prop) : ¬ (p ∨ q) → ¬ p ∧ ¬ q',
  }),
  localizeGameLevel({
    slug: 'logic-forall-apply',
    game: 'logic',
    world: 'logic-quantifiers',
    order: 1,
    number: 1,
    theoremName: 'logic_forall_apply',
    goalPreview: 'h : ∀ x, p x\na : α\n⊢ p a',
    statementCode:
      'theorem logic_forall_apply {α : Type} (p : α → Prop) (h : ∀ x, p x) (a : α) : p a',
    starterCode:
      'theorem logic_forall_apply {α : Type} (p : α → Prop) (h : ∀ x, p x) (a : α) : p a := by\n  sorry\n',
    solutionCode:
      'theorem logic_forall_apply {α : Type} (p : α → Prop) (h : ∀ x, p x) (a : α) : p a := by\n  exact h a\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem:
      'axiom logic_forall_apply {α : Type} (p : α → Prop) (h : ∀ x, p x) (a : α) : p a',
  }),
  localizeGameLevel({
    slug: 'logic-exists-intro',
    game: 'logic',
    world: 'logic-quantifiers',
    order: 2,
    number: 2,
    theoremName: 'logic_exists_intro',
    goalPreview: 'a : α\nha : p a\n⊢ ∃ x, p x',
    statementCode:
      'theorem logic_exists_intro {α : Type} (p : α → Prop) (a : α) (ha : p a) : ∃ x, p x',
    starterCode:
      'theorem logic_exists_intro {α : Type} (p : α → Prop) (a : α) (ha : p a) : ∃ x, p x := by\n  sorry\n',
    solutionCode:
      'theorem logic_exists_intro {α : Type} (p : α → Prop) (a : α) (ha : p a) : ∃ x, p x := by\n  exact ⟨a, ha⟩\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem:
      'axiom logic_exists_intro {α : Type} (p : α → Prop) (a : α) (ha : p a) : ∃ x, p x',
  }),
  localizeGameLevel({
    slug: 'logic-exists-elim',
    game: 'logic',
    world: 'logic-quantifiers',
    order: 3,
    number: 3,
    theoremName: 'logic_exists_elim',
    goalPreview: 'h : ∃ x, p x\nh2 : ∀ x, p x → q\n⊢ q',
    statementCode:
      'theorem logic_exists_elim {α : Type} (p : α → Prop) (q : Prop) (h : ∃ x, p x) (h2 : ∀ x, p x → q) : q',
    starterCode:
      'theorem logic_exists_elim {α : Type} (p : α → Prop) (q : Prop) (h : ∃ x, p x) (h2 : ∀ x, p x → q) : q := by\n  sorry\n',
    solutionCode:
      'theorem logic_exists_elim {α : Type} (p : α → Prop) (q : Prop) (h : ∃ x, p x) (h2 : ∀ x, p x → q) : q := by\n  exact h.elim h2\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem:
      'axiom logic_exists_elim {α : Type} (p : α → Prop) (q : Prop) (h : ∃ x, p x) (h2 : ∀ x, p x → q) : q',
  }),
  localizeGameLevel({
    slug: 'logic-forall-and',
    game: 'logic',
    world: 'logic-quantifiers',
    order: 4,
    number: 4,
    theoremName: 'logic_forall_and',
    goalPreview: 'h : ∀ x, p x ∧ q x\n⊢ (∀ x, p x) ∧ (∀ x, q x)',
    statementCode:
      'theorem logic_forall_and {α : Type} (p q : α → Prop) : (∀ x, p x ∧ q x) → (∀ x, p x) ∧ (∀ x, q x)',
    starterCode:
      'theorem logic_forall_and {α : Type} (p q : α → Prop) : (∀ x, p x ∧ q x) → (∀ x, p x) ∧ (∀ x, q x) := by\n  sorry\n',
    solutionCode:
      'theorem logic_forall_and {α : Type} (p q : α → Prop) : (∀ x, p x ∧ q x) → (∀ x, p x) ∧ (∀ x, q x) := by\n  intro h\n  exact ⟨fun x => (h x).1, fun x => (h x).2⟩\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem:
      'axiom logic_forall_and {α : Type} (p q : α → Prop) : (∀ x, p x ∧ q x) → (∀ x, p x) ∧ (∀ x, q x)',
  }),
  localizeGameLevel({
    slug: 'logic-exists-or',
    game: 'logic',
    world: 'logic-quantifiers',
    order: 5,
    number: 5,
    theoremName: 'logic_exists_or',
    goalPreview: 'h : ∃ x, p x ∨ q x\n⊢ (∃ x, p x) ∨ (∃ x, q x)',
    statementCode:
      'theorem logic_exists_or {α : Type} (p q : α → Prop) : (∃ x, p x ∨ q x) → (∃ x, p x) ∨ (∃ x, q x)',
    starterCode:
      'theorem logic_exists_or {α : Type} (p q : α → Prop) : (∃ x, p x ∨ q x) → (∃ x, p x) ∨ (∃ x, q x) := by\n  sorry\n',
    solutionCode:
      'theorem logic_exists_or {α : Type} (p q : α → Prop) : (∃ x, p x ∨ q x) → (∃ x, p x) ∨ (∃ x, q x) := by\n  intro h\n  exact h.elim (fun a ha => ha.elim (fun hp => Or.inl ⟨a, hp⟩) (fun hq => Or.inr ⟨a, hq⟩))\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem:
      'axiom logic_exists_or {α : Type} (p q : α → Prop) : (∃ x, p x ∨ q x) → (∃ x, p x) ∨ (∃ x, q x)',
  }),
  localizeGameLevel({
    slug: 'logic-forall-imp',
    game: 'logic',
    world: 'logic-quantifiers',
    order: 6,
    number: 6,
    theoremName: 'logic_forall_imp',
    goalPreview: 'h : ∀ x, p x → q x\nhp : ∀ x, p x\n⊢ ∀ x, q x',
    statementCode:
      'theorem logic_forall_imp {α : Type} (p q : α → Prop) (h : ∀ x, p x → q x) (hp : ∀ x, p x) : ∀ x, q x',
    starterCode:
      'theorem logic_forall_imp {α : Type} (p q : α → Prop) (h : ∀ x, p x → q x) (hp : ∀ x, p x) : ∀ x, q x := by\n  sorry\n',
    solutionCode:
      'theorem logic_forall_imp {α : Type} (p q : α → Prop) (h : ∀ x, p x → q x) (hp : ∀ x, p x) : ∀ x, q x := by\n  intro x\n  exact h x (hp x)\n',
    hints: [
      {
        hidden: false,
        strict: false,
      },
      {
        hidden: true,
        strict: false,
      },
    ],
    allowedTactics: ['intro', 'exact', 'apply', 'cases', 'constructor', 'trivial', 'rfl'],
    preludeTheorem:
      'axiom logic_forall_imp {α : Type} (p q : α → Prop) (h : ∀ x, p x → q x) (hp : ∀ x, p x) : ∀ x, q x',
  }),
];

export const buildLogicLevelPrelude = (levelSlug: string): string =>
  buildGamePrelude(LOGIC_BASE_PRELUDE, LOGIC_LEVELS, levelSlug);
