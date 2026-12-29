# Mathlib 4 on-demand support matrix & memory budget (Wasm 64 runtime)

**Read this when**: you want to know how the experimental wasm64 runtime loads full **Mathlib 4 (10,035 modules)** on demand in the browser, what closure cost common tactics and libraries (`ring`, `linarith`, `norm_num`, `Nat.Prime`, `Real`, etc.) incur, and how the memory guard and umbrella-import limits work.
**Single source of truth**: manifest entries and hashes come from [lean4-wasm64-runtime.json](../config/lean4-wasm64-runtime.json) (extension `mathlib-full`, `mode: "on-demand"`, `cacheKey: w64-7e39ec3f` / Lean 4.36.0), dependency graph from `mathlib-ondemand-index.json.zst` (schema = 1), and pack layout from `lean-mathlib-full-64.index.json`.
**Maintenance boundary**: covers the experimental wasm64 on-demand full Mathlib 4 extension pack; the default wasm32 runtime (no Mathlib pack) and local Lake projects are out of scope.

[简体中文](MATHLIB-SUBSET.md) | English

## Bottom line

- **Full Mathlib 4 on-demand loading is live**: the experimental **wasm64** runtime ships the full `mathlib-full` extension (`mode: "on-demand"`), covering **10,035 modules / 54,816 artifact files / 130 `.pack.zst.bin` chunks** (~1.48 GiB compressed / 6.07 GiB decompressed archive in total) across `Mathlib.*`, `Batteries.*`, `Aesop.*`, `Qq.*`, `Plausible.*`, and `ProofWidgets.*`.
- **Zero default & pre-download overhead**: Mathlib is OFF by default in the editor's **Libraries** menu with zero pre-download, leaving the landing page, Proof Games, and default `wasm32` (`Init` / `Std` / `Batteries`) startup unaffected. Enabling `mathlib-full` pre-warms only the lightweight indexes (`mathlib-ondemand-index.json.zst` ~255 KiB + `lean-mathlib-full-64.index.json` ~4.85 MiB) and fetches only the chunks required by the user's top-level `import` closure at compile time.
- **Common tactics & mathematical libraries work**: `ring`, `ring_nf`, `linarith`, `nlinarith`, `norm_num`, `positivity`, `field_simp`, `aesop`, `simp_rw`, `gcongr`, `congr!`, `convert`, `split_ifs`, `@[simps]`, plus `Nat.Prime`, `Even` / `Odd`, and `Mathlib.Data.Real.Basic` all work in experimental wasm64 via specific module `import`s.
- **Browser safety boundaries (umbrella blocking & storage headroom)**: the full umbrella import `import Mathlib` is **blocked proactively** (`import Mathlib.Tactic` and targeted submodules are allowed); downloads enforce a 150 MiB OPFS free-space reserve alongside runtime device memory guards (including low-memory/mobile protection). Mathlib depends on the wasm64 `Std` pack (~334.6 MiB compressed / 1.72 GiB decompressed); default `wasm32` remains without Mathlib.

> `omega`, `grind`, `simp`, `decide`, and `rw` come from Lean core `Init`. They work directly on default `wasm32` and do not require loading Mathlib.

## On-demand loader and multi-layer memory guard

- **Direct opt-in and Quick-Fix**: in default `wasm32` mode, the Libraries menu exposes a **Mathlib (wasm64 · On-demand)** entry, and missing-module diagnostics for `import Mathlib.*` offer a one-click Quick-Fix that switches to experimental `wasm64` and enables `mathlib-full`.
- **Import-closure chunk loading (schema = 1)**: `src/runtime/mathlib-on-demand.ts` implements the upstream `Qedium/lean4-wasm` `mathlib-loader.mjs` protocol (`schema = 1`). The runtime resolves only the transitive closure of top-level user `import`s, fetches and caches only the overlapping chunks in OPFS (via `/cdn/` or ModelScope mirror), and builds a filtered `PackIndex` for zero-byte lazy MEMFS mounting.
- **Four-layer OOM protection**:
  - **Full umbrella import blocking**: immediately blocks `import Mathlib` with actionable guidance toward targeted module imports or `import Mathlib.Tactic`;
  - **OPFS storage headroom & heaviest-import attribution**: computes the minimal transitive closure and heaviest import from the 255 KiB dependency index before downloading (artificial module-count and uncompressed closure-byte caps are lifted on both mobile and desktop) while enforcing `navigator.storage.estimate()` headroom (150 MiB reserve);
  - **MEMFS stale-mount purge (cross-browser)**: when the user switches or removes Mathlib imports, recycles the worker to flush old MEMFS mounts while keeping OPFS disk chunks cached (works without Chromium-only `measureUserAgentSpecificMemory()`);
  - **90% hard-limit attribution**: the wasm64 guard ceiling is tiered by device (desktop `standard` 8 GiB / 8,192 MiB; low-memory/mobile `low` conservative 2.5 GiB / 2,560 MiB); while Mathlib is active, warning / soft-recycle / hard-limit ratios tighten to `75% / 83% / 90%` (20s idle soft recycle), stopping safely before tab OOM, attributing the likely heavy `import`, and presenting a **Release libraries & restart** banner.

## Coverage & browser boundaries

| Scope | Overview | Covered (via specific `import`) | Browser limits / not provided |
| --- | --- | --- | --- |
| Core Mathlib | Full Mathlib 4 (10,035 modules) | `Mathlib.Data.*`, `Mathlib.Algebra.*`, `Mathlib.Analysis.*`, `Mathlib.Topology.*`, `Mathlib.NumberTheory.*`, `Mathlib.Order.*`, `Mathlib.Combinatorics.*`, etc. | Full umbrella `import Mathlib` is blocked by the memory guard |
| Automation & tactics | Loaded on demand per module or via `import Mathlib.Tactic` | `ring`, `ring_nf`, `linarith`, `nlinarith`, `norm_num`, `positivity`, `field_simp`, `aesop`, `simp_rw`, `gcongr`, `congr!`, `convert`, `split_ifs`, `@[simps]` | `polyrith` requires an external cloud Sage server |
| Companion libraries | Resolved in the same `mathlib-full` index | `Batteries.*`, `Aesop.*`, `Qq.*`, `Plausible.*`, `ProofWidgets.*`, `ImportGraph.*` | No separate wasm64 Batteries button; importable once Mathlib is enabled |
| Runtime & device limits | Opt-in, chunk-selective | `wasm64` + `Std` + `mathlib-full` (downloads only closure chunks, cached in OPFS) | No Mathlib pack on `wasm32`; enforces 150 MiB OPFS headroom and runtime low-memory device guards |

## Measured closure costs for common modules & tactics

Measured directly from the published `mathlib-ondemand-index.json.zst` and `lean-mathlib-full-64.index.json` (excluding the one-time cached `Std` base pack):

| Target module / tactic | Transitive modules | Uncompressed closure | Chunks fetched (of 130) | Compressed download | Recommended tier |
| --- | --- | --- | --- | --- | --- |
| `Mathlib.Data.Set.Defs` + `Mathlib.Tactic.SimpRw` (`Set` / `simp_rw`) | 131 | 139.2 MiB | 18 | 168.5 MiB | Mobile & Desktop |
| `Aesop` (`aesop`) | 167 | 114.7 MiB | 5 | 47.4 MiB | Mobile & Desktop |
| `Mathlib.Data.Nat.Prime.Basic` (`Nat.Prime`) | 630 | 512.4 MiB | 36 | 372.1 MiB | Desktop (`standard`) |
| `Mathlib.Tactic.Ring` (`ring` / `ring_nf`) | 761 | 596.6 MiB | 39 | 405.6 MiB | Desktop (`standard`) |
| `Mathlib.Tactic.FieldSimp` (`field_simp`) | 756 | 600.8 MiB | 40 | 417.6 MiB | Desktop (`standard`) |
| `Mathlib.Data.Real.Basic` (Cauchy reals `ℝ`) | 814 | 618.1 MiB | 40 | 417.8 MiB | Desktop (`standard`) |
| `Mathlib.Tactic.NormNum` (`norm_num`) | 829 | 634.0 MiB | 39 | 405.6 MiB | Desktop (`standard`) |
| `Mathlib.Tactic.Linarith` (`linarith` / `nlinarith`) | 851 | 662.0 MiB | 40 | 416.1 MiB | Desktop (`standard`) |
| `Mathlib.Tactic.Positivity` (`positivity`) | 943 | 704.7 MiB | 41 | 429.4 MiB | Desktop (`standard`) |

> Downloaded chunks stay cached in browser OPFS, so combining or switching Mathlib modules fetches only uncached delta chunks.

## Mathlib names mentioned in the lessons

| Name | Available online | Entry point / notes |
| --- | --- | --- |
| `List.Perm` / `Nat.gcd_dvd_left` / `Nat.dvd_gcd` | ✅ (default `wasm32`) | Built into Lean core `Init`; no Mathlib needed |
| `Set` / `Function.Injective` / `Order` | ✅ (`wasm64` on-demand) | `Mathlib.Data.Set.Defs`, `Mathlib.Logic.Function.Basic`, `Mathlib.Order.Basic` |
| `Nat.Prime` | ✅ (`wasm64` on-demand) | `Mathlib.Data.Nat.Prime.Basic` (or targeted submodules) |
| `Even` / `Odd` | ✅ (`wasm64` on-demand) | `Mathlib.Algebra.Ring.Parity` |
| `ring` / `linarith` / `norm_num` / `positivity` / `field_simp` / `aesop` | ✅ (`wasm64` on-demand) | Import the corresponding `Mathlib.Tactic.*` or `Aesop` module |
| `import Mathlib` | ⛔ (budget blocked) | Full umbrella import exceeds browser safety limits; import specific modules or `import Mathlib.Tactic` instead |

## How to verify

The manifest, dependency index, and pack index correspond one-to-one (identical SHA-256 on both R2 `/cdn/` and the ModelScope mirror). Inspect `mathlib-ondemand-index.json.zst` directly to verify module counts and stats:

```bash
curl -sSL \
  https://modelscope.cn/datasets/HQZMSu/lean4-assets/resolve/master/wasm-lean4/4.36.0-wasm64/mathlib-ondemand-index.json.zst |
  node -e '
    const zlib = require("node:zlib");
    const chunks = [];
    process.stdin.on("data", (c) => chunks.push(c)).on("end", () => {
      const idx = JSON.parse(zlib.zstdDecompressSync(Buffer.concat(chunks)).toString("utf8"));
      console.log({ schema: idx.schema, modules: Object.keys(idx.modules).length, stats: idx.stats });
    });
  '
```

After updating the Mathlib extension in [lean4-wasm64-runtime.json](../config/lean4-wasm64-runtime.json), sync both this page and the in-app reference matrix, then run `pnpm run verify:manifest` and `pnpm run verify:docs`.
