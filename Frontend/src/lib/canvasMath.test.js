import { expect, test } from "vitest";
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  clientToLogical,
  computeLetterboxSize,
  computeSprayOffsets,
  formatPrediction,
  isUsablePrediction,
  isValidRoomCode,
  logicalToClient,
  mulberry32,
  normalizeRoomCode,
} from "./canvasMath";

test("computeLetterboxSize preserves 16:10 aspect inside wide and tall viewports", () => {
  expect(computeLetterboxSize(1600, 500)).toEqual({ width: 800, height: 500 });
  expect(computeLetterboxSize(400, 1000)).toEqual({ width: 400, height: 250 });
  expect(computeLetterboxSize(0, 0)).toEqual({ width: 1, height: 1 });
});

test("clientToLogical maps arbitrary viewport sizes into 1600x1000 space and clamps", () => {
  const smallRect = { left: 20, top: 40, width: 800, height: 500 };
  expect(clientToLogical(20, 40, smallRect)).toEqual({ x: 0, y: 0 });
  expect(clientToLogical(420, 290, smallRect)).toEqual({ x: 800, y: 500 });
  expect(clientToLogical(820, 540, smallRect)).toEqual({ x: LOGICAL_WIDTH, y: LOGICAL_HEIGHT });
  expect(clientToLogical(-100, 9999, smallRect)).toEqual({ x: 0, y: LOGICAL_HEIGHT });

  const largeRect = { left: 0, top: 0, width: 3200, height: 2000 };
  expect(clientToLogical(1600, 1000, largeRect)).toEqual({ x: 800, y: 500 });
  expect(logicalToClient(800, 500, smallRect)).toEqual({ x: 420, y: 290 });
});

test("mulberry32 and computeSprayOffsets are deterministic for a given seed", () => {
  const a = mulberry32(123456);
  const b = mulberry32(123456);
  const c = mulberry32(654321);

  expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  expect(a()).not.toEqual(c());

  const spray1 = computeSprayOffsets(24, 987654);
  const spray2 = computeSprayOffsets(24, 987654);
  const spray3 = computeSprayOffsets(24, 111111);

  expect(spray1).toEqual(spray2);
  expect(spray1).not.toEqual(spray3);
  expect(spray1.length).toBeGreaterThan(0);
  for (const dot of spray1) {
    expect(Math.hypot(dot.dx, dot.dy)).toBeLessThanOrEqual(24 * 0.65 + 0.001);
  }
});

test("room code normalization keeps only 10 uppercase hex chars", () => {
  expect(normalizeRoomCode(" a1b2-c3d4-e5ff ")).toBe("A1B2C3D4E5");
  expect(isValidRoomCode("a1b2c3d4e5")).toBe(true);
  expect(isValidRoomCode("12345")).toBe(false);
  expect(isValidRoomCode("ZZZZZZZZZZ")).toBe(false);
});

test("prediction filter rejects empty results and User Doodle fallback", () => {
  expect(isUsablePrediction(null)).toBe(false);
  expect(isUsablePrediction({ label: "", score: 0.9 })).toBe(false);
  expect(isUsablePrediction({ label: "User Doodle", score: 0.95 })).toBe(false);
  expect(isUsablePrediction({ label: "user_doodle", score: 0.95 })).toBe(false);
  expect(isUsablePrediction({ label: "fire_truck", score: 0.873 })).toBe(true);
  expect(formatPrediction({ label: "fire_truck", score: 0.873 })).toEqual({
    rawLabel: "fire_truck",
    label: "fire truck",
    confidence: 87,
    score: 0.873,
  });
});
