<h3><a href="README.md">English</a> | 简体中文</h3>

# Lean Init IDE

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Qedium/lean-init-ide/badge)](https://scorecard.dev/viewer/?uri=github.com/Qedium/lean-init-ide)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17023/badge)](https://www.bestpractices.dev/projects/17023)
[![阮一峰周刊 #420](https://img.shields.io/badge/%E9%98%AE%E4%B8%80%E5%B3%B0%E5%91%A8%E5%88%8A-%E7%AC%AC420%E6%9C%9F%E6%94%B6%E5%BD%95-orange)](https://github.com/ruanyf/weekly/blob/master/docs/issue-420.md)

**在浏览器里跑真正的 Lean 4.36.0 定理证明器，让每个人零安装触达严格数学证明。**

没有正则模拟，也没有后端代跑——完整的 Lean 4.36.0 编译器与语言服务器经 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm) 编译为 WebAssembly 运行在本地 Web Worker 中。写错一步，红线当场拦住；写对了，编译器只冷静回一句 `no goals`，而你的代码从未离开这台电脑。

**在线体验**：<https://criticalthinking.de5.net>（备用：<https://lean-init-ide.pages.dev>）· [编辑器](https://criticalthinking.de5.net/zh/playground) · [证明游戏](https://criticalthinking.de5.net/zh/game) · [趣味挑战](https://criticalthinking.de5.net/zh/challenges)

![Lean Init IDE 浏览器编辑器与实时 Goal 面板](docs/assets/screenshot-playground.png)

![交互式证明游戏大厅（自然数游戏 NNG4、集合论与逻辑）](docs/assets/screenshot-game.png)

## 核心体验

- **免下载 5 秒演示**：首页「先看 5 秒」零下载交互演示直接展示 `⊢` 目标逐步收敛；27 节双语课程正文与右侧 **Goal 步骤演练面板**均可免下载阅读，点击「运行」才按需拉起真编译器。
- **27 节双语课程**：覆盖零基础入门、严格数学证明与工程验证三条渐进路径，代码运行时的实时 `⊢` 状态与诊断直接同步回演练面板。
- **交互式证明游戏（`/zh/game`）**：开箱即玩的 **自然数游戏（NNG4，79 关）**、**集合论游戏（24 关）** 与 **逻辑游戏（18 关）**，内置自然语言 Goal 翻译、防呆策略/定理速查卡与步骤时间轴回退。
- **趣味数学挑战（`/zh/challenges`）**：按「⚡ 自由竞技场 / ⚖️ 真假审判庭 / 🔧 契约漏洞猎人 / 👑 人类未解猜想厅」分区，支持「出招卡」一键替换 `sorry` 与独立分享链接。
- **零下载公理化实数**：分析课内置仅依赖 `Init` 的 [`lean/AxiomaticReal.lean`](lean/AxiomaticReal.lean)（完备有序域 `ℝ`、`sSup`、绝对值与 ε-δ 模板），wasm32 无需拉取 Mathlib 实数分片即可开讲分析课，详见[模块说明](docs/AXIOMATIC-REAL.md)。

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
| `first-proof` | 你的第一个零漏洞证明 | 读 `⊢` 上下文与目标、`rfl`、`exact` |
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
| `code-sorting` | 证明插入排序永远不会排错 | `Sorted`、`sorted_insert`、`mem_sort` |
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

## 运行时能力与边界

| 维度 | `wasm32`（默认） | `wasm64`（实验性） |
| --- | --- | --- |
| 内置核心 | `Init`（首次下载约 102 MiB / 107 MB，zstd 压缩） | `Init`（独立 64 位运行时清单） |
| 按需扩展包 | `Std`（约 68 MiB）、`Batteries`（约 4.8 MiB），无 Mathlib | `Std / Lean` 核心 + **全量 Mathlib 4（10,035 模块）**按 `import` 闭包分片加载 |
| 内存护栏 | 低内存设备（`deviceMemory ≤ 4`）与省流模式需手动点「启动 Lean」 | 桌面 8 GiB / 移动 2.5 GiB 分档预算、空闲软回收，并拦截伞形导入 `import Mathlib` |
| 适用场景 | 日常课程、证明游戏、挑战题、工程实战与 `AxiomaticReal` | 需要 `ring` / `linarith` / `norm_num` 或高等数学 Mathlib 模块的证明 |
| 浏览器要求 | 需 COOP/COEP 跨源隔离与 `SharedArrayBuffer`，Chromium 桌面/移动端最佳 | 同左，并需浏览器支持 WebAssembly Memory64（Chromium 桌面端最佳） |

首次下载后运行时会写入浏览器持久缓存，二次进入通常 4–7 秒可用；Mathlib 常用模块与战术闭包开销见 [Mathlib 4 按需支持表](docs/MATHLIB-SUBSET.md)。站内运行指标不含 cookie、用户代码或设备指纹，支持 Do Not Track 退出（详见[隐私说明](https://criticalthinking.de5.net/zh/privacy)）。

## 底层架构

```mermaid
flowchart LR
  UI["浏览器 UI · Monaco 编辑器<br/>课程 / 证明游戏 / 挑战 / Goal 面板"]
  Worker["Web Worker · Lean 4.36.0 LSP<br/>wasm32 / wasm64 · SharedArrayBuffer"]
  Cache["浏览器持久缓存<br/>CacheStorage + OPFS"]
  SW["Service Worker<br/>4 MiB Range 分片 + SHA-256 校验"]
  CDN["同源 /cdn/ 网关<br/>Cloudflare Pages Functions"]
  R2["Cloudflare R2<br/>zstd 压缩运行时与扩展包"]

  UI <-->|"LSP / plainGoal"| Worker
  Worker <-->|"校验读取 / 懒加载"| Cache
  Worker -->|"冷启动 / 按需扩展"| SW
  SW <-->|"同源分片请求"| CDN
  CDN <-->|"内网 Binding"| R2
```

- **语言层**：Monaco 编辑器与自研 Lean Wasm 运行时解耦；Lean 4.36.0 在 Web Worker 中以真实线程模型（COOP/COEP + `SharedArrayBuffer`）运行，LSP 通过共享环形缓冲通信。
- **资产层**：Service Worker 经站点同源 `/cdn/` 网关从 Cloudflare R2 按 4 MiB 分片并行拉取资产并逐块 SHA-256 校验，主线程统一执行指数退避重试与同源静态副本兜底；解压后的资产写入 CacheStorage / OPFS 持久缓存。
- **构建与实现**：前端为纯静态站点，Pages Functions 仅承担 `/cdn/` 资产网关与指标接收端；详细设计见 [架构与运行时分发](docs/ARCHITECTURE.md)，编译器与资产构建工具链位于 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)。

## 本地开发

前置环境：**Node 24+** 与 **pnpm 12**（基线见 [.node-version](.node-version) 与 [package.json](package.json)）。

```bash
pnpm install         # 安装依赖
pnpm run dev         # 启动开发服务器（首次自动下载并校验运行时资产）
pnpm run build:web   # 仅构建前端，跳过运行时资产下载
pnpm test            # 运行 Vitest 单元测试与覆盖率阈值检查
pnpm run smoke       # 发版后线上冒烟检查
```

提交前请跑通完整质量门禁，命令与覆盖率要求见 [本地开发与质量门禁](docs/DEVELOPMENT.md#质量门禁)。

## 社区与贡献

反馈与协作请优先走公开渠道，方便后来者检索：

- **Discussions 与社区共创（[Discussions](https://github.com/Qedium/lean-init-ide/discussions)）**：查看 [路线图与公开 TODO（#74）](https://github.com/Qedium/lean-init-ide/discussions/74)，参与 [多语言翻译征集（#154）](https://github.com/Qedium/lean-init-ide/discussions/154)、[课程体检与教学法反馈（#155）](https://github.com/Qedium/lean-init-ide/discussions/155)、[Proof Arcade 题库共创（#75）](https://github.com/Qedium/lean-init-ide/discussions/75)，或在 [Q&A](https://github.com/Qedium/lean-init-ide/discussions/categories/q-a) 提问、[Ideas](https://github.com/Qedium/lean-init-ide/discussions/categories/ideas) 提建议。
- **Issues 与 Pull Request**：可复现 Bug 与明确任务请前往 [Issues](https://github.com/Qedium/lean-init-ide/issues)（新手可看 [`good first issue`](https://github.com/Qedium/lean-init-ide/labels/good%20first%20issue)；WASM 运行时与构建链问题请前往 [Qedium/lean4-wasm Issues](https://github.com/Qedium/lean4-wasm/issues)）。提交 [Pull Request](https://github.com/Qedium/lean-init-ide/pulls) 前请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [AGENTS.md](AGENTS.md)。
- **私密联系**：安全漏洞、授权或合作事宜请发邮件至 <sumingkai1@outlook.com>。

## 文档与许可证

技术文档均提供中英双语版本：

- [文档索引](docs/README.md)（[English](docs/README.en.md)）· [架构与运行时分发](docs/ARCHITECTURE.md)（[English](docs/ARCHITECTURE.en.md)）
- [架构决策记录（ADR）](docs/DECISIONS.md)（[English](docs/DECISIONS.en.md)）· [本地开发与质量门禁](docs/DEVELOPMENT.md)（[English](docs/DEVELOPMENT.en.md)）
- [CI / CD 工作流地图](docs/CI.md)（[English](docs/CI.en.md)）· [部署、指标与排查](docs/OPERATIONS.md)（[English](docs/OPERATIONS.en.md)）

本项目采用双许可证，可任选其一：[Apache License 2.0](LICENSE) 或 [木兰宽松许可证，第 2 版](LICENSE-MULAN)（SPDX：`(Apache-2.0 OR MulanPSL-2.0)`）。
