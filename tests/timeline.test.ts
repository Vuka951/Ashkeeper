import { expect, test } from "vitest";
import { clip, stereo, renderTracks, span } from "../src/lib/utils/timeline";
test("mix preserves silence before clip, hard pan, rate and repeat", async () => {
  const input = await stereo(new Float32Array(88200).fill(0.25)).arrayBuffer();
  const track = { ...clip(1, 1), start: 1, speed: 2, repeat: 2, pan: -100 };
  expect(span([track])).toBe(2);
  const output = await (
    await renderTracks([track], async () => input)
  ).arrayBuffer();
  const pcm = new Int16Array(output, 44);
  expect(pcm.length).toBe(176400);
  expect(pcm[0]).toBe(0);
  expect(pcm[88200]).toBeGreaterThan(5000);
  expect(pcm[88201]).toBe(0);
  await expect(
    renderTracks([{ ...track, length: 9 }], async () => input),
  ).rejects.toThrow();
});
