// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  PERF_FACTS_END,
  PERF_FACTS_START,
  renderPerfFactsBlock,
  type PerfBaseline,
} from './sync-perf-docs.ts';
import {
  checkBilingualReadmeParity,
  checkRelativeMarkdownLinksAndImages,
  checkStaleArchitecturePhrases,
  verifyDocs,
} from './verify-docs.ts';

const tempDirs: string[] = [];

const makeZhDoc = (
  body: string,
  { read = '测试', ssot = '测试', boundary = '测试' } = {},
): string =>
  [`**何时读我**：${read}`, `**单一事实来源**：${ssot}`, `**维护边界**：${boundary}`, '', body]
    .join('\n')
    .concat('\n');

const makeEnDoc = (
  body: string,
  { read = 'test', ssot = 'test', boundary = 'test' } = {},
): string =>
  [
    `**Read this when**: ${read}`,
    `**Single source of truth**: ${ssot}`,
    `**Maintenance boundary**: ${boundary}`,
    '',
    body,
  ]
    .join('\n')
    .concat('\n');

const makePerfBaseline = (overrides: Partial<PerfBaseline> = {}): PerfBaseline => ({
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
  ...overrides,
});

const makeWasm64MathlibFullManifest = (): string =>
  JSON.stringify({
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

const makeFixture = (files: Record<string, string | null> = {}): string => {
  const root = mkdtempSync(join(tmpdir(), 'verify-docs-'));
  tempDirs.push(root);
  const base: Record<string, string | null> = {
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
    'docs/CI.md': makeZhDoc('# CI', {
      read: 'CI',
      ssot: '[ci.yml](../.github/workflows/ci.yml)',
      boundary: 'CI',
    }),
    'docs/README.md': makeZhDoc('Lean 4.35.0 · 1', {
      read: '索引',
      ssot: '清单',
      boundary: '目录',
    }),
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

const expectErrorMatching = (errors: string[], ...fragments: string[]): void => {
  expect(errors.some((e) => fragments.every((fragment) => e.includes(fragment)))).toBe(true);
};

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('verifyDocs: 仓库活文档整体校验', () => {
  it('当前仓库全部活文档通过不变量校验', () => {
    expect(verifyDocs(resolve('.'))).toEqual([]);
  });
});

describe('checkRelativeMarkdownLinksAndImages / checkLinksAndPaths / checkCommands: 链接、路径、命令与过期表述', () => {
  it('校验相对路径 Markdown 链接与图片存在性，剥离 query/anchor 并忽略外链、代码块与 docs/archive', () => {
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
    expectErrorMatching(errors, 'README.md', 'docs/assets/missing.png');
    expectErrorMatching(errors, 'README.md', 'docs/MISSING.md');
    expectErrorMatching(errors, 'docs/guides/broken-sub.md', '../assets/ghost.png');
    expectErrorMatching(errors, 'docs/guides/broken-sub.md', '../GHOST.md');
  });

  it('拦截断链、幽灵仓内路径、幽灵 pnpm run 命令、未登记工作流与过期表述', () => {
    const root = makeFixture({
      'docs/BAD.md': makeZhDoc(
        [
          '断链：[missing](does-not-exist.md)',
          '幽灵路径：`src/ghost-file.ts`',
          '幽灵命令：`pnpm run ghost:cmd`',
          '过期表述：课程内容只能落在 Init 范围内',
        ].join('\n'),
      ),
      '.github/workflows/deploy.yml': 'name: Deploy\n',
    });

    const errors = verifyDocs(root);
    expectErrorMatching(errors, 'does-not-exist.md');
    expectErrorMatching(errors, 'src/ghost-file.ts');
    expectErrorMatching(errors, 'pnpm run ghost:cmd');
    expectErrorMatching(errors, 'deploy.yml');
    expectErrorMatching(errors, '课程内容只能落在 Init 范围内');
  });

  it('拦截旧组织名 lean-online 链接或表述回流', () => {
    const root = makeFixture({
      'docs/OLD_ORG.md': makeZhDoc('旧链接：[runtime](https://github.com/lean-online/lean4-wasm)'),
    });

    const errors = verifyDocs(root);
    expectErrorMatching(errors, 'lean-online');
  });
});

describe('AGENTS.md 校验（结构与代码块/行内通配路径）', () => {
  it('允许长篇 AGENTS.md（不设行数硬上限）', () => {
    const root = makeFixture({
      'AGENTS.md': Array.from({ length: 400 }, (_, i) => `line ${i}`).join('\n'),
      'src/i18n/AGENTS.md': Array.from({ length: 300 }, (_, i) => `line ${i}`).join('\n'),
      'README.md':
        '# Project\n\nLean 4.35.0 · 1 lesson\n\n## Quick Start\n\n## Docs\n\n## Thanks\n',
      'README.zh-CN.md': '# 项目\n\nLean 4.35.0 · 1 节课\n\n## 快速开始\n\n## 文档\n\n## 致谢\n',
    });
    expect(verifyDocs(root)).toEqual([]);
  });

  it('校验 AGENTS.md 代码块中的 vitest run 与 node 仓内路径，且不误伤普通教程文档', () => {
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
      'docs/TUTORIAL.md': makeZhDoc(
        [
          '```bash',
          'pnpm exec vitest run src/example-only.test.ts',
          'node scripts/example-only.mjs',
          '```',
        ].join('\n'),
        { read: '教程', ssot: '示例', boundary: '教程' },
      ),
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
    expectErrorMatching(errors, 'AGENTS.md', 'src/challenges.test.ts');
    expectErrorMatching(errors, 'AGENTS.md', 'scripts/ghost-script.mjs');
    expectErrorMatching(errors, 'src/i18n/AGENTS.md', 'src/sw-*.test.ts');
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
      'docs/TUTORIAL.md': makeZhDoc('普通文档示例：`src/sw-*.ts`', {
        read: '教程',
        ssot: '示例',
        boundary: '教程',
      }),
    });
    expect(verifyDocs(okRoot)).toEqual([]);

    const badRoot = makeFixture({
      'AGENTS.md': ['# AGENTS', '', '陈旧通配：`src/sw-*.ts`、`scripts/assets/**`'].join('\n'),
      'src/i18n/AGENTS.md': '# i18n AGENTS\n\n失效通配：`functions/legacy-*.ts`\n',
    });
    const errors = verifyDocs(badRoot);
    expectErrorMatching(errors, 'AGENTS.md', 'src/sw-*.ts');
    expectErrorMatching(errors, 'AGENTS.md', 'scripts/assets/**');
    expectErrorMatching(errors, 'src/i18n/AGENTS.md', 'functions/legacy-*.ts');
  });
});

describe('定位头与多语言折叠块校验（extractHeaderWindow / checkBilingualFoldPlacement）', () => {
  it('允许定位头位于首个 H2 之前，并拦截缺少定位头的中文文档', () => {
    const okRoot = makeFixture({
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
    expect(verifyDocs(okRoot)).toEqual([]);

    const failingRoot = makeFixture({
      'docs/NO_HEADER.md': '# 没写定位头\n',
    });
    expectErrorMatching(verifyDocs(failingRoot), 'docs/NO_HEADER.md');
  });

  it('英文 .en.md 文档要求使用英文定位头，且 docs/CI.en.md 需与工作流清单同步', () => {
    const okRoot = makeFixture({
      'docs/EN_OK.en.md': makeEnDoc('## Overview'),
      'docs/CI.en.md': makeEnDoc('# CI', {
        read: 'CI',
        ssot: '[ci.yml](../.github/workflows/ci.yml)',
        boundary: 'CI',
      }),
    });
    expect(verifyDocs(okRoot)).toEqual([]);

    const badRoot = makeFixture({
      'docs/EN_BAD.en.md': makeZhDoc('## Overview'),
      'docs/CI.en.md': makeEnDoc('# CI', { read: 'CI', ssot: 'CI', boundary: 'CI' }),
      '.github/workflows/deploy.yml': 'name: Deploy\n',
    });
    const errors = verifyDocs(badRoot);
    expectErrorMatching(errors, 'docs/EN_BAD.en.md');
    expectErrorMatching(errors, 'docs/CI.en.md', 'deploy.yml');
    expectErrorMatching(errors, 'docs/CI.en.md', 'ci.yml');
  });

  it('要求 PR 模板与活文档中的简体中文多语言折叠块置顶', () => {
    const okRoot = makeFixture({
      '.github/PULL_REQUEST_TEMPLATE.md':
        '<!-- comment -->\n<details>\n<summary>简体中文</summary>\n中文摘要\n</details>\n\n## Summary\nEnglish summary\n',
    });
    expect(verifyDocs(okRoot)).toEqual([]);

    const badRoot = makeFixture({
      '.github/PULL_REQUEST_TEMPLATE.md':
        '## Summary\nEnglish summary text here.\n\n<details>\n<summary>简体中文</summary>\n中文摘要\n</details>\n',
    });
    expectErrorMatching(verifyDocs(badRoot), '.github/PULL_REQUEST_TEMPLATE.md', '必须置顶');
  });
});

describe('checkBilingualReadmeParity / checkDocsBilingualParityAndIndex / checkBrowserQaPlaybookIndexed: 双语对齐与索引闭环', () => {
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
    expectErrorMatching(parityErrors, '二级标题 (##) 数量不一致');
    expectErrorMatching(parityErrors, 'README.zh-CN.md', 'docs/assets/shot.png');
    expectErrorMatching(parityErrors, 'README.md', 'docs/assets/zh-extra.png');

    const driftedRoot = makeFixture({
      'docs/assets/shot.png': 'fake-png',
      'README.md':
        '# Project\n\nLean 4.35.0 · 1\n\n![Shot](docs/assets/shot.png)\n\n## A\n\n## B\n',
      'README.zh-CN.md': '# 项目\n\nLean 4.35.0 · 1\n\n## A\n',
    });
    const rootErrors = verifyDocs(driftedRoot);
    expectErrorMatching(rootErrors, '二级标题 (##) 数量不一致');
    expectErrorMatching(rootErrors, 'docs/assets/shot.png');
  });

  it('校验 docs/ 下全部专题文档的中英配对、顶部互链与 README 索引闭环', () => {
    const badRoot = makeFixture({
      'docs/README.md': makeZhDoc('Lean 4.35.0 · 1\n[CI](CI.md)', {
        read: '索引',
        ssot: '清单',
        boundary: '目录',
      }),
      'docs/README.en.md': makeEnDoc('Lean 4.35.0 · 1\n[CI](CI.en.md)', {
        read: 'index',
        ssot: 'manifest',
        boundary: 'index',
      }),
      'docs/CI.md': makeZhDoc('简体中文 | [English](CI.en.md)', {
        read: 'CI',
        ssot: '[ci.yml](../.github/workflows/ci.yml)',
        boundary: 'CI',
      }),
      'docs/CI.en.md': makeEnDoc('[简体中文](CI.md) | English', {
        read: 'CI',
        ssot: '[ci.yml](../.github/workflows/ci.yml)',
        boundary: 'CI',
      }),
      'docs/NEW_GUIDE.md': makeZhDoc('# 新指南', {
        read: '指南',
        ssot: '代码',
        boundary: '指南',
      }),
    });

    const errors = verifyDocs(badRoot);
    expectErrorMatching(errors, 'docs/NEW_GUIDE.en.md');
    expectErrorMatching(errors, 'docs/README.md', 'NEW_GUIDE.md');
  });

  it('校验浏览器 Agent QA 文档双语配对并在 docs/README 索引登记', () => {
    const missingIndexRoot = makeFixture({
      'docs/BROWSER-QA.md': makeZhDoc('# QA', { read: 'QA', ssot: 'QA', boundary: 'QA' }),
    });
    const errors = verifyDocs(missingIndexRoot);
    expectErrorMatching(errors, 'docs/BROWSER-QA.en.md');
    expectErrorMatching(errors, 'docs/README.md', 'BROWSER-QA.md');
  });
});

describe('checkStaleArchitecturePhrases: 识别核心文档里的过时架构表述', () => {
  it('拦截核心文档中浏览器直连或回退魔搭镜像的表述，且不误伤 Node 构建说明与历史 ADR', () => {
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
      'docs/ARCHITECTURE.md': makeZhDoc('支持回退魔搭镜像。', {
        read: '架构',
        ssot: '代码',
        boundary: '架构',
      }),
      'docs/ARCHITECTURE.en.md': makeEnDoc('Browser fetches directly from ModelScope.', {
        read: 'arch',
        ssot: 'code',
        boundary: 'arch',
      }),
      'docs/DECISIONS.md': makeZhDoc('历史记录：曾讨论过失败回退魔搭。', {
        read: 'ADR',
        ssot: '历史',
        boundary: 'ADR',
      }),
    });
    const errors = verifyDocs(badRoot);
    expectErrorMatching(errors, 'README.md', 'ModelScope');
    expectErrorMatching(errors, 'README.zh-CN.md', '魔搭');
    expectErrorMatching(errors, 'docs/ARCHITECTURE.md', '魔搭');
    expectErrorMatching(errors, 'docs/ARCHITECTURE.en.md', 'ModelScope');
    expect(errors.some((e) => e.includes('docs/DECISIONS.md'))).toBe(false);
  });
});

describe('checkCommunityChannelSync: 社区入口与 Discussions 同步', () => {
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
    expectErrorMatching(errors, 'issues/76');
    expectErrorMatching(errors, 'README.md', 'discussions/154');
    expectErrorMatching(errors, 'README.md', 'discussions/75');
    expectErrorMatching(errors, 'CONTRIBUTING.md', 'discussions/154');
  });
});

describe('checkToolchainSync / checkGateScriptsDocumented: 工具链与门禁脚本 SSOT 同步', () => {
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
    expectErrorMatching(errors, '.node-version', '20');
    expectErrorMatching(errors, '.github/workflows/ci.yml', '20');
    expectErrorMatching(errors, 'README.md', 'Node 24+');
    expectErrorMatching(errors, 'README.md', 'pnpm 12');
    expectErrorMatching(errors, 'README.zh-CN.md', '三个 workflow');
    expectErrorMatching(errors, '.github/PULL_REQUEST_TEMPLATE.md', 'pnpm run ghost-cmd');
  });

  it('拦截 package.json 中 verify:* / check:* 门禁脚本未在开发文档双语登记', () => {
    const badRoot = makeFixture({
      'package.json': JSON.stringify({
        scripts: {
          lint: 'eslint .',
          test: 'vitest run',
          'verify:docs': 'node scripts/verify-docs.mjs',
          'check:new-gate': 'node scripts/check-new-gate.mjs',
        },
      }),
      'docs/DEVELOPMENT.md': makeZhDoc('`pnpm run verify:docs`', {
        read: '开发',
        ssot: 'pkg',
        boundary: '开发',
      }),
      'docs/DEVELOPMENT.en.md': makeEnDoc('`pnpm run verify:docs`', {
        read: 'dev',
        ssot: 'pkg',
        boundary: 'dev',
      }),
    });

    const errors = verifyDocs(badRoot);
    expectErrorMatching(errors, 'docs/DEVELOPMENT.md', 'check:new-gate');
    expectErrorMatching(errors, 'docs/DEVELOPMENT.en.md', 'check:new-gate');
  });
});

describe('checkSingleSourcesOfTruth: 运行时清单、内容计数与性能基线同步', () => {
  it('wasm64 启用 mathlib-full 按需加载时，拦截文档与 UI 文案中的旧子集残留和清单失步', () => {
    const w64Manifest = makeWasm64MathlibFullManifest();

    const syncedRoot = makeFixture({
      'config/lean4-wasm64-runtime.json': w64Manifest,
      'README.md': '# Project\n\nLean 4.35.0 · 1 lesson · 10,035 modules\n',
      'README.zh-CN.md': '# 项目\n\nLean 4.35.0 · 1 节课 · 10,035 模块\n',
      'docs/README.md': makeZhDoc('Lean 4.35.0 · 1 · 10,035', {
        read: '索引',
        ssot: '清单',
        boundary: '目录',
      }),
      'docs/MATHLIB-SUBSET.md': makeZhDoc('支持全量 Mathlib 4（10,035 模块）。', {
        read: 'Mathlib',
        ssot: 'w64-testkey / 4.36.0 / mathlib-full / on-demand / mathlib-ondemand-index.json.zst / 2 分片',
        boundary: 'wasm64',
      }),
      'src/i18n/core/zh.ts': "export const coreZh = { note: '全量 Mathlib 4（10,035 模块）' };",
    });
    expect(verifyDocs(syncedRoot)).toEqual([]);

    const driftedRoot = makeFixture({
      'config/lean4-wasm64-runtime.json': w64Manifest,
      'README.md': '# Project\n\nLean 4.35.0 · 1 lesson · 189 .olean modules, not full Mathlib\n',
      'README.zh-CN.md': '# 项目\n\nLean 4.35.0 · 1 节课 · Mathlib 教学子集\n',
      'docs/README.md': makeZhDoc('Lean 4.35.0 · 1', {
        read: '索引',
        ssot: '清单',
        boundary: '目录',
      }),
      'docs/MATHLIB-SUBSET.md': makeZhDoc('这里没有 ring / linarith / norm_num。', {
        read: 'Mathlib',
        ssot: 'old-key',
        boundary: 'wasm64',
      }),
      'src/i18n/core/zh.ts': "export const coreZh = { limits: '不含 Lean / Lake / Mathlib' };",
    });

    const errors = verifyDocs(driftedRoot);
    expectErrorMatching(errors, 'docs/MATHLIB-SUBSET.md', 'w64-testkey');
    expectErrorMatching(errors, 'docs/MATHLIB-SUBSET.md', 'mathlib-ondemand-index.json.zst');
    expectErrorMatching(errors, 'README.md', '189 .olean');
    expectErrorMatching(errors, 'README.zh-CN.md', 'Mathlib 教学子集');
    expectErrorMatching(errors, 'src/i18n/core/zh.ts', '不含 Lean / Lake / Mathlib');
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
    expectErrorMatching(errors, 'README.md', 'Std');
    expectErrorMatching(errors, 'src/i18n/challenges/zh.ts', '2');
    expectErrorMatching(errors, 'src/i18n/nng/zh.ts', '3');
  });

  it('拦截非 CI 来源的性能基线与 PERF-FACTS 托管区块手工漂移', () => {
    const baseline = makePerfBaseline();

    const syncedRoot = makeFixture({
      'config/perf-baseline.json': JSON.stringify(baseline),
      'docs/OPERATIONS.md': makeZhDoc(
        `${PERF_FACTS_START}\n${renderPerfFactsBlock(baseline, 'zh')}\n${PERF_FACTS_END}`,
        {
          read: '运维',
          ssot: '[perf-baseline.json](../config/perf-baseline.json)',
          boundary: '运维',
        },
      ),
      'docs/OPERATIONS.en.md': makeEnDoc(
        `${PERF_FACTS_START}\n${renderPerfFactsBlock(baseline, 'en')}\n${PERF_FACTS_END}`,
        {
          read: 'Ops',
          ssot: '[perf-baseline.json](../config/perf-baseline.json)',
          boundary: 'Ops',
        },
      ),
    });
    expect(verifyDocs(syncedRoot)).toEqual([]);

    const driftedDocRoot = makeFixture({
      'config/perf-baseline.json': JSON.stringify(baseline),
      'docs/OPERATIONS.md': makeZhDoc(`${PERF_FACTS_START}\n手工瞎改 100ms\n${PERF_FACTS_END}`, {
        read: '运维',
        ssot: '运维',
        boundary: '运维',
      }),
      'docs/OPERATIONS.en.md': makeEnDoc(
        `${PERF_FACTS_START}\n${renderPerfFactsBlock(baseline, 'en')}\n${PERF_FACTS_END}`,
        { read: 'Ops', ssot: 'Ops', boundary: 'Ops' },
      ),
    });
    expectErrorMatching(verifyDocs(driftedDocRoot), 'PERF-FACTS');

    const localFakeRoot = makeFixture({
      'config/perf-baseline.json': JSON.stringify(makePerfBaseline({ source: 'local-macbook' })),
      'docs/OPERATIONS.md': makeZhDoc('', { read: '运维', ssot: '运维', boundary: '运维' }),
      'docs/OPERATIONS.en.md': makeEnDoc('', { read: 'Ops', ssot: 'Ops', boundary: 'Ops' }),
    });
    expectErrorMatching(verifyDocs(localFakeRoot), 'github-actions');
  });
});
