import { describe, expect, it } from 'vitest';
import {
  evaluatePrScope,
  isDocPath,
  isEdgeSwRuntimePath,
  isLockfilePath,
  isPerfPrTitle,
  isTestPath,
  isUiCurriculumPath,
  parseNumstat,
} from './check-pr-scope.mjs';

describe('PR 范围与爆炸半径硬门禁（check-pr-scope）', () => {
  it('准确识别高危域、UI/课程域、测试、文档与锁文件路径', () => {
    expect(isEdgeSwRuntimePath('src/sw/sw.ts')).toBe(true);
    expect(isEdgeSwRuntimePath('src/runtime/lean-wasm32-runtime.ts')).toBe(true);
    expect(isEdgeSwRuntimePath('functions/cdn/[[path]].ts')).toBe(true);
    expect(isEdgeSwRuntimePath('config/lean4-runtime.json')).toBe(true);
    expect(isEdgeSwRuntimePath('config/lean4-wasm64-runtime.json')).toBe(true);
    expect(isEdgeSwRuntimePath('public/_headers')).toBe(true);
    expect(isEdgeSwRuntimePath('public/_routes.json')).toBe(true);
    expect(isEdgeSwRuntimePath('wrangler.toml')).toBe(true);
    expect(isEdgeSwRuntimePath('config/perf-baseline.json')).toBe(false);

    expect(isUiCurriculumPath('src/views/home.ts')).toBe(true);
    expect(isUiCurriculumPath('src/components/editor.ts')).toBe(true);
    expect(isUiCurriculumPath('src/i18n/lessons-zh.ts')).toBe(true);
    expect(isUiCurriculumPath('src/games/nng-levels.ts')).toBe(true);
    expect(isUiCurriculumPath('src/challenges/challenges.ts')).toBe(true);
    expect(isUiCurriculumPath('lean/NNG.lean')).toBe(true);
    expect(isUiCurriculumPath('scripts/check-pr-scope.mjs')).toBe(false);

    expect(isTestPath('src/sw/sw.test.ts')).toBe(true);
    expect(isTestPath('scripts/check-pr-scope.test.mjs')).toBe(true);
    expect(isDocPath('docs/CI.md')).toBe(true);
    expect(isDocPath('AGENTS.md')).toBe(true);
    expect(isLockfilePath('pnpm-lock.yaml')).toBe(true);
  });

  it('禁止仓库根目录提交 TODO.md', () => {
    const blocked = evaluatePrScope({
      changedPaths: ['TODO.md', 'src/views/home.ts'],
      numstat: { 'TODO.md': 12, 'src/views/home.ts': 20 },
      title: 'feat(ui): update home page',
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.errors.some((e) => e.includes('TODO.md'))).toBe(true);

    const allowedSubdoc = evaluatePrScope({
      changedPaths: ['docs/TODO.md'],
      numstat: { 'docs/TODO.md': 12 },
      title: 'docs: add notes',
    });
    expect(allowedSubdoc.ok).toBe(true);
  });

  it('高危域与 UI/课程域混改默认拦截，allow-cross-domain 标签豁免', () => {
    const mixed = evaluatePrScope({
      changedPaths: ['src/sw/sw.ts', 'src/views/playground.ts'],
      numstat: { 'src/sw/sw.ts': 30, 'src/views/playground.ts': 40 },
      title: 'fix(sw): tweak cache and view',
    });
    expect(mixed.ok).toBe(false);
    expect(mixed.errors.some((e) => e.includes('allow-cross-domain'))).toBe(true);

    const exempted = evaluatePrScope({
      changedPaths: ['src/sw/sw.ts', 'src/views/playground.ts'],
      numstat: { 'src/sw/sw.ts': 30, 'src/views/playground.ts': 40 },
      labels: ['allow-cross-domain'],
      title: 'fix(sw): tweak cache and view',
    });
    expect(exempted.ok).toBe(true);
  });

  it('爆炸半径上限按高危域与普通域分级拦截，排除测试/文档/锁文件，allow-large-pr 豁免', () => {
    // 高危域：11 个核心文件超限（>10）
    const highRiskFiles = Array.from({ length: 11 }, (_, i) => `src/runtime/mod-${i}.ts`);
    const highRiskBlocked = evaluatePrScope({
      changedPaths: highRiskFiles,
      numstat: Object.fromEntries(highRiskFiles.map((f) => [f, 10])),
      title: 'refactor(runtime): split modules',
    });
    expect(highRiskBlocked.ok).toBe(false);
    expect(highRiskBlocked.errors.some((e) => e.includes('高危域'))).toBe(true);

    // 高危域：行数 > 500 超限
    const highRiskLinesBlocked = evaluatePrScope({
      changedPaths: ['src/sw/sw.ts'],
      numstat: { 'src/sw/sw.ts': 501 },
      title: 'refactor(sw): rewrite range cache',
    });
    expect(highRiskLinesBlocked.ok).toBe(false);
    expect(highRiskLinesBlocked.errors.some((e) => e.includes('501 行'))).toBe(true);

    // 普通域：18 个文件、800 行边界内放行，附带大量测试/文档/锁文件不计入
    const normalBoundary = Array.from({ length: 18 }, (_, i) => `src/views/view-${i}.ts`);
    const normalOk = evaluatePrScope({
      changedPaths: [...normalBoundary, 'src/views/view-0.test.ts', 'docs/CI.md', 'pnpm-lock.yaml'],
      numstat: {
        ...Object.fromEntries(normalBoundary.map((f, i) => [f, i === 0 ? 630 : 10])),
        'src/views/view-0.test.ts': 1200,
        'docs/CI.md': 900,
        'pnpm-lock.yaml': 5000,
      },
      title: 'refactor(ui): tidy views',
    });
    expect(normalOk.ok).toBe(true);
    expect(normalOk.stats.countedFiles).toBe(18);
    expect(normalOk.stats.countedLines).toBe(800);

    // 普通域：19 文件或 > 800 行超限，allow-large-pr 标签放行
    const normalTooLarge = evaluatePrScope({
      changedPaths: [...normalBoundary, 'src/views/view-18.ts'],
      numstat: { 'src/views/view-0.ts': 850 },
      title: 'refactor(ui): large cleanup',
    });
    expect(normalTooLarge.ok).toBe(false);
    expect(normalTooLarge.errors.some((e) => e.includes('allow-large-pr'))).toBe(true);

    const normalExempted = evaluatePrScope({
      changedPaths: [...normalBoundary, 'src/views/view-18.ts'],
      numstat: { 'src/views/view-0.ts': 850 },
      labels: ['allow-large-pr'],
      title: 'refactor(ui): large cleanup',
    });
    expect(normalExempted.ok).toBe(true);
  });

  it('性能声明 PR 标题强制要求 perf-ab 标签', () => {
    expect(isPerfPrTitle('perf: reduce cold start')).toBe(true);
    expect(isPerfPrTitle('perf(web): split Monaco bundle')).toBe(true);
    expect(isPerfPrTitle('fix(runtime,perf): stop Safari stall')).toBe(true);
    expect(isPerfPrTitle('chore(perf): sync CI baseline metrics')).toBe(false);
    expect(isPerfPrTitle('fix(ui): adjust button padding')).toBe(false);

    const missingPerfLabel = evaluatePrScope({
      changedPaths: ['src/views/home.ts'],
      numstat: { 'src/views/home.ts': 25 },
      title: 'perf(web): defer heavy chart import',
    });
    expect(missingPerfLabel.ok).toBe(false);
    expect(missingPerfLabel.errors.some((e) => e.includes('perf-ab'))).toBe(true);

    const withPerfLabel = evaluatePrScope({
      changedPaths: ['src/views/home.ts'],
      numstat: { 'src/views/home.ts': 25 },
      labels: ['perf-ab'],
      title: 'fix(runtime,perf): speed up worker boot',
    });
    expect(withPerfLabel.ok).toBe(true);
  });

  it('正确解析 git diff --numstat 输出（含二进制文件与重命名）', () => {
    const parsed = parseNumstat(
      ['12\t3\tsrc/views/home.ts', '-\t-\tpublic/favicon.png', '5\t2\tsrc/{old.ts => new.ts}'].join(
        '\n',
      ),
    );
    expect(parsed.get('src/views/home.ts')).toBe(15);
    expect(parsed.get('public/favicon.png')).toBe(0);
    expect(parsed.get('src/new.ts')).toBe(7);
  });
});
