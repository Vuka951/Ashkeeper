import { test, expect } from "vitest";
import { changedArea } from "../src/lib/utils/screenChanges";
function frame() {
  return { width: 8, height: 5, data: new Uint8ClampedArray(8 * 5 * 4) };
}
test("Selected difference covers even a single edge pixel and ignores minor shifts", () => {
  const a = frame(),
    b = frame();
  b.data.fill(23);
  expect(changedArea(a, b)).toBeUndefined();
  b.data[8 * 5 * 4 - 1] = 24;
  expect(changedArea(a, b)).toEqual({
    count: 1,
    box: { left: 7, top: 4, w: 1, h: 1 },
  });
  b.data[(8 + 2) * 4 + 2] = 230;
  expect(changedArea(a, b)).toEqual({
    count: 2,
    box: { left: 2, top: 1, w: 6, h: 4 },
  });
  expect(() => changedArea(a, { ...b, width: 5, height: 8 })).toThrow(
    "same dimensions",
  );
});

test("Adjacent changed tiles merge without wrapping opposite edges or omitting outliers", () => {
  const width = 512,
    height = 512;
  const a = { width, height, data: new Uint8ClampedArray(width * height * 4) };
  const b = { ...a, data: a.data.slice() };
  function mark(x: number, y: number) {
    b.data[(y * width + x) * 4] = 255;
  }
  mark(511, 31);
  mark(0, 32);
  mark(1, 63);
  mark(32, 64);
  const regions: { left: number; top: number; w: number; h: number }[] = [];
  changedArea(a, b, regions);
  expect(regions).toEqual([
    { left: 511, top: 31, w: 1, h: 1 },
    { left: 0, top: 32, w: 33, h: 33 },
  ]);
  regions.length = 0;
  for (let y = 0; y < height; y += 64)
    for (let x = 0; x < width; x += 64) mark(x, y);
  changedArea(a, b, regions);
  expect(regions).toHaveLength(24);
  expect(regions.at(-1)!.top + regions.at(-1)!.h).toBe(449);
});
