**Read this when**: running automated multi-issue queues in Trae Cloud, working through `agent:ready` backlogs, or verifying cloud sandbox guardrails.
**Single source of truth**: repository invariants live in [AGENTS.md](../AGENTS.md); local gates and protected paths are defined in [.github/trae-hook-guard.json](../.github/trae-hook-guard.json).
**Maintenance boundary**: covers only the Trae Cloud continuous-queue protocol and self-discipline rules; do not duplicate the core invariants, SSOT table, or curriculum SOPs from `AGENTS.md`.

[简体中文](TRAE-CLOUD-AGENT.md) | English

# Trae Cloud Agent Continuous-Queue Playbook

Trae Cloud automatically loads root [AGENTS.md](../AGENTS.md) at session start, but **does not execute desktop-only IDE hook scripts**. Cloud runs rely on this playbook for self-discipline, backed by GitHub Actions CI, anti-tamper checks, and `pr-governance`.

## 1. Continuous Multi-Issue Queue (GOV-01 §7)

1. **Sync fresh `origin/main` before every issue**: run `git fetch origin main` and branch cleanly from `origin/main` (using an org auto-merge allowlisted prefix such as `fix/<topic>`, `feat/<topic>`, `docs/<topic>`, `chore/<topic>`, `refactor/<topic>`, `perf/<topic>`, or `test/<topic>`; **never use `agent/`**, which `auto-merge` skips). Never stack a second issue onto a previous PR branch.
2. **Inspect and auto-skip ineligible issues**: check targets with `gh issue list` / `gh issue view` and automatically skip any issue that:
   - carries `status:deferred`;
   - already has an open PR;
   - already has an active `status:in-progress` claim on another lane;
   - carries human-gate labels (`review:deep`, `impact:tcb`, `human:architecture`, `needs-human-review`) or requires editing anti-tamper protected paths without explicit maintainer authorization.
3. **Claim and isolate scope**: apply your lane label (`lane:agent-1..4`) and `status:in-progress` before coding. Strictly follow **1 issue = 1 branch = 1 PR**, never push directly to `main`, and never create a root `TODO.md`.

## 2. Local Gates & PR Submission

1. **Run lightweight local gates before pushing**:
   ```bash
   pnpm run format:check && pnpm run lint && pnpm run typecheck && pnpm run verify:docs
   ```
   Also run targeted unit tests for modified modules (cap workers via `--maxWorkers=2 --no-coverage` in swapless containers); leave heavy E2E and full coverage to CI.
2. **Bilingual PR format**:
   - Single-scope English Conventional Commits title (no commas or `*`);
   - Place `<details><summary>简体中文</summary>...</details>` before English `## Summary`, include `Closes #<N>`, and check off `- [x]` items in `## Verification`.
3. **Draft-PR-first, green-before-ready**:
   - Open PRs as Draft first via `gh pr create --draft` (**mandatory** for E2E, cross-module changes, or any heavy checks that cannot run locally in the cloud container);
   - Let GitHub Actions run while in Draft and monitor via `gh pr checks`: if remote CI fails, push fixes in place on the Draft branch to avoid exposing noisy red PRs, triggering premature auto-merge, or churning `ci-refresh-open-prs`;
   - Run `gh pr ready` (and `gh pr merge --auto --squash` when supported) only after all required checks are green and no human-gate blockers apply; otherwise keep the PR in Draft and document the blocker.

## 3. Queue Continuation & Stop Conditions

- **Do not stop idle after 1 PR**: once the Draft PR is open, local gates are green, and the working tree is clean, do not block the queue waiting on long-running remote CI—immediately return to fresh `origin/main` and claim the next eligible issue (unless the user explicitly asked for single-PR mode). Never promote a Draft PR to Ready before required checks pass.
- **When to stop and summarize**: stop only when the queue is drained or all remaining issues are skipped/blocked. Before reporting, re-check all Draft PRs opened in the run, promote green ones via `gh pr ready` (and `--auto --squash` when eligible), leave still-running or failing ones in Draft, and report each PR URL, status (Ready / Draft), skip reasons, and local gate results.
