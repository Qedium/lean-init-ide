#!/usr/bin/env node
/**
 * 校验 config/lean4-runtime.json 的结构约束。
 *
 * 这份清单同时被 Pages Function、Service Worker、构建期下载脚本和上传脚本消费，
 * 任何字段漂移都会在运行时才炸，所以放在 CI 最前面拦下来。
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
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

export type RecordError = (message: string) => void;

export interface ManifestRecord {
  [key: string]: unknown;
}

export interface ValidationResult {
  errors: string[];
  totalBytes: number;
}

const isRecord = (value: unknown): value is ManifestRecord =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';
export const isHttps = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith('https://');
export const isSha256Hex = (value: unknown): value is string =>
  typeof value === 'string' && SHA256_HEX_RE.test(value);
export const isPositiveSafeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
export const isSameOriginPath = (value: unknown): value is string =>
  isNonEmptyString(value) && value.startsWith('/') && !value.startsWith('//');

const hasInvalidKeyChars = (key: string): boolean =>
  key.startsWith('/') || key.includes('..') || key.includes('\\');

/**
 * 校验资产公共元数据字段（name / key / contentType / bytes / sha256 / encoding）。
 */
export const validateAssetMetadata = (
  asset: unknown,
  label: string,
  recordError: RecordError,
): void => {
  const rec = isRecord(asset) ? asset : undefined;
  for (const field of ['name', 'key', 'contentType'] as const) {
    if (!isNonEmptyString(rec?.[field])) {
      recordError(`${label}.${field} 必须是非空字符串`);
    }
  }
  if (!isPositiveSafeInteger(rec?.bytes)) {
    recordError(`${label}.bytes 必须是正整数`);
  }
  if (!isSha256Hex(rec?.sha256)) {
    recordError(`${label}.sha256 必须是 64 位小写十六进制`);
  }
  const contentType = typeof rec?.contentType === 'string' ? rec.contentType : '';
  if (!contentType.includes('/')) {
    recordError(`${label}.contentType 缺少 MIME 主/子类型`);
  }
  if (
    rec?.encoding !== undefined &&
    (typeof rec.encoding !== 'string' || !VALID_ENCODINGS.includes(rec.encoding))
  ) {
    recordError(`${label}.encoding 只能是 gzip 或 zstd`);
  }
};

const validateZstdUncompressedFields = (
  asset: unknown,
  label: string,
  recordError: RecordError,
): void => {
  const rec = isRecord(asset) ? asset : undefined;
  if (!isPositiveSafeInteger(rec?.uncompressedBytes)) {
    recordError(`${label}.uncompressedBytes 必须是正整数`);
  }
  if (!isSha256Hex(rec?.uncompressedSha256)) {
    recordError(`${label}.uncompressedSha256 必须是 64 位小写十六进制`);
  }
};

const validateStandardKey = (
  key: unknown,
  label: string,
  keys: Set<unknown>,
  recordError: RecordError,
  { prefixMustStartWithWasm = false }: { prefixMustStartWithWasm?: boolean } = {},
): void => {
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
  extensions: unknown,
  existingKeys: Iterable<unknown>,
  recordError: RecordError,
  {
    requirePrefix = true,
    prefixMustStartWithWasm = false,
  }: { requirePrefix?: boolean; prefixMustStartWithWasm?: boolean } = {},
): void => {
  if (extensions === undefined) return;
  if (!Array.isArray(extensions)) {
    recordError('extensions 必须是数组');
    return;
  }
  const ids = new Set<string>();
  const keys = new Set<unknown>(existingKeys);

  const validateExtensionAsset = (asset: unknown, assetLabel: string): void => {
    validateAssetMetadata(asset, assetLabel, recordError);
    const rec = isRecord(asset) ? asset : undefined;
    if (rec?.encoding === 'zstd') {
      validateZstdUncompressedFields(rec, assetLabel, recordError);
    }
    validateStandardKey(rec?.key, assetLabel, keys, recordError, { prefixMustStartWithWasm });
  };

  for (const [index, extension] of extensions.entries()) {
    const ext = isRecord(extension) ? extension : undefined;
    const label = `extensions[${index}]`;
    if (!isNonEmptyString(ext?.id)) recordError(`${label}.id 必须是非空字符串`);
    else if (ids.has(ext.id)) recordError(`${label}.id 重复`);
    else ids.add(ext.id);

    if (!isNonEmptyString(ext?.label)) recordError(`${label}.label 必须是非空字符串`);
    if (requirePrefix && !isNonEmptyString(ext?.prefix)) {
      recordError(`${label}.prefix 必须是非空字符串`);
    }
    if (
      ext?.mode !== undefined &&
      (typeof ext.mode !== 'string' || !VALID_EXTENSION_MODES.includes(ext.mode))
    ) {
      recordError(`${label}.mode 只能是 eager 或 on-demand`);
    }
    if (ext?.requires !== undefined && !Array.isArray(ext.requires)) {
      recordError(`${label}.requires 必须是数组`);
    } else if (requirePrefix && !Array.isArray(ext?.requires)) {
      recordError(`${label}.requires 必须是数组`);
    }

    if (ext?.depIndexAsset !== undefined) {
      if (!ext.depIndexAsset || typeof ext.depIndexAsset !== 'object') {
        recordError(`${label}.depIndexAsset 必须是对象`);
      } else {
        validateExtensionAsset(ext.depIndexAsset, `${label}.depIndexAsset`);
      }
    }

    if (!Array.isArray(ext?.assets) || ext.assets.length === 0) {
      recordError(`${label}.assets 必须是非空数组`);
      continue;
    }
    if (
      !ext.assets.some((asset) =>
        String(isRecord(asset) ? (asset.name ?? '') : '').endsWith('.index.json'),
      )
    ) {
      recordError(`${label}.assets 缺少 .index.json`);
    }
    for (const [assetIndex, asset] of ext.assets.entries()) {
      validateExtensionAsset(asset, `${label}.assets[${assetIndex}]`);
    }
  }

  for (const extension of extensions) {
    const ext = isRecord(extension) ? extension : undefined;
    const requires = Array.isArray(ext?.requires) ? ext.requires : [];
    for (const dependency of requires) {
      if (typeof dependency !== 'string' || !ids.has(dependency)) {
        recordError(`${String(ext?.id)}.requires 引用了未知扩展 ${String(dependency)}`);
      }
    }
  }
};

/**
 * 纯函数校验主清单 config/lean4-runtime.json 的结构约束。
 */
export const validateRuntimeManifest = (manifest: unknown): ValidationResult => {
  const errors: string[] = [];
  const fail: RecordError = (message) => {
    errors.push(message);
  };

  if (!isRecord(manifest)) {
    fail('清单必须是对象');
    return { errors, totalBytes: 0 };
  }

  if (!isNonEmptyString(manifest.cacheKey)) fail('cacheKey 必须是非空字符串');

  for (const branch of ['primary', 'fallback'] as const) {
    const source = manifest[branch];
    if (!isRecord(source)) {
      fail(`${branch} 缺失`);
      continue;
    }
    if (!isNonEmptyString(source.label)) fail(`${branch}.label 必须是非空字符串`);
    if (!isNonEmptyString(source.baseUrl)) fail(`${branch}.baseUrl 必须是非空字符串`);
  }

  const primary = isRecord(manifest.primary) ? manifest.primary : undefined;
  if (primary?.baseUrl) {
    const base = primary.baseUrl;
    if (!isSameOriginPath(base)) {
      fail(`primary.baseUrl 必须是同源相对路径，实际为 ${String(base)}`);
    }
  }

  const fallback = isRecord(manifest.fallback) ? manifest.fallback : undefined;
  if (fallback?.baseUrl && !isHttps(fallback.baseUrl)) {
    fail(`fallback.baseUrl 必须是 https 地址，实际为 ${String(fallback.baseUrl)}`);
  }

  if (manifest.mirror !== undefined) {
    if (!isRecord(manifest.mirror)) {
      fail('mirror 必须是对象');
    } else {
      if (!isNonEmptyString(manifest.mirror.label)) fail('mirror.label 必须是非空字符串');
      if (!isHttps(manifest.mirror.baseUrl)) {
        fail(`mirror.baseUrl 必须是 https 地址，实际为 ${String(manifest.mirror.baseUrl)}`);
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
    const keys = new Set<unknown>();
    const sources = new Set<string>();

    for (const [index, asset] of assets.entries()) {
      const rec = isRecord(asset) ? asset : undefined;
      const label = rec?.key ? `assets[${index}] (${String(rec.key)})` : `assets[${index}]`;
      validateAssetMetadata(rec, label, fail);

      // 资产要么来自远端（source），要么来自仓库内（local），至少要有一个。
      if (!isNonEmptyString(rec?.source) && !isNonEmptyString(rec?.local)) {
        fail(`${label} 必须提供 source 或 local`);
      }

      if (rec?.encoding === 'zstd') {
        for (const field of ['upstream', 'upstreamSha256', 'uncompressedSha256'] as const) {
          if (!isNonEmptyString(rec[field])) fail(`${label}.${field} 必须是非空字符串`);
        }
        if (!isSha256Hex(rec.upstreamSha256)) {
          fail(`${label}.upstreamSha256 必须是 64 位小写十六进制`);
        }
        if (!isSha256Hex(rec.uncompressedSha256)) {
          fail(`${label}.uncompressedSha256 必须是 64 位小写十六进制`);
        }
        for (const field of ['upstreamBytes', 'uncompressedBytes'] as const) {
          if (!isPositiveSafeInteger(rec[field])) {
            fail(`${label}.${field} 必须是正整数`);
          }
        }
      }

      validateStandardKey(rec?.key, label, keys, fail);

      const source = rec?.source;
      if (typeof source === 'string') {
        if (sources.has(source)) fail(`${label}.source 与其它资产重复`);
        sources.add(source);
      }

      if (isPositiveSafeInteger(rec?.bytes)) {
        totalBytes += rec.bytes;
      }
    }

    validateExtensionList(
      manifest.extensions,
      assets.map((asset) => (isRecord(asset) ? asset.key : undefined)),
      fail,
    );
  }

  return { errors, totalBytes };
};

export interface VerifyLocalAssetsOptions {
  readFileFn?: typeof readFile;
  onSkip?: (message: string) => void;
}

const WINDOWS_DRIVE_RE = /^[A-Za-z]:/;

/**
 * 解析并校验清单中的 local 相对路径，确保严格位于 rootDir 目录内。
 */
export const resolveContainedLocalPath = (rootDir: string, localRelPath: string): string => {
  if (localRelPath.trim() === '') {
    throw new Error('local 路径不能为空');
  }
  if (localRelPath.includes('\0')) {
    throw new Error(`local 路径不能包含空字符: ${localRelPath}`);
  }
  if (localRelPath.includes('\\')) {
    throw new Error(`local 路径不能包含反斜杠: ${localRelPath}`);
  }
  if (
    isAbsolute(localRelPath) ||
    localRelPath.startsWith('/') ||
    WINDOWS_DRIVE_RE.test(localRelPath)
  ) {
    throw new Error(`local 路径必须是相对路径: ${localRelPath}`);
  }
  if (localRelPath.split('/').includes('..')) {
    throw new Error(`local 路径不能包含 .. 遍历段: ${localRelPath}`);
  }

  const resolvedRoot = resolve(rootDir);
  const resolvedTarget = resolve(resolvedRoot, localRelPath);
  const rel = relative(resolvedRoot, resolvedTarget);
  if (
    rel === '' ||
    rel === '..' ||
    rel.startsWith('../') ||
    rel.startsWith('..\\') ||
    isAbsolute(rel)
  ) {
    throw new Error(`local 路径逃逸出根目录: ${localRelPath}`);
  }

  return resolvedTarget;
};

/**
 * 校验仓库内 local 资产的字节长度与 SHA-256。
 */
export const verifyLocalAssets = async (
  manifest: unknown,
  rootDir: string,
  {
    readFileFn = readFile,
    onSkip = (message: string) => console.log(message),
  }: VerifyLocalAssetsOptions = {},
): Promise<string[]> => {
  const errors: string[] = [];
  const assets = isRecord(manifest) ? manifest.assets : undefined;
  if (!Array.isArray(assets)) return errors;

  for (const [index, asset] of assets.entries()) {
    const rec = isRecord(asset) ? asset : undefined;
    if (!isNonEmptyString(rec?.local)) continue;
    const label = rec.key ? `assets[${index}] (${String(rec.key)})` : `assets[${index}]`;
    let localPath: string;
    try {
      localPath = resolveContainedLocalPath(rootDir, rec.local);
    } catch (pathError) {
      const message = pathError instanceof Error ? pathError.message : String(pathError);
      errors.push(`${label} ${message}`);
      continue;
    }
    let data: Buffer;
    try {
      data = await readFileFn(localPath);
    } catch {
      onSkip(`提示：${rec.local} 不存在，跳过本地字节校验`);
      continue;
    }

    if (data.length !== rec.bytes) {
      errors.push(`${label} 本地文件应为 ${String(rec.bytes)} 字节，实际 ${data.length} 字节`);
    } else {
      const digest = createHash('sha256').update(data).digest('hex');
      if (digest !== rec.sha256) {
        errors.push(`${label} 本地文件 SHA-256 与清单不一致，实际 ${digest}`);
      }
    }
  }

  return errors;
};

/**
 * 纯函数校验实验性 wasm64 清单 config/lean4-wasm64-runtime.json 的结构约束。
 */
export const validateWasm64Manifest = (w64: unknown): ValidationResult => {
  const errors: string[] = [];
  const fail: RecordError = (message) => {
    errors.push(message);
  };

  if (!isRecord(w64)) {
    fail('wasm64 清单必须是对象');
    return { errors, totalBytes: 0 };
  }

  if (w64.arch !== 'wasm64') fail('arch 必须是 wasm64');
  for (const field of ['cacheKey', 'leanVersion', 'runtime'] as const) {
    if (!isNonEmptyString(w64[field])) fail(`${field} 必须是非空字符串`);
  }
  if (w64.experimental !== undefined && typeof w64.experimental !== 'boolean') {
    fail('experimental 必须是布尔值');
  }
  const primary = isRecord(w64.primary) ? w64.primary : undefined;
  if (!isSameOriginPath(primary?.baseUrl)) {
    fail('primary.baseUrl 必须是同源相对路径');
  }
  if (w64.fallback !== undefined) {
    const fallback = isRecord(w64.fallback) ? w64.fallback : undefined;
    if (!isNonEmptyString(fallback?.label)) fail('fallback.label 必须是非空字符串');
    if (!isHttps(fallback?.baseUrl)) fail('fallback.baseUrl 必须是 https 地址');
  }
  if (w64.mirror !== undefined) {
    const mirror = isRecord(w64.mirror) ? w64.mirror : undefined;
    if (!isNonEmptyString(mirror?.label)) fail('mirror.label 必须是非空字符串');
    if (!isHttps(mirror?.baseUrl)) fail('mirror.baseUrl 必须是 https 地址');
    else if (!mirror.baseUrl.endsWith('/')) fail('mirror.baseUrl 必须以 / 结尾');
    if (mirror?.prefix !== undefined && !isNonEmptyString(mirror.prefix)) {
      fail('mirror.prefix 必须是非空字符串');
    }
  }

  let totalBytes = 0;
  if (!Array.isArray(w64.assets)) {
    fail('assets 必须是数组');
  } else if (w64.assets.length > 0) {
    const keys = new Set<string>();
    const sources = new Set<string>();
    const names = new Set<string>();
    let keyDir: string | undefined;

    for (const [index, asset] of w64.assets.entries()) {
      const rec = isRecord(asset) ? asset : undefined;
      const label = `wasm64.assets[${index}]`;
      validateAssetMetadata(rec, label, fail);

      if (isNonEmptyString(rec?.name)) {
        if (names.has(rec.name)) fail(`${label}.name 重复: ${rec.name}`);
        names.add(rec.name);
      }
      if (rec?.ranged !== undefined && typeof rec.ranged !== 'boolean') {
        fail(`${label}.ranged 必须是布尔值`);
      }
      // Range 分片按压缩后的字节切；只有 zstd 资产才会登记为 ranged。
      if (rec?.ranged === true && rec.encoding !== 'zstd') {
        fail(`${label} 标记 ranged 时必须同时声明 encoding: zstd`);
      }
      if (rec?.encoding === 'zstd') {
        validateZstdUncompressedFields(rec, label, fail);
      }

      const key = rec?.key;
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
          if (isNonEmptyString(rec?.name) && key.slice(slash + 1) !== rec.name) {
            fail(`${label}.key 文件名必须与 name 一致: ${key}`);
          }
        }
      }

      if (rec?.source !== undefined) {
        if (!isNonEmptyString(rec.source)) {
          fail(`${label}.source 必须是非空字符串`);
        } else {
          if (sources.has(rec.source)) fail(`${label}.source 与其它资产重复`);
          sources.add(rec.source);
        }
      }

      if (isPositiveSafeInteger(rec?.bytes)) {
        totalBytes += rec.bytes;
      }
    }

    if (keyDir && !keyDir.startsWith('wasm-lean4/')) {
      fail(`wasm64 资产 key 必须位于 wasm-lean4/ 前缀下，实际为 ${keyDir}`);
    }
    const mirror = isRecord(w64.mirror) ? w64.mirror : undefined;
    if (keyDir && isNonEmptyString(mirror?.prefix) && keyDir !== mirror.prefix) {
      fail(`mirror.prefix 必须与资产 key 目录一致: ${mirror.prefix} != ${keyDir}`);
    }
    for (const required of WASM64_REQUIRED_ASSETS) {
      if (!names.has(required)) fail(`assets 缺少必需资产 ${required}`);
    }
    const packIndices: number[] = [];
    for (const name of names) {
      const match = WASM64_PACK_RE.exec(name);
      if (match?.[1] !== undefined) packIndices.push(Number(match[1]));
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
    (Array.isArray(w64.assets) ? w64.assets : []).map((asset) =>
      isRecord(asset) ? asset.key : undefined,
    ),
    fail,
    { requirePrefix: false, prefixMustStartWithWasm: true },
  );

  return { errors, totalBytes };
};

export interface RunCliOptions {
  rootDir?: string;
  readFileFn?: typeof readFile;
  log?: (message: string) => void;
  error?: (message: string) => void;
}

/**
 * CLI 入口：读取并校验主清单与可选的 wasm64 清单，返回退出码。
 */
export const runCli = async ({
  rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  readFileFn = readFile,
  log = console.log,
  error = console.error,
}: RunCliOptions = {}): Promise<number> => {
  const manifestPath = resolve(rootDir, 'config/lean4-runtime.json');
  const raw = await readFileFn(manifestPath, 'utf8');

  let manifest: unknown;
  try {
    manifest = JSON.parse(raw);
  } catch (parseError) {
    const message = parseError instanceof Error ? parseError.message : String(parseError);
    error(`无法解析 ${manifestPath}: ${message}`);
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

  const manifestRec = manifest as ManifestRecord;
  const manifestAssets = Array.isArray(manifestRec.assets) ? manifestRec.assets : [];
  log(
    `资产清单校验通过：${manifestAssets.length} 个资产，共 ${(totalBytes / 1024 / 1024).toFixed(2)} MiB，cacheKey=${String(manifestRec.cacheKey)}`,
  );

  // 同时校验实验性 wasm64 清单结构（允许 assets 为空表示尚未发布）。
  try {
    const w64Raw = await readFileFn(resolve(rootDir, 'config/lean4-wasm64-runtime.json'), 'utf8');
    const w64: unknown = JSON.parse(w64Raw);
    const { errors: w64Errors, totalBytes: w64Bytes } = validateWasm64Manifest(w64);

    if (w64Errors.length > 0) {
      error(`wasm64 资产清单校验失败（${w64Errors.length} 项）：`);
      for (const err of w64Errors) error(`  - ${err}`);
      return 1;
    }

    const w64Rec = w64 as ManifestRecord;
    const w64Assets = Array.isArray(w64Rec.assets) ? w64Rec.assets : [];
    log(
      `wasm64 清单校验通过：${w64Assets.length} 个资产，共 ${(w64Bytes / 1024 / 1024).toFixed(2)} MiB，cacheKey=${String(w64Rec.cacheKey)}`,
    );
  } catch (w64Error) {
    if ((w64Error as { code?: unknown } | null)?.code !== 'ENOENT') throw w64Error;
  }

  return 0;
};

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const exitCode = await runCli();
  if (exitCode !== 0) process.exit(exitCode);
}
