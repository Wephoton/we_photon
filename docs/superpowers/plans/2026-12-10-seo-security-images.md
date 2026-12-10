# Structured Data (JSON-LD), Security Headers & Partner Image Optimization Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Vercel edge security/caching headers (`vercel.json`), optimize the 8 oversized partner logos (`288×288` WebP + compressed PNG), and emit XSS-safe JSON-LD structured data across `wephoton-next/`.

**Architecture:** All changes live cleanly inside `wephoton-next/` (keeping `output: "export"` intact and leaving pre-existing uncommitted WIP in `app/contact/page.tsx`, `components/footer.tsx`, `.gitignore`, and repo-root files untouched). `vercel.json` enforces HTTP security and asset caching headers on Vercel; pre-resized `288×288` WebP/PNG assets in `public/partners/` are served via `<picture>` in `components/partners.tsx`; and typed schema builders in `lib/structured-data.ts` + `<JsonLd />` emit escaped JSON-LD in `app/layout.tsx`, `app/page.tsx`, `app/dawingo/page.tsx`, and `components/faq.tsx`.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Vercel Edge (wephoton-next/vercel.json)"
        V["Security Headers + Static Cache-Control"]
    end
    subgraph "Partner Assets (public/partners/ + components/partners.tsx)"
        P1["288x288 *.webp + *.png"] --> P2["<picture> lazy + async decode"]
    end
    subgraph "Structured Data (lib/site.ts + lib/structured-data.ts + components/json-ld.tsx)"
        S["SITE_URL + SITE_ORG + faqs"] --> J["build*JsonLd() + serializeJsonLd()"]
        J --> L["app/layout.tsx (Organization + WebSite)"]
        J --> H["app/page.tsx (Service + OfferCatalog)"]
        J --> D["app/dawingo/page.tsx (CollectionPage + SoftwareApplication)"]
        J --> F["components/faq.tsx (FAQPage)"]
    end
```

**Tech Stack:** Next.js `16.2.10` (`output: "export"`), TypeScript `5`, Vercel `vercel.json`, ImageMagick (`magick`) + `cwebp`, Node.js `v24.22.2` built-in test runner (`node:test`, `node:assert/strict`).

**Spec:** [2026-12-10-seo-security-images-design.md](file:///home/srin/projects/we_photon/docs/superpowers/specs/2026-12-10-seo-security-images-design.md)

## Global Constraints

- Stay strictly inside `wephoton-next/`; do NOT modify or commit pre-existing uncommitted edits in [contact/page.tsx](file:///home/srin/projects/we_photon/wephoton-next/app/contact/page.tsx), [footer.tsx](file:///home/srin/projects/we_photon/wephoton-next/components/footer.tsx), [.gitignore](file:///home/srin/projects/we_photon/.gitignore), or repo-root static files.
- Keep `output: "export"` and `images: { unoptimized: true }` in [next.config.ts](file:///home/srin/projects/we_photon/wephoton-next/next.config.ts).
- Keep `import { SITE_URL } from "@/lib/site";` in [layout.tsx](file:///home/srin/projects/we_photon/wephoton-next/app/layout.tsx) without literal `https://wephoton.in` strings (required by [site-config.test.mjs](file:///home/srin/projects/we_photon/wephoton-next/tests/site-config.test.mjs)).
- `vercel.json` CSP MUST include `'unsafe-inline'` in `script-src` and `style-src` for Next.js static HTML hydration, MUST NOT mark `/partners/*` or `/brand/*` as `immutable`, and MUST mark `/_next/static/*` as `immutable`.
- JSON-LD MUST escape `<` as `\u003c`, MUST include all 6 `sameAs` social URLs + full `PostalAddress` (`No 26, Pillayar Koil Street, Govinthapuram, Maraimalai Nagar, Tamil Nadu 603204, IN`) + `logo` `${SITE_URL}/brand/wephoton-logo-dark-text.png`, and MUST NOT emit `Review` / `AggregateRating` schemas.
- Partner images MUST be `288×288` in both `.webp` and `.png`, with total `.webp` ≤ `150 KB`, each `.webp` ≤ `25 KB`, and each `.png` ≤ `50 KB`.

## Review Focus

- **CSP breaking Next.js hydration or client navigation:** Missing `'unsafe-inline'` in `script-src` or `'self'` in `font-src`/`style-src` breaks `Navbar`, `ContactForm`, and client transitions — pinned by CSP directive tests in `tests/security-headers.test.mjs`.
- **JSON-LD XSS / HTML breakout (`</script>`):** Unescaped `<` inside `<script type="application/ld+json">` allows script breakout if any string contains `</script>` — pinned by XSS escape test in `tests/structured-data.test.mjs`.
- **Stale cache trap on non-hashed assets:** Applying `immutable` to `/partners/*` or `/brand/*` traps outdated logos in browser caches — pinned by `Cache-Control` assertions in `tests/security-headers.test.mjs`.
- **Partner logo visual distortion or aspect/dimension mismatch:** Non-square resizing or missing WebP/PNG parity causes layout shift or broken `<img>` fallbacks — pinned by PNG IHDR + WebP header dimension checks (`288×288`) and byte-budget tests in `tests/partner-images.test.mjs`.
- **Existing `site-config.test.mjs` / `seo-files.test.mjs` regressions:** Adding literals or breaking `layout.tsx` imports breaks Task 1/2 tests from the prior feature — pinned by running the full `npm --prefix wephoton-next test` suite after Task 3.

---

### Task 1: Add Vercel Security & Asset Caching Headers (`wephoton-next/vercel.json`)

**Files:**
- Create: `wephoton-next/vercel.json`
- Test: `wephoton-next/tests/security-headers.test.mjs`

**Interfaces:**
- Produces: `wephoton-next/vercel.json` Vercel header rules for `/(.*)`, `/_next/static/(.*)`, `/partners/(.*)`, `/brand/(.*)`

- [ ] **Step 1: Write the failing test**

Create `wephoton-next/tests/security-headers.test.mjs`:

```js
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function headersMap(rule) {
  return Object.fromEntries(rule.headers.map((h) => [h.key.toLowerCase(), h.value]));
}

test("vercel.json enforces global security headers and strict CSP without wildcards", async () => {
  const config = JSON.parse(await fs.readFile(path.join(rootDir, "vercel.json"), "utf8"));
  assert.ok(Array.isArray(config.headers));

  const globalRule = config.headers.find((r) => r.source === "/(.*)");
  assert.ok(globalRule, "Missing global /(.*) security header rule");
  const h = headersMap(globalRule);

  assert.equal(h["strict-transport-security"], "max-age=63072000; includeSubDomains; preload");
  assert.equal(h["x-content-type-options"], "nosniff");
  assert.equal(h["x-frame-options"], "DENY");
  assert.equal(h["referrer-policy"], "strict-origin-when-cross-origin");
  assert.equal(h["permissions-policy"], "camera=(), microphone=(), geolocation=(), interest-cohort=()");
  assert.equal(h["cross-origin-opener-policy"], "same-origin");

  const csp = h["content-security-policy"];
  assert.ok(csp, "Missing Content-Security-Policy header");
  for (const directive of [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ]) {
    assert.ok(csp.includes(directive), `CSP missing directive: ${directive}`);
  }
  assert.doesNotMatch(csp, /\*/);
});

test("vercel.json caches hashed _next/static immutably and unhashed images revalidatably", async () => {
  const config = JSON.parse(await fs.readFile(path.join(rootDir, "vercel.json"), "utf8"));

  const nextStaticRule = config.headers.find((r) => r.source === "/_next/static/(.*)");
  assert.ok(nextStaticRule, "Missing /_next/static/(.*) cache rule");
  assert.equal(headersMap(nextStaticRule)["cache-control"], "public, max-age=31536000, immutable");

  for (const source of ["/partners/(.*)", "/brand/(.*)"]) {
    const rule = config.headers.find((r) => r.source === source);
    assert.ok(rule, `Missing ${source} cache rule`);
    const cc = headersMap(rule)["cache-control"];
    assert.equal(cc, "public, max-age=604800, stale-while-revalidate=2592000");
    assert.doesNotMatch(cc, /immutable/);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `wephoton-next/`): `node --test tests/security-headers.test.mjs`
Expected: FAIL with `ENOENT` for `vercel.json`.

- [ ] **Step 3: Create `wephoton-next/vercel.json`**

Write `wephoton-next/vercel.json` with `headers` entries for `/(.*)`, `/_next/static/(.*)`, `/partners/(.*)`, and `/brand/(.*)` matching the exact header keys and values above.

- [ ] **Step 4: Run test to verify it passes**

Run (from `wephoton-next/`): `node --test tests/security-headers.test.mjs`
Expected: PASS (2 passing tests).

- [ ] **Step 5: Commit**

```bash
git add wephoton-next/vercel.json wephoton-next/tests/security-headers.test.mjs
git commit -m "feat(security): add Vercel security and asset caching headers"
```

---

### Task 2: Optimize Partner Logos (`288×288` WebP + Compressed PNG) & Update `<Partners />`

**Files:**
- Modify: `wephoton-next/public/partners/*.png` (all 8 PNGs resized to `288×288`)
- Create: `wephoton-next/public/partners/*.webp` (all 8 WebP counterparts at `288×288`)
- Modify: [partners.tsx](file:///home/srin/projects/we_photon/wephoton-next/components/partners.tsx#L1-L52)
- Test: `wephoton-next/tests/partner-images.test.mjs`

**Interfaces:**
- Consumes: `public/partners/<slug>.webp` and `public/partners/<slug>.png` rendered via `<picture>` in [partners.tsx](file:///home/srin/projects/we_photon/wephoton-next/components/partners.tsx)

- [ ] **Step 1: Write the failing test**

Create `wephoton-next/tests/partner-images.test.mjs` parsing PNG `IHDR` and WebP `VP8`/`VP8L`/`VP8X` dimensions directly in Node (no external packages), checking byte budgets and `<picture>` usage in `components/partners.tsx`:

```js
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const partnersDir = path.join(rootDir, "public/partners");

function parsePngDimensions(buf) {
  assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", "Invalid PNG signature");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function parseWebpDimensions(buf) {
  assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", "Invalid WebP RIFF header");
  assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", "Invalid WebP signature");
  const chunk = buf.subarray(12, 16).toString("ascii");
  if (chunk === "VP8X") {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height };
  }
  if (chunk === "VP8L") {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8 ") {
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  throw new Error(`Unsupported WebP chunk: ${chunk}`);
}

const slugs = [
  "northgate-group",
  "urban-basket",
  "cascade-stays",
  "medibridge",
  "kore-industries",
  "scholars-point",
  "swifthaul-logistics",
  "vertex-capital",
];

test("all partner logos exist as 288x288 WebP and compressed PNG within byte budgets", async () => {
  let totalWebpBytes = 0;

  for (const slug of slugs) {
    const pngBuf = await fs.readFile(path.join(partnersDir, `${slug}.png`));
    const pngDims = parsePngDimensions(pngBuf);
    assert.deepEqual(pngDims, { width: 288, height: 288 }, `${slug}.png dimensions must be 288x288`);
    assert.ok(pngBuf.byteLength <= 50 * 1024, `${slug}.png exceeds 50 KB (${pngBuf.byteLength} B)`);

    const webpBuf = await fs.readFile(path.join(partnersDir, `${slug}.webp`));
    const webpDims = parseWebpDimensions(webpBuf);
    assert.deepEqual(webpDims, { width: 288, height: 288 }, `${slug}.webp dimensions must be 288x288`);
    assert.ok(webpBuf.byteLength <= 25 * 1024, `${slug}.webp exceeds 25 KB (${webpBuf.byteLength} B)`);
    totalWebpBytes += webpBuf.byteLength;
  }

  assert.ok(totalWebpBytes <= 150 * 1024, `Total partner WebP bytes ${totalWebpBytes} exceeds 150 KB`);
});

test("components/partners.tsx renders <picture> with WebP source, PNG fallback, and async decoding", async () => {
  const source = await fs.readFile(path.join(rootDir, "components/partners.tsx"), "utf8");
  assert.match(source, /<picture>/);
  assert.match(source, /type="image\/webp"/);
  assert.match(source, /decoding="async"/);
  assert.match(source, /loading="lazy"/);
  assert.match(source, /width=\{144\}/);
  assert.match(source, /height=\{144\}/);
});
```

- [ ] **Step 2: Run test to verify it fails and record baseline byte sizes**

Run (from `wephoton-next/`): `du -sb public/partners && node --test tests/partner-images.test.mjs`
Expected: Baseline ~`4.4–4.5 MB` (`4.3M` disk usage), tests FAIL (`1254×1254` != `288×288`, `ENOENT` on `.webp`, missing `<picture>`).

- [ ] **Step 3: Resize partner PNGs to `288×288`, generate `288×288` WebPs, and update `components/partners.tsx`**

Run (from `wephoton-next/`):
```bash
for f in public/partners/*.png; do
  magick "$f" -resize 288x288 -strip -define png:compression-level=9 -posterize 128 "$f.tmp" && mv "$f.tmp" "$f"
  cwebp -q 85 -m 6 "$f" -o "${f%.png}.webp"
done
```
*(Adjust `magick` quantization/PNG8 or `cwebp -q` if any file still exceeds `50 KB` PNG or `25 KB` WebP while preserving visual quality and RGBA alpha.)*

Update [partners.tsx](file:///home/srin/projects/we_photon/wephoton-next/components/partners.tsx#L3-L48) so each entry uses `slug` (or `png`/`webp` paths), rendering:
```tsx
<picture>
  <source srcSet={webp} type="image/webp" />
  <img
    src={logo}
    alt={i < partners.length ? `${name} logo` : ""}
    width={144}
    height={144}
    loading="lazy"
    decoding="async"
    className="aspect-square w-36 object-cover"
  />
</picture>
```

- [ ] **Step 4: Measure after-optimization sizes and run tests + TypeScript check**

Run (from `wephoton-next/`): `ls -lh public/partners/ && node --test tests/partner-images.test.mjs && npx tsc --noEmit`
Expected: All 8 `.webp` + 8 `.png` files are `288×288` within budgets, both tests PASS, `tsc --noEmit` exits 0.

- [ ] **Step 5: Commit**

```bash
git add wephoton-next/public/partners/ wephoton-next/components/partners.tsx wephoton-next/tests/partner-images.test.mjs
git commit -m "perf(images): resize partner logos to 288x288 WebP and compressed PNG"
```

---

### Task 3: Add XSS-Safe JSON-LD Structured Data Across Routes

**Files:**
- Modify: `wephoton-next/lib/site.ts`
- Create: `wephoton-next/lib/faq.ts`
- Create: `wephoton-next/lib/structured-data.ts`
- Create: `wephoton-next/components/json-ld.tsx`
- Modify: [faq.tsx](file:///home/srin/projects/we_photon/wephoton-next/components/faq.tsx#L1-L67)
- Modify: [layout.tsx](file:///home/srin/projects/we_photon/wephoton-next/app/layout.tsx#L1-L57)
- Modify: [page.tsx](file:///home/srin/projects/we_photon/wephoton-next/app/page.tsx#L1-L27)
- Modify: [dawingo/page.tsx](file:///home/srin/projects/we_photon/wephoton-next/app/dawingo/page.tsx#L1-L52)
- Test: `wephoton-next/tests/structured-data.test.mjs`

**Interfaces:**
- Produces in `wephoton-next/lib/site.ts`:
  - `SITE_URL` (unchanged)
  - `SITE_ORG`: `{ name, legalName, url, logo, email, telephone, address, socials }`
- Produces in `wephoton-next/lib/faq.ts`:
  - `export type FaqItem = { q: string; a: string }`
  - `export const faqs: FaqItem[]`
- Produces in `wephoton-next/lib/structured-data.ts`:
  - `export function serializeJsonLd(data: unknown): string`
  - `export function buildGlobalGraphJsonLd(): Record<string, unknown>`
  - `export function buildServicesCatalogJsonLd(): Record<string, unknown>`
  - `export function buildDawingoCollectionJsonLd(): Record<string, unknown>`
  - `export function buildFaqPageJsonLd(items: readonly FaqItem[]): Record<string, unknown>`
- Produces in `wephoton-next/components/json-ld.tsx`:
  - `export default function JsonLd({ data }: { data: unknown })`

- [ ] **Step 1: Write the failing test**

Create `wephoton-next/tests/structured-data.test.mjs` testing `serializeJsonLd` XSS escaping, all 4 JSON-LD builders against exact domain/address/social/pricing/Dawingo/FAQ values, absence of `Review`/`AggregateRating`, and built `out/*.html` `<script type="application/ld+json">` parsing:

```js
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(rootDir, "out");

async function loadStructuredDataModules() {
  const toDataUrl = async (relPath, replacements = {}) => {
    let source = await fs.readFile(path.join(rootDir, relPath), "utf8");
    for (const [specifier, targetUrl] of Object.entries(replacements)) {
      source = source.replaceAll(specifier, JSON.stringify(targetUrl));
    }
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
  };

  const siteUrl = await toDataUrl("lib/site.ts");
  const faqUrl = await toDataUrl("lib/faq.ts");
  const sdUrl = await toDataUrl("lib/structured-data.ts", {
    '"@/lib/site"': siteUrl,
    "'@/lib/site'": siteUrl,
    '"@/lib/faq"': faqUrl,
    "'@/lib/faq'": faqUrl,
  });

  const [site, faq, sd] = await Promise.all([import(siteUrl), import(faqUrl), import(sdUrl)]);
  return { site, faq, sd };
}

function extractJsonLdScripts(html) {
  return [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) =>
    JSON.parse(m[1])
  );
}

test("serializeJsonLd escapes '<' to prevent script-tag breakout XSS", async () => {
  const { sd } = await loadStructuredDataModules();
  const payload = sd.serializeJsonLd({ note: "</script><script>alert(1)</script>" });
  assert.ok(!payload.includes("<"));
  assert.ok(payload.includes("\\u003c/script>"));
});

test("structured data builders emit valid Organization, WebSite, Service, Dawingo, and FAQPage schemas", async () => {
  const { faq, sd } = await loadStructuredDataModules();

  const globalGraph = sd.buildGlobalGraphJsonLd();
  assert.equal(globalGraph["@context"], "https://schema.org");
  const org = globalGraph["@graph"].find((n) => n["@type"] === "Organization");
  const website = globalGraph["@graph"].find((n) => n["@type"] === "WebSite");
  assert.equal(org.url, "https://wephoton.in");
  assert.equal(org.logo, "https://wephoton.in/brand/wephoton-logo-dark-text.png");
  assert.equal(org.email, "support@wephoton.in");
  assert.equal(org.telephone, "+91-89391-29202");
  assert.equal(org.address.streetAddress, "No 26, Pillayar Koil Street, Govinthapuram");
  assert.equal(org.address.postalCode, "603204");
  assert.equal(org.sameAs.length, 6);
  assert.ok(org.sameAs.includes("https://www.instagram.com/wephoton.in/"));
  assert.ok(org.sameAs.includes("https://www.facebook.com/profile.php?id=61571233043872"));
  assert.equal(website.url, "https://wephoton.in");

  const services = sd.buildServicesCatalogJsonLd();
  assert.equal(services["@type"], "Service");
  assert.equal(services.hasOfferCatalog.itemListElement.length, 3);

  const dawingo = sd.buildDawingoCollectionJsonLd();
  assert.equal(dawingo["@type"], "CollectionPage");
  assert.equal(dawingo.mainEntity.itemListElement.length, 2);

  const faqSchema = sd.buildFaqPageJsonLd(faq.faqs);
  assert.equal(faqSchema["@type"], "FAQPage");
  assert.equal(faqSchema.mainEntity.length, 8);
});

test("built HTML pages contain parseable JSON-LD without Review/AggregateRating", async () => {
  for (const [file, expectedTypes] of [
    ["index.html", ["Organization", "WebSite", "Service"]],
    ["dawingo.html", ["Organization", "WebSite", "CollectionPage"]],
    ["contact.html", ["Organization", "WebSite", "FAQPage"]],
  ]) {
    const html = await fs.readFile(path.join(outDir, file), "utf8");
    const docs = extractJsonLdScripts(html);
    assert.ok(docs.length >= 2, `${file} should embed global + page JSON-LD`);
    const types = docs.flatMap((d) => (Array.isArray(d["@graph"]) ? d["@graph"].map((g) => g["@type"]) : [d["@type"]]));
    for (const expected of expectedTypes) {
      assert.ok(types.includes(expected), `${file} missing JSON-LD @type ${expected}`);
    }
    assert.ok(!types.includes("Review") && !types.includes("AggregateRating"), `${file} must not emit Review schemas`);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `wephoton-next/`): `node --test tests/structured-data.test.mjs`
Expected: FAIL (`ENOENT` on `lib/faq.ts`, `lib/structured-data.ts`, and missing JSON-LD scripts in `out/*.html`).

- [ ] **Step 3: Implement `lib/site.ts` metadata, `lib/faq.ts`, `lib/structured-data.ts`, `components/json-ld.tsx`, and wire into pages/components**

1. Extend `wephoton-next/lib/site.ts` with `SITE_ORG` holding:
   - `name: "Wephoton"`
   - `url: SITE_URL`
   - `logo: `${SITE_URL}/brand/wephoton-logo-dark-text.png``
   - `email: "support@wephoton.in"`
   - `telephone: "+91-89391-29202"`
   - `address`: `{ streetAddress: "No 26, Pillayar Koil Street, Govinthapuram", addressLocality: "Maraimalai Nagar", addressRegion: "Tamil Nadu", postalCode: "603204", addressCountry: "IN" }`
   - `socials`: all 6 verified URLs (`instagram.com/wephoton.in/`, `facebook.com/profile.php?id=61571233043872`, `x.com/wephoton`, `linkedin.com/company/wephoton`, `pinterest.com/wephoton`, `youtube.com/@wephoton`).
2. Create `wephoton-next/lib/faq.ts` exporting `FaqItem` and `faqs` (moved verbatim from `components/faq.tsx`) and update [faq.tsx](file:///home/srin/projects/we_photon/wephoton-next/components/faq.tsx) to import `faqs` from `@/lib/faq` and render `<JsonLd data={buildFaqPageJsonLd(faqs)} />`.
3. Create `wephoton-next/lib/structured-data.ts` with `serializeJsonLd`, `buildGlobalGraphJsonLd`, `buildServicesCatalogJsonLd`, `buildDawingoCollectionJsonLd`, and `buildFaqPageJsonLd`.
4. Create `wephoton-next/components/json-ld.tsx` rendering `<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />`.
5. Wire `<JsonLd data={buildGlobalGraphJsonLd()} />` into [layout.tsx](file:///home/srin/projects/we_photon/wephoton-next/app/layout.tsx#L43-L56) (keeping `import { SITE_URL } from "@/lib/site";` untouched), `<JsonLd data={buildServicesCatalogJsonLd()} />` into [page.tsx](file:///home/srin/projects/we_photon/wephoton-next/app/page.tsx), and `<JsonLd data={buildDawingoCollectionJsonLd()} />` into [dawingo/page.tsx](file:///home/srin/projects/we_photon/wephoton-next/app/dawingo/page.tsx).

- [ ] **Step 4: Type-check, build, and run the entire test suite**

Run (from `wephoton-next/`): `npx tsc --noEmit && npm test`
Expected: `tsc --noEmit` exits `0`; `npm test` runs `pretest` (`npm run build`) and passes all tests across `site-config.test.mjs`, `seo-files.test.mjs`, `security-headers.test.mjs`, `partner-images.test.mjs`, and `structured-data.test.mjs`.

- [ ] **Step 5: Commit**

```bash
git add wephoton-next/lib/site.ts wephoton-next/lib/faq.ts wephoton-next/lib/structured-data.ts wephoton-next/components/json-ld.tsx wephoton-next/components/faq.tsx wephoton-next/app/layout.tsx wephoton-next/app/page.tsx wephoton-next/app/dawingo/page.tsx wephoton-next/tests/structured-data.test.mjs
git commit -m "feat(seo): add XSS-safe JSON-LD structured data across pages"
```
