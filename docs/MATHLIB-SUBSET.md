# Mathlib 教学子集支持表（Wasm 64 运行时）

**何时读我**：想知道浏览器里 wasm64 运行时加载的「Mathlib 教学子集」到底带了什么、能 `import` 什么、哪些常用战术和数学库不可用时阅读。
**单一事实来源**：本表快照自 [lean4-wasm64-runtime.json](../config/lean4-wasm64-runtime.json) 指向的 `lean-mathlib-64.index.json`，对应 `cacheKey: w64-eabd1224` / Lean 4.36.0。
**维护边界**：只描述实验性 wasm64 的 Mathlib 扩展包；wasm32、完整 Mathlib 与本地 Lake 项目不在范围内。

简体中文 | [English](MATHLIB-SUBSET.en.md)

## 先说结论

- 该扩展只在**实验性 wasm64** 运行时可手动加载；wasm32 没有 Mathlib 扩展包。
- 它是 **189 个 `.olean` 的构建依赖闭包**，不是完整 Mathlib，也不是拿来直接做数学的 Mathlib。
- 没有 `import Mathlib`、`import Mathlib.Tactic` 这类伞形入口；必须按具体模块导入。
- 可用的是**基础定义 + 战术基础设施 + 元编程工具**：例如 `Set` 类型、`Order` 基础引理、`simp_rw`、`gcongr`、`congr!`、`convert`、`split_ifs`、`simps`。
- 不可用的是**绝大多数数学内容**和常用自动化战术：`ring`、`ring_nf`、`linarith`、`nlinarith`、`norm_num`、`positivity`、`field_simp`、`aesop`、`exact_mod_cast`、`polyrith`，以及 `Nat.Prime`、`Even` / `Odd` 等 Mathlib 名字。
- 使用成本：Mathlib 包约 **33.2 MiB 下载 / 182.2 MiB 解压**，但依赖 Std 包（约 334.6 MiB 下载 / 1.72 GiB 解压），两者合计约 **368 MiB 下载 / 1.90 GiB 内存**。

> `omega`、`grind`、`simp`、`decide`、`rw` 来自 Init，不属于这个子集，也不需要加载 Mathlib。

## 按需加载引擎与内存护栏

- **零首屏影响**：Mathlib 在编辑器「库」下拉菜单中默认关闭，不会预下载任何 Mathlib 资产，不影响首页、自然数游戏或标准 `Init` / `Std` / `Batteries` 的启动速度。
- **一键入口与 Quick-Fix**：在默认 `wasm32` 模式下，库菜单底部提供「Mathlib（wasm64 · 按需）」入口；输入 `import Mathlib.*` 出现缺库报错时，诊断面板也会直接提供一键启用按钮，自动切到实验性 `wasm64` 并挂载当前可用的 Mathlib 扩展。
- **按 `import` 闭包分片加载（schema = 1）**：`src/mathlib-on-demand.ts` 兼容上游 `Qedium/lean4-wasm` 的 `mathlib-loader.mjs` 协议（`schema = 1`）。当清单元数据声明 `mode: "on-demand"` 与 `depIndexAsset` 时，运行时只解析用户代码顶部的 `import` 依赖闭包，仅下载并 OPFS 持久化对应分片，同时自动裁剪 `PackIndex` 供 Worker 0 字节懒挂载。
- **多层内存防爆保护**：
  - **伞形导入拦截**：在启动或编辑前直接拦截 `import Mathlib` / `import Mathlib.Tactic`，提示改为具体模块导入；
  - **事前设备档位预算**：下载/解压前即用 239 KiB 索引计算精确闭包模块数与解压体积，按移动端（`low`，≤ 300 MiB）与桌面端（`standard`，≤ 1,200 MiB）档位拦截超标导入并指出最重模块，同时检查浏览器剩余存储空间；
  - **防 MEMFS 残留堆积**：用户切换或移除 Mathlib `import` 时，自动重建 Worker 清空旧 MEMFS 挂载并保留 OPFS 磁盘缓存（不依赖 Chromium 专属 `measureUserAgentSpecificMemory()`）；
  - **90% 硬限归因停机**：挂载 Mathlib 时自动将预警 / 软回收 / 硬限阈值收紧至 `75% / 83% / 90%`，触达硬限时归因提示最重 `import` 并展示带「释放扩展库并重启」按钮的恢复横幅。
- **当前 R2 资产状态**：生产 R2 目前已上线 189 模块教学子集（`mathlib`）；`Qedium/lean4-wasm` 已构建完成的 `mathlib-core-tactics` 与 `mathlib-full`（10,035 模块）归档在发布到 R2 并登记到 [lean4-wasm64-runtime.json](../config/lean4-wasm64-runtime.json) 后，即可直接自动启用全量按需分片加载，无需再改前端逻辑。

## 支持矩阵

| 范围 | 数量 | 已包含（可 `import`） | 未包含 |
| --- | --- | --- | --- |
| 基础定义 | 19 | `Mathlib.Data.Set.Defs`、`Mathlib.Data.Subtype`、`Mathlib.Order.Basic`、`Mathlib.Logic.Function.Basic`、`Mathlib.Basic.*` | `Mathlib.Algebra.*`、`Mathlib.Analysis.*`、`Mathlib.Topology.*`、`Mathlib.NumberTheory.*`、`Mathlib.Combinatorics.*` 等完整数学库 |
| 战术基础设施 | 61 | `simp_rw`、`gcongr`、`congr!`、`convert`、`split_ifs`、`@[simps]`、`inhabit`、`extract_goal`、`hint`、`to_dual`、linter 与 `translate` 工具 | `ring`、`linarith`、`nlinarith`、`norm_num`、`positivity`、`field_simp`、`aesop`、`exact_mod_cast` |
| 元编程与工具 | 29 | `Mathlib.Lean.Expr.Basic`、`Mathlib.Lean.Meta.Simp`、`Mathlib.Lean.PrettyPrinter.Delaborator`、`Mathlib.Util.CodeActions`、`Qq.*` | 完整 Mathlib 元编程 / 战术生态 |
| Batteries 子集 | 35 | `Batteries.Data.Except`、`Batteries.Data.MLList.Basic`、`Batteries.Tactic.Trans`、`Batteries.Tactic.Lint.*` | 完整 Batteries；wasm64 没有独立的 Batteries 扩展包 |
| 构建工具闭包 | 45 | `ImportGraph.*`、`LeanExport.*`、`LakeMain`、`Leanc`、`LeanIR`、`LeanChecker` | 不面向用户代码，随 Mathlib 包带入 |
| 装载条件 | — | wasm64 + Std + Mathlib | wasm32；`import Mathlib`；`import Mathlib.Tactic` |

## Wasm 64 运行时可用战术与命令

| 名字 | 所在模块 |
| --- | --- |
| `simp_rw` | `Mathlib.Tactic.SimpRw` |
| `gcongr` | `Mathlib.Tactic.GCongr` |
| `congr!` | `Mathlib.Tactic.CongrExclamation` |
| `convert` / `convert!` | `Mathlib.Tactic.Convert` |
| `split_ifs` | `Mathlib.Tactic.SplitIfs` |
| `@[simps]` | `Mathlib.Tactic.Simps` |
| `inhabit` | `Mathlib.Tactic.Inhabit` |
| `extract_goal` | `Mathlib.Tactic.ExtractGoal` |
| `hint` | `Mathlib.Tactic.Hint` |
| `to_dual` 属性 | `Mathlib.Tactic.ToDual` |
| `Type*` / `Sort*` | `Mathlib.Tactic.TypeStar` |
| `lemma` 命令 | `Mathlib.Tactic.Lemma` |
| `push` 属性 | `Mathlib.Tactic.Push.Attr` |
| `⊆` / `⊂` / `⊇` / `⊃` / `∪` / `∩` 等集合记法 | `Mathlib.Tactic.SetNotationForOrder` |

### Wasm 64 运行时未提供的常用战术

以下战术在完整 Mathlib 或其它扩展里，但**不随 Wasm 64 的 Mathlib 教学子集提供**：

```text
ring
ring_nf
linarith
nlinarith
norm_num
positivity
field_simp
aesop
exact_mod_cast
polyrith
```

`omega`、`grind`、`simp`、`decide`、`rw` 来自 Init，不属于 Wasm 64 Mathlib 子集，也不需要加载 Mathlib。

## 课程里的 Mathlib 名字：子集内能不能用

| 名字 | 子集内 | 说明 |
| --- | --- | --- |
| `Set` | ✅ | `Mathlib.Data.Set.Defs` 提供类型与基本实例；集合引理大多没有 |
| `Function.Injective` | ✅ | 随 Lean / Std 与 `Mathlib.Logic.Function.*` 提供 |
| `Order` 基础引理 | ✅ | `Mathlib.Order.Basic` 提供一部分 |
| `List.Perm` | ✅ | Lean 核心 `Init` 自带，不依赖 Mathlib 子集 |
| `Nat.gcd_dvd_left` / `Nat.dvd_gcd` | ✅ | Lean 核心 `Init` 自带，不依赖 Mathlib 子集 |
| `Nat.Prime` | ❌ | 需要完整 Mathlib 的 `Mathlib.Data.Nat.Prime.*` |
| `Even` / `Odd` | ❌ | `Mathlib.Algebra.Parity` 未包含 |
| `ring` / `linarith` / `norm_num` | ❌ | 常用自动化战术未包含 |

`List.Perm` 与 `Nat.gcd_dvd_left` 来自 Init，即使不加载 Mathlib 也能用；真正需要完整 Mathlib 的是 `Nat.Prime`、`Even` / `Odd` 这类名字。

## 完整模块清单（189 个 `.olean`）

### Mathlib 基础定义（19）

```text
Mathlib.Basic.ExistsUnique
Mathlib.Basic.IsEmpty.Defs
Mathlib.Basic.Logic.Basic
Mathlib.Basic.Nonempty
Mathlib.Basic.Nontrivial.Defs
Mathlib.Data.Nat.Notation
Mathlib.Data.Ordering.Basic
Mathlib.Data.Set.Defs
Mathlib.Data.String.Defs
Mathlib.Data.Subtype
Mathlib.Init
Mathlib.Logic.Function.Basic
Mathlib.Logic.Function.Defs
Mathlib.Order.Basic
Mathlib.Order.Defs.LinearOrder
Mathlib.Order.Defs.PartialOrder
Mathlib.Order.Defs.Prop
Mathlib.Order.Defs.Unbundled
Mathlib.Order.Notation
```

### Mathlib 战术基础设施（61）

```text
Mathlib.Tactic.AdaptationNote
Mathlib.Tactic.Attr.Register
Mathlib.Tactic.Basic
Mathlib.Tactic.CongrExclamation
Mathlib.Tactic.Convert
Mathlib.Tactic.Core
Mathlib.Tactic.DeclarationNames
Mathlib.Tactic.Eqns
Mathlib.Tactic.ExtendDoc
Mathlib.Tactic.ExtractGoal
Mathlib.Tactic.FastInstance
Mathlib.Tactic.GCongr
Mathlib.Tactic.GCongr.Core
Mathlib.Tactic.GCongr.ForwardAttr
Mathlib.Tactic.Hint
Mathlib.Tactic.Inhabit
Mathlib.Tactic.Lemma
Mathlib.Tactic.Linter.DeclType
Mathlib.Tactic.Linter.DeprecatedSyntaxLinter
Mathlib.Tactic.Linter.DirectoryDependency
Mathlib.Tactic.Linter.DocPrime
Mathlib.Tactic.Linter.DocString
Mathlib.Tactic.Linter.EmptyLine
Mathlib.Tactic.Linter.FlexibleLinter
Mathlib.Tactic.Linter.HashCommandLinter
Mathlib.Tactic.Linter.HaveILetI
Mathlib.Tactic.Linter.Header
Mathlib.Tactic.Linter.InternalConstructor
Mathlib.Tactic.Linter.Lint
Mathlib.Tactic.Linter.Multigoal
Mathlib.Tactic.Linter.OverlappingInstances
Mathlib.Tactic.Linter.PrivateModule
Mathlib.Tactic.Linter.Style
Mathlib.Tactic.Linter.SyntaxBased
Mathlib.Tactic.Linter.TacticDocumentation
Mathlib.Tactic.Linter.UnusedInstancesInType
Mathlib.Tactic.Linter.UnusedTactic
Mathlib.Tactic.Linter.Whitespace
Mathlib.Tactic.MinImports
Mathlib.Tactic.PPWithUniv
Mathlib.Tactic.Push.Attr
Mathlib.Tactic.Relation.Rfl
Mathlib.Tactic.SetNotationForOrder
Mathlib.Tactic.SimpRw
Mathlib.Tactic.Simps
Mathlib.Tactic.Simps.Basic
Mathlib.Tactic.Simps.NotationClass
Mathlib.Tactic.SplitIfs
Mathlib.Tactic.Spread
Mathlib.Tactic.TacticAnalysis
Mathlib.Tactic.TacticAnalysis.Declarations
Mathlib.Tactic.ToDual
Mathlib.Tactic.Translate.Attributes
Mathlib.Tactic.Translate.Core
Mathlib.Tactic.Translate.Expr
Mathlib.Tactic.Translate.GuessName
Mathlib.Tactic.Translate.Reorder
Mathlib.Tactic.Translate.TagUnfoldBoundary
Mathlib.Tactic.Translate.ToDual
Mathlib.Tactic.Translate.UnfoldBoundary
Mathlib.Tactic.TypeStar
```

### Mathlib 元编程辅助（10）

```text
Mathlib.Lean.ContextInfo
Mathlib.Lean.Elab.InfoTree
Mathlib.Lean.Elab.Tactic.Meta
Mathlib.Lean.Environment
Mathlib.Lean.Expr.Basic
Mathlib.Lean.Linter
Mathlib.Lean.Meta.CongrTheorems
Mathlib.Lean.Meta.Simp
Mathlib.Lean.Name
Mathlib.Lean.PrettyPrinter.Delaborator
```

### Mathlib 工具（5）

```text
Mathlib.Util.AddRelatedDecl
Mathlib.Util.CodeActions
Mathlib.Util.CodeActions.BinderPlicity
Mathlib.Util.ParseCommand
Mathlib.Util.VersoRoles
```

### Batteries 子集（35）

```text
Batteries.Classes.Order
Batteries.CodeAction.Deprecated
Batteries.Control.AlternativeMonad
Batteries.Control.Lemmas
Batteries.Control.Nondet.Basic
Batteries.Data.Except
Batteries.Data.MLList.Basic
Batteries.Lean.AttributeExtra
Batteries.Lean.Except
Batteries.Lean.Expr
Batteries.Lean.Meta.Inaccessible
Batteries.Lean.NameMapAttribute
Batteries.Lean.Position
Batteries.Lean.TagAttribute
Batteries.Linter
Batteries.Linter.UnnecessarySeqFocus
Batteries.Linter.UnreachableTactic
Batteries.Logic
Batteries.Tactic.Alias
Batteries.Tactic.Basic
Batteries.Tactic.Exact
Batteries.Tactic.HelpCmd
Batteries.Tactic.Init
Batteries.Tactic.Lint
Batteries.Tactic.Lint.Basic
Batteries.Tactic.Lint.Frontend
Batteries.Tactic.Lint.Misc
Batteries.Tactic.Lint.Simp
Batteries.Tactic.Lint.TypeClass
Batteries.Tactic.SeqFocus
Batteries.Tactic.Trans
Batteries.Tactic.Unreachable
Batteries.Util.ExtendedBinder
Batteries.Util.LibraryNote
Batteries.Util.ProofWanted
```

### Qq（14）

```text
Qq
Qq.AssertInstancesCommute
Qq.Commands
Qq.Delab
Qq.ForLean.Do
Qq.ForLean.ReduceEval
Qq.ForLean.ToExpr
Qq.Macro
Qq.Match
Qq.MatchImpl
Qq.MetaM
Qq.Simp
Qq.SortLocalDecls
Qq.Typ
```

### 构建工具闭包（45）

```text
ImportGraph.Graph.TransitiveClosure
ImportGraph.Imports.FromSource
ImportGraph.Imports.ImportGraph
ImportGraph.Imports.Pretty
ImportGraph.Imports.Redundant
ImportGraph.Imports.RequiredModules
ImportGraph.Lean.EnvExtension
ImportGraph.Lean.Environment
ImportGraph.Lean.Json
ImportGraph.Lean.List
ImportGraph.Lean.MessageData
ImportGraph.Lean.PHashSet
ImportGraph.Lean.Syntax
ImportGraph.Shake.Algebra
ImportGraph.Shake.Basic
ImportGraph.Shake.Core
ImportGraph.Shake.DeclNeeds
ImportGraph.Shake.EnvExtension
ImportGraph.Shake.Environment
ImportGraph.Shake.Workspace
ImportGraph.Tools
ImportGraph.Tools.FindHome
ImportGraph.Tools.ImportDiff
ImportGraph.Tools.MinImports
ImportGraph.Tools.NormImports
ImportGraph.Tools.RedundantImports
ImportGraph.Tools.ShowImports
ImportGraph.Util.Modules
ImportGraph.Widget.Collapsible
ImportGraph.Widget.Copy
ImportGraph.Widget.GoToModule
ImportGraph.WorkspaceModel.Base
ImportGraph.WorkspaceModel.Build
ImportGraph.WorkspaceModel.Model
ImportGraph.WorkspaceModel.Summary
ImportGraph.WorkspaceModel.Summary.Cache
ImportGraph.WorkspaceModel.Summary.Core
ImportGraph.WorkspaceModel.Summary.Get
LakeMain
LeanChecker
LeanExport
LeanExport.Basic
LeanExport.Parse
LeanIR
Leanc
```

## 如何复核

索引文件与运行时清单一一对应。下载索引后统计 `.olean` 即可复现本表：

```bash
curl -sSL \
  https://github.com/Qedium/lean4-wasm/releases/download/runtime-v4.36.0-wasm64/lean-mathlib-64.index.json |
  node -e '
    let raw = "";
    process.stdin.on("data", (chunk) => (raw += chunk)).on("end", () => {
      const files = JSON.parse(raw).files.map((item) => item.path);
      const modules = files.filter((path) => path.endsWith(".olean")).sort();
      console.log(`${modules.length} modules`);
      console.log(modules.join("\n"));
    });
  '
```

升级 [lean4-wasm64-runtime.json](../config/lean4-wasm64-runtime.json) 的 `cacheKey` 后，需要重新生成并同步本表与速查表页面的支持矩阵。
