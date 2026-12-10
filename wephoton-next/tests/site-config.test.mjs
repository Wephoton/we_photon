import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function loadTsModule(relPath) {
  const source = await fs.readFile(path.join(rootDir, relPath), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const dataUrl = `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
  return import(dataUrl);
}

test("SITE_URL is canonical HTTPS origin without trailing slash", async () => {
  const { SITE_URL } = await loadTsModule("lib/site.ts");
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
