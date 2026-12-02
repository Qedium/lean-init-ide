import { describe, expect, it, vi } from 'vitest';
import {
  applyChecklistMatches,
  extractFallbackIssueNumbers,
  parseCommitCheckDirectives,
  syncIssueChecklists,
} from './sync-issue-checklist.mjs';

describe('commit 驱动自动同步 Issue 清单（sync-issue-checklist）', () => {
  it('能从 Refs / Part of / Closes / Fixes / (#123) 提取兜底 Issue 号', () => {
    expect(
      extractFallbackIssueNumbers('feat(nng): translate worlds\n\nPart of #137\nRefs: #126'),
    ).toEqual([137, 126]);
    expect(extractFallbackIssueNumbers('fix: done (#99)')).toEqual([99]);
  });

  it('能解析显式与隐式 Check:/Done: 指令并保留短 SHA', () => {
    const directives = parseCommitCheckDirectives([
      {
        id: '1234567890abcdef',
        message: 'feat(nng): translate tutorial and addition\n\nCheck: #137 tutorial, addition',
      },
      {
        id: 'fedcba9876543210',
        message:
          'feat(stg): finish STG levels\n\nRefs: #126\nDone: STG, 真核门禁; #137 防偷懒硬门禁',
      },
    ]);

    expect(directives).toEqual([
      { issueNumber: 137, keyword: 'tutorial', shortSha: '1234567' },
      { issueNumber: 137, keyword: 'addition', shortSha: '1234567' },
      { issueNumber: 126, keyword: 'STG', shortSha: 'fedcba9' },
      { issueNumber: 126, keyword: '真核门禁', shortSha: 'fedcba9' },
      { issueNumber: 137, keyword: '防偷懒硬门禁', shortSha: 'fedcba9' },
    ]);
  });

  it('优先精确匹配反引号包住的词条，保持幂等且跳过代码块', () => {
    const body = [
      '## Checklist',
      '```markdown',
      '- [ ] addition',
      '```',
      '- [x] `implication` 已完成 `(0001111)`',
      '- [ ] `advanced_addition` 补全全部中文',
      '- [ ] `addition` 补全全部中文',
      '- [ ] `tutorial` 补全全部中文',
    ].join('\n');

    const result = applyChecklistMatches(body, [
      { keyword: 'addition', shortSha: 'abc1234' },
      { keyword: 'tutorial', shortSha: 'def5678' },
      { keyword: 'implication', shortSha: '9999999' },
      { keyword: 'nonexistent', shortSha: '1111111' },
    ]);

    expect(result.matched.map((item) => item.keyword)).toEqual(['addition', 'tutorial']);
    expect(result.unmatched.map((item) => item.keyword)).toEqual(['implication', 'nonexistent']);
    expect(result.updatedBody).toContain('```markdown\n- [ ] addition\n```');
    expect(result.updatedBody).toContain('- [x] `addition` 补全全部中文 `(abc1234)`');
    expect(result.updatedBody).toContain('- [x] `tutorial` 补全全部中文 `(def5678)`');
    expect(result.updatedBody).toContain('- [ ] `advanced_addition` 补全全部中文');
    expect(result.updatedBody).toContain('- [x] `implication` 已完成 `(0001111)`');

    const secondPass = applyChecklistMatches(result.updatedBody, [
      { keyword: 'addition', shortSha: 'abc1234' },
    ]);
    expect(secondPass.updatedBody).toBe(result.updatedBody);
    expect(secondPass.matched).toHaveLength(0);
  });

  it('调用 GitHub REST API 更新 Issue 勾选并忽略 PR', async () => {
    const fetchMock = vi.fn(async (url, init) => {
      if (url.endsWith('/issues/137') && init.method === 'GET') {
        return {
          ok: true,
          json: async () => ({ body: '- [ ] `tutorial` i18n\n- [ ] `addition` i18n\n' }),
        };
      }
      if (url.endsWith('/issues/136') && init.method === 'GET') {
        return {
          ok: true,
          json: async () => ({ body: '- [ ] item', pull_request: { url: '...' } }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });

    const logger = { info: vi.fn(), warn: vi.fn() };
    const res = await syncIssueChecklists({
      eventPayload: {
        commits: [
          {
            id: 'aaaa1111bbbb',
            message: 'feat: sync\n\nCheck: #137 tutorial; #136 item',
          },
        ],
      },
      repository: 'Qedium/lean-init-ide',
      token: 'test-token',
      fetchImpl: fetchMock,
      logger,
    });

    expect(res.updatedIssues).toEqual([{ issueNumber: 137, matchedCount: 1 }]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const patchCall = fetchMock.mock.calls[1];
    expect(patchCall[0]).toBe('https://api.github.com/repos/Qedium/lean-init-ide/issues/137');
    expect(patchCall[1].method).toBe('PATCH');
    expect(JSON.parse(patchCall[1].body).body).toContain('- [x] `tutorial` i18n `(aaaa111)`');
  });
});
