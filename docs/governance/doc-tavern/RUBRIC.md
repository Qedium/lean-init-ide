# Doc Tavern Scoring Rubric & Release Gate

Every rewritten document must pass both deterministic repository checks (`pnpm run verify:docs`, `pnpm run format:check`) and the 5-dimension Doc Tavern rubric below before merge.

## Scoring Scale (0–5 per Dimension)

| Score | Meaning |
| --- | --- |
| **5** | Publication-grade: crystal clear, honest, idiomatic, and zero unresolved friction. |
| **4** | Release-ready: minor stylistic polish possible, no misleading claims or audience blockers. |
| **3** | Needs revision: noticeable jargon wall, missing boundary condition, or mixed Diátaxis roles. |
| **2** | Major defect: confuses target readers, hides real limitations, or drifts from live code. |
| **1** | Broken: factually wrong, unrunnable commands, or heavy developer-only internal dump. |
| **0** | Unacceptable: hallucinated features, broken trust, or Fact-Checker veto triggered. |

## Five Evaluation Dimensions

1. **30-Second Clarity** (Primary owner: Novice Reader)
   - Can a first-time visitor tell within 30 seconds what Qedium does, who it is for, and how to try it immediately without installing local toolchains?
2. **Jargon Elimination** (Primary owner: Novice Reader & Tavern Keeper)
   - Are internal implementation details (`Wasm64/Memory64`, `.olean` chunk manifests, `COOP/COEP`, `SharedArrayBuffer`, `Emscripten`, CI gate names) either explained in plain language or moved to Reference / How-to docs?
3. **Domain Veteran Credibility** (Primary owner: Lean 4 / Mathlib Veteran & Wasm Integrator)
   - Does the document give experienced Lean 4 / Mathlib users and frontend/Wasm engineers concrete, non-fluffy answers on LSP fidelity, Mathlib 4 on-demand scope, Wasm64 vs. Wasm32 tradeoffs, and self-hosting requirements?
4. **Diátaxis Quadrant Purity** (Primary owner: Tavern Keeper & Meta-Governance Critic)
   - Does the document stay strictly within its assigned quadrant without mixing beginner tutorials, operational runbooks, internal ADRs, and marketing copy?
5. **Empirical Honesty** (Primary owner: HN Red Team & Fact-Checker)
   - Are every version number, module count, browser requirement, cold-start cost, and "shipped vs. roadmap" boundary backed by live repository evidence?

## Release Gate Policy

- **Pass condition**: Every scoring persona awards **≥ 4 / 5** on all 5 dimensions **AND** the Fact-Checker issues **Zero Vetoes**.
- **Rejection rule**: Any single score **< 4** or any Fact-Checker veto blocks release and triggers another rewrite pass before Floor 8 sign-off.
- **No accuracy-for-simplicity trades**: Making prose friendlier must never invent CLI flags, misstate Lean/Mathlib versions, or disguise Wasm64-only capabilities as universal defaults.
