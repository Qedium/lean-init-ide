# Qedium Doc Tavern (v3) — Adversarial Documentation, Engineering & Empirical Audit Suite

**Read this when**: auditing Qedium documentation (`README.md`, `README.zh-CN.md`, guides, specs), governance alignment, CI/CD & test/code entropy, real-browser UX & resilience, $0/month hosting performance, or web security boundaries.

**Single source of truth**: runtime manifests live in [lean4-runtime.json](../../../config/lean4-runtime.json) and [lean4-wasm64-runtime.json](../../../config/lean4-wasm64-runtime.json); compiler builds live in [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm); public review archives live in [Doc Tavern（文档酒馆）](https://github.com/Qedium/lean-init-ide/discussions/categories/doc-tavern-文档酒馆).

**Maintenance boundary**: deterministic CI (`pnpm run verify:docs`, `pnpm run verify:manifest`, `pnpm run format:check`) enforces mechanical truth on every PR. Doc Tavern runs on demand (or for periodic live-site empirical audits) and archives its reasoning in locked Discussions—external web scanners (PSI, Globalping) never block per-commit PR CI.

## Execution Modes (Dynamic Routing vs. Full-House)

- **Dynamic Routing Mode（动态路由模式，默认）**: The front-end **Dispatch Router** (`00_dispatch_router.md`) inspects the target type, diff surface, and Diátaxis quadrant, activates **2–4 relevant critics** alongside the 3 mandatory anchors, enforces co-activation pairs, and dispatches **Evidence Pre-flight Probes** ("No Data, No Mic").
- **Full-House Mode（全量模式，仅仓库主人显式触发）**: Reserved strictly for owner-triggered major milestones (`"全量模式"` / `"Full-House Mode"`). Activates **all 9 critics** in parallel (all 12 roles).

## Diátaxis & Surface Routing for Qedium

Before opening a review thread, classify the target into one primary role so audiences and engineering layers do not collide:

| Quadrant / Surface | Qedium Target Paths | Primary Audience | Hard Rules |
| --- | --- | --- | --- |
| **Landing / Positioning** | `README.md`, `README.zh-CN.md`, `Qedium/.github/profile/README.md` | First-time visitors, students, evaluators | 30-second positioning, concrete problem solved, honest comparison vs. local `elan` + VS Code / Lean4Web, direct launch path. No raw internal ops jargon above the fold. |
| **Tutorial** | `docs/getting-started/` (planned) | Math/CS freshmen & Lean 4 beginners | Guided 5-minute path from opening the browser to a first proof and `.lean` export. Plain intuition before formal terminology. |
| **How-to Guide** | `docs/guides/` (planned), `docs/OPERATIONS*.md`, `docs/DEVELOPMENT*.md` | Instructors, self-hosters, frontend/Wasm integrators | Copy-pasteable task recipes (Cloudflare Pages / Wrangler self-hosting, `COOP/COEP` headers, custom lessons, manifest consumption). |
| **Reference** | `docs/ARCHITECTURE*.md`, `docs/AXIOMATIC-REAL*.md`, `docs/MATHLIB-SUBSET*.md`, `Qedium/lean4-wasm/RELEASES.md` | Lean 4 / Mathlib power users & toolchain maintainers | High-precision specs, exact Wasm64/Wasm32 boundaries, memory ceilings, and glossary anchors. |
| **Internal Ops / CI & Engineering Entropy** | `docs/DECISIONS*.md`, `docs/CI*.md`, `.github/workflows/`, `scripts/verify-*`, `*.test.ts`, `src/`, `package.json`, `AGENTS.md` | Contributors, operators, and auditors | Audited for governance drift and AI-induced "append-only" bloat ("只加不减") across CI, tests, dead code, and dependencies. |
| **Live Browser, $0 Perf & Security** | `src/views/`, `src/runtime/`, `src/sw/`, `functions/`, `public/_headers`, deployed URL | End users & site reliability | Requires live Playwright, PSI/Globalping/CDP, and header/audit probes before critiquing; strictly respects $0/mo free-tier limits and COOP/COEP isolation. |

## Suite Contents

- [SOP.md](SOP.md) — Dynamic Routing vs. Full-House protocol, Evidence Pre-flight Gate, locked GitHub Discussions archive, 1-slot Escalation Hook, and boundary ledger rules.
- [RUBRIC.md](RUBRIC.md) — 5 core + 4 conditional dimension scoring gate (0–5) and Fact-Checker veto policy.
- **12 Specialized Roles (3 Mandatory Anchors + 9 Selectable Critics)**:
  - _Mandatory Anchors (3)_:
    - [00_dispatch_router.md](personas/00_dispatch_router.md) — Dispatch Router (Front-End Triage, Co-Activation & Probe Architect)
    - [01_tavern_keeper.md](personas/01_tavern_keeper.md) — Tavern Keeper (Lead Architect, Moderator & 1-Slot Escalation Holder)
    - [07_fact_checker.md](personas/07_fact_checker.md) — Fact-Checker (Zero-Hallucination Scribe)
  - _Selectable Critic Pool (9)_:
    - [02_novice_reader.md](personas/02_novice_reader.md) — Math/CS Freshman Novice (Plain-Language Stress Tester)
    - [03_lean_mathlib_veteran.md](personas/03_lean_mathlib_veteran.md) — Lean 4 / Mathlib Veteran & Instructor (Domain Skeptic)
    - [04_wasm_frontend_integrator.md](personas/04_wasm_frontend_integrator.md) — Frontend / WebAssembly Integrator (Adoption & Self-Hosting Reviewer)
    - [05_hn_red_team.md](personas/05_hn_red_team.md) — Cynical Hacker News Red Team (Doc-Claim Anti-Hype Reviewer)
    - [06_meta_governance_critic.md](personas/06_meta_governance_critic.md) — Meta-Governance Critic (Multi-Repo Issue–Discussion–Docs Auditor)
    - [08_cicd_test_entropy_critic.md](personas/08_cicd_test_entropy_critic.md) — Engineering Entropy & Dependency Critic (CI/CD, Tests, Dead Code & Deps Anti-Bloat)
    - [09_browser_ux_resilience_critic.md](personas/09_browser_ux_resilience_critic.md) — Browser UX & Resilience Critic (Google/Web.dev, Real-User Friction & Fault Recovery)
    - [10_perf_hosting_benchmark_critic.md](personas/10_perf_hosting_benchmark_critic.md) — Zero-Cost Performance & Hosting Benchmark Critic ($0/mo Empirical Auditor)
    - [11_security_supply_chain_critic.md](personas/11_security_supply_chain_critic.md) — Security & Supply-Chain Critic (CSP/COOP/COEP, SRI/SHA, Edge & Actions Boundaries)
