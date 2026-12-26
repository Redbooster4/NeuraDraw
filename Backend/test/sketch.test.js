const { test } = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const { readSnapshot, snapshotUrl } = require("../src/sockets/snapshot");
const { classifySketch, prepareSketchImage } = require("../src/ai/sketch");

function board(width, height, background = "#00000000") {
  return sharp({ create: { width, height, channels: 4, background } });
}

async function rectangle(color, left = 110, top = 50) {
  const pixels = Buffer.alloc(801 * 281 * 4);
  for (let y = 0; y < 281; y++) {
    for (let x = 0; x < 801; x++) {
      if (x && y && x !== 800 && y !== 280) continue;
      pixels.set(color, (y * 801 + x) * 4);
    }
  }
  return board(1600, 600).composite([{
    input: pixels, raw: { width: 801, height: 281, channels: 4 }, left, top,
  }]).png().toBuffer();
}

test("thin ink survives downsampling and stays centered without stretching", async () => {
  const snapshot = await readSnapshot(await rectangle([0, 0, 0, 255]));
  const image = await prepareSketchImage(snapshot);
  assert.deepEqual([image.width, image.height, image.channels], [28, 28, 1]);
  const lit = [];
  image.data.forEach((value, i) => {
    if (value > 0) lit.push([i % 28, Math.floor(i / 28)]);
  });
  const xs = lit.map(([x]) => x);
  const ys = lit.map(([, y]) => y);
  assert.ok(lit.length > 70);
  assert.equal(Math.min(...xs) + Math.max(...xs), 27);
  assert.equal(Math.min(...ys) + Math.max(...ys), 27);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 2 * (Math.max(...ys) - Math.min(...ys)));
  assert.equal(image.data[14 * 28 + 14], 0);
  assert.equal(image.data[0], 0);
});

test("moving the drawing or switching from black to yellow leaves its shape unchanged", async () => {
  const black = await prepareSketchImage(await readSnapshot(await rectangle([0, 0, 0, 255])));
  const yellow = await prepareSketchImage(await readSnapshot(await rectangle([255, 255, 0, 255], 799, 319)));
  assert.deepEqual(yellow.data, black.data);
});

test("transparent, erased and white boards skip inference without loading a model", async () => {
  for (const color of ["#00000000", "#ff000000", "#ffffff"]) {
    const snapshot = await readSnapshot(await board(128, 72, color).png().toBuffer());
    assert.equal(await prepareSketchImage(snapshot), null);
    assert.deepEqual(await classifySketch(snapshot), []);
  }
});

test("binary PNG and legacy data URLs round-trip without modifying the room image", async () => {
  const png = await rectangle([0, 0, 255, 255]);
  const jpeg = await sharp(png).flatten({ background: "white" }).jpeg().toBuffer();
  for (const [format, bytes] of [["png", png], ["jpeg", jpeg]]) {
    const url = `data:image/${format};base64,${bytes.toString("base64")}`;
    const snapshot = await readSnapshot(url);
    assert.equal(snapshotUrl(snapshot), url);
    assert.ok((await prepareSketchImage(snapshot)).data.some(Boolean));
    if (format === "png") assert.equal(snapshotUrl(await readSnapshot(bytes)), url);
  }
});

test("invalid, mismatched, truncated and oversized snapshots are rejected", async () => {
  const png = await board(50, 30).png().toBuffer();
  for (const input of [
    null, {}, Buffer.alloc(0), Buffer.alloc(3_500_001), png.subarray(0, -5),
    "data:image/png;base64,not base64", "data:image/svg+xml;base64,PHN2Zy8+",
    "data:image/jpeg;base64," + png.toString("base64"),
    "data:image/png;base64," + png.toString("base64") + "!",
    await board(4097, 4).png().toBuffer(),
    await board(2049, 2048).png().toBuffer(),
  ]) {
    assert.equal(await readSnapshot(input), null);
  }
});
