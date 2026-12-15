import { describe, expect, it } from 'vitest';
import {
  auditWorkflowContent,
  auditWorkflowHygiene,
  extractPinTasks,
  verifyPinnedActionTags,
} from './check-actions-runtime.mjs';

const VALID_SHA = '3d3c42e5aac5ba805825da76410c181273ba90b1';
const OTHER_SHA = '8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce';

describe('check-actions-runtime', () => {
  it('放行全 SHA 锁定的 Node 24 Action 与本地复用 Action', () => {
    const yaml = `
steps:
  - uses: actions/checkout@${VALID_SHA} # v7
  - uses: actions/setup-node@${OTHER_SHA} # v7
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

  it('拦截缺少顶层 permissions、timeout-minutes、persist-credentials: false 或使用 pull_request_target 的工作流', () => {
    const badYaml = `
# permissions: read-all
on:
  pull_request_target:
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@${VALID_SHA} # v7
`;
    const errors = auditWorkflowHygiene(badYaml, '.github/workflows/bad.yml');
    expect(errors.some((e) => e.includes('permissions:'))).toBe(true);
    expect(errors.some((e) => e.includes('timeout-minutes:'))).toBe(true);
    expect(errors.some((e) => e.includes('pull_request_target'))).toBe(true);
    expect(errors.some((e) => e.includes('persist-credentials: false'))).toBe(true);
  });

  it('放行符合供应链卫生基线的工作流与仅调用可复用工作流的轻量编排文件', () => {
    const goodYaml = `
permissions:
  contents: read
jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@${VALID_SHA} # v7
        with:
          persist-credentials: false
`;
    const reusableCallerYaml = `
permissions:
  contents: read
jobs:
  call:
    uses: Qedium/.github/.github/workflows/ci.yml@${VALID_SHA}
`;
    expect(auditWorkflowHygiene(goodYaml, '.github/workflows/good.yml')).toEqual([]);
    expect(auditWorkflowHygiene(reusableCallerYaml, '.github/workflows/call.yml')).toEqual([]);
  });

  it('反查上游 tag 时拦截跨主版本假锁与未发布 commit，离线时优雅降级为 warning', () => {
    const yaml = `
steps:
  - uses: actions/checkout@${VALID_SHA} # v7
  - uses: actions/setup-node@${OTHER_SHA} # v7
`;
    const tasks = extractPinTasks(yaml, '.github/workflows/ci.yml');
    expect(tasks).toHaveLength(2);

    const fakeFetch = (repo) => {
      if (repo === 'actions/checkout') {
        return {
          ok: true,
          byTag: new Map([
            ['v7', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'],
            ['v4', VALID_SHA],
          ]),
          tagOfSha: new Map([[VALID_SHA, 'v4']]),
        };
      }
      return {
        ok: true,
        byTag: new Map([['v7', OTHER_SHA]]),
        tagOfSha: new Map([[OTHER_SHA, 'v7']]),
      };
    };

    const res = verifyPinnedActionTags(tasks, { fetchTags: fakeFetch });
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]).toContain('主版本不一致');

    const offlineRes = verifyPinnedActionTags(tasks, {
      fetchTags: () => ({ ok: false, error: 'network down' }),
    });
    expect(offlineRes.errors).toEqual([]);
    expect(offlineRes.warnings).toHaveLength(2);
  });
});
