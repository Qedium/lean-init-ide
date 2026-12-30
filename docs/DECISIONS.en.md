**Read this when**: you need to understand why the current system is designed this way, or you are about to replace the underlying distribution, cache, CI or runtime architecture.
**Single source of truth**: the architecture-constraint map lives in [AGENTS.md](../AGENTS.md); concrete configuration is defined by `config/` and `.github/workflows/`.
**Maintenance boundary**: each ADR uses only three sentences for "decision / reason / forbidden alternative"; append a new number for a new major decision and never delete old ADRs casually.

[简体中文](DECISIONS.md) | English

# Architecture decision records (ADR)

## ADR-01: The browser must never request GitHub Releases directly {#adr-01}

- **Decision**: the front end, Service Worker and browser-facing docs may only fetch runtime assets through the same-origin `/cdn/` gateway or the ModelScope mirror. GitHub Releases are only an optional archive and build-time reference (browsers have no Release fallback; a pipeline without `RELEASE_TOKEN` does not affect the primary R2 source or the ModelScope mirror).
- **Reason**: GitHub Release download 302 redirect chains do not return CORS response headers, so they are always blocked under the site's mandatory `COOP + COEP (require-corp)` cross-origin isolation.
- **Forbidden alternative**: never restore a browser-facing `github` / `raw.githubusercontent.com` direct path in the front-end source selector, the `sw.ts` fallback chain or CSP `connect-src`.

## ADR-02: The ModelScope mirror uses a flat directory layout {#adr-02}

- **Decision**: the ModelScope dataset mirror (upload script maintained in [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm/blob/main/wasm-foundry/scripts/upload-modelscope.mjs) and consumed by [src/runtime/asset-sources.mjs](../src/runtime/asset-sources.mjs)) uses a flat `<prefix>/<asset.name>` layout for both base assets and extension packs, not R2's subdirectory tree.
- **Reason**: the ModelScope dataset repository is primarily pulled by a single path, and `addMirror` in `src/runtime/asset-sources.mjs` builds direct links as `${prefix}/${asset.name}`; mixing in `extensions/<id>/` subdirectories makes upload and download paths diverge and return 404.
- **Forbidden alternative**: never have the upload script write `asset.key` verbatim into multi-level `extensions/<id>/` ModelScope subdirectories while the front end still builds flat URLs.

## ADR-03: A patched wasm64 build must compile its `.olean` files from the same source tree {#adr-03}

- **Decision**: whenever the [lean4-wasm soft-fork source](https://github.com/Qedium/lean4-wasm/tree/main/src) changes signatures or exports in `.lean` kernel or tactic sources (such as `WHNF.lean` or `Simp/Main.lean`), `.olean` files must be compiled from the same patched source tree (with the same `LEAN_GITHASH` and `USE_GMP=ON`).
- **Reason**: tests have shown that after signature changes such as `simpLoop.visitPreContinue`, mixing in official unpatched `.olean` files causes link-symbol or runtime-structure mismatches.
- **Forbidden alternative**: never use `continue-on-error: true` to mask failures such as `lake exe cache get` just to skip the compile step and put unpatched `.olean` files directly into an extension pack.

## ADR-04: Keep `strict: false` on `main` and retire scheduled refresh / `check-freshness` {#adr-04}

- **Decision**: keep `main` branch protection at `strict: false`; as of 2026-12-29, the scheduled 6-hour `ci-refresh-open-prs.yml` workflow has been removed and `check-freshness` is set to `'false'` in [pr-governance.yml](../.github/workflows/pr-governance.yml). Rebase/update branches manually only when actually needed.
- **Reason**: scheduled branch refreshes and frequent freshness failures created excessive CI churn and triage overhead compared with simple domain-isolated PR checks.
- **Supersedes**: the earlier combination of `ci-refresh-open-prs.yml` + `check-freshness: 'true'`, retired during the 2026-12-29 governance cleanup.

## ADR-05: All logic files are bound by `max-lines` and the Vitest coverage allow-list {#adr-05}

- **Decision**: business, view and runtime logic files must stay modular and within controlled size limits, and must be included in `vitest.config.ts` coverage accounting; `coverage.exclude` may only keep a whitelist of pure entry points or tool configuration that cannot be unit-tested, and must not become a trash bin for avoiding tests.
- **Reason**: once thousand-line files (such as the assembly component before it was split) are excluded from coverage long-term, later AI changes can easily pile core memory/state logic into the untested zone, causing regressions without test protection.
- **Forbidden alternative**: never loosen or expand `vitest.config.ts`'s `coverage.exclude` just to make coverage thresholds pass.

## ADR-06: The default `wasm32` production engine uses the same `lean4-wasm` kernel (`-O3` + explicit stack) {#adr-06}

- **Decision**: compile the default `wasm32` and experimental `wasm64` production builds from the same soft-fork source tree in [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm), so all default users get `-O3` optimization and an explicit-stack overflow-proof kernel certified by the five-layer behavioural consistency gate plus the `leanchecker` / Rust `nanoda_bin` dual checkers.
- **Reason**: maintaining two source trees is expensive, and the five-layer gate plus two independent mathematical checkers have already verified semantic equivalence of the soft fork. Running the full `e2e:lessons` regression before launch and keeping the old `cacheKey` as a rollback path safely removes the Worker 1 MiB stack-overflow risk.
- **Forbidden alternative**: never maintain two independent Lean source patch trees long-term, or overwrite the production `cacheKey` in place without a full `e2e:lessons` regression and an old-version rollback plan.

## ADR-07: A wasm32 Mathlib tactic subset, if ever published, is constrained by a strict memory budget {#adr-07}

- **Decision**: a wasm32 Mathlib extension is not published today; if `mathlib-slice.ts` is used in `lean4-wasm` to measure the module count and decompressed size of a minimal closure such as `Mathlib.Tactic.Ring` / `Tauto`, compile 32-bit `.olean` optional extension packs only when it fits within the 1 GiB linear-memory safety budget (`<= 150–200 MB` decompressed), and enable a stricter front-end `MemoryGuard` (disabled on low-memory/mobile devices, soft reclaim at 75% free memory). Experimental wasm64 now ships full Mathlib 4 (`mathlib-full`, 10,035 modules loaded chunk-by-chunk on demand with multi-layer OOM protection), while `wasm32` remains Mathlib-free by default.
- **Reason**: wasm32 is limited by the browser's 1–2 GiB per-tab linear-memory ceiling; mounting a large pack without slicing and a hard memory guard triggers OOM tab crashes.
- **Forbidden alternative**: never package full Mathlib for `wasm32` without measuring the closure size, or bypass `MemoryGuard` to expose large extension packs on low-memory devices.

## ADR-08: Bilingual documentation naming convention and cross-repo version sync contract {#adr-08}

- **Decision**: the repository root uses `README.md` (English) and `README.zh-CN.md` (Simplified Chinese) to match GitHub's international landing default; `docs/` and `CONTRIBUTING` use unsuffixed `*.md` for Chinese and `*.en.md` for English with 1:1 parity enforced by `pnpm run verify:docs`; cross-repo runtime upgrades originate in [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm), then sync `config/lean4-*.json` here and verify the `Qedium/.github` organization profile.
- **Reason**: keeping English default at the repo root serves international first-time visitors while unsuffixed Chinese inside `docs/` keeps high-frequency maintenance friction low; locking the convention in an ADR prevents accidental renames and cross-repo version/size drift.
- **Forbidden alternative**: never rename `docs/*.md` or `README.zh-CN.md` unilaterally in a way that breaks external links or `verify:docs`, and never hand-edit Lean versions or asset sizes in docs before updating `config/lean4-*.json`.

## ADR-09: Lock Emscripten pthread pre-warmed pool to the `8 / 16` safety floor {#adr-09}

- **Decision**: `src/runtime/wasm-worker-common.ts` enforces non-overridable floor constants `SERVER_PTHREAD_POOL_FLOOR = 8` and `WORKER_PTHREAD_POOL_FLOOR = 16`. `resolveWasmPthreadPoolSize` always guarantees `--server >= 8` and `--worker >= 16` across all device tiers, iOS/non-iOS, `hardwareConcurrency` (`1..32` and `undefined`), and `wasm32`/`wasm64`, guarded by an exhaustive fail-closed unit-test matrix (#614).
- **Reason**: during #610, shrinking the pool to `4 / 10` (`2 / 8` on iOS) caused a 100% deterministic silent deadlock in wasm32 E2E on 4-vCPU CI runners (`启动与诊断` timed out at 5 min, all 4 full-lesson shards hung 15+ min) because Lean 4's `FileWorker` spawns multiple `Task.Priority.dedicated` threads beyond `-jN` compute workers. Restoring `8 / 16` immediately restored `启动与诊断` to a 1m 05s pass.
- **Forbidden alternative**: never shrink Emscripten's pre-warmed pthread pool below `8 / 16` to save memory or tune for a platform; future tuning may only adjust `-j` compute concurrency (`LEAN_NUM_THREADS`), memory ceilings, guard thresholds, or cache budgets.

## ADR-10: Adopt CalVer (calendar versioning) instead of three-part SemVer for releases {#adr-10}

- **Decision**: human-facing GitHub Releases standardize on leading-`v` CalVer with an optional compatibility/free-form suffix (`-<label>`, such as `-beta`, `-rc1`, or any valid Git tag label) so shared `v*.*.*` release triggers match uniformly—`vYYYY.MM.DD[-<label>]` (or `.1` for same-day follow-ups) for `lean-init-ide`, and `vYYYY.MM.DD-lean<upstream>[-<label>]` (for example, `v2026.12.30-lean4.36` or `v2026.12.30-lean4.36-beta`) for `lean4-wasm` and `lean-techcore` where the upstream Lean baseline matters. Package manifests (`lakefile.toml`, `package.json`, etc.) stay on standard SemVer for ecosystem tooling, while underlying CDN, R2, ModelScope mirrors, and rolling archive slots keep immutable content-hash keys (such as `w64-7e39ec3f`), maintaining three-layer human/machine decoupling.
- **Reason**: continuously deployed web IDEs and upstream-tracking Wasm runtimes do not have meaningful library-style minor-versus-patch boundaries, so forcing SemVer (`MAJOR.MINOR.PATCH`) adds arbitrary bikeshedding. CalVer sorts chronologically by default, communicates freshness at a glance, and remains compatible with package registries when leading zeros are omitted.
- **Forbidden alternative**: never reintroduce arbitrary three-part SemVer tuples (such as `v4.36.0-wasm.N`) for human-facing releases, and never replace immutable CDN/R2 content-hash cache keys with mutable date labels.
