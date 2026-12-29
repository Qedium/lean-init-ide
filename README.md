# Lean Init IDE

English | [简体中文](README.zh-CN.md)

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Qedium/lean-init-ide/badge)](https://scorecard.dev/viewer/?uri=github.com/Qedium/lean-init-ide)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17023/badge)](https://www.bestpractices.dev/projects/17023)
[![DOI](https://img.shields.io/badge/DOI-10.5281%2Fzenodo.25445877-blue)](https://doi.org/10.5281/zenodo.25445877)

**Write and check real Lean 4.36.0 proofs directly in your browser—no local toolchain required.**

- **Live site**: [criticalthinking.de5.net](https://criticalthinking.de5.net) · Backup: [lean-init-ide.pages.dev](https://lean-init-ide.pages.dev)
- **Quick entry**: [Playground](https://criticalthinking.de5.net/en/playground) · [27 guided lessons](https://criticalthinking.de5.net/en) · [Interactive Proof Games](https://criticalthinking.de5.net/en/game) · [11 Challenges](https://criticalthinking.de5.net/en/challenges)

Every proof runs locally via WebAssembly ([Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)); code stays on your device (see the [privacy notice](https://criticalthinking.de5.net/en/privacy)).

![Lean Init IDE browser playground and live Goal panel](docs/assets/screenshot-playground.png)

![Interactive Proof Games hub (Natural Number Game NNG4, Set Theory & Logic)](docs/assets/screenshot-game.png)

## What is included

- **27 bilingual lessons**: Getting started (9), Math & verification (13), and Engineering (5), readable before downloading the compiler.
- **3 Proof Games**: Natural Number Game (NNG4, 79 levels), Set Theory Game (24 levels), and Logic Game (18 levels).
- **11 Math Challenges**: starter cards, shareable `#codez=` links, and formal statements of open problems.

## Runtime & boundaries

| Dimension | `wasm32` (production default) | `wasm64` (experimental) |
| --- | --- | --- |
| Manifest | [`config/lean4-runtime.json`](config/lean4-runtime.json) | [`config/lean4-wasm64-runtime.json`](config/lean4-wasm64-runtime.json) |
| First-run download | `Init`: **~102 MiB** (zstd) | `Init`: **~106 MiB** (zstd) |
| On-demand libraries | `Std` (~68 MiB), `Batteries` (~4.8 MiB), `InitReal`, `Teaching Tactics`, `Aesop`, `Plausible` (no Mathlib) | `Std / Lean` (~335 MiB) + **full Mathlib 4 (10,035 modules)** loaded by `import` closure (1.5 GiB pool; umbrella `import Mathlib` blocked) |
| Browser support | Modern browsers with COOP/COEP + `SharedArrayBuffer` | Desktop Chromium with WebAssembly Memory64 and high RAM |

Single-file browser sandbox: multi-file Lake projects, arbitrary external Lake dependencies, disk/network I/O, and VS Code Infoview RPC widgets are not supported.

<!-- perf-baseline:start -->
**Measured startup & memory baseline** ([`config/perf-baseline.json`](config/perf-baseline.json), snapshot `2026-12-01`, GitHub Actions [Run #46617654739](https://github.com/Qedium/lean-init-ide/actions/runs/46617654739) `ubuntu-latest` chrome): warm start + first diagnostic takes ~4.9 s on `wasm32` (linear memory peak ~443 MiB) and ~6.0 s on `wasm64` (linear memory peak ~1.33 GiB, OPFS cache ~289 MiB). Real-world latency depends on device CPU, RAM, and network speed. For Mathlib tactic closure sizes, see the [Mathlib 4 on-demand support matrix](docs/MATHLIB-SUBSET.en.md).
<!-- perf-baseline:end -->

## Local development

Requires **Node 24+** and **pnpm 12** ([.node-version](.node-version), [package.json](package.json)).

```bash
pnpm install           # install dependencies
pnpm run dev           # dev server (downloads ~102 MiB runtime on first run)
pnpm run build:web     # front-end build without runtime asset download
pnpm run format:check  # Prettier check
pnpm run verify:docs   # docs-as-code invariants and links
pnpm test              # Vitest unit tests
```

Self-hosting requires `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, CSP `'wasm-unsafe-eval'` ([`public/_headers`](public/_headers)), and R2 binding `LEAN_ASSETS` ([`wrangler.toml`](wrangler.toml)). See [Architecture](docs/ARCHITECTURE.en.md), [Development](docs/DEVELOPMENT.en.md), and [Operations](docs/OPERATIONS.en.md).

## Docs, community & license

- **Docs index**: [docs/README.en.md](docs/README.en.md) ([简体中文](docs/README.md)) · [Mathlib 4 support matrix](docs/MATHLIB-SUBSET.en.md) · [ADRs](docs/DECISIONS.en.md) · [CI](docs/CI.en.md)
- **Discussions** (human community only): [Roadmap #74](https://github.com/Qedium/lean-init-ide/discussions/74) · [i18n #154](https://github.com/Qedium/lean-init-ide/discussions/154) · [Pedagogy #155](https://github.com/Qedium/lean-init-ide/discussions/155) · [Challenges #75](https://github.com/Qedium/lean-init-ide/discussions/75) · [Q&A](https://github.com/Qedium/lean-init-ide/discussions/categories/q-a) · [Ideas](https://github.com/Qedium/lean-init-ide/discussions/categories/ideas)
- **Engineering**: [Issues](https://github.com/Qedium/lean-init-ide/issues) · [CONTRIBUTING.en.md](CONTRIBUTING.en.md) · Runtime issues go to [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm/issues) · Review archive: [Doc Tavern Local Archive](docs/governance/doc-tavern/INDEX.md)
- **Contact**: <sumingkai1@outlook.com>
- **License**: Dual-licensed under [Apache-2.0](LICENSE) or [MulanPSL-2.0](LICENSE-MULAN) (`(Apache-2.0 OR MulanPSL-2.0)`).
