// @vitest-environment node
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildIndexNowPayload,
  DEFAULT_ORIGIN,
  diffSitemapUrls,
  isNewerLastmod,
  parseArgs,
  parseSitemapUrls,
  readPreviousSitemapFile,
  shouldBlockMassDiff,
} from './submit-indexnow.ts';

const SAMPLE_OLD = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://criticalthinking.de5.net/</loc><lastmod>2026-12-01</lastmod></url>
  <url><loc>https://criticalthinking.de5.net/zh/</loc><lastmod>2026-12-01</lastmod></url>
  <url><loc>https://criticalthinking.de5.net/en/playground</loc><lastmod>2026-12-01</lastmod></url>
</urlset>`;

const SAMPLE_NEW = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://criticalthinking.de5.net/</loc><lastmod>2026-12-01</lastmod></url>
  <url><loc>https://criticalthinking.de5.net/zh/</loc><lastmod>2026-12-28</lastmod></url>
  <url><loc>https://criticalthinking.de5.net/en/playground</loc><lastmod>2026-12-01</lastmod></url>
  <url><loc>https://criticalthinking.de5.net/en/learn/new-lesson?a=1&amp;b=2</loc><lastmod>2026-12-28</lastmod></url>
  <url><loc>https://evil.example.com/spoof</loc><lastmod>2026-12-28</lastmod></url>
</urlset>`;

describe('submit-indexnow 纯逻辑与仓库契约', () => {
  it('parseSitemapUrls 正确提取 loc/lastmod 并解码 &amp;', () => {
    const map = parseSitemapUrls(SAMPLE_NEW);
    expect(map.size).toBe(5);
    expect(map.get('https://criticalthinking.de5.net/zh/')).toBe('2026-12-28');
    expect(map.get('https://criticalthinking.de5.net/en/learn/new-lesson?a=1&b=2')).toBe(
      '2026-12-28',
    );
  });

  it('diffSitemapUrls 增量模式仅返回新增或 lastmod 变更且同源的 URL', () => {
    const prev = parseSitemapUrls(SAMPLE_OLD);
    const next = parseSitemapUrls(SAMPLE_NEW);
    expect(diffSitemapUrls(prev, next, DEFAULT_ORIGIN, false)).toEqual([
      'https://criticalthinking.de5.net/zh/',
      'https://criticalthinking.de5.net/en/learn/new-lesson?a=1&b=2',
    ]);
  });

  it('diffSitemapUrls 全量模式返回所有同源 URL 并排除跨站项', () => {
    const prev = parseSitemapUrls(SAMPLE_OLD);
    const next = parseSitemapUrls(SAMPLE_NEW);
    expect(diffSitemapUrls(prev, next, DEFAULT_ORIGIN, true)).toEqual([
      'https://criticalthinking.de5.net/',
      'https://criticalthinking.de5.net/zh/',
      'https://criticalthinking.de5.net/en/playground',
      'https://criticalthinking.de5.net/en/learn/new-lesson?a=1&b=2',
    ]);
  });

  it('diffSitemapUrls 忽略 lastmod 倒退、缺失或非法日期，防止浅克隆切换误推旧页', () => {
    const prev = new Map<string, string>([
      ['https://criticalthinking.de5.net/', '2027-01-01'],
      ['https://criticalthinking.de5.net/zh/', '2027-01-01'],
      ['https://criticalthinking.de5.net/en/playground', '2027-01-01'],
      ['https://criticalthinking.de5.net/zh/playground', '2026-12-29'],
    ]);
    const next = new Map<string, string>([
      ['https://criticalthinking.de5.net/', '2026-12-29'], // 日期倒退
      ['https://criticalthinking.de5.net/zh/', ''], // 浅克隆省略 lastmod
      ['https://criticalthinking.de5.net/en/playground', 'not-a-date'], // 非法格式
      ['https://criticalthinking.de5.net/zh/playground', '2027-01-02'], // 严格变新
    ]);
    expect(isNewerLastmod('2027-01-01', '2026-12-29')).toBe(false);
    expect(isNewerLastmod('2027-01-01', '')).toBe(false);
    expect(isNewerLastmod('2026-12-29', '2026-12-29')).toBe(false);
    expect(isNewerLastmod('2026-12-29', '2027-01-02')).toBe(true);
    expect(diffSitemapUrls(prev, next, DEFAULT_ORIGIN, false)).toEqual([
      'https://criticalthinking.de5.net/zh/playground',
    ]);
  });

  it('shouldBlockMassDiff 在增量模式拦截超过半数且 >=20 条的异常推送风暴', () => {
    expect(shouldBlockMassDiff(5, 88, false)).toBe(false);
    expect(shouldBlockMassDiff(19, 20, false)).toBe(false);
    expect(shouldBlockMassDiff(44, 88, false)).toBe(true);
    expect(shouldBlockMassDiff(86, 88, false)).toBe(true);
    expect(shouldBlockMassDiff(86, 88, true)).toBe(false);
  });

  it('buildIndexNowPayload 生成符合规范的请求体', () => {
    const key = '0123456789abcdef0123456789abcdef';
    const payload = buildIndexNowPayload({
      origin: `${DEFAULT_ORIGIN}/`,
      key,
      urlList: [`${DEFAULT_ORIGIN}/`],
    });
    expect(payload).toEqual({
      host: 'criticalthinking.de5.net',
      key,
      keyLocation: `${DEFAULT_ORIGIN}/${key}.txt`,
      urlList: [`${DEFAULT_ORIGIN}/`],
    });
  });

  it('public/ 下存在唯一的 32 位十六进制 IndexNow key 文件且 _redirects 已配置 200 直出', () => {
    const publicDir = resolve(process.cwd(), 'public');
    const keys = readdirSync(publicDir).filter((name) => /^[0-9a-f]{32}\.txt$/.test(name));
    expect(keys).toHaveLength(1);
    const keyFile = keys[0]!;
    const key = keyFile.slice(0, -4);
    expect(readFileSync(resolve(publicDir, keyFile), 'utf8').trim()).toBe(key);

    const redirectsPath = resolve(publicDir, '_redirects');
    expect(existsSync(redirectsPath)).toBe(true);
    const redirects = readFileSync(redirectsPath, 'utf8');
    expect(redirects).toMatch(new RegExp(`^/${key}\\.txt\\s+/${key}\\.txt\\s+200$`, 'm'));
  });

  it('parseArgs 支持 --previous-sitemap 参数与 INDEXNOW_PREVIOUS_SITEMAP 环境变量', () => {
    expect(parseArgs(['--previous-sitemap', '.cache/prev.xml'], {}).previousSitemapPath).toBe(
      '.cache/prev.xml',
    );
    expect(
      parseArgs([], { INDEXNOW_PREVIOUS_SITEMAP: ' .indexnow-cache/previous-sitemap.xml ' })
        .previousSitemapPath,
    ).toBe('.indexnow-cache/previous-sitemap.xml');
    expect(parseArgs([], {}).previousSitemapPath).toBeUndefined();
  });

  it('readPreviousSitemapFile 在本地基线存在时解析映射，缺失时返回 null', () => {
    const dir = mkdtempSync(resolve(tmpdir(), 'indexnow-prev-'));
    try {
      const missing = resolve(dir, 'missing.xml');
      expect(readPreviousSitemapFile(missing)).toBeNull();
      const existing = resolve(dir, 'previous-sitemap.xml');
      writeFileSync(existing, SAMPLE_OLD, 'utf8');
      const map = readPreviousSitemapFile(existing);
      expect(map?.size).toBe(3);
      expect(map?.get('https://criticalthinking.de5.net/zh/')).toBe('2026-12-01');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
