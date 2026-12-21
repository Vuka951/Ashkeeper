import { mix } from "../src/lib/utils/mix";
import { expect, test } from "vitest";
test("Studio trims, crossfades and exports stereo without changing its source", async () => {
  const source = new ArrayBuffer(4044);
  const v = new DataView(source);
  v.setUint16(22, 2, true);
  v.setUint16(34, 16, true);
  v.setUint32(36, 0x64617461);
  v.setUint32(24, 1000, true);
  new Int16Array(source, 44).fill(100);
  const edit = {
    start: 0.2,
    end: 0.9,
    fadeIn: 0.05,
    fadeOut: 0.05,
    level: 50,
    normalise: true,
    loop: true,
  };
  const wav = await mix(source, edit, source).arrayBuffer();
  expect(wav.byteLength).toBe(44 + 620 * 4);
  const pcm = new Int16Array(wav, 44);
  expect(pcm[0]).toBe(0);
  expect(Math.max(...pcm)).toBe(32112);
  expect(pcm.at(-1)).toBe(0);
  const aiff = await mix(source, edit, undefined, true).arrayBuffer();
  expect(new TextDecoder().decode(aiff.slice(0, 4))).toBe("FORM");
  expect(new DataView(aiff).getUint32(22)).toBe(620);
  expect(v.getInt16(44, true)).toBe(100);
});
