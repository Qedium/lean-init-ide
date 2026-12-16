# Doc Tavern v2 Scoring Rubric & Release Gate

Every rewritten document or audited governance/CI/test change must pass both deterministic repository checks (`pnpm run verify:docs`, `pnpm run format:check`, affected tests) and the Doc Tavern rubric below before merge.

## Scoring Scale (0–5 per Dimension)

| Score | Meaning |
| --- | --- |
| **5** | Publication-grade: crystal clear, honest, idiomatic, lean, and zero unresolved friction. |
| **4** | Release-ready: minor polish possible, no misleading claims, audience blockers, or net bloat. |
| **3** | Needs revision: noticeable jargon wall, missing boundary condition, mixed Diátaxis roles, or unaddressed redundancy. |
| **2** | Major defect: confuses target readers, hides real limitations, drifts from live code, or adds append-only CI/test bloat. |
| **1** | Broken: factually wrong, unrunnable commands, or heavy developer-only internal dump. |
| **0** | Unacceptable: hallucinated features, broken trust, or Fact-Checker veto triggered. |

## Evaluation Dimensions (5 Core + 1 Conditional)

1. **30-Second Clarity** (Novice Reader)
   - Can a first-time visitor tell within 30 seconds what Qedium does, who it is for, and how to try it immediately?
2. **Jargon Elimination** (Novice Reader & Tavern Keeper)
   - Are internal implementation details (`Wasm64/Memory64`, `.olean` chunk manifests, `COOP/COEP`, `SharedArrayBuffer`, CI gate names) either explained in plain language or moved to Reference / How-to docs?
3. **Domain Veteran Credibility** (Lean 4 / Mathlib Veteran & Wasm Integrator)
   - Does the document give experienced Lean 4 / Mathlib users and frontend/Wasm engineers concrete, non-fluffy answers on LSP fidelity, Mathlib 4 scope, Wasm64 vs. Wasm32 tradeoffs, and self-hosting prerequisites?
4. **Diátaxis Quadrant Purity** (Tavern Keeper & Meta-Governance Critic)
   - Does the document stay strictly within its assigned quadrant without mixing tutorials, runbooks, ADRs, and marketing copy?
5. **Empirical Honesty** (HN Red Team & Fact-Checker)
   - Are every version number, module count, download size, benchmark condition, and "shipped vs. roadmap" boundary backed by live repository evidence?
6. **CI/Test Entropy Hygiene** _(Conditional — scored whenever Persona 08 CI/CD Lean & Test Entropy Critic is active)_
   - Does the change avoid append-only CI/test bloat ("只加不减"), merge or delete redundant checks/tests where possible, preserve contract-based test naming, and keep CI fast without weakening real safety invariants?

## Release Gate Policy

- **Pass condition**: Every **activated** persona awards **≥ 4 / 5** on all applicable dimensions **AND** the Fact-Checker issues **Zero Vetoes**.
- **Rejection rule**: Any single score **< 4** or any Fact-Checker veto blocks release and triggers another revision pass before final Sign-Off.
- **No accuracy-for-simplicity or safety-for-speed trades**: Simplifying prose must never misstate facts, and pruning CI/test bloat must cut fat, never real correctness or security invariants.
