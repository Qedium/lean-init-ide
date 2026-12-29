# AGENTS.md · 执行手册

按任务懒加载子目录指南与 `docs/`；运行时构建链见 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)，决策见 [DECISIONS](docs/DECISIONS.md)，流程见 [CONTRIBUTING](CONTRIBUTING.md)。

## 1. 八条绝对红线

1. **工具链**：唯一用 `pnpm` + `Node >= 24`，禁 `npm`/`npx`/`yarn`；保持 `.gitattributes` 统一 `eol=lf`。
2. **跨源隔离**：保留 COOP (`same-origin`) + COEP (`require-corp`)、`SharedArrayBuffer`，禁增第二用户 origin。
3. **CSP 底线**：保留 `'wasm-unsafe-eval'`、`blob:`、`data:`、`https://*.modelscope.cn`、`static.cloudflareinsights.com`；浏览器禁直连 GitHub。
4. **R2 与缓存**：binding 固定 `LEAN_ASSETS`（三环境对齐）；扩展只改 `h=<sha256>`，禁改基础 `cacheKey`，`wasm32`/`wasm64` `.olean` 禁混挂。
5. **进度与基线**：禁根目录 `TODO.md`（维护在 GitHub Issue/Discussion，commit 用 `Check: #<id> <词>`）；禁手改 `config/perf-baseline.json` 与 `PERF-FACTS` 数字。
6. **隐私底线**：禁采用户 Lean 代码、cookie、设备指纹；遥测失败静默降级，改字段同步 `src/views/privacy.ts` 与 `src/i18n/`。
7. **门禁与范围**：改门禁需 `allow-gate-edit`；`edge-sw-runtime` 与 `ui-curriculum` 禁混改（豁免 `human:fast-track`）；爆炸半径超限仅作非阻塞提示。
8. **四车道与双语**：按四车道并发模型认领（`lane:agent-1..4` + `status:in-progress`），1 Issue = 1 分支 = 1 PR，从最新 `origin/main` 拉分支（自动化 `agent/*`），禁直推/代合 `main`；Trae 云端执行连续领单前必读 [TRAE-CLOUD-AGENT](docs/TRAE-CLOUD-AGENT.md)（默认按 GOV-01 §7 连续领单至队列清空，严禁新建 `TODO.md`，桌面端可选钩子在云端不生效，以文档自律与 CI 兜底为准）；前端文案、课程与 `docs/` 严格双语同步。

## 2. SSOT 索引

| 单一事实来源 | 联动消费者 |
| --- | --- |
| `config/lean4-runtime.json` | `src/sw/sw.ts`、`functions/cdn/`、`scripts/fetch-assets.mjs`、`src/runtime/lean-wasm32-runtime.ts`、`pnpm run verify:manifest` |
| `config/lean4-wasm64-runtime.json` | `src/runtime/lean-wasm64-*.ts`、`src/runtime/runtime-extensions.ts`、`docs/MATHLIB-SUBSET.md`、`src/i18n/`、`pnpm run verify:docs` |
| `config/perf-baseline.json` | 仅 [perf-baseline.yml](.github/workflows/perf-baseline.yml) 写入；`pnpm run sync:perf-docs` 同步 `docs/OPERATIONS.md` |
| `src/runtime/asset-sources.mjs` | `src/sw/sw.ts`、`src/runtime/asset-source.ts`、`src/runtime/asset-sources.d.mts`、`scripts/` |
| `src/sw/cdn-range.ts` | `functions/cdn/[[path]].ts`、`src/sw/cdn-range.test.ts` |
| `public/_headers` / `public/_routes.json` | `scripts/verify-build.mjs`、`scripts/local-gateway.mjs`、`scripts/smoke.mjs`（仅 `/cdn/*`、`/api/telemetry`） |
| `wrangler.toml` | `LEAN_ASSETS` 三环境一致 |

## 3. 五域按需 SOP

1. **前端 UI**（`src/views/`、`src/components/`）：纯渲染与事件绑定；改文案同步 `src/i18n/`，交互补单测与 `scripts/e2e-ui.mjs`。
2. **课程/挑战/游戏**（`src/i18n/`、`src/challenges/`、`src/games/`）：先读 [src/i18n/AGENTS.md](src/i18n/AGENTS.md)；入门课与挑战仅用 `Init`，双语 1:1 对齐。
3. **边缘/SW/运行时**（`src/sw/`、`src/runtime/`、`functions/`）：先读 [ARCHITECTURE](docs/ARCHITECTURE.md)；SW 分片固定 `cache: 'no-store'`；单测跑 `functions/` 与 `src/sw/`。
4. **脚本/门禁/E2E**（`scripts/`、`.github/workflows/`）：先读 [scripts/AGENTS.md](scripts/AGENTS.md) 与 [CI](docs/CI.md)；新增 `verify:*`/`check:*` 双语登记，禁硬编码生产域名。
5. **文档与社区**（`docs/`、`README.md`）：`docs/<NAME>.md` 与 `.en.md` 成对互链并登记至 `docs/README.md`；路线图见 [Discussion #74](https://github.com/Qedium/lean-init-ide/discussions/74)；组织级 Doc Tavern v5.0 指针见 [Qedium/.github/governance/doc-tavern](https://github.com/Qedium/.github/blob/main/governance/doc-tavern/README.md)，领域专家包见 [tavern-experts.md](https://github.com/Qedium/.github/blob/main/.github/tavern-experts.md)（`D1`–`D6`），本仓本地归档见 [docs/governance/doc-tavern/INDEX.md](docs/governance/doc-tavern/INDEX.md)（**严禁再向 GitHub Discussions 发布机器日志或酒馆帖**）。

## 4. 验证等价性铁律

- **本地轻量、CI 重型**：本地必跑 `pnpm run format:check && pnpm run lint && pnpm run typecheck && pnpm run verify:docs` 与目标单测（零 swap 限 `--maxWorkers=2 --no-coverage`）；重型 E2E 与覆盖率交 `CI · 应用`。
- **Feature-with-Gate**：新增功能或脚本须在**同 PR** 补齐单测、E2E 或 `verify:*` 契约。
- **函数级单测**：单测按导出函数/模块能力划分 `describe`（禁把全量用例堆入单个顶层 `describe`）；改既有行为且未扩公共 API 时就地更新或合并对应函数用例，禁在末尾追加回归；标题描述契约行为，禁补丁叙事（如 `修复…`、`B2:`、`不再…`、Issue/PR 编号），跨模块场景单测单独精简。
- **性能 A/B**：标题含 `perf(` / `perf:` / `,perf)` 须带 `perf-ab` 触发 [perf-ab.yml](.github/workflows/perf-ab.yml)。
- **PR 自证与自动分层**：顶部 `<details><summary>简体中文</summary>...</details>` + 英文 `## Summary` + 勾选 `- [x]`（禁留空/删光复选框；人工紧急 PR 可打 `human:fast-track` 豁免严格格式校验）；零 LLM 两段式 Diff Bot（[pr-diff-summary.yml](.github/workflows/pr-diff-summary.yml) + [pr-diff-comment.yml](.github/workflows/pr-diff-comment.yml)）自动输出 L1/L2/L3 雷达表并同步 `review:fast`/`review:standard`/`review:deep` 与 `impact:curriculum`/`impact:runtime`/`impact:tcb` 标签。交付贴实跑结果；PowerShell 写 UTF-8 禁 `>` 重定向。
- **Merge Queue 就绪**：[ci.yml](.github/workflows/ci.yml) 支持 `merge_group` 触发并自动执行全量检查（`--full`），且并发控制不取消在途 `merge_group` 运行。
