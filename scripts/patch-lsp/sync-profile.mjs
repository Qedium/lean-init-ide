import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

/**
 * 解析 bundledLean4Runtime.js 导出的纯对象字面量 WASM_LEAN4_PROFILE。
 * 使用独立 VM 上下文避免 Node ESM 模块缓存污染与 Vitest 动态 file:// import 限制。
 */
const loadProfileObject = (runtimePath) => {
  const source = readFileSync(runtimePath, 'utf8');
  const match = /\bexport\s+const\s+WASM_LEAN4_PROFILE\s*=/.exec(source);
  if (!match) {
    throw new Error(
      `lsp patch [profile-sync]: missing "export const WASM_LEAN4_PROFILE =" in ${runtimePath}`,
    );
  }
  const executable = `${source.replace(/\bexport\s+const\s+WASM_LEAN4_PROFILE\s*=/, 'const WASM_LEAN4_PROFILE =')}\nWASM_LEAN4_PROFILE;`;
  const profile = vm.runInNewContext(executable, Object.create(null), {
    filename: runtimePath,
    timeout: 1000,
  });
  if (!profile || typeof profile !== 'object' || !profile.assets) {
    throw new Error(
      `lsp patch [profile-sync]: unexpected WASM_LEAN4_PROFILE shape in ${runtimePath}`,
    );
  }
  return structuredClone(profile);
};

/**
 * 把 config/lean4-runtime.json 的交付哈希同步进包内 bundledLean4Runtime.js。
 * 上游字段形状变化会在这里立刻暴露。
 */
export const syncRuntimeProfile = async (distRoot, manifestPath, logger = console.log) => {
  const runtimePath = path.join(distRoot, 'bundledLean4Runtime.js');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const profile = loadProfileObject(runtimePath);

  const runtimeVersion = /(\d+\.\d+\.\d+)/.exec(manifest.runtime ?? '')?.[1];
  if (runtimeVersion) {
    profile.version = runtimeVersion;
    profile.profileId = String(profile.profileId).replace(/\d+\.\d+\.\d+/, runtimeVersion);
  }
  for (const asset of manifest.assets) {
    const entry = profile.assets[asset.name];
    if (!entry) continue;
    entry.bytes = asset.bytes;
    entry.sha256 = asset.sha256;
    if (asset.encoding === 'zstd') {
      entry.encoding = 'zstd';
      entry.uncompressed = {
        bytes: asset.uncompressedBytes,
        sha256: asset.uncompressedSha256,
      };
    }
  }
  writeFileSync(
    runtimePath,
    `export const WASM_LEAN4_PROFILE = ${JSON.stringify(profile, null, 4)};\n//# sourceMappingURL=bundledLean4Runtime.js.map\n`,
  );
  logger(`lsp patch: [profile-sync] profile assets synced (${profile.version ?? 'unknown'})`);
  return profile;
};

/**
 * 独立校验已安装的 bundledLean4Runtime.js 与 config/lean4-runtime.json 一致。
 */
export const verifyRuntimeProfile = async (distRoot, manifestPath) => {
  const runtimePath = path.join(distRoot, 'bundledLean4Runtime.js');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const profile = loadProfileObject(runtimePath);
  const failures = [];

  const expectedVersion = /(\d+\.\d+\.\d+)/.exec(manifest.runtime ?? '')?.[1];
  if (expectedVersion && profile?.version !== expectedVersion) {
    failures.push(`version=${profile?.version} !== ${expectedVersion}`);
  }
  for (const asset of manifest.assets) {
    const entry = profile?.assets?.[asset.name];
    if (!entry) {
      failures.push(`missing asset ${asset.name}`);
      continue;
    }
    if (entry.bytes !== asset.bytes || entry.sha256 !== asset.sha256) {
      failures.push(`asset ${asset.name} delivery hash/bytes mismatch`);
    }
    if (
      asset.encoding === 'zstd' &&
      (entry.encoding !== 'zstd' ||
        entry.uncompressed?.bytes !== asset.uncompressedBytes ||
        entry.uncompressed?.sha256 !== asset.uncompressedSha256)
    ) {
      failures.push(`asset ${asset.name} zstd uncompressed metadata mismatch`);
    }
  }

  return { ok: failures.length === 0, failures };
};
