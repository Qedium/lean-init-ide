#!/usr/bin/env node
/**
 * 校验 config/lean4-runtime.json 的结构约束。
 *
 * 这份清单同时被 Pages Function、Service Worker、构建期下载脚本和上传脚本消费，
 * 任何字段漂移都会在运行时才炸，所以放在 CI 最前面拦下来。
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const WASM64_PACK_RE = /^lean-init-64-(\d{2})\.pack\.zst\.bin$/;
const WASM64_REQUIRED_ASSETS = [
  'lean-lsp-adapted.mjs',
  'lean-lsp.wasm.zst',
  'lean-init-64.index.json',
];
const VALID_ENCODINGS = ['gzip', 'zstd'];
const VALID_EXTENSION_MODES = ['eager', 'on-demand'];

export const isNonEmptyString = (value) => typeof value === 'string' && value.trim() !== '';
export const isHttps = (value) => typeof value === 'string' && value.startsWith('https://');
export const isSha256Hex = (value) => SHA256_HEX_RE.test(value ?? '');
export const isPositiveSafeInteger = (value) => Number.isSafeInteger(value) && value > 0;
export const isSameOriginPath = (value) =>
  isNonEmptyString(value) && value.startsWith('/') && !value.startsWith('//');

const hasInvalidKeyChars = (key) => key.startsWith('/') || key.includes('..') || key.includes('\\');

/**
 * 校验资产公共元数据字段（name / key / contentType / bytes / sha256 / encoding）。
 */
export const validateAssetMetadata = (asset, label, recordError) => {
  for (const field of ['name', 'key', 'contentType']) {
    if (!isNonEmptyString(asset?.[field])) {
      recordError(`${label}.${field} 必须是非空字符串`);
    }
  }
  if (!isPositiveSafeInteger(asset?.bytes)) {
    recordError(`${label}.bytes 必须是正整数`);
  }
  if (!isSha256Hex(asset?.sha256)) {
    recordError(`${label}.sha256 必须是 64 位小写十六进制`);
  }
  if (!(asset?.contentType ?? '').includes('/')) {
    recordError(`${label}.contentType 缺少 MIME 主/子类型`);
  }
  if (asset?.encoding !== undefined && !VALID_ENCODINGS.includes(asset.encoding)) {
    recordError(`${label}.encoding 只能是 gzip 或 zstd`);
  }
};

const validateZstdUncompressedFields = (asset, label, recordError) => {
  if (!isPositiveSafeInteger(asset?.uncompressedBytes)) {
    recordError(`${label}.uncompressedBytes 必须是正整数`);
  }
  if (!isSha256Hex(asset?.uncompressedSha256)) {
    recordError(`${label}.uncompressedSha256 必须是 64 位小写十六进制`);
  }
};

const validateStandardKey = (key, label, keys, recordError, { prefixMustStartWithWasm } = {}) => {
  if (typeof key !== 'string') return;
  if (key.startsWith('/')) recordError(`${label}.key 不能以 / 开头`);
  if (key.includes('..')) recordError(`${label}.key 不能包含 ..`);
  if (key.includes('\\')) recordError(`${label}.key 不能包含反斜杠`);
  if (prefixMustStartWithWasm && !key.startsWith('wasm-lean4/')) {
    recordError(`${label}.key 必须位于 wasm-lean4/ 前缀下: ${key}`);
  }
  if (keys.has(key)) recordError(`${label}.key 重复`);
  keys.add(key);
};

export const validateExtensionList = (
  extensions,
  existingKeys,
  recordError,
  { requirePrefix = true, prefixMustStartWithWasm = false } = {},
) => {
  if (extensions === undefined) return;
  if (!Array.isArray(extensions)) {
    recordError('extensions 必须是数组');
    return;
  }
  const ids = new Set();
  const keys = new Set(existingKeys);

  const validateExtensionAsset = (asset, assetLabel) => {
    validateAssetMetadata(asset, assetLabel, recordError);
    if (asset?.encoding === 'zstd') {
      validateZstdUncompressedFields(asset, assetLabel, recordError);
    }
    validateStandardKey(asset?.key, assetLabel, keys, recordError, { prefixMustStartWithWasm });
  };

  for (const [index, extension] of extensions.entries()) {
    const label = `extensions[${index}]`;
    if (!isNonEmptyString(extension?.id)) recordError(`${label}.id 必须是非空字符串`);
    else if (ids.has(extension.id)) recordError(`${label}.id 重复`);
    else ids.add(extension.id);

    if (!isNonEmptyString(extension?.label)) recordError(`${label}.label 必须是非空字符串`);
    if (requirePrefix && !isNonEmptyString(extension?.prefix)) {
      recordError(`${label}.prefix 必须是非空字符串`);
    }
    if (extension?.mode !== undefined && !VALID_EXTENSION_MODES.includes(extension.mode)) {
      recordError(`${label}.mode 只能是 eager 或 on-demand`);
    }
    if (extension?.requires !== undefined && !Array.isArray(extension.requires)) {
      recordError(`${label}.requires 必须是数组`);
    } else if (requirePrefix && !Array.isArray(extension?.requires)) {
      recordError(`${label}.requires 必须是数组`);
    }

    if (extension?.depIndexAsset !== undefined) {
      if (!extension.depIndexAsset || typeof extension.depIndexAsset !== 'object') {
        recordError(`${label}.depIndexAsset 必须是对象`);
      } else {
        validateExtensionAsset(extension.depIndexAsset, `${label}.depIndexAsset`);
      }
    }

    if (!Array.isArray(extension?.assets) || extension.assets.length === 0) {
      recordError(`${label}.assets 必须是非空数组`);
      continue;
    }
    if (!extension.assets.some((asset) => String(asset?.name ?? '').endsWith('.index.json'))) {
      recordError(`${label}.assets 缺少 .index.json`);
    }
    for (const [assetIndex, asset] of extension.assets.entries()) {
      validateExtensionAsset(asset, `${label}.assets[${assetIndex}]`);
    }
  }

  for (const extension of extensions) {
    for (const dependency of extension?.requires ?? []) {
      if (!ids.has(dependency)) {
        recordError(`${extension?.id}.requires 引用了未知扩展 ${dependency}`);
      }
    }
  }
};

/**
 * 纯函数校验主清单 config/lean4-runtime.json 的结构约束。
 */
export const validateRuntimeManifest = (manifest) => {
  /** @type {string[]} */
  const errors = [];
  const fail = (message) => errors.push(message);

  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    fail('清单必须是对象');
    return { errors, totalBytes: 0 };
  }

  if (!isNonEmptyString(manifest.cacheKey)) fail('cacheKey 必须是非空字符串');

  for (const branch of ['primary', 'fallback']) {
    const source = manifest[branch];
    if (!source || typeof source !== 'object') {
      fail(`${branch} 缺失`);
      continue;
    }
    if (!isNonEmptyString(source.label)) fail(`${branch}.label 必须是非空字符串`);
    if (!isNonEmptyString(source.baseUrl)) fail(`${branch}.baseUrl 必须是非空字符串`);
  }

  if (manifest.primary?.baseUrl) {
    const base = manifest.primary.baseUrl;
    if (!isSameOriginPath(base)) {
      fail(`primary.baseUrl 必须是同源相对路径，实际为 ${base}`);
    }
  }

  if (manifest.fallback?.baseUrl && !isHttps(manifest.fallback.baseUrl)) {
    fail(`fallback.baseUrl 必须是 https 地址，实际为 ${manifest.fallback.baseUrl}`);
  }

  if (manifest.mirror !== undefined) {
    if (!manifest.mirror || typeof manifest.mirror !== 'object') {
      fail('mirror 必须是对象');
    } else {
      if (!isNonEmptyString(manifest.mirror.label)) fail('mirror.label 必须是非空字符串');
      if (!isHttps(manifest.mirror.baseUrl)) {
        fail(`mirror.baseUrl 必须是 https 地址，实际为 ${manifest.mirror.baseUrl}`);
      } else if (!manifest.mirror.baseUrl.endsWith('/')) {
        fail('mirror.baseUrl 必须以 / 结尾');
      }
    }
  }

  const assets = manifest.assets;
  let totalBytes = 0;
  if (!Array.isArray(assets) || assets.length === 0) {
    fail('assets 必须是非空数组');
  } else {
    const keys = new Set();
    const sources = new Set();

    for (const [index, asset] of assets.entries()) {
      const label = asset?.key ? `assets[${index}] (${asset.key})` : `assets[${index}]`;
      validateAssetMetadata(asset, label, fail);

      // 资产要么来自远端（source），要么来自仓库内（local），至少要有一个。
      if (!isNonEmptyString(asset?.source) && !isNonEmptyString(asset?.local)) {
        fail(`${label} 必须提供 source 或 local`);
      }

      if (asset?.encoding === 'zstd') {
        for (const field of ['upstream', 'upstreamSha256', 'uncompressedSha256']) {
          if (!isNonEmptyString(asset?.[field])) fail(`${label}.${field} 必须是非空字符串`);
        }
        if (!isSha256Hex(asset?.upstreamSha256)) {
          fail(`${label}.upstreamSha256 必须是 64 位小写十六进制`);
        }
        if (!isSha256Hex(asset?.uncompressedSha256)) {
          fail(`${label}.uncompressedSha256 必须是 64 位小写十六进制`);
        }
        for (const field of ['upstreamBytes', 'uncompressedBytes']) {
          if (!isPositiveSafeInteger(asset?.[field])) {
            fail(`${label}.${field} 必须是正整数`);
          }
        }
      }

      validateStandardKey(asset?.key, label, keys, fail);

      const source = asset?.source;
      if (typeof source === 'string') {
        if (sources.has(source)) fail(`${label}.source 与其它资产重复`);
        sources.add(source);
      }

      if (isPositiveSafeInteger(asset?.bytes)) {
        totalBytes += asset.bytes;
      }
    }

    validateExtensionList(
      manifest.extensions,
      assets.map((asset) => asset?.key),
      fail,
    );
  }

  return { errors, totalBytes };
};

/**
 * 校验仓库内 local 资产的字节长度与 SHA-256。
 */
export const verifyLocalAssets = async (
  manifest,
  rootDir,
  { readFileFn = readFile, onSkip = (message) => console.log(message) } = {},
) => {
  /** @type {string[]} */
  const errors = [];
  const assets = manifest?.assets;
  if (!Array.isArray(assets)) return errors;

  for (const [index, asset] of assets.entries()) {
    if (!isNonEmptyString(asset?.local)) continue;
    const label = asset?.key ? `assets[${index}] (${asset.key})` : `assets[${index}]`;
    const localPath = resolve(rootDir, asset.local);
    let data;
    try {
      data = await readFileFn(localPath);
    } catch {
      onSkip(`提示：${asset.local} 不存在，跳过本地字节校验`);
      continue;
    }

    if (data.length !== asset.bytes) {
      errors.push(`${label} 本地文件应为 ${asset.bytes} 字节，实际 ${data.length} 字节`);
    } else {
      const digest = createHash('sha256').update(data).digest('hex');
      if (digest !== asset.sha256) {
        errors.push(`${label} 本地文件 SHA-256 与清单不一致，实际 ${digest}`);
      }
    }
  }

  return errors;
};

/**
 * 纯函数校验实验性 wasm64 清单 config/lean4-wasm64-runtime.json 的结构约束。
 */
export const validateWasm64Manifest = (w64) => {
  /** @type {string[]} */
  const errors = [];
  const fail = (message) => errors.push(message);

  if (!w64 || typeof w64 !== 'object' || Array.isArray(w64)) {
    fail('wasm64 清单必须是对象');
    return { errors, totalBytes: 0 };
  }

  if (w64.arch !== 'wasm64') fail('arch 必须是 wasm64');
  for (const field of ['cacheKey', 'leanVersion', 'runtime']) {
    if (!isNonEmptyString(w64[field])) fail(`${field} 必须是非空字符串`);
  }
  if (w64.experimental !== undefined && typeof w64.experimental !== 'boolean') {
    fail('experimental 必须是布尔值');
  }
  if (!isSameOriginPath(w64.primary?.baseUrl)) {
    fail('primary.baseUrl 必须是同源相对路径');
  }
  if (w64.fallback !== undefined) {
    if (!isNonEmptyString(w64.fallback?.label)) fail('fallback.label 必须是非空字符串');
    if (!isHttps(w64.fallback?.baseUrl)) fail('fallback.baseUrl 必须是 https 地址');
  }
  if (w64.mirror !== undefined) {
    if (!isNonEmptyString(w64.mirror?.label)) fail('mirror.label 必须是非空字符串');
    if (!isHttps(w64.mirror?.baseUrl)) fail('mirror.baseUrl 必须是 https 地址');
    else if (!w64.mirror.baseUrl.endsWith('/')) fail('mirror.baseUrl 必须以 / 结尾');
    if (w64.mirror?.prefix !== undefined && !isNonEmptyString(w64.mirror.prefix)) {
      fail('mirror.prefix 必须是非空字符串');
    }
  }

  let totalBytes = 0;
  if (!Array.isArray(w64.assets)) {
    fail('assets 必须是数组');
  } else if (w64.assets.length > 0) {
    const keys = new Set();
    const sources = new Set();
    const names = new Set();
    let keyDir;

    for (const [index, asset] of w64.assets.entries()) {
      const label = `wasm64.assets[${index}]`;
      validateAssetMetadata(asset, label, fail);

      if (isNonEmptyString(asset?.name)) {
        if (names.has(asset.name)) fail(`${label}.name 重复: ${asset.name}`);
        names.add(asset.name);
      }
      if (asset?.ranged !== undefined && typeof asset.ranged !== 'boolean') {
        fail(`${label}.ranged 必须是布尔值`);
      }
      // Range 分片按压缩后的字节切；只有 zstd 资产才会登记为 ranged。
      if (asset?.ranged === true && asset?.encoding !== 'zstd') {
        fail(`${label} 标记 ranged 时必须同时声明 encoding: zstd`);
      }
      if (asset?.encoding === 'zstd') {
        validateZstdUncompressedFields(asset, label, fail);
      }

      const key = asset?.key;
      if (typeof key === 'string') {
        if (hasInvalidKeyChars(key)) {
          fail(`${label}.key 非法: ${key}`);
        }
        if (keys.has(key)) fail(`${label}.key 重复: ${key}`);
        keys.add(key);
        const slash = key.lastIndexOf('/');
        if (slash <= 0) {
          fail(`${label}.key 必须包含目录前缀`);
        } else {
          const dir = key.slice(0, slash);
          keyDir ??= dir;
          if (dir !== keyDir) fail(`${label}.key 目录不一致: ${dir} != ${keyDir}`);
          if (isNonEmptyString(asset?.name) && key.slice(slash + 1) !== asset.name) {
            fail(`${label}.key 文件名必须与 name 一致: ${key}`);
          }
        }
      }

      if (asset?.source !== undefined) {
        if (!isNonEmptyString(asset.source)) {
          fail(`${label}.source 必须是非空字符串`);
        } else {
          if (sources.has(asset.source)) fail(`${label}.source 与其它资产重复`);
          sources.add(asset.source);
        }
      }

      if (isPositiveSafeInteger(asset?.bytes)) {
        totalBytes += asset.bytes;
      }
    }

    if (keyDir && !keyDir.startsWith('wasm-lean4/')) {
      fail(`wasm64 资产 key 必须位于 wasm-lean4/ 前缀下，实际为 ${keyDir}`);
    }
    if (keyDir && w64.mirror?.prefix && keyDir !== w64.mirror.prefix) {
      fail(`mirror.prefix 必须与资产 key 目录一致: ${w64.mirror.prefix} != ${keyDir}`);
    }
    for (const required of WASM64_REQUIRED_ASSETS) {
      if (!names.has(required)) fail(`assets 缺少必需资产 ${required}`);
    }
    const packIndices = [];
    for (const name of names) {
      const match = WASM64_PACK_RE.exec(name);
      if (match) packIndices.push(Number(match[1]));
    }
    if (packIndices.length === 0) {
      fail('assets 缺少 lean-init-64-NN.pack.zst.bin 分片');
    } else {
      packIndices.sort((left, right) => left - right);
      packIndices.forEach((value, position) => {
        if (value !== position) {
          fail(`lean-init-64 分片编号必须从 00 连续，缺少 ${String(position).padStart(2, '0')}`);
        }
      });
    }
  }

  validateExtensionList(
    w64.extensions,
    (Array.isArray(w64.assets) ? w64.assets : []).map((asset) => asset?.key),
    fail,
    { requirePrefix: false, prefixMustStartWithWasm: true },
  );

  return { errors, totalBytes };
};

/**
 * CLI 入口：读取并校验主清单与可选的 wasm64 清单，返回退出码。
 */
export const runCli = async ({
  rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  readFileFn = readFile,
  log = console.log,
  error = console.error,
} = {}) => {
  const manifestPath = resolve(rootDir, 'config/lean4-runtime.json');
  const raw = await readFileFn(manifestPath, 'utf8');

  let manifest;
  try {
    manifest = JSON.parse(raw);
  } catch (parseError) {
    error(`无法解析 ${manifestPath}: ${parseError.message}`);
    return 1;
  }

  const { errors, totalBytes } = validateRuntimeManifest(manifest);
  const localErrors = await verifyLocalAssets(manifest, rootDir, {
    readFileFn,
    onSkip: log,
  });
  errors.push(...localErrors);

  if (errors.length > 0) {
    error(`资产清单校验失败（${errors.length} 项）：`);
    for (const message of errors) error(`  - ${message}`);
    return 1;
  }

  log(
    `资产清单校验通过：${manifest.assets.length} 个资产，共 ${(totalBytes / 1024 / 1024).toFixed(2)} MiB，cacheKey=${manifest.cacheKey}`,
  );

  // 同时校验实验性 wasm64 清单结构（允许 assets 为空表示尚未发布）。
  try {
    const w64Raw = await readFileFn(resolve(rootDir, 'config/lean4-wasm64-runtime.json'), 'utf8');
    const w64 = JSON.parse(w64Raw);
    const { errors: w64Errors, totalBytes: w64Bytes } = validateWasm64Manifest(w64);

    if (w64Errors.length > 0) {
      error(`wasm64 资产清单校验失败（${w64Errors.length} 项）：`);
      for (const err of w64Errors) error(`  - ${err}`);
      return 1;
    }

    log(
      `wasm64 清单校验通过：${w64.assets.length} 个资产，共 ${(w64Bytes / 1024 / 1024).toFixed(2)} MiB，cacheKey=${w64.cacheKey}`,
    );
  } catch (w64Error) {
    if (w64Error?.code !== 'ENOENT') throw w64Error;
  }

  return 0;
};

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const exitCode = await runCli();
  if (exitCode !== 0) process.exit(exitCode);
}
