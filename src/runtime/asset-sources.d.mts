export interface AssetSource {
  label: string;
  url: string;
}

export interface RuntimeAsset {
  name: string;
  key: string;
  source?: string;
  local?: string;
  bytes: number;
  sha256: string;
  contentType: string;
  ranged?: boolean;
  /** 交付字节的压缩格式；缺省为 identity。 */
  encoding?: 'gzip' | 'zstd';
  /** zstd 资产的构建来源（上游 gzip 文件名与校验值）。 */
  upstream?: string;
  upstreamBytes?: number;
  upstreamSha256?: string;
  uncompressedBytes?: number;
  uncompressedSha256?: string;
}

export interface RuntimeManifest {
  revision: string;
  cacheKey: string;
  runtime: string;
  bucket: string;
  primary: { label: string; baseUrl: string };
  fallback: { label: string; baseUrl: string };
  /** 国内镜像（魔搭）。文件按 <prefix 或 cacheKey>/<name> 存放，URL 不带 ?r= 版本键。 */
  mirror?: { label: string; baseUrl: string; prefix?: string };
  assets: RuntimeAsset[];
}

export interface AssetSourceOptions {
  /** 浏览器侧优先走国内镜像。 */
  mirrorFirst?: boolean;
  /** 在 primary 之后插入镜像（Node 构建一般不需要）。 */
  includeMirror?: boolean;
  /** 诊断用：GitHub 回退源排在最前，其它源仍保留；zstd 资产会被跳过。 */
  githubFirst?: boolean;
}

export declare function withCacheKey(rawUrl: string, cacheKey: string): string;
export declare function assetSources(
  manifest: RuntimeManifest,
  asset: RuntimeAsset,
  primaryBaseUrl?: string,
  options?: AssetSourceOptions,
): AssetSource[];
/** 浏览器侧专用候选源：仅保留同源路径（`/cdn/`），不排入无 CORS 的跨源镜像或 Release。 */
export declare function browserAssetSources(
  manifest: RuntimeManifest,
  asset: RuntimeAsset,
  primaryBaseUrl?: string,
): AssetSource[];
export declare function rangedAssets(manifest: RuntimeManifest): RuntimeAsset[];
/** 从请求头或 Service Worker navigator 提取客户端语言列表。 */
export declare function pickClientLanguages(
  headerValue: string | null | undefined,
  navigatorLanguages?: readonly string[] | null,
  navigatorLanguage?: string | null,
): string | null;
/** 仅按 UTC+8 白名单时区（中国大陆 + 港澳台 + 新马）判断是否优先走国内镜像。 */
export declare function prefersDomesticMirror(timeZone?: string | null): boolean;

/* 诊断用的强制源开关：?source=mirror|cdn|github */
export type SourceMode = 'mirror' | 'cdn' | 'github';
export declare const SOURCE_MODES: readonly SourceMode[];
export declare function isSourceMode(value: string | null | undefined): value is SourceMode;
/** 页面与 Service Worker 共享强制源配置的 CacheStorage 名与键。 */
export declare const SOURCE_PREFERENCE_CACHE: string;
export declare const SOURCE_PREFERENCE_KEY: string;
export declare function resolveSourceGroup(
  mode: SourceMode | null | undefined,
  acceptLanguage: string | null | undefined,
  timeZone?: string | null,
): 'domestic' | 'overseas' | 'github';
