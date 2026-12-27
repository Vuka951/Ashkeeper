import { test, expect, vi } from "vitest";
import { checkBlackout } from "../src/lib/utils/redaction";

test("Blackout checks every selected pixel including the final strip and alpha channel", () => {
  const area = { left: 9, top: 2, w: 16, h: 34 };
  const data = new Uint8ClampedArray(16 * 34 * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  const getImageData = vi.fn(
    (_: number, y: number, w: number, h: number) =>
      ({ data: data.slice((y - 2) * w * 4, (y - 2 + h) * w * 4) }) as ImageData,
  );
  const ctx = { getImageData };
  expect(checkBlackout(ctx, area)).toBe(true);
  expect(getImageData).toHaveBeenLastCalledWith(9, 34, 16, 2);
  data[1] = 1;
  expect(checkBlackout(ctx, area)).toBe(false);
  data[1] = 0;
  data[data.length - 1] = 254;
  expect(checkBlackout(ctx, area)).toBe(false);
});
