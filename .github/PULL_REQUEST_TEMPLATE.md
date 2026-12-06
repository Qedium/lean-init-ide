<!-- PR Title: use English Conventional Commits, e.g. fix(panel): keep diagnostics visible above log stream -->

## Summary

<!-- Describe what changed, why it matters, and any user-visible impact in English. -->

<details>
<summary>简体中文</summary>

<!-- 用简体中文简述改了什么、为什么改、用户能感知到什么变化，方便维护者快速审阅拍板 -->

</details>

## Related Issues / Discussions

<!-- Closes #123 / Part of #140 / Refs Discussion #74 / Depends on Qedium/lean4-wasm#PR -->

## Verification

<!-- Check `[x]` only for checks you actually ran; leave unrun items as `[ ]`. -->

- [ ] `pnpm run verify:docs`
- [ ] `pnpm run format:check`
- [ ] `pnpm run lint`
- [ ] `pnpm run typecheck`
- [ ] `pnpm test`
- [ ] `pnpm run e2e` (editor / runtime chain)
- [ ] `pnpm run e2e:lessons` (lesson code blocks)
- [ ] If claiming startup/load performance improvements: attached `Perf · wasm32 + wasm64 A/B` median comparison vs `main` (`perf-ab` label)
- [ ] Docs-only / gate-only change (verified locally & handed to CI)

## Platform Red-Line Self-Check (see `AGENTS.md` §3)

- [ ] COOP / COEP and `SharedArrayBuffer` remain intact; no second user-accessible origin added
- [ ] Core CSP allowances (`'wasm-unsafe-eval'`, `blob:`, `https://*.modelscope.cn`, `data:`) untouched
- [ ] If `config/` manifests changed: byte sizes, SHA-256, `cacheKey`, and R2/ModelScope assets are synced
- [ ] Telemetry collects no user Lean code, cookies, or device fingerprints
- [ ] User-visible copy is synced in both English and Chinese (`locale-parity`)

## Screenshots / Recordings (Optional)

<!-- Attach before/after screenshots for UI changes (desktop & mobile). -->
