import { test, expect } from "vitest";
import { remixVocals } from "../src/lib/utils/songEdits";
import { stereo } from "../src/lib/utils/timeline";
async function track(values: number[]) {
  const data = await stereo(new Float32Array(values.length)).arrayBuffer();
  new Int16Array(data, 44).set(values);
  return new Blob([data]);
}
async function samples(blob: Blob) {
  return [...new Int16Array(await blob.arrayBuffer(), 44)];
}
test("a vocal remix preserves the original stems and changes only the requested balance", async () => {
  const bed = await track([2000, 4000]);
  const voice = await track([1000, 1000]);
  expect(
    await samples(await remixVocals(bed, voice, "Vocals forward")),
  ).toEqual([2000, 3000]);
  expect(await samples(await remixVocals(bed, voice, "Softer vocals"))).toEqual(
    [2500, 4500],
  );
  expect(await samples(bed)).toEqual([2000, 4000]);
  expect(await samples(voice)).toEqual([1000, 1000]);
});
test("a single stereo gain leaves no wrapped peaks and rejects mismatched durations", async () => {
  const bed = await track([-32000, 16000]);
  const voice = await track([-32000, 16000]);
  expect(
    await samples(await remixVocals(bed, voice, "Vocals forward")),
  ).toEqual([-32767, 16384]);
  await expect(
    remixVocals(bed, await track([1, 1, 1, 1]), "Softer vocals"),
  ).rejects.toThrow("different lengths");
});
