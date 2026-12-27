**Read this when**: you want to understand the decoupled application / language / asset layers, the Service Worker and R2 gateway flow, or where CacheStorage ownership lives.
**Single source of truth**: asset sources and manifests are defined in [asset-sources.mjs](../src/runtime/asset-sources.mjs) and [lean4-runtime.json](../config/lean4-runtime.json).
**Maintenance boundary**: this document does not list local commands (see [DEVELOPMENT](DEVELOPMENT.en.md)) or CI workflows (see [CI](CI.en.md)); design trade-offs and forbidden alternatives live in [DECISIONS](DECISIONS.en.md).

[简体中文](ARCHITECTURE.md) | English

# Architecture and runtime distribution

This document explains how the app runs: the three-layer boundary, the main data flows, and how an
approximately 102 MiB runtime reaches the browser.

For the project positioning and usage, see the [README](../README.md); for local development and gates,
see [DEVELOPMENT](DEVELOPMENT.en.md); for deployment, telemetry and troubleshooting, see
[OPERATIONS](OPERATIONS.en.md); for the CI workflow map, see [CI](CI.en.md).

## Three-layer architecture

Each layer talks to the others only through a narrow interface:

```
Application layer   src/main.ts → views/ → components/lean-panel.ts
                    Routing, i18n, theming; render functions return strings, bind* attaches events
                    ↓
Language layer      Monaco editor + self-built Lean Wasm runtime (Lean 4.36.0 inside Web Workers)
                    LSP over postMessage: diagnostics, hover, completion, go-to-definition, $/lean/plainGoal
                    ↓
Asset layer         Service Worker → R2 custom domain (assets.criticalthinking.de5.net) [fallback: /cdn/<key> → Pages Functions → R2]
                    4 MiB range downloads in parallel → SHA-256 verification → zstd decode → on-demand CN mirror / backoff retry / static fallback
```

Three main data flows:

1. **Editing**: user input → Monaco model → `didChange` (350 ms debounce) → LSP → `publishDiagnostics` → editor markers and panel
2. **Cursor**: `onDidChangeCursorPosition` → `$/lean/plainGoal` (250 ms debounce) → goal panel
3. **Startup**: register the Service Worker → download 10 assets in ranges → verify each one → zstd decode → initialize LSP → `didOpen`

## Runtime distribution (R2 custom domain + same-origin fallback)

The roughly 102 MiB Lean 4.36.0 Init assets live in the R2 bucket `lean4-ide-releases`.
On the production origin (`https://criticalthinking.de5.net`), the browser preferentially fetches
immutable objects directly from the R2 custom domain `https://assets.criticalthinking.de5.net/<key>`
using anonymous CORS (configured with main-site CORS and `Range` preflight, a Transform Rule adding
`Cross-Origin-Resource-Policy: cross-origin` and immutable `Cache-Control`, and a Cache Rule with
`Ignore query string`), bringing healthy global cold-boot `/cdn/*` Pages Functions invocations down to
**0**. The same-origin `/cdn/<key>` gateway (Pages Functions reading R2 via the `LEAN_ASSETS` binding)
remains intact as the fallback path, `?source=cdn` diagnostic target, and default source for local
development, `127.0.0.1` gateways, and `*.pages.dev` previews.

- **Primary source**: on the production origin, `src/runtime/asset-sources.mjs` resolves to the R2
  custom domain (`R2 Direct`, without `?r=`) with Range support; the Service Worker downloads 4 MiB
  ranges in parallel using anonymous CORS (`mode: 'cors', credentials: 'omit'`) and assembles a
  same-origin response while preserving COOP/COEP, `SharedArrayBuffer`, and mandatory byte-length plus
  SHA-256 verification. Range requests across all assets share a global in-flight cap (6); on
  `429/503` the client waits according to `Retry-After` or exponential backoff with jitter, and **never
  splits a range further** — splitting inside a rate-limit window turns one failure into dozens of
  requests, so it fails fast and lets upper layers switch sources or retry with exponential backoff.
- **Fallback and on-demand CN acceleration**: failures on direct R2 fall back to the same-origin
  `/cdn/` gateway (R2 binding), and then to the same-origin `dist/wasm-lean4/` static copy.
  ModelScope acceleration no longer probes `/cdn/_cn-mirror-batch` unconditionally on every global cold
  boot: `resolveCnMirrorPolicy` in `src/sw/cn-mirror.ts` triggers `GET /cdn/_cn-mirror-batch` (core
  packs) or `/cdn/<key>?mirror=1` (extensions) only when (1) `?source=mirror` is explicitly set,
  (2) the session already escalated after a primary failure/timeout/stall, or (3) a UTC+8 target-circle
  timezone hits a direct-R2 failure/timeout/stall, obtaining signed Alibaba Cloud OSS two-hop URLs
  (`cdn-lfs-*.modelscope.cn`). Non-CN clients make zero mirror probes by default and circuit-break for
  the session after `{ reason: 'non-cn' }`; mirror timeouts, non-2xx responses, or hash mismatches
  return to the same-origin `/cdn/` gateway. The manifest's `fallback` (GitHub Release) remains
  Node-only for build and probe scripts (`fetch:assets`); a release pipeline without `RELEASE_TOKEN`
  does not affect direct R2 or the `/cdn/` gateway.
- **Version key**: 4.36.0 object keys carry the `wasm-lean4/4.36.0-<cacheKey>/` prefix pinned in
  `config/lean4-runtime.json`; same-origin `/cdn/` fallback URLs still carry `?r=<cacheKey>` to bypass
  stale caches, while direct R2 relies on immutable object paths plus the edge `Ignore query string`
  cache rule. The experimental wasm64 runtime (`config/lean4-wasm64-runtime.json`, prefix
  `wasm-lean4/4.36.0-wasm64/`) shares the same direct R2 + `/cdn/` Pages Function path; it only loads
  when the user switches manually, and wasm32 remains the default.
- **Integrity**: the manifest pins each asset's byte count and SHA-256; verification happens at build-time
  download, Service Worker assembly, and before/after upload.
- **Extension distribution**: `Std`, `Batteries`, wasm32 on-demand packs (`InitReal`, `Teaching Tactics`,
  `Aesop`, `Plausible`), and wasm64 `Mathlib 4` chunks share the same direct R2 + same-origin `/cdn/`
  fallback path as Init. Extension pack chunks larger than 2 MiB are downloaded via 2 MiB Range chunks
  (`EXTENSION_CHUNK_BYTES` in `src/runtime/runtime-extensions.ts`) with unified main-thread verification
  and exponential-backoff retries.
- **Entry domains**: `criticalthinking.de5.net` is the Pages custom domain (the sole user document
  origin), and `assets.criticalthinking.de5.net` is the static-asset-only R2 custom domain;
  `*.pages.dev` serves only as preview/fallback via same-origin `/cdn/`.

Init and wasm are recompressed with zstd (level 19), shrinking the runtime from 136.45 MiB to about
102 MiB; at worker startup the same-origin wasm decoder in `public/vendor/zstddec.mjs` decompresses it,
and the decompressed bytes match the upstream gzip byte-for-byte.
A full cold load makes about 33 requests: 30 4 MiB range requests (the 7 range-capable assets) plus 3
whole-file requests (manifest, entry script and indexes). Everything hits the origin on a cold cache; after the
cache is warm, repeat visits cost almost nothing.

### Runtime cache ownership

The roughly 102 MiB "persistent cache" does not live in the Service Worker layer:

- Every chunk and whole-file request in `src/sw/sw.ts` explicitly uses `cache: 'no-store'` and returns a
  `ReadableStream` or in-memory `Response` directly to the page without storing large asset bytes in the
  Service Worker's own CacheStorage.
- Both wasm32 and wasm64 runtime caches are managed by the self-built runtime loaders (CacheStorage + OPFS `lean-packs-v1/`;
  `src/components/lean-panel.ts`) and lives in CacheStorage under
  `wasm-idle-assets-v1:<namespace>`; IndexedDB stores only metadata, and a missing body counts as a cache
  miss. The budget is tiered by device: 512 MiB standard, 128 MiB low-memory (`src/site/device.ts`).
- The experimental wasm64 runtime writes CacheStorage directly from `src/runtime/lean-wasm64-runtime.ts` under
  `wasm-idle-assets-v1:wasm64:<cacheKey>`; hits are still verified per asset by byte count and SHA-256.
- The cleanup entry point is `clearRuntimeCache` in `src/runtime/runtime-cache.ts` (the settings panel's "clear
  runtime cache" and `?fresh`); it deletes only the `wasm-idle-assets-v1:` prefix and keeps site
  preferences.

When debugging cache issues, look at `wasm-idle-assets-v1:*`; do not assume `sw.js` caches large files.

Access control, rate limiting and asset maintenance are covered in [OPERATIONS](OPERATIONS.en.md).

### Experimental wasm64

- A separate manifest, `config/lean4-wasm64-runtime.json`, with the asset prefix
  `wasm-lean4/4.36.0-wasm64/`; it shares the `/cdn/` gateway and R2 bucket with wasm32. wasm32 is still
  loaded by default.
- `src/runtime/lean-wasm64-runtime.ts` verifies each asset's byte count and SHA-256, decompresses zstd and checks
  the decompression receipt; assets fetch through the same-origin `/cdn/` gateway with main-thread
  exponential-backoff retries and a 60-minute per-asset download timeout budget by default.
- LSP is managed by `src/runtime/lean-wasm64-supervisor.ts`: a bootstrap process negotiates initialize
  capabilities, and file processes own documents. Each process gets a Worker, and stdin uses a
  SharedArrayBuffer ring buffer.
- When a FileWorker requests a restart with exit code 2, initialize + didOpen are replayed; repeatedly
  exiting within 15 seconds of startup triggers restart-storm protection, preventing an endless reload of
  hundreds of MiB of libraries.
- wasm64 loads Init by default and supports mounting `Std / Lean` and **full Mathlib 4** (`mathlib-full`,
  10,035 modules loaded chunk-by-chunk from the `import` dependency closure; see the
  [Mathlib 4 on-demand support matrix](MATHLIB-SUBSET.en.md) for closure costs and limits); lessons that
  require a standalone `Batteries` pack (wasm64 has no separate Batteries button yet) automatically fall
  back to wasm32.
- wasm64 has its own memory-guard profiles: desktop (`standard`) uses an 8 GiB guard ceiling while
  low-memory/mobile (`low`) stays at a conservative 2.5 GiB; default wasm64 (Init / Std) uses
  `80% / 90% / 97%` thresholds with a 30-second idle recycle delay, and when Mathlib is active,
  thresholds tighten to `75% / 83% / 90%` (20-second idle recycle) alongside pre-load closure budget
  blocking, cross-browser MEMFS worker recycling, and hard-limit heavy-`import` attribution.
- wasm64 extension packs prefer OPFS so Workers can lazily read them; on incognito mode / exhausted
  storage quota (`QuotaExceededError`) the pre-write stops and Workers mount them purely in memory
  instead of failing the load.
- In browsers, extension-pack zstd decode, SHA-256 and OPFS writes move off the main thread into
  `src/runtime/asset-loader-worker.ts` (2 Workers scheduled by `src/runtime/asset-loader-pool.ts`); the main thread only
  downloads and reports progress, falling back to the shared `src/runtime/asset-loader-core.ts` path without Workers.
- The Service Worker downloads 4 MiB ranges concurrently from the same-origin `/cdn/` gateway and returns
  the assembled body as a `ReadableStream` so no extra large Blob is copied inside the SW.
- wasm64 lazy `mmap` lets native MEMFS allocate in the Wasm heap first, then reads OPFS segments directly
  into linear memory; `mountLibraries` uses two pointers to bring file/chunk overlap scanning down to O(F+C).

## Directory layout

```
src/
  main.ts                 App shell: routing, language and theme switching
  sw/sw.ts                Range chunk Service Worker (compiled to public/sw.js)
  sw/cdn-range.ts         Range header parsing (shared with Pages Functions)
  sw/cn-mirror.ts         Mainland China ModelScope OSS two-hop resolver (shared by SW and main thread)
  runtime/asset-sources.mjs  Asset source resolution (shared by Node / SW / Functions)
  runtime/asset-source.ts Page-side ?source= forced-source switch
  site/telemetry.ts       Startup-chain metrics and error reporting (sendBeacon)
  site/device.ts          Device tiers: cache budget and auto-start policy
  i18n/                   Chinese/English dictionaries and message lookup
  site/theme.ts           Light / dark / follow-system
  views/                  Landing page, lesson pages, playground
  components/             Reusable Lean editor panel
  lean/lean-language.ts   Lean syntax highlighting and language configuration
functions/
  cdn/[[path]].ts         Same-origin R2 gateway (Range / 206 / allow-list)
  api/telemetry.ts        Runtime telemetry receiver (validate, then write logs / Analytics Engine)
public/
  wasm-lean4/             Same-origin static fallback copy (downloaded/recompressed at build time, not committed)
  vendor/zstddec.mjs      Same-origin zstd wasm decoder (loaded dynamically by the worker)
  _routes.json            Only /cdn/* and /api/telemetry go through Functions
config/
  lean4-runtime.json        wasm32 asset manifest, byte counts/SHA-256, primary source and optional archive reference, cache key
  lean4-wasm64-runtime.json Experimental wasm64 asset manifest (shares /cdn/ and R2 bucket with wasm32)
scripts/                  Asset download/upload, LSP patches, manifest and artifact verification, production smoke tests
wrangler.toml             Pages project configuration and R2 binding
```

The repository does not keep generated JS artifacts: `src/sw/sw.ts` is compiled to `public/sw.js` by
`pnpm run build:sw` (not committed); `sitemap.xml` and `robots.txt` are written into `dist/` by
`scripts/generate-seo.mjs` only during a build. Sitemap routes come from `sitemapRoutes` in
`src/site/seo.ts` (filtering `gameLevel` and `notFound` out of `allStaticRoutes`), and the lesson data
source remains `src/i18n/*.ts`. `scripts/prerender.mjs` also writes `dist/404.html` and injects
`LearningResource` and `BreadcrumbList` JSON-LD into lesson and challenge pages.
The repository uses dual manifests: `config/lean4-runtime.json` defines the default wasm32 runtime
(`assets` for the required Init runtime, `extensions` for `Std`, `Batteries`, and on-demand packs
`InitReal`, `Teaching Tactics`, `Aesop`, and `Plausible`), while `config/lean4-wasm64-runtime.json`
defines the experimental wasm64 runtime and on-demand full Mathlib 4 (`mathlib-full`).
