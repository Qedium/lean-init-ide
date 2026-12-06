# 公理化实数教学模块（Axiomatic ℝ）

**何时读我**：想在 wasm32 默认运行时里零额外下载地讲「完备有序域、绝对值、上确界、ε-δ 极限」，或想确认教学版 `ℝ` 与 Mathlib 真实数构造边界时阅读。
**单一事实来源**：模块源码见 `lean/AxiomaticReal.lean`；运行时体积与 wasm64 Mathlib 4 闭包开销见 [MATHLIB-SUBSET](MATHLIB-SUBSET.md)。
**维护边界**：本模块只依赖 Lean 4.36.0 `Init`，不进入站点前端构建，也不是 Mathlib 替代品；编译 `.olean` 与资产发布属于 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)。

简体中文 | [English](AXIOMATIC-REAL.en.md)

## 为什么需要它

`Mathlib.Data.Real.Basic` 用有理数柯西序列构造 `ℝ`，传递依赖极重：在实验性 wasm64 的全量
Mathlib 4（`mathlib-full`）按需加载下，仅 `Mathlib.Data.Real.Basic` 的传递闭包就包含 **814 个模块 / 618 MiB 解压（约 418 MiB 压缩分片）**，且需先挂载约 335 MiB 的 `Std` 包；
而中学与大一高数真正需要的只是「`ℝ` 是完备有序域」这一层公理。

教学版把构造细节整体抽象掉，只保留：

- 基础运算：`+`、`-`、`*`、`/`、`⁻¹`、`0`、`1`；
- 序与绝对值：`<`、`≤`、`|·|`（源码中写作 `abs`）；
- 完备性：`sSup` 与「上确界是最小上界」两条公理；
- 阿基米德性质与倒数形式；
- 一组 `simp` 引理、三角不等式与 ε-δ 极限模板。

因为它只依赖 `Init`，wasm32 默认运行时不必额外挂载 Std / Batteries / Mathlib，
打开编辑器即可开始讲分析课。

## 模块结构

| 分组 | 内容 |
| --- | --- |
| 载体 | `Real`、`add` / `neg` / `mul` / `inv` / `sub` / `div`、`zero` / `one`、`abs`、`lt` / `le`、`sSup`、`natCast` |
| 域公理 | 交换、结合、单位元、加法逆元、分配律、`mul_inv_cancel`、`zero_ne_one` |
| 序公理 | 自反、传递、反对称、三歧性、加法保序、正数乘积为正、`0 < 1` |
| 绝对值 | `abs_nonneg`、`abs_of_nonneg`、`abs_of_neg`、`abs_add`、`abs_le` 等 |
| 完备性 | `sSup_upper`、`sSup_least` |
| 阿基米德 | `archimedean`、`exists_inv_lt_of_pos` |
| 极限 | `TendsTo` 的 ε-δ 定义、`tendsTo_const`、`tendsTo_id`、加法/常数倍模板 |

## 使用方式

把 `lean/AxiomaticReal.lean` 放进 Lean 搜索路径后：

```lean
import AxiomaticReal
open Qedium.Real

-- 域公理直接可用的 simp 引理
example (x : ℝ) : x + 0 = x := add_zero x
example (x : ℝ) : x - x = 0 := sub_self x
example (x : ℝ) : abs (-x) = abs x := abs_neg x

-- 完备性：上确界是最小上界
example (p : ℝ → Prop) (b : ℝ) (hb : ∀ x, p x → x ≤ b) : sSup p ≤ b :=
  sSup_least hb

-- ε-δ：常函数极限
example (c a : ℝ) : TendsTo (fun _ => c) a c := tendsTo_const c a
```

> `|x|` 在 Lean 里的通用绝对值记号依赖具体类型的 `abs` 展开；本模块统一提供
> `abs x`，教学时建议直接写 `abs x`，或按需为 `ℝ` 增加局部记号。

## 与 Mathlib 的边界

| 能力 | 教学版 `ℝ` | `Mathlib.Data.Real.Basic` |
| --- | --- | --- |
| 完备有序域公理 | ✅ 直接公理化 | ✅ 从柯西序列证明 |
| 构造细节（柯西序列、商、截断） | ❌ 刻意省略 | ✅ |
| `simp` / 三角不等式 / ε-δ 模板 | ✅ 教学所需最小集 | ✅ 完整分析库 |
| 额外下载 | 0（只依赖 `Init`） | wasm64 下约 418 MiB 分片（另需约 335 MiB `Std`） |
| 适用场景 | 中学 / 大一高数、极限入门 | 完整数学形式化 |

教学版里的 `axiom` 是**教学假设**，不是从更小公理集推导出的定理；它适合讲清
「完备有序域能推出什么」，不适合作为科研或工业形式化的基础。

## 兼容性

- 目标版本：Lean **4.36.0**（与站点 wasm32 / wasm64 运行时一致）。
- 仅依赖 `Init`；不引入 Mathlib 幽灵战术（`ring`、`linarith`、`norm_num` 等）。
- 若要在浏览器里直接 `import`，需要在 [Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm)
  的 wasm32 资产树中编译并发布对应 `.olean`；本仓库只维护源码与教学文档。
