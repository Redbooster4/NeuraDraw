const sharp = require("sharp");

// Leave room for base64 expansion, the data URL and Socket.IO framing on rejoin.
const MAX_BYTES = 3_500_000;
const MAX_PIXELS = 2048 * 2048;
const PNG_HEADER = Buffer.from("89504e470d0a1a0a", "hex");
const PNG_END = Buffer.from("0000000049454e44ae426082", "hex");

async function readSnapshot(input) {
  let bytes = input;
  let format = "png";
  // Older boards send a data URL. Keep the format strict before decoding it.
  if (typeof input === "string") {
    const prefix = /^data:image\/(png|jpeg);base64,/.exec(input);
    if (!prefix || input.length > 4 * Math.ceil(MAX_BYTES / 3) + prefix[0].length) return null;
    format = prefix[1];
    const encoded = input.slice(prefix[0].length);
    bytes = Buffer.from(encoded, "base64");
    if (bytes.toString("base64") !== encoded) return null;
  }
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > MAX_BYTES) return null;
  if (format === "png") {
    if (!bytes.subarray(0, 8).equals(PNG_HEADER) || !bytes.subarray(-12).equals(PNG_END)) return null;
  } else if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) {
    return null;
  }

  try {
    const image = sharp(bytes, { limitInputPixels: MAX_PIXELS });
    const meta = await image.metadata();
    if (meta.format !== format || meta.width > 4096 || meta.height > 4096 || meta.pages > 1) return null;
    return { bytes, format, image };
  } catch {
    return null;
  }
}

function snapshotUrl(snapshot) {
  if (!snapshot) return null;
  return `data:image/${snapshot.format};base64,${snapshot.bytes.toString("base64")}`;
}

module.exports = { readSnapshot, snapshotUrl };
