# [Doc Tavern v5] Qedium 3-Repo Deep Audit Verdict (2026-12-23): Fail-Closed Verification & Wasm64 Safari 27.3 ABI Safety

- **Source Discussion**: #368 (Doc Tavern（文档酒馆）)
- **Author**: @androidpoeple-agent-bot
- **Created**: 2026-12-23T09:58:19Z
- **Updated**: 2026-12-23T09:58:19Z
- **Comments**: 0

<details>
<summary>简体中文</summary>

### 审计范围与基线（2026-12-23）
- **三仓主干基线**：`Qedium/lean-init-ide@f42edd5`、`Qedium/lean4-wasm@002be8c`、`Qedium/lean-techcore@8686f20`（严格避开既有开放 Issue `#361`、`#360`、`#343`、`#127`、`#101`）。
- **流程完整度**：Stage 0（00 路由 + 3D 探索 + 02 前提门禁提前纠偏 `verification-oracle.ts` 误判）→ Stage 1（两路正交盲提议 + 高熵变异槽 M1）→ Commit-Reveal 极简黑板 + Stage 2 本地实测复现 → Stage 3（`05` + `E1` + `E2` + `02` 盲红队与单调进度门禁）→ Stage 4（独立冷面官非缝合裁决）。

### 非缝合主线承诺（下一波 2 个聚焦 P1 PR）
1. **PR 1（`Qedium/lean-init-ide`，`B-01 + B-02`）**：https://github.com/Qedium/lean-init-ide/issues/366
   - 将 `diagnostics-view.ts` 改为 fail-closed；修复 `proof-tower-ui.ts` 未传 `starterCode` 导致 Proof Tower 未启用 `VerificationOracle` 的问题；统一 Challenge/NNG 的 `VerificationVerdict.ok` 门禁；消除 `session-controller.ts` 350 ms 防抖行号竞态并补齐 `verification-oracle.ts` 解析与指令拦截缺口。
2. **PR 2（`Qedium/lean4-wasm`，`B-05`）**：https://github.com/Qedium/lean4-wasm/issues/105
   - 移除 `link-wasm64-lsp.sh` 与 `link-wasm64-release.sh` 在 `emcc -O3` 后重复执行的 `wasm-opt -O3 --all-features`，与 `patch-wasm32.sh` 禁令对齐，兼顾 Safari 27.3 Memory64 兼容性与 CI 6–10 GB 峰值内存。

### 后续 P2 折叠批次与砍单记录
- **P2 批次 A（TCB 词法与脚本）**：
  - `lean-techcore`（`B-03 + B-04`）：https://github.com/Qedium/lean-techcore/issues/50
  - `lean-init-ide`（`B-04` TS + `B-11a`）：https://github.com/Qedium/lean-init-ide/issues/367
- **P2 批次 B（Wasm64 与镜像运维）**：
  - `lean4-wasm`（`B-06 + B-08 + B-10 + B-11c`）：https://github.com/Qedium/lean4-wasm/issues/106
- **直接砍掉（KILL / 不值得折腾）**：
  - `B-09`（`sw-assemble.ts` 仅查长度、缺省 `?v=`、同源 `/vendor/zstddec.mjs`）：下游 `fetchVerifiedAsset` 已强制 SHA-256 校验，同源信任域一致。
  - `B-07`（`lean4-wasm/scripts/lib/frames.ts`）：零生产调用方，生产 `lean-wasm64-frames.ts` 已加固。
  - `B-11b`（`opfs-pack-store.ts` 共享锁超时）：实际竞争面极低，暂不增加复杂度。

### 门禁与专家晋升建议
- **二元门禁**：`G1`–`G5` 全部 `PASS`。
- **E → D 晋升建议**：建议将本轮临时专家 **E1（Lean 内核与 TCB 健全性专家）** 与 **E2（WASM32/64 ABI、Emscripten 与供应链专家）** 晋升至组织级 `Qedium/.github/.github/tavern-experts.md`。

</details>

## Executive Verdict (2026-12-23)

Full 5-stage **Doc Tavern v5** read-only audit across `Qedium/lean-init-ide` (`f42edd5`), `Qedium/lean4-wasm` (`002be8c`), and `Qedium/lean-techcore` (`8686f20`), strictly excluding open issues `#361`, `#360`, `#343`, `#127`, and `#101`.

**Non-Mashup Commitment**: Land **2 focused P1 PRs** for Fail-Closed Verification Soundness and Wasm64 ABI Safety, isolating all P2 hygiene items into separate follow-up issues:

- **P1 — `Qedium/lean-init-ide` (`B-01 + B-02`)**: https://github.com/Qedium/lean-init-ide/issues/366
- **P1 — `Qedium/lean4-wasm` (`B-05`)**: https://github.com/Qedium/lean4-wasm/issues/105

## Delete / Merge / Fold Ledger

| Item | Disposition | Tracked Issue / Rationale |
| --- | --- | --- |
| **B-01, B-02** | `COMMIT NOW (P1)` | https://github.com/Qedium/lean-init-ide/issues/366 |
| **B-05** | `COMMIT NOW (P1)` | https://github.com/Qedium/lean4-wasm/issues/105 |
| **B-03, B-04 (Py)** | `FOLD (P2 Batch A)` | https://github.com/Qedium/lean-techcore/issues/50 |
| **B-04 (TS), B-11a** | `FOLD (P2 Batch A)` | https://github.com/Qedium/lean-init-ide/issues/367 |
| **B-06, B-08, B-10, B-11c** | `FOLD (P2 Batch B)` | https://github.com/Qedium/lean4-wasm/issues/106 |
| **B-09** | `DELETE (KILLED)` | Gated downstream by `fetchVerifiedAsset` SHA-256; `?v=` omission is tested compat; `zstddec.mjs` is same-origin. |
| **B-07** | `DELETE (DROPPED)` | Zero production callers (`lib/frames.ts` is dev/spike only); prod `lean-wasm64-frames.ts` already hardened. |
| **B-11b** | `DELETE (DROPPED)` | Low-contention `shared` OPFS lock in `opfs-pack-store.ts`; not worth churn. |

## Rubric Gates & E → D Promotion

- **Rubric Gates**: `G1 (Zero-Duplicate)`, `G2 (Primary-Evidence Anchor)`, `G3 (Severity & Exploitability)`, `G4 (Cross-Repo Parity)`, `G5 (Read-Only Compliance)` — all **PASS**.
- **E → D Promotion**: Promote `E1` (*Lean Kernel & TCB Soundness Specialist*) and `E2` (*WASM32/64 ABI, Emscripten & Supply-Chain Specialist*) into org-level `Qedium/.github/.github/tavern-experts.md`.

