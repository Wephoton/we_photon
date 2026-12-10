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
    assert.ok(
      webpBuf.byteLength <= pngBuf.byteLength,
      `${slug}.webp (${webpBuf.byteLength} B) must not exceed ${slug}.png (${pngBuf.byteLength} B)`
    );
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
