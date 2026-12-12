<h3>English | <a href="README.zh-CN.md">简体中文</a></h3>

# Lean Init IDE

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Qedium/lean-init-ide/badge)](https://scorecard.dev/viewer/?uri=github.com/Qedium/lean-init-ide)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17023/badge)](https://www.bestpractices.dev/projects/17023)
[![Ruanyf Weekly #420](https://img.shields.io/badge/Ruanyf%20Weekly-Issue%20420-orange)](https://github.com/ruanyf/weekly/blob/master/docs/issue-420.md)

**A real Lean 4.36.0 theorem prover running in your browser — bringing rigorous formal mathematics to everyone with zero installation.**

No regex mocks and no hidden cloud runner: the full Lean 4.36.0 compiler and language server are compiled to WebAssembly by [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm) and run inside local Web Workers. One wrong step gets caught immediately with a red underline; get it right and the prover simply replies `no goals`, while your code never leaves your machine.

**Live**: <https://criticalthinking.de5.net> (fallback: <https://lean-init-ide.pages.dev>) · [Playground](https://criticalthinking.de5.net/en/playground) · [Proof Games](https://criticalthinking.de5.net/en/game) · [Challenges](https://criticalthinking.de5.net/en/challenges)

![Lean Init IDE browser playground and live Goal panel](docs/assets/screenshot-playground.png)

![Interactive Proof Games hub (Natural Number Game NNG4, Set Theory & Logic)](docs/assets/screenshot-game.png)

## Core experience

- **5-second zero-download preview**: the home page includes a zero-download interactive demo showing `⊢` goals shrinking step by step; all 27 bilingual lessons and their sticky **Goal walkthrough panel** work immediately before you ever press Run.
- **27 bilingual lessons**: three progressive tracks take learners from everyday intuition to formal mathematics and real-world engineering verification, syncing live diagnostics and `⊢` states right back to the Goal panel.
- **Interactive Proof Games (`/en/game`)**: play the **Natural Number Game (NNG4, 79 levels)**, **Set Theory Game (24 levels)**, and **Logic Game (18 levels)** directly in the browser with plain-language Goal translations, anti-footgun tactic/lemma cards, and a step timeline.
- **Math Challenges (`/en/challenges`)**: four themed zones (⚡ Free Arena, ⚖️ Truth Court, 🔧 Contract Hunt, 👑 Open Conjecture Hall) with one-click play cards that replace `sorry` and shareable per-puzzle links.
- **Zero-download axiomatic reals**: analysis lessons include [`lean/AxiomaticReal.lean`](lean/AxiomaticReal.lean), an `Init`-only complete ordered field `ℝ` with `sSup`, absolute value, and ε-δ templates so wasm32 can teach calculus without pulling Mathlib's real-number chunks. See the [module guide](docs/AXIOMATIC-REAL.en.md).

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
| `first-proof` | Your first leak-proof proof | Reading context above `⊢`, `rfl`, `exact` |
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
| `code-sorting` | Prove insertion sort never sorts wrong | `Sorted`, `sorted_insert`, `mem_sort` |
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

## Runtime capabilities & boundaries

| Dimension | `wasm32` (default) | `wasm64` (experimental) |
| --- | --- | --- |
| Built-in core | `Init` (~102 MiB / 107 MB first download, zstd-compressed) | `Init` (separate 64-bit runtime manifest) |
| On-demand packs | `Std` (~68 MiB), `Batteries` (~4.8 MiB); no Mathlib pack | `Std / Lean` core + **full Mathlib 4 (10,035 modules)** loaded chunk-by-chunk by `import` closure |
| Memory guards | Low-memory (`deviceMemory ≤ 4`) & Save-Data devices wait for **Start Lean** | 8 GiB desktop / 2.5 GiB mobile budgets, idle soft-recycle, blocks umbrella `import Mathlib` |
| Best for | Lessons, Proof Games, challenges, engineering tracks & `AxiomaticReal` | Proofs needing `ring` / `linarith` / `norm_num` or advanced Mathlib modules |
| Browser support | Requires COOP/COEP cross-origin isolation & `SharedArrayBuffer` (Chromium desktop/mobile best) | Same, plus WebAssembly Memory64 support (Chromium desktop best) |

After the first download, assets stay in persistent browser cache so return visits typically boot in 4–7 seconds; see the [Mathlib 4 on-demand support matrix](docs/MATHLIB-SUBSET.en.md) for closure budgets. Runtime telemetry carries no cookies, user code, or device fingerprints and respects Do Not Track (see the [privacy notice](https://criticalthinking.de5.net/en/privacy)).

## Architecture

```mermaid
flowchart LR
  UI["Browser UI · Monaco Editor<br/>Lessons / Proof Games / Challenges / Goal Panel"]
  Worker["Web Worker · Lean 4.36.0 LSP<br/>wasm32 / wasm64 · SharedArrayBuffer"]
  Cache["Persistent Browser Cache<br/>CacheStorage + OPFS"]
  SW["Service Worker<br/>4 MiB Range Chunks + SHA-256 Verify"]
  CDN["Same-Origin /cdn/ Gateway<br/>Cloudflare Pages Functions"]
  R2["Cloudflare R2<br/>zstd Runtime & Extension Packs"]

  UI <-->|"LSP / plainGoal"| Worker
  Worker <-->|"verified reads / lazy mount"| Cache
  Worker -->|"cold start / on-demand packs"| SW
  SW <-->|"same-origin range fetch"| CDN
  CDN <-->|"internal binding"| R2
```

- **Language layer**: Monaco is decoupled from the self-built Lean Wasm runtime; Lean 4.36.0 runs in Web Workers under COOP/COEP + `SharedArrayBuffer` and speaks LSP over a shared ring buffer.
- **Asset layer**: the Service Worker fetches 4 MiB ranges from Cloudflare R2 through the same-origin `/cdn/` gateway and verifies every chunk with SHA-256, with main-thread exponential-backoff retries and same-origin static fallback; verified assets persist in CacheStorage / OPFS.
- **App & build chain**: the site is static and Pages Functions only serve `/cdn/` and telemetry; see [architecture & runtime distribution](docs/ARCHITECTURE.en.md) for details, and [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm) for the compiler build and release pipeline.

## Local development

Requires **Node 24+** and **pnpm 12** (see [.node-version](.node-version) and [package.json](package.json)).

```bash
pnpm install         # install dependencies
pnpm run dev         # start dev server (downloads and verifies runtime assets on first run)
pnpm run build:web   # front-end build only, skipping runtime asset download
pnpm test            # run Vitest unit tests with coverage thresholds
pnpm run smoke       # production smoke check after a release
```

Run the full quality gate before committing; commands and coverage thresholds are listed in [local development & quality gates](docs/DEVELOPMENT.en.md#quality-gates).

## Community & contributing

Please use public channels first so answers stay searchable:

- **Discussions & community tracks ([Discussions](https://github.com/Qedium/lean-init-ide/discussions))**: follow the [Public Roadmap & TODO (#74)](https://github.com/Qedium/lean-init-ide/discussions/74), join [Community i18n (#154)](https://github.com/Qedium/lean-init-ide/discussions/154), [Lesson Testing & Pedagogy (#155)](https://github.com/Qedium/lean-init-ide/discussions/155), or [Proof Arcade Challenges (#75)](https://github.com/Qedium/lean-init-ide/discussions/75), ask in [Q&A](https://github.com/Qedium/lean-init-ide/discussions/categories/q-a), or pitch in [Ideas](https://github.com/Qedium/lean-init-ide/discussions/categories/ideas).
- **Issues & Pull Requests**: report reproducible bugs or claim tasks in [Issues](https://github.com/Qedium/lean-init-ide/issues) (filter [`good first issue`](https://github.com/Qedium/lean-init-ide/labels/good%20first%20issue) for starter tasks; file WASM runtime or build-chain issues in [Qedium/lean4-wasm Issues](https://github.com/Qedium/lean4-wasm/issues)). Read [CONTRIBUTING.en.md](CONTRIBUTING.en.md) and [AGENTS.md](AGENTS.md) before opening a [Pull Request](https://github.com/Qedium/lean-init-ide/pulls).
- **Private contact**: for security reports, licensing, or partnerships, email <sumingkai1@outlook.com>.

## Docs & license

Technical documentation is maintained in both English and Chinese:

- [Docs index](docs/README.en.md) ([简体中文](docs/README.md)) · [Architecture & runtime distribution](docs/ARCHITECTURE.en.md) ([简体中文](docs/ARCHITECTURE.md))
- [Architecture decisions (ADR)](docs/DECISIONS.en.md) ([简体中文](docs/DECISIONS.md)) · [Local development & quality gates](docs/DEVELOPMENT.en.md) ([简体中文](docs/DEVELOPMENT.md))
- [CI / CD workflow map](docs/CI.en.md) ([简体中文](docs/CI.md)) · [Deployment, telemetry & troubleshooting](docs/OPERATIONS.en.md) ([简体中文](docs/OPERATIONS.md))

Dual-licensed; choose either [Apache License 2.0](LICENSE) or [Mulan Permissive Software License v2](LICENSE-MULAN) (SPDX: `(Apache-2.0 OR MulanPSL-2.0)`).
