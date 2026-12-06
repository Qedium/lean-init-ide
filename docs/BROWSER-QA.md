**何时读我**：发版前、Show HN / 外部宣发前，或重大前端交互改版后，需要派浏览器 Agent 执行端到端人工视角验收时阅读。
**单一事实来源**：自动化无 WASM UI 契约见 [e2e-ui.mjs](../scripts/e2e-ui.mjs)，游戏与课程真核路由见 [nng.ts](../src/views/nng.ts) 与 [lesson-catalog.ts](../src/i18n/lesson-catalog.ts)。
**维护边界**：只记录浏览器 Agent 可直接执行的 QA 验收清单、关键断言与报告格式；不复制架构原理与 CI 工作流细节（见 [ARCHITECTURE](ARCHITECTURE.md) 与 [CI](CI.md)）。

简体中文 | [English](BROWSER-QA.en.md)

# 浏览器 Agent QA 验收清单

本清单面向浏览器自动化 Agent（如 Playwright / 内置 Browser Agent），用于模拟真实首次访问者与 Show HN 读者，对线上站点（`https://criticalthinking.de5.net`）或本地同源网关（`pnpm run gateway` + `pnpm run dev`）执行一轮结构化端到端验收。

## 0. 全局前置断言（贯穿全流程）

在整个浏览与点击过程中持续监听浏览器控制台与页面错误：

- [ ] **零运行时报错**：`console.error` 为 0，无未捕获 `pageerror` / `unhandledrejection`。
- [ ] **跨源隔离就绪**：`window.crossOriginIsolated === true` 且 `typeof SharedArrayBuffer === 'function'`。
- [ ] **双语切换一致**：顶部语言切换在 `/zh/...` 与 `/en/...` 之间平滑切换，无未翻译键名（如 `nng.xxx`）、无乱码、无水平溢出。
- [ ] **双视口布局整洁**：桌面端（`1440×900`）与移动端（`390×844`）均无元素遮挡、裁切或明显布局抖动（CLS）。

---

## 1. 首页与零下载首屏体验（`/`、`/zh/`、`/en/`）

- [ ] 打开首页，无需等待 102 MiB 运行时即可在 5 秒内看到零下载交互式 `⊢` 证明推演演示。
- [ ] 点击导航入口可正常进入「课程 / Learn」、「证明游戏 / Proof Games（NNG4）」、「趣味挑战 / Challenges」与「编辑器 / Playground」。
- [ ] 切换英文 `/en/` 与简体中文 `/zh/`，核心文案、CTA 按钮与页脚链接全部准确切换。

---

## 2. 1-2-3 级游戏大厅（`/zh/nng`、`/en/nng`）

- [ ] **第 1 级（游戏切换栏）**：顶部可清晰切换 **Natural Number Game (NNG4)**、**集合论游戏（Set Theory）** 与 **逻辑游戏（Logic）**。
- [ ] **第 2 级（世界目录）**：左侧/横向世界目录展示各世界名称与通关进度条，点击切换世界响应即时。
- [ ] **第 3 级（单世界关卡网格）**：主区仅聚焦展示当前选中世界的关卡卡片（无 16 个世界一次性堆叠的视觉墙），点击任意关卡可进入独立关卡页。

---

## 3. NNG4 核心关卡通关、防呆交互与真核校验

建议实测至少 3 个代表关卡：**Tutorial World Level 1**（`rfl`）、**Level 2**（`rw [h]`）以及 **Multiplication World `mul_one`**（验证零假绿勾与诊断闭环）：

- [ ] **小白自然语言 Goal 模式**：默认开启人类可读的自然语言目标解释，下方柔和展示原始 Lean `⊢` 语法；点击开关可在「自然语言 / 原始 Lean」间即时切换。
- [ ] **紧凑分组策略/定理胶囊（防呆设计）**：点击任意策略或已解锁定理胶囊，只展开内联快速使用指南（签名 + 2~3 条示例 +「填入输入框 / 立即执行」按钮），**绝不**一点胶囊就盲目提交执行。
- [ ] **步骤输入自动补全**：在步骤输入框键入 `rw`、`zero`、`mul` 等前缀，下拉补全按前缀优先给出候选策略/引理，点击或回车可填入。
- [ ] **步骤时间轴（Step Tabs）与撤销/回退**：每执行一步顶部新增 `✓ 1: ...` 标签；点击历史步骤可查看当时的 `⊢` 状态，支持回退（Undo）与跳回最新步骤。
- [ ] **真 Lean 4.36.0 错误拦截（拒绝假绿勾）**：故意提交一条错误策略（如在目标不匹配时执行 `rw [h]`），页面必须显示真实红色 Lean 错误诊断，**不得**出现空白 `⊢` 或假绿色 `✓`。
- [ ] **零提示洁净度**：无提示（`hints: []`）关卡不渲染空的提示折叠盒。
- [ ] **唯一通关胜利卡片（回归校验）**：证明完成（`no goals`）后，出招区内**只渲染唯一一张**绿色通关卡片（含「进入下一关 → / 返回世界地图」与「再玩一次」），**严禁**上下同时出现两张重复的绿色通关卡片；点击「进入下一关 →」顺畅跳转，点击「再玩一次」可 cleanly 解锁重玩。

---

## 4. 集合论游戏 & 逻辑游戏抽检

- [ ] 从游戏大厅切换到 **Set Theory Game**，进入第 1 关，确认目标显示正常、提交正确策略可通过且零 `console.error`。
- [ ] 切换到 **Logic Game**，进入第 1 关，确认目标显示正常、提交正确策略可通过且零 `console.error`。

---

## 5. 交互课程、Proof Arcade 与 Playground 抽检

- [ ] 打开第 1 课 `/zh/learn/what-is-lean`（及 `/en/learn/what-is-lean`）：免下载状态下右侧 Goal 步骤面板可正常逐步推演；启动 Lean 后点击运行代码块返回有效诊断且无报错。
- [ ] 打开 `/zh/challenges`：四个主题区（自由竞技场 / 真假审判庭 / 契约漏洞猎人 / 人类未解猜想厅）均正常渲染，进入任意一题可点击出招卡或跳转 Playground。
- [ ] 打开 `/zh/playground`：编辑器、Unicode 符号条与分享链接按钮可用，无报错。

---

## 6. 人类玩家视角 UX 体验评审与客观 Web UI 友好度基线

**角色要求**：浏览器 Agent 不能只做“点通就算过”的功能巡检，必须把自己当成**第一次从 Show HN / 抖音点进来的零基础玩家**，真实试玩并主动揪出任何不直观、卡顿、冗余、文案生硬、误触或布局失衡的地方，给出可执行修改建议。

为避免主观拍脑袋，请严格依据以下 **7 项客观 Web UI 人类友好度维度**（基于 Nielsen 可用性启发式原则与 WCAG AA 基础可读性），结合真实交互截图逐项打分（`1–5` 分；任一项 `< 4` 分必须附具体截图与修改建议）：

| # | 评审维度 | 参考标准 | 客观核验要点 |
| --- | --- | --- | --- |
| U1 | **系统状态可见性** | Nielsen #1 | 运行时下载、LSP 握手、策略执行中、通关/报错状态是否 1 秒内清晰可见，无“点完没反应”的黑箱等待 |
| U2 | **新手 10 秒可理解度** | Nielsen #2 | 零基础玩家首屏 10 秒内能否看懂「这里要证什么」「第一步该点哪里」，自然语言 Goal 是否真的说人话 |
| U3 | **防错与撤销容错** | Nielsen #3 / #5 | 点策略胶囊是否只展示指南而不误提交；输错策略是否给出清晰红字反馈；Undo / 回退历史 / 再玩一次是否随时可撤回 |
| U4 | **减少记忆负担** | Nielsen #6 | 策略签名、示例、自动补全、Unicode 符号条是否在手边可见，无需用户死记 Lean 语法或切出查手册 |
| U5 | **视觉层级与信息密度** | Nielsen #8 | 单屏视觉焦点是否唯一（如大厅 1-2-3 级聚焦、通关区仅唯一一张绿卡），无重复卡片、无空壳组件、无 16 个世界堆墙 |
| U6 | **对比度与排版可读性** | WCAG 2.1 AA | 正文、代码、绿/红状态提示在当前主题下对比度清晰，行高/字距舒适，无中英文混排生硬或截断 |
| U7 | **桌面与移动端适配** | Responsive | `1440×900` 与 `390×844` 下触控目标易点（不拥挤）、无横向滚动条、无按钮被裁切或遮挡 |

---

## 7. 浏览器 Agent 交付报告模板

验收完成后，必须按以下结构同时输出 **功能 Bug 清单 + 客观 UX 评分与优化建议**（附真实截图路径）：

```markdown
### Browser QA Verdict: PASS / FAIL
- Target URL & Viewports: https://criticalthinking.de5.net (1440x900 + 390x844)
- Console Errors / Page Errors: 0
- Cross-Origin Isolated: true

#### A. Functional Checklist
- [PASS/FAIL] 1. Landing & ZH/EN switch
- [PASS/FAIL] 2. 1-2-3 Game Hub (NNG4 / Set Theory / Logic)
- [PASS/FAIL] 3. NNG4 playthrough (NL Goal, pill guide, autocomplete, Undo, real error, single victory card)
- [PASS/FAIL] 4. Set Theory & Logic spot check
- [PASS/FAIL] 5. Lessons, Proof Arcade & Playground spot check

#### B. Web UI Human-Friendliness Scorecard (1–5, Nielsen + WCAG AA)
- U1 System Status Visibility: X/5 — <observation>
- U2 10-Second Beginner Clarity: X/5 — <observation>
- U3 Error Prevention & Undo: X/5 — <observation>
- U4 Recognition Over Recall: X/5 — <observation>
- U5 Visual Hierarchy & Density: X/5 — <observation>
- U6 Contrast & Typography (WCAG AA): X/5 — <observation>
- U7 Desktop & Mobile Fit: X/5 — <observation>

#### C. Bug List (Must Fix Before Launch)
- <none or exact repro steps + screenshot paths>

#### D. Actionable UX Polish Suggestions (First-Time Player Perspective)
- <concrete, prioritized suggestions with affected view & expected UX gain>
```
