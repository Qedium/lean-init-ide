import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyPatchSet, verifyPatchSet } from './engine.mjs';
import { ASSETS_AND_TRANSPORT_PATCHES } from './patches/assets-and-transport.mjs';
import { RUNTIME_WORKER_MEMFS_PATCHES } from './patches/runtime-worker-memfs.mjs';
import { TELEMETRY_PATCHES } from './patches/telemetry.mjs';
import { WORKER_INIT_PIPELINE_PATCHES } from './patches/worker-init-pipeline.mjs';
import { WORKER_LIFECYCLE_PATCHES } from './patches/worker-lifecycle.mjs';
import { syncRuntimeProfile, verifyRuntimeProfile } from './sync-profile.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DEFAULT_MANIFEST_PATH = path.join(REPO_ROOT, 'config', 'lean4-runtime.json');

/**
 * 全部 @wasm-idle/lsp 锚点补丁（直接基于上游干净源码定义，零历史叠加中间态）。
 */
export const ALL_LSP_PATCHES = [
  ...ASSETS_AND_TRANSPORT_PATCHES,
  ...WORKER_LIFECYCLE_PATCHES,
  ...WORKER_INIT_PIPELINE_PATCHES,
  ...RUNTIME_WORKER_MEMFS_PATCHES,
  ...TELEMETRY_PATCHES,
];

/**
 * 对指定 @wasm-idle/lsp 包目录应用全部锚点补丁并同步 config/lean4-runtime.json。
 */
export const applyAllLspPatches = async (
  packageRoot,
  { manifestPath = DEFAULT_MANIFEST_PATH, logger = console.log } = {},
) => {
  const distRoot = path.join(path.resolve(packageRoot), 'dist');
  const patchResult = applyPatchSet(distRoot, ALL_LSP_PATCHES, { logger });
  const profile = await syncRuntimeProfile(distRoot, manifestPath, logger);
  return { ...patchResult, profileVersion: profile.version };
};

/**
 * 独立校验已安装的 @wasm-idle/lsp 包目录：无需下载上游 tarball，即可验证全部补丁与清单哈希。
 */
export const verifyInstalledLspPatches = async (
  packageRoot,
  { manifestPath = DEFAULT_MANIFEST_PATH } = {},
) => {
  const distRoot = path.join(path.resolve(packageRoot), 'dist');
  const patchCheck = verifyPatchSet(distRoot, ALL_LSP_PATCHES);
  const profileCheck = await verifyRuntimeProfile(distRoot, manifestPath);
  return {
    ok: patchCheck.ok && profileCheck.ok,
    checkedPatches: patchCheck.checked,
    patchFailures: patchCheck.failures,
    profileFailures: profileCheck.failures,
  };
};
