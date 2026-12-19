import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '..');
const CONFIG_PATH = resolve(REPO_ROOT, '.github/trae-hook-guard.json');
const SIBLING_ENGINE_PATH = resolve(REPO_ROOT, '../.github/scripts/trae-hook-guard.mjs');
const HAS_SIBLING_ENGINE = existsSync(SIBLING_ENGINE_PATH);

const readGuardConfig = () => JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));

describe('Trae 监工 Hook 配置契约（.trae/hooks.json 与 .github/trae-hook-guard.json）', () => {
  it('`.trae/hooks.json` 符合官方 schema（顶层 version: 1、Stop group 级 loop_limit: 20 与显式 timeout）', () => {
    const hooksPath = resolve(REPO_ROOT, '.trae/hooks.json');
    const raw = existsSync(hooksPath)
      ? readFileSync(hooksPath, 'utf8')
      : execFileSync('git', ['show', 'HEAD:.trae/hooks.json'], {
          cwd: REPO_ROOT,
          encoding: 'utf8',
        });
    const config = JSON.parse(raw);
    expect(config.version).toBe(1);
    expect(config.hooks.PreToolUse[0].matcher).toBe('.*');
    expect(config.hooks.PreToolUse[0].hooks[0].timeout).toBe(10);
    expect(config.hooks.Stop[0].loop_limit).toBe(20);
    expect(config.hooks.Stop[0].hooks[0].loop_limit).toBeUndefined();
    expect(config.hooks.Stop[0].hooks[0].timeout).toBeGreaterThanOrEqual(120);
  });

  it('`.github/trae-hook-guard.json` schema 完整且不再引用已删除的本地包装脚本', () => {
    expect(existsSync(CONFIG_PATH)).toBe(true);
    expect(existsSync(resolve(SCRIPT_DIR, 'trae-hook-guard.mjs'))).toBe(false);
    expect(existsSync(resolve(SCRIPT_DIR, 'lib/trae-hook-guard.canonical.mjs'))).toBe(false);

    const config = readGuardConfig();
    expect(config.repo).toBe('lean-init-ide');
    expect(config.allowTestFiles).toBe(true);

    expect(Array.isArray(config.sessionStartContext)).toBe(true);
    const contextText = config.sessionStartContext.join('\n');
    expect(contextText).toContain('lean-init-ide');
    expect(contextText).toContain('lane:agent-1..4,status:in-progress');
    expect(contextText).toContain('allow-gate-edit');
    expect(contextText).toContain('简体中文');
    expect(contextText).not.toContain('scripts/trae-hook-guard.mjs');

    expect(config.humanGateLabels).toEqual([
      'review:deep',
      'impact:tcb',
      'human:architecture',
      'needs-human-review',
    ]);

    expect(Array.isArray(config.protectedExact)).toBe(true);
    expect(config.protectedExact).toContain('.github/trae-hook-guard.json');
    expect(config.protectedExact).toContain('.trae/hooks.json');
    expect(config.protectedExact).toContain('scripts/check-agent-guard.test.mjs');
    expect(config.protectedExact).not.toContain('scripts/trae-hook-guard.mjs');

    expect(Array.isArray(config.protectedPrefixes)).toBe(true);
    expect(config.protectedPrefixes.length).toBeGreaterThan(0);

    expect(Array.isArray(config.protectedRegexes)).toBe(true);
    expect(config.protectedRegexes.length).toBeGreaterThan(0);
    for (const pattern of config.protectedRegexes) {
      expect(() => new RegExp(pattern)).not.toThrow();
    }

    expect(Array.isArray(config.localGates)).toBe(true);
    expect(config.localGates.length).toBe(4);
    for (const cmd of config.localGates) {
      expect(Array.isArray(cmd)).toBe(true);
      expect(cmd.length).toBeGreaterThan(0);
      for (const token of cmd) {
        expect(typeof token).toBe('string');
        expect(token.length).toBeGreaterThan(0);
      }
    }
  });
});

describe.skipIf(!HAS_SIBLING_ENGINE)(
  '兄弟控制面引擎集成冒烟（../.github/scripts/trae-hook-guard.mjs）',
  () => {
    it('SessionStart 输出符合官方 hookSpecificOutput.additionalContext 协议', () => {
      const res = spawnSync(
        process.execPath,
        [SIBLING_ENGINE_PATH, '--config', CONFIG_PATH, '--event', 'SessionStart'],
        {
          cwd: REPO_ROOT,
          input: JSON.stringify({ hook_event_name: 'SessionStart' }),
          encoding: 'utf8',
        },
      );
      expect(res.status).toBe(0);
      const parsed = JSON.parse(res.stdout);
      expect(parsed.hookSpecificOutput?.hookEventName).toBe('SessionStart');
      expect(parsed.hookSpecificOutput?.additionalContext).toContain('lean-init-ide');
      expect(parsed.hookSpecificOutput?.additionalContext).toContain(
        '.github/trae-hook-guard.json',
      );
    });

    it('PreToolUse 拦截危险命令与受保护路径，放行普通命令', () => {
      const blockedCmd = spawnSync(
        process.execPath,
        [SIBLING_ENGINE_PATH, '--config', CONFIG_PATH, '--event', 'PreToolUse'],
        {
          cwd: REPO_ROOT,
          input: JSON.stringify({ tool_input: { command: 'git push origin HEAD:main' } }),
          encoding: 'utf8',
        },
      );
      expect(blockedCmd.status).toBe(0);
      const blockedCmdJson = JSON.parse(blockedCmd.stdout);
      expect(blockedCmdJson.hookSpecificOutput?.hookEventName).toBe('PreToolUse');
      expect(blockedCmdJson.hookSpecificOutput?.permissionDecision).toBe('deny');

      const blockedCfg = spawnSync(
        process.execPath,
        [SIBLING_ENGINE_PATH, '--config', CONFIG_PATH, '--event', 'PreToolUse'],
        {
          cwd: REPO_ROOT,
          input: JSON.stringify({ tool_input: { file_path: '.github/trae-hook-guard.json' } }),
          encoding: 'utf8',
        },
      );
      expect(blockedCfg.status).toBe(0);
      const blockedCfgJson = JSON.parse(blockedCfg.stdout);
      expect(blockedCfgJson.hookSpecificOutput?.permissionDecision).toBe('deny');

      const allowed = spawnSync(
        process.execPath,
        [SIBLING_ENGINE_PATH, '--config', CONFIG_PATH, '--event', 'PreToolUse'],
        {
          cwd: REPO_ROOT,
          input: JSON.stringify({ tool_input: { command: 'pnpm test' } }),
          encoding: 'utf8',
        },
      );
      expect(allowed.status).toBe(0);
      expect(JSON.parse(allowed.stdout)).toEqual({});
    });

    it('Stop 在忙时窗口返回 exit 0 且放行', () => {
      const peakStop = spawnSync(
        process.execPath,
        [SIBLING_ENGINE_PATH, '--config', CONFIG_PATH, '--event', 'Stop'],
        {
          cwd: REPO_ROOT,
          input: JSON.stringify({ hook_event_name: 'Stop' }),
          encoding: 'utf8',
          env: { ...process.env, TRAE_HOOK_NOW: '2026-12-01T10:30:00+08:00' },
        },
      );
      expect(peakStop.status).toBe(0);
      expect(JSON.parse(peakStop.stdout)).toEqual({});
    });
  },
);
