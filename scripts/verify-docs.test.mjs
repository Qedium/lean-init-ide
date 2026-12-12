// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkBilingualReadmeParity,
  checkRelativeMarkdownLinksAndImages,
  checkStaleArchitecturePhrases,
  verifyDocs,
} from './verify-docs.mjs';

const tempDirs = [];

const makeFixture = (files) => {
  const root = mkdtempSync(join(tmpdir(), 'verify-docs-'));
  tempDirs.push(root);
  const base = {
    'package.json': JSON.stringify({
      scripts: { lint: 'eslint .', test: 'vitest run' },
    }),
    'config/lean4-runtime.json': JSON.stringify({ runtime: 'Lean 4.35.0 Init' }),
    'src/i18n/lesson-catalog.ts': "export const LESSON_CATALOG = [{ slug: 'what-is-lean' }];",
    '.github/workflows/ci.yml': 'name: CI\n',
    'AGENTS.md': '# AGENTS\n\n## Map\n`src/i18n/lesson-catalog.ts`\n',
    'src/i18n/AGENTS.md': '# i18n AGENTS\n',
    'README.md':
      '# 项目\n\nLean 4.35.0 · 1 节课\n\n## 快速开始\n\n```bash\npnpm run lint\n```\n\n## 文档\n',
    'README.zh-CN.md': '# 项目\n\nLean 4.35.0 · 1 节课\n\n## 快速开始\n\n## 文档\n',
    'docs/CI.md':
      '**何时读我**：CI\n**单一事实来源**：[ci.yml](../.github/workflows/ci.yml)\n**维护边界**：CI\n\n# CI\n',
    'docs/README.md':
      '**何时读我**：索引\n**单一事实来源**：清单\n**维护边界**：目录\n\nLean 4.35.0 · 1\n',
  };
  const merged = { ...base, ...files };
  for (const [relPath, content] of Object.entries(merged)) {
    if (content === null) continue;
    const full = join(root, relPath);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, 'utf8');
  }
  return root;
};

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('verify-docs 文档不变量门禁', () => {
  it('当前仓库全部活文档通过不变量校验', () => {
    const errors = verifyDocs(resolve('.'));
    expect(errors).toEqual([]);
  });

  it('拦截断链、幽灵仓内路径、幽灵 pnpm run 命令、工作流缺漏与过期表述', () => {
    const root = makeFixture({
      'docs/BAD.md': [
        '**何时读我**：test',
        '**单一事实来源**：test',
        '**维护边界**：test',
        '断链：[missing](does-not-exist.md)',
        '幽灵路径：`src/ghost-file.ts`',
        '幽灵命令：`pnpm run ghost:cmd`',
        '过期表述：课程内容只能落在 Init 范围内',
      ].join('\n'),
      '.github/workflows/deploy.yml': 'name: Deploy\n',
    });

    const errors = verifyDocs(root);
    expect(errors.some((e) => e.includes('does-not-exist.md'))).toBe(true);
    expect(errors.some((e) => e.includes('src/ghost-file.ts'))).toBe(true);
    expect(errors.some((e) => e.includes('pnpm run ghost:cmd'))).toBe(true);
    expect(errors.some((e) => e.includes('deploy.yml'))).toBe(true);
    expect(errors.some((e) => e.includes('课程内容只能落在 Init 范围内'))).toBe(true);
  });

  it('不再按行数硬阻断 AGENTS.md，同时保留定位头缺漏拦截', () => {
    const relaxedRoot = makeFixture({
      'AGENTS.md': Array.from({ length: 400 }, (_, i) => `line ${i}`).join('\n'),
      'src/i18n/AGENTS.md': Array.from({ length: 300 }, (_, i) => `line ${i}`).join('\n'),
      'README.md':
        '# Project\n\nLean 4.35.0 · 1 lesson\n\n## Quick Start\n\n## Docs\n\n## Thanks\n',
      'README.zh-CN.md': '# 项目\n\nLean 4.35.0 · 1 节课\n\n## 快速开始\n\n## 文档\n\n## 致谢\n',
      'docs/LATE_HEADER.md': [
        '# Title',
        ...Array.from({ length: 14 }, () => ''),
        '**何时读我**：说明',
        '**单一事实来源**：说明',
        '**维护边界**：说明',
        '',
        '## Overview',
      ].join('\n'),
    });
    expect(verifyDocs(relaxedRoot)).toEqual([]);

    const failingRoot = makeFixture({
      'docs/NO_HEADER.md': '# 没写定位头\n',
    });

    const errors = verifyDocs(failingRoot);
    expect(errors.some((e) => e.includes('docs/NO_HEADER.md'))).toBe(true);
  });

  it('拦截旧组织名 lean-online 回流', () => {
    const root = makeFixture({
      'docs/OLD_ORG.md': [
        '**何时读我**：test',
        '**单一事实来源**：test',
        '**维护边界**：test',
        '旧链接：[runtime](https://github.com/lean-online/lean4-wasm)',
      ].join('\n'),
    });

    const errors = verifyDocs(root);
    expect(errors.some((e) => e.includes('lean-online'))).toBe(true);
  });

  it('英文文档使用英文定位头，并校验英文 CI 工作流登记', () => {
    const okRoot = makeFixture({
      'docs/EN_OK.en.md':
        '**Read this when**: test\n**Single source of truth**: test\n**Maintenance boundary**: test\n\n## Overview\n',
      'docs/CI.en.md':
        '**Read this when**: CI\n**Single source of truth**: [ci.yml](../.github/workflows/ci.yml)\n**Maintenance boundary**: CI\n\n# CI\n',
    });
    expect(verifyDocs(okRoot)).toEqual([]);

    const badRoot = makeFixture({
      'docs/EN_BAD.en.md':
        '**何时读我**：test\n**单一事实来源**：test\n**维护边界**：test\n\n## Overview\n',
      'docs/CI.en.md':
        '**Read this when**: CI\n**Single source of truth**: CI\n**Maintenance boundary**: CI\n\n# CI\n',
      '.github/workflows/deploy.yml': 'name: Deploy\n',
    });
    const errors = verifyDocs(badRoot);
    expect(errors.some((e) => e.includes('docs/EN_BAD.en.md'))).toBe(true);
    expect(errors.some((e) => e.includes('docs/CI.en.md') && e.includes('deploy.yml'))).toBe(true);
    expect(errors.some((e) => e.includes('docs/CI.en.md') && e.includes('ci.yml'))).toBe(true);
  });

  it('拦截非 CI 来源的性能基线与 PERF-FACTS 托管区块手工漂移', async () => {
    const { PERF_FACTS_END, PERF_FACTS_START, renderPerfFactsBlock } =
      await import('./sync-perf-docs.mjs');

    const baseline = {
      schemaVersion: 1,
      source: 'github-actions',
      workflow: '.github/workflows/perf-baseline.yml',
      runner: 'ubuntu-latest',
      browser: 'chrome',
      runId: 46617654739,
      runUrl: 'https://github.com/Qedium/lean-init-ide/actions/runs/46617654739',
      commit: 'a'.repeat(40),
      measuredAt: '2026-12-01T09:51:17Z',
      runs: 2,
      metrics: {
        wasm32: {
          coldStartMs: 7103,
          hotStartMs: 651,
          coldDiagMs: 4314,
          hotDiagMs: 4247,
          coldJsHeapPeakBytes: 30671349,
          hotJsHeapPeakBytes: 28008326,
          coldLinearMemoryPeakBytes: 463994880,
          hotLinearMemoryPeakBytes: 463994880,
        },
        wasm64: {
          coldStartMs: 6495,
          hotStartMs: 1234,
          coldDiagMs: 4698,
          hotDiagMs: 4725,
          coldJsHeapPeakBytes: 349700129,
          hotJsHeapPeakBytes: 148862059,
          coldLinearMemoryPeakBytes: 1380909056,
          hotLinearMemoryPeakBytes: 1432190976,
          coldOpfsBytes: 303495911,
        },
      },
    };

    const syncedRoot = makeFixture({
      'config/perf-baseline.json': JSON.stringify(baseline),
      'docs/OPERATIONS.md': `**何时读我**：运维\n**单一事实来源**：[perf-baseline.json](../config/perf-baseline.json)\n**维护边界**：运维\n\n${PERF_FACTS_START}\n${renderPerfFactsBlock(baseline, 'zh')}\n${PERF_FACTS_END}\n`,
      'docs/OPERATIONS.en.md': `**Read this when**: Ops\n**Single source of truth**: [perf-baseline.json](../config/perf-baseline.json)\n**Maintenance boundary**: Ops\n\n${PERF_FACTS_START}\n${renderPerfFactsBlock(baseline, 'en')}\n${PERF_FACTS_END}\n`,
    });
    expect(verifyDocs(syncedRoot)).toEqual([]);

    const driftedDocRoot = makeFixture({
      'config/perf-baseline.json': JSON.stringify(baseline),
      'docs/OPERATIONS.md': `**何时读我**：运维\n**单一事实来源**：运维\n**维护边界**：运维\n\n${PERF_FACTS_START}\n手工瞎改 100ms\n${PERF_FACTS_END}\n`,
      'docs/OPERATIONS.en.md': `**Read this when**: Ops\n**Single source of truth**: Ops\n**Maintenance boundary**: Ops\n\n${PERF_FACTS_START}\n${renderPerfFactsBlock(baseline, 'en')}\n${PERF_FACTS_END}\n`,
    });
    expect(verifyDocs(driftedDocRoot).some((e) => e.includes('PERF-FACTS'))).toBe(true);

    const localFakeRoot = makeFixture({
      'config/perf-baseline.json': JSON.stringify({ ...baseline, source: 'local-macbook' }),
      'docs/OPERATIONS.md': `**何时读我**：运维\n**单一事实来源**：运维\n**维护边界**：运维\n`,
      'docs/OPERATIONS.en.md': `**Read this when**: Ops\n**Single source of truth**: Ops\n**Maintenance boundary**: Ops\n`,
    });
    expect(verifyDocs(localFakeRoot).some((e) => e.includes('github-actions'))).toBe(true);
  });

  it('拦截 README / CONTRIBUTING / ISSUE_TEMPLATE 与 Discussions 失步或引用已关闭工单', () => {
    const syncedDiscussions = [
      'https://github.com/Qedium/lean-init-ide/discussions/74',
      'https://github.com/Qedium/lean-init-ide/discussions/154',
    ].join('\n');

    const okRoot = makeFixture({
      '.github/ISSUE_TEMPLATE/config.yml':
        'contact_links:\n  - url: https://github.com/Qedium/lean-init-ide/discussions/154\n',
      'README.md': `# Project\n\nLean 4.35.0 · 1\n\n${syncedDiscussions}\n`,
      'README.zh-CN.md': `# 项目\n\nLean 4.35.0 · 1\n\n${syncedDiscussions}\n`,
      'CONTRIBUTING.md': `# 贡献\n\n${syncedDiscussions}\n`,
      'CONTRIBUTING.en.md': `# Contributing\n\n${syncedDiscussions}\n`,
    });
    expect(verifyDocs(okRoot)).toEqual([]);

    const badRoot = makeFixture({
      '.github/ISSUE_TEMPLATE/config.yml':
        'contact_links:\n  - url: https://github.com/Qedium/lean-init-ide/discussions/154\n',
      'README.md':
        '# Project\n\nLean 4.35.0 · 1\n\nhttps://github.com/Qedium/lean-init-ide/discussions/74\nhttps://github.com/Qedium/lean-init-ide/issues/76\n',
      'README.zh-CN.md':
        '# 项目\n\nLean 4.35.0 · 1\n\nhttps://github.com/Qedium/lean-init-ide/discussions/74\nhttps://github.com/Qedium/lean-init-ide/discussions/75\n',
      'CONTRIBUTING.md': '# 贡献\n\nhttps://github.com/Qedium/lean-init-ide/discussions/74\n',
      'CONTRIBUTING.en.md':
        '# Contributing\n\nhttps://github.com/Qedium/lean-init-ide/discussions/74\n',
    });

    const errors = verifyDocs(badRoot);
    expect(errors.some((e) => e.includes('issues/76'))).toBe(true);
    expect(errors.some((e) => e.includes('README.md') && e.includes('discussions/154'))).toBe(true);
    expect(errors.some((e) => e.includes('README.md') && e.includes('discussions/75'))).toBe(true);
    expect(errors.some((e) => e.includes('CONTRIBUTING.md') && e.includes('discussions/154'))).toBe(
      true,
    );
  });

  it('校验浏览器 Agent QA 文档双语配对并在 docs/README 索引登记', () => {
    const missingIndexRoot = makeFixture({
      'docs/BROWSER-QA.md': '**何时读我**：QA\n**单一事实来源**：QA\n**维护边界**：QA\n\n# QA\n',
    });
    const errors = verifyDocs(missingIndexRoot);
    expect(errors.some((e) => e.includes('docs/BROWSER-QA.en.md'))).toBe(true);
    expect(errors.some((e) => e.includes('docs/README.md') && e.includes('BROWSER-QA.md'))).toBe(
      true,
    );
  });

  it('wasm64 启用 mathlib-full 按需加载时，拦截文档与 UI 文案中的旧子集残留和清单失步', () => {
    const w64Manifest = JSON.stringify({
      arch: 'wasm64',
      cacheKey: 'w64-testkey',
      leanVersion: '4.36.0',
      runtime: 'Lean 4.36.0 Init (wasm64)',
      extensions: [
        {
          id: 'mathlib-full',
          label: 'Mathlib',
          mode: 'on-demand',
          requires: ['std'],
          depIndexAsset: { name: 'mathlib-ondemand-index.json.zst' },
          assets: [
            { name: 'lean-mathlib-full-64.index.json' },
            { name: 'lean-mathlib-full-64-00.pack.zst.bin' },
            { name: 'lean-mathlib-full-64-01.pack.zst.bin' },
          ],
        },
      ],
    });

    const syncedRoot = makeFixture({
      'config/lean4-wasm64-runtime.json': w64Manifest,
      'README.md': '# Project\n\nLean 4.35.0 · 1 lesson · 10,035 modules\n',
      'README.zh-CN.md': '# 项目\n\nLean 4.35.0 · 1 节课 · 10,035 模块\n',
      'docs/README.md':
        '**何时读我**：索引\n**单一事实来源**：清单\n**维护边界**：目录\n\nLean 4.35.0 · 1 · 10,035\n',
      'docs/MATHLIB-SUBSET.md': [
        '**何时读我**：Mathlib',
        '**单一事实来源**：w64-testkey / 4.36.0 / mathlib-full / on-demand / mathlib-ondemand-index.json.zst / 2 分片',
        '**维护边界**：wasm64',
        '',
        '支持全量 Mathlib 4（10,035 模块）。',
      ].join('\n'),
      'src/i18n/core/zh.ts': "export const coreZh = { note: '全量 Mathlib 4（10,035 模块）' };",
    });
    expect(verifyDocs(syncedRoot)).toEqual([]);

    const driftedRoot = makeFixture({
      'config/lean4-wasm64-runtime.json': w64Manifest,
      'README.md': '# Project\n\nLean 4.35.0 · 1 lesson · 189 .olean modules, not full Mathlib\n',
      'README.zh-CN.md': '# 项目\n\nLean 4.35.0 · 1 节课 · Mathlib 教学子集\n',
      'docs/README.md':
        '**何时读我**：索引\n**单一事实来源**：清单\n**维护边界**：目录\n\nLean 4.35.0 · 1\n',
      'docs/MATHLIB-SUBSET.md': [
        '**何时读我**：Mathlib',
        '**单一事实来源**：old-key',
        '**维护边界**：wasm64',
        '',
        '这里没有 ring / linarith / norm_num。',
      ].join('\n'),
      'src/i18n/core/zh.ts': "export const coreZh = { limits: '不含 Lean / Lake / Mathlib' };",
    });

    const errors = verifyDocs(driftedRoot);
    expect(
      errors.some((e) => e.includes('docs/MATHLIB-SUBSET.md') && e.includes('w64-testkey')),
    ).toBe(true);
    expect(
      errors.some(
        (e) =>
          e.includes('docs/MATHLIB-SUBSET.md') && e.includes('mathlib-ondemand-index.json.zst'),
      ),
    ).toBe(true);
    expect(errors.some((e) => e.includes('README.md') && e.includes('189 .olean'))).toBe(true);
    expect(
      errors.some((e) => e.includes('README.zh-CN.md') && e.includes('Mathlib 教学子集')),
    ).toBe(true);
    expect(
      errors.some(
        (e) => e.includes('src/i18n/core/zh.ts') && e.includes('不含 Lean / Lake / Mathlib'),
      ),
    ).toBe(true);
  });

  it('校验 wasm32 扩展名、挑战数与 NNG 关卡数 SSOT 同步', () => {
    const badCountsRoot = makeFixture({
      'config/lean4-runtime.json': JSON.stringify({
        runtime: 'Lean 4.35.0 Init',
        extensions: [{ id: 'std', label: 'Std' }],
      }),
      'src/challenges/challenges.ts': "export const CHALLENGES = [{ slug: 'a' }, { slug: 'b' }];",
      'src/games/nng-levels-tutorial.ts':
        "export const NNG = [{ slug: 't1' }, { slug: 't2' }, { slug: 't3' }];",
      'src/i18n/challenges/zh.ts': "export const challengesZh = { lead: '共 99 道挑战' };",
      'src/i18n/nng/zh.ts': "export const nngZh = { lead: '共 88 关' };",
    });

    const errors = verifyDocs(badCountsRoot);
    expect(errors.some((e) => e.includes('README.md') && e.includes('Std'))).toBe(true);
    expect(errors.some((e) => e.includes('src/i18n/challenges/zh.ts') && e.includes('2'))).toBe(
      true,
    );
    expect(errors.some((e) => e.includes('src/i18n/nng/zh.ts') && e.includes('3'))).toBe(true);
  });

  it('校验 PR 模板与活文档中的简体中文多语言折叠块必须置顶', () => {
    const okRoot = makeFixture({
      '.github/PULL_REQUEST_TEMPLATE.md':
        '<!-- comment -->\n<details>\n<summary>简体中文</summary>\n中文摘要\n</details>\n\n## Summary\nEnglish summary\n',
    });
    expect(verifyDocs(okRoot)).toEqual([]);

    const badRoot = makeFixture({
      '.github/PULL_REQUEST_TEMPLATE.md':
        '## Summary\nEnglish summary text here.\n\n<details>\n<summary>简体中文</summary>\n中文摘要\n</details>\n',
    });
    const errors = verifyDocs(badRoot);
    expect(
      errors.some((e) => e.includes('.github/PULL_REQUEST_TEMPLATE.md') && e.includes('必须置顶')),
    ).toBe(true);
  });

  it('以 package.json engines.node 与 packageManager 为 SSOT 校验工具链版本与 PR 模板命令', () => {
    const syncedRoot = makeFixture({
      'package.json': JSON.stringify({
        engines: { node: '>=24' },
        packageManager: 'pnpm@12.18.0',
        scripts: { lint: 'eslint .', test: 'vitest run' },
      }),
      '.node-version': '24\n',
      '.github/workflows/ci.yml':
        'name: CI\njobs:\n  a:\n    steps:\n      - with:\n          node-version: 24\n',
      '.github/PULL_REQUEST_TEMPLATE.md':
        '<details><summary>简体中文</summary>摘要</details>\n\n## Summary\n- [x] `pnpm run lint`\n',
      'AGENTS.md': '# AGENTS\n\nNode >= 24\n`src/i18n/lesson-catalog.ts`\n',
      'README.md': '# Project\n\nLean 4.35.0 · 1 lesson · Node 24+ · pnpm 12\n',
      'README.zh-CN.md': '# 项目\n\nLean 4.35.0 · 1 节课 · Node 24+ · pnpm 12\n',
    });
    expect(verifyDocs(syncedRoot)).toEqual([]);

    const driftedRoot = makeFixture({
      'package.json': JSON.stringify({
        engines: { node: '>=24' },
        packageManager: 'pnpm@12.18.0',
        scripts: { lint: 'eslint .' },
      }),
      '.node-version': '20\n',
      '.github/workflows/ci.yml':
        'name: CI\njobs:\n  a:\n    steps:\n      - with:\n          node-version: 20\n',
      '.github/PULL_REQUEST_TEMPLATE.md':
        '<details><summary>简体中文</summary>摘要</details>\n\n## Summary\n- [x] `pnpm run ghost-cmd`\n',
      'AGENTS.md': '# AGENTS\n\nNode >= 24\n`src/i18n/lesson-catalog.ts`\n',
      'README.md': '# Project\n\nLean 4.35.0 · 1 lesson\n',
      'README.zh-CN.md': '# 项目\n\nLean 4.35.0 · 1 节课 · 三个 workflow\n',
    });
    const errors = verifyDocs(driftedRoot);
    expect(errors.some((e) => e.includes('.node-version') && e.includes('20'))).toBe(true);
    expect(errors.some((e) => e.includes('.github/workflows/ci.yml') && e.includes('20'))).toBe(
      true,
    );
    expect(errors.some((e) => e.includes('README.md') && e.includes('Node 24+'))).toBe(true);
    expect(errors.some((e) => e.includes('README.md') && e.includes('pnpm 12'))).toBe(true);
    expect(errors.some((e) => e.includes('README.zh-CN.md') && e.includes('三个 workflow'))).toBe(
      true,
    );
    expect(
      errors.some(
        (e) => e.includes('.github/PULL_REQUEST_TEMPLATE.md') && e.includes('pnpm run ghost-cmd'),
      ),
    ).toBe(true);
  });
  it('校验 docs/ 下全部专题文档的中英配对、顶部互链与 README 索引闭环', () => {
    const badRoot = makeFixture({
      'docs/README.md':
        '**何时读我**：索引\n**单一事实来源**：清单\n**维护边界**：目录\n\nLean 4.35.0 · 1\n[CI](CI.md)\n',
      'docs/README.en.md':
        '**Read this when**: index\n**Single source of truth**: manifest\n**Maintenance boundary**: index\n\nLean 4.35.0 · 1\n[CI](CI.en.md)\n',
      'docs/CI.md':
        '**何时读我**：CI\n**单一事实来源**：[ci.yml](../.github/workflows/ci.yml)\n**维护边界**：CI\n\n简体中文 | [English](CI.en.md)\n',
      'docs/CI.en.md':
        '**Read this when**: CI\n**Single source of truth**: [ci.yml](../.github/workflows/ci.yml)\n**Maintenance boundary**: CI\n\n[简体中文](CI.md) | English\n',
      'docs/NEW_GUIDE.md':
        '**何时读我**：指南\n**单一事实来源**：代码\n**维护边界**：指南\n\n# 新指南\n',
    });

    const errors = verifyDocs(badRoot);
    expect(errors.some((e) => e.includes('docs/NEW_GUIDE.en.md'))).toBe(true);
    expect(errors.some((e) => e.includes('docs/README.md') && e.includes('NEW_GUIDE.md'))).toBe(
      true,
    );
  });

  it('拦截 package.json 中新增的 verify:* / check:* 门禁脚本未在开发文档双语登记', () => {
    const badRoot = makeFixture({
      'package.json': JSON.stringify({
        scripts: {
          lint: 'eslint .',
          test: 'vitest run',
          'verify:docs': 'node scripts/verify-docs.mjs',
          'check:new-gate': 'node scripts/check-new-gate.mjs',
        },
      }),
      'docs/DEVELOPMENT.md':
        '**何时读我**：开发\n**单一事实来源**：pkg\n**维护边界**：开发\n\n`pnpm run verify:docs`\n',
      'docs/DEVELOPMENT.en.md':
        '**Read this when**: dev\n**Single source of truth**: pkg\n**Maintenance boundary**: dev\n\n`pnpm run verify:docs`\n',
    });

    const errors = verifyDocs(badRoot);
    expect(
      errors.some((e) => e.includes('docs/DEVELOPMENT.md') && e.includes('check:new-gate')),
    ).toBe(true);
    expect(
      errors.some((e) => e.includes('docs/DEVELOPMENT.en.md') && e.includes('check:new-gate')),
    ).toBe(true);
  });

  it('校验 AGENTS.md 代码块中的 vitest run / node 仓内路径，且不误伤普通教程文档', () => {
    const okRoot = makeFixture({
      'scripts/check-ok.mjs': 'console.log("ok");\n',
      'src/i18n/sample.test.ts': 'export {};\n',
      'AGENTS.md': [
        '# AGENTS',
        '',
        '```bash',
        'pnpm exec vitest run --maxWorkers=2 --no-coverage src/i18n/ src/i18n/sample.test.ts',
        'NODE_ENV=test node scripts/check-ok.mjs --dry-run',
        'node -e "console.log(\'src/does-not-exist.ts\')"',
        '```',
      ].join('\n'),
      'docs/TUTORIAL.md': [
        '**何时读我**：教程',
        '**单一事实来源**：示例',
        '**维护边界**：教程',
        '',
        '```bash',
        'pnpm exec vitest run src/example-only.test.ts',
        'node scripts/example-only.mjs',
        '```',
      ].join('\n'),
    });
    expect(verifyDocs(okRoot)).toEqual([]);

    const badRoot = makeFixture({
      'AGENTS.md': [
        '# AGENTS',
        '',
        '```bash',
        'pnpm exec vitest run --maxWorkers=2 src/challenges.test.ts',
        'node scripts/ghost-script.mjs',
        '```',
      ].join('\n'),
      'src/i18n/AGENTS.md': [
        '# i18n AGENTS',
        '',
        '```bash',
        'pnpm exec vitest run src/sw-*.test.ts',
        '```',
      ].join('\n'),
    });
    const errors = verifyDocs(badRoot);
    expect(
      errors.some((e) => e.includes('AGENTS.md') && e.includes('src/challenges.test.ts')),
    ).toBe(true);
    expect(
      errors.some((e) => e.includes('AGENTS.md') && e.includes('scripts/ghost-script.mjs')),
    ).toBe(true);
    expect(
      errors.some((e) => e.includes('src/i18n/AGENTS.md') && e.includes('src/sw-*.test.ts')),
    ).toBe(true);
  });

  it('校验 AGENTS.md 行内反引号仓内 glob 至少匹配 1 个真实文件，排除占位符且不误伤普通文档', () => {
    const okRoot = makeFixture({
      'scripts/helper.mjs': 'export {};\n',
      'AGENTS.md': [
        '# AGENTS',
        '',
        '有效通配：`src/i18n/*.ts`、`scripts/*.mjs`、`.github/workflows/*.yml`',
        '占位符与非仓内排除：`docs/<NAME>*.md`、`public/wasm-lean4/*.bin`、`https://*.modelscope.cn`、`agent/*`',
      ].join('\n'),
      'docs/TUTORIAL.md': [
        '**何时读我**：教程',
        '**单一事实来源**：示例',
        '**维护边界**：教程',
        '',
        '普通文档示例：`src/sw-*.ts`',
      ].join('\n'),
    });
    expect(verifyDocs(okRoot)).toEqual([]);

    const badRoot = makeFixture({
      'AGENTS.md': ['# AGENTS', '', '陈旧通配：`src/sw-*.ts`、`scripts/assets/**`'].join('\n'),
      'src/i18n/AGENTS.md': '# i18n AGENTS\n\n失效通配：`functions/legacy-*.ts`\n',
    });
    const errors = verifyDocs(badRoot);
    expect(errors.some((e) => e.includes('AGENTS.md') && e.includes('src/sw-*.ts'))).toBe(true);
    expect(errors.some((e) => e.includes('AGENTS.md') && e.includes('scripts/assets/**'))).toBe(
      true,
    );
    expect(
      errors.some((e) => e.includes('src/i18n/AGENTS.md') && e.includes('functions/legacy-*.ts')),
    ).toBe(true);
  });

  it('校验相对路径 Markdown 链接与图片存在性（剥离 #anchor 与 ?query，扫描 docs/**/*.md，忽略外链与代码块）', () => {
    const okRoot = makeFixture({
      'docs/assets/demo.png': 'fake-png',
      'docs/guides/sub.md': [
        '# Sub Guide',
        '',
        '有效相对链接：[CI](../CI.md?view=full#top)',
        '有效相对图片：![demo](../assets/demo.png?v=1#gh-light-mode-only)',
        '外链与锚点：[web](https://example.com) [mail](mailto:a@b.com) [sec](#sub-guide)',
        '```md',
        '![ignored](docs/assets/not-real.png)',
        '[ignored](does-not-exist.md)',
        '```',
      ].join('\n'),
      'docs/archive/legacy.md': '![archived-broken](missing.png)\n[archived-broken](missing.md)\n',
      'README.md':
        '# Project\n\nLean 4.35.0 · 1\n\n![demo](docs/assets/demo.png?v=1)\n\n## Quick Start\n\n[guide](docs/guides/sub.md?ref=1#sub-guide)\n\n## Docs\n',
      'README.zh-CN.md':
        '# 项目\n\nLean 4.35.0 · 1\n\n![演示](./docs/assets/demo.png#top)\n\n## 快速开始\n\n[指南](docs/guides/sub.md#sub-guide)\n\n## 文档\n',
    });
    expect(verifyDocs(okRoot)).toEqual([]);

    const directOk = checkRelativeMarkdownLinksAndImages(
      okRoot,
      'README.md',
      '![ok](docs/assets/demo.png?raw=1#pic)\n[ok](docs/CI.md?tab=1#ci)\n',
    );
    expect(directOk).toEqual([]);

    const badRoot = makeFixture({
      'README.md':
        '# Project\n\nLean 4.35.0 · 1\n\n![broken](docs/assets/missing.png?v=2#dark)\n\n## Quick Start\n\n[broken](docs/MISSING.md?foo=1#sec)\n\n## Docs\n',
      'README.zh-CN.md':
        '# 项目\n\nLean 4.35.0 · 1\n\n![broken](docs/assets/missing.png?v=2#dark)\n\n## 快速开始\n\n## 文档\n',
      'docs/guides/broken-sub.md':
        '# Broken Sub\n\n![sub-img](../assets/ghost.png)\n[sub-link](../GHOST.md?x=1)\n',
    });
    const errors = verifyDocs(badRoot);
    expect(
      errors.some((e) => e.includes('README.md') && e.includes('docs/assets/missing.png')),
    ).toBe(true);
    expect(errors.some((e) => e.includes('README.md') && e.includes('docs/MISSING.md'))).toBe(true);
    expect(
      errors.some(
        (e) => e.includes('docs/guides/broken-sub.md') && e.includes('../assets/ghost.png'),
      ),
    ).toBe(true);
    expect(
      errors.some((e) => e.includes('docs/guides/broken-sub.md') && e.includes('../GHOST.md')),
    ).toBe(true);
  });

  it('校验双语 README.md 与 README.zh-CN.md 的二级标题数量与本地配图集合 1:1 对齐（忽略代码块内 ##）', () => {
    const enSynced = [
      '# Project',
      '[![Badge](https://img.shields.io/badge/en-only-blue)](https://example.com)',
      '![Shot](docs/assets/shot.png)',
      '## Overview',
      '```md',
      '## Heading inside fence should be ignored',
      '![Ignored](docs/assets/fence-only.png)',
      '```',
      '## Architecture',
    ].join('\n');
    const zhSynced = [
      '# 项目',
      '[![徽章](https://img.shields.io/badge/zh-only-orange)](https://example.com)',
      '![截图](./docs/assets/shot.png?v=1)',
      '## 概览',
      '## 架构',
    ].join('\n');
    expect(checkBilingualReadmeParity(enSynced, zhSynced)).toEqual([]);

    const zhDrifted = ['# 项目', '![截图](docs/assets/zh-extra.png)', '## 概览'].join('\n');
    const parityErrors = checkBilingualReadmeParity(enSynced, zhDrifted);
    expect(parityErrors.some((e) => e.includes('二级标题 (##) 数量不一致'))).toBe(true);
    expect(
      parityErrors.some((e) => e.includes('README.zh-CN.md') && e.includes('docs/assets/shot.png')),
    ).toBe(true);
    expect(
      parityErrors.some((e) => e.includes('README.md') && e.includes('docs/assets/zh-extra.png')),
    ).toBe(true);

    const driftedRoot = makeFixture({
      'docs/assets/shot.png': 'fake-png',
      'README.md':
        '# Project\n\nLean 4.35.0 · 1\n\n![Shot](docs/assets/shot.png)\n\n## A\n\n## B\n',
      'README.zh-CN.md': '# 项目\n\nLean 4.35.0 · 1\n\n## A\n',
    });
    const rootErrors = verifyDocs(driftedRoot);
    expect(rootErrors.some((e) => e.includes('二级标题 (##) 数量不一致'))).toBe(true);
    expect(rootErrors.some((e) => e.includes('docs/assets/shot.png'))).toBe(true);
  });

  it('拦截核心文档中已废弃的浏览器直连/回退魔搭镜像表述，不误伤 Node 构建说明与历史 ADR', () => {
    expect(
      checkStaleArchitecturePhrases(
        'docs/ARCHITECTURE.md',
        '魔搭镜像（`modelscope.cn`）仅保留给 Node 构建与探活脚本（`fetch:assets`）使用，浏览器端无跨源镜像回退源。',
      ),
    ).toEqual([]);
    expect(
      checkStaleArchitecturePhrases(
        'docs/ARCHITECTURE.en.md',
        'Both the ModelScope mirror (`modelscope.cn`) and GitHub Release remain Node-only for build scripts (`fetch:assets`).',
      ),
    ).toEqual([]);
    expect(
      checkStaleArchitecturePhrases(
        'docs/DECISIONS.md',
        '历史决策曾考虑失败回退魔搭与 fallback to ModelScope。',
      ),
    ).toEqual([]);

    expect(
      checkStaleArchitecturePhrases('README.zh-CN.md', '主源失败回退魔搭镜像。').length,
    ).toBeGreaterThan(0);
    expect(
      checkStaleArchitecturePhrases('README.md', 'Assets fallback to ModelScope on failure.')
        .length,
    ).toBeGreaterThan(0);
    expect(
      checkStaleArchitecturePhrases('docs/ARCHITECTURE.md', '旧版设计支持浏览器直连魔搭镜像。')
        .length,
    ).toBeGreaterThan(0);
    expect(
      checkStaleArchitecturePhrases(
        'docs/ARCHITECTURE.en.md',
        'Uses a ModelScope fallback in the browser.',
      ).length,
    ).toBeGreaterThan(0);

    const badRoot = makeFixture({
      'README.md':
        '# Project\n\nLean 4.35.0 · 1\n\n## Quick Start\n\nFalls back to ModelScope when R2 fails.\n\n## Docs\n',
      'README.zh-CN.md':
        '# 项目\n\nLean 4.35.0 · 1\n\n## 快速开始\n\n主源失败回退魔搭镜像。\n\n## 文档\n',
      'docs/ARCHITECTURE.md':
        '**何时读我**：架构\n**单一事实来源**：代码\n**维护边界**：架构\n\n支持回退魔搭镜像。\n',
      'docs/ARCHITECTURE.en.md':
        '**Read this when**: arch\n**Single source of truth**: code\n**Maintenance boundary**: arch\n\nBrowser fetches directly from ModelScope.\n',
      'docs/DECISIONS.md':
        '**何时读我**：ADR\n**单一事实来源**：历史\n**维护边界**：ADR\n\n历史记录：曾讨论过失败回退魔搭。\n',
    });
    const errors = verifyDocs(badRoot);
    expect(errors.some((e) => e.includes('README.md') && e.includes('ModelScope'))).toBe(true);
    expect(errors.some((e) => e.includes('README.zh-CN.md') && e.includes('魔搭'))).toBe(true);
    expect(errors.some((e) => e.includes('docs/ARCHITECTURE.md') && e.includes('魔搭'))).toBe(true);
    expect(
      errors.some((e) => e.includes('docs/ARCHITECTURE.en.md') && e.includes('ModelScope')),
    ).toBe(true);
    expect(errors.some((e) => e.includes('docs/DECISIONS.md'))).toBe(false);
  });
});
