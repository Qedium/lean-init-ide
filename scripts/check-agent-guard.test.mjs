import { describe, expect, it } from 'vitest';
import {
  EXTERNAL_REQUEST_LABEL,
  MAINTAINER_REQUEST_LABEL,
  QUEUE_LABEL,
  evaluatePrAgentGuard,
  scanTextForSecrets,
  triageMention,
} from './check-agent-guard.mjs';

describe('Agent 外部 @ 分诊与 PR 凭据防泄露门禁', () => {
  it('将外部贡献者的 @ 提及归类为 external-request 并生成双语透明提示', () => {
    const res = triageMention({
      commentBody: 'Hi @androidpoeple-agent-bot please fix this typo',
      commentAuthor: 'random-contributor',
      authorAssociation: 'NONE',
    });
    expect(res.shouldQueue).toBe(true);
    expect(res.isMaintainer).toBe(false);
    expect(res.queueLabel).toBe(QUEUE_LABEL);
    expect(res.tierLabel).toBe(EXTERNAL_REQUEST_LABEL);
    expect(res.replyBody).toContain('Pull Request');
    expect(res.replyBody).toContain('仓库维护者审阅');
  });

  it('将维护者的 @ 提及归类为 maintainer-request 且不发冗余提示', () => {
    const res = triageMention({
      commentBody: '@ANDROIDPOEPLE-AGENT-BOT 帮忙看下这个 issue',
      commentAuthor: '3y3y3y-huaiji',
      authorAssociation: 'OWNER',
    });
    expect(res.shouldQueue).toBe(true);
    expect(res.isMaintainer).toBe(true);
    expect(res.tierLabel).toBe(MAINTAINER_REQUEST_LABEL);
    expect(res.replyBody).toBe('');
  });

  it('忽略机器人自身评论与未提及 Bot 的普通评论，防止死循环', () => {
    expect(
      triageMention({
        commentBody: '@androidpoeple-agent-bot loop test',
        commentAuthor: 'androidpoeple-agent-bot',
        authorAssociation: 'MEMBER',
      }).shouldQueue,
    ).toBe(false);

    expect(
      triageMention({
        commentBody: 'just a normal comment without mention',
        commentAuthor: 'random-user',
        authorAssociation: 'NONE',
      }).shouldQueue,
    ).toBe(false);
  });

  it('拦截 diff 新增行与 PR 正文中的疑似凭据与内部密钥标识', () => {
    const syntheticGithubToken = 'ghp_' + 'A1b2C3d4E5f6'.repeat(3);
    const syntheticVaultEnv = ['ENTE_CLI', 'VAULT_KEY'].join('_');
    const diffText = [
      'diff --git a/src/example.ts b/src/example.ts',
      '--- a/src/example.ts',
      '+++ b/src/example.ts',
      '@@ -1,1 +1,2 @@',
      '-const oldVal = 1;',
      `+const leaked = "${syntheticGithubToken}";`,
    ].join('\n');

    const res = evaluatePrAgentGuard({
      diffText,
      prBody: `debug output: ${syntheticVaultEnv}=abc`,
      labels: [],
      changedPaths: ['src/example.ts'],
    });
    expect(res.ok).toBe(false);
    expect(res.errors.length).toBeGreaterThanOrEqual(2);
    expect(scanTextForSecrets('normal clean code without secrets', 'test')).toEqual([]);
  });

  it('不豁免 check-agent-guard.test.mjs 的 diff 凭据扫描，关闭盲区', () => {
    const syntheticGithubToken = 'ghp_' + 'Z9y8X7w6V5u4'.repeat(3);
    const diffText = [
      'diff --git a/scripts/check-agent-guard.test.mjs b/scripts/check-agent-guard.test.mjs',
      '--- a/scripts/check-agent-guard.test.mjs',
      '+++ b/scripts/check-agent-guard.test.mjs',
      '@@ -1,1 +1,2 @@',
      `+const leaked = "${syntheticGithubToken}";`,
    ].join('\n');

    const res = evaluatePrAgentGuard({
      diffText,
      prBody: '## Summary\nAdd test.',
      labels: [],
      changedPaths: ['scripts/check-agent-guard.test.mjs'],
    });
    expect(res.ok).toBe(false);
    expect(res.errors[0]).toContain('scripts/check-agent-guard.test.mjs');
  });

  it('external-request 标签的 PR 即使带 allow-gate-edit 也严禁修改受保护门禁路径', () => {
    const res = evaluatePrAgentGuard({
      diffText: '',
      prBody: 'External request trying to touch CI',
      labels: [EXTERNAL_REQUEST_LABEL, 'allow-gate-edit'],
      changedPaths: ['.github/workflows/ci.yml'],
    });
    expect(res.ok).toBe(false);
    expect(res.errors[0]).toContain(EXTERNAL_REQUEST_LABEL);
    expect(res.errors[0]).toContain('.github/workflows/ci.yml');
  });

  it('干净的外部业务代码 PR 正常放行', () => {
    const diffText = [
      'diff --git a/src/site/meta.ts b/src/site/meta.ts',
      '--- a/src/site/meta.ts',
      '+++ b/src/site/meta.ts',
      '@@ -1,1 +1,1 @@',
      '-export const title = "old";',
      '+export const title = "new";',
    ].join('\n');

    const res = evaluatePrAgentGuard({
      diffText,
      prBody: '## Summary\nFix typo in metadata.',
      labels: [EXTERNAL_REQUEST_LABEL],
      changedPaths: ['src/site/meta.ts'],
    });
    expect(res.ok).toBe(true);
    expect(res.errors).toEqual([]);
  });
});
