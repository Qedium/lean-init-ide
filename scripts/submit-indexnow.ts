#!/usr/bin/env node
/**
 * 零依赖 IndexNow 提交通道（替代已关闭的 Cloudflare Crawler Hints）。
 *
 * 默认对比线上 sitemap.xml 与本次构建产物 dist/sitemap.xml，仅推送新增或 <lastmod> 变化的 URL；
 * 传入 `--all`（或 INDEXNOW_FULL=1）时全量推送 sitemap 中的全部站点 URL。
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_ORIGIN = 'https://criticalthinking.de5.net';
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
export const MAX_URLS_PER_BATCH = 10_000;

export interface IndexNowPayload {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

export interface IndexNowPayloadInput {
  origin?: string;
  key: string;
  urlList: string[];
}

/** 从 sitemap.xml 文本解析 URL -> lastmod 映射。 */
export const parseSitemapUrls = (xml: string): Map<string, string> => {
  const entries = new Map<string, string>();
  const urlRe = /<url\b[^>]*>([\s\S]*?)<\/url>/gi;
  let match: RegExpExecArray | null;
  while ((match = urlRe.exec(xml)) !== null) {
    const block = match[1] ?? '';
    const locMatch = /<loc>\s*([^<\s]+)\s*<\/loc>/i.exec(block);
    if (!locMatch?.[1]) continue;
    const loc = locMatch[1].trim().replace(/&amp;/g, '&');
    const lastmodMatch = /<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i.exec(block);
    const lastmod = lastmodMatch?.[1] ? lastmodMatch[1].trim() : '';
    entries.set(loc, lastmod);
  }
  return entries;
};

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const MASS_DIFF_MIN_URLS = 20;
export const MASS_DIFF_RATIO = 0.5;

/** 判断单条已有 URL 的 lastmod 是否严格向新日期推进，避免日期倒退或缺失触发误推。 */
export const isNewerLastmod = (previous: string | undefined, next: string): boolean => {
  if (!ISO_DATE_PATTERN.test(next)) return false;
  if (!previous || !ISO_DATE_PATTERN.test(previous)) return true;
  return next > previous;
};

/** 增量模式下拦截异常大规模变更（例如浅克隆切换导致整站刷日期），防止误炸 IndexNow 配额。 */
export const shouldBlockMassDiff = (
  changedCount: number,
  totalCount: number,
  allowMassDiff: boolean = false,
): boolean =>
  !allowMassDiff &&
  changedCount >= MASS_DIFF_MIN_URLS &&
  totalCount > 0 &&
  changedCount >= Math.ceil(totalCount * MASS_DIFF_RATIO);

/** 对比旧线上 sitemap 与新构建 sitemap，返回新增或 lastmod 严格变新且同源的 URL 列表。 */
export const diffSitemapUrls = (
  previousMap: Map<string, string>,
  nextMap: Map<string, string>,
  origin: string = DEFAULT_ORIGIN,
  full: boolean = false,
): string[] => {
  const host = new URL(origin).host;
  const result: string[] = [];
  for (const [loc, lastmod] of nextMap.entries()) {
    let url: URL;
    try {
      url = new URL(loc);
    } catch {
      continue;
    }
    if (url.host !== host) continue;
    if (full) {
      result.push(loc);
      continue;
    }
    if (!previousMap.has(loc) || isNewerLastmod(previousMap.get(loc), lastmod)) {
      result.push(loc);
    }
  }
  return result;
};

/** 构造符合 IndexNow 规范的提交请求体。 */
export const buildIndexNowPayload = ({
  origin = DEFAULT_ORIGIN,
  key,
  urlList,
}: IndexNowPayloadInput): IndexNowPayload => {
  const host = new URL(origin).host;
  return {
    host,
    key,
    keyLocation: `${origin.replace(/\/$/, '')}/${key}.txt`,
    urlList,
  };
};

const readKeyFromPublic = async (publicDir: string): Promise<string> => {
  const envKey = (process.env.INDEXNOW_KEY ?? '').trim();
  if (/^[0-9a-f]{32}$/.test(envKey)) return envKey;
  const { readdirSync } = await import('node:fs');
  const matches = readdirSync(publicDir).filter((name) => /^[0-9a-f]{32}\.txt$/.test(name));
  if (matches.length !== 1) {
    throw new Error(
      `期望 public/ 下存在唯一 32 位十六进制 IndexNow key 文件，实际找到 ${matches.length} 个`,
    );
  }
  const keyFile = matches[0]!;
  const expectedKey = keyFile.slice(0, -4);
  const content = readFileSync(resolve(publicDir, keyFile), 'utf8').trim();
  if (content !== expectedKey) {
    throw new Error(`IndexNow key 文件内容与文件名不一致：${keyFile}`);
  }
  return expectedKey;
};

export interface SubmitIndexNowArgs {
  full: boolean;
  dryRun: boolean;
  origin: string;
  previousSitemapPath: string | undefined;
}

export const parseArgs = (
  argv: string[],
  env: NodeJS.ProcessEnv = process.env,
): SubmitIndexNowArgs => {
  const full = argv.includes('--all') || env.INDEXNOW_FULL === '1';
  const dryRun = argv.includes('--dry-run');
  const originIdx = argv.indexOf('--origin');
  const nextArg = originIdx >= 0 ? argv[originIdx + 1] : undefined;
  const origin = nextArg ? nextArg : env.LEAN_SITE_ORIGIN || DEFAULT_ORIGIN;
  const prevIdx = argv.indexOf('--previous-sitemap');
  const prevArg = prevIdx >= 0 ? argv[prevIdx + 1] : undefined;
  const rawPrev = (prevArg ?? env.INDEXNOW_PREVIOUS_SITEMAP ?? '').trim();
  return {
    full,
    dryRun,
    origin: origin.replace(/\/$/, ''),
    previousSitemapPath: rawPrev ? rawPrev : undefined,
  };
};

/** 读取本地缓存的上一次部署 sitemap.xml；文件不存在时返回 null（冷缓存）。 */
export const readPreviousSitemapFile = (filePath: string): Map<string, string> | null => {
  if (!existsSync(filePath)) return null;
  return parseSitemapUrls(readFileSync(filePath, 'utf8'));
};

const fetchLiveSitemap = async (origin: string): Promise<string> => {
  const sitemapUrl = `${origin}/sitemap.xml`;
  const res = await fetch(sitemapUrl, {
    headers: { 'user-agent': 'lean-init-ide-indexnow/1.0' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`拉取线上 sitemap 失败：HTTP ${res.status} (${sitemapUrl})`);
  }
  return res.text();
};

const main = async (): Promise<void> => {
  const { full, dryRun, origin, previousSitemapPath } = parseArgs(process.argv.slice(2));
  const root = process.cwd();
  const distSitemapPath = resolve(root, 'dist', 'sitemap.xml');
  if (!existsSync(distSitemapPath)) {
    throw new Error(`未找到构建产物 ${distSitemapPath}，请先执行构建`);
  }

  const key = await readKeyFromPublic(resolve(root, 'public'));
  const nextMap = parseSitemapUrls(readFileSync(distSitemapPath, 'utf8'));

  let previousMap = new Map<string, string>();
  if (!full) {
    if (previousSitemapPath) {
      const resolvedPrev = resolve(root, previousSitemapPath);
      const cached = readPreviousSitemapFile(resolvedPrev);
      if (!cached) {
        console.log(
          `[IndexNow] 未找到本地基线 sitemap（${previousSitemapPath}）；冷缓存首次部署跳过增量推送，等待本次构建产物写入基线。`,
        );
        return;
      }
      previousMap = cached;
      console.log(
        `已读取本地基线 sitemap（${previousMap.size} 条，${previousSitemapPath}），本次 dist 共 ${nextMap.size} 条`,
      );
    } else {
      try {
        previousMap = parseSitemapUrls(await fetchLiveSitemap(origin));
        console.log(
          `已读取线上 sitemap（${previousMap.size} 条），本次 dist 共 ${nextMap.size} 条`,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn(`[IndexNow] ${message}；非全量模式下跳过本次提交以避免误推全量。`);
        return;
      }
    }
  } else {
    console.log(`全量模式：准备推送 dist/sitemap.xml 全部 ${nextMap.size} 条 URL`);
  }

  const changedUrls = diffSitemapUrls(previousMap, nextMap, origin, full);
  if (changedUrls.length === 0) {
    console.log('[IndexNow] 无新增或 lastmod 变新的 URL，跳过推送。');
    return;
  }
  const allowMassDiff = process.env.INDEXNOW_ALLOW_MASS_DIFF === '1';
  if (!full && shouldBlockMassDiff(changedUrls.length, nextMap.size, allowMassDiff)) {
    console.warn(
      `[IndexNow] 增量模式检测到异常大规模变更（${changedUrls.length}/${nextMap.size} 条），已触发熔断并跳过推送；如确认需要全量提交请使用 --all 或设置 INDEXNOW_ALLOW_MASS_DIFF=1。`,
    );
    return;
  }

  console.log(`[IndexNow] 待推送 ${changedUrls.length} 条 URL（前 5 条示例）：`);
  for (const u of changedUrls.slice(0, 5)) console.log(`  - ${u}`);

  if (dryRun) {
    console.log('[IndexNow] dry-run 模式，未实际发送 HTTP 请求。');
    return;
  }

  for (let i = 0; i < changedUrls.length; i += MAX_URLS_PER_BATCH) {
    const batch = changedUrls.slice(i, i + MAX_URLS_PER_BATCH);
    const payload = buildIndexNowPayload({ origin, key, urlList: batch });
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status !== 200 && res.status !== 202) {
      const text = await res.text().catch(() => '');
      throw new Error(`IndexNow API 返回异常状态 HTTP ${res.status}: ${text.slice(0, 300)}`);
    }
    console.log(
      `[IndexNow] 批次 ${Math.floor(i / MAX_URLS_PER_BATCH) + 1} 推送成功：HTTP ${res.status}（${batch.length} 条）`,
    );
  }
};

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((err: unknown) => {
    console.error('[IndexNow] 提交失败：', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
