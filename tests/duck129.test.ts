import { mix } from "../src/lib/utils/mix";
import { expect, test } from "vitest";

function stereo(level: number) {
  const buffer = new ArrayBuffer(4044);
  const v = new DataView(buffer);
  v.setUint16(22, 2, true);
  v.setUint16(34, 16, true);
  v.setUint32(36, 0x64617461);
  v.setUint32(24, 1000, true);
  new Int16Array(buffer, 44).fill(level);
  return buffer;
}

const edit = {
  start: 0,
  end: 1,
  fadeIn: 0,
  fadeOut: 0,
  loop: false,
  normalise: false,
  level: 100,
  duck: true,
};
test("ducking links both channels, attacks quickly and recovers after the layer falls silent", async () => {
  const source = stereo(10000),
    layer = stereo(0);
  const left = new Int16Array(layer, 44);
  for (let i = 100; i < 300; i++) left[i * 2] = 8000;
  const mixed = new Int16Array(
    await mix(source, edit, layer).arrayBuffer(),
    44,
  );
  expect(mixed[198]).toBe(10000);
  expect(mixed[201]).toBeGreaterThan(8000);
  expect(mixed[401]).toBeLessThan(2600);
  expect(mixed[400] - mixed[401]).toBe(8000);
  expect(mixed[601]).toBeLessThan(3000);
  expect(mixed.at(-1)).toBeGreaterThan(9500);
  expect(new Int16Array(source, 44)[400]).toBe(10000);
});

test("zero layer volume leaves the bed untouched and malformed frames are rejected", async () => {
  const source = stereo(5000);
  const mixed = await mix(
    source,
    { ...edit, level: 0 },
    stereo(8000),
  ).arrayBuffer();
  expect(new Int16Array(mixed, 44).every((v) => v === 5000)).toBe(true);
  expect(() => mix(source.slice(0, 54), edit)).toThrow("stereo");
});

test("the ducking envelope wraps around a loop boundary", async () => {
  const mixed = new Int16Array(
    await mix(
      stereo(10000),
      { ...edit, loop: true },
      stereo(8000),
    ).arrayBuffer(),
    44,
  );
  expect(mixed[0]).toBe(10500);
  expect(mixed.at(-1)).toBe(mixed[0]);
});
