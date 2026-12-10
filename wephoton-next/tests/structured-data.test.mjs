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
