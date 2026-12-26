// Client-side QuickDraw MobileViT classifier inside a dedicated Web Worker.
// Runs entirely in the browser (WASM/WebGPU) so zero server RAM is consumed.

let classifierPromise = null;
const MODEL_ID = "Xenova/quickdraw-mobilevit-small";
const IMAGE_SIZE = 28;
const PADDING = 2;
const SAMPLES = 4;
const GRID_SIZE = IMAGE_SIZE * SAMPLES;

async function getClassifier(onProgress) {
  if (!classifierPromise) {
    classifierPromise = (async () => {
      const {
        AutoImageProcessor,
        AutoModelForImageClassification,
        ImageClassificationPipeline,
        env,
      } = await import("@huggingface/transformers");

      env.allowLocalModels = false;
      env.useBrowserCache = true;

      const options = {
        progress_callback: (info) => {
          if (info?.status === "progress" && typeof info.progress === "number") {
            onProgress?.(Math.round(info.progress));
          }
        },
      };

      const [processor, model] = await Promise.all([
        AutoImageProcessor.from_pretrained(MODEL_ID, options),
        AutoModelForImageClassification.from_pretrained(MODEL_ID, {
          ...options,
          dtype: "fp32",
        }),
      ]);

      return {
        pipeline: new ImageClassificationPipeline({
          task: "image-classification",
          model,
          processor,
        }),
      };
    })().catch((err) => {
      classifierPromise = null;
      throw err;
    });
  }
  return classifierPromise;
}

function findInk(rgba, width, height) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  let area = 0;
  let runs = 0;
  const mask = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const c = i * 4;
      const alpha = rgba[c + 3] / 255;
      // Composite against white background so bright yellow/colored strokes remain visible.
      const r = rgba[c] * alpha + 255 * (1 - alpha);
      const g = rgba[c + 1] * alpha + 255 * (1 - alpha);
      const b = rgba[c + 2] * alpha + 255 * (1 - alpha);
      if (255 - Math.min(r, g, b) < 12) continue;

      mask[i] = 1;
      area += 1;
      if (x === 0 || !mask[i - 1]) runs += 1;
      if (y === 0 || !mask[i - width]) runs += 1;
      if (x < left) left = x;
      if (y < top) top = y;
      if (x > right) right = x;
      if (y > bottom) bottom = y;
    }
  }

  if (right < left || runs === 0) return null;
  return {
    mask,
    left,
    top,
    width: right - left + 1,
    height: bottom - top + 1,
    thickness: area / runs,
  };
}

function rasterize(ink, stride) {
  const { mask, left, top, width, height } = ink;
  const scale = ((IMAGE_SIZE - 2 * PADDING) * SAMPLES) / Math.max(width, height);
  const dx = (GRID_SIZE - width * scale) / 2;
  const dy = (GRID_SIZE - height * scale) / 2;
  const radius = Math.max(0, Math.round((SAMPLES - ink.thickness * scale) / 2));
  const grid = new Uint8Array(GRID_SIZE * GRID_SIZE);

  for (let y = 0; y < height; y++) {
    const row = (top + y) * stride + left;
    const firstRow = Math.max(0, Math.floor(dy + y * scale) - radius);
    const lastRow = Math.min(GRID_SIZE, Math.ceil(dy + (y + 1) * scale) + radius);
    for (let x = 0; x < width; ) {
      if (!mask[row + x]) {
        x += 1;
        continue;
      }
      const start = Math.max(0, Math.floor(dx + x * scale) - radius);
      while (x < width && mask[row + x]) x += 1;
      const end = Math.min(GRID_SIZE, Math.ceil(dx + x * scale) + radius);
      for (let j = firstRow; j < lastRow; j++) {
        grid.fill(1, j * GRID_SIZE + start, j * GRID_SIZE + end);
      }
    }
  }

  const pixels = new Uint8ClampedArray(IMAGE_SIZE * IMAGE_SIZE);
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const idx = Math.floor(y / SAMPLES) * IMAGE_SIZE + Math.floor(x / SAMPLES);
      pixels[idx] += grid[y * GRID_SIZE + x];
    }
  }
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = Math.round((pixels[i] * 255) / (SAMPLES * SAMPLES));
  }
  return pixels;
}

self.onmessage = async (event) => {
  const { type, requestId, rgba, width, height } = event.data || {};

  if (type === "warmup") {
    try {
      self.postMessage({ type: "status", status: "loading", progress: 0 });
      await getClassifier((progress) => {
        self.postMessage({ type: "status", status: "loading", progress });
      });
      self.postMessage({ type: "status", status: "ready", progress: 100 });
    } catch (error) {
      self.postMessage({
        type: "status",
        status: "error",
        error: error?.message || "Could not load local AI model.",
      });
    }
    return;
  }

  if (type === "classify") {
    try {
      const ink = findInk(new Uint8ClampedArray(rgba), width, height);
      if (!ink) {
        self.postMessage({ type: "result", requestId, predictions: [] });
        return;
      }
      const gray = rasterize(ink, width);
      const { pipeline } = await getClassifier((progress) => {
        self.postMessage({ type: "status", status: "loading", progress });
      });
      self.postMessage({ type: "status", status: "ready", progress: 100 });

      const { RawImage } = await import("@huggingface/transformers");
      const image = new RawImage(gray, IMAGE_SIZE, IMAGE_SIZE, 1);
      const raw = await pipeline(image, { top_k: 3 });
      const predictions = (Array.isArray(raw) ? raw : [])
        .filter((item) => typeof item?.label === "string" && Number.isFinite(item.score))
        .slice(0, 3)
        .map(({ label, score }) => ({ label, score }));

      self.postMessage({ type: "result", requestId, predictions });
    } catch (error) {
      self.postMessage({
        type: "result",
        requestId,
        predictions: [],
        error: error?.message || "Local AI classification failed.",
      });
    }
  }
};
