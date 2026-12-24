/**
 * Lean 运行时清单与扩展包索引的结构校验：
 * 所有来自构建产物或网络的 JSON 都必须先经这里解析成明确类型，
 * 避免 `as unknown as` 双重强转与无校验的 `JSON.parse`。
 */
import type { RuntimeAsset, RuntimeManifest } from './asset-sources.mjs';

export type RuntimeArch = 'wasm32' | 'wasm64';

export type RuntimeExtensionId =
  | 'std'
  | 'batteries'
  | 'mathlib'
  | 'mathlib-core-tactics'
  | 'mathlib-full'
  | 'aesop'
  | 'plausible'
  | 'teaching-tactics'
  | 'init-real';

const RUNTIME_EXTENSION_IDS: readonly RuntimeExtensionId[] = [
  'std',
  'batteries',
  'mathlib',
  'mathlib-core-tactics',
  'mathlib-full',
  'aesop',
  'plausible',
  'teaching-tactics',
  'init-real',
];

export const isRuntimeExtensionId = (value: string): value is RuntimeExtensionId =>
  (RUNTIME_EXTENSION_IDS as readonly string[]).includes(value);

export type Wasm32Asset = {
  readonly name: string;
  readonly key: string;
  readonly source?: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly contentType?: string;
  readonly ranged?: boolean;
  readonly encoding?: 'zstd';
  readonly uncompressedBytes?: number;
  readonly uncompressedSha256?: string;
};

export type Wasm32Extension = {
  readonly id: string;
  readonly label: string;
  readonly mode?: 'eager' | 'on-demand';
  readonly requires?: readonly string[];
  readonly depIndexAsset?: Wasm32Asset;
  readonly assets: readonly Wasm32Asset[];
};

export type Wasm32Manifest = {
  readonly revision?: string;
  readonly cacheKey: string;
  readonly runtime: string;
  readonly bucket?: string;
  readonly primary?: { readonly label: string; readonly baseUrl: string };
  readonly fallback?: { readonly label: string; readonly baseUrl: string };
  readonly mirror?: { readonly label: string; readonly baseUrl: string; readonly prefix?: string };
  readonly assets: readonly Wasm32Asset[];
  readonly extensions?: readonly Wasm32Extension[];
};

export type Wasm64Asset = {
  readonly name: string;
  readonly key: string;
  readonly source?: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly contentType?: string;
  readonly ranged?: boolean;
  readonly encoding?: 'zstd';
  readonly uncompressedBytes?: number;
  readonly uncompressedSha256?: string;
};

export type Wasm64Extension = {
  readonly id: string;
  readonly label: string;
  readonly mode?: 'eager' | 'on-demand';
  readonly requires?: readonly string[];
  readonly depIndexAsset?: Wasm64Asset;
  readonly assets: readonly Wasm64Asset[];
};

export type Wasm64Manifest = {
  readonly cacheKey: string;
  readonly leanVersion: string;
  readonly runtime: string;
  readonly primary?: { readonly label: string; readonly baseUrl: string };
  readonly fallback?: { readonly label: string; readonly baseUrl: string };
  readonly mirror?: { readonly label: string; readonly baseUrl: string; readonly prefix?: string };
  readonly assets: readonly Wasm64Asset[];
  readonly extensions?: readonly Wasm64Extension[];
};

export type Wasm64AvailabilityManifest = {
  readonly assets: readonly unknown[];
};

export type ExtensionManifestAsset = {
  name: string;
  key: string;
  bytes: number;
  sha256: string;
  contentType: string;
  encoding?: string;
  uncompressedBytes?: number;
  uncompressedSha256?: string;
};

export type RuntimeExtensionManifest = {
  id: RuntimeExtensionId;
  label: string;
  mode?: 'eager' | 'on-demand';
  requires: RuntimeExtensionId[];
  depIndexAsset?: ExtensionManifestAsset;
  assets: ExtensionManifestAsset[];
};

export type RuntimeExtensionsManifest = RuntimeManifest & {
  extensions?: RuntimeExtensionManifest[];
};

export type PackIndexChunk = {
  readonly path: string;
  readonly offset: number;
  readonly uncompressedBytes: number;
  readonly uncompressedSha256?: string;
};

export type PackIndexFile = {
  readonly path: string;
  readonly offset: number;
  readonly bytes: number;
};

export type PackIndex = {
  readonly chunks: readonly PackIndexChunk[];
  readonly files: readonly PackIndexFile[];
};

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const fail = (label: string, detail: string): never => {
  throw new Error(`${label} 格式非法：${detail}`);
};

const requireString = (record: UnknownRecord, key: string, label: string): string => {
  const value = record[key];
  if (typeof value !== 'string' || value.length === 0) {
    return fail(label, `${key} 必须为非空字符串`);
  }
  return value;
};

const optionalString = (record: UnknownRecord, key: string, label: string): string | undefined => {
  const value = record[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') return fail(label, `${key} 必须为字符串`);
  return value;
};

const requireNumber = (record: UnknownRecord, key: string, label: string): number => {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fail(label, `${key} 必须为非负有限数`);
  }
  return value;
};

const requireInteger = (record: UnknownRecord, key: string, label: string): number => {
  const value = requireNumber(record, key, label);
  if (!Number.isSafeInteger(value)) return fail(label, `${key} 必须为非负安全整数`);
  return value;
};

const optionalNumber = (record: UnknownRecord, key: string, label: string): number | undefined => {
  if (record[key] === undefined) return undefined;
  return requireInteger(record, key, label);
};

const optionalBoolean = (
  record: UnknownRecord,
  key: string,
  label: string,
): boolean | undefined => {
  const value = record[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') return fail(label, `${key} 必须为布尔值`);
  return value;
};

const parseBaseEndpoint = (
  record: UnknownRecord,
  key: string,
  label: string,
): { label: string; baseUrl: string } | undefined => {
  const value = record[key];
  if (value === undefined) return undefined;
  if (!isRecord(value)) return fail(label, `${key} 必须为对象`);
  return {
    label: requireString(value, 'label', `${label}.${key}`),
    baseUrl: requireString(value, 'baseUrl', `${label}.${key}`),
  };
};

const parseMirror = (
  record: UnknownRecord,
  label: string,
): { label: string; baseUrl: string; prefix?: string } | undefined => {
  const value = record.mirror;
  if (value === undefined) return undefined;
  if (!isRecord(value)) return fail(label, 'mirror 必须为对象');
  const prefix = optionalString(value, 'prefix', `${label}.mirror`);
  return {
    label: requireString(value, 'label', `${label}.mirror`),
    baseUrl: requireString(value, 'baseUrl', `${label}.mirror`),
    ...(prefix !== undefined ? { prefix } : {}),
  };
};

const parseRuntimeAsset = (value: unknown, label: string): RuntimeAsset => {
  if (!isRecord(value)) return fail(label, '资产条目必须为对象');
  const source = optionalString(value, 'source', label);
  const contentType = optionalString(value, 'contentType', label);
  const encoding = optionalString(value, 'encoding', label);
  if (encoding !== undefined && encoding !== 'gzip' && encoding !== 'zstd') {
    return fail(label, `encoding 非法: ${encoding}`);
  }
  const ranged = optionalBoolean(value, 'ranged', label);
  const uncompressedBytes = optionalNumber(value, 'uncompressedBytes', label);
  const uncompressedSha256 = optionalString(value, 'uncompressedSha256', label);
  return {
    name: requireString(value, 'name', label),
    key: requireString(value, 'key', label),
    ...(source !== undefined ? { source } : {}),
    bytes: requireInteger(value, 'bytes', label),
    sha256: requireString(value, 'sha256', label),
    contentType: contentType ?? 'application/octet-stream',
    ...(ranged !== undefined ? { ranged } : {}),
    ...(encoding !== undefined ? { encoding } : {}),
    ...(uncompressedBytes !== undefined ? { uncompressedBytes } : {}),
    ...(uncompressedSha256 !== undefined ? { uncompressedSha256 } : {}),
  };
};

const parseExtensionAsset = (value: unknown, label: string): ExtensionManifestAsset => {
  if (!isRecord(value)) return fail(label, '扩展资产条目必须为对象');
  const encoding = optionalString(value, 'encoding', label);
  const uncompressedBytes = optionalNumber(value, 'uncompressedBytes', label);
  const uncompressedSha256 = optionalString(value, 'uncompressedSha256', label);
  return {
    name: requireString(value, 'name', label),
    key: requireString(value, 'key', label),
    bytes: requireInteger(value, 'bytes', label),
    sha256: requireString(value, 'sha256', label),
    contentType: optionalString(value, 'contentType', label) ?? 'application/octet-stream',
    ...(encoding !== undefined ? { encoding } : {}),
    ...(uncompressedBytes !== undefined ? { uncompressedBytes } : {}),
    ...(uncompressedSha256 !== undefined ? { uncompressedSha256 } : {}),
  };
};

const parseAssetArray = <T>(
  value: unknown,
  itemLabel: string,
  parseItem: (item: unknown, label: string) => T,
): T[] => {
  if (!Array.isArray(value)) return fail(itemLabel, 'assets 必须为数组');
  return value.map((item, index) => parseItem(item, `${itemLabel}.assets[${index}]`));
};

export const parseRuntimeManifest = (raw: unknown, label = 'Lean 清单'): RuntimeManifest => {
  if (!isRecord(raw)) return fail(label, '顶层必须为对象');
  const cacheKey = requireString(raw, 'cacheKey', label);
  const revision = optionalString(raw, 'revision', label) ?? cacheKey;
  const runtime = requireString(raw, 'runtime', label);
  const bucket = optionalString(raw, 'bucket', label) ?? '';
  const primary = parseBaseEndpoint(raw, 'primary', label) ?? {
    label: 'Pages Functions (R2)',
    baseUrl: '/cdn/',
  };
  const fallback = parseBaseEndpoint(raw, 'fallback', label) ?? {
    label: 'GitHub release',
    baseUrl: '',
  };
  const mirror = parseMirror(raw, label);
  const assets = parseAssetArray(raw.assets, label, parseRuntimeAsset);
  return {
    revision,
    cacheKey,
    runtime,
    bucket,
    primary,
    fallback,
    ...(mirror ? { mirror } : {}),
    assets,
  };
};

export const parseRuntimeExtensionsManifest = (
  raw: unknown,
  label = 'Lean 扩展清单',
): RuntimeExtensionsManifest => {
  const base = parseRuntimeManifest(raw, label);
  if (!isRecord(raw)) return fail(label, '顶层必须为对象');
  const rawExtensions = raw.extensions;
  if (rawExtensions === undefined) return base;
  if (!Array.isArray(rawExtensions)) return fail(label, 'extensions 必须为数组');
  const extensions = rawExtensions.map((item, index): RuntimeExtensionManifest => {
    const itemLabel = `${label}.extensions[${index}]`;
    if (!isRecord(item)) return fail(itemLabel, '扩展现必须为对象');
    const id = requireString(item, 'id', itemLabel);
    if (!isRuntimeExtensionId(id)) return fail(itemLabel, `未知扩展 id: ${id}`);
    const labelText = requireString(item, 'label', itemLabel);
    const mode = optionalString(item, 'mode', itemLabel);
    if (mode !== undefined && mode !== 'eager' && mode !== 'on-demand') {
      return fail(itemLabel, `mode 非法: ${mode}`);
    }
    const rawRequires = item.requires ?? [];
    if (!Array.isArray(rawRequires)) return fail(itemLabel, 'requires 必须为数组');
    const requires = rawRequires.map((dep, depIndex): RuntimeExtensionId => {
      if (typeof dep !== 'string') return fail(itemLabel, `requires[${depIndex}] 必须为字符串`);
      if (!isRuntimeExtensionId(dep)) return fail(itemLabel, `未知依赖 id: ${dep}`);
      return dep;
    });
    const depIndexAsset =
      item.depIndexAsset === undefined
        ? undefined
        : parseExtensionAsset(item.depIndexAsset, `${itemLabel}.depIndexAsset`);
    const assets = parseAssetArray(item.assets, itemLabel, parseExtensionAsset);
    return {
      id,
      label: labelText,
      ...(mode !== undefined ? { mode } : {}),
      requires,
      ...(depIndexAsset ? { depIndexAsset } : {}),
      assets,
    };
  });
  return { ...base, extensions };
};

export const parseWasm32Manifest = (raw: unknown, label = 'wasm32 清单'): Wasm32Manifest => {
  if (!isRecord(raw)) return fail(label, '顶层必须为对象');
  const parseWasm32Asset = (value: unknown, itemLabel: string): Wasm32Asset => {
    const asset = parseRuntimeAsset(value, itemLabel);
    if (asset.encoding !== undefined && asset.encoding !== 'zstd') {
      return fail(itemLabel, `wasm32 encoding 非法: ${asset.encoding}`);
    }
    return {
      name: asset.name,
      key: asset.key,
      ...(asset.source !== undefined ? { source: asset.source } : {}),
      bytes: asset.bytes,
      sha256: asset.sha256,
      ...(asset.contentType !== 'application/octet-stream'
        ? { contentType: asset.contentType }
        : {}),
      ...(asset.ranged !== undefined ? { ranged: asset.ranged } : {}),
      ...(asset.encoding !== undefined ? { encoding: asset.encoding } : {}),
      ...(asset.uncompressedBytes !== undefined
        ? { uncompressedBytes: asset.uncompressedBytes }
        : {}),
      ...(asset.uncompressedSha256 !== undefined
        ? { uncompressedSha256: asset.uncompressedSha256 }
        : {}),
    };
  };
  const base = parseRuntimeManifest(raw, label);
  const assets = parseAssetArray(raw.assets, label, parseWasm32Asset);
  let extensions: Wasm32Extension[] | undefined;
  if (raw.extensions !== undefined) {
    if (!Array.isArray(raw.extensions)) return fail(label, 'extensions 必须为数组');
    extensions = raw.extensions.map((item, index): Wasm32Extension => {
      const itemLabel = `${label}.extensions[${index}]`;
      if (!isRecord(item)) return fail(itemLabel, '扩展必须为对象');
      const id = requireString(item, 'id', itemLabel);
      const labelText = requireString(item, 'label', itemLabel);
      const mode = optionalString(item, 'mode', itemLabel);
      if (mode !== undefined && mode !== 'eager' && mode !== 'on-demand') {
        return fail(itemLabel, `mode 非法: ${mode}`);
      }
      const rawRequires = item.requires ?? [];
      if (!Array.isArray(rawRequires)) return fail(itemLabel, 'requires 必须为数组');
      const requires = rawRequires.map((dep, depIndex) => {
        if (typeof dep !== 'string') return fail(itemLabel, `requires[${depIndex}] 必须为字符串`);
        return dep;
      });
      const depIndexAsset =
        item.depIndexAsset === undefined
          ? undefined
          : parseWasm32Asset(item.depIndexAsset, `${itemLabel}.depIndexAsset`);
      const extensionAssets = parseAssetArray(item.assets, itemLabel, parseWasm32Asset);
      return {
        id,
        label: labelText,
        ...(mode !== undefined ? { mode } : {}),
        requires,
        ...(depIndexAsset ? { depIndexAsset } : {}),
        assets: extensionAssets,
      };
    });
  }
  return {
    ...(typeof raw.revision === 'string' ? { revision: raw.revision } : {}),
    cacheKey: base.cacheKey,
    runtime: base.runtime,
    ...(typeof raw.bucket === 'string' ? { bucket: raw.bucket } : {}),
    ...(raw.primary !== undefined ? { primary: base.primary } : {}),
    ...(raw.fallback !== undefined ? { fallback: base.fallback } : {}),
    ...(base.mirror ? { mirror: base.mirror } : {}),
    assets,
    ...(extensions ? { extensions } : {}),
  };
};

export const parseWasm64Manifest = (raw: unknown, label = 'wasm64 清单'): Wasm64Manifest => {
  if (!isRecord(raw)) return fail(label, '顶层必须为对象');
  const parseWasm64Asset = (value: unknown, itemLabel: string): Wasm64Asset => {
    const asset = parseRuntimeAsset(value, itemLabel);
    if (asset.encoding !== undefined && asset.encoding !== 'zstd') {
      return fail(itemLabel, `wasm64 encoding 非法: ${asset.encoding}`);
    }
    return {
      name: asset.name,
      key: asset.key,
      ...(asset.source !== undefined ? { source: asset.source } : {}),
      bytes: asset.bytes,
      sha256: asset.sha256,
      ...(asset.contentType !== 'application/octet-stream'
        ? { contentType: asset.contentType }
        : {}),
      ...(asset.ranged !== undefined ? { ranged: asset.ranged } : {}),
      ...(asset.encoding !== undefined ? { encoding: asset.encoding } : {}),
      ...(asset.uncompressedBytes !== undefined
        ? { uncompressedBytes: asset.uncompressedBytes }
        : {}),
      ...(asset.uncompressedSha256 !== undefined
        ? { uncompressedSha256: asset.uncompressedSha256 }
        : {}),
    };
  };
  const cacheKey = requireString(raw, 'cacheKey', label);
  const leanVersion = requireString(raw, 'leanVersion', label);
  const runtime = requireString(raw, 'runtime', label);
  const primary = parseBaseEndpoint(raw, 'primary', label);
  const fallback = parseBaseEndpoint(raw, 'fallback', label);
  const mirror = parseMirror(raw, label);
  const assets = parseAssetArray(raw.assets, label, parseWasm64Asset);
  let extensions: Wasm64Extension[] | undefined;
  if (raw.extensions !== undefined) {
    if (!Array.isArray(raw.extensions)) return fail(label, 'extensions 必须为数组');
    extensions = raw.extensions.map((item, index): Wasm64Extension => {
      const itemLabel = `${label}.extensions[${index}]`;
      if (!isRecord(item)) return fail(itemLabel, '扩展必须为对象');
      const id = requireString(item, 'id', itemLabel);
      const labelText = requireString(item, 'label', itemLabel);
      const mode = optionalString(item, 'mode', itemLabel);
      if (mode !== undefined && mode !== 'eager' && mode !== 'on-demand') {
        return fail(itemLabel, `mode 非法: ${mode}`);
      }
      const rawRequires = item.requires ?? [];
      if (!Array.isArray(rawRequires)) return fail(itemLabel, 'requires 必须为数组');
      const requires = rawRequires.map((dep, depIndex) => {
        if (typeof dep !== 'string') return fail(itemLabel, `requires[${depIndex}] 必须为字符串`);
        return dep;
      });
      const depIndexAsset =
        item.depIndexAsset === undefined
          ? undefined
          : parseWasm64Asset(item.depIndexAsset, `${itemLabel}.depIndexAsset`);
      const extensionAssets = parseAssetArray(item.assets, itemLabel, parseWasm64Asset);
      return {
        id,
        label: labelText,
        ...(mode !== undefined ? { mode } : {}),
        requires,
        ...(depIndexAsset ? { depIndexAsset } : {}),
        assets: extensionAssets,
      };
    });
  }
  return {
    cacheKey,
    leanVersion,
    runtime,
    ...(primary ? { primary } : {}),
    ...(fallback ? { fallback } : {}),
    ...(mirror ? { mirror } : {}),
    assets,
    ...(extensions ? { extensions } : {}),
  };
};

export const parseWasm64AvailabilityManifest = (
  raw: unknown,
  label = 'wasm64 可用性清单',
): Wasm64AvailabilityManifest => {
  if (!isRecord(raw)) return fail(label, '顶层必须为对象');
  if (!Array.isArray(raw.assets)) return fail(label, 'assets 必须为数组');
  return { assets: raw.assets };
};

export const parsePackIndex = (raw: unknown, label = 'Lean 分片索引'): PackIndex => {
  if (!isRecord(raw)) return fail(label, '顶层必须为对象');
  if (!Array.isArray(raw.chunks)) return fail(label, 'chunks 必须为数组');
  if (!Array.isArray(raw.files)) return fail(label, 'files 必须为数组');
  const chunks = raw.chunks.map((item, index): PackIndexChunk => {
    const itemLabel = `${label}.chunks[${index}]`;
    if (!isRecord(item)) return fail(itemLabel, '分片条目必须为对象');
    const uncompressedSha256 = optionalString(item, 'uncompressedSha256', itemLabel);
    return {
      path: requireString(item, 'path', itemLabel),
      offset: requireInteger(item, 'offset', itemLabel),
      uncompressedBytes: requireInteger(item, 'uncompressedBytes', itemLabel),
      ...(uncompressedSha256 !== undefined ? { uncompressedSha256 } : {}),
    };
  });
  const files = raw.files.map((item, index): PackIndexFile => {
    const itemLabel = `${label}.files[${index}]`;
    if (!isRecord(item)) return fail(itemLabel, '文件条目必须为对象');
    return {
      path: requireString(item, 'path', itemLabel),
      offset: requireInteger(item, 'offset', itemLabel),
      bytes: requireInteger(item, 'bytes', itemLabel),
    };
  });
  return { chunks, files };
};

export const parsePackIndexJson = (text: string, label = 'Lean 分片索引'): PackIndex => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(
      `${label} JSON 非法：${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  return parsePackIndex(parsed, label);
};
