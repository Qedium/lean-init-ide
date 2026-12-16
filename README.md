<h3>English | <a href="README.zh-CN.md">简体中文</a></h3>

# Lean Init IDE

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Qedium/lean-init-ide/badge)](https://scorecard.dev/viewer/?uri=github.com/Qedium/lean-init-ide)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17023/badge)](https://www.bestpractices.dev/projects/17023)
[![Ruanyf Weekly #420](https://img.shields.io/badge/Ruanyf%20Weekly-Issue%20420-orange)](https://github.com/ruanyf/weekly/blob/master/docs/issue-420.md)

**Write and check real Lean 4.36.0 mathematical proofs directly in your browser—no local installation required.**

Every proof is checked by the real Lean 4.36.0 compiler running locally on your device (built by [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)), not a regex mock or remote server. When a step is wrong, Lean flags it immediately; when every goal is solved, it replies `no goals`. Reading lessons and trying the home-page preview downloads nothing; the first time you click **Run**, the browser downloads ~102 MiB of compressed runtime files and caches them locally. Your code never leaves your machine (optional anonymous runtime telemetry carries no cookies, user code, or device fingerprints and honors Do Not Track; see the [privacy notice](https://criticalthinking.de5.net/en/privacy)).

**Start in 30 seconds** (desktop Chrome or Edge recommended):

- **Brand new to Lean?** Start with [Interactive Proof Games](https://criticalthinking.de5.net/en/game) or the [Home page & 27 guided lessons](https://criticalthinking.de5.net) (backup mirror: <https://lean-init-ide.pages.dev>).
- **Already know Lean?** Jump straight into the [Playground](https://criticalthinking.de5.net/en/playground) or [Math Challenges](https://criticalthinking.de5.net/en/challenges).

![Lean Init IDE browser playground and live Goal panel](docs/assets/screenshot-playground.png)

![Interactive Proof Games hub (Natural Number Game NNG4, Set Theory & Logic)](docs/assets/screenshot-game.png)

## What you can do

- **Instant reading before any download**: try the 5-second interactive preview on the home page and read all 27 bilingual lessons with the step-by-step **Goal walkthrough panel** (showing how each proof goal `⊢` shrinks) before starting the compiler.
- **27 bilingual lessons**: three progressive tracks from first-time intuition to formal math and software verification, synced with live compiler diagnostics.
- **Interactive Proof Games (`/en/game`)**: play the **Natural Number Game (NNG4, 79 levels)**, **Set Theory Game (24 levels)**, and **Logic Game (18 levels)** with plain-language goal explanations, tactic/lemma reference cards, and a step timeline.
- **11 Math Challenges (`/en/challenges`)**: four themed zones (Free Arena, Truth Court, Contract Hunt, and Open Conjecture Showcase for exploring formal statements of famous open problems) with one-click starter cards and shareable puzzle links.
- **Axiomatic reals for calculus lessons**: analysis lessons bundle [`lean/AxiomaticReal.lean`](lean/AxiomaticReal.lean), an `Init`-only axiomatic complete ordered field `ℝ` (`sSup`, absolute value, ε-δ templates) so `wasm32` can teach analysis without downloading Mathlib chunks. _Note_: this teaching module declares custom `axiom`s (visible in `#print axioms` and not interchangeable with Mathlib's constructed `Real`; see [module guide](docs/AXIOMATIC-REAL.en.md) and planned zero-axiom replacement [#192](https://github.com/Qedium/lean-init-ide/issues/192)).

| Learning path | Who it is for | Lessons |
| --- | --- | --- |
| Getting started | Complete beginners building intuition for interactive proving and `⊢` | 9 |
| Math & verification | Readers with mathematical intuition translating paper proofs into Lean | 13 |
| Engineering | Backend, systems, and security engineers verifying data structures and invariants | 5 |

<details>
<summary>Expand all 27 lessons</summary>

### Getting started (9)

| Lesson | Topic | Key moves |
| --- | --- | --- |
| `what-is-lean` | A compiler that does math homework | `#eval`, `#check`, `rfl` |
| `first-proof` | Your first verified proof | Reading context above `⊢`, `rfl`, `exact` |
| `implication` | Write an if…then… proof function | `intro`, `apply`, `exact` |
| `connectives` | Pack and unpack: ∧ and ∨ | `⟨hp, hq⟩`, `h.1` / `h.2`, `cases` |
| `induction` | Dominoes: induction is recursion | `induction ... with`, `simp only` |
| `rewrite` | Ctrl+H, but for proofs | `rw [Nat.add_comm]`, `rw [h]` |
| `simp` | Let `simp` clean up | `simp`, `simp only [Nat.succ_add]` |
| `quantifiers` | ∀ passes an argument, ∃ hands in a sample | `∀` as a function, `⟨n, proof⟩`, unpacking ∃ |
| `list-structure` | Build your own data structure | List `nil` / `cons`, `structure`, `#eval` |

### Math & verification (13)

| Lesson | Topic | Key moves |
| --- | --- | --- |
| `math-proof-style` | Translating a paper draft into Lean | `rcases`, `refine`, `by_cases`, `induction` |
| `math-divisibility` | Divisibility is multiplication in disguise | Existential `∣`, transitivity, `dvd_add` |
| `math-parity` | Your first complete parity proof | `Even` / `Odd`, unpacking ∃, `grind` |
| `math-gcd` | Specifying the greatest common divisor | `IsGcd`, proving `Nat.gcd` meets it, uniqueness |
| `math-primes` | Proof by contradiction, with primes | `Prime`, refutation, arbitrary divisors |
| `math-sets` | A set is just a function returning Prop | Predicate sets, `Subset`, union |
| `math-functions` | Injective, surjective, bijective | Function properties, composition |
| `math-relations` | Equivalence relations: three rules for sorting data | `IsEquivalence`, same-length relation |
| `math-strong-induction` | Strong induction: borrow every earlier step | `Nat.strongRecOn`, exponential bound |
| `code-sorting` | Prove insertion sort preserves order | `Sorted`, `sorted_insert`, `mem_sort` |
| `code-sum` | Why concatenating two lists preserves sums | `sum`, `sum_append`, structural induction |
| `math-axioms` | The cheat detector: `sorry` and `#print axioms` | `#print axioms`, `sorryAx` |
| `math-mathlib` | From the browser sandbox to Mathlib | Built-in library boundary, local full toolchain |

### Engineering (5, based on Std + Batteries)

| Lesson | Topic | Key moves |
| --- | --- | --- |
| `eng-hashmap` | No more KeyNotFound or runtime panics | `Std.HashMap`, `k ∈ m`, `m[k]'h` |
| `eng-bitvec` | Bit operations and overflow guards | `BitVec`, `UInt32` / `UInt64`, `decide`, `Nat.mod_eq_of_lt` |
| `eng-rbmap` | Not a toy list: ordered TreeMap | `Std.TreeMap`, `insert` / `get?`, lookup-after-insert |
| `eng-array-bounds` | Eliminate out-of-bounds access | `Array.getElem?_eq_getElem`, `i < arr.size` in the signature |
| `eng-state-machine` | State machines and ledger conservation | `structure` + `HashMap`, `transfer`, conservation, non-negative balances |

</details>

## When to use Lean Init IDE vs. local elan or Lean4Web

| Tool | Best for | Tradeoffs |
| --- | --- | --- |
| **Lean Init IDE (this project)** | Zero-install learning, bilingual lessons/games, privacy-preserving local browser execution, classroom demos without backend compute costs | Single-file browser sandbox; first run downloads ~102 MiB (`wasm32`); experimental `wasm64` Mathlib needs Memory64 desktop browsers and high RAM |
| **Lean4Web** | Quick browser sharing with server-side compute and full Mathlib without client RAM pressure | Depends on remote server availability, latency, and server compute quotas; code is sent to a remote server |
| **Local `elan` + VS Code** | Research, multi-file `lakefile.toml` projects, custom Lake dependencies, heavy Mathlib elaboration, full Infoview RPC/Widgets | Requires local toolchain installation and gigabytes of local build cache |

**What this browser sandbox cannot do**: multi-file Lake projects, arbitrary third-party Lake packages, local filesystem/network I/O, native FFI, or full VS Code Infoview RPC widgets.

## Runtime capabilities, costs & boundaries

| Dimension | `wasm32` (production default) | `wasm64` (experimental) |
| --- | --- | --- |
| Consumer manifest | [`config/lean4-runtime.json`](config/lean4-runtime.json) | [`config/lean4-wasm64-runtime.json`](config/lean4-wasm64-runtime.json) |
| First-run base download | `Init`: **~102 MiB** (107 MB, zstd-compressed) | `Init`: **~106 MiB** (zstd-compressed) |
| On-demand extensions | `Std` (~68 MiB), `Batteries` (~4.8 MiB); no Mathlib | `Std / Lean` core (~335 MiB) + **full Mathlib 4 (10,035 modules)** fetched chunk-by-chunk by `import` closure (1.5 GiB total pool; umbrella `import Mathlib` blocked) |
| Memory & device guards | Low-memory (`deviceMemory ≤ 4`) & Save-Data devices wait for manual **Start Lean** | 8 GiB desktop / 2.5 GiB mobile budgets, idle soft-recycle |
| Browser compatibility | Modern browsers supporting COOP/COEP + `SharedArrayBuffer` (desktop Chromium best) | Requires WebAssembly Memory64 + high available RAM (desktop Chromium best; unsupported browsers or low-RAM mobile devices should stay on `wasm32`) |

**Measured startup & memory baseline** ([`config/perf-baseline.json`](config/perf-baseline.json), GitHub Actions `ubuntu-latest` Chrome CI): warm start + first diagnostic takes ~4.9 s on `wasm32` (linear memory peak ~443 MiB) and ~6.0 s on `wasm64` (linear memory peak ~1.33 GiB, OPFS cache ~289 MiB). Real-world latency depends on device CPU, RAM, and network speed. For Mathlib tactic closure sizes, see the [Mathlib 4 on-demand support matrix](docs/MATHLIB-SUBSET.en.md).

## Proven boundary vs. planned roadmap

- **Production default (GA)**: Lean 4.36.0 `wasm32` local Web Worker LSP, `Init` + on-demand `Std`/`Batteries`, 27 bilingual lessons, 3 Proof Games (79 + 24 + 18 levels), 11 Challenges, and `AxiomaticReal`.
- **Experimental**: Lean 4.36.0 `wasm64` with on-demand full Mathlib 4 (10,035 modules) chunk loading, guarded by memory budgets and closure limits.
- **Planned roadmap (not yet shipped)**: pure-`Init` zero-axiom real construction ([#192](https://github.com/Qedium/lean-init-ide/issues/192)), `wasm32` lightweight teaching tactic pack ([#191](https://github.com/Qedium/lean-init-ide/issues/191)), multi-locale SSG (`ja`/`de`/`fr`/`ko`, [#127](https://github.com/Qedium/lean-init-ide/issues/127)), and broader milestones tracked exclusively in [Public Roadmap & TODO (#74)](https://github.com/Qedium/lean-init-ide/discussions/74).

How the browser, Service Worker, R2 `/cdn/` gateway, and `Qedium/lean4-wasm` build chain fit together is documented in [Architecture & runtime distribution](docs/ARCHITECTURE.en.md) (instead of duplicating the full diagram here).

## Local development & self-hosting

Requires **Node 24+** and **pnpm 12** (see [.node-version](.node-version) and [package.json](package.json)).

```bash
pnpm install           # install dependencies
pnpm run dev           # start dev server (downloads ~102 MiB runtime assets on first run)
pnpm run build:web     # front-end build only, skipping runtime asset download
pnpm run format:check  # check Prettier formatting
pnpm run verify:docs   # verify docs-as-code invariants and links
pnpm test              # run Vitest unit tests with coverage thresholds
pnpm run smoke         # post-release smoke check against a deployed target
```

**Self-hosting note**: the runtime requires cross-origin isolation (`Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`) and CSP `'wasm-unsafe-eval'` (see [`public/_headers`](public/_headers)), plus Cloudflare R2 binding `LEAN_ASSETS` in [`wrangler.toml`](wrangler.toml). Full deployment and quality-gate instructions live in [Local development](docs/DEVELOPMENT.en.md#quality-gates) and [Operations & deployment](docs/OPERATIONS.en.md).

## Community & contributing

Please use public channels first so answers stay searchable:

- **Discussions & community tracks ([Discussions](https://github.com/Qedium/lean-init-ide/discussions))**: follow the [Public Roadmap & TODO (#74)](https://github.com/Qedium/lean-init-ide/discussions/74), join [Community i18n (#154)](https://github.com/Qedium/lean-init-ide/discussions/154), [Lesson Testing & Pedagogy (#155)](https://github.com/Qedium/lean-init-ide/discussions/155), or [Proof Arcade Challenges (#75)](https://github.com/Qedium/lean-init-ide/discussions/75), ask in [Q&A](https://github.com/Qedium/lean-init-ide/discussions/categories/q-a), or pitch in [Ideas](https://github.com/Qedium/lean-init-ide/discussions/categories/ideas).
- **Issues & Pull Requests**: report reproducible bugs or claim tasks in [Issues](https://github.com/Qedium/lean-init-ide/issues) (filter [`good first issue`](https://github.com/Qedium/lean-init-ide/labels/good%20first%20issue) for starter tasks; file WASM runtime or build-chain issues in [Qedium/lean4-wasm Issues](https://github.com/Qedium/lean4-wasm/issues)). Read [CONTRIBUTING.en.md](CONTRIBUTING.en.md) and [AGENTS.md](AGENTS.md) before opening a [Pull Request](https://github.com/Qedium/lean-init-ide/pulls).
- **Private contact**: for security reports, licensing, or partnerships, email <sumingkai1@outlook.com>.

## Docs & license

Browse the complete bilingual documentation map in **[docs/README.en.md](docs/README.en.md)** ([简体中文](docs/README.md)), including Architecture, Mathlib 4 support matrix, ADRs, CI workflows, Operations, and Browser QA.

Dual-licensed; choose either [Apache License 2.0](LICENSE) or [Mulan Permissive Software License v2](LICENSE-MULAN) (SPDX: `(Apache-2.0 OR MulanPSL-2.0)`).

---

_Adversarial review rationale & boundary audit archive for this README: [Doc Tavern #246](https://github.com/Qedium/lean-init-ide/discussions/246)._
