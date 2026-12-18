# Qedium Doc Tavern (v4) — `lean-init-ide` Local Pointer & Mini-Roundtable Plugin

**Read this when**: auditing `lean-init-ide` documentation, bilingual curriculum, NNG4 gameplay flow, browser UX/resilience, $0/month hosting performance, or web security boundaries.

**Single source of truth**: the organization-wide Doc Tavern v4 master suite (`SOP.md`, `RUBRIC.md`, and the 12 base personas) lives in [Qedium/.github/governance/doc-tavern](https://github.com/Qedium/.github/tree/main/governance/doc-tavern); the 4-repository domain plugin matrix lives in [DOMAIN_PLUGINS.md](https://github.com/Qedium/.github/blob/main/governance/doc-tavern/DOMAIN_PLUGINS.md). Local runtime and curriculum manifests live in [lean4-runtime.json](../../../config/lean4-runtime.json), [lean4-wasm64-runtime.json](../../../config/lean4-wasm64-runtime.json), and [lesson-catalog.ts](../../../src/i18n/lesson-catalog.ts). Public read-only review archives live in [Doc Tavern（文档酒馆）](https://github.com/Qedium/lean-init-ide/discussions/categories/doc-tavern-文档酒馆).

**Maintenance boundary**: this directory intentionally stays a thin pointer—do not re-duplicate the org-level `SOP.md`, `RUBRIC.md`, or `personas/` files here. Deterministic PR gates (`pnpm run verify:docs`, `pnpm run verify:manifest`, `pnpm run format:check`) enforce mechanical truth on every PR, while Doc Tavern runs on demand (Dynamic Routing by default; Full-House only when explicitly triggered by the repository owner).

## Canonical Org-Level Control Plane

- **Master Suite (SOP, Rubric, 12 Base Personas)**: [Qedium/.github/tree/main/governance/doc-tavern](https://github.com/Qedium/.github/tree/main/governance/doc-tavern)
- **4-Repo Domain Plugin Table**: [Qedium/.github/blob/main/governance/doc-tavern/DOMAIN_PLUGINS.md](https://github.com/Qedium/.github/blob/main/governance/doc-tavern/DOMAIN_PLUGINS.md)
- **Public Read-Only Archive**: [Doc Tavern（文档酒馆）](https://github.com/Qedium/lean-init-ide/discussions/categories/doc-tavern-文档酒馆)

## `lean-init-ide` Local Mini-Roundtable Plugin

| Plugin Role | Paired Org Base Roles | Primary Audit Surface |
| --- | --- | --- |
| **Pedagogy & NNG Interactive Curriculum Designer** | `00` Dispatch Router + `07` Fact-Checker + `09` Browser UX & Resilience Critic / `10` Zero-Cost Performance & Hosting Benchmark Critic | **27** bilingual lessons (`src/i18n/`), NNG4 intuition gradient (`src/games/`), interactive challenge pacing (`src/challenges/`), and CN mirror / Service Worker fallback UX (`src/sw/`, `functions/cdn/`). |

### Local Focus Rules

1. **Bilingual Curriculum Parity**: verify 1:1 concept progression, hint clarity, and plain-language intuition before formal Lean 4 notation across all 27 bilingual lessons.
2. **NNG4 Intuition Gradient**: ensure Natural Number Game 4 levels ramp smoothly from concrete tactics to inductive proofs without abrupt difficulty spikes or unexplained jargon.
3. **CN Mirror & SW Fallback UX**: pair pedagogy and UX checks with live resilience/performance probes (`09`/`10`) so first-load guidance, Service Worker caching, and mainland China mirror fallback remain transparent and recoverable within $0/month hosting limits.
