# Mathlib 4 按需支持表与内存预算（Wasm 64 运行时）

**何时读我**：想知道浏览器里实验性 wasm64 运行时如何按需加载全量 **Mathlib 4（10,035 模块）**、常用战术与数学库（`ring`、`linarith`、`norm_num`、`Nat.Prime`、`Real` 等）的实际依赖闭包开销，以及内存护栏和伞形导入限制时阅读。
**单一事实来源**：清单与哈希来自 [lean4-wasm64-runtime.json](../config/lean4-wasm64-runtime.json)（扩展 `mathlib-full`，`mode: "on-demand"`，`cacheKey: w64-627bedde` / Lean 4.36.0），模块依赖图来自 `mathlib-ondemand-index.json.zst`（schema = 1），打包分片索引来自 `lean-mathlib-full-64.index.json`。
**维护边界**：只描述实验性 wasm64 的全量 Mathlib 4 按需扩展包；默认 wasm32 运行时（无 Mathlib 扩展）与本地 Lake 项目不在范围内。

简体中文 | [English](MATHLIB-SUBSET.en.md)

## 先说结论

- **全量 Mathlib 4 按需加载已上线**：实验性 **wasm64** 运行时已接入全量 `mathlib-full` 扩展（`mode: "on-demand"`），涵盖 **10,035 个模块 / 54,816 个产物文件 / 130 个 `.pack.zst.bin` 分片**（总归档约 1.48 GiB 压缩 / 6.07 GiB 解压），覆盖 `Mathlib.*`、`Batteries.*`、`Aesop.*`、`Qq.*`、`Plausible.*`、`ProofWidgets.*` 等完整生态。
- **零首屏与零预下载开销**：Mathlib 在编辑器「库」菜单中默认关闭，不会预下载任何 Mathlib 分片，不影响首页、自然数游戏或默认 `wasm32`（`Init` / `Std` / `Batteries`）的启动速度；启用 `mathlib-full` 时也只预热轻量索引（`mathlib-ondemand-index.json.zst` 约 255 KiB + `lean-mathlib-full-64.index.json` 约 4.85 MiB），编译时再按用户代码顶部的 `import` 闭包按需拉取对应分片。
- **常用战术与数学库均已可用**：`ring`、`ring_nf`、`linarith`、`nlinarith`、`norm_num`、`positivity`、`field_simp`、`aesop`、`simp_rw`、`gcongr`、`congr!`、`convert`、`split_ifs`、`@[simps]` 以及 `Nat.Prime`、`Even` / `Odd`、`Mathlib.Data.Real.Basic` 等均可在实验性 wasm64 下按具体模块 `import` 使用。
- **浏览器安全边界（伞形导入与设备预算）**：受浏览器标签页内存上限限制，**主动拦截**全量伞形导入 `import Mathlib` 与 `import Mathlib.Tactic`，请按具体模块导入；同时依赖 `Std` 包（约 334.6 MiB 下载 / 1.72 GiB 解压），默认 `wasm32` 运行时仍不提供 Mathlib 扩展。

> `omega`、`grind`、`simp`、`decide`、`rw` 来自 Lean 核心 `Init`，在默认 `wasm32` 下即可直接使用，不需要加载 Mathlib。

## 按需加载引擎与多层内存护栏

- **一键入口与 Quick-Fix**：在默认 `wasm32` 模式下，库菜单底部提供「Mathlib（wasm64 · 按需）」入口；输入 `import Mathlib.*` 出现缺库报错时，诊断面板也会直接提供一键启用按钮，自动切到实验性 `wasm64` 并启用 `mathlib-full`。
- **按 `import` 闭包分片加载（schema = 1）**：`src/runtime/mathlib-on-demand.ts` 兼容上游 `Qedium/lean4-wasm` 的 `mathlib-loader.mjs` 协议（`schema = 1`）。运行时只解析用户代码顶部的 `import` 传递依赖闭包，仅从 R2 `/cdn/` 或魔搭镜像下载并 OPFS 持久化重叠分片，同时裁剪 `PackIndex` 供 Worker 0 字节懒挂载。
- **四层内存防爆保护**：
  - **伞形导入拦截**：在启动或编辑前直接拦截 `import Mathlib` / `import Mathlib.Tactic`，提示改为具体模块导入；
  - **事前设备档位与磁盘预算**：下载/解压前即用 255 KiB 依赖索引计算精确闭包模块数与解压体积，按移动端（`low`，≤ 300 MiB / 1,200 模块）与桌面端（`standard`，≤ 1,200 MiB / 3,500 模块）档位拦截超标导入并指出最重模块，同时校验 `navigator.storage.estimate()` 剩余存储空间（预留 150 MiB 安全余量）；
  - **跨浏览器防 MEMFS 残留堆积**：用户切换或移除 Mathlib `import` 时，自动重建 Worker 清空旧 MEMFS 挂载并保留 OPFS 磁盘缓存（不依赖 Chromium 专属 `measureUserAgentSpecificMemory()`）；
  - **90% 硬限归因停机**：wasm64 守卫上限按设备分档（桌面端 `standard` 8 GiB / 8,192 MiB，低内存与移动端 `low` 维持保守的 2.5 GiB / 2,560 MiB）；挂载 Mathlib 时自动将预警 / 软回收 / 硬限阈值收紧至 `75% / 83% / 90%`（空闲 20s 软回收），触达硬限时归因提示最重 `import` 并展示带「释放扩展库并重启」按钮的恢复横幅。

## 全量包覆盖范围与装载边界

| 范围 | 说明 | 已覆盖（按具体模块 `import`） | 浏览器限制 / 未提供 |
| --- | --- | --- | --- |
| 数学主体库 | 全量 Mathlib 4（10,035 模块） | `Mathlib.Data.*`、`Mathlib.Algebra.*`、`Mathlib.Analysis.*`、`Mathlib.Topology.*`、`Mathlib.NumberTheory.*`、`Mathlib.Order.*`、`Mathlib.Combinatorics.*` 等 | 禁止一次全量 `import Mathlib`（受内存护栏拦截） |
| 自动化与常用战术 | 按需加载对应模块即可使用 | `ring`、`ring_nf`、`linarith`、`nlinarith`、`norm_num`、`positivity`、`field_simp`、`aesop`、`simp_rw`、`gcongr`、`congr!`、`convert`、`split_ifs`、`@[simps]` | 禁止 `import Mathlib.Tactic` 伞形导入；`polyrith` 依赖外部云端 Sage 服务不可用 |
| 伴生生态库 | 随 `mathlib-full` 索引统一按需解析 | `Batteries.*`、`Aesop.*`、`Qq.*`、`Plausible.*`、`ProofWidgets.*`、`ImportGraph.*` | `wasm64` 无独立 Batteries 扩展按钮，启用 Mathlib 后可按需导入 |
| 装载与设备条件 | 默认关闭，按需拉取 | 实验性 `wasm64` + `Std` + `mathlib-full`（仅下载本次 `import` 闭包分片，缓存于 OPFS） | `wasm32` 无 Mathlib 包；移动端/低内存设备单次闭包上限 300 MiB / 1,200 模块 |

## 常用模块与战术实测闭包开销

以下数据直接统计自线上 `mathlib-ondemand-index.json.zst` 与 `lean-mathlib-full-64.index.json`（均不包含一次性缓存的 `Std` 基础依赖）：

| 目标模块 / 常用战术 | 传递闭包模块数 | 闭包解压体积 | 需下载分片数（共 130） | 压缩下载量 | 设备档位建议 |
| --- | --- | --- | --- | --- | --- |
| `Mathlib.Data.Set.Defs` + `Mathlib.Tactic.SimpRw`（`Set` / `simp_rw`） | 131 | 139.2 MiB | 18 | 168.5 MiB | 移动端 & 桌面端 |
| `Aesop`（`aesop`） | 167 | 114.7 MiB | 5 | 47.4 MiB | 移动端 & 桌面端 |
| `Mathlib.Data.Nat.Prime.Basic`（`Nat.Prime`） | 630 | 512.4 MiB | 36 | 372.1 MiB | 桌面端（`standard`） |
| `Mathlib.Tactic.Ring`（`ring` / `ring_nf`） | 761 | 596.6 MiB | 39 | 405.6 MiB | 桌面端（`standard`） |
| `Mathlib.Tactic.FieldSimp`（`field_simp`） | 756 | 600.8 MiB | 40 | 417.6 MiB | 桌面端（`standard`） |
| `Mathlib.Data.Real.Basic`（柯西实数 `ℝ`） | 814 | 618.1 MiB | 40 | 417.8 MiB | 桌面端（`standard`） |
| `Mathlib.Tactic.NormNum`（`norm_num`） | 829 | 634.0 MiB | 39 | 405.6 MiB | 桌面端（`standard`） |
| `Mathlib.Tactic.Linarith`（`linarith` / `nlinarith`） | 851 | 662.0 MiB | 40 | 416.1 MiB | 桌面端（`standard`） |
| `Mathlib.Tactic.Positivity`（`positivity`） | 943 | 704.7 MiB | 41 | 429.4 MiB | 桌面端（`standard`） |

> 相同分片会持久化在浏览器 OPFS 中，切换或组合多个 Mathlib 模块时只补拉尚未缓存的增量分片。

## 课程里的 Mathlib 名字对照

| 名字 | 在线可用 | 对应入口 / 说明 |
| --- | --- | --- |
| `List.Perm` / `Nat.gcd_dvd_left` / `Nat.dvd_gcd` | ✅（默认 `wasm32`） | Lean 核心 `Init` 自带，无需加载 Mathlib |
| `Set` / `Function.Injective` / `Order` | ✅（`wasm64` 按需） | `Mathlib.Data.Set.Defs`、`Mathlib.Logic.Function.Basic`、`Mathlib.Order.Basic` |
| `Nat.Prime` | ✅（`wasm64` 按需） | `Mathlib.Data.Nat.Prime.Basic`（或具体子模块） |
| `Even` / `Odd` | ✅（`wasm64` 按需） | `Mathlib.Algebra.Ring.Parity` |
| `ring` / `linarith` / `norm_num` / `positivity` / `field_simp` / `aesop` | ✅（`wasm64` 按需） | 分别导入对应 `Mathlib.Tactic.*` 或 `Aesop` |
| `import Mathlib` / `import Mathlib.Tactic` | ⛔（预算拦截） | 全量伞形导入超过浏览器安全预算，请改为具体模块 |

## 如何复核

清单、依赖索引与分片索引三者一一对应（R2 `/cdn/` 网关与魔搭镜像同哈希）。可直接从魔搭镜像拉取 `mathlib-ondemand-index.json.zst` 复核模块数与统计：

```bash
curl -sSL \
  https://modelscope.cn/datasets/HQZMSu/lean4-assets/resolve/master/wasm-lean4/4.36.0-wasm64/mathlib-ondemand-index.json.zst |
  node -e '
    const zlib = require("node:zlib");
    const chunks = [];
    process.stdin.on("data", (c) => chunks.push(c)).on("end", () => {
      const idx = JSON.parse(zlib.zstdDecompressSync(Buffer.concat(chunks)).toString("utf8"));
      console.log({ schema: idx.schema, modules: Object.keys(idx.modules).length, stats: idx.stats });
    });
  '
```

升级 [lean4-wasm64-runtime.json](../config/lean4-wasm64-runtime.json) 中的 Mathlib 扩展清单后，请同步更新本表与站内速查表，并运行 `pnpm run verify:manifest` 与 `pnpm run verify:docs` 校验一致性。
