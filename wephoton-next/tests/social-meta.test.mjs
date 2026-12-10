import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(rootDir, "out");

function parsePngDimensions(buf) {
  assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", "Invalid PNG signature");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

test("public/brand/social-share.png exists at 1200x630 within 200 KB", async () => {
  const buf = await fs.readFile(path.join(rootDir, "public/brand/social-share.png"));
  assert.deepEqual(parsePngDimensions(buf), { width: 1200, height: 630 });
  assert.ok(buf.byteLength <= 200 * 1024, `social-share.png exceeds 200 KB (${buf.byteLength} B)`);
});

test("built HTML pages emit Twitter summary_large_image and Open Graph social share tags", async () => {
  for (const file of ["index.html", "dawingo.html", "contact.html"]) {
    const html = await fs.readFile(path.join(outDir, file), "utf8");
    assert.match(html, /<meta\s+name="twitter:card"\s+content="summary_large_image"\s*\/>/);
    assert.match(
      html,
      /<meta\s+name="twitter:image"\s+content="https:\/\/wephoton\.in\/brand\/social-share\.png"\s*\/>/
    );
    assert.match(
      html,
      /<meta\s+property="og:image"\s+content="https:\/\/wephoton\.in\/brand\/social-share\.png"\s*\/>/
    );
    assert.match(html, /<meta\s+property="og:image:width"\s+content="1200"\s*\/>/);
    assert.match(html, /<meta\s+property="og:image:height"\s+content="630"\s*\/>/);
  }
});
