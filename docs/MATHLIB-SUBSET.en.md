# Mathlib teaching subset support matrix (Wasm 64 runtime)

**Read this when**: you want to know what the "Mathlib teaching subset" loaded by the wasm64 runtime actually contains, which modules you can `import`, and which common tactics and math libraries are unavailable.
**Single source of truth**: this snapshot comes from `lean-mathlib-64.index.json` referenced by [lean4-wasm64-runtime.json](../config/lean4-wasm64-runtime.json), pinned to `cacheKey: w64-eabd1224` / Lean 4.36.0.
**Maintenance boundary**: this page only covers the experimental wasm64 Mathlib extension pack; wasm32, full Mathlib and local Lake projects are out of scope.

[简体中文](MATHLIB-SUBSET.md) | English

## Bottom line

- The extension can only be loaded manually in the **experimental wasm64** runtime; wasm32 has no Mathlib pack.
- It is a **build dependency closure of 189 `.olean` modules**, not full Mathlib, and not a Mathlib you can use directly for mathematics.
- There is no `import Mathlib` or `import Mathlib.Tactic` umbrella module; import specific modules instead.
- What works: **basic definitions, tactic infrastructure and metaprogramming utilities** such as the `Set` type, basic `Order` lemmas, `simp_rw`, `gcongr`, `congr!`, `convert`, `split_ifs` and `simps`.
- What does not work: **almost all mathematical content** and common automation tactics such as `ring`, `ring_nf`, `linarith`, `nlinarith`, `norm_num`, `positivity`, `field_simp`, `aesop`, `exact_mod_cast`, `polyrith`, plus Mathlib names like `Nat.Prime`, `Even` / `Odd`.
- Cost: the Mathlib pack is about **33.2 MiB compressed / 182.2 MiB decompressed**, but it depends on the Std pack (about 334.6 MiB compressed / 1.72 GiB decompressed), for roughly **368 MiB of downloads and 1.90 GiB of memory** in total.

> `omega`, `grind`, `simp`, `decide` and `rw` come from Init. They are independent of this subset and do not require loading Mathlib.

## On-demand loader and memory guard

- **Zero default overhead**: Mathlib is opt-in (default OFF) in the editor's **Libraries** menu with zero pre-download, keeping landing page, Natural Number Game, and standard `Init` / `Std` / `Batteries` startup completely unaffected.
- **Direct opt-in and Quick-Fix**: In default `wasm32` mode, the Libraries menu exposes a **Mathlib (wasm64 · On-demand)** entry, and missing-module diagnostics for `import Mathlib.*` offer a one-click Quick-Fix that switches to experimental `wasm64` and enables the best published Mathlib pack.
- **Import-closure chunk loading (schema = 1)**: `src/mathlib-on-demand.ts` implements the upstream `Qedium/lean4-wasm` `mathlib-loader.mjs` protocol (`schema = 1`). When a manifest extension declares `mode: "on-demand"` and `depIndexAsset`, the runtime resolves only the transitive closure of top-level user `import`s, fetches and caches only the overlapping chunks in OPFS, and builds a filtered `PackIndex` for zero-byte lazy MEMFS mounting.
- **Multi-layer OOM protection**:
  - **Umbrella import blocking**: immediately blocks `import Mathlib` and `import Mathlib.Tactic` with actionable guidance toward targeted module imports;
  - **Pre-load device-tier & storage budgets**: computes exact closure module count and uncompressed bytes from the 239 KiB index before downloading/decompressing, enforcing mobile (`low`, ≤ 300 MiB) and desktop (`standard`, ≤ 1,200 MiB) caps plus `navigator.storage.estimate()` headroom and naming the heaviest import;
  - **MEMFS stale-mount purge (cross-browser)**: when the user switches or removes Mathlib imports, recycles the worker to flush old MEMFS mounts while keeping OPFS disk chunks cached (works without Chromium-only `measureUserAgentSpecificMemory()`);
  - **90% hard-limit attribution**: while Mathlib is active, lowers warning / soft-recycle / hard-limit ratios to `75% / 83% / 90%`, stopping safely before tab OOM, attributing the likely heavy `import`, and presenting a **Release libraries & restart** banner.
- **Current R2 asset status**: Production R2 currently serves the 189-module teaching subset (`mathlib`). Once the built `mathlib-core-tactics` and `mathlib-full` (10,035-module) archives from `Qedium/lean4-wasm` are published to R2 and registered in [lean4-wasm64-runtime.json](../config/lean4-wasm64-runtime.json), full chunk-selective on-demand loading activates automatically with no further frontend changes.

## Support matrix

| Scope | Count | Included (importable) | Not included |
| --- | --- | --- | --- |
| Basic definitions | 19 | `Mathlib.Data.Set.Defs`, `Mathlib.Data.Subtype`, `Mathlib.Order.Basic`, `Mathlib.Logic.Function.Basic`, `Mathlib.Basic.*` | Full math libraries such as `Mathlib.Algebra.*`, `Mathlib.Analysis.*`, `Mathlib.Topology.*`, `Mathlib.NumberTheory.*`, `Mathlib.Combinatorics.*` |
| Tactic infrastructure | 61 | `simp_rw`, `gcongr`, `congr!`, `convert`, `split_ifs`, `@[simps]`, `inhabit`, `extract_goal`, `hint`, `to_dual`, linters and `translate` tooling | `ring`, `linarith`, `nlinarith`, `norm_num`, `positivity`, `field_simp`, `aesop`, `exact_mod_cast` |
| Metaprogramming and utilities | 29 | `Mathlib.Lean.Expr.Basic`, `Mathlib.Lean.Meta.Simp`, `Mathlib.Lean.PrettyPrinter.Delaborator`, `Mathlib.Util.CodeActions`, `Qq.*` | The full Mathlib metaprogramming / tactic ecosystem |
| Batteries subset | 35 | `Batteries.Data.Except`, `Batteries.Data.MLList.Basic`, `Batteries.Tactic.Trans`, `Batteries.Tactic.Lint.*` | Full Batteries; wasm64 has no separate Batteries extension pack |
| Build-tool closure | 45 | `ImportGraph.*`, `LeanExport.*`, `LakeMain`, `Leanc`, `LeanIR`, `LeanChecker` | Not a user-facing API; shipped as part of the Mathlib pack |
| Load conditions | — | wasm64 + Std + Mathlib | wasm32; `import Mathlib`; `import Mathlib.Tactic` |

## Tactics and commands available in the Wasm 64 runtime

| Name | Module |
| --- | --- |
| `simp_rw` | `Mathlib.Tactic.SimpRw` |
| `gcongr` | `Mathlib.Tactic.GCongr` |
| `congr!` | `Mathlib.Tactic.CongrExclamation` |
| `convert` / `convert!` | `Mathlib.Tactic.Convert` |
| `split_ifs` | `Mathlib.Tactic.SplitIfs` |
| `@[simps]` | `Mathlib.Tactic.Simps` |
| `inhabit` | `Mathlib.Tactic.Inhabit` |
| `extract_goal` | `Mathlib.Tactic.ExtractGoal` |
| `hint` | `Mathlib.Tactic.Hint` |
| `to_dual` attribute | `Mathlib.Tactic.ToDual` |
| `Type*` / `Sort*` | `Mathlib.Tactic.TypeStar` |
| `lemma` command | `Mathlib.Tactic.Lemma` |
| `push` attribute | `Mathlib.Tactic.Push.Attr` |
| Set notation such as `⊆` / `⊂` / `⊇` / `⊃` / `∪` / `∩` | `Mathlib.Tactic.SetNotationForOrder` |

### Common tactics not provided by the Wasm 64 runtime

The following tactics exist in full Mathlib or other extensions, but are **not shipped with the Wasm 64 Mathlib teaching subset**:

```text
ring
ring_nf
linarith
nlinarith
norm_num
positivity
field_simp
aesop
exact_mod_cast
polyrith
```

`omega`, `grind`, `simp`, `decide` and `rw` come from Init. They are not part of the Wasm 64 Mathlib subset and do not require loading Mathlib.

## Mathlib names used in the lessons: available in the subset?

| Name | In subset | Notes |
| --- | --- | --- |
| `Set` | ✅ | `Mathlib.Data.Set.Defs` provides the type and basic instances; most set lemmas are absent |
| `Function.Injective` | ✅ | Shipped with Lean / Std and `Mathlib.Logic.Function.*` |
| Basic `Order` lemmas | ✅ | Partially provided by `Mathlib.Order.Basic` |
| `List.Perm` | ✅ | Built into Lean core `Init`; does not depend on the Mathlib subset |
| `Nat.gcd_dvd_left` / `Nat.dvd_gcd` | ✅ | Built into Lean core `Init`; does not depend on the Mathlib subset |
| `Nat.Prime` | ❌ | Requires full Mathlib's `Mathlib.Data.Nat.Prime.*` |
| `Even` / `Odd` | ❌ | `Mathlib.Algebra.Parity` is not included |
| `ring` / `linarith` / `norm_num` | ❌ | Common automation tactics are not included |

`List.Perm` and `Nat.gcd_dvd_left` come from Init and work without loading Mathlib; names that genuinely require full Mathlib include `Nat.Prime` and `Even` / `Odd`.

## Full module list (189 `.olean` files)

### Mathlib basic definitions (19)

```text
Mathlib.Basic.ExistsUnique
Mathlib.Basic.IsEmpty.Defs
Mathlib.Basic.Logic.Basic
Mathlib.Basic.Nonempty
Mathlib.Basic.Nontrivial.Defs
Mathlib.Data.Nat.Notation
Mathlib.Data.Ordering.Basic
Mathlib.Data.Set.Defs
Mathlib.Data.String.Defs
Mathlib.Data.Subtype
Mathlib.Init
Mathlib.Logic.Function.Basic
Mathlib.Logic.Function.Defs
Mathlib.Order.Basic
Mathlib.Order.Defs.LinearOrder
Mathlib.Order.Defs.PartialOrder
Mathlib.Order.Defs.Prop
Mathlib.Order.Defs.Unbundled
Mathlib.Order.Notation
```

### Mathlib tactic infrastructure (61)

```text
Mathlib.Tactic.AdaptationNote
Mathlib.Tactic.Attr.Register
Mathlib.Tactic.Basic
Mathlib.Tactic.CongrExclamation
Mathlib.Tactic.Convert
Mathlib.Tactic.Core
Mathlib.Tactic.DeclarationNames
Mathlib.Tactic.Eqns
Mathlib.Tactic.ExtendDoc
Mathlib.Tactic.ExtractGoal
Mathlib.Tactic.FastInstance
Mathlib.Tactic.GCongr
Mathlib.Tactic.GCongr.Core
Mathlib.Tactic.GCongr.ForwardAttr
Mathlib.Tactic.Hint
Mathlib.Tactic.Inhabit
Mathlib.Tactic.Lemma
Mathlib.Tactic.Linter.DeclType
Mathlib.Tactic.Linter.DeprecatedSyntaxLinter
Mathlib.Tactic.Linter.DirectoryDependency
Mathlib.Tactic.Linter.DocPrime
Mathlib.Tactic.Linter.DocString
Mathlib.Tactic.Linter.EmptyLine
Mathlib.Tactic.Linter.FlexibleLinter
Mathlib.Tactic.Linter.HashCommandLinter
Mathlib.Tactic.Linter.HaveILetI
Mathlib.Tactic.Linter.Header
Mathlib.Tactic.Linter.InternalConstructor
Mathlib.Tactic.Linter.Lint
Mathlib.Tactic.Linter.Multigoal
Mathlib.Tactic.Linter.OverlappingInstances
Mathlib.Tactic.Linter.PrivateModule
Mathlib.Tactic.Linter.Style
Mathlib.Tactic.Linter.SyntaxBased
Mathlib.Tactic.Linter.TacticDocumentation
Mathlib.Tactic.Linter.UnusedInstancesInType
Mathlib.Tactic.Linter.UnusedTactic
Mathlib.Tactic.Linter.Whitespace
Mathlib.Tactic.MinImports
Mathlib.Tactic.PPWithUniv
Mathlib.Tactic.Push.Attr
Mathlib.Tactic.Relation.Rfl
Mathlib.Tactic.SetNotationForOrder
Mathlib.Tactic.SimpRw
Mathlib.Tactic.Simps
Mathlib.Tactic.Simps.Basic
Mathlib.Tactic.Simps.NotationClass
Mathlib.Tactic.SplitIfs
Mathlib.Tactic.Spread
Mathlib.Tactic.TacticAnalysis
Mathlib.Tactic.TacticAnalysis.Declarations
Mathlib.Tactic.ToDual
Mathlib.Tactic.Translate.Attributes
Mathlib.Tactic.Translate.Core
Mathlib.Tactic.Translate.Expr
Mathlib.Tactic.Translate.GuessName
Mathlib.Tactic.Translate.Reorder
Mathlib.Tactic.Translate.TagUnfoldBoundary
Mathlib.Tactic.Translate.ToDual
Mathlib.Tactic.Translate.UnfoldBoundary
Mathlib.Tactic.TypeStar
```

### Mathlib metaprogramming helpers (10)

```text
Mathlib.Lean.ContextInfo
Mathlib.Lean.Elab.InfoTree
Mathlib.Lean.Elab.Tactic.Meta
Mathlib.Lean.Environment
Mathlib.Lean.Expr.Basic
Mathlib.Lean.Linter
Mathlib.Lean.Meta.CongrTheorems
Mathlib.Lean.Meta.Simp
Mathlib.Lean.Name
Mathlib.Lean.PrettyPrinter.Delaborator
```

### Mathlib utilities (5)

```text
Mathlib.Util.AddRelatedDecl
Mathlib.Util.CodeActions
Mathlib.Util.CodeActions.BinderPlicity
Mathlib.Util.ParseCommand
Mathlib.Util.VersoRoles
```

### Batteries subset (35)

```text
Batteries.Classes.Order
Batteries.CodeAction.Deprecated
Batteries.Control.AlternativeMonad
Batteries.Control.Lemmas
Batteries.Control.Nondet.Basic
Batteries.Data.Except
Batteries.Data.MLList.Basic
Batteries.Lean.AttributeExtra
Batteries.Lean.Except
Batteries.Lean.Expr
Batteries.Lean.Meta.Inaccessible
Batteries.Lean.NameMapAttribute
Batteries.Lean.Position
Batteries.Lean.TagAttribute
Batteries.Linter
Batteries.Linter.UnnecessarySeqFocus
Batteries.Linter.UnreachableTactic
Batteries.Logic
Batteries.Tactic.Alias
Batteries.Tactic.Basic
Batteries.Tactic.Exact
Batteries.Tactic.HelpCmd
Batteries.Tactic.Init
Batteries.Tactic.Lint
Batteries.Tactic.Lint.Basic
Batteries.Tactic.Lint.Frontend
Batteries.Tactic.Lint.Misc
Batteries.Tactic.Lint.Simp
Batteries.Tactic.Lint.TypeClass
Batteries.Tactic.SeqFocus
Batteries.Tactic.Trans
Batteries.Tactic.Unreachable
Batteries.Util.ExtendedBinder
Batteries.Util.LibraryNote
Batteries.Util.ProofWanted
```

### Qq (14)

```text
Qq
Qq.AssertInstancesCommute
Qq.Commands
Qq.Delab
Qq.ForLean.Do
Qq.ForLean.ReduceEval
Qq.ForLean.ToExpr
Qq.Macro
Qq.Match
Qq.MatchImpl
Qq.MetaM
Qq.Simp
Qq.SortLocalDecls
Qq.Typ
```

### Build-tool closure (45)

```text
ImportGraph.Graph.TransitiveClosure
ImportGraph.Imports.FromSource
ImportGraph.Imports.ImportGraph
ImportGraph.Imports.Pretty
ImportGraph.Imports.Redundant
ImportGraph.Imports.RequiredModules
ImportGraph.Lean.EnvExtension
ImportGraph.Lean.Environment
ImportGraph.Lean.Json
ImportGraph.Lean.List
ImportGraph.Lean.MessageData
ImportGraph.Lean.PHashSet
ImportGraph.Lean.Syntax
ImportGraph.Shake.Algebra
ImportGraph.Shake.Basic
ImportGraph.Shake.Core
ImportGraph.Shake.DeclNeeds
ImportGraph.Shake.EnvExtension
ImportGraph.Shake.Environment
ImportGraph.Shake.Workspace
ImportGraph.Tools
ImportGraph.Tools.FindHome
ImportGraph.Tools.ImportDiff
ImportGraph.Tools.MinImports
ImportGraph.Tools.NormImports
ImportGraph.Tools.RedundantImports
ImportGraph.Tools.ShowImports
ImportGraph.Util.Modules
ImportGraph.Widget.Collapsible
ImportGraph.Widget.Copy
ImportGraph.Widget.GoToModule
ImportGraph.WorkspaceModel.Base
ImportGraph.WorkspaceModel.Build
ImportGraph.WorkspaceModel.Model
ImportGraph.WorkspaceModel.Summary
ImportGraph.WorkspaceModel.Summary.Cache
ImportGraph.WorkspaceModel.Summary.Core
ImportGraph.WorkspaceModel.Summary.Get
LakeMain
LeanChecker
LeanExport
LeanExport.Basic
LeanExport.Parse
LeanIR
Leanc
```

## How to verify

The index file matches the runtime manifest one-to-one. Download it and count `.olean` files to reproduce this table:

```bash
curl -sSL \
  https://github.com/Qedium/lean4-wasm/releases/download/runtime-v4.36.0-wasm64/lean-mathlib-64.index.json |
  node -e '
    let raw = "";
    process.stdin.on("data", (chunk) => (raw += chunk)).on("end", () => {
      const files = JSON.parse(raw).files.map((item) => item.path);
      const modules = files.filter((path) => path.endsWith(".olean")).sort();
      console.log(`${modules.length} modules`);
      console.log(modules.join("\n"));
    });
  '
```

After bumping `cacheKey` in [lean4-wasm64-runtime.json](../config/lean4-wasm64-runtime.json), regenerate and sync both this page and the support matrix on the reference page.
