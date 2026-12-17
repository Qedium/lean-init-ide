// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { findBootCardIssue, sha256Hex } from './e2e-resilience.mjs';

describe('e2e-resilience 辅助契约', () => {
  it('校验启动兜底卡类型、本地化标题与一键刷新按钮', () => {
    const offline = {
      kind: 'offline',
      title: '当前处于离线状态',
      hasReload: true,
    };
    expect(findBootCardIssue(offline, 'offline', 'zh')).toBeNull();
    expect(findBootCardIssue({ ...offline, kind: 'stale-chunk' }, 'offline', 'zh')).toContain(
      '类型',
    );
    expect(findBootCardIssue({ ...offline, hasReload: false }, 'offline', 'zh')).toContain('刷新');
    expect(
      findBootCardIssue(
        { kind: 'stale-chunk', title: 'Site updated to a new version', hasReload: true },
        'stale-chunk',
        'en',
      ),
    ).toBeNull();
  });

  it('使用标准 SHA-256 十六进制摘要', () => {
    expect(sha256Hex(new TextEncoder().encode('resilience-payload-ok'))).toHaveLength(64);
    expect(sha256Hex(new TextEncoder().encode('resilience-payload-ok'))).toMatch(/^[0-9a-f]+$/);
  });
});
