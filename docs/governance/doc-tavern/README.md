# Qedium Doc Tavern (v2) — Adversarial Documentation & Governance Suite

**Read this when**: auditing or rewriting Qedium user-facing documentation (`README.md`, `README.zh-CN.md`, tutorials, how-to guides, organization profile docs), cross-repo governance alignment, or CI/CD & test-suite entropy.

**Single source of truth**: runtime manifests live in [lean4-runtime.json](../../../config/lean4-runtime.json) and [lean4-wasm64-runtime.json](../../../config/lean4-wasm64-runtime.json); compiler builds live in [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm); public review archives live in [Doc Tavern（文档酒馆）](https://github.com/Qedium/lean-init-ide/discussions/categories/doc-tavern-文档酒馆).

**Maintenance boundary**: deterministic CI (`pnpm run verify:docs`, `pnpm run verify:manifest`, `pnpm run format:check`) enforces mechanical truth (links, versions, counts, formatting). Doc Tavern enforces clarity, audience layering, anti-hype honesty, Issue–Discussion–Docs alignment, and CI/test entropy reduction on demand—never inside per-commit CI workflows.

## Execution Modes (Dynamic Routing vs. Full-House)

- **Dynamic Routing Mode（动态路由模式，默认）**: The front-end **Dispatch Router** (`00_dispatch_router.md`) inspects the target files, diff scope, and Diátaxis quadrant, then activates **2–4 relevant critics** alongside the mandatory anchors (**Tavern Keeper** + **Fact-Checker**). Irrelevant personas stay silent to keep debates focused and low-noise.
- **Full-House Mode（全量模式，仅仓库主人显式触发）**: Reserved strictly for owner-triggered major milestones (major releases, landing README overhauls, quarterly governance audits, or when the owner explicitly invokes `"全量模式"` / `"Full-House Mode"`). Activates **all 6 critics** in parallel (all 9 roles).

## Diátaxis Four-Quadrant Routing for Qedium

Before opening a review thread, classify the target into one primary role so beginners, veterans, and operators do not collide in the same file:

| Quadrant / Surface | Qedium Target Paths | Primary Audience | Hard Rules |
| --- | --- | --- | --- |
| **Landing / Positioning** | `README.md`, `README.zh-CN.md`, `Qedium/.github/profile/README.md` | First-time visitors, students, evaluators | 30-second positioning, concrete problem solved, honest comparison vs. local `elan` + VS Code / Lean4Web, direct launch path. No raw internal ops jargon above the fold. |
| **Tutorial** | `docs/getting-started/` (planned) | Math/CS freshmen & Lean 4 beginners | Guided 5-minute path from opening the browser to a first proof and `.lean` export. Plain intuition before formal terminology. |
| **How-to Guide** | `docs/guides/` (planned), `docs/OPERATIONS*.md`, `docs/DEVELOPMENT*.md` | Instructors, self-hosters, frontend/Wasm integrators | Copy-pasteable task recipes (Cloudflare Pages / Wrangler self-hosting, `COOP/COEP` headers, custom lessons, manifest consumption). |
| **Reference** | `docs/ARCHITECTURE*.md`, `docs/AXIOMATIC-REAL*.md`, `docs/MATHLIB-SUBSET*.md`, `Qedium/lean4-wasm/RELEASES.md` | Lean 4 / Mathlib power users & toolchain maintainers | High-precision specs, exact Wasm64/Wasm32 boundaries, memory ceilings, and glossary anchors. |
| **Internal Ops / CI & Test Governance** | `docs/DECISIONS*.md`, `docs/CI*.md`, `docs/BROWSER-QA*.md`, `.github/workflows/`, `scripts/verify-*`, `*.test.ts`, `AGENTS.md` | Contributors, operators, and auditors | Kept out of first-time visitor entry paths; audited for governance drift and AI-induced CI/test bloat ("只加不减"). |

## Suite Contents

- [SOP.md](SOP.md) — Dynamic Routing vs. Full-House protocol, locked GitHub Discussions public CoT archive, evidence tagging, and boundary ledger rules.
- [RUBRIC.md](RUBRIC.md) — 5+1 dimension scoring gate (0–5) and Fact-Checker veto policy.
- **9 Specialized Roles (3 Mandatory Anchors + 6 Selectable Critics)**:
  - _Mandatory Anchors_:
    - [00_dispatch_router.md](personas/00_dispatch_router.md) — Dispatch Router (Front-End Triage & Activation Architect)
    - [01_tavern_keeper.md](personas/01_tavern_keeper.md) — Tavern Keeper (Lead Doc Architect & Moderator)
    - [07_fact_checker.md](personas/07_fact_checker.md) — Fact-Checker (Zero-Hallucination Scribe)
  - _Selectable Critic Pool_:
    - [02_novice_reader.md](personas/02_novice_reader.md) — Math/CS Freshman Novice (Plain-Language Stress Tester)
    - [03_lean_mathlib_veteran.md](personas/03_lean_mathlib_veteran.md) — Lean 4 / Mathlib Veteran & Instructor (Domain Skeptic)
    - [04_wasm_frontend_integrator.md](personas/04_wasm_frontend_integrator.md) — Frontend / WebAssembly Integrator (Adoption & Self-Hosting Reviewer)
    - [05_hn_red_team.md](personas/05_hn_red_team.md) — Cynical Hacker News Red Team (Anti-Hype Reviewer)
    - [06_meta_governance_critic.md](personas/06_meta_governance_critic.md) — Meta-Governance Critic (Multi-Repo Issue–Discussion–Docs Auditor)
    - [08_cicd_test_entropy_critic.md](personas/08_cicd_test_entropy_critic.md) — CI/CD Lean & Test Entropy Critic (Anti-Bloat Auditor)
