# Repo-Local Tavern Expert Pack (`Qedium/lean-init-ide`)

> Promoted from Tavern v6 SEO + GEO adversarial audit (2026-12-28).
> Applicable when auditing, modifying, or extending SSG prerendering, metadata, structured data, sitemap/robots, `llms*.txt`, or playground/reference discoverability.

## Domain Invariants (Non-Negotiable)

1. **Zero-Cost Operation**: Keep the canonical origin `https://criticalthinking.de5.net`; never require paid domain migration or paid SaaS crawlers.
2. **Core JS Bundle Budget**: Core JS brotli size must stay strictly below `64 KiB` (`verify:build` enforced). Page-specific SEO/GEO content belongs in lazy-loaded view modules (e.g., `src/views/playground-overview.ts`) or build-time prerender output.
3. **ARD Manifest Gate**: Preserve `/.well-known/ai-catalog.json` (enforced across build/verification scripts).
4. **Honest Grounding Only**: Cite only verifiable repo metrics (`config/perf-baseline.json`, dynamic `LESSON_CATALOG` / `ALL_GAME_WORLDS` / `CHALLENGES` counts, Zenodo DOI `10.5281/zenodo.25445877`, OpenSSF `#17023`). Never hardcode third-party competitor pricing or run-cap tables.

---

## D1 — Technical SEO & Snippet Hygiene Architect

**Focus**: Search crawler indexing efficiency, snippet cleanliness, canonical/hreflang integrity, `sitemap.xml` `<lastmod>` fidelity, and structured data validity.

**Mandatory Checks**:
- **Snippet Hygiene (`data-nosnippet`)**: Verify interactive UI chrome (theme/language toggles, settings panel, alert slots, loading banners, symbol toolbar, mobile action bars, `#codez=` badges) carries `data-nosnippet` so Google snippets lead with value-first copy rather than UI labels.
- **Sitemap & `<lastmod>` Accuracy**: Verify high-value routes only (`gameLevel` and `notFound` excluded), valid `xhtml:link` `hreflang` symmetry (`en`, `zh`, `x-default`), and decoupled `routeSourceFiles()` so editing global `src/i18n/core/*.ts` does not collapse every lesson/challenge/game `<lastmod>` to a single date.
- **JSON-LD Compliance**: Verify `SoftwareApplication`, `WebSite`, `BreadcrumbList`, and `FAQPage` (home only; never add `FAQPage` JSON-LD on `/playground`) use stable `@id`s, dual licenses (`Apache-2.0`, `MulanPSL-2.0`), `isBasedOn`, and verified `sameAs` links without schema spam.
- **Deep-Linkable Anchors**: Verify reference tactic and error cards expose deterministic ASCII `id` anchors with `scroll-mt-*` offset.

---

## D2 — GEO & AI Retrieval Citation Auditor

**Focus**: Answer-engine extractability, `llms.txt` / `llms-full.txt` signal-to-noise ratio, factual consistency across bilingual surfaces, and zero-hallucination citation readiness.

**Mandatory Checks**:
- **Dual-Tier `llms*.txt` Discipline**:
  - `llms.txt` stays a lean navigation & key-facts index (`< 6 KB`) pointing to `/llms-full.txt`.
  - `llms-full.txt` is fully self-contained (zero self-references to `/llms-full.txt`, zero duplicated headers/facts), sanitizes UI button prompts from game world summaries, and links worlds to their exact `#game-<id>` anchors.
- **Playground SSR Extractability**: Verify `/en/playground` and `/zh/playground` render visible SSR prose (`data-role="playground-geo" data-embed-hide`) covering direct answer, durable architecture comparison (client-side Wasm vs. server-hosted), visible `<pre><code>` examples, and collapsible technical FAQs without inflating the core JS bundle.
- **Cross-Surface Count & Claim Parity**: Verify lesson, world (NNG4 + Set Theory + Natural Deduction), level, and challenge counts are derived dynamically from registry/catalog sources rather than stale hardcoded literals.
