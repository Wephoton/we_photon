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

test("next.config.ts disables X-Powered-By header", async () => {
  const nextConfigSource = await fs.readFile(path.join(rootDir, "next.config.ts"), "utf8");
  assert.match(nextConfigSource, /poweredByHeader:\s*false/);
});
