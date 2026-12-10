# Sitemap & Robots.txt Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Sitemaps 0.9–compliant `sitemap.xml` and RFC 9309–compliant, security-hardened `robots.txt` to the `wephoton-next` static export build and sync the generated files to the repository root.

**Architecture:** Centralize the canonical site origin (`https://wephoton.in`) in `wephoton-next/lib/site.ts` and reuse it across `app/layout.tsx`, `app/sitemap.ts`, and `app/robots.ts`. Both metadata route handlers export `dynamic = "force-static"` so `next build` (`output: "export"`) emits static `out/sitemap.xml` and `out/robots.txt` without any runtime input or header-injection surface.

**Architecture Diagram:**

```mermaid
graph TD
    A["wephoton-next/lib/site.ts (SITE_URL)"] --> B["app/layout.tsx (metadataBase & openGraph.url)"]
    A --> C["app/sitemap.ts (force-static)"]
    A --> D["app/robots.ts (force-static)"]
    C --> E["out/sitemap.xml"]
    D --> F["out/robots.txt"]
    E --> G["./sitemap.xml (repo root)"]
    F --> H["./robots.txt (repo root)"]
```

**Tech Stack:** Next.js `16.2.10` (App Router, `output: "export"`), TypeScript `5`, Node.js `v24.22.2` built-in test runner (`node:test`, `node:assert/strict`).

**Spec:** [2026-12-10-sitemap-robots-design.md](file:///home/srin/projects/we_photon/docs/superpowers/specs/2026-12-10-sitemap-robots-design.md)

## Global Constraints

- `wephoton-next` uses `output: "export"` in [next.config.ts](file:///home/srin/projects/we_photon/wephoton-next/next.config.ts); `app/sitemap.ts` and `app/robots.ts` MUST export `export const dynamic = "force-static"`.
- Canonical origin MUST be `https://wephoton.in` (single constant in `wephoton-next/lib/site.ts`; never derived from runtime headers or untrusted env vars).
- `trailingSlash` is unset in `next.config.ts`; route URLs MUST have no trailing slash (`https://wephoton.in`, `https://wephoton.in/dawingo`, `https://wephoton.in/contact`, `https://wephoton.in/policies/privacy`, `https://wephoton.in/policies/terms`, `https://wephoton.in/policies/payments-refunds`).
- `sitemap.xml` MUST NOT include `/404`, `/_not-found`, `#` fragments, RSC `.txt` payloads, or cross-domain `dawingo.run.place` URLs.
- `robots.txt` MUST follow RFC 9309 (`User-Agent: *`, `Allow: /`, `Sitemap: https://wephoton.in/sitemap.xml`) with zero `Disallow` paths (no reconnaissance leakage, and `/_next/static/` remains crawlable) and zero non-standard `Host` or `Crawl-delay` directives.
- Preserve existing uncommitted edits in [contact/page.tsx](file:///home/srin/projects/we_photon/wephoton-next/app/contact/page.tsx), [footer.tsx](file:///home/srin/projects/we_photon/wephoton-next/components/footer.tsx), and [.gitignore](file:///home/srin/projects/we_photon/.gitignore) without reverting them.

## Review Focus

- **Route drift on future pages:** Adding a new `app/<route>/page.tsx` without updating `app/sitemap.ts` silently drops it from search indexing — pinned by a 1-to-1 route parity check in `tests/seo-files.test.mjs`.
- **Static export failure or missing output:** Omitting `export const dynamic = "force-static"` breaks or skips emitting `out/sitemap.xml` and `out/robots.txt` under `output: "export"` — pinned by build output existence and export checks.
- **Canonical URL / trailing-slash mismatch:** Mixing `https://wephoton.in/` vs `https://wephoton.in` or `/contact/` vs `/contact` creates duplicate URLs — pinned by regex/URL normalization assertions in `tests/seo-files.test.mjs`.
- **Security & rendering regressions in `robots.txt`:** Accidentally adding `Disallow: /_next/` breaks Googlebot CSS/JS rendering, while `Disallow: /admin` leaks reconnaissance paths — pinned by asserting zero `Disallow:` lines.
- **Root static export drift:** Building `wephoton-next/out/` without syncing `sitemap.xml` and `robots.txt` to the repository root leaves production without the new files — pinned by byte-for-byte parity verification in Task 3.

---

### Task 1: Centralize Canonical Origin (`SITE_URL`)

**Files:**
- Create: `wephoton-next/lib/site.ts`
- Modify: [layout.tsx](file:///home/srin/projects/we_photon/wephoton-next/app/layout.tsx#L1-L41)
- Test: `wephoton-next/tests/site-config.test.mjs`

**Interfaces:**
- Produces: `export const SITE_URL: "https://wephoton.in"` in `wephoton-next/lib/site.ts`

- [ ] **Step 1: Write the failing test**

Create `wephoton-next/tests/site-config.test.mjs`:

```js
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("SITE_URL is canonical HTTPS origin without trailing slash", async () => {
  const { SITE_URL } = await import("../lib/site.ts");
  assert.equal(SITE_URL, "https://wephoton.in");
  assert.ok(SITE_URL.startsWith("https://"));
  assert.ok(!SITE_URL.endsWith("/"));
});

test("app/layout.tsx imports and uses SITE_URL for metadataBase and openGraph.url", async () => {
  const layoutSource = await fs.readFile(path.join(rootDir, "app/layout.tsx"), "utf8");
  assert.match(layoutSource, /import\s+\{\s*SITE_URL\s*\}\s+from\s+["']@\/lib\/site["']/);
  assert.match(layoutSource, /metadataBase:\s*new URL\(SITE_URL\)/);
  assert.match(layoutSource, /url:\s*SITE_URL/);
  assert.doesNotMatch(layoutSource, /https:\/\/wephoton\.in/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `wephoton-next/`): `node --test tests/site-config.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `../lib/site.ts`.

- [ ] **Step 3: Implement `SITE_URL` in `wephoton-next/lib/site.ts` and wire it into `app/layout.tsx`**

Create `wephoton-next/lib/site.ts`:

```ts
export const SITE_URL = "https://wephoton.in" as const;
```

Update [layout.tsx](file:///home/srin/projects/we_photon/wephoton-next/app/layout.tsx#L1-L41):

```diff
 import type { Metadata } from "next";
 import { Inter, Space_Grotesk } from "next/font/google";
+import { SITE_URL } from "@/lib/site";
 import "./globals.css";
 
 const spaceGrotesk = Space_Grotesk({
@@ -15,7 +16,7 @@
 });
 
 export const metadata: Metadata = {
-  metadataBase: new URL("https://wephoton.in"),
+  metadataBase: new URL(SITE_URL),
   title: {
     default: "Wephoton · Software & Mobile App Development",
     template: "%s | Wephoton",
@@ -34,7 +35,7 @@
     title: "Wephoton · Software & Mobile App Development",
     description:
       "Enterprise software, mobile applications, and the Dawingo Multiverse.",
-    url: "https://wephoton.in",
+    url: SITE_URL,
     siteName: "Wephoton",
     type: "website",
   },
```

- [ ] **Step 4: Run tests and TypeScript check to verify they pass**

Run (from `wephoton-next/`): `node --test tests/site-config.test.mjs && npx tsc --noEmit`
Expected: PASS (2 passing tests, 0 TypeScript errors).

- [ ] **Step 5: Commit**

```bash
git add wephoton-next/lib/site.ts wephoton-next/app/layout.tsx wephoton-next/tests/site-config.test.mjs
git commit -m "refactor: centralize canonical SITE_URL in lib/site"
```

---

### Task 2: Add `app/sitemap.ts` and `app/robots.ts` and Verify Static Export Output

**Files:**
- Create: `wephoton-next/app/sitemap.ts`
- Create: `wephoton-next/app/robots.ts`
- Create: `wephoton-next/tests/seo-files.test.mjs`
- Modify: [package.json](file:///home/srin/projects/we_photon/wephoton-next/package.json#L5-L9)

**Interfaces:**
- Consumes: `SITE_URL` from `@/lib/site`
- Produces:
  - `export const dynamic = "force-static"` and `export default function sitemap(): MetadataRoute.Sitemap` in `wephoton-next/app/sitemap.ts`
  - `export const dynamic = "force-static"` and `export default function robots(): MetadataRoute.Robots` in `wephoton-next/app/robots.ts`

- [ ] **Step 1: Write the failing test**

Create `wephoton-next/tests/seo-files.test.mjs` covering source static-export config, Sitemaps 0.9 XML validity, 1-to-1 route parity against `app/**/page.tsx`, security exclusions, and RFC 9309 `robots.txt` compliance:

```js
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = path.join(rootDir, "app");
const outDir = path.join(rootDir, "out");

async function discoverAppRoutes(dir, prefix = "") {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const routes = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      routes.push(...(await discoverAppRoutes(path.join(dir, entry.name), `${prefix}/${entry.name}`)));
    } else if (entry.isFile() && entry.name === "page.tsx") {
      routes.push(prefix || "");
    }
  }
  return routes.sort();
}

test("sitemap.ts and robots.ts declare force-static and use SITE_URL", async () => {
  for (const file of ["sitemap.ts", "robots.ts"]) {
    const source = await fs.readFile(path.join(appDir, file), "utf8");
    assert.match(source, /export\s+const\s+dynamic\s*=\s*["']force-static["']/);
    assert.match(source, /import\s+\{\s*SITE_URL\s*\}\s+from\s+["']@\/lib\/site["']/);
  }
});

test("out/sitemap.xml conforms to Sitemaps 0.9 and matches all app routes", async () => {
  const xml = await fs.readFile(path.join(outDir, "sitemap.xml"), "utf8");
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.match(xml, /<urlset\s+xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.ok(xml.trimEnd().endsWith("</urlset>"));

  const urlBlocks = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
  const expectedRoutes = await discoverAppRoutes(appDir);
  const expectedUrls = expectedRoutes.map((route) => `https://wephoton.in${route}`).sort();

  const locs = urlBlocks.map((block) => {
    const match = block.match(/<loc>([^<]+)<\/loc>/);
    assert.ok(match, "Every <url> block must contain a <loc>");
    return match[1];
  });

  assert.equal(new Set(locs).size, locs.length, "Sitemap must not contain duplicate URLs");
  assert.deepEqual([...locs].sort(), expectedUrls);

  for (const block of urlBlocks) {
    const loc = block.match(/<loc>([^<]+)<\/loc>/)[1];
    assert.ok(loc.startsWith("https://wephoton.in"), `Cross-domain or non-HTTPS URL: ${loc}`);
    assert.ok(!/[&<>"'#]/.test(loc), `Unsafe or fragment character in loc: ${loc}`);
    assert.ok(!/\/(404|_not-found)(\/|$)|\.txt$/.test(loc), `Excluded path in loc: ${loc}`);
    if (loc !== "https://wephoton.in") {
      assert.ok(!loc.endsWith("/"), `Unexpected trailing slash in loc: ${loc}`);
    }

    const lastmod = block.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
    assert.ok(lastmod, `Missing <lastmod> for ${loc}`);
    assert.ok(!Number.isNaN(Date.parse(lastmod)), `Invalid ISO 8601 <lastmod> for ${loc}: ${lastmod}`);

    const changefreq = block.match(/<changefreq>([^<]+)<\/changefreq>/)?.[1];
    assert.ok(
      ["always", "hourly", "daily", "weekly", "monthly", "yearly", "never"].includes(changefreq),
      `Invalid <changefreq> for ${loc}: ${changefreq}`
    );

    const priorityStr = block.match(/<priority>([^<]+)<\/priority>/)?.[1];
    const priority = Number(priorityStr);
    assert.ok(!Number.isNaN(priority) && priority >= 0 && priority <= 1, `Invalid <priority> for ${loc}: ${priorityStr}`);
  }
});

test("out/robots.txt conforms to RFC 9309 and avoids reconnaissance leakage", async () => {
  const robots = await fs.readFile(path.join(outDir, "robots.txt"), "utf8");
  assert.ok(Buffer.byteLength(robots, "utf8") < 500 * 1024);
  assert.doesNotMatch(robots, /<html|<body|<!doctype/i);
  assert.match(robots, /^User-Agent:\s*\*$/m);
  assert.match(robots, /^Allow:\s*\/$/m);
  assert.match(robots, /^Sitemap:\s*https:\/\/wephoton\.in\/sitemap\.xml$/m);
  assert.doesNotMatch(robots, /^Disallow:/im);
  assert.doesNotMatch(robots, /^Host:/im);
  assert.doesNotMatch(robots, /^Crawl-delay:/im);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `wephoton-next/`): `node --test tests/seo-files.test.mjs`
Expected: FAIL (`ENOENT` on `app/sitemap.ts`, `out/sitemap.xml`, `out/robots.txt`).

- [ ] **Step 3: Implement `app/sitemap.ts`, `app/robots.ts`, and add `"test"` script to `package.json`**

Create `wephoton-next/app/sitemap.ts`:
- `export const dynamic = "force-static";`
- Export a typed route table for the 6 canonical routes using `SITE_URL` from `@/lib/site` and `new Date()` for build-time `lastModified`:
  - `""` -> `changeFrequency: "weekly"`, `priority: 1.0`
  - `"/dawingo"` -> `changeFrequency: "weekly"`, `priority: 0.9`
  - `"/contact"` -> `changeFrequency: "monthly"`, `priority: 0.8`
  - `"/policies/privacy"` -> `changeFrequency: "yearly"`, `priority: 0.3`
  - `"/policies/terms"` -> `changeFrequency: "yearly"`, `priority: 0.3`
  - `"/policies/payments-refunds"` -> `changeFrequency: "yearly"`, `priority: 0.3`

Create `wephoton-next/app/robots.ts`:
- `export const dynamic = "force-static";`
- `export default function robots(): MetadataRoute.Robots` returning:
  - `rules: { userAgent: "*", allow: "/" }`
  - `sitemap: `${SITE_URL}/sitemap.xml``

Update [package.json](file:///home/srin/projects/we_photon/wephoton-next/package.json#L5-L9):

```diff
   "scripts": {
     "dev": "next dev",
     "build": "next build",
-    "start": "next start"
+    "start": "next start",
+    "test": "node --test tests/*.test.mjs"
   },
```

- [ ] **Step 4: Type-check, build static export, and run full test suite**

Run (from `wephoton-next/`): `npx tsc --noEmit && npm run build && npm test`
Expected:
- `tsc --noEmit` exits 0
- `npm run build` outputs `/sitemap.xml` and `/robots.txt` into `wephoton-next/out/`
- `npm test` passes all tests in `tests/site-config.test.mjs` and `tests/seo-files.test.mjs`

- [ ] **Step 5: Commit**

```bash
git add wephoton-next/app/sitemap.ts wephoton-next/app/robots.ts wephoton-next/tests/seo-files.test.mjs wephoton-next/package.json
git commit -m "feat: add static sitemap.xml and robots.txt metadata routes"
```

---

### Task 3: Sync Built Export to Repository Root and Verify End-to-End

**Files:**
- Create/Update at repo root: `./sitemap.xml`, `./robots.txt` (and refreshed static export files from `wephoton-next/out/`)

**Interfaces:**
- Consumes: `wephoton-next/out/sitemap.xml` and `wephoton-next/out/robots.txt` produced in Task 2

- [ ] **Step 1: Inspect `wephoton-next/out/sitemap.xml` and `wephoton-next/out/robots.txt`**

Run: `cat wephoton-next/out/robots.txt && echo "---" && cat wephoton-next/out/sitemap.xml`
Expected: Clean RFC 9309 `robots.txt` and Sitemaps 0.9 `sitemap.xml` with all 6 `https://wephoton.in` URLs.

- [ ] **Step 2: Copy `wephoton-next/out/` to repository root**

Run: `cp -r wephoton-next/out/* .`
Expected: `./sitemap.xml` and `./robots.txt` (plus refreshed static assets) exist at repository root without touching `.gitignore` or `.nojekyll`.

- [ ] **Step 3: Verify root files match `wephoton-next/out/` byte-for-byte and re-run checks**

Run: `cmp -s wephoton-next/out/sitemap.xml sitemap.xml && cmp -s wephoton-next/out/robots.txt robots.txt && npm --prefix wephoton-next test`
Expected: Exit code 0 (`cmp -s` confirms exact match; all tests pass).

- [ ] **Step 4: Stage and review git status before final commit**

Run: `git status`
Expected: Cleanly staged/visible diff with `sitemap.xml`, `robots.txt`, and rebuilt static export files; confirm with user before committing any pre-existing uncommitted work in `contact/page.tsx` and `footer.tsx` if kept together.
