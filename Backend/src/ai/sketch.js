const { availableParallelism } = require("node:os");
const path = require("node:path");
const {
  AutoImageProcessor,
  AutoModelForImageClassification,
  ImageClassificationPipeline,
  RawImage,
} = require("@huggingface/transformers");

const MODEL_ID = process.env.HF_MODEL || "Xenova/quickdraw-mobilevit-small";
const IMAGE_SIZE = 28;
const PADDING = 2;
const SAMPLES = 4;
const GRID_SIZE = IMAGE_SIZE * SAMPLES;
let classifierPromise;

async function loadClassifier() {
  // The generic pipeline probes for a tokenizer online even with cached weights.
  // QuickDraw only needs its image processor, model config and ONNX file.
  const options = {
    cache_dir: path.resolve(__dirname, "../..", process.env.HF_HOME || ".cache/huggingface"),
  };
  const [processor, model] = await Promise.all([
    AutoImageProcessor.from_pretrained(MODEL_ID, options),
    AutoModelForImageClassification.from_pretrained(MODEL_ID, {
      ...options,
      dtype: "fp32",
      session_options: { intraOpNumThreads: Math.min(4, availableParallelism()) },
    }),
  ]);
  return new ImageClassificationPipeline({ task: "image-classification", model, processor });
}

function getClassifier() {
  if (!classifierPromise) {
    classifierPromise = loadClassifier().catch((error) => {
      classifierPromise = null;
      throw error;
    });
  }
  return classifierPromise;
}

function findInk(rgb, width, height, threshold) {
  let left = width, top = height, right = -1, bottom = -1;
  let area = 0, runs = 0;
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const c = i * 3;
      // Distance from white in the strongest channel keeps yellow and other bright ink.
      if (255 - Math.min(rgb[c], rgb[c + 1], rgb[c + 2]) < threshold) continue;
      mask[i] = 1;
      area++;
      if (x === 0 || !mask[i - 1]) runs++;
      if (y === 0 || !mask[i - width]) runs++;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left) return null;
  // Area divided by horizontal and vertical run counts estimates stroke width.
  return { mask, left, top, width: right - left + 1, height: bottom - top + 1, thickness: area / runs };
}

function rasterize(ink, stride) {
  const { mask, left, top, width, height } = ink;
  const scale = (IMAGE_SIZE - 2 * PADDING) * SAMPLES / Math.max(width, height);
  const dx = (GRID_SIZE - width * scale) / 2;
  const dy = (GRID_SIZE - height * scale) / 2;

  // Project entire ink runs onto a fixed grid. Sampling only 28 pixel centers
  // can miss every stroke on a large board. Widen thin strokes to about one
  // output pixel, leaving already thick strokes alone so gaps stay open.
  const radius = Math.max(0, Math.round((SAMPLES - ink.thickness * scale) / 2));
  const grid = new Uint8Array(GRID_SIZE * GRID_SIZE);
  for (let y = 0; y < height; y++) {
    const row = (top + y) * stride + left;
    const firstRow = Math.floor(dy + y * scale) - radius;
    const lastRow = Math.ceil(dy + (y + 1) * scale) + radius;
    for (let x = 0; x < width;) {
      if (!mask[row + x]) {
        x++;
        continue;
      }
      const start = Math.floor(dx + x * scale) - radius;
      while (x < width && mask[row + x]) x++;
      const end = Math.ceil(dx + x * scale) + radius;
      for (let j = firstRow; j < lastRow; j++) {
        grid.fill(1, j * GRID_SIZE + start, j * GRID_SIZE + end);
      }
    }
  }

  // Average the subpixels to get antialiased white strokes on black.
  const pixels = new Uint8ClampedArray(IMAGE_SIZE * IMAGE_SIZE);
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const i = Math.floor(y / SAMPLES) * IMAGE_SIZE + Math.floor(x / SAMPLES);
      pixels[i] += grid[y * GRID_SIZE + x];
    }
  }
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = pixels[i] * 255 / (SAMPLES * SAMPLES);
  }
  return new RawImage(pixels, IMAGE_SIZE, IMAGE_SIZE, 1);
}

async function prepareSketchImage({ image, format }) {
  const { data, info } = await image
    .flatten({ background: "white" })
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });

  const ink = findInk(data, info.width, info.height, format === "jpeg" ? 25 : 12);
  return ink ? rasterize(ink, info.width) : null;
}

async function classifySketch(snapshot) {
  const image = await prepareSketchImage(snapshot);
  if (!image) return [];
  const classifier = await getClassifier();
  const raw = await classifier(image, { top_k: 3 });
  const list = Array.isArray(raw) ? raw : [];
  const predictions = list
    .filter(
      (item) =>
        typeof item?.label === "string" &&
        Number.isFinite(item.score) &&
        item.score >= 0 &&
        item.score <= 1
    )
    .slice(0, 3)
    .map(({ label, score }) => ({ label, score }));

  if (predictions.length === 0) {
    throw new Error("Invalid image classifier output");
  }
  return predictions;
}

module.exports = { prepareSketchImage, classifySketch };
