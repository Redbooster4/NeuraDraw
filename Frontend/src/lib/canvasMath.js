export const LOGICAL_WIDTH = 1600;
export const LOGICAL_HEIGHT = 1000;
export const BACKING_SCALE = 2;
export const BACKING_WIDTH = LOGICAL_WIDTH * BACKING_SCALE;
export const BACKING_HEIGHT = LOGICAL_HEIGHT * BACKING_SCALE;
export const LOGICAL_ASPECT = LOGICAL_WIDTH / LOGICAL_HEIGHT;
export const ROOM_CODE_LENGTH = 10;

export function computeLetterboxSize(containerWidth, containerHeight, aspect = LOGICAL_ASPECT) {
  const safeW = Math.max(1, containerWidth || 1);
  const safeH = Math.max(1, containerHeight || 1);

  if (safeW / safeH > aspect) {
    const height = safeH;
    const width = height * aspect;
    return { width: Math.max(1, Math.floor(width)), height: Math.max(1, Math.floor(height)) };
  }

  const width = safeW;
  const height = width / aspect;
  return { width: Math.max(1, Math.floor(width)), height: Math.max(1, Math.floor(height)) };
}

export function clientToLogical(clientX, clientY, rect, options = {}) {
  const { clamp = true } = options;
  const safeW = Math.max(1, rect?.width || 1);
  const safeH = Math.max(1, rect?.height || 1);
  const rawX = ((clientX - (rect?.left || 0)) / safeW) * LOGICAL_WIDTH;
  const rawY = ((clientY - (rect?.top || 0)) / safeH) * LOGICAL_HEIGHT;

  if (!clamp) {
    return { x: Math.round(rawX * 100) / 100, y: Math.round(rawY * 100) / 100 };
  }

  return {
    x: Math.round(Math.min(LOGICAL_WIDTH, Math.max(0, rawX)) * 100) / 100,
    y: Math.round(Math.min(LOGICAL_HEIGHT, Math.max(0, rawY)) * 100) / 100,
  };
}

export function logicalToClient(logicalX, logicalY, rect) {
  const safeW = rect?.width || LOGICAL_WIDTH;
  const safeH = rect?.height || LOGICAL_HEIGHT;
  return {
    x: (rect?.left || 0) + (logicalX / LOGICAL_WIDTH) * safeW,
    y: (rect?.top || 0) + (logicalY / LOGICAL_HEIGHT) * safeH,
  };
}

export function getDisplayScale(rect) {
  return Math.max(0.05, (rect?.width || LOGICAL_WIDTH) / LOGICAL_WIDTH);
}

// Deterministic 32-bit PRNG so spray dots render identically on every client.
export function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function nextStrokeSeed() {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] >>> 0;
  }
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

export function normalizeRoomCode(raw) {
  if (typeof raw !== "string") return "";
  return raw.toUpperCase().replace(/[^0-9A-F]/g, "").slice(0, ROOM_CODE_LENGTH);
}

export function isValidRoomCode(code) {
  return /^[0-9A-F]{10}$/.test(normalizeRoomCode(code));
}

export function computeSprayOffsets(brushSize, seed = 0) {
  const rand = mulberry32(seed >>> 0);
  const density = Math.max(6, Math.min(48, Math.round(brushSize * 1.15)));
  const maxRadius = Math.max(2, brushSize * 0.65);
  const dotRadius = Math.max(1, Math.min(2.6, brushSize * 0.08 + 0.8));
  const dots = [];

  for (let i = 0; i < density; i += 1) {
    const angle = rand() * Math.PI * 2;
    const distance = Math.sqrt(rand()) * maxRadius;
    dots.push({
      dx: Math.cos(angle) * distance,
      dy: Math.sin(angle) * distance,
      r: dotRadius * (0.65 + rand() * 0.6),
    });
  }

  return dots;
}

export function isUsablePrediction(prediction) {
  if (!prediction || typeof prediction.label !== "string") return false;
  const cleaned = prediction.label.replace(/_/g, " ").trim();
  if (!cleaned) return false;
  if (cleaned.toLowerCase() === "user doodle") return false;
  if (typeof prediction.score !== "number" || Number.isNaN(prediction.score)) return false;
  return true;
}

export function formatPrediction(prediction) {
  return {
    rawLabel: prediction.label,
    label: prediction.label.replace(/_/g, " ").trim(),
    confidence: Math.max(0, Math.min(100, Math.round(prediction.score * 100))),
    score: prediction.score,
  };
}
