# Lean Init IDE

[English](README.md) | 简体中文

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Qedium/lean-init-ide/badge)](https://scorecard.dev/viewer/?uri=github.com/Qedium/lean-init-ide)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17023/badge)](https://www.bestpractices.dev/projects/17023)
[![DOI](https://img.shields.io/badge/DOI-10.5281%2Fzenodo.25445877-blue)](https://doi.org/10.5281/zenodo.25445877)

**直接在浏览器里编写并检查真实的 Lean 4.36.0 证明，无需安装本地工具链。**

- **在线主站**：[criticalthinking.de5.net](https://criticalthinking.de5.net) · 备用镜像：[lean-init-ide.pages.dev](https://lean-init-ide.pages.dev)
- **常用入口**：[Playground](https://criticalthinking.de5.net/zh/playground) · [27 节交互课程](https://criticalthinking.de5.net/zh) · [互动证明游戏](https://criticalthinking.de5.net/zh/game) · [11 道挑战](https://criticalthinking.de5.net/zh/challenges)

编译与检查通过 WebAssembly 在本地浏览器运行（[Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)），代码留在本地设备（详见[隐私说明](https://criticalthinking.de5.net/zh/privacy)）。

![Lean Init IDE 浏览器 Playground 与实时 Goal 面板](docs/assets/screenshot-playground.png)

![互动证明游戏大厅（自然数游戏 NNG4、集合论与形式逻辑）](docs/assets/screenshot-game.png)

## 包含内容

- **27 节双语课程**：入门（9）、数学与验证（13）、工程实战（5），下载编译器前即可阅读。
- **3 款互动证明游戏**：自然数游戏（NNG4，79 关）、集合论游戏（24 关）、逻辑游戏（18 关）。
- **11 道数学挑战**：提供起始模板、可分享 `#codez=` 链接与公开猜想陈述体验。

## 运行时与边界

| 维度 | `wasm32`（生产默认） | `wasm64`（实验性） |
| --- | --- | --- |
| 消费端清单 | [`config/lean4-runtime.json`](config/lean4-runtime.json) | [`config/lean4-wasm64-runtime.json`](config/lean4-wasm64-runtime.json) |
| 首次下载 | `Init`：**约 102 MiB**（zstd） | `Init`：**约 106 MiB**（zstd） |
| 按需扩展库 | `Std`（约 68 MiB）、`Batteries`（约 4.8 MiB）、`InitReal`、`Teaching Tactics`、`Aesop`、`Plausible`（无 Mathlib） | `Std / Lean`（约 335 MiB）+ **全量 Mathlib 4（10,035 模块）**按 `import` 闭包分片加载（1.5 GiB 总池，拦截伞形 `import Mathlib`） |
| 浏览器支持 | 需 COOP/COEP + `SharedArrayBuffer` 的现代浏览器 | 需支持 WebAssembly Memory64 且内存充裕的桌面 Chromium |

单文件浏览器沙盒：不支持多文件 Lake 工程、任意第三方 Lake 包、本地磁盘/网络 I/O 以及完整 VS Code Infoview RPC 组件。

<!-- perf-baseline:start -->
**实测启动与内存基线**（[`config/perf-baseline.json`](config/perf-baseline.json)，快照 `2026-12-01`，GitHub Actions [Run #46617654739](https://github.com/Qedium/lean-init-ide/actions/runs/46617654739) `ubuntu-latest` chrome）：命中本地缓存后的热启动 + 首次诊断，`wasm32` 约 4.9 秒（线性内存峰值约 443 MiB），`wasm64` 约 6.0 秒（线性内存峰值约 1.33 GiB、OPFS 缓存约 289 MiB）；实际耗时随设备性能与网络波动。Mathlib 常用模块与战术闭包开销详见 [Mathlib 4 按需支持表](docs/MATHLIB-SUBSET.md)。
<!-- perf-baseline:end -->

## 本地开发

需要 **Node 24+** 与 **pnpm 12**（[.node-version](.node-version)、[package.json](package.json)）。

```bash
pnpm install           # 安装依赖
pnpm run dev           # 启动开发服务器（首次自动下载约 102 MiB 运行时）
pnpm run build:web     # 仅构建前端，不下载运行时资产
pnpm run format:check  # Prettier 格式校验
pnpm run verify:docs   # 文档不变量与断链检查
pnpm test              # Vitest 单元测试
```

自托管需要配置 `Cross-Origin-Opener-Policy: same-origin`、`Cross-Origin-Embedder-Policy: require-corp`、CSP `'wasm-unsafe-eval'`（[`public/_headers`](public/_headers)）以及 R2 绑定 `LEAN_ASSETS`（[`wrangler.toml`](wrangler.toml)）。详见[架构说明](docs/ARCHITECTURE.md)、[开发指南](docs/DEVELOPMENT.md)与[运维部署](docs/OPERATIONS.md)。

## 文档、社区与许可

- **文档索引**：[docs/README.md](docs/README.md)（[English](docs/README.en.md)）· [Mathlib 4 支持表](docs/MATHLIB-SUBSET.md) · [ADR 决策](docs/DECISIONS.md) · [CI 流程](docs/CI.md)
- **Discussions**（仅限人类社区交流）：[路线图 #74](https://github.com/Qedium/lean-init-ide/discussions/74) · [多语言翻译 #154](https://github.com/Qedium/lean-init-ide/discussions/154) · [课程体检 #155](https://github.com/Qedium/lean-init-ide/discussions/155) · [题库共创 #75](https://github.com/Qedium/lean-init-ide/discussions/75) · [Q&A](https://github.com/Qedium/lean-init-ide/discussions/categories/q-a) · [Ideas](https://github.com/Qedium/lean-init-ide/discussions/categories/ideas)
- **工程协作**：[Issues](https://github.com/Qedium/lean-init-ide/issues) · [CONTRIBUTING.md](CONTRIBUTING.md) · 运行时与编译链问题请提至 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm/issues) · 评审归档：[Doc Tavern 本地归档](docs/governance/doc-tavern/INDEX.md)
- **联系**：<sumingkai1@outlook.com>
- **许可**：[Apache-2.0](LICENSE) 或 [MulanPSL-2.0](LICENSE-MULAN) 双许可（`(Apache-2.0 OR MulanPSL-2.0)`）。
