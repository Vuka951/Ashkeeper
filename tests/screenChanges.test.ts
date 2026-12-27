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
