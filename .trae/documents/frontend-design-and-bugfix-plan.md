# 前端美术设计优化 + 前端缺陷修复规划

## Context（为什么做这件事）

用户要求：优化前端美术设计、修一批前端 bug，并从仓库开放 Issue 里挑出适合落地的部分。

调研结论（已逐条核对源码 + 线上站点 `https://criticalthinking.de5.net` 多视口审计）：

- **视觉层已经成型但存在系统性漂移**：Tailwind v4 + CSS 变量主题（`src/index.css`）体系可用，但共享按钮类只有 4 个（`src/components/ui.ts`），视图里另有约 29 处手写按钮样式；任意字号 105 处（`text-[11px]` 39、`text-[13px]` 40…）；圆角 `rounded-[9px]` / `rounded-[14px]` / `rounded-lg|xl|2xl` 混用；首页路径卡（`rounded-2xl p-6`）与特性卡（`rounded-[14px] p-5`）不一致。
- **对比度**：文字色全部 ≥4.5:1（实测），但 `--line` / `--line-strong` 对背景仅 1.20–1.83:1，而 ghost/toolbar 按钮、input、select 都用它做**交互控件边界**，不满足 WCAG 1.4.11（3:1）。
- **移动端导航**：`src/views/layout.ts:110` 的 nav 是 `overflow-x-auto` + 隐藏滚动条，390px 下 6 个入口只能横向滑动且无任何提示。
- **已定位约 30 条可复现前端缺陷**，其中 6 条高危（详见下文 PR-5…PR-10）。

预期结果：一批可独立合入、门禁全绿的 PR，先止血高危缺陷，再把视觉收敛到令牌体系。

## 开放 Issue 盘点（7 个 open）

| Issue | 是否适合本次落地 | 结论 |
| --- | --- | --- |
| #130 单测覆盖率攻坚 + 故障注入 | 部分契合 | 允许改 `src/components/lean-panel/*.ts` 等，但**禁止** `src/views/nng*.ts`、`src/nng-*.ts`、`src/i18n/*`、`vitest.config.ts`。本方案多处需要改这些文件 → 不宜挂 #130 |
| #140 四刀架构瘦身（视图壳收敛） | 不适合现在动 | 与 bug 修复/视觉改动同一批文件高度重叠，先修 bug 再重构更安全 |
| #128 27 课 + 挑战真核体检 | 不适合 | 需容器内 Lean 4.36 真核验证，属内容工程 |
| #127 / #97 多语言大包 | 不适合 | 架构级 i18n 改造 |
| #117 启动性能 | 不适合 | 需 perf-ab A/B，且属运行时链路 |
| #96 社区课程评审 | 不适合 | 需外部贡献者 |

**结论：现有 7 个 Issue 都不适合直接承载本批改动。建议新建 2 个 Issue**（见「待你决定」），PR 描述写 `Part of #<新号>`。

## 实施方案：10 个 PR（3 批）

### 第一批 · 高危缺陷止血（建议先合）

**PR-5 `fix(runtime): 恢复运行时前尊重自动启动与内存档位`**
- 问题：`src/components/lean-panel.ts:283` `if (startImmediately || extensions.shouldResumeRuntime())` 无视 `autoStart` / `memoryTier`；`src/components/lean-panel/extension-controller.ts:115-117` 只要 sessionStorage 会话 active 且导航非 reload 就 resume → `src/views/nng-level-view.ts:931-942` 的 102MB 下载确认弹窗（同意/稍后）形同虚设，lesson/challenge 的低内存与省流守门也被绕过。
- 改法：新增纯函数 `shouldAutoResumeRuntime({ resume, autoStart, memoryTier, startImmediately })`（放 `src/device.ts`），`lean-panel.ts:283` 改为 `startImmediately || shouldAutoResumeRuntime(...)`；**必须保留 `startImmediately`**（用户点击即授权）。
- 单测：`device.test.ts` 覆盖 low 档 / `autoStart=false` → false，`startImmediately=true` → true。
- CI 档：`src/components/lean-panel.ts` → app + smoke + canaryLesson + canaryChallenge。

**PR-6 `fix(lesson): 运行中重启不再把空诊断当成证明通过`**
- 问题：`src/views/lesson.ts:791` 的 `buttons` 只含 `button[data-run-index]`，失败卡片里动态生成的 `[data-role="restart-lean"]` 不在其中；`panel.restart()` → `src/components/lean-panel/session-controller.ts:433-445` → `src/lean-session.ts:177-185` `stop()` 调 `settleRun([], undefined, false)`，在途 run 以**空诊断** resolve → `lesson.ts:829-832` 渲染 `t.proofAccepted` 且 Goal 面板变「没有剩余目标」。并发 run 还共享单个 `reportProgress` 闭包，先完成者的 `.finally` 提前解锁全部按钮。
- 改法：**不要动 `src/lean-session.ts`**（属 `RUNTIME_EXACT`，会触发全量 E2E + 102MB smoke）；在 `session-controller.ts` 的 `run` 加 run 令牌，`stop/restart` 后 **reject**（新增 i18n `lesson.runAborted`，zh/en 成对）；`lesson.ts` 把 restart 按钮纳入禁用集、每次 run 独立 `reportProgress` 槽位与 runSeq，`.finally` 只解锁自身。
- 顺带低危：`lesson.ts:375` sticky Goal 面板补 `max-h-[calc(100vh-100px)] overflow-auto`（对齐 `lesson.ts:422` 左侧目录）；`src/views/lesson-goal-steps.ts:270-277` 拼 `new RegExp` 前转义关键字（当前内容不触发，但内容改版会整页/预渲染崩溃）。
- 单测：`session-controller.test.ts` 断言 stop 后在途 run reject；`lesson.test.ts` 断言重启场景不出现 `proofAccepted`、restart 按钮运行中 `disabled`；`lesson-goal-steps.test.ts` 断言含 `(`/`[` 的 hint 不抛错。
- CI 档：app + canaryLesson。

**PR-7 `fix(tower): 认证绑定楼层与文档版本并重置连击`**
- 问题（`src/views/proof-tower-ui.ts`）：`onDiagnostics`（605-616）用点击瞬间快照 `verifyingFloorId/verifyingCode`，`switchFloor`（464-472）不重置也不隐藏 `leanHostEl`（全文无 `hidden=true`），`diagnostics-view.ts` 渲染诊断时忽略 `version` → 可伪造「零诊断」认证；编译失败时 608 行直接 return，状态条永久停在「正在唤醒…」；`leanPanel` 在 `await import` 之后才赋值且无重入锁，连点会创建两个 Monaco + 两个 Worker；`paintAll`（412-419）每次重建牌组导致键盘焦点落到 body；`combo` 在切楼层/撤销时不重置；海报 `computeChallengeRank(state.played.length, floor.parSteps)`（540）传的是步数而非字符数（`src/proof-tower.test.ts:117-119` 证明按 codeChars 评级，下限 40）→ 评级恒为 S；`if (!dataUrl) return;`（548）静默失败。
- 改法：verifyToken（floorId + code + 时间戳）、`switchFloor`/`undo` 重置 token 与 `combo=0` 并隐藏 `leanHostEl`、`onDiagnostics` 仅 token 匹配才认证、补编译失败分支、`verifyPending` 重入锁、牌组改增量更新保焦点、海报 rank 传字符数、失败走 `poster.unavailable`。
- 单测：`proof-tower-ui.test.ts` 断言切楼层后旧 token 失效 / 连点只建 1 个 panel / 出牌后焦点仍在按钮；`proof-tower.test.ts` 补 chars 语义用例。
- i18n：`challenges.tower.verifyFailedStatus`（zh/en）。

**PR-8 `fix(game): 关卡重试先重置挂载并隐藏隐藏提示`**
- 问题（`src/views/nng-level-view.ts`）：943-946 加载失败重试直接 `void mountGameLevel(root, locale, slug)`，不清 `editorHost.innerHTML` 也不解绑，而监听器在 await 前已全部绑定 → 重试后 nextHint 一次 +2 条、solution/rwDir 双触发互相抵消、符号插入两个；`createLeanPanel` 的 `hasPrerendered` 复用旧 DOM 会让 `layout-controller.ts:219-225` 的 summary 监听翻倍导致下拉菜单点不开。`83-84`（与 mount 侧同表达式）`initialHintsShown = Math.max(1, …)` 使全部 hint 为 `hidden: true` 的关卡（如 `src/nng-levels-advanced-addition.ts:21-23`）直接显示第一条隐藏提示。`144-148` 通关卡片缺 `relative overflow-hidden`，而 `src/challenge-fx.ts:142` 覆盖层是 `absolute inset-0` → 礼花打到视口中心。
- 改法：重试对齐 `playground.ts:147-150` / `challenge.ts:568-573`（先重渲染再挂载，或拆成「幂等绑定 + 可重入面板创建」）；`initialHintsShown`/`shownHints` 用 `visibleHintCount`（0 则全隐藏并隐藏 nextHint 按钮）；通关卡加 `relative overflow-hidden`；`nng-level-view.ts:908` 硬编码 `rank: 'S'` 一并处理。
- 单测：新建 `nng-level-view.test.ts`（该文件目前无单测）——全 hidden hint 关卡断言 `[data-nng-hint-item="0"]` 带 `hidden`；重试后 nextHint 一次只 +1、sfx 只翻转一次；victory class 含 `relative`。

**PR-9 `fix(progress): 备份校验版本与大小并覆盖爬塔进度`**
- 问题：`src/challenge-progress.ts:67-81` 不校验 `version` 且 `replace` 整体覆盖（选错文件即可清空战绩）；`src/views/challenge-progress-ui.ts:100-116` 无文件大小上限、`localBackend.write` 吞掉 localStorage 异常后仍提示成功；备份只含 `challenge-progress:v1`，不含 `src/proof-tower.ts` 的 `proof-tower:v1`（爬塔通关/认证印章/段位）；`63-75` 与 `src/views/nng.ts:358-365` 在 `anchor.click()` 后**同步** `URL.revokeObjectURL`（与 `editor-bindings.ts:314` 的 `setTimeout(…,0)` 不一致，Firefox/Safari 可能下载失败却提示成功）；`src/components/lean-markup.ts:65-66` 在 `[data-role="editor-loading"]` 已被移除时直接 return，用户拿不到错误说明与重试入口。
- 改法：校验 `version`（不符返回 null）、>1MB 拒绝、write 失败返回 false 并提示失败、revoke 改异步、备份升 `version: 2` 并纳入爬塔进度、`showEditorLoadFailure` 缺 loading 节点时仍插卡片。
- 单测：`challenge-progress.test.ts`（版本不符返回 null）、`challenge-progress-ui.test.ts`（超大文件失败 + revoke 异步）、`lean-markup.test.ts`（无 loading 节点仍渲染重试卡）。
- i18n：`challenges.backup.importTooLarge`、`importVersionMismatch`（zh/en）。

**PR-10 `fix(challenge): 详情计时器与审判按钮状态同步`**
- 问题：`src/views/challenge.ts:511-517` HUD 计时器只在挂载/点出招卡/通关时刷新，无 `setInterval`，永远停在 00:00；`736-746`/`777-783` 出招卡与「载入参考解法」调 `panel.setCode` 后不调 `syncVerdictButtons()`（对比 752-762），verdict 题 `aria-pressed` 与编辑器内容不同步；`504` + `568-573` 重试重挂载会让 root 上的 sfx 开关监听叠加。
- 单测：`challenge.test.ts` 用 fake timers 断言 1s 后文案更新、交互断言 `aria-pressed` 与编辑器一致。
- CI 档：app + canaryChallenge。

### 第二批 · 视觉令牌化（低风险，先加令牌再分批替换）

**PR-1 `style(ui): 引入控件边框/圆角/字号令牌并扩展共享按钮类`**
- `src/index.css`：`:root` 与 `:root[data-theme='light']` 各加 `--control-border`（对 `--bg`/`--panel` ≥3:1）、`--radius-control: 9px`、`--radius-card: 14px`、`--radius-panel: 16px`；`@theme` 映射 `--color-control-border`、`--radius-*`，并加 `--text-13/15/17` 与 `@utility text-13` 兼容旧写法。
- `src/components/ui.ts`：新增 `controlBorderClass`、`cardClass`、`chipClass`（≥12px）、`iconButtonClass`；`rounded-[9px]` → `rounded-control`。
- 单测：`ui.test.ts` 断言新类含 `border-control` / `rounded-card`、`chipClass` 不含 `text-[11px]`；在测试文件内用纯函数计算对比度，断言两主题 `--control-border` ≥3:1（不新增源码模块）。
- 风险极低，revert 即回滚。

**PR-2 `style(views): 收敛手写按钮与任意字号到共享类`**
- 逐文件替换约 29 处手写 `inline-flex min-h-*` 按钮与 105 处任意字号（重点：`src/views/{home,lesson,challenge,nng,nng-level-view,nng-level-markup,proof-tower-ui,reference,privacy,layout,playground}.ts`、`src/components/lean-markup.ts`）。
- 防回归：`src/architecture-invariants.test.ts` 增加扫描断言——`src/views/**` 与 `src/components/**` 不得出现 `text-[<12px]`。
- 建议按文件拆 commit 便于回滚；必须跑 `pnpm run e2e:ui`。

### 第三批 · 语义/无障碍与窄屏导航

**PR-3 `fix(a11y): 修正标题层级、隐藏面板焦点与状态播报`**
- `home.ts:155/180`、`layout.ts:149` 的 eyebrow `h2` → `p`；`src/views/lesson.ts:458` 的 `sr-only` + `aria-hidden="true"` 容器内含 6+ 可聚焦控件（axe `aria-hidden-focus`）→ 改 `inert` 或对可聚焦元素设 `tabindex="-1"`；`nng-level-view.ts:319-320` 通关后焦点移到 `nng-next-cta`；`nng-step-feedback`/`nng-goal-status`/`nng-rule-warning` 加 `role="status"`/`role="alert"`；`src/views/nng.ts:191-194` 的 `sr-only` file input 用 `peer-focus-visible` 给出可见焦点环；`layout-controller.ts:89-113/138-164` 拖拽监听登记进 `cleanups`、补 `pointercancel`、`role="separator"` 加 `tabindex`/`aria-valuenow`/方向键。
- 单测：结构断言 + `document.activeElement` 交互断言。

**PR-4 `feat(nav): 窄屏导航改为可展开菜单`**
- `src/views/layout.ts:110` 去掉 `overflow-x-auto` + 隐藏滚动条，≤640px 改为「菜单按钮 + 折叠面板」（`aria-expanded` / `aria-controls`）。
- i18n：`nav.menu`、`nav.closeMenu`（zh/en）。
- 单测：`layout.test.ts` 断言 `[data-role="nav-toggle"]` 存在、点击翻转 `hidden`、nav 无横向滚动；必须跑 `pnpm run e2e:ui`（390 视口）。

## 依赖与并行

- PR-5…PR-10 文件互不重叠，可并行；PR-6 与 PR-8 都涉及 run 语义，`runAborted` 文案需统一。
- PR-1 → PR-2 →（PR-3 ∥ PR-4）串行。
- 建议合入顺序：PR-5 → PR-6 → PR-7 → PR-8 → PR-9 → PR-10 → PR-1 → PR-2 → PR-3 → PR-4（视觉放最后，减少与 bug 修复的 rebase 冲突）。

## 验证方式

```bash
pnpm run format:check && pnpm run lint && pnpm run typecheck && pnpm test
pnpm exec vitest run <目标测试>        # 局部快速回归
pnpm run verify:docs && pnpm run verify:manifest
pnpm run e2e:ui                        # 所有 src/ 改动都会触发 CI 的 ui 档（detect-changes: ui = build）
```

- `pnpm run e2e:ui` 覆盖 390/820/1024/1180/1440 视口，校验零运行时错误、无根文档横向溢出、h1 唯一、浮层不越界（不启动 102MB WASM）。
- 视觉改动需额外附桌面/移动、暗/亮主题截图（PR 模板「截图 / 录屏」栏）。
- 本沙箱当前**无 node_modules、未装 pnpm**（网络可达 npm registry / npmmirror）；`e2e:ui` 还需本机 Chrome（`LEAN_E2E_CHANNEL`），不可用时如实勾选未执行项。
- 严禁触碰：`.github/workflows/*`、`scripts/verify-*.mjs`、`scripts/detect-changes.mjs`、`vitest.config.ts`；不手工改 `config/perf-baseline.json` 与 `docs/OPERATIONS*.md` 的 `PERF-FACTS` 区块。

## 待你决定（不阻塞开工）

1. **Issue 关联**：建议新建 2 个 Issue —— 「前端视觉令牌化与一致性优化」（PR-1…4）与「前端缺陷修复批次」（PR-5…10）。现有 #130 的文件边界禁止改 `src/views/nng*.ts` / `src/i18n/*`，本方案无法挂靠；#140 架构瘦身建议等本批合完再动。
2. **本地门禁**：是否允许我安装 pnpm + 依赖并跑完整本地门禁（含 `e2e:ui`）？
3. **交付方式**：本沙箱无 GitHub 凭据（`gh` 未登录、API 限流），我无法建 Issue / 开 PR；默认按 `agent/*` 分支本地提交，并给出建议 PR 标题与描述。
