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
