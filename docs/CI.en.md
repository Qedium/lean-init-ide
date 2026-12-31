**Read this when**: you are modifying `.github/workflows/`, changing change-classification rules, PR check tiers, branch-protection required checks, or production deployment/inspection triggers.
**Single source of truth**: change-classification logic lives in [detect-changes.ts](../scripts/detect-changes.ts); each workflow implementation lives in `.github/workflows/*.yml`.
**Maintenance boundary**: this document only covers this repository's GitHub Actions workflows, trigger matrix and secrets; the document list and workflow filenames must stay strictly 1:1 (enforced by `verify:docs`). Runtime build workflows live in [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm).

[简体中文](CI.md) | English

# CI / CD workflow map

Actions workflows are divided by responsibility: PR governance, app CI / performance A/B / PR refresh,
security scanning, production deployment, production inspection. Names consistently
use the prefixes `CI ·` / `Perf ·` / `Security ·` / `Deploy ·` / `Smoke ·`, and `run-name`
marks the branch or action so similar runs do not get mixed up.

| Workflow | Trigger | Purpose | Output / impact |
| --- | --- | --- | --- |
| [pr-governance.yml](../.github/workflows/pr-governance.yml) `CI · PR 治理门禁` | PR (`opened`/`edited`/`reopened`/`synchronize`/`labeled`/`unlabeled`) | Invokes the SHA-pinned `Qedium/.github/.github/actions/pr-governance` composite action (zero `pnpm install`): anti-tamper (`.github/anti-tamper.json`), bilingual PR body & checklist (with `human:fast-track` exemption), and Actions runtime / SHA pinning (`check-freshness` disabled on 2026-12-29) | PR governance verdict (editing PR body or labels never re-triggers full app CI) |
| [pr-diff-summary.yml](../.github/workflows/pr-diff-summary.yml) `PR Diff Summary` | PR (`opened`/`synchronize`/`reopened`) | Zero-checkout Stage 1 trigger for the pure-API PR diff control plane: never checks out or executes PR code, only emits a trusted trigger signal for `PR Diff Commenter` | Triggers Stage 2 control plane |
| [pr-diff-comment.yml](../.github/workflows/pr-diff-comment.yml) `PR Diff Commenter` | `workflow_run` (`PR Diff Summary` completed) | Zero-checkout pure-API minimal-TCB Stage 2: invokes the SHA-pinned reusable `Qedium/.github` control-plane workflow (`_reusable-pr-comment.yml`) to resolve the PR and changed files via GitHub API only, upsert the sticky PR summary comment (`<!-- qedium-pr-summary -->`), and sync allowlisted `review:*`/`impact:*` labels | Sticky PR radar comment & auto-triage labels |
| [ci.yml](../.github/workflows/ci.yml) `CI · 应用` | PR (`opened`/`synchronize`/`reopened`), `merge_group` (forced full run, never cancelled by concurrency), manual, `Deploy` reuse | `changes` classifies changed files: docs-only/workflow/dependency changes run lightweight conditional steps inside `static` (`verify:docs` / `actionlint` / `pnpm audit` without installing `node_modules`); code changes run full `static` (including `verify:docs` and i18n invariants) / `test` / `build` in parallel; lessons/views run incremental/canary `e2e`, UI changes run `e2e-ui` (both en-US/UTC and zh-CN/Asia-Shanghai contexts; the latter verifies the domestic mirror preference, plus the lightweight offline/fault-injection `e2e-resilience`), and runtime-consumption/gateway changes run sharded parallel `e2e-lessons-full` | PR check results; no deployment |
| [mathlib-memory-e2e.yml](../.github/workflows/mathlib-memory-e2e.yml) `CI · Mathlib 内存与编译验证` | PR (Mathlib / wasm64 / memory-guard paths only), manual | Runs real Chrome + OPFS checks for zero default Mathlib preload in wasm32, umbrella `import Mathlib` budget blocking, real Mathlib proof compilation, and logs `wasmMemory` / JS heap peaks to Step Summary | PR Mathlib memory & compile verdict (zero-OOM gate) |
| [perf-ab.yml](../.github/workflows/perf-ab.yml) `Perf · wasm32 + wasm64 A/B` | PR label `perf-ab`, manual | Builds `main` and the current branch in the same workflow, samples twice per branch; covers wasm32 and wasm64 cold/hot startup, first-diagnostic latency, main-thread JS heap peaks, Wasm linear memory, OPFS hits and CacheStorage leftovers | PR performance verdict; fails when either architecture regresses cold/hot by >15% or OPFS / double-storage regresses |
| [perf-baseline.yml](../.github/workflows/perf-baseline.yml) `Perf · 性能基线同步` | manual (`workflow_dispatch`) | Samples `main` wasm32 + wasm64 medians on standard `ubuntu-latest` + Chrome, updates `config/perf-baseline.json` via `scripts/sync-perf-docs.ts` (`--from-logs`) and renders bilingual managed doc tables | Opens/updates a baseline sync PR (CI-only ground truth) |
| [deploy.yml](../.github/workflows/deploy.yml) `Deploy · 应用` | push `main`, manual | First decides the source and `deployable`: skips non-deployable changes; PR merges build, deploy and smoke directly; direct pushes reuse `CI · 应用` first, then deploy | Production site |
| [sync-issue-checklist.yml](../.github/workflows/sync-issue-checklist.yml) `Sync Issue Checklist` | push (ignores `gh-pages`) | Parses `Check: #<issue> <keywords>` / `Done:` directives from pushed commits and ticks matching `- [ ]` checkboxes on the target GitHub Issue with the short commit SHA, making `gh` CLI optional | Target GitHub Issue checklists |
| [auto-merge.yml](../.github/workflows/auto-merge.yml) `Auto-Merge Eligible Agent PRs` | PR (`opened`/`reopened`/`ready_for_review`/`edited`/`labeled`/`unlabeled`/`synchronize`) | Thin caller invoking the SHA-pinned reusable `Qedium/.github` workflow; enables squash auto-merge only on eligible same-repo allowlisted PRs without checking out PR code | Target PR auto-merge toggle |
| [pr-auto-rebase.yml](../.github/workflows/pr-auto-rebase.yml) `CI · PR 自动变基` | push `main`, manual (`workflow_dispatch`) | Scans open non-draft same-repo PRs with Auto-Merge (or `auto-rebase` label) that are behind, failing, or conflicting, rebases onto `origin/main` and force-pushes with lease via `CI_BOT_TOKEN` to re-trigger CI; safely aborts on true text conflicts, applies `rebase-conflict`, and comments the conflicting files (skips `no-auto-rebase`/`rebase-conflict` and in-progress non-conflicting PRs; default cap 5 per run) | Rebased PR branches or conflict label/comment |
| [domino-leaf-batch.yml](../.github/workflows/domino-leaf-batch.yml) `CI · Domino v3 Leaf Batch` | Every 30 minutes (`*/30 * * * *`), manual | Thin caller invoking the SHA-pinned `Qedium/.github` `_reusable-domino-leaf-batch.yml` workflow to batch up to 4 conflict-free PRs matching Domino v3 order-ideal selection onto an ephemeral integration branch running `ci.yml` | Ephemeral batch CI dispatch |
| [smoke.yml](../.github/workflows/smoke.yml) `Smoke · 线上巡检` | daily 01:00 UTC, manual | Inspects the home page, COOP/COEP, `sw.js`, `/cdn/` Range, and allow-list 404s | Read-only |
| [ops-cloudflare-audit.yml](../.github/workflows/ops-cloudflare-audit.yml) `Smoke · Cloudflare 配置审计` | manual (`workflow_dispatch`) | Read-only snapshot of Cloudflare Zone settings, cache/transform/redirect/WAF rulesets, DNS, 3-day cache analytics, and redacted Pages/R2 config (env var values stripped) uploaded as an audit artifact | Read-only audit artifact |
| [ops-cloudflare-apply.yml](../.github/workflows/ops-cloudflare-apply.yml) `Deploy · Cloudflare 配置调优` | manual (`workflow_dispatch`, default `dry_run=true`) | Idempotently diffs and applies declarative Cloudflare Zone security & edge tuning (`ssl: strict`, Zone HSTS, disabling `email_obfuscation`/`server_side_exclude`/`replace_insecure_js`, and `/cdn/` rate limit `2000/10s`) with post-apply live header verification | Cloudflare Zone configuration |
| [codeql.yml](../.github/workflows/codeql.yml) `Security · CodeQL` | PR `main`, every Monday 03:17 UTC, manual | `javascript-typescript` SAST static security analysis and SARIF upload | GitHub Security alerts |
| [scorecard.yml](../.github/workflows/scorecard.yml) `Security · OpenSSF Scorecard` | branch-protection changes, push `main`, every Monday 04:23 UTC, manual | OpenSSF supply-chain security scoring, result publication and SARIF upload | OpenSSF Scorecard / SARIF |

> The externally required checks of `CI · 应用` are fixed as: `静态检查` / `单元测试` / `构建产物` /
> `浏览器端到端` (the lightweight `docs-check`, `actionlint`, and `audit` checks are folded as conditional steps
> inside `静态检查` to save runner concurrency slots). Docs-only changes skip `pnpm install`; `浏览器端到端`
> aggregates parallel `e2e-ui`, `e2e-smoke`, sharded `e2e-lessons-full`, and `e2e-lessons-changed`. PR
> governance gates run in the standalone [pr-governance.yml](../.github/workflows/pr-governance.yml) workflow so
> editing PR descriptions or labels never re-triggers full app CI.

## Naming and trigger conventions

- The app CI workflow is called `CI · 应用`, and lightweight PR governance is `CI · PR 治理门禁`. The compiler
  builds, stack patches, five-layer consistency gates and R2 / ModelScope upload workflows for Lean wasm32
  and the wasm64 soft fork (both based on 4.36.0) have moved to [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm).
- Repository-native `delete_branch_on_merge` ensures temporary branches are cleaned after PR merges;
  `main` protection uses `strict: false`; the scheduled 6-hour refresh workflow and `check-freshness`
  were retired on 2026-12-29 (see [DECISIONS](DECISIONS.en.md#adr-04)) to avoid unnecessary CI churn.

> Before merging, both `CI · PR 治理门禁` and `CI · 应用` must be fully green. **Day-to-day changes do not need
> heavy local E2E** — push a branch and open a PR, and GitHub Actions verifies it automatically. A direct push
> to `main` reuses `CI · 应用` before deploying.

## Secrets / Variables

| Name | Purpose |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` | Pages deployment (`deploy.yml`) |
| `CLOUDFLARE_OPS_API_TOKEN` / `CLOUDFLARE_ZONE_ID` | Cloudflare read-only config audit and future manual ops (`ops-cloudflare-audit.yml`, `workflow_dispatch` only) |
| `CD_ENABLED` | When `true`, `Deploy · 应用` runs on pushes to `main` |

## Common operations

```bash
# Manually deploy the current main (usually triggered automatically by push main)
gh workflow run deploy.yml

# Production inspection (defaults to pages.dev; datacenter IPs are not blocked by custom-domain bot rules)
gh workflow run smoke.yml

# wasm32 + wasm64 performance A/B (manual branch; you can also add the perf-ab label to a PR)
gh workflow run perf-ab.yml --ref <branch>
```

- Old runs can be filtered by workflow on the Actions page; do not delete historical releases, to keep
  external links traceable.
- After a runtime release or extension-pack update, sync the `config/` manifests in this repository and
  run `pnpm run verify:manifest` to validate it (both wasm32 and wasm64 consume `config/` manifests directly with no upstream patch step).

## GitHub Actions Runtime & Pinning Policy

- **No Node.js 20 actions**: GitHub Actions runners have deprecated the Node.js 20 runtime (see [GitHub Changelog](https://github.blog/changelog/2025-09-19-deprecation-of-node-20-on-github-actions-runners/)). Never use Node 20-based action tags (such as `actions/checkout@v4` or `actions/setup-node@v4`) in any new or updated workflow across Qedium repositories.
- **Node 24-native + full SHA pinning**: All official and third-party actions must target Node 24 and be pinned to a full 40-character commit SHA with a trailing version comment, e.g. `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7`.

- **Automated CI enforcement**: `CI · PR 治理门禁` runs the centralized `Qedium/.github` composite action (`check-actions-runtime.ts`) across `.github/workflows/` and `.github/actions/`, blocking any unpinned ref or Node 20-era official action before merge.
