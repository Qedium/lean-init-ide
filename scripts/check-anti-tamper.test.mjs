import { describe, expect, it } from 'vitest';
import { evaluateAntiTamper, isProtectedGatePath } from './check-anti-tamper.mjs';

describe('CI 防篡改门禁（Anti-Tamper）', () => {
  it('识别所有受保护工作流、门禁脚本、配置文件与 Agent 监工路径', () => {
    expect(isProtectedGatePath('.github/workflows/ci.yml')).toBe(true);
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
    expect(isProtectedGatePath('scripts/trae-hook-guard.mjs')).toBe(true);

    expect(isProtectedGatePath('src/games/nng-levels-implication.ts')).toBe(false);
    expect(isProtectedGatePath('src/sw/sw-download.test.ts')).toBe(false);
    expect(isProtectedGatePath('scripts/verify-docs.test.mjs')).toBe(false);
    expect(isProtectedGatePath('scripts/check-anti-tamper.test.mjs')).toBe(false);
    expect(isProtectedGatePath('scripts/e2e-nng.mjs')).toBe(false);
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
});
