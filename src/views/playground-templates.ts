import type { LocalizedText } from '../challenges/challenges';
import type { RuntimeExtensionId } from '../runtime/runtime-extensions';

export type PlaygroundTemplate = {
  readonly id: 'init-real' | 'axiomatic-real' | 'std-batteries' | 'omega-init' | 'mathlib-tactics';
  readonly title: LocalizedText;
  readonly badge: string;
  readonly summary: LocalizedText;
  readonly requiredExtension?: RuntimeExtensionId;
  readonly code: LocalizedText;
};

/**
 * Playground 一键示例模板：
 * - `init-real` 演示 wasm32 按需扩展 `InitReal`（约 0.5 MiB 按需分片）；
 * - `axiomatic-real` / `omega-init` 仅依赖内置 Init，在默认 wasm32 下零额外下载即开即跑；
 * - `std-batteries` 演示 Std/Batteries 扩展库；
 * - `mathlib-tactics` 演示 wasm64 Mathlib 4 的 `ring` / `linarith` / `omega` 经典策略。
 */
export const PLAYGROUND_TEMPLATES: readonly PlaygroundTemplate[] = [
  {
    id: 'init-real',
    title: { zh: 'InitReal 实数（按需）', en: 'InitReal Reals (On-Demand)' },
    badge: 'wasm32 · InitReal',
    summary: {
      zh: '按需挂载 wasm32 InitReal 扩展包（~0.5 MiB），在默认运行时体验实数结构。',
      en: 'Loads the on-demand wasm32 InitReal pack (~0.5 MiB) for real-number definitions.',
    },
    requiredExtension: 'init-real',
    code: {
      zh: `import InitReal

-- InitReal：wasm32 按需扩展包（~0.5 MiB），无需切到 wasm64 即可导入
#check @InitReal
`,
      en: `import InitReal

-- InitReal: on-demand wasm32 extension pack (~0.5 MiB), no wasm64 switch required
#check @InitReal
`,
    },
  },
  {
    id: 'axiomatic-real',
    title: { zh: 'AxiomaticReal（ε-δ 极限）', en: 'AxiomaticReal (ε-δ Limit)' },
    badge: 'wasm32 · Init',
    summary: {
      zh: '零下载纯 Init 公理化实数域与常数列 ε-δ 极限证明。',
      en: 'Zero-download pure Init axiomatic reals and constant-sequence ε-δ limit proof.',
    },
    code: {
      zh: `-- AxiomaticReal：纯 Init 零下载，在默认 wasm32 下即可体验 ε-δ 极限证明
structure AxiomaticReal (R : Type) where
  zero : R
  sub : R → R → R
  abs : R → R
  lt : R → R → Prop
  sub_self : ∀ x, sub x x = zero
  abs_zero : abs zero = zero

def TendsTo {R : Type} (ax : AxiomaticReal R) (a : Nat → R) (L : R) : Prop :=
  ∀ ε, ax.lt ax.zero ε → ∃ N : Nat, ∀ n, N ≤ n → ax.lt (ax.abs (ax.sub (a n) L)) ε

theorem tendsTo_const {R : Type} (ax : AxiomaticReal R) (c : R) :
    TendsTo ax (fun _ => c) c := by
  intro ε hε
  refine ⟨0, fun _ _ => ?_⟩
  rw [ax.sub_self, ax.abs_zero]
  exact hε
`,
      en: `-- AxiomaticReal: zero-download pure Init ε-δ limit proof on default wasm32
structure AxiomaticReal (R : Type) where
  zero : R
  sub : R → R → R
  abs : R → R
  lt : R → R → Prop
  sub_self : ∀ x, sub x x = zero
  abs_zero : abs zero = zero

def TendsTo {R : Type} (ax : AxiomaticReal R) (a : Nat → R) (L : R) : Prop :=
  ∀ ε, ax.lt ax.zero ε → ∃ N : Nat, ∀ n, N ≤ n → ax.lt (ax.abs (ax.sub (a n) L)) ε

theorem tendsTo_const {R : Type} (ax : AxiomaticReal R) (c : R) :
    TendsTo ax (fun _ => c) c := by
  intro ε hε
  refine ⟨0, fun _ _ => ?_⟩
  rw [ax.sub_self, ax.abs_zero]
  exact hε
`,
    },
  },
  {
    id: 'std-batteries',
    title: { zh: 'Std / Batteries 数据结构', en: 'Std / Batteries Data Structures' },
    badge: 'Std · wasm32',
    summary: {
      zh: '加载 Std.Data.HashMap 并结合 #eval 与数组边界定理。',
      en: 'Uses Std.Data.HashMap with #eval and array length reasoning.',
    },
    requiredExtension: 'std',
    code: {
      zh: `import Std.Data.HashMap

def scoreBoard : Std.HashMap String Nat :=
  ({} : Std.HashMap String Nat)
    |>.insert "Euler" 98
    |>.insert "Noether" 100

#eval scoreBoard.getD "Noether" 0

theorem list_append_len {α : Type} (xs ys : List α) :
    (xs ++ ys).length = xs.length + ys.length := by
  simp
`,
      en: `import Std.Data.HashMap

def scoreBoard : Std.HashMap String Nat :=
  ({} : Std.HashMap String Nat)
    |>.insert "Euler" 98
    |>.insert "Noether" 100

#eval scoreBoard.getD "Noether" 0

theorem list_append_len {α : Type} (xs ys : List α) :
    (xs ++ ys).length = xs.length + ys.length := by
  simp
`,
    },
  },
  {
    id: 'omega-init',
    title: { zh: 'omega 整数线性算术', en: 'omega Linear Arithmetic' },
    badge: 'wasm32 · omega',
    summary: {
      zh: '使用 Lean 4 内置 omega 一键自动判定自然数与整数线性不等式。',
      en: 'Solve Nat/Int linear arithmetic goals with built-in omega on wasm32.',
    },
    code: {
      zh: `-- 内置 omega：无需额外扩展包即可求解自然数与整数线性不等式
theorem nat_split_bound (a b : Nat) (h : a + b ≥ 10) : a ≥ 5 ∨ b ≥ 5 := by
  omega

theorem int_squeeze (x y : Int) (h1 : x ≤ y) (h2 : y ≤ x) : x = y := by
  omega
`,
      en: `-- Built-in omega: solves Nat/Int linear arithmetic with zero extra downloads
theorem nat_split_bound (a b : Nat) (h : a + b ≥ 10) : a ≥ 5 ∨ b ≥ 5 := by
  omega

theorem int_squeeze (x y : Int) (h1 : x ≤ y) (h2 : y ≤ x) : x = y := by
  omega
`,
    },
  },
  {
    id: 'mathlib-tactics',
    title: { zh: 'Mathlib：ring / linarith / omega', en: 'Mathlib: ring / linarith / omega' },
    badge: 'wasm64 · Mathlib',
    summary: {
      zh: '体验 wasm64 按需 Mathlib 4 的 ring 多项式恒等式与 linarith 线性不等式。',
      en: 'Try ring polynomial identities and linarith/omega with on-demand wasm64 Mathlib 4.',
    },
    requiredExtension: 'mathlib',
    code: {
      zh: `import Mathlib.Tactic.Ring
import Mathlib.Tactic.Linarith

-- 多项式恒等式：ring 一步展开归约
example (a b : Int) : (a + b) ^ 2 = a ^ 2 + 2 * a * b + b ^ 2 := by
  ring

-- 线性不等式推理：linarith 自动组合假设
example (x y z : Int) (h1 : x ≤ y) (h2 : y < z) : x < z := by
  linarith

-- 整数线性算术：omega
example (n : Nat) (h : n > 0) : 2 * n ≥ n + 1 := by
  omega
`,
      en: `import Mathlib.Tactic.Ring
import Mathlib.Tactic.Linarith

-- Polynomial identity solved in one step by ring
example (a b : Int) : (a + b) ^ 2 = a ^ 2 + 2 * a * b + b ^ 2 := by
  ring

-- Linear inequality reasoning with linarith
example (x y z : Int) (h1 : x ≤ y) (h2 : y < z) : x < z := by
  linarith

-- Integer/Nat linear arithmetic with omega
example (n : Nat) (h : n > 0) : 2 * n ≥ n + 1 := by
  omega
`,
    },
  },
];
