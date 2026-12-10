<h3>English | <a href="README.zh-CN.md">简体中文</a></h3>

# Lean Init IDE

**Qedium · Lean Init IDE** — live at <https://criticalthinking.de5.net>, source at
<https://github.com/Qedium/lean-init-ide>.

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Qedium/lean-init-ide/badge)](https://scorecard.dev/viewer/?uri=github.com/Qedium/lean-init-ide)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17023/badge)](https://www.bestpractices.dev/projects/17023)
[![Ruanyf Weekly #420](https://img.shields.io/badge/Ruanyf%20Weekly-Issue%20420-orange)](https://github.com/ruanyf/weekly/blob/master/docs/issue-420.md)

**A real theorem prover, running in your browser.**

Not a demo, not a regex mock, and your code is never quietly shipped to a server. Lean 4.36.0 is
compiled to WebAssembly by the [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)
soft fork and packed into a Web Worker together with the full language server. You write a proof, the
compiler judges it on the spot — and your code never leaves your machine.

One wrong step and it stops you with a red underline; get it right and it just replies `no goals`.
Beyond `Init`, it mounts `Std` and `Batteries` on demand on wasm32 — and loads **full Mathlib 4 (10,035
modules)** by `import` closure on demand under experimental wasm64 — across **27 bilingual interactive
lessons**, **interactive Proof Games (Natural Number Game NNG4, Set Theory & Logic)**, **math
challenges**, and a full **playground**.

Live: <https://criticalthinking.de5.net> (fallback: <https://lean-init-ide.pages.dev>)

> **Roadmap & public TODO**: [Discussion #74](https://github.com/Qedium/lean-init-ide/discussions/74) —
> P0 / P1 milestones and claimable tasks. Ongoing community tracks also live in Discussions:
> [i18n Translations (#154)](https://github.com/Qedium/lean-init-ide/discussions/154),
> [Lesson Testing & Pedagogy (#155)](https://github.com/Qedium/lean-init-ide/discussions/155), and
> [Proof Arcade Challenges (#75)](https://github.com/Qedium/lean-init-ide/discussions/75). Read
> [CONTRIBUTING.en.md](CONTRIBUTING.en.md) before you start coding.

## Start in 30 seconds

Open <https://criticalthinking.de5.net>, explore first, and download only when needed:

- **Try in 5 seconds with zero download**: the home page includes an interactive zero-download demo showing
  how `⊢` shrinks step by step, and every lesson's prose and right-hand **Goal walkthrough panel** work
  without starting the compiler.
- **Press Run for the real prover**: the first start downloads about 102 MiB (107 MB) of Init
  (zstd-compressed and verified by SHA-256), then stays cached in the browser so return visits take
  roughly 4–7 seconds.
- **Friendly to lower-spec devices**: low-memory devices (`navigator.deviceMemory ≤ 4`) and Save-Data
  browsers wait for an explicit **Start Lean** click; requires cross-origin isolation (COOP/COEP) and
  `SharedArrayBuffer` (Chromium desktop and mobile layouts are both supported).

## How it differs from yet another sandbox

Spot-checking a few test values only verifies those examples. Lean checks mathematical logic across every
possible input at once.

- **A real compiler, not a mock.** Lean 4.36.0 is compiled to WebAssembly by the soft fork, so parsing,
  elaboration and diagnostics all happen in a local Web Worker. No regex ever guesses whether a proof is valid.
- **Step-by-step Goal panel & live diagnostics.** All 27 lessons include a sticky **Goal panel** that
  steps through the target state and updates live when you run snippets; opening an exercise or challenge
  in the playground keeps its prompt and collapsible hint pinned above the editor.
- **Init + Std + Batteries + full Mathlib 4 on demand.** Only `Init` downloads by default; engineering
  lessons and the playground mount `Std` (~68 MiB) and `Batteries` (~4.8 MiB) on demand on wasm32, while
  experimental wasm64 loads **full Mathlib 4 (10,035 modules)** chunk-by-chunk from your `import` closure
  with a multi-layer memory guard.
- **27 lessons + interactive Proof Games + math challenges.** Three structured paths take learners from
  everyday intuition to real data structures and state machines, alongside playable Proof Games
  (Natural Number Game NNG4, Set Theory, Logic) and standalone proof puzzles.
- **Zero-download axiomatic reals.** For analysis lessons, `lean/AxiomaticReal.lean` provides an
  `Init`-only complete ordered field `ℝ` with `sSup`, absolute value and ε-δ templates, so wasm32 can start
  calculus immediately without switching to wasm64 for `Mathlib.Data.Real.Basic` (~418 MiB chunks + Std).
  See the [module guide](docs/AXIOMATIC-REAL.en.md).

## Three learning paths

| Path | Who it is for | Lessons |
| --- | --- | --- |
| Getting started | Complete beginners building intuition for interactive proving and `⊢` | 9 |
| Math & verification | Readers with mathematical intuition translating paper proofs into Lean | 13 |
| Engineering | Backend, systems and security engineers verifying real data structures and invariants | 5 |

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

## Interactive Proof Games (NNG4, Set Theory & Logic)

Learn formal proving by playing levels directly in the browser — powered by the real Lean 4.36.0
WebAssembly engine, zero install required:

- **1-2-3 Level Game Hub** (`/en/game`, `/zh/game`): switch at the top between the **Natural Number
  Game (NNG4)**, **Set Theory Game**, and **Logic Game**, pick a world from the progress-tracked
  world directory, and jump straight into any level (`/<lang>/game/<slug>`).
- **Beginner-friendly Natural Language Goal mode**: translates live `⊢` goals into plain English /
  Chinese by default (with subtle raw Lean syntax underneath and a one-click toggle to raw Lean).
- **Anti-footgun tactic & lemma pills**: clicking any unlocked tactic or theorem opens an inline
  quick guide (signature, examples, and *Fill Input* / *Run Now*) instead of firing blindly.
- **Step timeline, Undo & autocomplete**: inspect any historical step in the horizontal step tabs,
  rewind or replay cleanly, and get lightweight prefix autocomplete as you type.

## Math challenges

If you would rather start from a classic puzzle than lesson one:

- `/zh/challenges` and `/en/challenges` group puzzles into four themed zones: ⚡ Free Arena, ⚖️ Truth
  Court, 🔧 Contract Hunt, and 👑 Open Conjecture Hall. Every challenge has its own shareable URL at
  `/<lang>/challenges/<slug>` and uses the same runtime and Service Worker cache.
- “Play cards” replace the editor’s `sorry` with a complete, compilable proof. Truth Court asks you to
  choose a true/false stance first, then loads an independent template—so mouse-only play works with
  zero syntax knowledge. Starter code only depends on `Init`.
- Prefer the full editor? Open `/<lang>/playground?challenge=<slug>`; the prompt stays pinned above the
  editor and an existing local draft is never overwritten silently.

## Limitations

- **Init by default** (wasm32); `Std` and `Batteries` are optional extension packs, and wasm32 has no Mathlib pack.
- The experimental wasm64 runtime supports **Std / Lean core** and **full Mathlib 4 (10,035 modules)**
  on demand via import-closure chunk loading (`mathlib-full`), protected by device-tier memory budgets
  and umbrella-import blocking (`import Mathlib` / `import Mathlib.Tactic`); wasm32 stays the default.
  See the [Mathlib 4 on-demand support matrix](docs/MATHLIB-SUBSET.en.md) for closure costs and limits.
- Requires cross-origin isolation (COOP/COEP) and SharedArrayBuffer; Chromium-based browsers work best.

## Privacy

The site has a [privacy notice](https://criticalthinking.de5.net/en/privacy): runtime telemetry
contains no cookies, user code or device fingerprints, and can be disabled with Do Not Track.
Page views and Core Web Vitals are collected by Cloudflare Web Analytics.

## Under the hood

- **Language layer**: Monaco + Qedium self-built Lean Wasm runtime (`wasm32` default / `wasm64` experimental); Lean 4.36.0 runs in Web Workers and speaks LSP over a shared ring buffer.
- **Cross-origin isolation**: COOP/COEP and SharedArrayBuffer let the wasm threading model run unchanged,
  which is what makes a real compiler possible in the page.
- **Asset layer**: a Service Worker fetches assets from R2 through the same-origin `/cdn/` gateway in
  4 MiB ranges, verifies each range with SHA-256, and falls back to the ModelScope mirror and a
  same-origin static copy.
  `Init` is about 102 MiB (107 MB), `Std` about 68 MiB and `Batteries` about 4.8 MiB, loaded on demand.
- **App layer**: a static site; routing, i18n and theming are all client-side, and Pages Functions
  only provide the asset gateway and the telemetry receiver.

Technical docs are available in both English and Chinese: [architecture](docs/ARCHITECTURE.en.md),
[development](docs/DEVELOPMENT.en.md), [operations](docs/OPERATIONS.en.md). The wasm32/wasm64 runtime
builder, stack patches and asset publisher live in
[Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm).

## Local development

Requires **Node 24+** and **pnpm 12** (see [.node-version](.node-version) and [package.json](package.json)).

```bash
pnpm install         # install dependencies
pnpm run dev         # dev server (downloads and verifies the runtime on first run)
pnpm run build:web   # front-end build only, skipping the runtime assets
pnpm test            # Vitest + coverage thresholds
pnpm run smoke       # production smoke test, after a release
```

Run the full gate before committing; commands and coverage thresholds are in
[development](docs/DEVELOPMENT.en.md#quality-gates).

## Contributing

Here is how to make it better:

- The full workflow (local setup, gate tiers, branch and commit conventions) is in
  [CONTRIBUTING.en.md](CONTRIBUTING.en.md).
- Read [AGENTS.md](AGENTS.md) first: hard constraints, module boundaries and known traps (in Chinese).
- One concern per commit; lesson code must stay within what the runtime can load (Init, plus Std /
  Batteries for engineering lessons).
- User-visible copy must be added in both languages; a parity test enforces the key set.
- New here? Pick a task marked *claimable* in
  [Discussion #74](https://github.com/Qedium/lean-init-ide/discussions/74), or filter by the
  [`good first issue`](https://github.com/Qedium/lean-init-ide/labels/good%20first%20issue) label.

## Contact & Community

Please use the public channels first, so others can find the answer and maintainers do not repeat
themselves:

- **Discussions & community tracks ([Discussions](https://github.com/Qedium/lean-init-ide/discussions))** →
  follow the [Public Roadmap & TODO (#74)](https://github.com/Qedium/lean-init-ide/discussions/74),
  claim translations in [Community i18n (#154)](https://github.com/Qedium/lean-init-ide/discussions/154),
  share pedagogy feedback in [Lesson Testing & Review (#155)](https://github.com/Qedium/lean-init-ide/discussions/155),
  submit puzzles in [Proof Arcade Challenges (#75)](https://github.com/Qedium/lean-init-ide/discussions/75),
  ask usage questions in [Q&A](https://github.com/Qedium/lean-init-ide/discussions/categories/q-a),
  or pitch proposals in [Ideas](https://github.com/Qedium/lean-init-ide/discussions/categories/ideas).
- **Reproducible bugs & PR-closable engineering work** → open or pick up an
  [Issue](https://github.com/Qedium/lean-init-ide/issues) with reproduction steps or a page link
  (for WASM runtime, LSP worker, or build-chain work, use
  [Qedium/lean4-wasm Issues](https://github.com/Qedium/lean4-wasm/issues)).
- **Already know how to fix it** → send a [Pull Request](https://github.com/Qedium/lean-init-ide/pulls);
  read [AGENTS.md](AGENTS.md) before you start.
- **Anything else** (partnerships, licensing, security reports and other things that should not be
  public) → email <sumingkai1@outlook.com>.

In short: if a Discussion, Issue or PR can handle it, skip the email; keep the inbox for what
genuinely should not be discussed in public.

## Docs

This README is available in English and [简体中文](README.zh-CN.md); technical docs are bilingual too:

- [Docs index](docs/README.en.md) ([简体中文](docs/README.md))
- [Architecture decisions (ADR)](docs/DECISIONS.en.md) ([简体中文](docs/DECISIONS.md))
- [CI / CD workflow map](docs/CI.en.md) ([简体中文](docs/CI.md))
- [Architecture and runtime distribution](docs/ARCHITECTURE.en.md) ([简体中文](docs/ARCHITECTURE.md))
- [Local development and quality gates](docs/DEVELOPMENT.en.md) ([简体中文](docs/DEVELOPMENT.md))
- [Deployment, telemetry and troubleshooting](docs/OPERATIONS.en.md) ([简体中文](docs/OPERATIONS.md))

## License

Dual-licensed; pick either:

- [Apache License 2.0](LICENSE)
- [Mulan Permissive Software License v2](LICENSE-MULAN)

SPDX identifier: `(Apache-2.0 OR MulanPSL-2.0)`.
