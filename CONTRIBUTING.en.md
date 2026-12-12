# Contributing

> This page covers "how to participate". For hard constraints, module boundaries and known traps see
> [AGENTS.md](AGENTS.md); for commands, coverage thresholds and local pitfalls see
> [local development](docs/DEVELOPMENT.en.md); for workflows and branch protection see the
> [CI / CD workflow map](docs/CI.en.md).
> Scheduling and priorities are tracked in the [roadmap and public TODO #74](https://github.com/Qedium/lean-init-ide/discussions/74).

[简体中文](CONTRIBUTING.md) | English

## Pick a path first

| What you want to do | Where to go |
| --- | --- |
| Report a reproducible site bug, broken lesson snippet or concrete mistranslation | Open an [Issue](https://github.com/Qedium/lean-init-ide/issues) with the matching template (Bug / Lesson bug / Translation & i18n) |
| WASM runtime, LSP or build-chain issue | [Qedium/lean4-wasm Issues](https://github.com/Qedium/lean4-wasm/issues) |
| Ask usage questions, share ideas, sign up for i18n, review lesson pedagogy or pitch puzzles | [Discussions](https://github.com/Qedium/lean-init-ide/discussions): [Q&A](https://github.com/Qedium/lean-init-ide/discussions/categories/q-a) · [Ideas](https://github.com/Qedium/lean-init-ide/discussions/categories/ideas) · [Roadmap #74](https://github.com/Qedium/lean-init-ide/discussions/74) · [i18n #154](https://github.com/Qedium/lean-init-ide/discussions/154) · [Lesson Pedagogy #155](https://github.com/Qedium/lean-init-ide/discussions/155) · [Puzzle Call #75](https://github.com/Qedium/lean-init-ide/discussions/75) |
| Change code, add lessons, fix docs | Branch from the latest `origin/main` and open a PR; see the workflow below |
| Claim an engineering task | Comment on a claimable item in [#74](https://github.com/Qedium/lean-init-ide/discussions/74) or an open [Issue](https://github.com/Qedium/lean-init-ide/issues) with your plan |

The runtime and compiler toolchain (wasm32 / wasm64 builds, explicit-stack patches, five-layer
consistency gates, R2 / ModelScope release scripts) live in
[Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm). **Open runtime / LSP / build-chain
issues directly in that repository**; this repository only consumes the
`config/lean4-runtime.json` and `config/lean4-wasm64-runtime.json` contracts.

## Local development

Requires **Node 24+**, and only `pnpm` is allowed for package management (`pnpm-lock.yaml` is the only
lockfile; npm / yarn will pollute it).

```bash
pnpm install         # install dependencies and apply the @wasm-idle/lsp patches
pnpm run dev         # dev server; downloads and verifies runtime assets on first run
pnpm run build:web   # front-end build only, skipping asset download (this is what CI uses)
pnpm run preview     # preview the build output
```

Two Windows notes: `pnpm audit` needs an explicit `--registry=https://registry.npmjs.org` (the mirror
does not support audit POST requests); the first install pulls native binaries, so if antivirus flags
them, add the pnpm install directory and `node_modules` to the exclusion list.

## Testing and regression

Do **not** run the full suite locally: push a branch and open a PR, and `CI · 应用` automatically trims
and runs the complete gate by change scope. Run these on demand for a quick confirmation:

| Command | What it confirms |
| --- | --- |
| `pnpm run format:check` | Prettier formatting (Markdown is excluded by `.prettierignore`) |
| `pnpm run lint` | ESLint for the app, scripts and configuration |
| `pnpm run typecheck` | Three tsconfigs: app / Service Worker / Pages Functions |
| `pnpm test` | Vitest + coverage thresholds |
| `pnpm run verify:docs` | Docs invariants: broken links, ghost commands, version and lesson-count sync |
| `pnpm run verify:manifest` | Asset manifest structure (unique keys, sha256 format, same-origin baseUrl) |
| `pnpm run verify:build` | Artifact contract: `#app` mount point, `sw.js`, `_routes.json`, COOP/COEP, size budget |

When changing the editor or runtime-consumption chain, local E2E requires the same-origin gateway
(matching production `/cdn` semantics):

```bash
pnpm run gateway     # in a separate terminal
pnpm run e2e         # real browser: initialize / diagnostics / Nat.add
pnpm run e2e:lessons # run every code block in every lesson; any error-level diagnostic fails
pnpm run e2e:ui      # multi-viewport WASM-free UI contract
```

`pnpm run preview` cannot replace production judgement: it has no Pages Functions, and `/cdn` falls back
to ranges.

When adding or updating unit tests, follow function-scoped organization:

- **Group `describe` blocks by exported function or module capability**: avoid appending every case
  into a single top-level `describe`.
- **Update in place instead of appending**: when changing existing behavior without expanding the
  public API surface, update or consolidate existing function-scoped test cases rather than appending
  new regression tests at the tail.
- **Name contracts, not patch history**: avoid historical or patch-narrative titles (e.g., `fix…`,
  `B2:`, `no longer…`, or Issue/PR numbers); keep cross-module scenario tests separate and concise.

## Opening a PR

1. **Branch cleanly from the latest `origin/main`**, one concern per PR. Suggested branch names:
   `fix/…`, `feat/…`, `docs/…`.
2. **Commit message**: `<type>(<scope>): one-line conclusion`, for example
   `fix(panel): stop diagnostics from being squeezed into one line by logs`.
3. **Do not push directly to `main`**, and do not merge PRs on someone else's behalf without permission.
4. **Fill in the bilingual PR template**: place the `<details><summary>简体中文</summary>` fold **at the top** before the English `## Summary` (enforced by CI `PR Body Gate`), followed by related Issue / Discussion links, verification checkboxes and red-line self-check.
5. **Wait for `CI · 应用` to be fully green** before asking for review; docs-only changes take the
   5-second `docs-check` tier.

## Content and copy

- **User-visible copy must be added in Chinese and English together**: the key set in `src/i18n/` is
  strictly enforced by the `locale-parity` test; adding only Chinese turns CI red.
- **Lesson code must stay within what the runtime can load**: only `Init` by default; engineering lessons
  may use `Std` / `Batteries`; full Mathlib 4 (10,035 modules) is loaded on demand by `import` closure
  only under experimental wasm64.
- **Do not write `simp` calls that blow the stack**: combinations such as
  `simp [Nat.succ_add, Nat.add_succ]` form rewrite loops and overflow the worker stack. Use
  `simp only [...]` / `rw [...]` in default examples. Details are in [AGENTS.md](AGENTS.md) and the
  [architecture decision records](docs/DECISIONS.en.md).
- **Read before changing lessons**: [lesson and i18n guide](src/i18n/AGENTS.md).

## Platform red lines

If a change touches any of the following, explain the impact and rollback plan in the PR description (the
full list is in section 3 of [AGENTS.md](AGENTS.md)):

- Cross-origin isolation COOP / COEP and `SharedArrayBuffer` must not be removed; do not add a second
  user-accessible origin (it would break the origin-isolated persistent cache).
- Core CSP allowances (`'wasm-unsafe-eval'`, `blob:`, `https://*.modelscope.cn`, `data:`) must not be
  removed.
- The R2 binding name is fixed as `LEAN_ASSETS` (`ASSETS` is reserved by Pages).
- Changing asset content requires syncing the manifest byte counts / SHA-256 and `cacheKey`; extension
  packs use an independent `h=<sha256>` and must not force a change to the base `cacheKey`, otherwise all
  users must re-download the 100 MB-class `Init`.
- Telemetry must not collect user Lean code, cookies or device fingerprints.

## Security and privacy

Do not open a public Issue for a security problem; report it privately through the channel in
[SECURITY.md](SECURITY.md).

## Code of conduct

Criticize ideas, not people: sharp criticism of a proposal is fine, attacks on the submitter are not.
Accounts that repeatedly spam, post ads or deliberately waste maintainers' time will be muted.
