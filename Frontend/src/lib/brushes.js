import { computeSprayOffsets } from "./canvasMath";

export const BRUSH_TYPES = [
  { id: "normal", label: "Marker", shortcut: "1" },
  { id: "spray", label: "Spray", shortcut: "2" },
  { id: "calligraphy", label: "Nib", shortcut: "3" },
  { id: "glow", label: "Glow", shortcut: "4" },
];

// Paint-pot swatches for the drawing canvas (any color is permitted on the sheet).
export const DEFAULT_PAINT_POTS = [
  { name: "Ink", value: "#1B1B1F" },
  { name: "Tomato", value: "#FF5A4E" },
  { name: "Tangerine", value: "#FF9F1C" },
  { name: "Sun", value: "#FFD23F" },
  { name: "Leaf", value: "#3CCB7F" },
  { name: "Ocean", value: "#1267D6" },
  { name: "Sky", value: "#7CCBFF" },
  { name: "Berry", value: "#D9468F" },
  { name: "Cocoa", value: "#7C4A2D" },
  { name: "Slate", value: "#64748B" },
];

export const MIN_BRUSH_SIZE = 1;
export const MAX_BRUSH_SIZE = 80;

export function applyBrushSegment(
  ctx,
  {
    brushType = "normal",
    prevPoint,
    currentPoint,
    brushSize = 8,
    color = "#1B1B1F",
    isEraser = false,
    seed = 0,
    backingScale = 2,
  }
) {
  if (!ctx || !currentPoint) return;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalCompositeOperation = isEraser ? "destination-out" : "source-over";
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  const from = prevPoint || currentPoint;
  const isTap = !prevPoint || (from.x === currentPoint.x && from.y === currentPoint.y);

  if (isEraser) {
    const radius = Math.max(1, brushSize / 2);
    if (isTap) {
      ctx.beginPath();
      ctx.arc(currentPoint.x, currentPoint.y, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.lineWidth = brushSize;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(currentPoint.x, currentPoint.y);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  switch (brushType) {
    case "spray": {
      const dots = computeSprayOffsets(brushSize, seed);
      for (let i = 0; i < dots.length; i += 1) {
        const dot = dots[i];
        ctx.beginPath();
        ctx.arc(currentPoint.x + dot.dx, currentPoint.y + dot.dy, dot.r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case "calligraphy": {
      const dx = currentPoint.x - from.x;
      const dy = currentPoint.y - from.y;
      const dist = Math.hypot(dx, dy);
      const width = Math.max(1.5, brushSize * (1 - Math.min(dist / 55, 0.78)));
      if (isTap) {
        ctx.save();
        ctx.translate(currentPoint.x, currentPoint.y);
        ctx.rotate(-Math.PI / 6);
        ctx.beginPath();
        ctx.ellipse(0, 0, width * 0.55, Math.max(1, width * 0.22), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(currentPoint.x, currentPoint.y);
        ctx.stroke();
      }
      break;
    }

    case "glow": {
      // shadowBlur operates in backing-store pixels, not logical canvas units.
      const scaledBlur = Math.min(brushSize * backingScale * 0.55, 64);
      const coreWidth = Math.max(1.5, brushSize * 0.55);
      ctx.shadowColor = color;
      ctx.shadowBlur = scaledBlur;
      if (isTap) {
        ctx.beginPath();
        ctx.arc(currentPoint.x, currentPoint.y, coreWidth / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.lineWidth = coreWidth;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(currentPoint.x, currentPoint.y);
        ctx.stroke();
      }
      break;
    }

    case "normal":
    default: {
      if (isTap) {
        ctx.beginPath();
        ctx.arc(currentPoint.x, currentPoint.y, Math.max(1, brushSize / 2), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.lineWidth = brushSize;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(currentPoint.x, currentPoint.y);
        ctx.stroke();
      }
      break;
    }
  }

  ctx.restore();
}

export function exportCanvasWithWhiteBg(canvas, format = "image/png") {
  if (!canvas) return null;
  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = canvas.width;
  exportCanvas.height = canvas.height;
  const ctx = exportCanvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
  ctx.drawImage(canvas, 0, 0);
  return exportCanvas.toDataURL(format, 1.0);
}

export function replayStrokesToContext(ctx, strokes, logicalWidth = 1600, logicalHeight = 1000, backingScale = 2) {
  if (!ctx) return;
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, logicalWidth, logicalHeight);
  ctx.restore();

  if (!Array.isArray(strokes)) return;
  for (let s = 0; s < strokes.length; s += 1) {
    const segs = strokes[s]?.segments;
    if (!Array.isArray(segs)) continue;
    for (let i = 0; i < segs.length; i += 1) {
      const seg = segs[i];
      if (!seg?.currentPoint) continue;
      applyBrushSegment(ctx, {
        brushType: seg.brushType,
        prevPoint: seg.prevPoint,
        currentPoint: seg.currentPoint,
        brushSize: seg.brushSize,
        color: seg.color,
        isEraser: seg.isEraser,
        seed: seg.seed ?? 0,
        backingScale,
      });
    }
  }
}
