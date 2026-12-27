**Read this when**: you are deploying to Cloudflare Pages, uploading or inspecting R2 / ModelScope assets, adjusting CSP/rate limits/telemetry fields, or troubleshooting production incidents.
**Single source of truth**: manifests and source definitions live in [lean4-runtime.json](../config/lean4-runtime.json) and [asset-sources.mjs](../src/runtime/asset-sources.mjs); response headers live in [\_headers](../public/_headers).
**Maintenance boundary**: hard decisions such as the browser-side GitHub ban and the flat mirror layout live in [DECISIONS.en.md](DECISIONS.en.md); daily local commands live in [DEVELOPMENT.en.md](DEVELOPMENT.en.md).

[简体中文](OPERATIONS.md) | English

# Deployment and operations

For the distribution-chain design see [ARCHITECTURE](ARCHITECTURE.en.md); for local commands and gates
see [DEVELOPMENT](DEVELOPMENT.en.md); for GitHub Actions responsibilities and triggers see [CI](CI.en.md).

## Deployment and smoke testing

PR CI handles the regular gates; after merging to `main`, `Deploy · 应用` builds, deploys and smoke-tests
directly. For a direct push to `main`, `Deploy · 应用` first reuses the full `CI · 应用` and only deploys
after it passes:

```
PR CI (changes classification → static / test / build / e2e-smoke / e2e-lessons-* / audit / actionlint) → merge main → Deploy · 应用 (build + deploy + smoke)
direct push main → Deploy · 应用 (CI · 应用 → build + deploy + smoke)
```

`Deploy · 应用` only runs on a push to `main` when the repository variable `CD_ENABLED=true`; otherwise it
is skipped automatically. It runs the full `pnpm run build` (including the roughly 102 MiB same-origin
fallback copy; `build:web` skips that layer), pushes with `wrangler pages deploy`, and immediately runs the
smoke test against the new version. A failure is retried five times (10-second interval); if it still
fails, the whole pipeline turns red. Runtime assets are uploaded to R2 by the separate
[Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm) repository; neither app CI nor Deploy
writes to R2. After changing `cacheKey`, upload the assets first, then deploy the pages.

### First-time setup

1. Cloudflare → My Profile → API Tokens → Create Token, with
   `Account → Cloudflare Pages → Edit` and `Account → Account Settings → Read` permissions.
   Add `Account → Workers R2 Storage → Edit` if you also want CI to upload runtime assets.
2. GitHub repository → Settings → Secrets and variables → Actions:
   - Secret `CLOUDFLARE_API_TOKEN`: the token generated above
   - Secret `CLOUDFLARE_ACCOUNT_ID`: `6f20d0c99e90d1b8ccecc383ad3e27ad`
   - Variable `CD_ENABLED`: `true`
3. After confirming one successful GitHub deployment, go to Pages → `lean-init-ide` → Settings → Build &
   deployments and **disconnect the Git integration**; otherwise Cloudflare and GitHub each deploy once
   and overwrite each other.

### Rollback

```bash
pnpm dlx wrangler pages deployment list --project-name=lean-init-ide
```

Select the previous healthy version in Dashboard → Deployments and roll back. Rollback only affects the
static artifacts and Functions; R2 assets are untouched — the runtime version is determined by the
manifest's `cacheKey`.

### Smoke testing

```bash
pnpm run smoke                                   # hits the primary domain by default
pnpm run smoke -- --origin=https://lean-init-ide.pages.dev
```

Checks the home page `#app` and title, COOP/COEP, `sw.js` reachability, `/cdn/<key>` Range 206 with
`Content-Range`/`ETag`, and a 404 for paths outside the allow-list; the experimental wasm64 path also
checks wasm Range requests, readability of every pack chunk and the index file's SHA-256.

`.github/workflows/smoke.yml` additionally provides manual triggers and a daily 01:00 UTC inspection. It
differs from the deployment smoke: the post-deploy run answers "was this release correct?", while the
daily inspection answers "is the site still up?", catching silent certificate, routing or Functions
regressions.

Both CI smoke tests hit `https://lean-init-ide.pages.dev`, not the custom domain. The reason is that
GitHub Actions datacenter IPs are blocked with 403 by the zone's bot protection — that is the security
policy working, not a site outage, and treating it as a failure would produce a false alarm on every
release. Custom-domain availability is confirmed from the browser side; a local `pnpm run smoke` hits the
primary domain by default, and home broadband IPs are generally not blocked.

Known platform behaviour: Cloudflare Pages overwrites the `Cache-Control` of static assets with its own
edge TTL, so the `no-cache` written for `/sw.js` in `public/_headers` may not take effect (measured:
`max-age=14400`). Browsers have an independent cache policy for Service Worker scripts, so the impact is
limited, but update delays are expected. The Service Worker only calls `skipWaiting` on first install; if
an older version exists, it waits until all controlled pages close before activating, so old pages are not
taken over by the new manifest's asset bytes. Users still on an old tab after a release keep using the old
Service Worker until they close the tab.

## Access control and cost protection

The bucket keeps `r2.dev` public access disabled and exposes immutable objects solely through the
verified custom domain `https://assets.criticalthinking.de5.net` (configured with main-site CORS and
`Range` preflight, `Cross-Origin-Resource-Policy: cross-origin`, immutable `Cache-Control`, and
`Ignore query string`) so production cold boots bypass Pages Functions quota. The same-origin `/cdn/*`
gateway reads objects through the Pages Functions `LEAN_ASSETS` binding inside Cloudflare's network
and remains the fallback path, default source for previews/local dev, and `?source=cdn` diagnostic route.

The gateway does four things:

- **Allow-list**: only keys registered in `config/lean4-runtime.json` can be read; unknown paths 404
  immediately without touching R2.
- **Edge cache**: the Cache API caches responses by "URL + Range". A later request in the same data center
  hits the cache and no longer executes the bucket-read logic; the result is reported in the `X-Cdn-Cache`
  response header (`HIT` / `MISS`), so debugging does not rely on guessing. In practice Cloudflare also
  caches Range responses for extensions such as `.gz` (`cf-cache-status: HIT`, and any Range is sliced
  correctly); the Cache API covers types Cloudflare does not cache — for example,
  `producer-receipt.json` is always `DYNAMIC`.
- **Read-only**: the gateway only calls `get`; it has no write or delete path.
- **Failure isolation**: a cache-write failure does not affect the response; an R2 read failure returns
  404 rather than 500.

**Cloudflare-side rate limiting** (the API token only has `zone:read`, so scripts cannot change it; the
free plan has a limited rule quota, so extend an existing rule rather than adding a new one) matches both
paths in one expression:

| Item | Value |
| --- | --- |
| Match expression | `starts_with(http.request.uri.path, "/cdn/") or eq(http.request.uri.path, "/api/telemetry")` |
| Rate | 300 requests per IP per 10 seconds (Cloudflare free-plan 10s window, equivalent to 1,800 req/min) |
| Action | Rate limit, return 429 |

- **Per-visit request budget**: a cold `wasm32` load makes ~33 requests; experimental `wasm64` makes 33 base + 38 `Std` + ~40–45 for a typical Mathlib tactic closure (`Ring` / `Linarith`) ≈ **115 requests** (203 ceiling if fetching all 130 Mathlib chunks). Combined with the client's 6-connection concurrency cap, 300 req/10s/IP provides ample headroom for both single visitors and 5–10 concurrent cold loads behind a shared office/university NAT while still blocking aggressive scraping.
- **Cloudflare Pages Functions quota note**: healthy production cold boots fetch directly from `https://assets.criticalthinking.de5.net` without unconditional `/cdn/_cn-mirror-batch` probes, keeping routine cold-boot `/cdn/*` invocations at **0**. `/cdn/*` handles only fallbacks, `*.pages.dev` previews, `?source=cdn` diagnostics, and on-demand CN mirror resolution, leaving ample headroom within the free-tier 100,000 daily quota.
- The client also prevents amplification: a global cap of 6 Range requests across assets; on `429/503` it waits according to `Retry-After` or an exponential backoff with jitter, does not split ranges further, and switches source after retries are exhausted.
- `/api/telemetry` additionally has a per-Function fallback of 30 requests per minute per IP, so a single source cannot saturate it even without a WAF rule.

**Keep R2 credentials least-privileged**: the runtime only depends on the binding and needs no S3-compatible
keys; the upload token only needs read/write on this bucket, and you should not use an account-level
Global API Key.

## Security response headers

`public/_headers` sets the following on `/*`:

- `Content-Security-Policy`: same-origin by default; scripts additionally allow Cloudflare Web Analytics'
  `static.cloudflareinsights.com` and keep `'wasm-unsafe-eval'` (required for WebAssembly compilation).
  `connect-src` allows `'self'`, `data:`, `https://assets.criticalthinking.de5.net` (immutable R2 custom domain),
  `https://*.modelscope.cn` (used only for on-demand Alibaba Cloud OSS two-hop `cdn-lfs-*.modelscope.cn` URLs),
  and `https://cloudflareinsights.com`. `raw.githubusercontent.com` has been removed from the browser
  allow-list and fetch queue (Node-only for build/probe scripts); browser downloads use direct R2, the
  same-origin `/cdn/` fallback, on-demand ModelScope two-hop acceleration, and the same-origin static copy.
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy`: disable camera, microphone, geolocation, payment and USB.

When changing CSP, remember four points: removing `'wasm-unsafe-eval'` stops Lean from starting at all;
removing `blob:` breaks dynamic module imports inside the Worker; removing
`static.cloudflareinsights.com` silently disables Web Analytics; and `data:` in `connect-src` is required
for `public/vendor/zstddec.mjs` to load its embedded wasm, without which zstd assets fail at startup.
Local E2E reads the same `_headers` through `scripts/local-gateway.mjs`, so a bad CSP is exposed by the CI
browser tests before deployment.

`sitemap.xml` and `robots.txt` are no longer kept in `public/`: `scripts/generate-seo.mjs` writes them
into `dist/` during `build` / `build:web`. Sitemap routes come from `sitemapRoutes` in
`src/site/seo.ts` (sharing the same source as `allStaticRoutes` in `src/site/prerender.ts` but
excluding `gameLevel` game levels and `notFound`, keeping only core pages, lessons, challenges and the
game hub), and lesson data comes from `src/i18n/*.ts`. `lastmod` uses the last git commit date of the
corresponding source file, falling back to the file mtime on a shallow clone or without git history.
Adding lessons or routes no longer requires editing the sitemap by hand. Game levels are still fully
prerendered and reachable from internal links, but stay out of `sitemap.xml` and `llms.txt` so thin
pages do not dilute crawl budget.

All valid routes are statically prerendered, so `public/_redirects` no longer has a `/* /index.html 200`
SPA fallback: it only provides 200 pass-through aliases for discovery files such as sitemap, robots,
llms.txt and ai-catalog, and permanently redirects legacy `/en` and `/en/` to `/`. Unknown paths get the
build-time `dist/404.html` from Cloudflare Pages natively (with `noindex, nofollow`, a real HTTP 404).
`scripts/prerender.mjs` also injects `LearningResource` and `BreadcrumbList` JSON-LD into lesson and
challenge pages.

## One-time pre-deployment setup

`wrangler.toml` already declares the binding. The top level is used for local development, and
**production and preview must each declare it explicitly**; otherwise Git-integration deployments do not
write the binding into the project configuration:

```toml
[[r2_buckets]]
binding = "LEAN_ASSETS"
bucket_name = "lean4-ide-releases"

[[env.preview.r2_buckets]]
binding = "LEAN_ASSETS"
bucket_name = "lean4-ide-releases"

[[env.production.r2_buckets]]
binding = "LEAN_ASSETS"
bucket_name = "lean4-ide-releases"
```

Note that `ASSETS` is the reserved binding name for Pages' internal static asset service and cannot be
used. `functions/cdn/[[path]].ts` is the gateway implementation, and `public/_routes.json` restricts
Functions to `/cdn/*` and `/api/telemetry`. If you configure the binding through the Dashboard, the name
must still be `LEAN_ASSETS`.

## Asset maintenance and release notes

The R2 (S3 upload), ModelScope mirror upload (`--prune` / `--metadata`) and runtime packaging/release
scripts have moved to the separate toolchain repository
[Qedium/lean4-wasm](https://github.com/Qedium/lean4-wasm) (see its `upload:assets` /
`upload:modelscope`). This repository only **consumes** manifests and downloads/verifies the static
fallback copy at build time:

```bash
pnpm run fetch:assets         # download and verify runtime assets into public/wasm-lean4/
pnpm run verify:manifest      # verify the structure of config/lean4-runtime.json and the wasm64 manifest
```

- Extension packs never enter the build directory (`public/wasm-lean4/`); at runtime the editor pulls
  them on demand from same-origin `/cdn/`. The CI lesson-shard E2E uses
  `LEAN_FETCH_EXTENSIONS=1 pnpm run fetch:assets` to place them temporarily in the local gateway
  directory; they only go into CI artifacts and never participate in Pages deployment.
- The ModelScope mirror uses a flat directory `<prefix>/<asset.name>` (see [ADR-02](DECISIONS.en.md#adr-02)).
- `LEAN_ASSET_ORIGIN` (default `https://criticalthinking.de5.net`) provides the site domain for this
  repository's build/probe scripts; `LEAN_ASSET_BASE_URL` can completely override the primary source.
- Bucket-level least privilege for R2: the production Pages site only depends on the read-only
  `LEAN_ASSETS` binding and needs no R2 S3 write key.

Asset manifests and distribution sources are defined by `config/lean4-runtime.json` +
`src/runtime/asset-sources.mjs` and shared by `functions/`, `scripts/fetch-assets.mjs` and `src/sw/sw.ts`, so byte
counts and key names cannot drift.

For assets with `encoding: "zstd"`, the manifest keeps the upstream `.gz.bin` key name, but the delivered
bytes are zstd; `fetch:assets` first tries to pull matching `bytes`/`sha256` zstd bytes directly from the
R2 `/cdn/` or ModelScope mirror, and if missing or mismatched, downloads the upstream gzip from GitHub
Release, verifies `upstreamBytes`/`upstreamSha256`, decompresses it and recompresses with level 19 (the
build machine needs **Node 24+** with built-in `zlib.zstdCompressSync`).
R2 and ModelScope host zstd bytes; Releases have no CORS headers and cannot be read cross-origin under
COOP/COEP, so **browsers have no Release fallback source** (it is only an optional archive and build-time
reference; see [ADR-01](DECISIONS.en.md#adr-01); a release toolchain without `RELEASE_TOKEN` does not
affect the primary R2 `/cdn/` source or the ModelScope mirror). The browser's final fallback is the
same-origin static copy.

After changing asset byte counts/SHA-256 or the `cacheKey` in the manifest, both the wasm32 and wasm64
runtimes read the `config/` manifests directly; run `pnpm run verify:manifest` to validate integrity—no
third-party patch regeneration is needed.

## Runtime metrics and error reporting

The front end only records startup-chain stage timings and uncaught errors; it contains no cookies, user
code or device fingerprints. When `navigator.doNotTrack === '1'`, the whole page disables reporting;
regular metrics are sampled at 50%, and error events are always sent, up to 3 per page.

- Event names: `boot` / `sw` / `assets` / `lsp_ready` / `first_diagnostics` / `runtime_error`
- Fields: at most 12 per event; keys must match `[a-z][a-z0-9_]{0,23}`; strings are truncated to 120 characters;
  `assets` / `lsp_ready` / `first_diagnostics` / `runtime_error` carry `arch` (`wasm32` / `wasm64`) to
  distinguish the experimental runtime.
- Reporting: `navigator.sendBeacon('/api/telemetry')`, falling back to `fetch(..., { keepalive: true })`
  when unavailable.
- Receiver: `functions/api/telemetry.ts`, which validates and returns 204; `public/_routes.json` only
  allows the two exact paths `/api/telemetry` and `/cdn/*`.
- Rate limiting: the receiver has a fixed-window fallback (30 requests per minute per IP, 600 per minute
  per isolate; 429 when exceeded) and does not depend on the Cloudflare WAF rule quota. State lives only
  in isolate memory and is not shared across nodes, so it is best-effort.

The field list, sampling ratios, local storage and opt-out methods (Do Not Track / blocking
`/api/telemetry`) are also documented on the site at `/zh/privacy` and `/en/privacy`; you must update that
page whenever the collection scope changes.

No Analytics Engine binding is declared, so metrics are written as one JSON line to Workers Logs; inspect
them with `pnpm dlx wrangler pages deployment tail --project-name=lean-init-ide`.
To connect Analytics Engine later, add
`[[env.*.analytics_engine_datasets]] binding = "TELEMETRY"` to both production and preview in
`wrangler.toml`; the receiver will automatically switch to writing data points without code changes.

The site also enables Cloudflare Web Analytics (the proxy injects the `static.cloudflareinsights.com`
beacon), providing page views and Core Web Vitals; it is complementary to the self-hosted metrics and
cannot replace them. In practice pages have shown two beacons with different tokens (Pages project
injection + zone injection); it is recommended to keep only one in the panel so the same visits are not
counted twice.
That script responds with `Cross-Origin-Resource-Policy: cross-origin` and loads correctly under COEP.
When adding CSP later, allow `script-src https://static.cloudflareinsights.com` and
`connect-src https://cloudflareinsights.com`.

## Domestic access and source diagnostics

Known symptom: AliDNS / DNSPod DoH resolution is consistent, but some anycast IPv4 addresses handed out
(for example `104.21.91.203`, `172.67.179.86`) are reset during the TLS handshake; other Cloudflare IPs
and `pages.dev` work normally. This is not a DNS resolution error, and changing the resolver does not help.

**Option A (recommended, requires the domain administrator)**: change the custom domain to a DNS-only
CNAME pointing at an optimized-IP panel, disable the proxy (grey cloud), and periodically update the A
record with a third-party optimized-IP tool. The cost is losing Cloudflare's WAF / cache, so you must add
your own rate limiting and certificates.

**Option B**: a domestic reverse proxy or object-storage mirror. It must stay same-origin with the main
site; otherwise the Service Worker cache and localStorage are isolated by origin, and changing the domain
means users re-download roughly 102 MiB.

The code provides two diagnostic tools that can locate the failing segment without changing DNS:

```bash
pnpm run probe:sources        # fetch 64 KiB from each source, printing TTFB, throughput, Accept-Ranges and the Range CORS preflight
LEAN_ASSET_ORIGIN=https://lean-init-ide.pages.dev pnpm run probe:sources
```

In the browser, `?source=mirror|cdn|auto` overrides the preferred source (or choose it in the UI; it is
stored in CacheStorage / localStorage). The panel log shows the actual source label (the browser does not
provide a `github` source; see [ADR-01](DECISIONS.en.md#adr-01)):

- `?source=mirror`: prefer the ModelScope mirror
- `?source=cdn`: prefer the same-origin `/cdn/` gateway
- `?source=auto`: restore the default region/network-based selection

An invalid parameter or `?source=reset` clears the override and restores the default policy.

## Troubleshooting

| Symptom | What to check first |
| --- | --- |
| Blank page, no `#app` content | `pnpm run verify:build`; confirm `dist/index.html` references the entry script |
| Progress bar stuck at 0% | Check in the console whether `sw.js` registered successfully; whether `/cdn/<key>` returns 206 |
| Course pages / playgrounds with extensions stay in a download state | Check whether the log says "Downloading … libraries"; make sure `?source=` was not forced to `cdn` — mainland networks should hit the ModelScope mirror first |
| Logs keep falling back to ModelScope or the static copy | `/cdn/` gateway issue: is the binding named `LEAN_ASSETS`, and is it declared in both production and preview? |
| Diagnostics never appear | Is `crossOriginIsolated` true; is COOP/COEP stripped by an intermediary? |
| Completion and hover do nothing | Is LSP ready in the panel log; did `initialize` succeed? |
| Local asset verification fails | Was `scripts/assets/**` modified by a tool that converts line endings? |
| Production `/cdn/xxx` returns 200 HTML | `_routes.json` is missing, Functions did not trigger, and the request fell into the SPA fallback |
| Some domestic networks fail but changing IP fixes it | Run `pnpm run probe:sources`, then verify each source with `?source=`; if an anycast IP is reset, follow "Domestic access and source diagnostics" |

In development mode, `window.__monaco` and `window.__editor` are available; adding `?fresh` to the URL
clears the asset cache and downloads again.

## Runtime performance and memory baseline

<!-- PERF-FACTS:START -->
> Machine-generated from [config/perf-baseline.json](../config/perf-baseline.json); do not hand-edit. Source: GitHub Actions [Run #46617654739](https://github.com/Qedium/lean-init-ide/actions/runs/46617654739) · commit [`1dff4df`](https://github.com/Qedium/lean-init-ide/commit/1dff4df2cc16fb6a17dd6d845ae7d3b69db84490) · `ubuntu-latest` + `chrome` · median of 2 runs · 2026-12-01T09:51:17Z

| Metric | wasm32 (default) | wasm64 (experimental) |
| --- | --- | --- |
| Cold start (`initialize`) | 7103 ms | 6495 ms |
| Hot start (OPFS / cache hit) | 651 ms | 1234 ms |
| Cold start first diagnostic | 4314 ms | 4698 ms |
| Hot start first diagnostic | 4247 ms | 4725 ms |
| Cold main-thread JS heap peak | 29.3 MiB | 333.5 MiB |
| Hot main-thread JS heap peak | 26.7 MiB | 142.0 MiB |
| Cold Wasm linear memory peak | 442.5 MiB | 1316.9 MiB |
| Hot Wasm linear memory peak | 442.5 MiB | 1365.8 MiB |
| Cold OPFS pack disk usage | n/a | 289.4 MiB |
<!-- PERF-FACTS:END -->
