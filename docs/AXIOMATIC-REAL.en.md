# Axiomatic Real teaching module (Axiomatic ℝ)

**Read this when** you want to teach complete ordered fields, absolute value, suprema and ε-δ limits on the default wasm32 runtime with zero extra downloads, or you need to know how this teaching `ℝ` differs from Mathlib's construction.
**Single source of truth**: the module lives in `lean/AxiomaticReal.lean`; runtime size and wasm64 Mathlib 4 closure costs live in [MATHLIB-SUBSET](MATHLIB-SUBSET.en.md).
**Maintenance boundary**: this module only depends on Lean 4.36.0 `Init`. It is not part of the site frontend build and is not a Mathlib replacement; compiling `.olean` files and publishing assets belongs to [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm).

[简体中文](AXIOMATIC-REAL.md) | English

## Why it exists

`Mathlib.Data.Real.Basic` builds `ℝ` from Cauchy sequences of rationals, and its transitive
dependency graph is enormous: even with on-demand chunk loading in experimental wasm64 full
Mathlib 4 (`mathlib-full`), the transitive closure of `Mathlib.Data.Real.Basic` alone spans
**814 modules / 618 MiB decompressed (~418 MiB of compressed chunks)** on top of the ~335 MiB
`Std` pack. Secondary-school and first-year calculus only need the axiom layer: `ℝ` is a
complete ordered field.

The teaching module abstracts the construction away and keeps only:

- arithmetic: `+`, `-`, `*`, `/`, `⁻¹`, `0`, `1`;
- order and absolute value: `<`, `≤`, `|·|` (written `abs` in source);
- completeness: `sSup` plus "the supremum is the least upper bound";
- the Archimedean property and its reciprocal form;
- a small set of `simp` lemmas, the triangle inequality and ε-δ limit templates.

Because it only imports `Init`, the default wasm32 runtime needs no Std, Batteries or
Mathlib pack to start an analysis lesson.

## Module layout

| Group | Contents |
| --- | --- |
| Carriers | `Real`, `add` / `neg` / `mul` / `inv` / `sub` / `div`, `zero` / `one`, `abs`, `lt` / `le`, `sSup`, `natCast` |
| Field axioms | commutativity, associativity, identities, additive inverses, distributivity, `mul_inv_cancel`, `zero_ne_one` |
| Order axioms | reflexivity, transitivity, antisymmetry, trichotomy, order preservation under addition, positivity of products, `0 < 1` |
| Absolute value | `abs_nonneg`, `abs_of_nonneg`, `abs_of_neg`, `abs_add`, `abs_le`, and friends |
| Completeness | `sSup_upper`, `sSup_least` |
| Archimedean | `archimedean`, `exists_inv_lt_of_pos` |
| Limits | the ε-δ definition of `TendsTo`, `tendsTo_const`, `tendsTo_id`, addition/constant-multiple templates |

## Usage

Put `lean/AxiomaticReal.lean` on the Lean search path, then:

```lean
import AxiomaticReal
open Qedium.Real

-- simp lemmas provided by the field axioms
example (x : ℝ) : x + 0 = x := add_zero x
example (x : ℝ) : x - x = 0 := sub_self x
example (x : ℝ) : abs (-x) = abs x := abs_neg x

-- completeness: the supremum is the least upper bound
example (p : ℝ → Prop) (b : ℝ) (hb : ∀ x, p x → x ≤ b) : sSup p ≤ b :=
  sSup_least hb

-- ε-δ: the limit of a constant function
example (c a : ℝ) : TendsTo (fun _ => c) a c := tendsTo_const c a
```

## Boundary with Mathlib

| Capability | Teaching `ℝ` | `Mathlib.Data.Real.Basic` |
| --- | --- | --- |
| Complete ordered field axioms | ✅ assumed directly | ✅ proved from Cauchy sequences |
| Construction details (Cauchy sequences, quotients, truncation) | ❌ intentionally omitted | ✅ |
| `simp` lemmas, triangle inequality, ε-δ templates | ✅ minimal teaching set | ✅ full analysis library |
| Extra download | 0 (only `Init`) | ~418 MiB chunks on wasm64 (+ ~335 MiB `Std`) |
| Best for | secondary school / first-year calculus, limits | full mathematical formalisation |

The `axiom`s here are **teaching assumptions**, not theorems derived from a smaller axiom
set. They are ideal for explaining what a complete ordered field implies, and unsuitable as
a foundation for research or industrial formalisation.

## Compatibility

- Target: Lean **4.36.0**, matching the site's wasm32 / wasm64 runtimes.
- Depends only on `Init`; no Mathlib-only tactics (`ring`, `linarith`, `norm_num`, …).
- To `import` it in the browser, compile and publish the corresponding `.olean` in the
  wasm32 asset tree of [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm); this
  repository only owns the source module and teaching documentation.
