# Structured Data (JSON-LD), Security Headers & Partner Image Optimization Design

**Date:** 2026-12-10
**Scope:** Multi-area enhancement strictly inside `wephoton-next/` (Approach 1: static export + Vercel edge headers + pre-optimized WebP/PNG partner assets + typed JSON-LD)

## Intent & Why
1. **Structured Data (JSON-LD):** Help search engines understand Wephoton's organization identity, service/pricing catalog, Dawingo SaaS products, and FAQ answers accurately for rich search visibility.
2. **Security & Caching Headers:** Protect visitors in Vercel production (`wephoton-next/`) against clickjacking, MIME sniffing, protocol downgrade, cross-origin leaks, and script injection via HTTP response headers, while caching static assets appropriately.
3. **Partner Image Optimization:** Eliminate the `4.3 MB` payload of oversized `1254 × 1254` partner PNGs displayed at `144 × 144` CSS px in `components/partners.tsx`.

## Goals, Non-Goals & Anti-Goals
- **Goals:**
  - **JSON-LD:** Add a reusable XSS-safe `<JsonLd />` component (`JSON.stringify(data).replace(/</g, "\\u003c")`) and typed schema builders in `wephoton-next/lib/structured-data.ts` backed by shared site constants in `wephoton-next/lib/site.ts`:
    - Global (`app/layout.tsx`): `@graph` containing `Organization` (`name: "Wephoton"`, `url: SITE_URL`, `logo: "${SITE_URL}/brand/wephoton-logo-dark-text.png"` *(builder call: legible on light backgrounds)*, `email: "support@wephoton.in"`, `telephone: "+91-89391-29202"`, `PostalAddress` `{ streetAddress: "No 26, Pillayar Koil Street, Govinthapuram", addressLocality: "Maraimalai Nagar", addressRegion: "Tamil Nadu", postalCode: "603204", addressCountry: "IN" }`, `sameAs` containing all 6 social URLs: `https://www.instagram.com/wephoton.in/`, `https://www.facebook.com/profile.php?id=61571233043872`, `https://x.com/wephoton`, `https://linkedin.com/company/wephoton`, `https://pinterest.com/wephoton`, `https://youtube.com/@wephoton`) and `WebSite` (`url: SITE_URL`, `name: "Wephoton"`).
    - Home (`app/page.tsx`): `Service` with `OfferCatalog` covering the 3 tiers (`Custom Website Development` starting at `4000` `INR`, `Mobile App Development` starting at `55000` `INR`, `Enterprise E-commerce Platforms` starting at `85000` `INR`).
    - Dawingo (`app/dawingo/page.tsx`): `CollectionPage` listing `SoftwareApplication` items for the live products (`Dawingo Resto` at `https://dawingo.run.place` and `Dawingo Radiowaves` at `https://radiowaves.dawingo.run.place`).
    - Contact FAQ (`components/faq.tsx`): `FAQPage` generated directly from the `faqs` array (single source of truth).
  - **Vercel Security & Caching Headers (`wephoton-next/vercel.json`):**
    - On `/(.*)` routes:
      - `Strict-Transport-Security`: `max-age=63072000; includeSubDomains; preload`
      - `X-Content-Type-Options`: `nosniff`
      - `X-Frame-Options`: `DENY`
      - `Referrer-Policy`: `strict-origin-when-cross-origin`
      - `Permissions-Policy`: `camera=(), microphone=(), geolocation=(), interest-cohort=()`
      - `Cross-Origin-Opener-Policy`: `same-origin`
      - `Content-Security-Policy`: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`
    - On `/_next/static/(.*)`: `Cache-Control: public, max-age=31536000, immutable`
    - On `/partners/(.*)` and `/brand/(.*)`: `Cache-Control: public, max-age=604800, stale-while-revalidate=2592000`
  - **Partner Image Optimization (`wephoton-next/public/partners/*` + `components/partners.tsx`):**
    - Resize all 8 `1254 × 1254` PNGs (`4.3 MB` total) to `288 × 288` (2× Retina for `144 × 144` CSS display) as `*.webp` and compressed `288 × 288` `*.png` fallback.
    - Update `components/partners.tsx` to render `<picture>` (`<source srcSet="/partners/<slug>.webp" type="image/webp" />` + `<img src="/partners/<slug>.png" width={144} height={144} loading="lazy" decoding="async" ... />`), keeping identical visual styling and `aria-hidden` marquee behavior.
    - Budgets: total `public/partners/*.webp` ≤ `150 KB`, each individual WebP ≤ `25 KB`, each `288 × 288` PNG ≤ `50 KB`, verified dimensions `288 × 288`.
- **Non-Goals:**
  - Syncing built files or `vercel.json` to the repository root (production Vercel deploys `wephoton-next/`).
  - Disabling `output: "export"` or converting to dynamic SSR/nonce CSP.
  - Emitting `Review` / `AggregateRating` JSON-LD for client testimonials (avoids Google self-serving review rich-result penalties).
  - Resizing `public/brand/*` or `app/icon.png` in this change.
  - Modifying or committing pre-existing uncommitted WIP in `app/contact/page.tsx`, `components/footer.tsx`, `.gitignore`, or unstaged root HTML/chunk files.
- **Anti-Goals:**
  - Never omit `'unsafe-inline'` in `script-src` while on static export (Next.js static HTML embeds inline `self.__next_f.push(...)` hydration scripts).
  - Never embed unescaped JSON-LD (`<` must be escaped to `\u003c`).
  - Never mark non-content-hashed `/partners/*` or `/brand/*` paths as `immutable`.

## Constraints
- Next.js `16.2.10` App Router with `output: "export"` and `images: { unoptimized: true }` in `wephoton-next/next.config.ts`.
- Production Vercel project is `wephoton-next/` (`wephoton-next/.vercel/project.json`).
- All runtime scripts, styles, fonts (`next/font/google` self-hosted `.woff2`), and images are same-origin `'self'`.
- Existing tests (`tests/site-config.test.mjs`, `tests/seo-files.test.mjs`) must remain green after `npm test` (note `site-config.test.mjs` asserts `layout.tsx` does not contain literal `https://wephoton.in`, so `layout.tsx` must source URLs from `@/lib/site` and `@/lib/structured-data`).

## Approaches Considered
1. **Static Export + `vercel.json` Security Headers + Pre-Optimized WebP/PNG Partners + Typed JSON-LD (Chosen):** Keeps fast edge-cached HTML, zero SSR/image billing, strong HTTP security headers at Vercel's edge, ~95%+ partner image size reduction, and XSS-safe JSON-LD.
2. **Dynamic Vercel SSR (`proxy.ts` nonce CSP + `next/image`):** Eliminates `'unsafe-inline'`, but removes static export (`out/`), forces dynamic SSR per request, and adds Vercel compute/image quota usage.

## What's Left to the Builder
- Exact TypeScript interfaces for JSON-LD builders in `wephoton-next/lib/structured-data.ts`.
- Exact `magick` / `cwebp` conversion commands and automated `node --test` assertions covering JSON-LD output in `out/*.html`, `vercel.json` header/CSP validation, and `public/partners/` file size & dimension budgets.
