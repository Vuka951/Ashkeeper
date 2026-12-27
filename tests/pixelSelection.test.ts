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

test("Connected color samples stay inside edges and avoid gradients, diagonals and detached islands", async () => {
  const { connectedColor } = await import("../src/lib/utils/pixelSelection");
  const input = () =>
    new Uint8ClampedArray(
      [10, 20, 30, 10, 10, 255, 255, 255, 255, 10].flatMap((value) => [
        value,
        0,
        0,
        255,
      ]),
    );
  const exact = input();
  expect(connectedColor(exact, 5, 2, 0)).toEqual(1);
  expect(exact.slice(0, 8)).toEqual(
    new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 0]),
  );
  expect(connectedColor(input(), 5, 2, 12)).toBe(2);
  expect(connectedColor(input(), 5, 2, 32)).toBe(6);
  const alpha = new Uint8ClampedArray([
    20, 20, 20, 0, 240, 240, 240, 0, 20, 20, 20, 255,
  ]);
  expect(connectedColor(alpha, 3, 1, 0)).toBe(2);
  expect(() => connectedColor(input(), 4, 3, 0)).toThrow();
});

test("Shrinking removes two inside pixels without changing survivors or growing transparent regions", async () => {
  const { refineMask } = await import("../src/lib/utils/retouch");
  const data = new Uint8ClampedArray(4 * 9 * 9);
  for (let y = 1; y < 8; y++)
    for (let x = 1; x < 8; x++) data[(y * 9 + x) * 4 + 3] = 183;
  refineMask(data, 9, 9, "shrink");
  expect(data.filter((n, i) => i % 4 === 3 && n > 0)).toEqual(
    new Uint8ClampedArray(9).fill(183),
  );
  expect(data[(4 * 9 + 4) * 4 + 3]).toBe(183);
});
test("Edit seeds preserve zero and reject fractions or signed overflow", async () => {
  const { editSeed } = await import("../src/lib/utils/pixelSelection");
  expect(editSeed("0")).toBe(0);
  expect(editSeed(" 2147483647 ")).toBe(2147483647);
  expect(editSeed("")).toBeLessThan(2147483648);
  for (const value of ["2147483648", "-1", "1.5", "3e6", "x"])
    expect(() => editSeed(value)).toThrow("seed");
});

test("Masked composition uses tight nontransparent bounds, centered cover or fit", async () => {
  const { insertBounds } = await import("../src/lib/utils/pixelSelection");
  const alpha = new Uint8Array(8 * 8);
  expect(() => insertBounds(alpha, 8, 4, 2, true)).toThrow("Select");
  alpha[18] = 1;
  alpha[45] = 255;
  expect(insertBounds(alpha, 8, 4, 2, true)).toEqual({
    left: 0,
    top: 2,
    w: 8,
    h: 4,
  });
  expect(insertBounds(alpha, 8, 4, 2, false)).toEqual({
    left: 2,
    top: 3,
    w: 4,
    h: 2,
  });
});
