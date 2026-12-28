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

export declare const R2_DIRECT_ORIGIN: string;
export declare const R2_DIRECT_LABEL: string;
export declare const R2_DIRECT_ALLOWED_PAGE_ORIGINS: ReadonlySet<string>;

export interface BrowserAssetSourceOptions {
  /** 覆盖当前页面 origin（Node 单测或 Service Worker 可显式传入）。 */
  pageOrigin?: string;
  /** 显式覆盖 R2 直连基础地址（仅供测试或自定义网关配置）。 */
  directBaseUrl?: string;
  /** 诊断 `?source=cdn` 时优先走同源 `/cdn/` 网关。 */
  preferCdn?: boolean;
}

export interface RuntimeManifest {
  revision: string;
  cacheKey: string;
  runtime: string;
  bucket: string;
  primary: { label: string; baseUrl: string };
  fallback: { label: string; baseUrl: string };
  /** 可选 R2 自定义域直连基础地址；缺省使用 `R2_DIRECT_ORIGIN`。 */
  directBaseUrl?: string;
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

export declare function toModelScopeAssetName(name: string): string;
export declare function withCacheKey(rawUrl: string, cacheKey: string): string;
export declare function resolveR2DirectBaseUrl(
  pageOrigin?: string | null,
  manifest?: Pick<RuntimeManifest, 'directBaseUrl'>,
  overrideBaseUrl?: string,
): string | null;
export declare function isR2DirectUrl(rawUrl: string, directBaseUrl?: string): boolean;
export declare function assetSources(
  manifest: RuntimeManifest,
  asset: RuntimeAsset,
  primaryBaseUrl?: string,
  options?: AssetSourceOptions,
): AssetSource[];
/** 浏览器侧专用候选源：生产主站优先 R2 自定义域直连并保留 `/cdn/` 回退，其余环境收敛到同源 `/cdn/`。 */
export declare function browserAssetSources(
  manifest: RuntimeManifest,
  asset: RuntimeAsset,
  primaryBaseUrl?: string,
  options?: BrowserAssetSourceOptions,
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
export declare function isSourceMode(value: string | null | undefined): value is SourceMode;
/** 页面与 Service Worker 共享强制源配置的 CacheStorage 名与键。 */
export declare const SOURCE_PREFERENCE_CACHE: string;
export declare const SOURCE_PREFERENCE_KEY: string;
export declare function resolveSourceGroup(
  mode: SourceMode | null | undefined,
  acceptLanguage: string | null | undefined,
  timeZone?: string | null,
): 'domestic' | 'overseas' | 'github';
