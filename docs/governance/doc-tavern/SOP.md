# Doc Tavern Standard Operating Procedure (SOP)

This SOP governs every adversarial documentation review across the Qedium organization (`lean-init-ide`, `lean4-wasm`, `.github`, and `lean-techcore`). All reviews archive their public chain of thought in the unified `Qedium/lean-init-ide` Discussions category **[Doc Tavern（文档酒馆）](https://github.com/Qedium/lean-init-ide/discussions/categories/doc-tavern-文档酒馆)**.

## 1. Public Read-Only Thread Setup (Two-Layer Lock)

1. **Category lock**: `Doc Tavern（文档酒馆）` uses GitHub's **Announcement** format, so only Maintainers and Admins can open new threads.
2. **Thread lock**: Immediately after posting the opening floor (Floor 0), lock the Discussion thread. External visitors retain full read-only visibility into the review rationale and boundary ledger, while Write/Maintain/Admin accounts (maintainer + authorized AI assistant account) continue posting structured debate floors without external interruption.

## 2. Four-Phase / Eight-Floor Debate Protocol

Each review opens one dedicated thread titled `[Doc Tavern] <repo>/<target-doc> (<short-sha>)`. Every floor starts with a standardized role header (for example, `### [Novice · Blind Critique]`).

### Floor 0 — Opening Brief (Tavern Keeper)

- Target repository, exact file path(s), and baseline commit SHA.
- Assigned Diátaxis quadrant (exactly one).
- Extracted list of explicit public claims currently made by the document (capabilities, performance, browser support, Mathlib coverage, roadmap promises).
- Lock the thread immediately after posting Floor 0.

### Phase 1: Blind Critique (Floors 1–5)

Run the five critic personas **independently** without showing them each other's drafts:

- **Floor 1**: Math/CS Freshman Novice (`02_novice_reader.md`)
- **Floor 2**: Lean 4 / Mathlib Veteran & Instructor (`03_lean_mathlib_veteran.md`)
- **Floor 3**: Frontend / WebAssembly Integrator (`04_wasm_frontend_integrator.md`)
- **Floor 4**: Cynical Hacker News Red Team (`05_hn_red_team.md`)
- **Floor 5**: Meta-Governance Critic (`06_meta_governance_critic.md`)

**Anti-sycophancy rules**:

- Opening compliments or polite hedging are forbidden.
- Every persona must submit **at least 3 concrete defects**, each quoting the exact section/sentence and explaining the concrete reader or governance failure mode.
- Critiques without exact textual anchors are rejected as invalid.

### Phase 2: Evidence Tagging (Floor 6 — Fact-Checker)

The Fact-Checker (`07_fact_checker.md`) verifies every disputed claim from Floors 0–5 against live repository files (`config/lean4-runtime.json`, `config/lean4-wasm64-runtime.json`, `package.json`, `wrangler.toml`, `src/`, `Qedium/lean4-wasm`), executed test/CLI outputs, and GitHub Issue/Discussion state.

Every claim receives exactly one tag:

- `[Verified Fact]` — directly confirmed in current `main` code, manifests, or live test output.
- `[Unshipped Promise]` — planned or tracked in a roadmap Discussion/Issue, not yet shipped in production.
- `[Doc Drift]` — contradicted by current code, manifests, workflows, or closed issues.
- `[Overclaim]` — technically true only under narrow conditions (e.g., Wasm64-capable desktop Chrome, warm cache) that the prose omits.

### Phase 3: Roundtable Verdict & Boundary Ledger (Floor 7 — Tavern Keeper)

The Tavern Keeper (`01_tavern_keeper.md`) synthesizes Floors 1–6 into three required deliverables:

1. **Paragraph-level rewrite directives**: explicit keep / simplify / relocate / delete instructions. Resolve Novice vs. Veteran tension via progressive disclosure and cross-links, never by diluting accuracy.
2. **Proven Current Boundary vs. Planned Roadmap Ledger**: a two-column boundary ledger separating verified shipped capabilities (with runtime conditions) from unshipped roadmap items (linked to their tracking Discussion/Issue).
3. **Governance follow-up list**: concrete cross-repo drift or structural debt surfaced by the Meta-Governance Critic to open as follow-up Issues/PRs.

### Phase 4: Grounded Rewrite & Rubric Gate (Floor 8 — Final Sign-Off)

1. Apply the rewrite in a PR (adapting English and Simplified Chinese idiomatically while preserving structural parity required by `pnpm run verify:docs`).
2. Run deterministic local gates (`pnpm run format:check`, `pnpm run verify:docs`, and any affected test suites).
3. Re-score the rewrite against [RUBRIC.md](RUBRIC.md).
4. Post Floor 8 with the PR link, all 5 dimension scores per persona, and Fact-Checker sign-off. Keep the thread locked as a permanent audit record.
5. Link the archived thread discreetly from the footer of the updated document.
