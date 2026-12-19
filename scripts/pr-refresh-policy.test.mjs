// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CI_ROUTES_PATH,
  classifyGateFiles,
  classifyPrForRefresh,
  classifyPrTier,
  evaluatePrRefresh,
  exemptLabelsForPr,
  isCheckRollupActive,
  isCheckRollupFailed,
  isCrossRepoPinSyncExempt,
  loadCiRoutes,
  scopeForGateFile,
  selectRefreshBatch,
} from './pr-refresh-policy.mjs';

const routes = loadCiRoutes(DEFAULT_CI_ROUTES_PATH);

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

  it('精确映射各类门禁变更的作用域（含 ci-routes.json）', () => {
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
    expect(classifyGateFiles(['.github/ci-routes.json']).scopes).toEqual(['all']);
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

describe('Domino v2 确定性并发调度与路由分级', () => {
  it('正确加载 .github/ci-routes.json 并包含所有显式 root / leaf 车道', () => {
    expect(routes).not.toBeNull();
    expect(routes?.lanes.docs.tier).toBe('leaf');
    expect(routes?.lanes.i18n.tier).toBe('leaf');
    expect(routes?.lanes.lessons.tier).toBe('leaf');
    expect(routes?.lanes.games.tier).toBe('leaf');
    expect(routes?.lanes.challenges.tier).toBe('leaf');
    expect(routes?.lanes.views.tier).toBe('root');
    expect(routes?.lanes.runtime.tier).toBe('root');
    expect(routes?.lanes['governance-ci'].tier).toBe('root');
  });

  it('lane 分级：docs_only < leaf < root，缺失/无效路由或未匹配文件 fail-closed 到 root', () => {
    expect(classifyPrTier(['docs/CI.md', 'README.md'], routes)).toMatchObject({
      tier: 'docs_only',
      tierRank: 0,
      lanes: ['docs'],
      isGlobal: false,
    });
    expect(classifyPrTier(['src/i18n/lessons-zh.ts'], routes)).toMatchObject({
      tier: 'leaf',
      tierRank: 1,
      lanes: ['i18n'],
      isGlobal: false,
    });
    expect(classifyPrTier(['src/views/home.ts'], routes)).toMatchObject({
      tier: 'root',
      tierRank: 2,
      lanes: ['views'],
    });
    expect(classifyPrTier(['.github/ci-routes.json'], routes)).toMatchObject({
      tier: 'root',
      tierRank: 2,
      isGlobal: true,
      reason: 'always-root-path',
    });
    expect(classifyPrTier(['.github/workflows/deploy.yml'], routes)).toMatchObject({
      tier: 'root',
      tierRank: 2,
      isGlobal: true,
      reason: 'always-root-path',
    });
    // routes 缺失时 fail-closed 到 root
    expect(classifyPrTier(['docs/CI.md'], null)).toMatchObject({
      tier: 'root',
      tierRank: 2,
      isGlobal: true,
      reason: 'routes-missing-or-invalid',
    });
    // 未命中任何车道的文件 fail-closed 到 root
    expect(classifyPrTier(['unknown/file.xyz'], routes)).toMatchObject({
      tier: 'root',
      tierRank: 2,
      isGlobal: true,
      reason: 'unmatched-file-fail-closed',
    });
  });

  it('check rollup 活跃与失败判定准确', () => {
    expect(isCheckRollupActive([{ status: 'IN_PROGRESS', conclusion: '' }])).toBe(true);
    expect(isCheckRollupActive([{ status: 'QUEUED', conclusion: '' }])).toBe(true);
    expect(isCheckRollupActive([{ state: 'PENDING' }])).toBe(true);
    expect(
      isCheckRollupActive([
        { status: 'IN_PROGRESS', conclusion: '' },
        { status: 'COMPLETED', conclusion: 'FAILURE' },
      ]),
    ).toBe(false);
    expect(isCheckRollupFailed([{ status: 'COMPLETED', conclusion: 'FAILURE' }])).toBe(true);
    expect(isCheckRollupFailed([{ state: 'ERROR' }])).toBe(true);
    expect(isCheckRollupFailed([{ status: 'COMPLETED', conclusion: 'SUCCESS' }])).toBe(false);
  });

  it('Root 在途保护：非 BEHIND 的健康 root PR 正在跑 CI 时暂停刷新其余 BEHIND PR', () => {
    const result = selectRefreshBatch({
      routes,
      prs: [
        {
          number: 100,
          headRefName: 'feat/runtime',
          isBehind: false,
          files: ['src/runtime/lean-session.ts'],
          statusCheckRollup: [{ status: 'IN_PROGRESS', conclusion: '' }],
        },
        {
          number: 101,
          headRefName: 'docs/fix',
          isBehind: true,
          files: ['docs/guide.md'],
          statusCheckRollup: [],
        },
      ],
    });
    expect(result.paused).toBe(true);
    expect(result.reason).toBe('root-in-flight');
    expect(result.selected).toEqual([]);
    expect(result.blockingPrs.map((p) => p.number)).toEqual([100]);
  });

  it('Root 在途保护不误伤：失败/草稿/冲突/阻塞的 root PR 不暂停队列', () => {
    const result = selectRefreshBatch({
      routes,
      prs: [
        {
          number: 100,
          headRefName: 'feat/runtime-broken',
          isBehind: false,
          files: ['src/runtime/lean-session.ts'],
          statusCheckRollup: [
            { status: 'IN_PROGRESS', conclusion: '' },
            { status: 'COMPLETED', conclusion: 'FAILURE' },
          ],
        },
        {
          number: 101,
          headRefName: 'docs/fix',
          isBehind: true,
          files: ['docs/guide.md'],
          statusCheckRollup: [],
        },
      ],
    });
    expect(result.paused).toBe(false);
    expect(result.selected.map((p) => p.number)).toEqual([101]);
  });

  it('Fast-first 排序与队头故障自动转移（Failover）', () => {
    const result = selectRefreshBatch({
      routes,
      prs: [
        {
          number: 10,
          headRefName: 'feat/root',
          isBehind: true,
          files: ['src/views/home.ts'],
        },
        {
          number: 11,
          headRefName: 'docs/failed',
          isBehind: true,
          files: ['docs/a.md'],
          statusCheckRollup: [{ status: 'COMPLETED', conclusion: 'FAILURE' }],
        },
        {
          number: 12,
          headRefName: 'docs/draft',
          isBehind: true,
          files: ['docs/b.md'],
          isDraft: true,
        },
        {
          number: 13,
          headRefName: 'docs/conflict',
          isBehind: true,
          files: ['docs/c.md'],
          mergeable: 'CONFLICTING',
        },
        {
          number: 14,
          headRefName: 'docs/blocked',
          isBehind: true,
          files: ['docs/d.md'],
          mergeStateStatus: 'BLOCKED',
        },
        {
          number: 15,
          headRefName: 'docs/healthy',
          isBehind: true,
          files: ['docs/e.md'],
        },
      ],
    });
    expect(result.paused).toBe(false);
    expect(result.selected.map((p) => p.number)).toEqual([15]);
    expect(result.skipped).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ number: 11, reason: 'ci-failed' }),
        expect.objectContaining({ number: 12, reason: 'draft' }),
        expect.objectContaining({ number: 13, reason: 'conflicting' }),
        expect.objectContaining({ number: 14, reason: 'blocked' }),
      ]),
    );
  });

  it('正交 Leaf 确定性合批：文件与非全局车道两两不相交，上限 maxLeafBatch=3', () => {
    const result = selectRefreshBatch({
      routes,
      maxLeafBatch: 3,
      prs: [
        { number: 20, headRefName: 'docs/a', isBehind: true, files: ['docs/a.md'] },
        { number: 21, headRefName: 'docs/b', isBehind: true, files: ['docs/b.md'] }, // 同 docs 车道，跳过
        { number: 22, headRefName: 'i18n/a', isBehind: true, files: ['src/i18n/a.ts'] },
        { number: 23, headRefName: 'games/a', isBehind: true, files: ['src/games/g.ts'] },
        {
          number: 24,
          headRefName: 'challenges/a',
          isBehind: true,
          files: ['src/challenges/c.ts'],
        }, // 超过 maxLeafBatch=3
      ],
    });
    expect(result.paused).toBe(false);
    expect(result.reason).toBe('leaf-orthogonal-batch');
    expect(result.selected.map((p) => p.number)).toEqual([20, 22, 23]);
    expect(result.skipped).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ number: 21, reason: 'overlapping-lanes' }),
        expect.objectContaining({ number: 24, reason: 'batch-limit' }),
      ]),
    );
  });

  it('Root 队头严格强制 batchSize = 1', () => {
    const result = selectRefreshBatch({
      routes,
      maxLeafBatch: 3,
      prs: [
        { number: 30, headRefName: 'feat/root-1', isBehind: true, files: ['src/views/a.ts'] },
        { number: 31, headRefName: 'feat/root-2', isBehind: true, files: ['src/runtime/b.ts'] },
      ],
    });
    expect(result.paused).toBe(false);
    expect(result.reason).toBe('root-single');
    expect(result.selected.map((p) => p.number)).toEqual([30]);
    expect(result.skipped).toEqual(
      expect.arrayContaining([expect.objectContaining({ number: 31, reason: 'root-serial-head' })]),
    );
  });

  it('双向白名单对齐：chore/sync-cross-repo-pins -> main 豁免 review:deep 与 impact:tcb', () => {
    expect(
      isCrossRepoPinSyncExempt({ headRef: 'chore/sync-cross-repo-pins', baseRef: 'main' }),
    ).toBe(true);
    expect(exemptLabelsForPr({ headRef: 'chore/sync-cross-repo-pins', baseRef: 'main' })).toEqual([
      'review:deep',
      'impact:tcb',
    ]);
    expect(isCrossRepoPinSyncExempt({ headRef: 'feat/other', baseRef: 'main' })).toBe(false);
    expect(
      isCrossRepoPinSyncExempt({ headRef: 'chore/sync-cross-repo-pins', baseRef: 'dev' }),
    ).toBe(false);
  });
});
