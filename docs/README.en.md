**Read this when**: you are new to the project's technical docs, looking for the document that covers a topic, or checking the current runtime version baseline.
**Single source of truth**: the runtime consumption manifest is [lean4-runtime.json](../config/lean4-runtime.json); the lesson total is defined in [lesson-catalog.ts](../src/i18n/lesson-catalog.ts).
**Maintenance boundary**: this page is only an index and version overview; it does not duplicate detailed chapters. Compiler builds and stack-patch SOPs live in the separate [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm) repository.

[简体中文](README.md) | English

# Documentation index

Lean Init IDE docs are organized by "what to read first", so you do not have to bounce between the README, operations notes and architecture records.

| Document | What it helps you do | 简体中文 |
| --- | --- | --- |
| [ARCHITECTURE](ARCHITECTURE.en.md) | The three-layer boundary, how runtime assets reach the browser, and the LSP/Worker data flow | [中文](ARCHITECTURE.md) |
| [DEVELOPMENT](DEVELOPMENT.en.md) | Local development, commands, tests and build gates | [中文](DEVELOPMENT.md) |
| [OPERATIONS](OPERATIONS.en.md) | Deployment, the R2 consumption gateway, ModelScope fallback, rate limits and troubleshooting | [中文](OPERATIONS.md) |
| [CI](CI.en.md) | GitHub Actions workflow map, triggers and secrets | [中文](CI.md) |
| [DECISIONS](DECISIONS.en.md) | Architecture decision records (ADR-01 to ADR-08: why the system is designed this way and which alternatives must not come back) | [中文](DECISIONS.md) |
| [MATHLIB-SUBSET](MATHLIB-SUBSET.en.md) | Full wasm64 Mathlib 4 (10,035 modules) on-demand support matrix, closure costs and memory guard | [中文](MATHLIB-SUBSET.md) |
| [AXIOMATIC-REAL](AXIOMATIC-REAL.en.md) | An Init-only axiomatic real teaching module with complete-ordered-field axioms and ε-δ templates | [中文](AXIOMATIC-REAL.md) |
| [BROWSER-QA](BROWSER-QA.en.md) | Executable Browser Agent QA playbook (Game Hub / NNG4 / bilingual / zero-error checks) | [中文](BROWSER-QA.md) |

Other entry points:

- Project introduction and **27** bilingual lessons: [English README](../README.md) / [简体中文 README](../README.zh-CN.md)
- Contribution workflow (local setup, gate tiers, branch and commit conventions): [CONTRIBUTING](../CONTRIBUTING.en.md)
- AI collaboration map and technical constraints: [AGENTS](../AGENTS.md) (Chinese)
- Org-level Doc Tavern v4 control plane & local mini-roundtable plugin (master suite in [Qedium/.github/governance/doc-tavern](https://github.com/Qedium/.github/tree/main/governance/doc-tavern), 4-repo plugin table in [DOMAIN_PLUGINS.md](https://github.com/Qedium/.github/blob/main/governance/doc-tavern/DOMAIN_PLUGINS.md)): [Local Thin Pointer & Pedagogy/NNG4 Plugin Summary](governance/doc-tavern/README.md) (public read-only archives in [Doc Tavern（文档酒馆）](https://github.com/Qedium/lean-init-ide/discussions/categories/doc-tavern-文档酒馆))
- Runtime toolchain repository (wasm32 / wasm64 builds and asset publishing): [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)

## Current runtime

- Production default: Lean **4.36.0** Init (`-O3`, wasm32); **Std / Batteries load on demand in production** (engineering lessons mount them through `requires`, and the editor can load and release them manually).
- Experimental branch runtime: wasm64 (Memory64 + GMP; consumption manifest in `config/lean4-wasm64-runtime.json`, supporting `Std` and **full Mathlib 4 (10,035 modules)** on-demand chunk loading). Compiler builds and upgrade procedures are maintained in [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm).
- Asset manifests: [config/lean4-runtime.json](../config/lean4-runtime.json) (about 102 MiB of zstd chunks, including `extensions`) and [config/lean4-wasm64-runtime.json](../config/lean4-wasm64-runtime.json).
