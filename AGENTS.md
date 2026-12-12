# AGENTS.md · 仓库总导航地图

面向在本仓库工作的 AI Agent 与协作者。**按任务懒加载子目录指南与 `docs/` 专题文档，不在无关改动时通读历史日志。**

## 1. 三大子系统地形图

| 子系统 | 职责与核心路径 | 进一步阅读 | 默认快速验证 |
| --- | --- | --- | --- |
| **前端 SPA + SSG** | `src/`（路由 `src/main.ts`、视图 `src/views/`、编辑器 `src/components/`、双语课程 `src/i18n/`、`src/challenges/challenges.ts`） | [DEVELOPMENT](docs/DEVELOPMENT.md)；改课程先读 [i18n 指南](src/i18n/AGENTS.md) | `pnpm run format:check && pnpm run lint && pnpm run typecheck && pnpm test` |
| **边缘网关与 SW** | `functions/cdn/[[path]].ts`（R2 网关）、`functions/api/`（遥测/限流）、`src/sw/sw.ts` + `src/sw-*.ts`、`src/sw/cdn-range.ts` | [ARCHITECTURE](docs/ARCHITECTURE.md)、[OPERATIONS](docs/OPERATIONS.md) | `pnpm exec vitest run functions/ src/sw-*.test.ts src/sw/cdn-range.test.ts` |
| **应用脚本、资产消费与 E2E** | `scripts/*.mjs`（资产下载 `scripts/fetch-assets.mjs`、LSP 补丁、SEO/预渲染、清单/产物/文档校验、Playwright `scripts/e2e-*.mjs`） | 脚手架细节见 [scripts 指南](scripts/AGENTS.md)；工作流见 [CI](docs/CI.md) | `pnpm run verify:manifest && pnpm run verify:docs && pnpm run build:web && pnpm run verify:build` |

> **运行时构建链与历史归档边界**：Lean WASM（wasm32 / wasm64 共用同一份 Lean 4.36.0 软 Fork 源码树、堆栈改造、5 层一致性门禁、R2 / 魔搭发布脚本）已独立拆分为 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)；关键不可回退决定见 [DECISIONS](docs/DECISIONS.md)。

## 2. 单一事实来源（SSOT）与强联动表

先改左侧唯一来源，再检查右侧消费者（已由脚本与单测强校验的项目不在此展开）：

| 单一事实来源 | 必须同步的消费者与注意点 |
| --- | --- |
| `config/lean4-runtime.json` | `src/sw/sw.ts`、`functions/cdn/`、`scripts/fetch-assets.mjs`、`src/runtime/lean-wasm32-runtime.ts`、`verify-manifest`、CI 缓存键 |
| `config/lean4-wasm64-runtime.json` | `src/runtime/lean-wasm64-*.ts`、`src/runtime/runtime-extensions.ts`、`functions/cdn/`、`docs/MATHLIB-SUBSET*.md`、`README*.md`、`src/i18n/`（由 `verify:docs` 强制防漂移校验） |
| `config/perf-baseline.json` | 性能实测唯一事实源（仅允许 [perf-baseline.yml](.github/workflows/perf-baseline.yml) 写入）；改动后用 `pnpm run sync:perf-docs` 同步 `docs/OPERATIONS*.md` 并由 `verify:docs` 校验 |
| `src/runtime/asset-sources.mjs` | `src/sw*.ts`、`src/runtime/asset-source.ts`、`src/runtime/runtime-extensions.ts`、`scripts/`（TypeScript 声明同步 `src/runtime/asset-sources.d.mts`） |
| `src/sw/cdn-range.ts` | `functions/cdn/[[path]].ts`、`src/sw/cdn-range.test.ts` |
| `public/_headers` / `public/_routes.json` | `scripts/verify-build.mjs`、`scripts/local-gateway.mjs`、`scripts/smoke.mjs`（仅限 `/cdn/*` 与 `/api/telemetry`） |
| `wrangler.toml` | `LEAN_ASSETS` binding 必须同时出现在顶层、`env.preview`、`env.production` |
| `config/lean4-runtime.json` 清单 SHA-256 或 wasm32 胶水 | 跑 `pnpm run verify:manifest`，确认 `src/runtime/lean-wasm32-glue.test.ts` 与 `src/runtime/lean-wasm32-runtime.test.ts` |

## 3. 机器难拦的物理与平台红线

1. **包管理唯一用 `pnpm`**（Node >= 24）；禁止 `npm` / `npx` / `yarn` 污染锁文件；`scripts/assets/**` 禁止文本换行符转换（`.gitattributes` `-text`）。
2. **严格跨源隔离与单域名**：始终保留 COOP (`same-origin`) + COEP (`require-corp`) 与 `SharedArrayBuffer`；绝不新增第二个用户可访问 origin（会破坏按 origin 隔离的 102 MiB 持久缓存）。
3. **CSP 核心放行不可删**：`'wasm-unsafe-eval'`（编译）、`blob:`（Worker 动态导入）、`https://*.modelscope.cn`（镜像回退）、`data:`（zstddec 内嵌 wasm）、`static.cloudflareinsights.com`（分析）；浏览器端禁止直连 GitHub（见 [ADR-01](docs/DECISIONS.md#adr-01)）。
4. **R2 binding 名固定为 `LEAN_ASSETS`**（`ASSETS` 为 Pages 保留名）；`connect-src` 与 CORS 对齐后方可改源。
5. **扩展包与基础 `cacheKey` 解耦**：扩展资产使用独立 `h=<sha256>`，升级 Std / Batteries / Mathlib **不要**改基础 `cacheKey`（避免迫使全量用户重下 100 MiB 级 Init）；`wasm32` 与 `wasm64` 扩展 `.olean` 不可混挂（见 [ADR-03](docs/DECISIONS.md#adr-03)）。
6. **核心纯逻辑与装配分离**：`vitest.config.ts` 中 `coverage.exclude` 只放纯装配/入口；新增纯函数、解析器、网关或状态机必须配单测，视图测结构、测交互而非整段 HTML 快照。
7. **遥测与隐私底线**：严禁采集用户 Lean 代码、cookie 或设备指纹；任何上报失败静默降级，改动采集字段需同步站内隐私页（`src/views/privacy.ts` 与 `src/i18n/`）。
8. **模块边界**：`src/views/` 只做纯字符串渲染与事件绑定，`src/sw/sw.ts` 分片请求固定 `cache: 'no-store'`（持久缓存归 `wasm-idle-assets-v1:*`），`scripts/*.mjs` 不硬编码生产域名（走 `LEAN_ASSET_ORIGIN`）。

## 4. PR 协作与 CI/CD 铁律

- **永远从最新 `origin/main` 拉 clean 分支开 PR**：一件事一个 PR，提交规范 `<type>(<scope>): 一句话结论`，不直接 push 到 `main`（也不擅自代用户 merge PR）。
- **唯一进度真相源（严禁根目录 `TODO.md`）**：不再在仓库根目录创建或提交临时 `TODO.md`（`PreToolUse` Hook 自动拦截）。任务拆解与 `- [ ]` 进度看板一律维护在 **GitHub Issue / Discussion**；每个 PR 必须关联 `Part of #<id>` 或 `Closes #<id>`。阶段性推进时，**直接在 commit message 写入 `Check: #<Issue号> <关键词1>, <关键词2>`（或 `Done: <关键词>` 配合 `Refs: #<Issue号>`）**，push 后由 `.github/workflows/sync-issue-checklist.yml` 自动把对应 `- [ ]` 勾选为 `- [x]` 并附 commit 短 SHA（无需依赖 `gh` CLI；PR 描述仍正常勾选 `[x]`）。
- **PR 描述防摆设规范**：提 PR 前必须如实填写「变更摘要」（说明改了什么、为什么改、用户可感知变化），并按实际执行情况勾选「验证方式」复选框 `[x]`（未执行项保持 `[ ]`，严禁留空、保留模板占位注释或全空复选框；`CI · 应用` `check:pr-body` 自动拦截）。
- **重型门禁交给 `CI · 应用`**：本地只跑轻量检查（`verify:docs` / `format:check` / `lint` / `typecheck` / 目标单测）；`CI · 应用` 会通过 `scripts/detect-changes.mjs` 自动按档裁剪，纯文档改动 5 秒完结，CI/CD 门禁升级时 [ci-refresh-open-prs.yml](.github/workflows/ci-refresh-open-prs.yml) 仅按 [pr-refresh-policy.mjs](scripts/pr-refresh-policy.mjs) 对受影响且无冲突的在途 PR 选择性同步。
- **性能结论必须有 A/B**：凡声称“启动 / 加载性能优化”的 PR，必须附 [perf-ab.yml](.github/workflows/perf-ab.yml) 相对 `main` 的 wasm32 + wasm64 冷/热启动中位数（`perf-ab` 标签或手动触发），不得用单分支“冷 vs 热”代替。
- **严禁手工填报性能/内存基线数据**：禁止 Agent 用本机测试或估算结果直接改写 `config/perf-baseline.json` 或 `docs/OPERATIONS.md` / `docs/OPERATIONS.en.md` 中 `<!-- PERF-FACTS:START -->` 托管区块内的数字；公开文档中的实测基线只能由 [perf-baseline.yml](.github/workflows/perf-baseline.yml) 在标准 `ubuntu-latest` + Chrome 环境下自动泵入并由 `verify:docs` 强制验真。
- **用户可见文本双语同步**：任何前端文案、课程或挑战必须同步更新 `src/i18n/`（通过 `locale-parity.test.ts` 与 `curriculum-invariants.test.ts`）。
- **新增功能必须同步纳入门禁（Feature-with-Gate 铁律）**：任何新增用户可见功能、交互玩法、解析/翻译模块或脚本工具，必须在**同一个 PR** 中同步补齐对应门禁（至少覆盖：核心逻辑单元测试 `*.test.ts`/`*.test.mjs`；涉及 UI 路由、游戏交互或布局则同步补充 `scripts/e2e-ui.mjs` / 对应 E2E 断言并更新 [浏览器 Agent QA 清单](docs/BROWSER-QA.md)；涉及文档/配置契约则同步接入 `scripts/verify-docs.mjs` 或 `scripts/verify-manifest.mjs`）。严禁「先合功能、测试与门禁以后再补」。
- **AI 文档同步铁律（`verify:docs` 强制闭环）**：
  1. `docs/` 下任何新增或重命名的中文文档 `<NAME>.md` 必须同步配对 `<NAME>.en.md`、在顶部互链，并同时登记至 `docs/README.md` 与 `docs/README.en.md`；
  2. `package.json` 新增或修改 `verify:*` / `check:*` 门禁脚本时，必须同步登记至 `docs/DEVELOPMENT.md` 与 `docs/DEVELOPMENT.en.md`（或 `docs/CI*.md`）；
  3. 修改工作流、运行时版本、课时数、ADR 或关闭公开路线图工单时，同步对应权威文档、Discussion `#74` 及 [Qedium/.github](https://github.com/Qedium/.github) 组织主页（由 `verify:docs` 与防篡改门禁 `check:anti-tamper` 联合守护，含全部子目录 `AGENTS.md` 与 `scripts/sync-perf-docs.mjs`）。
- **公开协作入口**：路线图见 [Qedium 组织主页](https://github.com/Qedium) 与 [Discussion #74](https://github.com/Qedium/lean-init-ide/discussions/74)，多语言翻译认领见 [Discussion #154](https://github.com/Qedium/lean-init-ide/discussions/154)，课程体检与教学法讨论见 [Discussion #155](https://github.com/Qedium/lean-init-ide/discussions/155)，题库征集见 [Discussion #75](https://github.com/Qedium/lean-init-ide/discussions/75)；本仓 [Issues](https://github.com/Qedium/lean-init-ide/issues) 仅接收可复现的 IDE 前端/课程缺陷与可由 PR 关闭的工程任务；WASM 运行时 / LSP Worker / 内存与构建链问题走 [Qedium/lean4-wasm Issues](https://github.com/Qedium/lean4-wasm/issues)；代码合入走 [Pull Requests](https://github.com/Qedium/lean-init-ide/pulls)。
- **面向人类的完整流程**（本地开发、门禁档位、分支与提交规范、Issue/PR 模板约定）写在 [CONTRIBUTING.md](CONTRIBUTING.md)；本文件只保留 Agent 必须遵守的硬约束。

## 5. 自动化 Agent 执行边界（工具中立）

本节不绑定任何特定 IDE / Agent 产品，只说明托管执行环境的通用边界：

- **凭据最小化**：若执行环境只有分支 push 权限（集成 Token 无法创建 PR），不要换账号或反复重试；先推分支，把 compare 链接与建议标题/描述交给有权限的人。
- **分支约定**：自动化产出统一使用 `agent/*` 前缀分支，不直接改 `main`，不代用户合入。
- **验收自证**：交付前粘贴实际跑过的本地门禁命令与结果；无法运行时说明具体阻塞原因。
- **Windows PowerShell 5.1 编码与转义避坑**：
  1. 严禁用 PowerShell 重定向（`>` / `Out-File` / `Set-Content`）写入含中文或 UTF-8 的文档/脚本（默认 CP936/BOM 极易乱码），一律使用文件编辑工具或 `node` 显式 `utf8` 写入；
  2. 输出含中文前先切换 UTF-8：`[Console]::OutputEncoding = [System.Text.Encoding]::UTF8`；
  3. 复杂引号、多行字符串或 JSON 解析（如 `gh api --jq`、JSON 传参）避免硬拼 Bash 风格引号，改用 `ConvertFrom-Json`、单引号 here-string（`@'...'@`）或独立 `.mjs` 脚本执行。
- **其他协作规则**（分支、提交、门禁、双语、文档）以上文第 4 节为准，不因执行环境不同而放宽。
