/**
 * 集合论游戏（Set Theory Game，纯 Lean 4.36.0 Init）。
 * 世界与关卡结构元数据保留在代码中，双语正文由按语种懒加载的 games-content 提供。
 */
import { localizeGameLevel, localizeGameWorld } from './content-localize';
import {
  buildGamePrelude,
  SET_THEORY_BASE_PRELUDE,
  type GameLevel,
  type GameWorld,
} from './nng-prelude-extended';
import { loadGamesContent } from '../i18n/games-content';

if (typeof window === 'undefined') {
  await Promise.all([loadGamesContent('zh'), loadGamesContent('en')]);
}

export const SET_THEORY_WORLDS: readonly GameWorld[] = [
  localizeGameWorld({
    id: 'stg-basics',
    game: 'set-theory',
    order: 1,
    badge: 'stg-basics',
  }),
  localizeGameWorld({
    id: 'stg-operations',
    game: 'set-theory',
    order: 2,
    badge: 'stg-operations',
  }),
  localizeGameWorld({
    id: 'stg-demorgan',
    game: 'set-theory',
    order: 3,
    badge: 'stg-demorgan',
  }),
  localizeGameWorld({
    id: 'stg-powerset',
    game: 'set-theory',
    order: 4,
    badge: 'stg-powerset',
  }),
];

export const SET_THEORY_LEVELS: readonly GameLevel[] = [
  localizeGameLevel({
    slug: 'stg-empty-subset',
    game: 'set-theory',
    world: 'stg-basics',
    order: 1,
    number: 1,
    theoremName: 'stg_empty_subset',
    goalPreview: 'α : Type\ns : MySet α\n⊢ MySet.subset MySet.empty s',
    statementCode: 'theorem stg_empty_subset {α : Type} (s : MySet α) : MySet.subset MySet.empty s',
    starterCode:
      'theorem stg_empty_subset {α : Type} (s : MySet α) : MySet.subset MySet.empty s := by\n  sorry\n',
    solutionCode:
      'theorem stg_empty_subset {α : Type} (s : MySet α) : MySet.subset MySet.empty s := by\n  intro x hx\n  exact False.elim hx\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem: 'axiom stg_empty_subset {α : Type} (s : MySet α) : MySet.subset MySet.empty s',
  }),
  localizeGameLevel({
    slug: 'stg-subset-refl',
    game: 'set-theory',
    world: 'stg-basics',
    order: 2,
    number: 2,
    theoremName: 'stg_subset_refl',
    goalPreview: 'α : Type\ns : MySet α\n⊢ MySet.subset s s',
    statementCode: 'theorem stg_subset_refl {α : Type} (s : MySet α) : MySet.subset s s',
    starterCode:
      'theorem stg_subset_refl {α : Type} (s : MySet α) : MySet.subset s s := by\n  sorry\n',
    solutionCode:
      'theorem stg_subset_refl {α : Type} (s : MySet α) : MySet.subset s s := by\n  intro x hx\n  exact hx\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem: 'axiom stg_subset_refl {α : Type} (s : MySet α) : MySet.subset s s',
  }),
  localizeGameLevel({
    slug: 'stg-subset-trans',
    game: 'set-theory',
    world: 'stg-basics',
    order: 3,
    number: 3,
    theoremName: 'stg_subset_trans',
    goalPreview: 'h1 : MySet.subset s t\nh2 : MySet.subset t u\n⊢ MySet.subset s u',
    statementCode:
      'theorem stg_subset_trans {α : Type} (s t u : MySet α) (h1 : MySet.subset s t) (h2 : MySet.subset t u) : MySet.subset s u',
    starterCode:
      'theorem stg_subset_trans {α : Type} (s t u : MySet α) (h1 : MySet.subset s t) (h2 : MySet.subset t u) : MySet.subset s u := by\n  sorry\n',
    solutionCode:
      'theorem stg_subset_trans {α : Type} (s t u : MySet α) (h1 : MySet.subset s t) (h2 : MySet.subset t u) : MySet.subset s u := by\n  intro x hx\n  exact h2 x (h1 x hx)\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_subset_trans {α : Type} (s t u : MySet α) (h1 : MySet.subset s t) (h2 : MySet.subset t u) : MySet.subset s u',
  }),
  localizeGameLevel({
    slug: 'stg-mem-univ',
    game: 'set-theory',
    world: 'stg-basics',
    order: 4,
    number: 4,
    theoremName: 'stg_mem_univ',
    goalPreview: 'α : Type\nx : α\n⊢ MySet.univ x',
    statementCode: 'theorem stg_mem_univ {α : Type} (x : α) : MySet.univ x',
    starterCode: 'theorem stg_mem_univ {α : Type} (x : α) : MySet.univ x := by\n  sorry\n',
    solutionCode: 'theorem stg_mem_univ {α : Type} (x : α) : MySet.univ x := by\n  trivial\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem: 'axiom stg_mem_univ {α : Type} (x : α) : MySet.univ x',
  }),
  localizeGameLevel({
    slug: 'stg-empty-no-mem',
    game: 'set-theory',
    world: 'stg-basics',
    order: 5,
    number: 5,
    theoremName: 'stg_empty_no_mem',
    goalPreview: 'α : Type\nx : α\n⊢ ¬ MySet.empty x',
    statementCode: 'theorem stg_empty_no_mem {α : Type} (x : α) : ¬ MySet.empty x',
    starterCode: 'theorem stg_empty_no_mem {α : Type} (x : α) : ¬ MySet.empty x := by\n  sorry\n',
    solutionCode:
      'theorem stg_empty_no_mem {α : Type} (x : α) : ¬ MySet.empty x := by\n  intro h\n  exact h\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem: 'axiom stg_empty_no_mem {α : Type} (x : α) : ¬ MySet.empty x',
  }),
  localizeGameLevel({
    slug: 'stg-subset-univ',
    game: 'set-theory',
    world: 'stg-basics',
    order: 6,
    number: 6,
    theoremName: 'stg_subset_univ',
    goalPreview: 'α : Type\ns : MySet α\n⊢ MySet.subset s MySet.univ',
    statementCode: 'theorem stg_subset_univ {α : Type} (s : MySet α) : MySet.subset s MySet.univ',
    starterCode:
      'theorem stg_subset_univ {α : Type} (s : MySet α) : MySet.subset s MySet.univ := by\n  sorry\n',
    solutionCode:
      'theorem stg_subset_univ {α : Type} (s : MySet α) : MySet.subset s MySet.univ := by\n  intro x hx\n  trivial\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem: 'axiom stg_subset_univ {α : Type} (s : MySet α) : MySet.subset s MySet.univ',
  }),
  localizeGameLevel({
    slug: 'stg-mem-union-left',
    game: 'set-theory',
    world: 'stg-operations',
    order: 1,
    number: 1,
    theoremName: 'stg_mem_union_left',
    goalPreview: 'h : s x\n⊢ MySet.union s t x',
    statementCode:
      'theorem stg_mem_union_left {α : Type} (s t : MySet α) (x : α) (h : s x) : MySet.union s t x',
    starterCode:
      'theorem stg_mem_union_left {α : Type} (s t : MySet α) (x : α) (h : s x) : MySet.union s t x := by\n  sorry\n',
    solutionCode:
      'theorem stg_mem_union_left {α : Type} (s t : MySet α) (x : α) (h : s x) : MySet.union s t x := by\n  exact Or.inl h\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_mem_union_left {α : Type} (s t : MySet α) (x : α) (h : s x) : MySet.union s t x',
  }),
  localizeGameLevel({
    slug: 'stg-mem-union-right',
    game: 'set-theory',
    world: 'stg-operations',
    order: 2,
    number: 2,
    theoremName: 'stg_mem_union_right',
    goalPreview: 'h : t x\n⊢ MySet.union s t x',
    statementCode:
      'theorem stg_mem_union_right {α : Type} (s t : MySet α) (x : α) (h : t x) : MySet.union s t x',
    starterCode:
      'theorem stg_mem_union_right {α : Type} (s t : MySet α) (x : α) (h : t x) : MySet.union s t x := by\n  sorry\n',
    solutionCode:
      'theorem stg_mem_union_right {α : Type} (s t : MySet α) (x : α) (h : t x) : MySet.union s t x := by\n  exact Or.inr h\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_mem_union_right {α : Type} (s t : MySet α) (x : α) (h : t x) : MySet.union s t x',
  }),
  localizeGameLevel({
    slug: 'stg-mem-inter',
    game: 'set-theory',
    world: 'stg-operations',
    order: 3,
    number: 3,
    theoremName: 'stg_mem_inter',
    goalPreview: 'h1 : s x\nh2 : t x\n⊢ MySet.inter s t x',
    statementCode:
      'theorem stg_mem_inter {α : Type} (s t : MySet α) (x : α) (h1 : s x) (h2 : t x) : MySet.inter s t x',
    starterCode:
      'theorem stg_mem_inter {α : Type} (s t : MySet α) (x : α) (h1 : s x) (h2 : t x) : MySet.inter s t x := by\n  sorry\n',
    solutionCode:
      'theorem stg_mem_inter {α : Type} (s t : MySet α) (x : α) (h1 : s x) (h2 : t x) : MySet.inter s t x := by\n  exact ⟨h1, h2⟩\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_mem_inter {α : Type} (s t : MySet α) (x : α) (h1 : s x) (h2 : t x) : MySet.inter s t x',
  }),
  localizeGameLevel({
    slug: 'stg-union-comm',
    game: 'set-theory',
    world: 'stg-operations',
    order: 4,
    number: 4,
    theoremName: 'stg_union_comm',
    goalPreview: '⊢ MySet.union s t = MySet.union t s',
    statementCode:
      'theorem stg_union_comm {α : Type} (s t : MySet α) : MySet.union s t = MySet.union t s',
    starterCode:
      'theorem stg_union_comm {α : Type} (s t : MySet α) : MySet.union s t = MySet.union t s := by\n  sorry\n',
    solutionCode:
      'theorem stg_union_comm {α : Type} (s t : MySet α) : MySet.union s t = MySet.union t s := by\n  apply funext\n  intro x\n  apply propext\n  constructor\n  · intro h\n    cases h with\n    | inl hs => exact Or.inr hs\n    | inr ht => exact Or.inl ht\n  · intro h\n    cases h with\n    | inl ht => exact Or.inr ht\n    | inr hs => exact Or.inl hs\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_union_comm {α : Type} (s t : MySet α) : MySet.union s t = MySet.union t s',
  }),
  localizeGameLevel({
    slug: 'stg-inter-comm',
    game: 'set-theory',
    world: 'stg-operations',
    order: 5,
    number: 5,
    theoremName: 'stg_inter_comm',
    goalPreview: '⊢ MySet.inter s t = MySet.inter t s',
    statementCode:
      'theorem stg_inter_comm {α : Type} (s t : MySet α) : MySet.inter s t = MySet.inter t s',
    starterCode:
      'theorem stg_inter_comm {α : Type} (s t : MySet α) : MySet.inter s t = MySet.inter t s := by\n  sorry\n',
    solutionCode:
      'theorem stg_inter_comm {α : Type} (s t : MySet α) : MySet.inter s t = MySet.inter t s := by\n  apply funext\n  intro x\n  apply propext\n  constructor\n  · intro h\n    exact ⟨h.2, h.1⟩\n  · intro h\n    exact ⟨h.2, h.1⟩\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_inter_comm {α : Type} (s t : MySet α) : MySet.inter s t = MySet.inter t s',
  }),
  localizeGameLevel({
    slug: 'stg-union-idem',
    game: 'set-theory',
    world: 'stg-operations',
    order: 6,
    number: 6,
    theoremName: 'stg_union_idem',
    goalPreview: '⊢ MySet.union s s = s',
    statementCode: 'theorem stg_union_idem {α : Type} (s : MySet α) : MySet.union s s = s',
    starterCode:
      'theorem stg_union_idem {α : Type} (s : MySet α) : MySet.union s s = s := by\n  sorry\n',
    solutionCode:
      'theorem stg_union_idem {α : Type} (s : MySet α) : MySet.union s s = s := by\n  apply funext\n  intro x\n  apply propext\n  constructor\n  · intro h\n    cases h with\n    | inl hs => exact hs\n    | inr hs => exact hs\n  · intro h\n    exact Or.inl h\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem: 'axiom stg_union_idem {α : Type} (s : MySet α) : MySet.union s s = s',
  }),
  localizeGameLevel({
    slug: 'stg-compl-union',
    game: 'set-theory',
    world: 'stg-demorgan',
    order: 1,
    number: 1,
    theoremName: 'stg_compl_union',
    goalPreview: '⊢ MySet.compl (MySet.union s t) = MySet.inter (MySet.compl s) (MySet.compl t)',
    statementCode:
      'theorem stg_compl_union {α : Type} (s t : MySet α) : MySet.compl (MySet.union s t) = MySet.inter (MySet.compl s) (MySet.compl t)',
    starterCode:
      'theorem stg_compl_union {α : Type} (s t : MySet α) : MySet.compl (MySet.union s t) = MySet.inter (MySet.compl s) (MySet.compl t) := by\n  sorry\n',
    solutionCode:
      'theorem stg_compl_union {α : Type} (s t : MySet α) : MySet.compl (MySet.union s t) = MySet.inter (MySet.compl s) (MySet.compl t) := by\n  apply funext\n  intro x\n  apply propext\n  constructor\n  · intro h\n    exact ⟨fun hs => h (Or.inl hs), fun ht => h (Or.inr ht)⟩\n  · intro h hx\n    cases hx with\n    | inl hs => exact h.1 hs\n    | inr ht => exact h.2 ht\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_compl_union {α : Type} (s t : MySet α) : MySet.compl (MySet.union s t) = MySet.inter (MySet.compl s) (MySet.compl t)',
  }),
  localizeGameLevel({
    slug: 'stg-compl-inter',
    game: 'set-theory',
    world: 'stg-demorgan',
    order: 2,
    number: 2,
    theoremName: 'stg_compl_inter',
    goalPreview: '⊢ MySet.compl (MySet.inter s t) = MySet.union (MySet.compl s) (MySet.compl t)',
    statementCode:
      'theorem stg_compl_inter {α : Type} (s t : MySet α) : MySet.compl (MySet.inter s t) = MySet.union (MySet.compl s) (MySet.compl t)',
    starterCode:
      'theorem stg_compl_inter {α : Type} (s t : MySet α) : MySet.compl (MySet.inter s t) = MySet.union (MySet.compl s) (MySet.compl t) := by\n  sorry\n',
    solutionCode:
      'theorem stg_compl_inter {α : Type} (s t : MySet α) : MySet.compl (MySet.inter s t) = MySet.union (MySet.compl s) (MySet.compl t) := by\n  apply funext\n  intro x\n  apply propext\n  constructor\n  · intro h\n    cases Classical.em (s x) with\n    | inl hs => exact Or.inr (fun ht => h ⟨hs, ht⟩)\n    | inr hns => exact Or.inl hns\n  · intro h hst\n    cases h with\n    | inl hs => exact hs hst.1\n    | inr ht => exact ht hst.2\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_compl_inter {α : Type} (s t : MySet α) : MySet.compl (MySet.inter s t) = MySet.union (MySet.compl s) (MySet.compl t)',
  }),
  localizeGameLevel({
    slug: 'stg-compl-compl',
    game: 'set-theory',
    world: 'stg-demorgan',
    order: 3,
    number: 3,
    theoremName: 'stg_compl_compl',
    goalPreview: '⊢ MySet.compl (MySet.compl s) = s',
    statementCode:
      'theorem stg_compl_compl {α : Type} (s : MySet α) : MySet.compl (MySet.compl s) = s',
    starterCode:
      'theorem stg_compl_compl {α : Type} (s : MySet α) : MySet.compl (MySet.compl s) = s := by\n  sorry\n',
    solutionCode:
      'theorem stg_compl_compl {α : Type} (s : MySet α) : MySet.compl (MySet.compl s) = s := by\n  apply funext\n  intro x\n  apply propext\n  constructor\n  · intro h\n    exact Classical.byContradiction h\n  · intro hs hns\n    exact hns hs\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_compl_compl {α : Type} (s : MySet α) : MySet.compl (MySet.compl s) = s',
  }),
  localizeGameLevel({
    slug: 'stg-sdiff-subset',
    game: 'set-theory',
    world: 'stg-demorgan',
    order: 4,
    number: 4,
    theoremName: 'stg_sdiff_subset',
    goalPreview: '⊢ MySet.subset (MySet.sdiff s t) s',
    statementCode:
      'theorem stg_sdiff_subset {α : Type} (s t : MySet α) : MySet.subset (MySet.sdiff s t) s',
    starterCode:
      'theorem stg_sdiff_subset {α : Type} (s t : MySet α) : MySet.subset (MySet.sdiff s t) s := by\n  sorry\n',
    solutionCode:
      'theorem stg_sdiff_subset {α : Type} (s t : MySet α) : MySet.subset (MySet.sdiff s t) s := by\n  intro x hx\n  exact hx.1\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_sdiff_subset {α : Type} (s t : MySet α) : MySet.subset (MySet.sdiff s t) s',
  }),
  localizeGameLevel({
    slug: 'stg-sdiff-disjoint',
    game: 'set-theory',
    world: 'stg-demorgan',
    order: 5,
    number: 5,
    theoremName: 'stg_sdiff_disjoint',
    goalPreview: '⊢ MySet.inter (MySet.sdiff s t) t = MySet.empty',
    statementCode:
      'theorem stg_sdiff_disjoint {α : Type} (s t : MySet α) : MySet.inter (MySet.sdiff s t) t = MySet.empty',
    starterCode:
      'theorem stg_sdiff_disjoint {α : Type} (s t : MySet α) : MySet.inter (MySet.sdiff s t) t = MySet.empty := by\n  sorry\n',
    solutionCode:
      'theorem stg_sdiff_disjoint {α : Type} (s t : MySet α) : MySet.inter (MySet.sdiff s t) t = MySet.empty := by\n  apply funext\n  intro x\n  apply propext\n  constructor\n  · intro h\n    exact h.1.2 h.2\n  · intro h\n    exact False.elim h\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_sdiff_disjoint {α : Type} (s t : MySet α) : MySet.inter (MySet.sdiff s t) t = MySet.empty',
  }),
  localizeGameLevel({
    slug: 'stg-union-sdiff',
    game: 'set-theory',
    world: 'stg-demorgan',
    order: 6,
    number: 6,
    theoremName: 'stg_union_sdiff',
    goalPreview: '⊢ MySet.union (MySet.sdiff s t) (MySet.inter s t) = s',
    statementCode:
      'theorem stg_union_sdiff {α : Type} (s t : MySet α) : MySet.union (MySet.sdiff s t) (MySet.inter s t) = s',
    starterCode:
      'theorem stg_union_sdiff {α : Type} (s t : MySet α) : MySet.union (MySet.sdiff s t) (MySet.inter s t) = s := by\n  sorry\n',
    solutionCode:
      'theorem stg_union_sdiff {α : Type} (s t : MySet α) : MySet.union (MySet.sdiff s t) (MySet.inter s t) = s := by\n  apply funext\n  intro x\n  apply propext\n  constructor\n  · intro h\n    cases h with\n    | inl h => exact h.1\n    | inr h => exact h.1\n  · intro hs\n    cases Classical.em (t x) with\n    | inl ht => exact Or.inr ⟨hs, ht⟩\n    | inr ht => exact Or.inl ⟨hs, ht⟩\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_union_sdiff {α : Type} (s t : MySet α) : MySet.union (MySet.sdiff s t) (MySet.inter s t) = s',
  }),
  localizeGameLevel({
    slug: 'stg-mem-powerset',
    game: 'set-theory',
    world: 'stg-powerset',
    order: 1,
    number: 1,
    theoremName: 'stg_mem_powerset',
    goalPreview: '⊢ MySet.powerset s t ↔ MySet.subset t s',
    statementCode:
      'theorem stg_mem_powerset {α : Type} (s t : MySet α) : MySet.powerset s t ↔ MySet.subset t s',
    starterCode:
      'theorem stg_mem_powerset {α : Type} (s t : MySet α) : MySet.powerset s t ↔ MySet.subset t s := by\n  sorry\n',
    solutionCode:
      'theorem stg_mem_powerset {α : Type} (s t : MySet α) : MySet.powerset s t ↔ MySet.subset t s := by\n  exact Iff.rfl\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_mem_powerset {α : Type} (s t : MySet α) : MySet.powerset s t ↔ MySet.subset t s',
  }),
  localizeGameLevel({
    slug: 'stg-powerset-mono',
    game: 'set-theory',
    world: 'stg-powerset',
    order: 2,
    number: 2,
    theoremName: 'stg_powerset_mono',
    goalPreview: 'h1 : MySet.subset s t\nh2 : MySet.powerset s u\n⊢ MySet.powerset t u',
    statementCode:
      'theorem stg_powerset_mono {α : Type} (s t u : MySet α) (h1 : MySet.subset s t) (h2 : MySet.powerset s u) : MySet.powerset t u',
    starterCode:
      'theorem stg_powerset_mono {α : Type} (s t u : MySet α) (h1 : MySet.subset s t) (h2 : MySet.powerset s u) : MySet.powerset t u := by\n  sorry\n',
    solutionCode:
      'theorem stg_powerset_mono {α : Type} (s t u : MySet α) (h1 : MySet.subset s t) (h2 : MySet.powerset s u) : MySet.powerset t u := by\n  intro x hx\n  exact h1 x (h2 x hx)\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_powerset_mono {α : Type} (s t u : MySet α) (h1 : MySet.subset s t) (h2 : MySet.powerset s u) : MySet.powerset t u',
  }),
  localizeGameLevel({
    slug: 'stg-powerset-univ',
    game: 'set-theory',
    world: 'stg-powerset',
    order: 3,
    number: 3,
    theoremName: 'stg_powerset_univ',
    goalPreview: '⊢ MySet.powerset MySet.univ s',
    statementCode:
      'theorem stg_powerset_univ {α : Type} (s : MySet α) : MySet.powerset MySet.univ s',
    starterCode:
      'theorem stg_powerset_univ {α : Type} (s : MySet α) : MySet.powerset MySet.univ s := by\n  sorry\n',
    solutionCode:
      'theorem stg_powerset_univ {α : Type} (s : MySet α) : MySet.powerset MySet.univ s := by\n  intro x hx\n  trivial\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_powerset_univ {α : Type} (s : MySet α) : MySet.powerset MySet.univ s',
  }),
  localizeGameLevel({
    slug: 'stg-powerset-self',
    game: 'set-theory',
    world: 'stg-powerset',
    order: 4,
    number: 4,
    theoremName: 'stg_powerset_self',
    goalPreview: '⊢ MySet.powerset s s',
    statementCode: 'theorem stg_powerset_self {α : Type} (s : MySet α) : MySet.powerset s s',
    starterCode:
      'theorem stg_powerset_self {α : Type} (s : MySet α) : MySet.powerset s s := by\n  sorry\n',
    solutionCode:
      'theorem stg_powerset_self {α : Type} (s : MySet α) : MySet.powerset s s := by\n  intro x hx\n  exact hx\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem: 'axiom stg_powerset_self {α : Type} (s : MySet α) : MySet.powerset s s',
  }),
  localizeGameLevel({
    slug: 'stg-powerset-empty',
    game: 'set-theory',
    world: 'stg-powerset',
    order: 5,
    number: 5,
    theoremName: 'stg_powerset_empty',
    goalPreview: '⊢ MySet.powerset s MySet.empty',
    statementCode:
      'theorem stg_powerset_empty {α : Type} (s : MySet α) : MySet.powerset s MySet.empty',
    starterCode:
      'theorem stg_powerset_empty {α : Type} (s : MySet α) : MySet.powerset s MySet.empty := by\n  sorry\n',
    solutionCode:
      'theorem stg_powerset_empty {α : Type} (s : MySet α) : MySet.powerset s MySet.empty := by\n  intro x hx\n  exact False.elim hx\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_powerset_empty {α : Type} (s : MySet α) : MySet.powerset s MySet.empty',
  }),
  localizeGameLevel({
    slug: 'stg-powerset-inter',
    game: 'set-theory',
    world: 'stg-powerset',
    order: 6,
    number: 6,
    theoremName: 'stg_powerset_inter',
    goalPreview:
      'h1 : MySet.powerset s u\nh2 : MySet.powerset t u\n⊢ MySet.powerset (MySet.inter s t) u',
    statementCode:
      'theorem stg_powerset_inter {α : Type} (s t u : MySet α) (h1 : MySet.powerset s u) (h2 : MySet.powerset t u) : MySet.powerset (MySet.inter s t) u',
    starterCode:
      'theorem stg_powerset_inter {α : Type} (s t u : MySet α) (h1 : MySet.powerset s u) (h2 : MySet.powerset t u) : MySet.powerset (MySet.inter s t) u := by\n  sorry\n',
    solutionCode:
      'theorem stg_powerset_inter {α : Type} (s t u : MySet α) (h1 : MySet.powerset s u) (h2 : MySet.powerset t u) : MySet.powerset (MySet.inter s t) u := by\n  intro x hx\n  exact ⟨h1 x hx, h2 x hx⟩\n',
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
    allowedTactics: [
      'intro',
      'exact',
      'apply',
      'cases',
      'constructor',
      'funext',
      'propext',
      'trivial',
      'rfl',
    ],
    preludeTheorem:
      'axiom stg_powerset_inter {α : Type} (s t u : MySet α) (h1 : MySet.powerset s u) (h2 : MySet.powerset t u) : MySet.powerset (MySet.inter s t) u',
  }),
];

export const buildSetTheoryLevelPrelude = (levelSlug: string): string =>
  buildGamePrelude(SET_THEORY_BASE_PRELUDE, SET_THEORY_LEVELS, levelSlug);
