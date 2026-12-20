**Read this when**: you are setting up a local environment, working on the self-built wasm32/wasm64 runtime, checking local quality-gate commands, or troubleshooting release rules.
**Single source of truth**: script command definitions live in [package.json](../package.json); the CI tier matrix lives in [CI.md](CI.en.md).
**Maintenance boundary**: this document does not duplicate the CI tier table; for lesson authoring details read [src/i18n/AGENTS.md](../src/i18n/AGENTS.md), and for script conventions read [scripts/AGENTS.md](../scripts/AGENTS.md).

[简体中文](DEVELOPMENT.md) | English

# Local development

For project positioning see the [README](../README.md); for the distribution chain see
[ARCHITECTURE](ARCHITECTURE.en.md); for deployment and operations see [OPERATIONS](OPERATIONS.en.md);
for the CI workflow map see [CI](CI.en.md).

## Common commands

```bash
pnpm install         # install dependencies
pnpm run dev         # dev server (downloads and verifies the runtime on first run)
pnpm run dev:web     # front-end dev server only, skipping the 102 MiB runtime download (instant UI/copy edits)
pnpm run build       # production build (includes asset download)
pnpm run build:web   # front-end build only, skipping runtime assets (used by CI)
pnpm run preview     # preview the build output
pnpm run smoke       # production smoke test, after a release
```

Dependencies are managed by pnpm 12: `pnpm-lock.yaml` pins versions, and `pnpm-workspace.yaml` holds
overrides and `allowBuilds`. Do not generate a `package-lock.json` with npm.

The build machine needs **Node 24+** (pinned in `.node-version`): `fetch:assets` recompresses the upstream
gzip into zstd with Node's built-in `zlib.zstdCompressSync`. All Node-based CI workflows pin Node 24 via
the shared `node-pnpm` action or `node-version: 24` (see [CI.en.md](CI.en.md)).

**Do not run the full gate or E2E locally after a change.** Push a branch and open a PR so the GitHub
Actions `CI · 应用` gate can do the heavy lifting; run only lightweight unit tests or static checks
locally when you need a quick confirmation.

Local pitfalls: `pnpm audit` needs `--registry=https://registry.npmjs.org` (the mirror does not support
audit POST requests); the first pnpm install downloads native binaries, which Windows antivirus may
flag, so add the pnpm install directory and the project `node_modules` to the exclusion list if needed.

## Self-built wasm32 / wasm64 runtime

Both `wasm32` (production default) and experimental `wasm64` run on this repository's self-built runtime
stack: asset loaders (`src/runtime/lean-wasm32-runtime.ts` / `src/runtime/lean-wasm64-runtime.ts`), lazy OPFS mounting
(`src/runtime/lean-library-mount.ts`), shared ring-buffer stdin (`src/runtime/lean-wasm64-frames.ts`), and the shared LSP
supervisor (`src/runtime/lean-wasm64-supervisor.ts`). Updating `config/lean4-runtime.json` is validated directly
by `verify:manifest` and `src/runtime/lean-wasm32-*.test.ts`, with no external package patches required.

After upgrading the Lean version, regress `dropSpuriousRedeclarations` in `src/views/lesson-markup.ts`
to check whether the FileWorker still occasionally emits duplicate-elaboration "already declared"
diagnostics.

## wasm64 runtime and build chain

Compiler builds, version pinning, the three stack patches and the five-layer behavioural consistency gate
for Lean wasm32 and the wasm64 soft fork have moved to the separate
[Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm) repository; see its
[WASM64-SPIKE](https://github.com/Qedium/lean4-wasm/blob/main/wasm-foundry/docs/WASM64-SPIKE.md).
This repository only keeps the browser-side adapter and manifest-consumption logic
(`config/lean4-wasm64-runtime.json`, `src/runtime/lean-wasm64-*.ts`).

## Quality gates

> **No need to run the full suite locally before opening a PR**: `.github/workflows/ci.yml`
> (`CI · 应用`) runs the complete gate and E2E on GitHub Actions after you open the PR. Wait for the
> Actions checks to turn green before merging.

CI runs the following commands; any failure blocks the merge (local runs are only for quick checks):

| Command | What it checks |
| --- | --- |
| `pnpm run check:fast` | One-command local fast gate (`format:check`, `lint`, `typecheck`, `verify:docs`) |
| `pnpm run format:check` | Prettier formatting consistency |
| `pnpm run lint` | ESLint (app, scripts, config) |
| `pnpm run typecheck` | Three tsconfigs: app, Service Worker, Pages Functions |
| `pnpm test` | Vitest + coverage thresholds |
| `pnpm run verify:manifest` | Asset manifest structure: unique keys, sha256 format, same-origin baseUrl, positive byte counts |
| `pnpm run verify:docs` | Docs-as-Code invariants: broken links, ghost commands/paths, workflow/version/lesson-count sync, bilingual doc pairing & gate-script indexing |
| `pnpm run verify:nng-lean` | Real Lean 4.36.0 verification of all Natural Number Game (NNG4) level starters & solutions |
| `pnpm run verify:games-lean` | Real Lean 4.36.0 verification of all Set Theory & Logic game level starters & solutions |
| `pnpm run verify:tower-lean` | Real Lean 4.36.0 verification of the 12-floor Proof Tower starters and reference solutions (24 theorem snippets) |
| `pnpm run verify:lessons-lean` | Real Lean 4.36.0 verification of all 27 bilingual lesson snippets, exercises, and reference solutions |
| `pnpm run verify:challenges-lean` | Real Lean 4.36.0 verification of all 11 classic proof challenge starters and reference solutions |
| `pnpm run verify:teach-tactics-lean` | Real Lean 4.36.0 compilation, axiom audit, and `< 10 MiB` `.olean` size gate for the pure-`Init` `lean/TeachTactics/` pack |
| `pnpm run check:anti-tamper` | CI anti-tamper gate blocking unauthorized edits to workflows, gate scripts, and `AGENTS.md` without `allow-gate-edit` |
| `pnpm run check:agent-guard` | Zero-trust external `@`-mention triage and PR secret/privilege-escalation guard |
| `pnpm run check:pr-body` | Bilingual PR body gate (enforces top-placed Chinese fold, non-empty summary, and verification checklist) |
| `pnpm run sync:perf-docs` | Renders bilingual `PERF-FACTS` managed blocks from `config/perf-baseline.json` |
| `pnpm run build:web` | Production build (skips runtime asset download) |
| `pnpm run verify:build` | Artifact contract: `#app` mount point, `sw.js`, `_routes.json` allow-list (`/cdn/*` + `/api/telemetry`), COOP/COEP, JS size budget |
| `pnpm run e2e:ui` | Multi-viewport WASM-free UI contract (phone / portrait and landscape tablet / desktop); requires `pnpm run gateway` |
| `pnpm run e2e:lessons` | Runs every code block in every lesson and fails on any error-level diagnostic (executed in the CI sharded job) |

Coverage thresholds are in `vitest.config.ts`: 78% statements / 80% lines globally, with a separate 95%
requirement for `functions/**`. The latter is the asset-distribution gateway, and any regression there
breaks the wasm loading chain, so it is treated as a critical path.

CI automatically classifies changes (docs-only, workflow-only, unit-test-only, incremental lessons,
UI-only, full runtime, etc.) and documents the required checks in [CI](CI.en.md).

### Game level Lean verification

The Set Theory and Logic game data modules live in
[`src/games/games-set-theory.ts`](../src/games/games-set-theory.ts) and
[`src/games/games-logic.ts`](../src/games/games-logic.ts). In addition to the regular unit tests, verify every
level with the real Lean 4.36.0 kernel:

```bash
LEAN_BIN=/path/to/lean-4.36.0/bin/lean node scripts/verify-games-lean.mjs
```

The script compiles both Chinese and English variants of each level's `starter` (allowing `sorry`)
and `solution` (no errors, warnings or `sorry`). Use `--json=<path>` for a machine-readable report,
and `--game=` / `--world=` to narrow the scope.

## Contribution conventions

- Read the hard constraints and module boundaries in [AGENTS.md](../AGENTS.md) before changing code; asset
  manifests, source resolution and Range semantics each have exactly one entry point.
- After a change, push the branch and open a PR; let GitHub Actions (`CI · 应用`) run the full gate
  instead of repeating heavy E2E locally. One concern per commit, and explain "why" in the commit message.
- Introductory and math lessons may only use the built-in Init (engineering lessons mount Std /
  Batteries on demand through `requires`); user-visible copy and lessons must stay strictly 1:1 between
  Chinese and English.

## Versions and releases

The repository has no `package.json` version field; **git tags are the only version source**. Version
numbers only represent user-visible changes and do not move with every commit, so we avoid bumping a
version just for a copy tweak.

### Version rules

- In the `0.x.y` phase, bump `x` (MINOR) for new features, lessons, endpoints or user-visible behaviour
  changes.
- Bump `y` (PATCH) for bug fixes, lesson or copy corrections, and dependency security updates that do not
  change external contracts.
- After `1.0.0`, bump MAJOR only for incompatible changes (route structure, asset manifest format, cache
  namespace, telemetry collection scope).
- **Do not release separately for** docs-only changes (README / docs), tests, internal refactors, CI
  configuration or formatting; they ride along with the next MINOR or PATCH.
- Merge consecutive small fixes into the same PATCH; do not tag every commit.
- CI must be fully green (including deployment and production smoke) before tagging; use annotated tags
  and describe the contents in the release notes.

### Release notes

- `v0.5.0`: settings gained runtime download-source selection with one-click source switching and retry; Lean crashes auto-restart and preserve code and pre-crash diagnostics; fixed incomplete checks falsely showing pass, early "run passed" settlement and stack-overflow loops; improved SSG first paint and CLS, chunk-progress races, and fixed cross-origin mirror CORS preflight and automatic source selection; expanded core-module unit tests and added lesson/route invariant guards.
- `v0.4.0`: added the "translate a paper proof into Lean" bridge lesson plus a tactics/symbols/errors cheat sheet; unified Goal narration, pitfall folds and exercise hints across 22 lessons; exercise passes now write completion progress, and the home page "continue learning" and table-of-contents ✓ follow it; the editor gained split-pane dragging, log hiding and a run-passed notice; arithmetic finish switched to `grind`.
- `v0.3.0`: added the 12-lesson "Math & verification" path (divisibility, parity, gcd, primes, sets, functions, relations, strong induction, insertion sort, list sums, axioms and a Mathlib primer); home page and table of contents group by path; reset became a two-step confirm and the narrow-screen top bar was tightened.
- `v0.2.1`: fixed clearing code being wrongly treated as "lesson passed", language switching losing `?lesson=`, and reset lacking confirmation; completed English logs and panel copy; confirmed 390 px narrow screens use single-column stacking.
- `v0.2.0`: added the "Meet Lean" introduction track (9 lessons), lesson progress memory and a home-page continue-learning entry, LSP semantic completion and Lean Unicode abbreviations (`\to`, `\forall`); added CSP / Referrer-Policy / Permissions-Policy, favicon, robots/sitemap and other compliance and front-door items.
- `v0.1.1`: made the first lesson's `rfl` code block show visible output; the README returned to a project introduction and technical docs moved into `docs/`.
- `v0.1.0`: first public release (8 introductory lessons, startup-chain metrics, low-memory policy, privacy notice, domestic-source diagnostics).
- The bilingual README and docs are docs-only changes; they do not get their own release and ride along with the next version.

Every push to `main` is deployed by CI; formal releases additionally get a tag for rollback and external
references. For rollback, see [OPERATIONS](OPERATIONS.en.md#deployment-and-smoke-testing). Runtime assets
are pinned by the manifest's `cacheKey`, so rolling back the page does not change R2 objects.

```bash
git tag -a v0.1.1 -m "v0.1.1: one-line summary of the external change"
git push origin v0.1.1
```
