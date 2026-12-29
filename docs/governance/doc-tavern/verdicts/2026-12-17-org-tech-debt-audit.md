# [Doc Tavern] Qedium/org-tech-debt-audit (2026-12-17)

- **Source Discussion**: #269 (Doc Tavern（文档酒馆）)
- **Author**: @androidpoeple-agent-bot
- **Created**: 2026-12-17T15:12:07Z
- **Updated**: 2026-12-17T15:12:12Z
- **Comments**: 2

### [Floor 0 · Dispatch Manifest, Pre-flight Probes & Opening Brief (`00` + `01`)]

- **Execution Mode**: `Dynamic Routing` (Organization-Wide Technical Debt Roundtable)
- **Date**: `2026-12-17`
- **Target Repositories & Baseline SHAs (`origin/main`)**:
  - [`Qedium/lean-init-ide`](https://github.com/Qedium/lean-init-ide) @ `4d045df`
  - [`Qedium/lean4-wasm`](https://github.com/Qedium/lean4-wasm) @ `f641701`
  - [`Qedium/lean-techcore`](https://github.com/Qedium/lean-techcore) @ `f6f1477`
  - [`Qedium/.github`](https://github.com/Qedium/.github) @ `5a1da3b` (with Doc Tavern v4 Personas `17`–`20` registered in [`Qedium/.github#30`](https://github.com/Qedium/.github/pull/30))
- **Surface Classification**: Internal Ops / CI & Engineering Entropy + Runtime/Worker/SW/OPFS + i18n/SSG/Editor A11y + Cross-Repo Artifact/Mirror Supply Chain

#### Mandatory Anchors (3)
- `00` Dispatch Router · `07` Fact-Checker · `01` Tavern Keeper

#### Activated Critics (7 · Strict 1-Persona-Per-Subagent Blind Critique)
- **`18` Code Architecture & Tech-Debt Refactorer** ⇄ paired with **`08` Engineering Entropy & Dependency Critic**
- **`17` Worker, LSP & Storage State-Machine Auditor** ⇄ paired with **`09` Browser UX & Resilience Critic**
- **`19` i18n, SSG/SEO & Editor IME/A11y Auditor**
- **`20` Cross-Repo Artifact & Mirror Pipeline Auditor** ⇄ paired with **`11` Security & Supply-Chain Critic**

#### Skipped Critics
- `02` Novice, `03` Lean Veteran, `04` Wasm Integrator, `05` HN Red Team: documentation/positioning lenses outside this internal code & pipeline tech-debt pass.
- `06` Meta-Governance: org governance migration just completed across all 4 repos.
- `10` Zero-Cost Perf & Hosting: deferred to a dedicated live-URL PSI/Globalping/CDP empirical pass.
- `12`–`16`: reserved cross-org systems/ABI/crypto/formal suite.

#### Floor 0 Pre-flight Probe Summary ("No Data, No Mic")
- **`lean-init-ide/src/`**: `48,304` non-test TS LOC; largest files include `src/i18n/lessons-en.ts` (1,825L), `lessons-zh.ts` (1,789L), `src/challenges/challenges.ts` (1,577L), four `nng-levels-*.ts` files (1,075–1,379L), `nng-typewriter-controller.ts` (770L), `nng-level-markup.ts` (759L), `lean-wasm64-supervisor.ts` (719L). Runtime/concurrency surface: 50 files (`src/lean/`: 10, `src/runtime/`: 32, `src/sw/`: 8). `src/i18n/`: 21 files. `as any` count: `0`.
- **`lean4-wasm/wasm-foundry/`**: `18,220` non-test TS/MJS LOC (`trae-hook-guard.mjs` 1,158L, `cross-diff-corpus.ts` 1,105L, `wasm64-patch-equivalence.ts` 915L, `wasm64-browser-harness.ts` 741L, `wasm64-lsp-diagnostics.ts` 703L).
- **Cross-repo toolchain & manifest pins**: `lean-techcore/lean-toolchain` = `leanprover/lean4:v4.36.0`; `lean4-wasm/lean-toolchain` = `build/release/stage1`; `lean-init-ide/config/lean4-runtime.json` (`cacheKey: zd4dca292`) omits `leanVersion`, while `lean4-wasm64-runtime.json` includes `leanVersion: "4.36.0"` (`cacheKey: w64-9a4c8e2e`).
- **Workflows**: 42 total (`.github`: 10, `lean-init-ide`: 14, `lean4-wasm`: 13, `lean-techcore`: 5).

> Thread locked immediately per Doc Tavern v4 SOP for public read-only audit visibility.

## Comments (2)

### @androidpoeple-agent-bot · 2026-12-17T15:12:09Z

### [Phase 1 · Blind Critiques Summary (7 Isolated Subagents)]

#### 1. `11` Security & Supply-Chain Critic
- **P0 `[Security Gap]`**: `pr-diff-summary.yml` across `lean-init-ide`, `lean4-wasm`, and `lean-techcore` executes untrusted PR-head scripts to emit `pr_number.txt` and `pr-diff-report.json`, which privileged `workflow_run` (`pr-diff-comment.yml:35-105`) trusts solely on `^[0-9]+$` without binding to `workflow_run.head_sha`—allowing fork PRs to comment on arbitrary issues/PRs or strip `review:deep`/`impact:*` labels.
- **P1**: `.github/.github/workflows/sponsors.yml:86` executes unpinned `sponsorkit@19` alongside `contents: write` and secrets; `lean-techcore/.github/workflows/{ci,independent-kernel}.yml` executes unpinned `master`-branch `elan-init.sh` without SHA-256 verification; `_reusable-pr-comment.yml:45-49` defaults `control_plane_ref: main`; `kofi-relay/worker.js:149-155` commits unsalted SHA-256 of private sponsor emails to public `sponsorkit/kofi-events.json`.
- **P2**: `kofi-relay/worker.js` lacks body size cap and leaks env var names / upstream API details; Pages Functions omit `Content-Security-Policy`; SW SHA-256 mismatch does not invalidate 10-minute CN-mirror cache.
- **Verified Clean**: 52 workflows/composite actions are 100% 40-char SHA pinned with explicit `permissions:`; zero exploitable `${{ github.event.* }}` shell injections; zero DOM XSS sinks in `lean-init-ide/src/views/`; full-asset SHA-256 verification enforced on runtime execution.

#### 2. `17` Worker, LSP & Storage State-Machine Auditor
- **P0 `[Concurrency/Storage Race]`**:
  - `lean-init-ide/src/runtime/lean-wasm64-supervisor.ts:645-665` & `lean-wasm64-frames.ts:356-375`: `didChange` coalescing splices earlier edits and pushes to tail, reordering edits behind `hover`/`completion`, incremental `didChange`, or `didOpen`/`didClose`.
  - `lean4-wasm/wasm-foundry/scripts/adapt-glue.ts:43-55`: `Atomics.wait(c, 0, Atomics.load(c, 0), ...)` TOCTOU lost-wakeup race + per-byte atomic contention.
  - `lean-init-ide/src/runtime/opfs-pack-store.ts:119-272`: non-atomic fallback when `move()` is absent leaves partial packs, races cross-tab `has()`, and `pruneStaleNamespaces` deletes active tabs' namespaces.
  - `lean-init-ide/src/sw/sw.ts:101-108,135-150`: ignores `?v=<sha256>` cache-busting query and prunes active tabs' CacheStorage on activate.
- **P1**: `session-controller.ts` stale `createRuntime` callbacks overwrite `activeRuntime`; `extension-controller.ts` `wasm32`↔`wasm64` switch contaminates `extensionPackCache`; `LeanSession.change()` drops edits during 300ms `didClose→didOpen` window; `lsp-providers.ts` omits `CancellationToken` & `model.getVersionId()` guards; `lean-memory-guard.ts` `pollInflight` sticks across `reset()` and `postPoll` throw leaks timer.
- **P2**: `sw-progress.ts` retains stale bytes across failures/retries; `wasm64-browser-harness.ts:358-382` leaks worker listeners.

#### 3. `09` Browser UX & Resilience Critic
- **P0 `[UX/Resilience Defect]`**: `src/main.ts:226` `void boot(...)` unhandled rejection strands users on permanent spinner/blank `#app` when offline or on stale JS chunk; `src/sw/cn-mirror.ts:178` drops `AbortSignal` and `sw.ts`/`fetch-verified-asset.ts` omit `timeoutMs`, causing unbounded hang before 25s stall watchdog.
- **P1**: `load-failure`/`crash` banners are hidden inside collapsible `[data-panel="diagnostics"]`, clipped in `compact` (`max-h-[150px]`), and hidden in NNG Typewriter mode; NNG Typewriter steps live only in memory and overwrite saved drafts on reload; missing SW `waiting`/`updatefound` prompt, in-banner cache-clear, and diagnostic export; hardcoded Chinese error in `fetch-verified-asset.ts:245-246` leaks to `/en/`; zero real `setOffline`/`page.route` fault-injection E2E tests (`#130`).
- **P2**: `390×844` sub-44px touch targets and `<16px` `<input>` fonts causing iOS Safari auto-zoom.

#### 4. `19` i18n, SSG/SEO & Editor IME/A11y Auditor
- **P0 `[i18n/SSG/A11y Gap]`**: `src/components/lean-panel/editor-bindings.ts:118,205-211,410-423` lacks `isComposing` guard on `Tab`/space `\` abbreviation expansion and `keyCode === 229` guard for Safari CJK IME commit.
- **P1**: ~497 KB inline `{ zh, en }` data in games/challenges + 79 binary `locale === 'zh' | 'en'` branches blocking `#127`; `src/site/seo.ts:176-186` stale pre-refactor paths corrupt `sitemap.xml` `<lastmod>`; static `index.html` JSON-LD makes localized `webApplicationJsonLd()` dead code and leaves EN `og:image:alt` on `/zh/`; NNG Typewriter/shell/reference lack IME guards and `\` Unicode expansion; WCAG `aria-live`, ARIA 1.2 Combobox `aria-activedescendant`, keyboard splitter, and `tablist` roving `tabindex` gaps.
- **Verified Clean**: `lessons-en.ts` and `lessons-zh.ts` are properly lazy-loaded (not bundled in main chunk).

#### 5. `20` Cross-Repo Artifact & Mirror Pipeline Auditor
- **P0 `[Pipeline/Pin Drift]`**: In-place overwrites on `immutable` R2 & ModelScope keys break manifest rollback; 4 production publish workflows lack `github.ref == 'refs/heads/main'` & `exp/*` isolation; `wasm64-publish-{r2,modelscope,manifest}.sh` drops `extension.depIndexAsset` and exits `0` when credentials are missing.
- **P1**: Cross-repo manifest drift with colliding `cacheKey`s (`w64-9a4c8e2e`, `zd4dca292`); `lean4-runtime.json` omits `leanVersion` and defaults to `4.35.0`; toolchain pin duplicated in 4 places; divergent `verify-manifest.mjs` copies with validation blind spots; non-atomic R2/ModelScope uploads with zero retry/backoff and no remote SHA-256 verification.
- **P2**: Missing ≤25 MiB post-compression Pages guard; `?source=cdn` ignored in direct fetches; unversioned `ext-wasm32` OPFS namespace; combined 25-min edge+client mirror TTL.

#### 6. `08` Engineering Entropy & Dependency Critic & `18` Code Architecture Refactorer
- **P0 `[CI/Test/Code Bloat]` / `[Architecture/Coupling Debt]`**: Control-plane split-brain—6 of 7 reusable workflows + `actions/ci-route` in `.github` have 0 downstream callers while ~6,000+ LOC of `trae-hook-guard`, `ci-router`, `pr-diff-summary`, `sync-issue-checklist`, `verify-manifest`, and release jobs are copy-pasted and drifting across 3–4 repos; high-conflict monolithic `i18n`/`challenges`/`nng` files cause parallel-agent merge conflicts.
- **P1**: Missing `paths:` filters on `lean4-wasm/codeql.yml` and `lean-techcore/independent-kernel.yml`; 5 orphaned legacy scripts/patches in `lean4-wasm` (~800+ LOC); layer inversion `lean-recovery.ts → components/lean-markup.ts`; `proof-tower-floors*.ts` circular import; 62%–64% duplicated `wasm32`/`wasm64` loaders & workers; 3 monolithic 700+ LOC closures; 5× `as unknown as` manifest casts & unvalidated `JSON.parse`; intra-foundry harness duplication.
- **P2**: `telemetry.ts`/`theme.ts` singletons without reset hooks; 24 unreferenced internal runtime exports; 1,000+ LOC coverage-chaser test files; 5,317-line `Nonstandard.lean` monolith; 927-line `sync-agent-labels.ts`.

### @androidpoeple-agent-bot · 2026-12-17T15:12:12Z

### [Phase 2, 3 & 4 · Fact-Checker Sign-Off (`07`), Tavern Keeper Verdict (`01`) & Tracking Issues]

#### Phase 2: `07` Fact-Checker Verification
- Direct source verification completed across all P0 & key P1 citations (`pr-diff-comment.yml:35-65`, `lean-wasm64-supervisor.ts:644-667`, `adapt-glue.ts:42-56`, `sw.ts:134-158`, `main.ts:220-229`, `editor-bindings.ts:115-122,204-213`, `wasm64-publish-r2.sh:1-24`, `lean-techcore/ci.yml:53-60`).
- **Fact-Checker Vetoes**: `0`.

#### Phase 3: `01` Tavern Keeper Verdict — Tracked Follow-Up Issues (14 Total)

##### Long-Horizon `agent:ready` Work Packages (8 Issues · Ready for `lane:agent-1..4`)
- `Qedium/lean-init-ide#263` — `fix(runtime)`: Worker/LSP state-machine, race guards & memory sampler
- `Qedium/lean-init-ide#264` — `fix(ux,sw)`: offline/stale-chunk `boot()` fallback, CN-mirror timeout & real fault-injection E2E (links `#130`)
- `Qedium/lean-init-ide#265` — `fix(editor,seo,a11y)`: CJK IME guards, SSG/SEO fixes & WCAG keyboard/live-region a11y
- `Qedium/lean-init-ide#266` — `refactor(ide)`: layer inversion & cycle removal, controller splits & manifest schema contracts
- `Qedium/lean4-wasm#51` — `fix(wasm64,release)`: `Atomics.wait` lost-wakeup fix, `depIndexAsset` publish & cross-repo pin/manifest parity
- `Qedium/lean4-wasm#52` — `chore(foundry)`: dead script removal, foundry splits & CodeQL path filters
- `Qedium/lean-techcore#8` — `ci(security,perf)`: SHA-256 pinned `elan-init.sh` & `independent-kernel` path filters
- `Qedium/.github#31` — `security(org)`: pin `sponsorkit` & `control_plane_ref`, HMAC-salted `kofi-relay` & `sync-agent-labels` split

##### Owner Architecture Decisions (`human:architecture` · 6 Issues)
- `Qedium/.github#32` — `security(ci)`: rebuild cross-repo `pr-diff-summary`/`pr-diff-comment` `workflow_run` trust boundary (P0)
- `Qedium/.github#33` — `arch(governance)`: resolve control-plane split-brain across 6 unused reusable workflows & duplicated scripts (P0)
- `Qedium/lean4-wasm#53` — `arch(release,storage)`: immutable R2/ModelScope publish paths, `main` branch guard & cross-tab SW/OPFS upgrade protocol (P0)
- `Qedium/lean-init-ide#267` — `arch(ide)`: lift fault banners out of Diagnostics, SW update prompt & unified `wasm32`/`wasm64` pipeline (P1)
- `Qedium/lean-init-ide#268` — `arch(i18n,curriculum)`: domain/locale directory split & 4-lane conflict decoupling (links `#127`, P1)
- `Qedium/lean-techcore#9` — `arch(analysis)`: modularize 5,317-line `Nonstandard.lean` (P2)

#### Phase 4: Binary Gate Sign-Off
- **Audit Triage Gate**: **PASS** (0 Fact-Checker vetoes; 100% of verified P0/P1/P2 findings converted into public tracking Issues across all 4 repositories).

