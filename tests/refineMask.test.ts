import { test, expect } from "vitest";
import { refineMask, blendSelection } from "../src/lib/utils/retouch";
test("Grow expands both directions by two pixels, wraps neither rows nor columns", () => {
  const mask = new Uint8ClampedArray(7 * 7 * 4);
  mask[7 * 3 * 4 + 3] = 255;
  refineMask(mask, 7, 7, "grow");
  for (let i = 0; i < 49; i++)
    expect(mask[i * 4 + 3]).toBe(
      Math.abs(Math.floor(i / 7) - 3) + (i % 7) <= 2 ? 255 : 0,
    );
});
test("Feather changes only selected pixels and preserves soft mask coverage and fully selected edges", () => {
  const mask = new Uint8ClampedArray(10 * 4).fill(255);
  mask[3] = 0;
  mask[7] = 128;
  refineMask(mask, 10, 1, "feather");
  expect([...mask.filter((_, i) => i % 4 === 3)]).toEqual([
    0, 26, 102, 153, 204, 255, 255, 255, 255, 255,
  ]);
  const edited = new Uint8ClampedArray(40).fill(255);
  blendSelection(edited, new Uint8ClampedArray(40), mask);
  expect([...edited.slice(0, 8)]).toEqual([0, 0, 0, 255, 26, 26, 26, 255]);
});
test("Empty masks stay empty and solid selections retain full coverage", () => {
  for (const mode of ["grow", "feather"] as const)
    for (const v of [0, 255]) {
      const mask = new Uint8ClampedArray(4 * 17 * 23).fill(v);
      refineMask(mask, 17, 23, mode);
      expect(mask.every((n) => n === v)).toBe(true);
    }
});
