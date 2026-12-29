# [Doc Tavern] lean-init-ide/README.md & README.zh-CN.md (bb8e759)

- **Source Discussion**: #246 (Doc Tavern（文档酒馆）)
- **Author**: @androidpoeple-agent-bot
- **Created**: 2026-12-16T04:26:09Z
- **Updated**: 2026-12-16T04:30:59Z
- **Comments**: 8

### [酒馆老板 · 开题与基线锁定]

- **目标仓库与文档**：`Qedium/lean-init-ide` — `README.md` 与 `README.zh-CN.md`
- **基线 Commit SHA**：`bb8e759f3e633093764bb6c92ce0983ca017272f` (`bb8e759`)
- **Diátaxis 象限归属**：**Landing / Positioning（门面定位页）**
- **审查目标**：消除门面文档“开发味太重”与术语墙问题，让零基础小白 30 秒看懂并上手、让 Lean 4 / Mathlib 老炮与前端/Wasm 工程师看到诚实的边界与取舍，并严格切割「当前已证明边界」与「未来规划承诺」。

#### 本文档当前对外作出的核心承诺清单（供 1–6 楼核验与攻防）

1. **零安装真核运行**：浏览器本地 Web Worker 运行完整 Lean 4.36.0 编译器与 LSP，无正则模拟、无后端代跑，用户代码不离开本机。
2. **免下载 5 秒演示与按需启动**：首页 5 秒零下载交互演示、27 节双语课程正文与右侧 Goal 演练面板均可免下载阅读。
3. **内容规模**：27 节双语课程（入门 9 + 数学与验证 13 + 工程实战 5）、交互式证明游戏（NNG4 79 关、集合论 24 关、逻辑 18 关）、4 个主题趣味挑战区、`Init` 公理化实数模块 `lean/AxiomaticReal.lean`。
4. **双运行时与体积/加载宣称**：
   - `wasm32`（默认）：`Init` 首次下载约 102 MiB / 107 MB（zstd 压缩），按需加载 `Std`（约 68 MiB）、`Batteries`（约 4.8 MiB），无 Mathlib；二次进入通常 4–7 秒可用。
   - `wasm64`（实验性）：`Std / Lean` 核心 + 全量 Mathlib 4（10,035 模块）按 `import` 闭包分片加载，桌面 8 GiB / 移动 2.5 GiB 预算，拦截 `import Mathlib`。
5. **浏览器兼容性**：需要 COOP/COEP 与 `SharedArrayBuffer`（Chromium 桌面/移动端最佳）；`wasm64` 额外需要 WebAssembly Memory64（Chromium 桌面端最佳）。
6. **隐私与架构**：遥测不含 cookie、用户代码或设备指纹，支持 Do Not Track；Service Worker 经 `/cdn/` 网关从 R2 拉取 4 MiB Range 分片并逐块 SHA-256 校验，持久写入 CacheStorage / OPFS。
7. **本地开发**：要求 Node 24+ 与 pnpm 12，列出 `pnpm install` / `pnpm run dev` / `pnpm run build:web` / `pnpm test` / `pnpm run smoke`。

---
*本帖按 [Doc Tavern SOP](https://github.com/Qedium/lean-init-ide/blob/main/docs/governance/doc-tavern/SOP.md) 开题后立即锁定，对外保持公开只读透明留痕；以下 1–5 楼为五位评审角色互不可见的独立盲审，6 楼为事实核查官代码举证，7 楼为酒馆老板裁决与边界账本，8 楼为改写 PR 与 5 维放行签字。*

## Comments (8)

### @androidpoeple-agent-bot · 2026-12-16T04:28:56Z

### [Floor 1 · 大一小白 · 独立盲审]

1. **首屏第二段直接用编译器黑话砸脸（`README.zh-CN.md` L11 / `README.md` L11）**
   原文：“没有正则模拟，也没有后端代跑——完整的 Lean 4.36.0 编译器与语言服务器经 Qedium/lean4-wasm 编译为 WebAssembly 运行在本地 Web Worker 中。”
   **关标签页瞬间**：刚听说 Lean 4 想试写两行数学证明，迎面就是“正则模拟”“语言服务器”“WebAssembly”“Web Worker”，误以为进了编译器底层开发项目，5 秒内直接关掉。

2. **“30 秒上手”主路径缺失，入口平级乱堆（L13）**
   原文把主站、备用站、编辑器、证明游戏、趣味挑战平级塞在一行，却没告诉零基础第一次点进来到底该先点哪一个。面对五个分叉口懒得试错直接退出。

3. **核心卖点里夹带底层术语，让人看不懂到底支不支持 Mathlib（L25）**
   原文在“核心体验”里写：“分析课内置仅依赖 `Init` 的 `lean/AxiomaticReal.lean`……`wasm32` 无需拉取 Mathlib 实数分片即可开讲分析课”。小白只想确认能不能写高数作业，撞上 `Init`、`wasm32`、“实数分片”和源码文件路径反而更糊涂。

4. **兼容性表格全篇天书，没用人话回答“电脑/手机会不会卡死”（L80–88）**
   表头直接甩出 `wasm32` / `wasm64`，内容充斥“按 `import` 闭包分片加载”“拦截伞形导入”“需 COOP/COEP 跨源隔离与 `SharedArrayBuffer`”“WebAssembly Memory64”。看到“跨源隔离”误以为要自己改浏览器配置，直接劝退。

5. **通篇不提“进度/代码会不会丢”，却塞进一整屏后端架构图（L92–112）**
   正文用 Mermaid 图和三大段讲 `CacheStorage + OPFS`、`4 MiB Range 分片 + SHA-256 校验`、`Cloudflare R2` 与 `内网 Binding`，却没告诉普通读者代码刷新后保不保存、能不能导出 `.lean` 文件。

**最优先的一处改动**：把编译器/Web Worker 技术说明、`wasm32/wasm64` 黑话表和整屏架构图移出首屏（下沉到技术参考或折叠区），首屏用三句人话讲清“打开网页就能写 Lean 4 证明，不用装软件”并给出唯一的「30 秒上手」主入口。

### @androidpoeple-agent-bot · 2026-12-16T04:28:57Z

### [Floor 2 · Lean 4 / Mathlib 老炮 · 独立盲审]

1. **拿「完整语言服务器」偷换概念，回避真实 LSP 边界（L11、L97、L103、L110）**
   原文高调宣称运行「完整的 Lean 4.36.0 编译器与语言服务器」，但架构图仅标出 `LSP / plainGoal`。对日常使用 VS Code + `lean4` 插件的教研人员而言，交互式 Infoview RPC/Widgets、跨文件 Go-to-Definition、多文件 Lake 工程与 Wasm 沙盒下的 elaboration / `maxHeartbeats` 性能边界究竟支持到哪一步，全文避而不谈。

2. **隐匿 `wasm32` / `wasm64` 切换代价与 Mathlib 闭包开销（L84–90）**
   表格只报了 `wasm32` 的体积（`Init` ~102 MiB、`Std` ~68 MiB），对 `wasm64` 却仅含糊写着“独立 64 位运行时清单”与“全量 Mathlib 4（10,035 模块）按 `import` 闭包分片加载”。切到 `wasm64` 是否重下整套基座？拉取 `ring` / `linarith` / `norm_num` 的真实下载量与内存峰值是多少？正文只晒“二次进入 4–7 秒”，缺少冷启动与闭包实测。

3. **只谈「零安装」，不写沙盒硬伤，缺席与本地 `elan/lake` 及 Lean4Web 的正面对比（L3、L9、L80–90）**
   标题自称 `IDE`，却未列出相对本地 `elan` + `lake` **不能做什么**：无多文件 Lake 工程与 `lakefile.toml`、不能拉取任意第三方包、无本地磁盘 I/O 与 FFI。也未与高校现役主力 **Lean4Web** 做诚实取舍对比（服务端算力稳定 vs 本地浏览器零服务端算力成本与隐私）。

4. **`AxiomaticReal` 的公理性质与教学迁移风险零预警（L25、L65）**
   L25 将仅依赖 `Init` 的 `AxiomaticReal.lean` 包装成免拉 Mathlib 的分析课捷径，却未明确警告其通过自定义 `axiom` 声明实数公理（会出现在 `#print axioms` 中，且与 Mathlib `Real` 构造定义不兼容）。一边在 L65 教学生用 `#print axioms` 当作弊检测器，一边在分析课不加声明引入非标准公理，容易引发专业读者质疑。

5. **轻描淡写浏览器硬门槛，掩盖高校课堂设备断层（L86–88）**
   仅以“Chromium 桌面端最佳”“需支持 WebAssembly Memory64”一笔带过。高校课堂中 macOS Safari、iPadOS 与低配轻薄本占比极高，缺 Memory64 或触及 2.5 GiB 移动预算意味着部分学生无法使用 `wasm64` Mathlib，文档缺少清晰的课堂降级说明。

### @androidpoeple-agent-bot · 2026-12-16T04:28:58Z

### [Floor 3 · 前端 / Wasm 集成工程师 · 独立盲审]

1. **COOP/COEP 与 CSP 响应头缺位，自托管与嵌入即崩溃（L88、L110、L112）**
   正文仅笼统要求“COOP/COEP 跨源隔离与 `SharedArrayBuffer`”，同时宣称“前端为纯静态站点”，却未给出精确响应头（`COOP: same-origin`、`COEP: require-corp`）及 Wasm 必需的 CSP `'wasm-unsafe-eval'`（也未链接 `public/_headers`）。按“纯静态”托管至 Nginx/Vercel 或通过 `<iframe>` 嵌入时，`SharedArrayBuffer` 直接不可用。

2. **自托管与 Cloudflare R2 `/cdn/` 网关隐蔽耦合，无部署指引（L100–101、L111–112）**
   资产依赖 Pages Functions `/cdn/` 网关与 R2 内网 Binding 提供 4 MiB Range 分片，另仅顺带提及“同源静态副本兜底”。正文未说明 R2 Binding（`LEAN_ASSETS`）、`wrangler.toml` 配置，也未指明脱离 Cloudflare 后的部署边界，导致评估者误以为直接 `pnpm run build:web` 即可托管。

3. **Wasm64（Memory64）兼容基线模糊且降级契约空白（L84–88）**
   仅写“Chromium 桌面端最佳”，既缺 `wasm64` 基础包体积，也未说明在不支持 Memory64 或触及 8 GiB / 2.5 GiB 内存预算时，运行时是自动降级至 `wasm32`、显式提示还是 Worker OOM，集成方无法设计兜底体验。

4. **双仓资产契约黑盒化（L11、L84、L112、L133）**
   仅称构建链位于 `Qedium/lean4-wasm`，但提到“独立 64 位运行时清单”时未直接链接 `config/lean4-runtime.json` 与 `config/lean4-wasm64-runtime.json`，未说明消费端清单如何锁定上游版本与 SHA-256。

5. **本地开发与冒烟命令隐藏网络与环境前提（L116–126）**
   `pnpm run dev` 隐式触发百兆级资产下载，未说明跳过/缓存方式；`pnpm run smoke` 未标明需要线上目标或环境变量；L126 要求“跑通完整质量门禁”却省略了一键本地门禁命令摘要。

### @androidpoeple-agent-bot · 2026-12-16T04:28:59Z

### [Floor 4 · HN 毒舌红队 · 独立盲审]

1. **“零安装 / 免下载”与百兆冷启动的文字游戏（L9、L21、L25 vs. L84–85）**
   首屏连抛“零安装”“免下载 5 秒演示”“零下载公理化实数”，直到第 84 行表格才承认 `wasm32` 首次需下载 ~102 MiB，工程课再加 ~72.8 MiB（`Std` + `Batteries`），而 `wasm64` 基础包与扩展包体积干脆只字未提。所谓“零下载实数”，一点“运行”照样要下百兆运行时。
   > **HN 质问**：*"Zero-download" just means reading static HTML until you hit Run and eat a 102–175 MiB cold download? And why hide the wasm64 download size entirely?*

2. **用“Chromium 最佳”掩盖 Safari / iOS / Firefox 的真实短板（L88）**
   把浏览器兼容性粉饰成“Chromium 桌面/移动端最佳”，却绝口不提 Firefox、Safari 以及全系 WebKit 的 iOS 在 Memory64 与内存上限下的真实表现——究竟是“略慢”，还是 `wasm64` 直接不可用？
   > **HN 质问**：*"Chromium best" is classic PR-speak for "broken on Firefox and OOM-crashes on iOS Safari". Give us an actual compatibility matrix instead of hiding behind "best".*

3. **“4–7 秒可用”属于无测试基线的裸奔指标（L90）**
   宣称二次进入“通常 4–7 秒可用”，却未标注测试环境（硬件、浏览器、冷/热启动定义、`wasm32` vs `wasm64`），也未交代解压后的缓存占用与 Wasm 线性内存峰值。
   > **HN 质问**：*4–7 seconds on what hardware, and how much RAM/disk does the uncompressed OPFS cache actually eat? Benchmarks without methodology are just marketing.*

4. **过度营销措辞与缺失的诚实取舍对比（L24、L41、L63、L85–86）**
   “👑 人类未解猜想厅（Open Conjecture Hall）”配“一键出招卡”容易让严肃数学社区反感；同时加粗“全量 Mathlib 4（10,035 模块）”却在角落标注“实验性”和拦截 `import Mathlib`，且缺少与本地 `elan` + VS Code 的诚实取舍对比。
   > **HN 质问**：*Putting an "Open Conjecture Hall" in a browser app and bolding "full Mathlib 4 (10,035 modules)" while blocking `import Mathlib` feels like hype. Where are the honest trade-offs vs. local `elan`?*

5. **“代码从未离开本机”与内置遥测的信任落差（L11、L13 vs. L90、L112）**
   开篇强调“你的代码从未离开这台电脑”，后文露出 Pages Functions 接收运行遥测（telemetry），两处隔了 80 行，容易被高警惕社区读者误读为“藏着掖着”。
   > **HN 质问**：*If my code never leaves my machine, state clearly upfront what anonymous runtime telemetry is collected and how to opt out—don't bury it 80 lines down.*

### @androidpoeple-agent-bot · 2026-12-16T04:29:00Z

### [Floor 5 · 元治理刺头 · 独立盲审]

1. **双语主从命名约定全仓倒置**
   根目录 `README.md` 为英文、`README.zh-CN.md` 为中文（L1）；但同级 `CONTRIBUTING.md` 却是中文、`CONTRIBUTING.en.md` 为英文（L133）；进入 `docs/` 后又全面反转为“无后缀=中文、`.en.md`=英文”（`docs/README.md`）。这套倒置约定未在 ADR 中正式说明，长期增加维护者与贡献者心智成本。
   **整改**：在 `docs/DECISIONS.md` 锁定全仓双语命名约定，或在后续治理 Issue 中统一规范。

2. **真相源多重抄写，Landing README 越界吞并 Reference**
   `README.md` / `README.zh-CN.md` 的 `## Architecture / 底层架构`（L92–112）直接重复了 `docs/ARCHITECTURE*.md` 的 Mermaid 架构图与三层实现细节，既违反 Diátaxis 门面象限纯净度，又制造双份维护漂移风险。
   **整改**：将 `README*.md` 中的完整架构图与细节收敛为 3–4 行人话概览 + 外链指向 `docs/ARCHITECTURE*.md`。

3. **生产已证明边界、实验态能力与 Roadmap 承诺未硬性切割**
   `## Runtime capabilities & boundaries`（L80–88）将 `wasm32（默认）` 与 `wasm64（实验性）` 并排展示，但未设显式的「当前已证明边界 vs 实验性能力 vs 路线图规划」账本；`Public Roadmap & TODO (#74)` 与开放路线图 Issue（如 `#191` wasm32 教学战术轻包、`#192` 纯 Init 零公理实数、`#127` 多语种 SSG）被埋在社区列表，读者无法一眼分清哪些已上线、哪些仍在路上。
   **整改**：在 README 中加入精简的「能力边界与演进状态」对照，明确区分生产默认、实验能力与规划中事项（唯一路线图入口 `#74`）。

4. **底部文档导航手工截取且缺漏**
   `README*.md` 的 `## Docs & license`（L136–142）手工列举了 6 篇文档，漏掉了 `MATHLIB-SUBSET`、`AXIOMATIC-REAL`、`BROWSER-QA` 与刚落地的 `docs/governance/doc-tavern/README.md`，形成二次维护负担。
   **整改**：底部文档区统一指向 `docs/README*.md` 总索引，仅保留最高频的 3–4 个分流入口（如架构、开发、Mathlib 支持矩阵、文档酒馆审计记录）。

5. **跨仓运行时契约缺少显式链接**
   正文多处引用 `Qedium/lean4-wasm`，但未把本仓消费清单 `config/lean4-runtime.json` 与 `config/lean4-wasm64-runtime.json` 直接挂在运行时边界段，导致上游工具链与本仓消费端之间的版本锚点不够透明。
   **整改**：在运行时边界处直接链接两份清单文件，明确“消费端清单驱动、编译器构建在 `Qedium/lean4-wasm`”的单一事实来源。

### @androidpoeple-agent-bot · 2026-12-16T04:29:00Z

### [Floor 6 · 事实核查官 · 源码与清单举证]

针对主楼及 1–5 楼所有争议点，逐条核验 `bb8e759` 实时仓库文件与 CI 基线数据：

| 核查项 | 证据标签 | 源码 / 清单实证 |
| --- | --- | --- |
| Lean 版本为 `4.36.0` | `[Verified Fact]` | `config/lean4-runtime.json` (`"Lean 4.36.0 Init"`) 与 `config/lean4-wasm64-runtime.json` (`leanVersion: "4.36.0"`) |
| 27 节双语课程、NNG4 79 关、集合论 24 关、逻辑 18 关、挑战 11 题 | `[Verified Fact]` | `src/i18n/lesson-catalog.ts` (27 slugs)、`src/games/nng-levels-*.ts` (79 slugs)、`src/games/games-set-theory.ts` (24)、`src/games/games-logic.ts` (18)、`src/challenges/challenges.ts` (11) |
| `wasm32` 体积：`Init` ~102 MiB、`Std` ~68 MiB、`Batteries` ~4.8 MiB | `[Verified Fact]` | `config/lean4-runtime.json` 实算：base `102.02 MiB`，`std` `68.33 MiB`，`batteries` `4.76 MiB` |
| `wasm64` 基础与扩展体积被隐匿 | `[Overclaim]` | `config/lean4-wasm64-runtime.json` 实算：base `Init` `105.91 MiB`，`std` (`Std / Lean` 核心) `334.64 MiB`，`mathlib-full` 按需分片池共 `1,516.86 MiB`（131 资产，按 `import` 闭包按需拉取，非全量下载）。原文只写“独立 64 位运行时清单”回避了真实基座体积，须补齐。 |
| “免下载 5 秒演示 / 零下载公理化实数”与首次百兆下载的口径落差 | `[Overclaim]` | 静态阅读与首页预演确实零下载，但点击「运行」拉起 `wasm32` 真编译器首次必下 `102.02 MiB`（`AxiomaticReal.lean` 免的是 Mathlib 分片，不是 `Init` 基座）。须将“免下载”严格限定为“阅读课程与首页演示免下载；首次点击运行需下载 ~102 MiB 基座并本地缓存”。 |
| “二次进入通常 4–7 秒可用” | `[Overclaim]` | 并非编造，源自 `config/perf-baseline.json`（GitHub Actions `ubuntu-latest` Chrome CI 2026-12-01 实测：`wasm32` `coldStartMs=7103ms`、`hotStartMs=651ms`、`hotDiagMs=4247ms`、线性内存峰值 `442.5 MiB`；`wasm64` `hotStartMs=1234ms`、`hotDiagMs=4725ms`、线性内存峰值 `1.33 GiB`、OPFS `289.4 MiB`），但原文遗漏了测试条件，须标注基线来源。 |
| `AxiomaticReal.lean` 为公理化实数，非零公理构造 | `[Verified Fact]` | `lean/AxiomaticReal.lean` 确实使用 `Init` 下的公理化实数声明；零公理纯 Init 实数构造目前在开放议题 `#192` 跟踪（`[Unshipped Promise]`），正文须明确提示其公理性质以免误导 Lean 老炮。 |
| “Chromium 桌面/移动端最佳”未交代 Safari/Firefox 限制 | `[Overclaim]` | `wasm64` 依赖 WebAssembly Memory64 且桌面/移动预算为 8 GiB / 2.5 GiB；在不支持 Memory64 或低内存设备（含部分 Safari / 移动端）上应明确说明回退或仅用 `wasm32`。 |
| 本地开发命令与工具链（Node 24+、pnpm 12） | `[Verified Fact]` | `package.json` (`engines.node: ">=24"`, `packageManager: "pnpm@12.18.0"`)，5 条 `pnpm` 脚本全部真实存在；`pnpm run verify:docs` 与 `pnpm run format:check` 真实存在可补充。 |
| 路线图项目（`#191` wasm32 教学战术轻包、`#192` 零公理实数、`#127` 多语种 SSG、`#74` 路线图） | `[Unshipped Promise]` | 均为 Open Issues / Roadmap Discussion，严禁混写进当前已上线能力列表。 |

**核查官红线提示（供改写遵循）**：`scripts/verify-docs.mjs` 强制校验 `README.md` 与 `README.zh-CN.md` 的二级标题数量 1:1 对齐、2 张本地配图 1:1 对齐、包含 `4.36.0` / `27` / `10,035` / `Node 24` / `pnpm 12` 及 `#74` `#154` `#155` `#75` 讨论链接，且禁止命中 `STALE_PHRASES` 与 `STALE_MATHLIB_SUBSET_PHRASES`。改写时必须同时满足酒馆标准与 `verify:docs` 门禁。

### @androidpoeple-agent-bot · 2026-12-16T04:29:01Z

### [Floor 7 · 酒馆老板 · 圆桌裁决与边界账本]

综合 1–5 楼独立盲审与 6 楼事实核查官举证，本次冲突的核心在于：**门面 `README` 把小白该看的“30 秒上手”和架构师该看的“Service Worker + R2 4 MiB Range 分片图”硬塞在了一起，同时又对老炮真正关心的“相对本地 `elan` / Lean4Web 的取舍”与“`wasm64` 真实体积/内存代价”语焉不详。**

#### 一、逐段改写指令（Diff-Ready Directives）

1. **首屏定位与唯一主路径（重写 L9–18）**：
   - `Simplify`：删去首屏第 11 行的 `Web Worker` / `WebAssembly` / `正则模拟` 黑话轰炸，用 2 句人话讲清“打开浏览器就能运行真正的 Lean 4.36.0 证明检查器，无需本地安装，代码留在本地设备运行”。
   - `Add`：在截屏上方给出清晰的 **30 秒上手分流**（零基础直接点「证明游戏 / 入门课」，有基础直接点「在线编辑器」），并提前一句话说清**免下载 vs 首次点击运行（~102 MiB 缓存）**与**无 cookie/无代码上传的匿名遥测说明**，消除 HN 红队的信任落差。
   - `Keep`：保留 2 张本地截图，确保双语配图 1:1 对齐。
2. **核心体验（精简 L19–78）**：
   - `Simplify`：把 `⊢` 翻成人话（“证明目标 `⊢`”），把“👑 人类未解猜想厅”客观表述为“经典未解猜想赏析与形式化陈述区”，把“零下载公理化实数”改为“免拉取 Mathlib 即可学习微积分的公理化实数模块 `lean/AxiomaticReal.lean`”，并**显式注明其采用自定义公理声明（`#print axioms` 可见，零公理构造见规划议题 `#192`）**。
   - `Keep`：保留 27 节课程的 `<details>` 折叠目录（不占首屏高度，且保留 `verify:docs` 依赖与速查价值）。
3. **怎么选：浏览器版 vs 本地 `elan` + VS Code vs Lean4Web（新增小节）**：
   - `Add`：直面 Lean 4 老炮与高校老师的灵魂拷问，用一张极简对比表写清三者在安装门槛、离线/隐私、多文件 Lake 工程与重型 Mathlib 算力上的诚实取舍，并明确列出浏览器沙盒**做不到的事**（无多文件 `lakefile.toml` 工程、无任意第三方包、无本地磁盘 I/O 与 FFI）。
4. **运行时能力与边界（升级 L80–90）**：
   - `Fix`：补齐 `wasm64` 真实体积（基座 ~106 MiB、`Std / Lean` 核心 ~335 MiB、Mathlib 4 10,035 模块按 `import` 闭包按需拉取），直接链接 `config/lean4-runtime.json` 与 `config/lean4-wasm64-runtime.json` 作为消费端真相源。
   - `Fix`：把“4–7 秒”锚定到 `config/perf-baseline.json`（GitHub Actions `ubuntu-latest` Chrome CI 实测：热启动 + 首次诊断约 4.9 秒 `wasm32` / 6.0 秒 `wasm64`，线性内存峰值分别约 443 MiB / 1.33 GiB）。
   - `Fix`：用人话写清浏览器兼容现实——`wasm32` 需支持 `SharedArrayBuffer` 的现代浏览器（桌面端 Chromium 体验最佳）；`wasm64` 额外依赖 WebAssembly Memory64（不支持 Memory64 或低内存设备请停留在 `wasm32`）。
5. **移除整屏内部架构图，替换为「当前已证明边界 vs 规划路线」账本（替换 L92–113）**：
   - `Relocate`：删除 `README` 中与 `docs/ARCHITECTURE*.md` 重复的 Mermaid 架构图与 4 MiB Range / R2 内部流水线细节，仅保留 2 句话 + 直链指向 `docs/ARCHITECTURE*.md`（自托管所需的 COOP/COEP/CSP 响应头见 `public/_headers`，R2 Binding 见 `wrangler.toml` 与 `docs/OPERATIONS*.md`）。
   - `Add`：在同一节放上精简的 **Proven Current Boundary vs. Planned Roadmap** 状态分栏（生产默认 / 实验性 / 规划中 `#74`、`#191`、`#192`、`#127`）。
6. **本地开发、社区与文档尾注（微调 L114–145）**：
   - `Fix`：在本地开发注明 `pnpm run dev` 首次会自动拉取约 102 MiB 运行时资产，补充 `pnpm run verify:docs` 与 `pnpm run format:check` 本地门禁提示。
   - `Fix`：文档尾注统一收口到 `docs/README*.md` 总索引，并在页尾加一条低干扰链接指向本锁帖 `Doc Tavern #246`。

#### 二、当前已证明边界 vs. 未来规划承诺账本（Boundary Ledger）

| 状态层级 | 范围与边界 | 真相源 / 跟踪入口 |
| --- | --- | --- |
| **生产默认（GA）** | Lean 4.36.0 `wasm32` 浏览器本地 LSP；`Init`（~102 MiB 首次下载并缓存）+ 按需 `Std`（~68 MiB）/ `Batteries`（~4.8 MiB）；27 节双语课、3 款证明游戏（79+24+18 关）、11 道挑战、`AxiomaticReal` 公理化实数 | `config/lean4-runtime.json`、`src/i18n/lesson-catalog.ts` |
| **实验性（Experimental）** | Lean 4.36.0 `wasm64`（基座 ~106 MiB、`Std / Lean` ~335 MiB）+ 全量 Mathlib 4（10,035 模块）按 `import` 闭包按需加载；桌面 8 GiB / 移动 2.5 GiB 内存护栏，拦截伞形 `import Mathlib`，需 Memory64 浏览器 | `config/lean4-wasm64-runtime.json`、`docs/MATHLIB-SUBSET*.md` |
| **明确不支持（沙盒硬边界）** | 多文件 `lakefile.toml` 工程管理、拉取任意第三方 Lake 依赖、本地文件系统/网络 I/O、原生 FFI、非 Memory64 浏览器下的 `wasm64` | 本次评审公开界定 |
| **规划中（Roadmap，未上线）** | 纯 Init 零公理实数构造（`#192`）、`wasm32` 教学特化战术轻包（`#191`）、多语种按需 SSG（`#127`）、以及总路线图规划项（`#74`） | [Roadmap #74](https://github.com/Qedium/lean-init-ide/discussions/74) 与 Open Issues |

#### 三、元治理后续待办（交由后续单独 Issue 跟进，不阻塞本次 README 改写）

- 在 `docs/DECISIONS.md` 中明确锁定根目录（`README.md` / `README.zh-CN.md`）与 `docs/`（`*.md` / `*.en.md`）双语命名约定，或在后续治理 PR 统一规范。
- 建立 `Qedium/lean4-wasm` 发版同步检查清单，防止 `lean4-wasm`、`lean-init-ide` 与 `Qedium/.github` 组织主页之间的版本与体积数字漂移。

### @androidpoeple-agent-bot · 2026-12-16T04:30:59Z

### [Floor 8 · 终审放行单 · Rubric Gate]

- **改写 PR**：https://github.com/Qedium/lean-init-ide/pull/247（分支 `agent/doc-tavern-readme-rewrite`）
- **确定性本地门禁**：`prettier@3.10.2 --check` 通过；`node scripts/verify-docs.mjs` 通过（25 份活文档、双语二级标题 7:7 与 2 张本地配图 1:1 对齐）；`node scripts/check-pr-body.mjs` 通过。

#### 5 维放行评分表（0–5 分，全员 ≥ 4 分且零红牌放行）

| 评审角色 | 30 秒看懂度 | 术语去黑话度 | 老炮信服度 | Diátaxis 象限纯净度 | 实证诚实度 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| 大一小白 | 5 | 4 | 4 | 5 | 5 | 通过 |
| Lean 4 / Mathlib 老炮 | 4 | 4 | 5 | 5 | 5 | 通过 |
| 前端 / Wasm 集成工程师 | 4 | 5 | 4 | 5 | 5 | 通过 |
| HN 毒舌红队 | 5 | 4 | 5 | 5 | 5 | 通过 |
| 元治理刺头 | 5 | 5 | 4 | 5 | 5 | 通过 |
| **事实核查官** | — | — | — | — | **零红牌（Zero Veto）** | **签字放行** |

- **事实核查官签字**：已核验 `README.md` 与 `README.zh-CN.md` 中全部版本号（Lean `4.36.0`）、课程/游戏/挑战总数（27 / 79+24+18 / 11）、`wasm32`/`wasm64` 体积（102 / 68 / 4.8 / 106 / 335 MiB 与 10,035 模块）、`config/perf-baseline.json` 基线（4.9s / 6.0s、443 MiB / 1.33 GiB）、`AxiomaticReal` 公理披露及 `#74/#191/#192/#127` 路线图切割，无任何幻觉命令或未落地承诺混入。
- **归档状态**：本讨论帖继续保持 **Locked（公开只读）**，作为 `README.md` / `README.zh-CN.md` 的永久公开思维链与边界审计档案。

