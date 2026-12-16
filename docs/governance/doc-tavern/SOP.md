# Doc Tavern v2 Standard Operating Procedure (SOP)

This SOP governs adversarial documentation, governance, and CI/test entropy reviews across the Qedium organization (`lean-init-ide`, `lean4-wasm`, `.github`, and `lean-techcore`). All public review archives live in `Qedium/lean-init-ide` under **[Doc Tavern（文档酒馆）](https://github.com/Qedium/lean-init-ide/discussions/categories/doc-tavern-文档酒馆)**.

## 1. Execution Modes

1. **Dynamic Routing Mode (Default)**: The **Dispatch Router** (`00_dispatch_router.md`) inspects target files, diff scope, and Diátaxis quadrant, then activates **2–4 relevant critics** from the 6-critic pool (plus Tavern Keeper and Fact-Checker).
2. **Full-House Mode (Owner-Triggered Only)**: Activated **only** when the repository owner explicitly calls `"全量模式"` / `"Full-House Mode"`. Activates **all 6 critics** in parallel (all 9 roles).

## 2. Public Read-Only Thread Setup (Two-Layer Lock)

1. **Category lock**: `Doc Tavern（文档酒馆）` uses GitHub's **Announcement** format, so only Maintainers and Admins can open new threads.
2. **Thread lock**: Immediately after posting Floor 0, lock the Discussion thread. External visitors retain full read-only visibility into the review rationale and boundary ledger, while Write/Maintain/Admin accounts continue posting structured debate floors without external interruption.

## 3. Four-Phase Debate Protocol

Each review opens one dedicated thread titled `[Doc Tavern] <repo>/<target> (<short-sha>)`. Every floor starts with a standardized role header (for example, `### [CI/CD & Test Entropy · Blind Critique]`).

### Floor 0 — Dispatch Manifest & Opening Brief (Dispatch Router + Tavern Keeper)

- **Execution Mode**: `Dynamic Routing` (default) or `Full-House (Owner-Triggered)`.
- **Activation Manifest**: exact list of activated critics (2–4 in Dynamic Routing; all 6 in Full-House) and skipped critics with one-line rationale.
- Target repository, exact file path(s), baseline commit SHA, and assigned Diátaxis quadrant / surface.
- Extracted list of explicit public claims or CI/test surfaces under audit.
- Lock the thread immediately after posting Floor 0.

### Phase 1: Blind Critique (Activated Critics Only)

Run **only the activated critics** in parallel without letting them see each other's drafts (2–4 floors in Dynamic Routing Mode; 6 floors in Full-House Mode):

- Eligible pool: Novice (`02`), Lean/Mathlib Veteran (`03`), Wasm/Frontend Integrator (`04`), HN Red Team (`05`), Meta-Governance Critic (`06`), CI/CD Lean & Test Entropy Critic (`08`).

**Anti-sycophancy rules**:

- Opening compliments or polite hedging are forbidden.
- Every activated critic must submit **at least 3 concrete defects**, each quoting the exact file/section/sentence and explaining the concrete reader, governance, or CI/test entropy failure mode.

### Phase 2: Evidence Tagging (Fact-Checker)

The Fact-Checker (`07_fact_checker.md`) verifies every disputed claim against live repository files (`config/lean4-runtime.json`, `config/lean4-wasm64-runtime.json`, `config/perf-baseline.json`, `package.json`, `wrangler.toml`, `.github/workflows/`, `src/`, `Qedium/lean4-wasm`), executed test/CLI outputs, and GitHub Issue/Discussion state.

Every claim receives exactly one tag:

- `[Verified Fact]` — directly confirmed in current `main` code, manifests, or live test output.
- `[Unshipped Promise]` — planned or tracked in a roadmap Discussion/Issue, not yet shipped in production.
- `[Doc Drift]` — contradicted by current code, manifests, workflows, or closed issues.
- `[Overclaim]` — technically true only under narrow conditions omitted by the prose.
- `[CI/Test Bloat]` — verified redundant workflow step, overlapping gate, duplicate/append-only test, or patch-narrative test debt.

### Phase 3: Roundtable Verdict & Boundary Ledger (Tavern Keeper)

The Tavern Keeper (`01_tavern_keeper.md`) synthesizes all active critiques and Fact-Checker evidence into three required deliverables:

1. **Diff-ready directives**: explicit `Keep` / `Simplify` / `Relocate` / `Merge` / `Delete` instructions. Resolve Novice vs. Veteran tension via progressive disclosure, and resolve CI/test bloat via net-zero/net-negative consolidation.
2. **Proven Current Boundary vs. Planned Roadmap Ledger**: a two-column ledger separating verified shipped capabilities from unshipped roadmap items.
3. **Governance & entropy follow-up list**: concrete cross-repo drift or CI/test pruning tasks to open as follow-up Issues/PRs.

### Phase 4: Grounded Rewrite & Rubric Gate (Final Sign-Off)

1. Apply the rewrite or CI/test pruning in a PR (preserving bilingual parity required by `pnpm run verify:docs`).
2. Run deterministic local gates (`pnpm run format:check`, `pnpm run verify:docs`, and affected tests).
3. Re-score against [RUBRIC.md](RUBRIC.md).
4. Post the final Sign-Off floor with the PR link, dimension scores for every activated persona, and Fact-Checker sign-off. Keep the thread locked as a permanent audit record and link it discreetly from the updated document.
