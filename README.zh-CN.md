<h3><a href="README.md">English</a> | 简体中文</h3>

# Lean Init IDE

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Qedium/lean-init-ide/badge)](https://scorecard.dev/viewer/?uri=github.com/Qedium/lean-init-ide)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17023/badge)](https://www.bestpractices.dev/projects/17023)
[![阮一峰周刊 #420](https://img.shields.io/badge/%E9%98%AE%E4%B8%80%E5%B3%B0%E5%91%A8%E5%88%8A-%E7%AC%AC420%E6%9C%9F%E6%94%B6%E5%BD%95-orange)](https://github.com/ruanyf/weekly/blob/master/docs/issue-420.md)

**打开浏览器就能写并验证真正的 Lean 4.36.0 数学证明——无需在电脑上安装任何工具链。**

你的每一行证明都由运行在本机浏览器中的真 Lean 4.36.0 编译器检查（运行时由 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm) 构建），不是正则模拟，也不靠远程服务器代跑。写错一步当场红线报错，全部证完后编译器回一句 `no goals`。浏览课程正文和首页演示完全免下载；只有首次点击「运行」时，浏览器才会下载约 102 MiB 压缩运行时并缓存到本地。你的代码不会离开这台设备（站内可选的匿名运行指标不含 cookie、用户代码或设备指纹，支持 Do Not Track 退出，详见[隐私说明](https://criticalthinking.de5.net/zh/privacy)）。

**30 秒上手**（推荐桌面端 Chrome 或 Edge 浏览器）：

- **零基础第一次接触 Lean？** 直接进 [交互式证明游戏](https://criticalthinking.de5.net/zh/game) 或 [首页与 27 节引导课程](https://criticalthinking.de5.net)（备用地址：<https://lean-init-ide.pages.dev>）。
- **已经会写 Lean？** 直接打开 [在线编辑器](https://criticalthinking.de5.net/zh/playground) 或 [趣味数学挑战](https://criticalthinking.de5.net/zh/challenges)。

![Lean Init IDE 浏览器编辑器与实时 Goal 面板](docs/assets/screenshot-playground.png)

![交互式证明游戏大厅（自然数游戏 NNG4、集合论与逻辑）](docs/assets/screenshot-game.png)

## 你能在这里做什么

- **免下载先看懂，点击再启动**：首页自带 5 秒零下载交互演示，27 节双语课程与右侧 **Goal 步骤演练面板**（逐步展示待证明目标 `⊢` 如何化简）均可免下载阅读，点击「运行」才按需拉起真编译器。
- **27 节双语课程**：覆盖零基础入门、严格数学证明与工程验证三条渐进路径，代码运行时的实时 `⊢` 状态与报错直接同步回演练面板。
- **交互式证明游戏（`/zh/game`）**：开箱即玩的 **自然数游戏（NNG4，79 关）**、**集合论游戏（24 关）** 与 **逻辑游戏（18 关）**，内置中文 Goal 翻译、策略/定理速查卡与步骤时间轴回退。
- **11 道趣味数学挑战（`/zh/challenges`）**：包含自由竞技场、真假审判庭、契约漏洞猎人与经典未解猜想赏析区（用于直观体验著名猜想的形式化陈述），支持一键替换 `sorry` 与独立分享链接。
- **分析课公理化实数模块**：微积分分析课内置仅依赖 `Init` 的 [`lean/AxiomaticReal.lean`](lean/AxiomaticReal.lean)（完备有序域 `ℝ`、`sSup`、绝对值与 ε-δ 模板），让 `wasm32` 无需拉取 Mathlib 即可开讲分析课。*注意*：该教学模块通过自定义 `axiom` 声明实数公理（`#print axioms` 可见，且与 Mathlib 构造型 `Real` 不互通；详见[模块说明](docs/AXIOMATIC-REAL.md)及规划中的零公理构造 [#192](https://github.com/Qedium/lean-init-ide/issues/192)）。

| 学习路径 | 适合谁 | 节数 |
| --- | --- | --- |
| 入门路径 | 零基础，用直觉建立交互式证明与 `⊢` 手感 | 9 |
| 数学与验证 | 有数学直觉，将其翻译为严格的形式化证明 | 13 |
| 工程实战 | 后端、系统与安全工程师，验证数据结构与状态不变量 | 5 |

<details>
<summary>展开查看全部 27 节课程目录</summary>

### 入门路径（9 节）

| 课时 | 主题 | 关键动作 |
| --- | --- | --- |
| `what-is-lean` | 会做数学题的编译器 | `#eval`、`#check`、`rfl` |
| `first-proof` | 你的第一个经编译器验证的证明 | 读 `⊢` 上下文与目标、`rfl`、`exact` |
| `implication` | 写一个 if…then… 风格的证明函数 | `intro`、`apply`、`exact` |
| `connectives` | 打包与拆包：∧ 与 ∨ | `⟨hp, hq⟩`、`h.1` / `h.2`、`cases` |
| `induction` | 多米诺骨牌：归纳就是递归 | `induction ... with`、`simp only` |
| `rewrite` | Ctrl+H 精准替换 | `rw [Nat.add_comm]`、`rw [h]` |
| `simp` | 一键扫尾 | `simp`、`simp only [Nat.succ_add]` |
| `quantifiers` | 全称 ∀ 与存在 ∃ | 把 `∀` 当函数、`⟨n, 证明⟩`、拆存在量词 |
| `list-structure` | 自己造数据结构 | List 的 `nil` / `cons`、`structure`、`#eval` |

### 数学与验证（13 节）

| 课时 | 主题 | 关键动作 |
| --- | --- | --- |
| `math-proof-style` | 中文草稿纸翻译成 Lean | `rcases`、`refine`、`by_cases`、`induction` |
| `math-divisibility` | 整除是「能写成乘法」 | `∣` 的存在性定义、传递性、`dvd_add` |
| `math-parity` | 奇偶的第一道完整证明 | `Even` / `Odd`、拆存在量词、`grind` |
| `math-gcd` | 描述最大公约数，而不只是算出来 | `IsGcd`、`Nat.gcd` 的规格证明、唯一性 |
| `math-primes` | 反证法怎么写 | `Prime` 定义、反证、任意因子 |
| `math-sets` | 集合是返回 Prop 的判断函数 | 谓词式集合、`Subset`、并集 |
| `math-functions` | 单射、满射、双射 | 函数性质、复合保持单射 / 满射 |
| `math-relations` | 等价关系：分类的三大铁律 | `IsEquivalence`、长度相同的等价关系 |
| `math-strong-induction` | 强归纳与斐波那契 | `Nat.strongRecOn`、指数上界 |
| `code-sorting` | 证明插入排序保持有序 | `Sorted`、`sorted_insert`、`mem_sort` |
| `code-sum` | 两段数组拼起来求和为什么相等 | `sum`、`sum_append`、结构归纳 |
| `math-axioms` | 作弊检测器：`sorry` 与 `#print axioms` | `#print axioms`、`sorryAx` |
| `math-mathlib` | 从浏览器沙盒走进 Mathlib | 内置库边界、本地完整工具链 |

### 工程实战（5 节，基于 Std + Batteries）

| 课时 | 主题 | 关键动作 |
| --- | --- | --- |
| `eng-hashmap` | 告别 KeyNotFound 与运行期 Panic | `Std.HashMap`、`k ∈ m`、`m[k]'h` |
| `eng-bitvec` | 位运算与整数溢出防线 | `BitVec`、`UInt32` / `UInt64`、`decide`、`Nat.mod_eq_of_lt` |
| `eng-rbmap` | 不只是玩具链表：有序树 | `Std.TreeMap`、`insert` / `get?`、插入后查找性质 |
| `eng-array-bounds` | 消除数组越界 | `Array.getElem?_eq_getElem`、把 `i < arr.size` 写进签名 |
| `eng-state-machine` | 状态机与账本守恒 | `structure` + `HashMap`、`transfer`、总余额守恒、余额非负 |

</details>

## 怎么选：浏览器版 vs. 本地 elan 与 Lean4Web

| 方案 | 最适合什么场景 | 诚实取舍 |
| --- | --- | --- |
| **Lean Init IDE（本项目）** | 零安装入门、双语课程/游戏、代码不上传服务器、无后端算力账单的课堂演示 | 单文件浏览器沙盒；首次点击运行需下载约 102 MiB（`wasm32`）；实验性 `wasm64` Mathlib 依赖支持 Memory64 且内存充裕的桌面浏览器 |
| **Lean4Web** | 借助远程服务端算力快速体验完整 Mathlib，不吃本地内存 | 依赖远程服务器稳定性、网络延迟与并发配额，代码需发往远端服务器 |
| **本地 `elan` + VS Code** | 正式科研、多文件 `lakefile.toml` 工程、第三方 Lake 依赖、重型 Mathlib 推导与完整 Infoview RPC/Widgets | 需要本地配置工具链并占用数 GB 磁盘缓存 |

**浏览器沙盒明确不支持**：多文件 Lake 工程、拉取任意第三方 Lake 包、本地磁盘/网络 I/O、原生 FFI 以及完整 VS Code Infoview RPC 交互组件。

## 运行时能力、开销与硬边界

| 维度 | `wasm32`（生产默认） | `wasm64`（实验性） |
| --- | --- | --- |
| 消费端清单 | [`config/lean4-runtime.json`](config/lean4-runtime.json) | [`config/lean4-wasm64-runtime.json`](config/lean4-wasm64-runtime.json) |
| 首次基座下载 | `Init`：**约 102 MiB**（107 MB，zstd 压缩） | `Init`：**约 106 MiB**（zstd 压缩） |
| 按需扩展包 | `Std`（约 68 MiB）、`Batteries`（约 4.8 MiB），无 Mathlib | `Std / Lean` 核心（约 335 MiB）+ **全量 Mathlib 4（10,035 模块）**按 `import` 闭包分片加载（总池约 1.5 GiB，按需拉取，拦截伞形 `import Mathlib`） |
| 内存与设备护栏 | 低内存设备（`deviceMemory ≤ 4`）与省流模式需手动点击「启动 Lean」 | 桌面 8 GiB / 移动 2.5 GiB 分档预算、空闲软回收 |
| 浏览器兼容现实 | 需支持 COOP/COEP 与 `SharedArrayBuffer` 的现代浏览器（桌面 Chromium 体验最佳） | 额外依赖 WebAssembly Memory64 与充裕内存（桌面 Chromium 最佳；不支持 Memory64 或低内存移动设备请停留在 `wasm32`） |

**实测启动与内存基线**（[`config/perf-baseline.json`](config/perf-baseline.json)，GitHub Actions `ubuntu-latest` Chrome CI 实测）：命中本地缓存后的热启动 + 首次诊断，`wasm32` 约 4.9 秒（线性内存峰值约 443 MiB），`wasm64` 约 6.0 秒（线性内存峰值约 1.33 GiB、OPFS 缓存约 289 MiB）；实际耗时随设备性能与网络波动。Mathlib 常用模块与战术闭包开销详见 [Mathlib 4 按需支持表](docs/MATHLIB-SUBSET.md)。

## 当前已证明边界与规划路线

- **生产默认（GA）**：Lean 4.36.0 `wasm32` 浏览器本地 LSP、`Init` + 按需 `Std`/`Batteries`、27 节双语课、3 款证明游戏（79 + 24 + 18 关）、11 道挑战与 `AxiomaticReal`。
- **实验性能力**：Lean 4.36.0 `wasm64` 与全量 Mathlib 4（10,035 模块）按 `import` 闭包分片加载，受内存预算与闭包守卫约束。
- **规划中（未上线）**：纯 `Init` 零公理实数构造（[#192](https://github.com/Qedium/lean-init-ide/issues/192)）、`wasm32` 低内存教学特化战术轻包（[#191](https://github.com/Qedium/lean-init-ide/issues/191)）、多语种按需 SSG（`ja`/`de`/`fr`/`ko`，[#127](https://github.com/Qedium/lean-init-ide/issues/127)），以及总路线图唯一入口 [路线图与公开 TODO（#74）](https://github.com/Qedium/lean-init-ide/discussions/74)。

浏览器 Worker、Service Worker 分片校验、R2 `/cdn/` 网关与 `Qedium/lean4-wasm` 构建链的完整架构图与细节维护在 [架构与运行时分发](docs/ARCHITECTURE.md)，本门面页不再重复抄写。

## 本地开发与自托管

前置环境：**Node 24+** 与 **pnpm 12**（基线见 [.node-version](.node-version) 与 [package.json](package.json)）。

```bash
pnpm install           # 安装依赖
pnpm run dev           # 启动开发服务器（首次自动下载并校验约 102 MiB 运行时资产）
pnpm run build:web     # 仅构建前端，跳过运行时资产下载
pnpm run format:check  # Prettier 格式校验
pnpm run verify:docs   # 文档不变量与断链门禁
pnpm test              # 运行 Vitest 单元测试与覆盖率阈值检查
pnpm run smoke         # 面向已部署环境的发版后冒烟检查
```

**自托管提醒**：浏览器本地运行依赖跨源隔离响应头（`Cross-Origin-Opener-Policy: same-origin`、`Cross-Origin-Embedder-Policy: require-corp`）与 CSP `'wasm-unsafe-eval'`（见 [`public/_headers`](public/_headers)），资产分发依赖 [`wrangler.toml`](wrangler.toml) 中的 Cloudflare R2 Binding `LEAN_ASSETS`。完整门禁与部署排查见 [本地开发与质量门禁](docs/DEVELOPMENT.md#质量门禁) 和 [部署、指标与排查](docs/OPERATIONS.md)。

## 社区与贡献

反馈与协作请优先走公开渠道，方便后来者检索：

- **Discussions 与社区共创（[Discussions](https://github.com/Qedium/lean-init-ide/discussions)）**：查看 [路线图与公开 TODO（#74）](https://github.com/Qedium/lean-init-ide/discussions/74)，参与 [多语言翻译征集（#154）](https://github.com/Qedium/lean-init-ide/discussions/154)、[课程体检与教学法反馈（#155）](https://github.com/Qedium/lean-init-ide/discussions/155)、[Proof Arcade 题库共创（#75）](https://github.com/Qedium/lean-init-ide/discussions/75)，或在 [Q&A](https://github.com/Qedium/lean-init-ide/discussions/categories/q-a) 提问、[Ideas](https://github.com/Qedium/lean-init-ide/discussions/categories/ideas) 提建议。
- **Issues 与 Pull Request**：可复现 Bug 与明确任务请前往 [Issues](https://github.com/Qedium/lean-init-ide/issues)（新手可看 [`good first issue`](https://github.com/Qedium/lean-init-ide/labels/good%20first%20issue)；WASM 运行时与构建链问题请前往 [Qedium/lean4-wasm Issues](https://github.com/Qedium/lean4-wasm/issues)）。提交 [Pull Request](https://github.com/Qedium/lean-init-ide/pulls) 前请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [AGENTS.md](AGENTS.md)。
- **私密联系**：安全漏洞、授权或合作事宜请发邮件至 <sumingkai1@outlook.com>。

## 文档与许可证

完整中英双语技术文档地图统一收口于 **[docs/README.md](docs/README.md)**（[English](docs/README.en.md)），包含架构设计、Mathlib 4 支持矩阵、架构决策记录（ADR）、CI/CD 地图、运维排查与浏览器 QA 清单。

本项目采用双许可证，可任选其一：[Apache License 2.0](LICENSE) 或 [木兰宽松许可证，第 2 版](LICENSE-MULAN)（SPDX：`(Apache-2.0 OR MulanPSL-2.0)`）。

---

*本文档的对抗性审查过程与边界界定公开档案见：[Doc Tavern #246](https://github.com/Qedium/lean-init-ide/discussions/246)。*
