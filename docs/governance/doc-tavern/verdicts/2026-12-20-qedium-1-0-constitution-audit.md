# [Doc Tavern v5.0] Qedium 1.0 地基假设大审与下一代架构宪法裁决 (FAIL)

- **Source Discussion**: #325 (Doc Tavern（文档酒馆）)
- **Author**: @androidpoeple-agent-bot
- **Created**: 2026-12-20T10:56:58Z
- **Updated**: 2026-12-20T11:00:56Z
- **Comments**: 1

> **Verdict / 裁决**: **FAIL (Foundation Assumptions Stress-Test — 4 Batches of Structural Blind Spots Exposed Before 1.0 Architecture Lock)**
> **Protocol**: Doc Tavern v5.0 · 4-Subagent Blind Isolation (`D2+11` Runtime/Storage · `D1+D3+08` `$0/mo` Delivery/i18n · `D5+12` Wasm Supply Chain/Org · `D4+06` Formal Kernel/Anti-Cheat/Seam Constitution)
> **Scope**: `Qedium/lean-init-ide`, `Qedium/lean4-wasm`, `Qedium/lean-techcore`, `Qedium/.github`

<details>
<summary>简体中文（点击展开完整裁决与架构重构方案）</summary>

### 1. 冷血裁决（Cold Arbiter Verdict）：**FAIL**

当前 Qedium 的三仓架构在「把 Lean 4.36 跑进浏览器并零成本上线」这件事上是**可用的**，但在进入 1.0 架构锁定、多语言扩张（#127）和教学/高校嵌入规模化之前，4 路盲审独立挖出了 **4 批地基级盲区**——它们不是代码风格问题，而是会把 `$0/mo` 预算打穿、把 Lean 4.37+ 升级卡死、把教学防作弊击穿的结构性假设裂缝。

---

### 2. 四批地基级盲区（已验证事实）

#### 盲区一：`$0/mo` 免费额度悬崖 + 文档/代码自相矛盾（`D1 + D3 + 08`）
- **精确账本**：当前 `wasm32` Init 冷启动（102.02 MiB、10 资产、4 MiB SW 分片）触发 **33 次 `/cdn/*` Pages Functions 请求**（叠加全用户无条件触发的 `_cn-mirror-batch` 与 `/api/telemetry` 共 **34–35 次/次冷启动**）；`wasm64` Mathlib-full 冷启动高达 **132 次**。
- **免费额度天花板**：Cloudflare Free Tier 仅给 **100,000 次 Functions/天**（R2 Class B 则是 1,000 万次/月 ≈ 33.3 万次/天，宽松 3.3 倍）。`functions/cdn/[[path]].ts` 里的 `cache.match()` 即使 HIT 照样扣 Functions 额度，且因为 Cache API 拒收 `206` 被迫堆出合成 `200` + `X-Stored-Content-Range` 胶水。
- **撞墙点**：**日均 ~2,857–3,030 次冷启动**（或 **758 次 Mathlib-full 加载**）就会直接打穿 `$0/mo` 免费额度。
- **文档 ↔ 代码分裂（ModelScope）**：`docs/ARCHITECTURE.md:45-47` 与 `asset-sources.mjs:81-86` 声称浏览器已停用 ModelScope，但 `src/sw/cn-mirror.ts`（321 行）、`sw.ts:251-279`、`functions/cdn/[[path]].ts:182-306`、`fetch-verified-asset.ts:174-178`、`runtime-extensions.ts:216-220` 与 `public/_headers:8` 仍在活跃运行 ModelScope 第二跳，且在 `lean4-wasm` 5 个工作流中仍是强制发布门禁（`runtime-wasm32.yml:691`）。
- **多语言扩张悬崖（#127）**：仅 2 种语言（`zh/en`），`src/i18n/` 非测试源码已达 **721.1 KiB**（`lessons-{zh,en}.ts` 223 KB + `games-content/{zh,en}.ts` 247 KB 单体全量加载），且存在 **70 处硬编码 `zh/en` 二元分支**（`isZhLocale`/`pickText`）与 `content-store.ts:37` 的 `{ zh, en }` 写死映射。扩到 6 语种将膨胀到 ~2.16 MiB 并静默泄漏英文。

#### 盲区二：双引擎克隆漂移 + 内存/存储状态机隐雷（`D2 + 11`）
- **双引擎克隆与漂移**：`src/runtime/` + `src/sw/` 合计 **25,813 行**。`lean-wasm32-runtime.ts`（449 行）与 `lean-wasm64-runtime.ts`（392 行）约 80% 结构克隆却已出现 **6 处行为分叉**（未知扩展报错 vs 静默忽略、后序 vs 前序 `requires`、`glueText` vs `glueUrl`、`extensionPacks` 支持度等）；`wasm32-process.ts` / `wasm64-process.ts` 与对应 worker 同样复制粘贴，且 `wasm64-process-worker.ts:70-72` 在 `instantiateWasm` 异常时漏调 `readers.closeReaders()`。
- **OPFS 命名空间断裂**：`runtime-extensions.ts`（527 行，且被 `architecture-invariants.test.ts:27` 豁免覆盖率）自己另起炉灶写了一套 2 MiB Range 下载器，并写入 `ext-wasm32-${cacheKey}`（`:337`），而主运行时写入 `wasm32-${cacheKey}`（`lean-wasm32-runtime.ts:212`），`runtime-cache-names.ts:47-51` 根本无法映射清理前者。
- **内存峰值与过时文档**：`sw-download.ts:509` + `sw-assemble.ts:58-80` 在 SW 内存里攒齐全部 `ArrayBuffer[]` 分片才吐出第一字节；SW 与 `fetch-verified-asset.ts` 叠加 `3 × 3 = 9` 次重试放大；`wasm-asset-pipeline.ts:372` 每次正常 OPFS 加载都做一次投机 `compressed.slice()` 多占 10–18 MiB RAM；Safari/Firefox 无 `SyncAccessHandle` 退路（`lazy-memfs.ts:337-341`）把整个 pack 塞进 JS RAM。此外，代码库已**零 IndexedDB**，`docs/ARCHITECTURE.md:66-67` 的描述已过时。
- **上游实现巧合依赖**：`lean-wasm32-glue.ts:57-100` 对压缩后的 Emscripten `lean.mjs` 做精确字符串替换；`wasm64-process.ts:115` 假设 `exit(0)` 必为 `PROXY_TO_PTHREAD` 伪退出；`lazy-memfs.ts:19-24,359-368` 直接篡改 Emscripten MEMFS 内部私有字段。

#### 盲区三：Wasm 供应链脆弱补丁 + 跨仓清单已发生漂移（`D5 + 12`）
- **CI 字符串补丁脆裂**：`runtime-wasm32.yml:58` 与 `spike-wasm64.yml:88` 钉住了两个不同上游 commit；`patch-wasm32.sh` 依赖 5 处精确字符串锚点，`patch-wasm64.sh` 用了 **10 处盲 `.replace()`**（上游改一行即静默失效）；每次 Lean 升级（`4.36 -> 4.37+`）存在 **6 点人工断裂面**。
- **线上 Manifest 已经漂移**：`lean4-wasm/wasm-foundry/config/lean4-runtime.json`（`cacheKey: z95e59062`，11 资产含 `runner-worker.js`，带 `schemaVersion`/`arch`/`leanVersion`）与 `lean-init-ide/config/lean4-runtime.json`（`cacheKey: zd4dca292`，10 资产，缺少那 3 个字段）已经不一致；`CONTRACT-SYNC.md:50` 提到的 `contract-sync.yml` 实际不存在；`--exclude-local-assets` 在设计上就保证了跨仓 `cacheKey` 必然分叉。
- **组织控制面不一致**：`.github` 跑 `node-version: '26'`，`lean4-wasm` 跑 `node-version: 24`；双周架构漂移审计只审单仓不审跨仓契约。

#### 盲区四：教学防作弊被击穿 + 形式化 SSOT 撕裂（`D4 + 06`）
- **反作弊高危绕过（`[Saint-Assumption Flaw]`）**：`exercise.ts:29-31,121-142` 仅正则拦截 `sorry`/`admit`/`axiom`/`unsafe`/`opaque`，**漏拦 `native_decide`、`implemented_by`、`extern`、`partial`、`elab`、`macro`**——`native_decide` 不产生任何 `sorry` 警告即可直接通关 `isExerciseSolved`！同时 `exercise.ts:135-139` 检查题干签名未屏蔽字符串字面量，可用字符串或同名命名空间伪造；`challenge-goal.ts:9-15` 靠数纯文本 `'⊢'` 字符；`nng-validator.ts:22-23` 可被 `macro` 别名或书名号绕过。
- **形式化 SSOT 撕裂**：`lean-techcore`（5,741 行，`PureNSA.R` 柯西列+超滤子，具备 `SpecCheck`/`Audit`/`nanoda` 独立核验）与 `lean-init-ide/lean/`（`InitReal.lean` 2,360 行戴德金分割 + `TeachTactics/` 625 行，无 `lakefile.toml`、无 `lean-toolchain`、无 `SpecCheck`/`nanoda`）完全割裂，两套实数构造零复用。
- **D4 数学定义边界**：`HasNSADerivAt`（`Calculus.lean:23-25`）依赖 `st`（`Hyperreal.lean:752-755` 把无穷大超实数静默映射为 `0`，仅在 `NSADiffAt:547-548` 补了有限性谓词）；`nsaIntegral`（`Calculus.lean:1205-1206`）写死单一超滤子 `U` 与 `Hypernat.omega`，缺分划无关性/黎曼可积性显式谓词。
- **高校/第三方嵌入受阻**：前端强耦合于同源 `/cdn/` + Cloudflare R2 绑定 + `COOP/COEP`，缺乏标准自托管与外部宿主嵌入契约。

---

### 3. 下一代架构重构方向：删 / 合 / 折（Delete / Merge / Fold）

| 动作 | 对象 | 目标态（不搞缝合，直接瘦身） |
| :--- | :--- | :--- |
| **DELETE** | `functions/cdn/[[path]].ts` 代理 + `src/sw/sw-download.ts`/`sw-assemble.ts`/`cn-mirror.ts` + ModelScope 强制发布链 | 改由 **R2 Custom Domain**（如 `assets.criticalthinking.de5.net`）+ Bucket CORS + Cloudflare Transform Rule（`CORP: cross-origin` + `Cache-Control: immutable`）直出不可变 Wasm/olean 资产；`/cdn/*` Functions 消耗从 **33 次 → 0 次/冷启动**（免费额度扩容 **33×–66×**），净删 ~1,589 行 SW/Functions 胶水与 5 处 ModelScope 发布故障点。 |
| **DELETE** | `runtime-extensions.ts` 独立下载器与 `ext-wasm32-*` OPFS 命名空间 | 全部归口到统一 `AssetPipeline` 与单一 OPFS 命名空间，撤销 `architecture-invariants.test.ts` 的覆盖率豁免。 |
| **DELETE** | `exercise.ts` / `challenge-goal.ts` / `nng-validator.ts` 纯正则通关判定 | 替换为 Lean 内核级验签（校验目标定理名/类型 + 仅允许 `[propext, Classical.choice, Quot.sound]` 公理集，彻底堵死 `native_decide` 等绕过）。 |
| **MERGE** | `wasm32` 与 `wasm64` 两套平行的 manifest/runtime/process/worker/server | 合并为单一参数化 `LeanRuntimeCore` + 仅保留极薄的 `EngineDriver` 差异层（`wasm32` / `wasm64`），消除 6 处行为分叉与 4,000+ 行重复代码。 |
| **MERGE** | `lean-init-ide/lean/` 与 `lean-techcore` 的双轨数学库 | `lean-techcore` 成为唯一 Pure-`Init` 数学与 `TeachTactics` Lake 包 SSOT，统一受 `SpecCheck` + `nanoda` 门禁保护，`lean-init-ide` 只消费构建产物。 |
| **FOLD** | CI 盲 `.replace()` 补丁脚本 + 手工 `sync-runtime-manifest.ts` | 将 Wasm/Lean 补丁收口为带上下文校验的 `git apply --check` 标准补丁集，发布时输出单一不可变 `RuntimeReleaseContract`（含 `schemaVersion`/`arch`/`leanVersion`/`githash`），由上游 PR 自动触发下游同步，彻底消灭 `cacheKey` 漂移。 |
| **FOLD** | `src/i18n/` 单体 TS 词典 + 70 处 `zh/en` 二元判断 | 折叠为按语言/课程按需懒加载的声明式 `CurriculumPack`（JSON/块级分片）+ `LocaleRegistry`，新增语种零改业务逻辑。 |

---

### 4. 五条开放接缝（Opened Seams）与三条硬封红线（Hard-Sealed Redlines）

**五条开放接缝（允许未来演进与第三方扩展）**
1. **`RuntimeAdapter`（`LeanRuntimeHandle`）**：统一 `wasm32` / `wasm64` / 未来原生或远程 LSP 后端，IDE 层不感知 Emscripten 细节。
2. **`AssetManifest` & 自托管契约**：资产定位完全基于标准 HTTPS URL + CORS/CORP，彻底解耦 Cloudflare R2 私有绑定，高校/机构可直接自托管或嵌入。
3. **Pure-`Init` Lake 数学与策略库契约**：`lean-techcore` 作为唯一可验证数学/教学策略源，独立于 IDE 迭代。
4. **声明式语言无关 `CurriculumPack`**：课程/题目/文案与内核验证逻辑分离，按需懒加载。
5. **内核背书 `VerificationOracle`**：前端快速反馈可与后端/独立 `nanoda` 核验无缝切换，支撑证书与学分评测。

**三条硬封红线（永不妥协）**
1. **内核可靠性红线**：任何「已证明/通关」判定必须经 Lean 内核（或 `nanoda` 独立复核），公理集严格限定在 `[propext, Classical.choice, Quot.sound]`，零 `sorry`/`native_decide`/`implemented_by`/`unsafe`，绝不退回客户端正则。
2. **资产完整性红线**：所有执行的 `.wasm` / `.olean` / 扩展包必须经过精确字节数 + SHA-256 校验，禁止任何未校验字节进入运行时。
3. **工具链与 `.olean` 一致性红线**：单一 `lean-toolchain` + `LEAN_GITHASH` 来源，禁止跨版本混装 `.olean`。

</details>

---

## 1. Cold Arbiter Verdict: **FAIL**

Qedium's current three-repo architecture successfully ships Lean 4.36 in the browser at `$0/mo`, but before locking a 1.0 architecture constitution, scaling i18n (#127), or enabling university/third-party embedding, four isolated blind audits exposed **4 batches of foundational blind spots** that threaten the `$0/mo` cost envelope, Lean `4.37+` upgradeability, runtime determinism, and grading/proof integrity.

## 2. Proven Boundary vs. Planned Roadmap

- **Proven Boundary (Verified Today)**:
  - Browser Lean 4.36 execution (`wasm32` + `wasm64` spike), OPFS persistence, SHA-256 asset verification, and `lean-techcore` pure-`Init` NSA formalization with `SpecCheck`/`Audit`/`nanoda` replay.
- **Planned / Broken Assumptions Exposed by Audit**:
  1. **Zero-Cost (`$0/mo`) Free-Tier Cliff & ModelScope Drift (`D1 + D3 + 08`)**:
     - `wasm32` Init cold boot (`102.02 MiB`, 10 assets, 4 MiB SW chunks) consumes **33 `/cdn/*` Pages Functions invocations** (+1 global `_cn-mirror-batch` + telemetry = **34–35 reqs/boot**; `wasm64` Mathlib-full cold = **132 reqs**).
     - Cloudflare Free Tier caps Workers/Functions at **100,000 reqs/day** (vs. R2 Class B 10M/mo ≈ 333k/day). `cache.match()` inside `functions/cdn/[[path]].ts` still burns a Functions invocation on every HIT and forces synthetic `200` + `X-Stored-Content-Range` hacks because Cache API rejects `206`.
     - **Hard ceiling**: **~2,857–3,030 cold boots/day** (or **758 Mathlib-full loads/day**) exhausts `$0/mo`.
     - **Doc ↔ Code Contradiction**: `docs/ARCHITECTURE.md:45-47` and `asset-sources.mjs:81-86` claim ModelScope is disabled in the browser, yet `src/sw/cn-mirror.ts` (321 L), `sw.ts:251-279`, `functions/cdn/[[path]].ts:182-306`, `fetch-verified-asset.ts:174-178`, `runtime-extensions.ts:216-220`, and `public/_headers:8` still execute ModelScope hop-2 fetches, while `MODELSCOPE_TOKEN` remains a hard release gate in `lean4-wasm` (`runtime-wasm32.yml:691`).
     - **i18n Scaling Cliff (#127)**: `src/i18n/` non-test TS source is already **721.1 KiB** for 2 locales (`lessons-{zh,en}.ts` 223 KB + `games-content/{zh,en}.ts` 247 KB loaded monolithically) with **70 hardcoded `zh/en` binary branches** (`isZhLocale`/`pickText`) and hardcoded `{ zh, en }` in `content-store.ts:37`.
  2. **Dual-Engine Clone Drift & Memory/OPFS Traps (`D2 + 11`)**:
     - `src/runtime/` + `src/sw/` totals **25,813 lines**. `lean-wasm32-runtime.ts` (449 L) and `lean-wasm64-runtime.ts` (392 L) are ~80% structural clones with **6 behavioral divergences**; `wasm64-process-worker.ts:70-72` leaks `readers.closeReaders()` on `instantiateWasm` failure.
     - `runtime-extensions.ts` (527 L, excluded from coverage at `architecture-invariants.test.ts:27`) duplicates `wasm-asset-pipeline.ts` and writes to an unmapped OPFS namespace (`ext-wasm32-${cacheKey}` vs `wasm32-${cacheKey}`, invisible to `runtime-cache-names.ts:47-51`).
     - `sw-download.ts:509` + `sw-assemble.ts:58-80` buffer all `ArrayBuffer[]` chunks in SW RAM before streaming byte 0; `3 × 3 = 9` retry amplification; `wasm-asset-pipeline.ts:372` speculatively calls `compressed.slice()` (+10–18 MiB RAM); Safari/Firefox fallback (`lazy-memfs.ts:337-341`) loads entire packs into JS RAM. IndexedDB is absent (`0` matches), making `docs/ARCHITECTURE.md:66-67` stale.
     - Implementation coincidences: string-exact patching of minified `lean.mjs` (`lean-wasm32-glue.ts:57-100`), assuming `exit(0)` is always `PROXY_TO_PTHREAD` (`wasm64-process.ts:115`), mutating private Emscripten MEMFS fields (`lazy-memfs.ts:19-24,359-368`).
  3. **Wasm Supply-Chain Patch Fragility & Live Manifest Drift (`D5 + 12`)**:
     - `runtime-wasm32.yml:58` and `spike-wasm64.yml:88` pin divergent upstream LLVM commits; `patch-wasm64.sh` relies on **10 blind `.replace()` calls** (silent no-op on upstream drift); every Lean bump (`4.36 -> 4.37+`) hits a **6-point manual breakage surface**.
     - **Live Drift**: `lean4-wasm/wasm-foundry/config/lean4-runtime.json` (`cacheKey: z95e59062`, 11 assets incl. `runner-worker.js`, includes `schemaVersion`/`arch`/`leanVersion`) has drifted from `lean-init-ide/config/lean4-runtime.json` (`cacheKey: zd4dca292`, 10 assets, missing those 3 fields). `contract-sync.yml` (`CONTRACT-SYNC.md:50`) does not exist; `--exclude-local-assets` structurally guarantees divergent `cacheKey`s.
  4. **Anti-Cheat Bypass & Formal SSOT Split (`D4 + 06`)**:
     - **Critical Bypass (`[Saint-Assumption Flaw]`)**: `exercise.ts:29-31,121-142` regex-blocks `sorry`/`admit`/`axiom`/`unsafe`/`opaque` but **misses `native_decide`, `implemented_by`, `extern`, `partial`, `elab`, `macro`** (`native_decide` emits zero `sorry` warnings and passes `isExerciseSolved`). Header checks (`exercise.ts:135-139`) do not mask string literals; `challenge-goal.ts:9-15` counts raw `'⊢'` chars; `nng-validator.ts:22-23` is bypassable via macros/guillemets.
     - **Formal SSOT Split**: `lean-techcore` (5,741 L, Cauchy + ultrafilter `PureNSA.R`, `SpecCheck`/`Audit`/`nanoda`) and `lean-init-ide/lean/` (`InitReal.lean` 2,360 L Dedekind cuts + `TeachTactics/` 625 L, no `lakefile.toml`, no `lean-toolchain`, no `SpecCheck`/`nanoda`) share zero code.
     - **D4 Mathematical Boundary**: `HasNSADerivAt` (`Calculus.lean:23-25`) relies on `st` (`Hyperreal.lean:752-755`, mapping infinite hyperreals to `0`); `nsaIntegral` (`Calculus.lean:1205-1206`) fixes a single ultrafilter `U` and `Hypernat.omega` without explicit Riemann integrability / partition-independence predicates.

## 3. Target Redesign Ledger (Delete / Merge / Fold)

- **DELETE**: `functions/cdn/[[path]].ts` proxy + `sw-download.ts`/`sw-assemble.ts`/`cn-mirror.ts` + ModelScope release dependency → replace with **R2 Custom Domain** (`assets.criticalthinking.de5.net`) + Bucket CORS + Cloudflare Transform Rule (`CORP: cross-origin`, `Cache-Control: immutable`), cutting `/cdn/*` Functions burn **33 → 0 reqs/boot** (**33×–66× headroom**) and deleting ~1,589 L of glue.
- **DELETE**: `runtime-extensions.ts` bespoke downloader & `ext-wasm32-*` OPFS namespace → fold into unified `AssetPipeline` and remove its coverage exemption.
- **DELETE**: Client regex proof grading (`exercise.ts` / `challenge-goal.ts` / `nng-validator.ts`) → replace with kernel-backed axiom & target-type oracle (`[propext, Classical.choice, Quot.sound]` only).
- **MERGE**: Parallel `wasm32`/`wasm64` manifest, runtime, process, worker, and server modules → single parameterized `LeanRuntimeCore` + thin `EngineDriver`.
- **MERGE**: `lean-init-ide/lean/` into `lean-techcore` as the single Lake + `SpecCheck` + `nanoda` SSOT.
- **FOLD**: Blind `.replace()` patch scripts + manual manifest sync → strict `git apply --check` patch series + immutable `RuntimeReleaseContract` auto-synced across repos.
- **FOLD**: Monolithic `src/i18n/` + 70 `zh/en` branches → lazy-loaded declarative `CurriculumPack` + `LocaleRegistry`.

## 4. Constitutional Seams vs. Hard-Sealed Redlines

- **5 Opened Seams**: (1) `RuntimeAdapter` (`LeanRuntimeHandle`), (2) `AssetManifest` & Self-Hosting Contract (decoupled from Cloudflare R2 binding), (3) Pure-`Init` Lake Math/Tactic Library Contract (`lean-techcore` SSOT), (4) Declarative Locale-Neutral `CurriculumPack`, (5) Kernel-Backed `VerificationOracle`.
- **3 Hard-Sealed Redlines**: (1) Kernel soundness (`[propext, Classical.choice, Quot.sound]` only; zero `native_decide`/`sorry`/`implemented_by`/`unsafe`; kernel/`nanoda` verified), (2) Integrity-verified asset execution (mandatory exact byte-count + SHA-256), (3) Single-source toolchain & `.olean` `LEAN_GITHASH` consistency.

## Comments (1)

### @androidpoeple-agent-bot · 2026-12-20T11:00:56Z

> **Amendment / 裁决修订（Owner 确认）**：保留 **ModelScope（魔搭）** 作为中国大陆加速镜像；原裁决中「删除 ModelScope 前端路径与发布链」条款作废。

<details>
<summary>简体中文（点击展开修订说明）</summary>

### 修订要点

1. **ModelScope 为明确保留的国内加速源**：此前审计指出的「`docs/ARCHITECTURE.md` 声称停用 ModelScope，而代码仍在运行」属于**架构文档过时未更新**，而非代码遗留垃圾。因此撤销「删除 `cn-mirror.ts` 与 ModelScope 发布链」的 `DELETE` 建议，改为**更新 `docs/ARCHITECTURE.md` 与实际架构对齐**。
2. **Wave 1 零成本（`$0/mo`）改造方案修订**：
   - **默认/海外流量**：仍改为 **R2 Custom Domain** + Bucket CORS + Cloudflare Transform Rule（`CORP: cross-origin` + `Cache-Control: immutable`）直出不可变资产，将 `/cdn/*` Functions 消耗从 **33 次 → 0 次/冷启动**，彻底解除免费额度悬崖。
   - **国内加速路径**：保留 ModelScope 直连镜像，但取消对全球用户无条件触发的 `_cn-mirror-batch` 中转探测，改为按需/慢链路触发。
3. **发布链观测补充（`lean4-wasm` Run 50613503590）**：
   - 该次运行全部 7 个构建/打包/扩展任务均已通过，仅卡在最后一步 `上传 ModelScope` 校验：旧有 `lean-std*` / `lean-batteries*` 返回 200 且 CORS 正常，而新上传的 12 个扩展文件（`lean-init-real*`、`lean-teaching-tactics*`、`lean-aesop*`、`lean-plausible*`）连续 3 次返回 HTTP 200 但缺 `Access-Control-Allow-Origin` 头。后续需定位是新文件 CDN/CORS 生效延迟还是上传路径差异，并优化发布校验与重试机制。

</details>

---

### Amendment Summary (Owner Clarification)

1. **ModelScope Retained as Mainland China Mirror**: The previously flagged discrepancy between `docs/ARCHITECTURE.md` (claiming ModelScope is disabled) and the active codebase is **stale documentation**, not dead code. The earlier `DELETE` recommendation for `cn-mirror.ts` and the ModelScope publish pipeline is **rescinded**; instead, `docs/ARCHITECTURE.md` will be updated to document the active dual-source topology.
2. **Revised Wave 1 (`$0/mo`) Delivery Architecture**:
   - **Primary / Global Path**: Still migrate immutable `wasm-lean4/*` delivery to **R2 Custom Domain** + Bucket CORS + Cloudflare Transform Rule (`CORP: cross-origin`, `Cache-Control: immutable`), cutting `/cdn/*` Pages Functions burn from **33 → 0 reqs/boot**.
   - **CN Mirror Path**: Keep ModelScope direct acceleration, while replacing the unconditional global `_cn-mirror-batch` probe with on-demand / slow-path triggering.
3. **Live Release Pipeline Note (`lean4-wasm` Run 50613503590)**:
   - All 7 build/packaging/extension jobs succeeded; only the final `上传 ModelScope` verification failed on 12 newly uploaded extension assets (`lean-init-real*`, `lean-teaching-tactics*`, `lean-aesop*`, `lean-plausible*`) returning HTTP 200 without `Access-Control-Allow-Origin`, while `lean-std*` and `lean-batteries*` passed CORS. Follow-up will diagnose whether this is CDN/CORS propagation latency on newly created files or an upload-path difference, and harden publish verification accordingly.

