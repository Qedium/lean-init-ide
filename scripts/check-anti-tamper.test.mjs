import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  collectChangedPaths,
  evaluateAntiTamper,
  isProtectedGatePath,
} from './check-anti-tamper.mjs';

describe('CI 防篡改门禁（Anti-Tamper）', () => {
  it('识别所有受保护工作流、门禁脚本、E2E/网关脚本、配置文件与 Agent 监工路径', () => {
    expect(isProtectedGatePath('.github/workflows/ci.yml')).toBe(true);
    expect(isProtectedGatePath('.github/workflows/pr-governance.yml')).toBe(true);
    expect(isProtectedGatePath('.github/actions/e2e-prepare/action.yml')).toBe(true);
    expect(isProtectedGatePath('.trae/hooks.json')).toBe(true);
    expect(isProtectedGatePath('AGENTS.md')).toBe(true);
    expect(isProtectedGatePath('src/i18n/AGENTS.md')).toBe(true);
    expect(isProtectedGatePath('scripts/AGENTS.md')).toBe(true);
    expect(isProtectedGatePath('scripts/sync-perf-docs.mjs')).toBe(true);
    expect(isProtectedGatePath('./vitest.config.ts')).toBe(true);
    expect(isProtectedGatePath('eslint.config.js')).toBe(true);
    expect(isProtectedGatePath('config/perf-baseline.json')).toBe(true);
    expect(isProtectedGatePath('scripts/verify-docs.mjs')).toBe(true);
    expect(isProtectedGatePath('scripts/check-anti-tamper.mjs')).toBe(true);
    expect(isProtectedGatePath('scripts/check-agent-guard.mjs')).toBe(true);
    expect(isProtectedGatePath('scripts/check-agent-guard.test.mjs')).toBe(true);
    expect(isProtectedGatePath('scripts/check-pr-scope.mjs')).toBe(true);
    expect(isProtectedGatePath('.github/trae-hook-guard.json')).toBe(true);
    expect(isProtectedGatePath('scripts/e2e-nng.mjs')).toBe(true);
    expect(isProtectedGatePath('scripts/e2e-ui.mjs')).toBe(true);
    expect(isProtectedGatePath('scripts/e2e/helpers.mjs')).toBe(true);
    expect(isProtectedGatePath('scripts/smoke.mjs')).toBe(true);
    expect(isProtectedGatePath('scripts/local-gateway.mjs')).toBe(true);

    expect(isProtectedGatePath('src/games/nng-levels-implication.ts')).toBe(false);
    expect(isProtectedGatePath('src/sw/sw-download.test.ts')).toBe(false);
    expect(isProtectedGatePath('scripts/verify-docs.test.mjs')).toBe(false);
    expect(isProtectedGatePath('scripts/check-anti-tamper.test.mjs')).toBe(false);
    expect(isProtectedGatePath('scripts/check-pr-scope.test.mjs')).toBe(false);
    expect(isProtectedGatePath('scripts/e2e/helpers.test.mjs')).toBe(false);
  });

  it('未带 allow-gate-edit 标签修改受保护路径时给出对外部贡献者友好的双语指引', () => {
    const blocked = evaluateAntiTamper({
      changedPaths: ['src/games/nng-levels.ts', '.github/workflows/ci.yml', 'vitest.config.ts'],
      labels: ['enhancement'],
      eventName: 'pull_request',
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.protectedHits).toEqual(['.github/workflows/ci.yml', 'vitest.config.ts']);
    expect(blocked.reason).toContain('allow-gate-edit');
    expect(blocked.reason).toContain('External contributors');
    expect(blocked.reason).toContain('维护者审阅');
    expect(blocked.reason).toContain('git checkout origin/main');
  });

  it('带有 allow-gate-edit 标签或仅修改业务/测试文件时放行', () => {
    const authorized = evaluateAntiTamper({
      changedPaths: ['.github/workflows/ci.yml', '.trae/hooks.json'],
      labels: ['allow-gate-edit'],
      eventName: 'pull_request',
    });
    expect(authorized.ok).toBe(true);
    expect(authorized.bypassed).toBe(true);

    const normal = evaluateAntiTamper({
      changedPaths: ['src/games/games-set-theory.ts', 'src/sw/sw-download.test.ts'],
      labels: [],
      eventName: 'pull_request',
    });
    expect(normal.ok).toBe(true);
    expect(normal.bypassed).toBe(false);
  });

  it('豁免 github-actions[bot] 在 chore/perf-baseline-sync 分支自动更新 config/perf-baseline.json', () => {
    const botAllowed = evaluateAntiTamper({
      changedPaths: ['config/perf-baseline.json', 'docs/OPERATIONS.md', 'docs/OPERATIONS.en.md'],
      labels: [],
      eventName: 'pull_request',
      author: 'github-actions[bot]',
      headRef: 'chore/perf-baseline-sync',
    });
    expect(botAllowed.ok).toBe(true);
    expect(botAllowed.bypassed).toBe(true);

    // 同一 bot 在错误分支或触碰其他受保护文件时仍应拦截
    const wrongBranch = evaluateAntiTamper({
      changedPaths: ['config/perf-baseline.json'],
      labels: [],
      eventName: 'pull_request',
      author: 'github-actions[bot]',
      headRef: 'feat/other',
    });
    expect(wrongBranch.ok).toBe(false);

    const extraProtected = evaluateAntiTamper({
      changedPaths: ['config/perf-baseline.json', '.github/workflows/ci.yml'],
      labels: [],
      eventName: 'pull_request',
      author: 'github-actions[bot]',
      headRef: 'chore/perf-baseline-sync',
    });
    expect(extraProtected.ok).toBe(false);

    const humanBlocked = evaluateAntiTamper({
      changedPaths: ['config/perf-baseline.json'],
      labels: [],
      eventName: 'pull_request',
      author: 'alice',
      headRef: 'chore/perf-baseline-sync',
    });
    expect(humanBlocked.ok).toBe(false);
  });

  it('base 分支前进修改受保护文件时，三点 diff 不误报 PR 分支，且无共同祖先时回退两点 diff', () => {
    const repoDir = mkdtempSync(join(tmpdir(), 'anti-tamper-git-'));
    const git = (...args) =>
      execFileSync('git', args, {
        cwd: repoDir,
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: 'Test',
          GIT_AUTHOR_EMAIL: 'test@example.com',
          GIT_COMMITTER_NAME: 'Test',
          GIT_COMMITTER_EMAIL: 'test@example.com',
        },
      }).trim();
    const write = (relPath, content) => {
      const fullPath = join(repoDir, relPath);
      mkdirSync(dirname(fullPath), { recursive: true });
      writeFileSync(fullPath, content);
    };

    try {
      git('init', '-b', 'main');
      write('src/views/home.ts', 'export const home = 1;\n');
      git('add', '.');
      git('commit', '-m', 'init');

      git('checkout', '-b', 'feat/demo');
      write('src/games/nng-levels.ts', 'export const level = 1;\n');
      git('add', '.');
      git('commit', '-m', 'feat: update nng');

      git('checkout', 'main');
      write('.github/workflows/ci.yml', 'name: ci\n');
      git('add', '.');
      git('commit', '-m', 'ci: update workflow on main');

      const changedPaths = collectChangedPaths({ base: 'main', head: 'feat/demo', cwd: repoDir });
      expect(changedPaths).toEqual(['src/games/nng-levels.ts']);
      expect(
        evaluateAntiTamper({ changedPaths, labels: [], eventName: 'pull_request' }),
      ).toMatchObject({ ok: true, bypassed: false, protectedHits: [] });

      // 无共同祖先（orphan 分支）时回退到两点 diff，仍能正常返回差异而不是报错
      git('checkout', '--orphan', 'orphan/branch');
      git('rm', '-rf', '.');
      write('docs/note.md', 'hello\n');
      git('add', '.');
      git('commit', '-m', 'orphan commit');
      const fallbackPaths = collectChangedPaths({
        base: 'main',
        head: 'orphan/branch',
        cwd: repoDir,
      });
      expect(fallbackPaths).toContain('docs/note.md');
      expect(fallbackPaths).toContain('.github/workflows/ci.yml');
    } finally {
      rmSync(repoDir, { recursive: true, force: true });
    }
  });
});
