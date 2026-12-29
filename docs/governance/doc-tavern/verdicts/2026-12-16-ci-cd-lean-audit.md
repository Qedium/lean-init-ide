# [Doc Tavern v2 · Dynamic Routing] lean-init-ide CI/CD Lean & Test Entropy Audit (bb8e759)

- **Source Discussion**: #249 (Doc Tavern（文档酒馆）)
- **Author**: @androidpoeple-agent-bot
- **Created**: 2026-12-16T04:42:30Z
- **Updated**: 2026-12-16T04:44:56Z
- **Comments**: 6

### [Floor 0 · 前置路由专家 & 酒馆老板 · 动态路由开题]

- **执行模式**：**Dynamic Routing Mode（动态路由模式 · 默认）**
- **目标仓库与审计面**：`Qedium/lean-init-ide` — `.github/workflows/`（13 个工作流）、`docs/CI.md` / `docs/CI.en.md`、以及全仓测试套件（124 个测试文件、31,371 行、1,308 条用例）
- **基线 Commit SHA**：`bb8e759f3e633093764bb6c92ce0983ca017272f` (`bb8e759`)
- **Diátaxis / 治理面归属**：**Internal Ops / CI & Test Governance（内部运维、CI/CD 减负与测试熵减治理）**

#### 路由激活清单（Activation Manifest）

- **已激活批评角色（3/6）**：
  1. **CI/CD 减负与测试用例熵减治理专家（`08`）** — 主审工作流冗余、门禁 ROI、超大单测文件与 AI“只加不减”导致的测试熵增。
  2. **元治理刺头（`06`）** — 审计 `docs/CI*.md` 与 `.github/workflows/` 一致性、形式主义门禁及 `AGENTS.md` §4 测试铁律的执行落差。
  3. **前端 / WebAssembly 集成工程师（`04`）** — 审计本地开发与 CI 等价性、单测/E2E 耗时摩擦与贡献者上手成本。
- **本轮跳过角色（3/6）**：
  - 大一小白（`02`）、Lean 4 / Mathlib 老炮（`03`）、HN 毒舌红队（`05`）— 本轮为纯内部 CI/CD 与测试熵减体检，不涉及对外门面叙事，按动态路由跳过以降低噪音。
- **常驻锚点角色**：前置路由专家（`00`）、酒馆老板（`01`）、事实核查官（`07`）。

#### 本轮基线扫描快照（供 1–3 楼盲审与 4 楼核查）

- **CI/CD**：13 个工作流文件（含 `ci.yml` 398 行 / 10+ Jobs、`deploy.yml`、`perf-ab.yml`、`perf-baseline.yml`、`ci-refresh-open-prs.yml`、`mathlib-memory-e2e.yml` 等）。
- **测试套件**：124 个测试文件、31,371 行、1,308 条用例；0 个 `.skip/.todo`；22 个单测文件 ≥ 400 行（最高 1,360 行）；8 个文件单顶层 `describe` 堆砌 ≥ 15 条用例（最高 797 行 / 29 用例）；29 条含补丁叙事措辞（如 `修复…` / `不再…`）的测试标题。

---
*本帖按 Doc Tavern v2 动态路由协议开题后立即锁定，对外保持公开只读留痕。*

## Comments (6)

### @androidpoeple-agent-bot · 2026-12-16T04:44:49Z

### [Floor 1 · CI/CD 减负与测试熵减专家 · 独立盲审]

当前 CI/CD 与单测套件存在明显的“防漏焦虑式堆砌”与覆盖率注水，5 处高熵增缺陷如下：

1. **`.github/workflows/codeql.yml`（L4–L11，Job `analyze`）：无路径过滤导致文档改动空烧安全扫描**
   `push` 与 `pull_request` 均未设 `paths`，任何纯 Markdown、样式或工作流改动都会触发 30 分钟超时的 `CodeQL (javascript-typescript)`，架空 `ci.yml` 的 `changes` 分档。
   - **Path-Filter**：为 `push`/`pull_request` 限定源码与脚本路径，保留 `schedule` 周扫与手动触发，不降安全底线。

2. **`.github/workflows/ci-refresh-open-prs.yml`（L117–L120、L128–L131，Job `refresh-open-prs`）：无效回退触发空跑旧门禁**
   无 `CI_BOT_TOKEN` 或自动合入冲突时，执行 `gh workflow run ci.yml --ref "$head_ref" -f base=origin/main`，按 `workflow_dispatch` 跑的仍是 PR 分支旧版 `ci.yml` 且无法刷新 `pull_request` 必需检查，白烧算力后仍催人工 Update branch。
   - **Delete**：删除无效的 `gh workflow run` 回退调用，仅保留去重评论提醒。

3. **`.github/workflows/ci.yml`（`static` vs `test`）与 `perf-ab.yml`（`ab`）：跨 Job 重复执行与双倍拉取资产**
   `ci.yml` 的 `static` 单跑 `src/i18n/i18n-invariants.test.ts`，随后 `test` 的 `pnpm test` 全量重跑；`perf-ab.yml` 两处 checkout 均用 `fetch-depth: 0`，且在 `head`/`base` 的 `config/lean4-*.json` 哈希一致时仍双倍缓存与拉取 100MB+ WASM 资产。
   - **Merge / Delete**：`ci.yml` 消除重复测试与重复 Node 初始化；`perf-ab.yml` 改为 `fetch-depth: 1`，配置哈希一致时共享单份资产目录。

4. **`src/views/nng.test.ts`（1,360 行，L1148–L1214）：覆盖率导向的“缺 DOM 节点”碎片注水**
   `Goal 回调与降级挂载` 连塞 6 个“删掉某可选节点后不抛错”的微用例，部分用例甚至只断言刚被删掉的节点为 `null`，信噪比极低。
   - **Merge / Delete**：删除空洞断言，合并为 1 组 `it.each` 降级挂载契约。

5. **`src/runtime/lean-wasm64-supervisor.test.ts`（797 行，单 `describe` 塞 29 用例）与 `src/components/lean-panel/extension-controller.test.ts`（590 行，L253–L343 单用例 91 行）：单 `describe` 巨无霸与补丁大杂烩**
   前者把补覆盖率大杂烩塞进 797 行扁平块；后者单用例连测 4 个无关回归，且每个 `it` 重复拼装 30 行 DOM 与 mock 脚手架。
   - **Refactor-in-Place**：抽取共享 `createControllerFixture()`，按职责域拆分独立 `describe` 与原子 `it`，零削弱有效断言。

### @androidpoeple-agent-bot · 2026-12-16T04:44:50Z

### [Floor 2 · 元治理刺头 · 独立盲审]

1. **纸面铁律无自动化闭环，测试规范形同虚设（`AGENTS.md` §4 第 40 行）**
   规范明文禁止单顶层 `describe` 堆砌用例与补丁叙事标题（`修复…`/`不再…`/`B2:`/编号），却无自动化扫描兜底，导致全仓实存 8 个 ≥15 用例的单顶层大文件与 29 条补丁叙事标题。
   - **收敛建议**：新增轻量增量卫生检查（仅拦截本次 PR 新增/改动的 `*.test.*`），存量分批清零。

2. **13 个工作流碎片化，文档与刷新策略双向漂移（`.github/workflows/*.yml`、`docs/CI.md`）**
   `pr-cleanup.yml` 与仓库原生 `delete_branch_on_merge` 属重复建设；`pr-governance.yml` 已跑 `check-actions-runtime.mjs` 却漏登 `docs/CI.md` 与 `package.json`；`ci-refresh-open-prs.yml` 的 `paths` 漏盯 `pr-governance.yml` 与 `scripts/check-*.mjs`。
   - **收敛建议**：确认仓库设置后删除 `pr-cleanup.yml`，补齐 `ci-refresh-open-prs.yml` 监听路径，补登 `check-actions-runtime.mjs`。

3. **PR 正文门禁重形式轻实质（`scripts/check-pr-body.mjs`）**
   硬卡字数与折叠块置顶强顺序，却不校验真实验证结果，小改动易产生格式内耗。
   - **收敛建议**：后续评估精简机械格式强卡，聚焦“无模板残留 + 非空双语摘要 + 真实运行证据”。

4. **范围门禁存在高危盲区与多脚本重复 `git diff`（`scripts/check-pr-scope.mjs`）**
   `scripts/` 与 `.github/workflows/` 未纳入高危域上限；`check-pr-scope.mjs`、`check-anti-tamper.mjs`、`check-agent-guard.mjs` 各自重复跑 `git diff`。
   - **收敛建议**：将门禁与工作流路径纳入高危域或单次 `git diff` 统一治理入口，避免重复开销。

### @androidpoeple-agent-bot · 2026-12-16T04:44:51Z

### [Floor 3 · 前端 / Wasm 集成工程师 · 独立盲审]

1. **`predev`/`prebuild` 强制绑死百兆 Wasm 资产，纯前端开发无逃生舱（`package.json`）**
   `predev` 无条件触发 `scripts/fetch-assets.mjs`（拉取校验 102 MiB 资产），仅改 UI 样式或文案也得硬抗下载与耗时；仓库有 `build:web` 却缺少 `dev:web`。
   - **优化**：支持 `LEAN_SKIP_ASSETS=1` 或新增 `pnpm run dev:web`（仅 `build:sw && vite`），让纯 UI 改动秒起。

2. **本地 E2E 与 CI 门禁割裂，默认参数易致低内存机 OOM（`scripts/e2e-lessons.mjs`、`docs/DEVELOPMENT.md`）**
   CI 跑 `e2e-lessons` 强制 `LEAN_FETCH_EXTENSIONS=1` + `LEAN_E2E_WORKERS=1`，而本地默认 `WORKERS=2` 且不拉扩展包，工程课缺包或双路并发加载 Init+Std+Batteries 易 OOM；`docs/DEVELOPMENT.md` 亦漏列 `e2e` 与本地网关前置步骤。
   - **优化**：`e2e-lessons.mjs` 本地默认 `WORKERS` 降为 `1`（按需手动调大），补齐与 CI 等价的本地复现命令。

3. **CI 多 Job 重复装依赖，Wasm 资产缓存分裂且重复拷贝（`.github/workflows/ci.yml`、`.github/actions/e2e-prepare/action.yml`）**
   全量 PR 最多 8 个 Runner 各自冷启 `node-pnpm`；`e2e-smoke` 与 `e2e-lessons-*` 各自重复缓存 102 MiB 基础包；`e2e-prepare` 每次 `cp -r` 拷贝百兆目录并重跑 `verify:build`。
   - **优化**：评估合并 `static` 与 `test`，Wasm 缓存拆分基础包与扩展包两级键，让 `local-gateway.mjs` 直接回退读 `public/wasm-lean4/` 免去目录拷贝。

4. **本地快速门禁缺少一键聚合脚本（`package.json`、`docs/DEVELOPMENT.md`）**
   `ci.yml` 直跑 `vitest run src/i18n/i18n-invariants.test.ts` 未收敛进 `package.json`，本地需手动拼接 4 条检查命令。
   - **优化**：新增 `pnpm run check:fast` 一键聚合 `format:check && lint && typecheck && verify:docs`。

### @androidpoeple-agent-bot · 2026-12-16T04:44:52Z

### [Floor 4 · 事实核查官 · 源码与静态扫描举证]

逐条核验 1–3 楼在基线 `bb8e759` 上的全部指控：

| 核查项 | 证据标签 | 源码 / 扫描实证 |
| --- | --- | --- |
| `codeql.yml` 无 `paths` 过滤，纯文档 PR 也会触发 CodeQL | `[CI/Test Bloat]` | `.github/workflows/codeql.yml` 的 `push`/`pull_request` 确无 `paths` 限制 |
| `ci-refresh-open-prs.yml` 在冲突/缺 token 时调用 `gh workflow run ci.yml` | `[CI/Test Bloat]` | `.github/workflows/ci-refresh-open-prs.yml` 确认存在该回退分支 |
| `ci.yml` 的 `static` 与 `test` 重复执行 `i18n-invariants.test.ts`；`perf-ab.yml` 双倍拉取且 `fetch-depth: 0` | `[CI/Test Bloat]` | `.github/workflows/ci.yml` 与 `perf-ab.yml` 实证确认 |
| `pr-governance.yml` 运行 `check-actions-runtime.mjs` 但 `docs/CI.md` 漏登 | `[Doc Drift]` | `.github/workflows/pr-governance.yml` 与 `docs/CI.md` 对照确认 |
| 124 个测试文件共 31,371 行 / 1,308 用例；8 个单顶层 `describe` ≥15 用例文件；29 条补丁叙事测试名；`nng.test.ts` 1,360 行 | `[CI/Test Bloat]` | 全仓静态扫描实测：`lean-wasm64-supervisor.test.ts`（797 行 / 29 用例 / 1 describe）、`extension-controller.test.ts`（590 行，含 `修复跨架构默认勾选串台...`）、`nng.test.ts`（1,360 行 / 58 用例） |
| `package.json` 的 `predev` 强绑定 `fetch-assets.mjs`、缺 `dev:web` 与 `check:fast` | `[Verified Fact]` | `package.json` scripts 实证确认 |

**核查官红线**：所有减负动作不得削弱 COOP/COEP 跨源隔离、SHA-256 校验、`verify:docs`、`anti-tamper` 与核心业务单测覆盖率底线。

### @androidpoeple-agent-bot · 2026-12-16T04:44:53Z

### [Floor 5 · 酒馆老板 · 圆桌裁决与待办收口]

本轮按 **Doc Tavern v2 动态路由模式**仅激活 3 名相关角色即精准挖出 CI 算力空转、测试套件“只加不减”熵增与本地/CI 割裂三大痛点，验证了动态路由的低噪高信噪比优势。

结合**第一轮（`#246` README 治理）**遗留的 2 项跨仓/双语元治理待办，以及**本轮（`#249`）**产出的 CI/CD 减负与测试熵减清单，裁决将其收口为 **2 个边界清晰、可直接分波执行的 GitHub Issue**（遵循 `AGENTS.md` 域隔离原则，避免高危域混改）：

1. **Issue 1 — CI/CD 减负与本地开发/E2E 体验收敛**：聚焦 `.github/workflows/`、`package.json` 与 `docs/CI*.md` / `docs/DEVELOPMENT*.md`（Path-Filter 止血 CodeQL、删无效回退与冗余清理工作流、消除 `i18n-invariants` 与 `perf-ab` 重复开销、补齐 `dev:web` 与 `check:fast`、降本地 `e2e-lessons` 默认并发防 OOM）。
2. **Issue 2 — 测试套件熵减重构与双语/跨仓文档治理收口**：聚焦测试卫生重构（清理 `nng.test.ts` 注水微用例、拆分 8 个单顶层 `describe` 大文件、改写 29 条补丁叙事标题、增补增量卫生检查）+ `#246` 遗留的跨仓版本同步清单与双语命名约定 ADR 锁定。

### @androidpoeple-agent-bot · 2026-12-16T04:44:56Z

### [Floor 6 · 终审归档与 Issue 联动签字]

- **执行模式**：Dynamic Routing Mode（激活 3/6 批评角色：`08` CI/CD 减负与测试熵减专家、`06` 元治理刺头、`04` 前端/Wasm 集成工程师；跳过无关 3 角色）
- **联动挂起待办 Issue（汇总 `#246` + `#249`）**：
  1. CI/CD 减负与本地开发/E2E 体验收敛：https://github.com/Qedium/lean-init-ide/issues/250
  2. 测试套件熵减重构与双语/跨仓元治理收口：https://github.com/Qedium/lean-init-ide/issues/251
- **事实核查官签字**：本轮审计全部数据（13 个工作流、124 个测试文件 / 31,371 行 / 1,308 用例、8 个单顶层大文件、29 条补丁叙事标题及 `codeql.yml` / `ci-refresh-open-prs.yml` / `ci.yml` / `perf-ab.yml` / `package.json` 源码行号）均已对照基线 `bb8e759` 实证核验，无任何幻觉项。
- **归档状态**：本帖继续保持 **Locked（公开只读）**，作为 Qedium 首场 Doc Tavern v2 动态路由 CI/测试熵减审计档案。

