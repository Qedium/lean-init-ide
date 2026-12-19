#!/usr/bin/env node
/** Thin launcher delegating `lean-init-ide` Trae hook guard to the canonical Qedium engine. */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadGuardConfig } from './lib/trae-hook-guard.canonical.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '..');

export const DEFAULT_CONFIG_PATH = resolve(REPO_ROOT, '.github/trae-hook-guard.json');
export const FALLBACK_ENGINE_PATH = resolve(SCRIPT_DIR, 'lib/trae-hook-guard.canonical.mjs');

export const resolveEnginePath = (env = process.env, repoRoot = REPO_ROOT) => {
  const controlPlane = (env.QEDIUM_CONTROL_PLANE_DIR || '').trim();
  const candidates = [
    controlPlane ? resolve(controlPlane, 'scripts/trae-hook-guard.mjs') : '',
    resolve(repoRoot, '../.github/scripts/trae-hook-guard.mjs'),
    resolve(repoRoot, 'scripts/lib/trae-hook-guard.canonical.mjs'),
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) ?? FALLBACK_ENGINE_PATH;
};

export const GUARD_CONFIG = loadGuardConfig(DEFAULT_CONFIG_PATH);
export const SESSION_START_CONTEXT = GUARD_CONFIG.sessionStartContext;

export {
  classifyCiRollup,
  DEFAULT_CONFIG,
  DEFAULT_HUMAN_GATE_LABELS,
  evaluateHumanGateHandoff,
  evaluatePreToolUse,
  evaluateStopHook,
  extractPendingTrackerTasks,
  fetchGithubTrackerViaApi,
  findHumanGateLabels,
  formatPreToolUseOutput,
  formatSessionStartOutput,
  formatStopOutput,
  getGitSyncState,
  getTraeScheduleWindow,
  isProtectedGatePath,
  loadGuardConfig,
  normalizeGuardConfig,
  parseGithubRepoFromRemote,
} from './lib/trae-hook-guard.canonical.mjs';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  const hasConfigArg = argv.some((a) => a === '--config' || a.startsWith('--config='));
  const hasConfigEnv = Boolean((process.env.TRAE_HOOK_GUARD_CONFIG || '').trim());
  const args = hasConfigArg || hasConfigEnv ? argv : [...argv, '--config', DEFAULT_CONFIG_PATH];
  const res = spawnSync(process.execPath, [resolveEnginePath(), ...args], {
    stdio: 'inherit',
    env: process.env,
  });
  process.exitCode = res.status ?? 1;
}
