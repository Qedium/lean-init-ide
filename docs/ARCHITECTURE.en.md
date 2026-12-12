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
Asset layer         Service Worker → /cdn/<key> → Pages Functions → R2
                    4 MiB range downloads in parallel → SHA-256 verification → zstd decode → mirror/static fallback
```

Three main data flows:

1. **Editing**: user input → Monaco model → `didChange` (350 ms debounce) → LSP → `publishDiagnostics` → editor markers and panel
2. **Cursor**: `onDidChangeCursorPosition` → `$/lean/plainGoal` (250 ms debounce) → goal panel
3. **Startup**: register the Service Worker → download 10 assets in ranges → verify each one → zstd decode → initialize LSP → `didOpen`

## Runtime distribution (same-origin R2 gateway)

The roughly 102 MiB Lean 4.36.0 Init assets live in the R2 bucket `lean4-ide-releases`.
The browser **only requests the site's own domain**: the Pages Functions `/cdn/<key>` route reads objects
through the R2 binding inside Cloudflare's network, so no public R2 custom domain, certificate, DNS or
cross-origin CORS is required.

- **Primary source**: the same-origin `/cdn/` gateway, with Range support; the Service Worker downloads
  assets in 4 MiB ranges in parallel and assembles a same-origin response. Range requests across all
  assets share a global in-flight cap (6); on `429/503` the client waits according to `Retry-After` or an
  exponential backoff with jitter, and **never splits a range further** — splitting inside a rate-limit
  window turns one failure into dozens of requests, so it fails fast and moves to the next source.
- **Fallback**: if the gateway is unavailable → the ModelScope mirror (when configured and reachable) →
  the full request against the same-origin `dist/wasm-lean4/` copy. The manifest's `fallback` (GitHub
  Release) is only an optional archive and build-time reference (`fetch:assets` pulls the upstream gzip):
  Release downloads do not carry CORS headers and are blocked under COOP/COEP, so **browsers have no
  Release fallback source**; a release pipeline without `RELEASE_TOKEN` does not affect the primary R2
  `/cdn/` source or the ModelScope mirror.
- **Version key**: 4.36.0 object keys carry the `wasm-lean4/4.36.0/` prefix; URLs still carry
  `?r=<cacheKey>` to bypass stale caches (`config/lean4-runtime.json`). The experimental wasm64 runtime
  (`config/lean4-wasm64-runtime.json`, prefix `wasm-lean4/4.36.0-wasm64/`) shares the same `/cdn/` Pages
  Function and the R2 / ModelScope distribution path; it only loads when the user switches manually, and
  wasm32 remains the default.
- **Integrity**: the manifest pins each asset's byte count and SHA-256; verification happens at build-time
  download, Service Worker assembly, and before/after upload.
- **Extension source selection**: Std / Batteries packs share the same policy as Init — a UTC+8
  allow-list (mainland China + Hong Kong/Macau/Taiwan + Singapore/Malaysia) prefers the ModelScope
  mirror; every other timezone (Europe/US, Japan/Korea, Australia/NZ, etc.) defaults to R2 first.
  `?source=mirror|cdn` overrides it.
- **Single entry point**: `criticalthinking.de5.net` is the Pages custom domain, so pages and `/cdn/`
  assets share one connection; `*.pages.dev` is only a fallback.

Init and wasm are recompressed with zstd (level 19), shrinking the runtime from 136.45 MiB to about
102 MiB; at worker startup the same-origin wasm decoder in `public/vendor/zstddec.mjs` decompresses it,
and the decompressed bytes match the upstream gzip byte-for-byte.
A full cold load makes about 33 requests: 30 4 MiB range requests (the 7 range-capable assets) plus 3
whole-file requests (manifest, entry script and indexes). Everything hits the origin on a cold cache; after the
cache is warm, repeat visits cost almost nothing.

### Runtime cache ownership

The roughly 102 MiB "persistent cache" does not live in the Service Worker layer:

- Every chunk and whole-file request in `src/sw/sw.ts` explicitly uses `cache: 'no-store'` and returns an
  in-memory `Response` assembled from Blobs. The Service Worker's CacheStorage only stores the
  `?source=` forced-source preference (`lean-source`); it does not cache asset bytes.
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
  `wasm-lean4/4.36.0-wasm64/`; it shares the `/cdn/` gateway, R2 bucket and ModelScope mirror with
  wasm32. wasm32 is still loaded by default.
- `src/runtime/lean-wasm64-runtime.ts` verifies each asset's byte count and SHA-256, decompresses zstd and checks
  the decompression receipt; each source has a 60-minute budget by default, with fallback in the order
  ModelScope / same-origin `/cdn/`.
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
- The Service Worker probes cross-origin mirrors (ModelScope) with a 1-byte Range + CORS preflight
  (`probeRangeSupport`), using concurrent ranges when supported and a single stream otherwise; the
  assembled body is returned as a `ReadableStream` so no extra large Blob is copied inside the SW.
- wasm64 lazy `mmap` lets native MEMFS allocate in the Wasm heap first, then reads OPFS segments directly
  into linear memory; `mountLibraries` uses two pointers to bring file/chunk overlap scanning down to O(F+C).

## Directory layout

```
src/
  main.ts            App shell: routing, language and theme switching
  sw.ts              Range chunk Service Worker (compiled to public/sw.js)
  cdn-range.ts       Range header parsing (shared with Pages Functions)
  asset-sources.mjs  Asset source resolution (shared by Node / SW / Functions)
  asset-source.ts    Page-side ?source= forced-source switch
  telemetry.ts       Startup-chain metrics and error reporting (sendBeacon)
  device.ts          Device tiers: cache budget and auto-start policy
  i18n/              Chinese/English dictionaries and message lookup
  theme.ts           Light / dark / follow-system
  views/             Landing page, lesson pages, playground
  components/        Reusable Lean editor panel
  lean-language.ts   Lean syntax highlighting and language configuration
functions/
  cdn/[[path]].ts    Same-origin R2 gateway (Range / 206 / allow-list)
  api/telemetry.ts   Runtime telemetry receiver (validate, then write logs / Analytics Engine)
public/
  wasm-lean4/        Same-origin static fallback copy (downloaded/recompressed at build time, not committed)
  vendor/zstddec.mjs Same-origin zstd wasm decoder (loaded dynamically by the worker)
  _routes.json       Only /cdn/* and /api/telemetry go through Functions
config/
  lean4-runtime.json Asset manifest, byte counts/SHA-256, primary source and optional archive reference, cache key
scripts/             Asset download/upload, LSP patches, manifest and artifact verification, production smoke tests
wrangler.toml        Pages project configuration and R2 binding
```

The repository does not keep generated JS artifacts: `src/sw/sw.ts` is compiled to `public/sw.js` by
`pnpm run build:sw` (not committed); `sitemap.xml` and `robots.txt` are written into `dist/` by
`scripts/generate-seo.mjs` only during a build. Routes come directly from `allStaticRoutes` in
`src/site/prerender.ts`, and the lesson data source remains `src/i18n/*.ts`.
`config/lean4-runtime.json` is the only asset manifest: `assets` are the Init runtime required for
startup, while `extensions` (Std / Batteries) only register indexes and chunks so the editor can download
them on demand and mount them into the same Lean process.
