**何时读我**：需要理解「为什么当前系统这样设计」或准备替换底层分发、缓存、CI 与运行时架构方案前阅读。
**单一事实来源**：架构约束总图见 [AGENTS.md](../AGENTS.md)，具体配置以 `config/`、`.github/workflows/` 为准。
**维护边界**：每条 ADR 只用三句话写清「决定 / 原因 / 禁止回退的替代方案」；新增重大决策追加编号，不随意删除旧 ADR。

简体中文 | [English](DECISIONS.en.md)

# 架构决策记录（ADR）

## ADR-01：浏览器侧绝不直接请求 GitHub Release {#adr-01}

- **决定**：前端、Service Worker 与 browser-facing 文档只允许通过同源 `/cdn/` 网关或魔搭镜像拉取运行时资产，GitHub Release 仅作可选归档发布与构建期参考（浏览器端无 Release 回退源；流水线不配 `RELEASE_TOKEN` 不影响线上 R2 主源与魔搭镜像）。
- **原因**：GitHub Release 的下载 302 重定向链不返回 CORS 响应头，在站点强制开启的 `COOP + COEP (require-corp)` 跨源隔离下必然被浏览器拦截。
- **禁止回退的方案**：禁止在前端源选择器、`sw.ts` 回退链或 CSP `connect-src` 中恢复 `github` / `raw.githubusercontent.com` 浏览器直连路径。

## ADR-02：魔搭镜像统一采用扁平目录结构 {#adr-02}

- **决定**：ModelScope 数据集镜像（维护于 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm/blob/main/wasm-foundry/scripts/upload-modelscope.mjs) 的上传脚本与本仓 [src/runtime/asset-sources.mjs](../src/runtime/asset-sources.mjs)）对基础资产与扩展包统一使用 `<prefix>/<asset.name>` 扁平布局，而非 R2 的子目录树。
- **原因**：魔搭数据集仓库以单一路径拉取为主，`src/runtime/asset-sources.mjs` 的 `addMirror` 基于 `${prefix}/${asset.name}` 构造直链；混入 `extensions/<id>/` 子目录会导致上传与下载路径错位 404。
- **禁止回退的方案**：禁止上传脚本按 `asset.key` 原样落盘到带多级 `extensions/<id>/` 的魔搭子目录而前端仍拼扁平 URL。

## ADR-03：wasm64 打补丁后必须使用同源源码自洽构建 `.olean` {#adr-03}

- **决定**：只要 [lean4-wasm 软 Fork 源码](https://github.com/Qedium/lean4-wasm/tree/main/src) 对 `.lean` 内核或策略源码做了签名/导出改动（如 `WHNF.lean`、`Simp/Main.lean`），就必须用同一份打过补丁的源码（保持相同 `LEAN_GITHASH` 与 `USE_GMP=ON`）自洽编译 `.olean`。
- **原因**：实测已证明如 `simpLoop.visitPreContinue` 等参数签名变更后，混用官方未打补丁 `.olean` 会触发链接符号或运行时结构错位。
- **禁止回退的方案**：禁止为了省去编译步骤而用 `continue-on-error: true` 掩盖 `lake exe cache get` 等失败后把未打补丁 `.olean` 直接塞进扩展包。

## ADR-04：用自动刷新 + 新鲜度校验替代 GitHub `strict: true` {#adr-04}

- **决定**：`main` 分支保护保持 `strict: false`，同时由 `Qedium/.github` 控制的 `pr-refresh-policy.ts` 统一驱动 [ci-refresh-open-prs.yml](../.github/workflows/ci-refresh-open-prs.yml) 与 [pr-governance.yml](../.github/workflows/pr-governance.yml) 的分级门禁新鲜度判定：只有当 `main` 升级了 PR 实际命中的 CI/CD 门禁且 PR 非草稿、无合并冲突时，才由 `CI_BOT_TOKEN` 自动同步（无 `CI_BOT_TOKEN` 时仅触发校验失效并评论提示），无关分类与非 PR 工作流改动互不打扰。
- **原因**：高频并发开发下 `strict: true` 会让毫不相关的 PR 连环重跑 10 分钟 E2E；而纯靠 `strict: false` 又无法阻止旧 PR 带着过时门禁的绿灯合入。
- **禁止回退的方案**：禁止在关闭 `strict: true` 的同时移除 `ci-refresh-open-prs.yml` 或 `changes` 内的最新门禁祖先检查。

## ADR-05：所有逻辑文件受 `max-lines` 与 Vitest 覆盖率白名单约束 {#adr-05}

- **决定**：业务、视图、运行时逻辑文件一律保持模块化上限受控并纳入 `vitest.config.ts` 覆盖率统计；`coverage.exclude` 仅允许保留无法单测的纯入口/工具配置白名单，不能成为规避测试的垃圾桶。
- **原因**：千行级大文件（如未拆解前的装配组件）一旦被长期排除出覆盖率，后续 AI 改动极易把核心内存/状态逻辑堆进免检区，导致无测试保护的回归。
- **禁止回退的方案**：禁止通过放宽或扩大 `vitest.config.ts` 的 `coverage.exclude` 来让覆盖率阈值过关。

## ADR-06：默认 `wasm32` 生产引擎统一合入 `lean4-wasm` 同源内核（`-O3` + 显式栈） {#adr-06}

- **决定**：将默认 `wasm32` 与实验性 `wasm64` 生产构建统一到 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm) 同一棵软 Fork 源码树编出，使全量默认用户直接获得 `-O3` 优化与经 5 层行为一致性门禁 + `leanchecker` / Rust `nanoda_bin` 双检验器认证的显式栈防溢出内核。
- **原因**：双套源码维护成本高，且 5 层门禁与双独立数学检验器已验证软 Fork 语义等价性，在上线前跑通全量 `e2e:lessons` 回归并保留旧版 `cacheKey` 回退即可安全消除 Worker 1MB 栈溢出风险。
- **禁止回退的方案**：禁止长期维护两棵独立 Lean 源码补丁树，或未经全量 `e2e:lessons` 回归与旧版回退预案就直接原地覆盖线上 `cacheKey`。

## ADR-07：`wasm32` 极简 Mathlib 战术子集可选扩展受严格内存预算约束 {#adr-07}

- **决定**：`wasm32` Mathlib 扩展目前未发布；若在 `lean4-wasm` 用 `mathlib-slice.ts` 实测 `Mathlib.Tactic.Ring` / `Tauto` 等最小闭包的模块数与解压体积，仅当在 1 GiB 线性内存安全预算内（解压后 `<= 150–200 MB`）才编译 32 位 `.olean` 可选扩展包，并在前端启用更严格的 `MemoryGuard`（低内存/移动端禁用、75% 空闲软回收）。当前实验性 wasm64 已提供全量 Mathlib 4（`mathlib-full`，10,035 模块，按 `import` 闭包分片按需加载并配多层内存护栏），`wasm32` 仍保持零 Mathlib 默认基线。
- **原因**：`wasm32` 受限于浏览器单页 1–2 GiB 线性内存上限，若不加裁切与硬性内存守卫直接挂载大包会触发 OOM 标签页崩溃。
- **禁止回退的方案**：禁止未测算闭合体积就在 `wasm32` 打包全量 Mathlib，或绕过 `MemoryGuard` 在低内存设备开放大扩展包。

## ADR-08：双语文档命名主从约定与跨仓版本同步契约 {#adr-08}

- **决定**：仓库根目录 `README.md`（英文主本）与 `README.zh-CN.md`（中文译本）遵循 GitHub 国际默认门面惯例；`docs/` 与 `CONTRIBUTING` 统一采用「无后缀为中文主本、`.en.md` 为英文译本」并由 `pnpm run verify:docs` 强制 1:1 配对；跨仓运行时升级统一以 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm) 发版为源头，同步更新本仓 `config/lean4-*.json` 清单并核验 `Qedium/.github` 组织主页版本号。
- **原因**：根目录英文默认兼顾国际开源社区首屏体验，`docs/` 中文无后缀降低高频维护摩擦；明确写入 ADR 后避免后续贡献者或 AI 擅自重命名破坏外链，同时切断多仓手工版本数字漂移。
- **禁止回退的方案**：禁止单边重命名 `docs/*.md` 或 `README.zh-CN.md` 导致历史锚点与 `verify:docs` 断裂，也禁止未更新 `config/lean4-*.json` 即手工改写文档中的 Lean 版本号或体积数据。

## ADR-09：Emscripten pthread 预热池统一锁定 `8 / 16` 安全底线 {#adr-09}

- **决定**：`src/runtime/wasm-worker-common.ts` 固化不可下穿的硬底线常量 `SERVER_PTHREAD_POOL_FLOOR = 8` 与 `WORKER_PTHREAD_POOL_FLOOR = 16`，`resolveWasmPthreadPoolSize` 在全部设备档位、是否 iOS、CPU 核数（`1..32` 与 `undefined`）及 `wasm32`/`wasm64` 架构下均必须满足 `--server >= 8`、`--worker >= 16`，并由单测矩阵强制守门（#614）。
- **原因**：#610 曾尝试将预热池缩至 `4 / 10`（iOS `2 / 8`），因 Lean 4 `FileWorker` 除 `-jN` 算力线程外还会额外派生多个 `Task.Priority.dedicated` 专用线程，导致 4 核 CI 上 wasm32 端到端 100% 确定性静默卡死在 `loading` 阶段（启动与诊断超时 5 分钟、全量课程 4 分片全部超过 15 分钟）；恢复 `8 / 16` 后 `启动与诊断` 立刻回到 1 分 05 秒绿灯。
- **禁止回退的方案**：禁止以省内存或平台适配为由把 Emscripten 预热 pthread 池降到 `8 / 16` 以下；后续调优只允许调整 `-j` 算力线程上限（`LEAN_NUM_THREADS`）、内存上限、护栏阈值或缓存预算。

## ADR-10：统一采用 CalVer（日期版本号）替代 SemVer 三元组发版 {#adr-10}

- **决定**：面向用户的 GitHub Release 统一采用 CalVer 日期版本号，并支持在日期后按需自由附加可读后缀（`-<label>`，如 `-beta`、`-rc1` 或任意合法 Git tag 标签）——`lean-init-ide` 与 `lean-techcore` 使用 `YYYY.MM.DD[-<label>]`（同日再发可加 `.1` 或自定义后缀），强绑定上游 Lean 版本的 `lean4-wasm` 使用 `YYYY.MM.DD-lean<上游>[-<label>]`（如 `2026.12.29-lean4.36`、`2026.12.29-lean4.36-beta`）；底层 CDN / R2 / 魔搭镜像与滚动归档槽位继续保留不可变内容哈希（如 `w64-7e39ec3f`），实现人机分离。
- **原因**：持续部署的 Web IDE 与跟随上游的 Wasm 运行时不存在传统基础库的「次版本 vs 补丁版本」语义边界，硬套 SemVer（`MAJOR.MINOR.PATCH`）只会制造无意义的版本号争论；CalVer 天然按时间字典序递增，一眼可判新旧，且去掉前导零时同样兼容 npm 等包管理器校验。
- **禁止回退的方案**：禁止在面向用户的正式 Release 上重新引入人为猜测的 SemVer 三元组（如 `v4.36.0-wasm.N`），也禁止拿可读日期版本号去替代底层 CDN/R2 的不可变内容哈希槽位。
