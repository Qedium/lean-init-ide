# Qedium Doc Tavern — Adversarial Documentation Governance Suite

**Read this when**: auditing or rewriting Qedium user-facing documentation (`README.md`, `README.zh-CN.md`, tutorials, how-to guides, or organization profile docs) so both first-time learners and experienced Lean 4 / WebAssembly engineers understand exact capabilities, limits, and tradeoffs.

**Single source of truth**: runtime manifests live in [lean4-runtime.json](../../../config/lean4-runtime.json) and [lean4-wasm64-runtime.json](../../../config/lean4-wasm64-runtime.json); compiler builds live in [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm); public review archives live in [Doc Tavern（文档酒馆）](https://github.com/Qedium/lean-init-ide/discussions/categories/doc-tavern-文档酒馆).

**Maintenance boundary**: deterministic CI (`pnpm run verify:docs`, `pnpm run verify:manifest`, `pnpm run format:check`) enforces mechanical truth (links, versions, counts, formatting). Doc Tavern enforces clarity, audience layering, anti-hype honesty, and Issue–Discussion–Docs governance alignment on demand before major doc rewrites or releases—never inside per-commit CI workflows.

## Diátaxis Four-Quadrant Routing for Qedium

Before opening a review thread, classify the target document into exactly one primary role so beginners and veterans do not collide in the same file:

| Quadrant | Qedium Target Paths | Primary Audience | Hard Rules |
| --- | --- | --- | --- |
| **Landing / Positioning** | `README.md`, `README.zh-CN.md`, `Qedium/.github/profile/README.md` | First-time visitors, students, evaluators | 30-second positioning, concrete problem solved, honest comparison vs. local `elan` + VS Code / Lean4Web, direct launch or 3-step start. No raw internal ops jargon (`COOP/COEP`, `.olean` chunk pipelines, CI gate counts) above the fold. |
| **Tutorial** | `docs/getting-started/` (planned) | Math/CS freshmen & Lean 4 beginners | Guided 5-minute path from opening the browser to completing a first proof, importing Mathlib, and exporting `.lean`. Plain intuition before formal terminology. |
| **How-to Guide** | `docs/guides/` (planned) | Instructors, self-hosters, frontend/Wasm integrators | Copy-pasteable task recipes (Cloudflare Pages / Wrangler self-hosting, `COOP/COEP` headers, custom lessons, consuming `lean4-wasm` release manifests). |
| **Reference** | `docs/ARCHITECTURE*.md`, `docs/AXIOMATIC-REAL*.md`, `docs/MATHLIB-SUBSET*.md`, `Qedium/lean4-wasm/RELEASES.md` | Lean 4 / Mathlib power users & toolchain maintainers | High-precision specs, exact Wasm64/Wasm32 boundaries, memory ceilings, and glossary anchors. |
| **Internal Ops / ADR** | `docs/DECISIONS*.md`, `docs/CI*.md`, `docs/BROWSER-QA*.md`, `docs/OPERATIONS*.md`, `docs/DEVELOPMENT*.md`, `AGENTS.md` | Contributors, operators, and auditors | Kept out of first-time visitor entry paths; linked only when readers explicitly want internals. |

## Suite Contents

- [SOP.md](SOP.md) — 4-phase / 8-floor locked GitHub Discussions protocol, evidence tagging, and boundary ledger rules.
- [RUBRIC.md](RUBRIC.md) — 5-dimension scoring gate (0–5) and Fact-Checker veto policy.
- **7 Adversarial Personas**:
  1. [01_tavern_keeper.md](personas/01_tavern_keeper.md) — Tavern Keeper (Lead Doc Architect & Moderator)
  2. [02_novice_reader.md](personas/02_novice_reader.md) — Math/CS Freshman Novice (Plain-Language Stress Tester)
  3. [03_lean_mathlib_veteran.md](personas/03_lean_mathlib_veteran.md) — Lean 4 / Mathlib Veteran & Instructor (Domain Skeptic)
  4. [04_wasm_frontend_integrator.md](personas/04_wasm_frontend_integrator.md) — Frontend / WebAssembly Integrator (Adoption & Self-Hosting Reviewer)
  5. [05_hn_red_team.md](personas/05_hn_red_team.md) — Cynical Hacker News Red Team (Anti-Hype Reviewer)
  6. [06_meta_governance_critic.md](personas/06_meta_governance_critic.md) — Meta-Governance Critic (Multi-Repo Issue–Discussion–Docs Auditor)
  7. [07_fact_checker.md](personas/07_fact_checker.md) — Fact-Checker (Zero-Hallucination Scribe)
