import { expect, test } from "vitest";
import { exactArea } from "../src/lib/utils/pixelSelection";
test("Pixel selections never silently clip or round coordinates", () => {
  expect(exactArea(["7", "9", "1", "1"], 8, 10)).toEqual({
    left: 7,
    top: 9,
    w: 1,
    h: 1,
  });
  expect(exactArea(["0", "0", "8", "10"], 8, 10)).toBeDefined();
  for (const x of ["", "-1", "1.5", "3e1", "8", "0x0"])
    expect(exactArea([x, "0", "1", "1"], 8, 10)).toBeUndefined();
  expect(exactArea(["0", "0", "8", "0"], 8, 10)).toBeUndefined();
});
