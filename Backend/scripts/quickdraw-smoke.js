// Opt in separately from the offline unit suite. First use downloads the model.
require("dotenv").config({ path: require("node:path").resolve(__dirname, "../.env"), quiet: true });
const { test } = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const { readSnapshot } = require("../src/sockets/snapshot");
const { classifySketch } = require("../src/ai/sketch");

const sketches = [
  ["square", "#000000", 6, "M300 110 h300 v300 h-300 Z"],
  ["triangle", "#ffff00", 1, "M420 80 L580 360 L260 360 Z"],
  ["circle", "#aabbcc", 16, "M620 210 a150 150 0 1 1 -300 0 a150 150 0 1 1 300 0"],
];

for (const [label, color, width, path] of sketches) {
  test(`QuickDraw recognizes a ${width}px ${label} on a transparent board`, async () => {
    const svg = `<svg width="1200" height="510">
      <path d="${path}" fill="none" stroke="${color}" stroke-width="${width}"/>
    </svg>`;
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    const [top] = await classifySketch(await readSnapshot(png));
    assert.equal(top.label, label);
    assert.ok(top.score > 0 && top.score <= 1);
  });
}
