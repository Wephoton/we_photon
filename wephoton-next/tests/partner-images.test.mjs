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

test("components/partners.tsx renders <picture> with WebP source, PNG fallback, async decoding, and eager marquee loading", async () => {
  const source = await fs.readFile(path.join(rootDir, "components/partners.tsx"), "utf8");
  assert.match(source, /<picture>/);
  assert.match(source, /type="image\/webp"/);
  assert.match(source, /decoding="async"/);
  assert.doesNotMatch(source, /loading="lazy"/);
  assert.match(source, /width=\{144\}/);
  assert.match(source, /height=\{144\}/);
});

test("brand UI logos are resized and served as WebP + compressed PNG via <picture>", async () => {
  const brandDir = path.join(rootDir, "public/brand");
  const expectedBrand = [
    { slug: "wephoton-logo", width: 380, height: 101, maxWebp: 30 * 1024, maxPng: 40 * 1024 },
    { slug: "dawingo-resto-v2", width: 760, height: 232, maxWebp: 45 * 1024, maxPng: 55 * 1024 },
    { slug: "dawingo-radiowaves", width: 560, height: 178, maxWebp: 40 * 1024, maxPng: 50 * 1024 },
  ];

  for (const { slug, width, height, maxWebp, maxPng } of expectedBrand) {
    const pngBuf = await fs.readFile(path.join(brandDir, `${slug}.png`));
    assert.deepEqual(parsePngDimensions(pngBuf), { width, height }, `${slug}.png dimensions must be ${width}x${height}`);
    assert.ok(pngBuf.byteLength <= maxPng, `${slug}.png exceeds ${maxPng} B (${pngBuf.byteLength} B)`);

    const webpBuf = await fs.readFile(path.join(brandDir, `${slug}.webp`));
    assert.deepEqual(parseWebpDimensions(webpBuf), { width, height }, `${slug}.webp dimensions must be ${width}x${height}`);
    assert.ok(webpBuf.byteLength <= maxWebp, `${slug}.webp exceeds ${maxWebp} B (${webpBuf.byteLength} B)`);
    assert.ok(
      webpBuf.byteLength <= pngBuf.byteLength,
      `${slug}.webp (${webpBuf.byteLength} B) must not exceed ${slug}.png (${pngBuf.byteLength} B)`
    );
  }

  for (const comp of ["components/navbar.tsx", "components/footer.tsx", "components/dawingo-teaser.tsx", "components/dawingo.tsx"]) {
    const source = await fs.readFile(path.join(rootDir, comp), "utf8");
    assert.match(source, /<picture[\s>]/, `${comp} should render brand logos via <picture>`);
    assert.match(source, /type="image\/webp"/, `${comp} should include WebP <source>`);
  }
});
