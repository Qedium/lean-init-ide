import { describe, expect, it } from 'vitest';
import { auditWorkflowContent } from './check-actions-runtime.mjs';

const VALID_SHA = '3d3c42e5aac5ba805825da76410c181273ba90b1';

describe('check-actions-runtime', () => {
  it('放行全 SHA 锁定的 Node 24 Action 与本地复用 Action', () => {
    const yaml = `
steps:
  - uses: actions/checkout@${VALID_SHA} # v7
  - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7
  - uses: ./.github/actions/e2e-prepare
  - uses: Qedium/.github/.github/actions/node-pnpm@309c5eeb31e6b0029a1e72ef19c69bb10d4cf197
`;
    expect(auditWorkflowContent(yaml, '.github/workflows/ci.yml')).toEqual([]);
  });

  it('拦截 Node 20 旧版标签（如 actions/checkout@v4）', () => {
    const yaml = `
steps:
  - uses: actions/checkout@v4
`;
    const errors = auditWorkflowContent(yaml, '.github/workflows/ci.yml');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('40 位完整 commit SHA');
    expect(errors[0]).toContain('Node 20');
  });

  it('拦截虽锁定 SHA 但标注版本低于 Node 24 要求的官方 Action', () => {
    const yaml = `
steps:
  - uses: actions/checkout@${VALID_SHA} # v4
  - uses: actions/setup-node@${VALID_SHA} # v4
`;
    const errors = auditWorkflowContent(yaml, '.github/workflows/ci.yml');
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain('低于 Node 24 最低要求');
    expect(errors[1]).toContain('低于 Node 24 最低要求');
  });

  it('忽略注释行中的示例引用', () => {
    const yaml = `
# - uses: actions/checkout@v4
steps:
  - uses: actions/checkout@${VALID_SHA} # v7
`;
    expect(auditWorkflowContent(yaml, '.github/workflows/ci.yml')).toEqual([]);
  });
});
