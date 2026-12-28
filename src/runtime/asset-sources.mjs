/**
 * Lean 运行时资产的分发源解析。
 *
 * 这个模块同时被浏览器 Service Worker（由 esbuild 打包）、Pages Functions 和
 * Node 构建脚本引用，因此保持为不依赖任何宿主 API 的纯 .mjs。资产的字节数、
 * SHA-256 与键名统一来自 config/lean4-runtime.json，避免多处清单漂移。
 *
 * 浏览器侧主源优先走已绑定 CORS/CORP 与 Ignore query string 的 R2 自定义域直连，
 * 并保留同源 `/cdn/` 网关（Pages Function → R2 binding）作为回退；本地开发、CI 网关与
 * `*.pages.dev` 预览环境仍收敛到同源 `/cdn/`。`fallback` 字段仅作可选归档发布与 Node
 * 构建期参考（浏览器端无 Release 回退源）。
 * Node 侧可以用 LEAN_ASSET_BASE_URL 或 LEAN_ASSET_ORIGIN 把相对主源解析成可 fetch 的绝对地址。
 */

export const R2_DIRECT_ORIGIN = 'https://assets.criticalthinking.de5.net';
export const R2_DIRECT_LABEL = 'R2 Direct';
export const R2_DIRECT_ALLOWED_PAGE_ORIGINS = new Set(['https://criticalthinking.de5.net']);

const isAbsoluteUrl = (value) => /^[a-z][a-z0-9+.-]*:\/\//i.test(value);

const normalizeTrailingSlash = (value) => (value.endsWith('/') ? value : `${value}/`);

/**
 * 魔搭（ModelScope）nginx 会拦截文件名含 `.wasm` 的路径并直接返回无 CORS 的 200，
 * 跳过 302 → `cdn-lfs-*.modelscope.cn` 阿里云 OSS CDN 重定向。
 * 上传与一跳解析统一将 `.wasm.` 替换为 `-bin.`（纯 `.wasm` 后缀替换为 `-bin.bin`），
 * 保留原有压缩后缀以命中 git-lfs 规则并确保正常 302 到 OSS CDN。
 */
export const toModelScopeAssetName = (name) =>
  typeof name === 'string'
    ? name.replace(/\.wasm(\.|$)/gi, (_match, suffix) => (suffix === '.' ? '-bin.' : '-bin.bin'))
    : name;

/**
 * 解析当前页面环境下可用的 R2 自定义域直连地址。
 * - 显式传入 `overrideBaseUrl`（测试或部署覆盖）时直接使用；
 * - 仅对已在 R2 CORS 白名单放行的生产主站启用直连，避免本地 `127.0.0.1` / `localhost`
 *   及 `*.pages.dev` 预览触发无意义的跨源失败。
 */
export const resolveR2DirectBaseUrl = (pageOrigin, manifest, overrideBaseUrl) => {
  if (typeof overrideBaseUrl === 'string' && overrideBaseUrl.trim()) {
    const trimmed = overrideBaseUrl.trim();
    return isAbsoluteUrl(trimmed) ? normalizeTrailingSlash(trimmed) : null;
  }
  const configured =
    typeof manifest?.directBaseUrl === 'string' && manifest.directBaseUrl.trim()
      ? manifest.directBaseUrl.trim()
      : R2_DIRECT_ORIGIN;
  if (!isAbsoluteUrl(configured) || !pageOrigin) return null;
  try {
    const origin = new URL(pageOrigin).origin;
    if (R2_DIRECT_ALLOWED_PAGE_ORIGINS.has(origin)) {
      return normalizeTrailingSlash(configured);
    }
  } catch {
    return null;
  }
  return null;
};

/** 判断给定 URL 是否指向 R2 自定义域直连源。 */
export const isR2DirectUrl = (rawUrl, directBaseUrl = R2_DIRECT_ORIGIN) => {
  if (typeof rawUrl !== 'string' || !isAbsoluteUrl(rawUrl) || !isAbsoluteUrl(directBaseUrl)) {
    return false;
  }
  try {
    return new URL(rawUrl).origin === new URL(directBaseUrl).origin;
  } catch {
    return false;
  }
};

/** 给 URL 附加 revision 参数：换 revision 即换缓存键，也能绕开旧缓存变体。 */
export const withCacheKey = (rawUrl, cacheKey) => {
  if (!cacheKey) return rawUrl;
  if (!isAbsoluteUrl(rawUrl)) {
    const [path, query] = rawUrl.split('?');
    const params = new URLSearchParams(query ?? '');
    params.set('r', cacheKey);
    return `${path}?${params.toString()}`;
  }
  const url = new URL(rawUrl);
  url.searchParams.set('r', cacheKey);
  return url.href;
};

const composeUrl = (baseUrl, path) => {
  if (isAbsoluteUrl(baseUrl)) {
    const normalized = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    return new URL(path, normalized).href;
  }
  const normalized = baseUrl.startsWith('/') ? baseUrl : `/${baseUrl}`;
  return `${normalized.endsWith('/') ? normalized : `${normalized}/`}${path}`;
};

/**
 * 同源 Pages Function 优先，配置了 mirror 时按需插入魔搭镜像；非 zstd 资产在 Node 构建期可追加
 * GitHub Release 可选归档地址（浏览器端无 Release 回退源，跨源会被 CORS/COEP 拦掉）。
 * 镜像文件按 <cacheKey>/<name> 存放，避免在 resolve 地址上再带 ?r= 查询参数。
 */
export const assetSources = (manifest, asset, primaryBaseUrl, options = {}) => {
  const sources = [];
  const seen = new Set();

  const add = (label, baseUrl, path, { cacheKey = true } = {}) => {
    if (!label || !baseUrl || !path) return;
    const composed = composeUrl(baseUrl, path);
    const url = cacheKey ? withCacheKey(composed, manifest.cacheKey) : composed;
    if (seen.has(url)) return;
    seen.add(url);
    sources.push({ label, url });
  };

  const addMirror = () => {
    if (!manifest.mirror) return;
    // 魔搭目录可用 prefix 固定（如 wasm-lean4），否则按 cacheKey 分目录。
    const prefix = manifest.mirror.prefix ?? manifest.cacheKey;
    add(
      manifest.mirror.label,
      manifest.mirror.baseUrl,
      `${prefix}/${toModelScopeAssetName(asset.name)}`,
      {
        cacheKey: false,
      },
    );
  };

  const addFallback = () => {
    // zstd 资产不指向 GitHub Release（且浏览器端无 Release 回退源，仅作可选归档/构建期参考）。
    // 浏览器侧由 browserAssetSources 走生产主站 R2 直连优先 + 同源 /cdn/ 回退（见下方）。
    if (asset.encoding === 'zstd') return;
    add(manifest.fallback.label, manifest.fallback.baseUrl, asset.source);
  };

  if (options.mirrorFirst) addMirror();
  // 诊断/构建用的可选强制源：GitHub 可选归档排最前；zstd 资产无此分支。
  if (options.githubFirst) addFallback();
  add(manifest.primary.label, primaryBaseUrl || manifest.primary.baseUrl, asset.key);
  if (options.includeMirror) addMirror();
  if (!options.githubFirst) addFallback();
  return sources;
};

/**
 * 浏览器侧专用资产源：
 * - 在已放行 CORS 的生产主站上，优先直连不可变 R2 自定义域（不附带 `?r=`，
 *   由对象路径中的 `cacheKey` 与边缘 Cache Rule `Ignore query string` 保证高命中）；
 * - 始终保留同源 `/cdn/` 作为回退（本地 dev、`127.0.0.1`、`*.pages.dev` 预览则仅返回 `/cdn/`）；
 * - 绝不把无 CORS 的 `modelscope.cn` 或 GitHub Release 排入默认浏览器请求队列。
 */
export const browserAssetSources = (manifest, asset, primaryBaseUrl, options = {}) => {
  const sameOriginSources = assetSources(manifest, asset, primaryBaseUrl).filter((source) =>
    source.url.startsWith('/'),
  );
  const pageOrigin =
    options.pageOrigin ??
    (typeof globalThis !== 'undefined' && globalThis.location?.origin
      ? globalThis.location.origin
      : undefined);
  const directBaseUrl = resolveR2DirectBaseUrl(pageOrigin, manifest, options.directBaseUrl);
  if (!directBaseUrl || !asset?.key) {
    return sameOriginSources;
  }
  const directSource = {
    label: R2_DIRECT_LABEL,
    url: composeUrl(directBaseUrl, asset.key),
  };
  return options.preferCdn
    ? [...sameOriginSources, directSource]
    : [directSource, ...sameOriginSources];
};

/** 只有大文件走 Range 分片；小文件由构建脚本直接下载/复制。 */
export const rangedAssets = (manifest) => manifest.assets.filter((asset) => asset.ranged === true);

/**
 * 合并 HTTP Accept-Language 头（若存在）与 Service Worker 侧的 navigator.languages / language。
 * 浏览器发起的子资源 fetch() 在进入 SW 时通常不带 Accept-Language 头，只读头会恒为 null。
 */
export const pickClientLanguages = (headerValue, navigatorLanguages, navigatorLanguage) => {
  const fromHeader = typeof headerValue === 'string' ? headerValue.trim() : '';
  if (fromHeader) return fromHeader;
  if (Array.isArray(navigatorLanguages) && navigatorLanguages.length > 0) {
    const joined = navigatorLanguages.filter(Boolean).join(',').trim();
    if (joined) return joined;
  }
  const single = typeof navigatorLanguage === 'string' ? navigatorLanguage.trim() : '';
  return single || null;
};

/**
 * 自动选源时启用国内镜像回退的时区白名单（仅中国大陆）：
 * 与边缘 `/cdn/_cn-mirror-batch` 的 `request.cf.country === 'CN'` 门禁对齐，
 * 避免港澳台、新加坡、马来西亚等非大陆 UTC+8 用户在主源抖动时白跑注定返回 `non-cn` 的探测请求。
 *
 * 不直接用 `getTimezoneOffset() === -480`，因为 UTC+8 还包含非中国大陆流量。
 * 其余时区一律默认 R2 优先，两个方向都保留完整回退。
 */
const MIRROR_FIRST_TIMEZONES = new Set([
  // 中国大陆（含历史/别名时区）
  'Asia/Shanghai',
  'Asia/Chongqing',
  'Asia/Chungking',
  'Asia/Harbin',
  'Asia/Urumqi',
  'Asia/Kashgar',
]);

export const prefersDomesticMirror = (timeZone) =>
  typeof timeZone === 'string' && MIRROR_FIRST_TIMEZONES.has(timeZone.trim());

/* ---------------------------------------------------------------------------
 * 诊断用的强制源开关：页面带 ?source=mirror|cdn|github 时，把对应的源排到最前。
 * 页面写 CacheStorage、Service Worker 读同一份配置——SW 看不到页面 URL，
 * 而 CacheStorage 在同一 origin 两侧都可用，也能跨 SW 重启保留。
 * ------------------------------------------------------------------------- */

/** 可强制的资产源；与 assetSources 的选项一一对应。 */
export const isSourceMode = (value) => value === 'mirror' || value === 'cdn' || value === 'github';

export const SOURCE_PREFERENCE_CACHE = 'lean-source';

export const SOURCE_PREFERENCE_KEY = '/__lean/source-preference';

/**
 * 结合强制源开关与客户端时区，决定本次下载使用的源顺序档位。
 * 语言参数仅为兼容既有调用签名保留，不参与判断。
 * 抽成纯函数便于单测，避免把分支留给被覆盖率排除的 sw.ts。
 */
export const resolveSourceGroup = (mode, _acceptLanguage, timeZone) => {
  if (mode === 'mirror') return 'domestic';
  if (mode === 'cdn') return 'overseas';
  if (mode === 'github') return 'github';
  return prefersDomesticMirror(timeZone) ? 'domestic' : 'overseas';
};
