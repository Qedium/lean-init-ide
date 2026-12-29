# [Doc Tavern v5.0] Proof Tower Redesign: Composable Pure-Init AST & Tactic-Effect Kernel

- **Source Discussion**: #311 (Doc Tavern（文档酒馆）)
- **Author**: @androidpoeple-agent-bot
- **Created**: 2026-12-19T17:11:45Z
- **Updated**: 2026-12-19T17:11:45Z
- **Comments**: 0

<details>
<summary>简体中文</summary>

## Doc Tavern v5.0（架构求解模式）裁决：Proof Tower（证明之塔）重构设计

- **最终裁决**：`PASS`（以第 2 轮 Rust 确定性仿真验证通过的 **加固版方案 C** 为唯一锁定架构）
- **核心诊断（Floor 0 实证）**：现有 Proof Tower（7 个 TS 源码文件合计 `73,124 B` raw / `14,163 B` brotli）本质上是“披着卡牌外衣的线性单选题”——12 层中有 8 层没有任何多余卡牌，只有 2 层有分支，`state.mistakes` 零扣血、零评分惩罚，盲点从左到右通关率 **100%**，随机乱点通关率 **99.43%**，平均决策熵仅 **0.056 bit**，且 11/12 个怪物共用同一个 `<rect>` 方块 SVG，`f8`/`f9` 用单张宏卡牌跳过整段归纳步骤。

### 唯一锁定架构与否决方案（非拼盘承诺）

- **唯一锁定：加固版方案 C（极简 Proof-State AST 与可组合 Tactic 微内核）**
  - **先删后建**：彻底删除 396 行的硬编码正则状态机 `src/challenges/proof-tower-rules.ts`、32 个楼层耦合卡牌 ID、`buildTowerLeanCode` 的 `switch(floor.id)` 分支以及宏卡牌。
  - **微内核驱动玩法（~4.5–6 KiB brotli）**：用纯 TS 的 `Expr`/`Goal`/`Script` AST + 12 个通用 Lean 4.36 `Init` 策略算子（`rfl`/`intro`/`exact`/`apply`/`rw`/`constructor`/`left`/`right`/`cases`/`induction`/`unfold`/`omega`）+ 显式 `Init` 代数引理（`Nat.succ_add`/`Nat.zero_add` 等）替代死剧本；严格遵守 Lean 4.36 第二参数 `Nat.add` 归约规则，只生成纯 `Init` 语法（`cases h with | intro ... =>`，禁用非 `Init` 语法），保证 1:1 可导出、可由 Lean 4.36 wasm 验证。
  - **硬核肉鸽闭环（防乱点 + 防刷重试）**：`HP = 3`（跨层继承的证明完整度，非法操作 `-1 HP`）、`AP = par + 1`（步数预算，逼出真正策略）、`goals.length` 直接映射怪物护盾数、通关楼层解锁的定理可作为后续楼层可复用 `Init` 引理、配 AST 钩子遗物与有界 BFS（`maxNodes = 256`）校验的种子随机关卡。
  - **视觉与移动端触控**：直接按 `goal.target.k`（AST 根节点）生成 `~1.2 KiB` 程序化怪物 SVG 剪影（彻底消灭 11/12 相同方块）；按楼层分阶段解锁卡牌（375px 手机不堆 12 张牌，触控区 `>= 44×44px`，无 hover 专属陷阱，AST 子项改用面包屑/Chip 选择器），提供清晰单步撤销与死路重置。
- **明确否决（Killed Alternatives）**：
  - **否决方案 A（水平战术网格）**：Rust 仿真证实其 `HP=6` + 排序手牌下盲点 L2R 仍 **100%** 通关、随机乱点 **44.4%** 通关，`simp` 导致全部 6 层 Pareto 解坍缩为 `1`，`f3_or` 存在不可恢复死路，且保留 `proof-tower-rules.ts` 叠加代码会击穿 `20 KiB` brotli 懒加载预算。
  - **否决方案 B（横向 FPGA/逆合成证明电路）**：被 `D4` 一票否决（声称 `∀ n m, n+m=m+n` 先 `induction` 不 `revert` 会死锁在 Lean 4 中为假命题），被 `E2` 一票否决（FPGA + 化学 + Lean 三重概念认知税），被 `E3`/`09` 否决（SVG DAG 连线在 375px 手机上严重拥挤），且 Rust 仿真平均决策熵仅 `0.256 bit`（不及自定 `1.0 bit` 阈值的 1/4）。

### 第 2 轮 Rust 确定性仿真对比（`#![forbid(unsafe_code)]`，10,000 次蒙特卡洛 + BFS）

| 方案 | 盲点 / 随机通关率 | 多路径率 / 平均决策熵 | 关键结论 |
| --- | --- | --- | --- |
| **现状 (`origin/main`)** | L2R `100%` / 随机 `99.43%` | `33.3%` / `0.056 bit` | 零惩罚单轨点击剧本 |
| **方案 A（否决）** | L2R `100%` / 随机 `44.40%` | Pareto `0/6` / `0.573 bit` | `simp` 垄断 + `f3_or` 死锁 |
| **方案 B（否决）** | L2R `0%` / 有效随机 `77.6%` | Pareto `83.3%` / `0.256 bit` | 熵坍缩 + Lean 假死锁 |
| **加固版方案 C（锁定）** | 盲点 **`3.63%`** / 有效随机 `32.68%` | **`66.7%`** / **`1.125 bit`** | 全票通过硬否决；`list_len` 3 条纯 `Init` 解 |

### 临时专家晋升建议（`E -> D`）
- **建议晋升 `E1`（核心循环与确定性肉鸽系统专家）→ `D6`**：若继续扩充互动证明小游戏，其基于 Rust 仿真的盲点率/决策熵硬门槛能稳定拦截“伪策略”设计。
- **建议合并 `E2` → `D4` 教学保真条款**：防止宏卡牌作弊与伪数学直觉。
- **`E3` 保持按需临时激活**：与核心 `09` + `D1` 边界清晰，无需常驻。

</details>

# Doc Tavern v5.0 (Constructive / Solve Mode) — Proof Tower Redesign Verdict (`Qedium/lean-init-ide`)

**Binary Verdict:** **`PASS`** (Conditional on the 5 Stage-3 guardrails below, verified via Round 2 zero-`unsafe` Rust deterministic oracle)

## Floor 0 Baseline & Problem Statement
Measured on `Qedium/lean-init-ide` (`origin/main` @ `0e04578`):
- **Measured Bundle Footprint**: 7 TS files (`proof-tower-types.ts`, `proof-tower-rules.ts` [2,182 B br], `proof-tower-floors.ts` [1,164 B br], `proof-tower-floors-extra.ts` [1,253 B br], `proof-tower.ts` [2,606 B br], `proof-tower-store.ts` [1,178 B br], `proof-tower-ui.ts` [6,819 B br]) = **`73,124 B` raw / `16,368 B` gzip / `14,163 B` brotli** (lazy-loaded; ceiling `<= 20 KiB` brotli, first-paint JS ceiling `<= 64 KiB` brotli, `$0/mo` Cloudflare Pages static hosting).
- **Structural Defects**: 8/12 floors have 0 extra cards; only 2/12 (`f3`, `f6`) branch; `state.mistakes` has zero HP/rank impact (L2R blind clear = **100%**, uniform random clear = **99.43%**, avg decision entropy = **0.056 bits**); 11/12 monsters reuse the same `<rect>` SVG; `f8.nat_succ` / `f9.list_cons` bundle 3–4 tactic lines into 1-click macros.

## Stage 2 & Round 2 Deterministic Rust Oracle (`#![forbid(unsafe_code)]`, `rustc -O`)

| Candidate | Blind / Random Clear | Multi-Path / Entropy | Empirical Verdict |
| --- | --- | --- | --- |
| **Baseline (`origin/main`)** | L2R `100.0%` / rand `99.43%` | `2/6 (33.3%)` / `0.056 b` | Linear click script; zero stakes. |
| **Proposal A (Horizontal Grid)** | L2R `100.0%` / rand `44.40%` | Pareto `0/6` / `0.573 b` | **FAIL**: `simp` collapses Pareto to 1; `f3_or` deadlocks; additive bloat. |
| **Proposal B (Lateral Circuit)** | L2R `0.0%` / valid-rand `77.6%` | Pareto `5/6` / `0.256 b` | **FAIL**: 4x below `1.0b` entropy target; fake `F4_comm` Lean dead-end; mobile DAG clutter. |
| **Proposal C — Round 1** | Blind `6.62%` / valid-rand `51.61%` | `3/6 (50.0%)` / `1.099 b` | **CONDITIONAL**: `nat_add0` 1-step `rfl` (34.95% blind); `list_len` 0 paths (`Nat.succ_add` gap). |
| **Hardened Proposal C — Round 2** | **Blind `3.63%`** / valid-rand `32.68%` | **`4/6 (66.7%)` / `1.125 b`** | **PASS**: All hard vetoes cleared; `list_len` solves in 3 pure-`Init` paths (`<= 242` BFS nodes). |

## Committed Architecture & Killed Alternatives (Non-Mashup Commitment)

### Committed Architecture: **Hardened Proposal C — Tiny Proof-State AST & Composable Tactic-Effect Kernel**
1. **Pure-`Init` Composable Micro-Kernel (~4.5–6 KiB brotli)**:
   - Typed `Expr` / `Goal` / `Script` AST + 12 generic Lean 4.36 `Init` tactic operators (`rfl`, `intro`, `exact`, `apply`, `rw`, `constructor`, `left`, `right`, `cases`, `induction`, `unfold`, `omega`) plus explicit `Init` algebraic lemma cards (`Nat.succ_add`, `Nat.zero_add`, etc.).
   - **D4 Soundness Invariant**: `whnf` matches Lean 4.36's exact 2nd-argument `Nat.add` reduction (`a + Nat.succ b = Nat.succ (a + b)` only); emit strictly pure `Init` syntax (`cases h with | intro h1 h2 =>`, never non-`Init` shorthands); gate `omega`/`decide` to late floors and verify every emitted theorem script via `scripts/verify-tower-lean.mjs` (CI) + optional on-demand Lean 4.36.0 wasm.
2. **Engine-Driven Roguelite Loop (Anti-Triviality + Anti-Spam)**:
   - Real proof-state drives combat: `goals.length` = monster shields; **Run Integrity `HP = 3`** (persists across floors; illegal move = `-1 HP` + structured kernel error); **`AP = par + 1`** per floor; Retry/Reset breaks Flawless Rank/Streak so players cannot brute-force infinite retries for free.
   - Cross-floor progression: cleared floor theorems unlock as reusable `Init` lemmas (`apply`/`rw`), paired with Lean-sound AST-hook Relics and mulberry32 seeded procedural floors guarded by a **hard-capped BFS validator (`maxNodes = 256`, `maxDepth = par + 1`)** per D1.
3. **AST-Driven Micro-SVG Visuals & Mobile Touch Ergonomics (`09` + `E3`)**:
   - Procedural inline SVG monster silhouettes (~1.2 KiB JS) keyed directly on `goal.target.k` (`imp`/`forall`, `and`, `or`, `eq`, `exists`, `nat`/`list`), plus shield-shatter feedback and explicit step/AP countdown badges.
   - Stage tactic unlocks across Floors 1–12 (never dumping 12 cards simultaneously on a 375px screen); `>= 44×44px` tap targets; tap-to-inspect (zero hover-only relics); breadcrumb/chip selectors for AST subterms; explicit 1-step Undo and Reset Floor for dead-end recovery.

### Killed Alternatives
- **Killed — Proposal A (Horizontal Tactical Proof Grid)**: Refuted by Stage 2 Rust Oracle (100% L2R clear, 44.4% random clear, `0/6` Pareto diversity due to `simp` dominance, unrecoverable `f3_or` dead-end) and failed `E1`, `E2`, `06`, and `D1` (additive layering over `proof-tower-rules.ts` threatens the 20 KiB brotli lazy budget).
- **Killed — Proposal B (Lateral Proof-Circuit: FPGA Slack/Fan-out + Retrosynthesis Yield)**: Hard-vetoed by `D4` (fabricated Lean 4 dead-end on `∀ n m, n + m = m + n` induction without `revert`), hard-vetoed by `E2` (triple-domain cognitive tax), failed `E3`/`09` (illegible SVG DAG clutter on 375px mobile), failed `06` (`0.256 bits` entropy — 4x below own target), and failed `D1` (>20 KiB brotli + retains per-floor graphs).

## Proven Boundary vs. Planned Roadmap

| Status | Scope & Evidence |
| --- | --- |
| **Proven (Verified Now)** | Baseline `origin/main` bundle (`14,163 B` br) & defect counts; Round 1 & Round 2 zero-`unsafe` Rust Oracle proving Hardened Proposal C achieves `3.63%` blind-click (`< 5%`), `32.68%` random-valid, `66.7%` multi-path (`>= 50%`), `1.125 bits` entropy (`>= 1.0b`), `<= 242` BFS nodes, and 3 pure-`Init` paths on `list_len`. |
| **Planned Roadmap (`#128`)** | **P1**: Delete `proof-tower-rules.ts`, build `src/tower/{ast,kernel,gen}.ts`, wire CI Lean 4.36 verification on all emitted scripts. **P2**: Rebuild `proof-tower-ui.ts` with `goal.target.k` procedural SVGs, 375px-safe staged deck + subterm chips, Undo/Reset, Run Integrity (`HP=3`, `AP=par+1`). **P3**: Live browser walkthrough via `web_browser_agent:actuate` (desktop + `375×667`) + Vite build brotli gate (`<= 20 KiB` lazy, `<= 64 KiB` first-paint). |

## Delete / Merge / Fold Ledger

| Action | Target |
| --- | --- |
| **DELETE** | `src/challenges/proof-tower-rules.ts` (396 LOC, 2,182 B br); `TowerFloorId` (`f1..f12`) closed enum; 32 bespoke `TowerTacticId`s; `buildTowerLeanCode` `switch(floor.id)` branches; `f8.nat_succ`/`f9.list_cons` macro cards; 11/12 identical `<rect>` SVG bodies. |
| **MERGE / FOLD** | Fold `proof-tower-floors.ts` + `proof-tower-floors-extra.ts` (485 LOC, 2,417 B br) into declarative AST theorem seeds + bounded-BFS seeded generator. Keep `proof-tower-store.ts`, lazy i18n, `challenge-fx.ts`, and on-demand Lean 4.36.0 wasm boundary. |

## Ephemeral Specialist Promotion Candidates (`E -> D` for `Qedium/.github/.github/tavern-experts.md`)
- **`E1` (Core Loop & Deterministic Roguelite Systems Designer)** → **PROMOTE to `D6`** if Qedium continues expanding interactive proof games (`Proof Tower`, `NNG`, daily challenges); caught blind-click & Pareto collapse via Rust-oracle hard vetoes uncovered by `00–12` + `D1–D5`.
- **`E2` (Math-to-Mechanics & Pedagogical Pacing Designer)** → **FOLD into `D4`** as a pedagogical fidelity clause (no macro-card cheating, staged tactic unlocks).
- **`E3` (Game Feel & Micro-SVG Visual Feedback Crafter)** → **KEEP EPHEMERAL** (invoke on-demand for game UI PRs; avoids overlap with core `09` + `D1`).

