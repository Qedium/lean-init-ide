import { describe, expect, it } from 'vitest';
import {
  analyzePrDiff,
  parseUnifiedDiff,
  renderPrDiffMarkdown,
  STICKY_COMMENT_MARKER,
} from './pr-diff-summary.mjs';

const makeDiff = (path, { status = 'modified', added = [], removed = [] } = {}) => {
  const lines = [`diff --git a/${path} b/${path}`];
  if (status === 'added') {
    lines.push('new file mode 100644', '--- /dev/null', `+++ b/${path}`);
  } else if (status === 'deleted') {
    lines.push('deleted file mode 100644', `--- a/${path}`, '+++ /dev/null');
  } else {
    lines.push(`--- a/${path}`, `+++ b/${path}`);
  }
  lines.push('@@ -1,1 +1,1 @@');
  for (const line of removed) lines.push(`-${line}`);
  for (const line of added) lines.push(`+${line}`);
  return `${lines.join('\n')}\n`;
};

describe('parseUnifiedDiff', () => {
  it('解析新增、修改与删除文件的路径及增删行', () => {
    const raw = [
      makeDiff('docs/CI.md', { added: ['new line'], removed: ['old line'] }),
      makeDiff('src/views/foo.ts', { status: 'added', added: ['export const x = 1;'] }),
      makeDiff('src/views/old.ts', { status: 'deleted', removed: ['export const y = 2;'] }),
    ].join('\n');

    const parsed = parseUnifiedDiff(raw);
    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toMatchObject({ path: 'docs/CI.md', status: 'modified' });
    expect(parsed[1]).toMatchObject({ path: 'src/views/foo.ts', status: 'added' });
    expect(parsed[2]).toMatchObject({ path: 'src/views/old.ts', status: 'deleted' });
  });
});

describe('analyzePrDiff', () => {
  it('纯文档/单测/i18n 改动且无断言下降时分配 review:fast（i18n 同步带 impact:curriculum）', () => {
    const diff = [
      makeDiff('docs/CI.md', { added: ['Updated workflow table'] }),
      makeDiff('src/i18n/zh.ts', { added: ["title: '测试'"] }),
      makeDiff('src/views/home.test.ts', {
        added: ["it('renders', () => {", '  expect(true).toBe(true);', '});'],
      }),
    ].join('\n');

    const report = analyzePrDiff(diff);
    expect(report.labels.review).toBe('review:fast');
    expect(report.labels.impact).toEqual(['impact:curriculum']);
    expect(report.labels.all).toEqual(['review:fast', 'impact:curriculum']);
    expect(report.l3_test_entropy.test_files_touched).toBe(1);
    expect(report.l3_test_entropy.assertion_delta).toMatchObject({
      added: 2,
      removed: 0,
      net_delta: 2,
      warning: false,
    });
  });

  it('课程或视图等 L1 改动且未触碰运行时/TCB 时分配 review:standard + impact:curriculum', () => {
    const diff = [
      makeDiff('src/lessons/intro.ts', { added: ['export const lesson = 1;'] }),
      makeDiff('public/manifest.webmanifest', { added: ['"name": "Lean IDE"'] }),
    ].join('\n');

    const report = analyzePrDiff(diff);
    expect(report.labels.review).toBe('review:standard');
    expect(report.labels.impact).toEqual(['impact:curriculum']);
    expect(report.l1_curriculum_surface.touched_files).toEqual([
      'public/manifest.webmanifest',
      'src/lessons/intro.ts',
    ]);
  });

  it('触碰运行时或 TCB 安全边界（src/lean、src/sw、.github/workflows、scripts/check-*）时升级 review:deep', () => {
    const diff = [
      makeDiff('src/lean/client.ts', { added: ['sendRequest();'] }),
      makeDiff('.github/workflows/ci.yml', { added: ['merge_group:'] }),
      makeDiff('scripts/check-pr-body.mjs', { added: ['export const x = 1;'] }),
    ].join('\n');

    const report = analyzePrDiff(diff);
    expect(report.labels.review).toBe('review:deep');
    expect(report.labels.impact).toEqual(['impact:runtime', 'impact:tcb']);
    expect(report.l2_runtime_tcb.red_team_recommended).toBe(true);
    expect(report.l2_runtime_tcb.runtime_files).toEqual(['src/lean/client.ts']);
    expect(report.l2_runtime_tcb.tcb_files).toEqual([
      '.github/workflows/ci.yml',
      'scripts/check-pr-body.mjs',
    ]);
  });

  it('净测试断言下降时发出警告并升级 review:deep', () => {
    const diff = makeDiff('scripts/check-pr-body.test.mjs', {
      removed: ["it('case 1', () => {", '  expect(1).toBe(1);', '  assert.equal(1, 1);', '});'],
      added: ["test('case 1', () => {});"],
    });

    const report = analyzePrDiff(diff);
    expect(report.labels.review).toBe('review:deep');
    expect(report.labels.impact).toEqual([]);
    expect(report.l3_test_entropy.assertion_delta).toMatchObject({
      added: 1,
      removed: 3,
      net_delta: -2,
      warning: true,
    });
  });
});

describe('renderPrDiffMarkdown', () => {
  it('输出包含粘性标记与 L1/L2/L3 雷达表的 Markdown 摘要', () => {
    const diff = [
      makeDiff('public/coi-serviceworker.js', {
        status: 'added',
        added: ['self.addEventListener'],
      }),
      makeDiff('src/challenges/c1.test.ts', { removed: ['expect(a).toBe(b);'] }),
    ].join('\n');
    const report = analyzePrDiff(diff, { baseRef: 'origin/main', headRef: 'HEAD' });
    const md = renderPrDiffMarkdown(report);

    expect(md).toContain(STICKY_COMMENT_MARKER);
    expect(md).toContain('<details>\n<summary>简体中文</summary>');
    expect(md.indexOf('<summary>简体中文</summary>')).toBeLessThan(
      md.indexOf('## Qedium PR Structured Diff Radar'),
    );
    expect(md).toContain('| **L1** | Curriculum & Public Surface |');
    expect(md).toContain('| **L2** | Runtime & TCB Security Boundary |');
    expect(md).toContain('| **L3** | Test & Code Health / Entropy |');
    expect(md).toContain('`review:deep`');
    expect(md).toContain('`impact:runtime`');
    expect(md).toContain('`impact:tcb`');
    expect(md).toContain('Net test assertions decreased');
  });
});

describe('pr-diff-summary rename & quoted path guards', () => {
  it('classifies renamed TCB files by oldPath and blocks review:fast', () => {
    const diff = [
      'diff --git a/scripts/check-anti-tamper.mjs b/docs/check-anti-tamper.md',
      'similarity index 90%',
      'rename from scripts/check-anti-tamper.mjs',
      'rename to docs/check-anti-tamper.md',
      '--- a/scripts/check-anti-tamper.mjs',
      '+++ b/docs/check-anti-tamper.md',
      '@@ -1 +1 @@',
      '-const x = 1;',
      '+const x = 2;',
    ].join('\n');

    const report = analyzePrDiff(diff);
    expect(report.l2_runtime_tcb.tcb_files).toEqual(['scripts/check-anti-tamper.mjs']);
    expect(report.labels.review).toBe('review:deep');
    expect(report.labels.impact).toContain('impact:tcb');
    expect(report.lines_added).toBe(1);
    expect(report.lines_removed).toBe(1);
  });

  it('tracks assertion drops when renaming out of test files and handles quoted spaced paths without double counting', () => {
    const diff = [
      'diff --git a/src/foo.test.ts b/src/foo-disabled.ts',
      'rename from src/foo.test.ts',
      'rename to src/foo-disabled.ts',
      '--- a/src/foo.test.ts',
      '+++ b/src/foo-disabled.ts',
      '@@ -1 +1 @@',
      '-expect(true).toBe(true);',
      '+// removed',
      'diff --git "a/src/my suite.test.ts" "b/src/my suite 2.test.ts"',
      'rename from "src/my suite.test.ts"',
      'rename to "src/my suite 2.test.ts"',
      '--- "a/src/my suite.test.ts"',
      '+++ "b/src/my suite 2.test.ts"',
      '@@ -1 +1 @@',
      '-expect(1).toBe(1);',
      '+expect(2).toBe(2);',
    ].join('\n');

    const report = analyzePrDiff(diff);
    expect(report.l3_test_entropy.assertion_delta.per_file).toHaveLength(2);
    expect(report.l3_test_entropy.assertion_delta).toMatchObject({
      added: 1,
      removed: 2,
      net_delta: -1,
      warning: true,
    });
    expect(report.labels.review).toBe('review:deep');
    expect(report.lines_added).toBe(2);
    expect(report.lines_removed).toBe(2);
  });
});
