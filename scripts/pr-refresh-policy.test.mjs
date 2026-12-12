// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  classifyGateFiles,
  classifyPrForRefresh,
  evaluatePrRefresh,
  scopeForGateFile,
} from './pr-refresh-policy.mjs';

describe('PR 分级刷新与门禁新鲜度单源策略', () => {
  it('非 PR 门禁（deploy / smoke / perf / ci-refresh-open-prs）不产生门禁作用域', () => {
    const nonPrWorkflows = [
      '.github/workflows/deploy.yml',
      '.github/workflows/smoke.yml',
      '.github/workflows/perf-ab.yml',
      '.github/workflows/perf-baseline.yml',
      '.github/workflows/pr-cleanup.yml',
      '.github/workflows/scorecard.yml',
      '.github/workflows/ci-refresh-open-prs.yml',
      'README.md',
    ];
    for (const file of nonPrWorkflows) {
      expect(scopeForGateFile(file), file).toBeNull();
    }
    expect(classifyGateFiles(nonPrWorkflows)).toEqual({ scopes: [], gateFiles: [] });
  });

  it('精确映射各类门禁变更的作用域', () => {
    expect(classifyGateFiles(['scripts/e2e-ui.mjs']).scopes).toEqual(['e2eUi']);
    expect(classifyGateFiles(['scripts/e2e-lean.mjs']).scopes).toEqual(['e2eSmoke']);
    expect(classifyGateFiles(['scripts/e2e/browser.mjs', 'scripts/e2e/perf.mjs']).scopes).toEqual([
      'e2eSmoke',
    ]);
    expect(classifyGateFiles(['scripts/e2e-lessons.mjs']).scopes).toEqual(['e2eLessons']);
    expect(classifyGateFiles(['scripts/verify-docs.mjs']).scopes).toEqual(['docs']);
    expect(classifyGateFiles(['eslint.config.js', 'vitest.config.ts']).scopes).toEqual(['code']);
    expect(classifyGateFiles(['src/curriculum-invariants.test.ts']).scopes).toEqual(['curriculum']);
    expect(classifyGateFiles(['.github/workflows/ci.yml']).scopes).toEqual(['all']);
  });

  it('纯文档与纯工作流 PR 只订阅轻量门禁，不被前端 E2E/Lint 升级打扰', () => {
    expect(classifyPrForRefresh(['docs/CI.md']).category).toBe('docs-only');
    expect(classifyPrForRefresh(['.github/workflows/deploy.yml']).category).toBe('workflows-only');

    expect(
      evaluatePrRefresh({
        gateFiles: ['scripts/e2e-ui.mjs', 'scripts/e2e-lean.mjs', 'eslint.config.js'],
        prFiles: ['docs/CI.md'],
      }),
    ).toMatchObject({ shouldRefresh: false, reason: 'category-unaffected', category: 'docs-only' });

    expect(
      evaluatePrRefresh({
        gateFiles: ['scripts/e2e-ui.mjs'],
        prFiles: ['.github/workflows/ci-refresh-open-prs.yml'],
      }),
    ).toMatchObject({
      shouldRefresh: false,
      reason: 'category-unaffected',
      category: 'workflows-only',
    });

    // 文档校验或主 CI 升级仍会刷新文档 PR
    expect(
      evaluatePrRefresh({
        gateFiles: ['scripts/verify-docs.mjs'],
        prFiles: ['docs/CI.md'],
      }),
    ).toMatchObject({ shouldRefresh: true, matchedScopes: ['docs'] });
  });

  it('纯 UI PR 只被 e2e-ui / static / ci.yml 刷新，不被全量课程/冒烟刷新', () => {
    const uiPr = ['src/views/home.ts'];
    expect(classifyPrForRefresh(uiPr).category).toBe('ui-app');

    expect(
      evaluatePrRefresh({
        gateFiles: ['scripts/e2e-lean.mjs', 'scripts/e2e-lessons.mjs'],
        prFiles: uiPr,
      }),
    ).toMatchObject({ shouldRefresh: false, reason: 'category-unaffected', category: 'ui-app' });

    expect(
      evaluatePrRefresh({
        gateFiles: ['scripts/e2e-ui.mjs'],
        prFiles: uiPr,
      }),
    ).toMatchObject({ shouldRefresh: true, matchedScopes: ['e2eUi'], category: 'ui-app' });
  });

  it('课程内容与运行时 PR 会匹配对应的重型 E2E 门禁', () => {
    expect(
      evaluatePrRefresh({
        gateFiles: ['scripts/e2e-lessons.mjs'],
        prFiles: ['src/i18n/lessons-zh.ts'],
      }),
    ).toMatchObject({ shouldRefresh: true, category: 'content', matchedScopes: ['e2eLessons'] });

    expect(
      evaluatePrRefresh({
        gateFiles: ['scripts/e2e-lean.mjs'],
        prFiles: ['src/sw/sw.ts'],
      }),
    ).toMatchObject({
      shouldRefresh: true,
      category: 'runtime-full',
      matchedScopes: ['e2eSmoke'],
    });
  });

  it('跨仓 PR、Draft PR 与有合并冲突的 PR 一律跳过，不强行同步', () => {
    const shared = { gateFiles: ['.github/workflows/ci.yml'], prFiles: ['src/views/home.ts'] };
    expect(evaluatePrRefresh({ ...shared, isCrossRepository: true })).toMatchObject({
      shouldRefresh: false,
      reason: 'cross-repo',
    });
    expect(evaluatePrRefresh({ ...shared, isDraft: true })).toMatchObject({
      shouldRefresh: false,
      reason: 'draft',
    });
    expect(evaluatePrRefresh({ ...shared, mergeable: 'CONFLICTING' })).toMatchObject({
      shouldRefresh: false,
      reason: 'conflicting',
    });
  });
});
