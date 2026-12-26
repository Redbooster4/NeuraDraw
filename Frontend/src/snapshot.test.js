import { afterEach, expect, test, vi } from "vitest";
import { encodeSnapshot } from "./snapshot";

function canvas(width, height, blob) {
  const ctx = { drawImage: vi.fn() };
  return {
    width, height,
    getContext: () => ctx,
    toBlob: vi.fn((done) => done(blob)),
  };
}

afterEach(() => vi.unstubAllGlobals());

test("an ordinary board is encoded once as PNG and sent as binary", async () => {
  const bytes = new Uint8Array([137, 80, 78, 71]);
  const source = canvas(800, 400, new Blob([bytes]));
  const result = await encodeSnapshot(source);
  expect(result).toBeInstanceOf(ArrayBuffer);
  expect(new Uint8Array(result)).toEqual(bytes);
  expect(source.toBlob).toHaveBeenCalledExactlyOnceWith(expect.any(Function), "image/png");
});

test("high-DPI snapshots keep their aspect ratio and retry if still too large", async () => {
  const source = canvas(4096, 1800);
  const first = canvas(0, 0, { size: 3_500_001 });
  const second = canvas(0, 0, new Blob(["small"]));
  vi.stubGlobal("document", {
    createElement: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second),
  });
  const result = await encodeSnapshot(source);
  expect(result.byteLength).toBe(5);
  expect(first.getContext().drawImage).toHaveBeenCalledWith(source, 0, 0, 2048, 900);
  expect(second.getContext().drawImage).toHaveBeenCalledWith(first, 0, 0, 1024, 450);
  expect([source.width, source.height]).toEqual([4096, 1800]);
});

test("a failed browser export rejects instead of silently losing the stroke", async () => {
  await expect(encodeSnapshot(canvas(400, 200, null))).rejects.toThrow(/encode/);
});
