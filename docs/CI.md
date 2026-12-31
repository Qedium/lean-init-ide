**何时读我**：修改 `.github/workflows/`、变更分类规则、PR 检查档位、分支保护 required checks 或触发线上部署/巡检时阅读。
**单一事实来源**：变更分档逻辑见 [detect-changes.ts](../scripts/detect-changes.ts)，各工作流实现见 `.github/workflows/*.yml`。
**维护边界**：本文件只管本仓 GitHub Actions 工作流、触发矩阵与 Secrets；文档清单与工作流文件名必须保持 1:1 严格一致（`verify:docs` 强制校验）。运行时构建工作流见 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)。

简体中文 | [English](CI.en.md)

# CI / CD 工作流地图

Actions 里按职责划分工作流：PR 治理门禁、应用 CI / 性能 A/B / PR 刷新、安全扫描、生产部署、线上巡检。
名称统一用 `CI ·` / `Perf ·` / `Security ·` / `Deploy ·` / `Smoke ·` 前缀，运行记录用 `run-name` 标出分支或动作，避免同类运行混在一起。

| 工作流 | 触发 | 用途 | 产物 / 影响 |
| --- | --- | --- | --- |
| [pr-governance.yml](../.github/workflows/pr-governance.yml) `CI · PR 治理门禁` | PR（`opened`/`edited`/`reopened`/`synchronize`/`labeled`/`unlabeled`） | 调用锁定 SHA 的 `Qedium/.github/.github/actions/pr-governance` 复合 Action（零 `pnpm install`）：防篡改（`.github/anti-tamper.json`）、双语与复选框防摆设（支持 `human:fast-track` 豁免）、Actions 运行时与全 SHA 锁定（已于 2026-12-29 关闭 `check-freshness`） | PR 治理门禁结论（改正文或打标签无需重跑应用 CI） |
| [pr-diff-summary.yml](../.github/workflows/pr-diff-summary.yml) `PR Diff Summary` | PR（`opened`/`synchronize`/`reopened`） | 零检出纯 API 两段式 PR Diff 触发器第一阶段：不检出也不执行任何 PR 代码，仅向 `PR Diff Commenter` 发出可信触发信号 | 触发第二阶段控制面 |
| [pr-diff-comment.yml](../.github/workflows/pr-diff-comment.yml) `PR Diff Commenter` | `workflow_run`（`PR Diff Summary` 完成） | 零检出纯 API 最小 TCB 第二阶段：调用锁定 SHA 的 `Qedium/.github` 可复用控制面工作流（`_reusable-pr-comment.yml`），仅经 GitHub API 解析 `head_sha` 对应 PR 与变更文件，更新粘性 PR 雷达评论（`<!-- qedium-pr-summary -->`）并同步白名单 `review:*`/`impact:*` 标签 | 粘性 PR 雷达评论与自动分层标签 |
| [ci.yml](../.github/workflows/ci.yml) `CI · 应用` | PR（`opened`/`synchronize`/`reopened`）、`merge_group`（强制全量且不被并发取消）、手动、`Deploy` 复用 | 由 `changes` 分类：纯文档/工作流/依赖变动走 `static` 内快速条件 step（`verify:docs` / `actionlint` / `pnpm audit`，不装 `node_modules`）；代码改动走完整 `static`（含 `verify:docs` 与 i18n 不变量）/ `test` / `build` 并行；课程/视图走增量/金丝雀 `e2e`，UI 改动走 `e2e-ui`（含 en-US/UTC 与 zh-CN/Asia-Shanghai 双环境，后者校验国内镜像偏好回显，并运行轻量离线/故障注入 `e2e-resilience`），运行时消费/网关改动走 `e2e-lessons-full` 分片并行 | PR 检查结果，不部署 |
| [mathlib-memory-e2e.yml](../.github/workflows/mathlib-memory-e2e.yml) `CI · Mathlib 内存与编译验证` | PR（仅 Mathlib / wasm64 / 内存护栏路径）、手动 | 在真实 Chrome + OPFS 下验证默认 wasm32 零 Mathlib 预下载、全量伞形 `import Mathlib` 预算拦截、真实 Mathlib 代码编译通过，并采样输出 `wasmMemory` 与 JS 堆峰值至 Step Summary | PR Mathlib 内存与编译结论（零 OOM 回归门禁） |
| [perf-ab.yml](../.github/workflows/perf-ab.yml) `Perf · wasm32 + wasm64 A/B` | PR 打 `perf-ab` 标签、手动 | 同一工作流内分别构建 `main` 与当前分支，各采样 2 次；同时覆盖 wasm32 与 wasm64 的冷/热启动、首诊断耗时、主线程 JS 堆峰值、Wasm 线性内存、OPFS 命中与 CacheStorage 残留 | PR 性能结论；任一架构冷/热回退 >15% 或 OPFS / 双份占盘回归直接失败 |
| [perf-baseline.yml](../.github/workflows/perf-baseline.yml) `Perf · 性能基线同步` | 手动（`workflow_dispatch`） | 在标准 `ubuntu-latest` + Chrome 下采样 `main` 的 wasm32 + wasm64 中位数，通过 `scripts/sync-perf-docs.ts`（`--from-logs`）泵入 `config/perf-baseline.json` 并渲染双语托管文档 | 自动创建/更新基线同步 PR（仅采信 CI 实测） |
| [deploy.yml](../.github/workflows/deploy.yml) `Deploy · 应用` | push `main`、手动 | 先判定来源与 `deployable`：非可部署改动直接跳过；PR 合并直接构建部署并 smoke；direct push 先复用 `CI · 应用`，通过后再部署 | 生产站点 |
| [sync-issue-checklist.yml](../.github/workflows/sync-issue-checklist.yml) `Sync Issue Checklist` | push（忽略 `gh-pages`） | 解析 commit message 中的 `Check: #<Issue号> <关键词>` / `Done:` 指令并自动勾选对应 Issue 的 `- [ ]` 复选框（附 commit 短 SHA），免除 Agent 对 `gh` CLI 的强制依赖 | 对应 GitHub Issue 进度看板 |
| [auto-merge.yml](../.github/workflows/auto-merge.yml) `Auto-Merge Eligible Agent PRs` | PR（`opened`/`reopened`/`ready_for_review`/`edited`/`labeled`/`unlabeled`/`synchronize`） | 薄包装调用 `Qedium/.github` 锁定 SHA 的可复用工作流；仅对同仓、白名单分支且无阻断标签的 PR 自动开启 Squash Auto-Merge（不检出 PR 代码） | 目标 PR 的自动合并开关 |
| [pr-auto-rebase.yml](../.github/workflows/pr-auto-rebase.yml) `CI · PR 自动变基` | push `main`、手动（`workflow_dispatch`） | 扫描同仓非草稿且开启 Auto-Merge（或带 `auto-rebase` 标签）的落后/失败/冲突 PR，使用 `CI_BOT_TOKEN` 执行 `git rebase origin/main` 并 `--force-with-lease` 推送以重跑 CI；遇真实文本冲突自动 `rebase --abort`、打 `rebase-conflict` 标签并评论冲突文件清单（跳过 `no-auto-rebase`/`rebase-conflict` 及运行中非冲突 PR，单次默认上限 5 个） | 自动变基分支或标记冲突 |
| [domino-leaf-batch.yml](../.github/workflows/domino-leaf-batch.yml) `CI · Domino v3 Leaf Batch` | 每天每 30 分钟定时（`*/30 * * * *`）、手动 | 薄包装调用 `Qedium/.github` 锁定 SHA 的 `_reusable-domino-leaf-batch.yml`，按 Domino v3 依赖序理想挑选 ≤4 个无冲突 PR 组成临时集成分支批量跑 `ci.yml` | 临时集成分支 CI 触发 |
| [smoke.yml](../.github/workflows/smoke.yml) `Smoke · 线上巡检` | 每天 01:00 UTC、手动 | 首页、COOP/COEP、`sw.js`、`/cdn/` Range、白名单 404 巡检 | 只读 |
| [ops-cloudflare-audit.yml](../.github/workflows/ops-cloudflare-audit.yml) `Smoke · Cloudflare 配置审计` | 手动（`workflow_dispatch`） | 只读拉取 Cloudflare Zone 设置、缓存/转换/重定向/WAF 规则、DNS、近 3 天缓存命中率以及脱敏后的 Pages/R2 配置（严格隐藏环境变量值），导出 JSON 审计产物用于调优 | 只读审计产物 |
| [ops-cloudflare-apply.yml](../.github/workflows/ops-cloudflare-apply.yml) `Deploy · Cloudflare 配置调优` | 手动（`workflow_dispatch`，默认 `dry_run=true`） | 幂等比对并按需下发声明式 Cloudflare Zone 安全与性能设置（`ssl: strict`、Zone 级 HSTS、关闭 `email_obfuscation`/`server_side_exclude`/`replace_insecure_js`，以及 `/cdn/` 限流 `2000/10s`），下发后自动回读校验响应头 | Cloudflare Zone 配置变更 |
| [codeql.yml](../.github/workflows/codeql.yml) `Security · CodeQL` | PR `main`、每周一 03:17 UTC、手动 | `javascript-typescript` SAST 静态安全分析并上传 SARIF | GitHub Security 告警 |
| [scorecard.yml](../.github/workflows/scorecard.yml) `Security · OpenSSF Scorecard` | 分支保护变更、push `main`、每周一 04:23 UTC、手动 | OpenSSF 供应链安全评分、发布结果并上传 SARIF | OpenSSF Scorecard / SARIF |

> `CI · 应用` 对外的 required check 固定为：`静态检查` / `单元测试` / `构建产物` / `浏览器端到端`（内部已将轻量 `docs-check`、`actionlint`、`audit` 收敛为 `静态检查` 内的按需 step，减少并发槽位占用）。纯文档改动不运行 `pnpm install`；`浏览器端到端` 聚合 `e2e-ui`、`e2e-smoke`、`e2e-lessons-full`（分片并行）、`e2e-lessons-changed`，保留重型测试并发提速。PR 治理门禁已拆至独立的 [pr-governance.yml](../.github/workflows/pr-governance.yml)，编辑 PR 描述或打标签仅重跑秒级治理校验，不再触发应用 CI。

## 命名与触发约定

- 应用 CI 只叫 `CI · 应用`，PR 轻量治理只叫 `CI · PR 治理门禁`。Lean wasm32 与软 Fork wasm64（均基于 4.36.0）的编译器构建、堆栈改造、5 层一致性门禁及 R2 / 魔搭上传工作流已拆入 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)。
- 仓库原生的 `delete_branch_on_merge` 保障 PR 合并后自动清理临时分支；`main` 保护采用 `strict: false`，已于 2026-12-29 停用每 6 小时定时刷新工作流与 `check-freshness`（见 [DECISIONS](DECISIONS.md#adr-04)），减少无谓重跑。

> 合并前必须让 PR 的 `CI · PR 治理门禁` 与 `CI · 应用` 全绿。**日常改动无需在本地硬跑重型 E2E**——推送分支提 PR 即由 GitHub Actions 自动验证。direct push `main` 会先复用 `CI · 应用` 再部署。

## Secrets / Variables

| 名称 | 用途 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` | Pages 部署（`deploy.yml`） |
| `CLOUDFLARE_OPS_API_TOKEN` / `CLOUDFLARE_ZONE_ID` | Cloudflare 只读配置审计与后续受控调优（`ops-cloudflare-audit.yml`，仅 `workflow_dispatch`） |
| `CD_ENABLED` | 为 `true` 时 push `main` 的 `Deploy · 应用` 才执行 |

## 常见操作

```bash
# 手动部署当前 main（通常由 push main 自动触发）
gh workflow run deploy.yml

# 线上巡检（默认打 pages.dev，机房 IP 不会被自定义域的机器人规则拦）
gh workflow run smoke.yml

# wasm32 + wasm64 性能 A/B（手动指定分支；也可给 PR 打 perf-ab 标签）
gh workflow run perf-ab.yml --ref <branch>
```

- 旧的运行记录可以在 Actions 页面按工作流过滤；不建议删除历史 release，保留外链可追溯性。
- 运行时发版与扩展包更新完成后，同步更新本仓 `config/` 清单并运行 `pnpm run verify:manifest` 校验即可（wasm32 与 wasm64 均直接读取 `config/` 清单，不再维护上游补丁）。

## GitHub Actions 运行时与版本锁定规范

- **禁用 Node.js 20 Action**：GitHub Actions Runner 已废弃 Node.js 20 运行时（详见 [GitHub Changelog](https://github.blog/changelog/2025-09-19-deprecation-of-node-20-on-github-actions-runners/)），任何新增或修改的工作流（包括 Qedium 组织下所有仓库）严禁使用基于 Node 20 的旧版标签（如 `actions/checkout@v4`、`actions/setup-node@v4` 等）。
- **原生 Node 24 + 全量 SHA 锁定**：所有第三方/官方 Action 必须使用支持 Node 24 的版本，并锁定到完整 40 位 commit SHA（末尾附版本注释），例如 `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7`。

- **CI 自动拦截**：`CI · PR 治理门禁` 通过 `Qedium/.github` 复合 Action（`check-actions-runtime.ts`）自动扫描 `.github/workflows/` 与 `.github/actions/`，任何未锁定 40 位 SHA 或低于 Node 24 最低主版本的官方 Action 都会在 PR 阶段直接红灯拦截。
