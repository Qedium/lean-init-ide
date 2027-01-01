// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  RUNTIME_EXACT,
  SMOKE_EXACT,
  classifyFiles,
  parseHunkRanges,
  resolveChangedLessonSlugs,
  slugRanges,
  slugsForHunks,
} from './detect-changes.ts';

const flags = (paths: string[]) => {
  const result = classifyFiles(paths);
  return {
    docsOnly: result.docsOnly,
    workflowsOnly: result.workflowsOnly,
    static: result.static,
    test: result.test,
    deps: result.deps,
    build: result.build,
    ui: result.ui,
    smoke: result.smoke,
    fullLessons: result.fullLessons,
    content: result.content,
    runtime: result.runtime,
    lessons: result.lessons,
    challenges: result.challenges,
    app: result.app,
    deployable: result.deployable,
    canaryLesson: result.canaryLesson,
    canaryChallenge: result.canaryChallenge,
    nng: result.nng,
  };
};

describe('CI 变更分类', () => {
  it('纯文档改动不进 install / build / e2e，也不触发部署', () => {
    const result = flags([
      'docs/ARCHITECTURE.md',
      'docs/ARCHITECTURE.en.md',
      'README.zh-CN.md',
      'AGENTS.md',
      'src/i18n/AGENTS.md',
      'scripts/AGENTS.md',
    ]);
    expect(result.docsOnly).toBe(true);
    expect(result.static).toBe(false);
    expect(result.test).toBe(false);
    expect(result.deps).toBe(false);
    expect(result.build).toBe(false);
    expect(result.ui).toBe(false);
    expect(result.smoke).toBe(false);
    expect(result.fullLessons).toBe(false);
    expect(result.deployable).toBe(false);
    expect(result.nng).toBe(false);
  });

  it('改动 NNG / 扩展游戏关卡、单测或真 Lean 校验脚本时触发 nng 门禁', () => {
    expect(flags(['src/games/nng-levels-addition.ts']).nng).toBe(true);
    expect(flags(['src/games/nng-levels.test.ts']).nng).toBe(true);
    expect(flags(['scripts/verify-nng-lean.ts']).nng).toBe(true);
    expect(flags(['src/games/games-set-theory.ts']).nng).toBe(true);
    expect(flags(['src/games/games-logic.ts']).nng).toBe(true);
    expect(flags(['src/games/game-registry.ts']).nng).toBe(true);
    const gamesGate = flags(['scripts/verify-games-lean.ts']);
    expect(gamesGate.nng).toBe(true);
    expect(gamesGate.deployable).toBe(false);
    const towerGate = flags(['scripts/verify-tower-lean.ts']);
    expect(towerGate.nng).toBe(true);
    expect(towerGate.deployable).toBe(false);
    expect(flags(['src/challenges/proof-tower-floors.ts']).nng).toBe(true);
    expect(flags(['src/lean/verification-oracle.ts']).nng).toBe(true);
    expect(flags(['scripts/lib/lean-verify-runner.ts']).nng).toBe(true);
    const uiOnly = flags(['src/views/home.ts']);
    expect(uiOnly.build).toBe(true);
    expect(uiOnly.nng).toBe(false);
  });

  it('改动 scripts/e2e/ 子模块与 scripts/e2e-lean.ts 同等触发运行时冒烟且不触发部署', () => {
    for (const file of ['scripts/e2e/browser.ts', 'scripts/e2e/perf.ts']) {
      const result = flags([file]);
      expect(result.runtime, file).toBe(true);
      expect(result.smoke, file).toBe(true);
      expect(result.deployable, file).toBe(false);
    }
  });

  it('改动 docs 校验或分类脚本会触发静态检查与单测，但不触发构建和部署', () => {
    const result = flags(['scripts/verify-docs.ts']);
    expect(result.docsOnly).toBe(false);
    expect(result.static).toBe(true);
    expect(result.test).toBe(true);
    expect(result.build).toBe(false);
    expect(result.deployable).toBe(false);
  });

  it('纯工作流改动只跑 actionlint，不触发部署', () => {
    const result = flags(['.github/workflows/ci.yml']);
    expect(result.workflowsOnly).toBe(true);
    expect(result.static).toBe(false);
    expect(result.test).toBe(false);
    expect(result.build).toBe(false);
    expect(result.ui).toBe(false);
    expect(result.deployable).toBe(false);
  });

  it('测试文件改动只跑静态检查与单测，不触发部署', () => {
    for (const filePath of ['src/sw/cdn-range.test.ts', 'src/sw/sw-cache-prune.test.ts']) {
      const result = flags([filePath]);
      expect(result.static, filePath).toBe(true);
      expect(result.test, filePath).toBe(true);
      expect(result.runtime, filePath).toBe(false);
      expect(result.build, filePath).toBe(false);
      expect(result.ui, filePath).toBe(false);
      expect(result.smoke, filePath).toBe(false);
      expect(result.deployable, filePath).toBe(false);
    }
  });

  it('纯 UI / 样式 / 文案改动走轻量多视口 UI E2E，不启动 102MB WASM 冒烟', () => {
    for (const filePath of [
      'src/index.css',
      'src/views/home.ts',
      'src/views/layout.ts',
      'src/i18n/zh.ts',
      'src/i18n/en.ts',
      'src/i18n/lessons-en.ts',
      'scripts/generate-seo.ts',
      'public/favicon.svg',
      'public/og-image.png',
      'public/003f5d8f6d3e6be0c866776b09a9c17f.txt',
    ]) {
      const result = flags([filePath]);
      expect(result.build, filePath).toBe(true);
      expect(result.ui, filePath).toBe(true);
      expect(result.smoke, filePath).toBe(false);
      expect(result.fullLessons, filePath).toBe(false);
      expect(result.deps, filePath).toBe(false);
      expect(result.deployable, filePath).toBe(true);
    }
  });

  it('纯性能基线配置改动不触发运行时 E2E 或部署，其它 config/ 与 public/ 仍 fail-closed', () => {
    const perf = flags(['config/perf-baseline.json']);
    expect(perf.runtime).toBe(false);
    expect(perf.smoke).toBe(false);
    expect(perf.fullLessons).toBe(false);
    expect(perf.build).toBe(false);
    expect(perf.deployable).toBe(false);

    for (const filePath of [
      'config/lean4-wasm64-runtime.json',
      'public/_redirects',
      'public/_routes.json',
      'public/unknown-runtime.bin',
    ]) {
      const result = flags([filePath]);
      expect(result.runtime, filePath).toBe(true);
      expect(result.smoke, filePath).toBe(true);
      expect(result.fullLessons, filePath).toBe(true);
      expect(result.deployable, filePath).toBe(true);
    }
  });

  it('课程内容改动触发增量课程 E2E 与 UI E2E，不触发启动冒烟', () => {
    const result = flags(['src/i18n/lessons-zh.ts']);
    expect(result.content).toBe(true);
    expect(result.lessons).toBe(true);
    expect(result.build).toBe(true);
    expect(result.ui).toBe(true);
    expect(result.smoke).toBe(false);
    expect(result.fullLessons).toBe(false);
    expect(result.deployable).toBe(true);
  });

  it('课程内容分片改动同样触发增量课程 E2E 与 UI E2E，不触发启动冒烟', () => {
    const result = flags(['src/i18n/lessons-content/zh/intro-1.ts']);
    expect(result.content).toBe(true);
    expect(result.lessons).toBe(true);
    expect(result.build).toBe(true);
    expect(result.ui).toBe(true);
    expect(result.smoke).toBe(false);
    expect(result.fullLessons).toBe(false);
    expect(result.deployable).toBe(true);
  });

  it('挑战内容改动同样走增量 E2E 与 UI E2E', () => {
    const result = flags(['src/challenges/challenges.ts']);
    expect(result.content).toBe(true);
    expect(result.challenges).toBe(true);
    expect(result.ui).toBe(true);
    expect(result.smoke).toBe(false);
    expect(result.fullLessons).toBe(false);
    expect(result.deployable).toBe(true);
  });

  it('运行时 / 资产 / LSP 改动才触发全量 E2E、UI E2E 与冒烟', () => {
    for (const filePath of [
      'src/sw/sw.ts',
      'src/sw/sw-download.ts',
      'src/sw/sw-cache-prune.ts',
      'src/sw/sw-progress.ts',
      'src/sw/sw-ranges.ts',
      'src/lean/lsp-completion.ts',
      'src/site/device.ts',
      'src/runtime/lean-recovery.ts',
      'src/runtime/lean-memory-guard.ts',
      'src/runtime/asset-sources.ts',
      'src/runtime/runtime-extensions.ts',
      'config/lean4-runtime.json',
      'functions/cdn/[[path]].ts',
      'public/_headers',
    ]) {
      const result = flags([filePath]);
      expect(result.runtime, filePath).toBe(true);
      expect(result.ui, filePath).toBe(true);
      expect(result.smoke, filePath).toBe(true);
      expect(result.fullLessons, filePath).toBe(true);
      expect(result.deployable, filePath).toBe(true);
    }
  });

  it('改动课程视图触发金丝雀课程 E2E + UI E2E，不触发 102MB 冒烟和全量课程', () => {
    const result = flags(['src/views/lesson.ts']);
    expect(result.app).toBe(true);
    expect(result.ui).toBe(true);
    expect(result.content).toBe(true);
    expect(result.canaryLesson).toBe(true);
    expect(result.canaryChallenge).toBe(false);
    expect(result.smoke).toBe(false);
    expect(result.fullLessons).toBe(false);
    expect(result.deployable).toBe(true);
  });

  it('改动挑战视图触发金丝雀挑战 E2E + UI E2E，不触发 102MB 冒烟和全量课程', () => {
    const result = flags(['src/views/challenge.ts']);
    expect(result.app).toBe(true);
    expect(result.ui).toBe(true);
    expect(result.content).toBe(true);
    expect(result.canaryChallenge).toBe(true);
    expect(result.canaryLesson).toBe(false);
    expect(result.smoke).toBe(false);
    expect(result.fullLessons).toBe(false);
  });

  it('改动 lean-panel 同时触发启动冒烟及课程/挑战金丝雀', () => {
    const result = flags(['src/components/lean-panel.ts']);
    expect(result.app).toBe(true);
    expect(result.ui).toBe(true);
    expect(result.smoke).toBe(true);
    expect(result.canaryLesson).toBe(true);
    expect(result.canaryChallenge).toBe(true);
    expect(result.fullLessons).toBe(false);
  });

  it('改动依赖文件触发 deps 审计与启动冒烟，不触发全量课程', () => {
    const result = flags(['package.json', 'pnpm-lock.yaml']);
    expect(result.deps).toBe(true);
    expect(result.build).toBe(true);
    expect(result.ui).toBe(true);
    expect(result.smoke).toBe(true);
    expect(result.fullLessons).toBe(false);
    expect(result.deployable).toBe(true);
  });

  it('改动 e2e-ui / e2e-resilience 脚本只触发构建与 UI E2E，不触发部署', () => {
    for (const script of ['scripts/e2e-ui.ts', 'scripts/e2e-resilience.ts']) {
      const result = flags([script]);
      expect(result.build, script).toBe(true);
      expect(result.ui, script).toBe(true);
      expect(result.smoke, script).toBe(false);
      expect(result.deployable, script).toBe(false);
    }
  });

  it('课程目录或加载器变化时回退到全量', () => {
    expect(flags(['src/i18n/lesson-catalog.ts']).fullLessons).toBe(true);
  });

  it('文档混入代码变更时不归类为纯文档', () => {
    expect(flags(['docs/CI.md', 'src/sw/sw.ts']).docsOnly).toBe(false);
  });

  it('空改动按全量处理，宁可多跑不漏跑', () => {
    const result = flags([]);
    expect(result.runtime).toBe(true);
    expect(result.ui).toBe(true);
    expect(result.smoke).toBe(true);
    expect(result.fullLessons).toBe(true);
    expect(result.deps).toBe(true);
    expect(result.deployable).toBe(true);
  });

  it('未知构建脚本 fails closed，自研 wasm32 运行时模块触发全量运行时与部署', () => {
    for (const file of [
      'src/runtime/lean-wasm32-runtime.ts',
      'src/runtime/lean-wasm32-glue.ts',
      'src/runtime/wasm32-process-worker.ts',
      'scripts/new-build-hook.ts',
    ]) {
      const result = flags([file]);
      expect(result.runtime, file).toBe(true);
      expect(result.build, file).toBe(true);
      expect(result.smoke, file).toBe(true);
      expect(result.fullLessons, file).toBe(true);
      expect(result.deployable, file).toBe(true);
    }
  });

  it('package.json 构建与补丁链路引用的所有脚本必须触发 build 且被视为可部署影响范围', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
      scripts?: Record<string, string>;
    };
    const referenced = new Set<string>();
    for (const key of ['predev', 'prebuild', 'build', 'build:web', 'build:sw']) {
      const cmd = String(pkg.scripts?.[key] ?? '');
      for (const match of cmd.matchAll(/\bscripts\/[A-Za-z0-9_.-]+\.ts\b/g)) {
        referenced.add(match[0]);
      }
    }
    expect(referenced.size).toBeGreaterThan(0);
    for (const file of referenced) {
      const result = flags([file]);
      expect(result.build, file).toBe(true);
      expect(result.deployable, file).toBe(true);
    }
  });
});

describe('CI 路径清单存在性防漂移守卫', () => {
  it('RUNTIME_EXACT 与 SMOKE_EXACT 中的所有字面文件路径必须在磁盘上真实存在', () => {
    for (const filePath of [...RUNTIME_EXACT, ...SMOKE_EXACT]) {
      expect(existsSync(filePath), `stale path in detect-changes.ts: ${filePath}`).toBe(true);
    }
  });

  it('mathlib-memory-e2e.yml 中的路径触发规则必须全部指向真实存在的文件', () => {
    const workflow = readFileSync('.github/workflows/mathlib-memory-e2e.yml', 'utf8');
    const pathsBlockMatch = /\bpaths:\s*\n((?:\s+-\s+['"][^'"]+['"]\s*\n?)+)/.exec(workflow);
    expect(pathsBlockMatch).not.toBeNull();
    const pathsBlock = pathsBlockMatch?.[1] ?? '';

    const entries = [...pathsBlock.matchAll(/^\s+-\s+['"]([^'"]+)['"]\s*$/gm)].map(
      (match) => match[1] ?? '',
    );
    expect(entries.length).toBeGreaterThan(0);

    for (const entry of entries) {
      if (!/[*?[\]{}]/.test(entry)) {
        expect(existsSync(entry), `stale literal path in mathlib-memory-e2e.yml: ${entry}`).toBe(
          true,
        );
      } else {
        const dir = path.dirname(entry);
        const prefix = path.basename(entry).replace(/\*.*$/, '');
        expect(existsSync(dir), `stale glob dir in mathlib-memory-e2e.yml: ${entry}`).toBe(true);
        const matches = readdirSync(dir).filter((name) => name.startsWith(prefix));
        expect(
          matches.length,
          `glob pattern in mathlib-memory-e2e.yml matched zero files: ${entry}`,
        ).toBeGreaterThan(0);
      }
    }
  });
});

describe('diff 行区间与课程归属', () => {
  it('解析 unified=0 的新文件侧区间', () => {
    expect(parseHunkRanges('@@ -1 +1 @@')).toEqual([{ start: 1, end: 1 }]);
    expect(parseHunkRanges('@@ -10,0 +11,0 @@')).toEqual([{ start: 11, end: 11 }]);
    expect(parseHunkRanges('@@ -5,3 +5,4 @@')).toEqual([{ start: 5, end: 8 }]);
  });

  const source = [
    'export const lessons = [',
    '  {',
    "    slug: 'a',",
    '    code: 1,',
    '  },',
    '  {',
    "    slug: 'b',",
    '    code: 2,',
    '  },',
    '];',
  ].join('\n');

  it('把每个 slug 扩展到所属对象区间', () => {
    expect(slugRanges(source)).toEqual([
      { slug: 'a', start: 2, end: 6 },
      { slug: 'b', start: 6, end: 10 },
    ]);
  });

  it('只命中改动所在的课程', () => {
    expect(slugsForHunks(source, [{ start: 4, end: 4 }])).toEqual({
      slugs: ['a'],
      outside: false,
    });
    expect(slugsForHunks(source, [{ start: 8, end: 8 }])).toEqual({
      slugs: ['b'],
      outside: false,
    });
  });

  it('改动落在对象之外时标记为无法细分', () => {
    expect(slugsForHunks(source, [{ start: 1, end: 1 }])).toEqual({ slugs: [], outside: true });
  });

  it('按分片汇总改动课程 slug，并去重保序', () => {
    const map: Record<string, { all: boolean; slugs: string[] }> = {
      'src/i18n/lessons-content/zh/intro-1.ts': { all: false, slugs: ['what-is-lean'] },
      'src/i18n/lessons-content/zh/math-1.ts': { all: false, slugs: ['what-is-lean', 'nat-add'] },
    };
    expect(
      resolveChangedLessonSlugs(
        [
          'src/i18n/lessons-content/zh/intro-1.ts',
          'src/i18n/lessons-content/zh/math-1.ts',
          'docs/README.md',
        ],
        'base',
        'head',
        ({ file }) => map[file] ?? { all: true, slugs: [] },
      ),
    ).toEqual({ all: false, slugs: ['what-is-lean', 'nat-add'] });
  });

  it('桶文件改动或任一分片无法细分/无命中 slug 时回退到全量', () => {
    expect(
      resolveChangedLessonSlugs(
        ['src/i18n/lessons-content/zh/intro-1.ts', 'src/i18n/lessons-zh.ts'],
        'base',
        'head',
        () => ({ all: false, slugs: ['what-is-lean'] }),
      ),
    ).toEqual({ all: true, slugs: [] });

    expect(
      resolveChangedLessonSlugs(
        ['src/i18n/lessons-content/zh/intro-1.ts', 'src/i18n/lessons-content/zh/eng.ts'],
        'base',
        'head',
        ({ file }) =>
          file.endsWith('eng.ts') ? { all: true, slugs: [] } : { all: false, slugs: ['a'] },
      ),
    ).toEqual({ all: true, slugs: [] });

    expect(
      resolveChangedLessonSlugs(['src/i18n/lessons-content/zh/intro-1.ts'], 'base', 'head', () => ({
        all: false,
        slugs: [],
      })),
    ).toEqual({ all: true, slugs: [] });
  });
});
