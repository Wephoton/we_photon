# Sitemap & Robots.txt Design

**Date:** 2026-12-10
**Scope:** Small change in `wephoton-next/` (and static export output)

## Intent & Why
Add Sitemaps 0.9–compliant `sitemap.xml` and RFC 9309–compliant, security-hardened `robots.txt` to the Next.js static export build (`wephoton-next`) so search engines discover and crawl all public Wephoton pages accurately without leaking reconnaissance paths or introducing runtime attack surface.

## Goals, Non-Goals & Anti-Goals
- **Goals:**
  - Emit valid static `sitemap.xml` and `robots.txt` into `wephoton-next/out/` on `npm run build` (and sync `out/` to the repository root if deploying the root static export).
  - Centralize the canonical origin (`https://wephoton.in`) in `wephoton-next/lib/site.ts` and reuse it across `app/layout.tsx`, `app/sitemap.ts`, and `app/robots.ts`.
  - Include all 6 canonical public routes (`/`, `/dawingo`, `/contact`, `/policies/privacy`, `/policies/terms`, `/policies/payments-refunds`) in `sitemap.xml` with valid ISO 8601 `lastModified`, `changeFrequency`, and `priority`.
  - Add automated build/output verification assertions covering XML/TXT structure, canonical URLs, and security invariants.
- **Non-Goals:**
  - Dynamic per-request sitemap generation, adding new pages/routes, or changing page content/SEO metadata beyond sharing `SITE_URL`.
  - Listing external Dawingo subdomains (`dawingo.run.place`, `radiowaves.dawingo.run.place`) in `wephoton.in/sitemap.xml` (forbidden by Sitemaps 0.9 cross-domain rules).
- **Anti-Goals:**
  - Never add `Disallow` entries that advertise sensitive/non-existent paths (e.g., `/admin`, `/internal`, `/.env`) as reconnaissance wordlists.
  - Never disallow `/_next/` or `/_next/static/`, which search engines need to render CSS and JS.
  - Never include `/404`, `/_not-found`, `#` fragments, or RSC `.txt` payloads in `sitemap.xml`.
  - Never derive `SITE_URL` from runtime request headers or untrusted environment variables.

## Constraints
- `wephoton-next` runs `next@16.2.10` App Router with `output: "export"` in `wephoton-next/next.config.ts`, so `app/sitemap.ts` and `app/robots.ts` must export `export const dynamic = "force-static"`.
- `trailingSlash` is unset in `next.config.ts`, so canonical route URLs have no trailing slash (`https://wephoton.in`, `https://wephoton.in/contact`, etc.).
- Existing uncommitted changes in `wephoton-next/app/contact/page.tsx`, `wephoton-next/components/footer.tsx`, `.gitignore`, and root static export files must be handled cleanly during build/verification.

## Approaches Considered
1. **Next.js App Router Metadata Route Handlers (`app/sitemap.ts` + `app/robots.ts`) with shared `lib/site.ts` (Chosen):** Type-checked against `MetadataRoute.Sitemap` and `MetadataRoute.Robots`, native to Next.js 16, zero new dependencies, guaranteed XML/text serialization, and emitted statically into `out/` during `next build`.
2. **Static files (`public/sitemap.xml` + `public/robots.txt`):** Zero TypeScript code, but no build-time type/schema checks, manual `lastmod` maintenance, and duplicates `metadataBase`.
3. **External generator (`next-sitemap`):** Adds a third-party dependency and post-build filtering complexity unnecessary for a 6-route static site.

## Design Summary
- **`wephoton-next/lib/site.ts`:** Export `SITE_URL = "https://wephoton.in"` (plus typed route definitions or URL validation helper if needed).
- **`wephoton-next/app/layout.tsx`:** Replace hardcoded `"https://wephoton.in"` strings in `metadataBase` and `openGraph.url` with `SITE_URL`.
- **`wephoton-next/app/sitemap.ts`:** `export const dynamic = "force-static"`; export default `sitemap(): MetadataRoute.Sitemap` returning the 6 canonical HTTPS URLs (`/` priority `1.0` weekly, `/dawingo` `0.9` weekly, `/contact` `0.8` monthly, `/policies/*` `0.3` yearly) with `lastModified: new Date()` (serialized to ISO 8601 UTC by Next.js).
- **`wephoton-next/app/robots.ts`:** `export const dynamic = "force-static"`; export default `robots(): MetadataRoute.Robots` returning RFC 9309 rules (`userAgent: "*"`, `allow: "/"`, no `disallow`, no non-standard `host`/`crawlDelay`) and `sitemap: `${SITE_URL}/sitemap.xml``.

## Left to the Builder / Plan
- Exact test/verification script setup using Node's built-in test runner (`node --test`) to assert `sitemap.ts` and `robots.ts` invariants as well as the built `out/sitemap.xml` and `out/robots.txt` files.
- Whether the final execution also copies `wephoton-next/out/` to the repo root to keep the root static export in sync.
