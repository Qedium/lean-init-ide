#!/usr/bin/env node
/**
 * 资产源探活：对魔搭镜像 / 同源 /cdn 网关各取 64KiB，
 * 报告状态码、首字节时间与估算速率。
 *
 * 国内访问问题的根因是部分 Anycast IPv4 被 TLS reset（不是 DNS 解析错误），
 * 所以在「打不开」的那条线路上跑这个脚本，就能区分是某个源不可达还是整站都不通。
 *
 * 用法：
 *   pnpm run probe:sources
 *   LEAN_ASSET_ORIGIN=https://lean-init-ide.pages.dev pnpm run probe:sources
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assetSources,
  rangedAssets,
  type AssetSource,
  type RuntimeManifest,
} from '../src/runtime/asset-sources.ts';

interface PreflightResult {
  ok: boolean;
  detail: string;
}

interface ProbeResult {
  ok: boolean;
  ranged: boolean;
  crossOriginRanged: boolean;
  detail: string;
}

interface NamedProbeResult extends ProbeResult {
  label: string;
}

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(
  readFileSync(resolve(root, 'config/lean4-runtime.json'), 'utf8'),
) as RuntimeManifest;

const origin = process.env.LEAN_ASSET_ORIGIN?.trim() || 'https://criticalthinking.de5.net';
const primaryBaseUrl =
  process.env.LEAN_ASSET_BASE_URL?.trim() || new URL(manifest.primary.baseUrl, origin).href;

const asset = rangedAssets(manifest)[0];
if (!asset) {
  console.error('清单里没有 ranged 资产，无法探活');
  process.exit(1);
}

const SAMPLE_BYTES = 64 * 1024;
const TIMEOUT_MS = 20_000;
const PROBE_ORIGIN = 'https://lean-init-ide.pages.dev';

/** 模拟浏览器对 `Range` 的 CORS 预检，确认跨源并发分片是否可用。 */
const probeCorsPreflight = async (source: AssetSource): Promise<PreflightResult> => {
  try {
    const response = await fetch(source.url, {
      method: 'OPTIONS',
      headers: {
        Origin: PROBE_ORIGIN,
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'range',
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.body?.cancel();
    const allowOrigin = response.headers.get('access-control-allow-origin') ?? '';
    const allowHeaders = response.headers.get('access-control-allow-headers') ?? '';
    const requestOrigin = new URL(PROBE_ORIGIN).origin;
    let allowOriginMatches = allowOrigin.trim() === '*';
    if (!allowOriginMatches && allowOrigin.trim()) {
      try {
        allowOriginMatches = new URL(allowOrigin.trim()).origin === requestOrigin;
      } catch {
        allowOriginMatches = false;
      }
    }
    const rangeAllowed =
      response.ok && allowOriginMatches && allowHeaders.toLowerCase().includes('range');
    return {
      ok: rangeAllowed,
      detail: `${response.status} · ACAO=${allowOrigin || '-'} · Allow-Headers=${allowHeaders || '-'}`,
    };
  } catch (error) {
    return { ok: false, detail: errorMessage(error) };
  }
};

const probe = async (source: AssetSource): Promise<ProbeResult> => {
  const started = Date.now();
  try {
    const response = await fetch(source.url, {
      // Range 同时验证两件事：网关支持分片、镜像按块缓存。
      headers: {
        Range: `bytes=0-${SAMPLE_BYTES - 1}`,
        Origin: PROBE_ORIGIN,
        'Accept-Encoding': 'identity',
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const ttfb = Date.now() - started;
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`HTTP ${response.status}`);
    }
    const acceptRanges = response.headers.get('accept-ranges') ?? '';
    const allowOrigin = response.headers.get('access-control-allow-origin') ?? '';
    const data = await response.arrayBuffer();
    const elapsed = Math.max(1, Date.now() - started);
    const mib = data.byteLength / 1024 / 1024;
    const rate = (mib / (elapsed / 1000)).toFixed(2);
    const preflight = await probeCorsPreflight(source);
    return {
      ok: true,
      ranged: response.status === 206,
      crossOriginRanged: response.status === 206 && acceptRanges.includes('bytes') && preflight.ok,
      detail:
        `${response.status} · ${(data.byteLength / 1024).toFixed(0)} KiB · TTFB ${ttfb}ms · ≈${rate} MiB/s` +
        ` · Accept-Ranges=${acceptRanges || '-'} · ACAO=${allowOrigin || '-'}` +
        ` · 预检=${preflight.ok ? 'PASS' : 'FAIL'}（${preflight.detail}）`,
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    const reason = name === 'TimeoutError' ? `超时（${TIMEOUT_MS / 1000}s）` : errorMessage(error);
    return { ok: false, ranged: false, crossOriginRanged: false, detail: reason };
  }
};

const sources = assetSources(manifest, asset, primaryBaseUrl, { mirrorFirst: true });
console.log(`探活资产：${asset.name}（${(asset.bytes / 1024 / 1024).toFixed(1)} MiB）`);
console.log(`主源域名：${origin}`);
console.log(`样本大小：${SAMPLE_BYTES / 1024} KiB\n`);

const results: NamedProbeResult[] = [];
for (const source of sources) {
  const result = await probe(source);
  results.push({ label: source.label, ...result });
  console.log(`  [${result.ok ? 'PASS' : 'FAIL'}] ${source.label} — ${result.detail}`);
}

if (results.every((result) => !result.ok)) {
  console.error('\n所有资产源都不可达：先确认本机网络，再检查站点是否在线');
  process.exit(1);
}

console.log(`\n可用源：${results.filter((result) => result.ok).length}/${results.length}`);
const ranged = results.filter((result) => result.crossOriginRanged);
console.log(
  `支持跨源并发分片（206 + Accept-Ranges + Range 预检）：${ranged.length}/${results.length}` +
    (ranged.length > 0 ? ` → ${ranged.map((result) => result.label).join(' / ')}` : ''),
);
