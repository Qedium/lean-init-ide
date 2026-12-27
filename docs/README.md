**何时读我**：首次了解项目技术文档地图、查找主题对应文档或核对当前运行时版本基线时阅读。
**单一事实来源**：运行时消费清单见 [lean4-runtime.json](../config/lean4-runtime.json)，课程总数见 [lesson-catalog.ts](../src/i18n/lesson-catalog.ts)。
**维护边界**：只做总索引与版本概览，不复制细节章节；编译器构建与堆栈改造 SOP 见独立仓库 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)。

简体中文 | [English](README.en.md)

# 文档索引

Lean Init IDE 的文档按「先读什么」组织，避免在 README、运维笔记和架构记录之间来回找。

| 文档 | 读它来解决什么 | English |
| --- | --- | --- |
| [ARCHITECTURE](ARCHITECTURE.md) | 三层边界、运行时资产如何到达浏览器、LSP/Worker 数据流 | [EN](ARCHITECTURE.en.md) |
| [DEVELOPMENT](DEVELOPMENT.md) | 本地开发、命令、测试与构建门禁 | [EN](DEVELOPMENT.en.md) |
| [OPERATIONS](OPERATIONS.md) | 部署、R2 消费网关、魔搭回退、限流、故障排查 | [EN](OPERATIONS.en.md) |
| [CI](CI.md) | GitHub Actions 工作流地图、触发条件、secrets | [EN](CI.en.md) |
| [DECISIONS](DECISIONS.md) | 架构决策记录（ADR-01~08：为什么这样设计、禁止回退哪些方案） | [EN](DECISIONS.en.md) |
| [MATHLIB-SUBSET](MATHLIB-SUBSET.md) | wasm64 全量 Mathlib 4（10,035 模块）按需加载支持范围、闭包开销与内存护栏 | [EN](MATHLIB-SUBSET.en.md) |
| [BROWSER-QA](BROWSER-QA.md) | 面向浏览器 Agent 的端到端 QA 验收清单（游戏大厅 / NNG4 / 双语 / 零报错） | [EN](BROWSER-QA.en.md) |
| [TRAE-CLOUD-AGENT](TRAE-CLOUD-AGENT.md) | Trae 云端 Agent 连续领单队列（GOV-01 §7）、自动跳过与本地轻门禁执行指南 | [EN](TRAE-CLOUD-AGENT.en.md) |

其他入口：

- 项目介绍与 **27** 节双语课程：[English README](../README.md) / [简体中文 README](../README.zh-CN.md)
- 参与流程（本地开发、门禁档位、分支与提交规范）：[CONTRIBUTING](../CONTRIBUTING.md)（[English](../CONTRIBUTING.en.md)）
- AI 协作总地图与技术约束：[AGENTS](../AGENTS.md)
- 文档酒馆 v5.0 组织级治理指针（[Qedium/.github/governance/doc-tavern/README.md](https://github.com/Qedium/.github/blob/main/governance/doc-tavern/README.md)，领域专家包 [tavern-experts.md](https://github.com/Qedium/.github/blob/main/.github/tavern-experts.md) `D1`–`D6`）：[本仓薄指针](governance/doc-tavern/README.md)（公开只读留痕见 [Doc Tavern（文档酒馆）](https://github.com/Qedium/lean-init-ide/discussions/categories/doc-tavern-文档酒馆)）
- 运行时工具链仓库（wasm32 / wasm64 编译与资产发布）：[Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)

## 当前运行时

- 生产默认：Lean **4.36.0** Init（`-O3`，wasm32），**Std / Batteries / InitReal / Teaching Tactics / Aesop / Plausible 已在生产按需加载**（工程课通过 `requires` 自动挂载，编辑器支持按需加载与手动释放）
- 实验性分支运行时：wasm64（Memory64 + GMP，消费端配置在 `config/lean4-wasm64-runtime.json`，支持 `Std` 与全量 **Mathlib 4（10,035 模块）** 按需分片加载），编译器构建与升级流程维护在 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)
- 资产清单：[config/lean4-runtime.json](../config/lean4-runtime.json)（约 102 MiB（107 MB）zstd 分片，含 `extensions` 扩展分包）与 [config/lean4-wasm64-runtime.json](../config/lean4-wasm64-runtime.json)
