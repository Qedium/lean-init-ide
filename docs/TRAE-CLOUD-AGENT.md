**何时读我**：在 Trae 云端容器执行自动化连续领单、处理 `agent:ready` 队列或排查云端沙箱门禁边界时阅读。
**单一事实来源**：仓库硬红线见 [AGENTS.md](../AGENTS.md)，本地门禁与保护路径清单见 [.github/trae-hook-guard.json](../.github/trae-hook-guard.json)。
**维护边界**：只承载 Trae 云端连续领单与自律执行规范，不复制 `AGENTS.md` 中的八条红线、SSOT 索引或课程细节。

简体中文 | [English](TRAE-CLOUD-AGENT.en.md)

# Trae 云端 Agent 连续领单执行指南

Trae 云端容器开局会自动加载根目录 [AGENTS.md](../AGENTS.md)，但**不会执行本地桌面端可选的钩子脚本**。云端任务依赖本指南自律执行，并由 GitHub Actions CI、防篡改检查与 `pr-governance` 兜底。

## 1. 连续领单队列（GOV-01 §7）

1. **每单开工前先同步基线**：执行 `git fetch origin main`，从最新 `origin/main` 切出独立分支（使用组织自动合并白名单前缀：`fix/<topic>`、`feat/<topic>`、`docs/<topic>`、`chore/<topic>`、`refactor/<topic>`、`perf/<topic>`、`test/<topic>`，**严禁使用 `agent/` 前缀**，否则 `auto-merge` 会跳过），严禁在旧分支上叠加第二单。
2. **先查队列再认领**：用 `gh issue list` / `gh issue view` 检查目标 Issue；遇到以下情况**必须自动跳过**：
   - 带 `status:deferred` 标签；
   - 已有开放中的关联 PR；
   - 已有其他车道正在进行的 `status:in-progress` 认领；
   - 带 `review:deep`、`impact:tcb`、`human:architecture`、`needs-human-review` 等人工门禁标签，或需改动受防篡改保护路径且未获维护者明确授权。
3. **认领与范围锁**：认领单子时同步打上车道标签（`lane:agent-1..4`）与 `status:in-progress`；严格遵守 **1 Issue = 1 分支 = 1 PR**，严禁直推 `main`，严禁创建根目录 `TODO.md`。

## 2. 本地轻门禁与提 PR 规范

1. **提 PR 前必跑本地轻门禁**：
   ```bash
   pnpm run format:check && pnpm run lint && pnpm run typecheck && pnpm run verify:docs
   ```
   并运行受影响模块的目标单测（零 swap 环境限制 `--maxWorkers=2 --no-coverage`）；重型 E2E 与全量覆盖率交由 CI 执行。
2. **双语 PR 格式**：
   - 英文单范围 Conventional Commits 标题（不要出现逗号或 `*`）；
   - 正文顶部放 `<details><summary>简体中文</summary>...</details>`，其后紧跟英文 `## Summary`、`Closes #<N>` 与勾选完成的 `## Verification` 复选框 `- [x]`。
3. **先开 Draft PR，绿灯再转 Ready（Draft-PR-First）**：
   - 默认先用 `gh pr create --draft` 提交草稿 PR（涉及 E2E、跨模块改动或云端沙箱无法本地跑完的重型测试时**必须**先开 Draft）；
   - 在 Draft 状态下让 GitHub Actions 跑完远端 CI，并用 `gh pr checks` 跟踪结果：若 CI 报红，直接在当前草稿分支就地修复并追加提交，避免对外暴露红灯 PR、误触自动合并或被 `ci-refresh-open-prs` 反复刷新；
   - 待必需 CI 检查全绿且无人工阻塞标签后，再执行 `gh pr ready`，并在仓库允许时启用 `gh pr merge --auto --squash`；若需人工审阅或卡在门禁，保持 Draft 并在汇报中说明原因。

## 3. 连续推进与停机条件

- **不要干完一单就停机**：当前 Draft PR 创建完成、本地门禁全绿且工作区干净后，若远端 CI 耗时较长，不要原地空等阻塞整条队列——立即切回最新 `origin/main` 认领下一张可用 Issue（除非用户本轮明确要求「单单停机」）；切勿在必需 CI 未变绿前提前将 Draft PR 转为 Ready。
- **何时停机汇报**：仅当指定队列已全部处理完毕（或剩余单子均被跳过/阻塞）时停机，并在停机前复查本轮打开的 Draft PR：已全绿的统一 `gh pr ready`（并按需开启 `--auto --squash`），仍在跑或失败的保持 Draft，最后输出每张单子的 PR 链接、状态（Ready / Draft）、跳过原因与本地门禁实跑结果。
