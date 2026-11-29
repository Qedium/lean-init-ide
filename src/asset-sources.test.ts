import { describe, expect, it } from 'vitest';
import manifestJson from '../config/lean4-runtime.json';
import {
  assetSources,
  isSourceMode,
  pickClientLanguages,
  prefersDomesticMirror,
  rangedAssets,
  resolveSourceGroup,
  withCacheKey,
} from './asset-sources.mjs';
import type { RuntimeManifest } from './asset-sources.mjs';

const manifest = manifestJson as unknown as RuntimeManifest;
const assetByName = (name: string) => {
  const asset = manifest.assets.find((item) => item.name === name);
  if (!asset) throw new Error(`missing manifest asset ${name}`);
  return asset;
};

describe('withCacheKey', () => {
  it('appends the revision as a cache key', () => {
    expect(withCacheKey('https://example.com/a.gz', 'abc1234')).toBe(
      'https://example.com/a.gz?r=abc1234',
    );
  });

  it('overwrites an existing r but keeps other query parameters', () => {
    expect(withCacheKey('https://example.com/a.gz?x=1&r=old', 'new')).toBe(
      'https://example.com/a.gz?x=1&r=new',
    );
  });

  it('leaves the URL untouched when there is no cache key', () => {
    expect(withCacheKey('https://example.com/a.gz?x=1', '')).toBe('https://example.com/a.gz?x=1');
  });

  it('works on a same-origin relative path', () => {
    expect(withCacheKey('/cdn/lean.wasm.gz', 'abc1234')).toBe('/cdn/lean.wasm.gz?r=abc1234');
    expect(withCacheKey('/cdn/lean.wasm.gz?x=1', 'abc1234')).toBe(
      '/cdn/lean.wasm.gz?x=1&r=abc1234',
    );
  });
});

describe('assetSources', () => {
  it('puts the same-origin R2 gateway first and the fallback second', () => {
    const asset = assetByName('lean.mjs');
    const sources = assetSources(manifest, asset);
    expect(sources).toHaveLength(2);
    expect(sources[0]?.label).toBe('Pages Functions (R2)');
    expect(sources[0]?.url).toBe(`/cdn/${asset.key}?r=${manifest.cacheKey}`);
    expect(sources[1]?.label).toBe(manifest.fallback.label);
    const fallbackUrl = new URL(asset.source ?? '', manifest.fallback.baseUrl).href;
    expect(sources[1]?.url).toBe(withCacheKey(fallbackUrl, manifest.cacheKey));
  });

  it('zstd 资产不回退到上游 gzip', () => {
    const asset = assetByName('lean.wasm.gz.bin');
    expect(asset.encoding).toBe('zstd');
    const sources = assetSources(manifest, asset);
    expect(sources.map((source) => source.label)).toEqual(['Pages Functions (R2)']);
    expect(sources[0]?.url).toBe(`/cdn/${asset.key}?r=${manifest.cacheKey}`);
  });

  it('resolves the relative primary to an absolute URL for Node builds', () => {
    const origin = 'https://criticalthinking.de5.net';
    const absolute = new URL(manifest.primary.baseUrl, origin).href;
    const asset = assetByName('lean.mjs');
    const sources = assetSources(manifest, asset, absolute);
    expect(sources[0]?.url).toBe(
      `https://criticalthinking.de5.net/cdn/${asset.key}?r=${manifest.cacheKey}`,
    );
  });

  it('normalizes an override base URL that lacks a trailing slash', () => {
    const asset = assetByName('lean.mjs');
    const sources = assetSources(manifest, asset, 'https://staging.example.com/assets');
    expect(sources[0]?.url).toBe(
      `https://staging.example.com/assets/${asset.key}?r=${manifest.cacheKey}`,
    );
  });

  it('deduplicates sources that resolve to the same URL', () => {
    const flatAsset = { ...assetByName('lean.mjs'), key: 'lean.mjs' };
    const flatManifest = { ...manifest, assets: [flatAsset] };
    const sources = assetSources(flatManifest, flatAsset, manifest.fallback.baseUrl);
    expect(sources).toHaveLength(1);
  });

  it('does not invent a fallback for a local-only asset', () => {
    const localOnly = { ...assetByName('lean.mjs'), source: undefined };
    const sources = assetSources(manifest, localOnly);
    expect(sources).toHaveLength(1);
    expect(sources[0]?.url).toBe(`/cdn/${localOnly.key}?r=${manifest.cacheKey}`);
  });

  describe('魔搭镜像', () => {
    const mirrored = {
      ...manifest,
      mirror: {
        label: 'ModelScope (CN)',
        baseUrl: 'https://modelscope.cn/datasets/example/lean4-assets/resolve/master/',
      },
    } as RuntimeManifest;

    it('mirrorFirst 时排在最前，按 cacheKey 目录取文件且不带 ?r=', () => {
      const sources = assetSources(mirrored, assetByName('lean.mjs'), undefined, {
        mirrorFirst: true,
      });
      expect(sources.map((source) => source.label)).toEqual([
        'ModelScope (CN)',
        'Pages Functions (R2)',
        manifest.fallback.label,
      ]);
      expect(sources[0]?.url).toBe(
        `https://modelscope.cn/datasets/example/lean4-assets/resolve/master/${manifest.cacheKey}/lean.mjs`,
      );
    });

    it('zstd 资产只保留镜像与同源网关', () => {
      const sources = assetSources(mirrored, assetByName('lean.wasm.gz.bin'), undefined, {
        mirrorFirst: true,
      });
      expect(sources.map((source) => source.label)).toEqual([
        'ModelScope (CN)',
        'Pages Functions (R2)',
      ]);
    });

    it('配置 prefix 时镜像目录固定，不再拼 cacheKey', () => {
      const prefixed = {
        ...manifest,
        mirror: {
          label: 'ModelScope (CN)',
          baseUrl: 'https://modelscope.cn/datasets/example/lean4-assets/resolve/master/',
          prefix: 'wasm-lean4',
        },
      } as RuntimeManifest;
      const sources = assetSources(prefixed, assetByName('lean.mjs'), undefined, {
        mirrorFirst: true,
      });
      expect(sources[0]?.url).toBe(
        'https://modelscope.cn/datasets/example/lean4-assets/resolve/master/wasm-lean4/lean.mjs',
      );
    });

    it('includeMirror 时插在 primary 之后', () => {
      const sources = assetSources(mirrored, assetByName('lean.mjs'), undefined, {
        includeMirror: true,
      });
      expect(sources.map((source) => source.label)).toEqual([
        'Pages Functions (R2)',
        'ModelScope (CN)',
        manifest.fallback.label,
      ]);
    });

    it('默认不启用镜像，Node 构建行为不变', () => {
      const sources = assetSources(mirrored, assetByName('lean.mjs'));
      expect(sources.map((source) => source.label)).toEqual([
        'Pages Functions (R2)',
        manifest.fallback.label,
      ]);
    });
  });

  describe('诊断用的强制源', () => {
    it('githubFirst 把 fallback 排到最前，其余源保留做回退', () => {
      const asset = assetByName('lean.mjs');
      const sources = assetSources(manifest, asset, undefined, { githubFirst: true });
      expect(sources.map((source) => source.label)).toEqual([
        manifest.fallback.label,
        'Pages Functions (R2)',
      ]);
      const fallbackUrl = new URL(asset.source ?? '', manifest.fallback.baseUrl).href;
      expect(sources[0]?.url).toBe(withCacheKey(fallbackUrl, manifest.cacheKey));
    });

    it('没有 fallback 的资产不会凭空造源', () => {
      const localOnly = { ...assetByName('lean.mjs'), source: undefined };
      const sources = assetSources(manifest, localOnly, undefined, { githubFirst: true });
      expect(sources.map((source) => source.label)).toEqual(['Pages Functions (R2)']);
    });

    it('只认 mirror / cdn / github 三个值', () => {
      expect(isSourceMode('mirror')).toBe(true);
      expect(isSourceMode('cdn')).toBe(true);
      expect(isSourceMode('github')).toBe(true);
      expect(isSourceMode('')).toBe(false);
      expect(isSourceMode(null)).toBe(false);
      expect(isSourceMode('MIRROR')).toBe(false);
    });

    it('resolveSourceGroup 在强制源、语言与时区间正确路由', () => {
      expect(resolveSourceGroup('mirror', 'en-US', 'UTC')).toBe('domestic');
      expect(resolveSourceGroup('cdn', 'zh-CN', 'Asia/Shanghai')).toBe('overseas');
      expect(resolveSourceGroup('github', 'zh-CN', 'Asia/Shanghai')).toBe('github');
      expect(resolveSourceGroup(null, 'zh-CN')).toBe('domestic');
      expect(resolveSourceGroup(null, 'en-US', 'UTC')).toBe('overseas');
      expect(resolveSourceGroup(null, null, 'Asia/Shanghai')).toBe('domestic');
    });
  });
});

describe('pickClientLanguages', () => {
  it('请求头缺失 Accept-Language 时回退到 Service Worker 的 navigator.languages', () => {
    expect(pickClientLanguages(null, ['zh-CN', 'zh', 'en'], 'en-US')).toBe('zh-CN,zh,en');
    expect(pickClientLanguages('', [], 'zh-CN')).toBe('zh-CN');
    expect(pickClientLanguages('en-US,en', ['zh-CN'], 'zh-CN')).toBe('en-US,en');
    expect(pickClientLanguages(null, undefined, undefined)).toBeNull();
  });
});

describe('prefersDomesticMirror', () => {
  it('treats a Chinese top language or Mainland China timezone as domestic', () => {
    expect(prefersDomesticMirror('zh-CN,zh;q=0.9,en;q=0.8')).toBe(true);
    expect(prefersDomesticMirror('zh-Hant-TW,zh;q=0.9')).toBe(true);
    expect(prefersDomesticMirror('zh-CN;q=0.9,en-US;q=0.8,en;q=0.8')).toBe(true);
    expect(prefersDomesticMirror('zh')).toBe(true);
    expect(prefersDomesticMirror('en-US', 'Asia/Shanghai')).toBe(true);
    expect(prefersDomesticMirror(null, 'Asia/Urumqi')).toBe(true);
  });

  it('keeps English-first bilingual users, other languages and non-mainland timezones on the overseas order', () => {
    expect(prefersDomesticMirror('en-US,en;q=0.9')).toBe(false);
    // 英文优先、中文仅作备选的海外用户：默认 R2 优先，避免先撞国内镜像。
    expect(prefersDomesticMirror('en-US,en;q=0.9,zh-CN;q=0.8')).toBe(false);
    expect(prefersDomesticMirror('en-US,en;q=0.9,zh-CN;q=0')).toBe(false);
    expect(prefersDomesticMirror('en-US', 'America/New_York')).toBe(false);
    expect(prefersDomesticMirror('ja-JP,ja;q=0.9,en;q=0.5')).toBe(false);
    expect(prefersDomesticMirror('*')).toBe(false);
    expect(prefersDomesticMirror('')).toBe(false);
    expect(prefersDomesticMirror(null)).toBe(false);
  });
});

describe('runtime manifest', () => {
  it('ships seven ranged assets with pinned sizes and hashes', () => {
    const ranged = rangedAssets(manifest);
    expect(ranged).toHaveLength(7);
    for (const asset of ranged) {
      expect(asset.bytes).toBeGreaterThan(0);
      expect(asset.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(asset.key).toBeTruthy();
    }
    const total = ranged.reduce((sum, asset) => sum + asset.bytes, 0);
    expect(total).toBeGreaterThan(95_000_000);
    expect(total).toBeLessThan(115_000_000);
    for (const asset of ranged) {
      if (asset.encoding !== 'zstd') continue;
      const upstreamBytes = asset.upstreamBytes ?? 0;
      const uncompressedBytes = asset.uncompressedBytes ?? 0;
      expect(asset.upstream).toMatch(/\.gz$/);
      expect(upstreamBytes).toBeGreaterThan(asset.bytes);
      expect(uncompressedBytes).toBeGreaterThan(upstreamBytes);
      expect(asset.uncompressedSha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('has unique names and keys, with relative primary and HTTPS fallback', () => {
    expect(new Set(manifest.assets.map((asset) => asset.name)).size).toBe(manifest.assets.length);
    expect(new Set(manifest.assets.map((asset) => asset.key)).size).toBe(manifest.assets.length);
    expect(manifest.primary.baseUrl.startsWith('/')).toBe(true);
    expect(manifest.primary.baseUrl.endsWith('/')).toBe(true);
    expect(manifest.fallback.baseUrl.startsWith('https://')).toBe(true);
    expect(manifest.mirror?.baseUrl.startsWith('https://')).toBe(true);

    for (const asset of manifest.assets) {
      expect(asset.sha256).toMatch(/^[0-9a-f]{64}$/);
      const urls = assetSources(manifest, asset).map((source) => source.url);
      expect(urls.length).toBeGreaterThan(0);
      for (const url of urls) {
        expect(url.startsWith('/') || url.startsWith('https://')).toBe(true);
      }
    }
  });
});
