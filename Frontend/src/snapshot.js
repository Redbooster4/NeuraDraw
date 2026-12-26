// Keep the board within the backend's decoded pixel and encoded byte limits.
const MAX_EDGE = 2048;
const MAX_BYTES = 3_500_000;

function resizeCanvas(source, scale) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function encodeSnapshot(canvas) {
  const edge = Math.max(canvas.width, canvas.height);
  let source = edge > MAX_EDGE ? resizeCanvas(canvas, MAX_EDGE / edge) : canvas;
  // PNG preserves the ink's alpha. Socket.IO transports the bytes directly.
  for (;;) {
    const blob = await new Promise((resolve) => source.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("The browser could not encode the whiteboard.");
    if (blob.size <= MAX_BYTES) return blob.arrayBuffer();
    if (Math.max(source.width, source.height) <= 512) {
      throw new Error("The whiteboard snapshot is too large.");
    }
    source = resizeCanvas(source, 0.5);
  }
}
